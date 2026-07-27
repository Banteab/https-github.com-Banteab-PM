import { Queue, Worker } from 'bullmq';
import { v4 as uuidv4 } from 'uuid';
import { systemEvents } from './events.service.js';

let sharedQueue: Queue | null = null;
let sharedWorker: Worker | null = null;

const connection = {
  host: process.env.REDIS_HOST || 'localhost',
  port: parseInt(process.env.REDIS_PORT || '6379', 10),
  password: process.env.REDIS_PASSWORD
};

export class DistributedQueueAdapter {
  static getQueue() {
    if (!sharedQueue) {
      sharedQueue = new Queue('AI_Orchestrator_Queue', { connection });
    }
    return sharedQueue;
  }

  static async enqueue(type: string, payload: any, options: { priority?: number; maxAttempts?: number; orgId?: string; projectId?: string; idempotencyKey?: string } = {}) {
    const queue = this.getQueue();
    // BullMQ handles idempotency with jobId
    const jobId = options.idempotencyKey || uuidv4();
    
    await queue.add(type, payload, {
      jobId, // ensures deduplication
      priority: options.priority || 0,
      attempts: options.maxAttempts || 5,
      backoff: {
        type: 'exponential',
        delay: 30000
      }
    });

    console.log(`[DistributedQueue] Enqueued job to Redis: ${type} (${jobId})`);
  }

  static startWorker(processor: (type: string, payload: any) => Promise<void>) {
     if (sharedWorker) return;

     sharedWorker = new Worker('AI_Orchestrator_Queue', async (job) => {
         console.log(`[DistributedWorker] Executing ${job.name} (${job.id})`);
         await processor(job.name, job.data);
     }, { connection, concurrency: parseInt(process.env.WORKER_CONCURRENCY || '5', 10) });

     sharedWorker.on('completed', job => {
       console.log(`[DistributedWorker] Job completed ${job.id}`);
     });

     sharedWorker.on('failed', (job, err) => {
       console.error(`[DistributedWorker] Job failed ${job?.id}: ${err.message}`);
     });
  }
}
