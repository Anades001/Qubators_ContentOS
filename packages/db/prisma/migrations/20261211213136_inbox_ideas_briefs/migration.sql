-- AlterTable
ALTER TABLE "briefs" ADD COLUMN     "format" "ContentType",
ADD COLUMN     "guardrailWarnings" JSONB,
ADD COLUMN     "platform" "Platform",
ADD COLUMN     "targetAudience" TEXT;

-- AlterTable
ALTER TABLE "ideas" ADD COLUMN     "angle" TEXT;

-- AlterTable
ALTER TABLE "inbox_items" ADD COLUMN     "aiJobId" TEXT,
ADD COLUMN     "convertedIdeaId" TEXT,
ADD COLUMN     "title" TEXT;

-- AddForeignKey
ALTER TABLE "inbox_items" ADD CONSTRAINT "inbox_items_convertedIdeaId_fkey" FOREIGN KEY ("convertedIdeaId") REFERENCES "ideas"("id") ON DELETE SET NULL ON UPDATE CASCADE;
