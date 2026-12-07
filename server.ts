import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import crypto from 'node:crypto';
import { WebSocketServer, WebSocket } from 'ws';
import type { RemotePlayerState, ShopSaveState, StaffRoleLabel } from './src/game/types';

interface RoomMember {
  id: string;
  ws: WebSocket;
  player: RemotePlayerState;
}

interface RoomRecord {
  code: string;
  ownerId: string;
  members: Map<string, RoomMember>;
  latestState: ShopSaveState | null;
  createdAtMs: number;
}

const VALID_ROLES: StaffRoleLabel[] = ['No Role', 'Cashier', 'Stocker', 'Manager'];
const PLAYER_COLORS = ['#0ea5e9', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#ef4444'];

function sanitizeName(raw: unknown, fallback = 'Staff'): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim().replace(/[<>]/g, '');
  return (trimmed || fallback).slice(0, 24);
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'MKT-';
  for (let i = 0; i < 4; i++) {
    out += chars[crypto.randomInt(0, chars.length)];
  }
  return out;
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  const rooms = new Map<string, RoomRecord>();

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, roomsActive: rooms.size });
  });

  app.get('/api/rooms', (_req, res) => {
    const list = Array.from(rooms.values()).map((r) => ({
      code: r.code,
      playerCount: r.members.size,
      shopName: r.latestState?.shopName ?? 'Supermarket',
      level: r.latestState?.level ?? 1,
    }));
    res.json({ rooms: list });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  function broadcastToRoom(room: RoomRecord, payload: unknown, excludeId?: string): void {
    const msg = JSON.stringify(payload);
    for (const [id, member] of room.members.entries()) {
      if (excludeId && id === excludeId) continue;
      if (member.ws.readyState === WebSocket.OPEN) {
        member.ws.send(msg);
      }
    }
  }

  function broadcastRoster(room: RoomRecord): void {
    const players = Array.from(room.members.values()).map((m) => m.player);
    broadcastToRoom(room, { type: 'room:roster', roomCode: room.code, ownerId: room.ownerId, players });
  }

  wss.on('connection', (ws) => {
    const clientId = crypto.randomUUID().slice(0, 8);
    let currentRoomCode: string | null = null;

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw));
      } catch {
        return;
      }

      const type = String(msg.type || '');

      if (type === 'room:create') {
        if (currentRoomCode) {
          const prev = rooms.get(currentRoomCode);
          prev?.members.delete(clientId);
        }
        const code = generateRoomCode();
        const playerName = sanitizeName(msg.playerName, 'Owner');
        const initialState = (msg.state as ShopSaveState | undefined) ?? null;

        const member: RoomMember = {
          id: clientId,
          ws,
          player: {
            id: clientId,
            name: playerName,
            isOwner: true,
            roleLabel: 'No Role',
            x: 0.4,
            y: 0,
            z: 2.3,
            yaw: 0,
            heldProductId: null,
            color: PLAYER_COLORS[0],
          },
        };
        const room: RoomRecord = {
          code,
          ownerId: clientId,
          members: new Map([[clientId, member]]),
          latestState: initialState,
          createdAtMs: Date.now(),
        };
        rooms.set(code, room);
        currentRoomCode = code;

        ws.send(
          JSON.stringify({
            type: 'room:joined',
            roomCode: code,
            playerId: clientId,
            isHost: true,
            players: [member.player],
            state: initialState,
          }),
        );
        return;
      }

      if (type === 'room:join') {
        const requestedCode = String(msg.roomCode || '').trim().toUpperCase();
        if (!/^[A-Z0-9-]{4,12}$/.test(requestedCode)) {
          ws.send(JSON.stringify({ type: 'room:error', error: 'Invalid room code format.' }));
          return;
        }
        const room = rooms.get(requestedCode);
        if (!room) {
          ws.send(JSON.stringify({ type: 'room:error', error: `Room ${requestedCode} not found or host offline.` }));
          return;
        }
        if (room.members.size >= 8) {
          ws.send(JSON.stringify({ type: 'room:error', error: 'Room is full (max 8 staff).' }));
          return;
        }

        const playerName = sanitizeName(msg.playerName, `Staff-${room.members.size + 1}`);
        const color = PLAYER_COLORS[room.members.size % PLAYER_COLORS.length];
        const member: RoomMember = {
          id: clientId,
          ws,
          player: {
            id: clientId,
            name: playerName,
            isOwner: false,
            roleLabel: 'No Role',
            x: 0.2,
            y: 0,
            z: 2.8,
            yaw: 0,
            heldProductId: null,
            color,
          },
        };
        room.members.set(clientId, member);
        currentRoomCode = requestedCode;

        const players = Array.from(room.members.values()).map((m) => m.player);
        ws.send(
          JSON.stringify({
            type: 'room:joined',
            roomCode: room.code,
            playerId: clientId,
            isHost: false,
            players,
            state: room.latestState,
          }),
        );
        broadcastRoster(room);
        return;
      }

      if (!currentRoomCode) return;
      const room = rooms.get(currentRoomCode);
      if (!room) return;

      if (type === 'player:transform') {
        const member = room.members.get(clientId);
        if (!member) return;
        member.player.x = Number(msg.x) || 0;
        member.player.y = Number(msg.y) || 0;
        member.player.z = Number(msg.z) || 0;
        member.player.yaw = Number(msg.yaw) || 0;
        member.player.heldProductId = typeof msg.heldProductId === 'string' ? msg.heldProductId : null;
        broadcastToRoom(
          room,
          { type: 'player:moved', player: member.player },
          clientId,
        );
      } else if (type === 'host:state_sync') {
        // Strictly host/owner authoritative state broadcast
        if (clientId !== room.ownerId) return;
        if (msg.state && typeof msg.state === 'object') {
          room.latestState = msg.state as ShopSaveState;
          broadcastToRoom(room, { type: 'room:state_sync', state: room.latestState }, clientId);
        }
      } else if (type === 'client:action') {
        // Forward cooperative staff actions to the host for authoritative validation
        const owner = room.members.get(room.ownerId);
        if (owner && owner.ws.readyState === WebSocket.OPEN) {
          owner.ws.send(
            JSON.stringify({
              type: 'host:client_action',
              fromPlayerId: clientId,
              action: msg.action,
            }),
          );
        }
      } else if (type === 'owner:set_role') {
        if (clientId !== room.ownerId) return;
        const targetId = String(msg.targetPlayerId || '');
        const role = String(msg.roleLabel || 'No Role') as StaffRoleLabel;
        if (!VALID_ROLES.includes(role)) return;
        const target = room.members.get(targetId);
        if (target) {
          target.player.roleLabel = role;
          broadcastRoster(room);
        }
      } else if (type === 'owner:kick') {
        if (clientId !== room.ownerId) return;
        const targetId = String(msg.targetPlayerId || '');
        if (targetId === room.ownerId) return;
        const target = room.members.get(targetId);
        if (target) {
          target.ws.send(JSON.stringify({ type: 'room:kicked', reason: 'Removed by room owner.' }));
          room.members.delete(targetId);
          target.ws.close();
          broadcastRoster(room);
        }
      }
    });

    ws.on('close', () => {
      if (!currentRoomCode) return;
      const room = rooms.get(currentRoomCode);
      if (!room) return;
      room.members.delete(clientId);

      if (clientId === room.ownerId) {
        // Host closed: room shuts down cleanly after host owns save
        broadcastToRoom(room, {
          type: 'room:closed',
          reason: 'Host disconnected. The room has closed safely.',
        });
        rooms.delete(currentRoomCode);
      } else {
        broadcastRoster(room);
      }
    });
  });

  const rootDir = import.meta.dirname ?? process.cwd();
  const distDir = path.resolve(rootDir, 'dist');
  const distIndexPath = path.join(distDir, 'index.html');
  const isProduction =
    process.env.NODE_ENV === 'production' ||
    (process.env.NODE_ENV !== 'development' && fs.existsSync(distIndexPath));

  if (isProduction) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      if (fs.existsSync(distIndexPath)) {
        res.sendFile(distIndexPath);
      } else {
        res.status(503).send('Build output not found. Run npm run build.');
      }
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const port = Number(process.env.PORT || 3000);
  server.listen(port, '0.0.0.0', () => {
    console.log(`BazaarCraft 3D server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start BazaarCraft 3D server:', err);
  process.exit(1);
});
