ALTER TABLE "Property" ADD COLUMN "slug" TEXT;

UPDATE "Property"
SET "slug" = COALESCE(
  NULLIF(
    lower(regexp_replace(regexp_replace("title", '[^a-zA-Z0-9]+', '-', 'g'), '(^-|-$)', '', 'g')),
    ''
  ),
  'property'
) || '-' || "id"::text;

ALTER TABLE "Property" ALTER COLUMN "slug" SET NOT NULL;

CREATE UNIQUE INDEX "Property_agentId_slug_key" ON "Property"("agentId", "slug");
