-- Columna hardwareConfig del mueble (4 = con hardwareConfig)
ALTER TABLE "Furniture" ADD COLUMN     "hardwareConfig" JSONB NOT NULL DEFAULT '{}',
ALTER COLUMN "schemaVersion" SET DEFAULT 4;

-- Catálogo de herrajes
CREATE TABLE "Hardware" (
    "id" TEXT NOT NULL,
    "code" TEXT,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "price" DECIMAL(12,2) NOT NULL,
    "unit" TEXT NOT NULL DEFAULT 'unit',
    "lengthM" DOUBLE PRECISION,
    "family" TEXT,
    "sideClearanceM" DOUBLE PRECISION,

    CONSTRAINT "Hardware_pkey" PRIMARY KEY ("id")
);

-- Código único
CREATE UNIQUE INDEX "Hardware_code_key" ON "Hardware"("code");
