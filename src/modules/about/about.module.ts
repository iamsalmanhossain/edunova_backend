import { Module } from '@nestjs/common';
import { AboutController } from './about.controller.js';
import { AboutService } from './about.service.js';
import { PrismaModule } from '../../core/prisma/prisma.module.js';
import { UploaderModule } from '../uploader/uploader.module.js';

@Module({
  imports: [PrismaModule, UploaderModule],
  controllers: [AboutController],
  providers: [AboutService],
  exports: [AboutService],
})
export class AboutModule {}
