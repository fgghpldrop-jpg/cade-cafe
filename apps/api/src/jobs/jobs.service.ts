import { Global, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue, Worker, ConnectionOptions } from 'bullmq';
import { createHash } from 'crypto';

export interface WebhookJobData {
  url: string;
  event: string;
  payload: unknown;
  secret: string;
}

export interface SmsJobData {
  token: string;
  alphaName: string;
  phone: string;
  message: string;
}

@Global()
@Injectable()
export class JobsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(JobsService.name);
  private connection!: ConnectionOptions;
  private webhookQueue!: Queue;
  private smsQueue!: Queue;
  private webhookWorker?: Worker;
  private smsWorker?: Worker;

  constructor(private config: ConfigService) {}

  onModuleInit() {
    const redisUrl = this.config.get<string>('REDIS_URL', 'redis://localhost:6379');
    this.connection = { url: redisUrl, maxRetriesPerRequest: null };

    this.webhookQueue = new Queue('webhooks', { connection: this.connection });
    this.smsQueue = new Queue('sms', { connection: this.connection });

    this.webhookWorker = new Worker<WebhookJobData>(
      'webhooks',
      async (job) => this.deliverWebhook(job.data),
      { connection: this.connection, concurrency: 5 },
    );

    this.smsWorker = new Worker<SmsJobData>(
      'sms',
      async (job) => this.sendSms(job.data),
      { connection: this.connection, concurrency: 3 },
    );

    this.webhookWorker.on('failed', (job, err) => {
      this.logger.warn(`Webhook job ${job?.id} failed: ${err.message}`);
    });

    this.smsWorker.on('failed', (job, err) => {
      this.logger.warn(`SMS job ${job?.id} failed: ${err.message}`);
    });
  }

  async enqueueWebhook(data: WebhookJobData) {
    await this.webhookQueue.add('deliver', data, {
      attempts: 5,
      backoff: { type: 'exponential', delay: 2000 },
      removeOnComplete: 100,
      removeOnFail: 200,
    });
  }

  async enqueueSms(data: SmsJobData) {
    await this.smsQueue.add('send', data, {
      attempts: 3,
      backoff: { type: 'fixed', delay: 5000 },
    });
  }

  private async deliverWebhook(data: WebhookJobData) {
    const signature = createHash('sha256')
      .update(JSON.stringify(data.payload) + data.secret)
      .digest('hex');

    const response = await fetch(data.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Cade-Event': data.event,
        'X-Cade-Signature': signature,
      },
      body: JSON.stringify({
        event: data.event,
        data: data.payload,
        timestamp: new Date().toISOString(),
      }),
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      throw new Error(`Webhook returned ${response.status}`);
    }
  }

  private async sendSms(data: SmsJobData) {
    if (!data.token) return;

    const response = await fetch('https://app.sms.by/api/v1/sendQuickSMS', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token: data.token,
        alpha_name_id: data.alphaName,
        phone: data.phone,
        message: data.message,
      }),
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      throw new Error(`SMS.by returned ${response.status}`);
    }
  }

  async onModuleDestroy() {
    await this.webhookWorker?.close();
    await this.smsWorker?.close();
    await this.webhookQueue?.close();
    await this.smsQueue?.close();
  }
}
