import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { BACKUP_CONSTANTS } from '../backup.constants.js';

export interface EncryptionResult {
  outputPath: string;
  fileSizeBytes: number;
  sha256Checksum: string;
  algorithm: string;
}

@Injectable()
export class BackupCryptoService {
  private readonly logger = new Logger(BackupCryptoService.name);
  private encryptionKeyBuffer: Buffer | null = null;

  constructor(private readonly configService: ConfigService) {
    this.initKey();
  }

  /**
   * Derive a strict 256-bit (32-byte) key from the configuration.
   */
  private initKey(): void {
    const rawKey = this.configService.get<string>('backup.encryptionKey');
    if (!rawKey) {
      this.logger.warn(
        'BACKUP_ENCRYPTION_KEY is not defined. Encrypted backups will fail until key is configured.',
      );
      return;
    }

    
    const trimmed = rawKey.trim();
    if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
      this.encryptionKeyBuffer = Buffer.from(trimmed, 'hex');
    } else {
      // Derive 256-bit key via SHA-256 to ensure cryptographically uniform 32-byte key
      this.encryptionKeyBuffer = crypto.createHash('sha256').update(trimmed).digest();
    }
  }

  private getKey(): Buffer {
    if (!this.encryptionKeyBuffer) {
      this.initKey();
    }
    if (!this.encryptionKeyBuffer || this.encryptionKeyBuffer.length !== 32) {
      throw new InternalServerErrorException(
        'Database backup encryption key (BACKUP_ENCRYPTION_KEY) is missing or invalid. Must be a secure 32-byte AES key.',
      );
    }
    return this.encryptionKeyBuffer;
  }

  /**
   * Encrypts a source file using AES-256-GCM.
   * File structure:
   * [6 bytes Magic: "EDUBKP"]
   * [1 byte Version: 0x01]
   * [12 bytes IV]
   * [N bytes Ciphertext]
   * [16 bytes GCM Auth Tag]
   */
  async encryptFile(inputPath: string, outputPath: string): Promise<EncryptionResult> {
    const key = this.getKey();
    const iv = crypto.randomBytes(BACKUP_CONSTANTS.IV_LENGTH_BYTES);
    const magic = Buffer.from(BACKUP_CONSTANTS.MAGIC_HEADER, 'utf-8');
    const version = Buffer.from([BACKUP_CONSTANTS.FILE_VERSION]);

    const header = Buffer.concat([magic, version, iv]);
    const cipher = crypto.createCipheriv(BACKUP_CONSTANTS.CIPHER_ALGORITHM, key, iv);

    const inputStream = fs.createReadStream(inputPath);
    const outputStream = fs.createWriteStream(outputPath);

    // Write 19-byte header first
    outputStream.write(header);

    const hash = crypto.createHash('sha256');
    hash.update(header);

    return new Promise((resolve, reject) => {
      inputStream.on('error', (err) => {
        outputStream.destroy();
        reject(err);
      });

      cipher.on('error', (err) => {
        outputStream.destroy();
        reject(err);
      });

      outputStream.on('error', (err) => {
        reject(err);
      });

      cipher.on('data', (chunk: Buffer) => {
        hash.update(chunk);
        outputStream.write(chunk);
      });

      cipher.on('end', () => {
        const authTag = cipher.getAuthTag();
        hash.update(authTag);
        outputStream.write(authTag, () => {
          outputStream.end();
        });
      });

      outputStream.on('finish', () => {
        const stats = fs.statSync(outputPath);
        const sha256Checksum = hash.digest('hex');
        resolve({
          outputPath,
          fileSizeBytes: stats.size,
          sha256Checksum,
          algorithm: 'AES-256-GCM',
        });
      });

      inputStream.pipe(cipher);
    });
  }

  /**
   * Decrypts an AES-256-GCM encrypted backup file and writes unencrypted content to outputPath.
   * Automatically validates file signature, IV, and the 16-byte GCM authentication tag.
   */
  async decryptFile(inputPath: string, outputPath: string): Promise<void> {
    const key = this.getKey();
    const stats = await fs.promises.stat(inputPath);

    const headerSize = 6 + 1 + BACKUP_CONSTANTS.IV_LENGTH_BYTES; // 19 bytes
    const tagSize = BACKUP_CONSTANTS.AUTH_TAG_LENGTH_BYTES; // 16 bytes
    const minSize = headerSize + tagSize;

    if (stats.size < minSize) {
      throw new BadRequestException('Encrypted backup file is truncated or corrupted.');
    }

    const fd = await fs.promises.open(inputPath, 'r');
    let headerBuffer: Buffer;
    let authTag: Buffer;

    try {
      headerBuffer = Buffer.alloc(headerSize);
      await fd.read(headerBuffer, 0, headerSize, 0);

      authTag = Buffer.alloc(tagSize);
      await fd.read(authTag, 0, tagSize, stats.size - tagSize);
    } finally {
      await fd.close();
    }

    const magic = headerBuffer.subarray(0, 6).toString('utf-8');
    const version = headerBuffer[6];
    const iv = headerBuffer.subarray(7, 19);

    if (magic !== BACKUP_CONSTANTS.MAGIC_HEADER) {
      throw new BadRequestException('Invalid backup file format: signature mismatch.');
    }

    if (version !== BACKUP_CONSTANTS.FILE_VERSION) {
      throw new BadRequestException(`Unsupported backup file version: ${version}.`);
    }

    const decipher = crypto.createDecipheriv(BACKUP_CONSTANTS.CIPHER_ALGORITHM, key, iv);
    decipher.setAuthTag(authTag);

    // Read only ciphertext: start at offset 19, end at (stats.size - 16 - 1)
    const cipherTextStream = fs.createReadStream(inputPath, {
      start: headerSize,
      end: stats.size - tagSize - 1,
    });
    const outputStream = fs.createWriteStream(outputPath);

    try {
      await pipeline(cipherTextStream, decipher, outputStream);
    } catch (err: any) {
      // If the auth tag verification fails, AES-GCM will throw an error
      await fs.promises.unlink(outputPath).catch(() => {});
      throw new BadRequestException(
        `Backup decryption/integrity verification failed: ${err.message}. File may be tampered with or key is incorrect.`,
      );
    }
  }

  /**
   * Validates integrity and decryptability without writing full output to disk.
   */
  async verifyIntegrity(inputPath: string): Promise<{ valid: boolean; error?: string }> {
    try {
      const stats = await fs.promises.stat(inputPath);
      const headerSize = 19;
      const tagSize = 16;
      if (stats.size < headerSize + tagSize) {
        return { valid: false, error: 'File size too small to be valid backup' };
      }

      const key = this.getKey();
      const fd = await fs.promises.open(inputPath, 'r');
      const header = Buffer.alloc(headerSize);
      const authTag = Buffer.alloc(tagSize);

      try {
        await fd.read(header, 0, headerSize, 0);
        await fd.read(authTag, 0, tagSize, stats.size - tagSize);
      } finally {
        await fd.close();
      }

      const magic = header.subarray(0, 6).toString('utf-8');
      if (magic !== BACKUP_CONSTANTS.MAGIC_HEADER) {
        return { valid: false, error: 'Magic header mismatch' };
      }

      const iv = header.subarray(7, 19);
      const decipher = crypto.createDecipheriv(BACKUP_CONSTANTS.CIPHER_ALGORITHM, key, iv);
      decipher.setAuthTag(authTag);

      const cipherStream = fs.createReadStream(inputPath, {
        start: headerSize,
        end: stats.size - tagSize - 1,
      });

      // Stream into /dev/null discard to verify GCM tag
      await new Promise<void>((resolve, reject) => {
        cipherStream.on('error', reject);
        decipher.on('error', reject);
        decipher.on('end', () => resolve());
        cipherStream.pipe(decipher).resume();
      });

      return { valid: true };
    } catch (err: any) {
      return { valid: false, error: err.message };
    }
  }
}

