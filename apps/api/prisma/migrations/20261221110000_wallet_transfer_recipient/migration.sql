ALTER TABLE "WalletTransaction" ADD COLUMN "targetUserId" UUID;
CREATE INDEX "WalletTransaction_targetUserId_createdAt_idx" ON "WalletTransaction"("targetUserId", "createdAt");
ALTER TABLE "WalletTransaction" ADD CONSTRAINT "WalletTransaction_targetUserId_fkey" FOREIGN KEY ("targetUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
