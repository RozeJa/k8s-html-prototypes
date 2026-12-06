-- Hand-written, Prisma cannot express a check constraint or a trigger.

-- Versions are numbered from 1 (T5 kap. 5).
ALTER TABLE "Version" ADD CONSTRAINT "Version_number_positive" CHECK ("number" >= 1);

-- The current version must belong to the same prototype. A trigger rather than a composite foreign
-- key, because Prisma cannot generate the prototype id when it is part of a relation.
CREATE FUNCTION "prototype_current_version_own"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM "Version" WHERE "id" = NEW."currentVersionId" AND "prototypeId" = NEW."id"
    ) THEN
        RAISE EXCEPTION 'Version % does not belong to prototype %', NEW."currentVersionId", NEW."id";
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER "Prototype_current_version_own"
    BEFORE INSERT OR UPDATE OF "currentVersionId", "id" ON "Prototype"
    FOR EACH ROW WHEN (NEW."currentVersionId" IS NOT NULL)
    EXECUTE FUNCTION "prototype_current_version_own"();
