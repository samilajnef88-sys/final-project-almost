import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const PLAYER_COLORS = ['#6aa3d5', '#d4a348', '#5fa4ad', '#b876a8', '#7fb069', '#d96b43'];
const DATA_DIR = path.resolve(__dirname, '.data');
const FRIENDS_FILE = path.join(DATA_DIR, 'friends.json');
const ENTITIES_FILE = path.join(DATA_DIR, 'entities.json');

interface AppearanceData {
  suitColor: string;
  visorColor: string;
  style: string;
  accessory: string;
}

const DEFAULT_APPEARANCE: AppearanceData = {
  suitColor: '#3b6ea5',
  visorColor: '#ffe8a8',
  style: 'survivor',
  accessory: 'backpack',
};

interface KnownPlayerRecord {
  playerId: string;
  name: string;
  friendCode: string;
  appearance: AppearanceData;
}

interface StoredRequest {
  id: string;
  fromId: string;
  toId: string;
  createdAt: number;
}

interface PersistedFriendsData {
  players: Record<string, KnownPlayerRecord>;
  friendships: Array<[string, string]>;
  requests: StoredRequest[];
}

function loadFriendsData(): PersistedFriendsData {
  try {
    if (fs.existsSync(FRIENDS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(FRIENDS_FILE, 'utf8')) as Partial<PersistedFriendsData>;
      return {
        players: parsed.players && typeof parsed.players === 'object' ? parsed.players : {},
        friendships: Array.isArray(parsed.friendships) ? parsed.friendships : [],
        requests: Array.isArray(parsed.requests) ? parsed.requests : [],
      };
    }
  } catch {
    // ignore corrupt file
  }
  return { players: {}, friendships: [], requests: [] };
}

function saveFriendsData(data: PersistedFriendsData): void {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(FRIENDS_FILE, JSON.stringify(data, null, 2), 'utf8');
  } catch {
    // ignore write failures in read-only environments
  }
}

const friendsStore = loadFriendsData();

interface StoredSoundClip {
  id: string;
  name: string;
  dataUrl: string;
  mimeType: string;
}

interface StoredEntity {
  id: string;
  name: string;
  imageDataUrl: string;
  originalImageDataUrl?: string;
  cropFocusX: number;
  cropFocusY: number;
  cropZoom: number;
  speedMultiplier: number;
  archetype: 'chaser' | 'stalker' | 'flanker';
  enabled: boolean;
  isPreset?: boolean;
  accentColor: string;
  soundPitch: number;
  soundClips: StoredSoundClip[];
  soundNames: string[];
  soundIntervalSec: number;
  createdAt: number;
  updatedAt: number;
}

function loadEntitiesData(): StoredEntity[] {
  try {
    if (fs.existsSync(ENTITIES_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(ENTITIES_FILE, 'utf8'));
      if (Array.isArray(parsed)) return parsed as StoredEntity[];
      if (parsed && Array.isArray(parsed.entities)) return parsed.entities as StoredEntity[];
    }
  } catch {
    // ignore corrupt entities file
  }
  return [];
}

function saveEntitiesData(entities: StoredEntity[]): void {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmpFile = `${ENTITIES_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify({ version: 1, entities }, null, 2), 'utf8');
    fs.renameSync(tmpFile, ENTITIES_FILE);
  } catch {
    // ignore write failures in read-only environments
  }
}

let entitiesStore: StoredEntity[] = loadEntitiesData();

function clampNum(val: unknown, fallback: number, min: number, max: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function sanitizeEntity(raw: unknown): StoredEntity | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const id = String(r.id || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
  const name = String(r.name || '').trim().slice(0, 40);
  const imageDataUrl = typeof r.imageDataUrl === 'string' ? r.imageDataUrl : '';
  if (!id || !name || !/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(imageDataUrl)) {
    return null;
  }

  const orig =
    typeof r.originalImageDataUrl === 'string' &&
    /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(r.originalImageDataUrl)
      ? r.originalImageDataUrl
      : undefined;

  const archetype =
    r.archetype === 'stalker' || r.archetype === 'flanker' ? r.archetype : 'chaser';

  const accentColor =
    typeof r.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(r.accentColor)
      ? r.accentColor
      : '#d92632';

  const rawClips = Array.isArray(r.soundClips) ? r.soundClips.slice(0, 10) : [];
  const soundClips: StoredSoundClip[] = [];
  for (const c of rawClips) {
    if (!c || typeof c !== 'object') continue;
    const cr = c as Record<string, unknown>;
    const cid = String(cr.id || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
    const cname = String(cr.name || 'clip').trim().slice(0, 80);
    const cdata = typeof cr.dataUrl === 'string' ? cr.dataUrl : '';
    const cmime = String(cr.mimeType || 'audio/mpeg').trim().slice(0, 40);
    if (!cid || !/^data:(audio|video\/webm)/i.test(cdata)) continue;
    soundClips.push({ id: cid, name: cname, dataUrl: cdata, mimeType: cmime });
  }

  const now = Date.now();
  return {
    id,
    name,
    imageDataUrl,
    ...(orig ? { originalImageDataUrl: orig } : {}),
    cropFocusX: clampNum(r.cropFocusX, 0.5, 0, 1),
    cropFocusY: clampNum(r.cropFocusY, 0.5, 0, 1),
    cropZoom: clampNum(r.cropZoom, 1, 0.5, 4),
    speedMultiplier: clampNum(r.speedMultiplier, 1, 0.4, 2.0),
    archetype,
    enabled: typeof r.enabled === 'boolean' ? r.enabled : true,
    isPreset: Boolean(r.isPreset),
    accentColor,
    soundPitch: clampNum(r.soundPitch, 1, 0.5, 1.8),
    soundClips,
    soundNames: soundClips.map((c) => c.name),
    soundIntervalSec: clampNum(r.soundIntervalSec, 4.5, 1.5, 12),
    createdAt: Number.isFinite(Number(r.createdAt)) ? Number(r.createdAt) : now,
    updatedAt: Number.isFinite(Number(r.updatedAt)) ? Number(r.updatedAt) : now,
  };
}

function broadcastAllEntities(): void {
  const payload = JSON.stringify({ type: 'entities:updated', entities: entitiesStore });
  for (const s of onlineSessions.values()) {
    if (s.ws.readyState === WebSocket.OPEN) {
      s.ws.send(payload);
    }
  }
}

function sanitizeAppearance(raw: unknown): AppearanceData {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_APPEARANCE };
  const r = raw as Record<string, unknown>;
  const style = ['survivor', 'hoodie', 'hazmat', 'scout'].includes(String(r.style))
    ? String(r.style)
    : 'survivor';
  const accessory = ['none', 'headset', 'backpack', 'halo'].includes(String(r.accessory))
    ? String(r.accessory)
    : 'backpack';
  return {
    suitColor: typeof r.suitColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(r.suitColor)
      ? r.suitColor
      : DEFAULT_APPEARANCE.suitColor,
    visorColor: typeof r.visorColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(r.visorColor)
      ? r.visorColor
      : DEFAULT_APPEARANCE.visorColor,
    style,
    accessory,
  };
}

function normalizeFriendCode(name: string, rawCode?: unknown): string {
  const s = typeof rawCode === 'string' ? rawCode.trim().toUpperCase().slice(0, 12) : '';
  if (/^[A-Z0-9]{2,6}-\d{4}$/.test(s)) return s;
  const prefix = name.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4) || 'PLAY';
  return `${prefix}-${Math.floor(1000 + Math.random() * 9000)}`;
}

interface OnlineSession {
  clientId: string;
  playerId: string | null;
  ws: WebSocket;
  currentRoomCode: string | null;
}

const onlineSessions = new Map<string, OnlineSession>();

interface PlayerRecord {
  id: string;
  playerId: string;
  name: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  alive: boolean;
  color: string;
  appearance: AppearanceData;
  ws: WebSocket;
}

interface RoomRecord {
  roomCode: string;
  hostId: string;
  mapId: string;
  difficulty: string;
  status: 'lobby' | 'playing';
  players: Map<string, PlayerRecord>;
  enemies: Array<{ id: string; name: string; archetype: string; accentColor: string }>;
}

const rooms = new Map<string, RoomRecord>();
let nextClientNum = 1;

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 5; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return rooms.has(code) ? generateRoomCode() : code;
}

function serializeRoom(room: RoomRecord) {
  return {
    roomCode: room.roomCode,
    hostId: room.hostId,
    mapId: room.mapId,
    difficulty: room.difficulty,
    status: room.status,
    enemies: room.enemies,
    players: Array.from(room.players.values()).map((p) => ({
      id: p.id,
      playerId: p.playerId,
      name: p.name,
      x: p.x,
      y: p.y,
      z: p.z,
      yaw: p.yaw,
      alive: p.alive,
      color: p.color,
      appearance: p.appearance,
    })),
  };
}

function broadcast(room: RoomRecord, payload: unknown, excludeId?: string) {
  const data = JSON.stringify(payload);
  for (const player of room.players.values()) {
    if (player.id === excludeId) continue;
    if (player.ws.readyState === WebSocket.OPEN) {
      player.ws.send(data);
    }
  }
}

function findOnlineByPlayerId(playerId: string): OnlineSession[] {
  const list: OnlineSession[] = [];
  for (const s of onlineSessions.values()) {
    if (s.playerId === playerId && s.ws.readyState === WebSocket.OPEN) {
      list.push(s);
    }
  }
  return list;
}

function areFriends(a: string, b: string): boolean {
  return friendsStore.friendships.some(
    ([x, y]) => (x === a && y === b) || (x === b && y === a),
  );
}

function getFriendsForPlayer(playerId: string) {
  const onlineMap = new Map<string, string | null>();
  for (const s of onlineSessions.values()) {
    if (s.playerId && s.ws.readyState === WebSocket.OPEN) {
      onlineMap.set(s.playerId, s.currentRoomCode);
    }
  }

  const friendIds = new Set<string>();
  for (const [a, b] of friendsStore.friendships) {
    if (a === playerId) friendIds.add(b);
    if (b === playerId) friendIds.add(a);
  }

  const friends = Array.from(friendIds)
    .map((fid) => {
      const rec = friendsStore.players[fid];
      if (!rec) return null;
      return {
        playerId: rec.playerId,
        name: rec.name,
        friendCode: rec.friendCode,
        appearance: rec.appearance,
        online: onlineMap.has(fid),
        inRoomCode: onlineMap.get(fid) ?? null,
      };
    })
    .filter(Boolean);

  const incomingRequests = friendsStore.requests
    .filter((r) => r.toId === playerId)
    .map((r) => {
      const from = friendsStore.players[r.fromId];
      const to = friendsStore.players[r.toId];
      if (!from || !to) return null;
      return {
        id: r.id,
        fromId: from.playerId,
        fromName: from.name,
        fromCode: from.friendCode,
        fromAppearance: from.appearance,
        toId: to.playerId,
        toName: to.name,
        toCode: to.friendCode,
        createdAt: r.createdAt,
      };
    })
    .filter(Boolean);

  const outgoingRequests = friendsStore.requests
    .filter((r) => r.fromId === playerId)
    .map((r) => {
      const from = friendsStore.players[r.fromId];
      const to = friendsStore.players[r.toId];
      if (!from || !to) return null;
      return {
        id: r.id,
        fromId: from.playerId,
        fromName: from.name,
        fromCode: from.friendCode,
        fromAppearance: from.appearance,
        toId: to.playerId,
        toName: to.name,
        toCode: to.friendCode,
        createdAt: r.createdAt,
      };
    })
    .filter(Boolean);

  const onlinePlayers = Array.from(onlineMap.entries())
    .filter(([pid]) => pid !== playerId && Boolean(friendsStore.players[pid]))
    .map(([pid, roomCode]) => {
      const rec = friendsStore.players[pid];
      return {
        playerId: rec.playerId,
        name: rec.name,
        friendCode: rec.friendCode,
        appearance: rec.appearance,
        online: true,
        inRoomCode: roomCode,
      };
    });

  return { friends, incomingRequests, outgoingRequests, onlinePlayers };
}

function sendFriendsState(session: OnlineSession) {
  if (!session.playerId || session.ws.readyState !== WebSocket.OPEN) return;
  const state = getFriendsForPlayer(session.playerId);
  session.ws.send(JSON.stringify({ type: 'friends:state', ...state }));
}

function broadcastAllFriendsStates() {
  for (const s of onlineSessions.values()) {
    if (s.playerId && s.ws.readyState === WebSocket.OPEN) {
      sendFriendsState(s);
    }
  }
}

function registerOrUpdatePlayer(
  session: OnlineSession,
  rawPlayerId: unknown,
  rawName: unknown,
  rawCode: unknown,
  rawAppearance: unknown,
) {
  const playerId = String(rawPlayerId || '').trim().slice(0, 64) || session.clientId;
  const name = String(rawName || 'Survivor').trim().slice(0, 20) || 'Survivor';
  const friendCode = normalizeFriendCode(name, rawCode);
  const appearance = sanitizeAppearance(rawAppearance);

  session.playerId = playerId;
  friendsStore.players[playerId] = {
    playerId,
    name,
    friendCode,
    appearance,
  };
  saveFriendsData(friendsStore);

  // Sync updated name/appearance into active room if currently inside one
  if (session.currentRoomCode) {
    const room = rooms.get(session.currentRoomCode);
    const pr = room?.players.get(session.clientId);
    if (room && pr) {
      pr.name = name;
      pr.appearance = appearance;
      pr.color = appearance.suitColor;
      broadcast(room, { type: 'room:state', room: serializeRoom(room) });
    }
  }
  broadcastAllFriendsStates();
}

function removeFromCurrentRoom(session: OnlineSession) {
  const code = session.currentRoomCode;
  if (!code) return;
  session.currentRoomCode = null;
  const room = rooms.get(code);
  if (!room) return;
  room.players.delete(session.clientId);
  if (room.players.size === 0) {
    rooms.delete(code);
    return;
  }
  if (room.hostId === session.clientId) {
    const first = room.players.values().next().value;
    if (first) room.hostId = first.id;
  }
  broadcast(room, { type: 'player:left', playerId: session.clientId });
  broadcast(room, { type: 'room:state', room: serializeRoom(room) });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '35mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      activeRooms: rooms.size,
      onlineCount: onlineSessions.size,
      savedEntities: entitiesStore.length,
    });
  });

  app.get('/api/entities', (_req, res) => {
    res.json({ entities: entitiesStore });
  });

  app.post('/api/entities', (req, res) => {
    const entity = sanitizeEntity(req.body?.entity ?? req.body);
    if (!entity) {
      res.status(400).json({ error: 'Invalid entity payload.' });
      return;
    }
    const idx = entitiesStore.findIndex((e) => e.id === entity.id);
    if (idx >= 0) {
      // Preserve newer updatedAt if client sent an older copy during merge
      if (entity.updatedAt >= entitiesStore[idx].updatedAt) {
        entitiesStore[idx] = entity;
      }
    } else {
      entitiesStore.push(entity);
    }
    entitiesStore.sort((a, b) => a.createdAt - b.createdAt);
    saveEntitiesData(entitiesStore);
    broadcastAllEntities();
    res.json({ ok: true, entity, entities: entitiesStore });
  });

  app.delete('/api/entities/:id', (req, res) => {
    const cleanId = String(req.params.id || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
    if (!cleanId) {
      res.status(400).json({ error: 'Invalid entity id.' });
      return;
    }
    const before = entitiesStore.length;
    entitiesStore = entitiesStore.filter((e) => e.id !== cleanId);
    if (entitiesStore.length !== before) {
      saveEntitiesData(entitiesStore);
      broadcastAllEntities();
    }
    res.json({ ok: true, entities: entitiesStore });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const clientId = `p-${nextClientNum++}`;
    const session: OnlineSession = {
      clientId,
      playerId: null,
      ws,
      currentRoomCode: null,
    };
    onlineSessions.set(clientId, session);
    if (entitiesStore.length > 0 && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'entities:updated', entities: entitiesStore }));
    }

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw)) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = String(msg.type || '');
      const sendSelf = (payload: unknown) => {
        if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(payload));
      };

      if (type === 'player:hello') {
        registerOrUpdatePlayer(session, msg.playerId, msg.playerName, msg.friendCode, msg.appearance);
        return;
      }

      if (type === 'friend:request') {
        if (!session.playerId) return;
        const query = String(msg.targetQuery || '').trim().toUpperCase();
        if (!query) {
          sendSelf({ type: 'room:error', message: 'Enter a friend code or name.' });
          return;
        }
        const target = Object.values(friendsStore.players).find(
          (p) =>
            p.playerId !== session.playerId &&
            (p.friendCode.toUpperCase() === query || p.name.toUpperCase() === query),
        );
        if (!target) {
          sendSelf({ type: 'room:error', message: `No player found matching "${msg.targetQuery}".` });
          return;
        }
        if (areFriends(session.playerId, target.playerId)) {
          sendSelf({ type: 'room:error', message: `You are already friends with ${target.name}.` });
          return;
        }
        const exists = friendsStore.requests.some(
          (r) =>
            (r.fromId === session.playerId && r.toId === target.playerId) ||
            (r.fromId === target.playerId && r.toId === session.playerId),
        );
        if (exists) {
          sendSelf({ type: 'room:error', message: 'A friend request is already pending.' });
          return;
        }
        friendsStore.requests.push({
          id: `fr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          fromId: session.playerId,
          toId: target.playerId,
          createdAt: Date.now(),
        });
        saveFriendsData(friendsStore);
        broadcastAllFriendsStates();
        return;
      }

      if (type === 'friend:respond') {
        if (!session.playerId) return;
        const requestId = String(msg.requestId || '');
        const accept = Boolean(msg.accept);
        const idx = friendsStore.requests.findIndex((r) => r.id === requestId);
        if (idx === -1) return;
        const req = friendsStore.requests[idx];
        if (req.toId !== session.playerId && req.fromId !== session.playerId) return;
        friendsStore.requests.splice(idx, 1);
        if (accept && req.toId === session.playerId && !areFriends(req.fromId, req.toId)) {
          friendsStore.friendships.push([req.fromId, req.toId]);
        }
        saveFriendsData(friendsStore);
        broadcastAllFriendsStates();
        return;
      }

      if (type === 'friend:remove') {
        if (!session.playerId) return;
        const targetId = String(msg.targetPlayerId || '');
        friendsStore.friendships = friendsStore.friendships.filter(
          ([a, b]) => !((a === session.playerId && b === targetId) || (a === targetId && b === session.playerId)),
        );
        saveFriendsData(friendsStore);
        broadcastAllFriendsStates();
        return;
      }

      if (type === 'friend:invite') {
        if (!session.playerId || !session.currentRoomCode) return;
        const room = rooms.get(session.currentRoomCode);
        const sender = friendsStore.players[session.playerId];
        const targetId = String(msg.targetPlayerId || '');
        if (!room || !sender || !targetId) return;
        const targets = findOnlineByPlayerId(targetId);
        const notice = {
          id: `inv-${Date.now().toString(36)}`,
          fromName: sender.name,
          roomCode: room.roomCode,
          mapId: room.mapId,
        };
        for (const t of targets) {
          t.ws.send(JSON.stringify({ type: 'friend:invite', invite: notice }));
        }
        return;
      }

      if (type === 'room:create') {
        if (msg.playerId || msg.playerName) {
          registerOrUpdatePlayer(
            session,
            msg.playerId ?? session.playerId,
            msg.playerName,
            msg.friendCode,
            msg.appearance,
          );
        }
        removeFromCurrentRoom(session);
        const roomCode = generateRoomCode();
        const playerName = String(msg.playerName || 'Survivor').trim().slice(0, 20) || 'Survivor';
        const appearance = sanitizeAppearance(msg.appearance);
        const room: RoomRecord = {
          roomCode,
          hostId: clientId,
          mapId: String(msg.mapId || 'backrooms'),
          difficulty: String(msg.difficulty || 'normal'),
          status: 'lobby',
          enemies: Array.isArray(msg.enemies) ? msg.enemies.slice(0, 200) : [],
          players: new Map(),
        };
        room.players.set(clientId, {
          id: clientId,
          playerId: session.playerId || clientId,
          name: playerName,
          x: 0,
          y: 0,
          z: 0,
          yaw: 0,
          alive: true,
          color: appearance.suitColor || PLAYER_COLORS[0],
          appearance,
          ws,
        });
        rooms.set(roomCode, room);
        session.currentRoomCode = roomCode;
        sendSelf({ type: 'room:created', clientId, room: serializeRoom(room) });
        broadcastAllFriendsStates();
      } else if (type === 'room:join') {
        const code = String(msg.roomCode || '').trim().toUpperCase();
        const room = rooms.get(code);
        if (!room) {
          sendSelf({ type: 'room:error', message: `Room "${code}" not found.` });
          return;
        }
        if (room.players.size >= 8) {
          sendSelf({ type: 'room:error', message: 'Room is full (max 8 survivors).' });
          return;
        }
        if (msg.playerId || msg.playerName) {
          registerOrUpdatePlayer(
            session,
            msg.playerId ?? session.playerId,
            msg.playerName,
            msg.friendCode,
            msg.appearance,
          );
        }
        removeFromCurrentRoom(session);
        const playerName = String(msg.playerName || 'Survivor').trim().slice(0, 20) || 'Survivor';
        const appearance = sanitizeAppearance(msg.appearance);
        const fallbackColor = PLAYER_COLORS[room.players.size % PLAYER_COLORS.length];
        room.players.set(clientId, {
          id: clientId,
          playerId: session.playerId || clientId,
          name: playerName,
          x: 0,
          y: 0,
          z: 0,
          yaw: 0,
          alive: true,
          color: appearance.suitColor || fallbackColor,
          appearance,
          ws,
        });
        session.currentRoomCode = code;
        sendSelf({ type: 'room:joined', clientId, room: serializeRoom(room) });
        broadcast(room, { type: 'room:state', room: serializeRoom(room) }, clientId);
        broadcastAllFriendsStates();
      } else if (type === 'room:update' && session.currentRoomCode) {
        const room = rooms.get(session.currentRoomCode);
        if (!room || room.hostId !== clientId) return;
        if (typeof msg.mapId === 'string') room.mapId = msg.mapId;
        if (typeof msg.difficulty === 'string') room.difficulty = msg.difficulty;
        broadcast(room, { type: 'room:state', room: serializeRoom(room) });
      } else if (type === 'game:start' && session.currentRoomCode) {
        const room = rooms.get(session.currentRoomCode);
        if (!room || room.hostId !== clientId) return;
        room.status = 'playing';
        for (const p of room.players.values()) p.alive = true;
        broadcast(room, { type: 'game:started', room: serializeRoom(room) });
      } else if (type === 'player:move' && session.currentRoomCode) {
        const room = rooms.get(session.currentRoomCode);
        const player = room?.players.get(clientId);
        if (!room || !player) return;
        if (typeof msg.x === 'number') player.x = msg.x;
        if (typeof msg.y === 'number') player.y = msg.y;
        if (typeof msg.z === 'number') player.z = msg.z;
        if (typeof msg.yaw === 'number') player.yaw = msg.yaw;
        if (typeof msg.alive === 'boolean') player.alive = msg.alive;
        broadcast(
          room,
          {
            type: 'player:moved',
            playerId: clientId,
            x: player.x,
            y: player.y,
            z: player.z,
            yaw: player.yaw,
            alive: player.alive,
          },
          clientId,
        );
      } else if (type === 'player:caught' && session.currentRoomCode) {
        const room = rooms.get(session.currentRoomCode);
        const player = room?.players.get(clientId);
        if (!room || !player) return;
        player.alive = false;
        broadcast(
          room,
          { type: 'player:caught', playerId: clientId, killerName: String(msg.killerName || 'Entity') },
          clientId,
        );
      } else if (type === 'room:leave') {
        removeFromCurrentRoom(session);
        broadcastAllFriendsStates();
      }
    });

    ws.on('close', () => {
      removeFromCurrentRoom(session);
      onlineSessions.delete(clientId);
      broadcastAllFriendsStates();
    });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`FRIENDS.EXE server listening on http://localhost:${PORT}`);
  });
}

void startServer();
