-- 002_discussions.sql — Inline discussions for wiki documents
-- Depends on: 001_foundation.sql (docs table)

CREATE TABLE IF NOT EXISTS discussions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  document_id UUID NOT NULL REFERENCES docs(id) ON DELETE CASCADE,
  author_id UUID,
  author_name TEXT NOT NULL DEFAULT 'Anonymous',
  content TEXT NOT NULL,
  quote TEXT NOT NULL DEFAULT '',
  from_pos INT NOT NULL DEFAULT 0,
  to_pos INT NOT NULL DEFAULT 0,
  resolved BOOLEAN NOT NULL DEFAULT false,
  resolved_by UUID,
  resolved_at TIMESTAMPTZ,
  parent_id UUID REFERENCES discussions(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_discussions_doc ON discussions (document_id, created_at);
CREATE INDEX IF NOT EXISTS idx_discussions_parent ON discussions (parent_id);
CREATE INDEX IF NOT EXISTS idx_discussions_resolved ON discussions (document_id, resolved);

-- Auto-update updated_at
CREATE OR REPLACE FUNCTION update_discussion_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_discussions_updated ON discussions;
CREATE TRIGGER trg_discussions_updated
  BEFORE UPDATE ON discussions
  FOR EACH ROW
  EXECUTE FUNCTION update_discussion_timestamp();
