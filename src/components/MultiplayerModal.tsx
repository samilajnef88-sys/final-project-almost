import { useState } from 'react';
import { X, Users, Copy, Check, UserPlus } from 'lucide-react';
import type { DifficultyLevel, LocalPlayerProfile, MapId, MultiplayerRoomState } from '../types/game';
import { MAP_ORDER, MAP_THEMES } from '../game/maps';
import { PlayerAvatarSvg } from './PlayerProfileModal';

interface MultiplayerModalProps {
  profile: LocalPlayerProfile;
  connected: boolean;
  room: MultiplayerRoomState | null;
  localId: string | null;
  selectedMap: MapId;
  selectedDifficulty: DifficultyLevel;
  error: string | null;
  onCreateRoom: (playerName: string) => void;
  onJoinRoom: (roomCode: string, playerName: string) => void;
  onLeaveRoom: () => void;
  onUpdateRoom: (mapId: MapId, difficulty: DifficultyLevel) => void;
  onStartMatch: () => void;
  onOpenFriends: () => void;
  onClose: () => void;
}

export function MultiplayerModal({
  profile,
  connected,
  room,
  localId,
  selectedMap,
  selectedDifficulty,
  error,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onUpdateRoom,
  onStartMatch,
  onOpenFriends,
  onClose,
}: MultiplayerModalProps) {
  const [playerName, setPlayerName] = useState(profile.name || 'Survivor');
  const [joinCode, setJoinCode] = useState('');
  const [copied, setCopied] = useState(false);

  const isHost = Boolean(room && localId && room.hostId === localId);

  const handleCopy = async () => {
    if (!room) return;
    try {
      await navigator.clipboard.writeText(room.roomCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard restriction
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/78 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Multiplayer Lobby"
    >
      <div className="w-full max-w-xl bg-[#101318] border border-[#e8e6e1]/18 flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#e8e6e1]/12">
          <div>
            <h2 className="font-display text-2xl font-semibold tracking-wide text-[#e8e6e1]">
              Multiplayer Rooms
            </h2>
            <p className="text-xs text-[#9096a0] mt-0.5">
              {connected ? 'Relay ready' : 'Connecting to relay...'} · Invite friends or share a room code.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close multiplayer lobby"
            className="w-9 h-9 flex items-center justify-center border border-[#e8e6e1]/18 text-[#c8ccd2] hover:text-white hover:border-[#e8e6e1]/45 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 flex flex-col gap-5">
          {!room ? (
            <>
              <div className="flex items-center gap-3 p-3 bg-[#0a0c10] border border-[#e8e6e1]/14">
                <div className="w-11 h-11 shrink-0 bg-[#131720] flex items-center justify-center overflow-hidden border border-[#e8e6e1]/12">
                  <PlayerAvatarSvg
                    suitColor={profile.appearance.suitColor}
                    visorColor={profile.appearance.visorColor}
                    style={profile.appearance.style}
                    accessory={profile.appearance.accessory}
                    size={40}
                  />
                </div>
                <label className="flex-1 flex flex-col gap-1">
                  <span className="text-[11px] font-medium text-[#9ea4ae]">Display Name</span>
                  <input
                    type="text"
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value)}
                    maxLength={20}
                    className="px-2.5 py-1.5 bg-[#12161e] border border-[#e8e6e1]/18 text-sm text-[#e8e6e1] focus:outline-none focus:border-[#d92632]"
                  />
                </label>
              </div>

              <button
                type="button"
                onClick={() => onCreateRoom(playerName.trim() || profile.name || 'Survivor')}
                className="py-2.5 px-4 bg-[#d92632] hover:bg-[#ee313e] text-white text-sm font-semibold tracking-wide cursor-pointer"
              >
                Create Room ({MAP_THEMES[selectedMap].shortName})
              </button>

              <div className="flex items-center gap-3 text-xs text-[#7c838d]">
                <div className="flex-1 h-px bg-[#e8e6e1]/12" />
                <span>or join existing</span>
                <div className="flex-1 h-px bg-[#e8e6e1]/12" />
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="ROOM CODE"
                  maxLength={6}
                  className="flex-1 px-3 py-2 bg-[#0a0c0f] border border-[#e8e6e1]/20 text-sm font-mono tracking-widest uppercase text-[#e8e6e1] focus:outline-none focus:border-[#d92632]"
                />
                <button
                  type="button"
                  onClick={() => onJoinRoom(joinCode, playerName.trim() || profile.name || 'Survivor')}
                  className="px-5 py-2 bg-[#1a2029] border border-[#e8e6e1]/24 hover:border-[#e8e6e1]/55 text-sm font-medium text-[#e8e6e1] cursor-pointer whitespace-nowrap"
                >
                  Join
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2 p-4 bg-[#0a0c0f] border border-[#e8e6e1]/16">
                <div>
                  <div className="text-xs text-[#9096a0]">Room Code</div>
                  <div className="font-mono text-2xl font-semibold tracking-widest text-[#e8e6e1]">
                    {room.roomCode}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onOpenFriends}
                    className="px-3 py-2 bg-[#1b222e] border border-[#e8e6e1]/22 text-xs text-[#e8e6e1] flex items-center gap-1.5 hover:border-[#e8e6e1]/50 cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Invite Friends</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopy()}
                    className="px-3 py-2 bg-[#191f28] border border-[#e8e6e1]/22 text-xs text-[#e8e6e1] flex items-center gap-1.5 hover:border-[#e8e6e1]/50 cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-[#5dff9f]" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </div>

              {isHost && (
                <div className="grid grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1 text-xs text-[#c5c9d0]">
                    <span>Map</span>
                    <select
                      value={room.mapId}
                      onChange={(e) => onUpdateRoom(e.target.value as MapId, room.difficulty)}
                      className="px-3 py-2 bg-[#0a0c0f] border border-[#e8e6e1]/20 text-sm text-[#e8e6e1]"
                    >
                      {MAP_ORDER.map((id) => (
                        <option key={id} value={id}>
                          {MAP_THEMES[id].name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 text-xs text-[#c5c9d0]">
                    <span>Difficulty</span>
                    <select
                      value={room.difficulty}
                      onChange={(e) => onUpdateRoom(room.mapId, e.target.value as DifficultyLevel)}
                      className="px-3 py-2 bg-[#0a0c0f] border border-[#e8e6e1]/20 text-sm text-[#e8e6e1]"
                    >
                      <option value="easy">Easy</option>
                      <option value="normal">Normal</option>
                      <option value="hard">Hard</option>
                      <option value="nightmare">Nightmare</option>
                      <option value="blackout">Blackout (Flashlight Only)</option>
                    </select>
                  </label>
                </div>
              )}

              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-2 text-xs font-medium text-[#c5c9d0]">
                  <Users className="w-3.5 h-3.5" />
                  <span>Survivors ({room.players.length}/8)</span>
                </div>
                <div className="flex flex-col gap-1.5">
                  {room.players.map((p) => (
                    <div
                      key={p.id}
                      className="px-3 py-2 bg-[#141820] border border-[#e8e6e1]/12 flex items-center justify-between text-sm"
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="w-7 h-7 shrink-0 bg-[#0b0d11] flex items-center justify-center overflow-hidden border border-[#e8e6e1]/10">
                          <PlayerAvatarSvg
                            suitColor={p.appearance?.suitColor || p.color}
                            visorColor={p.appearance?.visorColor || '#ffe8a8'}
                            style={p.appearance?.style || 'survivor'}
                            accessory={p.appearance?.accessory || 'backpack'}
                            size={26}
                          />
                        </div>
                        <span className="text-[#e8e6e1]">{p.name}</span>
                        {p.id === localId && <span className="text-xs text-[#9096a0]">(You)</span>}
                      </div>
                      <span className="text-xs text-[#9096a0]">
                        {p.id === room.hostId ? 'Host' : p.alive ? 'Ready' : 'Caught'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                {isHost ? (
                  <button
                    type="button"
                    onClick={onStartMatch}
                    className="flex-1 py-2.5 px-4 bg-[#d92632] hover:bg-[#ee313e] text-white text-sm font-semibold cursor-pointer"
                  >
                    Start Shared Chase
                  </button>
                ) : (
                  <div className="flex-1 py-2.5 px-4 bg-[#141820] border border-[#e8e6e1]/14 text-xs text-center text-[#9ba1ab]">
                    Waiting for host to start the chase...
                  </div>
                )}
                <button
                  type="button"
                  onClick={onLeaveRoom}
                  className="px-4 py-2.5 bg-[#191f28] border border-[#e8e6e1]/20 text-sm text-[#e8e6e1] hover:border-[#e8e6e1]/45 cursor-pointer"
                >
                  Leave
                </button>
              </div>
            </>
          )}

          {error && <p className="text-xs text-[#ff6b72]">{error}</p>}
          {!room && (
            <p className="text-[11px] text-[#7c838d]">
              Default map: {MAP_THEMES[selectedMap].name} · Difficulty: {selectedDifficulty}. Real WebSocket relay syncs player appearances, positions, and friends.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
