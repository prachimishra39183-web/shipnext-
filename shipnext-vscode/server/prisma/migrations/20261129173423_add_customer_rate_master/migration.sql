-- CreateTable
CREATE TABLE "RateMaster" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "customerId" TEXT,
    "courierPartner" TEXT NOT NULL,
    "shippingMode" TEXT NOT NULL,
    "zone" TEXT NOT NULL,
    "baseWeightGrams" INTEGER NOT NULL,
    "baseCharge" DECIMAL(12,2) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "effectiveFrom" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "effectiveTo" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RateMaster_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RateMasterSlab" (
    "id" TEXT NOT NULL,
    "rateMasterId" TEXT NOT NULL,
    "startsAfterWeightGrams" INTEGER NOT NULL,
    "endsAtWeightGrams" INTEGER NOT NULL,
    "slabWeightGrams" INTEGER NOT NULL,
    "chargePerSlab" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "RateMasterSlab_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RateMaster_customerId_courierPartner_shippingMode_zone_idx" ON "RateMaster"("customerId", "courierPartner", "shippingMode", "zone");

-- CreateIndex
CREATE INDEX "RateMaster_isActive_idx" ON "RateMaster"("isActive");

-- CreateIndex
CREATE UNIQUE INDEX "RateMasterSlab_rateMasterId_startsAfterWeightGrams_endsAtWe_key" ON "RateMasterSlab"("rateMasterId", "startsAfterWeightGrams", "endsAtWeightGrams");

-- AddForeignKey
ALTER TABLE "RateMaster" ADD CONSTRAINT "RateMaster_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RateMasterSlab" ADD CONSTRAINT "RateMasterSlab_rateMasterId_fkey" FOREIGN KEY ("rateMasterId") REFERENCES "RateMaster"("id") ON DELETE CASCADE ON UPDATE CASCADE;
