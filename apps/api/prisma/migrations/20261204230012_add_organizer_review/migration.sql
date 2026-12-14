-- AlterTable
ALTER TABLE "Organizer" ADD COLUMN     "rejectionReason" TEXT,
ADD COLUMN     "reviewedAt" TIMESTAMP(3),
ADD COLUMN     "reviewedById" TEXT;

-- CreateIndex
CREATE INDEX "Organizer_reviewedById_idx" ON "Organizer"("reviewedById");

-- AddForeignKey
ALTER TABLE "Organizer" ADD CONSTRAINT "Organizer_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
