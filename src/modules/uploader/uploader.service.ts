import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import {
  UploadApiErrorResponse,
  UploadApiResponse,
  v2 as cloudinary,
} from 'cloudinary';
import 'multer';
import streamifier from 'streamifier';

export interface CloudinaryUploadResult {
  publicId: string;
  url: string;
  secureUrl: string;
  format: string;
  resourceType: string;
  bytes: number;
}

@Injectable()
export class UploaderService {
  private readonly logger = new Logger(UploaderService.name);

  /**
   * Uploads an in-memory file buffer (Image or PDF) directly to Cloudinary.
   *
   * @param file Express.Multer.File object from memoryStorage
   * @param folder Optional subfolder in Cloudinary (defaults to 'edunova_uploads')
   */
  async uploadFile(
    file: Express.Multer.File,
    folder: string = 'edunova_uploads',
  ): Promise<CloudinaryUploadResult> {
    if (!file || !file.buffer) {
      throw new BadRequestException('No file provided or file buffer is empty');
    }

    return new Promise<CloudinaryUploadResult>((resolve, reject) => {
      const uploadStream = cloudinary.uploader.upload_stream(
        {
          folder,
          resource_type: 'auto', // Accepts images, PDFs, raw documents, etc.
          chunk_size: 6000000, // 6MB chunk size for reliable video streaming
          use_filename: true,
          unique_filename: true,
          overwrite: false,
        },
        (error?: UploadApiErrorResponse, result?: UploadApiResponse) => {
          if (error) {
            this.logger.error(`Cloudinary upload failed: ${error.message}`, error);
            return reject(
              new InternalServerErrorException(
                `Failed to upload file to Cloudinary: ${error.message}`,
              ),
            );
          }

          if (!result) {
            this.logger.error('Cloudinary upload returned an empty response');
            return reject(
              new InternalServerErrorException('Cloudinary upload returned empty response'),
            );
          }

          resolve({
            publicId: result.public_id,
            url: result.url,
            secureUrl: result.secure_url,
            format: result.format,
            resourceType: result.resource_type,
            bytes: result.bytes,
          });
        },
      );

      streamifier.createReadStream(file.buffer).pipe(uploadStream);
    });
  }

  /**
   * Deletes a file from Cloudinary by its public ID.
   */
  async deleteFile(
    publicId: string,
    resourceType: 'image' | 'raw' | 'video' = 'image',
  ): Promise<any> {
    try {
      return await cloudinary.uploader.destroy(publicId, {
        resource_type: resourceType,
      });
    } catch (error: any) {
      this.logger.error(`Failed to delete Cloudinary file: ${error.message}`);
      throw new InternalServerErrorException(
        `Failed to delete asset from Cloudinary: ${error.message}`,
      );
    }
  }

  /**
   * Generates a signed upload signature for direct client-to-Cloudinary uploads.
   * This completely eliminates server timeouts and heavy RAM consumption for large video files.
   */
  getUploadSignature(folder: string = 'edunova_uploads') {
    const timestamp = Math.round(new Date().getTime() / 1000);
    const config = cloudinary.config();

    const paramsToSign = {
      folder,
      timestamp,
    };

    const signature = cloudinary.utils.api_sign_request(
      paramsToSign,
      config.api_secret as string,
    );

    return {
      signature,
      timestamp,
      cloudName: config.cloud_name,
      apiKey: config.api_key,
      folder,
    };
  }
}
