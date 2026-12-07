import React from 'react';
import { Play, Save, Sliders, Users, LogOut } from 'lucide-react';
import { formatINR } from '../game/economy';
import type { ShopSaveState } from '../game/types';

interface PauseModalProps {
  shopState: ShopSaveState;
  onResume: () => void;
  onSave: () => void;
  onOpenSettings: () => void;
  onOpenMultiplayer: () => void;
  onReturnToTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  shopState,
  onResume,
  onSave,
  onOpenSettings,
  onOpenMultiplayer,
  onReturnToTitle,
}) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center ui-scrim p-4 pointer-events-auto">
      <div className="anim-modal-enter w-full max-w-sm ui-panel rounded-3xl p-6 sm:p-7">
        <div className="text-[11px] font-bold uppercase tracking-widest text-[var(--ui-accent-text)]">
          Shift Paused
        </div>
        <h2 className="font-display text-2xl font-extrabold text-[var(--ui-text)] mt-0.5">
          {shopState.shopName}
        </h2>
        <p className="text-xs text-[var(--ui-text-secondary)] mt-0.5 font-medium">
          Level {shopState.level} Supermarket · Tier {shopState.hallTier} Hall
        </p>

        <div className="grid grid-cols-2 gap-3 my-5 ui-card-muted rounded-2xl p-4">
          <div>
            <div className="text-[11px] font-semibold text-[var(--ui-text-muted)]">Cash Balance</div>
            <div className="font-mono-num text-lg font-extrabold text-[var(--ui-accent-text)] mt-0.5">
              {formatINR(shopState.moneyPaise)}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-semibold text-[var(--ui-text-muted)]">Customers Served</div>
            <div className="font-mono-num text-lg font-extrabold text-[var(--ui-text)] mt-0.5">
              {shopState.stats.customersServed}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="ui-press ui-btn-primary w-full py-3 px-4 rounded-xl font-display font-bold text-sm cursor-pointer flex items-center justify-center gap-2"
          >
            <Play className="w-4 h-4 fill-current" />
            Resume Supermarket
          </button>
          <button
            type="button"
            onClick={onSave}
            className="ui-press ui-btn-secondary w-full py-2.5 px-4 rounded-xl font-semibold text-sm cursor-pointer flex items-center justify-center gap-2"
          >
            <Save className="w-4 h-4 text-[var(--ui-accent)]" />
            Save Store Progress
          </button>
          <button
            type="button"
            data-testid="pause-settings-btn"
            onClick={onOpenSettings}
            className="ui-press ui-btn-secondary w-full py-2.5 px-4 rounded-xl font-semibold text-sm cursor-pointer flex items-center justify-center gap-2"
          >
            <Sliders className="w-4 h-4 text-[var(--ui-secondary-accent)]" />
            Settings, Themes & Keys
          </button>
          <button
            type="button"
            onClick={onOpenMultiplayer}
            className="ui-press ui-btn-secondary w-full py-2.5 px-4 rounded-xl font-semibold text-sm cursor-pointer flex items-center justify-center gap-2"
          >
            <Users className="w-4 h-4 text-[var(--ui-text-secondary)]" />
            Co-op Multiplayer Room
          </button>
          <button
            type="button"
            onClick={onReturnToTitle}
            className="ui-press w-full py-2.5 px-4 rounded-xl bg-[var(--ui-danger-soft)] hover:bg-rose-500/25 border border-[var(--ui-danger-border)] text-[var(--ui-danger-text)] font-bold text-sm cursor-pointer mt-1.5 flex items-center justify-center gap-2"
          >
            <LogOut className="w-4 h-4" />
            Save & Return to Title
          </button>
        </div>
      </div>
    </div>
  );
};
