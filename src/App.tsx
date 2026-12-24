import { useEffect, useRef, useState, useCallback } from 'react';
import {
  Play,
  Upload,
  Map as MapIcon,
  Users,
  Settings as SettingsIcon,
  UserPlus,
  Bell,
  Crosshair,
  Mic,
  EyeOff,
  Moon,
} from 'lucide-react';
import {
  DEFAULT_SETTINGS,
  DIFFICULTY_CONFIGS,
  type ActivePuzzlePrompt,
  type CustomEnemy,
  type DifficultyLevel,
  type FriendEntry,
  type FriendRequestEntry,
  type GameMode,
  type GameOverSnapshot,
  type GameScreenState,
  type GameSettings,
  type HudSnapshot,
  type LocalPlayerProfile,
  type MapId,
  type ModalId,
  type MultiplayerRoomState,
  type RoomInviteNotice,
  type VictorySnapshot,
} from './types/game';
import { MAP_ORDER, MAP_THEMES } from './game/maps';
import { FriendsHorrorEngine } from './game/engine';
import { shouldPauseDuringPuzzle } from './game/rules';
import {
  buildBackupPayload,
  buildPresetEnemies,
  deleteEnemyFromDb,
  deleteServerEntity,
  downloadBackupFile,
  fetchServerEntities,
  loadClearedLevels,
  loadDeletedEntityIds,
  loadEnemiesRawFromDb,
  loadSavedSettings,
  markEntityDeletedLocally,
  mergeEntityRosters,
  parseAndValidateBackupJson,
  replaceAllEnemiesInDb,
  saveClearedLevels,
  saveEnemyToDb,
  saveServerEntity,
  saveSettings,
  setBestEscapeTime,
  setBestSurvivalTime,
  unmarkEntityDeletedLocally,
} from './utils/enemyStorage';
import { loadPlayerProfile, savePlayerProfile } from './utils/playerProfile';
import { MultiplayerRoomClient } from './utils/multiplayerClient';
import { GameHud } from './components/GameHud';
import { EntityManagerModal } from './components/EntityManagerModal';
import { MapSelectModal } from './components/MapSelectModal';
import { MultiplayerModal } from './components/MultiplayerModal';
import { SettingsModal } from './components/SettingsModal';
import { PlayerAvatarSvg, PlayerProfileModal } from './components/PlayerProfileModal';
import { FriendsModal } from './components/FriendsModal';
import { PuzzleModal } from './components/PuzzleModal';
import { GameOverModal, PauseModal, VictoryModal } from './components/StatusModals';

const INITIAL_HUD: HudSnapshot = {
  survivedSeconds: 0,
  stamina: 1,
  isSprinting: false,
  isGrounded: true,
  dangerLevel: 0,
  nearestEnemyDistance: Infinity,
  nearestEnemyName: '',
  activeEnemyCount: 0,
  playerX: 0,
  playerZ: 0,
  playerYaw: 0,
  pointerLocked: false,
  threatBlipAngles: [],
  keyBlips: [],
  breakerBlips: [],
  puzzleBlips: [],
  tapeBlip: null,
  doorBlip: null,
  keysCollected: 0,
  keysRequired: 0,
  breakersFlipped: 0,
  breakersRequired: 0,
  puzzlesSolved: 0,
  puzzlesRequired: 0,
  nearbyPuzzle: null,
  tapeCollected: false,
  doorUnlocked: false,
  pickupToast: '',
  closeCalls: 0,
  nextWaveIn: 22,
  multiplayerCount: 1,
  fps: 60,
  shooterEnabled: false,
  activeWeaponId: 'pistol',
  activeWeaponName: 'M9 Tactical',
  magAmmo: 12,
  magSize: 12,
  reserveAmmo: 60,
  isReloading: false,
  reloadProgress: 0,
  isAiming: false,
  crosshairSpread: 10,
  hitMarkerKind: 'none',
  kills: 0,
  headshots: 0,
  ammoBlips: [],
  silencerDurability: 0,
  silencerAttached: false,
  silencerCompatible: true,
  silencerBlips: [],
  sniperScopeActive: false,
  flashlightOn: true,
  isBlackout: false,
  isDarkerMode: false,
  micEnabled: false,
  micActive: false,
  micLoudness: 0,
  blindHearingMode: false,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<FriendsHorrorEngine | null>(null);
  const mpClientRef = useRef<MultiplayerRoomClient | null>(null);

  const [screenState, setScreenState] = useState<GameScreenState>('title');
  const [activeModal, setActiveModal] = useState<ModalId>('none');
  const [selectedMap, setSelectedMap] = useState<MapId>('backrooms');
  const [selectedMode, setSelectedMode] = useState<GameMode>('escape');
  const [settings, setSettings] = useState<GameSettings>(() => loadSavedSettings(DEFAULT_SETTINGS));
  const [enemies, setEnemies] = useState<CustomEnemy[]>(() => buildPresetEnemies());
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [activePuzzle, setActivePuzzle] = useState<ActivePuzzlePrompt | null>(null);
  const [gameOverSnap, setGameOverSnap] = useState<GameOverSnapshot | null>(null);
  const [victorySnap, setVictorySnap] = useState<VictorySnapshot | null>(null);
  const [engineError, setEngineError] = useState<string | null>(null);

  // Name-only Player Profile & Appearance (zero Google Sign-In!)
  const [profile, setProfile] = useState<LocalPlayerProfile>(() => loadPlayerProfile());

  // Level progression state (persisted locally)
  const [clearedLevels, setClearedLevels] = useState<MapId[]>(() => loadClearedLevels().filter((id) => MAP_ORDER.includes(id)));
  const [escapeBestTimes, setEscapeBestTimes] = useState<Record<string, number>>({});

  // Multiplayer & Friends state
  const [mpConnected, setMpConnected] = useState(false);
  const [mpRoom, setMpRoom] = useState<MultiplayerRoomState | null>(null);
  const [mpLocalId, setMpLocalId] = useState<string | null>(null);
  const [mpError, setMpError] = useState<string | null>(null);
  const [friends, setFriends] = useState<FriendEntry[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<FriendRequestEntry[]>([]);
  const [outgoingRequests, setOutgoingRequests] = useState<FriendRequestEntry[]>([]);
  const [onlinePlayers, setOnlinePlayers] = useState<FriendEntry[]>([]);
  const [inviteNotice, setInviteNotice] = useState<RoomInviteNotice | null>(null);

  // Refs for engine callbacks
  const modeRef = useRef(selectedMode);
  const mapRef = useRef(selectedMap);
  const enemiesRef = useRef(enemies);
  const screenRef = useRef(screenState);
  const modalRef = useRef(activeModal);
  const hudRef = useRef(hud);
  const activePuzzleRef = useRef(activePuzzle);
  const profileRef = useRef(profile);
  const clearedRef = useRef(clearedLevels);

  modeRef.current = selectedMode;
  mapRef.current = selectedMap;
  enemiesRef.current = enemies;
  screenRef.current = screenState;
  modalRef.current = activeModal;
  hudRef.current = hud;
  activePuzzleRef.current = activePuzzle;
  profileRef.current = profile;
  clearedRef.current = clearedLevels;

  // Load persisted custom enemies from BOTH IndexedDB and permanent server file (.data/entities.json)
  // so player cards are ALWAYS saved across game updates and synced across players.
  useEffect(() => {
    let active = true;
    (async () => {
      const [localRaw, serverList] = await Promise.all([
        loadEnemiesRawFromDb(),
        fetchServerEntities(),
      ]);
      if (!active) return;

      const deletedIds = loadDeletedEntityIds();
      const seededLocal =
        localRaw.length > 0
          ? localRaw
          : buildPresetEnemies().filter((p) => !deletedIds.has(p.id));
      const { merged, toPushToServer } = mergeEntityRosters(seededLocal, serverList, deletedIds);

      // Push any local-only custom cards (e.g. from before server storage existed) to .data/entities.json
      if (toPushToServer.length > 0) {
        for (const item of toPushToServer) {
          void saveServerEntity(item);
        }
      }

      const finalList =
        merged.length > 0
          ? merged
          : buildPresetEnemies().filter((p) => !deletedIds.has(p.id));

      setEnemies(finalList);
      engineRef.current?.updateRoster(finalList);
      await replaceAllEnemiesInDb(finalList);
    })().catch(() => {
      // Preset enemies already loaded
    });
    return () => {
      active = false;
    };
  }, []);

  // Connect live WebSocket relay on mount for Friends presence & room invites
  const ensureMpClient = useCallback(() => {
    if (mpClientRef.current) return mpClientRef.current;
    const client = new MultiplayerRoomClient({
      onStatusChange: (connected) => setMpConnected(connected),
      onRoomUpdate: (room, localId) => {
        setMpRoom(room);
        setMpLocalId(localId);
        if (room) {
          engineRef.current?.syncRemotePlayers(room.players, localId);
        } else {
          engineRef.current?.syncRemotePlayers([], null);
        }
      },
      onGameStarted: (room) => {
        setMpRoom(room);
        setSelectedMap(room.mapId);
        setSelectedMode('multiplayer');
        setActiveModal('none');
        setSettings((prev) => {
          const next = { ...prev, difficulty: room.difficulty };
          saveSettings(next);
          engineRef.current?.updateSettings(next);
          return next;
        });
        setActivePuzzle(null);
        engineRef.current?.setPuzzleModalActive(null);
        setGameOverSnap(null);
        setVictorySnap(null);
        engineRef.current?.startRun('multiplayer', room.mapId);
        setScreenState('playing');
      },
      onFriendsUpdate: (state) => {
        setFriends(state.friends);
        setIncomingRequests(state.incomingRequests);
        setOutgoingRequests(state.outgoingRequests);
        setOnlinePlayers(state.onlinePlayers);
      },
      onRoomInvite: (invite) => {
        setInviteNotice(invite);
      },
      onEntitiesUpdate: (serverEntities) => {
        const deletedIds = loadDeletedEntityIds();
        setEnemies((prev) => {
          // Keep any local presets or unsynced custom cards merged with authoritative server list
          const localPresets = prev.filter((e) => e.isPreset && !deletedIds.has(e.id));
          const { merged } = mergeEntityRosters(localPresets, serverEntities, deletedIds);
          const next =
            merged.length > 0
              ? merged
              : buildPresetEnemies().filter((p) => !deletedIds.has(p.id));
          engineRef.current?.updateRoster(next);
          void replaceAllEnemiesInDb(next);
          return next;
        });
      },
      onError: (msg) => setMpError(msg),
    });
    mpClientRef.current = client;
    client.connect(profileRef.current);
    return client;
  }, []);

  useEffect(() => {
    ensureMpClient();
    return () => {
      mpClientRef.current?.dispose();
      mpClientRef.current = null;
    };
  }, [ensureMpClient]);

  // Initialize Three.js engine once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let engine: FriendsHorrorEngine;
    try {
      engine = new FriendsHorrorEngine(
        container,
        settings,
        selectedMap,
        enemiesRef.current,
        {
          onHudUpdate: (nextHud) => setHud(nextHud),
          onGameOver: (snap) => {
            setActivePuzzle(null);
            setGameOverSnap(snap);
            setScreenState('gameover');
          },
          onVictory: (snap) => {
            setVictorySnap(snap);
            setScreenState('victory');
            const nextCleared = Array.from(new Set<MapId>([...clearedRef.current, snap.mapId]));
            setClearedLevels(nextCleared);
            saveClearedLevels(nextCleared);
            setEscapeBestTimes((prev) => ({
              ...prev,
              [snap.mapId]: snap.bestEscapeSeconds,
            }));
          },
          onPointerLockChange: (locked) => {
            setHud((prev) => (prev.pointerLocked === locked ? prev : { ...prev, pointerLocked: locked }));
          },
          onLocalMoveBroadcast: (x, y, z, yaw, alive) => {
            mpClientRef.current?.sendMove(x, y, z, yaw, alive);
          },
          onLocalCaughtBroadcast: (killerName) => {
            mpClientRef.current?.sendCaught(killerName);
          },
        },
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'WebGL failed to initialize.';
      console.error('Failed to initialize 3D engine:', err);
      setEngineError(msg);
      return;
    }
    engineRef.current = engine;

    const params = new URLSearchParams(window.location.search);
    const paramMap = params.get('map') as MapId | null;
    const paramDiff = params.get('difficulty') as DifficultyLevel | null;
    const validDiffs: DifficultyLevel[] = ['easy', 'normal', 'hard', 'nightmare', 'blackout'];
    let targetMap = mapRef.current;
    let nextSettings = settings;
    let settingsChanged = false;

    if (paramMap && MAP_ORDER.includes(paramMap)) {
      targetMap = paramMap;
      setSelectedMap(paramMap);
      engine.setMap(paramMap);
    }
    if (paramDiff && validDiffs.includes(paramDiff)) {
      nextSettings = { ...nextSettings, difficulty: paramDiff };
      settingsChanged = true;
    }
    if (params.get('shooter') === '1') {
      nextSettings = { ...nextSettings, shooterEnabled: true };
      settingsChanged = true;
    }
    if (params.get('darker') === '1') {
      nextSettings = { ...nextSettings, darkerAtmosphere: true };
      settingsChanged = true;
    }
    if (params.get('mic') === '1') {
      nextSettings = { ...nextSettings, micDetectionEnabled: true };
      settingsChanged = true;
    }
    if (settingsChanged) {
      setSettings(nextSettings);
      engine.updateSettings(nextSettings);
    }
    if (params.get('autostart') === '1') {
      engine.startRun(modeRef.current, targetMap);
      setScreenState('playing');
    } else {
      document.body.dataset.state = 'title';
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync Pause/Escape & E-to-open-puzzle terminal keys
  useEffect(() => {
    const syncPauseKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyE') {
        if (
          screenRef.current === 'playing' &&
          modalRef.current === 'none' &&
          !activePuzzleRef.current &&
          hudRef.current.nearbyPuzzle
        ) {
          const tag = (e.target as HTMLElement | null)?.tagName;
          if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
            e.preventDefault();
            const np = hudRef.current.nearbyPuzzle;
            setActivePuzzle(np);
            engineRef.current?.setPuzzleModalActive(np.id);
          }
        }
        return;
      }
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (activePuzzleRef.current) {
          if (e.code === 'Escape') {
            setActivePuzzle(null);
            engineRef.current?.setPuzzleModalActive(null);
          }
          return;
        }
        if (modalRef.current !== 'none') {
          if (e.code === 'Escape') setActiveModal('none');
          return;
        }
        const ds = document.body.dataset.state as GameScreenState;
        if (ds === 'playing' || ds === 'paused') {
          setScreenState(ds);
        }
      }
      if (
        screenRef.current === 'title' &&
        modalRef.current === 'none' &&
        (e.code === 'Enter' || e.code === 'Space')
      ) {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT' && tag !== 'BUTTON') {
          e.preventDefault();
          startSinglePlayer(modeRef.current);
        }
      }
    };
    window.addEventListener('keydown', syncPauseKey);
    return () => window.removeEventListener('keydown', syncPauseKey);
  });

  const handleSaveProfile = useCallback(
    (next: LocalPlayerProfile) => {
      const saved = savePlayerProfile(next);
      setProfile(saved);
      profileRef.current = saved;
      ensureMpClient().sendHello(saved);
    },
    [ensureMpClient],
  );

  const startSinglePlayer = useCallback((mode: GameMode, overrideMapId?: MapId) => {
    const targetMap = overrideMapId ?? mapRef.current;
    if (overrideMapId) setSelectedMap(overrideMapId);
    setActiveModal('none');
    setActivePuzzle(null);
    engineRef.current?.setPuzzleModalActive(null);
    setGameOverSnap(null);
    setVictorySnap(null);
    setSelectedMode(mode);
    (document.activeElement as HTMLElement | null)?.blur?.();
    engineRef.current?.updateRoster(enemiesRef.current);
    engineRef.current?.startRun(mode, targetMap);
    setScreenState('playing');
  }, []);

  const handleSettingsChange = useCallback((next: GameSettings) => {
    setSettings(next);
    saveSettings(next);
    engineRef.current?.updateSettings(next);
  }, []);

  const handleMapSelect = useCallback((mapId: MapId) => {
    setSelectedMap(mapId);
    engineRef.current?.setMap(mapId);
  }, []);

  const handleDifficultySelect = useCallback(
    (diff: DifficultyLevel) => {
      handleSettingsChange({ ...settings, difficulty: diff });
    },
    [handleSettingsChange, settings],
  );

  // Open to ALL players — permanently saved to IndexedDB AND server .data/entities.json!
  const handleSaveEnemy = useCallback(async (enemy: CustomEnemy) => {
    unmarkEntityDeletedLocally(enemy.id);
    await saveEnemyToDb(enemy);
    setEnemies((prev) => {
      const idx = prev.findIndex((e) => e.id === enemy.id);
      const next = idx >= 0 ? prev.map((e, i) => (i === idx ? enemy : e)) : [...prev, enemy];
      engineRef.current?.updateRoster(next);
      return next;
    });
    void saveServerEntity(enemy);
  }, []);

  const handleDeleteEnemy = useCallback(async (id: string) => {
    markEntityDeletedLocally(id);
    await deleteEnemyFromDb(id);
    setEnemies((prev) => {
      const next = prev.filter((e) => e.id !== id);
      engineRef.current?.updateRoster(next);
      return next;
    });
    void deleteServerEntity(id);
  }, []);

  const handleToggleEnemy = useCallback(async (enemy: CustomEnemy) => {
    const updated = { ...enemy, enabled: !enemy.enabled, updatedAt: Date.now() };
    await saveEnemyToDb(updated);
    setEnemies((prev) => {
      const next = prev.map((e) => (e.id === updated.id ? updated : e));
      engineRef.current?.updateRoster(next);
      return next;
    });
    void saveServerEntity(updated);
  }, []);

  const handleExportBackup = useCallback((): string => {
    const payload = buildBackupPayload(
      enemiesRef.current,
      settings as unknown as Record<string, unknown>,
      clearedRef.current,
    );
    return downloadBackupFile(payload);
  }, [settings]);

  const handleImportBackup = useCallback(async (file: File): Promise<string> => {
    const rawText = await file.text();
    const parsed = parseAndValidateBackupJson(rawText);

    // Unmark any imported entities from local deleted tombstones
    for (const enemy of parsed.enemies) {
      unmarkEntityDeletedLocally(enemy.id);
    }

    // Merge with current roster, letting imported cards override same-ID entries
    const byId = new Map<string, CustomEnemy>();
    for (const cur of enemiesRef.current) {
      byId.set(cur.id, cur);
    }
    for (const imp of parsed.enemies) {
      byId.set(imp.id, { ...imp, updatedAt: Math.max(imp.updatedAt || 0, Date.now()) });
    }
    const nextList = Array.from(byId.values()).sort((a, b) => a.createdAt - b.createdAt);

    await replaceAllEnemiesInDb(nextList);
    setEnemies(nextList);
    engineRef.current?.updateRoster(nextList);

    // Persist every imported monster (including sound clips) permanently to server .data/entities.json
    for (const imp of parsed.enemies) {
      void saveServerEntity(imp);
    }

    if (parsed.settings) {
      const mergedSettings: GameSettings = { ...settings, ...(parsed.settings as Partial<GameSettings>) };
      setSettings(mergedSettings);
      saveSettings(mergedSettings);
      engineRef.current?.updateSettings(mergedSettings);
    }

    if (parsed.clearedLevels) {
      const validSet = new Set<string>(MAP_ORDER);
      const mergedCleared = Array.from(
        new Set<MapId>([
          ...clearedRef.current,
          ...parsed.clearedLevels.filter((id) => validSet.has(id)),
        ]),
      );
      setClearedLevels(mergedCleared);
      saveClearedLevels(mergedCleared);
    }

    for (const [mapKey, sec] of Object.entries(parsed.bestSurvival)) {
      setBestSurvivalTime(mapKey, sec);
    }
    if (Object.keys(parsed.bestEscape).length > 0) {
      for (const [mapKey, sec] of Object.entries(parsed.bestEscape)) {
        setBestEscapeTime(mapKey, sec);
      }
      setEscapeBestTimes((prev) => ({ ...prev, ...parsed.bestEscape }));
    }

    const monsterLabel = parsed.enemies.length === 1 ? 'monster' : 'monsters';
    const clipLabel = parsed.totalClips === 1 ? 'sound clip' : 'sound clips';
    return `Restored ${parsed.enemies.length} ${monsterLabel} (${parsed.totalClips} ${clipLabel}) and saved permanently.`;
  }, [settings]);

  const openNearbyPuzzle = useCallback(() => {
    const np = hudRef.current.nearbyPuzzle;
    if (!np) return;
    setActivePuzzle(np);
    engineRef.current?.setPuzzleModalActive(np.id);
  }, []);

  const handlePauseToggle = useCallback((paused: boolean) => {
    engineRef.current?.setPaused(paused);
    setScreenState(paused ? 'paused' : 'playing');
  }, []);

  const handleReturnToTitle = useCallback(() => {
    setActiveModal('none');
    setActivePuzzle(null);
    engineRef.current?.setPuzzleModalActive(null);
    setGameOverSnap(null);
    setVictorySnap(null);
    engineRef.current?.returnToTitle();
    setScreenState('title');
  }, []);

  const handleJoinRoomCode = useCallback(
    (code: string) => {
      setMpError(null);
      ensureMpClient().joinRoom(code, profileRef.current.name, profileRef.current);
      setInviteNotice(null);
      setActiveModal('multiplayer');
    },
    [ensureMpClient],
  );

  const enabledCustomCount = enemies.filter((e) => e.enabled).length;
  const activeMapMeta = MAP_THEMES[selectedMap] ?? MAP_THEMES.backrooms;
  const diffMeta = DIFFICULTY_CONFIGS[settings.difficulty] ?? DIFFICULTY_CONFIGS.normal;
  const onlineFriendsCount = friends.filter((f) => f.online).length;
  const pendingReqCount = incomingRequests.length;

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#090a0c]">
      {/* Dedicated isolated WebGL canvas mount */}
      <div ref={mountRef} className="fixed inset-0 w-full h-full z-0" />

      {engineError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#090a0c]/95 p-6">
          <div className="max-w-md border border-[#d92632]/45 bg-[#121012] p-6 flex flex-col gap-3 text-[#e8e6e1]">
            <h1 className="font-display text-3xl font-bold text-[#f0323f]">3D Engine Error</h1>
            <p className="text-xs text-[#b5b0b2] break-words">{engineError}</p>
            <div className="mt-2 flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="flex-1 py-2 px-4 bg-[#d92632] text-white text-sm font-semibold cursor-pointer"
              >
                Reload Game
              </button>
              <button
                type="button"
                onClick={() => {
                  try {
                    localStorage.removeItem('friends_exe_settings');
                  } catch {
                    // ignore
                  }
                  window.location.reload();
                }}
                className="py-2 px-4 border border-[#e8e6e1]/25 text-[#e8e6e1] text-sm font-medium cursor-pointer"
              >
                Reset Settings
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Live Room Invite Toast */}
      {inviteNotice && (
        <div className="fixed top-20 right-6 z-50 w-72 bg-[#11151d] border border-[#d92632]/70 p-3.5 shadow-2xl flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs text-[#ffe184] font-semibold">
            <span className="flex items-center gap-1.5">
              <Bell className="w-3.5 h-3.5" /> Room Invite
            </span>
            <button
              type="button"
              onClick={() => setInviteNotice(null)}
              className="text-[#9096a0] hover:text-white cursor-pointer"
            >
              Dismiss
            </button>
          </div>
          <p className="text-xs text-[#e8e6e1]">
            <span className="font-semibold">{inviteNotice.fromName}</span> invited you to{' '}
            <span className="text-[#ff9aa0]">{MAP_THEMES[inviteNotice.mapId]?.shortName || inviteNotice.mapId}</span> ({inviteNotice.roomCode}).
          </p>
          <button
            type="button"
            onClick={() => handleJoinRoomCode(inviteNotice.roomCode)}
            className="py-1.5 px-3 bg-[#d92632] hover:bg-[#f0323f] text-white text-xs font-semibold cursor-pointer"
          >
            Join Room
          </button>
        </div>
      )}

      {/* TITLE SCREEN OVERLAY */}
      {screenState === 'title' && (
        <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between">
          <div
            className="fixed inset-0 pointer-events-none"
            style={{
              background:
                'linear-gradient(90deg, rgba(6,7,9,0.92) 0%, rgba(6,7,9,0.68) 38%, rgba(6,7,9,0.18) 72%, rgba(6,7,9,0.42) 100%)',
            }}
          />
          <div className="fixed inset-0 vhs-scanlines opacity-24 pointer-events-none" />

          {/* Top-Right Name & Appearance Bar + Friends Button (NO Google Sign-In!) */}
          <div className="fixed top-5 right-6 z-20 flex items-center gap-2 pointer-events-auto">
            <button
              type="button"
              data-testid="friends-btn"
              onClick={() => {
                setMpError(null);
                ensureMpClient();
                setActiveModal('friends');
              }}
              className="relative flex items-center gap-2 px-3 py-2 bg-[#12161c]/90 border border-[#e8e6e1]/22 hover:border-[#e8e6e1]/55 text-xs font-medium text-[#e8e6e1] cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5 text-[#5dff9f]" />
              <span>Friends</span>
              {(pendingReqCount > 0 || onlineFriendsCount > 0) && (
                <span
                  className={`px-1.5 py-0.5 text-[10px] font-mono leading-none ${
                    pendingReqCount > 0
                      ? 'bg-[#d92632] text-white'
                      : 'bg-[#1f2936] text-[#7dffb3]'
                  }`}
                >
                  {pendingReqCount > 0 ? pendingReqCount : onlineFriendsCount}
                </span>
              )}
            </button>

            <button
              type="button"
              data-testid="profile-btn"
              onClick={() => setActiveModal('profile')}
              className="flex items-center gap-2.5 px-3 py-1.5 bg-[#101318]/92 border border-[#e8e6e1]/22 hover:border-[#d92632] transition-colors cursor-pointer"
            >
              <div className="w-7 h-7 bg-[#0a0c10] border border-[#e8e6e1]/15 flex items-center justify-center overflow-hidden">
                <PlayerAvatarSvg
                  suitColor={profile.appearance.suitColor}
                  visorColor={profile.appearance.visorColor}
                  style={profile.appearance.style}
                  accessory={profile.appearance.accessory}
                  size={26}
                />
              </div>
              <div className="flex flex-col items-start leading-tight">
                <span className="text-xs font-semibold text-[#e8e6e1] max-w-[130px] truncate">
                  {profile.name}
                </span>
                <span className="text-[10px] font-mono text-[#9096a0]">
                  {profile.friendCode} · {clearedLevels.length}/{MAP_ORDER.length}
                </span>
              </div>
            </button>
          </div>

          {/* Main Asymmetric Left Lockup */}
          <main className="relative z-10 flex-1 flex flex-col justify-center px-8 sm:px-14 max-w-2xl pointer-events-auto">
            <svg
              viewBox="0 0 380 86"
              className="w-72 sm:w-[360px] h-auto mb-3"
              aria-label="FRIENDS.EXE"
              role="img"
            >
              <g>
                <text
                  x="3"
                  y="64"
                  fill="#d92632"
                  opacity="0.45"
                  fontFamily="Oswald, Arial Narrow, sans-serif"
                  fontWeight="700"
                  fontSize="66"
                  letterSpacing="3"
                >
                  FRIENDS.EXE
                </text>
                <text
                  x="0"
                  y="62"
                  fill="#e8e6e1"
                  fontFamily="Oswald, Arial Narrow, sans-serif"
                  fontWeight="700"
                  fontSize="66"
                  letterSpacing="3"
                >
                  FRIENDS.EXE
                </text>
                <rect x="0" y="72" width="142" height="3" fill="#d92632" />
                <rect x="150" y="72" width="44" height="3" fill="#e8e6e1" opacity="0.35" />
              </g>
            </svg>

            <p className="text-sm text-[#b8bcc4] max-w-md leading-relaxed mb-7">
              Collect the keys, flip the breakers, solve 4 terminal puzzles, and outrun or shoot custom monsters across 5 curated horror rooms: Backrooms 0, Hospital Ward, School, Grand Library, and Cloud Atrium.
            </p>

            {/* Compact Game Mode Selector + Prominent Shooter Mode Toggle */}
            <div className="flex flex-wrap items-center gap-2 mb-5">
              <div className="flex items-center gap-1 p-1 bg-[#11141a]/88 border border-[#e8e6e1]/16 w-fit">
                {(
                  [
                    { id: 'escape', label: 'Escape' },
                    { id: 'survival', label: 'Survival' },
                    { id: 'endless', label: 'Endless Chase' },
                    { id: 'custom', label: 'Custom Hunt' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSelectedMode(m.id)}
                    className={`px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      selectedMode === m.id
                        ? 'bg-[#e8e6e1] text-[#0b0d10]'
                        : 'text-[#aeb4be] hover:text-[#e8e6e1]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                data-testid="shooter-toggle"
                onClick={() =>
                  handleSettingsChange({ ...settings, shooterEnabled: !settings.shooterEnabled })
                }
                className={`flex items-center gap-1.5 px-3 py-2 border text-xs font-semibold tracking-wide transition-colors cursor-pointer whitespace-nowrap ${
                  settings.shooterEnabled
                    ? 'bg-[#2a120a]/95 border-[#ff7043] text-[#ffbe99] shadow-[0_0_16px_rgba(255,112,67,0.28)]'
                    : 'bg-[#11141a]/88 border-[#e8e6e1]/16 text-[#aeb4be] hover:border-[#e8e6e1]/45 hover:text-[#e8e6e1]'
                }`}
              >
                <Crosshair className="w-3.5 h-3.5" />
                <span>Shooter: {settings.shooterEnabled ? 'ON' : 'OFF'}</span>
              </button>
            </div>

            {/* Direct Inline Difficulty Selector + Optional Darker / Hearing / Mic Toggles */}
            <div className="flex flex-col items-start gap-2 mb-5">
              <div
                data-testid="title-difficulty-selector"
                className="flex items-center gap-1 p-1 bg-[#11141a]/88 border border-[#e8e6e1]/16 w-fit"
              >
                {(['easy', 'normal', 'hard', 'nightmare', 'blackout'] as const).map((diffId) => {
                  const active = settings.difficulty === diffId;
                  const activeCls =
                    diffId === 'blackout'
                      ? 'bg-[#2a210c] text-[#ffe082] border border-[#d4a348]/70'
                      : diffId === 'nightmare'
                        ? 'bg-[#361114] text-[#ff9aa0] border border-[#d92632]/70'
                        : diffId === 'hard'
                          ? 'bg-[#2e1808] text-[#fdba74] border border-[#f97316]/70'
                          : 'bg-[#e8e6e1] text-[#0b0d10] border border-transparent';
                  return (
                    <button
                      key={diffId}
                      type="button"
                      data-testid={`title-diff-${diffId}`}
                      onClick={() => handleDifficultySelect(diffId)}
                      className={`px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? activeCls
                          : 'border border-transparent text-[#aeb4be] hover:text-[#e8e6e1]'
                      }`}
                    >
                      {DIFFICULTY_CONFIGS[diffId].label}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(settings.difficulty === 'easy' ||
                  settings.difficulty === 'normal' ||
                  settings.difficulty === 'hard') && (
                  <button
                    type="button"
                    data-testid="title-darker-toggle"
                    onClick={() =>
                      handleSettingsChange({ ...settings, darkerAtmosphere: !settings.darkerAtmosphere })
                    }
                    title="Optional darker lighting & stronger flashlight on Easy, Normal, and Hard"
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      settings.darkerAtmosphere
                        ? 'bg-[#241f0c]/92 border-[#f5c542]/70 text-[#ffe082]'
                        : 'bg-[#11141a]/88 border-[#e8e6e1]/16 text-[#aeb4be] hover:text-[#e8e6e1]'
                    }`}
                  >
                    <Moon className="w-3.5 h-3.5" />
                    <span>Dark: {settings.darkerAtmosphere ? 'ON' : 'OFF'}</span>
                  </button>
                )}

                <button
                  type="button"
                  data-testid="title-mic-toggle"
                  onClick={() =>
                    handleSettingsChange({ ...settings, micDetectionEnabled: !settings.micDetectionEnabled })
                  }
                  title="Monsters hear your real voice through the microphone"
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    settings.micDetectionEnabled
                      ? 'bg-[#10291c]/92 border-[#26d975]/70 text-[#7dffb3]'
                      : 'bg-[#11141a]/88 border-[#e8e6e1]/16 text-[#aeb4be] hover:text-[#e8e6e1]'
                  }`}
                >
                  <Mic className="w-3.5 h-3.5" />
                  <span>Mic: {settings.micDetectionEnabled ? 'ON' : 'OFF'}</span>
                </button>

                <button
                  type="button"
                  data-testid="title-blind-toggle"
                  onClick={() =>
                    handleSettingsChange({ ...settings, blindHearingMode: !settings.blindHearingMode })
                  }
                  title="Monsters cannot see you — they only hunt by hearing running or voice"
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    settings.blindHearingMode
                      ? 'bg-[#0f242c]/92 border-[#38e8ff]/65 text-[#86f2ff]'
                      : 'bg-[#11141a]/88 border-[#e8e6e1]/16 text-[#aeb4be] hover:text-[#e8e6e1]'
                  }`}
                >
                  <EyeOff className="w-3.5 h-3.5" />
                  <span>Hear Only: {settings.blindHearingMode ? 'ON' : 'OFF'}</span>
                </button>
              </div>
            </div>

            {/* Primary Play CTA */}
            <div className="flex flex-col gap-3 w-full max-w-xs">
              <button
                type="button"
                data-start="true"
                onClick={() => startSinglePlayer(selectedMode)}
                className="flex items-center justify-center gap-2.5 py-3.5 px-6 bg-[#d92632] hover:bg-[#f0323f] text-white font-display text-xl font-semibold tracking-wider transition-colors cursor-pointer"
              >
                <Play className="w-5 h-5 fill-current" />
                <span>PLAY</span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setActiveModal('entities')}
                  className="flex items-center gap-2 py-2.5 px-3 bg-[#12161c]/88 border border-[#e8e6e1]/16 hover:border-[#e8e6e1]/45 text-xs font-medium text-[#e8e6e1] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5 text-[#d92632]" />
                  <span>Entities ({enemies.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveModal('maps')}
                  className="flex items-center gap-2 py-2.5 px-3 bg-[#12161c]/88 border border-[#e8e6e1]/16 hover:border-[#e8e6e1]/45 text-xs font-medium text-[#e8e6e1] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <MapIcon className="w-3.5 h-3.5 text-[#9096a0]" />
                  <span>Maps ({MAP_ORDER.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMpError(null);
                    ensureMpClient();
                    setActiveModal('multiplayer');
                  }}
                  className="flex items-center gap-2 py-2.5 px-3 bg-[#12161c]/88 border border-[#e8e6e1]/16 hover:border-[#e8e6e1]/45 text-xs font-medium text-[#e8e6e1] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Users className="w-3.5 h-3.5 text-[#9096a0]" />
                  <span>Multiplayer</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveModal('settings')}
                  className="flex items-center gap-2 py-2.5 px-3 bg-[#12161c]/88 border border-[#e8e6e1]/16 hover:border-[#e8e6e1]/45 text-xs font-medium text-[#e8e6e1] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <SettingsIcon className="w-3.5 h-3.5 text-[#9096a0]" />
                  <span>Settings</span>
                </button>
              </div>

              <div className="flex items-center gap-2 text-xs text-[#9096a0] pt-1 flex-wrap">
                <span>{activeMapMeta.name}</span>
                <span aria-hidden="true">·</span>
                <span>{diffMeta.label}</span>
                <span aria-hidden="true">·</span>
                <span className="uppercase font-mono text-[11px]">{settings.graphicsQuality}</span>
                {selectedMode === 'custom' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{enabledCustomCount} selected</span>
                  </>
                )}
              </div>
            </div>
          </main>

          {/* Clean single-line bottom control hint + creator credit */}
          <footer className="relative z-10 px-8 sm:px-14 pb-5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#9096a0]/90 tracking-wide">
            <div>
              <span>WASD Move</span>
              <span className="mx-2" aria-hidden="true"> · </span>
              <span>Shift Run</span>
              <span className="mx-2" aria-hidden="true"> · </span>
              <span>Hold Space Jump</span>
              <span className="mx-2" aria-hidden="true"> · </span>
              <span>Mouse Look</span>
              <span className="mx-2" aria-hidden="true"> · </span>
              <span>Esc Pause</span>
            </div>
            <div data-testid="creator-credit" className="text-[#e8e6e1]/80 font-medium tracking-wider">
              Game made by <span className="text-[#ff9aa0] font-semibold">Sami</span> and{' '}
              <span className="text-[#ff9aa0] font-semibold">Malek</span>
            </div>
          </footer>
        </div>
      )}

      {/* ACTIVE GAMEPLAY HUD */}
      {screenState === 'playing' && (
        <GameHud
          hud={hud}
          mapId={selectedMap}
          mode={selectedMode}
          muted={settings.muted}
          showFps={settings.showFps}
          glitchIntensity={settings.glitchIntensity}
          onToggleMute={() => handleSettingsChange({ ...settings, muted: !settings.muted })}
          onPause={() => handlePauseToggle(true)}
          onRestart={() => startSinglePlayer(selectedMode)}
          onLockPointer={() => engineRef.current?.requestPointerLock()}
          onOpenPuzzle={openNearbyPuzzle}
          onSelectWeapon={(id) => engineRef.current?.selectWeapon(id)}
          onToggleSilencer={() => engineRef.current?.toggleSilencer()}
        />
      )}

      {/* IN-MAP PUZZLE TERMINAL */}
      {screenState === 'playing' && activePuzzle && (
        <PuzzleModal
          puzzleId={activePuzzle.id}
          kind={activePuzzle.kind}
          levelNumber={MAP_THEMES[selectedMap].levelNumber}
          pausesGame={shouldPauseDuringPuzzle(settings.difficulty)}
          onSolve={(id) => {
            engineRef.current?.completePuzzle(id);
            setActivePuzzle(null);
          }}
          onTick={(pitch) => engineRef.current?.playPuzzleTick(pitch)}
          onClose={() => {
            engineRef.current?.setPuzzleModalActive(null);
            setActivePuzzle(null);
          }}
        />
      )}

      {/* PAUSE MODAL */}
      {screenState === 'paused' && activeModal === 'none' && (
        <PauseModal
          onResume={() => handlePauseToggle(false)}
          onRestart={() => startSinglePlayer(selectedMode)}
          onOpenEntities={() => setActiveModal('entities')}
          onReturnToTitle={handleReturnToTitle}
        />
      )}

      {/* GAME OVER MODAL */}
      {screenState === 'gameover' && gameOverSnap && (
        <GameOverModal
          snapshot={gameOverSnap}
          onRetry={() => startSinglePlayer(selectedMode)}
          onReturnToTitle={handleReturnToTitle}
        />
      )}

      {/* VICTORY / ESCAPED MODAL */}
      {screenState === 'victory' && victorySnap && (
        <VictoryModal
          snapshot={victorySnap}
          onNextLevel={(nextMapId) => startSinglePlayer('escape', nextMapId)}
          onReplay={() => startSinglePlayer(selectedMode, victorySnap.mapId)}
          onReturnToTitle={handleReturnToTitle}
        />
      )}

      {/* SUB-MENUS */}
      {activeModal === 'entities' && (
        <EntityManagerModal
          enemies={enemies}
          onSaveEnemy={handleSaveEnemy}
          onDeleteEnemy={handleDeleteEnemy}
          onToggleEnemy={handleToggleEnemy}
          onExportBackup={handleExportBackup}
          onImportBackup={handleImportBackup}
          onClose={() => setActiveModal('none')}
        />
      )}

      {activeModal === 'maps' && (
        <MapSelectModal
          selectedMap={selectedMap}
          selectedDifficulty={settings.difficulty}
          clearedLevels={clearedLevels}
          escapeBestTimes={escapeBestTimes}
          onSelectMap={handleMapSelect}
          onSelectDifficulty={handleDifficultySelect}
          onClose={() => setActiveModal('none')}
        />
      )}

      {activeModal === 'profile' && (
        <PlayerProfileModal
          profile={profile}
          onSaveProfile={handleSaveProfile}
          onClose={() => setActiveModal('none')}
        />
      )}

      {activeModal === 'friends' && (
        <FriendsModal
          profile={profile}
          connected={mpConnected}
          room={mpRoom}
          friends={friends}
          incomingRequests={incomingRequests}
          outgoingRequests={outgoingRequests}
          onlinePlayers={onlinePlayers}
          error={mpError}
          onAddFriend={(query) => {
            setMpError(null);
            ensureMpClient().sendFriendRequest(query);
          }}
          onRespondRequest={(reqId, accept) => {
            ensureMpClient().respondFriendRequest(reqId, accept);
          }}
          onRemoveFriend={(pid) => {
            ensureMpClient().removeFriend(pid);
          }}
          onInviteFriend={(pid) => {
            ensureMpClient().inviteFriend(pid);
          }}
          onJoinFriendRoom={handleJoinRoomCode}
          onClose={() => setActiveModal('none')}
        />
      )}

      {activeModal === 'multiplayer' && (
        <MultiplayerModal
          profile={profile}
          connected={mpConnected}
          room={mpRoom}
          localId={mpLocalId}
          selectedMap={selectedMap}
          selectedDifficulty={settings.difficulty}
          error={mpError}
          onCreateRoom={(name) => {
            setMpError(null);
            const updated = savePlayerProfile({ ...profileRef.current, name });
            setProfile(updated);
            profileRef.current = updated;
            ensureMpClient().createRoom(
              updated.name,
              selectedMap,
              settings.difficulty,
              enemies.map((e) => ({
                id: e.id,
                name: e.name,
                archetype: e.archetype,
                accentColor: e.accentColor,
              })),
              updated,
            );
          }}
          onJoinRoom={(code, name) => {
            setMpError(null);
            const updated = savePlayerProfile({ ...profileRef.current, name });
            setProfile(updated);
            profileRef.current = updated;
            ensureMpClient().joinRoom(code, updated.name, updated);
          }}
          onLeaveRoom={() => {
            mpClientRef.current?.leaveRoom();
            setMpError(null);
          }}
          onUpdateRoom={(mapId, difficulty) => {
            ensureMpClient().updateRoom(mapId, difficulty);
          }}
          onStartMatch={() => {
            ensureMpClient().startGame();
          }}
          onOpenFriends={() => setActiveModal('friends')}
          onClose={() => setActiveModal('none')}
        />
      )}

      {activeModal === 'settings' && (
        <SettingsModal
          settings={settings}
          onChange={handleSettingsChange}
          onExportBackup={handleExportBackup}
          onImportBackup={handleImportBackup}
          onClose={() => setActiveModal('none')}
        />
      )}
    </div>
  );
}
