import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';

import configuration from './core/config/configuration.js';
import { validateEnvironment } from './core/config/env.validation.js';

import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';

import { PrismaModule } from './core/prisma/prisma.module.js';
import { RedisModule } from './core/redis/redis.module.js';
import { EmailModule } from './core/email/email.module.js';
import { AuditModule } from './core/audit/audit.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { AuthorizationModule } from './modules/authorization/authorization.module.js';
import { UserModule } from './modules/user/user.module.js';
import { InstituteModule } from './modules/institute/institute.module.js';
import { DepartmentModule } from './modules/department/department.module.js';
import { SubjectModule } from './modules/subject/subject.module.js';
import { DashboardModule } from './modules/dashboard/dashboard.module.js';
import { UploaderModule } from './modules/uploader/uploader.module.js';
import { BackupModule } from './modules/backup/backup.module.js';
import { InstitutionStaffModule } from './modules/institution-staff/institution-staff.module.js';
import { AboutModule } from './modules/about/about.module.js';
import { CampusModule } from './modules/campus/campus.module.js';
import { DeveloperModule } from './modules/developer/developer.module.js';
import { SyncModule } from './modules/sync/sync.module.js';
import { ProbidhanModule } from './modules/probidhan/probidhan.module.js';
import { AppLinkModule } from './modules/app-link/app-link.module.js';

import { GlobalExceptionFilter } from './common/filters/http-exception.filter.js';
import { TransformInterceptor } from './common/interceptors/transform.interceptor.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
      validate: validateEnvironment,
    }),
    ThrottlerModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        throttlers: [
          {
            name: 'default',
            ttl: config.get<number>('throttle.ttlSeconds', 60) * 1000,
            limit: config.get<number>('throttle.limit', 100),
          },
        ],
      }),
    }),
    PrismaModule,
    RedisModule,
    EmailModule,
    AuditModule,
    AuthModule,
    AuthorizationModule,
    UserModule,
    InstituteModule,
    DepartmentModule,
    SubjectModule,
    DashboardModule,
    UploaderModule,
    BackupModule,
    InstitutionStaffModule,
    AboutModule,
    CampusModule,
    DeveloperModule,
    SyncModule,
    ProbidhanModule,
    AppLinkModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_FILTER,
      useClass: GlobalExceptionFilter,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: TransformInterceptor,
    },
  ],
})
export class AppModule {}
