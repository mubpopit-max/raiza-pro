import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { AgeAssuranceStatus, AgeBand, FollowStatus, MediaJobStatus, MediaKind, MediaStatus, PostAgeRating, PostStatus, PostVisibility, ProfileVisibility } from '@prisma/client';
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

  private async findReadableAsset(userId: string, assetId: string) {
    const asset = await this.prisma.mediaAsset.findFirst({
      where: { id: assetId, status: MediaStatus.READY },
      include: {
        post: { select: { authorId: true, status: true, visibility: true, ageRating: true, author: { select: { visibility: true } } } },
        renditions: true,
      },
    });
    if (!asset) throw new NotFoundException('Media asset not found');
    const isOwner = asset.ownerId === userId;
    if (!isOwner && asset.post?.authorId) {
      const blocked = await this.prisma.userBlock.findFirst({
        where: {
          OR: [
            { blockerId: userId, blockedId: asset.post.authorId },
            { blockerId: asset.post.authorId, blockedId: userId },
          ],
        },
        select: { id: true },
      });
      if (blocked) throw new NotFoundException('Media asset not found');
    }
    if (asset.post?.ageRating && asset.post.ageRating !== PostAgeRating.ALL_AGES) {
      const viewer = await this.prisma.user.findUnique({ where: { id: userId }, select: { ageBand: true, ageAssuranceStatus: true } });
      const teenEligible = (viewer?.ageBand === AgeBand.AGE_13_TO_17 || viewer?.ageBand === AgeBand.AGE_18_PLUS) && viewer?.ageAssuranceStatus !== AgeAssuranceStatus.REJECTED;
      const adultEligible = viewer?.ageBand === AgeBand.AGE_18_PLUS && viewer.ageAssuranceStatus === AgeAssuranceStatus.VERIFIED;
      if (asset.post.ageRating === PostAgeRating.TEEN_13_PLUS && !teenEligible) throw new NotFoundException('Media asset not found');
      if (asset.post.ageRating === PostAgeRating.ADULT_18_PLUS && !adultEligible) throw new NotFoundException('Media asset not found');
    }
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
    return asset;
  }

  async getReadUrl(userId: string, assetId: string) {
    const asset = await this.findReadableAsset(userId, assetId);
    return { url: await this.storage.createReadUrl(asset.storageKey), expiresInSeconds: 300 };
  }

  async getPlayback(userId: string, assetId: string) {
    const asset = await this.findReadableAsset(userId, assetId);
    const thumbnail = asset.renditions.find((item) => item.kind === 'THUMBNAIL');
    if (asset.kind === MediaKind.IMAGE) {
      const preview = asset.renditions.find((item) => item.kind === 'IMAGE_PREVIEW');
      return {
        kind: 'IMAGE',
        previewUrl: await this.storage.createReadUrl(preview?.storageKey ?? asset.storageKey),
        thumbnailUrl: thumbnail ? await this.storage.createReadUrl(thumbnail.storageKey) : null,
        expiresInSeconds: 300,
      };
    }
    const master = asset.renditions.find((item) => item.kind === 'HLS_MASTER');
    if (!master) throw new NotFoundException('Adaptive video rendition is unavailable');
    return {
      kind: 'VIDEO',
      manifestPath: '/media/' + asset.id + '/hls/master.m3u8',
      thumbnailUrl: thumbnail ? await this.storage.createReadUrl(thumbnail.storageKey) : null,
      expiresInSeconds: 300,
    };
  }

  async getHlsMaster(userId: string, assetId: string) {
    const asset = await this.findReadableAsset(userId, assetId);
    const master = asset.renditions.find((item) => item.kind === 'HLS_MASTER');
    if (!master) throw new NotFoundException('Adaptive video rendition is unavailable');
    return this.storage.getObjectText(master.storageKey);
  }

  async getHlsVariant(userId: string, assetId: string, variant: string) {
    if (!/^(144p|240p|360p|720p)$/.test(variant)) throw new NotFoundException('Video rendition not found');
    const asset = await this.findReadableAsset(userId, assetId);
    const rendition = asset.renditions.find((item) => item.kind === 'HLS_VARIANT' && item.name === variant);
    if (!rendition) throw new NotFoundException('Video rendition not found');
    return this.storage.getObjectText(rendition.storageKey);
  }

  async getHlsSegment(userId: string, assetId: string, variant: string, segment: string) {
    if (!/^(360p|720p)$/.test(variant) || !/^segment_[0-9]{5}\.ts$/.test(segment)) {
      throw new NotFoundException('Video segment not found');
    }
    const asset = await this.findReadableAsset(userId, assetId);
    const rendition = asset.renditions.find((item) => item.kind === 'HLS_VARIANT' && item.name === variant);
    if (!rendition) throw new NotFoundException('Video rendition not found');
    const prefix = rendition.storageKey.slice(0, rendition.storageKey.lastIndexOf('/') + 1);
    return this.storage.getObjectStream(prefix + segment);
  }
}
