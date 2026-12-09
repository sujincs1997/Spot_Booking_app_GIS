export function subscribeTempleQueue(
  templeId: number,
  onEvent: (event: { type: string; templeId: number; payload: Record<string, unknown> }) => void,
): () => void {
  const configuredWs = import.meta.env.VITE_WS_URL as string | undefined;
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const wsUrl = configuredWs
    ? `${configuredWs}?templeId=${templeId}`
    : `${protocol}//${window.location.host}/ws?templeId=${templeId}`;

  let ws: WebSocket | null = null;
  let closedByCaller = false;
  let retryTimer: number | null = null;

  const connect = () => {
    if (closedByCaller) return;
    ws = new WebSocket(wsUrl);
    ws.onopen = () => {
      ws?.send(JSON.stringify({ action: 'subscribe', templeId }));
    };
    ws.onmessage = (evt) => {
      try {
        const parsed = JSON.parse(evt.data as string);
        if (parsed?.type && parsed.type !== 'CONNECTED' && parsed.type !== 'SUBSCRIBED') {
          onEvent(parsed);
        }
      } catch {
        // ignore invalid json
      }
    };
    ws.onclose = () => {
      if (!closedByCaller) {
        retryTimer = window.setTimeout(connect, 3000);
      }
    };
  };

  connect();

  return () => {
    closedByCaller = true;
    if (retryTimer !== null) {
      window.clearTimeout(retryTimer);
    }
    ws?.close();
  };
}
