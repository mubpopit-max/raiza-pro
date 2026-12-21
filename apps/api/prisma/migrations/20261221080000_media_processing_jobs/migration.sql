CREATE TYPE "MediaJobStatus" AS ENUM ('QUEUED', 'PROCESSING', 'COMPLETED', 'FAILED');
CREATE TYPE "MediaRenditionKind" AS ENUM ('THUMBNAIL', 'IMAGE_PREVIEW', 'HLS_MASTER', 'HLS_VARIANT');

CREATE TABLE "MediaProcessingJob" (
  "id" UUID NOT NULL,
  "mediaAssetId" UUID NOT NULL,
  "status" "MediaJobStatus" NOT NULL DEFAULT 'QUEUED',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "lastError" VARCHAR(1000),
  "lockedAt" TIMESTAMP(3),
  "completedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "MediaProcessingJob_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "MediaRendition" (
  "id" UUID NOT NULL,
  "mediaAssetId" UUID NOT NULL,
  "kind" "MediaRenditionKind" NOT NULL,
  "name" VARCHAR(40),
  "storageKey" VARCHAR(512) NOT NULL,
  "mimeType" VARCHAR(120) NOT NULL,
  "width" INTEGER,
  "height" INTEGER,
  "bitrate" INTEGER,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "MediaRendition_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "MediaProcessingJob_mediaAssetId_key" ON "MediaProcessingJob"("mediaAssetId");
CREATE INDEX "MediaProcessingJob_status_createdAt_idx" ON "MediaProcessingJob"("status", "createdAt");
CREATE UNIQUE INDEX "MediaRendition_storageKey_key" ON "MediaRendition"("storageKey");
CREATE INDEX "MediaRendition_mediaAssetId_kind_idx" ON "MediaRendition"("mediaAssetId", "kind");

ALTER TABLE "MediaProcessingJob" ADD CONSTRAINT "MediaProcessingJob_mediaAssetId_fkey" FOREIGN KEY ("mediaAssetId") REFERENCES "MediaAsset"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MediaRendition" ADD CONSTRAINT "MediaRendition_mediaAssetId_fkey" FOREIGN KEY ("mediaAssetId") REFERENCES "MediaAsset"("id") ON DELETE CASCADE ON UPDATE CASCADE;
