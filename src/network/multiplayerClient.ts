import type {
  MultiplayerRoomState,
  RemotePlayerState,
  ShopSaveState,
  StaffRoleLabel,
} from '../game/types';

export interface MultiplayerHandlers {
  onRoomUpdate: (room: MultiplayerRoomState) => void;
  onRemoteStateSync: (state: ShopSaveState) => void;
  onClientActionForHost: (fromPlayerId: string, action: Record<string, unknown>) => void;
  onToast: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private handlers: MultiplayerHandlers;
  private state: MultiplayerRoomState = {
    roomCode: '',
    isConnected: false,
    isHost: false,
    localPlayerId: '',
    localPlayerName: 'Owner',
    players: [],
    statusMessage: null,
  };

  constructor(handlers: MultiplayerHandlers) {
    this.handlers = handlers;
  }

  getRoomState(): MultiplayerRoomState {
    return this.state;
  }

  private connect(onOpen: () => void): void {
    this.disconnect();
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws`;
    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      onOpen();
    };

    ws.onmessage = (event) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(event.data));
      } catch {
        return;
      }
      const type = String(msg.type || '');
      if (type === 'room:joined') {
        this.state = {
          roomCode: String(msg.roomCode || ''),
          isConnected: true,
          isHost: Boolean(msg.isHost),
          localPlayerId: String(msg.playerId || ''),
          localPlayerName: this.state.localPlayerName,
          players: (msg.players as RemotePlayerState[]) || [],
          statusMessage: Boolean(msg.isHost) ? 'Hosting live co-op room (you own the save).' : 'Connected to host room.',
        };
        this.handlers.onRoomUpdate({ ...this.state });
        if (!this.state.isHost && msg.state) {
          this.handlers.onRemoteStateSync(msg.state as ShopSaveState);
        }
      } else if (type === 'room:roster') {
        this.state = {
          ...this.state,
          players: (msg.players as RemotePlayerState[]) || [],
        };
        this.handlers.onRoomUpdate({ ...this.state });
      } else if (type === 'player:moved') {
        const p = msg.player as RemotePlayerState;
        if (!p) return;
        const exists = this.state.players.some((x) => x.id === p.id);
        this.state = {
          ...this.state,
          players: exists
            ? this.state.players.map((x) => (x.id === p.id ? p : x))
            : [...this.state.players, p],
        };
        this.handlers.onRoomUpdate({ ...this.state });
      } else if (type === 'room:state_sync') {
        if (!this.state.isHost && msg.state) {
          this.handlers.onRemoteStateSync(msg.state as ShopSaveState);
        }
      } else if (type === 'host:client_action') {
        if (this.state.isHost && msg.action) {
          this.handlers.onClientActionForHost(
            String(msg.fromPlayerId || ''),
            msg.action as Record<string, unknown>,
          );
        }
      } else if (type === 'room:error') {
        const err = String(msg.error || 'Connection error.');
        this.state = { ...this.state, statusMessage: err };
        this.handlers.onRoomUpdate({ ...this.state });
        this.handlers.onToast(err, 'warning');
      } else if (type === 'room:kicked' || type === 'room:closed') {
        const reason = String(msg.reason || 'Disconnected from room.');
        this.handlers.onToast(reason, 'warning');
        this.disconnect(reason);
      }
    };

    ws.onerror = () => {
      this.handlers.onToast('Multiplayer WebSocket connection error.', 'warning');
    };
  }

  createRoom(playerName: string, shopState: ShopSaveState): void {
    this.state.localPlayerName = playerName.trim() || 'Owner';
    this.connect(() => {
      this.ws?.send(
        JSON.stringify({
          type: 'room:create',
          playerName: this.state.localPlayerName,
          state: shopState,
        }),
      );
    });
  }

  joinRoom(roomCode: string, playerName: string): void {
    this.state.localPlayerName = playerName.trim() || 'Staff';
    this.connect(() => {
      this.ws?.send(
        JSON.stringify({
          type: 'room:join',
          roomCode: roomCode.trim().toUpperCase(),
          playerName: this.state.localPlayerName,
        }),
      );
    });
  }

  broadcastTransform(x: number, y: number, z: number, yaw: number, heldProductId: string | null): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.state.isConnected) return;
    this.ws.send(JSON.stringify({ type: 'player:transform', x, y, z, yaw, heldProductId }));
  }

  broadcastHostState(shopState: ShopSaveState): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.state.isConnected || !this.state.isHost) return;
    this.ws.send(JSON.stringify({ type: 'host:state_sync', state: shopState }));
  }

  sendStaffAction(action: Record<string, unknown>): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.state.isConnected) return;
    this.ws.send(JSON.stringify({ type: 'client:action', action }));
  }

  setPlayerRoleLabel(targetPlayerId: string, roleLabel: StaffRoleLabel): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.state.isHost) return;
    this.ws.send(JSON.stringify({ type: 'owner:set_role', targetPlayerId, roleLabel }));
  }

  kickPlayer(targetPlayerId: string): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.state.isHost) return;
    this.ws.send(JSON.stringify({ type: 'owner:kick', targetPlayerId }));
  }

  disconnect(reason: string | null = null): void {
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.state = {
      ...this.state,
      roomCode: '',
      isConnected: false,
      isHost: false,
      players: [],
      statusMessage: reason,
    };
    this.handlers.onRoomUpdate({ ...this.state });
  }
}
