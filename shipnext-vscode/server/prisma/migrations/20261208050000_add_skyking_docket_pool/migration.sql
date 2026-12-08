
CREATE TABLE "SkykingDocket" (
    "id" TEXT NOT NULL,
    "docketNumber" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'AVAILABLE',
    "shipmentId" TEXT,
    "assignedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SkykingDocket_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SkykingDocket_docketNumber_key"
ON "SkykingDocket"("docketNumber");

CREATE UNIQUE INDEX "SkykingDocket_shipmentId_key"
ON "SkykingDocket"("shipmentId");

CREATE INDEX "SkykingDocket_status_docketNumber_idx"
ON "SkykingDocket"("status", "docketNumber");
