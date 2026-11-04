import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { CurrentUser, Public } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { AuthService } from './services/auth.service.js';
import { StudentRegisterDto } from './dto/student-register.dto.js';
import { ClaimStudentAccountDto } from './dto/claim-student-account.dto.js';
import { TeacherRegisterDto } from './dto/teacher-register.dto.js';
import { VerifyEmailOtpDto } from './dto/verify-email-otp.dto.js';
import { ResendEmailOtpDto } from './dto/resend-email-otp.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { RefreshTokenDto } from './dto/refresh-token.dto.js';
import { ForgotPasswordDto } from './dto/forgot-password.dto.js';
import { ResetPasswordDto } from './dto/reset-password.dto.js';
import type { AuthenticatedUserContext } from './auth.constants.js';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Get('check-roll')
  async checkStudentRoll(
    @Query('departmentId') departmentId: string,
    @Query('shift') shift: string,
    @Query('rollNo') rollNo: string,
  ) {
    return this.authService.checkStudentRoll(departmentId, shift, rollNo);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post(['claim-account', 'student/claim-account'])
  @HttpCode(HttpStatus.OK)
  async claimStudentAccount(@Body() dto: ClaimStudentAccountDto, @Req() req: Request) {
    return this.authService.claimStudentAccount(dto, req.ip, req.headers['user-agent']);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('register/student')
  @HttpCode(HttpStatus.CREATED)
  async registerStudent(@Body() dto: StudentRegisterDto, @Req() req: Request) {
    return this.authService.registerStudent(dto, req.ip, req.headers['user-agent']);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('register/teacher')
  @HttpCode(HttpStatus.CREATED)
  async registerTeacher(@Body() dto: TeacherRegisterDto, @Req() req: Request) {
    return this.authService.registerTeacher(dto, req.ip, req.headers['user-agent']);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  async verifyEmail(@Body() dto: VerifyEmailOtpDto, @Req() req: Request) {
    return this.authService.verifyEmail(dto, req.ip, req.headers['user-agent']);
  }

  @Public()
  @Throttle({ default: { limit: 3, ttl: 60000 } })
  @Post('resend-email-otp')
  @HttpCode(HttpStatus.OK)
  async resendEmailOtp(@Body() dto: ResendEmailOtpDto) {
    return this.authService.resendEmailOtp(dto);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(@Body() dto: LoginDto, @Req() req: Request) {
    return this.authService.login(dto, req.ip, req.headers['user-agent']);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('administrator/login')
  @HttpCode(HttpStatus.OK)
  async adminLogin(@Body() dto: LoginDto, @Req() req: Request) {
    return this.authService.loginAdmin(dto, req.ip, req.headers['user-agent']);
  }

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(@Body() dto: RefreshTokenDto, @Req() req: Request) {
    return this.authService.refresh(dto.refreshToken, req.ip, req.headers['user-agent']);
  }

  @Can.Anyone()
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(
    @CurrentUser() user: AuthenticatedUserContext,
    @Body() body?: { refreshToken?: string },
  ) {
    return this.authService.logout(user, body?.refreshToken);
  }

  @Can.Anyone()
  @Post('logout-all')
  @HttpCode(HttpStatus.OK)
  async logoutAll(@CurrentUser() user: AuthenticatedUserContext) {
    return this.authService.logoutAll(user);
  }

  @Public()
  @Throttle({ default: { limit: 3, ttl: 60000 } })
  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  async forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.authService.forgotPassword(dto);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  async resetPassword(@Body() dto: ResetPasswordDto, @Req() req: Request) {
    return this.authService.resetPassword(dto, req.ip, req.headers['user-agent']);
  }

  @Can.Anyone()
  @Get('sessions')
  async getSessions(@CurrentUser() user: AuthenticatedUserContext) {
    return this.authService.getSessions(user.id);
  }

  @Can.Anyone()
  @Delete('sessions/:sessionId')
  @HttpCode(HttpStatus.OK)
  async revokeSession(
    @CurrentUser() user: AuthenticatedUserContext,
    @Param('sessionId') sessionId: string,
  ) {
    return this.authService.revokeSession(user.id, sessionId);
  }
}
