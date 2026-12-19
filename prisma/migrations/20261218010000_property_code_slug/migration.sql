BEGIN;

WITH numbered AS (
  SELECT "id",
    (SELECT COALESCE(MAX(SUBSTRING("code" FROM 2)::numeric), 0)
     FROM "Property" WHERE "code" ~ '^p[0-9]+$')
    + ROW_NUMBER() OVER (ORDER BY "id") AS "number"
  FROM "Property"
  WHERE "code" IS NULL
)
UPDATE "Property" AS property
SET "code" = 'p' || numbered."number"::text
FROM numbered
WHERE property."id" = numbered."id";

ALTER TABLE "Property" ALTER COLUMN "code" SET NOT NULL;

UPDATE "Property"
SET "slug" = COALESCE(NULLIF(lower(regexp_replace(regexp_replace("title", '[^a-zA-Z0-9]+', '-', 'g'), '(^-|-$)', '', 'g')), ''), 'property')
  || '-'
  || COALESCE(NULLIF(lower(regexp_replace(regexp_replace("code", '[^a-zA-Z0-9]+', '-', 'g'), '(^-|-$)', '', 'g')), ''), encode(convert_to("code", 'UTF8'), 'hex'));

COMMIT;
