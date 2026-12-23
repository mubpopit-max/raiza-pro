import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { MediaService } from './media.service';

describe('MediaService', () => {
  const prisma = {
    mediaAsset: { create: jest.fn(), delete: jest.fn(), findFirst: jest.fn(), update: jest.fn() },
    follow: { findUnique: jest.fn() },
    userBlock: { findFirst: jest.fn() },
  };
  const storage = { createUploadUrl: jest.fn(), verifyUploadedObject: jest.fn(), createReadUrl: jest.fn() };
  const service = new MediaService(prisma as any, storage as any);

  beforeEach(() => { jest.clearAllMocks(); prisma.userBlock.findFirst.mockResolvedValue(null); });

  it('rejects unsupported media MIME types', async () => {
    await expect(service.createUpload('user-1', { kind: 'IMAGE', mimeType: 'image/svg+xml', sizeBytes: 100 })).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.mediaAsset.create).not.toHaveBeenCalled();
  });

  it('rejects files larger than the media policy', async () => {
    await expect(service.createUpload('user-1', { kind: 'VIDEO', mimeType: 'video/mp4', sizeBytes: 300 * 1024 * 1024 })).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.mediaAsset.create).not.toHaveBeenCalled();
  });

  it('does not mark a file ready when its signature check fails', async () => {
    prisma.mediaAsset.findFirst.mockResolvedValue({
      id: 'asset-1', ownerId: 'user-1', status: 'PENDING_UPLOAD', uploadExpiresAt: new Date(Date.now() + 60_000),
      storageKey: 'user-1/asset-1', mimeType: 'image/png', sizeBytes: 100n,
    });
    storage.verifyUploadedObject.mockResolvedValue(false);
    await expect(service.completeUpload('user-1', 'asset-1')).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.mediaAsset.update).toHaveBeenCalledWith(expect.objectContaining({ data: { status: 'REJECTED' } }));
  });

  it('does not expose restricted-profile media to non-followers', async () => {
    prisma.mediaAsset.findFirst.mockResolvedValue({
      id: 'asset-2', ownerId: 'creator', storageKey: 'creator/asset-2',
      post: { authorId: 'creator', status: 'PUBLISHED', visibility: 'PUBLIC', author: { visibility: 'FOLLOWERS' } },
    });
    prisma.follow.findUnique.mockResolvedValue(null);
    await expect(service.getReadUrl('stranger', 'asset-2')).rejects.toBeInstanceOf(ForbiddenException);
    expect(storage.createReadUrl).not.toHaveBeenCalled();
  });

  it('does not expose public media across a blocked relationship', async () => {
    prisma.mediaAsset.findFirst.mockResolvedValue({
      id: 'asset-3', ownerId: 'creator', storageKey: 'creator/asset-3',
      post: { authorId: 'creator', status: 'PUBLISHED', visibility: 'PUBLIC', author: { visibility: 'PUBLIC' } },
      renditions: [],
    });
    prisma.userBlock.findFirst.mockResolvedValue({ id: 'block-1' });
    await expect(service.getReadUrl('viewer', 'asset-3')).rejects.toBeInstanceOf(NotFoundException);
    expect(storage.createReadUrl).not.toHaveBeenCalled();
  });

  it('does not expose private media to another account', async () => {
    prisma.mediaAsset.findFirst.mockResolvedValue({
      id: 'asset-1', ownerId: 'owner', storageKey: 'owner/asset-1', post: null,
    });
    await expect(service.getReadUrl('stranger', 'asset-1')).rejects.toBeInstanceOf(ForbiddenException);
    expect(storage.createReadUrl).not.toHaveBeenCalled();
  });
});
