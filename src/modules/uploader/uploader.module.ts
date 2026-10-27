import { Module } from '@nestjs/common';
import { CloudinaryProvider } from './cloudinary.provider.js';
import { UploaderController } from './uploader.controller.js';
import { UploaderService } from './uploader.service.js';

@Module({
  controllers: [UploaderController],
  providers: [CloudinaryProvider, UploaderService],
  exports: [CloudinaryProvider, UploaderService],
})
export class UploaderModule {}
