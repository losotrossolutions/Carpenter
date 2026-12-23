-- CreateTable
CREATE TABLE "PriceAdjustment" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "percent" DECIMAL(7,3) NOT NULL,
    "roundTo" DECIMAL(12,2) NOT NULL,
    "targets" JSONB NOT NULL,
    "undoneAt" TIMESTAMP(3),

    CONSTRAINT "PriceAdjustment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PriceChange" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "entity" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "oldPrice" DECIMAL(12,2) NOT NULL,
    "newPrice" DECIMAL(12,2) NOT NULL,
    "adjustmentId" TEXT,
    "isUndo" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "PriceChange_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PriceChange_entity_entityId_createdAt_idx" ON "PriceChange"("entity", "entityId", "createdAt");

-- AddForeignKey
ALTER TABLE "PriceChange" ADD CONSTRAINT "PriceChange_adjustmentId_fkey" FOREIGN KEY ("adjustmentId") REFERENCES "PriceAdjustment"("id") ON DELETE SET NULL ON UPDATE CASCADE;
