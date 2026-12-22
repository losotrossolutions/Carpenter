-- Veta del material (las piezas de un tablero con veta no se giran en el plan de corte)
ALTER TABLE "Material" ADD COLUMN     "hasGrain" BOOLEAN NOT NULL DEFAULT false;

-- Ajustes del plan de corte por proyecto: espesor de la sierra y refilado (m)
ALTER TABLE "Project" ADD COLUMN     "boardTrimM" DOUBLE PRECISION NOT NULL DEFAULT 0.01,
ADD COLUMN     "sawKerfM" DOUBLE PRECISION NOT NULL DEFAULT 0.004;
