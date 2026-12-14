import { useCallback, useEffect, useRef, useState } from 'react';

export interface WsMessage {
  type: string;
  channel?: string;
  payload?: unknown;
}

export function useRealtimeChannel(
  channels: string[],
  onMessage: (msg: WsMessage) => void
) {
  const [connected, setConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const callbackRef = useRef(onMessage);
  callbackRef.current = onMessage;

  const channelKey = channels.join('|');

  useEffect(() => {
    let cancelled = false;
    let reconnectTimer: number | undefined;

    function connect() {
      if (cancelled) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${proto}//${window.location.host}/ws`;
      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        if (cancelled) return;
        setConnected(true);
        for (const ch of channels) {
          if (ch) {
            ws.send(JSON.stringify({ type: 'subscribe', channel: ch }));
          }
        }
      };

      ws.onmessage = (evt) => {
        try {
          const parsed = JSON.parse(String(evt.data)) as WsMessage;
          callbackRef.current(parsed);
        } catch {
          // ignore invalid packet
        }
      };

      ws.onclose = () => {
        setConnected(false);
        if (!cancelled) {
          reconnectTimer = window.setTimeout(connect, 2000);
        }
      };

      ws.onerror = () => {
        ws.close();
      };
    }

    connect();
    return () => {
      cancelled = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channelKey]);

  const sendWs = useCallback((type: string, payload: unknown, channel?: string) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type, channel, payload }));
      return true;
    }
    return false;
  }, []);

  return { connected, sendWs };
}
