import { Global, Module } from '@nestjs/common';
import { AuthorizationModule as NestAuthorizationModule } from '@nestjs/authorization';
import { StudentPolicy } from './policies/student.policy.js';
import { TeacherPolicy } from './policies/teacher.policy.js';
import { AdminPolicy } from './policies/admin.policy.js';

@Global()
@Module({
  imports: [NestAuthorizationModule.forRoot()],
  providers: [StudentPolicy, TeacherPolicy, AdminPolicy],
  exports: [NestAuthorizationModule, StudentPolicy, TeacherPolicy, AdminPolicy],
})
export class AuthorizationModule {}
