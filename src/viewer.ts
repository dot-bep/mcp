import http from 'node:http';
import fsSync from 'node:fs';
import { WebSocketServer, WebSocket } from 'ws';
import killPort from 'kill-port';
import waitOn from 'wait-on';
import { session, sessionCallbacks } from './session.ts';

const PORT = 9246;

let wss: WebSocketServer | null = null;
let httpServer: http.Server | null = null;

export function notifyBrowser(): void {
  wss?.clients.forEach(client => {
    if (client.readyState !== WebSocket.OPEN) return;
    // TODO: replace this generic notice with a semantic message built by each MCP
    // tool (which entity, which action) once the tool call sites pass it through.
    client.send(`notify:${JSON.stringify({ title: 'BEP updated', variant: 'success' })}`);
    client.send('reload');
  });
}

export function notifyClose(): void {
  wss?.clients.forEach(client => {
    if (client.readyState === WebSocket.OPEN) client.send('close');
  });
}

export function notifyAvailable(): void {
  const id = session.templateId ?? session.platformId
  if (!id) return;
  const msg = session.templateId ? `available:template:${id}` : `available:${id}`;
  wss?.clients.forEach(client => {
    if (client.readyState === WebSocket.OPEN) client.send(msg);
  });
}


function createHttpServer(): http.Server {
  return http.createServer((req, res) => {
    const pathname = new URL(req.url ?? '/', 'http://localhost').pathname;

    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD');

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const bepMatch = pathname.match(/^\/bep\/([^/]+)$/);
    if (bepMatch) {
      if (!session.path || session.platformId !== bepMatch[1]) {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('BEP not found or not the active session');
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/zip', 'Cache-Control': 'no-store' });
      if (req.method === 'HEAD') { res.end(); return; }
      fsSync.createReadStream(session.path).pipe(res);
      return;
    }

    const templateMatch = pathname.match(/^\/template\/([^/]+)$/);
    if (templateMatch) {
      if (!session.path || session.templateId !== templateMatch[1]) {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('Template not found or not the active session');
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/zip', 'Cache-Control': 'no-store' });
      if (req.method === 'HEAD') { res.end(); return; }
      fsSync.createReadStream(session.path).pipe(res);
      return;
    }

    res.writeHead(404);
    res.end();
  });
}

let _viewerRunning = false;

async function freePort(): Promise<void> {
  await killPort(PORT).catch(() => {});
  await waitOn({ resources: [`tcp:127.0.0.1:${PORT}`], reverse: true, timeout: 3000 }).catch(() => {});
}

export async function cleanupPort(): Promise<void> {
  await freePort();
}

export async function startViewer(): Promise<void> {
  if (_viewerRunning) return;

  await freePort();

  httpServer = createHttpServer();
  wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  wss.on('connection', (client) => {
    if (session.templateId) {
      client.send(`available:template:${session.templateId}`)
    } else if (session.platformId) {
      client.send(`available:${session.platformId}`)
    } else {
      client.send('none')
    }
  });

  await new Promise<void>((resolve, reject) => {
    httpServer!.once('error', reject);
    httpServer!.listen(PORT, '127.0.0.1', resolve);
  });
  _viewerRunning = true;
  process.stderr.write(`[bep-mcp] BEP server at http://localhost:${PORT}\n`);
  sessionCallbacks.notifyBrowser   = notifyBrowser;
  sessionCallbacks.notifyClose     = notifyClose;
  sessionCallbacks.notifyAvailable = notifyAvailable;
}

export function stopViewer(): void {
  if (!_viewerRunning) return;
  wss?.close();
  httpServer?.close();
  wss = null;
  httpServer = null;
  _viewerRunning = false;
  sessionCallbacks.notifyBrowser   = () => {};
  sessionCallbacks.notifyClose     = () => {};
  sessionCallbacks.notifyAvailable = () => {};
}

export function shutdown(): void {
  notifyClose();
  stopViewer();
}
