-- Presupuesto para el cliente (spec 005): datos del cliente y ajustes del presupuesto por proyecto,
-- minutos de mano de obra puestos a mano por mueble, datos del taller y presupuestos emitidos.

-- AlterTable
ALTER TABLE "Project" ADD COLUMN     "clientAddress" TEXT,
ADD COLUMN     "clientEmail" TEXT,
ADD COLUMN     "clientName" TEXT,
ADD COLUMN     "clientPhone" TEXT,
ADD COLUMN     "quoteSettings" JSONB NOT NULL DEFAULT '{}';

-- AlterTable
ALTER TABLE "Furniture" ADD COLUMN     "laborMinutesOverride" DOUBLE PRECISION;

-- CreateTable
CREATE TABLE "BusinessProfile" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "name" TEXT NOT NULL DEFAULT 'Mi taller',
    "taxId" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "address" TEXT,
    "logoDataUrl" TEXT,
    "laborRatePerHour" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "minutesPerPiece" DOUBLE PRECISION NOT NULL DEFAULT 6,
    "minutesPerEdgeMeter" DOUBLE PRECISION NOT NULL DEFAULT 1.5,
    "minutesPerHardware" DOUBLE PRECISION NOT NULL DEFAULT 5,
    "marginPct" DECIMAL(6,4) NOT NULL DEFAULT 0.35,
    "vatRate" DECIMAL(6,4) NOT NULL DEFAULT 0.21,
    "validityDays" INTEGER NOT NULL DEFAULT 15,
    "paymentTerms" TEXT,
    "deliveryTerms" TEXT,

    CONSTRAINT "BusinessProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IssuedQuote" (
    "id" TEXT NOT NULL,
    "number" SERIAL NOT NULL,
    "projectId" TEXT NOT NULL,
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "validUntil" TIMESTAMP(3) NOT NULL,
    "total" DECIMAL(12,2) NOT NULL,
    "document" JSONB NOT NULL,
    "voidedAt" TIMESTAMP(3),

    CONSTRAINT "IssuedQuote_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "IssuedQuote_number_key" ON "IssuedQuote"("number");

-- CreateIndex
CREATE INDEX "IssuedQuote_projectId_idx" ON "IssuedQuote"("projectId");

-- AddForeignKey
ALTER TABLE "IssuedQuote" ADD CONSTRAINT "IssuedQuote_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

