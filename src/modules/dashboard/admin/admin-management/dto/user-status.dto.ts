import { IsEnum, IsNotEmpty } from 'class-validator';

export enum AccountStatusDto {
  ACTIVE = 'ACTIVE',
  PENDING = 'PENDING',
  SUSPENDED = 'SUSPENDED',
  DEACTIVATED = 'DEACTIVATED',
}

export class UserStatusDto {
  @IsEnum(AccountStatusDto, { message: 'status must be ACTIVE, PENDING, SUSPENDED, or DEACTIVATED' })
  @IsNotEmpty()
  status: AccountStatusDto;
}
