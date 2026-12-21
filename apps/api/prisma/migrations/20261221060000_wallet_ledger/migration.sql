CREATE TYPE "WalletAsset" AS ENUM ('RZC', 'RAIZA_CASH');
CREATE TYPE "WalletEntryDirection" AS ENUM ('DEBIT', 'CREDIT');
CREATE TYPE "WalletTransactionType" AS ENUM ('TRANSFER', 'CREATOR_EARNING', 'PURCHASE', 'REFUND', 'PAYMENT_SETTLEMENT', 'ADMIN_ADJUSTMENT');

CREATE TABLE "WalletAccount" (
  "id" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "asset" "WalletAsset" NOT NULL,
  "balance" BIGINT NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "WalletAccount_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "WalletTransaction" (
  "id" UUID NOT NULL,
  "actorUserId" UUID NOT NULL,
  "idempotencyKey" VARCHAR(80) NOT NULL,
  "type" "WalletTransactionType" NOT NULL,
  "asset" "WalletAsset" NOT NULL,
  "amount" BIGINT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "WalletTransaction_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "WalletEntry" (
  "id" UUID NOT NULL,
  "transactionId" UUID NOT NULL,
  "accountId" UUID NOT NULL,
  "direction" "WalletEntryDirection" NOT NULL,
  "amount" BIGINT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "WalletEntry_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "WalletAccount_userId_asset_key" ON "WalletAccount"("userId", "asset");
CREATE INDEX "WalletAccount_userId_createdAt_idx" ON "WalletAccount"("userId", "createdAt");
CREATE UNIQUE INDEX "WalletTransaction_actorUserId_idempotencyKey_key" ON "WalletTransaction"("actorUserId", "idempotencyKey");
CREATE INDEX "WalletTransaction_actorUserId_createdAt_id_idx" ON "WalletTransaction"("actorUserId", "createdAt", "id");
CREATE INDEX "WalletEntry_accountId_createdAt_id_idx" ON "WalletEntry"("accountId", "createdAt", "id");
CREATE INDEX "WalletEntry_transactionId_idx" ON "WalletEntry"("transactionId");

ALTER TABLE "WalletAccount" ADD CONSTRAINT "WalletAccount_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "WalletTransaction" ADD CONSTRAINT "WalletTransaction_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "WalletEntry" ADD CONSTRAINT "WalletEntry_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "WalletTransaction"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "WalletEntry" ADD CONSTRAINT "WalletEntry_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "WalletAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;
