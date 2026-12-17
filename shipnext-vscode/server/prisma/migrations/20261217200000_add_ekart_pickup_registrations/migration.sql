
CREATE TABLE "EkartPickupRegistration" (
    "id" TEXT NOT NULL,
    "pickupLocationId" TEXT NOT NULL,
    "accountType" TEXT NOT NULL,
    "alias" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "error" TEXT,
    "registeredAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EkartPickupRegistration_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "EkartPickupRegistration_pickupLocationId_accountType_key"
ON "EkartPickupRegistration"("pickupLocationId", "accountType");

CREATE INDEX "EkartPickupRegistration_status_idx"
ON "EkartPickupRegistration"("status");

ALTER TABLE "EkartPickupRegistration"
ADD CONSTRAINT "EkartPickupRegistration_pickupLocationId_fkey"
FOREIGN KEY ("pickupLocationId")
REFERENCES "PickupLocation"("id")
ON DELETE CASCADE
ON UPDATE CASCADE;
