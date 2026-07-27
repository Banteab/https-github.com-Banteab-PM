import { EventEmitter } from 'events';

export enum SystemEvents {
  COMMIT_RECEIVED = 'COMMIT_RECEIVED',
  TASK_MATCHED = 'TASK_MATCHED',
  TASK_UPDATED = 'TASK_UPDATED',
  PROGRESS_UPDATED = 'PROGRESS_UPDATED',
  NOTIFY_TELEGRAM = 'NOTIFY_TELEGRAM'
}

class EventBus extends EventEmitter {
  private static instance: EventBus;

  private constructor() {
    super();
  }

  static getInstance(): EventBus {
    if (!EventBus.instance) {
      EventBus.instance = new EventBus();
    }
    return EventBus.instance;
  }

  emitTyped(event: SystemEvents, data: any) {
    this.emit(event, data);
  }

  onTyped(event: SystemEvents, callback: (data: any) => void) {
    this.on(event, callback);
  }
}

export const eventBus = EventBus.getInstance();
