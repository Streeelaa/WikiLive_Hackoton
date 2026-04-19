ALTER TABLE docs
  ADD COLUMN IF NOT EXISTS parent_id TEXT;

CREATE INDEX IF NOT EXISTS idx_docs_parent
  ON docs (parent_id)
  WHERE deleted_at IS NULL;
