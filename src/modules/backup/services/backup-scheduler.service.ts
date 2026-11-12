import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { BackupTriggerType } from '@prisma/client';
import { PrismaService } from '../../../core/prisma/prisma.service.js';
import { AuditService } from '../../../core/audit/audit.service.js';
import { GoogleDriveService } from './google-drive.service.js';
import { BackupService } from './backup.service.js';
import { AUDIT_ACTIONS, BACKUP_CONSTANTS } from '../backup.constants.js';

@Injectable()
export class BackupSchedulerService {
  private readonly logger = new Logger(BackupSchedulerService.name);

  constructor(
    private readonly backupService: BackupService,
    private readonly driveService: GoogleDriveService,
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly configService: ConfigService,
  ) {}

  /**
   * 1. Automated Scheduled Backup:
   * Runs twice daily at 1:00 AM (01:00) and 1:00 PM (13:00).
   * Cron: '0 1,13 * * *'
   */
  @Cron('0 1,13 * * *', {
    name: 'automated-db-backup-twice-daily',
  })
  async handleScheduledBackup(): Promise<void> {
    this.logger.log('Executing automated twice-daily database backup job...');
    try {
      await this.backupService.executeBackup({
        triggeredBy: BackupTriggerType.SCHEDULED,
      });
      this.logger.log('Automated twice-daily database backup finished successfully.');
    } catch (err: any) {
      this.logger.error(`Automated scheduled backup failed: ${err.message}`, err.stack);
    }
  }

  /**
   * 2. Backup Retention Policy:
   * Runs daily at 2:00 AM to purge backups older than 30 days.
   * Permanently deletes files from Google Drive and rows from BackupHistory.
   */
  @Cron(CronExpression.EVERY_DAY_AT_2AM, {
    name: 'automated-backup-retention-purge',
  })
  async handleBackupRetentionPurge(): Promise<void> {
    const retentionDays = this.configService.get<number>(
      'backup.retentionDays',
      BACKUP_CONSTANTS.DEFAULT_BACKUP_RETENTION_DAYS,
    );
    const cutoffDate = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);

    this.logger.log(
      `Running backup retention policy: searching for backups older than ${retentionDays} days (before ${cutoffDate.toISOString()})...`,
    );

    try {
      const expiredBackups = await this.prisma.backupHistory.findMany({
        where: {
          createdAt: {
            lt: cutoffDate,
          },
        },
      });

      if (expiredBackups.length === 0) {
        this.logger.log('Backup retention policy: No expired backups found.');
        return;
      }

      this.logger.log(`Found ${expiredBackups.length} expired backups to purge.`);

      let purgedCount = 0;
      for (const backup of expiredBackups) {
        try {
          // 1. Delete from Google Drive
          if (backup.fileId) {
            await this.driveService.deleteFile(backup.fileId);
          }

          // 2. Delete from Prisma DB
          await this.prisma.backupHistory.delete({
            where: { id: backup.id },
          });

          purgedCount++;
        } catch (fileErr: any) {
          this.logger.error(
            `Failed to purge backup [${backup.id}] (${backup.fileName}): ${fileErr.message}`,
          );
        }
      }

      await this.auditService.logEvent({
        action: AUDIT_ACTIONS.BACKUP_RETENTION_PURGE,
        entityType: BACKUP_CONSTANTS.ENTITY_TYPE,
        metadata: {
          retentionDays,
          cutoffDate: cutoffDate.toISOString(),
          totalExpiredFound: expiredBackups.length,
          purgedCount,
        },
      });

      this.logger.log(
        `Backup retention policy completed: ${purgedCount}/${expiredBackups.length} backups permanently purged.`,
      );
    } catch (err: any) {
      this.logger.error(`Backup retention purge job failed: ${err.message}`, err.stack);
    }
  }

  /**
   * 3. Audit Log Retention Policy:
   * Runs daily at 3:00 AM to automatically delete AuditLog records older than 7 days.
   */
  @Cron(CronExpression.EVERY_DAY_AT_3AM, {
    name: 'automated-audit-log-retention-purge',
  })
  async handleAuditLogRetentionPurge(): Promise<void> {
    const retentionDays = this.configService.get<number>(
      'backup.auditRetentionDays',
      BACKUP_CONSTANTS.DEFAULT_AUDIT_RETENTION_DAYS,
    );
    const cutoffDate = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);

    this.logger.log(
      `Running audit log retention policy: deleting audit records older than ${retentionDays} days (before ${cutoffDate.toISOString()})...`,
    );

    try {
      const result = await this.prisma.auditLog.deleteMany({
        where: {
          createdAt: {
            lt: cutoffDate,
          },
        },
      });

      this.logger.log(
        `Audit log retention policy completed: ${result.count} old audit records deleted.`,
      );

      // Create an audit event tracking the retention purge itself
      await this.auditService.logEvent({
        action: AUDIT_ACTIONS.AUDIT_RETENTION_PURGE,
        entityType: 'AUDIT_LOG',
        metadata: {
          retentionDays,
          cutoffDate: cutoffDate.toISOString(),
          deletedAuditLogCount: result.count,
        },
      });
    } catch (err: any) {
      this.logger.error(`Audit log retention purge job failed: ${err.message}`, err.stack);
    }
  }
}

