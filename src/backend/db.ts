import Database from 'better-sqlite3';
import path from 'path';

// Define the database path
const dbPath = path.join(process.cwd(), 'pm_system.db');

export const db = new Database(dbPath);

export function initDb() {
  // Enable Foreign Keys and use Write-Ahead Logging for better async performance
  db.pragma('foreign_keys = ON');
  db.pragma('journal_mode = WAL');

  // We are creating tables directly here as part of the Database Layer MVP.
  db.exec(`
    CREATE TABLE IF NOT EXISTS job_queue (
      id TEXT PRIMARY KEY,
      orgId TEXT,
      projectId TEXT,
      type TEXT NOT NULL,
      payload TEXT NOT NULL,
      status TEXT DEFAULT 'pending',
      priority INTEGER DEFAULT 0,
      attempts INTEGER DEFAULT 0,
      maxAttempts INTEGER DEFAULT 3,
      error TEXT,
      lockedAt DATETIME,
      lockedBy TEXT,
      idempotencyKey TEXT UNIQUE,
      scheduledAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      processedAt DATETIME,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS decisions (
      id TEXT PRIMARY KEY,
      projectId TEXT NOT NULL,
      orgId TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT,
      status TEXT DEFAULT 'pending',
      metadata TEXT,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (projectId) REFERENCES projects(id),
      FOREIGN KEY (orgId) REFERENCES organizations(id)
    );

    CREATE TABLE IF NOT EXISTS organizations (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      ownerId TEXT NOT NULL,
      plan TEXT DEFAULT 'free',
      status TEXT DEFAULT 'ACTIVE',
      metadata TEXT,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS memberships (
      id TEXT PRIMARY KEY,
      userId TEXT NOT NULL,
      orgId TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'member',
      status TEXT DEFAULT 'ACTIVE',
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (orgId) REFERENCES organizations(id)
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password TEXT,
      orgId TEXT,
      role TEXT DEFAULT 'member',
      avatarUrl TEXT,
      githubId TEXT,
      githubAccessToken TEXT,
      onboarded BOOLEAN DEFAULT 0,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS workspaces (
      id TEXT PRIMARY KEY,
      orgId TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (orgId) REFERENCES organizations(id)
    );

    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      orgId TEXT NOT NULL,
      workspaceId TEXT,
      name TEXT NOT NULL,
      description TEXT,
      status TEXT DEFAULT 'active',
      repoUrl TEXT,
      githubAccessToken TEXT,
      githubInstallationId TEXT,
      syncStatus TEXT DEFAULT 'UNCONNECTED',
      webhookId TEXT,
      webhookSecret TEXT,
      jiraUrl TEXT,
      jiraEmail TEXT,
      jiraToken TEXT,
      jiraProjectKey TEXT,
      telegramBotToken TEXT,
      telegramChatId TEXT,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (orgId) REFERENCES organizations(id),
      FOREIGN KEY (workspaceId) REFERENCES workspaces(id)
    );

    CREATE TABLE IF NOT EXISTS simulation_results (
      id TEXT PRIMARY KEY,
      testName TEXT NOT NULL,
      scenario TEXT DEFAULT 'N/A', 
      report TEXT DEFAULT '{}',   
      accuracy REAL, 
      startTime DATETIME,
      endTime DATETIME,
      status TEXT, 
      metrics TEXT,
      score REAL,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY,
      projectId TEXT NOT NULL,
      orgId TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT,
      role TEXT,
      status TEXT DEFAULT 'pending',
      estimatedHours INTEGER,
      taskOrder INTEGER,
      dependencies TEXT,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (projectId) REFERENCES projects(id),
      FOREIGN KEY (orgId) REFERENCES organizations(id)
    );

    CREATE TABLE IF NOT EXISTS project_analysis (
      id TEXT PRIMARY KEY,
      projectId TEXT NOT NULL,
      orgId TEXT NOT NULL,
      summary TEXT,
      systemType TEXT,
      complexity TEXT,
      estimatedDays INTEGER,
      roles TEXT,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (projectId) REFERENCES projects(id),
      FOREIGN KEY (orgId) REFERENCES organizations(id)
    );

    CREATE TABLE IF NOT EXISTS project_reports (
      id TEXT PRIMARY KEY,
      projectId TEXT NOT NULL,
      orgId TEXT NOT NULL,
      progressPercentage REAL,
      riskLevel TEXT,
      summary TEXT,
      risks TEXT,
      recommendations TEXT,
      nextActions TEXT,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (projectId) REFERENCES projects(id),
      FOREIGN KEY (orgId) REFERENCES organizations(id)
    );

    CREATE TABLE IF NOT EXISTS commit_log (
      id TEXT PRIMARY KEY,
      projectId TEXT NOT NULL,
      orgId TEXT NOT NULL,
      commitSha TEXT NOT NULL,
      message TEXT,
      author TEXT,
      timestamp DATETIME,
      processed BOOLEAN DEFAULT 0,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(projectId, commitSha),
      FOREIGN KEY (projectId) REFERENCES projects(id),
      FOREIGN KEY (orgId) REFERENCES organizations(id)
    );

    CREATE TABLE IF NOT EXISTS action_log (
      id TEXT PRIMARY KEY,
      projectId TEXT NOT NULL,
      orgId TEXT NOT NULL,
      actionType TEXT NOT NULL,
      targetTaskId TEXT,
      title TEXT NOT NULL,
      reason TEXT,
      recommendation TEXT,
      situation TEXT,
      expectedImpact TEXT,
      status TEXT DEFAULT 'suggested',
      rejectionReason TEXT,
      humanActionTaken TEXT,
      metadata TEXT,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (projectId) REFERENCES projects(id),
      FOREIGN KEY (orgId) REFERENCES organizations(id)
    );

    CREATE TABLE IF NOT EXISTS task_activity (
      id TEXT PRIMARY KEY,
      taskId TEXT NOT NULL,
      projectId TEXT NOT NULL,
      orgId TEXT NOT NULL,
      source TEXT NOT NULL,
      reference TEXT,
      action TEXT NOT NULL,
      metadata TEXT,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (taskId) REFERENCES tasks(id),
      FOREIGN KEY (projectId) REFERENCES projects(id),
      FOREIGN KEY (orgId) REFERENCES organizations(id)
    );

    CREATE TABLE IF NOT EXISTS org_usage_metrics (
      id TEXT PRIMARY KEY,
      orgId TEXT NOT NULL,
      metricName TEXT NOT NULL,
      value INTEGER DEFAULT 0,
      period TEXT NOT NULL,
      updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(orgId, metricName, period),
      FOREIGN KEY (orgId) REFERENCES organizations(id)
    );

    CREATE TABLE IF NOT EXISTS external_action_logs (
      id TEXT PRIMARY KEY,
      projectId TEXT NOT NULL,
      orgId TEXT NOT NULL,
      actionId TEXT,
      actionType TEXT NOT NULL,
      targetSystem TEXT NOT NULL,
      service TEXT,
      endpoint TEXT,
      payload TEXT,
      status TEXT,
      responseCode INTEGER,
      externalResponse TEXT,
      error TEXT,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (projectId) REFERENCES projects(id),
      FOREIGN KEY (orgId) REFERENCES organizations(id)
    );
  `);

  // Schema Migrations helper
  const addColumnIfNotExists = (tableName: string, columnName: string, columnDef: string) => {
    try {
      const tableInfo = db.prepare(`PRAGMA table_info(${tableName})`).all() as { name: string }[];
      if (tableInfo.length === 0) return; // Table doesn't exist yet, skip migration for now
      const hasColumn = tableInfo.some(col => col.name === columnName);
      if (!hasColumn) {
        db.prepare(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${columnDef}`).run();
      }
    } catch (e) {
      console.warn(`[DB Migration] Failed to add ${columnName} to ${tableName}:`, e);
    }
  };

  addColumnIfNotExists('organizations', 'ownerId', 'TEXT');
  addColumnIfNotExists('users', 'role', "TEXT DEFAULT 'member'");
  addColumnIfNotExists('users', 'onboarded', 'BOOLEAN DEFAULT 0');
  addColumnIfNotExists('users', 'githubId', 'TEXT');
  addColumnIfNotExists('users', 'avatarUrl', 'TEXT');
  addColumnIfNotExists('tasks', 'role', "TEXT DEFAULT 'Unassigned'");
  
  addColumnIfNotExists('organizations', 'status', "TEXT DEFAULT 'ACTIVE'");
  addColumnIfNotExists('organizations', 'metadata', 'TEXT');
  addColumnIfNotExists('memberships', 'status', "TEXT DEFAULT 'ACTIVE'");
  
  addColumnIfNotExists('simulation_results', 'orgId', 'TEXT');
  addColumnIfNotExists('task_history', 'orgId', 'TEXT');
  addColumnIfNotExists('task_lifecycle_logs', 'orgId', 'TEXT');
  addColumnIfNotExists('sandbox_tasks', 'orgId', 'TEXT');
  addColumnIfNotExists('task_calibration', 'orgId', 'TEXT');
  addColumnIfNotExists('task_accuracy', 'orgId', 'TEXT');
  addColumnIfNotExists('outbox_events', 'orgId', 'TEXT');
  addColumnIfNotExists('system_health', 'orgId', 'TEXT');
  
  addColumnIfNotExists('organizations', 'updatedAt', 'DATETIME DEFAULT CURRENT_TIMESTAMP');
  addColumnIfNotExists('users', 'updatedAt', 'DATETIME DEFAULT CURRENT_TIMESTAMP');
  addColumnIfNotExists('projects', 'updatedAt', 'DATETIME DEFAULT CURRENT_TIMESTAMP');
  addColumnIfNotExists('tasks', 'updatedAt', 'DATETIME DEFAULT CURRENT_TIMESTAMP');
  addColumnIfNotExists('project_analysis', 'updatedAt', 'DATETIME DEFAULT CURRENT_TIMESTAMP');
  addColumnIfNotExists('project_reports', 'updatedAt', 'DATETIME DEFAULT CURRENT_TIMESTAMP');
  addColumnIfNotExists('commit_log', 'updatedAt', 'DATETIME DEFAULT CURRENT_TIMESTAMP');
  addColumnIfNotExists('action_log', 'updatedAt', 'DATETIME DEFAULT CURRENT_TIMESTAMP');
  addColumnIfNotExists('decisions', 'updatedAt', 'DATETIME DEFAULT CURRENT_TIMESTAMP');
  addColumnIfNotExists('project_risk_metrics', 'updatedAt', 'DATETIME DEFAULT CURRENT_TIMESTAMP');
  addColumnIfNotExists('organization_secrets', 'updatedAt', 'DATETIME DEFAULT CURRENT_TIMESTAMP');
  addColumnIfNotExists('workspaces', 'updatedAt', 'DATETIME DEFAULT CURRENT_TIMESTAMP');
  addColumnIfNotExists('workspace_patterns', 'updatedAt', 'DATETIME DEFAULT CURRENT_TIMESTAMP');
  addColumnIfNotExists('codebase_patterns', 'updatedAt', 'DATETIME DEFAULT CURRENT_TIMESTAMP');
  addColumnIfNotExists('incident_patterns', 'updatedAt', 'DATETIME DEFAULT CURRENT_TIMESTAMP');
  addColumnIfNotExists('ai_reasoning_logs', 'updatedAt', 'DATETIME DEFAULT CURRENT_TIMESTAMP');
  addColumnIfNotExists('system_health', 'updatedAt', 'DATETIME DEFAULT CURRENT_TIMESTAMP');
  addColumnIfNotExists('action_outcomes', 'updatedAt', 'DATETIME DEFAULT CURRENT_TIMESTAMP');
  addColumnIfNotExists('simulation_results', 'updatedAt', 'DATETIME DEFAULT CURRENT_TIMESTAMP');
  addColumnIfNotExists('benchmark_results', 'updatedAt', 'DATETIME DEFAULT CURRENT_TIMESTAMP');
  addColumnIfNotExists('adaptation_log', 'updatedAt', 'DATETIME DEFAULT CURRENT_TIMESTAMP');
  addColumnIfNotExists('external_sync_log', 'updatedAt', 'DATETIME DEFAULT CURRENT_TIMESTAMP');
  addColumnIfNotExists('friction_log', 'updatedAt', 'DATETIME DEFAULT CURRENT_TIMESTAMP');
  addColumnIfNotExists('friction_improvements', 'updatedAt', 'DATETIME DEFAULT CURRENT_TIMESTAMP');
  addColumnIfNotExists('job_queue', 'updatedAt', 'DATETIME DEFAULT CURRENT_TIMESTAMP');
  addColumnIfNotExists('outbox_events', 'updatedAt', 'DATETIME DEFAULT CURRENT_TIMESTAMP');
  addColumnIfNotExists('task_calibration', 'updatedAt', 'DATETIME DEFAULT CURRENT_TIMESTAMP');
  addColumnIfNotExists('task_accuracy', 'updatedAt', 'DATETIME DEFAULT CURRENT_TIMESTAMP');
  addColumnIfNotExists('code_nodes', 'updatedAt', 'DATETIME DEFAULT CURRENT_TIMESTAMP');
  addColumnIfNotExists('code_edges', 'updatedAt', 'DATETIME DEFAULT CURRENT_TIMESTAMP');
  addColumnIfNotExists('external_action_logs', 'updatedAt', 'DATETIME DEFAULT CURRENT_TIMESTAMP');
  addColumnIfNotExists('ai_decision_logs', 'updatedAt', 'DATETIME DEFAULT CURRENT_TIMESTAMP');
  addColumnIfNotExists('sandboxes', 'updatedAt', 'DATETIME DEFAULT CURRENT_TIMESTAMP');
  addColumnIfNotExists('sandbox_tasks', 'updatedAt', 'DATETIME DEFAULT CURRENT_TIMESTAMP');
  addColumnIfNotExists('user_invitations', 'updatedAt', 'DATETIME DEFAULT CURRENT_TIMESTAMP');
  addColumnIfNotExists('task_history', 'updatedAt', 'DATETIME DEFAULT CURRENT_TIMESTAMP');
  addColumnIfNotExists('task_lifecycle_logs', 'updatedAt', 'DATETIME DEFAULT CURRENT_TIMESTAMP');
  addColumnIfNotExists('file_ownership', 'updatedAt', 'DATETIME DEFAULT CURRENT_TIMESTAMP');
  addColumnIfNotExists('modules', 'updatedAt', 'DATETIME DEFAULT CURRENT_TIMESTAMP');
  addColumnIfNotExists('system_logs', 'updatedAt', 'DATETIME DEFAULT CURRENT_TIMESTAMP');
  addColumnIfNotExists('ai_audit_log', 'updatedAt', 'DATETIME DEFAULT CURRENT_TIMESTAMP');
  addColumnIfNotExists('task_execution_links', 'updatedAt', 'DATETIME DEFAULT CURRENT_TIMESTAMP');
  addColumnIfNotExists('job_retry_log', 'updatedAt', 'DATETIME DEFAULT CURRENT_TIMESTAMP');
  addColumnIfNotExists('org_usage_metrics', 'updatedAt', 'DATETIME DEFAULT CURRENT_TIMESTAMP');
  
  // Column renames (Migrations)
  const renameColumnIfExists = (tableName: string, oldName: string, newName: string) => {
    try {
      const tableInfo = db.prepare(`PRAGMA table_info(${tableName})`).all() as { name: string }[];
      const hasOldColumn = tableInfo.some(col => col.name === oldName);
      const hasNewColumn = tableInfo.some(col => col.name === newName);
      
      if (hasOldColumn && !hasNewColumn) {
        db.prepare(`ALTER TABLE ${tableName} RENAME COLUMN ${oldName} TO ${newName}`).run();
        console.log(`[DB Migration] Renamed ${tableName}.${oldName} to ${newName}`);
      }
    } catch (e) {
      console.error(`[DB Migration] Failed to rename ${tableName}.${oldName}:`, e);
    }
  };

  renameColumnIfExists('projects', 'tenantId', 'orgId');
  renameColumnIfExists('users', 'tenantId', 'orgId');
  renameColumnIfExists('tasks', 'tenantId', 'orgId');
  renameColumnIfExists('memberships', 'organizationId', 'orgId');
  renameColumnIfExists('commit_log', 'tenantId', 'orgId');
  renameColumnIfExists('task_activity', 'tenantId', 'orgId');
  renameColumnIfExists('external_action_logs', 'tenantId', 'orgId');
  renameColumnIfExists('project_analysis', 'tenantId', 'orgId');
  renameColumnIfExists('project_reports', 'tenantId', 'orgId');
  renameColumnIfExists('shadow_task_predictions', 'tenantId', 'orgId');
  renameColumnIfExists('shadow_reports', 'tenantId', 'orgId');
  renameColumnIfExists('shadow_actions', 'tenantId', 'orgId');
  renameColumnIfExists('shadow_vs_reality_report', 'tenantId', 'orgId');
  renameColumnIfExists('project_trust', 'tenantId', 'orgId');
  renameColumnIfExists('action_log', 'tenantId', 'orgId');
  renameColumnIfExists('action_outcomes', 'tenantId', 'orgId');
  renameColumnIfExists('adaptation_log', 'tenantId', 'orgId');
  renameColumnIfExists('external_sync_log', 'tenantId', 'orgId');
  renameColumnIfExists('friction_log', 'tenantId', 'orgId');
  renameColumnIfExists('friction_improvements', 'tenantId', 'orgId');
  renameColumnIfExists('code_nodes', 'tenantId', 'orgId');
  renameColumnIfExists('code_edges', 'tenantId', 'orgId');
  renameColumnIfExists('ai_decision_logs', 'tenantId', 'orgId');
  renameColumnIfExists('sandboxes', 'tenantId', 'orgId');
  renameColumnIfExists('file_ownership', 'tenantId', 'orgId');
  renameColumnIfExists('modules', 'tenantId', 'orgId');
  renameColumnIfExists('system_logs', 'tenantId', 'orgId');
  renameColumnIfExists('ai_audit_log', 'tenantId', 'orgId');
  renameColumnIfExists('replay_log', 'tenantId', 'orgId');
  
  addColumnIfNotExists('projects', 'syncStatus', "TEXT DEFAULT 'UNCONNECTED'");
  addColumnIfNotExists('projects', 'webhookId', 'TEXT');
  addColumnIfNotExists('projects', 'webhookRegistered', 'INTEGER DEFAULT 0');
  addColumnIfNotExists('projects', 'commitsSynced', 'INTEGER DEFAULT 0');
  addColumnIfNotExists('projects', 'repoTreeBuilt', 'INTEGER DEFAULT 0');
  addColumnIfNotExists('projects', 'intelligenceBuilt', 'INTEGER DEFAULT 0');
  addColumnIfNotExists('projects', 'lastSyncAt', 'DATETIME');
  addColumnIfNotExists('projects', 'syncError', 'TEXT');
  addColumnIfNotExists('projects', 'codebaseContext', 'TEXT');

  db.exec(`
    CREATE TABLE IF NOT EXISTS shadow_task_predictions (
      id TEXT PRIMARY KEY,
      projectId TEXT NOT NULL,
      orgId TEXT NOT NULL,
      commitSha TEXT NOT NULL,
      predictedTaskId TEXT,
      confidence REAL,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (projectId) REFERENCES projects(id),
      FOREIGN KEY (orgId) REFERENCES organizations(id)
    );

    CREATE TABLE IF NOT EXISTS shadow_reports (
      id TEXT PRIMARY KEY,
      projectId TEXT NOT NULL,
      orgId TEXT NOT NULL,
      progressPercentage REAL,
      riskLevel TEXT,
      summary TEXT,
      risks TEXT,
      recommendations TEXT,
      nextActions TEXT,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (projectId) REFERENCES projects(id),
      FOREIGN KEY (orgId) REFERENCES organizations(id)
    );

    CREATE TABLE IF NOT EXISTS shadow_actions (
      id TEXT PRIMARY KEY,
      projectId TEXT NOT NULL,
      orgId TEXT NOT NULL,
      actionType TEXT NOT NULL,
      targetTaskId TEXT,
      title TEXT NOT NULL,
      reason TEXT,
      recommendation TEXT,
      metadata TEXT,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (projectId) REFERENCES projects(id),
      FOREIGN KEY (orgId) REFERENCES organizations(id)
    );

    CREATE TABLE IF NOT EXISTS shadow_vs_reality_report (
      id TEXT PRIMARY KEY,
      projectId TEXT NOT NULL,
      orgId TEXT NOT NULL,
      accuracy REAL,
      metrics TEXT,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (projectId) REFERENCES projects(id),
      FOREIGN KEY (orgId) REFERENCES organizations(id)
    );

    CREATE TABLE IF NOT EXISTS project_trust (
      projectId TEXT PRIMARY KEY,
      orgId TEXT NOT NULL,
      trustScore REAL DEFAULT 0,
      autonomyLevel TEXT DEFAULT 'LOW',
      lastCalculated DATETIME DEFAULT CURRENT_TIMESTAMP,
      metrics TEXT,
      FOREIGN KEY (projectId) REFERENCES projects(id),
      FOREIGN KEY (orgId) REFERENCES organizations(id)
    );

    CREATE TABLE IF NOT EXISTS action_outcomes (
      id TEXT PRIMARY KEY,
      actionId TEXT NOT NULL,
      projectId TEXT NOT NULL,
      orgId TEXT NOT NULL,
      actionType TEXT NOT NULL,
      expectedOutcome TEXT,
      actualOutcome TEXT,
      successScore REAL,
      impactType TEXT, -- POSITIVE, NEGATIVE, NEUTRAL
      measuredAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (actionId) REFERENCES action_log(id),
      FOREIGN KEY (projectId) REFERENCES projects(id),
      FOREIGN KEY (orgId) REFERENCES organizations(id)
    );

    CREATE TABLE IF NOT EXISTS benchmark_results (
      id TEXT PRIMARY KEY,
      simulationId TEXT NOT NULL,
      orgId TEXT NOT NULL,
      metricName TEXT NOT NULL,
      value REAL NOT NULL,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (simulationId) REFERENCES simulation_results(id)
    );

    CREATE TABLE IF NOT EXISTS adaptation_log (
      id TEXT PRIMARY KEY,
      projectId TEXT NOT NULL,
      orgId TEXT NOT NULL,
      beforeStyle TEXT,
      afterStyle TEXT,
      reason TEXT,
      effectivenessScore REAL,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (projectId) REFERENCES projects(id),
      FOREIGN KEY (orgId) REFERENCES organizations(id)
    );

    CREATE TABLE IF NOT EXISTS external_sync_log (
      id TEXT PRIMARY KEY,
      projectId TEXT NOT NULL,
      orgId TEXT NOT NULL,
      type TEXT NOT NULL,
      description TEXT,
      resolvedIssue TEXT,
      durationMinutes INTEGER,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (projectId) REFERENCES projects(id),
      FOREIGN KEY (orgId) REFERENCES organizations(id)
    );

    CREATE TABLE IF NOT EXISTS friction_log (
      id TEXT PRIMARY KEY,
      projectId TEXT NOT NULL,
      orgId TEXT NOT NULL,
      actionId TEXT,
      clickCount INTEGER DEFAULT 0,
      timeToActionSeconds INTEGER,
      leftSystemForExternal BOOLEAN DEFAULT 0,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (projectId) REFERENCES projects(id),
      FOREIGN KEY (orgId) REFERENCES organizations(id)
    );

    CREATE TABLE IF NOT EXISTS friction_improvements (
      id TEXT PRIMARY KEY,
      projectId TEXT NOT NULL,
      orgId TEXT NOT NULL,
      type TEXT NOT NULL, -- SPEED, FAMILIARITY, MISSING_FEATURE
      reason TEXT,
      systemImprovementSuggestion TEXT,
      status TEXT DEFAULT 'pending', -- pending, implemented
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (projectId) REFERENCES projects(id),
      FOREIGN KEY (orgId) REFERENCES organizations(id)
    );

    CREATE TABLE IF NOT EXISTS outbox_events (
      id TEXT PRIMARY KEY,
      aggregateId TEXT NOT NULL,
      aggregateType TEXT NOT NULL,
      eventType TEXT NOT NULL,
      payload TEXT NOT NULL,
      status TEXT DEFAULT 'pending',
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      processedAt DATETIME
    );

    CREATE TABLE IF NOT EXISTS task_calibration (
      id TEXT PRIMARY KEY,
      taskId TEXT NOT NULL,
      predictedHours INTEGER,
      actualHours INTEGER,
      initialConfidence REAL,
      outcomeScore REAL,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (taskId) REFERENCES tasks(id)
    );

    CREATE TABLE IF NOT EXISTS task_accuracy (
      id TEXT PRIMARY KEY,
      taskId TEXT NOT NULL,
      predicted_files TEXT,
      actual_files TEXT,
      predicted_assignee TEXT,
      actual_assignee TEXT,
      predicted_scope TEXT,
      feedback_status TEXT,
      accuracy_score REAL,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (taskId) REFERENCES tasks(id)
    );

    CREATE TABLE IF NOT EXISTS code_nodes (
      id TEXT PRIMARY KEY,
      projectId TEXT NOT NULL,
      orgId TEXT NOT NULL,
      type TEXT NOT NULL, -- 'file', 'module', 'function'
      path TEXT NOT NULL,
      metadata TEXT,
      FOREIGN KEY (projectId) REFERENCES projects(id),
      FOREIGN KEY (orgId) REFERENCES organizations(id)
    );

    CREATE TABLE IF NOT EXISTS code_edges (
      id TEXT PRIMARY KEY,
      projectId TEXT NOT NULL,
      orgId TEXT NOT NULL,
      sourceNodeId TEXT NOT NULL,
      targetNodeId TEXT NOT NULL,
      relationType TEXT NOT NULL, -- 'imports', 'co-changes', 'owns'
      weight REAL DEFAULT 1.0,
      FOREIGN KEY (projectId) REFERENCES projects(id),
      FOREIGN KEY (orgId) REFERENCES organizations(id),
      FOREIGN KEY (sourceNodeId) REFERENCES code_nodes(id),
      FOREIGN KEY (targetNodeId) REFERENCES code_nodes(id)
    );

    CREATE TABLE IF NOT EXISTS ai_decision_logs (
      id TEXT PRIMARY KEY,
      projectId TEXT NOT NULL,
      orgId TEXT NOT NULL,
      taskId TEXT,
      prompt TEXT,
      output TEXT,
      confidenceScore REAL,
      finalDecision TEXT,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (projectId) REFERENCES projects(id),
      FOREIGN KEY (orgId) REFERENCES organizations(id)
    );

    CREATE TABLE IF NOT EXISTS system_health (
      id TEXT PRIMARY KEY,
      serviceName TEXT NOT NULL,
      status TEXT NOT NULL,
      metrics TEXT,
      updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS sandboxes (
      id TEXT PRIMARY KEY,
      projectId TEXT NOT NULL,
      orgId TEXT NOT NULL,
      name TEXT NOT NULL,
      originalStateAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (projectId) REFERENCES projects(id),
      FOREIGN KEY (orgId) REFERENCES organizations(id)
    );

    CREATE TABLE IF NOT EXISTS sandbox_tasks (
      id TEXT PRIMARY KEY,
      sandboxId TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT,
      status TEXT,
      FOREIGN KEY (sandboxId) REFERENCES sandboxes(id)
    );

    -- Metadata updates
    CREATE TABLE IF NOT EXISTS user_invitations (
      id TEXT PRIMARY KEY,
      orgId TEXT NOT NULL,
      email TEXT NOT NULL,
      role TEXT NOT NULL,
      token TEXT NOT NULL UNIQUE,
      status TEXT DEFAULT 'pending', 
      invitedBy TEXT NOT NULL,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (orgId) REFERENCES organizations(id),
      FOREIGN KEY (invitedBy) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS organization_secrets (
      id TEXT PRIMARY KEY,
      orgId TEXT NOT NULL,
      service TEXT NOT NULL, 
      keyName TEXT NOT NULL,
      encryptedValue TEXT NOT NULL,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(orgId, service, keyName),
      FOREIGN KEY (orgId) REFERENCES organizations(id)
    );

    CREATE TABLE IF NOT EXISTS task_history (
      id TEXT PRIMARY KEY,
      taskId TEXT NOT NULL,
      changeType TEXT NOT NULL, 
      previousContent TEXT,
      newContent TEXT,
      reasoning TEXT,
      aiModel TEXT,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (taskId) REFERENCES tasks(id)
    );
    CREATE TABLE IF NOT EXISTS task_lifecycle_logs (
      id TEXT PRIMARY KEY,
      taskId TEXT NOT NULL,
      oldState TEXT,
      newState TEXT NOT NULL,
      actor TEXT NOT NULL,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (taskId) REFERENCES tasks(id)
    );

    CREATE TABLE IF NOT EXISTS file_ownership (
      id TEXT PRIMARY KEY,
      projectId TEXT NOT NULL,
      orgId TEXT NOT NULL,
      filePath TEXT NOT NULL,
      owner TEXT,
      secondaryOwners TEXT,
      FOREIGN KEY (projectId) REFERENCES projects(id),
      FOREIGN KEY (orgId) REFERENCES organizations(id)
    );

    CREATE TABLE IF NOT EXISTS modules (
      id TEXT PRIMARY KEY,
      projectId TEXT NOT NULL,
      orgId TEXT NOT NULL,
      name TEXT NOT NULL,
      files TEXT,
      complexity TEXT,
      FOREIGN KEY (projectId) REFERENCES projects(id),
      FOREIGN KEY (orgId) REFERENCES organizations(id)
    );
  `);
  
  // Migration section
  try { db.exec(`ALTER TABLE organizations ADD COLUMN stripeCustomerId TEXT;`); } catch (e) {}
  try { db.exec(`ALTER TABLE organizations ADD COLUMN subscriptionStatus TEXT DEFAULT 'active';`); } catch (e) {}
  try { db.exec(`ALTER TABLE tasks ADD COLUMN scopeStatus TEXT DEFAULT 'stable';`); } catch (e) {}
  try { db.exec(`ALTER TABLE tasks ADD COLUMN confidenceScore REAL DEFAULT 1.0;`); } catch (e) {}
  try { db.exec(`ALTER TABLE tasks ADD COLUMN confidence TEXT;`); } catch (e) {}
  try { db.exec(`ALTER TABLE tasks ADD COLUMN affectedFiles TEXT;`); } catch (e) {}
  try { db.exec(`ALTER TABLE job_queue ADD COLUMN lockedAt DATETIME;`); } catch (e) {}
  try { db.exec(`ALTER TABLE job_queue ADD COLUMN lockedBy TEXT;`); } catch (e) {}
  try { db.exec(`ALTER TABLE job_queue ADD COLUMN idempotencyKey TEXT UNIQUE;`); } catch (e) {}
  try { db.exec(`ALTER TABLE tasks ADD COLUMN githubIssueId TEXT;`); } catch (e) {}
  try { db.exec(`ALTER TABLE tasks ADD COLUMN githubIssueNumber INTEGER;`); } catch (e) {}
  try { db.exec(`ALTER TABLE external_action_logs ADD COLUMN actionId TEXT;`); } catch (e) {}
  try { db.exec(`ALTER TABLE commit_log ADD COLUMN files_changed TEXT;`); } catch (e) {}

  db.exec(`
      CREATE TABLE IF NOT EXISTS system_logs (
      id TEXT PRIMARY KEY,
      projectId TEXT,
      orgId TEXT NOT NULL,
      eventType TEXT NOT NULL,
      status TEXT NOT NULL,
      commitSha TEXT,
      payload TEXT,
      error TEXT,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS ai_audit_log (
      id TEXT PRIMARY KEY,
      projectId TEXT NOT NULL,
      orgId TEXT NOT NULL,
      commitSha TEXT,
      inputData TEXT,
      matchResult TEXT,
      rawResponse TEXT,
      reasoning TEXT,
      confidence REAL,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS actor_sessions (
      id TEXT PRIMARY KEY,
      userId TEXT NOT NULL,
      orgId TEXT NOT NULL,
      ip TEXT,
      userAgent TEXT,
      lastSeen DATETIME DEFAULT CURRENT_TIMESTAMP,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (userId) REFERENCES users(id),
      FOREIGN KEY (orgId) REFERENCES organizations(id)
    );

    CREATE TABLE IF NOT EXISTS request_audit_logs (
      id TEXT PRIMARY KEY,
      orgId TEXT,
      userId TEXT,
      method TEXT NOT NULL,
      path TEXT NOT NULL,
      status INTEGER NOT NULL,
      duration REAL NOT NULL,
      ip TEXT,
      userAgent TEXT,
      payload TEXT,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS project_risk_metrics (
      id TEXT PRIMARY KEY,
      orgId TEXT NOT NULL,
      projectId TEXT NOT NULL,
      riskLevel TEXT DEFAULT 'LOW', -- LOW, MEDIUM, HIGH, CRITICAL
      score REAL DEFAULT 0,
      factors TEXT, -- JSON array of risk factors
      updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (projectId) REFERENCES projects(id)
    );

    CREATE TABLE IF NOT EXISTS ai_reasoning_logs (
      id TEXT PRIMARY KEY,
      orgId TEXT NOT NULL,
      entityId TEXT NOT NULL, -- taskId, actionId, etc.
      entityType TEXT NOT NULL,
      thoughtProcess TEXT,
      sourceData TEXT, -- Reference to commit hashes or file paths used
      uncertaintyPoints TEXT, -- JSON array of things AI is unsure about
      confidence REAL,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS task_execution_links (
      id TEXT PRIMARY KEY,
      orgId TEXT NOT NULL,
      taskId TEXT NOT NULL,
      type TEXT NOT NULL, -- commit, pr, deployment, incident
      externalId TEXT NOT NULL,
      metadata TEXT,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (taskId) REFERENCES tasks(id)
    );

    CREATE TABLE IF NOT EXISTS job_retry_log (
      id TEXT PRIMARY KEY,
      originalJobId TEXT NOT NULL,
      projectId TEXT NOT NULL,
      orgId TEXT NOT NULL,
      retryCount INTEGER DEFAULT 0,
      status TEXT NOT NULL,
      error TEXT,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);
  
  // Create indices for performance
  try {
    db.exec(`CREATE INDEX IF NOT EXISTS idx_system_logs_project ON system_logs(projectId);`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_system_logs_org ON system_logs(orgId);`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_ai_audit_project ON ai_audit_log(projectId);`);
  } catch (e) {}

  // Attempt to add githubAccessToken to projects table if it doesn't already exist
  // We use try-catch to ignore the error if the column is already there.
  try {
    db.exec(`ALTER TABLE projects ADD COLUMN githubAccessToken TEXT;`);
  } catch (e) {}
  try {
    db.exec(`ALTER TABLE projects ADD COLUMN webhookSecret TEXT;`);
  } catch (e) {}
  try {
    db.exec(`ALTER TABLE action_log ADD COLUMN situation TEXT;`);
  } catch (e) {}
  try {
    db.exec(`ALTER TABLE action_log ADD COLUMN expectedImpact TEXT;`);
  } catch (e) {}
  try {
    db.exec(`ALTER TABLE action_log ADD COLUMN rejectionReason TEXT;`);
  } catch (e) {}
  try {
    db.exec(`ALTER TABLE action_log ADD COLUMN humanActionTaken TEXT;`);
  } catch (e) {}
  try {
    db.exec(`ALTER TABLE action_log ADD COLUMN presentationStyle TEXT;`);
  } catch (e) {}
  try {
    db.exec(`ALTER TABLE action_log ADD COLUMN urgency TEXT;`);
  } catch (e) {}

  try {
    db.exec(`ALTER TABLE projects ADD COLUMN jiraUrl TEXT;`);
  } catch (e) {}
  try {
    db.exec(`ALTER TABLE projects ADD COLUMN jiraEmail TEXT;`);
  } catch (e) {}
  try {
    db.exec(`ALTER TABLE projects ADD COLUMN jiraToken TEXT;`);
  } catch (e) {}
  try {
    db.exec(`ALTER TABLE projects ADD COLUMN jiraProjectKey TEXT;`);
  } catch (e) {}
  try {
    db.exec(`ALTER TABLE projects ADD COLUMN telegramBotToken TEXT;`);
  } catch (e) {}
  try {
    db.exec(`ALTER TABLE projects ADD COLUMN telegramChatId TEXT;`);
  } catch (e) {}
  try {
    db.exec(`ALTER TABLE projects ADD COLUMN aiAutonomyLevel TEXT DEFAULT 'approval_required';`);
  } catch (e) {}

  try {
    db.exec(`ALTER TABLE simulation_results ADD COLUMN score REAL;`);
  } catch (e) {}
  try {
    db.exec(`ALTER TABLE simulation_results ADD COLUMN testName TEXT;`);
  } catch (e) {}
  try {
    db.exec(`ALTER TABLE simulation_results ADD COLUMN startTime DATETIME;`);
  } catch (e) {}
  try {
    db.exec(`ALTER TABLE simulation_results ADD COLUMN endTime DATETIME;`);
  } catch (e) {}
  try {
    db.exec(`ALTER TABLE simulation_results ADD COLUMN status TEXT;`);
  } catch (e) {}
  try {
    db.exec(`ALTER TABLE simulation_results ADD COLUMN metrics TEXT;`);
  } catch (e) {}

  try {
    db.exec(`ALTER TABLE users ADD COLUMN githubAccessToken TEXT;`);
  } catch (e) {}

  // PHASE 3: ENGINEERING MEMORY
  db.exec(`
    CREATE TABLE IF NOT EXISTS workspace_patterns (
      id TEXT PRIMARY KEY,
      orgId TEXT NOT NULL,
      category TEXT NOT NULL, -- 'team', 'velocity', 'quality'
      pattern TEXT NOT NULL,
      impactScore REAL,
      frequency INTEGER DEFAULT 1,
      lastObserved DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS codebase_patterns (
      id TEXT PRIMARY KEY,
      projectId TEXT NOT NULL,
      orgId TEXT NOT NULL,
      modulePath TEXT NOT NULL,
      patternType TEXT NOT NULL, -- 'high_risk', 'stable', 'churn', 'regression_prone'
      description TEXT,
      correlationIds TEXT, -- JSON array of related files/modules
      confidence REAL,
      updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS incident_patterns (
      id TEXT PRIMARY KEY,
      projectId TEXT NOT NULL,
      orgId TEXT NOT NULL,
      rootCauseCategory TEXT NOT NULL,
      resolutionPattern TEXT,
      recurrenceCount INTEGER DEFAULT 1,
      updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- AOC (AGENT ORCHESTRATION CORE) TABLES
    CREATE TABLE IF NOT EXISTS agent_states (
      id TEXT PRIMARY KEY,
      orgId TEXT NOT NULL,
      projectId TEXT NOT NULL,
      agentId TEXT UNIQUE NOT NULL,
      agentType TEXT NOT NULL,
      status TEXT DEFAULT 'IDLE',
      currentTaskId TEXT,
      lastMessage TEXT,
      systemLogs TEXT,
      updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (projectId) REFERENCES projects(id),
      FOREIGN KEY (orgId) REFERENCES organizations(id)
    );

    CREATE TABLE IF NOT EXISTS dag_runs (
      id TEXT PRIMARY KEY,
      orgId TEXT NOT NULL,
      projectId TEXT NOT NULL,
      title TEXT NOT NULL,
      status TEXT DEFAULT 'PENDING',
      costLimit REAL DEFAULT 5.0,
      tokenCount INTEGER DEFAULT 0,
      cumulativeCost REAL DEFAULT 0.0,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (projectId) REFERENCES projects(id)
    );

    CREATE TABLE IF NOT EXISTS dag_nodes (
      id TEXT PRIMARY KEY,
      dagRunId TEXT NOT NULL,
      title TEXT NOT NULL,
      agentType TEXT NOT NULL,
      status TEXT DEFAULT 'PENDING',
      dependencies TEXT,
      payload TEXT,
      result TEXT,
      error TEXT,
      updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (dagRunId) REFERENCES dag_runs(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS agent_message_bus (
      id TEXT PRIMARY KEY,
      orgId TEXT NOT NULL,
      projectId TEXT NOT NULL,
      dagRunId TEXT,
      sender TEXT NOT NULL,
      receiver TEXT NOT NULL,
      msgType TEXT NOT NULL,
      payload TEXT NOT NULL,
      context TEXT,
      constraints TEXT,
      timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS agent_memory (
      id TEXT PRIMARY KEY,
      orgId TEXT NOT NULL,
      projectId TEXT,
      key TEXT NOT NULL,
      content TEXT NOT NULL,
      tags TEXT,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(orgId, projectId, key)
    );

    CREATE TABLE IF NOT EXISTS agent_gates (
      id TEXT PRIMARY KEY,
      orgId TEXT NOT NULL,
      projectId TEXT NOT NULL,
      dagRunId TEXT,
      nodeId TEXT,
      gateType TEXT NOT NULL,
      status TEXT DEFAULT 'PENDING',
      requestedPayload TEXT,
      decisionNotes TEXT,
      decidedBy TEXT,
      decidedAt DATETIME,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);
}
