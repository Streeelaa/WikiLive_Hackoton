import { WebSocketServer, WebSocket } from 'ws';
import http from 'http';
import * as Y from 'yjs';
import * as fs from 'fs';
import * as path from 'path';

/* ── Constants ── */

const LISTEN_PORT = parseInt(process.env.PORT || '4001', 10);
const STORAGE_DIR = process.env.DATA_DIR || path.resolve('data');
const GC_INTERVAL = 5 * 60_000;
const GC_TTL = 30 * 60_000;
const FLUSH_DELAY = 2_000;

/* ── Storage directory ── */

if (!fs.existsSync(STORAGE_DIR)) {
  fs.mkdirSync(STORAGE_DIR, { recursive: true });
}

/* ── Wire-protocol constants ── */

const MSG_SYNC = 0;
const MSG_AWARENESS = 1;

const STEP_VECTOR = 0;
const STEP_DIFF = 1;
const STEP_PATCH = 2;

/* ── Varint encoding helpers ── */

function encodeVarUint(n: number): Uint8Array {
  const out: number[] = [];
  while (n > 0x7f) {
    out.push(0x80 | (n & 0x7f));
    n >>>= 7;
  }
  out.push(n & 0x7f);
  return new Uint8Array(out);
}

function decodeVarUint(buf: Uint8Array, pos: number): [number, number] {
  let val = 0;
  let shift = 0;
  let cursor = pos;
  while (cursor < buf.length) {
    const b = buf[cursor];
    val |= (b & 0x7f) << shift;
    cursor++;
    if ((b & 0x80) === 0) break;
    shift += 7;
  }
  return [val, cursor];
}

function encodeByteBlock(data: Uint8Array): Uint8Array {
  const header = encodeVarUint(data.length);
  const merged = new Uint8Array(header.length + data.length);
  merged.set(header, 0);
  merged.set(data, header.length);
  return merged;
}

function decodeByteBlock(buf: Uint8Array, pos: number): [Uint8Array, number] {
  const [len, after] = decodeVarUint(buf, pos);
  return [buf.slice(after, after + len), after + len];
}

/* ── Sync helpers ── */

function buildVectorMsg(doc: Y.Doc): Uint8Array {
  const sv = Y.encodeStateVector(doc);
  const a = encodeVarUint(MSG_SYNC);
  const b = encodeVarUint(STEP_VECTOR);
  const c = encodeByteBlock(sv);
  const msg = new Uint8Array(a.length + b.length + c.length);
  let p = 0;
  msg.set(a, p); p += a.length;
  msg.set(b, p); p += b.length;
  msg.set(c, p);
  return msg;
}

function buildDiffMsg(doc: Y.Doc, sv: Uint8Array): Uint8Array {
  const delta = Y.encodeStateAsUpdate(doc, sv);
  const a = encodeVarUint(MSG_SYNC);
  const b = encodeVarUint(STEP_DIFF);
  const c = encodeByteBlock(delta);
  const msg = new Uint8Array(a.length + b.length + c.length);
  let p = 0;
  msg.set(a, p); p += a.length;
  msg.set(b, p); p += b.length;
  msg.set(c, p);
  return msg;
}

function buildPatchMsg(delta: Uint8Array): Uint8Array {
  const a = encodeVarUint(MSG_SYNC);
  const b = encodeVarUint(STEP_PATCH);
  const c = encodeByteBlock(delta);
  const msg = new Uint8Array(a.length + b.length + c.length);
  let p = 0;
  msg.set(a, p); p += a.length;
  msg.set(b, p); p += b.length;
  msg.set(c, p);
  return msg;
}

/* ── Awareness helpers ── */

function packAwareness(
  registry: Map<number, Uint8Array>,
  ids: number[],
): Uint8Array {
  const fragments: Uint8Array[] = [];
  let totalLen = 0;

  for (const cid of ids) {
    const cidBytes = encodeVarUint(cid);
    const state = registry.get(cid);
    const clockBytes = encodeVarUint(state ? 1 : 0);
    const payload = encodeByteBlock(state || new Uint8Array(0));
    const chunk = new Uint8Array(cidBytes.length + clockBytes.length + payload.length);
    let p = 0;
    chunk.set(cidBytes, p); p += cidBytes.length;
    chunk.set(clockBytes, p); p += clockBytes.length;
    chunk.set(payload, p);
    fragments.push(chunk);
    totalLen += chunk.length;
  }

  const countBytes = encodeVarUint(ids.length);
  const out = new Uint8Array(countBytes.length + totalLen);
  let p = 0;
  out.set(countBytes, p); p += countBytes.length;
  for (const f of fragments) { out.set(f, p); p += f.length; }
  return out;
}

/* ── Channel management ── */

interface Channel {
  doc: Y.Doc;
  peers: Map<WebSocket, Set<number>>;
  awarenessRegistry: Map<number, Uint8Array>;
  touchedAt: number;
  pendingFlush: ReturnType<typeof setTimeout> | null;
}

const channels = new Map<string, Channel>();

function storagePath(channelName: string): string {
  const safe = channelName.replace(/[^a-zA-Z0-9_-]/g, '_');
  return path.join(STORAGE_DIR, `${safe}.yjs`);
}

function restoreDoc(channelName: string): Y.Doc {
  const doc = new Y.Doc();
  const fp = storagePath(channelName);
  if (fs.existsSync(fp)) {
    try {
      const raw = fs.readFileSync(fp);
      Y.applyUpdate(doc, new Uint8Array(raw));
      console.log(`[channel] restored: ${channelName}`);
    } catch (err) {
      console.error(`[channel] restore failed ${channelName}:`, err);
    }
  }
  return doc;
}

function persistDoc(ch: Channel, name: string): void {
  const fp = storagePath(name);
  try {
    const snapshot = Y.encodeStateAsUpdate(ch.doc);
    fs.writeFileSync(fp, Buffer.from(snapshot));
  } catch (err) {
    console.error(`[channel] persist failed ${name}:`, err);
  }
}

function queueFlush(ch: Channel, name: string): void {
  if (ch.pendingFlush) clearTimeout(ch.pendingFlush);
  ch.pendingFlush = setTimeout(() => {
    persistDoc(ch, name);
    ch.pendingFlush = null;
  }, FLUSH_DELAY);
}

function acquireChannel(name: string): Channel {
  let ch = channels.get(name);
  if (ch) { ch.touchedAt = Date.now(); return ch; }

  const doc = restoreDoc(name);
  ch = {
    doc,
    peers: new Map(),
    awarenessRegistry: new Map(),
    touchedAt: Date.now(),
    pendingFlush: null,
  };
  channels.set(name, ch);
  console.log(`[channel] opened: ${name}`);
  return ch;
}

function broadcast(ch: Channel, msg: Uint8Array, skip?: WebSocket): void {
  for (const [peer] of ch.peers) {
    if (peer !== skip && peer.readyState === WebSocket.OPEN) {
      try { peer.send(msg); } catch { /* noop */ }
    }
  }
}

function detachPeer(ch: Channel, name: string, peer: WebSocket): void {
  const ids = ch.peers.get(peer);
  ch.peers.delete(peer);

  if (ids && ids.size > 0) {
    for (const cid of ids) ch.awarenessRegistry.delete(cid);
    try {
      const payload = packAwareness(ch.awarenessRegistry, Array.from(ids));
      const t = encodeVarUint(MSG_AWARENESS);
      const e = encodeByteBlock(payload);
      const full = new Uint8Array(t.length + e.length);
      full.set(t, 0);
      full.set(e, t.length);
      broadcast(ch, full);
    } catch { /* noop */ }
  }

  queueFlush(ch, name);
  console.log(`[channel] peer left ${name}. active: ${ch.peers.size}`);
}

/* ── Garbage collection ── */

function gc(): void {
  const now = Date.now();
  for (const [name, ch] of channels) {
    if (ch.peers.size === 0 && now - ch.touchedAt > GC_TTL) {
      if (ch.pendingFlush) clearTimeout(ch.pendingFlush);
      persistDoc(ch, name);
      ch.doc.destroy();
      channels.delete(name);
      console.log(`[channel] gc: ${name}`);
    }
  }
}

setInterval(gc, GC_INTERVAL);

/* ── Message dispatch ── */

function onSyncMsg(ch: Channel, name: string, peer: WebSocket, buf: Uint8Array, off: number): void {
  const [step, next] = decodeVarUint(buf, off);
  switch (step) {
    case STEP_VECTOR: {
      const [sv] = decodeByteBlock(buf, next);
      const resp = buildDiffMsg(ch.doc, sv);
      if (peer.readyState === WebSocket.OPEN) peer.send(resp);
      break;
    }
    case STEP_DIFF:
    case STEP_PATCH: {
      const [delta] = decodeByteBlock(buf, next);
      try {
        Y.applyUpdate(ch.doc, delta);
        broadcast(ch, buildPatchMsg(delta), peer);
        ch.touchedAt = Date.now();
        queueFlush(ch, name);
      } catch (err) {
        console.error(`[sync] apply failed in ${name}:`, err);
      }
      break;
    }
  }
}

function onAwarenessMsg(ch: Channel, _name: string, peer: WebSocket, buf: Uint8Array, _off: number): void {
  const raw = buf;
  try {
    let cursor = 0;
    const [count, afterCount] = decodeVarUint(raw, cursor);
    cursor = afterCount;
    const ids = ch.peers.get(peer) || new Set<number>();
    for (let i = 0; i < count; i++) {
      const [cid, afterCid] = decodeVarUint(raw, cursor);
      cursor = afterCid;
      const [_clock, afterClock] = decodeVarUint(raw, cursor);
      cursor = afterClock;
      const [stateData, afterState] = decodeByteBlock(raw, cursor);
      cursor = afterState;
      ids.add(cid);
      if (stateData.length > 0) ch.awarenessRegistry.set(cid, stateData);
      else ch.awarenessRegistry.delete(cid);
    }
    ch.peers.set(peer, ids);
  } catch { /* noop */ }

  const t = encodeVarUint(MSG_AWARENESS);
  const e = encodeByteBlock(raw);
  const full = new Uint8Array(t.length + e.length);
  full.set(t, 0);
  full.set(e, t.length);
  broadcast(ch, full, peer);
  ch.touchedAt = Date.now();
}

function dispatch(ch: Channel, name: string, peer: WebSocket, data: Buffer | ArrayBuffer | Buffer[]): void {
  let buf: Uint8Array;
  if (data instanceof ArrayBuffer) buf = new Uint8Array(data);
  else if (Buffer.isBuffer(data)) buf = new Uint8Array(data);
  else if (Array.isArray(data)) buf = new Uint8Array(Buffer.concat(data));
  else return;
  if (buf.length === 0) return;

  const [msgType, off] = decodeVarUint(buf, 0);
  switch (msgType) {
    case MSG_SYNC:
      onSyncMsg(ch, name, peer, buf, off);
      break;
    case MSG_AWARENESS: {
      const [payload, _] = decodeByteBlock(buf, off);
      onAwarenessMsg(ch, name, peer, payload, 0);
      break;
    }
    default:
      console.warn(`[dispatch] unknown msg type: ${msgType}`);
  }
}

/* ── HTTP + WS server ── */

const httpServer = http.createServer((_req, res) => {
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({
    status: 'ok',
    channels: channels.size,
    peers: Array.from(channels.values()).reduce((s, c) => s + c.peers.size, 0),
  }));
});

const wsServer = new WebSocketServer({ server: httpServer });

wsServer.on('connection', (peer: WebSocket, req) => {
  const url = req.url || '/';
  const channelName = decodeURIComponent(url.slice(1)) || 'default';
  console.log(`[ws] connected to channel: ${channelName}`);

  const ch = acquireChannel(channelName);
  ch.peers.set(peer, new Set());

  const vectorMsg = buildVectorMsg(ch.doc);
  if (peer.readyState === WebSocket.OPEN) peer.send(vectorMsg);

  if (ch.awarenessRegistry.size > 0) {
    try {
      const allIds = Array.from(ch.awarenessRegistry.keys());
      const payload = packAwareness(ch.awarenessRegistry, allIds);
      const t = encodeVarUint(MSG_AWARENESS);
      const e = encodeByteBlock(payload);
      const full = new Uint8Array(t.length + e.length);
      full.set(t, 0);
      full.set(e, t.length);
      if (peer.readyState === WebSocket.OPEN) peer.send(full);
    } catch { /* noop */ }
  }

  peer.on('message', (data: Buffer | ArrayBuffer | Buffer[]) => {
    dispatch(ch, channelName, peer, data);
  });

  peer.on('close', () => detachPeer(ch, channelName, peer));
  peer.on('error', (err) => {
    console.error(`[ws] error in ${channelName}:`, err);
    detachPeer(ch, channelName, peer);
  });
});

/* ── Graceful shutdown ── */

function teardown(): void {
  console.log('[server] shutting down...');
  for (const [name, ch] of channels) {
    if (ch.pendingFlush) clearTimeout(ch.pendingFlush);
    persistDoc(ch, name);
    ch.doc.destroy();
  }
  wsServer.close(() => {
    httpServer.close(() => {
      console.log('[server] shutdown complete.');
      process.exit(0);
    });
  });
  setTimeout(() => { console.error('[server] forced exit.'); process.exit(1); }, 5000);
}

process.on('SIGTERM', teardown);
process.on('SIGINT', teardown);

/* ── Start ── */

httpServer.listen(LISTEN_PORT, () => {
  console.log(`[server] yjs sync server on port ${LISTEN_PORT}`);
  console.log(`[server] storage: ${STORAGE_DIR}`);
});
