import {
  Controller,
  Get,
  HttpStatus,
  ParseFilePipe,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { FileInterceptor } from '@nestjs/platform-express';
import 'multer';
import { UploaderService } from './uploader.service.js';
import { DynamicMediaValidator } from './validators/dynamic-media.validator.js';

@Controller('uploader')
export class UploaderController {
  constructor(private readonly uploaderService: UploaderService) {}

  @Public()
  @Post('upload')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: {
        fileSize: 100 * 1024 * 1024, // 100MB maximum upload limit for Multer
      },
    }),
  )
  async uploadFile(
    @UploadedFile(
      new ParseFilePipe({
        validators: [
          new DynamicMediaValidator({
            maxImageSize: 10 * 1024 * 1024, // Images: max 10MB
            maxPdfSize: 10 * 1024 * 1024, // PDFs: max 10MB
            maxVideoSize: 100 * 1024 * 1024, // Videos: max 100MB
          }),
        ],
        errorHttpStatusCode: HttpStatus.UNPROCESSABLE_ENTITY,
      }),
    )
    file: Express.Multer.File,
  ) {
    const result = await this.uploaderService.uploadFile(file);
    return {
      message: 'File uploaded successfully',
      data: result,
    };
  }

  /**
   * Endpoint to retrieve a secure signature for direct client-to-Cloudinary uploads.
   * Highly recommended for large videos (20MB-100MB) to prevent server timeout.
   */
  @Public()
  @Get('signature')
  getUploadSignature(@Query('folder') folder?: string) {
    const signatureData = this.uploaderService.getUploadSignature(folder);
    return {
      message: 'Upload signature generated successfully',
      data: signatureData,
    };
  }
}
