import { FileValidator } from '@nestjs/common';
import 'multer';

export interface DynamicMediaValidatorOptions {
  maxImageSize?: number;
  maxPdfSize?: number;
  maxVideoSize?: number;
}

export class DynamicMediaValidator extends FileValidator<DynamicMediaValidatorOptions> {
  private errorMessage = '';

  constructor(options?: DynamicMediaValidatorOptions) {
    super(options ?? {});
  }

  isValid(file?: Express.Multer.File): boolean {
    if (!file) {
      this.errorMessage = 'File is required';
      return false;
    }

    const maxImageSize = this.validationOptions?.maxImageSize ?? 10 * 1024 * 1024; // 10MB
    const maxPdfSize = this.validationOptions?.maxPdfSize ?? 10 * 1024 * 1024; // 10MB
    const maxVideoSize = this.validationOptions?.maxVideoSize ?? 100 * 1024 * 1024; // 100MB

    const allowedMimeRegex =
      /^(image\/(jpeg|png|webp)|application\/pdf|video\/(mp4|quicktime|webm))$/;

    if (!allowedMimeRegex.test(file.mimetype)) {
      this.errorMessage =
        'Unsupported file type. Only JPG, PNG, WEBP, PDF, MP4, MOV, and WEBM are allowed.';
      return false;
    }

    if (file.mimetype.startsWith('image/')) {
      if (file.size > maxImageSize) {
        const mb = Math.round(maxImageSize / (1024 * 1024));
        this.errorMessage = `Image size exceeds the maximum allowed limit of ${mb}MB`;
        return false;
      }
    } else if (file.mimetype === 'application/pdf') {
      if (file.size > maxPdfSize) {
        const mb = Math.round(maxPdfSize / (1024 * 1024));
        this.errorMessage = `PDF document size exceeds the maximum allowed limit of ${mb}MB`;
        return false;
      }
    } else if (file.mimetype.startsWith('video/')) {
      if (file.size > maxVideoSize) {
        const mb = Math.round(maxVideoSize / (1024 * 1024));
        this.errorMessage = `Video size exceeds the maximum allowed limit of ${mb}MB`;
        return false;
      }
    }

    return true;
  }

  buildErrorMessage(): string {
    return this.errorMessage || 'File validation failed';
  }
}
