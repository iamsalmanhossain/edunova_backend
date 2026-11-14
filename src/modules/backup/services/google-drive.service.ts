import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as fs from 'node:fs';
import drivePkg from 'googleapis/build/src/apis/drive/index.js';
import type { drive_v3 } from 'googleapis/build/src/apis/drive/v3.js';
import type { Readable } from 'node:stream';

const { drive, auth } = drivePkg;

export interface DriveUploadResponse {
  fileId: string;
  name: string;
  sizeBytes: number;
  webViewLink?: string;
}

@Injectable()
export class GoogleDriveService {
  private readonly logger = new Logger(GoogleDriveService.name);
  private drive: drive_v3.Drive | null = null;
  private defaultFolderId: string | null = null;

  constructor(private readonly configService: ConfigService) {
    this.initDriveClient();
  }

  private initDriveClient(): void {
    const rawFolderId = this.configService.get<string>('backup.google.folderId') || null;
    this.defaultFolderId = this.extractFolderId(rawFolderId);

    let refreshToken = this.configService.get<string>('backup.google.refreshToken');
    if (refreshToken) {
      refreshToken = refreshToken.trim().replace(/^"|"$/g, '');
      if (!refreshToken.startsWith('1//') && refreshToken.startsWith('0')) {
        refreshToken = `1//${refreshToken}`;
      }
    }
    const clientId = this.configService.get<string>('backup.google.clientId');
    const clientSecret = this.configService.get<string>('backup.google.clientSecret');

    // Option 1: User OAuth 2.0 (Uses user's 15GB free Google Drive storage directly - avoids Service Account 0-byte quota error!)
    if (refreshToken && clientId && clientSecret) {
      try {
        const oauth2Client = new auth.OAuth2(clientId, clientSecret);
        oauth2Client.setCredentials({ refresh_token: refreshToken });
        this.drive = drive({ version: 'v3', auth: oauth2Client });
        this.logger.log('Google Drive API client initialized with User OAuth 2.0 (Using personal 15GB Drive storage).');
        return;
      } catch (err: any) {
        this.logger.error(`Failed to initialize Google Drive OAuth2 Client: ${err.message}`, err.stack);
      }
    }

    // Option 2: Service Account OAuth 2.0 (For Google Workspace Shared Drives or Domain-Wide Delegation)
    const clientEmail = this.configService.get<string>('backup.google.clientEmail');
    let privateKey = this.configService.get<string>('backup.google.privateKey');

    if (!clientEmail || !privateKey) {
      this.logger.warn(
        'Google credentials not provided. Provide GOOGLE_REFRESH_TOKEN (User OAuth) or GOOGLE_SERVICE_ACCOUNT_EMAIL (Service Account).',
      );
      return;
    }

    try {
      // Normalize escaped newlines in PEM string
      if (privateKey.includes('\\n')) {
        privateKey = privateKey.replace(/\\n/g, '\n');
      }

      const googleAuth = new auth.GoogleAuth({
        credentials: {
          client_email: clientEmail,
          private_key: privateKey,
        },
        scopes: ['https://www.googleapis.com/auth/drive'],
      });

      this.drive = drive({ version: 'v3', auth: googleAuth });
      this.logger.log('Google Drive API client initialized with Service Account OAuth 2.0.');
    } catch (err: any) {
      this.logger.error(`Failed to initialize Google Drive client: ${err.message}`, err.stack);
    }
  }

  private getDrive(): drive_v3.Drive {
    if (!this.drive) {
      this.initDriveClient();
    }
    if (!this.drive) {
      throw new InternalServerErrorException(
        'Google Drive Service Account is not configured. Please supply GOOGLE_SERVICE_ACCOUNT_EMAIL and GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY in .env.',
      );
    }
    return this.drive;
  }

  /**
   * Uploads an encrypted backup file to Google Drive.
   */
  async uploadFile(
    localFilePath: string,
    destinationFileName: string,
    customFolderId?: string,
  ): Promise<DriveUploadResponse> {
    const drive = this.getDrive();
    const folderId = customFolderId || this.defaultFolderId;

    if (!fs.existsSync(localFilePath)) {
      throw new BadRequestException(`Local backup file not found at: ${localFilePath}`);
    }

    const fileStream = fs.createReadStream(localFilePath);
    const stats = fs.statSync(localFilePath);

    try {
      const response = await drive.files.create({
        requestBody: {
          name: destinationFileName,
          parents: folderId ? [folderId] : undefined,
          description: 'Edunova Automated Production PostgreSQL Backup (AES-256-GCM Encrypted)',
        },
        media: {
          mimeType: 'application/octet-stream',
          body: fileStream,
        },
        fields: 'id, name, size, webViewLink, createdTime',
        supportsAllDrives: true,
      });

      const fileData = response.data;
      if (!fileData.id) {
        throw new Error('Google Drive API returned empty file ID after upload.');
      }

      this.logger.log(
        `Successfully uploaded encrypted backup [${destinationFileName}] to Google Drive. File ID: ${fileData.id}`,
      );

      return {
        fileId: fileData.id,
        name: fileData.name || destinationFileName,
        sizeBytes: fileData.size ? parseInt(fileData.size, 10) : stats.size,
        webViewLink: fileData.webViewLink ?? undefined,
      };
    } catch (err: any) {
      this.logger.error(`Google Drive upload failed: ${err.message}`, err.stack);
      throw new InternalServerErrorException(`Google Drive upload error: ${err.message}`);
    }
  }

  /**
   * Permanently deletes a backup file from Google Drive.
   */
  async deleteFile(fileId: string): Promise<boolean> {
    const drive = this.getDrive();

    try {
      await drive.files.delete({
        fileId,
        supportsAllDrives: true,
      });
      this.logger.log(`Deleted backup file [${fileId}] from Google Drive.`);
      return true;
    } catch (err: any) {
      // 404 indicates file was already deleted manually in Google Drive
      if (err.status === 404 || err.code === 404) {
        this.logger.warn(`Google Drive file [${fileId}] was not found or already deleted.`);
        return true;
      }
      this.logger.error(`Failed to delete file [${fileId}] from Google Drive: ${err.message}`);
      throw new InternalServerErrorException(
        `Failed to delete file from Google Drive: ${err.message}`,
      );
    }
  }

  /**
   * Streams a backup file from Google Drive (e.g. for decryption, verification or download).
   */
  async downloadStream(fileId: string): Promise<Readable> {
    const drive = this.getDrive();

    try {
      const response = await drive.files.get(
        {
          fileId,
          alt: 'media',
          supportsAllDrives: true,
        },
        { responseType: 'stream' },
      );

      return response.data as Readable;
    } catch (err: any) {
      this.logger.error(`Failed to download stream for file [${fileId}]: ${err.message}`);
      throw new InternalServerErrorException(
        `Failed to download backup stream from Google Drive: ${err.message}`,
      );
    }
  }

  /**
   * Validates service account connectivity and folder access.
   */
  async testConnection(): Promise<{ connected: boolean; folderAccessible: boolean; message: string }> {
    try {
      const drive = this.getDrive();
      const about = await drive.about.get({ fields: 'user' });

      let folderAccessible = false;
      if (this.defaultFolderId) {
        try {
          const folder = await drive.files.get({
            fileId: this.defaultFolderId,
            fields: 'id, name, mimeType',
            supportsAllDrives: true,
          });
          folderAccessible = folder.data.mimeType === 'application/vnd.google-apps.folder';
        } catch {
          folderAccessible = false;
        }
      }

      return {
        connected: !!about.data.user,
        folderAccessible,
        message: 'Google Drive Service Account authenticated successfully.',
      };
    } catch (err: any) {
      return {
        connected: false,
        folderAccessible: false,
        message: err.message,
      };
    }
  }

  /**
   * Sanitizes folder ID by stripping out full URLs (e.g. https://drive.google.com/drive/folders/ID)
   */
  private extractFolderId(rawIdOrUrl: string | null): string | null {
    if (!rawIdOrUrl) return null;
    const trimmed = rawIdOrUrl.trim().replace(/^"|"$/g, '');
    const match = trimmed.match(/folders\/([a-zA-Z0-9_-]+)/);
    if (match && match[1]) {
      return match[1];
    }
    return trimmed;
  }
}

