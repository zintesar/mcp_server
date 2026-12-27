-- NEC MCP Server (Phase 1): PostgreSQL schema & least-privilege roles
-- Run as a privileged DB admin/migration user during environment provisioning.

CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGSERIAL PRIMARY KEY,
  agent_id VARCHAR(255) NOT NULL,
  tool_name VARCHAR(255),
  system_id VARCHAR(64),
  decision VARCHAR(16) NOT NULL,
  reason VARCHAR(512),
  timestamp TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS revoked_agents (
  agent_id VARCHAR(255) PRIMARY KEY,
  reason VARCHAR(512),
  revoked_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS evidence_defects (
  id BIGSERIAL PRIMARY KEY,
  system_id VARCHAR(32) NOT NULL,
  severity VARCHAR(32) NOT NULL,
  title VARCHAR(512) NOT NULL,
  status VARCHAR(32) NOT NULL,
  description TEXT,
  source VARCHAR(255) NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_evidence_defects_sys_status_sev
  ON evidence_defects (system_id, status, severity);

CREATE TABLE IF NOT EXISTS evidence_uat_cases (
  id BIGSERIAL PRIMARY KEY,
  system_id VARCHAR(32) NOT NULL,
  case_key VARCHAR(128) NOT NULL,
  title VARCHAR(512) NOT NULL,
  status VARCHAR(32) NOT NULL,
  evidence_ref VARCHAR(512) NOT NULL,
  source VARCHAR(255) NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_evidence_uat_cases_sys_status
  ON evidence_uat_cases (system_id, status);

CREATE TABLE IF NOT EXISTS evidence_test_runs (
  id BIGSERIAL PRIMARY KEY,
  system_id VARCHAR(32) NOT NULL,
  suite_name VARCHAR(255) NOT NULL,
  status VARCHAR(32) NOT NULL,
  passed_count INTEGER NOT NULL,
  failed_count INTEGER NOT NULL,
  skipped_count INTEGER NOT NULL,
  evidence_ref VARCHAR(512),
  source VARCHAR(255) NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_evidence_test_runs_sys_recorded
  ON evidence_test_runs (system_id, recorded_at);

-- Runtime MCP server role: read-only on evidence, insert-only on audit_logs.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'nec_mcp_server') THEN
    CREATE ROLE nec_mcp_server NOINHERIT LOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'nec_mcp_importer') THEN
    CREATE ROLE nec_mcp_importer NOINHERIT LOGIN;
  END IF;
END
$$;

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM nec_mcp_server;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM nec_mcp_server;

GRANT SELECT ON evidence_defects, evidence_uat_cases, evidence_test_runs, revoked_agents TO nec_mcp_server;
GRANT INSERT ON audit_logs TO nec_mcp_server;
GRANT USAGE, SELECT ON SEQUENCE audit_logs_id_seq TO nec_mcp_server;

-- Offline importer CLI role: loads validated evidence records only.
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM nec_mcp_importer;
GRANT SELECT, INSERT ON evidence_defects, evidence_uat_cases, evidence_test_runs TO nec_mcp_importer;
GRANT USAGE, SELECT ON SEQUENCE evidence_defects_id_seq, evidence_uat_cases_id_seq, evidence_test_runs_id_seq TO nec_mcp_importer;
