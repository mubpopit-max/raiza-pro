import { BadRequestException, Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { Prisma, UserStatus, WalletAsset, WalletEntryDirection, WalletTransactionType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.module';
import { TransferDto } from './dto/transfer.dto';
import { WalletQueryDto } from './dto/wallet-query.dto';

@Injectable()
export class WalletService {
  constructor(private readonly prisma: PrismaService) {}

  private ensureAccount(tx: Prisma.TransactionClient, userId: string, asset: WalletAsset) {
    return tx.walletAccount.upsert({
      where: { userId_asset: { userId, asset } },
      create: { userId, asset },
      update: {},
      select: { id: true, asset: true, balance: true },
    });
  }

  async balances(userId: string) {
    const accounts = await Promise.all([
      this.ensureAccount(this.prisma, userId, WalletAsset.RZC),
      this.ensureAccount(this.prisma, userId, WalletAsset.RAIZA_CASH),
    ]);
    return {
      accounts: accounts.map((account) => ({
        asset: account.asset,
        balance: account.balance.toString(),
        unit: account.asset === WalletAsset.RZC ? 'RZC' : 'minor cash units',
      })),
      policy: {
        rzc: 'RZC is an in-platform utility balance. No external cash value or redemption is implied.',
        raizaCash: 'RAIZA CASH is a separate creator earnings balance. Deposits, withdrawals and settlement are not enabled until approved payment providers are configured.',
      },
    };
  }

  async transferRzc(senderId: string, dto: TransferDto) {
    const username = dto.recipientUsername.toLowerCase();
    const amount = BigInt(dto.amount);
    const recipient = await this.prisma.user.findUnique({
      where: { username },
      select: { id: true, username: true, status: true },
    });
    if (!recipient || recipient.status !== UserStatus.ACTIVE) throw new NotFoundException('Recipient account not found');
    if (recipient.id === senderId) throw new BadRequestException('Cannot transfer RZC to yourself');

    try {
      return await this.prisma.$transaction(async (tx) => {
        const previous = await tx.walletTransaction.findUnique({
          where: { actorUserId_idempotencyKey: { actorUserId: senderId, idempotencyKey: dto.idempotencyKey } },
          select: { id: true, asset: true, amount: true, type: true, targetUserId: true },
        });
        if (previous) {
          if (previous.asset !== WalletAsset.RZC || previous.amount !== amount || previous.targetUserId !== recipient.id) {
            throw new ConflictException('Idempotency key was already used for another transfer');
          }
          return { transactionId: previous.id, asset: previous.asset, amount: previous.amount.toString(), alreadyProcessed: true };
        }

        const senderAccount = await this.ensureAccount(tx, senderId, WalletAsset.RZC);
        const recipientAccount = await this.ensureAccount(tx, recipient.id, WalletAsset.RZC);
        const debited = await tx.walletAccount.updateMany({
          where: { id: senderAccount.id, balance: { gte: amount } },
          data: { balance: { decrement: amount } },
        });
        if (debited.count !== 1) throw new BadRequestException('Insufficient RZC balance');

        await tx.walletAccount.update({
          where: { id: recipientAccount.id },
          data: { balance: { increment: amount } },
        });
        const transaction = await tx.walletTransaction.create({
          data: {
            actorUserId: senderId,
            targetUserId: recipient.id,
            idempotencyKey: dto.idempotencyKey,
            type: WalletTransactionType.TRANSFER,
            asset: WalletAsset.RZC,
            amount,
          },
          select: { id: true, asset: true, amount: true, createdAt: true },
        });
        await tx.walletEntry.createMany({
          data: [
            { transactionId: transaction.id, accountId: senderAccount.id, direction: WalletEntryDirection.DEBIT, amount },
            { transactionId: transaction.id, accountId: recipientAccount.id, direction: WalletEntryDirection.CREDIT, amount },
          ],
        });
        return {
          transactionId: transaction.id,
          asset: transaction.asset,
          amount: transaction.amount.toString(),
          recipientUsername: recipient.username,
          createdAt: transaction.createdAt,
          alreadyProcessed: false,
        };
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') {
        const previous = await this.prisma.walletTransaction.findUnique({
          where: { actorUserId_idempotencyKey: { actorUserId: senderId, idempotencyKey: dto.idempotencyKey } },
          select: { id: true, asset: true, amount: true, targetUserId: true },
        });
        if (previous && previous.asset === WalletAsset.RZC && previous.amount === amount && previous.targetUserId === recipient.id) {
          return { transactionId: previous.id, asset: previous.asset, amount: previous.amount.toString(), alreadyProcessed: true };
        }
        throw new ConflictException('Wallet transaction could not be completed');
      }
      throw error;
    }
  }

  async history(userId: string, query: WalletQueryDto) {
    const rows = await this.prisma.walletEntry.findMany({
      where: { account: { userId } },
      take: query.limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: {
        id: true,
        direction: true,
        amount: true,
        createdAt: true,
        transaction: { select: { id: true, asset: true, type: true, amount: true, createdAt: true } },
      },
    });
    const hasMore = rows.length > query.limit;
    const items = (hasMore ? rows.slice(0, query.limit) : rows).map((entry) => ({
      id: entry.id,
      direction: entry.direction,
      amount: entry.amount.toString(),
      asset: entry.transaction.asset,
      type: entry.transaction.type,
      transactionId: entry.transaction.id,
      createdAt: entry.createdAt,
    }));
    return { items, nextCursor: hasMore ? items[items.length - 1]?.id ?? null : null };
  }
}
