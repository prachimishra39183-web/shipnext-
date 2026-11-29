-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "CourierPartner" ADD VALUE 'AMAZON';
ALTER TYPE "CourierPartner" ADD VALUE 'XPRESBEES';
ALTER TYPE "CourierPartner" ADD VALUE 'EKART';

-- AlterTable
ALTER TABLE "Shipment" ADD COLUMN     "cancellationNote" TEXT,
ADD COLUMN     "cancellationReason" TEXT,
ADD COLUMN     "cancellationStatus" TEXT,
ADD COLUMN     "cancelledAt" TIMESTAMP(3);
