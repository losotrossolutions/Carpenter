-- Construcción del mueble (trasera y baldas); los muebles existentes reciben el valor por defecto.
ALTER TABLE "Furniture"
  ADD COLUMN "construction" JSONB NOT NULL DEFAULT '{"back":{"type":"nailed","thickness":0.003,"grooveDepth":0.008,"grooveOffset":0.015},"shelves":{"frontSetback":0.02,"widthClearance":0.001}}',
  ALTER COLUMN "schemaVersion" SET DEFAULT 2;

-- Un mueble que ya no tenía trasera debe seguir sin ella: hasBackPanel y construction no pueden contradecirse.
UPDATE "Furniture"
SET "construction" = jsonb_set("construction", '{back,type}', '"none"')
WHERE "hasBackPanel" = false;

-- Todas las filas pasan a la versión 2 del esquema.
UPDATE "Furniture" SET "schemaVersion" = 2;
