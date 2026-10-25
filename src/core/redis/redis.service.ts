import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';

export interface OtpStoreResult {
  success: boolean;
  cooldownRemaining?: number;
}

export type OtpVerifyStatus =
  | 'SUCCESS'
  | 'INVALID'
  | 'EXPIRED_OR_NOT_FOUND'
  | 'MAX_ATTEMPTS_EXCEEDED';

export interface OtpVerifyResult {
  status: OtpVerifyStatus;
  remainingAttempts?: number;
}

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private client: Redis;
  private isConnected = false;

  constructor(private readonly configService: ConfigService) {}

  onModuleInit() {
    const redisUrl = this.configService.get<string>('redis.url', 'redis://127.0.0.1:6379');
    const keyPrefix = this.configService.get<string>('redis.keyPrefix', 'ims:');

    this.client = new Redis(redisUrl, {
      keyPrefix,
      lazyConnect: false,
      maxRetriesPerRequest: 3,
      retryStrategy: (times) => {
        const delay = Math.min(times * 100, 3000);
        return delay;
      },
    });

    this.client.on('connect', () => {
      this.isConnected = true;
      this.logger.log('Redis connected successfully');
    });

    this.client.on('error', (err) => {
      this.logger.error(`Redis connection error: ${err.message}`);
    });

    this.client.on('close', () => {
      this.isConnected = false;
      this.logger.warn('Redis connection closed');
    });
  }

  async onModuleDestroy() {
    if (this.client) {
      await this.client.quit();
      this.logger.log('Redis connection terminated');
    }
  }

  getClient(): Redis {
    return this.client;
  }

  get connected(): boolean {
    return this.isConnected;
  }

  /**
   * Atomically save OTP with cooldown enforcement
   * Lua returns:
   *   - 0: saved successfully
   *   - >0: cooldown seconds remaining
   */
  async setOtpWithCooldown(
    identifier: string,
    verifierHash: string,
    ttlSeconds: number,
    cooldownSeconds: number,
    maxAttempts: number,
  ): Promise<OtpStoreResult> {
    const otpKey = `otp:${identifier}`;
    const cooldownKey = `otp:cooldown:${identifier}`;

    const luaScript = `
      local cooldownKey = KEYS[1]
      local otpKey = KEYS[2]
      local verifier = ARGV[1]
      local ttl = tonumber(ARGV[2])
      local cooldown = tonumber(ARGV[3])
      local maxAttempts = tonumber(ARGV[4])

      local cdTtl = redis.call("TTL", cooldownKey)
      if cdTtl and cdTtl > 0 then
        return cdTtl
      end

      redis.call("HSET", otpKey, "verifier", verifier, "attempts", "0", "maxAttempts", tostring(maxAttempts))
      redis.call("EXPIRE", otpKey, ttl)
      redis.call("SET", cooldownKey, "1", "EX", cooldown)

      return 0
    `;

    const result = (await this.client.eval(
      luaScript,
      2,
      cooldownKey,
      otpKey,
      verifierHash,
      ttlSeconds.toString(),
      cooldownSeconds.toString(),
      maxAttempts.toString(),
    )) as number;

    if (result > 0) {
      return { success: false, cooldownRemaining: result };
    }

    return { success: true };
  }

  /**
   * Atomically verify and consume OTP.
   * Lua returns:
   *   - "SUCCESS": OTP matched and deleted
   *   - "EXPIRED": OTP not found or expired
   *   - "MAX_EXCEEDED": Attempts reached limit, key deleted
   *   - "INVALID:<remaining>": Mismatch, remaining attempts
   */
  async verifyAndConsumeOtp(
    identifier: string,
    candidateVerifierHash: string,
  ): Promise<OtpVerifyResult> {
    const otpKey = `otp:${identifier}`;

    const luaScript = `
      local otpKey = KEYS[1]
      local candidateVerifier = ARGV[1]

      local exists = redis.call("EXISTS", otpKey)
      if exists == 0 then
        return "EXPIRED"
      end

      local data = redis.call("HMGET", otpKey, "verifier", "attempts", "maxAttempts")
      local storedVerifier = data[1]
      local attempts = tonumber(data[2]) or 0
      local maxAttempts = tonumber(data[3]) or 5

      attempts = attempts + 1
      if attempts >= maxAttempts and storedVerifier ~= candidateVerifier then
        redis.call("DEL", otpKey)
        return "MAX_EXCEEDED"
      end

      if storedVerifier == candidateVerifier then
        redis.call("DEL", otpKey)
        return "SUCCESS"
      else
        redis.call("HSET", otpKey, "attempts", tostring(attempts))
        local remaining = maxAttempts - attempts
        return "INVALID:" .. tostring(remaining)
      end
    `;

    const res = (await this.client.eval(luaScript, 1, otpKey, candidateVerifierHash)) as string;

    if (res === 'SUCCESS') {
      return { status: 'SUCCESS' };
    }
    if (res === 'EXPIRED') {
      return { status: 'EXPIRED_OR_NOT_FOUND' };
    }
    if (res === 'MAX_EXCEEDED') {
      return { status: 'MAX_ATTEMPTS_EXCEEDED', remainingAttempts: 0 };
    }
    if (res.startsWith('INVALID:')) {
      const remaining = parseInt(res.split(':')[1], 10);
      return { status: 'INVALID', remainingAttempts: remaining };
    }

    return { status: 'EXPIRED_OR_NOT_FOUND' };
  }

  /**
   * Invalidate OTP explicitly (e.g. after password reset)
   */
  async invalidateOtp(identifier: string): Promise<void> {
    const otpKey = `otp:${identifier}`;
    const cooldownKey = `otp:cooldown:${identifier}`;
    await this.client.del(otpKey, cooldownKey);
  }
}
