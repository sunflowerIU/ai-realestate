-- CreateTable
CREATE TABLE "ImportSheet" (
    "id" UUID NOT NULL,
    "importJobId" UUID NOT NULL,
    "sheetIndex" INTEGER NOT NULL,
    "sheetName" TEXT NOT NULL,
    "headerRowNumber" INTEGER,
    "headers" JSONB NOT NULL,
    "sampleRows" JSONB NOT NULL,
    "totalRows" INTEGER NOT NULL,
    "dataRows" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ImportSheet_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ImportSheet_importJobId_idx" ON "ImportSheet"("importJobId");

-- CreateIndex
CREATE UNIQUE INDEX "ImportSheet_importJobId_sheetIndex_key" ON "ImportSheet"("importJobId", "sheetIndex");

-- AddForeignKey
ALTER TABLE "ImportSheet" ADD CONSTRAINT "ImportSheet_importJobId_fkey" FOREIGN KEY ("importJobId") REFERENCES "ImportJob"("id") ON DELETE CASCADE ON UPDATE CASCADE;
