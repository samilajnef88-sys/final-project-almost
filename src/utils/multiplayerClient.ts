import type {
  ClientToServerMessage,
  CustomEnemy,
  DifficultyLevel,
  EnemyArchetype,
  FriendEntry,
  FriendRequestEntry,
  LocalPlayerProfile,
  MapId,
  MultiplayerRoomState,
  RoomInviteNotice,
  ServerToClientMessage,
} from '../types/game';

export interface FriendsStatePayload {
  friends: FriendEntry[];
  incomingRequests: FriendRequestEntry[];
  outgoingRequests: FriendRequestEntry[];
  onlinePlayers: FriendEntry[];
}

export interface MultiplayerClientHandlers {
  onStatusChange: (connected: boolean) => void;
  onRoomUpdate: (room: MultiplayerRoomState | null, localId: string | null) => void;
  onGameStarted: (room: MultiplayerRoomState) => void;
  onFriendsUpdate?: (state: FriendsStatePayload) => void;
  onRoomInvite?: (invite: RoomInviteNotice) => void;
  onEntitiesUpdate?: (entities: CustomEnemy[]) => void;
  onError: (msg: string) => void;
}

export class MultiplayerRoomClient {
  private ws: WebSocket | null = null;
  private handlers: MultiplayerClientHandlers;
  private clientId: string | null = null;
  private room: MultiplayerRoomState | null = null;
  private latestProfile: LocalPlayerProfile | null = null;
  private reconnectTimer = 0;
  private intentionallyClosed = false;

  constructor(handlers: MultiplayerClientHandlers) {
    this.handlers = handlers;
  }

  public connect(profile?: LocalPlayerProfile): void {
    if (profile) {
      this.latestProfile = profile;
    }
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      if (profile) {
        this.sendHello(profile);
      }
      return;
    }
    if (this.ws && this.ws.readyState === WebSocket.CONNECTING) {
      return;
    }
    this.intentionallyClosed = false;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${window.location.host}/ws`;

    try {
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.onopen = () => {
        this.handlers.onStatusChange(true);
        if (this.latestProfile) {
          this.sendHello(this.latestProfile);
        }
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as ServerToClientMessage;
          this.handleMessage(msg);
        } catch {
          // ignore malformed messages
        }
      };

      ws.onclose = () => {
        this.ws = null;
        this.handlers.onStatusChange(false);
        if (!this.intentionallyClosed) {
          this.reconnectTimer = window.setTimeout(() => this.connect(), 3000);
        }
      };

      ws.onerror = () => {
        this.handlers.onStatusChange(false);
      };
    } catch {
      this.handlers.onError('Could not connect to multiplayer relay.');
    }
  }

  private handleMessage(msg: ServerToClientMessage): void {
    switch (msg.type) {
      case 'room:created':
      case 'room:joined':
        this.clientId = msg.clientId ?? this.clientId;
        this.room = msg.room ?? null;
        this.handlers.onRoomUpdate(this.room, this.clientId);
        break;
      case 'room:state':
        this.room = msg.room ?? null;
        this.handlers.onRoomUpdate(this.room, this.clientId);
        break;
      case 'game:started':
        if (msg.room) {
          this.room = msg.room;
          this.handlers.onGameStarted(msg.room);
        }
        break;
      case 'player:moved':
        if (this.room && msg.playerId) {
          const target = this.room.players.find((p) => p.id === msg.playerId);
          if (target) {
            if (typeof msg.x === 'number') target.x = msg.x;
            if (typeof msg.y === 'number') target.y = msg.y;
            if (typeof msg.z === 'number') target.z = msg.z;
            if (typeof msg.yaw === 'number') target.yaw = msg.yaw;
            if (typeof msg.alive === 'boolean') target.alive = msg.alive;
            this.handlers.onRoomUpdate({ ...this.room }, this.clientId);
          }
        }
        break;
      case 'player:caught':
        if (this.room && msg.playerId) {
          const target = this.room.players.find((p) => p.id === msg.playerId);
          if (target) target.alive = false;
          this.handlers.onRoomUpdate({ ...this.room }, this.clientId);
        }
        break;
      case 'player:left':
        if (this.room && msg.playerId) {
          this.room.players = this.room.players.filter((p) => p.id !== msg.playerId);
          this.handlers.onRoomUpdate({ ...this.room }, this.clientId);
        }
        break;
      case 'friends:state':
        this.handlers.onFriendsUpdate?.({
          friends: msg.friends ?? [],
          incomingRequests: msg.incomingRequests ?? [],
          outgoingRequests: msg.outgoingRequests ?? [],
          onlinePlayers: msg.onlinePlayers ?? [],
        });
        break;
      case 'friend:invite':
        if (msg.invite) {
          this.handlers.onRoomInvite?.(msg.invite);
        }
        break;
      case 'entities:updated':
        if (Array.isArray(msg.entities)) {
          this.handlers.onEntitiesUpdate?.(msg.entities);
        }
        break;
      case 'room:error':
        this.handlers.onError(msg.message ?? 'Multiplayer room error.');
        break;
    }
  }

  private send(payload: ClientToServerMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  public sendHello(profile: LocalPlayerProfile): void {
    this.latestProfile = profile;
    this.send({
      type: 'player:hello',
      playerId: profile.playerId,
      playerName: profile.name,
      friendCode: profile.friendCode,
      appearance: profile.appearance,
    });
  }

  public sendFriendRequest(targetQuery: string): void {
    this.send({ type: 'friend:request', targetQuery: targetQuery.trim() });
  }

  public respondFriendRequest(requestId: string, accept: boolean): void {
    this.send({ type: 'friend:respond', requestId, accept });
  }

  public removeFriend(targetPlayerId: string): void {
    this.send({ type: 'friend:remove', targetPlayerId });
  }

  public inviteFriend(targetPlayerId: string): void {
    this.send({ type: 'friend:invite', targetPlayerId });
  }

  public createRoom(
    playerName: string,
    mapId: MapId,
    difficulty: DifficultyLevel,
    enemies: Array<{ id: string; name: string; archetype: EnemyArchetype; accentColor: string }>,
    profile?: LocalPlayerProfile,
  ): void {
    this.connect(profile);
    const waitSend = () => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.send({
          type: 'room:create',
          playerId: profile?.playerId ?? this.latestProfile?.playerId,
          playerName,
          friendCode: profile?.friendCode ?? this.latestProfile?.friendCode,
          appearance: profile?.appearance ?? this.latestProfile?.appearance,
          mapId,
          difficulty,
          enemies,
        });
      } else {
        window.setTimeout(waitSend, 120);
      }
    };
    waitSend();
  }

  public joinRoom(roomCode: string, playerName: string, profile?: LocalPlayerProfile): void {
    this.connect(profile);
    const clean = roomCode.trim().toUpperCase();
    if (!clean) {
      this.handlers.onError('Enter a valid room code.');
      return;
    }
    const waitSend = () => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.send({
          type: 'room:join',
          roomCode: clean,
          playerId: profile?.playerId ?? this.latestProfile?.playerId,
          playerName,
          friendCode: profile?.friendCode ?? this.latestProfile?.friendCode,
          appearance: profile?.appearance ?? this.latestProfile?.appearance,
        });
      } else {
        window.setTimeout(waitSend, 120);
      }
    };
    waitSend();
  }

  public updateRoom(mapId: MapId, difficulty: DifficultyLevel): void {
    this.send({ type: 'room:update', mapId, difficulty });
  }

  public startGame(): void {
    this.send({ type: 'game:start' });
  }

  public sendMove(x: number, y: number, z: number, yaw: number, alive: boolean): void {
    this.send({ type: 'player:move', x, y, z, yaw, alive });
  }

  public sendCaught(killerName: string): void {
    this.send({ type: 'player:caught', killerName });
  }

  public leaveRoom(): void {
    this.send({ type: 'room:leave' });
    this.room = null;
    this.handlers.onRoomUpdate(null, this.clientId);
  }

  public dispose(): void {
    this.intentionallyClosed = true;
    window.clearTimeout(this.reconnectTimer);
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}
