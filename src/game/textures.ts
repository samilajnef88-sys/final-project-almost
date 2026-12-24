import * as THREE from 'three';
import type { GraphicsQuality, MapId } from '../types/game';

export interface MapMaterialSet {
  floor: THREE.MeshStandardMaterial;
  wall: THREE.MeshStandardMaterial;
  ceiling: THREE.MeshStandardMaterial;
  trim: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
  propPrimary: THREE.MeshStandardMaterial;
  propSecondary: THREE.MeshStandardMaterial;
  hazard: THREE.MeshStandardMaterial;
  emissiveTube: THREE.MeshStandardMaterial;
  emissiveExit: THREE.MeshStandardMaterial;
  contactShadow: THREE.MeshBasicMaterial;
  disposables: Array<THREE.Texture | THREE.Material>;
}

function makeSeededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function configureTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeatX: number,
  repeatY: number,
  maxAniso: number,
  quality: GraphicsQuality = 'medium',
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = quality === 'low' ? 1 : quality === 'high' ? Math.min(8, maxAniso) : Math.min(4, maxAniso);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

function createRoughnessCanvas(
  size: number,
  seed: number,
  baseVal: number,
  variance: number,
  wetPatches = false,
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rand = makeSeededRand(seed);
  const b = Math.floor(Math.max(20, Math.min(245, baseVal * 255)));
  ctx.fillStyle = `rgb(${b},${b},${b})`;
  ctx.fillRect(0, 0, size, size);

  const patchCount = wetPatches ? 26 : 18;
  for (let i = 0; i < patchCount; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = size * (0.04 + rand() * 0.14);
    const delta = wetPatches && i % 3 === 0 ? -variance * 0.95 : (rand() - 0.5) * variance;
    const v = Math.floor(Math.max(18, Math.min(248, (baseVal + delta) * 255)));
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${v},${v},${v},0.65)`);
    g.addColorStop(1, `rgba(${v},${v},${v},0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const grain = Math.min(1800, Math.floor(size * 2.2));
  for (let i = 0; i < grain; i++) {
    const v = Math.floor(Math.max(18, Math.min(250, (baseVal + (rand() - 0.5) * variance * 0.5) * 255)));
    ctx.fillStyle = `rgba(${v},${v},${v},0.22)`;
    ctx.fillRect(rand() * size, rand() * size, 2, 2);
  }
  return c;
}

/**
 * Generates high-detail walnut/mahogany flush wood door textures matching the Backrooms reference door.
 */
export function createEscapeDoorWoodMaps(
  maxAniso: number,
  quality: GraphicsQuality,
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture | null; roughnessMap: THREE.CanvasTexture | null } {
  const w = quality === 'low' ? 128 : quality === 'high' ? 512 : 256;
  const h = w * 2;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const rand = makeSeededRand(9091);

  // Rich warm dark walnut-mahogany base
  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, '#3a1b0d');
  grad.addColorStop(0.28, '#5a2c15');
  grad.addColorStop(0.62, '#643218');
  grad.addColorStop(1, '#36190c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Organic vertical wood grain fibers
  const streaks = quality === 'low' ? 90 : quality === 'high' ? 420 : 220;
  for (let i = 0; i < streaks; i++) {
    const x = rand() * w;
    const thick = 0.8 + rand() * (w / 90);
    const dark = rand() > 0.42;
    ctx.strokeStyle = dark ? `rgba(28,11,4,${0.12 + rand() * 0.24})` : `rgba(128,72,38,${0.08 + rand() * 0.16})`;
    ctx.lineWidth = thick;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    const sway = (rand() - 0.5) * (w * 0.08);
    ctx.bezierCurveTo(x + sway, h * 0.33, x - sway * 0.7, h * 0.66, x + (rand() - 0.5) * 6, h);
    ctx.stroke();
  }

  // Subtle dark smudges / age patina around handle height & lower kick area
  const kick = ctx.createLinearGradient(0, h * 0.78, 0, h);
  kick.addColorStop(0, 'rgba(18,8,2,0)');
  kick.addColorStop(1, 'rgba(14,6,2,0.52)');
  ctx.fillStyle = kick;
  ctx.fillRect(0, h * 0.78, w, h * 0.22);

  const edgeAo = ctx.createRadialGradient(w * 0.48, h * 0.45, w * 0.18, w * 0.5, h * 0.5, h * 0.58);
  edgeAo.addColorStop(0, 'rgba(0,0,0,0)');
  edgeAo.addColorStop(1, 'rgba(12,5,2,0.42)');
  ctx.fillStyle = edgeAo;
  ctx.fillRect(0, 0, w, h);

  // Hand-wear sheen patch near right lever handle
  const wear = ctx.createRadialGradient(w * 0.82, h * 0.52, w * 0.02, w * 0.82, h * 0.52, w * 0.22);
  wear.addColorStop(0, 'rgba(155,95,52,0.2)');
  wear.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = wear;
  ctx.fillRect(0, 0, w, h);

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = quality === 'low' ? 1 : quality === 'high' ? Math.min(8, maxAniso) : Math.min(4, maxAniso);
  map.needsUpdate = true;

  let bumpMap: THREE.CanvasTexture | null = null;
  let roughnessMap: THREE.CanvasTexture | null = null;
  if (quality !== 'low') {
    const bc = document.createElement('canvas');
    bc.width = w;
    bc.height = h;
    const bctx = bc.getContext('2d')!;
    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 180; i++) {
      const x = rand() * w;
      const v = rand() > 0.5 ? 168 : 88;
      bctx.fillStyle = `rgba(${v},${v},${v},0.22)`;
      bctx.fillRect(x, 0, 1 + rand() * 2, h);
    }
    bumpMap = new THREE.CanvasTexture(bc);
    bumpMap.anisotropy = Math.min(4, maxAniso);
    bumpMap.needsUpdate = true;
  }
  if (quality === 'high') {
    roughnessMap = new THREE.CanvasTexture(createRoughnessCanvas(256, 303, 0.62, 0.22, false));
    roughnessMap.anisotropy = Math.min(4, maxAniso);
    roughnessMap.needsUpdate = true;
  }
  return { map, bumpMap, roughnessMap };
}

/**
 * Generates crisp diagnostic CRT screen readout texture for puzzle terminals.
 */
export function createTerminalScreenTexture(solved: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 192;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = solved ? '#041a10' : '#180d03';
  ctx.fillRect(0, 0, c.width, c.height);

  // Subtle scanlines
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  for (let y = 0; y < c.height; y += 4) {
    ctx.fillRect(0, y, c.width, 1.5);
  }

  const fg = solved ? '#34d399' : '#fb923c';
  ctx.strokeStyle = fg;
  ctx.lineWidth = 3;
  ctx.strokeRect(10, 10, c.width - 20, c.height - 20);

  ctx.fillStyle = fg;
  ctx.font = 'bold 20px monospace';
  ctx.fillText(solved ? 'ACCESS GRANTED' : 'SEC-LOCK ACTIVE', 26, 48);

  ctx.font = '13px monospace';
  ctx.fillText(solved ? 'DOOR RELAY: ONLINE' : 'OVERRIDE REQUIRED', 26, 74);

  // Keypad / grid graphic
  for (let r = 0; r < 2; r++) {
    for (let col = 0; col < 5; col++) {
      ctx.fillStyle = solved ? 'rgba(52,211,153,0.45)' : 'rgba(251,146,60,0.28)';
      ctx.fillRect(26 + col * 42, 96 + r * 30, 34, 22);
      ctx.strokeStyle = fg;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(26 + col * 42, 96 + r * 30, 34, 22);
    }
  }

  ctx.fillStyle = fg;
  ctx.font = 'bold 12px monospace';
  ctx.fillText(solved ? 'STATUS: CLEAR' : '[E] INTERACT', 26, 171);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

const GRAFFITI_PHRASES = [
  ["DON'T LOOK", 'BACK'],
  ['EXIT IS', 'A LIE'],
  ['IT HEARS', 'YOU'],
  ['RUN.', 'NOW.'],
  ['NO WAY', 'OUT'],
  ['TURN', 'BACK'],
  ['HELP ME', 'PLEASE'],
  ['NOT', 'ALONE'],
  ['WAKE UP', '///'],
  ['|||| ||||', 'DAY 47'],
];

/**
 * Generates messy handwritten wall graffiti / scrawled warning decals with drips & smudges.
 */
export function createWallGraffitiTexture(variant: number, mapId: MapId): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const rand = makeSeededRand(4001 + variant * 137 + mapId.length * 53);

  ctx.clearRect(0, 0, c.width, c.height);

  const inkPalette =
    mapId === 'backrooms'
      ? ['#540606', '#2b0202', '#7a0c0c', '#1c0c08']
      : mapId === 'hospital'
        ? ['#4d1111', '#1f2826', '#691717']
        : mapId === 'school'
          ? ['#151517', '#6b1010', '#d8d4ca']
          : mapId === 'library'
            ? ['#211108', '#5c0c0c', '#1a0e06']
            : ['#2a183b', '#6b2248', '#e3d5ed'];

  const ink = inkPalette[variant % inkPalette.length];
  const lines = GRAFFITI_PHRASES[variant % GRAFFITI_PHRASES.length];

  ctx.save();
  ctx.globalAlpha = 0.86;
  ctx.fillStyle = ink;
  ctx.strokeStyle = ink;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Scratched underlines & chaotic smudges behind letters
  for (let i = 0; i < 6; i++) {
    ctx.globalAlpha = 0.14 + rand() * 0.16;
    ctx.lineWidth = 3 + rand() * 7;
    ctx.beginPath();
    const y = 60 + rand() * 140;
    ctx.moveTo(40 + rand() * 80, y);
    ctx.bezierCurveTo(180, y + (rand() - 0.5) * 32, 310, y + (rand() - 0.5) * 32, 460 - rand() * 60, y + (rand() - 0.5) * 20);
    ctx.stroke();
  }

  // Draw each word character-by-character with uneven tilt, vertical jitter, and messy double-stroke
  lines.forEach((line, li) => {
    const baseY = lines.length === 1 ? 140 : 108 + li * 74;
    const fontSize = line.length > 9 ? 54 : 68;
    const totalW = line.length * (fontSize * 0.62);
    let cursorX = Math.max(28, (c.width - totalW) * 0.5 + (rand() - 0.5) * 28);

    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === ' ') {
        cursorX += fontSize * 0.42;
        continue;
      }
      ctx.save();
      const jitterX = (rand() - 0.5) * 9;
      const jitterY = (rand() - 0.5) * 18;
      const angle = (rand() - 0.5) * 0.34;
      const scaleX = 0.85 + rand() * 0.34;
      const scaleY = 0.82 + rand() * 0.42;
      ctx.translate(cursorX + jitterX, baseY + jitterY);
      ctx.rotate(angle);
      ctx.scale(scaleX, scaleY);
      ctx.font = `900 ${fontSize}px "Georgia", serif`;
      ctx.globalAlpha = 0.72 + rand() * 0.25;
      ctx.fillText(ch, 0, 0);
      // Messy second frantic pass
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 2.6;
      ctx.strokeText(ch, (rand() - 0.5) * 4, (rand() - 0.5) * 4);
      ctx.restore();

      // Paint drip down from select letters
      if (rand() > 0.58) {
        const dx = cursorX + fontSize * 0.24 + (rand() - 0.5) * 10;
        const dripLen = 20 + rand() * 68;
        ctx.globalAlpha = 0.62;
        ctx.lineWidth = 2.5 + rand() * 3.5;
        ctx.beginPath();
        ctx.moveTo(dx, baseY - 2);
        ctx.lineTo(dx + (rand() - 0.5) * 6, baseY + dripLen);
        ctx.stroke();
      }

      cursorX += fontSize * (0.58 + (rand() - 0.5) * 0.14);
    }
  });

  // Occasional frantic crooked arrow or tally scratch
  if (variant % 2 === 0) {
    ctx.globalAlpha = 0.75;
    ctx.lineWidth = 6;
    ctx.beginPath();
    const ay = 206 + (rand() - 0.5) * 18;
    ctx.moveTo(110, ay);
    ctx.quadraticCurveTo(250, ay + (rand() - 0.5) * 20, 395, ay - 6);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(362, ay - 26);
    ctx.lineTo(397, ay - 6);
    ctx.lineTo(360, ay + 14);
    ctx.stroke();
  }

  ctx.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates glowing hanging EXIT sign texture matching Backrooms red-lit corridor & School hallway references.
 */
export function createExitSignTexture(redGlowBg: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  if (redGlowBg) {
    ctx.fillStyle = '#e62e2e';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.strokeStyle = '#ffd1d1';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, c.width - 16, c.height - 16);
    ctx.fillStyle = '#fff5f5';
  } else {
    ctx.fillStyle = '#ece8df';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.strokeStyle = '#c8c0b4';
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, c.width - 12, c.height - 12);
    ctx.fillStyle = '#c91f1f';
  }

  ctx.font = 'bold 74px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('EXIT', c.width / 2, c.height / 2 + 4);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates dark vertical Hospital directory wall plaque matching Reference 2.
 */
export function createHospitalDirectoryTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 192;
  c.height = 384;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#121819';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = '#334242';
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, c.width - 12, c.height - 12);

  ctx.fillStyle = '#e2ece9';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('WARD DIR.', 22, 46);
  ctx.fillStyle = '#4fa89b';
  ctx.fillRect(22, 58, 148, 3);

  const entries = [
    '201  TRIAGE',
    '202  OBSERV.',
    '204  ICU BAY',
    '206  LABS',
    '208  EXIT →',
    'B1   MORGUE',
  ];
  ctx.font = 'bold 16px monospace';
  entries.forEach((line, idx) => {
    ctx.fillStyle = idx === 4 ? '#7dffcf' : '#c8d6d3';
    ctx.fillText(line, 22, 102 + idx * 44);
    ctx.fillStyle = 'rgba(200,214,211,0.18)';
    ctx.fillRect(22, 114 + idx * 44, 148, 1.5);
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates crisp black-and-white room number placard for recessed hospital doors.
 */
export function createDoorNumberTexture(roomLabel: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#101516';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = '#d4e2df';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, c.width - 8, c.height - 8);
  ctx.fillStyle = '#f2f7f5';
  ctx.font = 'bold 28px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(roomLabel, c.width / 2, c.height / 2 + 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createNoiseBumpCanvas(size: number, seed: number, contrast = 0.65, gridLines = 0): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rand = makeSeededRand(seed);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 160; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 8 + rand() * 36;
    const v = Math.floor(128 + (rand() - 0.5) * 110 * contrast);
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, `rgba(${v},${v},${v},0.35)`);
    grad.addColorStop(1, `rgba(${v},${v},${v},0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let i = 0; i < 2400; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const v = rand() > 0.5 ? 200 : 60;
    ctx.fillStyle = `rgba(${v},${v},${v},0.08)`;
    ctx.fillRect(x, y, 2, 2);
  }

  if (gridLines > 0) {
    const step = size / gridLines;
    ctx.strokeStyle = 'rgba(20,20,20,0.85)';
    ctx.lineWidth = Math.max(2, size / 128);
    for (let i = 0; i <= gridLines; i++) {
      const p = i * step;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }
  }
  return c;
}

function createFloorAlbedo(mapId: MapId, size = 512): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rand = makeSeededRand(101 + mapId.length * 73);

  if (mapId === 'granny1') {
    // Creaking aged Victorian oak floorboards with dark seams & worn grime patches
    ctx.fillStyle = '#4e3522';
    ctx.fillRect(0, 0, size, size);
    const planks = 8;
    const ph = size / planks;
    for (let y = 0; y < planks; y++) {
      const s = Math.floor((rand() - 0.5) * 20);
      ctx.fillStyle = `rgb(${84 + s},${56 + Math.floor(s * 0.7)},${34 + Math.floor(s * 0.5)})`;
      ctx.fillRect(0, y * ph + 2, size, ph - 3);
      // Wood grain streaks
      for (let g = 0; g < 10; g++) {
        const gy = y * ph + 4 + rand() * (ph - 8);
        ctx.fillStyle = rand() > 0.5 ? 'rgba(42,24,12,0.28)' : 'rgba(130,92,56,0.16)';
        ctx.fillRect(0, gy, size, 1.5);
      }
      // Plank divider seam + nail heads
      ctx.fillStyle = 'rgba(18,10,5,0.85)';
      ctx.fillRect(0, y * ph, size, 2.5);
      const seamX = Math.floor(((y * 0.37 + 0.22) % 0.85 + 0.08) * size);
      ctx.fillRect(seamX, y * ph, 2.5, ph);
      ctx.fillStyle = 'rgba(24,20,18,0.85)';
      ctx.fillRect(seamX - 8, y * ph + 9, 3, 3);
      ctx.fillRect(seamX - 8, y * ph + ph - 12, 3, 3);
      ctx.fillRect(seamX + 6, y * ph + 9, 3, 3);
      ctx.fillRect(seamX + 6, y * ph + ph - 12, 3, 3);
    }
    // Dusty dark stain patches
    for (let i = 0; i < 18; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 24 + rand() * 54;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(28,16,8,0.34)');
      g.addColorStop(1, 'rgba(28,16,8,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    return c;
  }

  if (mapId === 'granny2') {
    // Weathered coastal manor slate-plank floor with damp limestone grout
    ctx.fillStyle = '#333a3d';
    ctx.fillRect(0, 0, size, size);
    const tiles = 6;
    const ts = size / tiles;
    for (let y = 0; y < tiles; y++) {
      for (let x = 0; x < tiles; x++) {
        const s = Math.floor((rand() - 0.5) * 18);
        const isDark = (x + y) % 2 === 0;
        ctx.fillStyle = isDark
          ? `rgb(${48 + s},${56 + s},${60 + s})`
          : `rgb(${62 + s},${68 + s},${66 + s})`;
        ctx.fillRect(x * ts + 2, y * ts + 2, ts - 4, ts - 4);
      }
    }
    // Sea-salt damp patches
    for (let i = 0; i < 20; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 20 + rand() * 48;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(18,24,26,0.38)');
      g.addColorStop(1, 'rgba(18,24,26,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    return c;
  }

  if (mapId === 'granny_cellar') {
    // Damp underground cellar cobblestone & mossy dark concrete
    ctx.fillStyle = '#252421';
    ctx.fillRect(0, 0, size, size);
    const rows = 8;
    const rowH = size / rows;
    for (let y = 0; y < rows; y++) {
      const offset = y % 2 === 0 ? 0 : 32;
      for (let x = -64; x < size + 64; x += 64) {
        const s = Math.floor((rand() - 0.5) * 18);
        ctx.fillStyle = `rgb(${54 + s},${50 + s},${44 + s})`;
        ctx.fillRect(x + offset + 3, y * rowH + 3, 58, rowH - 6);
        if (rand() > 0.72) {
          ctx.fillStyle = 'rgba(42,58,34,0.28)';
          ctx.fillRect(x + offset + 3, y * rowH + 3, 28, rowH - 6);
        }
      }
    }
    // Damp puddle reflection blotches
    for (let i = 0; i < 12; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 22 + rand() * 45;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(12,18,16,0.52)');
      g.addColorStop(1, 'rgba(12,18,16,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    return c;
  }

  if (mapId === 'backrooms') {
    // Classic soggy mustard-beige Backrooms office carpet with subtle damp patches
    ctx.fillStyle = '#9c8b4e';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 1800; i++) {
      const x = rand() * size;
      const y = rand() * size;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(130,114,56,0.34)' : 'rgba(176,162,98,0.22)';
      ctx.fillRect(x, y, 4, 4);
    }
    for (let i = 0; i < 36; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 20 + rand() * 58;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(62,54,22,0.32)');
      g.addColorStop(1, 'rgba(62,54,22,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    return c;
  }

  if (mapId === 'poolrooms') {
    // Shallow sunlit aqua ceramic pool tile floor
    ctx.fillStyle = '#6ec3cc';
    ctx.fillRect(0, 0, size, size);
    const tiles = 8;
    const ts = size / tiles;
    for (let y = 0; y < tiles; y++) {
      for (let x = 0; x < tiles; x++) {
        const s = Math.floor((rand() - 0.5) * 18);
        ctx.fillStyle = `rgb(${108 + s},${198 + s},${206 + s})`;
        ctx.fillRect(x * ts + 2, y * ts + 2, ts - 4, ts - 4);
      }
    }
    // Caustic light shimmer ribbons
    ctx.strokeStyle = 'rgba(235,255,255,0.28)';
    ctx.lineWidth = 5;
    for (let i = 0; i < 12; i++) {
      const y = rand() * size;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(size * 0.33, y + (rand() - 0.5) * 60, size * 0.66, y + (rand() - 0.5) * 60, size, y);
      ctx.stroke();
    }
    return c;
  }

  if (mapId === 'cloudcore') {
    // Surreal Dreamcore lavender & ivory checkerboard marble
    const tiles = 4;
    const ts = size / tiles;
    for (let y = 0; y < tiles; y++) {
      for (let x = 0; x < tiles; x++) {
        const alt = (x + y) % 2 === 0;
        ctx.fillStyle = alt ? '#d6cde3' : '#584870';
        ctx.fillRect(x * ts, y * ts, ts, ts);
        ctx.strokeStyle = 'rgba(40,30,56,0.35)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x * ts, y * ts, ts, ts);
      }
    }
    return c;
  }

  if (mapId === 'school') {
    // Scuffed dusty concrete/terrazzo school hallway floor matching Reference 3
    ctx.fillStyle = '#6c685e';
    ctx.fillRect(0, 0, size, size);
    const tiles = 4;
    const ts = size / tiles;
    for (let y = 0; y < tiles; y++) {
      for (let x = 0; x < tiles; x++) {
        const s = Math.floor((rand() - 0.5) * 16);
        const alt = (x + y) % 2 === 0 ? 6 : -6;
        ctx.fillStyle = `rgb(${112 + s + alt},${106 + s + alt},${95 + s + alt})`;
        ctx.fillRect(x * ts + 2, y * ts + 2, ts - 4, ts - 4);
      }
    }
    ctx.strokeStyle = 'rgba(42,38,32,0.45)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= tiles; i++) {
      ctx.beginPath();
      ctx.moveTo(i * ts, 0);
      ctx.lineTo(i * ts, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * ts);
      ctx.lineTo(size, i * ts);
      ctx.stroke();
    }
    // Dust & plaster powder patches from fallen ceiling tiles
    for (let i = 0; i < 20; i++) {
      const px = rand() * size;
      const py = rand() * size;
      const r = 16 + rand() * 44;
      const g = ctx.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, i % 3 === 0 ? 'rgba(182,175,160,0.28)' : 'rgba(38,34,28,0.24)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (mapId === 'supermarket') {
    ctx.fillStyle = '#474c52';
    ctx.fillRect(0, 0, size, size);
    const tiles = 4;
    const ts = size / tiles;
    for (let y = 0; y < tiles; y++) {
      for (let x = 0; x < tiles; x++) {
        const shade = Math.floor((rand() - 0.5) * 14);
        ctx.fillStyle = `rgb(${70 + shade},${76 + shade},${82 + shade})`;
        ctx.fillRect(x * ts + 2, y * ts + 2, ts - 4, ts - 4);
      }
    }
    ctx.strokeStyle = 'rgba(20,24,28,0.8)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= tiles; i++) {
      ctx.beginPath();
      ctx.moveTo(i * ts, 0);
      ctx.lineTo(i * ts, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * ts);
      ctx.lineTo(size, i * ts);
      ctx.stroke();
    }
  } else if (mapId === 'parking') {
    ctx.fillStyle = '#2d2d2c';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 40; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 18 + rand() * 55;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(12,11,10,0.45)');
      g.addColorStop(1, 'rgba(12,11,10,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(195,152,58,0.52)';
    ctx.fillRect(size * 0.47, 0, size * 0.06, size);
  } else if (mapId === 'hospital') {
    // Seamless glossy seafoam mint-green vinyl corridor flooring matching Reference 2
    ctx.fillStyle = '#3f998a';
    ctx.fillRect(0, 0, size, size);
    const tiles = 4;
    const ts = size / tiles;
    for (let y = 0; y < tiles; y++) {
      for (let x = 0; x < tiles; x++) {
        const s = Math.floor((rand() - 0.5) * 10);
        ctx.fillStyle = `rgb(${62 + s},${156 + s},${140 + s})`;
        ctx.fillRect(x * ts + 1, y * ts + 1, ts - 2, ts - 2);
      }
    }
    ctx.strokeStyle = 'rgba(30,90,82,0.28)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= tiles; i++) {
      ctx.beginPath();
      ctx.moveTo(i * ts, 0);
      ctx.lineTo(i * ts, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * ts);
      ctx.lineTo(size, i * ts);
      ctx.stroke();
    }
    // Soft overhead reflection sheen streaks
    const sheen = ctx.createLinearGradient(0, 0, size, size);
    sheen.addColorStop(0, 'rgba(205,255,244,0.08)');
    sheen.addColorStop(0.5, 'rgba(205,255,244,0.0)');
    sheen.addColorStop(1, 'rgba(205,255,244,0.12)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, size, size);
  } else if (mapId === 'arcade') {
    // Classic dark 90s arcade carpet with neon magenta & cyan confetti flecks
    ctx.fillStyle = '#171128';
    ctx.fillRect(0, 0, size, size);
    const colors = ['#ff3ea5', '#00e5ff', '#a855f7', '#ffe066'];
    for (let i = 0; i < 650; i++) {
      const x = rand() * size;
      const y = rand() * size;
      ctx.fillStyle = colors[Math.floor(rand() * colors.length)];
      ctx.globalAlpha = 0.28 + rand() * 0.32;
      if (i % 5 === 0) {
        ctx.beginPath();
        ctx.arc(x, y, 2 + rand() * 3.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(x, y, 3 + rand() * 8, 2 + rand() * 2);
      }
    }
    ctx.globalAlpha = 1;
    return c;
  } else if (mapId === 'subway') {
    // Gritty transit platform poured concrete with worn edge tiles
    ctx.fillStyle = '#3a3f44';
    ctx.fillRect(0, 0, size, size);
    const tiles = 4;
    const ts = size / tiles;
    for (let y = 0; y < tiles; y++) {
      for (let x = 0; x < tiles; x++) {
        const s = Math.floor((rand() - 0.5) * 16);
        ctx.fillStyle = `rgb(${56 + s},${61 + s},${66 + s})`;
        ctx.fillRect(x * ts + 2, y * ts + 2, ts - 4, ts - 4);
      }
    }
    ctx.fillStyle = 'rgba(218,165,32,0.58)';
    ctx.fillRect(0, size * 0.9, size, size * 0.1);
    for (let x = 0; x < size; x += 24) {
      ctx.fillStyle = 'rgba(20,20,20,0.35)';
      ctx.fillRect(x, size * 0.92, 10, size * 0.06);
    }
  } else if (mapId === 'library') {
    // Warm herringbone-feel oak parquet floorboards
    ctx.fillStyle = '#4c3624';
    ctx.fillRect(0, 0, size, size);
    const planks = 8;
    const ph = size / planks;
    for (let y = 0; y < planks; y++) {
      const s = Math.floor((rand() - 0.5) * 18);
      ctx.fillStyle = `rgb(${78 + s},${55 + Math.floor(s * 0.7)},${36 + Math.floor(s * 0.5)})`;
      ctx.fillRect(0, y * ph + 1, size, ph - 2);
      ctx.fillStyle = 'rgba(24,14,8,0.65)';
      ctx.fillRect(0, y * ph, size, 2);
      const seamX = Math.floor((y % 2 === 0 ? 0.35 : 0.72) * size + (rand() - 0.5) * 40);
      ctx.fillRect(seamX, y * ph, 2, ph);
    }
  } else if (mapId === 'bunker') {
    // Riveted industrial steel diamond-plate deck
    ctx.fillStyle = '#252c2b';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(12,18,18,0.8)';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, size - 4, size - 4);
    ctx.strokeRect(size / 2, 0, 2, size);
    ctx.strokeRect(0, size / 2, size, 2);
    ctx.fillStyle = 'rgba(120,145,140,0.22)';
    for (let y = 16; y < size; y += 32) {
      for (let x = 16; x < size; x += 32) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate((x + y) % 64 === 0 ? Math.PI / 4 : -Math.PI / 4);
        ctx.fillRect(-6, -2, 12, 4);
        ctx.restore();
      }
    }
  } else {
    ctx.fillStyle = '#2b282b';
    ctx.fillRect(0, 0, size, size);
    const tiles = 2;
    const ts = size / tiles;
    ctx.strokeStyle = 'rgba(10,8,10,0.9)';
    ctx.lineWidth = 6;
    for (let y = 0; y < tiles; y++) {
      for (let x = 0; x < tiles; x++) {
        ctx.strokeRect(x * ts + 2, y * ts + 2, ts - 4, ts - 4);
      }
    }
  }

  for (let i = 0; i < 360; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 4 + rand() * 24;
    const h = 2 + rand() * 12;
    ctx.fillStyle = rand() > 0.35 ? 'rgba(12,12,12,0.16)' : 'rgba(180,180,175,0.06)';
    ctx.fillRect(x, y, w, h);
  }
  return c;
}

function createWallAlbedo(mapId: MapId, size = 512): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rand = makeSeededRand(509 + mapId.length * 41);

  if (mapId === 'granny1') {
    // Classic Granny House Ch.1 peeling faded yellow-sage Victorian wallpaper + dark wood wainscoting
    ctx.fillStyle = '#7c7658';
    ctx.fillRect(0, 0, size, size * 0.58);
    // Vertical faded wallpaper stripes + damask diamond motifs
    for (let x = 0; x < size; x += 48) {
      ctx.fillStyle = 'rgba(98,92,62,0.45)';
      ctx.fillRect(x, 0, 20, size * 0.58);
      ctx.fillStyle = 'rgba(148,138,104,0.18)';
      ctx.fillRect(x + 24, 0, 8, size * 0.58);
    }
    ctx.strokeStyle = 'rgba(72,62,40,0.28)';
    ctx.lineWidth = 2;
    for (let y = 24; y < size * 0.56; y += 56) {
      for (let x = 24; x < size; x += 48) {
        ctx.beginPath();
        ctx.moveTo(x, y - 14);
        ctx.lineTo(x + 10, y);
        ctx.lineTo(x, y + 14);
        ctx.lineTo(x - 10, y);
        ctx.closePath();
        ctx.stroke();
      }
    }
    // Vertical water-damage stains & subtle damp streaks dripping from the ceiling
    for (let i = 0; i < 20; i++) {
      const px = rand() * size;
      const pw = 10 + rand() * 34;
      const ph = 40 + rand() * (size * 0.44);
      const grad = ctx.createLinearGradient(0, 0, 0, ph);
      grad.addColorStop(0, 'rgba(40,34,24,0.48)');
      grad.addColorStop(0.55, 'rgba(48,42,28,0.22)');
      grad.addColorStop(1, 'rgba(48,42,28,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(px, 0, pw, ph);
    }
    // Fine peeling wallpaper seams & hairline plaster cracks
    ctx.strokeStyle = 'rgba(34,28,20,0.42)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 8; i++) {
      let cx = rand() * size;
      let cy = 8 + rand() * (size * 0.42);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      for (let s = 0; s < 4; s++) {
        cx += (rand() - 0.5) * 18;
        cy += 10 + rand() * 20;
        ctx.lineTo(cx, Math.min(size * 0.56, cy));
      }
      ctx.stroke();
    }
    // Subtle aged molding grime right above the chair rail
    const railGrime = ctx.createLinearGradient(0, size * 0.48, 0, size * 0.565);
    railGrime.addColorStop(0, 'rgba(28,22,14,0)');
    railGrime.addColorStop(1, 'rgba(22,16,10,0.42)');
    ctx.fillStyle = railGrime;
    ctx.fillRect(0, size * 0.48, size, size * 0.085);
    // Chair rail molding
    ctx.fillStyle = '#2e1d11';
    ctx.fillRect(0, size * 0.565, size, size * 0.032);
    // Dark antique walnut wainscoting panels
    ctx.fillStyle = '#3a2415';
    ctx.fillRect(0, size * 0.597, size, size * 0.403);
    ctx.strokeStyle = '#1e1108';
    ctx.lineWidth = 5;
    for (let x = 16; x < size; x += 80) {
      ctx.strokeRect(x, size * 0.635, 58, size * 0.31);
      ctx.fillStyle = 'rgba(20,10,5,0.28)';
      ctx.fillRect(x + 4, size * 0.642, 50, size * 0.295);
    }
    return c;
  }

  if (mapId === 'granny2') {
    // Granny Ch.2 coastal manor: weathered sage-slate cracked plaster + damp stone dado
    ctx.fillStyle = '#5c6662';
    ctx.fillRect(0, 0, size, size * 0.55);
    // Subtle aged paneling lines
    ctx.strokeStyle = 'rgba(34,42,40,0.34)';
    ctx.lineWidth = 3;
    for (let x = 0; x < size; x += 84) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, size * 0.55);
      ctx.stroke();
    }
    // Damp mildew creeping down from ceiling
    for (let i = 0; i < 16; i++) {
      const px = rand() * size;
      const r = 18 + rand() * 44;
      const g = ctx.createRadialGradient(px, 10, 0, px, 10, r * 2);
      g.addColorStop(0, 'rgba(30,38,34,0.48)');
      g.addColorStop(1, 'rgba(30,38,34,0)');
      ctx.fillStyle = g;
      ctx.fillRect(px - r, 0, r * 2, r * 2);
    }
    // Dark painted lower stone block dado
    ctx.fillStyle = '#333a3d';
    ctx.fillRect(0, size * 0.55, size, size * 0.45);
    ctx.fillStyle = '#212628';
    ctx.fillRect(0, size * 0.535, size, size * 0.03);
    ctx.strokeStyle = 'rgba(18,22,22,0.55)';
    ctx.lineWidth = 3;
    for (let y = Math.floor(size * 0.57); y < size; y += 44) {
      const off = Math.floor(y / 44) % 2 === 0 ? 0 : 40;
      for (let x = -40; x < size + 40; x += 80) {
        ctx.strokeRect(x + off, y, 78, 42);
      }
    }
    return c;
  }

  if (mapId === 'granny_cellar') {
    // Underground aged red-brown crumbling basement brickwork + damp mortar
    ctx.fillStyle = '#2b2420';
    ctx.fillRect(0, 0, size, size);
    const bh = 32;
    const bw = 64;
    for (let y = 0; y < size; y += bh) {
      const off = (y / bh) % 2 === 0 ? 0 : bw / 2;
      for (let x = -bw; x < size + bw; x += bw) {
        const s = Math.floor((rand() - 0.5) * 26);
        const r = Math.min(255, Math.max(0, 92 + s));
        const g = Math.min(255, Math.max(0, 56 + Math.floor(s * 0.7)));
        const b = Math.min(255, Math.max(0, 44 + Math.floor(s * 0.6)));
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(x + off + 2, y + 2, bw - 4, bh - 4);
      }
    }
    // Basement mold & damp rising from bottom
    const mold = ctx.createLinearGradient(0, size * 0.62, 0, size);
    mold.addColorStop(0, 'rgba(18,24,14,0)');
    mold.addColorStop(1, 'rgba(18,24,14,0.72)');
    ctx.fillStyle = mold;
    ctx.fillRect(0, size * 0.62, size, size * 0.38);
    return c;
  }

  if (mapId === 'backrooms') {
    // Iconic mono-yellow vertical striped wallpaper with damp chevron motif
    ctx.fillStyle = '#c8b45c';
    ctx.fillRect(0, 0, size, size);
    for (let x = 0; x < size; x += 44) {
      ctx.fillStyle = 'rgba(162,140,52,0.38)';
      ctx.fillRect(x, 0, 16, size);
      ctx.fillStyle = 'rgba(222,205,126,0.22)';
      ctx.fillRect(x + 18, 0, 6, size);
    }
    // Subtle diamond pattern across wallpaper
    ctx.strokeStyle = 'rgba(125,108,36,0.24)';
    ctx.lineWidth = 3;
    for (let y = 0; y < size; y += 64) {
      for (let x = 0; x < size; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x + 32, y + 6);
        ctx.lineTo(x + 56, y + 32);
        ctx.lineTo(x + 32, y + 58);
        ctx.lineTo(x + 8, y + 32);
        ctx.closePath();
        ctx.stroke();
      }
    }
    // Baseboard shadow gradient
    const g = ctx.createLinearGradient(0, 0, 0, size);
    g.addColorStop(0, 'rgba(30,26,8,0.28)');
    g.addColorStop(0.15, 'rgba(0,0,0,0)');
    g.addColorStop(0.84, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(42,35,10,0.52)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    return c;
  }

  if (mapId === 'poolrooms') {
    // Crisp white ceramic poolroom tiles with pale aqua grout
    ctx.fillStyle = '#dcebed';
    ctx.fillRect(0, 0, size, size);
    const tiles = 8;
    const ts = size / tiles;
    ctx.strokeStyle = 'rgba(98,162,172,0.55)';
    ctx.lineWidth = 3;
    for (let y = 0; y < tiles; y++) {
      for (let x = 0; x < tiles; x++) {
        const s = Math.floor((rand() - 0.5) * 10);
        ctx.fillStyle = `rgb(${216 + s},${234 + s},${236 + s})`;
        ctx.fillRect(x * ts + 2, y * ts + 2, ts - 4, ts - 4);
        ctx.strokeRect(x * ts, y * ts, ts, ts);
      }
    }
    // Subtle waterline stain along bottom edge
    const g = ctx.createLinearGradient(0, size * 0.72, 0, size);
    g.addColorStop(0, 'rgba(72,158,168,0)');
    g.addColorStop(1, 'rgba(48,136,148,0.48)');
    ctx.fillStyle = g;
    ctx.fillRect(0, size * 0.72, size, size * 0.28);
    return c;
  }

  if (mapId === 'cloudcore') {
    // Dreamy soft sunset-lavender gradient plastered wall with pastel paneling
    const g = ctx.createLinearGradient(0, 0, 0, size);
    g.addColorStop(0, '#8578ab');
    g.addColorStop(0.55, '#c4a6cc');
    g.addColorStop(1, '#5d4a70');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(255,244,252,0.28)';
    ctx.lineWidth = 5;
    for (let x = 32; x < size; x += 128) {
      ctx.strokeRect(x, 48, 96, size - 96);
    }
    return c;
  }

  if (mapId === 'school') {
    // Upper cream painted plaster wall + lower tan/beige cinderblock dado matching Reference 3
    ctx.fillStyle = '#c9c2b2';
    ctx.fillRect(0, 0, size, size * 0.56);
    // Subtle vertical aged plaster scuffs
    for (let i = 0; i < 16; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(92,84,72,0.12)' : 'rgba(245,240,228,0.12)';
      ctx.fillRect(rand() * size, 0, 12 + rand() * 30, size * 0.56);
    }
    // Tan cinderblock lower dado with staggered mortar joints
    const dadoTop = Math.floor(size * 0.56);
    ctx.fillStyle = '#6f6454';
    ctx.fillRect(0, dadoTop, size, size - dadoTop);
    const bh = Math.max(18, Math.floor((size - dadoTop) / 7));
    const bw = Math.floor(size / 8);
    ctx.strokeStyle = 'rgba(42,36,28,0.68)';
    ctx.lineWidth = 2.5;
    for (let y = dadoTop, rowIdx = 0; y < size; y += bh, rowIdx++) {
      const off = rowIdx % 2 === 0 ? 0 : bw / 2;
      for (let x = -bw; x < size + bw; x += bw) {
        const shade = Math.floor((rand() - 0.5) * 14);
        ctx.fillStyle = `rgb(${128 + shade},${112 + shade},${92 + shade})`;
        ctx.fillRect(x + off + 2, y + 2, bw - 4, bh - 4);
        ctx.strokeRect(x + off, y, bw, bh);
      }
    }
    // Dado cap strip
    ctx.fillStyle = '#52483c';
    ctx.fillRect(0, dadoTop - 4, size, 8);
  } else if (mapId === 'supermarket') {
    ctx.fillStyle = '#535b64';
    ctx.fillRect(0, 0, size, size);
    for (let x = 0; x < size; x += 48) {
      ctx.fillStyle = x % 96 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.08)';
      ctx.fillRect(x, 0, 24, size);
    }
    ctx.fillStyle = '#30546e';
    ctx.fillRect(0, size * 0.34, size, size * 0.07);
    ctx.fillStyle = '#733030';
    ctx.fillRect(0, size * 0.41, size, size * 0.02);
  } else if (mapId === 'parking') {
    ctx.fillStyle = '#474540';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(18,16,14,0.45)';
    ctx.lineWidth = 3;
    for (let y = 64; y < size; y += 128) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
    }
    const bandY = size * 0.68;
    const bandH = size * 0.14;
    ctx.fillStyle = '#a88432';
    ctx.fillRect(0, bandY, size, bandH);
    ctx.fillStyle = '#1d1b18';
    for (let x = -size; x < size * 2; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, bandY + bandH);
      ctx.lineTo(x + 28, bandY + bandH);
      ctx.lineTo(x + 60, bandY);
      ctx.lineTo(x + 32, bandY);
      ctx.closePath();
      ctx.fill();
    }
  } else if (mapId === 'hospital') {
    // Two-tone seafoam mint-green painted wall + olive cove baseboard matching Reference 2
    ctx.fillStyle = '#99d6c6';
    ctx.fillRect(0, 0, size, size * 0.42);
    ctx.fillStyle = '#36998a';
    ctx.fillRect(0, size * 0.42, size, size * 0.54);
    // Crisp flat paint separation line
    ctx.fillStyle = 'rgba(28,88,79,0.35)';
    ctx.fillRect(0, size * 0.42 - 2, size, 4);
    // Subtle sage-olive vinyl cove baseboard
    ctx.fillStyle = '#8b8a4d';
    ctx.fillRect(0, size * 0.94, size, size * 0.06);
    // Soft clinical fluorescent vertical sheen
    const grad = ctx.createLinearGradient(0, 0, 0, size * 0.42);
    grad.addColorStop(0, 'rgba(220,255,246,0.22)');
    grad.addColorStop(1, 'rgba(220,255,246,0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size * 0.42);
  } else if (mapId === 'arcade') {
    // Deep violet retro paneled walls with neon horizontal stripe trim
    ctx.fillStyle = '#221738';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#332054';
    ctx.fillRect(0, size * 0.56, size, size * 0.44);
    ctx.fillStyle = '#ff3ea5';
    ctx.fillRect(0, size * 0.53, size, size * 0.025);
    ctx.fillStyle = '#00e5ff';
    ctx.fillRect(0, size * 0.565, size, size * 0.015);
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 3;
    for (let x = 0; x < size; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, size);
      ctx.stroke();
    }
  } else if (mapId === 'subway') {
    // Grimy white/mint glazed subway brick tile with dark band
    ctx.fillStyle = '#c4ccc6';
    ctx.fillRect(0, 0, size, size);
    const rowH = 32;
    const colW = 64;
    ctx.strokeStyle = 'rgba(30,36,34,0.5)';
    ctx.lineWidth = 2;
    for (let y = 0; y < size; y += rowH) {
      const offset = (y / rowH) % 2 === 0 ? 0 : colW / 2;
      for (let x = -colW; x < size + colW; x += colW) {
        const s = Math.floor((rand() - 0.5) * 20);
        ctx.fillStyle = `rgb(${180 + s},${190 + s},${184 + s})`;
        ctx.fillRect(x + offset + 1, y + 1, colW - 2, rowH - 2);
      }
    }
    ctx.fillStyle = '#2b5e4e';
    ctx.fillRect(0, size * 0.36, size, size * 0.09);
  } else if (mapId === 'library') {
    // Warm cream plaster upper + dark walnut wainscoted wood paneling
    ctx.fillStyle = '#756652';
    ctx.fillRect(0, 0, size, size * 0.5);
    ctx.fillStyle = '#3b281a';
    ctx.fillRect(0, size * 0.5, size, size * 0.5);
    ctx.strokeStyle = 'rgba(18,12,6,0.65)';
    ctx.lineWidth = 4;
    for (let x = 16; x < size; x += 96) {
      ctx.strokeRect(x, size * 0.54, 68, size * 0.4);
    }
    ctx.fillStyle = '#26180f';
    ctx.fillRect(0, size * 0.48, size, size * 0.035);
  } else if (mapId === 'bunker') {
    // Brutalist concrete bunker bulkhead with stencil stripe
    ctx.fillStyle = '#384240';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#262e2c';
    ctx.fillRect(0, size * 0.65, size, size * 0.35);
    ctx.fillStyle = '#3ed6a5';
    ctx.fillRect(0, size * 0.635, size, size * 0.018);
    ctx.strokeStyle = 'rgba(12,16,16,0.65)';
    ctx.lineWidth = 4;
    for (let x = 0; x <= size; x += 128) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, size);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = '#3e393d';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(16,13,16,0.55)';
    ctx.lineWidth = 4;
    for (let x = 0; x <= size; x += 128) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, size);
      ctx.stroke();
    }
    for (let y = 0; y <= size; y += 128) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
    }
  }

  const aoGrad = ctx.createLinearGradient(0, 0, 0, size);
  aoGrad.addColorStop(0, 'rgba(0,0,0,0.42)');
  aoGrad.addColorStop(0.18, 'rgba(0,0,0,0.0)');
  aoGrad.addColorStop(0.76, 'rgba(0,0,0,0.0)');
  aoGrad.addColorStop(1, 'rgba(0,0,0,0.58)');
  ctx.fillStyle = aoGrad;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 48; i++) {
    const x = rand() * size;
    const h = 40 + rand() * 200;
    const w = 4 + rand() * 14;
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(10,12,10,0.28)');
    g.addColorStop(1, 'rgba(10,12,10,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, rand() * (size * 0.4), w, h);
  }
  return c;
}

function createCeilingAlbedo(mapId: MapId, size = 256): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rand = makeSeededRand(997 + mapId.length * 19);

  if (mapId === 'granny1') {
    // Stained cracked Victorian plaster ceiling with dark oak rafters
    ctx.fillStyle = '#4e483c';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#2d1c11';
    for (let y = 0; y < size; y += 64) {
      ctx.fillRect(0, y, size, 12);
    }
    for (let i = 0; i < 16; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 14 + rand() * 34;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(32,26,18,0.42)');
      g.addColorStop(1, 'rgba(32,26,18,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    return c;
  }

  if (mapId === 'granny2') {
    // Coastal manor dark timber ceiling beams
    ctx.fillStyle = '#2d3336';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#1b2022';
    for (let y = 0; y < size; y += 52) {
      ctx.fillRect(0, y, size, 14);
    }
    return c;
  }

  if (mapId === 'granny_cellar') {
    // Dark cellar timber planks & damp concrete vault
    ctx.fillStyle = '#231e1b';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#14100d';
    for (let y = 0; y < size; y += 32) {
      ctx.fillRect(0, y, size, 4);
    }
    ctx.fillStyle = 'rgba(40,48,38,0.22)';
    ctx.fillRect(0, 0, size, 28);
    return c;
  }

  if (mapId === 'backrooms') {
    ctx.fillStyle = '#a89a64';
    ctx.fillRect(0, 0, size, size);
    const step = 64;
    ctx.strokeStyle = '#6c6238';
    ctx.lineWidth = 4;
    for (let y = 0; y < size; y += step) {
      for (let x = 0; x < size; x += step) {
        ctx.strokeRect(x, y, step, step);
      }
    }
    return c;
  }

  if (mapId === 'poolrooms') {
    ctx.fillStyle = '#cfe6ea';
    ctx.fillRect(0, 0, size, size);
    const step = 64;
    ctx.strokeStyle = '#8dbcc5';
    ctx.lineWidth = 3;
    for (let y = 0; y < size; y += step) {
      for (let x = 0; x < size; x += step) {
        ctx.strokeRect(x, y, step, step);
      }
    }
    return c;
  }

  if (mapId === 'cloudcore') {
    const g = ctx.createLinearGradient(0, 0, size, size);
    g.addColorStop(0, '#5a4d7d');
    g.addColorStop(1, '#8c6999');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    return c;
  }

  if (mapId === 'parking' || mapId === 'maze' || mapId === 'subway' || mapId === 'bunker') {
    ctx.fillStyle = mapId === 'bunker' ? '#1e2625' : '#242322';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    for (let y = 0; y < size; y += 64) {
      ctx.fillRect(0, y, size, 12);
    }
  } else if (mapId === 'arcade') {
    ctx.fillStyle = '#140e24';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(255,62,165,0.22)';
    ctx.lineWidth = 2;
    for (let y = 0; y < size; y += 64) {
      ctx.strokeRect(0, y, size, 64);
    }
  } else if (mapId === 'library') {
    ctx.fillStyle = '#38291d';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = '#24180f';
    ctx.lineWidth = 6;
    for (let y = 0; y < size; y += 64) {
      for (let x = 0; x < size; x += 64) {
        ctx.strokeRect(x, y, 64, 64);
      }
    }
  } else if (mapId === 'hospital') {
    // Clean white-mint square acoustic ceiling grid matching Reference 2
    ctx.fillStyle = '#92c7bc';
    ctx.fillRect(0, 0, size, size);
    const step = 64;
    ctx.strokeStyle = '#6aa397';
    ctx.lineWidth = 3;
    for (let y = 0; y < size; y += step) {
      for (let x = 0; x < size; x += step) {
        ctx.strokeRect(x, y, step, step);
      }
    }
  } else if (mapId === 'school') {
    // Dropped cream acoustic tiles with stained patches matching Reference 3
    ctx.fillStyle = '#aba69a';
    ctx.fillRect(0, 0, size, size);
    const step = 64;
    ctx.strokeStyle = '#4e4941';
    ctx.lineWidth = 4;
    for (let y = 0; y < size; y += step) {
      for (let x = 0; x < size; x += step) {
        if (rand() > 0.72) {
          ctx.fillStyle = 'rgba(72,62,48,0.28)';
          ctx.fillRect(x + 4, y + 4, step - 8, step - 8);
        }
        ctx.strokeRect(x, y, step, step);
      }
    }
  } else {
    ctx.fillStyle = '#404446';
    ctx.fillRect(0, 0, size, size);
    const step = 64;
    ctx.strokeStyle = '#1b1d1e';
    ctx.lineWidth = 4;
    for (let y = 0; y < size; y += step) {
      for (let x = 0; x < size; x += step) {
        if (rand() > 0.72) {
          ctx.fillStyle = 'rgba(30,26,18,0.32)';
          ctx.fillRect(x + 4, y + 4, step - 8, step - 8);
        }
        ctx.strokeRect(x, y, step, step);
      }
    }
  }
  return c;
}

function createHazardStripeCanvas(size = 256): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#b99136';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#171614';
  for (let x = -size; x < size * 2; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, size);
    ctx.lineTo(x + 24, size);
    ctx.lineTo(x + size + 24, 0);
    ctx.lineTo(x + size, 0);
    ctx.closePath();
    ctx.fill();
  }
  return c;
}

function createContactShadowCanvas(size = 128): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.08, size / 2, size / 2, size * 0.5);
  grad.addColorStop(0, 'rgba(0,0,0,0.72)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.32)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return c;
}

export function createMapMaterials(
  mapId: MapId,
  renderer: THREE.WebGLRenderer,
  graphicsQuality: GraphicsQuality = 'medium',
): MapMaterialSet {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const disposables: Array<THREE.Texture | THREE.Material> = [];

  const mainRes = graphicsQuality === 'low' ? 256 : graphicsQuality === 'high' ? 1024 : 512;
  const ceilRes = graphicsQuality === 'low' ? 128 : graphicsQuality === 'high' ? 512 : 256;
  const bumpRes = graphicsQuality === 'high' ? 512 : 256;

  const floorCanvas = createFloorAlbedo(mapId, mainRes);
  if (graphicsQuality === 'high') {
    const fctx = floorCanvas.getContext('2d')!;
    const frand = makeSeededRand(7001 + mapId.length * 19);
    for (let i = 0; i < 4200; i++) {
      fctx.fillStyle = frand() > 0.5 ? 'rgba(0,0,0,0.09)' : 'rgba(255,255,250,0.05)';
      fctx.fillRect(frand() * mainRes, frand() * mainRes, 2, 2);
    }
    // Fine hairline wear cracks & micro-scuffs on High
    fctx.strokeStyle = 'rgba(18,14,10,0.22)';
    fctx.lineWidth = 1.2;
    for (let i = 0; i < 18; i++) {
      let cx = frand() * mainRes;
      let cy = frand() * mainRes;
      fctx.beginPath();
      fctx.moveTo(cx, cy);
      for (let s = 0; s < 5; s++) {
        cx += (frand() - 0.5) * 44;
        cy += (frand() - 0.5) * 44;
        fctx.lineTo(cx, cy);
      }
      fctx.stroke();
    }
  }

  const wallCanvas = createWallAlbedo(mapId, mainRes);
  if (graphicsQuality === 'high') {
    const wctx = wallCanvas.getContext('2d')!;
    const wrand = makeSeededRand(8111 + mapId.length * 37);
    for (let i = 0; i < 3600; i++) {
      wctx.fillStyle = wrand() > 0.5 ? 'rgba(0,0,0,0.075)' : 'rgba(255,250,240,0.04)';
      wctx.fillRect(wrand() * mainRes, wrand() * mainRes, 2, 2);
    }
    // Subtle plaster / wallpaper vertical seam & damp trickle detail
    for (let i = 0; i < 10; i++) {
      const sx = Math.floor(wrand() * mainRes);
      wctx.fillStyle = 'rgba(18,14,10,0.12)';
      wctx.fillRect(sx, 0, 2, mainRes);
    }
  }

  const floorMap = configureTexture(floorCanvas, true, 1, 1, maxAniso, graphicsQuality);
  const wallMap = configureTexture(wallCanvas, true, 1, 1, maxAniso, graphicsQuality);
  const ceilMap = configureTexture(createCeilingAlbedo(mapId, ceilRes), true, 1, 1, maxAniso, graphicsQuality);
  const hazardMap = configureTexture(
    createHazardStripeCanvas(graphicsQuality === 'low' ? 128 : 256),
    true,
    2,
    1,
    maxAniso,
    graphicsQuality,
  );
  const shadowTex = new THREE.CanvasTexture(createContactShadowCanvas(graphicsQuality === 'low' ? 64 : 128));
  shadowTex.needsUpdate = true;

  // Low quality skips bump/roughness maps for peak FPS on mobile & integrated GPUs
  const floorBump =
    graphicsQuality === 'low'
      ? null
      : configureTexture(
          createNoiseBumpCanvas(bumpRes, 17, graphicsQuality === 'high' ? 0.9 : 0.7, mapId === 'parking' || mapId === 'backrooms' ? 0 : 4),
          false,
          1,
          1,
          maxAniso,
          graphicsQuality,
        );
  const wallBump =
    graphicsQuality === 'low'
      ? null
      : configureTexture(createNoiseBumpCanvas(bumpRes, 43, graphicsQuality === 'high' ? 1.0 : 0.85, 0), false, 1, 1, maxAniso, graphicsQuality);

  const floorRoughVal =
    mapId === 'poolrooms' || mapId === 'cloudcore' ? 0.24 : mapId === 'hospital' || mapId === 'supermarket' ? 0.52 : 0.82;
  const wallRoughVal = mapId === 'poolrooms' ? 0.34 : mapId === 'supermarket' ? 0.55 : 0.84;

  const floorRough =
    graphicsQuality === 'high'
      ? configureTexture(
          createRoughnessCanvas(256, 512, floorRoughVal, 0.32, mapId === 'parking' || mapId === 'granny_cellar' || mapId === 'subway' || mapId === 'backrooms'),
          false,
          1,
          1,
          maxAniso,
          graphicsQuality,
        )
      : null;
  const wallRough =
    graphicsQuality === 'high'
      ? configureTexture(createRoughnessCanvas(256, 619, wallRoughVal, 0.2, false), false, 1, 1, maxAniso, graphicsQuality)
      : null;

  if (floorBump) disposables.push(floorBump);
  if (wallBump) disposables.push(wallBump);
  if (floorRough) disposables.push(floorRough);
  if (wallRough) disposables.push(wallRough);

  const floor = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: floorMap,
    ...(floorBump ? { bumpMap: floorBump, bumpScale: mapId === 'backrooms' ? 0.065 : 0.04 } : {}),
    ...(floorRough ? { roughnessMap: floorRough, roughness: 1.0 } : { roughness: floorRoughVal }),
    metalness: mapId === 'poolrooms' ? 0.14 : 0.06,
  });

  const wall = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: wallMap,
    ...(wallBump ? { bumpMap: wallBump, bumpScale: graphicsQuality === 'high' ? 0.055 : 0.042 } : {}),
    ...(wallRough ? { roughnessMap: wallRough, roughness: 1.0 } : { roughness: wallRoughVal }),
    metalness: mapId === 'supermarket' ? 0.25 : 0.04,
  });

  const ceiling = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: ceilMap,
    roughness: 0.9,
    metalness: 0.04,
  });

  const trim = new THREE.MeshStandardMaterial({
    color:
      mapId === 'granny1'
        ? 0x2a190d
        : mapId === 'granny2'
          ? 0x22292c
          : mapId === 'granny_cellar'
            ? 0x1e1714
          : mapId === 'backrooms'
            ? 0x452019
            : mapId === 'poolrooms'
              ? 0x8cc2c8
              : mapId === 'cloudcore'
                ? 0x453759
                : mapId === 'arcade'
                  ? 0x2f1847
                  : mapId === 'subway'
                    ? 0x293230
                    : mapId === 'library'
                      ? 0x2d1e12
                      : mapId === 'bunker'
                        ? 0x1e2b29
                        : mapId === 'hospital'
                          ? 0x79874f
                          : mapId === 'school'
                            ? 0x3b352e
                            : 0x24262b,
    roughness: mapId === 'poolrooms' || mapId === 'hospital' ? 0.34 : 0.62,
    metalness: mapId === 'poolrooms' ? 0.1 : mapId === 'granny1' || mapId === 'granny2' || mapId === 'hospital' ? 0.08 : 0.35,
  });

  const metal = new THREE.MeshStandardMaterial({
    color:
      mapId === 'granny1'
        ? 0x9b7a44 // antique brass hardware
        : mapId === 'granny2'
          ? 0x5c6469
          : mapId === 'granny_cellar'
            ? 0x544034 // rusted iron pipe
            : mapId === 'cloudcore'
              ? 0xe0d2eb
              : mapId === 'library'
                ? 0x9c7f4d
                : 0x6c757d,
    roughness: mapId === 'granny_cellar' ? 0.68 : 0.32,
    metalness: mapId === 'granny_cellar' ? 0.62 : 0.82,
  });

  const propPrimaryColor =
    mapId === 'granny1'
      ? 0x52341e // aged dark mahogany wood
      : mapId === 'granny2'
        ? 0x3b484d // weathered coastal slate cabinet
        : mapId === 'granny_cellar'
          ? 0x5c462e // damp pine crate
          : mapId === 'backrooms'
            ? 0xbda853
            : mapId === 'poolrooms'
              ? 0xd6eef0
              : mapId === 'cloudcore'
                ? 0xc4b0d9
                : mapId === 'arcade'
                  ? 0x281c45
                  : mapId === 'subway'
                    ? 0x4e585a
                    : mapId === 'library'
                      ? 0x4b321e
                      : mapId === 'bunker'
                        ? 0x2a3534
                        : mapId === 'school'
                          ? 0x4b5c58
                          : mapId === 'supermarket'
                            ? 0x5c646d
                            : mapId === 'parking'
                              ? 0x4f4c46
                              : mapId === 'hospital'
                                ? 0x6b7c7b
                                : 0x3f3a3e;

  const propSecondaryColor =
    mapId === 'granny1'
      ? 0x7c7465 // dusty tablecloth / linen
      : mapId === 'granny2'
        ? 0x6e553b // weathered dock barrel wood
        : mapId === 'granny_cellar'
          ? 0x4a3126 // rusted iron drum/band
          : mapId === 'backrooms'
            ? 0x6b5f2a
            : mapId === 'poolrooms'
              ? 0x4aa3ad
              : mapId === 'cloudcore'
                ? 0xd98eb5
                : mapId === 'arcade'
                  ? 0xff3ea5
                  : mapId === 'subway'
                    ? 0xc79222
                    : mapId === 'library'
                      ? 0x875637
                      : mapId === 'bunker'
                        ? 0x36e0ad
                        : mapId === 'school'
                          ? 0x634b35
                          : mapId === 'supermarket'
                            ? 0x7c3b36
                            : mapId === 'parking'
                              ? 0x2f2f31
                              : mapId === 'hospital'
                                ? 0x425154
                                : 0x262426;

  const propPrimary = new THREE.MeshStandardMaterial({
    color: propPrimaryColor,
    bumpMap: wallBump,
    bumpScale: 0.025,
    roughness: mapId === 'poolrooms' ? 0.3 : mapId === 'granny1' ? 0.68 : 0.58,
    metalness: mapId === 'school' || mapId === 'supermarket' || mapId === 'bunker' ? 0.45 : 0.1,
  });

  const propSecondary = new THREE.MeshStandardMaterial({
    color: propSecondaryColor,
    roughness: 0.78,
    metalness: mapId === 'granny_cellar' ? 0.45 : 0.12,
  });

  const hazard = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: hazardMap,
    roughness: 0.62,
    metalness: 0.12,
  });

  const tubeColor =
    mapId === 'granny1'
      ? 0xffd28c // warm dim incandescent bulb
      : mapId === 'granny2'
        ? 0xcbdde6 // cold coastal bulb
        : mapId === 'granny_cellar'
          ? 0xffb36b // rusty cellar cage bulb
          : mapId === 'backrooms'
            ? 0xff1c1c
            : mapId === 'poolrooms'
              ? 0xf0ffff
              : mapId === 'cloudcore'
                ? 0xffd1ea
                : mapId === 'arcade'
                  ? 0xff80e5
                  : mapId === 'subway'
                    ? 0xd8f5ea
                    : mapId === 'library'
                      ? 0xffd48f
                      : mapId === 'bunker'
                        ? 0x8effdc
                        : mapId === 'parking'
                          ? 0xffcf87
                          : mapId === 'hospital'
                            ? 0xf4fffc
                            : mapId === 'maze'
                              ? 0xffcbb0
                              : 0xe6f2dc;

  const emissiveTube = new THREE.MeshStandardMaterial({
    color: mapId === 'backrooms' ? 0xff7070 : tubeColor,
    emissive: tubeColor,
    emissiveIntensity:
      mapId === 'granny1' || mapId === 'granny2' || mapId === 'granny_cellar'
        ? 1.55
        : mapId === 'backrooms'
          ? 3.4
          : mapId === 'poolrooms' || mapId === 'arcade' || mapId === 'hospital'
            ? 2.25
            : 1.9,
    roughness: 0.25,
    metalness: 0.0,
  });

  const emissiveExit = new THREE.MeshStandardMaterial({
    color: 0xff3b3b,
    emissive: 0xd92632,
    emissiveIntensity: 2.1,
    roughness: 0.3,
    metalness: 0.1,
  });

  const contactShadow = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: mapId === 'poolrooms' ? 0.35 : 0.58,
  });

  disposables.push(
    floorMap,
    wallMap,
    ceilMap,
    hazardMap,
    shadowTex,
    floor,
    wall,
    ceiling,
    trim,
    metal,
    propPrimary,
    propSecondary,
    hazard,
    emissiveTube,
    emissiveExit,
    contactShadow,
  );

  return {
    floor,
    wall,
    ceiling,
    trim,
    metal,
    propPrimary,
    propSecondary,
    hazard,
    emissiveTube,
    emissiveExit,
    contactShadow,
    disposables,
  };
}
