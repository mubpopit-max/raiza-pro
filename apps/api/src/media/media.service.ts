import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { FollowStatus, MediaJobStatus, MediaKind, MediaStatus, PostStatus, PostVisibility, ProfileVisibility } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.module';
import { StorageService } from './storage.service';
import { CreateUploadDto } from './dto/create-upload.dto';

const mimeByKind: Record<MediaKind, string[]> = {
  IMAGE: ['image/jpeg', 'image/png', 'image/webp'],
  VIDEO: ['video/mp4', 'video/webm'],
};
const maxSize: Record<MediaKind, number> = { IMAGE: 25 * 1024 * 1024, VIDEO: 250 * 1024 * 1024 };

@Injectable()
export class MediaService {
  constructor(private readonly prisma: PrismaService, private readonly storage: StorageService) {}

  async createUpload(userId: string, dto: CreateUploadDto) {
    if (!mimeByKind[dto.kind]?.includes(dto.mimeType)) throw new BadRequestException('Unsupported media type');
    if (dto.sizeBytes > maxSize[dto.kind]) throw new BadRequestException('Media file exceeds the allowed size');
    const id = randomUUID();
    const storageKey = `${userId}/${id}`;
    const uploadExpiresAt = new Date(Date.now() + this.storage.uploadUrlTtlSeconds * 1000);
    const asset = await this.prisma.mediaAsset.create({
      data: {
        id,
        ownerId: userId,
        kind: dto.kind,
        status: MediaStatus.PENDING_UPLOAD,
        storageKey,
        mimeType: dto.mimeType,
        sizeBytes: BigInt(dto.sizeBytes),
        uploadExpiresAt,
      },
      select: { id: true, kind: true, status: true, mimeType: true, sizeBytes: true, uploadExpiresAt: true },
    });
    try {
      const signed = await this.storage.createUploadUrl(storageKey, dto.mimeType, dto.sizeBytes);
      return { asset: { ...asset, sizeBytes: asset.sizeBytes.toString() }, ...signed };
    } catch {
      await this.prisma.mediaAsset.delete({ where: { id } });
      throw new BadRequestException('Could not create a media upload URL');
    }
  }

  async completeUpload(userId: string, assetId: string) {
    const asset = await this.prisma.mediaAsset.findFirst({
      where: { id: assetId, ownerId: userId },
    });
    if (!asset) throw new NotFoundException('Media asset not found');
    if (asset.status !== MediaStatus.PENDING_UPLOAD) {
      if (asset.status === MediaStatus.READY || asset.status === MediaStatus.PROCESSING) return { id: asset.id, status: asset.status };
      throw new BadRequestException('Media upload is not awaiting completion');
    }
    if (!asset.uploadExpiresAt || asset.uploadExpiresAt <= new Date()) {
      throw new BadRequestException('Media upload URL has expired; start a new upload');
    }
    const valid = await this.storage.verifyUploadedObject(asset.storageKey, asset.mimeType, Number(asset.sizeBytes));
    if (!valid) {
      await this.prisma.mediaAsset.update({ where: { id: asset.id }, data: { status: MediaStatus.REJECTED } });
      throw new BadRequestException('Uploaded file signature or metadata does not match the declared media type');
    }
    const updated = await this.prisma.mediaAsset.update({
      where: { id: asset.id },
      data: {
        status: MediaStatus.PROCESSING,
        uploadExpiresAt: null,
        processingJob: { create: { status: MediaJobStatus.QUEUED } },
      },
      select: { id: true, kind: true, status: true, mimeType: true, sizeBytes: true },
    });
    return { ...updated, sizeBytes: updated.sizeBytes.toString() };
  }

  async getStatus(userId: string, assetId: string) {
    const asset = await this.prisma.mediaAsset.findFirst({
      where: { id: assetId, ownerId: userId },
      select: {
        id: true,
        kind: true,
        status: true,
        processingJob: { select: { status: true, attempts: true, lastError: true, completedAt: true } },
        renditions: { select: { kind: true, name: true, mimeType: true, width: true, height: true, bitrate: true } },
      },
    });
    if (!asset) throw new NotFoundException('Media asset not found');
    return asset;
  }

  async getReadUrl(userId: string, assetId: string) {
    const asset = await this.prisma.mediaAsset.findFirst({
      where: { id: assetId, status: MediaStatus.READY },
      include: { post: { select: { authorId: true, status: true, visibility: true, author: { select: { visibility: true } } } } },
    });
    if (!asset) throw new NotFoundException('Media asset not found');
    const isOwner = asset.ownerId === userId;
    let canReadPublishedPost = asset.post?.status === PostStatus.PUBLISHED
      && asset.post.visibility === PostVisibility.PUBLIC
      && asset.post.author.visibility === ProfileVisibility.PUBLIC;
    if (!isOwner && !canReadPublishedPost && asset.post?.status === PostStatus.PUBLISHED
      && asset.post.visibility !== PostVisibility.PRIVATE) {
      const relation = await this.prisma.follow.findUnique({
        where: { followerId_followingId: { followerId: userId, followingId: asset.post.authorId } },
        select: { status: true },
      });
      canReadPublishedPost = relation?.status === FollowStatus.ACCEPTED;
    }
    if (!isOwner && !canReadPublishedPost) throw new ForbiddenException('Media asset is not available to this account');
    return { url: await this.storage.createReadUrl(asset.storageKey), expiresInSeconds: 300 };
  }
}
