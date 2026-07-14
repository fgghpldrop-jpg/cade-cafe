-- CreateEnum
CREATE TYPE "KitchenItemStatus" AS ENUM ('PENDING', 'COOKING', 'READY', 'SERVED');

-- AlterTable
ALTER TABLE "Organization" ADD COLUMN "menuLogoUrl" TEXT,
ADD COLUMN "menuPrimaryColor" TEXT NOT NULL DEFAULT '#2563eb',
ADD COLUMN "menuShowPrices" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "OrderItem" ADD COLUMN "kitchenStatus" "KitchenItemStatus" NOT NULL DEFAULT 'PENDING';

-- CreateIndex
CREATE INDEX "OrderItem_kitchenStatus_idx" ON "OrderItem"("kitchenStatus");
