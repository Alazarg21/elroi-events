-- CreateEnum
CREATE TYPE "ReceivingAccountOwnerType" AS ENUM ('ORGANIZER', 'PLATFORM');

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN     "receivingAccountId" TEXT;

-- CreateTable
CREATE TABLE "ReceivingAccount" (
    "id" TEXT NOT NULL,
    "ownerType" "ReceivingAccountOwnerType" NOT NULL,
    "organizerId" TEXT,
    "provider" TEXT NOT NULL,
    "accountHolderName" TEXT NOT NULL,
    "accountNumber" TEXT NOT NULL,
    "instructions" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReceivingAccount_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ReceivingAccount_ownerType_organizerId_isActive_idx" ON "ReceivingAccount"("ownerType", "organizerId", "isActive");

-- CreateIndex
CREATE INDEX "Payment_receivingAccountId_idx" ON "Payment"("receivingAccountId");

-- AddForeignKey
ALTER TABLE "ReceivingAccount" ADD CONSTRAINT "ReceivingAccount_organizerId_fkey" FOREIGN KEY ("organizerId") REFERENCES "Organizer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_receivingAccountId_fkey" FOREIGN KEY ("receivingAccountId") REFERENCES "ReceivingAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
