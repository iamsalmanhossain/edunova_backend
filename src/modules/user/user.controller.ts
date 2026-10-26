import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { Request } from 'express';
import { UserService } from './user.service.js';
import { StudentPolicy } from '../authorization/policies/student.policy.js';
import { TeacherPolicy } from '../authorization/policies/teacher.policy.js';
import { AdminPolicy } from '../authorization/policies/admin.policy.js';
import { UpdateUserProfileDto } from './dto/update-user-profile.dto.js';
import { QueryUsersDto } from './dto/query-users.dto.js';
import type { AuthenticatedUserContext } from '../auth/auth.constants.js';

@Controller(['dashboard/users', 'users'])
export class UserController {
  constructor(
    private readonly userService: UserService,
    private readonly studentPolicy: StudentPolicy,
    private readonly teacherPolicy: TeacherPolicy,
    private readonly adminPolicy: AdminPolicy,
  ) {}

  /**
   * Get authenticated user's own profile (student or teacher)
   */
  @Can.Anyone()
  @Get(['profile', 'me/profile'])
  async getMyProfile(@CurrentUser() caller: AuthenticatedUserContext) {
    return this.userService.findOne(caller.id);
  }

  /**
   * Update authenticated user's own profile (student or teacher)
   */
  @Can.Anyone()
  @Patch(['profile', 'me/profile'])
  async updateMyProfile(
    @CurrentUser() caller: AuthenticatedUserContext,
    @Body() dto: UpdateUserProfileDto,
    @Req() req: Request,
  ) {
    return this.userService.updateProfile(
      caller.id,
      dto,
      req.ip,
      req.headers['user-agent'],
    );
  }

  @Can.Anyone()
  @Post(['profile', 'me/profile'])
  async updateMyProfilePost(
    @CurrentUser() caller: AuthenticatedUserContext,
    @Body() dto: UpdateUserProfileDto,
    @Req() req: Request,
  ) {
    return this.userService.updateProfile(
      caller.id,
      dto,
      req.ip,
      req.headers['user-agent'],
    );
  }

  @Can.Anyone()
  @Put(['profile', 'me/profile'])
  async updateMyProfilePut(
    @CurrentUser() caller: AuthenticatedUserContext,
    @Body() dto: UpdateUserProfileDto,
    @Req() req: Request,
  ) {
    return this.userService.updateProfile(
      caller.id,
      dto,
      req.ip,
      req.headers['user-agent'],
    );
  }

  /**
   * List students (Teachers and Admins can view students in their institute)
   */
  @Can.Anyone()
  @Get('students')
  async listStudents(
    @CurrentUser() caller: AuthenticatedUserContext,
    @Query() query: QueryUsersDto,
  ) {
    // Only Teachers and Admins can browse students
    if (caller.role === 'STUDENT') {
      throw new ForbiddenException('Students are not authorized to browse student directories');
    }

    // STRICT TEACHER BOUNDARY:
    // A teacher can ONLY see students from their OWN institute, department, and shift!
    if (caller.role === 'TEACHER') {
      if (!caller.teacherProfile?.departmentId || !caller.teacherProfile?.shift) {
        throw new ForbiddenException('Teacher profile is not assigned to a department or shift');
      }
      query.instituteId = caller.instituteId;
      query.departmentId = caller.teacherProfile.departmentId;
      query.shift = caller.teacherProfile.shift as any;
    }

    // Enforce institute scoping for non-SUPER_ADMIN
    const instituteId =
      caller.role === 'SUPER_ADMIN' ? query.instituteId : caller.instituteId;

    return this.userService.listStudents(query, instituteId);
  }

  /**
   * List approved teachers in institute
   */
  @Can.Anyone()
  @Get('teachers')
  async listTeachers(
    @CurrentUser() caller: AuthenticatedUserContext,
    @Query() query: QueryUsersDto,
  ) {
    const instituteId =
      caller.role === 'SUPER_ADMIN' ? query.instituteId : caller.instituteId;

    return this.userService.listTeachers(query, instituteId);
  }

  /**
   * View user profile by ID
   */
  @Can(StudentPolicy, 'readProfile')
  @Get(':id')
  async findOne(
    @Param('id') id: string,
    @CurrentUser() caller: AuthenticatedUserContext,
  ) {
    if (!this.studentPolicy.readProfile(caller, id)) {
      throw new ForbiddenException('You are not authorized to view this user profile');
    }

    return this.userService.findOne(id);
  }

  /**
   * Admin updates user profile by ID
   */
  @Can(AdminPolicy, 'manageUsers')
  @Patch(':id')
  async updateUserById(
    @Param('id') id: string,
    @Body() dto: UpdateUserProfileDto,
    @Req() req: Request,
  ) {
    return this.userService.updateProfile(
      id,
      dto,
      req.ip,
      req.headers['user-agent'],
    );
  }

  @Can(AdminPolicy, 'manageUsers')
  @Put(':id')
  async updateUserByIdPut(
    @Param('id') id: string,
    @Body() dto: UpdateUserProfileDto,
    @Req() req: Request,
  ) {
    return this.userService.updateProfile(
      id,
      dto,
      req.ip,
      req.headers['user-agent'],
    );
  }

  @Can(AdminPolicy, 'manageUsers')
  @Post(':id')
  async updateUserByIdPost(
    @Param('id') id: string,
    @Body() dto: UpdateUserProfileDto,
    @Req() req: Request,
  ) {
    return this.userService.updateProfile(
      id,
      dto,
      req.ip,
      req.headers['user-agent'],
    );
  }
}
