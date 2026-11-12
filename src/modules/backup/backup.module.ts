import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { BackupController } from './backup.controller.js';
import { BackupService } from './services/backup.service.js';
import { BackupCryptoService } from './services/backup-crypto.service.js';
import { GoogleDriveService } from './services/google-drive.service.js';
import { DatabaseDumpService } from './services/database-dump.service.js';
import { BackupSchedulerService } from './services/backup-scheduler.service.js';
import { SuperAdminGuard } from './guards/super-admin.guard.js';

@Module({
  imports: [ScheduleModule.forRoot()],
  controllers: [BackupController],
  providers: [
    BackupService,
    BackupCryptoService,
    GoogleDriveService,
    DatabaseDumpService,
    BackupSchedulerService,
    SuperAdminGuard,
  ],
  exports: [BackupService, GoogleDriveService, BackupCryptoService],
})
export class BackupModule {}

