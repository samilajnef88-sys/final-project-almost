import * as THREE from 'three';
import type { MapId } from '../types/game';

export type PaintingId =
  | 'mona_lisa'
  | 'starry_night'
  | 'the_scream'
  | 'pearl_earring'
  | 'american_gothic'
  | 'backrooms_poster';

export interface PaintingLibrary {
  materials: Map<PaintingId, THREE.MeshStandardMaterial>;
  frameGold: THREE.MeshStandardMaterial;
  frameDark: THREE.MeshStandardMaterial;
  matteBoard: THREE.MeshStandardMaterial;
  rugMaterials: THREE.MeshStandardMaterial[];
  sconceBrass: THREE.MeshStandardMaterial;
  sconceBulb: THREE.MeshStandardMaterial;
  disposables: Array<THREE.Texture | THREE.Material>;
}

function drawMonaLisa(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  // Misty golden-olive Italian valley backdrop
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#5a6e5a');
  bg.addColorStop(0.32, '#7d8259');
  bg.addColorStop(0.55, '#4b452f');
  bg.addColorStop(1, '#1d1610');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Winding misty hills & river valley
  ctx.fillStyle = 'rgba(54,68,52,0.7)';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.42);
  ctx.quadraticCurveTo(w * 0.25, h * 0.3, w * 0.5, h * 0.44);
  ctx.quadraticCurveTo(w * 0.78, h * 0.32, w, h * 0.46);
  ctx.lineTo(w, h * 0.65);
  ctx.lineTo(0, h * 0.65);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(130,148,125,0.45)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(w * 0.08, h * 0.48);
  ctx.bezierCurveTo(w * 0.22, h * 0.42, w * 0.14, h * 0.54, w * 0.28, h * 0.58);
  ctx.stroke();

  // Dark Renaissance gown & flowing shoulders
  ctx.fillStyle = '#1b1612';
  ctx.beginPath();
  ctx.moveTo(w * 0.14, h);
  ctx.quadraticCurveTo(w * 0.22, h * 0.58, w * 0.5, h * 0.54);
  ctx.quadraticCurveTo(w * 0.78, h * 0.58, w * 0.86, h);
  ctx.closePath();
  ctx.fill();

  // Warm folded olive-ochre sleeve drapery
  ctx.fillStyle = '#4c3e26';
  ctx.beginPath();
  ctx.ellipse(w * 0.33, h * 0.79, w * 0.14, h * 0.13, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(w * 0.67, h * 0.78, w * 0.12, h * 0.13, 0.22, 0, Math.PI * 2);
  ctx.fill();

  // Neck & decolletage sfumato shading
  const skin = ctx.createRadialGradient(w * 0.5, h * 0.35, 8, w * 0.5, h * 0.4, w * 0.26);
  skin.addColorStop(0, '#e2be8a');
  skin.addColorStop(0.55, '#c49764');
  skin.addColorStop(1, '#7c5634');
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.moveTo(w * 0.38, h * 0.48);
  ctx.lineTo(w * 0.62, h * 0.48);
  ctx.lineTo(w * 0.66, h * 0.63);
  ctx.quadraticCurveTo(w * 0.5, h * 0.67, w * 0.34, h * 0.63);
  ctx.closePath();
  ctx.fill();

  // Hair & dark translucent veil framing head
  ctx.fillStyle = '#18110c';
  ctx.beginPath();
  ctx.ellipse(w * 0.5, h * 0.33, w * 0.23, h * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(w * 0.29, h * 0.34, w * 0.09, h * 0.28);
  ctx.fillRect(w * 0.62, h * 0.34, w * 0.09, h * 0.28);

  // Face oval
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.ellipse(w * 0.5, h * 0.34, w * 0.145, h * 0.15, 0, 0, Math.PI * 2);
  ctx.fill();

  // Subtle shadowed eye sockets & dark attentive eyes
  ctx.fillStyle = 'rgba(72,46,24,0.45)';
  ctx.beginPath();
  ctx.ellipse(w * 0.44, h * 0.315, w * 0.042, h * 0.022, 0, 0, Math.PI * 2);
  ctx.ellipse(w * 0.56, h * 0.315, w * 0.042, h * 0.022, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1c120b';
  ctx.beginPath();
  ctx.arc(w * 0.445, h * 0.315, w * 0.015, 0, Math.PI * 2);
  ctx.arc(w * 0.555, h * 0.315, w * 0.015, 0, Math.PI * 2);
  ctx.fill();

  // Soft nose bridge highlight & shadow
  ctx.strokeStyle = 'rgba(85,54,28,0.55)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(w * 0.5, h * 0.315);
  ctx.quadraticCurveTo(w * 0.485, h * 0.365, w * 0.5, h * 0.382);
  ctx.stroke();

  // Iconic subtle enigmatic smile
  ctx.strokeStyle = '#5c311f';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(w * 0.45, h * 0.415);
  ctx.quadraticCurveTo(w * 0.5, h * 0.432, w * 0.552, h * 0.411);
  ctx.stroke();

  // Folded hands resting gently across waist
  ctx.fillStyle = '#cca16d';
  ctx.beginPath();
  ctx.ellipse(w * 0.48, h * 0.85, w * 0.14, h * 0.048, -0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(w * 0.52, h * 0.88, w * 0.13, h * 0.045, 0.1, 0, Math.PI * 2);
  ctx.fill();
}

function drawStarryNight(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  // Deep ultramarine twilight sky
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.78);
  sky.addColorStop(0, '#0f2352');
  sky.addColorStop(0.55, '#1d4487');
  sky.addColorStop(1, '#3266a8');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Impasto horizontal wind streaks across sky
  const colors = ['#4b86c7', '#89b9df', '#d9ecff', '#1c407f', '#f4d975'];
  for (let i = 0; i < 48; i++) {
    const sy = (i * 17) % (h * 0.65);
    const sx = (i * 43) % w;
    const len = 36 + (i % 5) * 18;
    ctx.strokeStyle = colors[i % colors.length];
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 4 + (i % 3) * 2.5;
    ctx.beginPath();
    ctx.moveTo(sx - len * 0.4, sy);
    ctx.quadraticCurveTo(sx, sy + (i % 2 === 0 ? -16 : 16), sx + len * 0.6, sy - 4);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Big iconic central swirling vortex eddy
  const drawSwirl = (cx: number, cy: number, maxR: number, colA: string, colB: string) => {
    for (let r = maxR; r > 6; r -= 7) {
      ctx.strokeStyle = r % 14 === 0 ? colA : colB;
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.arc(cx, cy, r, r * 0.15, r * 0.15 + Math.PI * 1.55);
      ctx.stroke();
    }
  };
  drawSwirl(w * 0.46, h * 0.34, w * 0.2, '#78b1e2', '#e4f0ff');
  drawSwirl(w * 0.72, h * 0.42, w * 0.12, '#5a94d1', '#b7dcf7');

  // Glowing golden stars with concentric halo rings
  const stars = [
    [0.24, 0.14, 16],
    [0.36, 0.24, 12],
    [0.54, 0.12, 18],
    [0.64, 0.25, 13],
    [0.14, 0.28, 11],
  ];
  for (const [fx, fy, sr] of stars) {
    const gx = w * fx;
    const gy = h * fy;
    ctx.fillStyle = 'rgba(247,219,102,0.28)';
    ctx.beginPath();
    ctx.arc(gx, gy, sr * 1.85, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fae178';
    ctx.beginPath();
    ctx.arc(gx, gy, sr * 0.72, 0, Math.PI * 2);
    ctx.fill();
  }

  // Luminous golden crescent moon upper right
  const mx = w * 0.84;
  const my = h * 0.16;
  ctx.fillStyle = 'rgba(255,212,72,0.3)';
  ctx.beginPath();
  ctx.arc(mx, my, w * 0.13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffda57';
  ctx.beginPath();
  ctx.arc(mx, my, w * 0.085, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1b3f80';
  ctx.beginPath();
  ctx.arc(mx - w * 0.032, my - h * 0.015, w * 0.068, 0, Math.PI * 2);
  ctx.fill();

  // Rolling dark indigo Alpilles hills
  ctx.fillStyle = '#182b47';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.68);
  ctx.quadraticCurveTo(w * 0.25, h * 0.56, w * 0.55, h * 0.66);
  ctx.quadraticCurveTo(w * 0.82, h * 0.54, w, h * 0.64);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();

  // Village roofs & glowing warm windows + tall church steeple
  ctx.fillStyle = '#0e1726';
  ctx.fillRect(w * 0.28, h * 0.76, w * 0.58, h * 0.24);
  ctx.fillStyle = '#f2c94c';
  for (let i = 0; i < 14; i++) {
    ctx.fillRect(w * 0.31 + i * (w * 0.04), h * (0.79 + (i % 3) * 0.045), 6, 8);
  }
  ctx.fillStyle = '#141e2e';
  ctx.beginPath();
  ctx.moveTo(w * 0.54, h * 0.82);
  ctx.lineTo(w * 0.57, h * 0.52);
  ctx.lineTo(w * 0.6, h * 0.82);
  ctx.closePath();
  ctx.fill();

  // Iconic dark flame-like foreground cypress tree on the left
  ctx.fillStyle = '#091112';
  ctx.beginPath();
  ctx.moveTo(w * 0.06, h);
  ctx.bezierCurveTo(w * 0.02, h * 0.62, w * 0.16, h * 0.42, w * 0.12, h * 0.1);
  ctx.bezierCurveTo(w * 0.22, h * 0.32, w * 0.22, h * 0.68, w * 0.24, h);
  ctx.closePath();
  ctx.fill();
}

function drawTheScream(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  // Fiery sunset bands (red, burnt orange, yellow)
  const bands = ['#8f1d14', '#c93818', '#e66c22', '#f2a43a', '#e8c456'];
  for (let i = 0; i < bands.length; i++) {
    ctx.fillStyle = bands[i];
    ctx.beginPath();
    ctx.moveTo(0, (i / bands.length) * h * 0.45);
    ctx.bezierCurveTo(
      w * 0.3,
      (i / bands.length) * h * 0.45 + Math.sin(i) * 20,
      w * 0.7,
      (i / bands.length) * h * 0.45 - Math.cos(i) * 24,
      w,
      (i / bands.length) * h * 0.45 + 10,
    );
    ctx.lineTo(w, h * 0.52);
    ctx.lineTo(0, h * 0.52);
    ctx.closePath();
    ctx.fill();
  }

  // Dark swirling fjord bay
  ctx.fillStyle = '#1b3145';
  ctx.fillRect(0, h * 0.45, w, h * 0.55);
  ctx.strokeStyle = '#365f7a';
  ctx.lineWidth = 8;
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo(w * 0.3, h * (0.48 + i * 0.045));
    ctx.quadraticCurveTo(w * 0.55, h * (0.45 + i * 0.045), w, h * (0.52 + i * 0.04));
    ctx.stroke();
  }

  // Diagonal wooden bridge planks & railing
  ctx.fillStyle = '#6e4926';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.56);
  ctx.lineTo(w * 0.92, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#3b2410';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.42);
  ctx.lineTo(w * 0.96, h * 0.95);
  ctx.moveTo(0, h * 0.49);
  ctx.lineTo(w * 0.92, h);
  ctx.stroke();

  // Iconic wide-eyed figure clutching face
  ctx.fillStyle = '#1a1e24';
  ctx.beginPath();
  ctx.ellipse(w * 0.5, h * 0.86, w * 0.14, h * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();

  // Curved hands pressed to cheeks
  ctx.fillStyle = '#d4b887';
  ctx.beginPath();
  ctx.ellipse(w * 0.38, h * 0.62, w * 0.045, h * 0.11, -0.22, 0, Math.PI * 2);
  ctx.ellipse(w * 0.62, h * 0.62, w * 0.045, h * 0.11, 0.22, 0, Math.PI * 2);
  ctx.fill();

  // Ghostly elongated head
  ctx.fillStyle = '#e0c696';
  ctx.beginPath();
  ctx.ellipse(w * 0.5, h * 0.56, w * 0.1, h * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();

  // Wide horrified eyes & iconic open O mouth
  ctx.fillStyle = '#121214';
  ctx.beginPath();
  ctx.ellipse(w * 0.46, h * 0.535, w * 0.018, h * 0.024, 0, 0, Math.PI * 2);
  ctx.ellipse(w * 0.54, h * 0.535, w * 0.018, h * 0.024, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(w * 0.5, h * 0.62, w * 0.032, h * 0.046, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawPearlEarring(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  // Deep chiaroscuro charcoal background
  const bg = ctx.createRadialGradient(w * 0.48, h * 0.38, 12, w * 0.5, h * 0.5, h * 0.72);
  bg.addColorStop(0, '#1f2429');
  bg.addColorStop(1, '#090b0d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Ochre wool coat & crisp white collar
  ctx.fillStyle = '#73572a';
  ctx.beginPath();
  ctx.moveTo(w * 0.16, h);
  ctx.quadraticCurveTo(w * 0.28, h * 0.58, w * 0.62, h * 0.58);
  ctx.lineTo(w * 0.88, h);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#e6e2d5';
  ctx.beginPath();
  ctx.ellipse(w * 0.54, h * 0.6, w * 0.14, h * 0.07, 0.25, 0, Math.PI * 2);
  ctx.fill();

  // Warm side-lit face
  const face = ctx.createRadialGradient(w * 0.44, h * 0.42, 6, w * 0.48, h * 0.44, w * 0.2);
  face.addColorStop(0, '#f2d3b1');
  face.addColorStop(0.7, '#d1a379');
  face.addColorStop(1, '#7d5439');
  ctx.fillStyle = face;
  ctx.beginPath();
  ctx.ellipse(w * 0.48, h * 0.43, w * 0.145, h * 0.155, -0.1, 0, Math.PI * 2);
  ctx.fill();

  // Iconic royal ultramarine turban + flowing gold tail
  ctx.fillStyle = '#1d56a8';
  ctx.beginPath();
  ctx.ellipse(w * 0.5, h * 0.29, w * 0.19, h * 0.135, 0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#d9b13b';
  ctx.beginPath();
  ctx.moveTo(w * 0.64, h * 0.28);
  ctx.quadraticCurveTo(w * 0.84, h * 0.44, w * 0.72, h * 0.78);
  ctx.lineTo(w * 0.62, h * 0.74);
  ctx.quadraticCurveTo(w * 0.68, h * 0.48, w * 0.58, h * 0.34);
  ctx.closePath();
  ctx.fill();

  // Expressive side glance eyes & parted lips
  ctx.fillStyle = '#241a15';
  ctx.beginPath();
  ctx.arc(w * 0.41, h * 0.405, w * 0.017, 0, Math.PI * 2);
  ctx.arc(w * 0.515, h * 0.412, w * 0.017, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#9e473c';
  ctx.beginPath();
  ctx.ellipse(w * 0.445, h * 0.5, w * 0.032, h * 0.014, 0, 0, Math.PI * 2);
  ctx.fill();

  // Luminous glowing pearl earring droplet!
  ctx.fillStyle = '#eef4f8';
  ctx.beginPath();
  ctx.arc(w * 0.605, h * 0.525, w * 0.032, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(w * 0.595, h * 0.513, w * 0.011, 0, Math.PI * 2);
  ctx.fill();
}

function drawBackroomsPoster(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = '#c8be96';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#383022';
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, w - 28, h - 28);
  ctx.fillStyle = '#9e2620';
  ctx.fillRect(28, 30, w - 56, 52);
  ctx.fillStyle = '#f5eedc';
  ctx.font = 'bold 28px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('WARNING', w / 2, 66);
  ctx.fillStyle = '#242018';
  ctx.font = 'bold 18px monospace';
  ctx.fillText('DO NOT', w / 2, h * 0.42);
  ctx.fillText('LOOK BACK', w / 2, h * 0.52);
  ctx.fillStyle = '#5e523a';
  ctx.fillRect(w * 0.2, h * 0.64, w * 0.6, 5);
  ctx.font = '14px monospace';
  ctx.fillText('IF YOU HEAR IT', w / 2, h * 0.74);
  ctx.fillText('IT ALREADY SAW YOU', w / 2, h * 0.82);
}

function createPaintingTexture(id: PaintingId): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 320;
  const ctx = c.getContext('2d')!;
  if (id === 'mona_lisa') drawMonaLisa(ctx, c.width, c.height);
  else if (id === 'starry_night') drawStarryNight(ctx, c.width, c.height);
  else if (id === 'the_scream') drawTheScream(ctx, c.width, c.height);
  else if (id === 'pearl_earring') drawPearlEarring(ctx, c.width, c.height);
  else drawBackroomsPoster(ctx, c.width, c.height);

  // Subtle aged museum varnish vignette
  const vig = ctx.createRadialGradient(c.width / 2, c.height / 2, c.width * 0.28, c.width / 2, c.height / 2, c.height * 0.65);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(18,12,6,0.44)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, c.width, c.height);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createRugTexture(variant: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 384;
  const ctx = c.getContext('2d')!;
  const base = variant === 0 ? '#5b1a1c' : '#243547';
  const border = variant === 0 ? '#b89448' : '#a88f5c';
  const inner = variant === 0 ? '#3a1012' : '#182330';

  ctx.fillStyle = base;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = border;
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, c.width - 28, c.height - 28);
  ctx.strokeStyle = '#d4bd82';
  ctx.lineWidth = 3;
  ctx.strokeRect(28, 28, c.width - 56, c.height - 56);
  ctx.fillStyle = inner;
  ctx.fillRect(42, 42, c.width - 84, c.height - 84);

  // Central diamond medallion
  ctx.fillStyle = border;
  ctx.beginPath();
  ctx.moveTo(c.width / 2, c.height * 0.3);
  ctx.lineTo(c.width * 0.72, c.height * 0.5);
  ctx.lineTo(c.width / 2, c.height * 0.7);
  ctx.lineTo(c.width * 0.28, c.height * 0.5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = base;
  ctx.beginPath();
  ctx.moveTo(c.width / 2, c.height * 0.38);
  ctx.lineTo(c.width * 0.62, c.height * 0.5);
  ctx.lineTo(c.width / 2, c.height * 0.62);
  ctx.lineTo(c.width * 0.38, c.height * 0.5);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function getMapPaintingPalette(mapId: MapId): PaintingId[] {
  if (mapId === 'granny1' || mapId === 'granny2' || mapId === 'library') {
    return ['mona_lisa', 'starry_night', 'the_scream', 'pearl_earring'];
  }
  if (mapId === 'granny_cellar') {
    return ['the_scream', 'mona_lisa', 'backrooms_poster', 'pearl_earring'];
  }
  if (mapId === 'poolrooms' || mapId === 'cloudcore' || mapId === 'arcade') {
    return ['starry_night', 'the_scream', 'pearl_earring', 'mona_lisa'];
  }
  return ['backrooms_poster', 'the_scream', 'starry_night', 'mona_lisa'];
}

export function createPaintingLibrary(): PaintingLibrary {
  const disposables: Array<THREE.Texture | THREE.Material> = [];
  const materials = new Map<PaintingId, THREE.MeshStandardMaterial>();
  const ids: PaintingId[] = [
    'mona_lisa',
    'starry_night',
    'the_scream',
    'pearl_earring',
    'backrooms_poster',
  ];

  for (const id of ids) {
    const tex = createPaintingTexture(id);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.58,
      metalness: 0.08,
    });
    materials.set(id, mat);
    disposables.push(tex, mat);
  }

  const frameGold = new THREE.MeshStandardMaterial({
    color: 0xa88438,
    roughness: 0.36,
    metalness: 0.78,
  });
  const frameDark = new THREE.MeshStandardMaterial({
    color: 0x2b1d12,
    roughness: 0.62,
    metalness: 0.14,
  });
  const matteBoard = new THREE.MeshStandardMaterial({
    color: 0xd6ccb6,
    roughness: 0.85,
    metalness: 0.02,
  });
  const sconceBrass = new THREE.MeshStandardMaterial({
    color: 0x8f7136,
    roughness: 0.42,
    metalness: 0.74,
  });
  const sconceBulb = new THREE.MeshStandardMaterial({
    color: 0xfff0c2,
    emissive: 0xffb74d,
    emissiveIntensity: 1.5,
    roughness: 0.25,
  });

  const rugMaterials: THREE.MeshStandardMaterial[] = [];
  for (let v = 0; v < 2; v++) {
    const rt = createRugTexture(v);
    const rm = new THREE.MeshStandardMaterial({
      map: rt,
      roughness: 0.94,
      metalness: 0.02,
    });
    rugMaterials.push(rm);
    disposables.push(rt, rm);
  }

  disposables.push(frameGold, frameDark, matteBoard, sconceBrass, sconceBulb);

  return {
    materials,
    frameGold,
    frameDark,
    matteBoard,
    rugMaterials,
    sconceBrass,
    sconceBulb,
    disposables,
  };
}
