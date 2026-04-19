/**
 * WebSocket awareness — track connected participants per document,
 * broadcast cursor positions, join/leave events.
 *
 * Uses Socket.IO namespaced under `/wiki`.
 */

import type { Server as HttpServer } from 'node:http';
import { Server, type Socket } from 'socket.io';
import { redisClient } from '../database.js';

async function getRedis() {
  return redisClient();
}

export interface CursorState {
  participantId: string;
  participantName: string;
  /** ProseMirror selection anchor. */
  anchor: number;
  head: number;
  color: string;
}

interface AwarenessRecord {
  participantId: string;
  participantName: string;
  socketId: string;
  color: string;
  connectedAt: number;
}

// In-memory awareness map: documentId -> socketId -> record
const awarenessMap = new Map<string, Map<string, AwarenessRecord>>();

const PALETTE = [
  '#f87171', '#fb923c', '#facc15', '#4ade80',
  '#22d3ee', '#818cf8', '#e879f9', '#f472b6',
];

function assignColor(idx: number): string {
  return PALETTE[idx % PALETTE.length];
}

/**
 * Initialise the Socket.IO server and attach to the existing HTTP server.
 */
export function initAwareness(httpServer: HttpServer): Server {
  const io = new Server(httpServer, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST'],
    },
    path: '/ws',
  });

  const wikiNs = io.of('/wiki');

  wikiNs.on('connection', (sock: Socket) => {
    let activeDocId: string | null = null;

    // ---- Join a document room ----
    sock.on('join', async (payload: { documentId: string; userId: string; userName: string }) => {
      const { documentId, userId, userName } = payload;
      activeDocId = documentId;

      await sock.join(documentId);

      // Track awareness
      if (!awarenessMap.has(documentId)) {
        awarenessMap.set(documentId, new Map());
      }
      const room = awarenessMap.get(documentId)!;

      const record: AwarenessRecord = {
        participantId: userId,
        participantName: userName,
        socketId: sock.id,
        color: assignColor(room.size),
        connectedAt: Date.now(),
      };
      room.set(sock.id, record);

      // Notify others
      sock.to(documentId).emit('user:joined', {
        userId,
        userName,
        color: record.color,
      });

      // Send current awareness list to the new participant
      const participants = Array.from(room.values()).map((rec) => ({
        userId: rec.participantId,
        userName: rec.participantName,
        color: rec.color,
      }));
      sock.emit('presence:sync', { users: participants });

      // Persist to Redis for cross-instance awareness (best-effort)
      try {
        const redis = await getRedis();
        await redis.hSet(`wiki:presence:${documentId}`, sock.id, JSON.stringify(record));
        await redis.expire(`wiki:presence:${documentId}`, 3600);
      } catch {
        // Redis unavailable — graceful degradation
      }
    });

    // ---- Cursor movement ----
    sock.on('cursor:update', (payload: { documentId: string; anchor: number; head: number }) => {
      const { documentId, anchor, head } = payload;
      const room = awarenessMap.get(documentId);
      const record = room?.get(sock.id);
      if (!record) return;

      const state: CursorState = {
        participantId: record.participantId,
        participantName: record.participantName,
        anchor,
        head,
        color: record.color,
      };

      sock.to(documentId).emit('cursor:moved', state);
    });

    // ---- Document content change (for awareness, not CRDT) ----
    sock.on('doc:change', (payload: { documentId: string; patch: unknown }) => {
      sock.to(payload.documentId).emit('doc:change', payload.patch);
    });

    // ---- Leave / disconnect ----
    sock.on('leave', (payload: { documentId: string }) => {
      detachFromRoom(sock, payload.documentId);
    });

    sock.on('disconnect', () => {
      if (activeDocId) {
        detachFromRoom(sock, activeDocId);
      }
    });
  });

  return io;
}

function detachFromRoom(sock: Socket, documentId: string): void {
  const room = awarenessMap.get(documentId);
  if (!room) return;

  const record = room.get(sock.id);
  room.delete(sock.id);

  if (room.size === 0) {
    awarenessMap.delete(documentId);
  }

  if (record) {
    sock.to(documentId).emit('user:left', {
      userId: record.participantId,
      userName: record.participantName,
    });

    // Clean up Redis (best-effort)
    getRedis()
      .then((redis) => redis.hDel(`wiki:presence:${documentId}`, sock.id))
      .catch(() => {});
  }

  sock.leave(documentId);
}

/**
 * Get the current online participants for a document (from in-memory map).
 */
export function getDocumentAwareness(documentId: string): Array<{
  userId: string;
  userName: string;
  color: string;
}> {
  const room = awarenessMap.get(documentId);
  if (!room) return [];

  return Array.from(room.values()).map((rec) => ({
    userId: rec.participantId,
    userName: rec.participantName,
    color: rec.color,
  }));
}
