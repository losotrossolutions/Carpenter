-- Zonas de frente por vano; los muebles existentes quedan sin frentes (todo abierto).
ALTER TABLE "Furniture"
  ADD COLUMN "fronts" JSONB NOT NULL DEFAULT '{}',
  ALTER COLUMN "schemaVersion" SET DEFAULT 3;
