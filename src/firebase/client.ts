import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { CustomEnemy, DifficultyLevel, GraphicsQuality, MapId } from '../types/game';

export const ADMIN_EMAIL = 'sami.lajnef44@gmail.com';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: Array<{
      providerId?: string | null;
      email?: string | null;
    }>;
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Startup connection check (non-blocking)
export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export async function signInWithGoogle(): Promise<User> {
  const res = await signInWithPopup(auth, googleProvider);
  return res.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export function isEmailAdmin(user: User | null): boolean {
  if (!user || !user.emailVerified) return false;
  return user.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase();
}

export async function checkUserIsAdmin(user: User | null): Promise<boolean> {
  if (!user) return false;
  if (isEmailAdmin(user)) return true;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export interface RemoteUserProfile {
  uid: string;
  displayName: string;
  graphicsQuality: GraphicsQuality;
  difficulty: DifficultyLevel;
  unlockedLevels: MapId[];
  clearedLevels: MapId[];
  totalEscapes: number;
}

export interface RemoteLevelRecord {
  mapId: MapId;
  bestEscapeSec: number;
  bestSurvivalSec: number;
  cleared: boolean;
}

export async function loadOrCreateUserProfile(
  user: User,
  defaults: { graphicsQuality: GraphicsQuality; difficulty: DifficultyLevel },
): Promise<{ profile: RemoteUserProfile; records: Record<string, RemoteLevelRecord> }> {
  const userPath = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  let profile: RemoteUserProfile;

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const d = snap.data();
      profile = {
        uid: user.uid,
        displayName: String(d.displayName || user.displayName || 'Survivor').slice(0, 80),
        graphicsQuality: (d.graphicsQuality as GraphicsQuality) || defaults.graphicsQuality,
        difficulty: (d.difficulty as DifficultyLevel) || defaults.difficulty,
        unlockedLevels: Array.isArray(d.unlockedLevels) && d.unlockedLevels.length > 0
          ? (d.unlockedLevels as MapId[])
          : ['backrooms'],
        clearedLevels: Array.isArray(d.clearedLevels) ? (d.clearedLevels as MapId[]) : [],
        totalEscapes: typeof d.totalEscapes === 'number' ? d.totalEscapes : 0,
      };
    } else {
      const displayName = String(user.displayName || user.email?.split('@')[0] || 'Survivor').slice(0, 80);
      await setDoc(ref, {
        uid: user.uid,
        displayName,
        graphicsQuality: defaults.graphicsQuality,
        difficulty: defaults.difficulty,
        unlockedLevels: ['backrooms'],
        clearedLevels: [],
        totalEscapes: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      profile = {
        uid: user.uid,
        displayName,
        graphicsQuality: defaults.graphicsQuality,
        difficulty: defaults.difficulty,
        unlockedLevels: ['backrooms'],
        clearedLevels: [],
        totalEscapes: 0,
      };
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, userPath);
  }

  const records: Record<string, RemoteLevelRecord> = {};
  const recordsPath = `users/${user.uid}/records`;
  try {
    const q = query(collection(db, recordsPath), limit(20));
    const snaps = await getDocs(q);
    snaps.forEach((docSnap) => {
      const d = docSnap.data();
      const mapId = docSnap.id as MapId;
      records[mapId] = {
        mapId,
        bestEscapeSec: typeof d.bestEscapeSec === 'number' ? d.bestEscapeSec : 0,
        bestSurvivalSec: typeof d.bestSurvivalSec === 'number' ? d.bestSurvivalSec : 0,
        cleared: Boolean(d.cleared),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, recordsPath);
  }

  return { profile, records };
}

export async function saveUserPreferences(
  user: User,
  prefs: {
    graphicsQuality: GraphicsQuality;
    difficulty: DifficultyLevel;
    unlockedLevels: MapId[];
    clearedLevels: MapId[];
    totalEscapes: number;
  },
): Promise<void> {
  const userPath = `users/${user.uid}`;
  try {
    await updateDoc(doc(db, 'users', user.uid), {
      displayName: String(user.displayName || user.email?.split('@')[0] || 'Survivor').slice(0, 80),
      graphicsQuality: prefs.graphicsQuality,
      difficulty: prefs.difficulty,
      unlockedLevels: prefs.unlockedLevels.slice(0, 12),
      clearedLevels: prefs.clearedLevels.slice(0, 12),
      totalEscapes: Math.max(0, Math.round(prefs.totalEscapes)),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, userPath);
  }
}

export async function saveUserLevelRecord(
  user: User,
  mapId: MapId,
  record: { bestEscapeSec: number; bestSurvivalSec: number; cleared: boolean },
): Promise<void> {
  const recPath = `users/${user.uid}/records/${mapId}`;
  try {
    await setDoc(doc(db, 'users', user.uid, 'records', mapId), {
      ownerId: user.uid,
      mapId,
      bestEscapeSec: Math.max(0, Math.min(86400, Number(record.bestEscapeSec.toFixed(2)))),
      bestSurvivalSec: Math.max(0, Math.min(86400, Number(record.bestSurvivalSec.toFixed(2)))),
      cleared: Boolean(record.cleared),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, recPath);
  }
}

export interface RemoteMonsterMeta {
  id: string;
  name: string;
  archetype: CustomEnemy['archetype'];
  speedMultiplier: number;
  soundPitch: number;
  accentColor: string;
  enabled: boolean;
  isPreset: boolean;
  soundNames: string[];
}

export async function listRemoteMonsters(): Promise<RemoteMonsterMeta[]> {
  const path = 'monsters';
  try {
    const q = query(collection(db, path), limit(50));
    const snaps = await getDocs(q);
    const out: RemoteMonsterMeta[] = [];
    snaps.forEach((docSnap) => {
      const d = docSnap.data();
      out.push({
        id: docSnap.id,
        name: String(d.name || 'Entity').slice(0, 28),
        archetype: d.archetype === 'stalker' || d.archetype === 'flanker' ? d.archetype : 'chaser',
        speedMultiplier: typeof d.speedMultiplier === 'number' ? d.speedMultiplier : 1,
        soundPitch: typeof d.soundPitch === 'number' ? d.soundPitch : 1,
        accentColor: typeof d.accentColor === 'string' ? d.accentColor : '#d92632',
        enabled: Boolean(d.enabled),
        isPreset: Boolean(d.isPreset),
        soundNames: Array.isArray(d.soundNames) ? d.soundNames.slice(0, 10).map(String) : [],
      });
    });
    return out;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveRemoteMonsterMeta(user: User, enemy: CustomEnemy): Promise<void> {
  const safeId = enemy.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) || `m-${Date.now()}`;
  const path = `monsters/${safeId}`;
  const ref = doc(db, 'monsters', safeId);
  const soundNames = (enemy.soundClips ?? []).map((c) => c.name.slice(0, 48)).slice(0, 10);
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        name: enemy.name.trim().slice(0, 28) || 'Entity',
        archetype: enemy.archetype,
        speedMultiplier: Math.max(0.5, Math.min(1.8, enemy.speedMultiplier)),
        soundPitch: Math.max(0.5, Math.min(1.8, enemy.soundPitch)),
        accentColor: /^#[0-9a-fA-F]{6}$/.test(enemy.accentColor) ? enemy.accentColor : '#d92632',
        enabled: Boolean(enemy.enabled),
        isPreset: Boolean(enemy.isPreset),
        soundNames,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: safeId,
        name: enemy.name.trim().slice(0, 28) || 'Entity',
        archetype: enemy.archetype,
        speedMultiplier: Math.max(0.5, Math.min(1.8, enemy.speedMultiplier)),
        soundPitch: Math.max(0.5, Math.min(1.8, enemy.soundPitch)),
        accentColor: /^#[0-9a-fA-F]{6}$/.test(enemy.accentColor) ? enemy.accentColor : '#d92632',
        enabled: Boolean(enemy.enabled),
        isPreset: Boolean(enemy.isPreset),
        soundNames,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteRemoteMonsterMeta(monsterId: string): Promise<void> {
  const path = `monsters/${monsterId}`;
  try {
    await deleteDoc(doc(db, 'monsters', monsterId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
