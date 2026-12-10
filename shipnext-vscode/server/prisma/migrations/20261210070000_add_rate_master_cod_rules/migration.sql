CREATE TABLE "RateMasterCodRule" (
    "id" TEXT NOT NULL,
    "rateMasterId" TEXT NOT NULL,
    "minOrderValue" DECIMAL(12,2) NOT NULL,
    "maxOrderValue" DECIMAL(12,2),
    "type" TEXT NOT NULL,
    "value" DECIMAL(12,2) NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "RateMasterCodRule_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "RateMasterCodRule_rateMasterId_idx"
ON "RateMasterCodRule"("rateMasterId");

ALTER TABLE "RateMasterCodRule"
ADD CONSTRAINT "RateMasterCodRule_rateMasterId_fkey"
FOREIGN KEY ("rateMasterId")
REFERENCES "RateMaster"("id")
ON DELETE CASCADE
ON UPDATE CASCADE;