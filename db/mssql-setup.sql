-- NEC MCP Server (Phase 1): Microsoft SQL Server schema & least-privilege permissions
-- Safe to run multiple times. Passwords/logins are provisioned by a DBA, never stored here.

IF OBJECT_ID(N'dbo.audit_logs', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.audit_logs (
    id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    agent_id NVARCHAR(255) NOT NULL,
    tool_name NVARCHAR(255) NULL,
    system_id NVARCHAR(64) NULL,
    decision NVARCHAR(16) NOT NULL,
    reason NVARCHAR(512) NULL,
    [timestamp] DATETIMEOFFSET NOT NULL
  );
END;

IF OBJECT_ID(N'dbo.revoked_agents', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.revoked_agents (
    agent_id NVARCHAR(255) NOT NULL PRIMARY KEY,
    reason NVARCHAR(512) NULL,
    revoked_at DATETIMEOFFSET NOT NULL
  );
END;

IF OBJECT_ID(N'dbo.mcp_controls', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.mcp_controls (
    control_key NVARCHAR(64) NOT NULL PRIMARY KEY,
    enabled BIT NOT NULL CONSTRAINT DF_mcp_controls_enabled DEFAULT 0,
    updated_at DATETIMEOFFSET NOT NULL CONSTRAINT DF_mcp_controls_updated_at DEFAULT SYSDATETIMEOFFSET()
  );
END;

IF NOT EXISTS (
  SELECT 1 FROM dbo.mcp_controls WHERE control_key = N'block_all_agents'
)
BEGIN
  INSERT INTO dbo.mcp_controls (control_key, enabled, updated_at)
  VALUES (N'block_all_agents', 0, SYSDATETIMEOFFSET());
END;

IF OBJECT_ID(N'dbo.evidence_defects', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.evidence_defects (
    id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    system_id NVARCHAR(32) NOT NULL,
    severity NVARCHAR(32) NOT NULL,
    title NVARCHAR(512) NOT NULL,
    status NVARCHAR(32) NOT NULL,
    description NVARCHAR(MAX) NULL,
    source NVARCHAR(255) NOT NULL,
    recorded_at DATETIMEOFFSET NOT NULL,
    created_at DATETIMEOFFSET NOT NULL CONSTRAINT DF_evidence_defects_created_at DEFAULT SYSDATETIMEOFFSET()
  );
END;

IF NOT EXISTS (
  SELECT 1 FROM sys.indexes
  WHERE name = N'idx_evidence_defects_sys_status_sev'
    AND object_id = OBJECT_ID(N'dbo.evidence_defects')
)
BEGIN
  CREATE INDEX idx_evidence_defects_sys_status_sev
    ON dbo.evidence_defects (system_id, status, severity);
END;

IF OBJECT_ID(N'dbo.evidence_uat_cases', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.evidence_uat_cases (
    id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    system_id NVARCHAR(32) NOT NULL,
    case_key NVARCHAR(128) NOT NULL,
    title NVARCHAR(512) NOT NULL,
    status NVARCHAR(32) NOT NULL,
    evidence_ref NVARCHAR(512) NOT NULL,
    source NVARCHAR(255) NOT NULL,
    recorded_at DATETIMEOFFSET NOT NULL,
    created_at DATETIMEOFFSET NOT NULL CONSTRAINT DF_evidence_uat_cases_created_at DEFAULT SYSDATETIMEOFFSET()
  );
END;

IF NOT EXISTS (
  SELECT 1 FROM sys.indexes
  WHERE name = N'idx_evidence_uat_cases_sys_status'
    AND object_id = OBJECT_ID(N'dbo.evidence_uat_cases')
)
BEGIN
  CREATE INDEX idx_evidence_uat_cases_sys_status
    ON dbo.evidence_uat_cases (system_id, status);
END;

IF OBJECT_ID(N'dbo.evidence_test_runs', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.evidence_test_runs (
    id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    system_id NVARCHAR(32) NOT NULL,
    suite_name NVARCHAR(255) NOT NULL,
    status NVARCHAR(32) NOT NULL,
    passed_count INT NOT NULL,
    failed_count INT NOT NULL,
    skipped_count INT NOT NULL,
    evidence_ref NVARCHAR(512) NULL,
    source NVARCHAR(255) NOT NULL,
    recorded_at DATETIMEOFFSET NOT NULL,
    created_at DATETIMEOFFSET NOT NULL CONSTRAINT DF_evidence_test_runs_created_at DEFAULT SYSDATETIMEOFFSET()
  );
END;

IF NOT EXISTS (
  SELECT 1 FROM sys.indexes
  WHERE name = N'idx_evidence_test_runs_sys_recorded'
    AND object_id = OBJECT_ID(N'dbo.evidence_test_runs')
)
BEGIN
  CREATE INDEX idx_evidence_test_runs_sys_recorded
    ON dbo.evidence_test_runs (system_id, recorded_at);
END;

-- A DBA must create the two server logins first (no passwords are stored here):
--   CREATE LOGIN nec_mcp_server WITH PASSWORD = N'<strong password>';
--   CREATE LOGIN nec_mcp_importer WITH PASSWORD = N'<strong password>';
-- A user created WITHOUT LOGIN can never be mapped to a login, so drop any left by an older run.
IF EXISTS (SELECT 1 FROM sys.database_principals WHERE name = N'nec_mcp_server' AND authentication_type = 0)
  DROP USER nec_mcp_server;
IF EXISTS (SELECT 1 FROM sys.database_principals WHERE name = N'nec_mcp_importer' AND authentication_type = 0)
  DROP USER nec_mcp_importer;

IF DATABASE_PRINCIPAL_ID(N'nec_mcp_server') IS NULL
BEGIN
  IF SUSER_ID(N'nec_mcp_server') IS NULL
    THROW 50001, 'Create the nec_mcp_server login first', 1;
  CREATE USER nec_mcp_server FOR LOGIN nec_mcp_server;
END;

IF DATABASE_PRINCIPAL_ID(N'nec_mcp_importer') IS NULL
BEGIN
  IF SUSER_ID(N'nec_mcp_importer') IS NULL
    THROW 50002, 'Create the nec_mcp_importer login first', 1;
  CREATE USER nec_mcp_importer FOR LOGIN nec_mcp_importer;
END;

-- Runtime MCP server user: SELECT on evidence & revoked_agents, INSERT-only on audit_logs.
GRANT SELECT ON dbo.evidence_defects TO nec_mcp_server;
GRANT SELECT ON dbo.evidence_uat_cases TO nec_mcp_server;
GRANT SELECT ON dbo.evidence_test_runs TO nec_mcp_server;
GRANT SELECT ON dbo.revoked_agents TO nec_mcp_server;
GRANT SELECT ON dbo.mcp_controls TO nec_mcp_server;
GRANT INSERT ON dbo.audit_logs TO nec_mcp_server;

DENY INSERT, UPDATE, DELETE ON dbo.evidence_defects TO nec_mcp_server;
DENY INSERT, UPDATE, DELETE ON dbo.evidence_uat_cases TO nec_mcp_server;
DENY INSERT, UPDATE, DELETE ON dbo.evidence_test_runs TO nec_mcp_server;
DENY INSERT, UPDATE, DELETE ON dbo.revoked_agents TO nec_mcp_server;
DENY INSERT, UPDATE, DELETE ON dbo.mcp_controls TO nec_mcp_server;
DENY SELECT, UPDATE, DELETE ON dbo.audit_logs TO nec_mcp_server;

-- Offline importer user: SELECT & INSERT on evidence tables only; no access to audit_logs or mcp_controls.
GRANT SELECT, INSERT ON dbo.evidence_defects TO nec_mcp_importer;
GRANT SELECT, INSERT ON dbo.evidence_uat_cases TO nec_mcp_importer;
GRANT SELECT, INSERT ON dbo.evidence_test_runs TO nec_mcp_importer;

DENY UPDATE, DELETE ON dbo.evidence_defects TO nec_mcp_importer;
DENY UPDATE, DELETE ON dbo.evidence_uat_cases TO nec_mcp_importer;
DENY UPDATE, DELETE ON dbo.evidence_test_runs TO nec_mcp_importer;
DENY SELECT, INSERT, UPDATE, DELETE ON dbo.audit_logs TO nec_mcp_importer;
DENY SELECT, INSERT, UPDATE, DELETE ON dbo.mcp_controls TO nec_mcp_importer;