# Practical AI Orchestration Engine (V4)

This architecture establishes a robust, highly-available foundation for the AI Orchestration system that will gracefully scale to real-world usage while paving the way for future intelligence.

## 1. Redis + BullMQ Queue Integration (The Backbone)

We successfully transformed the internal job loop into an enterprise-grade execution tier.
- **Outbox Pattern:** The SQLite `outbox_events` table remains the source of truth, ensuring transaction-bound job consistency.
- **BullMQ Adapter:** `QueueService` now natively bridges outbox tasks to a BullMQ adapter (`DistributedQueueAdapter`) whenever `REDIS_URL` and `ENABLE_DISTRIBUTED_QUEUE` are present.
- **Features Hooked Up:** 
  - `jobId` passed as an **idempotencyKey**, eliminating duplicated job execution across restarts.
  - Native exponential backoff and retry support configurable out-of-the-box via BullMQ.
  - Multi-worker parallel scaling.

**End-To-End Queue Flow:**
State Mutated (DB Tx) $\rightarrow$ `outbox_events` Insert $\rightarrow$ NodeJS `EventEmitter` Instant Wake-Up $\rightarrow$ Outbox Processor Enqueues to BullMQ $\rightarrow$ Redis Auto-routes to N Workers $\rightarrow$ Worker Executes `QueueService.executeJob()`.

## 2. Lightweight Repo Intelligence (The Semantic Grounding)

Instead of a heavy Neo4j instance, we're leveraging our lightweight SQLite relational structures to derive highly actionable metrics strictly from git telemetry.

- **`commit_log` Table Altered:** We added a `files_changed` JSON column allowing historical inspection of exact repository footprints.
- **Co-Change & Frequency Metrics:** The repo graph builder now iterates over every commit's `files_changed` payload. Files edited together regularly organically form strong `co_change` edges inside `code_edges`.
- **Intelligent Ownership:** `file_ownership` is natively populated by tallying discrete, file-specific change frequency per author, gracefully falling back if raw files aren't tracked.

**Impact:** Identify "Hot Files", dynamically assign exact code owners without arbitrary guesses, and surface fragile boundaries using pure relational maps.

## 3. AI Accuracy Data Collection

We built the core foundation for a self-improving AI loop, prioritizing safe data collection *before* attempting runtime optimization.

- **New Table:** Created `task_accuracy` storing `predicted_files`, `actual_files`, `predicted_assignee`, `actual_assignee`, and `feedback_status`.
- **Instrumentation:** The FSM inside `TaskService` now natively hooks into `TaskCalibrationService.logAccuracyData` whenever a task transitions to a terminal state (`completed`, `done`, `rejected`).
- **Accuracy Heuristics:** Logs compute baseline overlap arrays mapping *What the AI Predicted* versus *What Actually Required Work* to eventually penalize or boost future confidence thresholds.

---

*This design honors the core tenets of scalability: Simplicity, Eventual Consistency, and Strict Source-of-Truth Separation.*
