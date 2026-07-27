# Principal AI Orchestration Engine Architecture

This document defines the highly scalable, self-improving distributed architecture implemented to drive the AI Execution Engine.

## 1. Distributed Queue Architecture (Redis + Outbox Hybrid)

### Design & Write Path
1. **API / Webhook / Agent**: Receives a state mutation request (e.g., approve task).
2. **Atomic SQLite Transaction**:
   - `tasks` row updated.
   - `outbox_events` row inserted (e.g., type `CREATE_GITHUB_ISSUE`).
3. **Internal Event Emission**: Node's event emitter (`systemEvents.emit('outbox_ready')`) instantly resolves waiting promises without a polling delay.

### Execution Path
1. **Outbox Worker**: Wakes instantly on `'outbox_ready'`, fetches atomic events, and routes them to `QueueService`.
2. **Redis/BullMQ Layer**: `QueueService` detects `process.env.REDIS_URL` and delegates the payload to the `DistributedQueueAdapter`.
3. **Queue insertion**: BullMQ receives the job. The Outbox ID serves as the **Idempotency Key** ensuring no duplicate jobs are queued even if the system crashes midway.
4. **BullMQ Worker**: Distributed workers horizontally scale, pull jobs off Redis, execute GitHub/Telegram actions, and emit completions.

*Fallback*: A 5-10 second interval still checks outbox events to ensure recovery if Node dies explicitly between commit and event propagation.

---

## 2. Semantic Code Graph Engine (Moat Layer)

We shifted from rudimentary structural mapping to deep **Semantic Graph Reasoning**, moving our system from "guessing" to "understanding" context.

### Graph Data Model
- **Nodes**: `file`, `module`, `function`
- **Edges**:
  - `belongs_to_module`: File -> Module mapping
  - `defined_in`: Function -> File mapping
  - `imports`: Symbolic mapping (File -> File)
  - `co_change`: Git telemetry-driven edges (File -> File based on historical commits)

### Capabilities & Usage
- **Impact Analysis**: Given a target file path, the graph resolves:
  - `directImpacts`: Files depending on this module.
  - `moduleImpacts`: Broader architecture components involved.
  - `semanticFunctions`: Functions scoped in the target space.
- **LLM Grounding**: The AST graph structure is stringified and dynamically injected into the `LLM System Prompt`. It directly forces the model to select real modules and functions rather than hallucinated file paths.

---

## 3. AI Confidence Learning Loop (Self-Improving System)

Static LLM prompting degrades. The system implements a **Continuous Learning Feedback Loop** ensuring the engine self-calibrates over time.

### Prediction vs. Reality (`task_calibration`)
- **Initial Predictions**: When a task generates, `predictedHours` and `initialConfidence` are tracked.
- **Outcome Telemetry**: When tasks are resolved, accepted, or merged, the system checks `actualHours` and rejection feedback.
- **Outcome Score**: A strict decay algorithm penalizes the AI score if rework is required, or if `predictedHours` heavily deviate from `actualHours`.

### The Adaptive Confidence Engine
- **`calibration.service.ts`**: Re-evaluates past 10 tasks for the given project, producing a historical delta between AI confidence and task actualization accuracy.
- **Automatic Adjustments**: This delta produces a multiplier (`0.6` to `1.2`). Overconfident AI instances see their future scores penalized dynamically.
- **Result**: Heavily penalized tasks drop below the strict `0.6` confidence threshold, automatically placing their workflow status into `needs_clarification`, invoking real human review before committing errors to standard CI.

---

## 4. End-to-End System Flow

```text
[Telegram] --> [TelegramController] (Approve Action)
                      |
                      v
      (Atomic SQLite Transaction Commits)
---------------------------------------------
| UPDATE task SET status = 'queued_external'|
| INSERT INTO outbox_events                 |
---------------------------------------------
                      |
            (Emit 'outbox_ready')
                      |
                      v
[OutboxService] (Wakes immediately) --> Iterates outbox events
                      |
                      v
[QueueService] -> Checks REDIS_URL -> [DistributedQueueAdapter (BullMQ)]
                      |
                      v
[BullMQ Queue 'AI_Orchestrator_Queue']
                      |
                      v
[Horizontally Scaled Worker Nodes]
                      |
                      v
[GithubAdapter] POST /issues --> SUCCESS
                      |
                      v
[TaskCalibrationService] (Wait for Close / Evaluation)
                      |
                      v
(Adjust AI Multiplier for next Task Generation)
```

---

## 5. Failure Scenarios & Recovery Strategy

1. **System crash after DB commit, before outbox processing**:
   - *Recovery*: Node restarts. Background looping `processOutbox()` recovers pending event and enqueues to Redis safely.
2. **System crash after Redis insertion, outbox remains 'pending'**:
   - *Recovery*: Outbox retries insertion. BullMQ honors `idempotencyKey` and drops the duplicate. Outbox marks as `processed`.
3. **Execution Worker crash mid-action (e.g. while hitting GitHub)**:
   - *Recovery*: Job goes to BullMQ `active` state and times out (Stale Lock). BullMQ auto-retries dependent on exponential backoff until `maxAttempts`.
4. **Permanent API Failure (GitHub is down)**:
   - *Recovery*: Reaches max attempts. Moved to Dead Letter Queue (DLQ). `task_calibration` score takes a slight hit or gets categorized as infrastructure vs AI failure separately.
5. **LLM Hallucinates non-existent files**:
   - *Prevention*: The Semantic Code Graph injected into the prompt grounds the model. If it hallucinates anyway, confidence scoring evaluates poor schema mapping, scores drop below threshold, and it is marked `needs_clarification`.
