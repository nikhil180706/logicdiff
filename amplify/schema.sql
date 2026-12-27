-- LogicDiff — AWS Amplify Gen 3 Managed PostgreSQL Schema (PostgREST + Better Auth)
-- Optional cloud persistence: guest workbench usage never requires login.

CREATE TABLE IF NOT EXISTS workspaces (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  is_public BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS circuits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  slug TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  preset_id TEXT,
  netlist_json JSONB NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS custom_ics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  short_name TEXT NOT NULL,
  pins_json JSONB NOT NULL,
  netlist_json JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sketch_uploads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID REFERENCES workspaces(id) ON DELETE SET NULL,
  s3_key TEXT NOT NULL,
  parsed_netlist_json JSONB,
  overall_confidence REAL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_circuits_workspace ON circuits(workspace_id);
CREATE INDEX IF NOT EXISTS idx_custom_ics_workspace ON custom_ics(workspace_id);

-- Row-Level Security (RLS): Guest read on public share links, owner-only writes
ALTER TABLE workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE circuits ENABLE ROW LEVEL SECURITY;
ALTER TABLE custom_ics ENABLE ROW LEVEL SECURITY;
ALTER TABLE sketch_uploads ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'workspaces_public_read') THEN
    CREATE POLICY workspaces_public_read ON workspaces
      FOR SELECT USING (is_public = TRUE OR owner_id = current_setting('request.jwt.claim.sub', true));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'workspaces_owner_write') THEN
    CREATE POLICY workspaces_owner_write ON workspaces
      FOR ALL USING (owner_id = current_setting('request.jwt.claim.sub', true));
  END IF;
END $$;
