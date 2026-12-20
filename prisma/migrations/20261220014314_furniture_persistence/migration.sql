-- AlterTable
ALTER TABLE "Material" ADD COLUMN     "boardHeight" DOUBLE PRECISION NOT NULL DEFAULT 1.83,
ADD COLUMN     "boardWidth" DOUBLE PRECISION NOT NULL DEFAULT 2.75,
ADD COLUMN     "code" TEXT,
ADD COLUMN     "color" TEXT NOT NULL DEFAULT '#d6d3d1',
ADD COLUMN     "thickness" DOUBLE PRECISION NOT NULL DEFAULT 0.018;

-- CreateTable
CREATE TABLE "Furniture" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "name" TEXT,
    "width" DOUBLE PRECISION NOT NULL,
    "height" DOUBLE PRECISION NOT NULL,
    "depth" DOUBLE PRECISION NOT NULL,
    "thickness" DOUBLE PRECISION NOT NULL,
    "hasBackPanel" BOOLEAN NOT NULL DEFAULT true,
    "posX" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "posZ" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "frameColor" TEXT NOT NULL,
    "compartments" JSONB NOT NULL,
    "materialConfig" JSONB NOT NULL,
    "schemaVersion" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Furniture_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Furniture_projectId_idx" ON "Furniture"("projectId");

-- CreateIndex
CREATE UNIQUE INDEX "Material_code_key" ON "Material"("code");

-- AddForeignKey
ALTER TABLE "Furniture" ADD CONSTRAINT "Furniture_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

