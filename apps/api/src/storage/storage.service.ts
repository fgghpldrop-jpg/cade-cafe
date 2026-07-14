import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { randomUUID } from 'crypto';
import { mkdir, writeFile } from 'fs/promises';
import { join } from 'path';

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private client: S3Client | null = null;
  private bucket: string;
  private localDir: string;
  private apiUrl: string;

  constructor(private config: ConfigService) {
    this.bucket = this.config.get('S3_BUCKET', 'cade-uploads');
    this.localDir = this.config.get('UPLOAD_DIR', join(process.cwd(), 'uploads'));
    this.apiUrl = this.config.get('API_PUBLIC_URL', 'http://localhost:3001');
    const endpoint = this.config.get<string>('S3_ENDPOINT');
    const accessKey = this.config.get<string>('S3_ACCESS_KEY');
    const secretKey = this.config.get<string>('S3_SECRET_KEY');

    if (endpoint && accessKey && secretKey) {
      this.client = new S3Client({
        endpoint,
        region: this.config.get('S3_REGION', 'us-east-1'),
        credentials: { accessKeyId: accessKey, secretAccessKey: secretKey },
        forcePathStyle: true,
      });
    } else {
      this.logger.warn('S3 not configured — using local file storage');
    }
  }

  isEnabled(): boolean {
    return true;
  }

  async upload(
    organizationId: string,
    file: Buffer,
    filename: string,
    contentType: string,
  ): Promise<{ key: string; url: string }> {
    const ext = filename.includes('.') ? filename.split('.').pop() : 'bin';
    const key = `${organizationId}/${randomUUID()}.${ext}`;

    if (this.client) {
      await this.client.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: key,
          Body: file,
          ContentType: contentType,
        }),
      );
      const url = await this.getPresignedUrl(key);
      return { key, url };
    }

    const dir = join(this.localDir, organizationId);
    await mkdir(dir, { recursive: true });
    const filePath = join(dir, `${randomUUID()}.${ext}`);
    await writeFile(filePath, file);
    const relativeKey = filePath.replace(this.localDir, '').replace(/\\/g, '/');
    return { key: relativeKey, url: `${this.apiUrl}/uploads${relativeKey}` };
  }

  async getPresignedUrl(key: string, expiresIn = 3600): Promise<string> {
    if (!this.client) throw new Error('Storage not configured');

    return getSignedUrl(
      this.client,
      new GetObjectCommand({ Bucket: this.bucket, Key: key }),
      { expiresIn },
    );
  }

  async delete(key: string): Promise<void> {
    if (!this.client) return;
    await this.client.send(
      new DeleteObjectCommand({ Bucket: this.bucket, Key: key }),
    );
  }
}
