import { Injectable, Logger } from '@nestjs/common';
import {
  AuthenticationStorage,
  type RefreshTokenRecord,
  type RefreshTokenStore,
} from '@nestjs/authentication';
import { RedisService } from '../../../core/redis/redis.service.js';
import { PrismaService } from '../../../core/prisma/prisma.service.js';

@Injectable()
export class RedisRefreshTokenStore implements RefreshTokenStore {
  private readonly logger = new Logger(RedisRefreshTokenStore.name);

  constructor(
    private readonly redisService: RedisService,
    private readonly prisma: PrismaService,
    storage: AuthenticationStorage,
  ) {
    storage.registerSource({ refreshTokens: this });
  }

  async getRefreshToken(id: string): Promise<RefreshTokenRecord | undefined> {
    const client = this.redisService.getClient();
    const key = `rt:${id}`;
    const data = await client.hgetall(key);

    if (!data || !data.id) {
      return undefined;
    }

    return {
      id: data.id,
      familyId: data.familyId,
      userId: data.userId,
      createdAt: new Date(data.createdAt),
      expiresAt: new Date(data.expiresAt),
      familyExpiresAt: new Date(data.familyExpiresAt),
      usedAt: data.usedAt ? new Date(data.usedAt) : undefined,
      claims: data.claims ? JSON.parse(data.claims) : undefined,
    };
  }

  async saveRefreshToken(record: RefreshTokenRecord): Promise<void> {
    const client = this.redisService.getClient();
    const key = `rt:${record.id}`;

    const ttlSeconds = Math.max(
      1,
      Math.floor((record.familyExpiresAt.getTime() - Date.now()) / 1000),
    );

    await client
      .multi()
      .hset(key, {
        id: record.id,
        familyId: record.familyId,
        userId: record.userId,
        createdAt: record.createdAt.toISOString(),
        expiresAt: record.expiresAt.toISOString(),
        familyExpiresAt: record.familyExpiresAt.toISOString(),
        usedAt: record.usedAt ? record.usedAt.toISOString() : '',
        claims: record.claims ? JSON.stringify(record.claims) : '',
      })
      .expire(key, ttlSeconds)
      .sadd(`rt:user_families:${record.userId}`, record.familyId)
      .exec();
  }

  async markRefreshTokenUsed(id: string, at: Date): Promise<boolean> {
    const client = this.redisService.getClient();
    const key = `rt:${id}`;

    const luaScript = `
      local key = KEYS[1]
      local usedAt = ARGV[1]

      local exists = redis.call("EXISTS", key)
      if exists == 0 then
        return 0
      end

      local currentUsed = redis.call("HGET", key, "usedAt")
      if currentUsed and currentUsed ~= "" then
        return 0
      end

      redis.call("HSET", key, "usedAt", usedAt)
      return 1
    `;

    const res = (await client.eval(luaScript, 1, key, at.toISOString())) as number;
    return res === 1;
  }

  async revokeRefreshTokenFamily(familyId: string): Promise<void> {
    const client = this.redisService.getClient();
    // Mark family revoked for 30 days
    await client.set(`rt:revoked_family:${familyId}`, '1', 'EX', 30 * 24 * 60 * 60);
    this.logger.warn(`Revoked refresh token family [${familyId}]`);
  }

  async isRefreshTokenFamilyRevoked(familyId: string): Promise<boolean> {
    const client = this.redisService.getClient();
    const isRevoked = await client.exists(`rt:revoked_family:${familyId}`);
    return isRevoked === 1;
  }

  async revokeUserRefreshTokens(userId: string): Promise<void> {
    const client = this.redisService.getClient();
    // 1. Get all families known for the user and revoke each
    const families = await client.smembers(`rt:user_families:${userId}`);
    if (families.length > 0) {
      const pipeline = client.pipeline();
      for (const fam of families) {
        pipeline.set(`rt:revoked_family:${fam}`, '1', 'EX', 30 * 24 * 60 * 60);
      }
      await pipeline.exec();
    }

    // 2. Mark user revoked before current timestamp
    await client.set(`rt:user_revoked_before:${userId}`, Date.now().toString());

    // 3. Mark database sessions revoked
    try {
      await this.prisma.authSession.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    } catch (err: any) {
      this.logger.error(`Error revoking database auth_sessions: ${err.message}`);
    }

    this.logger.log(`Revoked all refresh sessions for user [${userId}]`);
  }
}
