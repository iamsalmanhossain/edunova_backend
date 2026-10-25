import { Module } from '@nestjs/common';
import { UserService } from './user.service.js';
import { UserController } from './user.controller.js';
import { StudentPolicy } from '../authorization/policies/student.policy.js';
import { TeacherPolicy } from '../authorization/policies/teacher.policy.js';
import { AdminPolicy } from '../authorization/policies/admin.policy.js';

@Module({
  controllers: [UserController],
  providers: [UserService, StudentPolicy, TeacherPolicy, AdminPolicy],
  exports: [UserService],
})
export class UserModule {}
