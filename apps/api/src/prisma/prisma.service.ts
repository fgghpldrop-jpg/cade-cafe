import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@cade/db';

const CLEANUP_INTERVAL_MS = 6 * 60 * 60 * 1000; // 6 hours

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);
  private cleanupTimer?: NodeJS.Timeout;

  async onModuleInit() {
    await this.$connect();
    this.cleanupTimer = setInterval(() => this.cleanupExpiredTokens().catch(() => {}), CLEANUP_INTERVAL_MS);
  }

  async onModuleDestroy() {
    if (this.cleanupTimer) clearInterval(this.cleanupTimer);
    await this.$disconnect();
  }

  private async cleanupExpiredTokens() {
    try {
      const result = await this.refreshToken.deleteMany({
        where: { expiresAt: { lt: new Date() } },
      });
      if (result.count > 0) {
        this.logger.log(`Cleaned ${result.count} expired refresh tokens`);
      }
    } catch (err) {
      this.logger.warn(`Refresh token cleanup failed: ${(err as Error).message}`);
    }
  }
}
