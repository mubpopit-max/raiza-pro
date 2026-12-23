CREATE TYPE "MembershipTier" AS ENUM ('FREE', 'PLUS', 'PRO_VIP', 'BUSINESS');
CREATE TYPE "MembershipSubscriptionStatus" AS ENUM ('PENDING_PAYMENT', 'ACTIVE', 'CANCELED', 'EXPIRED');

CREATE TABLE "MembershipSubscription" (
  "id" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "tier" "MembershipTier" NOT NULL,
  "status" "MembershipSubscriptionStatus" NOT NULL DEFAULT 'PENDING_PAYMENT',
  "startsAt" TIMESTAMP(3),
  "endsAt" TIMESTAMP(3),
  "provider" VARCHAR(40),
  "providerReference" VARCHAR(160),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "MembershipSubscription_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "MembershipSubscription_providerReference_key" ON "MembershipSubscription"("providerReference");
CREATE INDEX "MembershipSubscription_userId_status_endsAt_idx" ON "MembershipSubscription"("userId", "status", "endsAt");
CREATE INDEX "MembershipSubscription_status_endsAt_idx" ON "MembershipSubscription"("status", "endsAt");

ALTER TABLE "MembershipSubscription" ADD CONSTRAINT "MembershipSubscription_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
