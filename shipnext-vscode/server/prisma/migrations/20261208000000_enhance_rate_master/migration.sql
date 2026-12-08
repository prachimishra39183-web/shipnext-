-- AlterTable
ALTER TABLE "RateMaster" ADD COLUMN     "description" TEXT,
ALTER COLUMN "courierPartner" DROP NOT NULL,
ALTER COLUMN "shippingMode" DROP NOT NULL,
ALTER COLUMN "zone" DROP NOT NULL,
ALTER COLUMN "baseWeightGrams" DROP NOT NULL,
ALTER COLUMN "baseCharge" DROP NOT NULL;

-- AlterTable
ALTER TABLE "RateMasterSlab" ADD COLUMN     "label" TEXT,
ALTER COLUMN "slabWeightGrams" DROP NOT NULL,
ALTER COLUMN "chargePerSlab" DROP NOT NULL;

-- CreateTable
CREATE TABLE "RateMasterZoneRate" (
    "id" TEXT NOT NULL,
    "slabId" TEXT NOT NULL,
    "zone" TEXT NOT NULL,
    "rate" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "RateMasterZoneRate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RateMasterCharge" (
    "id" TEXT NOT NULL,
    "rateMasterId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "value" DECIMAL(12,2) NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "RateMasterCharge_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerRateAssignment" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "rateMasterId" TEXT NOT NULL,
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CustomerRateAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RateMasterHistory" (
    "id" TEXT NOT NULL,
    "rateMasterId" TEXT,
    "adminId" TEXT,
    "action" TEXT NOT NULL,
    "details" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RateMasterHistory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RateMasterZoneRate_zone_idx" ON "RateMasterZoneRate"("zone");

-- CreateIndex
CREATE UNIQUE INDEX "RateMasterZoneRate_slabId_zone_key" ON "RateMasterZoneRate"("slabId", "zone");

-- CreateIndex
CREATE INDEX "RateMasterCharge_rateMasterId_idx" ON "RateMasterCharge"("rateMasterId");

-- CreateIndex
CREATE UNIQUE INDEX "CustomerRateAssignment_customerId_key" ON "CustomerRateAssignment"("customerId");

-- CreateIndex
CREATE INDEX "CustomerRateAssignment_rateMasterId_idx" ON "CustomerRateAssignment"("rateMasterId");

-- CreateIndex
CREATE INDEX "RateMasterHistory_rateMasterId_idx" ON "RateMasterHistory"("rateMasterId");

-- CreateIndex
CREATE INDEX "RateMasterHistory_createdAt_idx" ON "RateMasterHistory"("createdAt");

-- AddForeignKey
ALTER TABLE "RateMasterZoneRate" ADD CONSTRAINT "RateMasterZoneRate_slabId_fkey" FOREIGN KEY ("slabId") REFERENCES "RateMasterSlab"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RateMasterCharge" ADD CONSTRAINT "RateMasterCharge_rateMasterId_fkey" FOREIGN KEY ("rateMasterId") REFERENCES "RateMaster"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerRateAssignment" ADD CONSTRAINT "CustomerRateAssignment_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerRateAssignment" ADD CONSTRAINT "CustomerRateAssignment_rateMasterId_fkey" FOREIGN KEY ("rateMasterId") REFERENCES "RateMaster"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RateMasterHistory" ADD CONSTRAINT "RateMasterHistory_rateMasterId_fkey" FOREIGN KEY ("rateMasterId") REFERENCES "RateMaster"("id") ON DELETE SET NULL ON UPDATE CASCADE;