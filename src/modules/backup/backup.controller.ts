import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { Throttle } from '@nestjs/throttler';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request, Response } from 'express';
import 'multer';
import { BackupService } from './services/backup.service.js';
import { GoogleDriveService } from './services/google-drive.service.js';
import { SuperAdminGuard } from './guards/super-admin.guard.js';
import { AdminPolicy } from '../authorization/policies/admin.policy.js';
import { QueryBackupDto } from './dto/query-backup.dto.js';
import { UpdateBackupDto } from './dto/update-backup.dto.js';
import { BackupTriggerType } from '@prisma/client';
import type { AuthenticatedUserContext } from '../auth/auth.constants.js';

@Can(AdminPolicy, 'manageBackups')
@UseGuards(SuperAdminGuard)
@Controller('backups')
export class BackupController {
  constructor(
    private readonly backupService: BackupService,
    private readonly googleDriveService: GoogleDriveService,
  ) {}

  /**
   * 1. View Backup History (Paginated)
   * Access: SUPER_ADMIN only
   */
  @Get()
  async getBackupHistory(@Query() query: QueryBackupDto) {
    return this.backupService.findAll(query);
  }

  /**
   * Test Google Drive Service Account status and folder connectivity.
   */
  @Get('google-drive/test')
  async testGoogleDrive() {
    return this.googleDriveService.testConnection();
  }

  /**
   * 2. Manual Backup Trigger
   * Rate Limit: Maximum 2 requests per 5 minutes to prevent DDoS or storage exhaustion.
   * Access: SUPER_ADMIN only
   */
  @Throttle({
    default: {
      limit: 2,
      ttl: 300000,
    },
  })
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async triggerManualBackup(
    @CurrentUser() caller: AuthenticatedUserContext,
    @Req() req: Request,
  ) {
    return this.backupService.executeBackup({
      triggeredBy: BackupTriggerType.MANUAL,
      userId: caller.id,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
  }

  /**
   * 3. Import and restore an uploaded .sql or .sql.enc backup file.
   * Access: SUPER_ADMIN only
   */
  @Post('import')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: {
        fileSize: 150 * 1024 * 1024, // 150MB maximum upload limit
      },
    }),
  )
  async importBackupFile(
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() caller: AuthenticatedUserContext,
    @Req() req: Request,
  ) {
    return this.backupService.importAndRestoreFromFile(
      file,
      caller.id,
      req.ip,
      req.headers['user-agent'],
    );
  }

  /**
   * 4. Restore database from an existing archive stored in Google Drive.
   * Access: SUPER_ADMIN only
   */
  @Post(':id/restore')
  async restoreFromArchive(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() caller: AuthenticatedUserContext,
    @Req() req: Request,
  ) {
    return this.backupService.restoreFromArchive(
      id,
      caller.id,
      req.ip,
      req.headers['user-agent'],
    );
  }

  /**
   * 5. Download backup file directly (encrypted or decrypted on demand).
   * Access: SUPER_ADMIN only
   */
  @Get(':id/download')
  async downloadBackup(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('decrypted') decryptedStr: string,
    @Res() res: Response,
  ) {
    const isDecrypted = decryptedStr === 'true';
    const download = await this.backupService.getDownloadStream(id, isDecrypted);

    res.setHeader('Content-Type', download.contentType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${download.fileName}"`,
    );

    download.stream.pipe(res);
  }

  /**
   * Fetch details of a single backup record.
   * Access: SUPER_ADMIN only
   */
  @Get(':id')
  async getBackupById(@Param('id', ParseUUIDPipe) id: string) {
    return this.backupService.findOne(id);
  }

  /**
   * Manual Update of backup metadata/notes.
   * Access: SUPER_ADMIN only
   */
  @Patch(':id')
  async updateBackupMetadata(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateBackupDto,
    @CurrentUser() caller: AuthenticatedUserContext,
    @Req() req: Request,
  ) {
    return this.backupService.updateMetadata(
      id,
      dto,
      caller.id,
      req.ip,
      req.headers['user-agent'],
    );
  }

  /**
   * Manual Deletion of a specific backup from Google Drive and DB.
   * Access: SUPER_ADMIN only
   */
  @Delete(':id')
  async deleteBackup(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() caller: AuthenticatedUserContext,
    @Req() req: Request,
  ) {
    return this.backupService.deleteBackup(
      id,
      caller.id,
      req.ip,
      req.headers['user-agent'],
    );
  }

  /**
   * Verify Backup Integrity
   * Access: SUPER_ADMIN only
   */
  @Post(':id/verify')
  async verifyBackupIntegrity(@Param('id', ParseUUIDPipe) id: string) {
    return this.backupService.verifyBackupIntegrity(id);
  }
}
