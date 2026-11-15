import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import { Readable } from 'node:stream';

export interface DriveUploadResponse {
  fileId: string;
  name: string;
  sizeBytes: number;
  webViewLink?: string;
}

@Injectable()
export class GoogleDriveService {
  private readonly logger = new Logger(GoogleDriveService.name);
  private defaultFolderId: string | null = null;
  private cachedAccessToken: string | null = null;
  private tokenExpiresAt = 0;

  constructor(private readonly configService: ConfigService) {
    const rawFolderId = this.configService.get<string>('backup.google.folderId') || null;
    this.defaultFolderId = this.extractFolderId(rawFolderId);
  }

  /**
   * Retrieves a valid Google OAuth 2.0 Access Token with automatic caching and renewal.
   * Supports both User OAuth 2.0 (Refresh Token) and Service Account JWT.
   */
  private async getAccessToken(): Promise<string> {
    // Return valid cached token if available (with 60-second buffer)
    if (this.cachedAccessToken && Date.now() < this.tokenExpiresAt - 60000) {
      return this.cachedAccessToken;
    }

    let refreshToken = this.configService.get<string>('backup.google.refreshToken');
    if (refreshToken) {
      refreshToken = refreshToken.trim().replace(/^"|"$/g, '');
      if (!refreshToken.startsWith('1//') && refreshToken.startsWith('0')) {
        refreshToken = `1//${refreshToken}`;
      }
    }
    const clientId = this.configService.get<string>('backup.google.clientId');
    const clientSecret = this.configService.get<string>('backup.google.clientSecret');

    // 1. User OAuth 2.0 (Uses user's 15GB free Google Drive storage directly)
    if (refreshToken && clientId && clientSecret) {
      try {
        const body = new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          refresh_token: refreshToken,
          grant_type: 'refresh_token',
        });

        const res = await fetch('https://oauth2.googleapis.com/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: body.toString(),
        });

        const data = await res.json();
        if (!res.ok || !data.access_token) {
          throw new Error(data.error_description || data.error || `HTTP ${res.status}`);
        }

        this.cachedAccessToken = data.access_token;
        this.tokenExpiresAt = Date.now() + (Number(data.expires_in) || 3600) * 1000;
        return data.access_token;
      } catch (err: any) {
        this.logger.error(`User OAuth token refresh failed: ${err.message}`);
        throw new InternalServerErrorException(`Google OAuth error: ${err.message}`);
      }
    }

    // 2. Service Account OAuth 2.0 (Using Node.js native crypto RSA-SHA256 JWT assertion)
    const clientEmail = this.configService.get<string>('backup.google.clientEmail');
    let privateKey = this.configService.get<string>('backup.google.privateKey');

    if (clientEmail && privateKey) {
      try {
        if (privateKey.includes('\\n')) {
          privateKey = privateKey.replace(/\\n/g, '\n');
        }

        const now = Math.floor(Date.now() / 1000);
        const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
        const claimSet = Buffer.from(
          JSON.stringify({
            iss: clientEmail,
            scope: 'https://www.googleapis.com/auth/drive',
            aud: 'https://oauth2.googleapis.com/token',
            exp: now + 3600,
            iat: now,
          }),
        ).toString('base64url');

        const signer = crypto.createSign('RSA-SHA256');
        signer.update(`${header}.${claimSet}`);
        const signature = signer.sign(privateKey, 'base64url');
        const assertion = `${header}.${claimSet}.${signature}`;

        const body = new URLSearchParams({
          grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
          assertion,
        });

        const res = await fetch('https://oauth2.googleapis.com/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: body.toString(),
        });

        const data = await res.json();
        if (!res.ok || !data.access_token) {
          throw new Error(data.error_description || data.error || `HTTP ${res.status}`);
        }

        this.cachedAccessToken = data.access_token;
        this.tokenExpiresAt = Date.now() + (Number(data.expires_in) || 3600) * 1000;
        return data.access_token;
      } catch (err: any) {
        this.logger.error(`Service Account token assertion failed: ${err.message}`);
        throw new InternalServerErrorException(`Service Account OAuth error: ${err.message}`);
      }
    }

    throw new InternalServerErrorException(
      'Google credentials not provided. Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and GOOGLE_REFRESH_TOKEN in .env.',
    );
  }

  /**
   * Uploads an encrypted backup file to Google Drive using native multipart REST streaming.
   */
  async uploadFile(
    localFilePath: string,
    destinationFileName: string,
    customFolderId?: string,
  ): Promise<DriveUploadResponse> {
    const token = await this.getAccessToken();
    const folderId = customFolderId || this.defaultFolderId;

    if (!fs.existsSync(localFilePath)) {
      throw new BadRequestException(`Local backup file not found at: ${localFilePath}`);
    }

    const fileBuffer = await fs.promises.readFile(localFilePath);
    const boundary = `-------boundary_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    const metadata = {
      name: destinationFileName,
      parents: folderId ? [folderId] : undefined,
      description: 'Edunova Automated Production PostgreSQL Backup (AES-256-GCM Encrypted)',
    };

    const header = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n--${boundary}\r\nContent-Type: application/octet-stream\r\n\r\n`;
    const footer = `\r\n--${boundary}--`;

    const body = Buffer.concat([
      Buffer.from(header, 'utf-8'),
      fileBuffer,
      Buffer.from(footer, 'utf-8'),
    ]);

    try {
      const res = await fetch(
        'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,size,webViewLink&supportsAllDrives=true',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': `multipart/related; boundary=${boundary}`,
            'Content-Length': String(body.length),
          },
          body,
        },
      );

      const fileData = await res.json();
      if (!res.ok || !fileData.id) {
        const errMsg = fileData.error?.message || `HTTP ${res.status} ${res.statusText}`;
        throw new Error(errMsg);
      }

      this.logger.log(
        `Successfully uploaded encrypted backup [${destinationFileName}] to Google Drive. File ID: ${fileData.id}`,
      );

      return {
        fileId: fileData.id,
        name: fileData.name || destinationFileName,
        sizeBytes: fileData.size ? parseInt(fileData.size, 10) : fileBuffer.length,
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
    const token = await this.getAccessToken();

    try {
      const res = await fetch(
        `https://www.googleapis.com/drive/v3/files/${fileId}?supportsAllDrives=true`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        },
      );

      if (res.status === 404) {
        this.logger.warn(`Google Drive file [${fileId}] was not found or already deleted.`);
        return true;
      }

      if (!res.ok) {
        const errJson = await res.json().catch(() => null);
        throw new Error(errJson?.error?.message || `HTTP ${res.status}`);
      }

      this.logger.log(`Deleted backup file [${fileId}] from Google Drive.`);
      return true;
    } catch (err: any) {
      this.logger.error(`Failed to delete file [${fileId}] from Google Drive: ${err.message}`);
      throw new InternalServerErrorException(
        `Failed to delete file from Google Drive: ${err.message}`,
      );
    }
  }

  /**
   * Streams a backup file from Google Drive for decryption, verification, or direct download.
   */
  async downloadStream(fileId: string): Promise<Readable> {
    const token = await this.getAccessToken();

    try {
      const res = await fetch(
        `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media&supportsAllDrives=true`,
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );

      if (!res.ok || !res.body) {
        throw new Error(`HTTP ${res.status} ${res.statusText}`);
      }

      return Readable.fromWeb(res.body as any);
    } catch (err: any) {
      this.logger.error(`Failed to download stream for file [${fileId}]: ${err.message}`);
      throw new InternalServerErrorException(
        `Failed to download backup stream from Google Drive: ${err.message}`,
      );
    }
  }

  /**
   * Validates Google Drive connectivity and target backup folder accessibility.
   */
  async testConnection(): Promise<{ connected: boolean; folderAccessible: boolean; message: string }> {
    try {
      const token = await this.getAccessToken();

      const aboutRes = await fetch('https://www.googleapis.com/drive/v3/about?fields=user', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const about = await aboutRes.json();

      let folderAccessible = false;
      if (this.defaultFolderId) {
        try {
          const folderRes = await fetch(
            `https://www.googleapis.com/drive/v3/files/${this.defaultFolderId}?fields=id,name,mimeType&supportsAllDrives=true`,
            {
              headers: { Authorization: `Bearer ${token}` },
            },
          );
          const folder = await folderRes.json();
          folderAccessible = folder.mimeType === 'application/vnd.google-apps.folder';
        } catch {
          folderAccessible = false;
        }
      }

      return {
        connected: !!about.user,
        folderAccessible,
        message: 'Google Drive authenticated and target folder verified.',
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
