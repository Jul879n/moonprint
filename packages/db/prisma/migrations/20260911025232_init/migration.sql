-- CreateEnum
CREATE TYPE "ConsumptionReason" AS ENUM ('PRINT', 'PURGE', 'WASTE', 'ADJUSTMENT');

-- CreateEnum
CREATE TYPE "PrintJobStatus" AS ENUM ('QUEUED', 'UPLOADING', 'PRINTING', 'PAUSED', 'COMPLETED', 'CANCELLED', 'FAILED');

-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('DRAFT', 'QUOTED', 'APPROVED', 'IN_PRODUCTION', 'READY', 'DELIVERED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "CostKind" AS ENUM ('ESTIMATE', 'ACTUAL');

-- CreateTable
CREATE TABLE "Printer" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "moonrakerUrl" TEXT NOT NULL,
    "apiKey" TEXT,
    "cfAccessId" TEXT,
    "cfAccessSecret" TEXT,
    "powerPrintingW" INTEGER NOT NULL DEFAULT 120,
    "powerIdleW" INTEGER NOT NULL DEFAULT 8,
    "autoStartQueue" BOOLEAN NOT NULL DEFAULT false,
    "lastState" TEXT,
    "lastSeenAt" TIMESTAMP(3),
    "lastSnapshot" JSONB,

    CONSTRAINT "Printer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SpoolRef" (
    "id" TEXT NOT NULL,
    "spoolmanSpoolId" INTEGER NOT NULL,
    "materialName" TEXT NOT NULL,
    "colorName" TEXT NOT NULL,
    "colorHex" TEXT,
    "costPerGramCLP" INTEGER NOT NULL,
    "lowStockG" INTEGER NOT NULL DEFAULT 150,
    "cachedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SpoolRef_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FilamentConsumption" (
    "id" TEXT NOT NULL,
    "spoolRefId" TEXT NOT NULL,
    "grams" INTEGER NOT NULL,
    "reason" "ConsumptionReason" NOT NULL,
    "printJobId" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FilamentConsumption_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Item" (
    "id" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "postProcessMin" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "Item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GcodeFile" (
    "id" TEXT NOT NULL,
    "itemId" TEXT,
    "originalName" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "sizeBytes" BIGINT NOT NULL,
    "sha256" TEXT NOT NULL,
    "slicer" TEXT,
    "estimatedSeconds" INTEGER,
    "layerCount" INTEGER,
    "objectCount" INTEGER,
    "objectNames" TEXT[],
    "thumbnailKey" TEXT,
    "parseWarnings" TEXT[],
    "parsedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GcodeFile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GcodeFilament" (
    "id" TEXT NOT NULL,
    "gcodeFileId" TEXT NOT NULL,
    "extruderIndex" INTEGER NOT NULL DEFAULT 0,
    "grams" DECIMAL(9,3) NOT NULL,
    "lengthMm" DECIMAL(12,3),

    CONSTRAINT "GcodeFilament_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PrintJob" (
    "id" TEXT NOT NULL,
    "printerId" TEXT NOT NULL,
    "gcodeFileId" TEXT NOT NULL,
    "orderLineId" TEXT,
    "spoolRefId" TEXT,
    "status" "PrintJobStatus" NOT NULL DEFAULT 'QUEUED',
    "priority" INTEGER NOT NULL DEFAULT 0,
    "progress" DECIMAL(5,4) NOT NULL DEFAULT 0,
    "moonrakerFilename" TEXT,
    "moonrakerJobId" TEXT,
    "queuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "etaAt" TIMESTAMP(3),
    "estimatedSeconds" INTEGER,
    "estimatedGrams" DECIMAL(9,3),
    "actualSeconds" INTEGER,
    "actualGrams" DECIMAL(9,3),
    "failureReason" TEXT,
    "estimateId" TEXT,
    "actualId" TEXT,

    CONSTRAINT "PrintJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Customer" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "rut" TEXT,
    "notes" TEXT,

    CONSTRAINT "Customer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Order" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "status" "OrderStatus" NOT NULL DEFAULT 'DRAFT',
    "dueAt" TIMESTAMP(3),
    "notes" TEXT,
    "publicTokenHash" TEXT,
    "publicTokenExpiresAt" TIMESTAMP(3),
    "totalNetCLP" INTEGER NOT NULL DEFAULT 0,
    "totalGrossCLP" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Order_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderLine" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "itemId" TEXT,
    "gcodeFileId" TEXT,
    "description" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "unitPriceCLP" INTEGER NOT NULL,
    "quoteId" TEXT,

    CONSTRAINT "OrderLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderPhoto" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "caption" TEXT,
    "publicVisible" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrderPhoto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CostingProfile" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "electricityCLPkWh" INTEGER NOT NULL,
    "machineCostCLP" INTEGER NOT NULL,
    "machineLifetimeHours" INTEGER NOT NULL DEFAULT 5000,
    "maintenanceCLPYear" INTEGER NOT NULL DEFAULT 0,
    "annualUseHours" INTEGER NOT NULL DEFAULT 1000,
    "failureRatePct" DECIMAL(5,4) NOT NULL DEFAULT 0.07,
    "laborCLPHour" INTEGER NOT NULL,
    "setupMinutes" INTEGER NOT NULL DEFAULT 10,
    "consumablesCLPJob" INTEGER NOT NULL DEFAULT 0,
    "overheadPct" DECIMAL(5,4) NOT NULL DEFAULT 0,
    "marginPct" DECIMAL(5,4) NOT NULL DEFAULT 0.40,
    "vatPct" DECIMAL(5,4) NOT NULL DEFAULT 0.19,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CostingProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CostSnapshot" (
    "id" TEXT NOT NULL,
    "kind" "CostKind" NOT NULL,
    "profileId" TEXT,
    "profileFrozen" JSONB NOT NULL,
    "seconds" INTEGER NOT NULL,
    "grams" DECIMAL(9,3) NOT NULL,
    "filamentCLP" INTEGER NOT NULL,
    "energyCLP" INTEGER NOT NULL,
    "machineCLP" INTEGER NOT NULL,
    "laborSetupCLP" INTEGER NOT NULL,
    "laborPostCLP" INTEGER NOT NULL,
    "consumablesCLP" INTEGER NOT NULL,
    "riskCLP" INTEGER NOT NULL,
    "overheadCLP" INTEGER NOT NULL,
    "costTotalCLP" INTEGER NOT NULL,
    "marginCLP" INTEGER NOT NULL,
    "priceNetCLP" INTEGER NOT NULL,
    "priceGrossCLP" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CostSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SpoolRef_spoolmanSpoolId_key" ON "SpoolRef"("spoolmanSpoolId");

-- CreateIndex
CREATE INDEX "FilamentConsumption_spoolRefId_createdAt_idx" ON "FilamentConsumption"("spoolRefId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "FilamentConsumption_printJobId_reason_key" ON "FilamentConsumption"("printJobId", "reason");

-- CreateIndex
CREATE UNIQUE INDEX "Item_sku_key" ON "Item"("sku");

-- CreateIndex
CREATE UNIQUE INDEX "GcodeFile_sha256_key" ON "GcodeFile"("sha256");

-- CreateIndex
CREATE UNIQUE INDEX "GcodeFilament_gcodeFileId_extruderIndex_key" ON "GcodeFilament"("gcodeFileId", "extruderIndex");

-- CreateIndex
CREATE UNIQUE INDEX "PrintJob_estimateId_key" ON "PrintJob"("estimateId");

-- CreateIndex
CREATE UNIQUE INDEX "PrintJob_actualId_key" ON "PrintJob"("actualId");

-- CreateIndex
CREATE INDEX "PrintJob_status_priority_queuedAt_idx" ON "PrintJob"("status", "priority", "queuedAt");

-- CreateIndex
CREATE UNIQUE INDEX "PrintJob_printerId_moonrakerJobId_key" ON "PrintJob"("printerId", "moonrakerJobId");

-- CreateIndex
CREATE INDEX "Customer_name_idx" ON "Customer"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Order_code_key" ON "Order"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Order_publicTokenHash_key" ON "Order"("publicTokenHash");

-- CreateIndex
CREATE INDEX "Order_status_dueAt_idx" ON "Order"("status", "dueAt");

-- CreateIndex
CREATE UNIQUE INDEX "OrderLine_quoteId_key" ON "OrderLine"("quoteId");

-- AddForeignKey
ALTER TABLE "FilamentConsumption" ADD CONSTRAINT "FilamentConsumption_spoolRefId_fkey" FOREIGN KEY ("spoolRefId") REFERENCES "SpoolRef"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FilamentConsumption" ADD CONSTRAINT "FilamentConsumption_printJobId_fkey" FOREIGN KEY ("printJobId") REFERENCES "PrintJob"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GcodeFile" ADD CONSTRAINT "GcodeFile_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "Item"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GcodeFilament" ADD CONSTRAINT "GcodeFilament_gcodeFileId_fkey" FOREIGN KEY ("gcodeFileId") REFERENCES "GcodeFile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrintJob" ADD CONSTRAINT "PrintJob_printerId_fkey" FOREIGN KEY ("printerId") REFERENCES "Printer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrintJob" ADD CONSTRAINT "PrintJob_gcodeFileId_fkey" FOREIGN KEY ("gcodeFileId") REFERENCES "GcodeFile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrintJob" ADD CONSTRAINT "PrintJob_orderLineId_fkey" FOREIGN KEY ("orderLineId") REFERENCES "OrderLine"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrintJob" ADD CONSTRAINT "PrintJob_spoolRefId_fkey" FOREIGN KEY ("spoolRefId") REFERENCES "SpoolRef"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrintJob" ADD CONSTRAINT "PrintJob_estimateId_fkey" FOREIGN KEY ("estimateId") REFERENCES "CostSnapshot"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrintJob" ADD CONSTRAINT "PrintJob_actualId_fkey" FOREIGN KEY ("actualId") REFERENCES "CostSnapshot"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderLine" ADD CONSTRAINT "OrderLine_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderLine" ADD CONSTRAINT "OrderLine_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "Item"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderLine" ADD CONSTRAINT "OrderLine_gcodeFileId_fkey" FOREIGN KEY ("gcodeFileId") REFERENCES "GcodeFile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderLine" ADD CONSTRAINT "OrderLine_quoteId_fkey" FOREIGN KEY ("quoteId") REFERENCES "CostSnapshot"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderPhoto" ADD CONSTRAINT "OrderPhoto_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;
