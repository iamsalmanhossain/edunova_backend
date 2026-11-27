import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AuthenticationModule } from '@nestjs/authentication';
import { AuthController } from './auth.controller.js';
import { AuthService } from './services/auth.service.js';
import { OtpService } from './services/otp.service.js';
import { PasswordHasherService } from './services/password-hasher.service.js';
import { RedisRefreshTokenStore } from './adapters/redis-refresh-token.store.js';
import { JwtAuthProvider } from './providers/jwt-auth.provider.js';

@Module({
  imports: [
    AuthenticationModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        accessToken: {
          key: config.getOrThrow<string>('auth.accessTokenSecret'),
          alg: 'HS256',
          issuer: config.get<string>('auth.issuer', 'edunova-backend'),
          audience: config.get<string>('auth.audience', 'edunova-frontend'),
          ttl: (config.get<string>('auth.accessTokenTtl', '15m') as any),
        },
        refreshToken: {
          ttl: (config.get<string>('auth.refreshTokenTtl', '30d') as any),
        },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    OtpService,
    PasswordHasherService,
    RedisRefreshTokenStore,
    JwtAuthProvider,
  ],
  exports: [AuthService, PasswordHasherService],
})
export class AuthModule {}
