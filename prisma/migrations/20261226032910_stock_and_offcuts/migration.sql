-- AlterTable
ALTER TABLE "EdgeBanding" ADD COLUMN     "stockMeters" DOUBLE PRECISION NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Hardware" ADD COLUMN     "stockQty" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Material" ADD COLUMN     "stockSheets" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Project" ADD COLUMN     "stockConsumption" JSONB,
ADD COLUMN     "useStock" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "Offcut" (
    "id" TEXT NOT NULL,
    "materialId" TEXT NOT NULL,
    "lengthM" DOUBLE PRECISION NOT NULL,
    "widthM" DOUBLE PRECISION NOT NULL,
    "qty" INTEGER NOT NULL DEFAULT 1,
    "note" TEXT,
    "sourceProjectId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Offcut_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Offcut_materialId_idx" ON "Offcut"("materialId");

-- AddForeignKey
ALTER TABLE "Offcut" ADD CONSTRAINT "Offcut_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "Material"("id") ON DELETE CASCADE ON UPDATE CASCADE;
