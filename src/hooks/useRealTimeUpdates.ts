import { useEffect } from 'react';

type SseEvent = 'TASK_UPDATED' | 'PROGRESS_UPDATED' | 'COMMIT_RECEIVED';

export function useRealTimeUpdates(callbacks: Partial<Record<SseEvent, (data: any) => void>>) {
  useEffect(() => {
    console.log('[SSE] Connecting to system events...');
    const eventSource = new EventSource('/api/system/events');

    eventSource.onmessage = (event) => {
      console.log('[SSE] Raw Message:', event.data);
    };

    (Object.keys(callbacks) as SseEvent[]).forEach(eventType => {
      eventSource.addEventListener(eventType, (event: MessageEvent) => {
        try {
          const data = JSON.parse(event.data);
          console.log(`[SSE] Received ${eventType}:`, data);
          callbacks[eventType]?.(data);
        } catch (e) {
          console.error(`[SSE] Error parsing ${eventType} data:`, e);
        }
      });
    });

    eventSource.onerror = (err) => {
      console.error('[SSE] Connection error:', err);
      // eventSource.close();
    };

    return () => {
      console.log('[SSE] Closing connection');
      eventSource.close();
    };
  }, [callbacks]);
}
