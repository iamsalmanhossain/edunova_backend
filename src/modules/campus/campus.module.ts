import { Module } from '@nestjs/common';
import { CampusController } from './campus.controller.js';
import { CampusService } from './campus.service.js';
import { PrismaModule } from '../../core/prisma/prisma.module.js';
import { UploaderModule } from '../uploader/uploader.module.js';

@Module({
  imports: [PrismaModule, UploaderModule],
  controllers: [CampusController],
  providers: [CampusService],
  exports: [CampusService],
})
export class CampusModule {}
