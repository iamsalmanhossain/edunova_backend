import { ConfigService } from '@nestjs/config';
import { v2 as cloudinary } from 'cloudinary';

export const CLOUDINARY = 'CLOUDINARY';

export const CloudinaryProvider = {
  provide: CLOUDINARY,
  inject: [ConfigService],
  useFactory: (configService: ConfigService) => {
    return cloudinary.config({
      cloud_name:
        configService.get<string>('cloudinary.cloudName') ||
        configService.get<string>('CLOUDINARY_CLOUD_NAME'),
      api_key:
        configService.get<string>('cloudinary.apiKey') ||
        configService.get<string>('CLOUDINARY_API_KEY'),
      api_secret:
        configService.get<string>('cloudinary.apiSecret') ||
        configService.get<string>('CLOUDINARY_API_SECRET'),
      secure: true,
      timeout: 600000, // 10 minutes timeout for large file/video uploads
    });
  },
};
