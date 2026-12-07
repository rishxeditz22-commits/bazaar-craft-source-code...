import React, { useEffect, useState } from 'react';
import { X, Users, Shield, UserX, RefreshCw } from 'lucide-react';
import type { MultiplayerRoomState, StaffRoleLabel } from '../game/types';

interface MultiplayerModalProps {
  room: MultiplayerRoomState;
  onCreateRoom: (playerName: string) => void;
  onJoinRoom: (roomCode: string, playerName: string) => void;
  onDisconnect: () => void;
  onSetRole: (playerId: string, role: StaffRoleLabel) => void;
  onKickPlayer: (playerId: string) => void;
  onClose: () => void;
}

interface ActiveRoomSummary {
  code: string;
  playerCount: number;
  shopName: string;
  level: number;
}

export const MultiplayerModal: React.FC<MultiplayerModalProps> = ({
  room,
  onCreateRoom,
  onJoinRoom,
  onDisconnect,
  onSetRole,
  onKickPlayer,
  onClose,
}) => {
  const [playerName, setPlayerName] = useState(room.localPlayerName || 'Manager');
  const [joinCode, setJoinCode] = useState('');
  const [publicRooms, setPublicRooms] = useState<ActiveRoomSummary[]>([]);

  const fetchRooms = async () => {
    try {
      const res = await fetch('/api/rooms');
      if (res.ok) {
        const data = (await res.json()) as { rooms: ActiveRoomSummary[] };
        setPublicRooms(data.rooms || []);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    fetchRooms();
  }, [room.isConnected]);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center ui-scrim p-4 pointer-events-auto">
      <div className="anim-modal-enter w-full max-w-2xl ui-panel rounded-3xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 bg-[var(--ui-surface-muted)] border-b border-[var(--ui-border)]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[var(--ui-accent-soft)] border border-[var(--ui-accent-border)] flex items-center justify-center text-[var(--ui-accent)]">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-extrabold text-[var(--ui-text)]">
                Cooperative Online Storefront
              </h2>
              <p className="text-xs text-[var(--ui-text-secondary)]">
                Host-owned shared save · NAT-friendly WebSocket room relay
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close multiplayer modal"
            className="ui-press ui-btn-subtle p-2 rounded-xl cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {!room.isConnected ? (
            <>
              <div>
                <label
                  htmlFor="coop-name"
                  className="block text-xs font-bold uppercase tracking-wider text-[var(--ui-text-secondary)] mb-1.5"
                >
                  Your Staff Display Name
                </label>
                <input
                  id="coop-name"
                  type="text"
                  maxLength={24}
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value)}
                  className="ui-input w-full px-3.5 py-2.5 rounded-xl text-sm font-medium"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="ui-card-muted rounded-2xl p-4 flex flex-col justify-between">
                  <div>
                    <div className="font-display font-bold text-base text-[var(--ui-text)]">Host Co-op Room</div>
                    <p className="text-xs text-[var(--ui-text-secondary)] mt-1 leading-relaxed">
                      You remain the sole room owner and host the shared save file. If you close the game, the room closes safely.
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="create-room-btn"
                    onClick={() => onCreateRoom(playerName)}
                    className="ui-press ui-btn-primary mt-4 w-full py-2.5 rounded-xl font-bold text-sm cursor-pointer"
                  >
                    Create Room & Get Code
                  </button>
                </div>

                <div className="ui-card-muted rounded-2xl p-4 flex flex-col justify-between">
                  <div>
                    <label
                      htmlFor="join-code"
                      className="block font-display font-bold text-base text-[var(--ui-text)]"
                    >
                      Join by Room Code
                    </label>
                    <input
                      id="join-code"
                      type="text"
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                      placeholder="e.g. MKT-4829"
                      className="ui-input mt-2 w-full px-3 py-2 rounded-xl font-mono-num text-sm uppercase font-semibold"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => onJoinRoom(joinCode, playerName)}
                    className="ui-press mt-4 w-full py-2.5 rounded-xl bg-[var(--ui-secondary-accent)] hover:bg-[var(--ui-secondary-hover)] text-white font-bold text-sm cursor-pointer"
                  >
                    Join Supermarket
                  </button>
                </div>
              </div>

              {/* Active Rooms Discovery */}
              <div className="ui-card-muted rounded-2xl p-4">
                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-xs font-bold uppercase tracking-wider text-[var(--ui-text-secondary)]">
                    Active Online Rooms
                  </span>
                  <button
                    type="button"
                    onClick={fetchRooms}
                    className="text-xs font-semibold text-[var(--ui-text-secondary)] hover:text-[var(--ui-text)] flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Refresh
                  </button>
                </div>
                {publicRooms.length === 0 ? (
                  <div className="text-xs text-[var(--ui-text-muted)] py-2">
                    No open rooms right now — create one above.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {publicRooms.map((r) => (
                      <div
                        key={r.code}
                        className="flex items-center justify-between ui-card px-3.5 py-2.5 rounded-xl text-xs"
                      >
                        <div>
                          <span className="font-mono-num font-bold text-[var(--ui-accent-text)]">{r.code}</span>
                          <span className="text-[var(--ui-text-secondary)] ml-2 font-medium">
                            {r.shopName} (Lv.{r.level})
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => onJoinRoom(r.code, playerName)}
                          className="ui-press px-3 py-1.5 rounded-lg bg-[var(--ui-secondary-accent)] hover:bg-[var(--ui-secondary-hover)] text-white font-semibold cursor-pointer"
                        >
                          Join ({r.playerCount}/8)
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="space-y-4">
              <div className="bg-[var(--ui-accent-soft)] border border-[var(--ui-accent-border)] rounded-2xl p-4 flex items-center justify-between gap-4">
                <div>
                  <div className="text-xs text-[var(--ui-accent-text)] font-bold">
                    {room.isHost ? 'Hosting Co-op Room (Owner)' : 'Connected to Shared Store'}
                  </div>
                  <div
                    className="font-mono-num text-2xl font-extrabold text-[var(--ui-text)] mt-0.5"
                    data-testid="active-room-code"
                  >
                    {room.roomCode}
                  </div>
                  <div className="text-xs text-[var(--ui-text-secondary)] mt-1">
                    All staff share money, shelves, orders & checkout. Role labels are organizational only.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onDisconnect}
                  className="ui-press px-4 py-2 rounded-xl bg-[var(--ui-danger)] hover:bg-[var(--ui-danger-hover)] text-white text-xs font-bold cursor-pointer shrink-0"
                >
                  {room.isHost ? 'Close Room' : 'Leave Room'}
                </button>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-[var(--ui-text-secondary)]">
                  Connected Staff ({room.players.length}/8)
                </div>
                {room.players.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between ui-card px-4 py-2.5 rounded-xl text-sm"
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className="w-3 h-3 rounded-full shrink-0 border border-black/15"
                        style={{ backgroundColor: p.color }}
                      />
                      <span className="font-bold text-[var(--ui-text)]">{p.name}</span>
                      {p.isOwner && (
                        <span className="text-xs text-[var(--ui-warm-text)] font-semibold flex items-center gap-1">
                          <Shield className="w-3.5 h-3.5" /> Owner
                        </span>
                      )}
                      {!p.isOwner && (
                        <span className="text-xs text-[var(--ui-text-muted)]">· {p.roleLabel}</span>
                      )}
                    </div>

                    {room.isHost && !p.isOwner && (
                      <div className="flex items-center gap-2">
                        <select
                          aria-label={`Assign label for ${p.name}`}
                          value={p.roleLabel}
                          onChange={(e) => onSetRole(p.id, e.target.value as StaffRoleLabel)}
                          className="ui-input rounded-lg px-2 py-1 text-xs font-medium"
                        >
                          <option value="No Role">No Role</option>
                          <option value="Cashier">Cashier</option>
                          <option value="Stocker">Stocker</option>
                          <option value="Manager">Manager</option>
                        </select>
                        <button
                          type="button"
                          aria-label={`Kick ${p.name}`}
                          onClick={() => onKickPlayer(p.id)}
                          className="ui-press p-1.5 rounded-lg bg-[var(--ui-danger-soft)] hover:bg-rose-500/25 text-[var(--ui-danger-text)] border border-[var(--ui-danger-border)] cursor-pointer"
                        >
                          <UserX className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {room.statusMessage && (
            <div className="text-xs text-[var(--ui-text-secondary)] ui-card-muted px-3.5 py-2.5 rounded-xl">
              {room.statusMessage}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
