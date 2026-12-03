CREATE TABLE "PropertyImage" (
    "id" UUID NOT NULL,
    "propertyId" UUID NOT NULL,
    "objectKey" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "fileSizeBytes" BIGINT,
    "position" INTEGER NOT NULL,
    "isCover" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PropertyImage_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PropertyImage_position_check" CHECK ("position" BETWEEN 1 AND 5)
);

CREATE UNIQUE INDEX "PropertyImage_objectKey_key" ON "PropertyImage"("objectKey");
CREATE UNIQUE INDEX "PropertyImage_propertyId_position_key" ON "PropertyImage"("propertyId", "position");
CREATE INDEX "PropertyImage_propertyId_isCover_idx" ON "PropertyImage"("propertyId", "isCover");

-- Prisma does not express partial indexes. This allows only one cover per property.
CREATE UNIQUE INDEX "PropertyImage_one_cover_per_property" ON "PropertyImage"("propertyId") WHERE "isCover" = true;

ALTER TABLE "PropertyImage" ADD CONSTRAINT "PropertyImage_propertyId_fkey"
    FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- A property may have no images; otherwise exactly one must be the cover.
-- Deferring the check permits replacing the cover within a transaction.
CREATE FUNCTION "check_property_image_cover"() RETURNS trigger AS $$
DECLARE
    affected_property_id UUID;
BEGIN
    IF TG_OP = 'INSERT' THEN
        affected_property_id := NEW."propertyId";
    ELSE
        affected_property_id := OLD."propertyId";
    END IF;

    IF EXISTS (SELECT 1 FROM "PropertyImage" WHERE "propertyId" = affected_property_id)
       AND NOT EXISTS (SELECT 1 FROM "PropertyImage" WHERE "propertyId" = affected_property_id AND "isCover") THEN
        RAISE EXCEPTION 'Property % must have a cover image', affected_property_id
            USING ERRCODE = '23514';
    END IF;

    IF TG_OP = 'UPDATE' AND NEW."propertyId" <> OLD."propertyId" THEN
        affected_property_id := NEW."propertyId";
        IF EXISTS (SELECT 1 FROM "PropertyImage" WHERE "propertyId" = affected_property_id)
           AND NOT EXISTS (SELECT 1 FROM "PropertyImage" WHERE "propertyId" = affected_property_id AND "isCover") THEN
            RAISE EXCEPTION 'Property % must have a cover image', affected_property_id
                USING ERRCODE = '23514';
        END IF;
    END IF;

    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE CONSTRAINT TRIGGER "PropertyImage_cover_required"
    AFTER INSERT OR UPDATE OR DELETE ON "PropertyImage"
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION "check_property_image_cover"();
