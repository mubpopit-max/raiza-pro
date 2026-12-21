import { BadRequestException, NotFoundException } from '@nestjs/common';
import { MarketplaceService } from './marketplace.service';

describe('MarketplaceService', () => {
  const tx = {
    marketplaceItem: { findFirst: jest.fn() },
    walletTransaction: { findUnique: jest.fn(), create: jest.fn() },
    walletAccount: { upsert: jest.fn(), updateMany: jest.fn(), update: jest.fn() },
    walletEntry: { createMany: jest.fn() },
    marketplaceOrder: { findUnique: jest.fn(), create: jest.fn() },
  };
  const prisma = {
    marketplaceItem: { findFirst: jest.fn(), create: jest.fn(), findMany: jest.fn(), updateMany: jest.fn() },
    mediaAsset: { findFirst: jest.fn() },
    marketplaceOrder: { findFirst: jest.fn(), findMany: jest.fn() },
    $transaction: jest.fn(),
  };
  const storage = { createReadUrl: jest.fn() };
  let service: MarketplaceService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new MarketplaceService(prisma as never, storage as never);
    tx.marketplaceItem.findFirst.mockResolvedValue({ id: 'item-1', sellerId: 'seller-id', priceRzc: 100n });
    prisma.$transaction.mockImplementation(async (callback: (client: typeof tx) => unknown) => callback(tx));
    prisma.marketplaceItem.findFirst.mockResolvedValue({ id: 'item-1', sellerId: 'seller-id', title: 'Asset', priceRzc: 100n });
    tx.walletTransaction.findUnique.mockResolvedValue(null);
    tx.walletAccount.upsert
      .mockResolvedValueOnce({ id: 'buyer-wallet' })
      .mockResolvedValueOnce({ id: 'seller-wallet' });
    tx.walletAccount.updateMany.mockResolvedValue({ count: 1 });
    tx.walletAccount.update.mockResolvedValue({});
    tx.walletTransaction.create.mockResolvedValue({ id: 'wallet-tx-1' });
    tx.walletEntry.createMany.mockResolvedValue({ count: 2 });
    tx.marketplaceOrder.create.mockResolvedValue({ id: 'order-1', status: 'PAID', priceRzc: 100n, createdAt: new Date() });
  });

  it('moves RZC with balanced entries when a buyer purchases a listing', async () => {
    const result = await service.purchase('buyer-id', 'item-1', { idempotencyKey: 'market-order-key-1234' });
    expect(result).toMatchObject({ orderId: 'order-1', status: 'PAID', priceRzc: '100' });
    expect(tx.walletAccount.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'buyer-wallet', balance: { gte: 100n } },
      data: { balance: { decrement: 100n } },
    }));
    expect(tx.walletEntry.createMany).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.arrayContaining([
        expect.objectContaining({ accountId: 'buyer-wallet', direction: 'DEBIT', amount: 100n }),
        expect.objectContaining({ accountId: 'seller-wallet', direction: 'CREDIT', amount: 100n }),
      ]),
    }));
  });

  it('rejects purchases when the buyer has insufficient RZC', async () => {
    tx.walletAccount.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.purchase('buyer-id', 'item-1', { idempotencyKey: 'market-order-key-1234' }))
      .rejects.toBeInstanceOf(BadRequestException);
    expect(tx.marketplaceOrder.create).not.toHaveBeenCalled();
  });

  it('does not expose a digital download without a paid buyer order', async () => {
    prisma.marketplaceOrder.findFirst.mockResolvedValue(null);
    await expect(service.download('stranger-id', 'order-1')).rejects.toBeInstanceOf(NotFoundException);
    expect(storage.createReadUrl).not.toHaveBeenCalled();
  });
});
