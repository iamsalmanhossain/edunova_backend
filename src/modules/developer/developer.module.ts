import { Module } from '@nestjs/common';
import { DeveloperController } from './developer.controller.js';
import { DeveloperService } from './developer.service.js';
import { UploaderModule } from '../uploader/uploader.module.js';

@Module({
  imports: [UploaderModule],
  controllers: [DeveloperController],
  providers: [DeveloperService],
  exports: [DeveloperService],
})
export class DeveloperModule {}
