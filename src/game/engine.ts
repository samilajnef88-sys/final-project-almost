import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  DIFFICULTY_CONFIGS,
  type CustomEnemy,
  type GameMode,
  type GameOverSnapshot,
  type GameScreenState,
  type GameSettings,
  type HitMarkerKind,
  type HudSnapshot,
  type MapId,
  type MultiplayerPlayerState,
  type PuzzleKind,
  type RadarBlip,
  type VictorySnapshot,
  type WeaponId,
} from '../types/game';
import { buildMapScene, type BuiltMapScene } from './mapBuilder';
import { getNextMapId, getSolidColliders, parseMapGrid, tileToWorld, type AABB2D, type MapGridDefinition } from './maps';
import { getPuzzleLabel } from './puzzles';
import { getSupportHeightAt, pickSpawnTileAwayFrom, resolveCircleCollisions } from './pathfinding';
import {
  PLAYER_CONSTANTS,
  computeDangerLevel,
  shouldPauseDuringPuzzle,
  stepEnemyAI,
  stepPlayerKinematics,
  type EnemyAIState,
  type PlayerKinematics,
} from './rules';
import {
  MAX_SILENCER_DURABILITY,
  WEAPON_ORDER,
  WEAPONS,
  applyReload,
  canWeaponEquipSilencer,
  computeBulletDamage,
  computeDynamicCrosshairSpreadPx,
  computeEnemyMaxHp,
  consumeSilencerDurability,
  createInitialAmmoMap,
  getShotHearRange,
  type WeaponAmmoState,
} from './weapons';
import { buildWeaponViewModel, type WeaponViewModel } from './weaponBuilder';
import { createMapMaterials, type MapMaterialSet } from './textures';
import { HorrorAudioEngine } from './audio';
import {
  getBestEscapeTime,
  getBestSurvivalTime,
  setBestEscapeTime,
  setBestSurvivalTime,
} from '../utils/enemyStorage';

interface LiveEnemyVisual {
  ai: EnemyAIState;
  data: CustomEnemy;
  group: THREE.Group;
  faceMesh: THREE.Mesh;
  auraMesh: THREE.Mesh;
  shadowMesh: THREE.Mesh;
  texture: THREE.Texture;
  hp: number;
  maxHp: number;
  hitFlashTimer: number;
  wasFlashing: boolean;
  hpBarGroup: THREE.Group;
  hpBarFill: THREE.Mesh;
  hpBarMat: THREE.MeshBasicMaterial;
}

interface TracerEffect {
  line: THREE.Line;
  mat: THREE.LineBasicMaterial;
  life: number;
  maxLife: number;
}

interface SparkParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

interface AmmoPickupVisual {
  group: THREE.Group;
  x: number;
  z: number;
  collected: boolean;
  bobPhase: number;
}

interface SilencerPickupVisual {
  group: THREE.Group;
  itemMesh: THREE.Group;
  x: number;
  z: number;
  collected: boolean;
  bobPhase: number;
}

interface RemotePlayerVisual {
  group: THREE.Group;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetYaw: number;
  labelMat?: THREE.SpriteMaterial;
}

export interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onGameOver: (snapshot: GameOverSnapshot) => void;
  onVictory: (snapshot: VictorySnapshot) => void;
  onPointerLockChange: (locked: boolean) => void;
  onLocalMoveBroadcast?: (x: number, y: number, z: number, yaw: number, alive: boolean) => void;
  onLocalCaughtBroadcast?: (killerName: string) => void;
}

const _tmpVec = new THREE.Vector3();
const _billboardQuat = new THREE.Quaternion();
const _rayNdc = new THREE.Vector2();
const _hitPoint = new THREE.Vector3();
const _muzzleWorld = new THREE.Vector3();
const _deathPos = new THREE.Vector3();
const MAX_ACTIVE_SPARKS = 60;

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class FriendsHorrorEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private audio = new HorrorAudioEngine();
  private isSoftwareGl: boolean;

  private mapId: MapId = 'backrooms';
  private grid: MapGridDefinition;
  private colliders: AABB2D[] = [];
  private mapMats: MapMaterialSet | null = null;
  private builtMap: BuiltMapScene | null = null;

  private hemiLight: THREE.HemisphereLight;
  private keyDirLight: THREE.DirectionalLight;
  private flashlight: THREE.SpotLight;
  private flashlightTarget: THREE.Object3D;
  private handRimLight: THREE.PointLight;
  private envTexture: THREE.Texture | null = null;
  private envAttempted = false;
  private enemyTextureCache = new Map<string, THREE.Texture>();
  private enemyHpBgMat = new THREE.MeshBasicMaterial({
    color: 0x090b0f,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
  });
  private sparkMatCache = new Map<number, THREE.MeshBasicMaterial>();
  private flashlightOn = true;

  private screenState: GameScreenState = 'title';
  private mode: GameMode = 'escape';
  private settings: GameSettings;
  private enemyRoster: CustomEnemy[] = [];
  private liveEnemies: LiveEnemyVisual[] = [];
  private remotePlayers = new Map<string, RemotePlayerVisual>();

  private player: PlayerKinematics = {
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    pitch: 0,
    grounded: true,
    stamina: 1,
    exhausted: false,
    coyoteTimer: 0.12,
    jumpBufferTimer: 0,
  };

  private keysHeld = new Set<string>();
  private jumpQueued = false;
  private isPointerLocked = false;
  private isDraggingLook = false;
  private lastDragX = 0;
  private lastDragY = 0;

  private elapsedTotal = 0;
  private survivedSeconds = 0;
  private closeCalls = 0;
  private spawnTimer = 0;
  private stepDistAccum = 0;
  private headBobPhase = 0;
  private cameraTrauma = 0;
  private jumpscareTimer = 0;
  private pendingCatch: { enemy: LiveEnemyVisual } | null = null;
  private hudEmitAccum = 0;
  private mpEmitAccum = 0;

  private keysCollected = 0;
  private keysRequired = 0;
  private breakersFlipped = 0;
  private breakersRequired = 0;
  private puzzlesSolved = 0;
  private puzzlesRequired = 0;
  private nearbyPuzzle: { id: string; kind: PuzzleKind; label: string } | null = null;
  private puzzleOpenId: string | null = null;
  private tapeCollected = false;
  private doorUnlocked = false;
  private pickupToast = '';
  private pickupToastTimer = 0;
  private smoothSpeed = 0;
  private smoothBobAmp = 0;
  private fpsAccumTime = 0;
  private fpsAccumFrames = 0;
  private currentFps = 60;

  // ---- MICROPHONE VOICE DETECTION STATE ----
  private micStream: MediaStream | null = null;
  private micCtx: AudioContext | null = null;
  private micAnalyser: AnalyserNode | null = null;
  private micData: Uint8Array<ArrayBuffer> | null = null;
  private micActive = false;
  private micLoudness = 0;
  private lastIsSprinting = false;
  private pendingJumpNoise = false;
  private pendingLandNoise = false;
  private pendingGunshotRange = 0;

  // ---- SHOOTER MODE STATE ----
  private weaponModels = new Map<WeaponId, WeaponViewModel>();
  private weaponRig = new THREE.Group();
  private activeWeaponId: WeaponId = 'pistol';
  private ammoMap: Record<WeaponId, WeaponAmmoState> = createInitialAmmoMap();
  private fireHeld = false;
  private fireCooldown = 0;
  private adsHeld = false;
  private adsToggle = false;
  private adsBlend = 0; // 0 hip -> 1 ADS
  private recoilKick = 0;
  private recoilBloom = 0;
  private swapAnim = 0; // 1 dropped -> 0 ready
  private reloadTimer = 0;
  private muzzleFlashTimer = 0;
  private hitMarkerTimer = 0;
  private hitMarkerKind: HitMarkerKind = 'none';
  private kills = 0;
  private headshots = 0;
  private swayX = 0;
  private swayY = 0;
  private smoothSwayX = 0;
  private smoothSwayY = 0;
  private weaponBobPhase = 0;
  private smoothBobFactor = 0;
  private smoothSprintBlend = 0;
  private weaponCurPos = new THREE.Vector3(0.23, -0.2, -0.44);
  private weaponCurRot = new THREE.Euler(0.012, -0.022, 0);
  private weaponRigInitialized = false;
  private tracers: TracerEffect[] = [];
  private sparks: SparkParticle[] = [];
  private ammoPickups: AmmoPickupVisual[] = [];
  private silencerPickups: SilencerPickupVisual[] = [];
  private silencerDurability = 0; // 0 = none / broken, 1..100 = usable
  private silencerAttached = false;
  private raycaster = new THREE.Raycaster();
  private sparkGeo = new THREE.BoxGeometry(0.08, 0.08, 0.08);
  private hpBgGeo = new THREE.PlaneGeometry(1.5, 0.14);
  private hpFillGeo = new THREE.PlaneGeometry(1.42, 0.09);
  private ammoBoxGeo = new THREE.BoxGeometry(0.62, 0.34, 0.42);
  private ammoStripeGeo = new THREE.BoxGeometry(0.64, 0.08, 0.44);
  private ammoRingGeo = new THREE.RingGeometry(0.45, 0.58, 20);
  private silencerBodyGeo = new THREE.CylinderGeometry(0.085, 0.085, 0.72, 14);
  private silencerCollarGeo = new THREE.CylinderGeometry(0.11, 0.105, 0.14, 12);
  private silencerBandGeo = new THREE.CylinderGeometry(0.094, 0.094, 0.06, 14);
  private silencerRingGeo = new THREE.RingGeometry(0.44, 0.57, 20);
  private silencerBodyMat = new THREE.MeshStandardMaterial({ color: 0x171c24, roughness: 0.38, metalness: 0.86 });
  private silencerCollarMat = new THREE.MeshStandardMaterial({ color: 0x323a48, roughness: 0.32, metalness: 0.92 });
  private silencerBandMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.5,
    roughness: 0.25,
    metalness: 0.4,
  });
  private silencerRingMat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0.44,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  private ammoBoxMat = new THREE.MeshStandardMaterial({ color: 0x3f5438, roughness: 0.55, metalness: 0.35 });
  private ammoStripeMat = new THREE.MeshStandardMaterial({
    color: 0xf5c542,
    emissive: 0xd9a026,
    emissiveIntensity: 1.4,
    roughness: 0.3,
  });
  private ammoRingMat = new THREE.MeshBasicMaterial({
    color: 0x69ff9c,
    transparent: true,
    opacity: 0.35,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  private rafId = 0;
  private lastFrameTime = 0;
  private disposed = false;
  private resizeObserver: ResizeObserver;
  private textureLoader = new THREE.TextureLoader();
  private auraCanvasTex: THREE.CanvasTexture;
  private enemyPlaneGeo = new THREE.PlaneGeometry(2.35, 2.35);
  private auraPlaneGeo = new THREE.PlaneGeometry(3.25, 3.25);
  private shadowDiscGeo = new THREE.CircleGeometry(1.18, 24);

  constructor(
    container: HTMLElement,
    initialSettings: GameSettings,
    initialMap: MapId,
    initialRoster: CustomEnemy[],
    callbacks: EngineCallbacks,
  ) {
    this.container = container;
    this.settings = { ...initialSettings };
    this.mapId = initialMap;
    this.enemyRoster = [...initialRoster];
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareGl();

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      this.settings.fov,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      95,
    );

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl && this.settings.graphicsQuality !== 'low',
        powerPreference: 'high-performance',
      });
    } catch {
      renderer = new THREE.WebGLRenderer({
        antialias: false,
        powerPreference: 'default',
      });
    }
    this.renderer = renderer;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.applyRendererQuality();
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(Math.max(1, container.clientWidth), Math.max(1, container.clientHeight));

    this.renderer.domElement.setAttribute('data-testid', 'game-canvas');
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // Studio environment map created lazily for medium/high quality (skipped on low for peak integrated GPU FPS)
    this.syncEnvironmentMap();

    // Base atmospheric lights (updated per map theme)
    this.hemiLight = new THREE.HemisphereLight(0x7b989e, 0x1e1d18, 0.85);
    this.scene.add(this.hemiLight);

    this.keyDirLight = new THREE.DirectionalLight(0xd9e8d2, 0.45);
    this.keyDirLight.position.set(14, 24, 12);
    this.scene.add(this.keyDirLight);

    // Player flashlight cone
    this.flashlight = new THREE.SpotLight(0xfff1d6, 58, 48, Math.PI / 5.2, 0.55, 1.25);
    this.flashlightTarget = new THREE.Object3D();
    this.scene.add(this.flashlight);
    this.scene.add(this.flashlightTarget);
    this.flashlight.target = this.flashlightTarget;

    // Mount camera to scene so first-person 3D weapon viewmodels render attached to view
    this.scene.add(this.camera);
    // Subtle close-range hand/weapon rim light so gloved hands & metal catch light even in Blackout mode
    this.handRimLight = new THREE.PointLight(0xd9e0e8, 0.06, 2.2, 2.0);
    this.handRimLight.position.set(0.32, 0.32, -0.35);
    this.camera.add(this.handRimLight);

    this.camera.add(this.weaponRig);
    this.weaponRig.visible = this.settings.shooterEnabled;
    this.handRimLight.visible = this.weaponRig.visible;
    if (this.settings.shooterEnabled) {
      this.ensureWeaponModel(this.activeWeaponId);
    }

    // Soft radial aura texture behind floating meme faces
    const auraC = document.createElement('canvas');
    auraC.width = 128;
    auraC.height = 128;
    const actx = auraC.getContext('2d')!;
    const agrad = actx.createRadialGradient(64, 64, 10, 64, 64, 62);
    agrad.addColorStop(0, 'rgba(255,255,255,0.42)');
    agrad.addColorStop(0.55, 'rgba(255,255,255,0.12)');
    agrad.addColorStop(1, 'rgba(255,255,255,0)');
    actx.fillStyle = agrad;
    actx.fillRect(0, 0, 128, 128);
    this.auraCanvasTex = new THREE.CanvasTexture(auraC);
    this.auraCanvasTex.colorSpace = THREE.SRGBColorSpace;

    this.grid = parseMapGrid(this.mapId);
    this.rebuildWorld(this.mapId);
    this.spawnTitleShowcaseEnemies();
    this.resetPlayerToSpawn();

    this.audio.setVolume(this.settings.masterVolume, this.settings.muted);
    this.audio.setBassBoost(this.settings.bassBoost ?? 'off');

    if (!this.isSoftwareGl) {
      try {
        this.renderer.compile(this.scene, this.camera);
      } catch {
        // Ignore non-fatal precompile failures; Three.js will compile lazily on draw
      }
    }

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);
    this.bindEvents();

    this.lastFrameTime = performance.now();
    this.startLoop();
  }

  private syncEnvironmentMap(): void {
    if (this.settings.graphicsQuality === 'low') {
      this.scene.environment = null;
      return;
    }
    if (!this.envAttempted) {
      this.envAttempted = true;
      try {
        const pmrem = new THREE.PMREMGenerator(this.renderer);
        this.envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
        pmrem.dispose();
      } catch {
        this.envTexture = null;
      }
    }
    this.scene.environment = this.envTexture;
  }

  private ensureWeaponModel(id: WeaponId): WeaponViewModel {
    const existing = this.weaponModels.get(id);
    if (existing) return existing;
    const maxAniso =
      this.settings.graphicsQuality === 'low'
        ? 1
        : Math.min(4, this.renderer.capabilities.getMaxAnisotropy?.() ?? 4);
    const vm = buildWeaponViewModel(id, maxAniso);
    vm.root.visible = id === this.activeWeaponId;
    this.weaponRig.add(vm.root);
    this.weaponModels.set(id, vm);
    this.syncWeaponSilencerVisual(id);
    return vm;
  }

  private applyRendererQuality(): void {
    const q = this.settings.graphicsQuality;
    // No light casts shadows in this engine; keeping shadowMap disabled eliminates unused shader overhead.
    this.renderer.shadowMap.enabled = false;
    this.renderer.shadowMap.autoUpdate = false;
    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
      return;
    }
    const maxDpr = window.devicePixelRatio || 1;
    const targetDpr = q === 'low' ? 0.75 : q === 'high' ? Math.min(maxDpr, 1.5) : 1.0;
    this.renderer.setPixelRatio(targetDpr);
    if (this.scene) this.syncEnvironmentMap();
  }

  private preloadAllEnemyClips(): void {
    const allClips = this.enemyRoster.flatMap((e) => e.soundClips ?? []);
    if (allClips.length > 0) {
      void this.audio.preloadClips(allClips);
    }
  }

  private resetObjectives(): void {
    this.keysCollected = 0;
    this.breakersFlipped = 0;
    this.puzzlesSolved = 0;
    this.nearbyPuzzle = null;
    this.puzzleOpenId = null;
    this.tapeCollected = false;
    this.doorUnlocked = false;
    this.pickupToast = '';
    this.pickupToastTimer = 0;
    if (!this.builtMap) {
      this.keysRequired = 0;
      this.breakersRequired = 0;
      this.puzzlesRequired = 0;
      return;
    }
    this.keysRequired = this.builtMap.keyPickups.length;
    for (const kp of this.builtMap.keyPickups) {
      kp.collected = false;
      kp.group.visible = true;
    }
    this.breakersRequired = this.builtMap.breakerSwitches.length;
    for (const bs of this.builtMap.breakerSwitches) {
      bs.flipped = false;
      bs.leverMesh.rotation.x = 0.55;
      bs.lampMat.color.setHex(0xff7043);
      bs.lampMat.emissive.setHex(0xff5722);
      bs.beamMat.color.setHex(0xff7043);
    }
    this.puzzlesRequired = this.builtMap.puzzleTerminals.length;
    for (const pt of this.builtMap.puzzleTerminals) {
      pt.solved = false;
      pt.screenMat.color.setHex(0xffffff);
      pt.screenMat.emissive.setHex(0xea580c);
      if (pt.unsolvedScreenMap) {
        pt.screenMat.map = pt.unsolvedScreenMap;
        pt.screenMat.emissiveMap = pt.unsolvedScreenMap;
        pt.screenMat.needsUpdate = true;
      }
      pt.haloMat.color.setHex(0xfdba74);
      pt.beamMat.color.setHex(0xfb923c);
      if (pt.light) pt.light.color.setHex(0xfb923c);
    }
    if (this.builtMap.bonusTape) {
      this.builtMap.bonusTape.collected = false;
      this.builtMap.bonusTape.group.visible = true;
    }
    const door = this.builtMap.escapeDoor;
    door.unlocked = false;
    door.openProgress = 0;
    door.hingePivot.rotation.y = 0;
    door.signMat.color.setHex(0xd92632);
    door.signMat.emissive.setHex(0xd92632);
    door.signMat.emissiveIntensity = 2.4;
    if (door.seamGlowMat) {
      door.seamGlowMat.color.setHex(0xff5a45);
      door.seamGlowMat.opacity = 0.85;
    }
    if (door.portalLightMat) door.portalLightMat.opacity = 0;
    if (door.lightShaftMat) door.lightShaftMat.opacity = 0;
    if (door.light) {
      door.light.color.setHex(0xff4238);
      door.light.intensity = 14;
      door.light.distance = 18;
    }
  }

  private unlockEscapeDoor(): void {
    this.doorUnlocked = true;
    this.audio.playDoorUnlockOpen();
    this.pickupToast = 'Escape Door Unlocked — Run to the Light!';
    this.pickupToastTimer = 4.6;
    if (!this.builtMap) return;
    const door = this.builtMap.escapeDoor;
    door.unlocked = true;
    door.signMat.color.setHex(0xffffff);
    door.signMat.emissive.setHex(0xfff0b8);
    door.signMat.emissiveIntensity = 4.2;
    if (door.seamGlowMat) {
      door.seamGlowMat.color.setHex(0xfff5d6);
      door.seamGlowMat.opacity = 1.0;
    }
    if (door.light) {
      door.light.color.setHex(0xfff4d6);
      door.light.intensity = 55;
      door.light.distance = 34;
    }
  }

  private checkDoorUnlock(): boolean {
    if (
      this.keysCollected >= this.keysRequired &&
      this.breakersFlipped >= this.breakersRequired &&
      this.puzzlesSolved >= this.puzzlesRequired &&
      !this.doorUnlocked
    ) {
      this.unlockEscapeDoor();
      return true;
    }
    return false;
  }

  public setPuzzleModalActive(puzzleId: string | null): void {
    this.puzzleOpenId = puzzleId;
    if (puzzleId) {
      this.keysHeld.clear();
      this.fireHeld = false;
      this.jumpQueued = false;
      this.exitPointerLock();
    } else {
      this.lastFrameTime = performance.now();
    }
  }

  public completePuzzle(puzzleId: string): void {
    this.puzzleOpenId = null;
    if (!this.builtMap) return;
    const pt = this.builtMap.puzzleTerminals.find((t) => t.id === puzzleId);
    if (!pt || pt.solved) return;
    pt.solved = true;
    pt.screenMat.color.setHex(0xffffff);
    pt.screenMat.emissive.setHex(0x16a34a);
    if (pt.solvedScreenMap) {
      pt.screenMat.map = pt.solvedScreenMap;
      pt.screenMat.emissiveMap = pt.solvedScreenMap;
      pt.screenMat.needsUpdate = true;
    }
    pt.haloMat.color.setHex(0x69ffad);
    pt.beamMat.color.setHex(0x26d975);
    if (pt.light) pt.light.color.setHex(0x26d975);
    this.puzzlesSolved += 1;
    this.audio.playPuzzleSolved();
    if (!this.checkDoorUnlock()) {
      this.pickupToast = `Terminal Unlocked (${this.puzzlesSolved}/${this.puzzlesRequired})`;
      this.pickupToastTimer = 3.2;
    }
    this.nearbyPuzzle = null;
    this.lastFrameTime = performance.now();
    this.emitHudNow();
  }

  public playPuzzleTick(pitch = 1.0): void {
    this.audio.playPuzzleTick(pitch);
  }

  public updateSettings(next: GameSettings): void {
    const qualityChanged = next.graphicsQuality !== this.settings.graphicsQuality;
    const shooterChanged = next.shooterEnabled !== this.settings.shooterEnabled;
    const diffChanged = next.difficulty !== this.settings.difficulty;
    const micChanged = next.micDetectionEnabled !== this.settings.micDetectionEnabled;
    const blindChanged = next.blindHearingMode !== this.settings.blindHearingMode;
    const darkerChanged = next.darkerAtmosphere !== this.settings.darkerAtmosphere;
    this.settings = { ...next };
    this.camera.fov = this.settings.fov;
    this.camera.updateProjectionMatrix();
    this.audio.setVolume(this.settings.masterVolume, this.settings.muted);
    this.audio.setBassBoost(this.settings.bassBoost ?? 'off');
    if (micChanged) {
      if (this.settings.micDetectionEnabled) {
        void this.enableMicrophone();
      } else {
        this.disableMicrophone();
      }
      this.emitHudNow();
    }
    if (blindChanged) {
      this.emitHudNow();
    }
    if (diffChanged || darkerChanged) {
      this.applyAtmosphereForDifficulty();
      this.emitHudNow();
    }
    if (shooterChanged) {
      this.weaponRig.visible = this.settings.shooterEnabled && this.screenState === 'playing';
      this.handRimLight.visible = this.weaponRig.visible;
      if (this.settings.shooterEnabled) {
        this.ensureWeaponModel(this.activeWeaponId);
        if (this.ammoPickups.length === 0 && this.screenState === 'playing') {
          this.spawnMapAmmoCrates();
        }
        if (this.silencerPickups.length === 0 && this.screenState === 'playing') {
          this.spawnMapSilencers();
        }
      } else {
        this.fireHeld = false;
        this.adsHeld = false;
        this.adsToggle = false;
        this.adsBlend = 0;
      }
      this.emitHudNow();
    }
    if (qualityChanged) {
      this.applyRendererQuality();
      const prevState = this.screenState;
      this.rebuildWorld(this.mapId);
      if (prevState === 'title') {
        this.spawnTitleShowcaseEnemies();
      } else if (prevState === 'playing' || prevState === 'paused') {
        this.resetObjectives();
        this.spawnInitialRunEnemies();
        if (this.settings.shooterEnabled) {
          this.spawnMapAmmoCrates();
          this.spawnMapSilencers();
        }
      }
    }
  }

  public updateRoster(roster: CustomEnemy[]): void {
    this.enemyRoster = [...roster];
    this.preloadAllEnemyClips();
    if (this.screenState === 'title') {
      this.spawnTitleShowcaseEnemies();
    }
  }

  public setMap(mapId: MapId): void {
    if (this.mapId === mapId && this.builtMap) return;
    this.mapId = mapId;
    this.rebuildWorld(mapId);
    this.resetPlayerToSpawn();
    if (this.screenState === 'title') {
      this.spawnTitleShowcaseEnemies();
    }
  }

  public startRun(mode: GameMode, mapId: MapId): void {
    this.audio.unlock();
    const prevInclude = this.mode === 'escape' || this.mode === 'multiplayer';
    const nextInclude = mode === 'escape' || mode === 'multiplayer';
    this.mode = mode;
    if (this.mapId !== mapId || prevInclude !== nextInclude || !this.builtMap) {
      this.mapId = mapId;
      this.rebuildWorld(mapId);
    }
    this.keysHeld.clear();
    this.jumpQueued = false;
    this.pendingCatch = null;
    this.jumpscareTimer = 0;
    this.cameraTrauma = 0;
    this.survivedSeconds = 0;
    this.closeCalls = 0;
    this.stepDistAccum = 0;
    this.headBobPhase = 0;
    this.weaponBobPhase = 0;
    this.smoothBobFactor = 0;
    this.smoothSprintBlend = 0;
    this.weaponRigInitialized = false;
    this.flashlightOn = true;
    this.resetObjectives();
    this.resetPlayerToSpawn();
    this.resetShooterState();
    this.applyAtmosphereForDifficulty();
    this.preloadAllEnemyClips();
    this.spawnInitialRunEnemies();
    if (this.settings.shooterEnabled) {
      this.spawnMapAmmoCrates();
      this.spawnMapSilencers();
    }

    const diff = DIFFICULTY_CONFIGS[this.settings.difficulty] ?? DIFFICULTY_CONFIGS.normal;
    this.spawnTimer = diff.spawnIntervalSec;
    this.screenState = 'playing';
    this.weaponRig.visible = this.settings.shooterEnabled;
    this.handRimLight.visible = this.weaponRig.visible;
    if (this.settings.shooterEnabled) {
      this.ensureWeaponModel(this.activeWeaponId);
    }
    if (this.settings.micDetectionEnabled) {
      void this.enableMicrophone();
    }
    this.audio.setPaused(false);
    document.body.dataset.state = 'playing';
    this.emitHudNow();
  }

  public setPaused(paused: boolean): void {
    if (this.screenState !== 'playing' && this.screenState !== 'paused') return;
    this.screenState = paused ? 'paused' : 'playing';
    document.body.dataset.state = this.screenState;
    this.audio.setPaused(paused);
    if (paused) {
      this.keysHeld.clear();
      this.exitPointerLock();
    } else {
      this.audio.unlock();
      this.lastFrameTime = performance.now();
    }
  }

  public returnToTitle(): void {
    this.screenState = 'title';
    document.body.dataset.state = 'title';
    this.pendingCatch = null;
    this.jumpscareTimer = 0;
    this.fireHeld = false;
    this.adsHeld = false;
    this.adsToggle = false;
    this.weaponRig.visible = false;
    this.handRimLight.visible = false;
    this.clearShooterEffects();
    this.keysHeld.clear();
    this.exitPointerLock();
    this.audio.clearEnemySounds();
    this.audio.setPaused(true);
    this.spawnTitleShowcaseEnemies();
    this.resetPlayerToSpawn();
  }

  public requestPointerLock(): void {
    if (this.screenState !== 'playing') return;
    this.audio.unlock();
    try {
      this.renderer.domElement.requestPointerLock?.();
    } catch {
      // Ignore if sandbox blocks pointer lock; drag fallback remains active
    }
  }

  public exitPointerLock(): void {
    try {
      if (document.pointerLockElement) {
        document.exitPointerLock?.();
      }
    } catch {
      // ignore
    }
  }

  public syncRemotePlayers(players: MultiplayerPlayerState[], localId: string | null): void {
    const activeIds = new Set<string>();
    for (const p of players) {
      if (p.id === localId) continue;
      activeIds.add(p.id);
      let vis = this.remotePlayers.get(p.id);
      if (!vis) {
        const g = new THREE.Group();
        const app = p.appearance;
        const suitHex = app?.suitColor || p.color || '#6aa3d5';
        const visorHex = app?.visorColor || '#ffeec2';
        const style = app?.style || 'survivor';
        const accessory = app?.accessory || 'backpack';

        const bodyMat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(suitHex),
          roughness: style === 'hazmat' ? 0.35 : 0.62,
          metalness: style === 'hazmat' ? 0.25 : 0.12,
        });
        const bodyRadius = style === 'hazmat' ? 0.36 : style === 'scout' ? 0.28 : 0.32;
        const body = new THREE.Mesh(new THREE.CapsuleGeometry(bodyRadius, 0.88, 6, 12), bodyMat);
        body.position.y = 0.82;
        g.add(body);

        const headMat = new THREE.MeshStandardMaterial({
          color: style === 'hazmat' ? new THREE.Color(suitHex) : 0xe6ddd0,
          roughness: style === 'hazmat' ? 0.38 : 0.7,
        });
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 12), headMat);
        head.position.y = 1.56;
        g.add(head);

        if (style === 'hoodie') {
          const hood = new THREE.Mesh(
            new THREE.TorusGeometry(0.24, 0.08, 8, 16),
            bodyMat,
          );
          hood.rotation.x = Math.PI / 2;
          hood.position.set(0, 1.44, 0.05);
          g.add(hood);
        }

        // Glowing visor/headlamp dot in player's chosen visor color
        const visor = new THREE.Mesh(
          new THREE.BoxGeometry(0.28, style === 'hazmat' ? 0.14 : 0.09, 0.14),
          new THREE.MeshBasicMaterial({ color: new THREE.Color(visorHex) }),
        );
        visor.position.set(0, 1.58, -0.2);
        g.add(visor);

        // Chosen accessory
        if (accessory === 'backpack') {
          const pack = new THREE.Mesh(
            new THREE.BoxGeometry(0.38, 0.46, 0.22),
            new THREE.MeshStandardMaterial({ color: 0x262930, roughness: 0.7 }),
          );
          pack.position.set(0, 0.92, 0.34);
          g.add(pack);
        } else if (accessory === 'headset') {
          const band = new THREE.Mesh(
            new THREE.TorusGeometry(0.25, 0.03, 6, 16, Math.PI),
            new THREE.MeshStandardMaterial({ color: 0x202226, roughness: 0.4, metalness: 0.7 }),
          );
          band.position.set(0, 1.58, 0);
          g.add(band);
          for (const side of [-0.25, 0.25]) {
            const cup = new THREE.Mesh(
              new THREE.CylinderGeometry(0.08, 0.08, 0.06, 10),
              new THREE.MeshStandardMaterial({ color: new THREE.Color(visorHex), roughness: 0.3 }),
            );
            cup.rotation.z = Math.PI / 2;
            cup.position.set(side, 1.56, 0);
            g.add(cup);
          }
        } else if (accessory === 'halo') {
          const halo = new THREE.Mesh(
            new THREE.TorusGeometry(0.28, 0.025, 8, 24),
            new THREE.MeshBasicMaterial({ color: new THREE.Color(visorHex) }),
          );
          halo.rotation.x = Math.PI / 2;
          halo.position.set(0, 1.98, 0);
          g.add(halo);
        }

        this.scene.add(g);
        vis = { group: g, targetX: p.x, targetY: p.y, targetZ: p.z, targetYaw: p.yaw };
        g.position.set(p.x, p.y, p.z);
        this.remotePlayers.set(p.id, vis);
      }
      vis.targetX = p.x;
      vis.targetY = p.y;
      vis.targetZ = p.z;
      vis.targetYaw = p.yaw;
      vis.group.visible = p.alive;
    }

    for (const [id, vis] of Array.from(this.remotePlayers.entries())) {
      if (!activeIds.has(id)) {
        this.scene.remove(vis.group);
        this.remotePlayers.delete(id);
      }
    }
  }

  private rebuildWorld(mapId: MapId): void {
    this.clearLiveEnemies();
    if (this.builtMap) {
      this.scene.remove(this.builtMap.group);
      this.builtMap.dispose();
      this.builtMap = null;
    }
    if (this.mapMats) {
      for (const d of this.mapMats.disposables) d.dispose();
      this.mapMats = null;
    }

    this.grid = parseMapGrid(mapId);
    const includeObjectives = this.mode === 'escape' || this.mode === 'multiplayer';
    this.colliders = getSolidColliders(this.grid, includeObjectives);

    this.mapMats = createMapMaterials(mapId, this.renderer, this.settings.graphicsQuality);
    this.builtMap = buildMapScene(
      this.grid,
      this.mapMats,
      this.isSoftwareGl,
      this.settings.graphicsQuality,
      includeObjectives,
    );
    this.scene.add(this.builtMap.group);
    this.applyAtmosphereForDifficulty();
    this.resetObjectives();
  }

  private isDarkerModeActive(): boolean {
    const d = this.settings.difficulty;
    return (d === 'easy' || d === 'normal' || d === 'hard') && this.settings.darkerAtmosphere;
  }

  private applyAtmosphereForDifficulty(): void {
    const isBlackout = this.settings.difficulty === 'blackout';
    const isDarker = !isBlackout && this.isDarkerModeActive();
    if (isBlackout) {
      this.scene.background = new THREE.Color(0x020203);
      this.scene.fog = new THREE.FogExp2(0x020203, 0.095);
      this.hemiLight.color.setHex(0x181c22);
      this.hemiLight.groundColor.setHex(0x040405);
      this.hemiLight.intensity = 0.022;
      this.keyDirLight.intensity = 0;

      this.flashlight.color.setHex(0xfff5dc);
      this.flashlight.intensity = this.flashlightOn ? 155 : 0;
      this.flashlight.distance = 38;
      this.flashlight.angle = Math.PI / 6.2;
      this.flashlight.penumbra = 0.44;
      this.flashlight.decay = 1.25;
      this.handRimLight.intensity = 0.22;
    } else if (isDarker) {
      this.scene.background = new THREE.Color(0x050608);
      this.scene.fog = new THREE.FogExp2(0x050608, Math.max(0.064, this.grid.meta.fogDensity * 2.1));
      this.hemiLight.color.setHex(this.grid.meta.hemiSkyHex);
      this.hemiLight.groundColor.setHex(0x08080a);
      this.hemiLight.intensity = this.grid.meta.hemiIntensity * 0.22;
      this.keyDirLight.color.setHex(this.grid.meta.keyLightHex);
      this.keyDirLight.intensity = this.grid.meta.keyLightIntensity * 0.14;

      this.flashlight.color.setHex(0xfff2d2);
      this.flashlight.intensity = this.flashlightOn ? 128 : 0;
      this.flashlight.distance = 44;
      this.flashlight.angle = Math.PI / 5.6;
      this.flashlight.penumbra = 0.48;
      this.flashlight.decay = 1.25;
      this.handRimLight.intensity = 0.16;
    } else {
      this.scene.background = new THREE.Color(this.grid.meta.fogHex);
      this.scene.fog = new THREE.FogExp2(this.grid.meta.fogHex, this.grid.meta.fogDensity);
      this.hemiLight.color.setHex(this.grid.meta.hemiSkyHex);
      this.hemiLight.groundColor.setHex(this.grid.meta.hemiGroundHex);
      this.hemiLight.intensity = this.grid.meta.hemiIntensity;
      this.keyDirLight.color.setHex(this.grid.meta.keyLightHex);
      this.keyDirLight.intensity = this.grid.meta.keyLightIntensity * 0.42;

      this.flashlight.color.setHex(this.grid.meta.flashlightColor);
      this.flashlight.intensity = this.flashlightOn ? this.grid.meta.flashlightIntensity : 0;
      this.flashlight.distance = 48;
      this.flashlight.angle = Math.PI / 5.2;
      this.flashlight.penumbra = 0.55;
      this.flashlight.decay = 1.25;
      this.handRimLight.intensity = 0.06;
    }
    const targetFar = isBlackout ? 65 : isDarker ? 80 : 95;
    if (this.camera.far !== targetFar) {
      this.camera.far = targetFar;
      this.camera.updateProjectionMatrix();
    }

    if (this.builtMap) {
      const lightScale = isBlackout ? 0 : isDarker ? 0.24 : 1;
      const emisScale = isBlackout ? 0 : isDarker ? 0.35 : 1;
      for (const fl of this.builtMap.flickerLights) {
        if (fl.light) {
          fl.light.intensity = fl.baseIntensity * lightScale;
        }
        fl.tubeMat.emissiveIntensity = fl.baseEmissive * emisScale;
        fl.tubeMat.color.setHex(isBlackout ? 0x16191e : isDarker ? 0x6b7280 : 0xeef2f6);
      }
      for (const sb of this.builtMap.sconceBulbs) {
        sb.mat.emissiveIntensity = sb.baseEmissive * emisScale;
        sb.mat.color.setHex(isBlackout ? 0x1d1a14 : sb.baseColor);
      }
    }
    for (const e of this.liveEnemies) {
      (e.auraMesh.material as THREE.MeshBasicMaterial).opacity = isBlackout ? 0.16 : isDarker ? 0.28 : 0.45;
    }
  }

  private resetPlayerToSpawn(): void {
    const sp = tileToWorld(this.grid, this.grid.spawnTile.col, this.grid.spawnTile.row);
    this.player = {
      x: sp.x,
      y: 0,
      z: sp.z,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: this.grid.spawnTile.yaw,
      pitch: 0,
      grounded: true,
      stamina: 1,
      exhausted: false,
      coyoteTimer: PLAYER_CONSTANTS.coyoteTime,
      jumpBufferTimer: 0,
    };
  }

  private clearLiveEnemies(): void {
    for (const e of this.liveEnemies) {
      this.scene.remove(e.group);
      this.audio.removeEnemySound(e.ai.id);
      (e.faceMesh.material as THREE.Material).dispose();
      (e.auraMesh.material as THREE.Material).dispose();
      e.hpBarMat.dispose();
    }
    this.liveEnemies = [];
  }

  private clearShooterEffects(): void {
    for (const t of this.tracers) {
      this.scene.remove(t.line);
      t.line.geometry.dispose();
      t.mat.dispose();
    }
    this.tracers = [];
    for (const s of this.sparks) {
      this.scene.remove(s.mesh);
    }
    this.sparks = [];
    for (const a of this.ammoPickups) {
      this.scene.remove(a.group);
    }
    this.ammoPickups = [];
    for (const s of this.silencerPickups) {
      this.scene.remove(s.group);
    }
    this.silencerPickups = [];
  }

  private resetShooterState(): void {
    this.clearShooterEffects();
    this.activeWeaponId = 'pistol';
    this.ammoMap = createInitialAmmoMap();
    this.silencerDurability = 0;
    this.silencerAttached = false;
    this.fireHeld = false;
    this.fireCooldown = 0;
    this.adsHeld = false;
    this.adsToggle = false;
    this.adsBlend = 0;
    this.recoilKick = 0;
    this.recoilBloom = 0;
    this.swapAnim = 0;
    this.reloadTimer = 0;
    this.muzzleFlashTimer = 0;
    this.hitMarkerTimer = 0;
    this.hitMarkerKind = 'none';
    this.kills = 0;
    this.headshots = 0;
    this.swayX = 0;
    this.swayY = 0;
    for (const [id, vm] of this.weaponModels.entries()) {
      vm.root.visible = id === this.activeWeaponId;
      vm.muzzleFlashGroup.visible = false;
      vm.muzzleFlashGroup.position.z = 0;
      vm.muzzleFlashGroup.scale.setScalar(1);
      vm.muzzleFlashLight.intensity = 0;
      if (vm.silencerMesh) vm.silencerMesh.visible = false;
    }
  }

  private syncWeaponSilencerVisual(id: WeaponId): void {
    const vm = this.weaponModels.get(id);
    if (!vm) return;
    const mounted =
      this.silencerAttached && this.silencerDurability > 0 && canWeaponEquipSilencer(id);
    if (vm.silencerMesh) {
      vm.silencerMesh.visible = mounted;
    }
    if (mounted) {
      vm.muzzleFlashGroup.position.z = -vm.silencerLength;
      vm.muzzleFlashGroup.scale.setScalar(0.28);
    } else {
      vm.muzzleFlashGroup.position.z = 0;
      vm.muzzleFlashGroup.scale.setScalar(1);
    }
  }

  private spawnSilencerAt(x: number, z: number): void {
    const g = new THREE.Group();
    g.position.set(x, 0, z);

    const itemMesh = new THREE.Group();
    itemMesh.position.y = 0.28;
    const tube = new THREE.Mesh(this.silencerBodyGeo, this.silencerBodyMat);
    tube.rotation.z = Math.PI / 2;
    const collar = new THREE.Mesh(this.silencerCollarGeo, this.silencerCollarMat);
    collar.rotation.z = Math.PI / 2;
    collar.position.x = -0.32;
    const band = new THREE.Mesh(this.silencerBandGeo, this.silencerBandMat);
    band.rotation.z = Math.PI / 2;
    band.position.x = -0.14;
    itemMesh.add(tube, collar, band);
    itemMesh.rotation.z = 0.2;

    const ring = new THREE.Mesh(this.silencerRingGeo, this.silencerRingMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    g.add(itemMesh, ring);
    this.scene.add(g);
    this.silencerPickups.push({
      group: g,
      itemMesh,
      x,
      z,
      collected: false,
      bobPhase: Math.random() * Math.PI * 2,
    });
  }

  private spawnMapSilencers(): void {
    // 1. Place a clearly visible ground silencer a short distance ahead of spawn
    const fwdX = -Math.sin(this.grid.spawnTile.yaw);
    const fwdZ = -Math.cos(this.grid.spawnTile.yaw);
    const nearPos = resolveCircleCollisions(
      this.player.x + fwdX * 5.8,
      this.player.z + fwdZ * 5.8,
      0.55,
      this.colliders,
    );
    this.spawnSilencerAt(nearPos.x, nearPos.z);

    // 2. Place 2 additional tactical silencers across outer rooms/corridors
    const spots = [
      this.grid.keyTiles[1] ?? this.grid.keyTiles[0],
      this.grid.breakerTiles[1] ?? this.grid.puzzleTiles[1] ?? this.grid.enemySpawns[0],
    ].filter(Boolean);
    for (let i = 0; i < spots.length; i++) {
      const sp = spots[i];
      const w = tileToWorld(this.grid, sp.col, sp.row);
      const offX = w.x + (i % 2 === 0 ? -1.9 : 1.9);
      const offZ = w.z + (i % 2 === 0 ? 1.5 : -1.5);
      const resolved = resolveCircleCollisions(offX, offZ, 0.55, this.colliders);
      this.spawnSilencerAt(resolved.x, resolved.z);
    }
  }

  private ensureGroundSilencerSupply(): void {
    let remaining = 0;
    for (const s of this.silencerPickups) {
      if (!s.collected) remaining += 1;
    }
    if (remaining < 2) {
      const tile = pickSpawnTileAwayFrom(this.grid, this.player.x, this.player.z, 14);
      const pos = tileToWorld(this.grid, tile.col, tile.row);
      const resolved = resolveCircleCollisions(pos.x, pos.z, 0.55, this.colliders);
      this.spawnSilencerAt(resolved.x, resolved.z);
    }
  }

  public toggleSilencer(): void {
    if (!this.settings.shooterEnabled || this.screenState !== 'playing') return;
    if (this.silencerDurability <= 0) {
      this.pickupToast = 'No silencer! Find one on the ground';
      this.pickupToastTimer = 1.9;
      this.emitHudNow();
      return;
    }
    if (!canWeaponEquipSilencer(this.activeWeaponId)) {
      this.pickupToast = `${WEAPONS[this.activeWeaponId].shortName} can't mount a silencer`;
      this.pickupToastTimer = 1.9;
      this.emitHudNow();
      return;
    }
    this.silencerAttached = !this.silencerAttached;
    this.syncWeaponSilencerVisual(this.activeWeaponId);
    this.audio.playSilencerToggle(this.silencerAttached);
    this.pickupToast = this.silencerAttached
      ? `Silencer Attached (${this.silencerDurability}%)`
      : `Silencer Detached (${this.silencerDurability}%)`;
    this.pickupToastTimer = 1.6;
    this.emitHudNow();
  }

  private spawnAmmoCrateAt(x: number, z: number): void {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const box = new THREE.Mesh(this.ammoBoxGeo, this.ammoBoxMat);
    box.position.y = 0.28;
    const stripe = new THREE.Mesh(this.ammoStripeGeo, this.ammoStripeMat);
    stripe.position.y = 0.34;
    const ring = new THREE.Mesh(this.ammoRingGeo, this.ammoRingMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    g.add(box, stripe, ring);
    this.scene.add(g);
    this.ammoPickups.push({ group: g, x, z, collected: false, bobPhase: Math.random() * Math.PI * 2 });
  }

  private spawnMapAmmoCrates(): void {
    // Place 4 generous ammo crates around outer corridors/spawns
    const spots = [
      this.grid.keyTiles[0],
      this.grid.breakerTiles[0],
      this.grid.puzzleTiles[0],
      this.grid.enemySpawns[this.grid.enemySpawns.length - 1],
    ].filter(Boolean);
    for (let i = 0; i < spots.length; i++) {
      const sp = spots[i];
      const w = tileToWorld(this.grid, sp.col, sp.row);
      const offX = w.x + (i % 2 === 0 ? 1.8 : -1.8);
      const offZ = w.z + (i < 2 ? 1.6 : -1.6);
      const resolved = resolveCircleCollisions(offX, offZ, 0.6, this.colliders);
      this.spawnAmmoCrateAt(resolved.x, resolved.z);
    }
  }

  public selectWeapon(id: WeaponId): void {
    if (!this.settings.shooterEnabled || id === this.activeWeaponId) return;
    this.activeWeaponId = id;
    this.reloadTimer = 0;
    this.swapAnim = 1.0;
    this.fireCooldown = 0.16;
    this.weaponRigInitialized = false;
    this.ensureWeaponModel(id);
    for (const [wid, vm] of this.weaponModels.entries()) {
      vm.root.visible = wid === id;
      vm.muzzleFlashGroup.visible = false;
      vm.muzzleFlashLight.intensity = 0;
    }
    this.syncWeaponSilencerVisual(id);
    this.audio.playWeaponSwap();
    this.emitHudNow();
  }

  public startReload(): void {
    if (!this.settings.shooterEnabled || this.reloadTimer > 0) return;
    const w = WEAPONS[this.activeWeaponId];
    const ammo = this.ammoMap[this.activeWeaponId];
    if (ammo.mag >= w.magSize || ammo.reserve <= 0) return;
    this.reloadTimer = w.reloadSec;
    this.audio.playReloadSound(w.reloadSec);
    this.emitHudNow();
  }

  private spawnTracer(start: THREE.Vector3, end: THREE.Vector3, colorHex: number): void {
    const geo = new THREE.BufferGeometry().setFromPoints([start, end]);
    const mat = new THREE.LineBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
    });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracers.push({ line, mat, life: 0.085, maxLife: 0.085 });
  }

  private spawnImpactSparks(pos: THREE.Vector3, colorHex: number, count: number, speed = 6.5): void {
    let mat = this.sparkMatCache.get(colorHex);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({ color: colorHex });
      this.sparkMatCache.set(colorHex, mat);
    }
    const allowed = Math.min(count, Math.max(0, MAX_ACTIVE_SPARKS - this.sparks.length));
    for (let i = 0; i < allowed; i++) {
      const mesh = new THREE.Mesh(this.sparkGeo, mat);
      mesh.position.copy(pos);
      this.scene.add(mesh);
      this.sparks.push({
        mesh,
        vx: (Math.random() - 0.5) * speed * 2,
        vy: 1.5 + Math.random() * speed * 1.1,
        vz: (Math.random() - 0.5) * speed * 2,
        life: 0.22 + Math.random() * 0.24,
        maxLife: 0.46,
      });
    }
  }

  private fireActiveWeapon(): void {
    if (!this.settings.shooterEnabled || this.screenState !== 'playing' || this.puzzleOpenId !== null) return;
    if (this.pendingCatch || this.reloadTimer > 0 || this.swapAnim > 0.35 || this.fireCooldown > 0) return;

    const w = WEAPONS[this.activeWeaponId];
    const ammo = this.ammoMap[this.activeWeaponId];
    if (ammo.mag <= 0) {
      this.fireCooldown = 0.24;
      this.audio.playDryFire();
      if (ammo.reserve > 0) {
        this.startReload();
      }
      return;
    }

    ammo.mag -= 1;
    this.fireCooldown = w.fireRateSec;
    const isSilenced =
      this.silencerAttached && this.silencerDurability > 0 && canWeaponEquipSilencer(w.id);
    const recoilScale = isSilenced ? 0.82 : 1.0;
    const heavyScale =
      (w.id === 'sniper' ? 1.35 : w.id === 'shotgun' ? 1.1 : w.id === 'revolver' ? 0.92 : w.id === 'lmg' ? 0.54 : w.id === 'pistol' ? 0.6 : 0.46) *
      recoilScale;
    this.recoilKick = Math.min(1.45, this.recoilKick + heavyScale);
    this.recoilBloom = Math.min(1.4, this.recoilBloom + (w.id === 'shotgun' || w.id === 'sniper' ? 0.9 : w.id === 'revolver' ? 0.55 : w.id === 'pistol' ? 0.32 : 0.2) * recoilScale);
    this.player.pitch = Math.min(1.25, this.player.pitch + w.recoilPitch * recoilScale * (this.adsBlend > 0.5 ? 0.55 : 1.0));
    this.player.yaw += (Math.random() - 0.5) * w.recoilYaw * recoilScale * 2;
    this.cameraTrauma = Math.min(1.0, this.cameraTrauma + (w.id === 'sniper' ? 0.58 : w.id === 'shotgun' ? 0.46 : w.id === 'revolver' ? 0.3 : w.id === 'pistol' ? 0.14 : 0.1) * (isSilenced ? 0.65 : 1.0));
    this.muzzleFlashTimer = isSilenced ? 0.032 : w.id === 'sniper' ? 0.08 : 0.055;
    this.audio.playWeaponShot(w.id, isSilenced);
    const shotHearRange = getShotHearRange(w.id, isSilenced);
    this.pendingGunshotRange = Math.max(this.pendingGunshotRange, shotHearRange);

    const vm = this.ensureWeaponModel(this.activeWeaponId);
    if (vm) {
      this.syncWeaponSilencerVisual(this.activeWeaponId);
      vm.muzzleFlashGroup.visible = !(w.id === 'sniper' && this.adsBlend > 0.52);
      vm.muzzleFlashGroup.rotation.z = Math.random() * Math.PI * 2;
      vm.muzzleFlashLight.intensity = isSilenced ? 0 : w.id === 'sniper' ? 36 : w.id === 'shotgun' ? 28 : 16;
      vm.muzzlePoint.getWorldPosition(_muzzleWorld);
    } else {
      _muzzleWorld.copy(this.camera.position);
    }

    if (isSilenced) {
      const wear = consumeSilencerDurability(this.silencerDurability, w.id);
      this.silencerDurability = wear.nextDurability;
      if (wear.broke) {
        this.silencerAttached = false;
        this.syncWeaponSilencerVisual(this.activeWeaponId);
        this.audio.playSilencerBreak();
        this.spawnImpactSparks(_muzzleWorld, 0x22d3ee, 6, 4.2);
        this.spawnImpactSparks(_muzzleWorld, 0x9ca3af, 6, 5.2);
        this.pickupToast = 'Silencer Broke! Find another one';
        this.pickupToastTimer = 3.0;
        this.ensureGroundSilencerSupply();
      }
    }

    const spreadRad = THREE.MathUtils.lerp(w.hipSpreadRad, w.adsSpreadRad, this.adsBlend);
    const enemyMeshes = this.liveEnemies.map((e) => e.faceMesh);
    let anyHit = false;
    let anyHeadshot = false;
    let anyKill = false;
    let ricochetPlayed = false;

    for (let p = 0; p < w.pellets; p++) {
      const sx = (Math.random() - 0.5) * spreadRad * 2;
      const sy = (Math.random() - 0.5) * spreadRad * 2;
      _rayNdc.set(sx, sy);
      this.raycaster.setFromCamera(_rayNdc, this.camera);
      this.raycaster.far = w.range;

      // Test enemy faces first
      const enemyHits = this.raycaster.intersectObjects(enemyMeshes, false);
      let wallDist = w.range;
      _hitPoint
        .copy(this.raycaster.ray.origin)
        .addScaledVector(this.raycaster.ray.direction, w.range);

      if (this.builtMap) {
        const mapHits = this.raycaster.intersectObjects(this.builtMap.staticRayMeshes, true);
        for (let mhi = 0; mhi < mapHits.length; mhi++) {
          const mh = mapHits[mhi];
          if (mh.distance > 0.25 && mh.distance < wallDist) {
            wallDist = mh.distance;
            _hitPoint.copy(mh.point);
            break;
          }
        }
      }
      const hitPoint = _hitPoint;

      const closestEnemyHit = enemyHits.find((h) => h.distance < wallDist);
      if (closestEnemyHit) {
        const visual = this.liveEnemies.find((e) => e.faceMesh === closestEnemyHit.object);
        if (visual && visual.hp > 0) {
          hitPoint.copy(closestEnemyHit.point);
          // Critical Headshot if striking upper face region
          const localHitY = closestEnemyHit.point.y - visual.faceMesh.getWorldPosition(_tmpVec).y;
          const isHeadshot = localHitY > 0.14;
          const dmg = computeBulletDamage(w, closestEnemyHit.distance, isHeadshot);
          visual.hp -= dmg;
          visual.hitFlashTimer = 0.11;
          anyHit = true;
          if (isHeadshot) anyHeadshot = true;

          // Physical knockback shove away from shooter
          const kx = visual.ai.x - this.player.x;
          const kz = visual.ai.z - this.player.z;
          const kLen = Math.max(0.01, Math.hypot(kx, kz));
          visual.ai.vx += (kx / kLen) * w.knockback;
          visual.ai.vz += (kz / kLen) * w.knockback;
          visual.ai.windupTimer = Math.max(visual.ai.windupTimer, 0.12);

          // Update diegetic HP bar
          visual.hpBarGroup.visible = true;
          const frac = Math.max(0, visual.hp / visual.maxHp);
          visual.hpBarFill.scale.x = Math.max(0.001, frac);
          visual.hpBarFill.position.x = -(1 - frac) * 0.71;
          visual.hpBarMat.color.setHex(frac > 0.55 ? 0x26d975 : frac > 0.25 ? 0xf5c542 : 0xff3b47);

          this.spawnImpactSparks(
            closestEnemyHit.point,
            isHeadshot ? 0xffe066 : 0xff424f,
            isHeadshot ? 7 : 4,
            isHeadshot ? 7.5 : 5.2,
          );

          if (visual.hp <= 0) {
            anyKill = true;
            this.handleEnemyKilled(visual, isHeadshot);
          } else if (isHeadshot) {
            this.headshots += 1;
          }
        }
      } else if (wallDist < w.range) {
        this.spawnImpactSparks(hitPoint, 0xffe399, w.id === 'shotgun' ? 2 : 4, 4.5);
        if (!ricochetPlayed && Math.random() < 0.55) {
          this.audio.playBulletRicochet();
          ricochetPlayed = true;
        }
      }

      if (p === 0 || (w.id === 'shotgun' && p % 2 === 0)) {
        this.spawnTracer(_muzzleWorld, hitPoint, w.tracerColor);
      }
    }

    if (anyKill) {
      this.hitMarkerKind = 'kill';
      this.hitMarkerTimer = 0.28;
    } else if (anyHit) {
      this.hitMarkerKind = anyHeadshot ? 'crit' : 'hit';
      this.hitMarkerTimer = 0.16;
      this.audio.playHitMarker(anyHeadshot);
    }

    if (ammo.mag === 0 && ammo.reserve > 0 && w.fireMode !== 'auto') {
      window.setTimeout(() => {
        if (this.screenState === 'playing' && this.activeWeaponId === w.id && this.ammoMap[w.id].mag === 0) {
          this.startReload();
        }
      }, 220);
    }
    this.emitHudNow();
  }

  private handleEnemyKilled(visual: LiveEnemyVisual, wasHeadshot: boolean): void {
    this.kills += 1;
    if (wasHeadshot) this.headshots += 1;
    this.audio.playEnemyKill();
    this.cameraTrauma = Math.min(1.0, this.cameraTrauma + 0.24);
    _deathPos.set(visual.ai.x, 1.65, visual.ai.z);
    const accentHex = new THREE.Color(visual.data.accentColor || '#d92632').getHex();
    this.spawnImpactSparks(_deathPos, accentHex, 14, 9.5);
    this.spawnImpactSparks(_deathPos, 0xffe899, 6, 6.5);

    // Drop a glowing ammo crate 45% of the time (or if player is low on ammo!)
    const activeAmmo = this.ammoMap[this.activeWeaponId];
    const lowAmmo = activeAmmo.reserve + activeAmmo.mag <= WEAPONS[this.activeWeaponId].magSize;
    if (lowAmmo || Math.random() < 0.45) {
      this.spawnAmmoCrateAt(visual.ai.x, visual.ai.z);
    }
    // 20% chance to drop a fresh tactical silencer when player's is worn or missing
    if (this.silencerDurability <= 40 && Math.random() < 0.2) {
      this.spawnSilencerAt(visual.ai.x + 0.65, visual.ai.z - 0.55);
    }

    // Remove killed enemy cleanly (textures are cached & reused across spawns)
    this.scene.remove(visual.group);
    this.audio.removeEnemySound(visual.ai.id);
    (visual.faceMesh.material as THREE.Material).dispose();
    (visual.auraMesh.material as THREE.Material).dispose();
    visual.hpBarMat.dispose();
    this.liveEnemies = this.liveEnemies.filter((e) => e !== visual);

    this.pickupToast = wasHeadshot ? `HEADSHOT! Eliminated ${visual.data.name}` : `Eliminated ${visual.data.name}`;
    this.pickupToastTimer = 2.4;

    // Schedule swift replacement spawn so harder modes keep relentless pressure
    const diff = DIFFICULTY_CONFIGS[this.settings.difficulty] ?? DIFFICULTY_CONFIGS.normal;
    this.spawnTimer = Math.min(this.spawnTimer, Math.max(2.2, diff.spawnIntervalSec * 0.25));
  }

  private getSelectableEnemies(): CustomEnemy[] {
    if (this.mode === 'custom') {
      const enabled = this.enemyRoster.filter((e) => e.enabled);
      if (enabled.length > 0) return enabled;
    }
    return this.enemyRoster;
  }

  private createEnemyVisual(data: CustomEnemy, x: number, z: number, uniqueId: string): LiveEnemyVisual {
    const group = new THREE.Group();
    group.position.set(x, 0, z);

    let tex = this.enemyTextureCache.get(data.imageDataUrl);
    if (!tex) {
      tex = this.textureLoader.load(data.imageDataUrl);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
      this.enemyTextureCache.set(data.imageDataUrl, tex);
    }

    // Uploaded image applied directly to the enemy billboard face (supports PNG transparency!)
    const faceMat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      alphaTest: 0.08,
      side: THREE.DoubleSide,
      fog: true,
    });
    const faceMesh = new THREE.Mesh(this.enemyPlaneGeo, faceMat);
    faceMesh.position.y = 1.72;
    faceMesh.renderOrder = 2;
    group.add(faceMesh);

    // Subtle dread glow halo behind face matching enemy's accent color (dimmed heavily in Blackout mode)
    const auraMat = new THREE.MeshBasicMaterial({
      map: this.auraCanvasTex,
      color: new THREE.Color(data.accentColor || '#d92632'),
      transparent: true,
      opacity: this.settings.difficulty === 'blackout' ? 0.16 : 0.45,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const auraMesh = new THREE.Mesh(this.auraPlaneGeo, auraMat);
    auraMesh.position.set(0, 1.72, -0.08);
    auraMesh.renderOrder = 1;
    group.add(auraMesh);

    // Soft radial contact shadow grounded at y = 0.02
    const shadowMesh = new THREE.Mesh(
      this.shadowDiscGeo,
      this.mapMats?.contactShadow ??
        new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.4, depthWrite: false }),
    );
    shadowMesh.rotation.x = -Math.PI / 2;
    shadowMesh.position.y = 0.025;
    group.add(shadowMesh);

    // Compact diegetic 3D health bar (hidden until monster takes damage)
    const hpBarGroup = new THREE.Group();
    hpBarGroup.position.set(0, 3.12, 0);
    const hpBg = new THREE.Mesh(this.hpBgGeo, this.enemyHpBgMat);
    const hpBarMat = new THREE.MeshBasicMaterial({ color: 0xff424f, side: THREE.DoubleSide });
    const hpBarFill = new THREE.Mesh(this.hpFillGeo, hpBarMat);
    hpBarFill.position.z = 0.012;
    hpBarGroup.add(hpBg, hpBarFill);
    hpBarGroup.visible = false;
    group.add(hpBarGroup);

    this.scene.add(group);

    const maxHp = computeEnemyMaxHp(this.settings.difficulty, data.archetype);
    const ai: EnemyAIState = {
      id: uniqueId,
      name: data.name,
      archetype: data.archetype,
      speedMultiplier: data.speedMultiplier,
      x,
      z,
      vx: 0,
      vz: 0,
      mode: 'patrol',
      seesPlayer: false,
      path: [],
      repathTimer: 0,
      alertBoost: 0.35,
      stuckTimer: 0,
      lastDistToPlayer: 20,
      bobPhase: Math.random() * Math.PI * 2,
      windupTimer: 0,
      closeCallCooldown: 0,
      spotCooldown: 0,
      timeSinceSeenSec: 0,
    };

    return {
      ai,
      data,
      group,
      faceMesh,
      auraMesh,
      shadowMesh,
      texture: tex,
      hp: maxHp,
      maxHp,
      hitFlashTimer: 0,
      wasFlashing: false,
      hpBarGroup,
      hpBarFill,
      hpBarMat,
    };
  }

  private spawnTitleShowcaseEnemies(): void {
    this.clearLiveEnemies();
    if (this.enemyRoster.length === 0) return;
    const sp = tileToWorld(this.grid, this.grid.spawnTile.col, this.grid.spawnTile.row);
    const yaw = this.grid.spawnTile.yaw;
    const forwardX = -Math.sin(yaw);
    const forwardZ = -Math.cos(yaw);
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);
    const showcase = this.enemyRoster[0];

    // Pick a dramatic unobstructed position down the corridor, nudging sideways if a pillar occupies the center
    const candidates = [
      { dist: 9.5, side: 0 },
      { dist: 7.5, side: 2.8 },
      { dist: 7.5, side: -2.8 },
      { dist: 12.0, side: 2.6 },
    ];
    let chosenX = sp.x + forwardX * 8;
    let chosenZ = sp.z + forwardZ * 8;
    for (const c of candidates) {
      const tx = sp.x + forwardX * c.dist + rightX * c.side;
      const tz = sp.z + forwardZ * c.dist + rightZ * c.side;
      const check = resolveCircleCollisions(tx, tz, 0.9, this.colliders);
      if (Math.hypot(check.x - tx, check.z - tz) < 0.15) {
        chosenX = tx;
        chosenZ = tz;
        break;
      }
    }
    this.liveEnemies.push(this.createEnemyVisual(showcase, chosenX, chosenZ, 'title-showcase-0'));
  }

  private spawnInitialRunEnemies(): void {
    this.clearLiveEnemies();
    const pool = this.getSelectableEnemies();
    if (pool.length === 0) return;
    // Always spawn EVERY selected/enabled monster on the map across ALL modes!
    const targetCount = pool.length;

    for (let i = 0; i < targetCount; i++) {
      const def = pool[i];
      const spawn = this.grid.enemySpawns[i % this.grid.enemySpawns.length];
      const world = tileToWorld(this.grid, spawn.col, spawn.row);
      const wrapRing = Math.floor(i / this.grid.enemySpawns.length);
      const offsetX = wrapRing > 0 ? Math.cos(i * 2.1) * (1.4 * wrapRing) : 0;
      const offsetZ = wrapRing > 0 ? Math.sin(i * 2.1) * (1.4 * wrapRing) : 0;
      this.liveEnemies.push(
        this.createEnemyVisual(def, world.x + offsetX, world.z + offsetZ, `${def.id}-${Date.now()}-${i}`),
      );
    }
  }

  private async enableMicrophone(): Promise<void> {
    if (this.micActive || this.disposed) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this.pickupToast = 'Microphone not supported in this browser';
      this.pickupToastTimer = 3.2;
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (this.disposed || !this.settings.micDetectionEnabled) {
        for (const t of stream.getTracks()) t.stop();
        return;
      }
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      this.micStream = stream;
      this.micCtx = ctx;
      this.micAnalyser = analyser;
      this.micData = new Uint8Array(new ArrayBuffer(analyser.fftSize));
      this.micActive = true;
      this.pickupToast = 'Microphone ON — monsters hear your voice!';
      this.pickupToastTimer = 2.6;
    } catch {
      this.micActive = false;
      this.micLoudness = 0;
      this.pickupToast = 'Microphone blocked — allow mic permission';
      this.pickupToastTimer = 3.2;
    }
  }

  private disableMicrophone(): void {
    this.micActive = false;
    this.micLoudness = 0;
    if (this.micStream) {
      for (const track of this.micStream.getTracks()) track.stop();
      this.micStream = null;
    }
    if (this.micCtx) {
      void this.micCtx.close();
      this.micCtx = null;
    }
    this.micAnalyser = null;
    this.micData = null;
  }

  private sampleMicrophoneLoudness(): void {
    if (!this.micActive || !this.micAnalyser || !this.micData) {
      this.micLoudness *= 0.85;
      return;
    }
    this.micAnalyser.getByteTimeDomainData(this.micData);
    let sumSq = 0;
    for (let i = 0; i < this.micData.length; i++) {
      const v = (this.micData[i] - 128) / 128;
      sumSq += v * v;
    }
    const rms = Math.sqrt(sumSq / this.micData.length);
    const boosted = Math.min(1, Math.max(0, (rms - 0.025) * 4.5));
    this.micLoudness = boosted > this.micLoudness ? boosted : this.micLoudness * 0.86 + boosted * 0.14;
  }

  private spawnAdditionalEnemy(): void {
    const pool = this.getSelectableEnemies();
    if (pool.length === 0) return;
    const def = pool[this.liveEnemies.length % pool.length];
    const spot = pickSpawnTileAwayFrom(this.grid, this.player.x, this.player.z, 18);
    this.liveEnemies.push(
      this.createEnemyVisual(def, spot.x, spot.z, `${def.id}-${Date.now()}-${this.liveEnemies.length}`),
    );
  }

  private bindEvents(): void {
    const onKeyDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        if (this.screenState === 'playing') e.preventDefault();
      }
      if (this.screenState === 'playing' && (e.code === 'Space' || e.key === ' ')) {
        if (!e.repeat) this.jumpQueued = true;
      }
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (this.screenState === 'playing') {
          this.setPaused(true);
        } else if (this.screenState === 'paused') {
          this.setPaused(false);
        }
      }
      if (e.code === 'KeyM' && !e.repeat) {
        const nextMuted = !this.settings.muted;
        this.settings.muted = nextMuted;
        this.audio.setVolume(this.settings.masterVolume, nextMuted);
      }
      if (e.code === 'KeyG' && !e.repeat && this.screenState === 'playing' && this.puzzleOpenId === null) {
        this.flashlightOn = !this.flashlightOn;
        this.audio.playFlashlightClick(this.flashlightOn);
        this.applyAtmosphereForDifficulty();
        this.emitHudNow();
      }
      if (this.screenState === 'playing' && this.settings.shooterEnabled && this.puzzleOpenId === null && !e.repeat) {
        if (e.code === 'Digit1') this.selectWeapon('pistol');
        else if (e.code === 'Digit2') this.selectWeapon('revolver');
        else if (e.code === 'Digit3') this.selectWeapon('shotgun');
        else if (e.code === 'Digit4') this.selectWeapon('smg');
        else if (e.code === 'Digit5') this.selectWeapon('rifle');
        else if (e.code === 'Digit6') this.selectWeapon('sniper');
        else if (e.code === 'Digit7') this.selectWeapon('lmg');
        else if (e.code === 'KeyQ') {
          const idx = WEAPON_ORDER.indexOf(this.activeWeaponId);
          this.selectWeapon(WEAPON_ORDER[(idx + 1) % WEAPON_ORDER.length]);
        } else if (e.code === 'KeyR') {
          this.startReload();
        } else if (e.code === 'KeyV') {
          this.toggleSilencer();
        } else if (e.code === 'KeyF' || e.code === 'KeyC') {
          this.adsToggle = !this.adsToggle;
        }
      }
      this.keysHeld.add(e.code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      this.keysHeld.delete(e.code);
    };

    const onBlurOrHidden = () => {
      this.keysHeld.clear();
      this.isDraggingLook = false;
      this.fireHeld = false;
      this.adsHeld = false;
    };

    const onMouseMove = (e: MouseEvent) => {
      if (this.screenState !== 'playing' || this.puzzleOpenId !== null) return;
      const aimSensScale = this.adsBlend > 0.35 ? 0.58 : 1.0;
      const sens = 0.0022 * this.settings.mouseSensitivity * aimSensScale;
      const ySign = this.settings.invertY ? -1 : 1;

      if (this.isPointerLocked) {
        this.player.yaw -= e.movementX * sens;
        this.player.pitch = Math.max(-1.25, Math.min(1.25, this.player.pitch - e.movementY * sens * ySign));
        this.swayX = Math.max(-0.04, Math.min(0.04, this.swayX - e.movementX * 0.0005));
        this.swayY = Math.max(-0.04, Math.min(0.04, this.swayY + e.movementY * 0.0005));
      } else if (this.isDraggingLook) {
        const dx = e.clientX - this.lastDragX;
        const dy = e.clientY - this.lastDragY;
        this.lastDragX = e.clientX;
        this.lastDragY = e.clientY;
        this.player.yaw -= dx * sens * 1.4;
        this.player.pitch = Math.max(-1.25, Math.min(1.25, this.player.pitch - dy * sens * 1.4 * ySign));
        this.swayX = Math.max(-0.04, Math.min(0.04, this.swayX - dx * 0.0005));
        this.swayY = Math.max(-0.04, Math.min(0.04, this.swayY + dy * 0.0005));
      }
    };

    const onMouseDown = (e: MouseEvent) => {
      if (this.screenState !== 'playing' || this.puzzleOpenId !== null) return;
      if (e.target !== this.renderer.domElement) return;
      this.audio.unlock();
      this.preloadAllEnemyClips();

      if (e.button === 2 && this.settings.shooterEnabled) {
        e.preventDefault();
        this.adsHeld = true;
        return;
      }

      if (e.button === 0) {
        if (!this.isPointerLocked) {
          this.isDraggingLook = true;
          this.lastDragX = e.clientX;
          this.lastDragY = e.clientY;
          this.requestPointerLock();
        }
        if (this.settings.shooterEnabled) {
          this.fireHeld = true;
          this.fireActiveWeapon();
        }
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      if (e.button === 2) {
        this.adsHeld = false;
      }
      if (e.button === 0) {
        this.fireHeld = false;
        this.isDraggingLook = false;
      }
    };

    const onContextMenu = (e: MouseEvent) => {
      if (this.settings.shooterEnabled && this.screenState === 'playing') {
        e.preventDefault();
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (!this.settings.shooterEnabled || this.screenState !== 'playing' || this.puzzleOpenId !== null) return;
      const dir = e.deltaY > 0 ? 1 : -1;
      const idx = WEAPON_ORDER.indexOf(this.activeWeaponId);
      const next = (idx + dir + WEAPON_ORDER.length) % WEAPON_ORDER.length;
      this.selectWeapon(WEAPON_ORDER[next]);
    };

    const onPointerLockChange = () => {
      this.isPointerLocked = document.pointerLockElement === this.renderer.domElement;
      this.callbacks.onPointerLockChange(this.isPointerLocked);
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      this.cancelLoop();
    };
    const onContextRestored = () => {
      this.lastFrameTime = performance.now();
      this.startLoop();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlurOrHidden);
    document.addEventListener('visibilitychange', onBlurOrHidden);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('wheel', onWheel, { passive: true });
    this.renderer.domElement.addEventListener('contextmenu', onContextMenu);
    document.addEventListener('pointerlockchange', onPointerLockChange);
    this.renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    this.unbindEvents = () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlurOrHidden);
      document.removeEventListener('visibilitychange', onBlurOrHidden);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('wheel', onWheel);
      this.renderer.domElement.removeEventListener('contextmenu', onContextMenu);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      this.renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      this.renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
    };
  }

  private unbindEvents: () => void = () => {};

  private handleResize(): void {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.rafId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (status === gl.UNSIGNALED) {
        this.rafId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.rafId = window.setTimeout(cb, 80);
      }
    };
    this.rafId = window.setTimeout(poll, 5);
  }

  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const rawDt = (now - this.lastFrameTime) / 1000;
      this.lastFrameTime = now;
      if (rawDt > 0) {
        this.fpsAccumTime += rawDt;
        this.fpsAccumFrames += 1;
        if (this.fpsAccumTime >= 0.4) {
          this.currentFps = Math.max(1, Math.round(this.fpsAccumFrames / this.fpsAccumTime));
          this.fpsAccumTime = 0;
          this.fpsAccumFrames = 0;
        }
      }
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

      try {
        this.update(dt);
        this.renderer.render(this.scene, this.camera);
      } catch (err) {
        console.error('Frame render error:', err);
      }

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.rafId = requestAnimationFrame(tick);
      }
    };
    if (this.isSoftwareGl) {
      this.rafId = window.setTimeout(tick, 16);
    } else {
      this.rafId = requestAnimationFrame(tick);
    }
  }

  private cancelLoop(): void {
    cancelAnimationFrame(this.rafId);
    window.clearTimeout(this.rafId);
  }

  private update(dt: number): void {
    this.elapsedTotal += dt;

    // Flicker fluorescent ceiling lights (kept dead in Blackout, dimmed in optional Darker mode!)
    if (this.builtMap) {
      const isBlackout = this.settings.difficulty === 'blackout';
      if (!isBlackout) {
        const isDarker = this.isDarkerModeActive();
        const dimScale = isDarker ? 0.24 : 1;
        const emisScale = isDarker ? 0.35 : 1;
        for (let i = 0; i < this.builtMap.flickerLights.length; i++) {
          const fl = this.builtMap.flickerLights[i];
          const wave = Math.sin(this.elapsedTotal * fl.speed + fl.phase);
          const drop = wave > 0.94 || Math.sin(this.elapsedTotal * 23 + fl.phase * 3) > 0.97 ? 0.25 : 1.0;
          const intensity = fl.baseIntensity * dimScale * (0.9 + 0.1 * wave) * drop;
          if (fl.light) fl.light.intensity = intensity;
          fl.tubeMat.emissiveIntensity = fl.baseEmissive * emisScale * (0.85 + 0.15 * wave) * drop;
        }
      }
      // Subtle ambient dust drift
      this.builtMap.dustPoints.position.y = Math.sin(this.elapsedTotal * 0.25) * 0.18;

      // Animate glowing collectible keys / fuses
      for (let i = 0; i < this.builtMap.keyPickups.length; i++) {
        const kp = this.builtMap.keyPickups[i];
        if (kp.collected) continue;
        kp.orbMesh.rotation.y = this.elapsedTotal * 1.9 + i;
        kp.orbMesh.position.y = 1.25 + Math.sin(this.elapsedTotal * 2.8 + i * 1.2) * 0.14;
      }

      // Animate floating bonus VHS signal tape
      if (this.builtMap.bonusTape && !this.builtMap.bonusTape.collected) {
        this.builtMap.bonusTape.tapeMesh.rotation.y = this.elapsedTotal * 2.2;
        this.builtMap.bonusTape.tapeMesh.position.y = 1.25 + Math.sin(this.elapsedTotal * 3.1) * 0.16;
      }

      // Animate glowing Puzzle Terminal halo rings
      for (let i = 0; i < this.builtMap.puzzleTerminals.length; i++) {
        const pt = this.builtMap.puzzleTerminals[i];
        pt.haloMesh.rotation.y = this.elapsedTotal * (pt.solved ? 1.1 : 2.3) + i;
        pt.haloMesh.position.y = 2.18 + Math.sin(this.elapsedTotal * 2.6 + i) * 0.08;
      }

      // Smoothly swing open realistic wall-mounted Escape Door & brighten doorway portal glow when unlocked
      const door = this.builtMap.escapeDoor;
      const targetOpen = door.unlocked ? 1 : 0;
      if (Math.abs(door.openProgress - targetOpen) > 0.002) {
        door.openProgress += (targetOpen - door.openProgress) * Math.min(1, dt * 2.6);
        const eased = 1 - Math.pow(1 - door.openProgress, 3);
        door.hingePivot.rotation.y = -eased * 1.95; // swings wide open on left hinges
        if (door.portalLightMat) door.portalLightMat.opacity = Math.min(1, eased * 1.35);
        if (door.lightShaftMat) door.lightShaftMat.opacity = eased * 0.56;
        if (door.light && door.unlocked) {
          door.light.intensity = 42 + eased * 44;
        }
      } else if (door.unlocked) {
        const pulse = 0.92 + 0.08 * Math.sin(this.elapsedTotal * 3.8);
        if (door.lightShaftMat) door.lightShaftMat.opacity = 0.54 * pulse;
        if (door.light) door.light.intensity = 82 * pulse;
      }
    }

    // Interpolate any connected multiplayer player avatars smoothly
    for (const rp of this.remotePlayers.values()) {
      const k = 1 - Math.exp(-12 * dt);
      rp.group.position.x += (rp.targetX - rp.group.position.x) * k;
      rp.group.position.y += (rp.targetY - rp.group.position.y) * k;
      rp.group.position.z += (rp.targetZ - rp.group.position.z) * k;
      rp.group.rotation.y = rp.targetYaw;
    }

    if (this.screenState === 'title') {
      this.updateTitleTour();
      return;
    }

    const puzzlePauses =
      this.puzzleOpenId !== null && shouldPauseDuringPuzzle(this.settings.difficulty);
    if (
      this.screenState === 'paused' ||
      this.screenState === 'gameover' ||
      this.screenState === 'victory' ||
      puzzlePauses
    ) {
      return;
    }

    // Jumpscare final impact beat before revealing Game Over modal
    if (this.pendingCatch) {
      this.jumpscareTimer -= dt;
      this.cameraTrauma = 1.0;
      const e = this.pendingCatch.enemy;
      this.camera.lookAt(e.group.position.x, 1.65, e.group.position.z);
      this.camera.position.x += (Math.random() - 0.5) * 0.18;
      this.camera.position.y += (Math.random() - 0.5) * 0.16;
      if (this.jumpscareTimer <= 0) {
        const killer = this.pendingCatch.enemy;
        this.pendingCatch = null;
        this.finalizeGameOver(killer);
      }
      return;
    }

    this.survivedSeconds += dt;

    // Gather movement input (frozen while interacting with live puzzle in Nightmare/Blackout)
    const lockMoveForLivePuzzle = this.puzzleOpenId !== null;
    const forward = lockMoveForLivePuzzle
      ? 0
      : (this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp') ? 1 : 0) -
        (this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown') ? 1 : 0);
    const right = lockMoveForLivePuzzle
      ? 0
      : (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight') ? 1 : 0) -
        (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft') ? 1 : 0);
    const sprint = !lockMoveForLivePuzzle && (this.keysHeld.has('ShiftLeft') || this.keysHeld.has('ShiftRight'));
    const jumpHeld = !lockMoveForLivePuzzle && this.keysHeld.has('Space');
    const jumpJustPressed = !lockMoveForLivePuzzle && this.jumpQueued;
    this.jumpQueued = false;

    const maxFootY = Math.max(0.2, this.grid.meta.ceilingHeight - PLAYER_CONSTANTS.eyeHeight - 0.65);
    const supportY = getSupportHeightAt(
      this.player.x,
      this.player.z,
      PLAYER_CONSTANTS.radius,
      this.player.y,
      this.colliders,
    );
    const kin = stepPlayerKinematics(
      this.player,
      { forward, right, sprint, jumpJustPressed, jumpHeld },
      dt,
      maxFootY,
      supportY,
    );

    if (kin.jumped) {
      this.audio.playJump();
      this.pendingJumpNoise = true;
    }
    this.lastIsSprinting = kin.isSprinting;
    this.sampleMicrophoneLoudness();
    if (kin.landed) {
      this.audio.playFootstep(false, true, this.grid.meta.surface);
      this.cameraTrauma = Math.max(this.cameraTrauma, 0.12);
      this.pendingLandNoise = true;
    }

    // Resolve smooth sliding wall collisions (height-aware so player can jump over tables/desks/gurneys)
    const resolved = resolveCircleCollisions(
      kin.steppedX,
      kin.steppedZ,
      PLAYER_CONSTANTS.radius,
      this.colliders,
      this.player.y,
    );
    const movedDist = Math.hypot(resolved.x - this.player.x, resolved.z - this.player.z);
    this.player.x = resolved.x;
    this.player.z = resolved.z;

    // Silky speed-blended footsteps & head-bob synced strictly to clamped smoothed velocity (eliminates jitter spikes)
    const rawInstSpeed = movedDist / Math.max(dt, 0.008);
    const instSpeed = Math.min(16, rawInstSpeed);
    this.smoothSpeed += (instSpeed - this.smoothSpeed) * (1 - Math.exp(-9 * dt));
    const targetBobAmp = this.player.grounded && this.smoothSpeed > 0.35
      ? Math.min(0.068, (this.smoothSpeed / 11.2) * 0.065)
      : 0;
    this.smoothBobAmp += (targetBobAmp - this.smoothBobAmp) * (1 - Math.exp(-9 * dt));

    if (this.player.grounded && movedDist > 0.003) {
      this.stepDistAccum += movedDist;
      this.headBobPhase += movedDist * (kin.isSprinting ? 2.15 : 1.75);
      const stepStride = kin.isSprinting ? 2.3 : 1.95;
      if (this.stepDistAccum >= stepStride) {
        this.stepDistAccum -= stepStride;
        this.audio.playFootstep(kin.isSprinting, false, this.grid.meta.surface);
      }
    } else if (!this.player.grounded) {
      this.stepDistAccum *= 0.92;
    }

    // Dynamic FOV widening while sprinting + zooming tightly while ADS aiming!
    const activeW = WEAPONS[this.activeWeaponId];
    const aimingNow = this.settings.shooterEnabled && (this.adsHeld || this.adsToggle) && this.reloadTimer <= 0;
    const adsSpeed = activeW.id === 'sniper' ? 20 : 16;
    this.adsBlend += ((aimingNow ? 1 : 0) - this.adsBlend) * (1 - Math.exp(-adsSpeed * dt));
    const targetFov =
      this.settings.fov +
      (kin.isSprinting && !aimingNow ? 8 : 0) +
      activeW.adsFovDelta * this.adsBlend;
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov += (targetFov - this.camera.fov) * (1 - Math.exp(-11 * dt));
      this.camera.updateProjectionMatrix();
    }

    // Position first-person camera + smooth head-bob + decaying trauma shake
    const bobOffset = this.settings.headBob ? Math.sin(this.headBobPhase) * this.smoothBobAmp : 0;
    this.cameraTrauma = Math.max(0, this.cameraTrauma - dt * 1.9);
    const shake = this.cameraTrauma * this.cameraTrauma;
    const sx = (Math.random() - 0.5) * 0.25 * shake;
    const sy = (Math.random() - 0.5) * 0.2 * shake;

    this.camera.position.set(this.player.x + sx, this.player.y + PLAYER_CONSTANTS.eyeHeight + bobOffset + sy, this.player.z);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.player.yaw + (Math.random() - 0.5) * 0.04 * shake;
    this.camera.rotation.x = this.player.pitch + (Math.random() - 0.5) * 0.03 * shake;
    this.camera.rotation.z = right * -0.02 + (Math.random() - 0.5) * 0.04 * shake;

    // Update flashlight anchored ahead of player hands so SpotLight never blasts the viewmodel wrists
    this.camera.getWorldDirection(_tmpVec);
    this.flashlight.position
      .copy(this.camera.position)
      .addScaledVector(_tmpVec, 0.52);
    this.flashlight.position.y -= 0.1;
    this.flashlightTarget.position.copy(this.camera.position).addScaledVector(_tmpVec, 10);

    // Update 3D audio listener
    this.audio.updateListener(this.player.x, this.player.y + PLAYER_CONSTANTS.eyeHeight, this.player.z, this.player.yaw);

    if (this.pickupToastTimer > 0) {
      this.pickupToastTimer -= dt;
      if (this.pickupToastTimer <= 0) {
        this.pickupToast = '';
      }
    }

    // Multi-objective progression: Keys (K) + Power Breakers (S) + Bonus Signal Tape (T) -> Escape Door (D)
    if (this.builtMap && (this.mode === 'escape' || this.mode === 'multiplayer')) {
      for (let i = 0; i < this.builtMap.keyPickups.length; i++) {
        const kp = this.builtMap.keyPickups[i];
        if (kp.collected) continue;
        const dist = Math.hypot(kp.x - this.player.x, kp.z - this.player.z);
        if (dist < 2.0) {
          kp.collected = true;
          kp.group.visible = false;
          this.keysCollected += 1;
          this.audio.playKeyPickup();
          if (!this.checkDoorUnlock()) {
            this.pickupToast = `Collected ${this.grid.meta.keyItemName} (${this.keysCollected}/${this.keysRequired})`;
            this.pickupToastTimer = 2.8;
          }
        }
      }

      for (let i = 0; i < this.builtMap.breakerSwitches.length; i++) {
        const bs = this.builtMap.breakerSwitches[i];
        if (bs.flipped) continue;
        const dist = Math.hypot(bs.x - this.player.x, bs.z - this.player.z);
        if (dist < 2.2) {
          bs.flipped = true;
          bs.leverMesh.rotation.x = -0.55;
          bs.lampMat.color.setHex(0x00e5ff);
          bs.lampMat.emissive.setHex(0x00bcd4);
          bs.beamMat.color.setHex(0x00e5ff);
          this.breakersFlipped += 1;
          this.audio.playBreakerFlip();
          if (!this.checkDoorUnlock()) {
            this.pickupToast = `Breaker Powered (${this.breakersFlipped}/${this.breakersRequired})`;
            this.pickupToastTimer = 2.8;
          }
        }
      }

      // Check proximity to unsolved interactive Puzzle Terminals
      let foundNearby: { id: string; kind: PuzzleKind; label: string } | null = null;
      for (let i = 0; i < this.builtMap.puzzleTerminals.length; i++) {
        const pt = this.builtMap.puzzleTerminals[i];
        if (pt.solved) continue;
        const dist = Math.hypot(pt.x - this.player.x, pt.z - this.player.z);
        if (dist < 3.1) {
          foundNearby = { id: pt.id, kind: pt.kind, label: getPuzzleLabel(pt.kind) };
          break;
        }
      }
      this.nearbyPuzzle = foundNearby;

      if (this.builtMap.bonusTape && !this.builtMap.bonusTape.collected) {
        const tDist = Math.hypot(
          this.builtMap.bonusTape.x - this.player.x,
          this.builtMap.bonusTape.z - this.player.z,
        );
        if (tDist < 2.0) {
          this.builtMap.bonusTape.collected = true;
          this.builtMap.bonusTape.group.visible = false;
          this.tapeCollected = true;
          this.audio.playTapePickup();
          this.pickupToast = 'Bonus Signal Tape Recovered!';
          this.pickupToastTimer = 3.2;
        }
      }

      if (this.doorUnlocked) {
        const dDist = Math.hypot(
          this.builtMap.escapeDoor.x - this.player.x,
          this.builtMap.escapeDoor.z - this.player.z,
        );
        if (dDist < 2.8) {
          this.finalizeVictory();
          return;
        }
      }
    }

    // Endless Chase, Survival & Escape timed spawns
    const diff = DIFFICULTY_CONFIGS[this.settings.difficulty] ?? DIFFICULTY_CONFIGS.normal;
    const poolCount = this.getSelectableEnemies().length;
    if (this.mode === 'endless' || this.mode === 'survival' || this.mode === 'escape') {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        const cap = Math.max(poolCount, this.mode === 'endless' ? diff.maxEnemies + 2 : diff.maxEnemies);
        if (this.liveEnemies.length < cap) {
          this.spawnAdditionalEnemy();
        }
        this.spawnTimer = diff.spawnIntervalSec;
      }
    }

    // Update every enemy AI entity & billboard visual
    let nearestDist = Infinity;
    let nearestName = '';
    const hearingCtx = {
      playerIsSprinting: this.lastIsSprinting,
      micLoudness: this.micLoudness,
      blindMode: this.settings.blindHearingMode,
      playerJumped: this.pendingJumpNoise,
      playerLanded: this.pendingLandNoise,
      gunshotRange: this.pendingGunshotRange,
    };
    this.pendingJumpNoise = false;
    this.pendingLandNoise = false;
    this.pendingGunshotRange = 0;

    const bobEnabled = this.settings.enemyBobbing;

    for (let i = 0; i < this.liveEnemies.length; i++) {
      const e = this.liveEnemies[i];
      const stepRes = stepEnemyAI(
        e.ai,
        this.player.x,
        this.player.z,
        this.player.vx,
        this.player.vz,
        this.player.yaw,
        this.grid,
        diff,
        this.survivedSeconds,
        dt,
        hearingCtx,
      );

      // Push enemy away from walls cleanly matching face visual core
      const er = resolveCircleCollisions(e.ai.x, e.ai.z, 0.62, this.colliders);
      e.ai.x = er.x;
      e.ai.z = er.z;

      if (stepRes.triggeredSpotTelegraph) {
        this.audio.playEnemySpotSound(
          e.ai.id,
          e.ai.x,
          1.6,
          e.ai.z,
          e.data.soundClips,
          e.data.soundPitch,
        );
      }
      if (stepRes.triggeredCloseCall) {
        this.closeCalls += 1;
      }

      if (stepRes.distance < nearestDist) {
        nearestDist = stepRes.distance;
        nearestName = e.data.name;
      }

      // Position floating billboard group: fixed glide (default) or optional bobbing/sway
      const bobY = bobEnabled ? Math.sin(e.ai.bobPhase) * 0.16 : 0;
      const jitterX = bobEnabled && stepRes.distance < 8 ? (Math.random() - 0.5) * 0.09 : 0;
      e.group.position.set(e.ai.x, 0, e.ai.z);
      e.faceMesh.position.set(jitterX, 1.72 + bobY, 0);
      e.auraMesh.position.set(jitterX, 1.72 + bobY, -0.08);
      e.faceMesh.rotation.z = bobEnabled ? Math.sin(e.ai.bobPhase * 0.7) * 0.06 : 0;

      // Hit flash feedback tint when shot (only mutate material color on transition)
      if (e.hitFlashTimer > 0) {
        e.hitFlashTimer -= dt;
        if (!e.wasFlashing) {
          (e.faceMesh.material as THREE.MeshBasicMaterial).color.setHex(0xff9999);
          e.wasFlashing = true;
        }
      } else if (e.wasFlashing) {
        (e.faceMesh.material as THREE.MeshBasicMaterial).color.setHex(0xffffff);
        e.wasFlashing = false;
      }

      _billboardQuat.setFromAxisAngle(_tmpVec.set(0, 1, 0), Math.atan2(this.player.x - e.ai.x, this.player.z - e.ai.z));
      e.group.quaternion.copy(_billboardQuat);

      // 3D positional monster footsteps + multi-clip random custom monster voice lines (rarer on patrol, frequent on chase)
      const soundIntensity = Math.max(0, Math.min(1, 1 - stepRes.distance / 40));
      const enemySpeed = Math.hypot(e.ai.vx, e.ai.vz);
      const isChasing = e.ai.mode === 'chase' || e.ai.mode === 'stalk' || e.ai.mode === 'alert';
      this.audio.syncEnemySound(
        e.ai.id,
        e.ai.x,
        1.6,
        e.ai.z,
        e.data.soundPitch,
        soundIntensity,
        dt,
        e.data.soundClips,
        e.data.soundIntervalSec ?? 4.5,
        enemySpeed,
        isChasing,
      );

      if (stepRes.caught) {
        this.triggerCaught(e);
        return;
      }
    }

    const dangerLevel = computeDangerLevel(nearestDist);
    this.audio.tickDangerEffects(dangerLevel, dt);
    if (dangerLevel > 0.65) {
      this.cameraTrauma = Math.max(this.cameraTrauma, (dangerLevel - 0.6) * 0.35);
    }

    // ---- UPDATE SHOOTER VIEWMODEL, AUTO-FIRE, RELOAD, AMMO CRATES & FX ----
    this.weaponRig.visible = this.settings.shooterEnabled;
    this.handRimLight.visible = this.settings.shooterEnabled;
    if (this.settings.shooterEnabled) {
      this.fireCooldown = Math.max(0, this.fireCooldown - dt);
      this.recoilKick = Math.max(0, this.recoilKick - dt * 5.8);
      this.recoilBloom = Math.max(0, this.recoilBloom - dt * 2.6);
      this.swapAnim = Math.max(0, this.swapAnim - dt * 3.8);
      this.swayX *= Math.exp(-10 * dt);
      this.swayY *= Math.exp(-10 * dt);

      if (this.hitMarkerTimer > 0) {
        this.hitMarkerTimer -= dt;
        if (this.hitMarkerTimer <= 0) this.hitMarkerKind = 'none';
      }

      if (this.reloadTimer > 0) {
        this.reloadTimer -= dt;
        if (this.reloadTimer <= 0) {
          this.reloadTimer = 0;
          const res = applyReload(this.ammoMap[this.activeWeaponId], activeW.magSize);
          this.ammoMap[this.activeWeaponId] = res.next;
          this.emitHudNow(nearestDist, nearestName, dangerLevel);
        }
      } else if (this.fireHeld && activeW.fireMode === 'auto' && this.fireCooldown <= 0) {
        this.fireActiveWeapon();
      }

      const vm = this.weaponModels.get(this.activeWeaponId);
      if (vm) {
        if (this.muzzleFlashTimer > 0) {
          this.muzzleFlashTimer -= dt;
          if (this.muzzleFlashTimer <= 0) {
            vm.muzzleFlashGroup.visible = false;
            vm.muzzleFlashLight.intensity = 0;
          }
        }

        // Hide 3D sniper model when zoomed into the telescopic mil-dot scope overlay
        const scopeViewActive = activeW.id === 'sniper' && this.adsBlend > 0.52;
        vm.root.visible = !scopeViewActive;

        // Silky smooth Lissajous figure-8 weapon walk bob (eliminates Math.abs cusp chopping!)
        const isMovingOnGround = this.player.grounded && this.smoothSpeed > 0.35;
        const targetBobFactor = isMovingOnGround ? Math.min(1, this.smoothSpeed / 8.5) : 0;
        this.smoothBobFactor += (targetBobFactor - this.smoothBobFactor) * (1 - Math.exp(-8 * dt));
        if (isMovingOnGround) {
          this.weaponBobPhase += dt * (4.2 + this.smoothSpeed * 0.56);
        }
        const adsDamp = 1 - this.adsBlend * 0.86;
        const bobX = Math.sin(this.weaponBobPhase) * 0.015 * this.smoothBobFactor * adsDamp;
        const bobY = Math.cos(this.weaponBobPhase * 2) * 0.008 * this.smoothBobFactor * adsDamp;

        // Smooth sprint transition blend (zero instant yaw snap!)
        const sprintTarget = kin.isSprinting && !aimingNow && this.smoothSpeed > 2.2 ? 1 : 0;
        this.smoothSprintBlend += (sprintTarget - this.smoothSprintBlend) * (1 - Math.exp(-8.5 * dt));

        // Exponentially smoothed mouse sway
        this.smoothSwayX += (this.swayX - this.smoothSwayX) * (1 - Math.exp(-12 * dt));
        this.smoothSwayY += (this.swayY - this.smoothSwayY) * (1 - Math.exp(-12 * dt));

        const reloadDip = this.reloadTimer > 0 ? Math.sin((1 - this.reloadTimer / activeW.reloadSec) * Math.PI) : 0;
        const kickZ = this.recoilKick * 0.058;
        const kickPitch = this.recoilKick * (activeW.id === 'sniper' ? 0.18 : activeW.id === 'shotgun' ? 0.14 : 0.08);

        const targetPosX =
          THREE.MathUtils.lerp(vm.hipPos.x, vm.adsPos.x, this.adsBlend) +
          bobX +
          this.smoothSwayX * (1 - this.adsBlend * 0.7) -
          this.smoothSprintBlend * 0.028;
        const targetPosY =
          THREE.MathUtils.lerp(vm.hipPos.y, vm.adsPos.y, this.adsBlend) +
          bobY +
          this.smoothSwayY * (1 - this.adsBlend * 0.7) -
          this.smoothSprintBlend * 0.042 -
          reloadDip * 0.16 -
          this.swapAnim * 0.26;
        const targetPosZ = THREE.MathUtils.lerp(vm.hipPos.z, vm.adsPos.z, this.adsBlend) + kickZ;

        const targetRotX =
          THREE.MathUtils.lerp(vm.hipRot.x, vm.adsRot.x, this.adsBlend) +
          kickPitch -
          this.smoothSprintBlend * 0.12 -
          reloadDip * 0.52 -
          this.swapAnim * 0.58;
        const targetRotY =
          THREE.MathUtils.lerp(vm.hipRot.y, vm.adsRot.y, this.adsBlend) +
          this.smoothSprintBlend * 0.26;
        const targetRotZ = reloadDip * 0.32 + this.smoothSprintBlend * 0.06;

        if (!this.weaponRigInitialized) {
          this.weaponCurPos.set(targetPosX, targetPosY, targetPosZ);
          this.weaponCurRot.set(targetRotX, targetRotY, targetRotZ);
          this.weaponRigInitialized = true;
        } else {
          const damp = 1 - Math.exp(-18 * dt);
          this.weaponCurPos.x += (targetPosX - this.weaponCurPos.x) * damp;
          this.weaponCurPos.y += (targetPosY - this.weaponCurPos.y) * damp;
          this.weaponCurPos.z += (targetPosZ - this.weaponCurPos.z) * damp;
          this.weaponCurRot.x += (targetRotX - this.weaponCurRot.x) * damp;
          this.weaponCurRot.y += (targetRotY - this.weaponCurRot.y) * damp;
          this.weaponCurRot.z += (targetRotZ - this.weaponCurRot.z) * damp;
        }

        vm.root.position.copy(this.weaponCurPos);
        vm.root.rotation.copy(this.weaponCurRot);

        // Animate slide / bolt blowback, shotgun pump rack (with left hand!), or sniper bolt cycle
        if (activeW.id === 'shotgun' && this.fireCooldown > 0.18 && this.fireCooldown < 0.45) {
          vm.movingPart.position.z = vm.movingRestZ + Math.sin(((this.fireCooldown - 0.18) / 0.27) * Math.PI) * 0.09;
        } else if (activeW.id === 'sniper' && this.fireCooldown > 0.34 && this.fireCooldown < 0.85) {
          vm.movingPart.position.z = vm.movingRestZ + Math.sin(((this.fireCooldown - 0.34) / 0.51) * Math.PI) * 0.095;
        } else {
          vm.movingPart.position.z = vm.movingRestZ + this.recoilKick * 0.05;
        }
      }

      // Check ammo crate pickups (refills all 7 weapons!)
      for (const crate of this.ammoPickups) {
        if (crate.collected) continue;
        crate.bobPhase += dt * 3;
        crate.group.rotation.y += dt * 0.8;
        const dist = Math.hypot(crate.x - this.player.x, crate.z - this.player.z);
        if (dist < 2.2) {
          crate.collected = true;
          crate.group.visible = false;
          for (const wid of WEAPON_ORDER) {
            this.ammoMap[wid].reserve += WEAPONS[wid].ammoCrateGain;
          }
          this.audio.playAmmoPickup();
          this.pickupToast = '+Ammo Resupplied (All 7 Weapons)';
          this.pickupToastTimer = 2.4;
        }
      }

      // Check ground tactical silencer pickups
      for (const sil of this.silencerPickups) {
        if (sil.collected) continue;
        sil.bobPhase += dt * 2.8;
        sil.itemMesh.position.y = 0.28 + Math.sin(sil.bobPhase) * 0.07;
        sil.itemMesh.rotation.y += dt * 1.1;
        const dist = Math.hypot(sil.x - this.player.x, sil.z - this.player.z);
        if (dist < 2.1 && this.silencerDurability < MAX_SILENCER_DURABILITY) {
          sil.collected = true;
          sil.group.visible = false;
          this.silencerDurability = MAX_SILENCER_DURABILITY;
          this.silencerAttached = canWeaponEquipSilencer(this.activeWeaponId);
          this.syncWeaponSilencerVisual(this.activeWeaponId);
          this.audio.playSilencerPickup();
          this.pickupToast = this.silencerAttached
            ? 'Silencer Equipped! [V] Toggle · Breakable'
            : 'Silencer Found! [V] on Pistol/SMG/Rifle/AWP';
          this.pickupToastTimer = 2.8;
          this.emitHudNow();
        }
      }
    }

    // Animate fading bullet tracers
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const tr = this.tracers[i];
      tr.life -= dt;
      if (tr.life <= 0) {
        this.scene.remove(tr.line);
        tr.line.geometry.dispose();
        tr.mat.dispose();
        this.tracers.splice(i, 1);
      } else {
        tr.mat.opacity = Math.max(0, tr.life / tr.maxLife);
      }
    }

    // Animate impact sparks & death bursts (scale down to fade using shared color materials)
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      sp.life -= dt;
      if (sp.life <= 0) {
        this.scene.remove(sp.mesh);
        this.sparks.splice(i, 1);
      } else {
        sp.vy -= 16 * dt;
        sp.mesh.position.x += sp.vx * dt;
        sp.mesh.position.y = Math.max(0.05, sp.mesh.position.y + sp.vy * dt);
        sp.mesh.position.z += sp.vz * dt;
        sp.mesh.rotation.x += dt * 8;
        sp.mesh.rotation.y += dt * 6;
        const sc = Math.max(0.15, sp.life / sp.maxLife);
        sp.mesh.scale.setScalar(sc);
      }
    }

    // Broadcast local position to WebSocket room at ~15Hz
    if (this.mode === 'multiplayer' && this.callbacks.onLocalMoveBroadcast) {
      this.mpEmitAccum += dt;
      if (this.mpEmitAccum >= 0.065) {
        this.mpEmitAccum = 0;
        this.callbacks.onLocalMoveBroadcast(this.player.x, this.player.y, this.player.z, this.player.yaw, true);
      }
    }

    // Emit HUD state at <= 10Hz (20Hz when live mic meter is active for snappy voice feedback)
    this.hudEmitAccum += dt;
    const emitInterval = this.micActive ? 0.05 : 0.1;
    if (this.hudEmitAccum >= emitInterval) {
      this.hudEmitAccum = 0;
      this.emitHudNow(nearestDist, nearestName, dangerLevel);
    }
  }

  private updateTitleTour(): void {
    const sp = tileToWorld(this.grid, this.grid.spawnTile.col, this.grid.spawnTile.row);
    const yaw = this.grid.spawnTile.yaw;
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);

    const sway = Math.sin(this.elapsedTotal * 0.32) * 1.1;
    const breath = Math.cos(this.elapsedTotal * 0.45) * 0.18;
    const camX = sp.x + rx * sway;
    const camZ = sp.z + rz * sway;
    this.camera.position.set(camX, 1.9 + breath, camZ);

    const lookX = sp.x + fx * 12 + rx * (sway * 0.25);
    const lookZ = sp.z + fz * 12 + rz * (sway * 0.25);
    this.camera.lookAt(lookX, 1.55, lookZ);

    this.flashlight.position.copy(this.camera.position);
    this.flashlightTarget.position.set(lookX, 1.55, lookZ);

    // Showcase entity peering straight down the starter room doorway (fixed glide or bobbing)
    const bobEnabled = this.settings.enemyBobbing;
    for (const e of this.liveEnemies) {
      const bobY = bobEnabled ? Math.sin(this.elapsedTotal * 1.8) * 0.18 : 0;
      e.faceMesh.position.y = 1.72 + bobY;
      e.auraMesh.position.y = 1.72 + bobY;
      e.faceMesh.rotation.z = bobEnabled ? Math.sin(this.elapsedTotal * 1.3) * 0.05 : 0;
      _billboardQuat.setFromAxisAngle(_tmpVec.set(0, 1, 0), Math.atan2(camX - e.ai.x, camZ - e.ai.z));
      e.group.quaternion.copy(_billboardQuat);
    }
  }

  private triggerCaught(enemy: LiveEnemyVisual): void {
    this.pendingCatch = { enemy };
    this.jumpscareTimer = 0.55;
    this.cameraTrauma = 1.0;
    this.audio.playJumpscare();
    if (this.mode === 'multiplayer' && this.callbacks.onLocalCaughtBroadcast) {
      this.callbacks.onLocalCaughtBroadcast(enemy.data.name);
    }
  }

  private finalizeGameOver(killer: LiveEnemyVisual): void {
    this.puzzleOpenId = null;
    this.screenState = 'gameover';
    document.body.dataset.state = 'gameover';
    this.exitPointerLock();
    this.audio.clearEnemySounds();
    this.audio.setPaused(true);

    const prevBest = getBestSurvivalTime(this.mapId);
    const isNewRecord = this.survivedSeconds > prevBest;
    const bestSeconds = isNewRecord ? this.survivedSeconds : prevBest;
    if (isNewRecord) {
      setBestSurvivalTime(this.mapId, this.survivedSeconds);
    }

    this.callbacks.onGameOver({
      survivedSeconds: this.survivedSeconds,
      bestSeconds,
      mapId: this.mapId,
      mode: this.mode,
      difficulty: this.settings.difficulty,
      enemyCount: this.liveEnemies.length,
      closeCalls: this.closeCalls,
      kills: this.kills,
      headshots: this.headshots,
      keysCollected: this.keysCollected,
      keysRequired: this.keysRequired,
      breakersFlipped: this.breakersFlipped,
      breakersRequired: this.breakersRequired,
      puzzlesSolved: this.puzzlesSolved,
      puzzlesRequired: this.puzzlesRequired,
      tapeCollected: this.tapeCollected,
      killerName: killer.data.name,
      killerImageDataUrl: killer.data.imageDataUrl,
      killerArchetype: killer.data.archetype,
      isNewRecord,
    });
  }

  private finalizeVictory(): void {
    this.screenState = 'victory';
    document.body.dataset.state = 'gameover';
    this.exitPointerLock();
    this.audio.clearEnemySounds();
    this.audio.playDoorUnlock();
    this.audio.setPaused(true);

    const prevBestEsc = getBestEscapeTime(this.mapId);
    const isNewRecord = prevBestEsc <= 0 || this.survivedSeconds < prevBestEsc;
    const bestEscapeSeconds = isNewRecord ? this.survivedSeconds : prevBestEsc;
    if (isNewRecord) {
      setBestEscapeTime(this.mapId, this.survivedSeconds);
    }

    this.callbacks.onVictory({
      clearSeconds: this.survivedSeconds,
      bestEscapeSeconds,
      mapId: this.mapId,
      nextMapId: getNextMapId(this.mapId),
      levelNumber: this.grid.meta.levelNumber,
      keysCollected: this.keysCollected,
      keysRequired: this.keysRequired,
      breakersFlipped: this.breakersFlipped,
      breakersRequired: this.breakersRequired,
      puzzlesSolved: this.puzzlesSolved,
      puzzlesRequired: this.puzzlesRequired,
      tapeCollected: this.tapeCollected,
      closeCalls: this.closeCalls,
      kills: this.kills,
      headshots: this.headshots,
      difficulty: this.settings.difficulty,
      isNewRecord,
    });
  }

  private computeBlip(targetX: number, targetZ: number, color: string): RadarBlip {
    const dx = targetX - this.player.x;
    const dz = targetZ - this.player.z;
    const dist = Math.hypot(dx, dz);
    const worldAngle = Math.atan2(-dx, -dz);
    const relAngle = worldAngle - this.player.yaw;
    return {
      angleRad: -relAngle,
      distNorm: Math.max(0.08, Math.min(1, dist / 52)),
      color,
    };
  }

  private emitHudNow(nearestDist = Infinity, nearestName = '', dangerLevel = 0): void {
    const blips = this.liveEnemies.map((e) =>
      this.computeBlip(e.ai.x, e.ai.z, e.data.accentColor || '#d92632'),
    );

    const keyBlips: RadarBlip[] = [];
    const breakerBlips: RadarBlip[] = [];
    const puzzleBlips: RadarBlip[] = [];
    const ammoBlips: RadarBlip[] = [];
    const silencerBlips: RadarBlip[] = [];
    let tapeBlip: RadarBlip | null = null;
    let doorBlip: RadarBlip | null = null;
    if (this.builtMap && (this.mode === 'escape' || this.mode === 'multiplayer')) {
      for (const kp of this.builtMap.keyPickups) {
        if (!kp.collected) {
          keyBlips.push(this.computeBlip(kp.x, kp.z, '#f5c542'));
        }
      }
      for (const bs of this.builtMap.breakerSwitches) {
        if (!bs.flipped) {
          breakerBlips.push(this.computeBlip(bs.x, bs.z, '#00e5ff'));
        }
      }
      for (const pt of this.builtMap.puzzleTerminals) {
        if (!pt.solved) {
          puzzleBlips.push(this.computeBlip(pt.x, pt.z, '#fb923c'));
        }
      }
      if (this.builtMap.bonusTape && !this.builtMap.bonusTape.collected) {
        tapeBlip = this.computeBlip(this.builtMap.bonusTape.x, this.builtMap.bonusTape.z, '#e879f9');
      }
      doorBlip = this.computeBlip(
        this.builtMap.escapeDoor.x,
        this.builtMap.escapeDoor.z,
        this.doorUnlocked ? '#26d975' : '#ff4d4d',
      );
    }
    if (this.settings.shooterEnabled) {
      for (const ac of this.ammoPickups) {
        if (!ac.collected) ammoBlips.push(this.computeBlip(ac.x, ac.z, '#69ff9c'));
      }
      for (const sp of this.silencerPickups) {
        if (!sp.collected) silencerBlips.push(this.computeBlip(sp.x, sp.z, '#22d3ee'));
      }
    }

    const w = WEAPONS[this.activeWeaponId];
    const ammo = this.ammoMap[this.activeWeaponId];

    this.callbacks.onHudUpdate({
      survivedSeconds: this.survivedSeconds,
      stamina: this.player.stamina,
      isSprinting: this.keysHeld.has('ShiftLeft') || this.keysHeld.has('ShiftRight'),
      isGrounded: this.player.grounded,
      dangerLevel,
      nearestEnemyDistance: nearestDist,
      nearestEnemyName: nearestName,
      activeEnemyCount: this.liveEnemies.length,
      playerX: this.player.x,
      playerZ: this.player.z,
      playerYaw: this.player.yaw,
      pointerLocked: this.isPointerLocked,
      threatBlipAngles: blips,
      keyBlips,
      breakerBlips,
      puzzleBlips,
      tapeBlip,
      doorBlip,
      keysCollected: this.keysCollected,
      keysRequired: this.keysRequired,
      breakersFlipped: this.breakersFlipped,
      breakersRequired: this.breakersRequired,
      puzzlesSolved: this.puzzlesSolved,
      puzzlesRequired: this.puzzlesRequired,
      nearbyPuzzle: this.nearbyPuzzle,
      tapeCollected: this.tapeCollected,
      doorUnlocked: this.doorUnlocked,
      pickupToast: this.pickupToast,
      closeCalls: this.closeCalls,
      nextWaveIn: Math.max(0, Math.ceil(this.spawnTimer)),
      multiplayerCount: this.remotePlayers.size + 1,
      fps: this.currentFps,
      shooterEnabled: this.settings.shooterEnabled,
      activeWeaponId: this.activeWeaponId,
      activeWeaponName: w.name,
      magAmmo: ammo.mag,
      magSize: w.magSize,
      reserveAmmo: ammo.reserve,
      isReloading: this.reloadTimer > 0,
      reloadProgress: this.reloadTimer > 0 ? Math.min(1, Math.max(0, 1 - this.reloadTimer / w.reloadSec)) : 0,
      isAiming: this.adsBlend > 0.35,
      sniperScopeActive: this.settings.shooterEnabled && this.activeWeaponId === 'sniper' && this.adsBlend > 0.52,
      flashlightOn: this.flashlightOn,
      isBlackout: this.settings.difficulty === 'blackout',
      isDarkerMode: this.isDarkerModeActive(),
      crosshairSpread: computeDynamicCrosshairSpreadPx(w, this.adsBlend > 0.35, this.smoothSpeed, this.recoilBloom),
      hitMarkerKind: this.hitMarkerKind,
      kills: this.kills,
      headshots: this.headshots,
      ammoBlips,
      silencerDurability: this.silencerDurability,
      silencerAttached: this.silencerAttached && this.silencerDurability > 0 && canWeaponEquipSilencer(this.activeWeaponId),
      silencerCompatible: canWeaponEquipSilencer(this.activeWeaponId),
      silencerBlips,
      micEnabled: this.settings.micDetectionEnabled,
      micActive: this.micActive,
      micLoudness: this.micLoudness,
      blindHearingMode: this.settings.blindHearingMode,
    });
  }

  public dispose(): void {
    this.disposed = true;
    this.disableMicrophone();
    this.cancelLoop();
    this.resizeObserver.disconnect();
    this.unbindEvents();
    this.exitPointerLock();
    this.clearLiveEnemies();
    this.clearShooterEffects();
    for (const vm of this.weaponModels.values()) vm.dispose();
    this.weaponModels.clear();
    if (this.builtMap) this.builtMap.dispose();
    if (this.mapMats) {
      for (const d of this.mapMats.disposables) d.dispose();
    }
    this.enemyPlaneGeo.dispose();
    this.auraPlaneGeo.dispose();
    this.shadowDiscGeo.dispose();
    this.sparkGeo.dispose();
    this.hpBgGeo.dispose();
    this.hpFillGeo.dispose();
    this.ammoBoxGeo.dispose();
    this.ammoStripeGeo.dispose();
    this.ammoRingGeo.dispose();
    this.ammoBoxMat.dispose();
    this.ammoStripeMat.dispose();
    this.ammoRingMat.dispose();
    this.silencerBodyGeo.dispose();
    this.silencerCollarGeo.dispose();
    this.silencerBandGeo.dispose();
    this.silencerRingGeo.dispose();
    this.silencerBodyMat.dispose();
    this.silencerCollarMat.dispose();
    this.silencerBandMat.dispose();
    this.silencerRingMat.dispose();
    this.enemyHpBgMat.dispose();
    for (const tex of this.enemyTextureCache.values()) tex.dispose();
    this.enemyTextureCache.clear();
    for (const m of this.sparkMatCache.values()) m.dispose();
    this.sparkMatCache.clear();
    if (this.envTexture) {
      this.envTexture.dispose();
      this.envTexture = null;
    }
    this.auraCanvasTex.dispose();
    this.audio.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
