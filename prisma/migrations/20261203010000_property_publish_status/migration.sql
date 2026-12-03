CREATE TYPE "PropertyPublishStatus" AS ENUM ('PUBLISHED', 'UNPUBLISHED');

ALTER TABLE "Property"
    ADD COLUMN "publishStatus" "PropertyPublishStatus" NOT NULL DEFAULT 'UNPUBLISHED';

CREATE INDEX "Property_agentId_publishStatus_idx" ON "Property"("agentId", "publishStatus");
