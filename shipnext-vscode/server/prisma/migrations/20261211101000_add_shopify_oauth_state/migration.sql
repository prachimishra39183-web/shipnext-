-- CreateTable
CREATE TABLE "ShopifyOAuthState" (
    "id" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "shopDomain" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ShopifyOAuthState_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ShopifyOAuthState_state_key" ON "ShopifyOAuthState"("state");

-- CreateIndex
CREATE INDEX "ShopifyOAuthState_expiresAt_idx" ON "ShopifyOAuthState"("expiresAt");

-- CreateIndex
CREATE INDEX "ShopifyOAuthState_customerId_idx" ON "ShopifyOAuthState"("customerId");

-- AddForeignKey
ALTER TABLE "ShopifyOAuthState" ADD CONSTRAINT "ShopifyOAuthState_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
