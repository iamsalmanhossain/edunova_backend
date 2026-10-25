import { IsEmail, IsNotEmpty } from 'class-validator';

export class ResendEmailOtpDto {
  @IsEmail({}, { message: 'Must provide a valid email address' })
  @IsNotEmpty()
  email: string;
}
