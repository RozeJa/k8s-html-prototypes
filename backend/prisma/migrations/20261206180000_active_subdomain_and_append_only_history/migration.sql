-- Hand-written, Prisma cannot express a partial index or a trigger.

-- A subdomain is unique only among AKTIVNI prototypes, so it can be reused after deletion (S3).
CREATE UNIQUE INDEX "Prototype_subdomain_active_key" ON "Prototype"("subdomain") WHERE "state" = 'AKTIVNI';

-- History is append-only (NFR-05). TRUNCATE is deliberately not blocked, tests use it to clean up.
CREATE FUNCTION "history_entry_append_only"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'HistoryEntry is append-only, % is not allowed', TG_OP;
END;
$$;

CREATE TRIGGER "HistoryEntry_append_only"
    BEFORE UPDATE OR DELETE ON "HistoryEntry"
    FOR EACH STATEMENT EXECUTE FUNCTION "history_entry_append_only"();
