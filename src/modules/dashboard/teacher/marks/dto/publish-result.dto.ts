import { IsEnum, IsNotEmpty } from 'class-validator';
import { ResultPublicationStatus } from '@prisma/client';

export class PublishResultDto {
  @IsEnum(ResultPublicationStatus)
  @IsNotEmpty()
  status!: ResultPublicationStatus;
}
