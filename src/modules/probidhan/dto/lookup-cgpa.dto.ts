import { IsNotEmpty, IsString } from 'class-validator';

export class LookupCgpaQueryDto {
  @IsString()
  @IsNotEmpty({ message: 'rollNo is required' })
  rollNo!: string;
}
