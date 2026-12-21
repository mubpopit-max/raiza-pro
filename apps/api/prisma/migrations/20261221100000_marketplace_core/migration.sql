CREATE TYPE "MarketplaceItemStatus" AS ENUM ('ACTIVE', 'ARCHIVED');
CREATE TYPE "MarketplaceOrderStatus" AS ENUM ('PAID', 'CANCELLED', 'REFUNDED');

CREATE TABLE "MarketplaceItem" (
  "id" UUID NOT NULL,
  "sellerId" UUID NOT NULL,
  "mediaAssetId" UUID,
  "title" VARCHAR(120) NOT NULL,
  "description" VARCHAR(2000) NOT NULL DEFAULT '',
  "priceRzc" BIGINT NOT NULL,
  "status" "MarketplaceItemStatus" NOT NULL DEFAULT 'ACTIVE',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "MarketplaceItem_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "MarketplaceOrder" (
  "id" UUID NOT NULL,
  "buyerId" UUID NOT NULL,
  "itemId" UUID NOT NULL,
  "walletTransactionId" UUID NOT NULL,
  "priceRzc" BIGINT NOT NULL,
  "status" "MarketplaceOrderStatus" NOT NULL DEFAULT 'PAID',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "MarketplaceOrder_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "MarketplaceItem_mediaAssetId_key" ON "MarketplaceItem"("mediaAssetId");
CREATE INDEX "MarketplaceItem_status_createdAt_id_idx" ON "MarketplaceItem"("status", "createdAt", "id");
CREATE INDEX "MarketplaceItem_sellerId_createdAt_idx" ON "MarketplaceItem"("sellerId", "createdAt");
CREATE UNIQUE INDEX "MarketplaceOrder_walletTransactionId_key" ON "MarketplaceOrder"("walletTransactionId");
CREATE INDEX "MarketplaceOrder_buyerId_createdAt_id_idx" ON "MarketplaceOrder"("buyerId", "createdAt", "id");
CREATE INDEX "MarketplaceOrder_itemId_createdAt_idx" ON "MarketplaceOrder"("itemId", "createdAt");

ALTER TABLE "MarketplaceItem" ADD CONSTRAINT "MarketplaceItem_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MarketplaceItem" ADD CONSTRAINT "MarketplaceItem_mediaAssetId_fkey" FOREIGN KEY ("mediaAssetId") REFERENCES "MediaAsset"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "MarketplaceOrder" ADD CONSTRAINT "MarketplaceOrder_buyerId_fkey" FOREIGN KEY ("buyerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MarketplaceOrder" ADD CONSTRAINT "MarketplaceOrder_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "MarketplaceItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "MarketplaceOrder" ADD CONSTRAINT "MarketplaceOrder_walletTransactionId_fkey" FOREIGN KEY ("walletTransactionId") REFERENCES "WalletTransaction"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
