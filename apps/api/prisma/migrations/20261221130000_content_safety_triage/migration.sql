CREATE TYPE "ContentSafetyTargetType" AS ENUM ('POST', 'COMMENT');
CREATE TYPE "ContentSafetyFlagStatus" AS ENUM ('OPEN', 'REVIEWING', 'CLEARED', 'ACTIONED');
CREATE TABLE "ContentSafetyFlag" (
  "id" UUID NOT NULL,
  "targetType" "ContentSafetyTargetType" NOT NULL,
  "targetId" UUID NOT NULL,
  "authorId" UUID NOT NULL,
  "reviewerId" UUID,
  "score" INTEGER NOT NULL,
  "signals" JSONB NOT NULL,
  "status" "ContentSafetyFlagStatus" NOT NULL DEFAULT 'OPEN',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reviewedAt" TIMESTAMP(3),
  CONSTRAINT "ContentSafetyFlag_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ContentSafetyFlag_targetType_targetId_key" ON "ContentSafetyFlag"("targetType", "targetId");
CREATE INDEX "ContentSafetyFlag_status_score_createdAt_idx" ON "ContentSafetyFlag"("status", "score", "createdAt");
CREATE INDEX "ContentSafetyFlag_authorId_createdAt_idx" ON "ContentSafetyFlag"("authorId", "createdAt");
ALTER TABLE "ContentSafetyFlag" ADD CONSTRAINT "ContentSafetyFlag_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ContentSafetyFlag" ADD CONSTRAINT "ContentSafetyFlag_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
