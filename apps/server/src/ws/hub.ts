import type { Server as HttpServer } from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import type { PosCustomerDisplayState } from '@aurelia/shared';

interface ClientMeta {
  ws: WebSocket;
  subscriptions: Set<string>;
}

export class RealtimeHub {
  private wss: WebSocketServer;
  private clients = new Set<ClientMeta>();
  private customerDisplayStates = new Map<string, PosCustomerDisplayState>();

  constructor(server: HttpServer) {
    this.wss = new WebSocketServer({ server, path: '/ws' });
    this.wss.on('connection', (ws) => {
      const meta: ClientMeta = { ws, subscriptions: new Set(['global']) };
      this.clients.add(meta);

      ws.on('message', (raw) => {
        try {
          const msg = JSON.parse(raw.toString()) as {
            type: string;
            channel?: string;
            payload?: unknown;
          };
          if (msg.type === 'subscribe' && msg.channel) {
            meta.subscriptions.add(msg.channel);
            if (msg.channel.startsWith('customer-view:')) {
              const storeId = msg.channel.slice('customer-view:'.length);
              const cached = this.customerDisplayStates.get(storeId);
              if (cached) {
                ws.send(JSON.stringify({ type: 'customer-view:update', payload: cached }));
              }
            }
          } else if (msg.type === 'unsubscribe' && msg.channel) {
            meta.subscriptions.delete(msg.channel);
          } else if (msg.type === 'customer-view:sync' && msg.payload) {
            const state = msg.payload as PosCustomerDisplayState;
            this.updateCustomerDisplay(state);
          }
        } catch {
          // ignore malformed messages
        }
      });

      ws.on('close', () => {
        this.clients.delete(meta);
      });
    });
  }

  public updateCustomerDisplay(state: PosCustomerDisplayState): void {
    this.customerDisplayStates.set(state.storeId, state);
    this.broadcast(`customer-view:${state.storeId}`, 'customer-view:update', state);
  }

  public getCustomerDisplay(storeId: string): PosCustomerDisplayState | null {
    return this.customerDisplayStates.get(storeId) ?? null;
  }

  public broadcast(channel: string, type: string, payload: unknown): void {
    const serialized = JSON.stringify({ type, channel, payload });
    for (const client of this.clients) {
      if (
        client.ws.readyState === WebSocket.OPEN &&
        (client.subscriptions.has(channel) || client.subscriptions.has('global'))
      ) {
        client.ws.send(serialized);
      }
    }
  }

  public close(): void {
    this.wss.close();
  }
}
