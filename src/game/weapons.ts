import type { DifficultyLevel, EnemyArchetype, WeaponId } from '../types/game';

/**
 * Pure, unit-testable definitions for Shooter Mode weapons, monster durability,
 * damage falloff, critical headshot multipliers, and ADS spread calculation.
 */

export interface WeaponConfig {
  id: WeaponId;
  slot: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  name: string;
  shortName: string;
  fireMode: 'semi' | 'pump' | 'bolt' | 'auto';
  fireRateSec: number; // seconds between shots
  damage: number;      // per pellet/bullet
  pellets: number;     // 1 for most, 8 for shotgun
  magSize: number;
  startingReserve: number;
  reloadSec: number;
  hipSpreadRad: number;
  adsSpreadRad: number;
  recoilPitch: number;
  recoilYaw: number;
  adsFovDelta: number; // negative degrees zoomed in
  range: number;
  knockback: number;
  ammoCrateGain: number;
  accentHex: string;
  tracerColor: number;
  isSniperScope?: boolean;
  supportsSilencer?: boolean;
  silencerWearPerShot?: number;
}

export const WEAPON_ORDER: WeaponId[] = [
  'pistol',
  'revolver',
  'shotgun',
  'smg',
  'rifle',
  'sniper',
  'lmg',
];

export const WEAPONS: Record<WeaponId, WeaponConfig> = {
  pistol: {
    id: 'pistol',
    slot: 1,
    name: 'M9 Tactical',
    shortName: 'M9',
    fireMode: 'semi',
    fireRateSec: 0.19,
    damage: 36,
    pellets: 1,
    magSize: 12,
    startingReserve: 60,
    reloadSec: 1.15,
    hipSpreadRad: 0.018,
    adsSpreadRad: 0.003,
    recoilPitch: 0.026,
    recoilYaw: 0.007,
    adsFovDelta: -16,
    range: 72,
    knockback: 4.5,
    ammoCrateGain: 18,
    accentHex: '#f5c542',
    tracerColor: 0xffe484,
    supportsSilencer: true,
    silencerWearPerShot: 9,
  },
  revolver: {
    id: 'revolver',
    slot: 2,
    name: '.44 Magnum',
    shortName: 'MAG44',
    fireMode: 'semi',
    fireRateSec: 0.48,
    damage: 88,
    pellets: 1,
    magSize: 6,
    startingReserve: 30,
    reloadSec: 1.65,
    hipSpreadRad: 0.022,
    adsSpreadRad: 0.0022,
    recoilPitch: 0.068,
    recoilYaw: 0.018,
    adsFovDelta: -20,
    range: 92,
    knockback: 10.5,
    ammoCrateGain: 12,
    accentHex: '#e2a856',
    tracerColor: 0xffd280,
  },
  shotgun: {
    id: 'shotgun',
    slot: 3,
    name: 'M870 Trench',
    shortName: 'M870',
    fireMode: 'pump',
    fireRateSec: 0.72,
    damage: 18,
    pellets: 8,
    magSize: 6,
    startingReserve: 24,
    reloadSec: 1.85,
    hipSpreadRad: 0.088,
    adsSpreadRad: 0.052,
    recoilPitch: 0.082,
    recoilYaw: 0.022,
    adsFovDelta: -11,
    range: 34,
    knockback: 11.5,
    ammoCrateGain: 8,
    accentHex: '#ff7043',
    tracerColor: 0xffb36b,
  },
  smg: {
    id: 'smg',
    slot: 4,
    name: 'MPX-K SMG',
    shortName: 'MPX',
    fireMode: 'auto',
    fireRateSec: 0.088,
    damage: 23,
    pellets: 1,
    magSize: 28,
    startingReserve: 112,
    reloadSec: 1.45,
    hipSpreadRad: 0.036,
    adsSpreadRad: 0.011,
    recoilPitch: 0.016,
    recoilYaw: 0.011,
    adsFovDelta: -18,
    range: 56,
    knockback: 2.8,
    ammoCrateGain: 36,
    accentHex: '#38e8ff',
    tracerColor: 0x99f3ff,
    supportsSilencer: true,
    silencerWearPerShot: 6,
  },
  rifle: {
    id: 'rifle',
    slot: 5,
    name: 'M4A1 Carbine',
    shortName: 'M4A1',
    fireMode: 'auto',
    fireRateSec: 0.115,
    damage: 34,
    pellets: 1,
    magSize: 30,
    startingReserve: 120,
    reloadSec: 1.65,
    hipSpreadRad: 0.03,
    adsSpreadRad: 0.005,
    recoilPitch: 0.022,
    recoilYaw: 0.009,
    adsFovDelta: -24,
    range: 105,
    knockback: 4.8,
    ammoCrateGain: 30,
    accentHex: '#4ade80',
    tracerColor: 0xd8ffba,
    supportsSilencer: true,
    silencerWearPerShot: 7,
  },
  sniper: {
    id: 'sniper',
    slot: 6,
    name: 'AWP .338',
    shortName: 'AWP',
    fireMode: 'bolt',
    fireRateSec: 1.15,
    damage: 165,
    pellets: 1,
    magSize: 5,
    startingReserve: 25,
    reloadSec: 2.25,
    hipSpreadRad: 0.068,
    adsSpreadRad: 0.0005,
    recoilPitch: 0.11,
    recoilYaw: 0.014,
    adsFovDelta: -52,
    range: 175,
    knockback: 16.0,
    ammoCrateGain: 6,
    accentHex: '#a3e635',
    tracerColor: 0xeaffb0,
    isSniperScope: true,
    supportsSilencer: true,
    silencerWearPerShot: 20,
  },
  lmg: {
    id: 'lmg',
    slot: 7,
    name: 'M249 SAW',
    shortName: 'SAW',
    fireMode: 'auto',
    fireRateSec: 0.105,
    damage: 31,
    pellets: 1,
    magSize: 60,
    startingReserve: 180,
    reloadSec: 2.45,
    hipSpreadRad: 0.048,
    adsSpreadRad: 0.014,
    recoilPitch: 0.024,
    recoilYaw: 0.015,
    adsFovDelta: -18,
    range: 96,
    knockback: 5.5,
    ammoCrateGain: 60,
    accentHex: '#f97316',
    tracerColor: 0xffd08a,
  },
};

export interface WeaponAmmoState {
  mag: number;
  reserve: number;
}

export function createInitialAmmoMap(): Record<WeaponId, WeaponAmmoState> {
  return {
    pistol: { mag: WEAPONS.pistol.magSize, reserve: WEAPONS.pistol.startingReserve },
    revolver: { mag: WEAPONS.revolver.magSize, reserve: WEAPONS.revolver.startingReserve },
    shotgun: { mag: WEAPONS.shotgun.magSize, reserve: WEAPONS.shotgun.startingReserve },
    smg: { mag: WEAPONS.smg.magSize, reserve: WEAPONS.smg.startingReserve },
    rifle: { mag: WEAPONS.rifle.magSize, reserve: WEAPONS.rifle.startingReserve },
    sniper: { mag: WEAPONS.sniper.magSize, reserve: WEAPONS.sniper.startingReserve },
    lmg: { mag: WEAPONS.lmg.magSize, reserve: WEAPONS.lmg.startingReserve },
  };
}

export function applyReload(ammo: WeaponAmmoState, magSize: number): { reloaded: number; next: WeaponAmmoState } {
  const needed = Math.max(0, magSize - ammo.mag);
  const taken = Math.min(needed, Math.max(0, ammo.reserve));
  return {
    reloaded: taken,
    next: { mag: ammo.mag + taken, reserve: ammo.reserve - taken },
  };
}

export function computeEnemyMaxHp(difficulty: DifficultyLevel, archetype: EnemyArchetype): number {
  const diffScale =
    difficulty === 'easy'
      ? 0.78
      : difficulty === 'hard'
        ? 1.18
        : difficulty === 'nightmare' || difficulty === 'blackout'
          ? 1.38
          : 1.0;
  const archScale = archetype === 'flanker' ? 0.85 : archetype === 'stalker' ? 1.0 : 1.25;
  return Math.round(100 * diffScale * archScale);
}

export function computeBulletDamage(
  weapon: WeaponConfig,
  distance: number,
  isHeadshot: boolean,
): number {
  // Generous close/mid power with smooth far falloff
  const falloffStart = weapon.range * 0.45;
  const falloff =
    distance <= falloffStart
      ? 1
      : Math.max(0.45, 1 - (distance - falloffStart) / (weapon.range * 0.85));
  const critMult = isHeadshot ? 1.75 : 1.0;
  return Math.round(weapon.damage * falloff * critMult);
}

export function computeDynamicCrosshairSpreadPx(
  weapon: WeaponConfig,
  isAiming: boolean,
  moveSpeed: number,
  recoilBloom: number,
): number {
  const base = isAiming
    ? weapon.id === 'sniper'
      ? 2
      : 6
    : weapon.id === 'shotgun'
      ? 24
      : weapon.id === 'sniper'
        ? 28
        : weapon.id === 'lmg'
          ? 20
          : weapon.id === 'smg' || weapon.id === 'rifle'
            ? 14
            : 10;
  const moveAdd = isAiming ? Math.min(4, moveSpeed * 0.35) : Math.min(12, moveSpeed * 1.05);
  return Math.round(base + moveAdd + recoilBloom * 18);
}

export const MAX_SILENCER_DURABILITY = 100;

export function canWeaponEquipSilencer(id: WeaponId): boolean {
  return Boolean(WEAPONS[id].supportsSilencer);
}

export function getSilencerWearPerShot(id: WeaponId): number {
  return WEAPONS[id].silencerWearPerShot ?? 0;
}

export function consumeSilencerDurability(
  durability: number,
  weaponId: WeaponId,
): { nextDurability: number; broke: boolean } {
  const current = Math.max(0, Math.round(durability));
  const wear = getSilencerWearPerShot(weaponId);
  if (current <= 0 || wear <= 0) {
    return { nextDurability: current, broke: false };
  }
  const next = Math.max(0, current - wear);
  return { nextDurability: next, broke: next === 0 };
}

export function getShotHearRange(id: WeaponId, silenced: boolean): number {
  if (silenced && canWeaponEquipSilencer(id)) {
    if (id === 'sniper') return 11;
    if (id === 'rifle') return 9;
    if (id === 'smg') return 8;
    return 7;
  }
  if (id === 'sniper') return 76;
  if (id === 'shotgun') return 68;
  if (id === 'lmg') return 58;
  if (id === 'revolver') return 56;
  if (id === 'rifle') return 52;
  return 40;
}

