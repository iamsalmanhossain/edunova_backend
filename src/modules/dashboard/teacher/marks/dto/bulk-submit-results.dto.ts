import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, ValidateNested } from 'class-validator';
import { SubmitResultDto } from './submit-result.dto.js';

export class BulkSubmitResultsDto {
  @IsArray()
  @ArrayMinSize(1, { message: 'At least one exam result must be provided' })
  @ValidateNested({ each: true })
  @Type(() => SubmitResultDto)
  results!: SubmitResultDto[];
}

