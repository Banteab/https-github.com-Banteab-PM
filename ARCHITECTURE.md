# AI Orchestration System Architecture v2.0

## 1. System Architecture Diagram
```ascii
[Telegram Webhook]    [GitHub Webhook]    [UI / REST API]
        |                    |                  |
        v                    v                  v
+-------------------------------------------------------+
|                 CONTROLLER LAYER                      |
+-------------------------------------------------------+
        |                    |                  |
        v                    v                  v
+-------------------------------------------------------+
|  AI Task Generator   (Confidence & Validation Layer)  |
|  Repo Intelligence   (Code Graph: Files, Mods, Deps)  |
+-------------------------------------------------------+
        |                    |                  |
        v                    v                  v
+-------------------------------------------------------+
|               TRANSACTIONAL DATABASE                   |
|  (Tasks, Organizations, task_calibration, code_edges)  |
|                                                       |
|  [ INSERT OUTBOX_EVENT in SAME tx as state change ]   |
+-------------------------------------------------------+
        |
        v (Atomic via DB)
+-------------------------------------------------------+
|                  OUTBOX_EVENTS                        |
+-------------------------------------------------------+
        |
        v (Outbox Processor poll/move)
+-------------------------------------------------------+
|                   JOB_QUEUE                           |
|   (Concurrency Locks, Idempotency, DeadLetter Q)      |
+-------------------------------------------------------+
        | (Worker pull)      |                  |
        v                    v                  v
[GitHub API Worker]  [Telegram Worker]  [LLM Worker]
        |                    |                  |
        v                    v                  v
+-------------------------------------------------------+
|               OBSERVABILITY STORE                     |
|  (external_action_logs, ai_decision_logs, task_logs)  |
+-------------------------------------------------------+
```

## 2. Transactional Outbox Pattern
**Why:** Prevents "ghost tasks" (status transitioned to queued but API never called) or "orphan actions" (API called but DB crashed).
**How:**
1. `TaskService.updateTaskStatus` requires `outboxEvents: {type, payload}[]`.
2. It wraps task state mutation and outbox event `INSERT` into a *single SQLite transaction*.
3. `OutboxService` polls `outbox_events` and enqueues to `job_queue` using `idempotencyKey = outbox_id`.
4. Updates `outbox_events.status` to `processed`.

## 3. Distributed Queue Upgrade
**Locking:**
Jobs are atomically locked via:
```sql
UPDATE job_queue SET status='locked', lockedBy=? WHERE id=(SELECT id WHERE pending... LIMIT 1) RETURNING *
```
**Features:**
- *Concurrency:* Multiple workers can run without picking the same job.
- *Retry:* Exponential backoff (`attempts ^ 2 * 30s`).
- *Dead Letter Queue (DLQ):* Once `attempts >= maxAttempts`, moved to `dead_letter`.
- *Idempotency:* Prevents duplicate tasks via `idempotencyKey` UNIQUE constraint.
- *Stale Lock Recovery:* Jobs locked for > 5 minutes are released back to `pending`.

## 4. AI Confidence Calibration Engine
**Flow:**
- Generates `scope`, `files`, and `assignment` confidence manually extracted by the LLM.
- Mathematical average drives the system behavior.
- *Validation Rules:* `if (confidence < 0.6) status = 'needs_clarification'`.
- *Calibration DB:* Stores predicted vs actual hours and initial confidence in `task_calibration`.

## 5. Codebase Intelligence Graph
**Semantic Knowledge:**
Moves from simple heuristics to a Graph approach. Includes:
- **`code_nodes`**: Repositories contain 'modules' and 'files'.
- **`code_edges`**: Edge semantics include `belongs_to_module`, `imports`, and `owns`.
- **Impact:** Simulates file dependencies, enabling features like "predict impact of modifying X on Y".

## 6. End-to-End Execution Flow (Telegram -> Task -> GitHub)
1. **Trigger:** `TelegramController` receives Webhook `approve_taskId`.
2. **Atomic Write:** Transitions state `draft -> approved`, writes `CREATE_GITHUB_ISSUE` to outbox. (Transaction Commits).
3. **Outbox Transfer:** Background processor moves outbox event to `job_queue`.
4. **Queue Dispatch:** Worker acquires lock, calls `GithubAdapter`.
5. **Success:** Transition to `in_progress`, write to `external_action_logs` HTTP 201.
6. **Failure Recovery:** If 500 error, queue worker updates `error`, `scheduledAt` (exponential backoff) and moves status back to `failed`. Attempts retry.

## 7. Failure Handling Strategy
- *App processes crash during task update:* Database rollback. No outbox, no state change.
- *Worker crashes during github API call:* Lock times out after 5 minutes, released, next worker retries.
- *GitHub goes down:* Worker fails, uses exponential backoff until `maxAttempts`, then moved to `dead_letter` and Task goes to `failed_external_action`.
- *Outbox to Queue fails:* Idempotency keys prevent double enqueues on retry.
