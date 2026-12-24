import * as THREE from 'three';
import type { WeaponId } from '../types/game';

/**
 * Procedural 3D PBR first-person weapon viewmodels WITH realistic tactical arms & hands.
 * Features rolled sleeves reaching off-screen, tapered forearms, tactical wristwatch on
 * the left wrist, fingerless armored gloves, articulated curved fingers wrapped around
 * grips/forends, glowing reflex/holo/scope optics, moving slide/pump/bolt nodes,
 * and layered muzzle flash meshes.
 */

export interface WeaponViewModel {
  id: WeaponId;
  root: THREE.Group;
  movingPart: THREE.Object3D; // slide / pump / bolt / cylinder
  movingRestZ: number;
  muzzlePoint: THREE.Object3D;
  muzzleFlashGroup: THREE.Group;
  muzzleFlashLight: THREE.PointLight;
  silencerMesh: THREE.Group | null;
  silencerLength: number;
  hipPos: THREE.Vector3;
  adsPos: THREE.Vector3;
  hipRot: THREE.Euler;
  adsRot: THREE.Euler;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTex(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  maxAniso: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.max(1, maxAniso);
  tex.needsUpdate = true;
  return tex;
}

/** Rich figured American walnut wood grain (albedo + bump + roughness) for shotgun stock & forend. */
function createWalnutPbrMaps(maxAniso: number) {
  const W = 256;
  const H = 128;
  const [albedoC, actx] = makeCanvas(W, H);
  const [bumpC, bctx] = makeCanvas(W, H);
  const [roughC, rctx] = makeCanvas(W, H);

  actx.fillStyle = '#532c14';
  actx.fillRect(0, 0, W, H);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, W, H);
  rctx.fillStyle = '#8a8a8a';
  rctx.fillRect(0, 0, W, H);

  // Layered flowing cathedral wood rings
  for (let y = 0; y < H; y++) {
    const ny = y / H;
    for (let x = 0; x < W; x += 2) {
      const nx = x / W;
      const warp =
        Math.sin(nx * 6.2 + ny * 2.1) * 0.14 +
        Math.sin(nx * 14.5 - ny * 4.8) * 0.045 +
        Math.cos(nx * 3.1 + ny * 7.2) * 0.09;
      const ring = Math.sin((ny + warp) * 58) * 0.5 + 0.5;
      const pore = ((Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1 + 1) % 1;
      const fine = Math.sin(ny * 210 + nx * 18) * 0.5 + 0.5;
      const dark = ring * 0.62 + fine * 0.2 + pore * 0.18;

      const r = Math.round(44 + dark * 82);
      const g = Math.round(22 + dark * 44);
      const b = Math.round(10 + dark * 22);
      actx.fillStyle = `rgb(${r},${g},${b})`;
      actx.fillRect(x, y, 2, 1);

      const bv = Math.round(92 + dark * 105 - (pore > 0.9 ? 42 : 0));
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bctx.fillRect(x, y, 2, 1);

      const rv = Math.round(108 + (1 - ring) * 62 + (pore > 0.88 ? 40 : 0));
      rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rctx.fillRect(x, y, 2, 1);
    }
  }

  // Subtle oiled wood scuff streaks
  actx.strokeStyle = 'rgba(18, 8, 3, 0.22)';
  for (let i = 0; i < 42; i++) {
    const sy = ((i * 53) % H);
    const sx = ((i * 97) % W);
    actx.lineWidth = 1;
    actx.beginPath();
    actx.moveTo(sx, sy);
    actx.lineTo(sx + 28 + (i % 5) * 14, sy + (i % 3) - 1);
    actx.stroke();
  }

  return {
    map: finalizeTex(albedoC, true, maxAniso, 1, 1),
    bumpMap: finalizeTex(bumpC, false, maxAniso, 1, 1),
    roughnessMap: finalizeTex(roughC, false, maxAniso, 1, 1),
  };
}

/** Parkerized gunmetal / brushed blued steel (albedo + bump + roughness) with realistic wear & micro-scratches. */
function createParkerizedSteelMaps(maxAniso: number, baseShade = 48) {
  const S = 256;
  const [albedoC, actx] = makeCanvas(S, S);
  const [bumpC, bctx] = makeCanvas(S, S);
  const [roughC, rctx] = makeCanvas(S, S);

  actx.fillStyle = `rgb(${baseShade},${baseShade + 3},${baseShade + 8})`;
  actx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, S, S);
  rctx.fillStyle = '#686868';
  rctx.fillRect(0, 0, S, S);

  // Fine horizontal CNC/brushing grain + parkerized phosphate speckle
  for (let y = 0; y < S; y += 2) {
    const brush = Math.sin(y * 0.9) * 5 + Math.cos(y * 3.1) * 3;
    const tone = Math.max(18, Math.min(180, Math.round(baseShade + brush)));
    actx.fillStyle = `rgb(${tone},${tone + 3},${tone + 8})`;
    actx.fillRect(0, y, S, 2);

    const rv = Math.max(60, Math.min(180, Math.round(108 - brush * 2.2)));
    rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rctx.fillRect(0, y, S, 2);
  }

  for (let i = 0; i < 1800; i++) {
    const px = Math.floor((((Math.sin(i * 12.9898) * 43758.5453) % 1) + 1) % 1 * S);
    const py = Math.floor((((Math.sin(i * 78.233) * 43758.5453) % 1) + 1) % 1 * S);
    const delta = (i % 7) - 3;
    const v = Math.max(16, Math.min(220, baseShade + delta * 3));
    actx.fillStyle = `rgba(${v},${v + 2},${v + 6},0.45)`;
    actx.fillRect(px, py, 2, 2);
    const bv = 128 + delta * 12;
    bctx.fillStyle = `rgba(${bv},${bv},${bv},0.45)`;
    bctx.fillRect(px, py, 2, 2);
  }

  // Subtle metallic wear scratches along receiver edges
  for (let i = 0; i < 70; i++) {
    const sx = ((i * 83) % S);
    const sy = ((i * 139) % S);
    const len = 16 + (i % 6) * 14;
    const angle = ((i % 9) - 4) * 0.08;
    const ex = sx + Math.cos(angle) * len;
    const ey = sy + Math.sin(angle) * len;
    actx.strokeStyle = i % 3 === 0 ? 'rgba(175,186,200,0.22)' : 'rgba(20,24,30,0.26)';
    actx.lineWidth = 1;
    actx.beginPath();
    actx.moveTo(sx, sy);
    actx.lineTo(ex, ey);
    actx.stroke();

    bctx.strokeStyle = 'rgba(210,210,210,0.3)';
    bctx.beginPath();
    bctx.moveTo(sx, sy);
    bctx.lineTo(ex, ey);
    bctx.stroke();

    rctx.strokeStyle = 'rgba(55,55,55,0.45)';
    rctx.beginPath();
    rctx.moveTo(sx, sy);
    rctx.lineTo(ex, ey);
    rctx.stroke();
  }

  return {
    map: finalizeTex(albedoC, true, maxAniso, 1, 1),
    bumpMap: finalizeTex(bumpC, false, maxAniso, 1, 1),
    roughnessMap: finalizeTex(roughC, false, maxAniso, 1, 1),
  };
}

/** Perforated stainless heat-shield texture with crisp ventilation hole cutouts. */
function createHeatShieldMaps(maxAniso: number) {
  const W = 256;
  const H = 512;
  const [albedoC, actx] = makeCanvas(W, H);
  const [alphaC, lctx] = makeCanvas(W, H);

  // Brushed gun-chrome metallic base
  const grad = actx.createLinearGradient(0, 0, W, 0);
  grad.addColorStop(0, '#5a6169');
  grad.addColorStop(0.28, '#9fa8b4');
  grad.addColorStop(0.5, '#cbd4df');
  grad.addColorStop(0.72, '#9fa8b4');
  grad.addColorStop(1, '#4f555d');
  actx.fillStyle = grad;
  actx.fillRect(0, 0, W, H);

  // Longitudinal brushed lines
  for (let x = 0; x < W; x += 2) {
    const shade = (Math.sin(x * 1.4) * 14) | 0;
    actx.fillStyle = shade > 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';
    actx.fillRect(x, 0, 1, H);
  }

  lctx.fillStyle = '#ffffff';
  lctx.fillRect(0, 0, W, H);

  // Stamp staggered ventilation holes cleanly through alpha map + beveled dark rims on albedo
  const cols = 5;
  const rows = 11;
  for (let r = 0; r < rows; r++) {
    const cy = 28 + r * ((H - 56) / (rows - 1));
    const offset = r % 2 === 0 ? 0 : (W / cols) * 0.5;
    for (let c = 0; c < cols; c++) {
      const cx = 26 + c * ((W - 52) / (cols - 1)) + offset * 0.45;
      if (cx < 20 || cx > W - 20) continue;
      // Dark beveled hole rim
      actx.fillStyle = '#1b1f26';
      actx.beginPath();
      actx.arc(cx, cy, 13, 0, Math.PI * 2);
      actx.fill();
      actx.strokeStyle = 'rgba(235,242,250,0.55)';
      actx.lineWidth = 1.5;
      actx.beginPath();
      actx.arc(cx, cy, 13.5, Math.PI * 0.15, Math.PI * 0.95);
      actx.stroke();

      lctx.fillStyle = '#000000';
      lctx.beginPath();
      lctx.arc(cx, cy, 10.5, 0, Math.PI * 2);
      lctx.fill();
    }
  }

  return {
    map: finalizeTex(albedoC, true, maxAniso, 1, 1),
    alphaMap: finalizeTex(alphaC, false, maxAniso, 1, 1),
  };
}

/** Crisp diamond checkering bump map for shotgun pump forend. */
function createCheckeringBumpMap(maxAniso: number): THREE.CanvasTexture {
  const S = 256;
  const [c, ctx] = makeCanvas(S, S);
  ctx.fillStyle = '#383838';
  ctx.fillRect(0, 0, S, S);
  const step = 16;
  ctx.strokeStyle = '#ececec';
  ctx.lineWidth = 3;
  for (let i = -S; i < S * 2; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + S, S);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(i + S, 0);
    ctx.lineTo(i, S);
    ctx.stroke();
  }
  return finalizeTex(c, false, maxAniso, 2, 1);
}

interface SharedWeaponMaps {
  steel: ReturnType<typeof createParkerizedSteelMaps>;
  darkSteel: ReturnType<typeof createParkerizedSteelMaps>;
  receiverSteel: ReturnType<typeof createParkerizedSteelMaps>;
  walnut: ReturnType<typeof createWalnutPbrMaps>;
  checker: THREE.CanvasTexture;
  heatShield: ReturnType<typeof createHeatShieldMaps>;
}
let _sharedWeaponMaps: SharedWeaponMaps | null = null;
function getSharedWeaponMaps(maxAniso: number): SharedWeaponMaps {
  if (!_sharedWeaponMaps) {
    _sharedWeaponMaps = {
      steel: createParkerizedSteelMaps(maxAniso, 60),
      darkSteel: createParkerizedSteelMaps(maxAniso, 34),
      receiverSteel: createParkerizedSteelMaps(maxAniso, 64),
      walnut: createWalnutPbrMaps(maxAniso),
      checker: createCheckeringBumpMap(maxAniso),
      heatShield: createHeatShieldMaps(maxAniso),
    };
  }
  return _sharedWeaponMaps;
}

export function buildWeaponViewModel(id: WeaponId, maxAniso = 4): WeaponViewModel {
  const root = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // Shared procedural PBR weapon surface maps cached once across all weapons (never disposed per viewmodel)
  const maps = getSharedWeaponMaps(maxAniso);
  const sharedSteel = maps.steel;
  const sharedDarkSteel = maps.darkSteel;
  const sharedWalnut = maps.walnut;
  const sharedChecker = maps.checker;

  // Weapon PBR materials
  const gunMetal = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: sharedSteel.map,
      bumpMap: sharedSteel.bumpMap,
      bumpScale: 0.0024,
      roughnessMap: sharedSteel.roughnessMap,
      roughness: 0.42,
      metalness: 0.84,
    }),
  );
  const darkSteel = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: sharedDarkSteel.map,
      bumpMap: sharedDarkSteel.bumpMap,
      bumpScale: 0.0026,
      roughnessMap: sharedDarkSteel.roughnessMap,
      roughness: 0.48,
      metalness: 0.78,
    }),
  );
  const chrome = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xbac4d1, roughness: 0.19, metalness: 0.94 }),
  );
  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xc2983f, roughness: 0.3, metalness: 0.88 }),
  );
  const polymer = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e2126,
      bumpMap: sharedChecker,
      bumpScale: 0.006,
      roughness: 0.78,
      metalness: 0.1,
    }),
  );
  const oliveChassis = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x425036,
      bumpMap: sharedDarkSteel.bumpMap,
      bumpScale: 0.002,
      roughness: 0.72,
      metalness: 0.14,
    }),
  );
  const woodStock = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: sharedWalnut.map,
      bumpMap: sharedWalnut.bumpMap,
      bumpScale: 0.008,
      roughnessMap: sharedWalnut.roughnessMap,
      roughness: 0.66,
      metalness: 0.05,
    }),
  );
  const boreBlackMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x050607, roughness: 0.96, metalness: 0.0 }),
  );

  // Realistic human hand & tactical sleeve PBR materials (low envMapIntensity avoids washed-out skin glare)
  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x8f6043, roughness: 0.9, metalness: 0.01, envMapIntensity: 0.22 }),
  );
  const skinShadowMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x6c452e, roughness: 0.93, metalness: 0.01, envMapIntensity: 0.18 }),
  );
  const sleeveMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1a201f, roughness: 0.95, metalness: 0.03, envMapIntensity: 0.25 }),
  );
  const gloveMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.88, metalness: 0.08, envMapIntensity: 0.35 }),
  );
  const knuckleMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x0f1114, roughness: 0.42, metalness: 0.32 }),
  );
  const watchDialMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0x3ba88d }),
  );

  const opticColor =
    id === 'smg'
      ? 0x38e8ff
      : id === 'shotgun'
        ? 0xff7043
        : id === 'rifle'
          ? 0x4ade80
          : id === 'sniper'
            ? 0xa3e635
            : id === 'lmg'
              ? 0xf97316
              : id === 'revolver'
                ? 0xffb347
                : 0xff3b47;

  const redDotMat = trackMat(new THREE.MeshBasicMaterial({ color: opticColor }));
  const glassMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: id === 'sniper' ? 0x2b627d : opticColor,
      transparent: true,
      opacity: id === 'sniper' ? 0.44 : 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );

  /**
   * Builds a sculpted first-person tactical hand + forearm + rolled sleeve.
   * Local origin sits at the palm center gripping the weapon.
   */
  const buildTacticalArm = (opts: {
    side: 'left' | 'right';
    palmPos: THREE.Vector3;
    palmRot: THREE.Euler;
    forearmDir: THREE.Vector3; // unit/scaled vector pointing back toward player shoulder
    fingerCurl?: number;
    hasWatch?: boolean;
  }): THREE.Group => {
    const arm = new THREE.Group();
    const { side, palmPos, palmRot, forearmDir, fingerCurl = 0.85, hasWatch = false } = opts;

    const hand = new THREE.Group();
    hand.position.copy(palmPos);
    hand.rotation.copy(palmRot);

    // Glove-covered palm body
    const palm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.056, 0.068, 0.072)), gloveMat);
    hand.add(palm);

    // Molded carbon knuckle guard bar
    const knuckle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.058, 0.018, 0.024)), knuckleMat);
    knuckle.position.set(side === 'right' ? 0.016 : -0.016, 0.024, -0.024);
    hand.add(knuckle);

    // Wrist cuff linking palm to forearm
    const cuff = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.032, 0.034, 0.045, 10)), gloveMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.set(0, -0.004, 0.046);
    hand.add(cuff);

    // 4 articulated skin-toned fingers curving around the grip / forend
    for (let i = 0; i < 4; i++) {
      const fGroup = new THREE.Group();
      const yOff = 0.022 - i * 0.0155;
      const len = i === 1 ? 0.044 : i === 3 ? 0.034 : 0.04;
      fGroup.position.set(side === 'right' ? 0.02 : -0.02, yOff, -0.032);
      const prox = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.0072, 0.008, len * 0.65, 6)), skinMat);
      prox.rotation.z = side === 'right' ? Math.PI / 2 : -Math.PI / 2;
      prox.rotation.y = side === 'right' ? fingerCurl * 0.45 : -fingerCurl * 0.45;
      prox.position.set(side === 'right' ? -0.014 : 0.014, 0, -0.008);
      fGroup.add(prox);

      const tip = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.0062, 0.0072, len * 0.52, 6)), skinShadowMat);
      tip.rotation.x = Math.PI / 2;
      tip.position.set(side === 'right' ? -0.03 : 0.03, 0, -0.004);
      fGroup.add(tip);
      hand.add(fGroup);
    }

    // Opposable skin thumb wrapping forward over grip/receiver
    const thumb = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.0085, 0.0105, 0.046, 6)), skinMat);
    thumb.rotation.x = Math.PI / 2 - 0.35;
    thumb.rotation.z = side === 'right' ? 0.35 : -0.35;
    thumb.position.set(side === 'right' ? -0.024 : 0.024, 0.032, -0.018);
    hand.add(thumb);

    arm.add(hand);

    // Forearm + Rolled Sleeve connecting cleanly back toward player's body
    const wristWorld = palmPos.clone().add(new THREE.Vector3(0, -0.008, 0.055));
    const endPoint = wristWorld.clone().add(forearmDir);
    const totalLen = wristWorld.distanceTo(endPoint);
    const skinLen = totalLen * 0.42;
    const sleeveLen = totalLen * 0.62;

    const dirNorm = endPoint.clone().sub(wristWorld).normalize();
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dirNorm);

    // Exposed forearm segment
    const forearm = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.031, 0.04, skinLen, 10)),
      skinMat,
    );
    forearm.position.copy(wristWorld.clone().addScaledVector(dirNorm, skinLen * 0.5));
    forearm.quaternion.copy(quat);
    arm.add(forearm);

    // Tactical wristwatch on left arm (aligned cleanly to forearm orientation)
    if (hasWatch) {
      const watchGroup = new THREE.Group();
      watchGroup.position.copy(wristWorld.clone().addScaledVector(dirNorm, 0.036));
      watchGroup.quaternion.copy(quat);
      const strap = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.0345, 0.0345, 0.022, 14)), gloveMat);
      watchGroup.add(strap);
      const bezel = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.015, 0.015, 0.01, 14)), darkSteel);
      bezel.rotation.x = Math.PI / 2;
      bezel.position.set(0, 0, -0.034);
      watchGroup.add(bezel);
      const dial = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.011, 12)), watchDialMat);
      dial.rotation.y = Math.PI;
      dial.position.set(0, 0, -0.04);
      watchGroup.add(dial);
      arm.add(watchGroup);
    }

    // Rolled tactical sleeve cuff
    const cuffRoll = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.042, 0.011, 8, 14)),
      sleeveMat,
    );
    cuffRoll.position.copy(wristWorld.clone().addScaledVector(dirNorm, skinLen * 0.96));
    const cuffQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dirNorm);
    cuffRoll.quaternion.copy(cuffQuat);
    arm.add(cuffRoll);

    // Upper sleeve extending far behind camera near plane so it never floats
    const sleeve = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.044, 0.064, sleeveLen, 10)),
      sleeveMat,
    );
    sleeve.position.copy(wristWorld.clone().addScaledVector(dirNorm, skinLen + sleeveLen * 0.45));
    sleeve.quaternion.copy(quat);
    arm.add(sleeve);

    return arm;
  };

  const movingGroup = new THREE.Group();
  let movingRestZ = 0;
  const muzzlePoint = new THREE.Object3D();
  let hipPos = new THREE.Vector3(0.24, -0.21, -0.44);
  let adsPos = new THREE.Vector3(0, -0.095, -0.34);
  const hipRot = id === 'shotgun' ? new THREE.Euler(0.014, 0.032, 0) : new THREE.Euler(0.012, -0.022, 0);
  const adsRot = new THREE.Euler(0, 0, 0);

  if (id === 'pistol') {
    const grip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.042, 0.13, 0.06)), polymer);
    grip.position.set(0, -0.055, 0.065);
    grip.rotation.x = 0.22;
    root.add(grip);

    const frame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.046, 0.042, 0.24)), darkSteel);
    frame.position.set(0, 0.01, -0.02);
    root.add(frame);

    const triggerGuard = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.018, 0.032, 0.06)), darkSteel);
    triggerGuard.position.set(0, -0.02, 0.008);
    root.add(triggerGuard);

    const rail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.036, 0.022, 0.1)), darkSteel);
    rail.position.set(0, -0.014, -0.09);
    root.add(rail);

    const laserModule = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.032, 0.024, 0.065)), gunMetal);
    laserModule.position.set(0, -0.032, -0.1);
    root.add(laserModule);

    // Beveled reciprocating slide with rear serrations & recessed dark muzzle bore
    const slide = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.048, 0.046, 0.245)), gunMetal);
    slide.position.set(0, 0.044, -0.022);
    movingGroup.add(slide);
    const slideTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.04, 0.008, 0.242)), darkSteel);
    slideTop.position.set(0, 0.068, -0.022);
    movingGroup.add(slideTop);
    for (let s = 0; s < 5; s++) {
      const groove = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.051, 0.026, 0.004)), darkSteel);
      groove.position.set(0, 0.044, 0.055 + s * 0.009);
      movingGroup.add(groove);
    }
    const ejectionPort = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.05, 0.022, 0.068)), chrome);
    ejectionPort.position.set(0.002, 0.048, -0.015);
    movingGroup.add(ejectionPort);
    const magPlate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.046, 0.012, 0.068)), darkSteel);
    magPlate.position.set(0, -0.122, 0.082);
    magPlate.rotation.x = 0.22;
    root.add(magPlate);

    const barrel = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.013, 0.013, 0.27, 14)), chrome);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.046, -0.04);
    root.add(barrel);
    const muzzleBore = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.009, 12)), boreBlackMat);
    muzzleBore.rotation.y = Math.PI;
    muzzleBore.position.set(0, 0.046, -0.176);
    root.add(muzzleBore);

    // Reflex mini red-dot sight
    const sightBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.042, 0.008, 0.028)), darkSteel);
    sightBase.position.set(0, 0.07, 0.052);
    movingGroup.add(sightBase);
    for (const side of [-0.019, 0.019]) {
      const pillar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.005, 0.028, 0.014)), darkSteel);
      pillar.position.set(side, 0.086, 0.05);
      movingGroup.add(pillar);
    }
    const sightTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.043, 0.005, 0.014)), darkSteel);
    sightTop.position.set(0, 0.101, 0.05);
    movingGroup.add(sightTop);
    const lens = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.033, 0.024)), glassMat);
    lens.position.set(0, 0.086, 0.05);
    movingGroup.add(lens);
    const dot = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.0036, 8, 8)), redDotMat);
    dot.position.set(0, 0.086, 0.049);
    movingGroup.add(dot);

    const frontPost = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.006, 0.016, 0.012)), redDotMat);
    frontPost.position.set(0, 0.072, -0.135);
    movingGroup.add(frontPost);

    movingRestZ = 0;
    root.add(movingGroup);

    // Realistic two-hand Weaver grip (prominently framed!)
    root.add(
      buildTacticalArm({
        side: 'right',
        palmPos: new THREE.Vector3(0.018, -0.056, 0.068),
        palmRot: new THREE.Euler(0.18, 0.08, -0.12),
        forearmDir: new THREE.Vector3(0.18, -0.13, 0.39),
      }),
    );
    root.add(
      buildTacticalArm({
        side: 'left',
        palmPos: new THREE.Vector3(-0.024, -0.06, 0.048),
        palmRot: new THREE.Euler(0.24, -0.28, 0.18),
        forearmDir: new THREE.Vector3(-0.24, -0.12, 0.38),
        hasWatch: true,
      }),
    );

    muzzlePoint.position.set(0, 0.046, -0.2);
    hipPos = new THREE.Vector3(0.2, -0.155, -0.46);
    adsPos = new THREE.Vector3(0, -0.084, -0.34);
  } else if (id === 'revolver') {
    // Classic heavy .44 Magnum Revolver — brushed chrome frame & fluted cylinder
    const grip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.042, 0.14, 0.064)), woodStock);
    grip.position.set(0, -0.062, 0.085);
    grip.rotation.x = 0.36;
    root.add(grip);

    const frame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.052, 0.072, 0.16)), chrome);
    frame.position.set(0, 0.022, 0.0);
    root.add(frame);

    const topStrap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.036, 0.016, 0.16)), chrome);
    topStrap.position.set(0, 0.062, 0.0);
    root.add(topStrap);

    // Fluted cylinder (moving slightly back on heavy recoil)
    const cyl = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.034, 0.034, 0.078, 12)), gunMetal);
    cyl.rotation.x = Math.PI / 2;
    cyl.position.set(0, 0.022, -0.01);
    movingGroup.add(cyl);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const flute = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.0085, 0.0085, 0.079, 6)), chrome);
      flute.rotation.x = Math.PI / 2;
      flute.position.set(Math.cos(a) * 0.022, 0.022 + Math.sin(a) * 0.022, -0.01);
      movingGroup.add(flute);
    }
    movingRestZ = 0;
    root.add(movingGroup);

    // Long heavy brushed barrel + underlug + recessed bore + brass rounds visible in cylinder
    const barrel = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.019, 0.021, 0.36, 16)), chrome);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.044, -0.24);
    root.add(barrel);
    const revBore = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.012, 12)), boreBlackMat);
    revBore.rotation.y = Math.PI;
    revBore.position.set(0, 0.044, -0.421);
    root.add(revBore);
    const muzzleCrown = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.0145, 0.003, 8, 14)), gunMetal);
    muzzleCrown.position.set(0, 0.044, -0.418);
    root.add(muzzleCrown);
    const underlug = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.026, 0.028, 0.32)), chrome);
    underlug.position.set(0, 0.02, -0.22);
    root.add(underlug);
    const ventRib = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.022, 0.014, 0.34)), gunMetal);
    ventRib.position.set(0, 0.066, -0.23);
    root.add(ventRib);
    for (let v = 0; v < 4; v++) {
      const ventCut = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.025, 0.008, 0.042)), boreBlackMat);
      ventCut.position.set(0, 0.064, -0.14 - v * 0.064);
      root.add(ventCut);
    }

    // Exposed hammer, curved trigger guard & glowing amber front ramp sight
    const hammer = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.014, 0.036, 0.028)), darkSteel);
    hammer.position.set(0, 0.062, 0.082);
    hammer.rotation.x = -0.45;
    root.add(hammer);
    const revTrigGuard = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.024, 0.005, 6, 12, Math.PI)), darkSteel);
    revTrigGuard.rotation.y = Math.PI / 2;
    revTrigGuard.rotation.x = Math.PI;
    revTrigGuard.position.set(0, -0.018, 0.018);
    root.add(revTrigGuard);
    const frontRamp = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.012, 0.026, 0.028)), redDotMat);
    frontRamp.position.set(0, 0.084, -0.39);
    root.add(frontRamp);

    root.add(
      buildTacticalArm({
        side: 'right',
        palmPos: new THREE.Vector3(0.018, -0.072, 0.086),
        palmRot: new THREE.Euler(0.24, 0.08, -0.1),
        forearmDir: new THREE.Vector3(0.2, -0.16, 0.42),
      }),
    );
    root.add(
      buildTacticalArm({
        side: 'left',
        palmPos: new THREE.Vector3(-0.026, -0.076, 0.062),
        palmRot: new THREE.Euler(0.26, -0.3, 0.2),
        forearmDir: new THREE.Vector3(-0.26, -0.15, 0.42),
        hasWatch: true,
      }),
    );

    muzzlePoint.position.set(0, 0.044, -0.44);
    hipPos = new THREE.Vector3(0.21, -0.165, -0.49);
    adsPos = new THREE.Vector3(0, -0.082, -0.34);
  } else if (id === 'shotgun') {
    // Realistic M870 Trench Shotgun reusing cached procedural PBR walnut, parkerized steel & perforated heat-shield maps
    const walnut = sharedWalnut;
    const steelMaps = sharedDarkSteel;
    const receiverMaps = maps.receiverSteel;
    const shieldMaps = maps.heatShield;
    const checkerBump = sharedChecker;

    const sgWalnut = trackMat(
      new THREE.MeshStandardMaterial({
        map: walnut.map,
        bumpMap: walnut.bumpMap,
        bumpScale: 0.008,
        roughnessMap: walnut.roughnessMap,
        roughness: 0.72,
        metalness: 0.05,
      }),
    );
    const sgForendWalnut = trackMat(
      new THREE.MeshStandardMaterial({
        map: walnut.map,
        bumpMap: checkerBump,
        bumpScale: 0.012,
        roughness: 0.8,
        metalness: 0.04,
      }),
    );
    const sgReceiverMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: receiverMaps.map,
        bumpMap: receiverMaps.bumpMap,
        bumpScale: 0.0022,
        roughnessMap: receiverMaps.roughnessMap,
        roughness: 0.5,
        metalness: 0.72,
      }),
    );
    const sgBarrelMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: steelMaps.map,
        bumpMap: steelMaps.bumpMap,
        bumpScale: 0.003,
        roughnessMap: steelMaps.roughnessMap,
        roughness: 0.4,
        metalness: 0.84,
      }),
    );
    const sgShieldMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: shieldMaps.map,
        alphaMap: shieldMaps.alphaMap,
        transparent: true,
        alphaTest: 0.45,
        side: THREE.DoubleSide,
        roughness: 0.34,
        metalness: 0.86,
      }),
    );
    const shellHullMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x6e1015, roughness: 0.58, metalness: 0.06 }),
    );
    const shellBrassMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x9e7a2b, roughness: 0.36, metalness: 0.85 }),
    );
    const recoilPadMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x161414, roughness: 0.92, metalness: 0.02 }),
    );

    // Sculpted beveled steel receiver (ExtrudeGeometry side profile) with normalized UVs
    const recShape = new THREE.Shape();
    recShape.moveTo(-0.14, -0.036);
    recShape.lineTo(0.14, -0.036);
    recShape.lineTo(0.155, 0.01);
    recShape.quadraticCurveTo(0.14, 0.056, 0.06, 0.06);
    recShape.lineTo(-0.135, 0.06);
    recShape.quadraticCurveTo(-0.152, 0.05, -0.152, 0.02);
    recShape.closePath();
    const recGeo = trackGeo(
      new THREE.ExtrudeGeometry(recShape, {
        depth: 0.052,
        bevelEnabled: true,
        bevelThickness: 0.008,
        bevelSize: 0.006,
        bevelSegments: 2,
      }),
    );
    // Normalize ExtrudeGeometry UVs so parkerized steel grain doesn't stretch on bevels
    const recUv = recGeo.attributes.uv;
    if (recUv) {
      for (let i = 0; i < recUv.count; i++) {
        recUv.setXY(i, recUv.getX(i) * 3.5, recUv.getY(i) * 3.5);
      }
      recUv.needsUpdate = true;
    }
    recGeo.rotateY(Math.PI / 2);
    recGeo.center();
    const receiver = new THREE.Mesh(recGeo, sgReceiverMat);
    receiver.position.set(0, 0.015, 0.02);
    root.add(receiver);

    // Open ejection port recessed chrome bolt + peeking red/brass 12ga shell
    const portRecess = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.01, 0.028, 0.095)), darkSteel);
    portRecess.position.set(0.031, 0.034, -0.005);
    root.add(portRecess);
    const boltFace = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.012, 0.024, 0.065)), chrome);
    boltFace.position.set(0.03, 0.034, 0.012);
    movingGroup.add(boltFace);
    const portShellHull = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.009, 0.009, 0.044, 10)), shellHullMat);
    portShellHull.rotation.x = Math.PI / 2;
    portShellHull.position.set(0.028, 0.033, -0.03);
    root.add(portShellHull);
    const portShellBrass = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.0095, 0.0095, 0.018, 10)), shellBrassMat);
    portShellBrass.rotation.x = Math.PI / 2;
    portShellBrass.position.set(0.028, 0.033, -0.002);
    root.add(portShellBrass);

    // Side-saddle shell carrier on left side of receiver with 4 rich crimson/brass 12-gauge shells
    const saddle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.014, 0.058, 0.145)), polymer);
    saddle.position.set(-0.038, 0.016, 0.015);
    root.add(saddle);
    for (let s = 0; s < 4; s++) {
      const sz = -0.042 + s * 0.033;
      const shHull = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.0095, 0.0095, 0.056, 10)), shellHullMat);
      shHull.position.set(-0.047, 0.02, sz);
      root.add(shHull);
      const shBrass = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.01, 0.01, 0.02, 10)), shellBrassMat);
      shBrass.position.set(-0.047, -0.012, sz);
      root.add(shBrass);
    }

    // Trigger guard loop & curved steel trigger
    const trigGuardFront = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.022, 0.038, 0.01)), darkSteel);
    trigGuardFront.position.set(0, -0.045, 0.055);
    trigGuardFront.rotation.x = -0.35;
    root.add(trigGuardFront);
    const trigGuardBot = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.022, 0.008, 0.072)), darkSteel);
    trigGuardBot.position.set(0, -0.06, 0.09);
    root.add(trigGuardBot);
    const trigger = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.008, 0.026, 0.012)), chrome);
    trigger.position.set(0, -0.042, 0.092);
    trigger.rotation.x = 0.25;
    root.add(trigger);

    // Sculpted figured walnut wrist grip & tapering buttstock reaching cleanly backward
    const stockShape = new THREE.Shape();
    stockShape.moveTo(0.0, 0.028);
    stockShape.quadraticCurveTo(0.08, -0.002, 0.14, -0.022);
    stockShape.lineTo(0.32, -0.058);
    stockShape.lineTo(0.32, -0.175);
    stockShape.lineTo(0.11, -0.125);
    stockShape.quadraticCurveTo(0.04, -0.115, -0.01, -0.04);
    stockShape.closePath();
    const stockGeo = trackGeo(
      new THREE.ExtrudeGeometry(stockShape, {
        depth: 0.042,
        bevelEnabled: true,
        bevelThickness: 0.01,
        bevelSize: 0.008,
        bevelSegments: 2,
      }),
    );
    stockGeo.rotateY(-Math.PI / 2);
    const buttStock = new THREE.Mesh(stockGeo, sgWalnut);
    buttStock.position.set(0.021, 0.005, 0.145);
    root.add(buttStock);
    const recoilPad = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.054, 0.122, 0.022)), recoilPadMat);
    recoilPad.position.set(0, -0.11, 0.468);
    root.add(recoilPad);

    // Tapered blued steel barrel + rounded muzzle crown + recessed dark bore
    const barrel = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.0185, 0.0225, 0.65, 18)), sgBarrelMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.041, -0.355);
    root.add(barrel);
    const bore = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.0135, 14)), recoilPadMat);
    bore.rotation.y = Math.PI;
    bore.position.set(0, 0.041, -0.681);
    root.add(bore);
    const muzzleRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.0165, 0.0032, 8, 18)), sgBarrelMat);
    muzzleRing.position.set(0, 0.041, -0.678);
    root.add(muzzleRing);

    // Curved perforated stainless heat shield wrapping over top half of barrel
    const shieldGeo = trackGeo(
      new THREE.CylinderGeometry(0.0265, 0.0285, 0.44, 18, 1, true, Math.PI * 0.52, Math.PI * 0.96),
    );
    shieldGeo.rotateX(Math.PI / 2);
    const heatShield = new THREE.Mesh(shieldGeo, sgShieldMat);
    heatShield.position.set(0, 0.041, -0.295);
    root.add(heatShield);
    // Shield front & rear clamping bands
    for (const bz of [-0.08, -0.51]) {
      const sBand = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.0265, 0.0035, 6, 16)), darkSteel);
      sBand.position.set(0, 0.041, bz);
      root.add(sBand);
    }

    // Full-length steel magazine tube + knurled end cap + barrel/tube clamp band with hex screw
    const magTube = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.0165, 0.0165, 0.56, 14)), sgBarrelMat);
    magTube.rotation.x = Math.PI / 2;
    magTube.position.set(0, -0.006, -0.31);
    root.add(magTube);
    const magCap = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.0185, 0.0185, 0.036, 14)), darkSteel);
    magCap.rotation.x = Math.PI / 2;
    magCap.position.set(0, -0.006, -0.592);
    root.add(magCap);
    const clamp = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.044, 0.072, 0.028)), sgReceiverMat);
    clamp.position.set(0, 0.018, -0.555);
    root.add(clamp);
    const clampScrew = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.006, 0.006, 0.052, 8)), chrome);
    clampScrew.rotation.z = Math.PI / 2;
    clampScrew.position.set(0, 0.016, -0.555);
    root.add(clampScrew);

    // Corncob ribbed checkered walnut pump forend + twin chrome action bars + LEFT ARM inside movingGroup
    const pumpCore = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.032, 0.033, 0.23, 16)), sgForendWalnut);
    pumpCore.rotation.x = Math.PI / 2;
    pumpCore.position.set(0, -0.008, -0.305);
    movingGroup.add(pumpCore);
    for (let r = -4; r <= 4; r++) {
      const rib = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.0325, 0.0032, 6, 16)), sgWalnut);
      rib.position.set(0, -0.008, -0.305 + r * 0.024);
      movingGroup.add(rib);
    }
    for (const side of [-0.024, 0.024]) {
      const actionBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.006, 0.011, 0.22)), chrome);
      actionBar.position.set(side, 0.002, -0.155);
      movingGroup.add(actionBar);
    }
    movingGroup.add(
      buildTacticalArm({
        side: 'left',
        palmPos: new THREE.Vector3(-0.026, -0.03, -0.3),
        palmRot: new THREE.Euler(0.18, -0.32, 0.24),
        forearmDir: new THREE.Vector3(-0.24, -0.18, 0.6),
        hasWatch: true,
      }),
    );

    movingRestZ = 0;
    root.add(movingGroup);

    // Right firing hand wrapped cleanly around walnut wrist grip
    root.add(
      buildTacticalArm({
        side: 'right',
        palmPos: new THREE.Vector3(0.021, -0.068, 0.2),
        palmRot: new THREE.Euler(0.28, 0.08, -0.12),
        forearmDir: new THREE.Vector3(0.18, -0.14, 0.42),
      }),
    );

    // Ghost-ring rear sight with protective steel wings + bright fiber-optic front bead
    const sightRail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.036, 0.012, 0.065)), darkSteel);
    sightRail.position.set(0, 0.072, 0.085);
    root.add(sightRail);
    for (const side of [-0.018, 0.018]) {
      const wing = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.005, 0.028, 0.026)), darkSteel);
      wing.position.set(side, 0.089, 0.085);
      root.add(wing);
    }
    const rearRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.013, 0.0032, 8, 16)), darkSteel);
    rearRing.position.set(0, 0.09, 0.085);
    root.add(rearRing);

    const frontBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.014, 0.024, 0.032)), darkSteel);
    frontBase.position.set(0, 0.066, -0.655);
    root.add(frontBase);
    const bead = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.0055, 10, 10)), redDotMat);
    bead.position.set(0, 0.081, -0.655);
    root.add(bead);

    muzzlePoint.position.set(0, 0.041, -0.7);
    hipPos = new THREE.Vector3(0.205, -0.145, -0.54);
    adsPos = new THREE.Vector3(0, -0.084, -0.37);
  } else if (id === 'smg') {
    const body = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.064, 0.095, 0.34)), gunMetal);
    body.position.set(0, 0.015, 0.0);
    root.add(body);

    const shroud = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.058, 0.076, 0.22)), darkSteel);
    shroud.position.set(0, 0.015, -0.25);
    root.add(shroud);

    const barrel = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.015, 0.015, 0.24, 14)), chrome);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.02, -0.34);
    root.add(barrel);
    // Compact knurled tactical suppressor tip & recessed dark bore
    const suppressor = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.14, 14)), darkSteel);
    suppressor.rotation.x = Math.PI / 2;
    suppressor.position.set(0, 0.02, -0.42);
    root.add(suppressor);
    const smgBore = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.012, 12)), boreBlackMat);
    smgBore.rotation.y = Math.PI;
    smgBore.position.set(0, 0.02, -0.491);
    root.add(smgBore);

    // Handguard cooling slots
    for (let v = 0; v < 4; v++) {
      const slot = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.061, 0.016, 0.028)), boreBlackMat);
      slot.position.set(0, 0.016, -0.19 - v * 0.044);
      root.add(slot);
    }

    const grip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.044, 0.14, 0.06)), polymer);
    grip.position.set(0, -0.08, 0.08);
    grip.rotation.x = 0.24;
    root.add(grip);

    const mag = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.034, 0.19, 0.058)), darkSteel);
    mag.position.set(0, -0.105, -0.09);
    mag.rotation.x = -0.1;
    root.add(mag);

    const rail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.034, 0.012, 0.38)), darkSteel);
    rail.position.set(0, 0.068, -0.06);
    root.add(rail);
    for (let r = 0; r < 10; r++) {
      const lug = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.038, 0.008, 0.014)), gunMetal);
      lug.position.set(0, 0.075, 0.11 - r * 0.036);
      root.add(lug);
    }

    const bolt = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.085, 0.024, 0.075)), chrome);
    bolt.position.set(0.01, 0.042, 0.02);
    movingGroup.add(bolt);
    movingRestZ = 0;
    root.add(movingGroup);

    const holoBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.052, 0.018, 0.09)), darkSteel);
    holoBase.position.set(0, 0.082, 0.03);
    root.add(holoBase);
    for (const side of [-0.025, 0.025]) {
      const pillar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.006, 0.046, 0.078)), darkSteel);
      pillar.position.set(side, 0.11, 0.03);
      root.add(pillar);
    }
    const holoTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.056, 0.006, 0.078)), darkSteel);
    holoTop.position.set(0, 0.135, 0.03);
    root.add(holoTop);
    const holoGlass = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.044, 0.042)), glassMat);
    holoGlass.position.set(0, 0.11, 0.028);
    root.add(holoGlass);
    const holoDot = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.0045, 8, 8)), redDotMat);
    holoDot.position.set(0, 0.11, 0.026);
    root.add(holoDot);

    root.add(
      buildTacticalArm({
        side: 'right',
        palmPos: new THREE.Vector3(0.02, -0.082, 0.082),
        palmRot: new THREE.Euler(0.2, 0.08, -0.1),
        forearmDir: new THREE.Vector3(0.2, -0.16, 0.42),
      }),
    );
    root.add(
      buildTacticalArm({
        side: 'left',
        palmPos: new THREE.Vector3(-0.026, -0.038, -0.24),
        palmRot: new THREE.Euler(0.22, -0.34, 0.25),
        forearmDir: new THREE.Vector3(-0.24, -0.16, 0.56),
        hasWatch: true,
      }),
    );

    muzzlePoint.position.set(0, 0.02, -0.49);
    hipPos = new THREE.Vector3(0.21, -0.175, -0.5);
    adsPos = new THREE.Vector3(0, -0.11, -0.34);
  } else if (id === 'rifle') {
    // M4A1 Tactical Carbine
    const upper = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.058, 0.068, 0.26)), gunMetal);
    upper.position.set(0, 0.028, 0.02);
    root.add(upper);

    const lower = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.052, 0.048, 0.22)), darkSteel);
    lower.position.set(0, -0.018, 0.02);
    root.add(lower);

    // Quad-rail handguard + angled foregrip
    const handguard = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.054, 0.058, 0.34)), darkSteel);
    handguard.position.set(0, 0.024, -0.27);
    root.add(handguard);
    const angledGrip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.034, 0.068, 0.078)), polymer);
    angledGrip.position.set(0, -0.032, -0.26);
    angledGrip.rotation.x = -0.32;
    root.add(angledGrip);

    // Barrel + ported flash hider + bore + triangular front sight post
    const barrel = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.013, 0.014, 0.42, 14)), gunMetal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.026, -0.48);
    root.add(barrel);
    const muzzleBrake = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.019, 0.017, 0.065, 10)), darkSteel);
    muzzleBrake.rotation.x = Math.PI / 2;
    muzzleBrake.position.set(0, 0.026, -0.68);
    root.add(muzzleBrake);
    const arBore = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.011, 12)), boreBlackMat);
    arBore.rotation.y = Math.PI;
    arBore.position.set(0, 0.026, -0.713);
    root.add(arBore);
    const fsb = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.012, 0.062, 0.032)), darkSteel);
    fsb.position.set(0, 0.064, -0.45);
    root.add(fsb);
    for (let r = 0; r < 6; r++) {
      const vent = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.058, 0.014, 0.028)), boreBlackMat);
      vent.position.set(0, 0.024, -0.14 - r * 0.048);
      root.add(vent);
    }

    // Pistol grip + curved 30rd STANAG mag + crane buffer tube + buttstock cheek
    const grip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.04, 0.135, 0.058)), polymer);
    grip.position.set(0, -0.088, 0.105);
    grip.rotation.x = 0.28;
    root.add(grip);
    const mag = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.03, 0.19, 0.068)), oliveChassis);
    mag.position.set(0, -0.105, -0.068);
    mag.rotation.x = -0.16;
    root.add(mag);
    const stockTube = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.018, 0.018, 0.22, 12)), darkSteel);
    stockTube.rotation.x = Math.PI / 2;
    stockTube.position.set(0, 0.018, 0.24);
    root.add(stockTube);
    const craneStock = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.048, 0.11, 0.16)), polymer);
    craneStock.position.set(0, -0.005, 0.36);
    root.add(craneStock);

    // Top Picatinny rail with machined teeth + Green holographic dot optic
    const rail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.032, 0.012, 0.56)), darkSteel);
    rail.position.set(0, 0.068, -0.14);
    root.add(rail);
    for (let r = 0; r < 14; r++) {
      const tooth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.036, 0.007, 0.014)), gunMetal);
      tooth.position.set(0, 0.075, 0.12 - r * 0.038);
      root.add(tooth);
    }
    const holoBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.048, 0.02, 0.095)), darkSteel);
    holoBase.position.set(0, 0.084, 0.02);
    root.add(holoBase);
    for (const s of [-0.022, 0.022]) {
      const p = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.006, 0.044, 0.075)), darkSteel);
      p.position.set(s, 0.114, 0.02);
      root.add(p);
    }
    const hTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.052, 0.006, 0.075)), darkSteel);
    hTop.position.set(0, 0.138, 0.02);
    root.add(hTop);
    const hGlass = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.04, 0.04)), glassMat);
    hGlass.position.set(0, 0.114, 0.018);
    root.add(hGlass);
    const hDot = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.0042, 8, 8)), redDotMat);
    hDot.position.set(0, 0.114, 0.016);
    root.add(hDot);

    // Reciprocating bolt carrier
    const bolt = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.062, 0.022, 0.075)), chrome);
    bolt.position.set(0.006, 0.034, -0.02);
    movingGroup.add(bolt);
    movingRestZ = 0;
    root.add(movingGroup);

    root.add(
      buildTacticalArm({
        side: 'right',
        palmPos: new THREE.Vector3(0.02, -0.086, 0.105),
        palmRot: new THREE.Euler(0.22, 0.08, -0.1),
        forearmDir: new THREE.Vector3(0.2, -0.16, 0.42),
      }),
    );
    root.add(
      buildTacticalArm({
        side: 'left',
        palmPos: new THREE.Vector3(-0.026, -0.038, -0.26),
        palmRot: new THREE.Euler(0.2, -0.34, 0.25),
        forearmDir: new THREE.Vector3(-0.24, -0.16, 0.56),
        hasWatch: true,
      }),
    );

    muzzlePoint.position.set(0, 0.026, -0.72);
    hipPos = new THREE.Vector3(0.21, -0.175, -0.53);
    adsPos = new THREE.Vector3(0, -0.114, -0.34);
  } else if (id === 'sniper') {
    // AWP .338 Magnum Bolt-Action Sniper Rifle — Olive thumbhole chassis, fluted barrel, bipod & scope
    const chassis = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.064, 0.086, 0.56)), oliveChassis);
    chassis.position.set(0, -0.008, -0.12);
    root.add(chassis);

    const cheekRest = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.058, 0.044, 0.22)), polymer);
    cheekRest.position.set(0, 0.018, 0.25);
    root.add(cheekRest);

    const grip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.046, 0.145, 0.066)), oliveChassis);
    grip.position.set(0, -0.084, 0.12);
    grip.rotation.x = 0.26;
    root.add(grip);

    const mag = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.04, 0.115, 0.092)), darkSteel);
    mag.position.set(0, -0.072, -0.06);
    root.add(mag);

    // Steel receiver & long fluted free-floating barrel
    const receiver = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.058, 0.06, 0.26)), darkSteel);
    receiver.position.set(0, 0.046, 0.0);
    root.add(receiver);

    const barrel = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.018, 0.024, 0.78, 12)), gunMetal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.046, -0.5);
    root.add(barrel);

    // Fluted silver barrel collar accents
    for (let i = 0; i < 4; i++) {
      const flute = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.006, 0.006, 0.44)), chrome);
      const a = (i / 4) * Math.PI * 2;
      flute.position.set(Math.cos(a) * 0.02, 0.046 + Math.sin(a) * 0.02, -0.52);
      root.add(flute);
    }

    // Wide perforated muzzle brake with side baffles & recessed bore
    const brake = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.052, 0.036, 0.1)), darkSteel);
    brake.position.set(0, 0.046, -0.92);
    root.add(brake);
    for (const bz of [-0.90, -0.935]) {
      const baffle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.056, 0.018, 0.018)), boreBlackMat);
      baffle.position.set(0, 0.046, bz);
      root.add(baffle);
    }
    const awpBore = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.012, 12)), boreBlackMat);
    awpBore.rotation.y = Math.PI;
    awpBore.position.set(0, 0.046, -0.971);
    root.add(awpBore);

    // Folded tactical bipod legs underneath chassis
    for (const s of [-0.034, 0.034]) {
      const leg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.007, 0.009, 0.24, 8)), chrome);
      leg.rotation.x = Math.PI / 2 + 0.12;
      leg.position.set(s, -0.055, -0.44);
      root.add(leg);
    }

    // Bolt-action handle & knob (moves back cleanly on shot!)
    const boltBody = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.018, 0.018, 0.12, 10)), chrome);
    boltBody.rotation.x = Math.PI / 2;
    boltBody.position.set(0, 0.048, 0.03);
    movingGroup.add(boltBody);
    const boltArm = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.006, 0.006, 0.068, 8)), chrome);
    boltArm.rotation.z = Math.PI / 2 - 0.35;
    boltArm.position.set(0.042, 0.042, 0.06);
    movingGroup.add(boltArm);
    const boltKnob = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.016, 10, 10)), polymer);
    boltKnob.position.set(0.072, 0.028, 0.06);
    movingGroup.add(boltKnob);
    movingRestZ = 0;
    root.add(movingGroup);

    // Tall Picatinny dual-ring telescopic sniper scope
    for (const rz of [-0.09, 0.05]) {
      const ringMount = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.036, 0.052, 0.022)), darkSteel);
      ringMount.position.set(0, 0.092, rz);
      root.add(ringMount);
    }
    const scopeTube = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.34, 14)), darkSteel);
    scopeTube.rotation.x = Math.PI / 2;
    scopeTube.position.set(0, 0.126, -0.02);
    root.add(scopeTube);
    const scopeBellFront = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.038, 0.024, 0.1, 14)), gunMetal);
    scopeBellFront.rotation.x = Math.PI / 2;
    scopeBellFront.position.set(0, 0.126, -0.22);
    root.add(scopeBellFront);
    const scopeBellRear = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.024, 0.032, 0.08, 14)), gunMetal);
    scopeBellRear.rotation.x = Math.PI / 2;
    scopeBellRear.position.set(0, 0.126, 0.17);
    root.add(scopeBellRear);
    const turretTop = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.015, 0.015, 0.026, 12)), darkSteel);
    turretTop.position.set(0, 0.155, -0.02);
    root.add(turretTop);
    const turretCapTop = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.011, 0.011, 0.008, 12)), brassMat);
    turretCapTop.position.set(0, 0.169, -0.02);
    root.add(turretCapTop);
    const turretSide = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.015, 0.015, 0.026, 12)), darkSteel);
    turretSide.rotation.z = Math.PI / 2;
    turretSide.position.set(0.032, 0.126, -0.02);
    root.add(turretSide);
    const magRing = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.0285, 0.0285, 0.022, 16)), darkSteel);
    magRing.rotation.x = Math.PI / 2;
    magRing.position.set(0, 0.126, 0.125);
    root.add(magRing);
    const rearLens = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.0255, 16)), glassMat);
    rearLens.position.set(0, 0.126, 0.211);
    root.add(rearLens);
    const lensRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.0265, 0.0038, 8, 18)), darkSteel);
    lensRing.position.set(0, 0.126, 0.212);
    root.add(lensRing);

    root.add(
      buildTacticalArm({
        side: 'right',
        palmPos: new THREE.Vector3(0.022, -0.068, 0.12),
        palmRot: new THREE.Euler(0.2, 0.08, -0.1),
        forearmDir: new THREE.Vector3(0.18, -0.13, 0.4),
      }),
    );
    root.add(
      buildTacticalArm({
        side: 'left',
        palmPos: new THREE.Vector3(-0.028, -0.036, -0.26),
        palmRot: new THREE.Euler(0.18, -0.34, 0.24),
        forearmDir: new THREE.Vector3(-0.22, -0.13, 0.56),
        hasWatch: true,
      }),
    );

    muzzlePoint.position.set(0, 0.046, -0.99);
    hipPos = new THREE.Vector3(0.205, -0.175, -0.57);
    adsPos = new THREE.Vector3(0, -0.126, -0.32);
  } else {
    // M249 SAW Light Machine Gun — bulky receiver, box drum, brass belt, ventilated shroud, carry handle
    const receiver = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.095, 0.11, 0.42)), gunMetal);
    receiver.position.set(0, 0.015, -0.02);
    root.add(receiver);

    const feedCover = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.088, 0.028, 0.28)), darkSteel);
    feedCover.position.set(0, 0.078, -0.03);
    root.add(feedCover);

    // Big olive 200-round drum ammo pouch hanging underneath + gleaming brass ammo belt strip!
    const drumBox = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.125, 0.165, 0.155)), oliveChassis);
    drumBox.position.set(-0.02, -0.11, -0.1);
    root.add(drumBox);
    for (let b = 0; b < 5; b++) {
      const round = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.0085, 0.0085, 0.045, 6)), brassMat);
      round.rotation.x = Math.PI / 2;
      round.position.set(-0.056, -0.02 + b * 0.018, -0.08 + b * 0.006);
      round.rotation.z = -0.35;
      root.add(round);
    }

    // Perforated barrel shroud & heavy LMG barrel with recessed bore & flash hider
    const shroud = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.072, 0.076, 0.34)), darkSteel);
    shroud.position.set(0, 0.025, -0.36);
    root.add(shroud);
    for (let v = 0; v < 5; v++) {
      const vent = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.076, 0.02, 0.028)), boreBlackMat);
      vent.position.set(0, 0.028, -0.24 - v * 0.056);
      root.add(vent);
    }
    const barrel = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.02, 0.022, 0.56, 14)), gunMetal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.028, -0.5);
    root.add(barrel);
    const lmgBrake = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.025, 0.023, 0.075, 10)), darkSteel);
    lmgBrake.rotation.x = Math.PI / 2;
    lmgBrake.position.set(0, 0.028, -0.78);
    root.add(lmgBrake);
    const lmgBore = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.015, 12)), boreBlackMat);
    lmgBore.rotation.y = Math.PI;
    lmgBore.position.set(0, 0.028, -0.819);
    root.add(lmgBore);
    const gasTube = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.014, 0.014, 0.38, 12)), darkSteel);
    gasTube.rotation.x = Math.PI / 2;
    gasTube.position.set(0, -0.018, -0.44);
    root.add(gasTube);

    // Carry handle angled on side
    const handleBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.018, 0.018, 0.16)), polymer);
    handleBar.position.set(0.058, 0.095, -0.26);
    root.add(handleBar);

    const grip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.048, 0.14, 0.068)), polymer);
    grip.position.set(0, -0.09, 0.14);
    grip.rotation.x = 0.24;
    root.add(grip);

    // Moving charging handle
    const bolt = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.09, 0.026, 0.068)), chrome);
    bolt.position.set(0.036, 0.036, 0.04);
    movingGroup.add(bolt);
    movingRestZ = 0;
    root.add(movingGroup);

    // Iron sight post with orange fiber-optic tip
    const rearSight = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.036, 0.032, 0.022)), darkSteel);
    rearSight.position.set(0, 0.105, 0.08);
    root.add(rearSight);
    const frontPost = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.01, 0.034, 0.014)), redDotMat);
    frontPost.position.set(0, 0.084, -0.66);
    root.add(frontPost);

    root.add(
      buildTacticalArm({
        side: 'right',
        palmPos: new THREE.Vector3(0.022, -0.092, 0.14),
        palmRot: new THREE.Euler(0.2, 0.08, -0.1),
        forearmDir: new THREE.Vector3(0.2, -0.16, 0.42),
      }),
    );
    root.add(
      buildTacticalArm({
        side: 'left',
        palmPos: new THREE.Vector3(-0.034, -0.056, -0.32),
        palmRot: new THREE.Euler(0.2, -0.34, 0.24),
        forearmDir: new THREE.Vector3(-0.26, -0.18, 0.58),
        hasWatch: true,
      }),
    );

    muzzlePoint.position.set(0, 0.028, -0.8);
    hipPos = new THREE.Vector3(0.23, -0.185, -0.56);
    adsPos = new THREE.Vector3(0, -0.108, -0.37);
  }

  root.add(muzzlePoint);

  // Layered bright 3D muzzle flash star + point light
  const muzzleFlashGroup = new THREE.Group();
  const flashMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: id === 'smg' ? 0xc2f6ff : id === 'sniper' ? 0xfff5c0 : 0xffe699,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const flashSize = id === 'shotgun' ? 0.36 : id === 'sniper' ? 0.42 : id === 'revolver' || id === 'lmg' ? 0.28 : 0.22;
  const flashCoreGeo = trackGeo(new THREE.PlaneGeometry(flashSize, flashSize));
  const f1 = new THREE.Mesh(flashCoreGeo, flashMat);
  const f2 = new THREE.Mesh(flashCoreGeo, flashMat);
  f2.rotation.z = Math.PI / 4;
  const flashCone = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(flashSize * 0.28, flashSize * 1.15, 6)),
    flashMat,
  );
  flashCone.rotation.x = -Math.PI / 2;
  flashCone.position.z = -flashSize * 0.48;
  muzzleFlashGroup.add(f1, f2, flashCone);
  muzzleFlashGroup.visible = false;
  muzzlePoint.add(muzzleFlashGroup);

  const muzzleFlashLight = new THREE.PointLight(
    0xffd27a,
    0,
    id === 'shotgun' || id === 'sniper' ? 19 : 12,
    1.8,
  );
  muzzlePoint.add(muzzleFlashLight);

  // Detachable tactical suppressor (hidden until player finds & attaches one)
  let silencerMesh: THREE.Group | null = null;
  let silencerLength = 0;
  if (id === 'pistol' || id === 'smg' || id === 'rifle' || id === 'sniper') {
    silencerLength = id === 'sniper' ? 0.26 : id === 'rifle' ? 0.21 : id === 'smg' ? 0.18 : 0.16;
    const radius = id === 'sniper' ? 0.022 : id === 'rifle' ? 0.019 : id === 'smg' ? 0.0175 : 0.0155;
    const group = new THREE.Group();
    const bodyMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x161a20,
        roughness: 0.44,
        metalness: 0.84,
      }),
    );
    const ribMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x262c36,
        roughness: 0.36,
        metalness: 0.9,
      }),
    );
    const bandMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x22d3ee,
        emissive: 0x0e7490,
        emissiveIntensity: 0.7,
        roughness: 0.3,
        metalness: 0.4,
      }),
    );
    const boreMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x050608 }));

    const tube = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(radius, radius, silencerLength, 14)),
      bodyMat,
    );
    tube.rotation.x = Math.PI / 2;
    tube.position.z = -silencerLength * 0.5 + 0.014;
    group.add(tube);

    const collar = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(radius * 1.18, radius * 1.14, 0.028, 12)),
      ribMat,
    );
    collar.rotation.x = Math.PI / 2;
    collar.position.z = 0.008;
    group.add(collar);

    const band = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(radius * 1.08, radius * 1.08, 0.007, 14)),
      bandMat,
    );
    band.rotation.x = Math.PI / 2;
    band.position.z = -0.022;
    group.add(band);

    for (let i = 1; i <= 2; i++) {
      const rib = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(radius * 1.07, radius * 1.07, 0.012, 14)),
        ribMat,
      );
      rib.rotation.x = Math.PI / 2;
      rib.position.z = -silencerLength * (0.28 + i * 0.25);
      group.add(rib);
    }

    const bore = new THREE.Mesh(
      trackGeo(new THREE.CircleGeometry(radius * 0.5, 10)),
      boreMat,
    );
    bore.rotation.y = Math.PI;
    bore.position.z = -silencerLength + 0.012;
    group.add(bore);

    group.visible = false;
    muzzlePoint.add(group);
    silencerMesh = group;
  }

  root.position.copy(hipPos);
  root.rotation.copy(hipRot);

  return {
    id,
    root,
    movingPart: movingGroup,
    movingRestZ,
    muzzlePoint,
    muzzleFlashGroup,
    muzzleFlashLight,
    silencerMesh,
    silencerLength,
    hipPos,
    adsPos,
    hipRot,
    adsRot,
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
