import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { WalletAsset, WalletEntryDirection, WalletTransactionType } from '@prisma/client';
import { WalletService } from './wallet.service';

describe('WalletService', () => {
  const tx = {
    walletTransaction: { findUnique: jest.fn(), create: jest.fn() },
    walletAccount: { upsert: jest.fn(), updateMany: jest.fn(), update: jest.fn() },
    walletEntry: { createMany: jest.fn(), findMany: jest.fn() },
  };
  const prisma = {
    user: { findUnique: jest.fn() },
    walletAccount: { upsert: jest.fn() },
    walletEntry: { findMany: jest.fn() },
    walletTransaction: { findUnique: jest.fn() },
    $transaction: jest.fn(),
  };
  let service: WalletService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new WalletService(prisma as never);
    prisma.$transaction.mockImplementation(async (callback: (client: typeof tx) => unknown) => callback(tx));
    tx.walletTransaction.findUnique.mockResolvedValue(null);
    tx.walletAccount.upsert
      .mockResolvedValueOnce({ id: 'sender-account', asset: WalletAsset.RZC, balance: 1000n })
      .mockResolvedValueOnce({ id: 'recipient-account', asset: WalletAsset.RZC, balance: 0n });
    tx.walletAccount.updateMany.mockResolvedValue({ count: 1 });
    tx.walletAccount.update.mockResolvedValue({});
    tx.walletTransaction.create.mockResolvedValue({
      id: 'transaction-1', asset: WalletAsset.RZC, amount: 250n, createdAt: new Date('2026-01-01T00:00:00Z'),
    });
    tx.walletEntry.createMany.mockResolvedValue({ count: 2 });
  });

  it('creates balanced debit and credit entries for RZC transfers', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'recipient-id', username: 'receiver', status: 'ACTIVE' });
    const result = await service.transferRzc('sender-id', {
      recipientUsername: 'receiver', amount: '250', idempotencyKey: 'request-key-12345678',
    });
    expect(result).toMatchObject({ transactionId: 'transaction-1', asset: WalletAsset.RZC, amount: '250' });
    expect(tx.walletAccount.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'sender-account', balance: { gte: 250n } },
      data: { balance: { decrement: 250n } },
    }));
    expect(tx.walletAccount.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'recipient-account' },
      data: { balance: { increment: 250n } },
    }));
    expect(tx.walletEntry.createMany).toHaveBeenCalledWith({
      data: [
        { transactionId: 'transaction-1', accountId: 'sender-account', direction: WalletEntryDirection.DEBIT, amount: 250n },
        { transactionId: 'transaction-1', accountId: 'recipient-account', direction: WalletEntryDirection.CREDIT, amount: 250n },
      ],
    });
  });

  it('rejects reuse of an idempotency key for a different recipient or amount', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'recipient-id', username: 'receiver', status: 'ACTIVE' });
    tx.walletTransaction.findUnique.mockResolvedValue({
      id: 'prior-transaction', asset: WalletAsset.RZC, amount: 250n,
      type: WalletTransactionType.TRANSFER, targetUserId: 'another-recipient',
    });
    await expect(service.transferRzc('sender-id', {
      recipientUsername: 'receiver', amount: '250', idempotencyKey: 'request-key-12345678',
    })).rejects.toBeInstanceOf(ConflictException);
    expect(tx.walletAccount.updateMany).not.toHaveBeenCalled();
  });

  it('does not allow a transfer when the sender balance is insufficient', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'recipient-id', username: 'receiver', status: 'ACTIVE' });
    tx.walletAccount.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.transferRzc('sender-id', {
      recipientUsername: 'receiver', amount: '2500', idempotencyKey: 'request-key-12345678',
    })).rejects.toBeInstanceOf(BadRequestException);
    expect(tx.walletAccount.update).not.toHaveBeenCalled();
    expect(tx.walletEntry.createMany).not.toHaveBeenCalled();
  });

  it('does not transfer to a missing or inactive recipient', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(service.transferRzc('sender-id', {
      recipientUsername: 'missing', amount: '5', idempotencyKey: 'request-key-12345678',
    })).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('returns a prior result for a repeated idempotency key without debiting twice', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'recipient-id', username: 'receiver', status: 'ACTIVE' });
    tx.walletTransaction.findUnique.mockResolvedValue({ id: 'prior-transaction', asset: WalletAsset.RZC, amount: 250n, type: WalletTransactionType.TRANSFER, targetUserId: 'recipient-id' });
    const result = await service.transferRzc('sender-id', {
      recipientUsername: 'receiver', amount: '250', idempotencyKey: 'request-key-12345678',
    });
    expect(result).toMatchObject({ transactionId: 'prior-transaction', alreadyProcessed: true });
    expect(tx.walletAccount.updateMany).not.toHaveBeenCalled();
  });
});
