'use strict';
// Word Fighters relay server: rooms of WebSockets that share "presence" messages.
const http = require('http');
const { WebSocketServer } = require('ws');

const rooms = new Map(); // name -> Set<socket>
let nextId = 1;

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/plain', 'access-control-allow-origin': '*' });
  res.end('Word Fighters server is awake. Players online: ' + wss.clients.size + '\n');
});
const wss = new WebSocketServer({ server, maxPayload: 16 * 1024 });

function send(ws, o) { if (ws.readyState === 1) ws.send(JSON.stringify(o)); }

wss.on('connection', (ws, req) => {
  let name = 'lobby';
  try { name = (new URL(req.url, 'http://x').searchParams.get('room') || 'lobby').replace(/[^\w-]/g, '').slice(0, 64) || 'lobby'; } catch (e) {}
  let room = rooms.get(name); if (!room) rooms.set(name, room = new Set());
  if (room.size >= (name === 'lobby' ? 300 : 4)) { ws.close(1013, 'full'); return; }
  ws.pid = String(nextId++); ws.alive = true; ws.last = null;
  // tell the newcomer who is already here
  for (const o of room) if (o.last) send(ws, { t: 'p', id: o.pid, d: o.last });
  room.add(ws);

  ws.on('pong', () => { ws.alive = true; });
  ws.on('message', (raw) => {
    ws.alive = true; let m; try { m = JSON.parse(raw); } catch (e) { return; }
    if (!m || m.t !== 'p') return;
    ws.last = (m.d && Object.keys(m.d).length) ? m.d : null;
    for (const o of room) if (o !== ws) send(o, ws.last ? { t: 'p', id: ws.pid, d: ws.last } : { t: 'x', id: ws.pid });
  });
  ws.on('close', () => {
    room.delete(ws); if (!room.size) rooms.delete(name);
    for (const o of room) send(o, { t: 'x', id: ws.pid });
  });
  ws.on('error', () => {});
});

// drop dead connections, and keep the connection active
setInterval(() => {
  for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; try { ws.ping(); } catch (e) {} }
}, 20000);

const PORT = process.env.PORT || 8080;
server.listen(PORT, () => console.log('Word Fighters server listening on', PORT));
