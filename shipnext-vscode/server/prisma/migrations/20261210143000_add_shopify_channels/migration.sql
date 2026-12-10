-- CreateTable
CREATE TABLE "ShopifyStore" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "shopDomain" TEXT NOT NULL,
    "accessTokenEncrypted" TEXT NOT NULL,
    "scopes" TEXT,
    "status" TEXT NOT NULL DEFAULT 'CONNECTED',
    "installedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ShopifyStore_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ShopifyOrder" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "shopifyOrderId" TEXT NOT NULL,
    "orderNumber" TEXT,
    "customerName" TEXT,
    "customerEmail" TEXT,
    "totalPrice" DECIMAL(12,2),
    "currency" TEXT,
    "financialStatus" TEXT,
    "fulfillmentStatus" TEXT,
    "shipmentBookingStatus" TEXT NOT NULL DEFAULT 'NOT_BOOKED',
    "shipmentId" TEXT,
    "orderData" JSONB NOT NULL,
    "shopifyCreatedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ShopifyOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ShopifyWebhookEvent" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "topic" TEXT NOT NULL,
    "processedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ShopifyWebhookEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ShopifyStore_shopDomain_key" ON "ShopifyStore"("shopDomain");

-- CreateIndex
CREATE INDEX "ShopifyStore_customerId_idx" ON "ShopifyStore"("customerId");

-- CreateIndex
CREATE INDEX "ShopifyStore_status_idx" ON "ShopifyStore"("status");

-- CreateIndex
CREATE INDEX "ShopifyOrder_storeId_createdAt_idx" ON "ShopifyOrder"("storeId", "createdAt");

-- CreateIndex
CREATE INDEX "ShopifyOrder_shipmentBookingStatus_idx" ON "ShopifyOrder"("shipmentBookingStatus");

-- CreateIndex
CREATE UNIQUE INDEX "ShopifyOrder_storeId_shopifyOrderId_key" ON "ShopifyOrder"("storeId", "shopifyOrderId");

-- CreateIndex
CREATE UNIQUE INDEX "ShopifyWebhookEvent_eventId_key" ON "ShopifyWebhookEvent"("eventId");

-- CreateIndex
CREATE INDEX "ShopifyWebhookEvent_storeId_processedAt_idx" ON "ShopifyWebhookEvent"("storeId", "processedAt");

-- AddForeignKey
ALTER TABLE "ShopifyStore" ADD CONSTRAINT "ShopifyStore_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShopifyOrder" ADD CONSTRAINT "ShopifyOrder_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "ShopifyStore"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShopifyWebhookEvent" ADD CONSTRAINT "ShopifyWebhookEvent_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "ShopifyStore"("id") ON DELETE CASCADE ON UPDATE CASCADE;
