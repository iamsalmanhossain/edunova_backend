import { IsNotEmpty, IsUUID } from 'class-validator';

export class AssignDepartmentDto {
  @IsUUID('4', { message: 'departmentId must be a valid UUID' })
  @IsNotEmpty()
  departmentId: string;
}
