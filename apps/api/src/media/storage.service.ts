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
  private readonly bucket: string;
  private readonly internal: S3Client;
  private readonly publicClient: S3Client;
  private readonly ttl: number;

  constructor(config: ConfigService) {
    this.bucket = config.getOrThrow<string>('S3_BUCKET');
    const region = config.get<string>('S3_REGION') ?? 'us-east-1';
    const credentials = {
      accessKeyId: config.getOrThrow<string>('S3_ACCESS_KEY'),
      secretAccessKey: config.getOrThrow<string>('S3_SECRET_KEY'),
    };
    const forcePathStyle = config.get<string>('S3_FORCE_PATH_STYLE') !== 'false';
    this.internal = new S3Client({
      region,
      endpoint: config.getOrThrow<string>('S3_ENDPOINT'),
      credentials,
      forcePathStyle,
    });
    this.publicClient = new S3Client({
      region,
      endpoint: config.get<string>('S3_PUBLIC_ENDPOINT') ?? config.getOrThrow<string>('S3_ENDPOINT'),
      credentials,
      forcePathStyle,
    });
    this.ttl = Number(config.get<string>('MEDIA_UPLOAD_URL_TTL_SECONDS') ?? 600);
    if (!Number.isInteger(this.ttl) || this.ttl < 60 || this.ttl > 3600) {
      throw new Error('MEDIA_UPLOAD_URL_TTL_SECONDS must be between 60 and 3600');
    }
  }

  get uploadUrlTtlSeconds() {
    return this.ttl;
  }

  async onModuleInit() {
    try {
      await this.internal.send(new HeadBucketCommand({ Bucket: this.bucket }));
    } catch (error) {
      const status = (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
      if (status !== 404 && (error as { name?: string }).name !== 'NotFound') {
        throw new ServiceUnavailableException('Media storage is unavailable');
      }
      await this.internal.send(new CreateBucketCommand({ Bucket: this.bucket }));
    }
  }

  async createUploadUrl(key: string, mimeType: string, sizeBytes: number) {
    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ContentType: mimeType,
      ContentLength: sizeBytes,
    });
    const uploadUrl = await getSignedUrl(this.publicClient, command, { expiresIn: this.ttl });
    return { uploadUrl, expiresInSeconds: this.ttl, requiredHeaders: { 'Content-Type': mimeType } };
  }

  async verifyUploadedObject(key: string, mimeType: string, expectedSize: number) {
    try {
      const head = await this.internal.send(new HeadObjectCommand({ Bucket: this.bucket, Key: key }));
      if (head.ContentLength !== expectedSize || head.ContentType !== mimeType) {
        await this.deleteObject(key);
        return false;
      }
      const sample = await this.internal.send(new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Range: 'bytes=0-31',
      }));
      if (!sample.Body) {
        await this.deleteObject(key);
        return false;
      }
      const bytes = await sample.Body.transformToByteArray();
      const valid = this.matchesSignature(bytes, mimeType);
      if (!valid) await this.deleteObject(key);
      return valid;
    } catch (error) {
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
    await this.internal.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }

  async getObjectText(key: string) {
    const result = await this.internal.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
    if (!result.Body) throw new ServiceUnavailableException('Media object is unavailable');
    return result.Body.transformToString();
  }

  async getObjectStream(key: string): Promise<Readable> {
    const result = await this.internal.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
    if (!result.Body) throw new ServiceUnavailableException('Media object is unavailable');
    return result.Body as Readable;
  }

  async createReadUrl(key: string) {
    const command = new GetObjectCommand({ Bucket: this.bucket, Key: key });
    return getSignedUrl(this.publicClient, command, { expiresIn: 300 });
  }
}
