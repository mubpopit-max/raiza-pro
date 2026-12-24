CREATE TABLE "AdminAccessGrant" (
  "id" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "permissions" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "isOwner" BOOLEAN NOT NULL DEFAULT false,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "grantedById" UUID,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AdminAccessGrant_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AdminAccessGrant_userId_key" ON "AdminAccessGrant"("userId");
CREATE INDEX "AdminAccessGrant_active_createdAt_idx" ON "AdminAccessGrant"("active", "createdAt");
ALTER TABLE "AdminAccessGrant" ADD CONSTRAINT "AdminAccessGrant_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "AdminAuditLog" (
  "id" UUID NOT NULL,
  "actorId" UUID NOT NULL,
  "targetId" UUID,
  "action" VARCHAR(80) NOT NULL,
  "details" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AdminAuditLog_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "AdminAuditLog_actorId_createdAt_idx" ON "AdminAuditLog"("actorId", "createdAt");
CREATE INDEX "AdminAuditLog_targetId_createdAt_idx" ON "AdminAuditLog"("targetId", "createdAt");
