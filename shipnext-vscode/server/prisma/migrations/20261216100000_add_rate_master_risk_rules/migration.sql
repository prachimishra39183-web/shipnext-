CREATE TABLE "RateMasterRiskRule" (
    "id" TEXT NOT NULL,
    "rateMasterId" TEXT NOT NULL,
    "riskType" TEXT NOT NULL,
    "minOrderValue" DECIMAL(12,2) NOT NULL,
    "type" TEXT NOT NULL,
    "value" DECIMAL(12,2) NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "RateMasterRiskRule_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "RateMasterRiskRule_rateMasterId_idx"
ON "RateMasterRiskRule"("rateMasterId");

ALTER TABLE "RateMasterRiskRule"
ADD CONSTRAINT "RateMasterRiskRule_rateMasterId_fkey"
FOREIGN KEY ("rateMasterId")
REFERENCES "RateMaster"("id")
ON DELETE CASCADE
ON UPDATE CASCADE;
