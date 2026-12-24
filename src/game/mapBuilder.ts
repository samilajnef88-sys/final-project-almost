import * as THREE from 'three';
import { getPropRotationY, isWallCell, tileToWorld, type MapGridDefinition } from './maps';
import { getPuzzleKindForLevel } from './puzzles';
import { createPaintingLibrary, getMapPaintingPalette } from './paintings';
import {
  createDoorNumberTexture,
  createEscapeDoorWoodMaps,
  createExitSignTexture,
  createHospitalDirectoryTexture,
  createTerminalScreenTexture,
  createWallGraffitiTexture,
  type MapMaterialSet,
} from './textures';
import type { GraphicsQuality, PuzzleKind } from '../types/game';

export interface FlickerLightEntry {
  light?: THREE.PointLight;
  tubeMat: THREE.MeshStandardMaterial;
  baseIntensity: number;
  baseEmissive: number;
  phase: number;
  speed: number;
  flickerChance: number;
}

export interface KeyPickupVisual {
  id: string;
  x: number;
  z: number;
  collected: boolean;
  group: THREE.Group;
  orbMesh: THREE.Object3D;
}

export interface BreakerSwitchVisual {
  id: string;
  x: number;
  z: number;
  flipped: boolean;
  group: THREE.Group;
  leverMesh: THREE.Object3D;
  lampMat: THREE.MeshStandardMaterial;
  beamMat: THREE.MeshBasicMaterial;
}

export interface BonusTapeVisual {
  x: number;
  z: number;
  collected: boolean;
  group: THREE.Group;
  tapeMesh: THREE.Object3D;
}

export interface EscapeDoorVisual {
  x: number;
  z: number;
  unlocked: boolean;
  openProgress: number; // 0 = closed flush, 1 = swung open revealing bright light
  group: THREE.Group;
  hingePivot: THREE.Group;
  panelMat: THREE.MeshStandardMaterial;
  signMat: THREE.MeshStandardMaterial;
  seamGlowMat: THREE.MeshBasicMaterial | null;
  portalLightMat: THREE.MeshBasicMaterial | null;
  lightShaftMat: THREE.MeshBasicMaterial | null;
  light: THREE.PointLight | null;
}

export interface PuzzleTerminalVisual {
  id: string;
  kind: PuzzleKind;
  x: number;
  z: number;
  solved: boolean;
  group: THREE.Group;
  screenMat: THREE.MeshStandardMaterial;
  unsolvedScreenMap?: THREE.CanvasTexture;
  solvedScreenMap?: THREE.CanvasTexture;
  haloMesh: THREE.Mesh;
  haloMat: THREE.MeshBasicMaterial;
  beamMat: THREE.MeshBasicMaterial;
  light: THREE.PointLight | null;
}

export interface BuiltMapScene {
  group: THREE.Group;
  staticRayMeshes: THREE.Object3D[];
  flickerLights: FlickerLightEntry[];
  sconceBulbs: Array<{ mat: THREE.MeshStandardMaterial; baseColor: number; baseEmissive: number }>;
  dustPoints: THREE.Points;
  keyPickups: KeyPickupVisual[];
  breakerSwitches: BreakerSwitchVisual[];
  puzzleTerminals: PuzzleTerminalVisual[];
  bonusTape: BonusTapeVisual | null;
  escapeDoor: EscapeDoorVisual;
  dispose: () => void;
}

/**
 * Deduplicates inline geometries and materials produced inside buildCompositeProp,
 * tracks all unique resources for disposal, and strips unused shadow flags.
 */
function dedupePropResources(
  prop: THREE.Group,
  geoCache: Map<string, THREE.BufferGeometry>,
  matCache: Map<string, THREE.Material>,
  ownedMats: Set<THREE.Material>,
  geometries: THREE.BufferGeometry[],
  extraMaterials: THREE.Material[],
): void {
  prop.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    obj.castShadow = false;
    obj.receiveShadow = false;
    obj.matrixAutoUpdate = false;
    obj.updateMatrix();

    const g = obj.geometry;
    const params = (g as unknown as { parameters?: Record<string, unknown> }).parameters;
    if (params) {
      const gKey = `${g.type}:${JSON.stringify(params)}`;
      const cached = geoCache.get(gKey);
      if (cached) {
        if (cached !== g) g.dispose();
        obj.geometry = cached;
      } else {
        geoCache.set(gKey, g);
        geometries.push(g);
      }
    }

    const m = obj.material;
    if (!Array.isArray(m) && !ownedMats.has(m)) {
      let mKey: string | null = null;
      if (m instanceof THREE.MeshStandardMaterial && !m.map && !m.bumpMap && !m.roughnessMap) {
        mKey = `std:${m.color.getHexString()}:${m.emissive.getHexString()}:${m.emissiveIntensity.toFixed(2)}:${m.roughness.toFixed(2)}:${m.metalness.toFixed(2)}:${m.transparent ? 1 : 0}:${m.opacity.toFixed(2)}`;
      } else if (m instanceof THREE.MeshBasicMaterial && !m.map) {
        mKey = `bas:${m.color.getHexString()}:${m.transparent ? 1 : 0}:${m.opacity.toFixed(2)}`;
      }
      if (mKey) {
        const cachedMat = matCache.get(mKey);
        if (cachedMat) {
          if (cachedMat !== m) m.dispose();
          obj.material = cachedMat;
        } else {
          matCache.set(mKey, m);
          extraMaterials.push(m);
        }
      }
    }
  });
}

function buildInstanced(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  matrices: THREE.Matrix4[],
): THREE.InstancedMesh | null {
  if (matrices.length === 0) return null;
  const inst = new THREE.InstancedMesh(geo, mat, matrices.length);
  for (let i = 0; i < matrices.length; i++) {
    inst.setMatrixAt(i, matrices[i]);
  }
  inst.instanceMatrix.needsUpdate = true;
  inst.computeBoundingSphere();
  inst.matrixAutoUpdate = false;
  inst.updateMatrix();
  return inst;
}

function buildCompositeProp(
  mapId: MapGridDefinition['meta']['id'],
  mats: MapMaterialSet,
  tileSize: number,
  seed: number,
): THREE.Group {
  const g = new THREE.Group();
  const s = Math.sin(seed * 12.9898) * 43758.5453;
  const rnd = s - Math.floor(s);

  if (mapId === 'granny1') {
    // Seed MUST match getPropHalfExtents in maps.ts (seed + 3)
    const vRaw = Math.sin((seed + 3) * 12.9898) * 43758.5453;
    const variant = Math.floor((vRaw - Math.floor(vRaw)) * 3);
    if (variant === 0) {
      // Tall antique Victorian wardrobe with double doors, crown molding & brass knobs
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.56, 2.38, 0.78), mats.propPrimary);
      body.position.y = 1.19;
      body.castShadow = true;
      body.receiveShadow = true;
      g.add(body);
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.16, 0.84), mats.trim);
      plinth.position.y = 0.08;
      g.add(plinth);
      const crown = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.18, 0.88), mats.trim);
      crown.position.y = 2.42;
      g.add(crown);
      for (const side of [-0.36, 0.36]) {
        const door = new THREE.Mesh(new THREE.BoxGeometry(0.66, 1.92, 0.05), mats.trim);
        door.position.set(side, 1.24, 0.4);
        g.add(door);
        const knob = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), mats.metal);
        knob.position.set(side > 0 ? 0.08 : -0.08, 1.18, 0.44);
        g.add(knob);
      }
    } else if (variant === 1) {
      // Victorian dining table with dusty tablecloth, 4 legs & 2 tucked wooden chairs
      const top = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.09, 1.08), mats.propPrimary);
      top.position.y = 0.88;
      top.castShadow = true;
      top.receiveShadow = true;
      g.add(top);
      const cloth = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.14, 1.12), mats.propSecondary);
      cloth.position.y = 0.86;
      g.add(cloth);
      for (const lx of [-0.84, 0.84]) {
        for (const lz of [-0.42, 0.42]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.88, 0.09), mats.trim);
          leg.position.set(lx, 0.44, lz);
          g.add(leg);
        }
      }
      // Dusty candlestick centerpiece
      const holder = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.08, 0.24, 8), mats.metal);
      holder.position.y = 1.04;
      g.add(holder);
      for (const side of [-0.52, 0.52]) {
        const chairSeat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.42), mats.trim);
        chairSeat.position.set(side, 0.48, 0.42);
        g.add(chairSeat);
        const chairBack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.05), mats.propPrimary);
        chairBack.position.set(side, 0.78, 0.61);
        g.add(chairBack);
      }
    } else {
      // Haunted grandfather clock with brass pendulum window, Roman dial & peaked crown
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.55, 0.68), mats.trim);
      base.position.y = 0.275;
      g.add(base);
      const waist = new THREE.Mesh(new THREE.BoxGeometry(0.66, 1.55, 0.48), mats.propPrimary);
      waist.position.y = 1.3;
      waist.castShadow = true;
      g.add(waist);
      const pendulumRod = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.72, 0.02), mats.metal);
      pendulumRod.position.set(0, 1.38, 0.25);
      g.add(pendulumRod);
      const pendulum = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.03, 14), mats.metal);
      pendulum.rotation.x = Math.PI / 2;
      pendulum.position.set(0, 1.0, 0.26);
      g.add(pendulum);
      const hood = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.64, 0.58), mats.trim);
      hood.position.y = 2.34;
      g.add(hood);
      const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.024, 8, 20), mats.metal);
      bezel.position.set(0, 2.34, 0.295);
      g.add(bezel);
      const dial = new THREE.Mesh(new THREE.CircleGeometry(0.22, 18), mats.propSecondary);
      dial.position.set(0, 2.34, 0.292);
      g.add(dial);
      const handMat = new THREE.MeshBasicMaterial({ color: 0x16120e });
      mats.disposables.push(handMat);
      for (let h = 0; h < 12; h++) {
        const a = (h / 12) * Math.PI * 2;
        const tick = new THREE.Mesh(new THREE.BoxGeometry(0.014, h % 3 === 0 ? 0.04 : 0.024, 0.01), handMat);
        tick.position.set(Math.sin(a) * 0.175, 2.34 + Math.cos(a) * 0.175, 0.298);
        tick.rotation.z = -a;
        g.add(tick);
      }
      const hourHand = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.11, 0.012), handMat);
      hourHand.position.set(0.048, 2.34, 0.302);
      hourHand.rotation.z = Math.PI / 2;
      g.add(hourHand);
      const minHand = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.16, 0.012), handMat);
      minHand.position.set(0, 2.41, 0.305);
      g.add(minHand);
      const crown = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.36, 4), mats.propPrimary);
      crown.rotation.y = Math.PI / 4;
      crown.position.y = 2.84;
      g.add(crown);
    }
    g.rotation.y = getPropRotationY(mapId, seed);
  } else if (mapId === 'granny2') {
    // Seed MUST match getPropHalfExtents in maps.ts (seed + 5)
    const vRaw = Math.sin((seed + 5) * 12.9898) * 43758.5453;
    const variant = Math.floor((vRaw - Math.floor(vRaw)) * 2);
    if (variant === 0) {
      // Coastal manor security console desk with weathered cabinet & CRT monitor
      const desk = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.92, 0.88), mats.propPrimary);
      desk.position.y = 0.46;
      desk.castShadow = true;
      desk.receiveShadow = true;
      g.add(desk);
      const top = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.08, 0.94), mats.trim);
      top.position.y = 0.95;
      g.add(top);
      const monitor = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.46, 0.42), mats.trim);
      monitor.position.set(-0.32, 1.22, -0.08);
      g.add(monitor);
      const screen = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.34, 0.04), mats.emissiveTube);
      screen.position.set(-0.32, 1.22, 0.14);
      g.add(screen);
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.36), mats.propSecondary);
      box.position.set(0.48, 1.13, 0.02);
      g.add(box);
    } else {
      // Weathered boat-dock wooden barrel & iron-strapped crate cluster
      const crate = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.92, 0.92), mats.propPrimary);
      crate.position.set(-0.22, 0.46, -0.18);
      crate.castShadow = true;
      g.add(crate);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.34, 1.18, 12), mats.propSecondary);
      barrel.position.set(0.38, 0.59, 0.28);
      barrel.castShadow = true;
      g.add(barrel);
      for (const ry of [0.22, 0.94]) {
        const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.365, 0.022, 6, 14), mats.metal);
        hoop.rotation.x = Math.PI / 2;
        hoop.position.set(0.38, ry, 0.28);
        g.add(hoop);
      }
      const crateTop = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.54, 0.58), mats.trim);
      crateTop.position.set(-0.22, 1.19, -0.18);
      crateTop.rotation.y = 0.24;
      g.add(crateTop);
    }
    g.rotation.y = getPropRotationY(mapId, seed);
  } else if (mapId === 'granny_cellar') {
    // Stacked moldy basement crates & vertical rusted sewer pipe column with valve wheel
    const baseCrate = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.88, 1.04), mats.propPrimary);
    baseCrate.position.set(-0.1, 0.44, 0);
    baseCrate.castShadow = true;
    baseCrate.receiveShadow = true;
    g.add(baseCrate);
    const upperCrate = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.64, 0.72), mats.trim);
    upperCrate.position.set(-0.16, 1.2, -0.06);
    upperCrate.rotation.y = 0.18;
    g.add(upperCrate);
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 3.6, 10), mats.metal);
    pipe.position.set(0.52, 1.8, 0.34);
    g.add(pipe);
    const flange = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.04, 6, 12), mats.propSecondary);
    flange.rotation.x = Math.PI / 2;
    flange.position.set(0.52, 1.25, 0.34);
    g.add(flange);
    const valve = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.03, 6, 12), mats.hazard);
    valve.position.set(0.52, 1.48, 0.54);
    g.add(valve);
    g.rotation.y = getPropRotationY(mapId, seed);
  } else if (mapId === 'backrooms') {
    // Reference 1: Crimson-lit liminal corridor props — stretcher bed, high-back armchair, rolling tray cart, partition pillar
    const vRaw = Math.sin((seed + 7) * 12.9898) * 43758.5453;
    const variant = Math.floor((vRaw - Math.floor(vRaw)) * 4);
    if (variant === 0) {
      // Wheeled hospital stretcher / bed matching Reference 1
      const w = 2.04;
      const d = 0.88;
      const bedMat = new THREE.MeshStandardMaterial({ color: 0x3b1f22, roughness: 0.72, metalness: 0.1 });
      const railMat = new THREE.MeshStandardMaterial({ color: 0x7a5c54, roughness: 0.45, metalness: 0.55 });
      mats.disposables.push(bedMat, railMat);
      const deck = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, d), railMat);
      deck.position.y = 0.62;
      g.add(deck);
      const matMesh = new THREE.Mesh(new THREE.BoxGeometry(w - 0.1, 0.16, d - 0.08), bedMat);
      matMesh.position.y = 0.74;
      g.add(matMesh);
      const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.11, d - 0.2), mats.propSecondary);
      pillow.position.set(-w * 0.34, 0.86, 0);
      g.add(pillow);
      // Angled headboard & footboard
      for (const sx of [-1, 1]) {
        const board = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, d - 0.04), railMat);
        board.position.set(sx * (w * 0.48), 0.79, 0);
        g.add(board);
      }
      // Legs + caster wheels
      for (const lx of [-0.78, 0.78]) {
        for (const lz of [-0.32, 0.32]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.52, 8), mats.metal);
          leg.position.set(lx, 0.36, lz);
          const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.045, 10), mats.trim);
          wheel.rotation.x = Math.PI / 2;
          wheel.position.set(lx, 0.075, lz);
          g.add(leg, wheel);
        }
      }
    } else if (variant === 1) {
      // High-back leather waiting armchair matching Reference 1
      const cushionMat = new THREE.MeshStandardMaterial({ color: 0x3b242c, roughness: 0.68, metalness: 0.06 });
      const legMat = new THREE.MeshStandardMaterial({ color: 0x261d1c, roughness: 0.52, metalness: 0.45 });
      mats.disposables.push(cushionMat, legMat);
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.14, 0.7), cushionMat);
      seat.position.y = 0.46;
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.82, 0.14), cushionMat);
      back.position.set(0, 0.9, -0.32);
      back.rotation.x = -0.1;
      g.add(seat, back);
      for (const sx of [-0.38, 0.38]) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.66), cushionMat);
        arm.position.set(sx, 0.68, -0.02);
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.64, 0.06), legMat);
        post.position.set(sx, 0.32, 0.28);
        const bpost = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.64, 0.06), legMat);
        bpost.position.set(sx, 0.32, -0.28);
        g.add(arm, post, bpost);
      }
    } else if (variant === 2) {
      // Wheeled wooden/steel utility tray cart matching Reference 1
      const cartMat = new THREE.MeshStandardMaterial({ color: 0x5c362e, roughness: 0.58, metalness: 0.25 });
      mats.disposables.push(cartMat);
      const w = 1.44;
      const d = 0.72;
      for (const ty of [0.3, 0.76]) {
        const tray = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, d), cartMat);
        tray.position.y = ty;
        g.add(tray);
      }
      // Raised rim lip around upper tray
      for (const sz of [-d / 2 + 0.02, d / 2 - 0.02]) {
        const lip = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, 0.04), cartMat);
        lip.position.set(0, 0.82, sz);
        g.add(lip);
      }
      for (const lx of [-0.64, 0.64]) {
        for (const lz of [-0.28, 0.28]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.72, 0.06), cartMat);
          leg.position.set(lx, 0.44, lz);
          const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.05, 10), mats.trim);
          wheel.rotation.x = Math.PI / 2;
          wheel.position.set(lx, 0.072, lz);
          g.add(leg, wheel);
        }
      }
    } else {
      // Compact damp yellow wallpapered partition pillar
      const h = 4.05;
      const w = 1.45;
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, 0.18, w + 0.1), mats.trim);
      plinth.position.y = 0.09;
      g.add(plinth);
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, h - 0.18, w), mats.wall);
      body.position.y = h / 2 + 0.09;
      g.add(body);
      const outlet = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.3, 0.06), mats.propSecondary);
      outlet.position.set(0, 0.62, w * 0.5 + 0.02);
      g.add(outlet);
    }
    g.rotation.y = getPropRotationY(mapId, seed);
  } else if (mapId === 'poolrooms') {
    const h = 5.2;
    const w = tileSize * 0.38;
    const base = new THREE.Mesh(new THREE.BoxGeometry(w + 0.38, 0.32, w + 0.38), mats.propSecondary);
    base.position.y = 0.16;
    g.add(base);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.48, w * 0.52, h - 0.6, 16), mats.propPrimary);
    shaft.position.y = h / 2;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    g.add(shaft);
    const collar = new THREE.Mesh(new THREE.BoxGeometry(w + 0.46, 0.36, w + 0.46), mats.trim);
    collar.position.y = h - 0.18;
    g.add(collar);
  } else if (mapId === 'cloudcore') {
    // Dreamcore Cloud Atrium: fluted column + floating ring, glass pedestal + glowing orb, pale bench + topiary
    const vRaw = Math.sin((seed + 11) * 12.9898) * 43758.5453;
    const variant = Math.floor((vRaw - Math.floor(vRaw)) * 3);
    if (variant === 0) {
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.42, 1.42), mats.trim);
      base.position.y = 0.21;
      g.add(base);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 4.6, 16), mats.propPrimary);
      col.position.y = 2.72;
      g.add(col);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.28, 1.36), mats.metal);
      cap.position.y = 5.1;
      g.add(cap);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.085, 10, 26), mats.propSecondary);
      ring.position.y = 3.2;
      ring.rotation.y = rnd * Math.PI;
      g.add(ring);
    } else if (variant === 1) {
      // Glass display pedestal with hovering pearlescent prism orb
      const glassMat = new THREE.MeshStandardMaterial({
        color: 0xf4e8ff,
        roughness: 0.12,
        metalness: 0.1,
        transparent: true,
        opacity: 0.45,
      });
      const orbMat = new THREE.MeshStandardMaterial({
        color: 0xffd6ec,
        emissive: 0xd989c9,
        emissiveIntensity: 1.4,
        roughness: 0.15,
      });
      mats.disposables.push(glassMat, orbMat);
      const ped = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.9, 1.08), mats.propPrimary);
      ped.position.y = 0.45;
      const caseMesh = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.72, 0.92), glassMat);
      caseMesh.position.y = 1.26;
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 1), orbMat);
      orb.position.y = 1.26;
      g.add(ped, caseMesh, orb);
    } else {
      // Pale atrium marble bench + sculpted topiary urn
      const benchTop = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.12, 0.62), mats.propPrimary);
      benchTop.position.y = 0.52;
      g.add(benchTop);
      for (const bx of [-0.72, 0.72]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.48, 0.52), mats.metal);
        leg.position.set(bx, 0.24, 0);
        g.add(leg);
      }
      const foliageMat = new THREE.MeshStandardMaterial({ color: 0x4c7c6e, roughness: 0.8 });
      mats.disposables.push(foliageMat);
      const urn = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.16, 0.52, 10), mats.metal);
      urn.position.set(0.68, 0.78, 0);
      const shrub = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), foliageMat);
      shrub.position.set(0.68, 1.22, 0);
      g.add(urn, shrub);
    }
    g.rotation.y = getPropRotationY(mapId, seed);
  } else if (mapId === 'school') {
    // Reference 3: locker banks, blue chrome-leg student desk-chairs, and leaning plywood debris
    const vRaw = Math.sin((seed + 9) * 12.9898) * 43758.5453;
    const variant = Math.floor((vRaw - Math.floor(vRaw)) * 3);
    if (variant === 0) {
      const w = 2.18;
      const h = 2.08;
      const d = 0.66;
      const lockerBlueMat = new THREE.MeshStandardMaterial({ color: 0x2a4663, roughness: 0.52, metalness: 0.42 });
      mats.disposables.push(lockerBlueMat);
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lockerBlueMat);
      body.position.y = h / 2;
      g.add(body);
      for (let i = -1; i <= 1; i++) {
        const dx = i * (w / 3);
        const vent = new THREE.Mesh(new THREE.BoxGeometry(w / 3 - 0.16, 0.2, 0.04), mats.trim);
        vent.position.set(dx, h - 0.34, d / 2 + 0.01);
        const handle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.18, 0.05), mats.metal);
        handle.position.set(dx + 0.16, 1.05, d / 2 + 0.02);
        g.add(vent, handle);
      }
    } else if (variant === 1) {
      // Iconic blue plastic student chair with chrome legs & classroom wood-top desk (Reference 3!)
      const bluePlasticMat = new THREE.MeshStandardMaterial({ color: 0x1e4a73, roughness: 0.38, metalness: 0.12 });
      const woodTopMat = new THREE.MeshStandardMaterial({ color: 0xb69564, roughness: 0.72, metalness: 0.04 });
      const chromeMat = new THREE.MeshStandardMaterial({ color: 0xbac0c6, roughness: 0.28, metalness: 0.88 });
      mats.disposables.push(bluePlasticMat, woodTopMat, chromeMat);
      // Desk
      const deskTop = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.06, 0.58), woodTopMat);
      deskTop.position.set(-0.28, 0.74, 0);
      g.add(deskTop);
      for (const lx of [-0.66, 0.1]) {
        for (const lz of [-0.22, 0.22]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.72, 6), chromeMat);
          leg.position.set(lx, 0.36, lz);
          g.add(leg);
        }
      }
      // Blue molded chair beside desk
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.055, 0.44), bluePlasticMat);
      seat.position.set(0.46, 0.45, 0.08);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.4, 0.055), bluePlasticMat);
      back.position.set(0.46, 0.67, -0.14);
      back.rotation.x = -0.1;
      g.add(seat, back);
      for (const lx of [0.28, 0.64]) {
        for (const lz of [-0.1, 0.24]) {
          const cleg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.44, 6), chromeMat);
          cleg.position.set(lx, 0.22, lz);
          g.add(cleg);
        }
      }
    } else {
      // Leaning plywood boards & fallen acoustic ceiling debris stack (Reference 3!)
      const plyMat = new THREE.MeshStandardMaterial({ color: 0x6f4d2e, roughness: 0.9, metalness: 0.02 });
      const tileDebrisMat = new THREE.MeshStandardMaterial({ color: 0xbcb6aa, roughness: 0.94, metalness: 0.0 });
      mats.disposables.push(plyMat, tileDebrisMat);
      const boardA = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.98, 0.06), plyMat);
      boardA.position.set(0, 0.46, -0.06);
      boardA.rotation.x = -0.34;
      const boardB = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.84, 0.05), plyMat);
      boardB.position.set(0.12, 0.39, 0.14);
      boardB.rotation.set(-0.28, 0.18, 0);
      const slab = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.05, 0.68), tileDebrisMat);
      slab.position.set(-0.22, 0.028, 0.28);
      slab.rotation.y = 0.25;
      g.add(boardA, boardB, slab);
    }
    g.rotation.y = getPropRotationY(mapId, seed);
  } else if (mapId === 'supermarket') {
    const w = tileSize * 0.68;
    const h = 2.65;
    const d = tileSize * 0.56;
    const base = new THREE.Mesh(new THREE.BoxGeometry(w, 0.24, d), mats.trim);
    base.position.y = 0.12;
    g.add(base);
    const spine = new THREE.Mesh(new THREE.BoxGeometry(w, h - 0.2, 0.12), mats.propPrimary);
    spine.position.y = h / 2 + 0.1;
    spine.castShadow = true;
    g.add(spine);
    for (let t = 0; t < 4; t++) {
      const shelfY = 0.42 + t * 0.56;
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, d), mats.metal);
      shelf.position.y = shelfY;
      g.add(shelf);
    }
    const header = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, 0.14, d + 0.04), mats.propSecondary);
    header.position.y = h + 0.05;
    g.add(header);
  } else if (mapId === 'parking') {
    const h = 4.0;
    const sWidth = tileSize * 0.38;
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(sWidth + 0.28, 0.28, sWidth + 0.28), mats.trim);
    plinth.position.y = 0.14;
    g.add(plinth);
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(sWidth, h - 0.56, sWidth), mats.propPrimary);
    shaft.position.y = h / 2;
    g.add(shaft);
    const hazardBand = new THREE.Mesh(new THREE.BoxGeometry(sWidth + 0.05, 0.62, sWidth + 0.05), mats.hazard);
    hazardBand.position.y = 1.05;
    g.add(hazardBand);
    const capital = new THREE.Mesh(new THREE.BoxGeometry(sWidth + 0.42, 0.32, sWidth + 0.42), mats.trim);
    capital.position.y = h - 0.16;
    g.add(capital);
  } else if (mapId === 'hospital') {
    // Reference 2: steel gurney w/ IV pole, row of 5 connected BLUE plastic waiting chairs, medical crash cart
    const vRaw = Math.sin((seed + 5) * 12.9898) * 43758.5453;
    const variant = Math.floor((vRaw - Math.floor(vRaw)) * 3);
    if (variant === 0) {
      const w = 2.15;
      const d = 0.92;
      const sheetMat = new THREE.MeshStandardMaterial({ color: 0xe6f2ef, roughness: 0.78 });
      mats.disposables.push(sheetMat);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, d), mats.metal);
      frame.position.y = 0.72;
      const mattress = new THREE.Mesh(new THREE.BoxGeometry(w - 0.1, 0.16, d - 0.08), sheetMat);
      mattress.position.y = 0.84;
      const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.1, d - 0.24), mats.propSecondary);
      pillow.position.set(-w * 0.32, 0.96, 0);
      g.add(frame, mattress, pillow);
      for (const lx of [-1, 1]) {
        for (const lz of [-1, 1]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.7, 8), mats.metal);
          leg.position.set(lx * (w * 0.4), 0.35, lz * (d * 0.36));
          g.add(leg);
        }
      }
      const rail = new THREE.Mesh(new THREE.BoxGeometry(w * 0.78, 0.04, 0.04), mats.metal);
      rail.position.set(0, 1.06, d * 0.44);
      const ivPole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 1.9, 8), mats.metal);
      ivPole.position.set(w * 0.44, 0.95, -d * 0.36);
      g.add(rail, ivPole);
    } else if (variant === 1) {
      // Iconic row of 5 connected BLUE molded plastic waiting chairs on a steel beam (Reference 2!)
      const chairBlueMat = new THREE.MeshStandardMaterial({ color: 0x386985, roughness: 0.28, metalness: 0.08 });
      const beamMat = new THREE.MeshStandardMaterial({ color: 0x8e9da0, roughness: 0.36, metalness: 0.75 });
      mats.disposables.push(chairBlueMat, beamMat);
      const beam = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.07, 0.09), beamMat);
      beam.position.set(0, 0.34, 0);
      g.add(beam);
      for (const lx of [-1.02, 1.02]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.08), beamMat);
        leg.position.set(lx, 0.17, 0);
        const foot = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.04, 0.56), beamMat);
        foot.position.set(lx, 0.02, 0);
        g.add(leg, foot);
      }
      for (let i = -2; i <= 2; i++) {
        const cx = i * 0.465;
        const seat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.055, 0.44), chairBlueMat);
        seat.position.set(cx, 0.42, 0.06);
        const back = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.055), chairBlueMat);
        back.position.set(cx, 0.65, -0.14);
        back.rotation.x = -0.14;
        g.add(seat, back);
      }
    } else {
      // Wheeled medical crash cart & privacy frame
      const cartMat = new THREE.MeshStandardMaterial({ color: 0xdbe8e5, roughness: 0.42, metalness: 0.22 });
      const redDrawerMat = new THREE.MeshStandardMaterial({ color: 0xb03a3a, roughness: 0.48, metalness: 0.18 });
      mats.disposables.push(cartMat, redDrawerMat);
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.98, 0.58), cartMat);
      body.position.y = 0.58;
      g.add(body);
      for (let d = 0; d < 3; d++) {
        const drawer = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.2, 0.04), d === 0 ? redDrawerMat : mats.metal);
        drawer.position.set(0, 0.34 + d * 0.26, 0.3);
        g.add(drawer);
      }
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 0.42), mats.metal);
      handle.position.set(0.62, 1.0, 0);
      g.add(handle);
    }
    g.rotation.y = getPropRotationY(mapId, seed);
  } else if (mapId === 'arcade') {
    const cabW = 0.85;
    const cabH = 2.05;
    const cabD = 0.72;
    for (const side of [-0.52, 0.52]) {
      const body = new THREE.Mesh(new THREE.BoxGeometry(cabW, cabH, cabD), mats.propPrimary);
      body.position.set(side, cabH / 2, 0);
      g.add(body);
      const screen = new THREE.Mesh(
        new THREE.BoxGeometry(cabW * 0.76, 0.52, 0.08),
        side < 0 ? mats.emissiveTube : mats.propSecondary,
      );
      screen.position.set(side, 1.32, cabD * 0.49);
      g.add(screen);
    }
    g.rotation.y = getPropRotationY(mapId, seed);
  } else if (mapId === 'subway') {
    const h = 4.4;
    const w = tileSize * 0.34;
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.34, 0.32, w + 0.34), mats.hazard);
    plinth.position.y = 0.16;
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(w, h - 0.32, w), mats.propPrimary);
    shaft.position.y = h / 2;
    g.add(plinth, shaft);
  } else if (mapId === 'library') {
    // Rich towering walnut bookshelves, green banker-lamp reading table & chairs, rolling book cart + globe
    const vRaw = Math.sin((seed + 13) * 12.9898) * 43758.5453;
    const variant = Math.floor((vRaw - Math.floor(vRaw)) * 3);
    if (variant === 0) {
      const w = 2.52;
      const h = 3.05;
      const d = 0.64;
      const spineMats = [
        new THREE.MeshStandardMaterial({ color: 0x6b2022, roughness: 0.78 }),
        new THREE.MeshStandardMaterial({ color: 0x1e4a38, roughness: 0.78 }),
        new THREE.MeshStandardMaterial({ color: 0x263a5c, roughness: 0.78 }),
        new THREE.MeshStandardMaterial({ color: 0x9b7132, roughness: 0.78 }),
      ];
      mats.disposables.push(...spineMats);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats.propPrimary);
      frame.position.y = h / 2;
      const crown = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.18, d + 0.12), mats.trim);
      crown.position.y = h;
      g.add(frame, crown);
      for (let sIdx = 0; sIdx < 4; sIdx++) {
        const sy = 0.56 + sIdx * 0.62;
        for (const side of [-1, 1]) {
          const books = new THREE.Mesh(
            new THREE.BoxGeometry(w * 0.84, 0.38, 0.12),
            spineMats[(sIdx + Math.max(0, side)) % spineMats.length],
          );
          books.position.set(0, sy, side * (d * 0.48));
          g.add(books);
        }
      }
    } else if (variant === 1) {
      // Reading table with glowing green-shaded brass banker lamp & tucked chairs
      const shadeMat = new THREE.MeshStandardMaterial({
        color: 0x1f7a4d,
        emissive: 0x1c6b3d,
        emissiveIntensity: 0.9,
        roughness: 0.25,
      });
      const bookMat = new THREE.MeshStandardMaterial({ color: 0xdfd3b6, roughness: 0.85 });
      mats.disposables.push(shadeMat, bookMat);
      const top = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.08, 1.08), mats.propPrimary);
      top.position.y = 0.8;
      g.add(top);
      for (const lx of [-0.88, 0.88]) {
        for (const lz of [-0.42, 0.42]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.8, 0.08), mats.trim);
          leg.position.set(lx, 0.4, lz);
          g.add(leg);
        }
      }
      // Banker lamp
      const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.06, 10), mats.metal);
      lampBase.position.set(0, 0.87, 0);
      const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.26, 8), mats.metal);
      lampStem.position.set(0, 1.0, 0);
      const lampShade = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.09, 0.14), shadeMat);
      lampShade.position.set(0, 1.12, 0.02);
      g.add(lampBase, lampStem, lampShade);
      // Open book
      const openBook = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.035, 0.26), bookMat);
      openBook.position.set(-0.56, 0.86, 0.12);
      openBook.rotation.y = 0.18;
      g.add(openBook);
      // 2 tucked wooden chairs
      for (const sx of [-0.54, 0.54]) {
        const seat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.42), mats.trim);
        seat.position.set(sx, 0.46, 0.42);
        const back = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.48, 0.05), mats.propPrimary);
        back.position.set(sx, 0.72, 0.6);
        g.add(seat, back);
      }
    } else {
      // Rolling wooden book cart & brass globe
      const cartBody = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.78, 0.58), mats.propPrimary);
      cartBody.position.y = 0.48;
      const globeMat = new THREE.MeshStandardMaterial({ color: 0x3b6e6d, roughness: 0.42, metalness: 0.15 });
      mats.disposables.push(globeMat);
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), globeMat);
      globe.position.set(0.34, 1.08, 0);
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.09, 0.18, 8), mats.metal);
      stand.position.set(0.34, 0.94, 0);
      const stack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.34), mats.propSecondary);
      stack.position.set(-0.28, 0.96, 0);
      g.add(cartBody, globe, stand, stack);
    }
    g.rotation.y = getPropRotationY(mapId, seed);
  } else if (mapId === 'bunker') {
    const w = 1.05;
    const h = 2.55;
    const d = 0.92;
    const rack = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats.propPrimary);
    rack.position.y = h / 2;
    g.add(rack);
    g.rotation.y = getPropRotationY(mapId, seed);
  } else {
    const h = 4.2;
    const w = tileSize * 0.52;
    const monolith = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), mats.propPrimary);
    monolith.position.y = h / 2;
    g.add(monolith);
  }

  return g;
}

export function buildMapScene(
  grid: MapGridDefinition,
  mats: MapMaterialSet,
  isSoftwareGl: boolean,
  graphicsQuality: GraphicsQuality,
  includeObjectives = true,
): BuiltMapScene {
  const group = new THREE.Group();
  const staticRayMeshes: THREE.Object3D[] = [];
  const geometries: THREE.BufferGeometry[] = [];
  const flickerLights: FlickerLightEntry[] = [];
  const extraMaterials: THREE.Material[] = [];
  const extraTextures: THREE.Texture[] = [];

  const ts = grid.meta.tileSize;
  const ch = grid.meta.ceilingHeight;
  const worldW = grid.width * ts;
  const worldH = grid.height * ts;

  if (mats.floor.map) {
    mats.floor.map.repeat.set(grid.width, grid.height);
    if (mats.floor.bumpMap) mats.floor.bumpMap.repeat.set(grid.width, grid.height);
  }
  if (mats.ceiling.map) {
    mats.ceiling.map.repeat.set(grid.width, grid.height);
  }

  const floorGeo = new THREE.PlaneGeometry(worldW, worldH);
  geometries.push(floorGeo);
  const floorMesh = new THREE.Mesh(floorGeo, mats.floor);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.y = 0;
  floorMesh.matrixAutoUpdate = false;
  floorMesh.updateMatrix();
  group.add(floorMesh);
  staticRayMeshes.push(floorMesh);

  const ceilGeo = new THREE.PlaneGeometry(worldW, worldH);
  geometries.push(ceilGeo);
  const ceilMesh = new THREE.Mesh(ceilGeo, mats.ceiling);
  ceilMesh.rotation.x = Math.PI / 2;
  ceilMesh.position.y = ch;
  ceilMesh.matrixAutoUpdate = false;
  ceilMesh.updateMatrix();
  group.add(ceilMesh);
  staticRayMeshes.push(ceilMesh);

  const wallCoords: Array<{ x: number; z: number }> = [];
  for (let row = 0; row < grid.height; row++) {
    for (let col = 0; col < grid.width; col++) {
      if (isWallCell(grid, col, row)) {
        wallCoords.push(tileToWorld(grid, col, row));
      }
    }
  }

  const dummy = new THREE.Object3D();
  const wallGeo = new THREE.BoxGeometry(ts, ch, ts);
  const baseGeo = new THREE.BoxGeometry(ts + 0.08, 0.22, ts + 0.08);
  const crownGeo = new THREE.BoxGeometry(ts + 0.08, 0.24, ts + 0.08);
  geometries.push(wallGeo, baseGeo, crownGeo);

  const wallInst = new THREE.InstancedMesh(wallGeo, mats.wall, wallCoords.length);
  const baseInst = new THREE.InstancedMesh(baseGeo, mats.trim, wallCoords.length);
  const crownInst = new THREE.InstancedMesh(crownGeo, mats.trim, wallCoords.length);

  for (let i = 0; i < wallCoords.length; i++) {
    const wc = wallCoords[i];
    dummy.position.set(wc.x, ch / 2, wc.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    wallInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(wc.x, 0.11, wc.z);
    dummy.updateMatrix();
    baseInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(wc.x, ch - 0.12, wc.z);
    dummy.updateMatrix();
    crownInst.setMatrixAt(i, dummy.matrix);
  }
  wallInst.instanceMatrix.needsUpdate = true;
  baseInst.instanceMatrix.needsUpdate = true;
  crownInst.instanceMatrix.needsUpdate = true;
  wallInst.computeBoundingSphere();
  baseInst.computeBoundingSphere();
  crownInst.computeBoundingSphere();
  wallInst.matrixAutoUpdate = false;
  wallInst.updateMatrix();
  baseInst.matrixAutoUpdate = false;
  baseInst.updateMatrix();
  crownInst.matrixAutoUpdate = false;
  crownInst.updateMatrix();
  group.add(wallInst, baseInst, crownInst);
  staticRayMeshes.push(wallInst);

  // Deduplicate & track geometries/materials across repeated composite props
  const propGeoCache = new Map<string, THREE.BufferGeometry>();
  const propMatCache = new Map<string, THREE.Material>();
  const sharedBaseMats = new Set<THREE.Material>([
    mats.floor,
    mats.wall,
    mats.ceiling,
    mats.trim,
    mats.propPrimary,
    mats.propSecondary,
    mats.metal,
    mats.hazard,
    mats.emissiveTube,
    mats.contactShadow,
  ]);
  const initialMatCount = mats.disposables.length;

  for (let i = 0; i < grid.propTiles.length; i++) {
    const pt = grid.propTiles[i];
    const { x, z } = tileToWorld(grid, pt.col, pt.row);
    const prop = buildCompositeProp(grid.meta.id, mats, ts, i + 17);
    prop.position.set(x, 0, z);
    prop.matrixAutoUpdate = false;
    prop.updateMatrix();
    dedupePropResources(prop, propGeoCache, propMatCache, sharedBaseMats, geometries, extraMaterials);
    group.add(prop);
    staticRayMeshes.push(prop);
  }
  // Keep mats.disposables clean of already-deduped/disposed prop materials
  mats.disposables.length = initialMatCount;

  // ---- Decorate Walls & Floors: Museum Paintings, Vintage Rugs & Brass Wall Sconces ----
  const artLib = createPaintingLibrary();
  const sconceBulbs: Array<{ mat: THREE.MeshStandardMaterial; baseColor: number; baseEmissive: number }> = [
    { mat: artLib.sconceBulb, baseColor: 0xfff0c2, baseEmissive: 1.5 },
  ];
  const paintingPalette = getMapPaintingPalette(grid.meta.id);
  const useGoldFrame =
    grid.meta.id === 'granny1' ||
    grid.meta.id === 'granny2' ||
    grid.meta.id === 'library' ||
    grid.meta.id === 'cloudcore' ||
    grid.meta.id === 'poolrooms' ||
    grid.meta.id === 'arcade';
  const frameMat = useGoldFrame ? artLib.frameGold : artLib.frameDark;

  const paintFrameGeo = new THREE.BoxGeometry(1.48, 1.82, 0.07);
  const paintMatteGeo = new THREE.PlaneGeometry(1.28, 1.6);
  const paintCanvasGeo = new THREE.PlaneGeometry(1.14, 1.44);
  const sconcePlateGeo = new THREE.BoxGeometry(0.18, 0.34, 0.045);
  const sconceArmGeo = new THREE.BoxGeometry(0.06, 0.06, 0.22);
  const sconceShadeGeo = new THREE.CylinderGeometry(0.11, 0.07, 0.16, 10);
  const rugGeo = new THREE.PlaneGeometry(ts * 0.72, ts * 0.92);
  geometries.push(
    paintFrameGeo,
    paintMatteGeo,
    paintCanvasGeo,
    sconcePlateGeo,
    sconceArmGeo,
    sconceShadeGeo,
    rugGeo,
  );

  // Gather candidate wall faces opening onto walkable corridor tiles
  interface WallFaceCandidate {
    wCol: number;
    wRow: number;
    oCol: number;
    oRow: number;
    dx: number;
    dz: number;
    spawnDist: number;
  }
  const blockedTileSet = new Set<string>();
  blockedTileSet.add(`${grid.doorTile.col},${grid.doorTile.row}`);
  for (const b of grid.breakerTiles) blockedTileSet.add(`${b.col},${b.row}`);
  for (const p of grid.puzzleTiles) blockedTileSet.add(`${p.col},${p.row}`);
  for (const pr of grid.propTiles) blockedTileSet.add(`${pr.col},${pr.row}`);

  const wallCandidates: WallFaceCandidate[] = [];
  const dirs = [
    { dx: 1, dz: 0 },
    { dx: -1, dz: 0 },
    { dx: 0, dz: 1 },
    { dx: 0, dz: -1 },
  ];
  for (let row = 0; row < grid.height; row++) {
    for (let col = 0; col < grid.width; col++) {
      if (!isWallCell(grid, col, row)) continue;
      for (const { dx, dz } of dirs) {
        const oc = col + dx;
        const or = row + dz;
        if (oc < 0 || or < 0 || oc >= grid.width || or >= grid.height) continue;
        if (isWallCell(grid, oc, or)) continue;
        if (blockedTileSet.has(`${oc},${or}`)) continue;
        const sd = Math.hypot(oc - grid.spawnTile.col, or - grid.spawnTile.row);
        wallCandidates.push({ wCol: col, wRow: row, oCol: oc, oRow: or, dx, dz, spawnDist: sd });
      }
    }
  }

  // Prioritize walls near the player spawn first so iconic art (Mona Lisa, Starry Night) greets you immediately
  wallCandidates.sort((a, b) => a.spawnDist - b.spawnDist);

  const placedPaintings: Array<{ col: number; row: number; paintId: string }> = [];
  const placedSconces: Array<{ col: number; row: number }> = [];
  const maxPaintings =
    grid.meta.id === 'hospital'
      ? 0
      : grid.meta.id === 'school'
        ? graphicsQuality === 'low' ? 2 : 4
        : grid.meta.id === 'backrooms'
          ? graphicsQuality === 'low' ? 3 : 6
          : graphicsQuality === 'low'
            ? 14
            : 26;
  const maxSconces =
    grid.meta.id === 'granny1' ||
    grid.meta.id === 'granny2' ||
    grid.meta.id === 'granny_cellar' ||
    grid.meta.id === 'library'
      ? graphicsQuality === 'low'
        ? 10
        : 22
      : 10;

  const faceRotY = (dx: number, dz: number): number => {
    if (dx === 1) return Math.PI / 2;
    if (dx === -1) return -Math.PI / 2;
    if (dz === 1) return 0;
    return Math.PI;
  };

  const paintFrameMatrices: THREE.Matrix4[] = [];
  const paintMatteMatrices: THREE.Matrix4[] = [];
  const sconcePlateMatrices: THREE.Matrix4[] = [];
  const sconceArmMatrices: THREE.Matrix4[] = [];
  const sconceBulbMatrices: THREE.Matrix4[] = [];
  const _tmpMat4 = new THREE.Matrix4();
  const _tmpParentMat = new THREE.Matrix4();
  const _tmpChild = new THREE.Object3D();
  const _tmpParent = new THREE.Object3D();

  for (const c of wallCandidates) {
    const wc = tileToWorld(grid, c.wCol, c.wRow);
    const fx = wc.x + c.dx * (ts / 2 + 0.036);
    const fz = wc.z + c.dz * (ts / 2 + 0.036);
    const rotY = faceRotY(c.dx, c.dz);

    const minSpacing = c.spawnDist <= 4.5 ? 2 : 3.2;
    const tooClosePaint = placedPaintings.some(
      (p) => Math.hypot(p.col - c.wCol, p.row - c.wRow) < minSpacing,
    );
    const alreadyOnWall = placedPaintings.some((p) => p.col === c.wCol && p.row === c.wRow);

    const skipStartPainting =
      (grid.meta.id === 'backrooms' || grid.meta.id === 'school') && c.spawnDist < 4.5;
    if (!skipStartPainting && placedPaintings.length < maxPaintings && !tooClosePaint && !alreadyOnWall) {
      let paintId = paintingPalette[placedPaintings.length % paintingPalette.length];
      if (placedPaintings.length >= 2) {
        const nearbyIds = new Set(
          placedPaintings
            .filter((p) => Math.hypot(p.col - c.wCol, p.row - c.wRow) < 6.5)
            .map((p) => p.paintId),
        );
        const startIdx = (placedPaintings.length + c.wCol + c.wRow) % paintingPalette.length;
        for (let k = 0; k < paintingPalette.length; k++) {
          const cand = paintingPalette[(startIdx + k) % paintingPalette.length];
          if (!nearbyIds.has(cand)) {
            paintId = cand;
            break;
          }
        }
      }
      const paintMat = artLib.materials.get(paintId);
      if (paintMat) {
        _tmpParent.position.set(fx, Math.min(1.88, ch * 0.52), fz);
        _tmpParent.rotation.set(0, rotY, 0);
        _tmpParent.scale.set(1, 1, 1);
        _tmpParent.updateMatrix();
        _tmpParentMat.copy(_tmpParent.matrix);

        paintFrameMatrices.push(_tmpParentMat.clone());

        _tmpChild.position.set(0, 0, 0.038);
        _tmpChild.rotation.set(0, 0, 0);
        _tmpChild.scale.set(1, 1, 1);
        _tmpChild.updateMatrix();
        paintMatteMatrices.push(_tmpMat4.multiplyMatrices(_tmpParentMat, _tmpChild.matrix).clone());

        const canvasMesh = new THREE.Mesh(paintCanvasGeo, paintMat);
        canvasMesh.position.set(0, 0, 0.044);
        canvasMesh.applyMatrix4(_tmpParentMat);
        canvasMesh.matrixAutoUpdate = false;
        canvasMesh.updateMatrix();
        group.add(canvasMesh);

        placedPaintings.push({ col: c.wCol, row: c.wRow, paintId });
        continue;
      }
    }

    // Place brass wall sconces on alternate walls between paintings (emissive only, zero extra PointLights)
    const tooCloseSconce =
      placedSconces.some((s) => Math.hypot(s.col - c.wCol, s.row - c.wRow) < 3.5) ||
      placedPaintings.some((p) => p.col === c.wCol && p.row === c.wRow);
    if (placedSconces.length < maxSconces && !tooCloseSconce) {
      _tmpParent.position.set(wc.x + c.dx * (ts / 2 + 0.025), Math.min(2.02, ch * 0.56), wc.z + c.dz * (ts / 2 + 0.025));
      _tmpParent.rotation.set(0, rotY, 0);
      _tmpParent.scale.set(1, 1, 1);
      _tmpParent.updateMatrix();
      _tmpParentMat.copy(_tmpParent.matrix);

      sconcePlateMatrices.push(_tmpParentMat.clone());

      _tmpChild.position.set(0, -0.02, 0.11);
      _tmpChild.rotation.set(0, 0, 0);
      _tmpChild.scale.set(1, 1, 1);
      _tmpChild.updateMatrix();
      sconceArmMatrices.push(_tmpMat4.multiplyMatrices(_tmpParentMat, _tmpChild.matrix).clone());

      _tmpChild.position.set(0, 0.09, 0.19);
      _tmpChild.updateMatrix();
      sconceBulbMatrices.push(_tmpMat4.multiplyMatrices(_tmpParentMat, _tmpChild.matrix).clone());

      placedSconces.push({ col: c.wCol, row: c.wRow });
    }
  }

  for (const inst of [
    buildInstanced(paintFrameGeo, frameMat, paintFrameMatrices),
    buildInstanced(paintMatteGeo, artLib.matteBoard, paintMatteMatrices),
    buildInstanced(sconcePlateGeo, artLib.sconceBrass, sconcePlateMatrices),
    buildInstanced(sconceArmGeo, artLib.sconceBrass, sconceArmMatrices),
    buildInstanced(sconceShadeGeo, artLib.sconceBulb, sconceBulbMatrices),
  ]) {
    if (inst) group.add(inst);
  }

  // Vintage woven runner rugs on indoor floors (y = 0.016 avoids z-fighting with floor & contact shadows)
  const wantRugs =
    grid.meta.id === 'granny1' ||
    grid.meta.id === 'granny2' ||
    grid.meta.id === 'library' ||
    grid.meta.id === 'school' ||
    grid.meta.id === 'cloudcore';
  if (wantRugs) {
    const rugSet = new Set<string>();
    const placedRugs: Array<{ col: number; row: number }> = [];
    const rugMatsA: THREE.Matrix4[] = [];
    const rugMatsB: THREE.Matrix4[] = [];
    const maxRugs = graphicsQuality === 'low' ? 8 : 14;
    // Place one rug right beneath spawn foyer
    const spw = tileToWorld(grid, grid.spawnTile.col, grid.spawnTile.row);
    _tmpChild.position.set(spw.x, 0.016, spw.z);
    _tmpChild.rotation.set(-Math.PI / 2, 0, 0);
    _tmpChild.scale.set(1, 1, 1);
    _tmpChild.updateMatrix();
    rugMatsA.push(_tmpChild.matrix.clone());
    placedRugs.push({ col: grid.spawnTile.col, row: grid.spawnTile.row });
    rugSet.add(`${grid.spawnTile.col},${grid.spawnTile.row}`);

    for (let row = 1; row < grid.height - 1 && placedRugs.length < maxRugs; row++) {
      for (let col = 1; col < grid.width - 1 && placedRugs.length < maxRugs; col++) {
        if (isWallCell(grid, col, row)) continue;
        const key = `${col},${row}`;
        if (blockedTileSet.has(key) || rugSet.has(key)) continue;
        if (placedRugs.some((r) => Math.hypot(r.col - col, r.row - row) < 4.5)) continue;
        const rw = tileToWorld(grid, col, row);
        _tmpChild.position.set(rw.x, 0.016, rw.z);
        _tmpChild.rotation.set(-Math.PI / 2, 0, placedRugs.length % 2 === 1 ? Math.PI / 2 : 0);
        _tmpChild.scale.set(1, 1, 1);
        _tmpChild.updateMatrix();
        if (placedRugs.length % 2 === 0) rugMatsA.push(_tmpChild.matrix.clone());
        else rugMatsB.push(_tmpChild.matrix.clone());
        placedRugs.push({ col, row });
        rugSet.add(key);
      }
    }
    const rA = buildInstanced(rugGeo, artLib.rugMaterials[0], rugMatsA);
    const rB = buildInstanced(rugGeo, artLib.rugMaterials[1], rugMatsB);
    if (rA) group.add(rA);
    if (rB) group.add(rB);
  }

  // Strictly capped ceiling PointLight budget for low-end PC FPS
  const maxActiveLights =
    graphicsQuality === 'low'
      ? 2
      : graphicsQuality === 'high'
        ? isSoftwareGl ? 4 : 6
        : 3;

  // Square LED ceiling panel for Hospital vs fluorescent strips for others
  const housingGeo = grid.meta.id === 'hospital'
    ? new THREE.BoxGeometry(1.18, 0.08, 1.18)
    : grid.meta.id === 'cloudcore'
      ? new THREE.BoxGeometry(2.2, 0.1, 2.2)
      : new THREE.BoxGeometry(1.75, 0.12, 0.48);
  const tubeGeo = grid.meta.id === 'hospital'
    ? new THREE.BoxGeometry(1.04, 0.04, 1.04)
    : grid.meta.id === 'cloudcore'
      ? new THREE.BoxGeometry(1.96, 0.04, 1.96)
      : new THREE.BoxGeometry(1.55, 0.05, 0.28);
  geometries.push(housingGeo, tubeGeo);
  const step = Math.max(1, Math.floor(grid.lightTiles.length / Math.max(1, maxActiveLights)));

  // Order light tiles for Backrooms so the starter room and receding spine ALWAYS receive vivid crimson PointLights
  const orderedLightTiles =
    grid.meta.id === 'backrooms'
      ? [...grid.lightTiles].sort((a, b) => {
          const midCol = Math.floor(grid.width / 2);
          const da = Math.abs(a.col - midCol) * 2.5 + Math.abs(a.row - grid.spawnTile.row) * 0.25;
          const db = Math.abs(b.col - midCol) * 2.5 + Math.abs(b.row - grid.spawnTile.row) * 0.25;
          return da - db;
        })
      : grid.lightTiles;

  for (let i = 0; i < orderedLightTiles.length; i++) {
    const lt = orderedLightTiles[i];
    const { x, z } = tileToWorld(grid, lt.col, lt.row);
    const fixture = new THREE.Group();
    fixture.position.set(x, ch - 0.05, z);
    fixture.add(new THREE.Mesh(housingGeo, mats.trim));

    const activeCount = flickerLights.filter((f) => f.light).length;
    const hasPointLight =
      grid.meta.id === 'backrooms'
        ? activeCount < maxActiveLights
        : i % step === 0 && activeCount < maxActiveLights;
    const tubeMat = hasPointLight ? mats.emissiveTube.clone() : mats.emissiveTube;
    if (hasPointLight) extraMaterials.push(tubeMat);
    const tube = new THREE.Mesh(tubeGeo, tubeMat);
    tube.position.y = -0.04;
    fixture.add(tube);
    if (i % 2 === 1 && grid.meta.id !== 'hospital' && grid.meta.id !== 'cloudcore') {
      fixture.rotation.y = Math.PI / 2;
    }
    group.add(fixture);

    if (hasPointLight) {
      const pLight = new THREE.PointLight(
        grid.meta.keyLightHex,
        grid.meta.id === 'poolrooms' ? 54 : grid.meta.id === 'backrooms' ? 78 : grid.meta.id === 'hospital' ? 42 : 40,
        grid.meta.id === 'poolrooms' ? 48 : grid.meta.id === 'backrooms' ? 46 : 36,
        grid.meta.id === 'backrooms' ? 1.15 : 1.28,
      );
      pLight.position.set(x, ch - 0.45, z);
      group.add(pLight);

      flickerLights.push({
        light: pLight,
        tubeMat,
        baseIntensity: pLight.intensity,
        baseEmissive: tubeMat.emissiveIntensity,
        phase: i * 1.7,
        speed: grid.meta.id === 'poolrooms' || grid.meta.id === 'hospital' ? 0.65 : 1.5 + (i % 4) * 1.1,
        flickerChance: grid.meta.id === 'poolrooms' || grid.meta.id === 'hospital' ? 0 : 0.05,
      });
    }
  }

  // ---- Unique Architectural Landmarks per Map (matching the 3 reference photos!) ----
  {
    const lmRand = (s: number) => {
      const v = Math.sin(s * 91.7 + 19.3) * 43758.5453;
      return v - Math.floor(v);
    };

    // 1. Hanging glowing EXIT signs (Backrooms red glowing signs + School white/red signs)
    if (grid.meta.id === 'backrooms' || grid.meta.id === 'school') {
      const exitTex = createExitSignTexture(grid.meta.id === 'backrooms');
      extraTextures.push(exitTex);
      const exitSignMat = new THREE.MeshBasicMaterial({
        map: exitTex,
        color: grid.meta.id === 'backrooms' ? 0xffdddd : 0xffffff,
      });
      const rodMat = new THREE.MeshStandardMaterial({ color: 0x262626, roughness: 0.4, metalness: 0.8 });
      extraMaterials.push(exitSignMat, rodMat);
      const signGeo = new THREE.BoxGeometry(0.92, 0.44, 0.08);
      const faceGeo = new THREE.PlaneGeometry(0.86, 0.4);
      const rodGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.48, 6);
      geometries.push(signGeo, faceGeo, rodGeo);

      // Hang EXIT signs receding down the central spine corridor right ahead of spawn!
      const exitRows = [3, 7, 11, 15];
      const midCol = Math.floor(grid.width / 2);
      for (const r of exitRows) {
        if (isWallCell(grid, midCol, r)) continue;
        const pos = tileToWorld(grid, midCol, r);
        const sg = new THREE.Group();
        sg.position.set(pos.x, ch - 0.56, pos.z);
        const box = new THREE.Mesh(signGeo, grid.meta.id === 'backrooms' ? exitSignMat : mats.trim);
        const f1 = new THREE.Mesh(faceGeo, exitSignMat);
        f1.position.z = 0.044;
        const f2 = new THREE.Mesh(faceGeo, exitSignMat);
        f2.rotation.y = Math.PI;
        f2.position.z = -0.044;
        const rL = new THREE.Mesh(rodGeo, rodMat);
        rL.position.set(-0.32, 0.36, 0);
        const rR = new THREE.Mesh(rodGeo, rodMat);
        rR.position.set(0.32, 0.36, 0);
        sg.add(box, f1, f2, rL, rR);
        group.add(sg);
      }
    }

    // 2. Backrooms recessed wall doors + wall vents matching Reference 1
    if (grid.meta.id === 'backrooms') {
      const sideDoorMat = new THREE.MeshStandardMaterial({ color: 0x5c2c24, roughness: 0.72, metalness: 0.06 });
      const sideFrameMat = new THREE.MeshStandardMaterial({ color: 0x451f1a, roughness: 0.65 });
      const ventSlotMat = new THREE.MeshStandardMaterial({ color: 0x2a1412, roughness: 0.5, metalness: 0.6 });
      extraMaterials.push(sideDoorMat, sideFrameMat, ventSlotMat);
      const sdGeo = new THREE.BoxGeometry(1.12, 2.28, 0.06);
      const sfGeo = new THREE.BoxGeometry(1.26, 2.38, 0.08);
      const svGeo = new THREE.BoxGeometry(0.46, 0.62, 0.05);
      geometries.push(sdGeo, sfGeo, svGeo);
      let placedSD = 0;
      for (const c of wallCandidates) {
        if (placedSD >= 14) break;
        if (placedPaintings.some((p) => p.col === c.wCol && p.row === c.wRow)) continue;
        if (c.spawnDist < 2.2) continue;
        const wc = tileToWorld(grid, c.wCol, c.wRow);
        const dg = new THREE.Group();
        dg.position.set(wc.x + c.dx * (ts / 2 + 0.025), 0, wc.z + c.dz * (ts / 2 + 0.025));
        dg.rotation.y = faceRotY(c.dx, c.dz);
        const frame = new THREE.Mesh(sfGeo, sideFrameMat);
        frame.position.y = 1.19;
        const panel = new THREE.Mesh(sdGeo, sideDoorMat);
        panel.position.set(0, 1.14, 0.02);
        const knob = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), mats.metal);
        knob.position.set(0.38, 1.02, 0.08);
        dg.add(frame, panel, knob);
        if (placedSD % 3 === 0) {
          const vent = new THREE.Mesh(svGeo, ventSlotMat);
          vent.position.set(1.28, 0.58, 0.02);
          dg.add(vent);
        }
        group.add(dg);
        placedSD++;
      }
    }

    // 3. Hospital Reference 2: White recessed numbered doors + dark vertical directory plaque + large glass observation windows!
    if (grid.meta.id === 'hospital') {
      const dirTex = createHospitalDirectoryTexture();
      extraTextures.push(dirTex);
      const dirMat = new THREE.MeshStandardMaterial({ map: dirTex, roughness: 0.36, metalness: 0.15 });
      const whiteDoorMat = new THREE.MeshStandardMaterial({ color: 0xeef5f3, roughness: 0.45, metalness: 0.08 });
      const obsGlassMat = new THREE.MeshStandardMaterial({
        color: 0x3b8a7d,
        roughness: 0.08,
        metalness: 0.38,
        transparent: true,
        opacity: 0.38,
      });
      const obsBackMat = new THREE.MeshStandardMaterial({ color: 0x0e342e, roughness: 0.85, metalness: 0.1 });
      const obsSashMat = new THREE.MeshStandardMaterial({ color: 0xd9e8e4, roughness: 0.48, metalness: 0.1 });
      extraMaterials.push(dirMat, whiteDoorMat, obsGlassMat, obsBackMat, obsSashMat);

      const dirGeo = new THREE.BoxGeometry(0.46, 0.96, 0.04);
      const hDoorGeo = new THREE.BoxGeometry(1.16, 2.28, 0.06);
      const hNumGeo = new THREE.PlaneGeometry(0.3, 0.15);
      const obsTopBotGeo = new THREE.BoxGeometry(2.64, 0.11, 0.14);
      const obsSideGeo = new THREE.BoxGeometry(0.11, 1.48, 0.14);
      const obsMullionGeo = new THREE.BoxGeometry(0.06, 1.38, 0.08);
      const obsGlassGeo = new THREE.PlaneGeometry(2.42, 1.34);
      geometries.push(dirGeo, hDoorGeo, hNumGeo, obsTopBotGeo, obsSideGeo, obsMullionGeo, obsGlassGeo);

      const roomNums = ['201', '202', '204', '206', '208', '210', '212', '214'];
      let hDoorCount = 0;
      let obsCount = 0;
      for (const c of wallCandidates) {
        if (placedPaintings.some((p) => p.col === c.wCol && p.row === c.wRow)) continue;
        const wc = tileToWorld(grid, c.wCol, c.wRow);
        const rot = faceRotY(c.dx, c.dz);
        if (obsCount < 7 && (c.wCol + c.wRow) % 5 === 0) {
          const wg = new THREE.Group();
          wg.position.set(wc.x + c.dx * (ts / 2 + 0.03), 1.9, wc.z + c.dz * (ts / 2 + 0.03));
          wg.rotation.y = rot;
          const back = new THREE.Mesh(obsGlassGeo, obsBackMat);
          back.position.z = 0.016;
          const glass = new THREE.Mesh(obsGlassGeo, obsGlassMat);
          glass.position.z = 0.048;
          const topBar = new THREE.Mesh(obsTopBotGeo, obsSashMat);
          topBar.position.set(0, 0.72, 0.04);
          const botBar = new THREE.Mesh(obsTopBotGeo, obsSashMat);
          botBar.position.set(0, -0.72, 0.04);
          const leftBar = new THREE.Mesh(obsSideGeo, obsSashMat);
          leftBar.position.set(-1.265, 0, 0.04);
          const rightBar = new THREE.Mesh(obsSideGeo, obsSashMat);
          rightBar.position.set(1.265, 0, 0.04);
          const midMullion = new THREE.Mesh(obsMullionGeo, obsSashMat);
          midMullion.position.set(0, 0, 0.056);
          wg.add(back, glass, topBar, botBar, leftBar, rightBar, midMullion);
          group.add(wg);
          obsCount++;
          continue;
        }
        if (hDoorCount < roomNums.length && (c.wCol * 3 + c.wRow) % 4 === 0) {
          const numTex = createDoorNumberTexture(roomNums[hDoorCount]);
          extraTextures.push(numTex);
          const numMat = new THREE.MeshBasicMaterial({ map: numTex });
          extraMaterials.push(numMat);
          const dg = new THREE.Group();
          dg.position.set(wc.x + c.dx * (ts / 2 + 0.024), 0, wc.z + c.dz * (ts / 2 + 0.024));
          dg.rotation.y = rot;
          const door = new THREE.Mesh(hDoorGeo, whiteDoorMat);
          door.position.y = 1.14;
          const handle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.035, 0.06), mats.metal);
          handle.position.set(0.4, 1.02, 0.05);
          const num = new THREE.Mesh(hNumGeo, numMat);
          num.position.set(0, 1.66, 0.038);
          dg.add(door, handle, num);
          if (hDoorCount % 2 === 0) {
            const plaque = new THREE.Mesh(dirGeo, dirMat);
            plaque.position.set(0.95, 1.56, 0.03);
            dg.add(plaque);
          }
          group.add(dg);
          hDoorCount++;
        }
      }
    }

    // 4. School Reference 3: Navy-blue double glass classroom doors, missing ceiling cutouts w/ dangling wires & metal water fountain!
    if (grid.meta.id === 'school') {
      const navyDoorMat = new THREE.MeshStandardMaterial({ color: 0x162f4d, roughness: 0.42, metalness: 0.3 });
      const glassDarkMat = new THREE.MeshStandardMaterial({ color: 0x141b22, roughness: 0.14, metalness: 0.55 });
      const wireMat = new THREE.MeshBasicMaterial({ color: 0x1b1b1d });
      const plenumMat = new THREE.MeshBasicMaterial({ color: 0x120f0d });
      const fountainMat = new THREE.MeshStandardMaterial({ color: 0xc2c8cc, roughness: 0.25, metalness: 0.85 });
      extraMaterials.push(navyDoorMat, glassDarkMat, wireMat, plenumMat, fountainMat);

      const dDoorGeo = new THREE.BoxGeometry(1.68, 2.38, 0.08);
      const paneGeo = new THREE.PlaneGeometry(0.46, 0.88);
      const barGeo = new THREE.BoxGeometry(0.62, 0.05, 0.08);
      const gapGeo = new THREE.PlaneGeometry(1.55, 1.55);
      const wireGeo = new THREE.CylinderGeometry(0.012, 0.012, 1.35, 5);
      const fountGeo = new THREE.BoxGeometry(0.56, 0.46, 0.34);
      geometries.push(dDoorGeo, paneGeo, barGeo, gapGeo, wireGeo, fountGeo);

      let sDoors = 0;
      let sFountains = 0;
      for (const c of wallCandidates) {
        if (placedPaintings.some((p) => p.col === c.wCol && p.row === c.wRow)) continue;
        const wc = tileToWorld(grid, c.wCol, c.wRow);
        const rot = faceRotY(c.dx, c.dz);
        if (sDoors < 10 && (c.wCol + c.wRow * 2) % 5 === 0) {
          const dg = new THREE.Group();
          dg.position.set(wc.x + c.dx * (ts / 2 + 0.025), 0, wc.z + c.dz * (ts / 2 + 0.025));
          dg.rotation.y = rot;
          const leaf = new THREE.Mesh(dDoorGeo, navyDoorMat);
          leaf.position.y = 1.19;
          const divider = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.34, 0.1), mats.metal);
          divider.position.set(0, 1.17, 0.02);
          dg.add(leaf, divider);
          for (const sx of [-0.42, 0.42]) {
            const pane = new THREE.Mesh(paneGeo, glassDarkMat);
            pane.position.set(sx, 1.62, 0.046);
            const bar = new THREE.Mesh(barGeo, mats.metal);
            bar.position.set(sx, 1.02, 0.08);
            dg.add(pane, bar);
          }
          group.add(dg);
          sDoors++;
          continue;
        }
        if (sFountains < 5 && (c.wCol * 7 + c.wRow) % 9 === 0) {
          const fg = new THREE.Group();
          fg.position.set(wc.x + c.dx * (ts / 2 + 0.18), 0.92, wc.z + c.dz * (ts / 2 + 0.18));
          fg.rotation.y = rot;
          const body = new THREE.Mesh(fountGeo, fountainMat);
          const spout = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.14), mats.metal);
          spout.position.set(0, 0.25, 0.08);
          fg.add(body, spout);
          group.add(fg);
          sFountains++;
        }
      }

      // Missing acoustic ceiling tile dark cutouts with dangling wires
      for (let row = 2; row < grid.height - 2; row += 3) {
        for (let col = 2; col < grid.width - 2; col += 4) {
          if (isWallCell(grid, col, row)) continue;
          if (lmRand(col * 17 + row * 31) > 0.65) continue;
          const pos = tileToWorld(grid, col, row);
          const hole = new THREE.Mesh(gapGeo, plenumMat);
          hole.rotation.x = Math.PI / 2;
          hole.position.set(pos.x + (lmRand(col) - 0.5) * 0.8, ch - 0.015, pos.z + (lmRand(row) - 0.5) * 0.8);
          group.add(hole);
          for (let w = 0; w < 2; w++) {
            const wire = new THREE.Mesh(wireGeo, wireMat);
            wire.position.set(hole.position.x + (w - 0.5) * 0.42, ch - 0.62, hole.position.z + (lmRand(col + w) - 0.5) * 0.35);
            wire.rotation.z = (lmRand(row + w * 5) - 0.5) * 0.45;
            group.add(wire);
          }
        }
      }
    }

    // 5. Cloud Atrium reflective dream pool discs in the open courtyard
    if (grid.meta.id === 'cloudcore') {
      const poolMat = new THREE.MeshStandardMaterial({
        color: 0xbfe8f2,
        emissive: 0x628ea8,
        emissiveIntensity: 0.3,
        roughness: 0.06,
        metalness: 0.72,
        transparent: true,
        opacity: 0.76,
      });
      extraMaterials.push(poolMat);
      const poolRimGeo = new THREE.RingGeometry(1.42, 1.66, 28);
      const poolGeo = new THREE.CircleGeometry(1.44, 28);
      geometries.push(poolRimGeo, poolGeo);
      for (const [pc, pr] of [[10, 6], [10, 12], [6, 9], [14, 9]]) {
        if (isWallCell(grid, pc, pr)) continue;
        const pos = tileToWorld(grid, pc, pr);
        const rim = new THREE.Mesh(poolRimGeo, mats.metal);
        rim.rotation.x = -Math.PI / 2;
        rim.position.set(pos.x, 0.025, pos.z);
        const pool = new THREE.Mesh(poolGeo, poolMat);
        pool.rotation.x = -Math.PI / 2;
        pool.position.set(pos.x, 0.02, pos.z);
        group.add(rim, pool);
      }
    }

    // ---- Messy Handwritten Wall Writing / Horror Graffiti Decals across ALL 5 curated maps ----
    const grafCount = 10;
    const grafMats: THREE.MeshBasicMaterial[] = [];
    for (let gi = 0; gi < grafCount; gi++) {
      const tex = createWallGraffitiTexture(gi, grid.meta.id);
      extraTextures.push(tex);
      const gMat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        opacity: grid.meta.id === 'cloudcore' ? 0.8 : 0.92,
      });
      grafMats.push(gMat);
      extraMaterials.push(gMat);
    }
    const grafGeo = new THREE.PlaneGeometry(2.1, 1.05);
    geometries.push(grafGeo);

    const maxGraffiti = graphicsQuality === 'low' ? 10 : graphicsQuality === 'high' ? 24 : 16;
    let placedGraf = 0;
    for (let i = 0; i < wallCandidates.length && placedGraf < maxGraffiti; i++) {
      const c = wallCandidates[i];
      if (placedPaintings.some((p) => p.col === c.wCol && p.row === c.wRow)) continue;
      if (Math.hypot(c.wCol - grid.doorTile.col, c.wRow - grid.doorTile.row) < 1.8) continue;
      // Space graffiti naturally with deterministic skipping
      if (c.spawnDist > 2.8 && lmRand(c.wCol * 43 + c.wRow * 29 + grid.meta.levelNumber) > 0.36) continue;
      const wc = tileToWorld(grid, c.wCol, c.wRow);
      const decal = new THREE.Mesh(grafGeo, grafMats[placedGraf % grafMats.length]);
      decal.position.set(
        wc.x + c.dx * (ts / 2 + 0.022),
        1.52 + (lmRand(c.wCol + c.wRow * 7) - 0.5) * 0.45,
        wc.z + c.dz * (ts / 2 + 0.022),
      );
      decal.rotation.y = faceRotY(c.dx, c.dz);
      decal.rotation.z = (lmRand(c.wCol * 13 + c.wRow) - 0.5) * 0.14;
      group.add(decal);
      placedGraf++;
    }
  }

  // ---- Add Lived-In Map Life & Non-Repetitive Environmental Decor (scaled by graphicsQuality) ----
  {
    const decorRand = (seed: number) => {
      const s = Math.sin(seed * 78.233 + 13.7) * 43758.5453;
      return s - Math.floor(s);
    };
    const density = graphicsQuality === 'low' ? 0.35 : graphicsQuality === 'high' ? 1.0 : 0.68;

    const paperMat = new THREE.MeshStandardMaterial({ color: 0xd9d2be, roughness: 0.92, metalness: 0.02 });
    const paperTintMat = new THREE.MeshStandardMaterial({ color: 0xc2b89b, roughness: 0.94, metalness: 0.02 });
    const boxMat = new THREE.MeshStandardMaterial({ color: 0x8b6b43, roughness: 0.88, metalness: 0.04 });
    const boxDarkMat = new THREE.MeshStandardMaterial({ color: 0x694e2e, roughness: 0.9, metalness: 0.04 });
    const tapeStripMat = new THREE.MeshStandardMaterial({ color: 0xc7a874, roughness: 0.55, metalness: 0.05 });
    const coneMat = new THREE.MeshStandardMaterial({ color: 0xe25822, roughness: 0.52, metalness: 0.06 });
    const coneStripeMat = new THREE.MeshStandardMaterial({ color: 0xe6e6e6, roughness: 0.32, metalness: 0.2 });
    const extRedMat = new THREE.MeshStandardMaterial({ color: 0xa61c1c, roughness: 0.36, metalness: 0.45 });
    const binMat = new THREE.MeshStandardMaterial({ color: 0x2f353b, roughness: 0.62, metalness: 0.35 });
    const plantPotMat = new THREE.MeshStandardMaterial({ color: 0x6e422b, roughness: 0.82, metalness: 0.05 });
    const plantLeafMat = new THREE.MeshStandardMaterial({ color: 0x3b4d2c, roughness: 0.86, metalness: 0.04, side: THREE.DoubleSide });
    const puddleMat = new THREE.MeshStandardMaterial({
      color: grid.meta.id === 'poolrooms' ? 0x68c4d1 : 0x16191a,
      roughness: 0.08,
      metalness: 0.65,
      transparent: true,
      opacity: grid.meta.id === 'poolrooms' ? 0.48 : 0.42,
      depthWrite: false,
    });
    const ventMat = new THREE.MeshStandardMaterial({ color: 0x3e4449, roughness: 0.48, metalness: 0.72 });
    const pipeMat = new THREE.MeshStandardMaterial({ color: 0x4b5154, roughness: 0.44, metalness: 0.82 });
    extraMaterials.push(
      paperMat, paperTintMat, boxMat, boxDarkMat, tapeStripMat, coneMat, coneStripeMat,
      extRedMat, binMat, plantPotMat, plantLeafMat, puddleMat, ventMat, pipeMat,
    );

    const paperGeo = new THREE.PlaneGeometry(0.28, 0.38);
    const tileDebrisGeo = new THREE.BoxGeometry(0.54, 0.035, 0.54);
    const cartonGeo = new THREE.BoxGeometry(0.52, 0.42, 0.44);
    const tapeBandGeo = new THREE.PlaneGeometry(0.53, 0.07);
    const coneBaseGeo = new THREE.BoxGeometry(0.32, 0.04, 0.32);
    const coneBodyGeo = new THREE.ConeGeometry(0.11, 0.52, 10);
    const coneStripeGeo = new THREE.CylinderGeometry(0.068, 0.088, 0.1, 10);
    const extCylGeo = new THREE.CylinderGeometry(0.085, 0.085, 0.48, 12);
    const extNozzleGeo = new THREE.BoxGeometry(0.05, 0.08, 0.12);
    const binGeo = new THREE.CylinderGeometry(0.2, 0.16, 0.48, 10);
    const potGeo = new THREE.CylinderGeometry(0.19, 0.14, 0.36, 9);
    const frondGeo = new THREE.ConeGeometry(0.1, 0.52, 4);
    const puddleGeo = new THREE.CircleGeometry(0.65, 14);
    const ventGeo = new THREE.BoxGeometry(0.85, 0.04, 0.58);
    const pipeGeo = new THREE.CylinderGeometry(0.045, 0.045, ch, 8);
    geometries.push(
      paperGeo, tileDebrisGeo, cartonGeo, tapeBandGeo, coneBaseGeo, coneBodyGeo, coneStripeGeo,
      extCylGeo, extNozzleGeo, binGeo, potGeo, frondGeo, puddleGeo, ventGeo, pipeGeo,
    );

    // Build an explicit set of floor tiles keeping spawn entrance & escape door completely clean
    const decorAvoid = new Set<string>(blockedTileSet);
    decorAvoid.add(`${grid.spawnTile.col},${grid.spawnTile.row}`);
    decorAvoid.add(`${grid.spawnTile.col},${grid.spawnTile.row - 1}`);
    decorAvoid.add(`${grid.doorTile.col},${grid.doorTile.row}`);
    for (const k of grid.keyTiles) decorAvoid.add(`${k.col},${k.row}`);
    if (grid.tapeTile) decorAvoid.add(`${grid.tapeTile.col},${grid.tapeTile.row}`);

    const maxFloorDecor = Math.floor(grid.width * grid.height * 0.24 * density);
    let placedDecor = 0;

    // Collect transform matrices per decor type so 150-350+ static props collapse into ~16 InstancedMesh draw calls
    const boxMatsA: THREE.Matrix4[] = [];
    const boxMatsB: THREE.Matrix4[] = [];
    const tapeMats: THREE.Matrix4[] = [];
    const coneBaseMats: THREE.Matrix4[] = [];
    const coneBodyMats: THREE.Matrix4[] = [];
    const coneStripeMats: THREE.Matrix4[] = [];
    const binMats: THREE.Matrix4[] = [];
    const potMats: THREE.Matrix4[] = [];
    const frondMats: THREE.Matrix4[] = [];
    const pipeMats: THREE.Matrix4[] = [];
    const paperMatsA: THREE.Matrix4[] = [];
    const paperMatsB: THREE.Matrix4[] = [];
    const tileMatsA: THREE.Matrix4[] = [];
    const tileMatsB: THREE.Matrix4[] = [];
    const puddleMats: THREE.Matrix4[] = [];
    const ventMats: THREE.Matrix4[] = [];
    const extCylMats: THREE.Matrix4[] = [];
    const extNozMats: THREE.Matrix4[] = [];

    for (let row = 1; row < grid.height - 1 && placedDecor < maxFloorDecor; row++) {
      for (let col = 1; col < grid.width - 1 && placedDecor < maxFloorDecor; col++) {
        if (isWallCell(grid, col, row)) continue;
        const key = `${col},${row}`;
        if (decorAvoid.has(key)) continue;

        const r0 = decorRand(col * 31 + row * 97 + grid.meta.levelNumber * 13);
        if (r0 > 0.52 * density + 0.1) continue;

        // Bias props near walls/corners so center pathways remain smooth & playable
        const adjWalls: Array<{ dx: number; dz: number }> = [];
        if (isWallCell(grid, col + 1, row)) adjWalls.push({ dx: 1, dz: 0 });
        if (isWallCell(grid, col - 1, row)) adjWalls.push({ dx: -1, dz: 0 });
        if (isWallCell(grid, col, row + 1)) adjWalls.push({ dx: 0, dz: 1 });
        if (isWallCell(grid, col, row - 1)) adjWalls.push({ dx: 0, dz: -1 });

        const { x, z } = tileToWorld(grid, col, row);
        const r1 = decorRand(col * 17 + row * 53 + 7);
        const r2 = decorRand(col * 43 + row * 19 + 29);

        if (adjWalls.length > 0 && r1 < 0.72) {
          const wallSide = adjWalls[Math.floor(r2 * adjWalls.length)];
          const edgeOffset = ts / 2 - 0.52;
          const lateral = (decorRand(col * 11 + row * 67) - 0.5) * (ts * 0.48);
          const px = x + wallSide.dx * edgeOffset + (wallSide.dz !== 0 ? lateral : 0);
          const pz = z + wallSide.dz * edgeOffset + (wallSide.dx !== 0 ? lateral : 0);
          const kindRoll = Math.floor(decorRand(col * 23 + row * 71 + 41) * 5);

          if (kindRoll === 0) {
            _tmpParent.position.set(px, 0, pz);
            _tmpParent.rotation.set(0, decorRand(col + row * 13) * Math.PI * 2, 0);
            _tmpParent.scale.set(1, 1, 1);
            _tmpParent.updateMatrix();
            _tmpParentMat.copy(_tmpParent.matrix);

            const s1 = 0.78 + decorRand(col * 3 + row) * 0.48;
            const sy = 0.8 + r1 * 0.35;
            const sz = 0.85 + r2 * 0.3;
            _tmpChild.position.set(0, 0.21 * sy, 0);
            _tmpChild.rotation.set(0, 0, 0);
            _tmpChild.scale.set(s1, sy, sz);
            _tmpChild.updateMatrix();
            (r2 > 0.5 ? boxMatsA : boxMatsB).push(_tmpMat4.multiplyMatrices(_tmpParentMat, _tmpChild.matrix).clone());

            _tmpChild.position.set(0, 0.42 * sy + 0.004, 0);
            _tmpChild.rotation.set(-Math.PI / 2, 0, 0);
            _tmpChild.scale.set(s1, 1, 1);
            _tmpChild.updateMatrix();
            tapeMats.push(_tmpMat4.multiplyMatrices(_tmpParentMat, _tmpChild.matrix).clone());

            if (r2 > 0.48) {
              const s2 = 0.62 + r1 * 0.22;
              _tmpChild.position.set(0.06, 0.42 * sy + 0.21 * s2, -0.04);
              _tmpChild.rotation.set(0, 0.42 + r1 * 0.7, 0);
              _tmpChild.scale.set(s2, s2, s2);
              _tmpChild.updateMatrix();
              boxMatsA.push(_tmpMat4.multiplyMatrices(_tmpParentMat, _tmpChild.matrix).clone());
            }
            placedDecor++;
          } else if (kindRoll === 1) {
            _tmpParent.position.set(px, 0, pz);
            _tmpParent.rotation.set(0, r2 * Math.PI, 0);
            _tmpParent.scale.set(1, 1, 1);
            _tmpParent.updateMatrix();
            _tmpParentMat.copy(_tmpParent.matrix);

            _tmpChild.position.set(0, 0.02, 0);
            _tmpChild.rotation.set(0, 0, 0);
            _tmpChild.scale.set(1, 1, 1);
            _tmpChild.updateMatrix();
            coneBaseMats.push(_tmpMat4.multiplyMatrices(_tmpParentMat, _tmpChild.matrix).clone());

            _tmpChild.position.set(0, 0.28, 0);
            _tmpChild.updateMatrix();
            coneBodyMats.push(_tmpMat4.multiplyMatrices(_tmpParentMat, _tmpChild.matrix).clone());

            _tmpChild.position.set(0, 0.33, 0);
            _tmpChild.updateMatrix();
            coneStripeMats.push(_tmpMat4.multiplyMatrices(_tmpParentMat, _tmpChild.matrix).clone());
            placedDecor++;
          } else if (kindRoll === 2) {
            _tmpChild.position.set(px, 0.24, pz);
            _tmpChild.rotation.set(0, 0, 0);
            _tmpChild.scale.set(0.9 + r2 * 0.25, 0.85 + r1 * 0.3, 0.9 + r2 * 0.25);
            _tmpChild.updateMatrix();
            binMats.push(_tmpChild.matrix.clone());
            placedDecor++;
          } else if (kindRoll === 3) {
            _tmpParent.position.set(px, 0, pz);
            _tmpParent.rotation.set(0, 0, 0);
            _tmpParent.scale.set(1, 1, 1);
            _tmpParent.updateMatrix();
            _tmpParentMat.copy(_tmpParent.matrix);

            _tmpChild.position.set(0, 0.18, 0);
            _tmpChild.rotation.set(0, 0, 0);
            _tmpChild.scale.set(1, 1, 1);
            _tmpChild.updateMatrix();
            potMats.push(_tmpMat4.multiplyMatrices(_tmpParentMat, _tmpChild.matrix).clone());

            const frondCount = 5 + (col % 3);
            for (let f = 0; f < frondCount; f++) {
              const a = (f / frondCount) * Math.PI * 2 + r1 * 2;
              _tmpChild.position.set(Math.cos(a) * 0.11, 0.48, Math.sin(a) * 0.11);
              _tmpChild.rotation.set(Math.sin(a) * 0.58, 0, Math.cos(a) * -0.58);
              _tmpChild.scale.set(1, 1, 1);
              _tmpChild.updateMatrix();
              frondMats.push(_tmpMat4.multiplyMatrices(_tmpParentMat, _tmpChild.matrix).clone());
            }
            placedDecor++;
          } else if ((adjWalls.length > 0 && wallSide.dx !== 0) || wallSide.dz !== 0) {
            _tmpChild.position.set(
              x + wallSide.dx * (ts / 2 - 0.14) + (wallSide.dz !== 0 ? lateral : 0),
              ch / 2,
              z + wallSide.dz * (ts / 2 - 0.14) + (wallSide.dx !== 0 ? lateral : 0),
            );
            _tmpChild.rotation.set(0, 0, 0);
            _tmpChild.scale.set(1, 1, 1);
            _tmpChild.updateMatrix();
            pipeMats.push(_tmpChild.matrix.clone());
            placedDecor++;
          }
        } else if (r1 < 0.85) {
          if (r2 < 0.52) {
            const count = graphicsQuality === 'high' ? 3 : 2;
            for (let p = 0; p < count; p++) {
              _tmpChild.position.set(
                x + (decorRand(col + p * 23) - 0.5) * 1.4,
                0.012 + p * 0.002,
                z + (decorRand(row + p * 37) - 0.5) * 1.4,
              );
              _tmpChild.rotation.set(-Math.PI / 2, 0, decorRand(col * 7 + row * 19 + p * 31) * Math.PI * 2);
              _tmpChild.scale.set(1, 1, 1);
              _tmpChild.updateMatrix();
              (p % 2 === 0 ? paperMatsA : paperMatsB).push(_tmpChild.matrix.clone());
            }
            placedDecor++;
          } else if (r2 < 0.78) {
            _tmpChild.position.set(x + (r1 - 0.5) * 0.9, 0.018, z + (r2 - 0.5) * 0.9);
            _tmpChild.rotation.set(0, r1 * Math.PI, 0);
            _tmpChild.scale.set(1, 1, 1);
            _tmpChild.updateMatrix();
            (r1 > 0.4 ? tileMatsA : tileMatsB).push(_tmpChild.matrix.clone());
            placedDecor++;
          } else {
            _tmpChild.position.set(x + (r2 - 0.5) * 0.8, 0.011, z + (r1 - 0.5) * 0.8);
            _tmpChild.rotation.set(-Math.PI / 2, 0, 0);
            _tmpChild.scale.set(0.7 + r1 * 0.95, 0.55 + r2 * 0.75, 1);
            _tmpChild.updateMatrix();
            puddleMats.push(_tmpChild.matrix.clone());
            placedDecor++;
          }
        }

        if (graphicsQuality !== 'low' && (col * 5 + row * 7) % 13 === 0) {
          _tmpChild.position.set(x, ch - 0.02, z);
          _tmpChild.rotation.set(0, (col + row) % 2 === 0 ? 0 : Math.PI / 2, 0);
          _tmpChild.scale.set(1, 1, 1);
          _tmpChild.updateMatrix();
          ventMats.push(_tmpChild.matrix.clone());
        }
      }
    }

    // Wall-mounted red fire extinguishers on select open walls
    const maxExt = graphicsQuality === 'low' ? 3 : graphicsQuality === 'high' ? 8 : 5;
    let placedExt = 0;
    for (let i = 3; i < wallCandidates.length && placedExt < maxExt; i += Math.max(4, Math.floor(wallCandidates.length / (maxExt + 1)))) {
      const c = wallCandidates[i];
      if (placedPaintings.some((p) => p.col === c.wCol && p.row === c.wRow)) continue;
      if (placedSconces.some((s) => s.col === c.wCol && s.row === c.wRow)) continue;
      const wc = tileToWorld(grid, c.wCol, c.wRow);
      _tmpParent.position.set(wc.x + c.dx * (ts / 2 + 0.11), 1.08, wc.z + c.dz * (ts / 2 + 0.11));
      _tmpParent.rotation.set(0, faceRotY(c.dx, c.dz), 0);
      _tmpParent.scale.set(1, 1, 1);
      _tmpParent.updateMatrix();
      _tmpParentMat.copy(_tmpParent.matrix);

      extCylMats.push(_tmpParentMat.clone());

      _tmpChild.position.set(0, 0.27, 0.03);
      _tmpChild.rotation.set(0, 0, 0);
      _tmpChild.scale.set(1, 1, 1);
      _tmpChild.updateMatrix();
      extNozMats.push(_tmpMat4.multiplyMatrices(_tmpParentMat, _tmpChild.matrix).clone());
      placedExt++;
    }

    for (const inst of [
      buildInstanced(cartonGeo, boxMat, boxMatsA),
      buildInstanced(cartonGeo, boxDarkMat, boxMatsB),
      buildInstanced(tapeBandGeo, tapeStripMat, tapeMats),
      buildInstanced(coneBaseGeo, binMat, coneBaseMats),
      buildInstanced(coneBodyGeo, coneMat, coneBodyMats),
      buildInstanced(coneStripeGeo, coneStripeMat, coneStripeMats),
      buildInstanced(binGeo, binMat, binMats),
      buildInstanced(potGeo, plantPotMat, potMats),
      buildInstanced(frondGeo, plantLeafMat, frondMats),
      buildInstanced(pipeGeo, pipeMat, pipeMats),
      buildInstanced(paperGeo, paperMat, paperMatsA),
      buildInstanced(paperGeo, paperTintMat, paperMatsB),
      buildInstanced(tileDebrisGeo, paperTintMat, tileMatsA),
      buildInstanced(tileDebrisGeo, mats.ceiling, tileMatsB),
      buildInstanced(puddleGeo, puddleMat, puddleMats),
      buildInstanced(ventGeo, ventMat, ventMats),
      buildInstanced(extCylGeo, extRedMat, extCylMats),
      buildInstanced(extNozzleGeo, binMat, extNozMats),
    ]) {
      if (inst) group.add(inst);
    }
  }

  // ---- Build Reworked Collectible Keys / Relics (only in Escape / Co-op Escape modes) ----
  const keyPickups: KeyPickupVisual[] = [];
  if (includeObjectives) {
    const keyBowGeo = new THREE.TorusGeometry(0.18, 0.038, 10, 22);
    const keyShaftGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.56, 12);
    const keyCollarGeo = new THREE.TorusGeometry(0.048, 0.016, 8, 14);
    const keyToothAGeo = new THREE.BoxGeometry(0.12, 0.052, 0.036);
    const keyToothBGeo = new THREE.BoxGeometry(0.085, 0.048, 0.036);
    const keyTagGeo = new THREE.BoxGeometry(0.14, 0.22, 0.016);
    const keyFloorRingGeo = new THREE.RingGeometry(0.32, 0.42, 28);
    geometries.push(keyBowGeo, keyShaftGeo, keyCollarGeo, keyToothAGeo, keyToothBGeo, keyTagGeo, keyFloorRingGeo);

    const keyBrassMat = new THREE.MeshStandardMaterial({
      color: 0xf4c95d,
      emissive: 0xa67312,
      emissiveIntensity: 0.75,
      roughness: 0.24,
      metalness: 0.92,
    });
    const keyTagMat = new THREE.MeshStandardMaterial({
      color: 0x8f1d22,
      emissive: 0x450b0e,
      emissiveIntensity: 0.35,
      roughness: 0.55,
      metalness: 0.25,
    });
    const keyFloorMat = new THREE.MeshBasicMaterial({
      color: 0xffd166,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    extraMaterials.push(keyBrassMat, keyTagMat, keyFloorMat);

    for (let i = 0; i < grid.keyTiles.length; i++) {
      const kt = grid.keyTiles[i];
      const { x, z } = tileToWorld(grid, kt.col, kt.row);
      const kg = new THREE.Group();
      kg.position.set(x, 0, z);

      // Ornate tilted hovering brass key silhouette
      const keyModel = new THREE.Group();
      keyModel.position.y = 1.24;
      keyModel.rotation.z = 0.42;

      const bow = new THREE.Mesh(keyBowGeo, keyBrassMat);
      bow.position.y = 0.34;
      keyModel.add(bow);

      const collar = new THREE.Mesh(keyCollarGeo, keyBrassMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 0.14;
      keyModel.add(collar);

      const shaft = new THREE.Mesh(keyShaftGeo, keyBrassMat);
      shaft.position.y = -0.14;
      keyModel.add(shaft);

      const toothA = new THREE.Mesh(keyToothAGeo, keyBrassMat);
      toothA.position.set(0.072, -0.32, 0);
      keyModel.add(toothA);

      const toothB = new THREE.Mesh(keyToothBGeo, keyBrassMat);
      toothB.position.set(0.056, -0.22, 0);
      keyModel.add(toothB);

      const tag = new THREE.Mesh(keyTagGeo, keyTagMat);
      tag.position.set(-0.18, 0.22, 0.03);
      tag.rotation.z = 0.32;
      keyModel.add(tag);

      kg.add(keyModel);

      const floorRing = new THREE.Mesh(keyFloorRingGeo, keyFloorMat);
      floorRing.rotation.x = -Math.PI / 2;
      floorRing.position.y = 0.032;
      kg.add(floorRing);

      group.add(kg);
      keyPickups.push({
        id: `key-${i}`,
        x,
        z,
        collected: false,
        group: kg,
        orbMesh: keyModel,
      });
    }
  }

  // ---- Build Reworked Industrial Power Breaker Cabinets (S) ----
  const breakerSwitches: BreakerSwitchVisual[] = [];
  if (includeObjectives) {
    const brkBodyGeo = new THREE.BoxGeometry(0.92, 1.85, 0.48);
    const brkDoorGeo = new THREE.BoxGeometry(0.84, 1.72, 0.05);
    const brkPlinthGeo = new THREE.BoxGeometry(0.98, 0.16, 0.54);
    const brkPipeGeo = new THREE.CylinderGeometry(0.042, 0.042, Math.max(0.6, ch - 1.8), 10);
    const brkHazardGeo = new THREE.PlaneGeometry(0.62, 0.18);
    const brkArmGeo = new THREE.BoxGeometry(0.05, 0.42, 0.05);
    const brkGripGeo = new THREE.CylinderGeometry(0.038, 0.038, 0.18, 10);
    const brkLampGeo = new THREE.CylinderGeometry(0.075, 0.075, 0.06, 12);
    const brkRingGeo = new THREE.RingGeometry(0.58, 0.72, 28);
    geometries.push(
      brkBodyGeo, brkDoorGeo, brkPlinthGeo, brkPipeGeo, brkHazardGeo,
      brkArmGeo, brkGripGeo, brkLampGeo, brkRingGeo,
    );

    const brkSteelMat = new THREE.MeshStandardMaterial({ color: 0x3b444c, roughness: 0.48, metalness: 0.78 });
    const brkDarkMat = new THREE.MeshStandardMaterial({ color: 0x1f252b, roughness: 0.62, metalness: 0.65 });
    const brkRedGripMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.42, metalness: 0.12 });
    extraMaterials.push(brkSteelMat, brkDarkMat, brkRedGripMat);

    for (let i = 0; i < grid.breakerTiles.length; i++) {
      const bt = grid.breakerTiles[i];
      const { x, z } = tileToWorld(grid, bt.col, bt.row);
      const bg = new THREE.Group();
      bg.position.set(x, 0, z);

      const plinth = new THREE.Mesh(brkPlinthGeo, brkDarkMat);
      plinth.position.y = 0.08;
      bg.add(plinth);

      const body = new THREE.Mesh(brkBodyGeo, brkSteelMat);
      body.position.y = 1.08;
      bg.add(body);

      const frontDoor = new THREE.Mesh(brkDoorGeo, mats.metal);
      frontDoor.position.set(0, 1.08, 0.25);
      bg.add(frontDoor);

      // Twin steel conduit pipes running up into the ceiling
      for (const cx of [-0.24, 0.24]) {
        const conduit = new THREE.Mesh(brkPipeGeo, brkDarkMat);
        conduit.position.set(cx, 1.98 + Math.max(0.6, ch - 1.8) / 2, -0.06);
        bg.add(conduit);
      }

      const hazardPlaque = new THREE.Mesh(brkHazardGeo, mats.hazard);
      hazardPlaque.position.set(0, 1.54, 0.282);
      bg.add(hazardPlaque);

      const lampMat = new THREE.MeshStandardMaterial({
        color: 0xff7043,
        emissive: 0xff5722,
        emissiveIntensity: 2.0,
        roughness: 0.2,
      });
      const beamMat = new THREE.MeshBasicMaterial({
        color: 0xff7043,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      extraMaterials.push(lampMat, beamMat);

      const lamp = new THREE.Mesh(brkLampGeo, lampMat);
      lamp.rotation.x = Math.PI / 2;
      lamp.position.set(0, 1.76, 0.295);
      bg.add(lamp);

      // Heavy hinged red rubber-grip throw lever pivot
      const leverPivot = new THREE.Group();
      leverPivot.position.set(0.32, 1.12, 0.26);
      leverPivot.rotation.x = 0.58;
      const arm = new THREE.Mesh(brkArmGeo, mats.metal);
      arm.position.set(0, 0.2, 0.08);
      const grip = new THREE.Mesh(brkGripGeo, brkRedGripMat);
      grip.rotation.z = Math.PI / 2;
      grip.position.set(0.05, 0.39, 0.08);
      leverPivot.add(arm, grip);
      bg.add(leverPivot);

      const floorRing = new THREE.Mesh(brkRingGeo, beamMat);
      floorRing.rotation.x = -Math.PI / 2;
      floorRing.position.y = 0.032;
      bg.add(floorRing);

      group.add(bg);
      breakerSwitches.push({
        id: `breaker-${i}`,
        x,
        z,
        flipped: false,
        group: bg,
        leverMesh: leverPivot,
        lampMat,
        beamMat,
      });
    }
  }

  // ---- Build Reworked Interactive 3D Puzzle Terminal Kiosks (X) ----
  const puzzleTerminals: PuzzleTerminalVisual[] = [];
  if (includeObjectives) {
    const puzPlinthGeo = new THREE.BoxGeometry(1.18, 0.14, 0.82);
    const puzBaseGeo = new THREE.BoxGeometry(1.04, 0.92, 0.66);
    const puzDeckGeo = new THREE.BoxGeometry(1.02, 0.1, 0.42);
    const puzHoodGeo = new THREE.BoxGeometry(0.98, 0.72, 0.32);
    const puzScreenGeo = new THREE.PlaneGeometry(0.84, 0.6);
    const puzHaloGeo = new THREE.TorusGeometry(0.3, 0.034, 8, 24);
    const puzRingGeo = new THREE.RingGeometry(0.76, 0.88, 28);
    geometries.push(
      puzPlinthGeo, puzBaseGeo, puzDeckGeo, puzHoodGeo, puzScreenGeo, puzHaloGeo, puzRingGeo,
    );

    const kioskMat = new THREE.MeshStandardMaterial({ color: 0x262c34, roughness: 0.56, metalness: 0.58 });
    const kioskTrimMat = new THREE.MeshStandardMaterial({ color: 0x15181c, roughness: 0.72, metalness: 0.35 });
    extraMaterials.push(kioskMat, kioskTrimMat);

    const unsolvedScreenTex = createTerminalScreenTexture(false);
    const solvedScreenTex = createTerminalScreenTexture(true);
    extraTextures.push(unsolvedScreenTex, solvedScreenTex);

    for (let i = 0; i < grid.puzzleTiles.length; i++) {
      const pt = grid.puzzleTiles[i];
      const { x, z } = tileToWorld(grid, pt.col, pt.row);
      const kind = getPuzzleKindForLevel(grid.meta.levelNumber + i);
      const pg = new THREE.Group();
      pg.position.set(x, 0, z);

      const plinth = new THREE.Mesh(puzPlinthGeo, kioskTrimMat);
      plinth.position.y = 0.07;
      pg.add(plinth);

      const pedestal = new THREE.Mesh(puzBaseGeo, kioskMat);
      pedestal.position.y = 0.6;
      pg.add(pedestal);

      // Slanted keyboard deck
      const deck = new THREE.Mesh(puzDeckGeo, kioskTrimMat);
      deck.position.set(0, 1.06, 0.24);
      deck.rotation.x = 0.26;
      pg.add(deck);

      // Armored CRT monitor hood
      const hood = new THREE.Mesh(puzHoodGeo, kioskMat);
      hood.position.set(0, 1.44, -0.05);
      hood.rotation.x = -0.2;
      pg.add(hood);

      const screenMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: unsolvedScreenTex,
        emissive: 0xea580c,
        emissiveMap: unsolvedScreenTex,
        emissiveIntensity: 1.5,
        roughness: 0.16,
        metalness: 0.18,
      });
      const haloMat = new THREE.MeshBasicMaterial({
        color: 0xfdba74,
        transparent: true,
        opacity: 0.78,
      });
      const beamMat = new THREE.MeshBasicMaterial({
        color: 0xfb923c,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      extraMaterials.push(screenMat, haloMat, beamMat);

      const screenMesh = new THREE.Mesh(puzScreenGeo, screenMat);
      screenMesh.position.set(0, 1.44, 0.115);
      screenMesh.rotation.x = -0.2;
      pg.add(screenMesh);

      const haloMesh = new THREE.Mesh(puzHaloGeo, haloMat);
      haloMesh.position.set(0, 2.18, -0.05);
      pg.add(haloMesh);

      const floorRing = new THREE.Mesh(puzRingGeo, beamMat);
      floorRing.rotation.x = -Math.PI / 2;
      floorRing.position.y = 0.032;
      pg.add(floorRing);

      let pLight: THREE.PointLight | null = null;
      if (!isSoftwareGl && (graphicsQuality === 'high' || (graphicsQuality === 'medium' && i === 0))) {
        pLight = new THREE.PointLight(0xfb923c, 12, 12, 1.7);
        pLight.position.set(0, 1.85, 0.35);
        pg.add(pLight);
      }

      group.add(pg);
      puzzleTerminals.push({
        id: `puzzle-${i}`,
        kind,
        x,
        z,
        solved: false,
        group: pg,
        screenMat,
        unsolvedScreenMap: unsolvedScreenTex,
        solvedScreenMap: solvedScreenTex,
        haloMesh,
        haloMat,
        beamMat,
        light: pLight,
      });
    }
  }

  // ---- Build Reworked Bonus VHS Signal Tape (T) ----
  let bonusTape: BonusTapeVisual | null = null;
  if (includeObjectives && grid.tapeTile) {
    const tp = tileToWorld(grid, grid.tapeTile.col, grid.tapeTile.row);
    const tg = new THREE.Group();
    tg.position.set(tp.x, 0, tp.z);

    const shellGeo = new THREE.BoxGeometry(0.68, 0.38, 0.11);
    const flapGeo = new THREE.BoxGeometry(0.68, 0.075, 0.13);
    const reelGeo = new THREE.CylinderGeometry(0.088, 0.088, 0.122, 14);
    const labelGeo = new THREE.PlaneGeometry(0.46, 0.11);
    const tapeRingGeo = new THREE.RingGeometry(0.34, 0.44, 24);
    geometries.push(shellGeo, flapGeo, reelGeo, labelGeo, tapeRingGeo);

    const shellMat = new THREE.MeshStandardMaterial({
      color: 0x16141a,
      emissive: 0x3b0764,
      emissiveIntensity: 0.45,
      roughness: 0.38,
      metalness: 0.25,
    });
    const reelMat = new THREE.MeshStandardMaterial({
      color: 0xf4eff7,
      emissive: 0xe879f9,
      emissiveIntensity: 0.55,
      roughness: 0.32,
      metalness: 0.1,
    });
    const labelMat = new THREE.MeshStandardMaterial({
      color: 0xf0abfc,
      emissive: 0xc026d3,
      emissiveIntensity: 1.05,
      roughness: 0.45,
    });
    const tapeFloorMat = new THREE.MeshBasicMaterial({
      color: 0xd946ef,
      transparent: true,
      opacity: 0.32,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    extraMaterials.push(shellMat, reelMat, labelMat, tapeFloorMat);

    const tapeModel = new THREE.Group();
    tapeModel.position.y = 1.24;
    const shell = new THREE.Mesh(shellGeo, shellMat);
    const flap = new THREE.Mesh(flapGeo, shellMat);
    flap.position.set(0, 0.165, 0.01);
    const leftReel = new THREE.Mesh(reelGeo, reelMat);
    leftReel.rotation.x = Math.PI / 2;
    leftReel.position.set(-0.16, -0.02, 0);
    const rightReel = new THREE.Mesh(reelGeo, reelMat);
    rightReel.rotation.x = Math.PI / 2;
    rightReel.position.set(0.16, -0.02, 0);
    const frontLabel = new THREE.Mesh(labelGeo, labelMat);
    frontLabel.position.set(0, 0.1, 0.058);
    const backLabel = new THREE.Mesh(labelGeo, labelMat);
    backLabel.rotation.y = Math.PI;
    backLabel.position.set(0, 0.1, -0.058);
    tapeModel.add(shell, flap, leftReel, rightReel, frontLabel, backLabel);
    tg.add(tapeModel);

    const tRing = new THREE.Mesh(tapeRingGeo, tapeFloorMat);
    tRing.rotation.x = -Math.PI / 2;
    tRing.position.y = 0.032;
    tg.add(tRing);

    group.add(tg);
    bonusTape = {
      x: tp.x,
      z: tp.z,
      collected: false,
      group: tg,
      tapeMesh: tapeModel,
    };
  }

  // ---- Build Realistic Wall-Mounted Escape Door (matches reference Level_0 wooden flush door!) ----
  const doorTileWorld = tileToWorld(grid, grid.doorTile.col, grid.doorTile.row);
  const maxAniso = graphicsQuality === 'low' ? 1 : graphicsQuality === 'high' ? 8 : 4;
  // Stick dead-flush against the south inner face of the north outer wall (row = 0)
  const wallFaceZ = doorTileWorld.z - ts / 2 + 0.02;
  const doorW = 1.24;
  const doorH = 2.48;
  const jambT = 0.095;
  const jambD = 0.075;

  const doorGroup = new THREE.Group();
  doorGroup.position.set(doorTileWorld.x, 0, wallFaceZ);
  doorGroup.visible = includeObjectives;

  const woodMaps = createEscapeDoorWoodMaps(maxAniso, graphicsQuality);
  extraTextures.push(woodMaps.map);
  if (woodMaps.bumpMap) extraTextures.push(woodMaps.bumpMap);
  if (woodMaps.roughnessMap) extraTextures.push(woodMaps.roughnessMap);

  const doorPanelMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: woodMaps.map,
    ...(woodMaps.bumpMap ? { bumpMap: woodMaps.bumpMap, bumpScale: 0.018 } : {}),
    ...(woodMaps.roughnessMap ? { roughnessMap: woodMaps.roughnessMap, roughness: 1.0 } : { roughness: 0.62 }),
    metalness: 0.05,
  });
  const doorFrameMat = new THREE.MeshStandardMaterial({
    color: grid.meta.id === 'backrooms' ? 0xb59b6d : 0x9b8662,
    roughness: 0.72,
    metalness: 0.04,
  });
  const hingeMat = new THREE.MeshStandardMaterial({
    color: 0x26211e,
    roughness: 0.38,
    metalness: 0.85,
  });
  const lockSteelMat = new THREE.MeshStandardMaterial({
    color: 0xbec5cc,
    roughness: 0.24,
    metalness: 0.92,
  });
  const doorSignMat = new THREE.MeshStandardMaterial({
    color: 0xd92632,
    emissive: 0xd92632,
    emissiveIntensity: 1.6,
    roughness: 0.28,
    metalness: 0.2,
  });
  const portalLightMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.0,
  });
  const seamGlowMat = new THREE.MeshBasicMaterial({
    color: 0xff5a45,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const lightShaftMat = new THREE.MeshBasicMaterial({
    color: 0xfff5d6,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const lockedFloorGlowMat = new THREE.MeshBasicMaterial({
    color: 0xff4238,
    transparent: true,
    opacity: 0.24,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  extraMaterials.push(
    doorPanelMat, doorFrameMat, hingeMat, lockSteelMat, doorSignMat,
    portalLightMat, seamGlowMat, lightShaftMat, lockedFloorGlowMat,
  );

  // Light tan wood molding frame (left jamb, right jamb, top lintel) hugging wall flush to floor
  const sideJambGeo = new THREE.BoxGeometry(jambT, doorH + jambT, jambD);
  const topJambGeo = new THREE.BoxGeometry(doorW + jambT * 2, jambT, jambD);
  const doorLeafGeo = new THREE.BoxGeometry(doorW, doorH, 0.055);
  const hingeGeo = new THREE.BoxGeometry(0.036, 0.13, 0.03);
  const lockPlateGeo = new THREE.BoxGeometry(0.11, 0.3, 0.036);
  const lockCapGeo = new THREE.BoxGeometry(0.095, 0.095, 0.056);
  const leverHandleGeo = new THREE.BoxGeometry(0.16, 0.03, 0.032);
  const statusDotGeo = new THREE.SphereGeometry(0.022, 10, 10);
  const portalGeo = new THREE.PlaneGeometry(doorW - 0.02, doorH - 0.02);
  const seamStripVGeo = new THREE.PlaneGeometry(0.055, doorH + 0.08);
  const seamStripHGeo = new THREE.PlaneGeometry(doorW + 0.18, 0.075);
  const shaftGeo = new THREE.PlaneGeometry(doorW * 2.4, 11.2);
  const rayGeo = new THREE.PlaneGeometry(doorW * 2.2, 6.2);
  const lockPoolGeo = new THREE.PlaneGeometry(doorW * 1.9, 3.6);
  const headerBarGeo = new THREE.BoxGeometry(doorW + 0.24, 0.12, 0.09);
  geometries.push(
    sideJambGeo, topJambGeo, doorLeafGeo, hingeGeo, lockPlateGeo,
    lockCapGeo, leverHandleGeo, statusDotGeo, portalGeo, seamStripVGeo,
    seamStripHGeo, shaftGeo, rayGeo, lockPoolGeo, headerBarGeo,
  );

  const leftJamb = new THREE.Mesh(sideJambGeo, doorFrameMat);
  leftJamb.position.set(-(doorW / 2 + jambT / 2), (doorH + jambT) / 2, jambD / 2);
  const rightJamb = new THREE.Mesh(sideJambGeo, doorFrameMat);
  rightJamb.position.set(doorW / 2 + jambT / 2, (doorH + jambT) / 2, jambD / 2);
  const topJamb = new THREE.Mesh(topJambGeo, doorFrameMat);
  topJamb.position.set(0, doorH + jambT / 2, jambD / 2);
  doorGroup.add(leftJamb, rightJamb, topJamb);

  // Glowing overhead beacon strip right above the door lintel so the Escape Door always reads as a bright light source
  const headerBeacon = new THREE.Mesh(headerBarGeo, doorSignMat);
  headerBeacon.position.set(0, doorH + jambT + 0.14, jambD / 2 + 0.02);
  doorGroup.add(headerBeacon);

  // Glowing light leak framing the door seam even while locked (turns blazing white-gold when unlocked!)
  const seamLeft = new THREE.Mesh(seamStripVGeo, seamGlowMat);
  seamLeft.position.set(-(doorW / 2 + 0.01), doorH / 2, 0.082);
  const seamRight = new THREE.Mesh(seamStripVGeo, seamGlowMat);
  seamRight.position.set(doorW / 2 + 0.01, doorH / 2, 0.082);
  const seamTop = new THREE.Mesh(seamStripHGeo, seamGlowMat);
  seamTop.position.set(0, doorH + 0.01, 0.082);
  const seamBottom = new THREE.Mesh(seamStripHGeo, seamGlowMat);
  seamBottom.position.set(0, 0.032, 0.088);
  doorGroup.add(seamLeft, seamRight, seamTop, seamBottom);

  // Subtle floor light spill even while locked (amplified strongly once door unlocks)
  const lockedPool = new THREE.Mesh(lockPoolGeo, lockedFloorGlowMat);
  lockedPool.rotation.x = -Math.PI / 2;
  lockedPool.position.set(0, 0.022, 1.8);
  doorGroup.add(lockedPool);

  // Recessed blazing white/golden portal revealed directly behind the swinging door
  const portalMesh = new THREE.Mesh(portalGeo, portalLightMat);
  portalMesh.position.set(0, doorH / 2, 0.016);
  doorGroup.add(portalMesh);

  // Long volumetric floor light spill stretching 11m down the corridor when unlocked & open
  const floorShaft = new THREE.Mesh(shaftGeo, lightShaftMat);
  floorShaft.rotation.x = -Math.PI / 2;
  floorShaft.position.set(0, 0.028, 5.55);
  doorGroup.add(floorShaft);

  // Dual intersecting volumetric rays streaming outward from the blazing doorway
  const rayA = new THREE.Mesh(rayGeo, lightShaftMat);
  rayA.rotation.x = -Math.PI / 2;
  rayA.position.set(0, 1.24, 3.05);
  const rayB = new THREE.Mesh(rayGeo, lightShaftMat);
  rayB.rotation.set(0, Math.PI / 2, 0);
  rayB.position.set(0, 1.24, 3.05);
  doorGroup.add(rayA, rayB);

  // Left-edge hinge pivot containing the wooden slab door, 3 hinges, and commercial steel lever handle
  const hingePivot = new THREE.Group();
  hingePivot.position.set(-doorW / 2, 0, 0.036);

  const doorLeaf = new THREE.Mesh(doorLeafGeo, doorPanelMat);
  doorLeaf.position.set(doorW / 2, doorH / 2, 0);
  hingePivot.add(doorLeaf);

  // 3 dark metal butt hinges on left edge matching reference image
  for (const hy of [0.34, 1.24, 2.08]) {
    const hinge = new THREE.Mesh(hingeGeo, hingeMat);
    hinge.position.set(0.012, hy, 0.026);
    hingePivot.add(hinge);
  }

  // Commercial brushed-steel lock escutcheon + upper cylinder/card housing + horizontal lever handle on right edge
  const lockX = doorW - 0.135;
  const lockPlate = new THREE.Mesh(lockPlateGeo, lockSteelMat);
  lockPlate.position.set(lockX, 1.06, 0.038);
  hingePivot.add(lockPlate);

  const lockCap = new THREE.Mesh(lockCapGeo, lockSteelMat);
  lockCap.position.set(lockX, 1.15, 0.048);
  hingePivot.add(lockCap);

  const leverHandle = new THREE.Mesh(leverHandleGeo, lockSteelMat);
  leverHandle.position.set(lockX - 0.068, 1.01, 0.088);
  hingePivot.add(leverHandle);

  const statusDot = new THREE.Mesh(statusDotGeo, doorSignMat);
  statusDot.position.set(lockX, 1.24, 0.064);
  hingePivot.add(statusDot);

  doorGroup.add(hingePivot);

  let doorLight: THREE.PointLight | null = null;
  if (includeObjectives && !isSoftwareGl && graphicsQuality !== 'low') {
    doorLight = new THREE.PointLight(0xff4238, 14, 18, 1.45);
    doorLight.position.set(0, 1.85, 1.35);
    doorGroup.add(doorLight);
  }
  group.add(doorGroup);

  const escapeDoor: EscapeDoorVisual = {
    x: doorTileWorld.x,
    z: wallFaceZ + 0.55,
    unlocked: false,
    openProgress: 0,
    group: doorGroup,
    hingePivot,
    panelMat: doorPanelMat,
    signMat: doorSignMat,
    seamGlowMat,
    portalLightMat,
    lightShaftMat,
    light: doorLight,
  };

  // Quality-scaled ambient floating dust motes
  const dustCount = graphicsQuality === 'low' ? 40 : graphicsQuality === 'high' ? 260 : 120;
  const dustPositions = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dustPositions[i * 3] = (Math.random() - 0.5) * worldW * 0.85;
    dustPositions[i * 3 + 1] = 0.4 + Math.random() * (ch - 0.6);
    dustPositions[i * 3 + 2] = (Math.random() - 0.5) * worldH * 0.85;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  geometries.push(dustGeo);

  const dustMat = new THREE.PointsMaterial({
    color: grid.meta.keyLightHex,
    size: graphicsQuality === 'high' ? 0.1 : 0.085,
    transparent: true,
    opacity: grid.meta.id === 'poolrooms' ? 0.25 : 0.36,
    depthWrite: false,
  });
  extraMaterials.push(dustMat);
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  dustPoints.frustumCulled = false;
  group.add(dustPoints);

  return {
    group,
    staticRayMeshes,
    flickerLights,
    sconceBulbs,
    dustPoints,
    keyPickups,
    breakerSwitches,
    puzzleTerminals,
    bonusTape,
    escapeDoor,
    dispose: () => {
      for (const geo of geometries) geo.dispose();
      for (const m of extraMaterials) m.dispose();
      for (const t of extraTextures) t.dispose();
      for (const d of artLib.disposables) d.dispose();
    },
  };
}
