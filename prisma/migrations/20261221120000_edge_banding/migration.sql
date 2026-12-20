-- Catálogo de tapacantos.
CREATE TABLE "EdgeBanding" (
    "id" TEXT NOT NULL,
    "code" TEXT,
    "name" TEXT NOT NULL,
    "thickness" DOUBLE PRECISION NOT NULL,
    "height" DOUBLE PRECISION NOT NULL DEFAULT 0.022,
    "color" TEXT NOT NULL DEFAULT '#d6d3d1',
    "discount" BOOLEAN NOT NULL DEFAULT false,
    "pricePerMeter" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "EdgeBanding_pkey" PRIMARY KEY ("id")
);

-- Código estable único (varios NULL permitidos).
CREATE UNIQUE INDEX "EdgeBanding_code_key" ON "EdgeBanding"("code");

-- Cantos del mueble; los muebles existentes quedan sin tapacanto.
ALTER TABLE "Furniture"
  ADD COLUMN "edgeConfig" JSONB NOT NULL DEFAULT '{"defaultEdgeBandingId":null,"overrides":{}}';
