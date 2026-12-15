ALTER TABLE "Shipment"
ADD COLUMN "businessType" TEXT,
ADD COLUMN "courierServiceType" TEXT;

CREATE INDEX "Shipment_businessType_createdAt_idx"
ON "Shipment" ("businessType", "createdAt");

CREATE INDEX "Shipment_courierPartner_businessType_idx"
ON "Shipment" ("courierPartner", "businessType");
