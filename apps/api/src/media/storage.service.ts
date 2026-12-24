import { Injectable, OnModuleInit, ServiceUnavailableException } from '@nestjs/common';
import { Readable } from 'stream';
import { ConfigService } from '@nestjs/config';
import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

@Injectable()
export class StorageService implements OnModuleInit {
  private readonly bucket: string | undefined;
  private readonly internal: S3Client | undefined;
  private readonly publicClient: S3Client | undefined;
  private readonly ttl: number;
  private readonly configured: boolean;

  constructor(config: ConfigService) {
    this.bucket = config.get<string>('S3_BUCKET');
    const endpoint = config.get<string>('S3_ENDPOINT');
    const accessKeyId = config.get<string>('S3_ACCESS_KEY');
    const secretAccessKey = config.get<string>('S3_SECRET_KEY');
    const publicEndpoint = config.get<string>('S3_PUBLIC_ENDPOINT') ?? endpoint;
    this.configured = Boolean(this.bucket && endpoint && publicEndpoint && accessKeyId && secretAccessKey);

    const ttl = Number(config.get<string>('MEDIA_UPLOAD_URL_TTL_SECONDS') ?? 600);
    if (!Number.isInteger(ttl) || ttl < 60 || ttl > 3600) {
      throw new Error('MEDIA_UPLOAD_URL_TTL_SECONDS must be between 60 and 3600');
    }
    this.ttl = ttl;

    if (this.configured) {
      const region = config.get<string>('S3_REGION') ?? 'us-east-1';
      const credentials = { accessKeyId: accessKeyId!, secretAccessKey: secretAccessKey! };
      const forcePathStyle = config.get<string>('S3_FORCE_PATH_STYLE') !== 'false';
      this.internal = new S3Client({ region, endpoint, credentials, forcePathStyle });
      this.publicClient = new S3Client({ region, endpoint: publicEndpoint, credentials, forcePathStyle });
    }
  }

  private requireStorage(): { bucket: string; internal: S3Client; publicClient: S3Client } {
    if (!this.configured || !this.bucket || !this.internal || !this.publicClient) {
      throw new ServiceUnavailableException('Media storage is not configured. Configure the S3 storage environment variables.');
    }
    return { bucket: this.bucket, internal: this.internal, publicClient: this.publicClient };
  }

  get uploadUrlTtlSeconds() {
    return this.ttl;
  }

  async onModuleInit() {
    if (!this.configured) return;
    const { bucket, internal } = this.requireStorage();
    try {
      await internal.send(new HeadBucketCommand({ Bucket: bucket }));
    } catch (error) {
      const status = (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
      if (status !== 404 && (error as { name?: string }).name !== 'NotFound') {
        throw new ServiceUnavailableException('Media storage is unavailable');
      }
      await internal.send(new CreateBucketCommand({ Bucket: bucket }));
    }
  }

  async createUploadUrl(key: string, mimeType: string, sizeBytes: number) {
    const { bucket, publicClient } = this.requireStorage();
    const command = new PutObjectCommand({ Bucket: bucket, Key: key, ContentType: mimeType, ContentLength: sizeBytes });
    const uploadUrl = await getSignedUrl(publicClient, command, { expiresIn: this.ttl });
    return { uploadUrl, expiresInSeconds: this.ttl, requiredHeaders: { 'Content-Type': mimeType } };
  }

  async verifyUploadedObject(key: string, mimeType: string, expectedSize: number) {
    const { bucket, internal } = this.requireStorage();
    try {
      const head = await internal.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
      if (head.ContentLength !== expectedSize || head.ContentType !== mimeType) {
        await this.deleteObject(key);
        return false;
      }
      const sample = await internal.send(new GetObjectCommand({ Bucket: bucket, Key: key, Range: 'bytes=0-31' }));
      if (!sample.Body) {
        await this.deleteObject(key);
        return false;
      }
      const bytes = await sample.Body.transformToByteArray();
      const valid = this.matchesSignature(bytes, mimeType);
      if (!valid) await this.deleteObject(key);
      return valid;
    } catch (error) {
      if (error instanceof ServiceUnavailableException) throw error;
      const status = (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
      if (status === 404 || (error as { name?: string }).name === 'NotFound') return false;
      throw new ServiceUnavailableException('Could not verify the uploaded media object');
    }
  }

  private matchesSignature(bytes: Uint8Array, mimeType: string) {
    if (mimeType === 'image/jpeg') return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    if (mimeType === 'image/png') return bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a;
    if (mimeType === 'image/webp') return bytes.length >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP';
    if (mimeType === 'video/mp4') return bytes.length >= 8 && String.fromCharCode(...bytes.slice(4, 8)) === 'ftyp';
    if (mimeType === 'video/webm') return bytes.length >= 4 && bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3;
    return false;
  }

  async deleteObject(key: string) {
    const { bucket, internal } = this.requireStorage();
    await internal.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
  }

  async getObjectText(key: string) {
    const { bucket, internal } = this.requireStorage();
    const result = await internal.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
    if (!result.Body) throw new ServiceUnavailableException('Media object is unavailable');
    return result.Body.transformToString();
  }

  async getObjectStream(key: string): Promise<Readable> {
    const { bucket, internal } = this.requireStorage();
    const result = await internal.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
    if (!result.Body) throw new ServiceUnavailableException('Media object is unavailable');
    return result.Body as Readable;
  }

  async createReadUrl(key: string) {
    const { bucket, publicClient } = this.requireStorage();
    const command = new GetObjectCommand({ Bucket: bucket, Key: key });
    return getSignedUrl(publicClient, command, { expiresIn: 300 });
  }
}
