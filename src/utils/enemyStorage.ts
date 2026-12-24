import type { CustomEnemy, MapId } from '../types/game';

const DB_NAME = 'friends_exe_db';
const DB_VERSION = 1;
const STORE_ENEMIES = 'enemies';
const LS_BEST_PREFIX = 'friends_exe_best_';
const LS_BEST_ESC_PREFIX = 'friends_exe_best_esc_';
const LS_UNLOCKED_KEY = 'friends_exe_unlocked_levels';
const LS_CLEARED_KEY = 'friends_exe_cleared_levels';
const LS_SETTINGS_KEY = 'friends_exe_settings';
const LS_DELETED_IDS_KEY = 'friends_exe_deleted_entity_ids';

function createPresetPortrait(variant: 'smiler' | 'watcher' | 'bruiser'): string {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  if (variant === 'smiler') {
    const glow = ctx.createRadialGradient(256, 256, 60, 256, 256, 225);
    glow.addColorStop(0, 'rgba(235, 226, 212, 1)');
    glow.addColorStop(0.7, 'rgba(182, 174, 165, 0.96)');
    glow.addColorStop(1, 'rgba(20, 12, 14, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.ellipse(256, 256, 178, 216, 0, 0, Math.PI * 2);
    ctx.fill();

    for (const ex of [186, 326]) {
      const ey = ex === 186 ? 202 : 210;
      ctx.fillStyle = '#090708';
      ctx.beginPath();
      ctx.ellipse(ex, ey, 44, 56, ex === 186 ? -0.18 : 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffefe0';
      ctx.beginPath();
      ctx.arc(ex + (ex === 186 ? 6 : -6), ey + 4, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d92632';
      ctx.beginPath();
      ctx.arc(ex + (ex === 186 ? 6 : -6), ey + 4, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = 'rgba(28,18,18,0.75)';
    ctx.beginPath();
    ctx.moveTo(256, 232);
    ctx.lineTo(234, 294);
    ctx.lineTo(278, 294);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#090607';
    ctx.beginPath();
    ctx.moveTo(118, 306);
    ctx.quadraticCurveTo(256, 470, 394, 298);
    ctx.quadraticCurveTo(256, 366, 118, 306);
    ctx.fill();

    ctx.fillStyle = '#eae4d8';
    for (let i = 0; i < 11; i++) {
      const t = i / 10;
      const x = 148 + t * 216;
      const arcY = 330 + Math.sin(t * Math.PI) * 34;
      ctx.fillRect(x - 7, arcY - 2, 13, 28 + (i % 3) * 6);
    }
  } else if (variant === 'watcher') {
    ctx.fillStyle = '#121518';
    ctx.beginPath();
    ctx.ellipse(256, 260, 174, 212, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(130, 185, 195, 0.45)';
    ctx.lineWidth = 6;
    ctx.stroke();

    for (const ex of [184, 328]) {
      ctx.fillStyle = '#f2ede4';
      ctx.beginPath();
      ctx.ellipse(ex, 224, 58, 66, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#6b1218';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.fillStyle = '#2d4b52';
      ctx.beginPath();
      ctx.arc(ex, 226, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#050505';
      ctx.beginPath();
      ctx.arc(ex, 226, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex - 7, 216, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#050505';
    ctx.beginPath();
    ctx.ellipse(256, 366, 44, 72, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(200,195,188,0.4)';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.fillStyle = 'rgba(217,38,50,0.22)';
    ctx.fillRect(92, 192, 328, 12);
    ctx.fillStyle = 'rgba(140,220,235,0.22)';
    ctx.fillRect(102, 248, 308, 8);
  } else {
    ctx.fillStyle = '#993e2d';
    ctx.beginPath();
    ctx.roundRect(98, 72, 316, 368, 130);
    ctx.fill();
    ctx.fillStyle = 'rgba(24,8,6,0.55)';
    ctx.fillRect(110, 122, 292, 82);
    ctx.fillStyle = '#ffdf85';
    ctx.beginPath();
    ctx.moveTo(140, 192);
    ctx.lineTo(234, 226);
    ctx.lineTo(150, 248);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(372, 192);
    ctx.lineTo(278, 226);
    ctx.lineTo(362, 248);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#090302';
    ctx.beginPath();
    ctx.arc(192, 226, 12, 0, Math.PI * 2);
    ctx.arc(320, 226, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#180504';
    ctx.beginPath();
    ctx.roundRect(156, 306, 200, 88, 22);
    ctx.fill();
    ctx.fillStyle = '#f2e8c9';
    for (let i = 0; i < 6; i++) {
      ctx.fillRect(168 + i * 31, 314, 24, 30);
      ctx.fillRect(168 + i * 31, 356, 24, 28);
    }
  }

  return c.toDataURL('image/png');
}

export function buildPresetEnemies(): CustomEnemy[] {
  const now = Date.now();
  return [
    {
      id: 'preset-smiler',
      name: 'Hallway Smiler',
      imageDataUrl: createPresetPortrait('smiler'),
      cropFocusX: 0.5,
      cropFocusY: 0.5,
      cropZoom: 1,
      speedMultiplier: 1.0,
      archetype: 'chaser',
      enabled: true,
      isPreset: true,
      accentColor: '#d92632',
      soundPitch: 0.9,
      soundClips: [],
      soundNames: [],
      soundIntervalSec: 4.5,
      createdAt: now - 3000,
      updatedAt: now - 3000,
    },
    {
      id: 'preset-watcher',
      name: 'Night Watcher',
      imageDataUrl: createPresetPortrait('watcher'),
      cropFocusX: 0.5,
      cropFocusY: 0.5,
      cropZoom: 1,
      speedMultiplier: 1.05,
      archetype: 'stalker',
      enabled: true,
      isPreset: true,
      accentColor: '#5fa4ad',
      soundPitch: 1.28,
      soundClips: [],
      soundNames: [],
      soundIntervalSec: 5.0,
      createdAt: now - 2000,
      updatedAt: now - 2000,
    },
    {
      id: 'preset-bruiser',
      name: 'Red Alert',
      imageDataUrl: createPresetPortrait('bruiser'),
      cropFocusX: 0.5,
      cropFocusY: 0.5,
      cropZoom: 1,
      speedMultiplier: 0.96,
      archetype: 'flanker',
      enabled: true,
      isPreset: true,
      accentColor: '#d48236',
      soundPitch: 0.72,
      soundClips: [],
      soundNames: [],
      soundIntervalSec: 4.0,
      createdAt: now - 1000,
      updatedAt: now - 1000,
    },
  ];
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_ENEMIES)) {
        db.createObjectStore(STORE_ENEMIES, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB unavailable'));
  });
}

export async function loadEnemiesFromDb(): Promise<CustomEnemy[]> {
  try {
    const db = await openDatabase();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_ENEMIES, 'readonly');
      const store = tx.objectStore(STORE_ENEMIES);
      const req = store.getAll();
      req.onsuccess = () => {
        const list = (req.result as CustomEnemy[]) ?? [];
        db.close();
        if (list.length === 0) {
          resolve(buildPresetEnemies());
        } else {
          list.sort((a, b) => a.createdAt - b.createdAt);
          resolve(list);
        }
      };
      req.onerror = () => {
        db.close();
        reject(req.error);
      };
    });
  } catch {
    return buildPresetEnemies();
  }
}

export async function saveEnemyToDb(enemy: CustomEnemy): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_ENEMIES, 'readwrite');
    tx.objectStore(STORE_ENEMIES).put(enemy);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export async function loadEnemiesRawFromDb(): Promise<CustomEnemy[]> {
  try {
    const db = await openDatabase();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_ENEMIES, 'readonly');
      const store = tx.objectStore(STORE_ENEMIES);
      const req = store.getAll();
      req.onsuccess = () => {
        const raw = Array.isArray(req.result) ? req.result : [];
        db.close();
        const list = raw
          .filter((item): item is CustomEnemy => Boolean(item && typeof item === 'object' && typeof item.id === 'string'))
          .map((item) => ({
            ...item,
            name: typeof item.name === 'string' && item.name.trim() ? item.name : 'Entity',
            imageDataUrl: typeof item.imageDataUrl === 'string' ? item.imageDataUrl : '',
            soundClips: Array.isArray(item.soundClips) ? item.soundClips : [],
            soundNames: Array.isArray(item.soundNames) ? item.soundNames : [],
            createdAt: typeof item.createdAt === 'number' && Number.isFinite(item.createdAt) ? item.createdAt : 0,
            updatedAt: typeof item.updatedAt === 'number' && Number.isFinite(item.updatedAt) ? item.updatedAt : 0,
          }));
        list.sort((a, b) => a.createdAt - b.createdAt);
        resolve(list);
      };
      req.onerror = () => {
        db.close();
        reject(req.error);
      };
    });
  } catch {
    return [];
  }
}

export async function replaceAllEnemiesInDb(enemies: CustomEnemy[]): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_ENEMIES, 'readwrite');
      const store = tx.objectStore(STORE_ENEMIES);
      store.clear();
      for (const e of enemies) {
        store.put(e);
      }
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    });
  } catch {
    // ignore IndexedDB failures safely
  }
}

export async function deleteEnemyFromDb(id: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_ENEMIES, 'readwrite');
    tx.objectStore(STORE_ENEMIES).delete(id);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export function loadDeletedEntityIds(): Set<string> {
  try {
    const raw = localStorage.getItem(LS_DELETED_IDS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

export function markEntityDeletedLocally(id: string): void {
  try {
    const set = loadDeletedEntityIds();
    set.add(id);
    localStorage.setItem(LS_DELETED_IDS_KEY, JSON.stringify(Array.from(set)));
  } catch {
    // ignore
  }
}

export function unmarkEntityDeletedLocally(id: string): void {
  try {
    const set = loadDeletedEntityIds();
    if (set.delete(id)) {
      localStorage.setItem(LS_DELETED_IDS_KEY, JSON.stringify(Array.from(set)));
    }
  } catch {
    // ignore
  }
}

/**
 * Merges local IndexedDB cards with permanently stored server cards (.data/entities.json).
 * Never drops local custom cards across game updates; returns cards that need pushing to server.
 */
export function mergeEntityRosters(
  localList: CustomEnemy[],
  serverList: CustomEnemy[],
  deletedIds: Set<string>,
): { merged: CustomEnemy[]; toPushToServer: CustomEnemy[] } {
  const map = new Map<string, CustomEnemy>();
  const serverIds = new Set<string>();

  for (const se of serverList) {
    if (deletedIds.has(se.id)) continue;
    serverIds.add(se.id);
    map.set(se.id, se);
  }

  const toPushToServer: CustomEnemy[] = [];
  for (const le of localList) {
    if (deletedIds.has(le.id)) continue;
    const existing = map.get(le.id);
    if (!existing) {
      map.set(le.id, le);
      if (!le.isPreset) {
        toPushToServer.push(le);
      }
    } else if ((le.updatedAt || 0) > (existing.updatedAt || 0)) {
      map.set(le.id, le);
      toPushToServer.push(le);
    }
  }

  const merged = Array.from(map.values()).sort((a, b) => a.createdAt - b.createdAt);
  return { merged, toPushToServer };
}

export async function fetchServerEntities(): Promise<CustomEnemy[]> {
  try {
    const res = await fetch('/api/entities', { cache: 'no-store' });
    if (!res.ok) return [];
    const data = (await res.json()) as { entities?: CustomEnemy[] };
    return Array.isArray(data.entities) ? data.entities : [];
  } catch {
    return [];
  }
}

export async function saveServerEntity(enemy: CustomEnemy): Promise<CustomEnemy[] | null> {
  try {
    const res = await fetch('/api/entities', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ entity: enemy }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { entities?: CustomEnemy[] };
    return Array.isArray(data.entities) ? data.entities : null;
  } catch {
    return null;
  }
}

export async function deleteServerEntity(id: string): Promise<CustomEnemy[] | null> {
  try {
    const res = await fetch(`/api/entities/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { entities?: CustomEnemy[] };
    return Array.isArray(data.entities) ? data.entities : null;
  } catch {
    return null;
  }
}

export function getBestSurvivalTime(mapId: string): number {
  try {
    const raw = localStorage.getItem(`${LS_BEST_PREFIX}${mapId}`);
    const val = raw ? parseFloat(raw) : 0;
    return Number.isFinite(val) ? val : 0;
  } catch {
    return 0;
  }
}

export interface GameBackupPayload {
  format: 'friends-exe-backup';
  version: 1;
  exportedAt: string;
  enemies: CustomEnemy[];
  settings?: Record<string, unknown>;
  clearedLevels?: MapId[];
  bestSurvival?: Record<string, number>;
  bestEscape?: Record<string, number>;
}

export function buildBackupPayload(
  enemies: CustomEnemy[],
  settings?: Record<string, unknown>,
  clearedLevels?: MapId[],
): GameBackupPayload {
  const bestSurvival: Record<string, number> = {};
  const bestEscape: Record<string, number> = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k) continue;
      if (k.startsWith(LS_BEST_PREFIX)) {
        const val = parseFloat(localStorage.getItem(k) || '0');
        if (Number.isFinite(val) && val > 0) bestSurvival[k.slice(LS_BEST_PREFIX.length)] = val;
      } else if (k.startsWith(LS_BEST_ESC_PREFIX)) {
        const val = parseFloat(localStorage.getItem(k) || '0');
        if (Number.isFinite(val) && val > 0) bestEscape[k.slice(LS_BEST_ESC_PREFIX.length)] = val;
      }
    }
  } catch {
    // ignore storage access issues
  }

  return {
    format: 'friends-exe-backup',
    version: 1,
    exportedAt: new Date().toISOString(),
    enemies,
    ...(settings ? { settings } : {}),
    ...(clearedLevels ? { clearedLevels } : {}),
    bestSurvival,
    bestEscape,
  };
}

export function downloadBackupFile(payload: GameBackupPayload): string {
  const dateStr = new Date().toISOString().slice(0, 10);
  const filename = `friends-exe-backup-${dateStr}.json`;
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return filename;
}

export function parseAndValidateBackupJson(rawText: string): {
  enemies: CustomEnemy[];
  settings?: Record<string, unknown>;
  clearedLevels?: MapId[];
  bestSurvival: Record<string, number>;
  bestEscape: Record<string, number>;
  totalClips: number;
} {
  const parsed = JSON.parse(rawText) as Record<string, unknown>;
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Backup file must be a JSON object.');
  }

  const rawList = Array.isArray(parsed.enemies)
    ? parsed.enemies
    : Array.isArray(parsed)
      ? (parsed as unknown[])
      : null;
  if (!rawList) {
    throw new Error('Backup file does not contain a valid monsters list.');
  }

  const enemies: CustomEnemy[] = [];
  let totalClips = 0;

  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const id = String(r.id || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
    const name = String(r.name || '').trim().slice(0, 40);
    const imageDataUrl = typeof r.imageDataUrl === 'string' ? r.imageDataUrl : '';
    if (!id || !name || !/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(imageDataUrl)) {
      continue;
    }

    const orig =
      typeof r.originalImageDataUrl === 'string' &&
      /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(r.originalImageDataUrl)
        ? r.originalImageDataUrl
        : undefined;

    const rawClips = Array.isArray(r.soundClips) ? r.soundClips.slice(0, 10) : [];
    const soundClips = [];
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
    totalClips += soundClips.length;

    const archetype =
      r.archetype === 'stalker' || r.archetype === 'flanker' ? r.archetype : 'chaser';
    const now = Date.now();
    enemies.push({
      id,
      name,
      imageDataUrl,
      ...(orig ? { originalImageDataUrl: orig } : {}),
      cropFocusX: Number.isFinite(Number(r.cropFocusX)) ? Math.max(0, Math.min(1, Number(r.cropFocusX))) : 0.5,
      cropFocusY: Number.isFinite(Number(r.cropFocusY)) ? Math.max(0, Math.min(1, Number(r.cropFocusY))) : 0.5,
      cropZoom: Number.isFinite(Number(r.cropZoom)) ? Math.max(0.5, Math.min(4, Number(r.cropZoom))) : 1,
      speedMultiplier: Number.isFinite(Number(r.speedMultiplier)) ? Math.max(0.4, Math.min(2, Number(r.speedMultiplier))) : 1,
      archetype,
      enabled: typeof r.enabled === 'boolean' ? r.enabled : true,
      isPreset: Boolean(r.isPreset),
      accentColor:
        typeof r.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(r.accentColor)
          ? r.accentColor
          : '#d92632',
      soundPitch: Number.isFinite(Number(r.soundPitch)) ? Math.max(0.5, Math.min(1.8, Number(r.soundPitch))) : 1,
      soundClips,
      soundNames: soundClips.map((c) => c.name),
      soundIntervalSec: Number.isFinite(Number(r.soundIntervalSec))
        ? Math.max(1.5, Math.min(12, Number(r.soundIntervalSec)))
        : 4.5,
      createdAt: Number.isFinite(Number(r.createdAt)) ? Number(r.createdAt) : now,
      updatedAt: Number.isFinite(Number(r.updatedAt)) ? Number(r.updatedAt) : now,
    });
  }

  const bestSurvival: Record<string, number> = {};
  if (parsed.bestSurvival && typeof parsed.bestSurvival === 'object') {
    for (const [k, v] of Object.entries(parsed.bestSurvival as Record<string, unknown>)) {
      const n = Number(v);
      if (Number.isFinite(n) && n > 0) bestSurvival[k] = n;
    }
  }
  const bestEscape: Record<string, number> = {};
  if (parsed.bestEscape && typeof parsed.bestEscape === 'object') {
    for (const [k, v] of Object.entries(parsed.bestEscape as Record<string, unknown>)) {
      const n = Number(v);
      if (Number.isFinite(n) && n > 0) bestEscape[k] = n;
    }
  }

  return {
    enemies,
    settings: parsed.settings && typeof parsed.settings === 'object' ? (parsed.settings as Record<string, unknown>) : undefined,
    clearedLevels: Array.isArray(parsed.clearedLevels) ? (parsed.clearedLevels as MapId[]) : undefined,
    bestSurvival,
    bestEscape,
    totalClips,
  };
}

export function setBestSurvivalTime(mapId: string, seconds: number): void {
  try {
    localStorage.setItem(`${LS_BEST_PREFIX}${mapId}`, seconds.toFixed(2));
  } catch {
    // ignore
  }
}

export function getBestEscapeTime(mapId: string): number {
  try {
    const raw = localStorage.getItem(`${LS_BEST_ESC_PREFIX}${mapId}`);
    const val = raw ? parseFloat(raw) : 0;
    return Number.isFinite(val) ? val : 0;
  } catch {
    return 0;
  }
}

export function setBestEscapeTime(mapId: string, seconds: number): void {
  try {
    localStorage.setItem(`${LS_BEST_ESC_PREFIX}${mapId}`, seconds.toFixed(2));
  } catch {
    // ignore
  }
}

export function loadUnlockedLevels(): MapId[] {
  try {
    const raw = localStorage.getItem(LS_UNLOCKED_KEY);
    if (!raw) return ['backrooms'];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? (parsed as MapId[]) : ['backrooms'];
  } catch {
    return ['backrooms'];
  }
}

export function saveUnlockedLevels(levels: MapId[]): void {
  try {
    localStorage.setItem(LS_UNLOCKED_KEY, JSON.stringify(levels));
  } catch {
    // ignore
  }
}

export function loadClearedLevels(): MapId[] {
  try {
    const raw = localStorage.getItem(LS_CLEARED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as MapId[]) : [];
  } catch {
    return [];
  }
}

export function saveClearedLevels(levels: MapId[]): void {
  try {
    localStorage.setItem(LS_CLEARED_KEY, JSON.stringify(levels));
  } catch {
    // ignore
  }
}

const VALID_DIFFICULTIES = new Set(['easy', 'normal', 'hard', 'nightmare', 'blackout']);
const VALID_GRAPHICS = new Set(['low', 'medium', 'high']);
const VALID_BASS = new Set(['off', 'boost', 'heavy']);

export function loadSavedSettings<T>(fallback: T): T {
  try {
    const raw = localStorage.getItem(LS_SETTINGS_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return fallback;
    const src = parsed as Record<string, unknown>;
    const fb = fallback as unknown as Record<string, unknown>;
    const merged: Record<string, unknown> = { ...fb, ...src };

    if (!VALID_DIFFICULTIES.has(String(merged.difficulty))) {
      merged.difficulty = fb.difficulty;
    }
    if (!VALID_GRAPHICS.has(String(merged.graphicsQuality))) {
      merged.graphicsQuality = fb.graphicsQuality;
    }
    if (!VALID_BASS.has(String(merged.bassBoost))) {
      merged.bassBoost = fb.bassBoost ?? 'off';
    }
    const clampNum = (key: string, min: number, max: number) => {
      const v = merged[key];
      if (typeof v !== 'number' || !Number.isFinite(v)) {
        merged[key] = fb[key];
      } else {
        merged[key] = Math.max(min, Math.min(max, v));
      }
    };
    clampNum('mouseSensitivity', 0.3, 2.5);
    clampNum('fov', 65, 100);
    clampNum('masterVolume', 0, 1);
    clampNum('glitchIntensity', 0, 1);

    for (const bk of [
      'muted',
      'invertY',
      'headBob',
      'enemyBobbing',
      'showFps',
      'shooterEnabled',
      'micDetectionEnabled',
      'blindHearingMode',
      'darkerAtmosphere',
    ]) {
      if (typeof merged[bk] !== 'boolean' && bk in fb) {
        merged[bk] = fb[bk];
      }
    }
    return merged as unknown as T;
  } catch {
    return fallback;
  }
}

export function saveSettings<T>(settings: T): void {
  try {
    localStorage.setItem(LS_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore
  }
}
