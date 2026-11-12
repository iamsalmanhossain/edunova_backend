import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BackupStatus, BackupTriggerType, type Prisma } from '@prisma/client';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { PrismaService } from '../../../core/prisma/prisma.service.js';
import { AuditService } from '../../../core/audit/audit.service.js';
import { BackupCryptoService } from './backup-crypto.service.js';
import { GoogleDriveService } from './google-drive.service.js';
import { DatabaseDumpService } from './database-dump.service.js';
import { AUDIT_ACTIONS, BACKUP_CONSTANTS } from '../backup.constants.js';
import type { QueryBackupDto } from '../dto/query-backup.dto.js';
import type { UpdateBackupDto } from '../dto/update-backup.dto.js';

export interface ExecuteBackupOptions {
  triggeredBy: BackupTriggerType;
  userId?: string;
  ipAddress?: string;
  userAgent?: string;
}

@Injectable()
export class BackupService {
  private readonly logger = new Logger(BackupService.name);
  private isBackupRunning = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly cryptoService: BackupCryptoService,
    private readonly driveService: GoogleDriveService,
    private readonly dumpService: DatabaseDumpService,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Executes a full, encrypted backup lifecycle:
   * 1. Concurrency control lock
   * 2. DB dump generation (.sql)
   * 3. AES-256-GCM encryption (.sql.enc) + SHA-256 checksum
   * 4. Immediate unencrypted dump shredding
   * 5. Google Drive upload via Service Account OAuth 2.0
   * 6. Immediate local encrypted file deletion
   * 7. Metadata recording in Prisma BackupHistory
   * 8. Immutable audit log entry
   */
  async executeBackup(options: ExecuteBackupOptions) {
    if (this.isBackupRunning) {
      throw new ConflictException(
        'A database backup is already currently in progress. Please wait for it to complete.',
      );
    }

    this.isBackupRunning = true;
    const startTime = Date.now();
    let unencryptedDumpPath: string | null = null;
    let encryptedDumpPath: string | null = null;

    // 1. Initial pending history record
    const historyRecord = await this.prisma.backupHistory.create({
      data: {
        fileName: 'initializing...',
        status: BackupStatus.IN_PROGRESS,
        triggeredBy: options.triggeredBy,
        userId: options.userId ?? null,
        encryptionAlgorithm: BACKUP_CONSTANTS.CIPHER_ALGORITHM.toUpperCase(),
      },
    });

    try {
      // 2. Dump PostgreSQL Database
      const dumpResult = await this.dumpService.createDump();
      unencryptedDumpPath = dumpResult.filePath;

      // 3. Encrypt dump using AES-256-GCM
      const encryptedFileName = `${dumpResult.fileName}.enc`;
      encryptedDumpPath = path.join(os.tmpdir(), 'edunova_backups', encryptedFileName);

      const encryptionResult = await this.cryptoService.encryptFile(
        unencryptedDumpPath,
        encryptedDumpPath,
      );

      // 4. Secure Cleanup: Immediately destroy unencrypted .sql dump from disk
      await this.dumpService.cleanupFile(unencryptedDumpPath);
      unencryptedDumpPath = null;

      // 5. Upload encrypted backup to Google Drive
      const driveUpload = await this.driveService.uploadFile(
        encryptedDumpPath,
        encryptedFileName,
      );

      // 6. Secure Cleanup: Immediately remove local encrypted file
      await this.dumpService.cleanupFile(encryptedDumpPath);
      encryptedDumpPath = null;

      // 7. Update BackupHistory with complete metadata
      const durationMs = Date.now() - startTime;
      const updatedRecord = await this.prisma.backupHistory.update({
        where: { id: historyRecord.id },
        data: {
          fileId: driveUpload.fileId,
          fileName: encryptedFileName,
          fileSize: BigInt(encryptionResult.fileSizeBytes),
          checksum: encryptionResult.sha256Checksum,
          status: BackupStatus.SUCCESS,
          driveFolderId: this.configService.get<string>('backup.google.folderId') || null,
          metadata: {
            durationMs,
            webViewLink: driveUpload.webViewLink,
            originalSize: dumpResult.sizeBytes,
            encryptedSize: encryptionResult.fileSizeBytes,
          },
        },
      });

      // 8. Immutable Audit Log Entry
      await this.auditService.logEvent({
        actorId: options.userId,
        action:
          options.triggeredBy === BackupTriggerType.MANUAL
            ? AUDIT_ACTIONS.BACKUP_MANUAL
            : AUDIT_ACTIONS.BACKUP_SCHEDULED,
        entityType: BACKUP_CONSTANTS.ENTITY_TYPE,
        entityId: updatedRecord.id,
        ipAddress: options.ipAddress,
        userAgent: options.userAgent,
        metadata: {
          fileName: encryptedFileName,
          fileId: driveUpload.fileId,
          sizeBytes: encryptionResult.fileSizeBytes,
          checksum: encryptionResult.sha256Checksum,
          triggeredBy: options.triggeredBy,
          durationMs,
        },
      });

      this.logger.log(
        `Backup [${updatedRecord.id}] completed successfully in ${durationMs}ms. Google Drive File ID: ${driveUpload.fileId}`,
      );

      return this.serializeBackupRecord(updatedRecord);
    } catch (err: any) {
      this.logger.error(`Backup execution failed: ${err.message}`, err.stack);

      // Clean up any remaining temporary files
      if (unencryptedDumpPath) await this.dumpService.cleanupFile(unencryptedDumpPath);
      if (encryptedDumpPath) await this.dumpService.cleanupFile(encryptedDumpPath);

      // Mark failure in BackupHistory
      await this.prisma.backupHistory.update({
        where: { id: historyRecord.id },
        data: {
          status: BackupStatus.FAILED,
          errorMessage: err.message,
        },
      });

      // Audit Failure
      await this.auditService.logEvent({
        actorId: options.userId,
        action: `${options.triggeredBy}_BACKUP_FAILED`,
        entityType: BACKUP_CONSTANTS.ENTITY_TYPE,
        entityId: historyRecord.id,
        ipAddress: options.ipAddress,
        userAgent: options.userAgent,
        metadata: {
          error: err.message,
          triggeredBy: options.triggeredBy,
        },
      });

      throw new InternalServerErrorException(`Database backup failed: ${err.message}`);
    } finally {
      this.isBackupRunning = false;
    }
  }

  /**
   * Get paginated backup history for Admin UI.
   */
  async findAll(query: QueryBackupDto) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 10));
    const skip = (page - 1) * limit;

    const where: Prisma.BackupHistoryWhereInput = {};

    if (query.status) {
      where.status = query.status;
    }

    if (query.triggeredBy) {
      where.triggeredBy = query.triggeredBy;
    }

    if (query.startDate || query.endDate) {
      where.createdAt = {};
      if (query.startDate) {
        where.createdAt.gte = new Date(query.startDate);
      }
      if (query.endDate) {
        where.createdAt.lte = new Date(query.endDate);
      }
    }

    const [total, records] = await Promise.all([
      this.prisma.backupHistory.count({ where }),
      this.prisma.backupHistory.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              role: true,
            },
          },
        },
      }),
    ]);

    const totalPages = Math.ceil(total / limit);

    return {
      meta: {
        total,
        page,
        limit,
        totalPages,
      },
      data: records.map((record) => this.serializeBackupRecord(record)),
    };
  }

  /**
   * Fetch single backup details.
   */
  async findOne(id: string) {
    const record = await this.prisma.backupHistory.findUnique({
      where: { id },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
          },
        },
      },
    });

    if (!record) {
      throw new NotFoundException(`Backup record with ID [${id}] was not found.`);
    }

    return this.serializeBackupRecord(record);
  }

  /**
   * Manual Deletion of a specific backup:
   * 1. Permanently deletes from Google Drive.
   * 2. Permanently deletes from Prisma BackupHistory.
   * 3. Records immutable entry in AuditLog.
   */
  async deleteBackup(
    id: string,
    actorId: string,
    ipAddress?: string,
    userAgent?: string,
  ) {
    const backup = await this.prisma.backupHistory.findUnique({ where: { id } });
    if (!backup) {
      throw new NotFoundException(`Backup record with ID [${id}] was not found.`);
    }

    // 1. Delete from Google Drive if fileId is present
    if (backup.fileId) {
      try {
        await this.driveService.deleteFile(backup.fileId);
      } catch (err: any) {
        this.logger.warn(
          `Could not delete file from Google Drive (${backup.fileId}): ${err.message}. Proceeding with DB cleanup.`,
        );
      }
    }

    // 2. Permanently delete from Prisma BackupHistory table
    await this.prisma.backupHistory.delete({
      where: { id },
    });

    // 3. Record immutable Audit Log
    await this.auditService.logEvent({
      actorId,
      action: AUDIT_ACTIONS.BACKUP_DELETE,
      entityType: BACKUP_CONSTANTS.ENTITY_TYPE,
      entityId: id,
      ipAddress,
      userAgent,
      metadata: {
        deletedBackup: {
          id: backup.id,
          fileName: backup.fileName,
          fileId: backup.fileId,
          sizeBytes: backup.fileSize ? backup.fileSize.toString() : null,
          createdAt: backup.createdAt,
        },
      },
    });

    this.logger.log(`Backup [${id}] was permanently deleted by Admin [${actorId}].`);

    return {
      message: `Backup [${backup.fileName}] successfully deleted from Google Drive and database.`,
    };
  }

  /**
   * Update metadata or notes for a backup.
   */
  async updateMetadata(
    id: string,
    dto: UpdateBackupDto,
    actorId: string,
    ipAddress?: string,
    userAgent?: string,
  ) {
    const backup = await this.prisma.backupHistory.findUnique({ where: { id } });
    if (!backup) {
      throw new NotFoundException(`Backup record with ID [${id}] was not found.`);
    }

    const currentMetadata = (backup.metadata as Record<string, any>) || {};
    const updatedMetadata = {
      ...currentMetadata,
      ...(dto.metadata || {}),
      ...(dto.notes ? { adminNotes: dto.notes } : {}),
      updatedBy: actorId,
      updatedAt: new Date().toISOString(),
    };

    const updated = await this.prisma.backupHistory.update({
      where: { id },
      data: {
        metadata: updatedMetadata,
      },
    });

    await this.auditService.logEvent({
      actorId,
      action: AUDIT_ACTIONS.BACKUP_UPDATE,
      entityType: BACKUP_CONSTANTS.ENTITY_TYPE,
      entityId: id,
      ipAddress,
      userAgent,
      metadata: {
        updatedFields: dto,
      },
    });

    return this.serializeBackupRecord(updated);
  }

  /**
   * Decrypt and verify the integrity of a stored backup from Google Drive.
   */
  async verifyBackupIntegrity(id: string) {
    const backup = await this.prisma.backupHistory.findUnique({ where: { id } });
    if (!backup || !backup.fileId) {
      throw new NotFoundException(`Backup file with ID [${id}] was not found.`);
    }

    const tempEncryptedPath = path.join(
      os.tmpdir(),
      'edunova_backups',
      `verify_${Date.now()}_${backup.fileName}`,
    );

    try {
      const readStream = await this.driveService.downloadStream(backup.fileId);
      const writeStream = fs.createWriteStream(tempEncryptedPath);

      await new Promise<void>((resolve, reject) => {
        readStream.pipe(writeStream);
        readStream.on('error', reject);
        writeStream.on('error', reject);
        writeStream.on('finish', () => resolve());
      });

      const verification = await this.cryptoService.verifyIntegrity(tempEncryptedPath);
      if (!verification.valid) {
        throw new BadRequestException(
          `Integrity verification failed for backup [${backup.fileName}]: ${verification.error}`,
        );
      }

      return {
        id: backup.id,
        fileName: backup.fileName,
        verified: true,
        checksum: backup.checksum,
        encryptionAlgorithm: backup.encryptionAlgorithm,
        message: 'Backup authenticated and AES-256-GCM integrity verified successfully.',
      };
    } finally {
      await this.dumpService.cleanupFile(tempEncryptedPath);
    }
  }

  /**
   * Restore/Import an existing backup archive from Google Drive into PostgreSQL.
   */
  async restoreFromArchive(
    id: string,
    actorId: string,
    ipAddress?: string,
    userAgent?: string,
  ) {
    const backup = await this.prisma.backupHistory.findUnique({ where: { id } });
    if (!backup || !backup.fileId) {
      throw new NotFoundException(`Backup archive with ID [${id}] was not found.`);
    }

    const tempDir = path.join(os.tmpdir(), 'edunova_backups');
    const tempEncryptedPath = path.join(tempDir, `restore_enc_${Date.now()}_${backup.fileName}`);
    const tempSqlPath = path.join(tempDir, `restore_dec_${Date.now()}.sql`);

    this.logger.log(`Downloading and decrypting backup [${backup.fileName}] for database restore...`);

    try {
      // 1. Download encrypted file from Google Drive
      const readStream = await this.driveService.downloadStream(backup.fileId);
      const writeStream = fs.createWriteStream(tempEncryptedPath);

      await new Promise<void>((resolve, reject) => {
        readStream.pipe(writeStream);
        readStream.on('error', reject);
        writeStream.on('error', reject);
        writeStream.on('finish', () => resolve());
      });

      // 2. Decrypt AES-256-GCM dump
      await this.cryptoService.decryptFile(tempEncryptedPath, tempSqlPath);
      await this.dumpService.cleanupFile(tempEncryptedPath);

      // 3. Execute SQL restore
      const result = await this.dumpService.restoreSql(tempSqlPath);

      // 4. Audit Log
      await this.auditService.logEvent({
        actorId,
        action: AUDIT_ACTIONS.BACKUP_RESTORE,
        entityType: BACKUP_CONSTANTS.ENTITY_TYPE,
        entityId: id,
        ipAddress,
        userAgent,
        metadata: {
          fileName: backup.fileName,
          fileId: backup.fileId,
          durationMs: result.durationMs,
        },
      });

      return {
        success: true,
        message: `Database successfully restored from backup [${backup.fileName}].`,
        durationMs: result.durationMs,
      };
    } finally {
      await this.dumpService.cleanupFile(tempEncryptedPath);
      await this.dumpService.cleanupFile(tempSqlPath);
    }
  }

  /**
   * Imports an uploaded .sql or .sql.enc file and restores it into PostgreSQL.
   */
  async importAndRestoreFromFile(
    file: Express.Multer.File,
    actorId: string,
    ipAddress?: string,
    userAgent?: string,
  ) {
    if (!file || !file.buffer) {
      throw new BadRequestException('No backup file provided for import.');
    }

    const tempDir = path.join(os.tmpdir(), 'edunova_backups');
    const tempUploadedPath = path.join(tempDir, `upload_${Date.now()}_${file.originalname}`);
    const tempSqlPath = path.join(tempDir, `import_${Date.now()}.sql`);

    await fs.promises.writeFile(tempUploadedPath, file.buffer);

    try {
      // Check if file is encrypted (magic header EDUBKP)
      const headerSample = file.buffer.subarray(0, 6).toString('utf-8');
      if (headerSample === BACKUP_CONSTANTS.MAGIC_HEADER) {
        this.logger.log(`Uploaded file is AES-256-GCM encrypted. Decrypting...`);
        await this.cryptoService.decryptFile(tempUploadedPath, tempSqlPath);
      } else {
        this.logger.log(`Uploaded file is plain SQL text.`);
        await fs.promises.copyFile(tempUploadedPath, tempSqlPath);
      }

      const result = await this.dumpService.restoreSql(tempSqlPath);

      await this.auditService.logEvent({
        actorId,
        action: AUDIT_ACTIONS.BACKUP_IMPORT_RESTORE,
        entityType: BACKUP_CONSTANTS.ENTITY_TYPE,
        ipAddress,
        userAgent,
        metadata: {
          originalName: file.originalname,
          sizeBytes: file.size,
          durationMs: result.durationMs,
        },
      });

      return {
        success: true,
        message: `Database successfully restored from imported file [${file.originalname}].`,
        durationMs: result.durationMs,
      };
    } finally {
      await this.dumpService.cleanupFile(tempUploadedPath);
      await this.dumpService.cleanupFile(tempSqlPath);
    }
  }

  /**
   * Streams a backup file for download (encrypted or decrypted on demand).
   */
  async getDownloadStream(id: string, decrypted = false) {
    const backup = await this.prisma.backupHistory.findUnique({ where: { id } });
    if (!backup || !backup.fileId) {
      throw new NotFoundException(`Backup file with ID [${id}] was not found.`);
    }

    if (!decrypted) {
      const stream = await this.driveService.downloadStream(backup.fileId);
      return {
        stream,
        fileName: backup.fileName,
        contentType: 'application/octet-stream',
      };
    }

    // If admin requested decrypted SQL download:
    const tempDir = path.join(os.tmpdir(), 'edunova_backups');
    const tempEncPath = path.join(tempDir, `down_enc_${Date.now()}_${backup.fileName}`);
    const tempDecPath = path.join(tempDir, `down_dec_${Date.now()}_${backup.fileName.replace(/\.enc$/, '')}`);

    const driveStream = await this.driveService.downloadStream(backup.fileId);
    const writeStream = fs.createWriteStream(tempEncPath);

    await new Promise<void>((resolve, reject) => {
      driveStream.pipe(writeStream);
      driveStream.on('error', reject);
      writeStream.on('error', reject);
      writeStream.on('finish', () => resolve());
    });

    await this.cryptoService.decryptFile(tempEncPath, tempDecPath);
    await this.dumpService.cleanupFile(tempEncPath);

    const fileStream = fs.createReadStream(tempDecPath);
    fileStream.on('close', () => {
      this.dumpService.cleanupFile(tempDecPath);
    });

    return {
      stream: fileStream,
      fileName: backup.fileName.replace(/\.enc$/, ''),
      contentType: 'application/sql',
    };
  }

  /**
   * Safe serializer handling BigInt -> string conversion for JSON safety.
   */
  private serializeBackupRecord(record: any) {
    return {
      ...record,
      fileSize: record.fileSize !== null && record.fileSize !== undefined
        ? Number(record.fileSize)
        : null,
    };
  }
}

