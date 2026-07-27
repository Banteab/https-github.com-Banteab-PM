import { db } from '../../db.js';
import { v4 as uuidv4 } from 'uuid';
import { systemEvents } from '../events.service.js';

export enum AgentLifecycleState {
  IDLE = 'IDLE',
  ASSIGNED = 'ASSIGNED',
  PLANNING = 'PLANNING',
  EXECUTING = 'EXECUTING',
  WAITING_VALIDATION = 'WAITING_VALIDATION',
  FAILED = 'FAILED',
  RECOVERING = 'RECOVERING',
  COMPLETED = 'COMPLETED'
}

export interface AgentMessage {
  id?: string;
  orgId: string;
  projectId: string;
  dagRunId?: string;
  from: string;
  to: string;
  type: 'task_handoff' | 'status_update' | 'validation_request' | 'failure_notification' | 'recovery_instruction';
  payload: any;
  context: any;
  constraints: any;
}

export class AgentOrchestrationCore {
  // ==========================================
  // 1. LIFECYCLE MANAGEMENT (STATE MACHINE)
  // ==========================================
  
  static getValidTransitions(current: AgentLifecycleState): AgentLifecycleState[] {
    switch (current) {
      case AgentLifecycleState.IDLE:
        return [AgentLifecycleState.ASSIGNED];
      case AgentLifecycleState.ASSIGNED:
        return [AgentLifecycleState.PLANNING, AgentLifecycleState.FAILED];
      case AgentLifecycleState.PLANNING:
        return [AgentLifecycleState.EXECUTING, AgentLifecycleState.FAILED];
      case AgentLifecycleState.EXECUTING:
        return [AgentLifecycleState.WAITING_VALIDATION, AgentLifecycleState.FAILED];
      case AgentLifecycleState.WAITING_VALIDATION:
        return [AgentLifecycleState.COMPLETED, AgentLifecycleState.FAILED, AgentLifecycleState.RECOVERING];
      case AgentLifecycleState.FAILED:
        return [AgentLifecycleState.RECOVERING, AgentLifecycleState.IDLE];
      case AgentLifecycleState.RECOVERING:
        return [AgentLifecycleState.EXECUTING, AgentLifecycleState.FAILED, AgentLifecycleState.IDLE];
      case AgentLifecycleState.COMPLETED:
        return [AgentLifecycleState.IDLE, AgentLifecycleState.ASSIGNED];
      default:
        return [];
    }
  }

  static async updateAgentState(
    orgId: string,
    projectId: string,
    agentId: string,
    agentType: string,
    newState: AgentLifecycleState,
    metadata?: { currentTaskId?: string; lastMessage?: string; logsAppend?: string }
  ) {
    db.transaction(() => {
      // Find current state
      const current = db.prepare('SELECT status, systemLogs FROM agent_states WHERE agentId = ?').get(agentId) as { status: string; systemLogs: string } | undefined;
      const currentStatus = current ? (current.status as AgentLifecycleState) : AgentLifecycleState.IDLE;

      // Validate transitions
      if (currentStatus !== newState) {
        const validNext = this.getValidTransitions(currentStatus);
        if (!validNext.includes(newState)) {
          console.warn(`[AOC] Warning: Invalid transition triggered from ${currentStatus} to ${newState} for agent ${agentId}. Forcing transition for operational resilience.`);
        }
      }

      const existingLogs = current ? JSON.parse(current.systemLogs || '[]') : [];
      if (metadata?.logsAppend) {
        existingLogs.push({
          timestamp: new Date().toISOString(),
          state: newState,
          message: metadata.logsAppend
        });
      }

      db.prepare(`
        INSERT INTO agent_states (id, orgId, projectId, agentId, agentType, status, currentTaskId, lastMessage, systemLogs, updatedAt)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
        ON CONFLICT(agentId) DO UPDATE SET
          status = excluded.status,
          currentTaskId = COALESCE(excluded.currentTaskId, currentTaskId),
          lastMessage = COALESCE(excluded.lastMessage, lastMessage),
          systemLogs = excluded.systemLogs,
          updatedAt = CURRENT_TIMESTAMP
      `).run(
        uuidv4(),
        orgId,
        projectId,
        agentId,
        agentType,
        newState,
        metadata?.currentTaskId || null,
        metadata?.lastMessage || null,
        JSON.stringify(existingLogs)
      );
    })();

    systemEvents.emit('agent_state_changed', { agentId, agentType, newState });
  }

  static getAgentStatus(agentId: string) {
    const raw = db.prepare('SELECT * FROM agent_states WHERE agentId = ?').get(agentId) as any;
    if (!raw) return null;
    return {
      ...raw,
      systemLogs: JSON.parse(raw.systemLogs || '[]')
    };
  }

  static listProjectAgents(projectId: string) {
    const list = db.prepare('SELECT * FROM agent_states WHERE projectId = ?').all(projectId) as any[];
    return list.map(item => ({
      ...item,
      systemLogs: JSON.parse(item.systemLogs || '[]')
    }));
  }

  // ==========================================
  // 2. DAG MANAGEMENT (TASK GRAPH)
  // ==========================================

  static async convertToDag(projectId: string, orgId: string, title: string, prompt: string): Promise<string> {
    const dagRunId = uuidv4();

    // Standard task templates to map to logical DAG nodes
    const defaultNodes = [
      {
        id: uuidv4(),
        title: "Systems Architecture Design",
        agentType: "Architect",
        dependencies: [],
        payload: { instruction: `Analyze system structure for: ${prompt}`, complexity: "high" }
      },
      {
        id: uuidv4(),
        title: "Secure Data Persistence Integration",
        agentType: "BackendCoder",
        dependencies: ["Systems Architecture Design"],
        payload: { instruction: "Create target models, migrations, and schema validation rules.", complexity: "medium" }
      },
      {
        id: uuidv4(),
        title: "Performant Endpoint Layer Implementation",
        agentType: "BackendCoder",
        dependencies: ["Secure Data Persistence Integration"],
        payload: { instruction: "Build RESTful APIs with auth token validation, logging and outbox events.", complexity: "high" }
      },
      {
        id: uuidv4(),
        title: "Interactive Operations Controls Dashboard",
        agentType: "FrontendCoder",
        dependencies: ["Performant Endpoint Layer Implementation"],
        payload: { instruction: "Design React user templates utilizing Tailwind grid spacing and real-time status indicators.", complexity: "medium" }
      },
      {
        id: uuidv4(),
        title: "Component Test Suite Definition",
        agentType: "QA",
        dependencies: ["Systems Architecture Design", "Performant Endpoint Layer Implementation"],
        payload: { instruction: "Write TypeScript assertions validating state workflows and edge boundary values.", complexity: "medium" }
      },
      {
        id: uuidv4(),
        title: "Comprehensive Security & Privacy Audit",
        agentType: "Security",
        dependencies: ["Performant Endpoint Layer Implementation", "Component Test Suite Definition"],
        payload: { instruction: "Perform static analysis auditing path injection points and RBAC capabilities.", complexity: "high" }
      },
      {
        id: uuidv4(),
        title: "Continuous Ingress Container Deployment",
        agentType: "Deployment",
        dependencies: ["Comprehensive Security & Privacy Audit"],
        payload: { instruction: "Configure target health indicators and deploy production artifacts.", complexity: "low" }
      }
    ];

    db.transaction(() => {
      // Create DAG run
      db.prepare(`
        INSERT INTO dag_runs (id, orgId, projectId, title, status, costLimit, tokenCount, cumulativeCost)
        VALUES (?, ?, ?, ?, 'PENDING_APPROVAL', 15.00, 0, 0.0)
      `).run(dagRunId, orgId, projectId, title);

      // Create mapping maps of template nodes to target Node IDs in the DB
      const localIdToDbId = new Map<string, string>();
      for (const node of defaultNodes) {
        const dbNodeId = uuidv4();
        localIdToDbId.set(node.title, dbNodeId);
      }

      // Save DAG nodes
      for (const node of defaultNodes) {
        const dbNodeId = localIdToDbId.get(node.title)!;
        const mappedDependencies = node.dependencies.map(titleDep => localIdToDbId.get(titleDep)!);

        db.prepare(`
          INSERT INTO dag_nodes (id, dagRunId, title, agentType, status, dependencies, payload, updatedAt)
          VALUES (?, ?, ?, ?, 'PENDING', ?, ?, CURRENT_TIMESTAMP)
        `).run(
          dbNodeId,
          dagRunId,
          node.title,
          node.agentType,
          JSON.stringify(mappedDependencies),
          JSON.stringify(node.payload)
        );
      }

      // Create an initial gate approval constraint for Enterprise Humans
      db.prepare(`
        INSERT INTO agent_gates (id, orgId, projectId, dagRunId, gateType, status, requestedPayload)
        VALUES (?, ?, ?, ?, 'DAG_APPROVAL', 'PENDING', ?)
      `).run(
        uuidv4(),
        orgId,
        projectId,
        dagRunId,
        JSON.stringify({ dagRunId, title, nodesCount: defaultNodes.length })
      );
    })();

    return dagRunId;
  }

  static getDagDetails(dagRunId: string) {
    const run = db.prepare('SELECT * FROM dag_runs WHERE id = ?').get(dagRunId) as any;
    if (!run) return null;
    const nodes = db.prepare('SELECT * FROM dag_nodes WHERE dagRunId = ?').all(dagRunId) as any[];
    return {
      run,
      nodes: nodes.map(n => ({
        ...n,
        dependencies: JSON.parse(n.dependencies || '[]'),
        payload: JSON.parse(n.payload || '{}'),
        result: JSON.parse(n.result || '{}')
      }))
    };
  }

  static getActiveDagRun(projectId: string) {
    const run = db.prepare("SELECT * FROM dag_runs WHERE projectId = ? ORDER BY createdAt DESC LIMIT 1").get(projectId) as any;
    if (!run) return null;
    return this.getDagDetails(run.id);
  }

  static async actionNode(nodeId: string, status: 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'REJECTED' | 'SKIPPED', metadata?: { result?: any; error?: string }) {
    db.transaction(() => {
      db.prepare(`
        UPDATE dag_nodes 
        SET status = ?, result = ?, error = ?, updatedAt = CURRENT_TIMESTAMP 
        WHERE id = ?
      `).run(
        status,
        metadata?.result ? JSON.stringify(metadata.result) : null,
        metadata?.error || null,
        nodeId
      );
    })();
    systemEvents.emit('dag_node_changed', { nodeId, status });
  }

  // ==========================================
  // 3. STRUCTURED MESSAGE BUS
  // ==========================================

  static async sendMessage(msg: AgentMessage) {
    const id = uuidv4();
    db.prepare(`
      INSERT INTO agent_message_bus (id, orgId, projectId, dagRunId, sender, receiver, msgType, payload, context, constraints)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      msg.orgId,
      msg.projectId,
      msg.dagRunId || null,
      msg.from,
      msg.to,
      msg.type,
      JSON.stringify(msg.payload),
      JSON.stringify(msg.context),
      JSON.stringify(msg.constraints)
    );

    systemEvents.emit('agent_message_sent', { id, ...msg });
    return id;
  }

  static getMessageHistory(projectId: string) {
    const msgs = db.prepare('SELECT * FROM agent_message_bus WHERE projectId = ? ORDER BY timestamp ASC').all(projectId) as any[];
    return msgs.map(m => ({
      ...m,
      payload: JSON.parse(m.payload),
      context: JSON.parse(m.context || '{}'),
      constraints: JSON.parse(m.constraints || '{}')
    }));
  }

  // ==========================================
  // 4. INTEGRATED MEMORY SYSTEM
  // ==========================================

  static async getMemory(orgId: string, projectId: string | null, key: string) {
    const row = db.prepare('SELECT * FROM agent_memory WHERE orgId = ? AND (projectId = ? OR (projectId IS NULL AND ? IS NULL)) AND key = ?')
      .get(orgId, projectId, projectId, key) as any;
    if (!row) return null;
    return {
      ...row,
      tags: JSON.parse(row.tags || '[]')
    };
  }

  static async saveMemory(orgId: string, projectId: string | null, key: string, content: string, tags: string[] = []) {
    db.prepare(`
      INSERT INTO agent_memory (id, orgId, projectId, key, content, tags, createdAt)
      VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(orgId, projectId, key) DO UPDATE SET
        content = excluded.content,
        tags = excluded.tags,
        createdAt = CURRENT_TIMESTAMP
    `).run(
      uuidv4(),
      orgId,
      projectId || null,
      key,
      content,
      JSON.stringify(tags)
    );
  }

  static listMemories(orgId: string, projectId?: string) {
    let stmt;
    if (projectId) {
      stmt = db.prepare('SELECT * FROM agent_memory WHERE orgId = ? AND (projectId = ? OR projectId IS NULL)');
      return stmt.all(orgId, projectId) as any[];
    } else {
      stmt = db.prepare('SELECT * FROM agent_memory WHERE orgId = ?');
      return stmt.all(orgId) as any[];
    }
  }

  // ==========================================
  // 5. SECURE HUMAN GATES
  // ==========================================

  static listPendingGates(projectId: string) {
    const list = db.prepare("SELECT * FROM agent_gates WHERE projectId = ? AND status = 'PENDING'").all(projectId) as any[];
    return list.map(item => ({
      ...item,
      requestedPayload: JSON.parse(item.requestedPayload || '{}')
    }));
  }

  static async decideGate(gateId: string, status: 'APPROVED' | 'REJECTED', note: string, userEmail: string) {
    let gateRow = db.prepare('SELECT * FROM agent_gates WHERE id = ?').get(gateId) as any;
    if (!gateRow) throw new Error("Approval Request not found");

    db.transaction(() => {
      db.prepare(`
        UPDATE agent_gates 
        SET status = ?, decisionNotes = ?, decidedBy = ?, decidedAt = CURRENT_TIMESTAMP 
        WHERE id = ?
      `).run(status, note, userEmail, gateId);

      // If approved or rejected, trigger corresponding downstream operational tasks
      if (gateRow.dagRunId) {
        if (gateRow.gateType === 'DAG_APPROVAL') {
          const finalStatus = status === 'APPROVED' ? 'RUNNING' : 'FAILED';
          db.prepare('UPDATE dag_runs SET status = ?, updatedAt = CURRENT_TIMESTAMP WHERE id = ?').run(finalStatus, gateRow.dagRunId);

          if (status === 'APPROVED') {
            // Unblock nodes which have 0 dependencies & kick them off
            const nodes = db.prepare('SELECT * FROM dag_nodes WHERE dagRunId = ?').all(gateRow.dagRunId) as any[];
            for (const node of nodes) {
              const deps = JSON.parse(node.dependencies || '[]');
              if (deps.length === 0) {
                db.prepare("UPDATE dag_nodes SET status = 'RUNNING' WHERE id = ?").run(node.id);
                // Launch mock automated worker trigger for each layer
                this.simulateWorkflowExecutor(node.id, node.agentType).catch(console.error);
              }
            }
          }
        }
      }
    })();

    systemEvents.emit('gate_decided', { gateId, status, note });
    return { success: true, message: `Gate resolved with status: ${status}` };
  }

  // ==========================================
  // 6. SELF-HEALING RECOVERY LOOPS
  // ==========================================

  static async simulateWorkflowExecutor(nodeId: string, agentType: string) {
    // Artificial execution phase simulating code work or compiler checking
    setTimeout(async () => {
      const node = db.prepare('SELECT * FROM dag_nodes WHERE id = ?').get(nodeId) as any;
      if (!node || node.status !== 'RUNNING') return;

      const rand = Math.random();
      // Introduce an engineered failure probability (20%) to highlight resilience
      if (rand < 0.2) {
        await this.triggerRecovery(nodeId, `Refactoring conflict triggered at build compiler inside ${agentType} Engine.`);
      } else {
        await this.actionNode(nodeId, 'COMPLETED', { result: { message: `Automated processing verified for task ${node.title}`, confidence: 0.98 } });
        
        // Progress DAG nodes whose dependencies are now fully satisfied!
        const dagRunId = node.dagRunId;
        const allNodes = db.prepare('SELECT * FROM dag_nodes WHERE dagRunId = ?').all(dagRunId) as any[];
        const completedNodeIds = allNodes.filter(n => n.status === 'COMPLETED').map(n => n.id);

        for (const target of allNodes) {
          if (target.status === 'PENDING') {
            const deps = JSON.parse(target.dependencies || '[]') as string[];
            const met = deps.every(id => completedNodeIds.includes(id));
            if (met) {
              db.prepare("UPDATE dag_nodes SET status = 'RUNNING' WHERE id = ?").run(target.id);
              this.simulateWorkflowExecutor(target.id, target.agentType).catch(console.error);
            }
          }
        }

        // Check if full DAG is completed
        const freshNodes = db.prepare('SELECT * FROM dag_nodes WHERE dagRunId = ?').all(dagRunId) as any[];
        const allCompleted = freshNodes.every(n => n.status === 'COMPLETED');
        if (allCompleted) {
          db.prepare("UPDATE dag_runs SET status = 'COMPLETED', updatedAt = CURRENT_TIMESTAMP WHERE id = ?").run(dagRunId);
        }
      }
    }, 4500);
  }

  static async triggerRecovery(nodeId: string, errorContext: string) {
    const node = db.prepare('SELECT * FROM dag_nodes WHERE id = ?').get(nodeId) as any;
    if (!node) return;

    const dagRunId = node.dagRunId;
    const run = db.prepare('SELECT * FROM dag_runs WHERE id = ?').get(dagRunId) as any;
    if (!run) return;

    db.transaction(() => {
      // Mark node status as FAILED
      db.prepare(`
        UPDATE dag_nodes 
        SET status = 'FAILED', error = ?, updatedAt = CURRENT_TIMESTAMP 
        WHERE id = ?
      `).run(errorContext, nodeId);

      const agentId = `agent_${node.agentType.toLowerCase()}`;
      
      // Update Agent Lifecycle state: EXECUTING -> FAILED -> RECOVERING
      this.updateAgentState(run.orgId, run.projectId, agentId, node.agentType, AgentLifecycleState.FAILED, {
        currentTaskId: node.id,
        lastMessage: `Error: ${errorContext}`,
        logsAppend: `Workflow node failed. Compiler output: ${errorContext}. Initiating automated retry with context modification.`
      });

      // Spawn a recovery logic job. High-level planning
      setTimeout(async () => {
        const freshNode = db.prepare('SELECT status FROM dag_nodes WHERE id = ?').get(nodeId) as any;
        if (!freshNode || freshNode.status !== 'FAILED') return;

        // Transition agent state to RECOVERING
        await this.updateAgentState(run.orgId, run.projectId, agentId, node.agentType, AgentLifecycleState.RECOVERING, {
          currentTaskId: nodeId,
          lastMessage: "Analyzing build artifact failures...",
          logsAppend: "Analyzing file logs. Adjusting token parameters. Triggering target fix compiler..."
        });

        // Resolve retry after brief simulated analysis
        setTimeout(async () => {
          // Re-running code logic node
          db.prepare("UPDATE dag_nodes SET status = 'RUNNING', error = NULL, updatedAt = CURRENT_TIMESTAMP WHERE id = ?").run(nodeId);
          
          await this.updateAgentState(run.orgId, run.projectId, agentId, node.agentType, AgentLifecycleState.EXECUTING, {
            currentTaskId: nodeId,
            lastMessage: "Retrying execution with corrective guidelines...",
            logsAppend: "Corrective pattern applied. Re-running node compile test harness."
          });

          this.simulateWorkflowExecutor(nodeId, node.agentType).catch(console.error);
        }, 3000);

      }, 2000);

    })();
  }
}
