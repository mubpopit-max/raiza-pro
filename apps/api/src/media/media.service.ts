import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { MediaKind, MediaStatus, PostStatus, PostVisibility } from '@prisma/client';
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
    const expiresIn = Number(process.env.MEDIA_UPLOAD_URL_TTL_SECONDS ?? 600);
    const uploadExpiresAt = new Date(Date.now() + expiresIn * 1000);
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
      if (asset.status === MediaStatus.READY) return { id: asset.id, status: asset.status };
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
      data: { status: MediaStatus.READY, uploadExpiresAt: null },
      select: { id: true, kind: true, status: true, mimeType: true, sizeBytes: true },
    });
    return { ...updated, sizeBytes: updated.sizeBytes.toString() };
  }

  async getReadUrl(userId: string, assetId: string) {
    const asset = await this.prisma.mediaAsset.findFirst({
      where: { id: assetId, status: MediaStatus.READY },
      include: { post: { select: { authorId: true, status: true, visibility: true } } },
    });
    if (!asset) throw new NotFoundException('Media asset not found');
    const isOwner = asset.ownerId === userId;
    const isPublicPost = asset.post?.status === PostStatus.PUBLISHED && asset.post.visibility === PostVisibility.PUBLIC;
    if (!isOwner && !isPublicPost) throw new ForbiddenException('Media asset is not available to this account');
    return { url: await this.storage.createReadUrl(asset.storageKey), expiresInSeconds: 300 };
  }
}
