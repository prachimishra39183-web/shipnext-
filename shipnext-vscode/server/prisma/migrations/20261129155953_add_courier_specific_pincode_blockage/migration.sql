/*
  Warnings:

  - A unique constraint covering the columns `[pincode,courierPartner]` on the table `BlockedPincode` will be added. If there are existing duplicate values, this will fail.

*/
-- DropIndex
DROP INDEX "BlockedPincode_pincode_key";

-- AlterTable
ALTER TABLE "BlockedPincode" ADD COLUMN     "courierPartner" TEXT NOT NULL DEFAULT 'ALL';

-- CreateIndex
CREATE INDEX "BlockedPincode_courierPartner_idx" ON "BlockedPincode"("courierPartner");

-- CreateIndex
CREATE UNIQUE INDEX "BlockedPincode_pincode_courierPartner_key" ON "BlockedPincode"("pincode", "courierPartner");
