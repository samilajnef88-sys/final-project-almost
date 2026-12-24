import { useState } from 'react';
import { X, UserPlus, Check, Copy, Trash2, Send, Users } from 'lucide-react';
import type { FriendEntry, FriendRequestEntry, LocalPlayerProfile, MultiplayerRoomState } from '../types/game';
import { PlayerAvatarSvg } from './PlayerProfileModal';

interface FriendsModalProps {
  profile: LocalPlayerProfile;
  connected: boolean;
  room: MultiplayerRoomState | null;
  friends: FriendEntry[];
  incomingRequests: FriendRequestEntry[];
  outgoingRequests: FriendRequestEntry[];
  onlinePlayers: FriendEntry[];
  error: string | null;
  onAddFriend: (query: string) => void;
  onRespondRequest: (requestId: string, accept: boolean) => void;
  onRemoveFriend: (playerId: string) => void;
  onInviteFriend: (playerId: string) => void;
  onJoinFriendRoom: (roomCode: string) => void;
  onClose: () => void;
}

export function FriendsModal({
  profile,
  connected,
  room,
  friends,
  incomingRequests,
  outgoingRequests,
  onlinePlayers,
  error,
  onAddFriend,
  onRespondRequest,
  onRemoveFriend,
  onInviteFriend,
  onJoinFriendRoom,
  onClose,
}: FriendsModalProps) {
  const [query, setQuery] = useState('');
  const [copied, setCopied] = useState(false);
  const [invitedId, setInvitedId] = useState<string | null>(null);

  const friendIds = new Set(friends.map((f) => f.playerId));
  const pendingIds = new Set([
    ...incomingRequests.map((r) => r.fromId),
    ...outgoingRequests.map((r) => r.toId),
  ]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(profile.friendCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore
    }
  };

  const handleSendAdd = () => {
    const clean = query.trim();
    if (!clean) return;
    onAddFriend(clean);
    setQuery('');
  };

  const handleInvite = (playerId: string) => {
    onInviteFriend(playerId);
    setInvitedId(playerId);
    window.setTimeout(() => setInvitedId(null), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/78 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Friends and Invites"
    >
      <div className="w-full max-w-3xl max-h-[88vh] bg-[#101318] border border-[#e8e6e1]/18 flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#e8e6e1]/12 shrink-0">
          <div>
            <h2 className="font-display text-2xl font-semibold tracking-wide text-[#e8e6e1] flex items-center gap-2">
              <Users className="w-5 h-5 text-[#d92632]" />
              <span>Friends</span>
            </h2>
            <p className="text-xs text-[#9096a0] mt-0.5">
              {connected ? 'Live presence connected' : 'Connecting...'} · Add players by name or friend code.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close friends modal"
            className="w-9 h-9 flex items-center justify-center border border-[#e8e6e1]/18 text-[#c8ccd2] hover:text-white hover:border-[#e8e6e1]/45 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto horror-scroll p-6 flex flex-col gap-5">
          {/* Friend Code + Add Input */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-stretch">
            <div className="md:col-span-5 flex items-center justify-between gap-2 px-3.5 py-2.5 bg-[#0a0c10] border border-[#e8e6e1]/16">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-[#9096a0]">Your Friend Code</div>
                <div className="font-mono text-base font-semibold text-[#e8e6e1]">{profile.friendCode}</div>
              </div>
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="px-2.5 py-1.5 bg-[#171c25] border border-[#e8e6e1]/20 hover:border-[#e8e6e1]/45 text-xs text-[#e8e6e1] flex items-center gap-1 cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[#5dff9f]" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>

            <div className="md:col-span-7 flex gap-2">
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSendAdd();
                }}
                placeholder="Add by name or code (e.g. SAMI-4821)"
                className="flex-1 px-3 py-2 bg-[#0a0c0f] border border-[#e8e6e1]/22 text-sm text-[#e8e6e1] placeholder-[#6c737d] focus:outline-none focus:border-[#d92632]"
              />
              <button
                type="button"
                onClick={handleSendAdd}
                className="px-4 py-2 bg-[#d92632] hover:bg-[#f0323f] text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>
          </div>

          {error && <p className="text-xs text-[#ff6b72] font-medium">{error}</p>}

          {/* Incoming Requests */}
          {incomingRequests.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#ffe184]">
                Incoming Requests ({incomingRequests.length})
              </h3>
              <div className="flex flex-col gap-2">
                {incomingRequests.map((req) => (
                  <div
                    key={req.id}
                    className="p-3 bg-[#151820] border border-[#f5c542]/40 flex items-center gap-3"
                  >
                    <div className="w-10 h-10 shrink-0 bg-[#0b0d11] border border-[#e8e6e1]/12 flex items-center justify-center overflow-hidden">
                      <PlayerAvatarSvg
                        suitColor={req.fromAppearance.suitColor}
                        visorColor={req.fromAppearance.visorColor}
                        style={req.fromAppearance.style}
                        accessory={req.fromAppearance.accessory}
                        size={38}
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold text-[#e8e6e1] truncate">{req.fromName}</div>
                      <div className="text-[11px] font-mono text-[#9096a0]">{req.fromCode}</div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onRespondRequest(req.id, true)}
                        className="px-3 py-1.5 bg-[#26d975] text-[#05140c] text-xs font-bold cursor-pointer"
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        onClick={() => onRespondRequest(req.id, false)}
                        className="px-2.5 py-1.5 bg-[#1a1f28] border border-[#e8e6e1]/18 text-xs text-[#c5c9d0] cursor-pointer"
                      >
                        Decline
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Friends List */}
          <div className="flex flex-col gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#c5c9d0]">
              Your Friends ({friends.length})
            </h3>
            {friends.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#888f99] border border-dashed border-[#e8e6e1]/15">
                No friends added yet. Share your code or add someone online below.
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {friends.map((f) => (
                  <div
                    key={f.playerId}
                    className="p-3 bg-[#141820] border border-[#e8e6e1]/14 flex items-center gap-3"
                  >
                    <div className="relative w-10 h-10 shrink-0 bg-[#0b0d11] border border-[#e8e6e1]/12 flex items-center justify-center overflow-hidden">
                      <PlayerAvatarSvg
                        suitColor={f.appearance.suitColor}
                        visorColor={f.appearance.visorColor}
                        style={f.appearance.style}
                        accessory={f.appearance.accessory}
                        size={38}
                      />
                      <span
                        className={`absolute bottom-0.5 right-0.5 w-2.5 h-2.5 border border-[#0b0d11] rounded-full ${
                          f.online ? 'bg-[#26d975]' : 'bg-[#5c636e]'
                        }`}
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold text-[#e8e6e1] truncate">{f.name}</div>
                      <div className="text-[11px] font-mono text-[#9096a0]">
                        {f.friendCode} · {f.inRoomCode ? `In room ${f.inRoomCode}` : f.online ? 'Online' : 'Offline'}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {f.inRoomCode && (!room || room.roomCode !== f.inRoomCode) && (
                        <button
                          type="button"
                          onClick={() => onJoinFriendRoom(f.inRoomCode!)}
                          className="px-3 py-1.5 bg-[#1a2230] border border-[#e8e6e1]/24 hover:border-[#e8e6e1]/55 text-xs text-[#e8e6e1] cursor-pointer"
                        >
                          Join
                        </button>
                      )}
                      {f.online && room && (
                        <button
                          type="button"
                          onClick={() => handleInvite(f.playerId)}
                          className="px-3 py-1.5 bg-[#d92632] hover:bg-[#f0323f] text-xs font-medium text-white flex items-center gap-1 cursor-pointer"
                        >
                          <Send className="w-3 h-3" />
                          <span>{invitedId === f.playerId ? 'Sent!' : 'Invite'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onRemoveFriend(f.playerId)}
                        aria-label={`Remove ${f.name}`}
                        className="w-8 h-8 flex items-center justify-center text-[#9096a0] hover:text-[#ff6b72] hover:bg-[#2a1518] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Outgoing Requests */}
          {outgoingRequests.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#9096a0]">
                Sent Requests ({outgoingRequests.length})
              </h3>
              <div className="flex flex-col gap-1.5">
                {outgoingRequests.map((req) => (
                  <div
                    key={req.id}
                    className="px-3 py-2 bg-[#12161c] border border-[#e8e6e1]/12 flex items-center justify-between text-xs"
                  >
                    <span className="text-[#c8ccd2]">
                      {req.toName} <span className="font-mono text-[#7c838d]">({req.toCode})</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => onRespondRequest(req.id, false)}
                      className="text-[#9096a0] hover:text-white cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Online Players Directory */}
          <div className="flex flex-col gap-2 pt-2 border-t border-[#e8e6e1]/12">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#9096a0]">
              Online Players ({onlinePlayers.length})
            </h3>
            {onlinePlayers.length === 0 ? (
              <p className="text-xs text-[#7c838d]">No other players online right now.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {onlinePlayers.map((p) => {
                  const isFriend = friendIds.has(p.playerId);
                  const isPending = pendingIds.has(p.playerId);
                  return (
                    <div
                      key={p.playerId}
                      className="p-2.5 bg-[#12161c] border border-[#e8e6e1]/12 flex items-center gap-2.5"
                    >
                      <div className="w-8 h-8 shrink-0 bg-[#0b0d11] flex items-center justify-center overflow-hidden">
                        <PlayerAvatarSvg
                          suitColor={p.appearance.suitColor}
                          visorColor={p.appearance.visorColor}
                          style={p.appearance.style}
                          accessory={p.appearance.accessory}
                          size={30}
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-semibold text-[#e8e6e1] truncate">{p.name}</div>
                        <div className="text-[10px] font-mono text-[#7f8690]">{p.friendCode}</div>
                      </div>
                      {isFriend ? (
                        <span className="text-[10px] font-mono text-[#5dff9f]">Friend</span>
                      ) : isPending ? (
                        <span className="text-[10px] font-mono text-[#ffe184]">Pending</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onAddFriend(p.friendCode)}
                          className="px-2.5 py-1 bg-[#1b222e] border border-[#e8e6e1]/20 hover:border-[#e8e6e1]/45 text-[11px] text-[#e8e6e1] cursor-pointer"
                        >
                          Add
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
