-- CreateIndex
CREATE INDEX "PriceChange_adjustmentId_idx" ON "PriceChange"("adjustmentId");

-- Only slides keep these fields: the API used to accept them on any kind and now rejects them.
UPDATE "Hardware"
SET "lengthM" = NULL, "family" = NULL, "sideClearanceM" = NULL
WHERE "kind" <> 'slide';
