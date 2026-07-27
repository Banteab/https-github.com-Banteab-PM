import { db } from '../db.js';
import { v4 as uuidv4 } from 'uuid';
import { systemEvents } from './events.service.js';

export class OutboxService {
  static enqueueEvent(aggregateId: string, aggregateType: string, eventType: string, payload: any) {
    db.prepare(`
      INSERT INTO outbox_events (id, aggregateId, aggregateType, eventType, payload, status)
      VALUES (?, ?, ?, ?, ?, 'pending')
    `).run(uuidv4(), aggregateId, aggregateType, eventType, JSON.stringify(payload));
    
    // Emit event for immediate processing
    systemEvents.emit('outbox_ready');
  }

  static async processOutbox() {
    const events = db.prepare("SELECT * FROM outbox_events WHERE status = 'pending' ORDER BY createdAt ASC").all() as any[];
    for (const evt of events) {
      try {
        const payload = JSON.parse(evt.payload);
        
        // Move to job_queue by directly calling QueueService
        const { QueueService } = await import('./queue.service.js');
        await QueueService.enqueue(evt.eventType, payload, { idempotencyKey: `outbox_${evt.id}` });

        db.prepare("UPDATE outbox_events SET status = 'processed', processedAt = CURRENT_TIMESTAMP WHERE id = ?").run(evt.id);
      } catch (e: any) {
        console.error("Failed to process outbox event", evt.id, e.message);
      }
    }
  }

  static startProcessor() {
    // Listen for outbox_ready events
    systemEvents.on('outbox_ready', () => {
      this.processOutbox().catch(e => console.error(e));
    });

    // Fallback polling loop (safety net)
    setInterval(() => {
      this.processOutbox().catch(e => console.error(e));
    }, 5000);
  }
}

