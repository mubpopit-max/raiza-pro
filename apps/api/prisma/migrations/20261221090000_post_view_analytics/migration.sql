CREATE TABLE "PostView" (
  "id" UUID NOT NULL,
  "postId" UUID NOT NULL,
  "viewerId" UUID NOT NULL,
  "day" DATE NOT NULL,
  "viewedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PostView_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PostView_postId_viewerId_day_key" ON "PostView"("postId", "viewerId", "day");
CREATE INDEX "PostView_postId_viewedAt_idx" ON "PostView"("postId", "viewedAt");
CREATE INDEX "PostView_viewerId_viewedAt_idx" ON "PostView"("viewerId", "viewedAt");
ALTER TABLE "PostView" ADD CONSTRAINT "PostView_postId_fkey" FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PostView" ADD CONSTRAINT "PostView_viewerId_fkey" FOREIGN KEY ("viewerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
