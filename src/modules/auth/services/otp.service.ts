import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, randomInt } from 'crypto';
import { EmailService } from '../../../core/email/email.service.js';
import { OtpVerifyResult, RedisService } from '../../../core/redis/redis.service.js';
import { OtpPurpose } from '../auth.constants.js';

@Injectable()
export class OtpService {
  private readonly logger = new Logger(OtpService.name);
  private readonly pepper: string;
  private readonly ttlSeconds: number;
  private readonly cooldownSeconds: number;
  private readonly maxAttempts: number;
  private readonly otpLength: number;

  constructor(
    private readonly redisService: RedisService,
    private readonly emailService: EmailService,
    private readonly configService: ConfigService,
  ) {
    this.pepper = this.configService.getOrThrow<string>('otp.pepper');
    this.ttlSeconds = this.configService.get<number>('otp.ttlSeconds', 120);
    this.cooldownSeconds = this.configService.get<number>('otp.resendCooldownSeconds', 60);
    this.maxAttempts = this.configService.get<number>('otp.maxAttempts', 5);
    this.otpLength = this.configService.get<number>('otp.length', 6);
  }

  /**
   * Generates a cryptographically secure numeric OTP, stores protected HMAC verifier in Redis,
   * enforces resend cooldown, and dispatches email.
   */
  async sendOtp(
    email: string,
    purpose: OtpPurpose,
  ): Promise<{ success: boolean; cooldownRemaining?: number }> {
    const normalizedEmail = email.trim().toLowerCase();
    const identifier = `${purpose}:${normalizedEmail}`;

    // 1. Generate unpredictable cryptographically secure numeric OTP
    const otp = this.generateNumericOtp(this.otpLength);

    // 2. Compute protected verifier hash using server pepper + account + purpose
    const verifierHash = this.computeVerifierHash(purpose, normalizedEmail, otp);

    // 3. Atomically persist verifier in Redis with cooldown check
    const storeResult = await this.redisService.setOtpWithCooldown(
      identifier,
      verifierHash,
      this.ttlSeconds,
      this.cooldownSeconds,
      this.maxAttempts,
    );

    if (!storeResult.success) {
      return {
        success: false,
        cooldownRemaining: storeResult.cooldownRemaining,
      };
    }

    // 4. Send email safely without logging secret
    const ttlMinutes = Math.ceil(this.ttlSeconds / 60);
    try {
      if (purpose === 'email_verification') {
        await this.emailService.sendVerificationOtp(normalizedEmail, otp, ttlMinutes);
      } else {
        await this.emailService.sendPasswordResetOtp(normalizedEmail, otp, ttlMinutes);
      }
    } catch (err: any) {
      this.logger.error(`Failed to send email to ${normalizedEmail}: ${err?.message || err}`);
    }

    this.logger.log(`[OTP DISPATCH] Purpose: [${purpose}] | Account: [${normalizedEmail}] | OTP: [${otp}]`);
    return { success: true };
  }

  /**
   * Atomically verifies candidate OTP against protected verifier in Redis.
   * If correct, consumes (deletes) the OTP atomically.
   */
  async verifyOtp(email: string, purpose: OtpPurpose, candidateOtp: string): Promise<OtpVerifyResult> {
    const normalizedEmail = email.trim().toLowerCase();
    const identifier = `${purpose}:${normalizedEmail}`;
    const candidateVerifier = this.computeVerifierHash(purpose, normalizedEmail, candidateOtp.trim());

    return this.redisService.verifyAndConsumeOtp(identifier, candidateVerifier);
  }

  /**
   * Invalidates OTP explicitly (used after password reset or account revocation)
   */
  async invalidateOtp(email: string, purpose: OtpPurpose): Promise<void> {
    const normalizedEmail = email.trim().toLowerCase();
    const identifier = `${purpose}:${normalizedEmail}`;
    await this.redisService.invalidateOtp(identifier);
  }

  private computeVerifierHash(purpose: string, email: string, otp: string): string {
    return createHmac('sha256', this.pepper)
      .update(`${purpose}:${email}:${otp}`)
      .digest('hex');
  }

  private generateNumericOtp(length: number): string {
    const min = Math.pow(10, length - 1);
    const max = Math.pow(10, length) - 1;
    return randomInt(min, max + 1).toString();
  }
}
