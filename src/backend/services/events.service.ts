import { EventEmitter } from 'events';

class SystemEventEmitter extends EventEmitter {}

export const systemEvents = new SystemEventEmitter();
// Increase limit if we have many concurrent workers listening
systemEvents.setMaxListeners(50);
