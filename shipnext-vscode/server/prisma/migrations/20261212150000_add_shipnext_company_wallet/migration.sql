
CREATE TABLE "CompanyWallet" (
    "id" TEXT NOT NULL,
    "companyName" TEXT NOT NULL DEFAULT 'ShipNext',
    "balance" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CompanyWallet_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CompanyWalletTransaction" (
    "id" TEXT NOT NULL,
    "walletId" TEXT NOT NULL,
    "type" "TransactionType" NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "description" TEXT,
    "reference" TEXT NOT NULL,
    "balanceBefore" DECIMAL(12,2) NOT NULL,
    "balanceAfter" DECIMAL(12,2) NOT NULL,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CompanyWalletTransaction_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CompanyWalletTransaction_reference_key"
ON "CompanyWalletTransaction"("reference");

CREATE INDEX "CompanyWalletTransaction_walletId_createdAt_idx"
ON "CompanyWalletTransaction"("walletId", "createdAt");

CREATE INDEX "CompanyWalletTransaction_type_createdAt_idx"
ON "CompanyWalletTransaction"("type", "createdAt");

ALTER TABLE "CompanyWalletTransaction"
ADD CONSTRAINT "CompanyWalletTransaction_walletId_fkey"
FOREIGN KEY ("walletId")
REFERENCES "CompanyWallet"("id")
ON DELETE RESTRICT
ON UPDATE CASCADE;
