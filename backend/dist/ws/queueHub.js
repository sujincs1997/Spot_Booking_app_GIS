import { WebSocket, WebSocketServer } from 'ws';
export class QueueHub {
    wss = null;
    heartbeatTimer = null;
    attach(server) {
        this.wss = new WebSocketServer({ server, path: '/ws' });
        this.wss.on('connection', (ws, req) => {
            ws.isAlive = true;
            ws.subscribedTempleIds = new Set();
            try {
                const url = new URL(req.url ?? '/ws', 'http://localhost');
                const templeIdParam = url.searchParams.get('templeId');
                if (templeIdParam && Number.isInteger(Number(templeIdParam))) {
                    ws.subscribedTempleIds.add(Number(templeIdParam));
                }
            }
            catch {
                // Ignore malformed URL params
            }
            ws.on('pong', () => {
                ws.isAlive = true;
            });
            ws.on('message', (data) => {
                try {
                    const msg = JSON.parse(data.toString());
                    if (msg.action === 'subscribe' && typeof msg.templeId === 'number') {
                        ws.subscribedTempleIds?.add(msg.templeId);
                        ws.send(JSON.stringify({
                            type: 'SUBSCRIBED',
                            templeId: msg.templeId,
                            timestamp: new Date().toISOString(),
                        }));
                    }
                    else if (msg.action === 'unsubscribe' && typeof msg.templeId === 'number') {
                        ws.subscribedTempleIds?.delete(msg.templeId);
                    }
                }
                catch {
                    // Ignore invalid client messages
                }
            });
            ws.send(JSON.stringify({
                type: 'CONNECTED',
                timestamp: new Date().toISOString(),
            }));
        });
        this.heartbeatTimer = setInterval(() => {
            if (!this.wss)
                return;
            for (const client of this.wss.clients) {
                if (client.isAlive === false) {
                    client.terminate();
                    continue;
                }
                client.isAlive = false;
                client.ping();
            }
        }, 30000);
    }
    broadcast(event) {
        if (!this.wss)
            return;
        const message = JSON.stringify({
            ...event,
            timestamp: new Date().toISOString(),
        });
        for (const client of this.wss.clients) {
            if (client.readyState !== WebSocket.OPEN)
                continue;
            const subs = client.subscribedTempleIds;
            if (!subs || subs.size === 0 || subs.has(event.templeId)) {
                client.send(message);
            }
        }
    }
    close() {
        if (this.heartbeatTimer) {
            clearInterval(this.heartbeatTimer);
            this.heartbeatTimer = null;
        }
        this.wss?.close();
        this.wss = null;
    }
}
//# sourceMappingURL=queueHub.js.map