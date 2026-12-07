import React from 'react';
import { Sliders, Users, Play, PlusCircle, Sparkles } from 'lucide-react';
import { formatINR } from '../game/economy';
import type { ShopSaveState } from '../game/types';

interface TitleScreenProps {
  shopNameInput: string;
  onShopNameChange: (name: string) => void;
  existingSave: ShopSaveState | null;
  onStartNewOrContinue: (useSave: boolean) => void;
  onOpenSettings: () => void;
  onOpenMultiplayer: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  shopNameInput,
  onShopNameChange,
  existingSave,
  onStartNewOrContinue,
  onOpenSettings,
  onOpenMultiplayer,
}) => {
  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-6 sm:p-10 md:p-12 pointer-events-auto">
      {/* Left Floating Dark-Glass Retail Card over Live 3D City & Storefront */}
      <div className="anim-modal-enter max-w-md w-full vexaro-glass rounded-3xl p-7 sm:p-8">
        <div className="flex items-center gap-4 mb-6 pb-5 border-b border-white/10">
          <div className="w-14 h-14 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center shrink-0">
            <svg viewBox="0 0 64 64" className="w-10 h-10" aria-hidden="true">
              <rect x="8" y="24" width="48" height="32" rx="4" fill="#1e293b" stroke="#f8fafc" strokeWidth="2.4" />
              <path d="M5 24 L11 11 H53 L59 24 Z" fill="#10b981" stroke="#f8fafc" strokeWidth="2.4" strokeLinejoin="round" />
              <path d="M17 11 L15 24 M29 11 L28 24 M41 11 L42 24 M50 11 L52 24" stroke="#f8fafc" strokeWidth="2" />
              <rect x="15" y="32" width="17" height="13" rx="2" fill="#38bdf8" stroke="#bae6fd" strokeWidth="1.6" />
              <rect x="38" y="32" width="11" height="24" rx="1.5" fill="#f59e0b" stroke="#f8fafc" strokeWidth="1.6" />
              <circle cx="46.5" cy="44" r="1.6" fill="#0f172a" />
            </svg>
          </div>
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-widest text-emerald-300 mb-0.5">
              <Sparkles className="w-3 h-3" />
              <span>Retail Management Edition</span>
            </div>
            <h1 className="font-display text-3xl font-extrabold tracking-tight text-white leading-tight">
              BazaarCraft 3D
            </h1>
            <p className="text-xs text-slate-300 mt-0.5">
              First-person modern supermarket simulator
            </p>
          </div>
        </div>

        <div className="mb-5">
          <label
            htmlFor="title-shop-name"
            className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-2"
          >
            Your Supermarket Name
          </label>
          <input
            id="title-shop-name"
            type="text"
            maxLength={24}
            value={shopNameInput}
            onChange={(e) => onShopNameChange(e.target.value)}
            placeholder="VEXARO"
            className="ui-input w-full px-4 py-2.5 rounded-xl text-sm font-semibold"
          />
        </div>

        <div className="flex flex-col gap-2.5">
          {existingSave ? (
            <>
              <button
                type="button"
                data-start="true"
                onClick={() => onStartNewOrContinue(true)}
                className="ui-press ui-btn-primary w-full py-3.5 px-4 rounded-xl font-display font-bold text-base cursor-pointer flex items-center justify-between"
              >
                <span className="flex items-center gap-2">
                  <Play className="w-4 h-4 fill-current" />
                  Continue Store
                </span>
                <span className="font-mono-num text-xs px-2 py-0.5 rounded-md bg-slate-950/25 text-slate-950 font-extrabold tabular-nums">
                  Lv.{existingSave.level} · {formatINR(existingSave.moneyPaise)}
                </span>
              </button>
              <button
                type="button"
                onClick={() => onStartNewOrContinue(false)}
                className="ui-press ui-btn-secondary w-full py-2.5 px-4 rounded-xl font-semibold text-sm cursor-pointer flex items-center justify-center gap-2"
              >
                <PlusCircle className="w-4 h-4 text-slate-300" />
                Start Fresh Level 1 Store
              </button>
            </>
          ) : (
            <button
              type="button"
              data-start="true"
              onClick={() => onStartNewOrContinue(false)}
              className="ui-press ui-btn-primary w-full py-3.5 px-4 rounded-xl font-display font-bold text-base cursor-pointer flex items-center justify-center gap-2"
            >
              <Play className="w-4 h-4 fill-current" />
              Open Your Level 1 Shop
            </button>
          )}

          <div className="grid grid-cols-2 gap-2.5 pt-2">
            <button
              type="button"
              onClick={onOpenMultiplayer}
              className="ui-press ui-btn-subtle py-2.5 px-3 rounded-xl text-xs font-bold cursor-pointer flex items-center justify-center gap-1.5"
            >
              <Users className="w-3.5 h-3.5 text-sky-400" />
              Co-op Room
            </button>
            <button
              type="button"
              data-testid="title-settings-btn"
              onClick={onOpenSettings}
              className="ui-press ui-btn-subtle py-2.5 px-3 rounded-xl text-xs font-bold cursor-pointer flex items-center justify-center gap-1.5"
            >
              <Sliders className="w-3.5 h-3.5 text-emerald-400" />
              Settings
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Safe-Margin Control Hint Line */}
      <div className="vexaro-glass text-xs text-slate-300 font-semibold tracking-wide self-start px-4 py-2 rounded-xl flex items-center gap-2 flex-wrap">
        <span>WASD Move</span>
        <span className="text-white/25">·</span>
        <span>Mouse Look</span>
        <span className="text-white/25">·</span>
        <span>E Interact</span>
        <span className="text-white/25">·</span>
        <span>F Box Flaps</span>
        <span className="text-white/25">·</span>
        <span>G Throw Box</span>
        <span className="text-white/25">·</span>
        <span>B Layout</span>
        <span className="text-white/25">·</span>
        <span>Tab VEXARO OS</span>
        <span className="text-white/25">·</span>
        <span>J Objectives</span>
      </div>
    </div>
  );
};
