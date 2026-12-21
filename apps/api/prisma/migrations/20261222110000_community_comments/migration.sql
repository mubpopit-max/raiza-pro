CREATE TABLE "CommunityComment" (
  "id" UUID NOT NULL,
  "postId" UUID NOT NULL,
  "authorId" UUID NOT NULL,
  "parentId" UUID,
  "content" VARCHAR(1000) NOT NULL,
  "status" "CommentStatus" NOT NULL DEFAULT 'PUBLISHED',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CommunityComment_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "CommunityComment_postId_status_createdAt_id_idx"
  ON "CommunityComment"("postId", "status", "createdAt", "id");
CREATE INDEX "CommunityComment_parentId_createdAt_idx"
  ON "CommunityComment"("parentId", "createdAt");
CREATE INDEX "CommunityComment_authorId_createdAt_idx"
  ON "CommunityComment"("authorId", "createdAt");

ALTER TABLE "CommunityComment"
  ADD CONSTRAINT "CommunityComment_postId_fkey"
  FOREIGN KEY ("postId") REFERENCES "CommunityPost"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CommunityComment"
  ADD CONSTRAINT "CommunityComment_authorId_fkey"
  FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CommunityComment"
  ADD CONSTRAINT "CommunityComment_parentId_fkey"
  FOREIGN KEY ("parentId") REFERENCES "CommunityComment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
