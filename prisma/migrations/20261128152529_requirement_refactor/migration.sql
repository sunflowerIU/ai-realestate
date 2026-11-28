-- AlterEnum
ALTER TYPE "TransactionType" ADD VALUE 'BUY';

-- AlterTable
ALTER TABLE "BuyerRequirement" ADD COLUMN     "builtUpAreaSqMm" BIGINT,
ADD COLUMN     "facing" "Facing",
ADD COLUMN     "landAreaUnit" "LandAreaUnit",
ADD COLUMN     "maxLandAreaValue" TEXT,
ADD COLUMN     "minLandAreaValue" TEXT;
