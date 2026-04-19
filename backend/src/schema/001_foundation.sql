-- WikiLive — foundation schema
-- Requires PostgreSQL 14+

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- ============================================================
-- 1. docs — main wiki pages / articles
-- ============================================================
CREATE TABLE docs (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    space_id        UUID NOT NULL,                          -- workspace / project scope
    title           TEXT NOT NULL,
    slug            TEXT NOT NULL,
    content         JSONB NOT NULL DEFAULT '{}'::jsonb,     -- ProseMirror JSON
    plain_text      TEXT NOT NULL DEFAULT '',                -- extracted text for FTS
    search_vector   TSVECTOR,                               -- populated by trigger
    table_id        UUID,                                   -- optional: bound table
    record_id       UUID,                                   -- optional: bound record
    created_by      UUID,
    updated_by      UUID,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at      TIMESTAMPTZ,                            -- soft-delete
    UNIQUE (space_id, slug)
);

-- Full-text search index (Russian configuration)
CREATE INDEX idx_docs_fts
    ON docs USING GIN (search_vector);

-- Trigram index for autocomplete / fuzzy search on title
CREATE INDEX idx_docs_title_trgm
    ON docs USING GIN (title gin_trgm_ops);

-- Lookup by table+record binding
CREATE INDEX idx_docs_binding
    ON docs (table_id, record_id)
    WHERE table_id IS NOT NULL;

-- Space listing (active documents ordered by update)
CREATE INDEX idx_docs_space
    ON docs (space_id, updated_at DESC)
    WHERE deleted_at IS NULL;

-- Auto-update search_vector on INSERT/UPDATE
CREATE OR REPLACE FUNCTION docs_search_trigger() RETURNS trigger AS $$
BEGIN
    NEW.search_vector :=
        setweight(to_tsvector('russian', coalesce(NEW.title, '')), 'A') ||
        setweight(to_tsvector('russian', coalesce(NEW.plain_text, '')), 'B');
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_docs_search
    BEFORE INSERT OR UPDATE OF title, plain_text
    ON docs
    FOR EACH ROW
    EXECUTE FUNCTION docs_search_trigger();

-- ============================================================
-- 2. cross_refs — directed edges between documents
-- ============================================================
CREATE TABLE cross_refs (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    source_id       UUID NOT NULL REFERENCES docs(id) ON DELETE CASCADE,
    target_id       UUID NOT NULL REFERENCES docs(id) ON DELETE CASCADE,
    context         TEXT,            -- snippet of surrounding text
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (source_id, target_id)
);

CREATE INDEX idx_cross_refs_source ON cross_refs (source_id);
CREATE INDEX idx_cross_refs_target ON cross_refs (target_id);

-- ============================================================
-- 3. revisions — document version history
-- ============================================================
CREATE TABLE revisions (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    document_id     UUID NOT NULL REFERENCES docs(id) ON DELETE CASCADE,
    version         INT NOT NULL,
    title           TEXT NOT NULL,
    content         JSONB NOT NULL,
    plain_text      TEXT NOT NULL DEFAULT '',
    edited_by       UUID,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (document_id, version)
);

CREATE INDEX idx_revisions_doc ON revisions (document_id, version DESC);

-- ============================================================
-- 4. formula_cache — cached formula evaluation results
-- ============================================================
CREATE TABLE formula_cache (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    document_id     UUID NOT NULL REFERENCES docs(id) ON DELETE CASCADE,
    expression      TEXT NOT NULL,
    result          JSONB,
    dependencies    JSONB NOT NULL DEFAULT '[]'::jsonb,   -- [{tableId, recordId, fieldId}]
    computed_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at      TIMESTAMPTZ
);

CREATE INDEX idx_formula_cache_doc ON formula_cache (document_id);
CREATE INDEX idx_formula_cache_expiry ON formula_cache (expires_at)
    WHERE expires_at IS NOT NULL;

-- ============================================================
-- 5. blueprints — reusable page templates
-- ============================================================
CREATE TABLE blueprints (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    space_id        UUID NOT NULL,
    name            TEXT NOT NULL,
    description     TEXT NOT NULL DEFAULT '',
    content         JSONB NOT NULL DEFAULT '{}'::jsonb,    -- ProseMirror JSON skeleton
    variables       JSONB NOT NULL DEFAULT '[]'::jsonb,    -- [{name, type, default}]
    created_by      UUID,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_blueprints_space ON blueprints (space_id, name);
