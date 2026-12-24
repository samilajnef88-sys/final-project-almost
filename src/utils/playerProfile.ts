import { DEFAULT_APPEARANCE, type LocalPlayerProfile, type PlayerAppearance } from '../types/game';

const PROFILE_KEY = 'friends_exe_player_profile_v1';

export const SUIT_COLOR_PRESETS = [
  { label: 'Cobalt', hex: '#3b6ea5' },
  { label: 'Hazmat', hex: '#e0b83d' },
  { label: 'Crimson', hex: '#b8323e' },
  { label: 'Mint', hex: '#3ca385' },
  { label: 'Violet', hex: '#7a56a8' },
  { label: 'Slate', hex: '#4f5863' },
  { label: 'Coral', hex: '#d96b43' },
  { label: 'Ivory', hex: '#d8d4c8' },
];

export const VISOR_COLOR_PRESETS = [
  { label: 'Warm', hex: '#ffe8a8' },
  { label: 'Cyan', hex: '#4ce8ff' },
  { label: 'Neon', hex: '#ff5eb8' },
  { label: 'Lime', hex: '#86ff69' },
  { label: 'Amber', hex: '#ff9940' },
  { label: 'White', hex: '#f4f6f8' },
];

function randomId(): string {
  return `usr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function buildFriendCode(name: string, existingDigits?: string): string {
  const clean = name.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4) || 'PLAY';
  const digits = existingDigits && /^\d{4}$/.test(existingDigits)
    ? existingDigits
    : String(Math.floor(1000 + Math.random() * 9000));
  return `${clean}-${digits}`;
}

export function loadPlayerProfile(): LocalPlayerProfile {
  try {
    const raw = window.localStorage.getItem(PROFILE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LocalPlayerProfile>;
      if (parsed.playerId && parsed.name && parsed.friendCode) {
        return {
          playerId: String(parsed.playerId),
          name: String(parsed.name).slice(0, 20),
          friendCode: String(parsed.friendCode),
          appearance: {
            suitColor: parsed.appearance?.suitColor || DEFAULT_APPEARANCE.suitColor,
            visorColor: parsed.appearance?.visorColor || DEFAULT_APPEARANCE.visorColor,
            style: parsed.appearance?.style || DEFAULT_APPEARANCE.style,
            accessory: parsed.appearance?.accessory || DEFAULT_APPEARANCE.accessory,
          },
        };
      }
    }
  } catch {
    // ignore storage errors
  }

  const defaultName = `Survivor${Math.floor(10 + Math.random() * 89)}`;
  const profile: LocalPlayerProfile = {
    playerId: randomId(),
    name: defaultName,
    friendCode: buildFriendCode(defaultName),
    appearance: { ...DEFAULT_APPEARANCE },
  };
  savePlayerProfile(profile);
  return profile;
}

export function savePlayerProfile(profile: LocalPlayerProfile): LocalPlayerProfile {
  const cleanName = profile.name.trim().slice(0, 20) || 'Survivor';
  const oldDigits = profile.friendCode.split('-')[1];
  const updated: LocalPlayerProfile = {
    playerId: profile.playerId || randomId(),
    name: cleanName,
    friendCode: buildFriendCode(cleanName, oldDigits),
    appearance: {
      suitColor: profile.appearance.suitColor || DEFAULT_APPEARANCE.suitColor,
      visorColor: profile.appearance.visorColor || DEFAULT_APPEARANCE.visorColor,
      style: profile.appearance.style || DEFAULT_APPEARANCE.style,
      accessory: profile.appearance.accessory || DEFAULT_APPEARANCE.accessory,
    },
  };
  try {
    window.localStorage.setItem(PROFILE_KEY, JSON.stringify(updated));
  } catch {
    // ignore storage errors
  }
  return updated;
}

export function updateProfileAppearance(
  current: LocalPlayerProfile,
  patch: Partial<PlayerAppearance>,
): LocalPlayerProfile {
  return savePlayerProfile({
    ...current,
    appearance: {
      ...current.appearance,
      ...patch,
    },
  });
}
