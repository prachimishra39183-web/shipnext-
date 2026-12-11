ALTER TABLE "ShipmentInvoice"
ADD COLUMN "refrensInvoiceId" TEXT,
ADD COLUMN "refrensInvoiceNumber" TEXT,
ADD COLUMN "refrensPdfUrl" TEXT,
ADD COLUMN "refrensStatus" TEXT NOT NULL DEFAULT 'NOT_SYNCED';
