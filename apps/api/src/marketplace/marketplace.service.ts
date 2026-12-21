import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { MarketplaceItemStatus, MarketplaceOrderStatus, MediaStatus, Prisma, WalletAsset, WalletEntryDirection, WalletTransactionType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.module';
import { StorageService } from '../media/storage.service';
import { CreateMarketplaceItemDto } from './dto/create-item.dto';
import { MarketplaceQueryDto } from './dto/marketplace-query.dto';
import { PurchaseMarketplaceItemDto } from './dto/purchase-item.dto';

@Injectable()
export class MarketplaceService {
  constructor(private readonly prisma: PrismaService, private readonly storage: StorageService) {}

  async createItem(sellerId: string, dto: CreateMarketplaceItemDto) {
    const asset = await this.prisma.mediaAsset.findFirst({
      where: { id: dto.mediaAssetId, ownerId: sellerId, status: MediaStatus.READY },
      select: { id: true },
    });
    if (!asset) throw new BadRequestException('A ready media asset owned by the seller is required');
    return this.prisma.marketplaceItem.create({
      data: {
        sellerId,
        mediaAssetId: asset.id,
        title: dto.title.trim(),
        description: dto.description.trim(),
        priceRzc: BigInt(dto.priceRzc),
      },
      select: { id: true, title: true, description: true, priceRzc: true, status: true, createdAt: true },
    }).then((item) => ({ ...item, priceRzc: item.priceRzc.toString() }));
  }

  async listItems(query: MarketplaceQueryDto) {
    const term = query.q?.trim();
    const rows = await this.prisma.marketplaceItem.findMany({
      where: {
        status: MarketplaceItemStatus.ACTIVE,
        ...(term ? { OR: [{ title: { contains: term, mode: 'insensitive' } }, { description: { contains: term, mode: 'insensitive' } }] } : {}),
      },
      take: query.limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: {
        id: true, title: true, description: true, priceRzc: true, createdAt: true,
        seller: { select: { id: true, username: true, displayName: true } },
        mediaAsset: { select: { id: true, kind: true } },
      },
    });
    const more = rows.length > query.limit;
    const items = (more ? rows.slice(0, query.limit) : rows).map((item) => ({ ...item, priceRzc: item.priceRzc.toString() }));
    return { items, nextCursor: more ? items[items.length - 1]?.id ?? null : null };
  }

  async archiveItem(sellerId: string, itemId: string) {
    const result = await this.prisma.marketplaceItem.updateMany({
      where: { id: itemId, sellerId, status: MarketplaceItemStatus.ACTIVE },
      data: { status: MarketplaceItemStatus.ARCHIVED },
    });
    if (!result.count) throw new NotFoundException('Marketplace item not found');
    return { success: true };
  }

  async purchase(buyerId: string, itemId: string, dto: PurchaseMarketplaceItemDto) {
    const item = await this.prisma.marketplaceItem.findFirst({
      where: { id: itemId, status: MarketplaceItemStatus.ACTIVE },
      select: { id: true, sellerId: true, title: true, priceRzc: true },
    });
    if (!item) throw new NotFoundException('Marketplace item not found');
    if (item.sellerId === buyerId) throw new BadRequestException('Cannot purchase your own listing');

    try {
      return await this.prisma.$transaction(async (tx) => {
        const currentItem = await tx.marketplaceItem.findFirst({
          where: { id: item.id, status: MarketplaceItemStatus.ACTIVE },
          select: { id: true, sellerId: true, priceRzc: true },
        });
        if (!currentItem) throw new NotFoundException('Marketplace item is no longer available');
        const previous = await tx.walletTransaction.findUnique({
          where: { actorUserId_idempotencyKey: { actorUserId: buyerId, idempotencyKey: dto.idempotencyKey } },
          select: { id: true, type: true, asset: true, amount: true, targetUserId: true },
        });
        if (previous) {
          const priorOrder = await tx.marketplaceOrder.findUnique({
            where: { walletTransactionId: previous.id },
            select: { id: true, itemId: true, status: true, priceRzc: true },
          });
          if (previous.type !== WalletTransactionType.PURCHASE || previous.asset !== WalletAsset.RZC ||
              previous.amount !== currentItem.priceRzc || previous.targetUserId !== currentItem.sellerId || !priorOrder || priorOrder.itemId !== currentItem.id) {
            throw new ConflictException('Idempotency key was already used for another operation');
          }
          return { orderId: priorOrder.id, status: priorOrder.status, priceRzc: priorOrder.priceRzc.toString(), alreadyProcessed: true };
        }

        const buyerAccount = await tx.walletAccount.upsert({
          where: { userId_asset: { userId: buyerId, asset: WalletAsset.RZC } },
          create: { userId: buyerId, asset: WalletAsset.RZC },
          update: {},
          select: { id: true },
        });
        const sellerAccount = await tx.walletAccount.upsert({
          where: { userId_asset: { userId: currentItem.sellerId, asset: WalletAsset.RZC } },
          create: { userId: currentItem.sellerId, asset: WalletAsset.RZC },
          update: {},
          select: { id: true },
        });
        const debit = await tx.walletAccount.updateMany({
          where: { id: buyerAccount.id, balance: { gte: currentItem.priceRzc } },
          data: { balance: { decrement: currentItem.priceRzc } },
        });
        if (!debit.count) throw new BadRequestException('Insufficient RZC balance');

        await tx.walletAccount.update({
          where: { id: sellerAccount.id },
          data: { balance: { increment: currentItem.priceRzc } },
        });
        const walletTransaction = await tx.walletTransaction.create({
          data: {
            actorUserId: buyerId,
            targetUserId: currentItem.sellerId,
            idempotencyKey: dto.idempotencyKey,
            type: WalletTransactionType.PURCHASE,
            asset: WalletAsset.RZC,
            amount: currentItem.priceRzc,
          },
          select: { id: true },
        });
        await tx.walletEntry.createMany({
          data: [
            { transactionId: walletTransaction.id, accountId: buyerAccount.id, direction: WalletEntryDirection.DEBIT, amount: currentItem.priceRzc },
            { transactionId: walletTransaction.id, accountId: sellerAccount.id, direction: WalletEntryDirection.CREDIT, amount: currentItem.priceRzc },
          ],
        });
        const order = await tx.marketplaceOrder.create({
          data: {
            buyerId,
            itemId: currentItem.id,
            walletTransactionId: walletTransaction.id,
            priceRzc: currentItem.priceRzc,
            status: MarketplaceOrderStatus.PAID,
          },
          select: { id: true, status: true, priceRzc: true, createdAt: true },
        });
        return { orderId: order.id, status: order.status, priceRzc: order.priceRzc.toString(), createdAt: order.createdAt, alreadyProcessed: false };
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') {
        const previous = await this.prisma.walletTransaction.findUnique({
          where: { actorUserId_idempotencyKey: { actorUserId: buyerId, idempotencyKey: dto.idempotencyKey } },
          select: { id: true, type: true, asset: true, amount: true, targetUserId: true },
        });
        const order = previous ? await this.prisma.marketplaceOrder.findUnique({
          where: { walletTransactionId: previous.id },
          select: { id: true, itemId: true, status: true, priceRzc: true },
        }) : null;
        if (previous && order && previous.type === WalletTransactionType.PURCHASE && previous.asset === WalletAsset.RZC &&
            previous.amount === item.priceRzc && previous.targetUserId === item.sellerId && order.itemId === item.id) {
          return { orderId: order.id, status: order.status, priceRzc: order.priceRzc.toString(), alreadyProcessed: true };
        }
        throw new ConflictException('Purchase request was already processed');
      }
      throw error;
    }
  }

  async orders(userId: string, limit = 20) {
    const rows = await this.prisma.marketplaceOrder.findMany({
      where: { OR: [{ buyerId: userId }, { item: { sellerId: userId } }] },
      take: Math.min(Math.max(limit, 1), 50),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: {
        id: true, buyerId: true, status: true, priceRzc: true, createdAt: true,
        item: { select: { id: true, title: true, seller: { select: { username: true } } } },
        buyer: { select: { username: true } },
      },
    });
    return rows.map((order) => ({ ...order, isBuyer: order.buyerId === userId, priceRzc: order.priceRzc.toString() }));
  }

  async download(userId: string, orderId: string) {
    const order = await this.prisma.marketplaceOrder.findFirst({
      where: { id: orderId, buyerId: userId, status: MarketplaceOrderStatus.PAID },
      select: { item: { select: { mediaAsset: { select: { id: true, storageKey: true, status: true } } } } },
    });
    const asset = order?.item.mediaAsset;
    if (!asset || asset.status !== MediaStatus.READY) throw new NotFoundException('Purchased digital file not found');
    return { url: await this.storage.createReadUrl(asset.storageKey), expiresInSeconds: 300 };
  }
}
