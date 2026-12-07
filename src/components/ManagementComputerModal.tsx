import React, { useMemo, useState } from 'react';
import {
  ShoppingCart,
  Coffee,
  Building2,
  Landmark,
  Tags,
  Music,
  Minus,
  Square,
  Maximize2,
  X,
  Search,
  LogOut,
  Monitor,
  Power,
  Move,
  AlertTriangle,
} from 'lucide-react';
import { getDayClockInfo, getLowStockProductIds } from '../game/business';
import { formatINR } from '../game/economy';
import type { MusicTrackId, ShopCustomizationState, ShopSaveState } from '../game/types';
import { ManagementAppWindow } from './os/ManagementAppWindow';
import { MarketAppWindow } from './os/MarketAppWindow';
import {
  BankAppWindow,
  MusicPlayerAppWindow,
  PricingAppWindow,
  VendingAppWindow,
} from './os/UtilityOsApps';

export type OsAppId = 'market' | 'vending' | 'management' | 'bank' | 'pricing' | 'music';

interface ManagementComputerModalProps {
  shopState: ShopSaveState;
  musicPlaying: boolean;
  musicVolume: number;
  onMusicChange: (trackId: MusicTrackId, playing: boolean, volume: number) => void;
  onUpdateState: (nextState: ShopSaveState) => void;
  onPreviewCustomization: (preview: ShopCustomizationState | null) => void;
  onPlaceFurniture: (catalogId: string, nextState?: ShopSaveState) => void;
  onOpenLayoutMode: () => void;
  onToast: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
  onClose: () => void;
}

interface DesktopAppMeta {
  id: OsAppId;
  label: string;
  subtitle: string;
  accentClass: string;
  icon: React.ComponentType<{ className?: string }>;
}

const DESKTOP_APPS: DesktopAppMeta[] = [
  {
    id: 'market',
    label: 'MARKET',
    subtitle: 'Products, Fixtures, Paints, Floors, Tools & Vehicles',
    accentClass: 'bg-sky-500/20 border-sky-400/45 text-sky-300',
    icon: ShoppingCart,
  },
  {
    id: 'vending',
    label: 'VENDING MACHINE',
    subtitle: 'Sidewalk 24/7 beverage & snack units',
    accentClass: 'bg-amber-500/20 border-amber-400/45 text-amber-300',
    icon: Coffee,
  },
  {
    id: 'management',
    label: 'MANAGEMENT',
    subtitle: 'Licenses, Bills, Growth, Hiring & Storage',
    accentClass: 'bg-emerald-500/20 border-emerald-400/45 text-emerald-300',
    icon: Building2,
  },
  {
    id: 'bank',
    label: 'BANK',
    subtitle: 'Working capital credit line & loan repayments',
    accentClass: 'bg-indigo-500/20 border-indigo-400/45 text-indigo-300',
    icon: Landmark,
  },
  {
    id: 'pricing',
    label: 'PRICING',
    subtitle: 'Shelf retail margins & demand pricing',
    accentClass: 'bg-teal-500/20 border-teal-400/45 text-teal-300',
    icon: Tags,
  },
  {
    id: 'music',
    label: 'MUSIC PLAYER',
    subtitle: 'In-store ambient PA station & volume',
    accentClass: 'bg-violet-500/20 border-violet-400/45 text-violet-300',
    icon: Music,
  },
];

export const ManagementComputerModal: React.FC<ManagementComputerModalProps> = ({
  shopState,
  musicPlaying,
  musicVolume,
  onMusicChange,
  onUpdateState,
  onPreviewCustomization,
  onPlaceFurniture,
  onOpenLayoutMode,
  onToast,
  onClose,
}) => {
  const [activeApp, setActiveApp] = useState<OsAppId | null>(null);
  const [isMinimized, setIsMinimized] = useState(false);
  const [isMaximized, setIsMaximized] = useState(false);
  const [startMenuOpen, setStartMenuOpen] = useState(false);
  const [quickLaunch, setQuickLaunch] = useState('');
  const [previewModeId, setPreviewModeId] = useState<string | null>(null);

  const clockInfo = useMemo(() => getDayClockInfo(shopState.dayMinutes ?? 480), [shopState.dayMinutes]);
  const lowStockCount = useMemo(() => getLowStockProductIds(shopState.shelves).size, [shopState.shelves]);
  const currentTrackId: MusicTrackId = shopState.musicTrackId ?? 'none';

  const activeMeta = useMemo(
    () => DESKTOP_APPS.find((a) => a.id === activeApp) ?? null,
    [activeApp],
  );

  const filteredQuickApps = useMemo(() => {
    const q = quickLaunch.trim().toLowerCase();
    if (!q) return DESKTOP_APPS;
    return DESKTOP_APPS.filter(
      (a) => a.label.toLowerCase().includes(q) || a.subtitle.toLowerCase().includes(q),
    );
  }, [quickLaunch]);

  const openApp = (appId: OsAppId) => {
    if (previewModeId) {
      setPreviewModeId(null);
      onPreviewCustomization(null);
    }
    setActiveApp(appId);
    setIsMinimized(false);
    setStartMenuOpen(false);
  };

  const closeActiveWindow = () => {
    setPreviewModeId(null);
    onPreviewCustomization(null);
    setActiveApp(null);
    setIsMinimized(false);
    setIsMaximized(false);
  };

  const handleCloseComputer = () => {
    onPreviewCustomization(null);
    onClose();
  };

  const handleSelectTrack = (trackId: MusicTrackId, play: boolean) => {
    const nextState: ShopSaveState = { ...shopState, musicTrackId: trackId };
    onUpdateState(nextState);
    onMusicChange(trackId, play && trackId !== 'none', musicVolume);
  };

  const handleToggleMusicPlay = () => {
    const targetTrack: MusicTrackId = currentTrackId === 'none' ? 'chill_bazaar' : currentTrackId;
    const nextPlay = !musicPlaying;
    if (currentTrackId === 'none') {
      onUpdateState({ ...shopState, musicTrackId: targetTrack });
    }
    onMusicChange(targetTrack, nextPlay, musicVolume);
  };

  const handleMusicVolume = (vol: number) => {
    onMusicChange(currentTrackId, musicPlaying, vol);
  };

  return (
    <div
      className={`fixed inset-0 z-30 flex flex-col items-center ${
        previewModeId ? 'justify-center items-end pr-4 bg-transparent' : 'justify-center ui-scrim p-3 sm:p-5'
      } pointer-events-auto`}
    >
      {/* Top-Left / Top Outside Control Strip: ESC Leave Computer */}
      <div
        className={`w-full ${
          previewModeId ? 'max-w-2xl' : 'max-w-[1220px]'
        } flex items-center justify-between gap-3 mb-2 px-1 shrink-0`}
      >
        <button
          type="button"
          data-testid="leave-computer-btn"
          onClick={handleCloseComputer}
          className="ui-press bg-slate-950/92 hover:bg-slate-900 border border-white/20 text-slate-100 px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-2 shadow-lg cursor-pointer"
        >
          <span className="px-1.5 py-0.5 rounded bg-slate-800 border border-white/15 font-mono-num text-[10px] text-amber-300">
            ESC
          </span>
          <LogOut className="w-3.5 h-3.5 text-rose-400" />
          <span>Leave Computer</span>
        </button>

        <div className="hidden sm:flex items-center gap-3 px-3 py-1 rounded-lg bg-slate-950/88 border border-white/15 text-[11px] font-mono-num tabular-nums text-slate-300">
          <span className="font-display font-bold text-white">{shopState.shopName} Workstation</span>
          <span className="text-slate-600">|</span>
          <span>Lv.{shopState.level}</span>
          <span className="text-emerald-300 font-extrabold">{formatINR(shopState.moneyPaise)}</span>
        </div>
      </div>

      {/* Physical Monitor Frame */}
      <div
        data-testid="vexaro-retail-os"
        className={`anim-modal-enter relative flex flex-col rounded-2xl overflow-hidden border-2 border-slate-700/80 shadow-[0_24px_70px_rgba(0,0,0,0.8)] bg-[#0b1720] ${
          previewModeId ? 'w-full max-w-2xl h-[84vh]' : 'w-full max-w-[1220px] h-[84vh]'
        }`}
      >
        {/* Crisp Geometric Wallpaper Desktop Surface */}
        <div
          data-testid="vexaro-os-desktop"
          onClick={() => startMenuOpen && setStartMenuOpen(false)}
          className="relative flex-1 min-h-0 overflow-hidden select-none"
          style={{
            background:
              'radial-gradient(circle at 75% 22%, rgba(20, 184, 166, 0.24), transparent 44%), radial-gradient(circle at 22% 84%, rgba(14, 165, 233, 0.2), transparent 46%), linear-gradient(135deg, #09151d 0%, #0f2532 52%, #091923 100%)',
          }}
        >
          {/* Subtle Architectural Brand Watermark on Right Desktop Canvas */}
          <div className="pointer-events-none absolute right-10 bottom-8 text-right opacity-25">
            <div className="font-display text-3xl sm:text-4xl font-black tracking-[0.18em] text-teal-200">
              VEXARO OS
            </div>
            <div className="text-xs font-mono-num tracking-widest text-slate-300 mt-1">
              RETAIL WORKSTATION · {shopState.shopName.toUpperCase()}
            </div>
          </div>

          {/* Left-Side Vertical Desktop Icon Column (Matching Reference Layout) */}
          <div className="absolute left-4 top-4 bottom-4 w-28 flex flex-col gap-2.5 z-10 overflow-y-auto pr-1">
            {DESKTOP_APPS.map((app) => {
              const Icon = app.icon;
              const isOpen = activeApp === app.id;
              return (
                <button
                  key={app.id}
                  type="button"
                  data-testid={`desktop-app-${app.id}`}
                  onClick={() => openApp(app.id)}
                  className={`ui-press group flex flex-col items-center gap-1.5 p-2 rounded-xl border text-center cursor-pointer transition-colors ${
                    isOpen
                      ? 'bg-sky-500/20 border-sky-400/55 shadow-md'
                      : 'bg-slate-950/45 border-white/10 hover:bg-slate-900/75 hover:border-white/25'
                  }`}
                >
                  <div
                    className={`relative w-11 h-11 rounded-xl border flex items-center justify-center ${app.accentClass}`}
                  >
                    <Icon className="w-5 h-5" />
                    {app.id === 'market' && lowStockCount > 0 && (
                      <span
                        title={`${lowStockCount} low-stock SKU(s)`}
                        className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-amber-400 text-slate-950 font-mono-num text-[9px] font-black flex items-center justify-center"
                      >
                        {lowStockCount}
                      </span>
                    )}
                    {app.id === 'vending' && (shopState.vending?.pendingRevenuePaise ?? 0) > 0 && (
                      <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-emerald-400" />
                    )}
                  </div>
                  <span className="text-[10px] font-extrabold leading-tight tracking-wide text-slate-100 drop-shadow">
                    {app.label}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Quick Store Operations Summary Pill on Top-Right of Wallpaper when no maximized window */}
          {(!activeApp || isMinimized) && (
            <div className="hidden md:flex absolute right-6 top-6 z-10 flex-col gap-2.5 w-72">
              <div className="rounded-xl bg-slate-950/75 border border-white/15 p-4 space-y-2.5">
                <div className="flex items-center justify-between text-xs font-display font-extrabold text-white">
                  <span>Quick Store Snapshot</span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      shopState.isOpen
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35'
                        : 'bg-slate-800 text-slate-300 border border-white/10'
                    }`}
                  >
                    {shopState.isOpen ? 'OPEN' : 'CLOSED'}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs font-mono-num tabular-nums">
                  <div className="rounded-lg bg-black/35 border border-white/10 p-2.5">
                    <div className="text-[10px] text-slate-400">Cash Balance</div>
                    <div className="text-sm font-extrabold text-emerald-300 mt-0.5">
                      {formatINR(shopState.moneyPaise)}
                    </div>
                  </div>
                  <div className="rounded-lg bg-black/35 border border-white/10 p-2.5">
                    <div className="text-[10px] text-slate-400">Bank Loan</div>
                    <div className="text-sm font-extrabold text-amber-300 mt-0.5">
                      {formatINR(shopState.bank?.activeLoanPaise ?? 0)}
                    </div>
                  </div>
                </div>
                {lowStockCount > 0 && (
                  <button
                    type="button"
                    onClick={() => openApp('market')}
                    className="ui-press w-full py-1.5 px-2.5 rounded-lg bg-amber-500/15 border border-amber-400/35 text-amber-200 text-[11px] font-bold flex items-center justify-between cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5" /> {lowStockCount} Low-Stock SKU(s)
                    </span>
                    <span>Order →</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Active Floating / Maximized OS App Window */}
          {activeApp && !isMinimized && activeMeta && (
            <div
              data-testid={`os-window-${activeApp}`}
              onClick={(e) => e.stopPropagation()}
              className={`z-20 flex flex-col rounded-xl overflow-hidden bg-slate-950/95 border border-white/20 shadow-[0_18px_50px_rgba(0,0,0,0.72)] ${
                isMaximized || previewModeId
                  ? 'absolute inset-2'
                  : 'absolute top-3 right-3 bottom-3 left-36'
              }`}
            >
              {/* Window Title Bar (Minimize / Maximize / Close) */}
              <div className="h-10 px-3.5 bg-slate-900 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <activeMeta.icon className="w-4 h-4 text-sky-400 shrink-0" />
                  <span className="font-display text-xs font-extrabold tracking-wider text-white truncate">
                    {activeMeta.label}
                  </span>
                  <span className="hidden sm:inline text-[11px] text-slate-400 truncate">
                    — {activeMeta.subtitle}
                  </span>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    aria-label="Minimize window"
                    data-testid="os-win-minimize"
                    onClick={() => setIsMinimized(true)}
                    className="w-7 h-7 rounded-md hover:bg-white/10 text-slate-300 flex items-center justify-center cursor-pointer"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={isMaximized ? 'Restore window size' : 'Maximize window'}
                    data-testid="os-win-maximize"
                    onClick={() => setIsMaximized((v) => !v)}
                    className="w-7 h-7 rounded-md hover:bg-white/10 text-slate-300 flex items-center justify-center cursor-pointer"
                  >
                    {isMaximized ? <Square className="w-3 h-3" /> : <Maximize2 className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    aria-label="Close application window"
                    data-testid="os-win-close"
                    onClick={closeActiveWindow}
                    className="w-7 h-7 rounded-md hover:bg-rose-500/80 text-slate-200 flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Application Body */}
              {activeApp === 'market' && (
                <MarketAppWindow
                  shopState={shopState}
                  previewModeId={previewModeId}
                  onSetPreviewModeId={setPreviewModeId}
                  onUpdateState={onUpdateState}
                  onPreviewCustomization={onPreviewCustomization}
                  onPlaceFurniture={onPlaceFurniture}
                  onToast={onToast}
                />
              )}

              {activeApp === 'management' && (
                <ManagementAppWindow
                  shopState={shopState}
                  previewModeId={previewModeId}
                  onSetPreviewModeId={setPreviewModeId}
                  onUpdateState={onUpdateState}
                  onPreviewCustomization={onPreviewCustomization}
                  onPlaceFurniture={onPlaceFurniture}
                  onOpenLayoutMode={onOpenLayoutMode}
                  onToast={onToast}
                />
              )}

              {activeApp === 'pricing' && (
                <PricingAppWindow
                  shopState={shopState}
                  onUpdateState={onUpdateState}
                  onToast={onToast}
                />
              )}

              {activeApp === 'bank' && (
                <BankAppWindow
                  shopState={shopState}
                  onUpdateState={onUpdateState}
                  onToast={onToast}
                />
              )}

              {activeApp === 'vending' && (
                <VendingAppWindow
                  shopState={shopState}
                  onUpdateState={onUpdateState}
                  onToast={onToast}
                />
              )}

              {activeApp === 'music' && (
                <MusicPlayerAppWindow
                  activeTrackId={currentTrackId}
                  isPlaying={musicPlaying}
                  volume={musicVolume}
                  onSelectTrack={handleSelectTrack}
                  onTogglePlay={handleToggleMusicPlay}
                  onVolumeChange={handleMusicVolume}
                />
              )}
            </div>
          )}

          {/* Start Menu Pop-up */}
          {startMenuOpen && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute left-3 bottom-3 z-30 w-72 rounded-xl bg-slate-950/96 border border-white/20 shadow-2xl p-3 space-y-2"
            >
              <div className="px-2 py-1 text-[10px] font-extrabold uppercase tracking-wider text-sky-300 border-b border-white/10">
                VEXARO OS Programs
              </div>
              <div className="space-y-1">
                {filteredQuickApps.map((app) => {
                  const Icon = app.icon;
                  return (
                    <button
                      key={app.id}
                      type="button"
                      onClick={() => openApp(app.id)}
                      className="w-full px-2.5 py-2 rounded-lg hover:bg-white/10 text-left flex items-center gap-2.5 cursor-pointer"
                    >
                      <Icon className="w-4 h-4 text-sky-300 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-white">{app.label}</div>
                        <div className="text-[10px] text-slate-400 truncate">{app.subtitle}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
              <div className="pt-2 border-t border-white/10 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setStartMenuOpen(false);
                    onOpenLayoutMode();
                  }}
                  className="flex-1 ui-btn-subtle px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Move className="w-3 h-3" /> Layout Mode
                </button>
                <button
                  type="button"
                  onClick={handleCloseComputer}
                  className="ui-btn-subtle px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-rose-300 flex items-center gap-1 cursor-pointer"
                >
                  <Power className="w-3 h-3" /> Exit PC
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Bottom OS Taskbar */}
        <div
          data-testid="vexaro-os-taskbar"
          className="h-11 px-3 bg-[#060f16] border-t border-white/15 flex items-center justify-between gap-2 shrink-0 text-xs"
        >
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              data-testid="os-start-btn"
              onClick={() => setStartMenuOpen((v) => !v)}
              className={`ui-press px-3 py-1.5 rounded-lg font-display font-extrabold flex items-center gap-1.5 cursor-pointer shrink-0 ${
                startMenuOpen ? 'ui-btn-primary' : 'bg-slate-900 hover:bg-slate-800 border border-white/15 text-white'
              }`}
            >
              <Monitor className="w-3.5 h-3.5 text-teal-300" />
              <span>Start</span>
            </button>

            <div className="hidden sm:flex items-center relative w-44">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5" />
              <input
                type="text"
                value={quickLaunch}
                onFocus={() => setStartMenuOpen(true)}
                onChange={(e) => {
                  setQuickLaunch(e.target.value);
                  setStartMenuOpen(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && filteredQuickApps[0]) {
                    openApp(filteredQuickApps[0].id);
                    setQuickLaunch('');
                  }
                }}
                placeholder="Search apps..."
                aria-label="Search VEXARO OS apps"
                className="w-full bg-slate-900/90 border border-white/10 rounded-lg pl-8 pr-2 py-1 text-[11px] text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
              />
            </div>

            {activeMeta && (
              <button
                type="button"
                onClick={() => setIsMinimized((v) => !v)}
                className={`ui-press px-3 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 cursor-pointer truncate ${
                  isMinimized
                    ? 'bg-slate-900 border border-white/15 text-slate-300'
                    : 'bg-sky-500/20 border border-sky-400/50 text-sky-200'
                }`}
              >
                <activeMeta.icon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{activeMeta.label}</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-3 font-mono-num tabular-nums shrink-0">
            {musicPlaying && currentTrackId !== 'none' && (
              <button
                type="button"
                onClick={() => openApp('music')}
                className="hidden md:flex items-center gap-1.5 px-2 py-1 rounded bg-violet-500/20 border border-violet-400/35 text-[11px] font-bold text-violet-200 cursor-pointer"
              >
                <Music className="w-3 h-3" /> Radio ON
              </button>
            )}
            <span className="hidden sm:inline text-slate-400 text-[11px]">
              Day {shopState.dailyShift?.dayNumber ?? shopState.dailyObjectives.dayNumber} · {clockInfo.formattedTime}
            </span>
            <span className="px-2.5 py-1 rounded-md bg-emerald-500/20 border border-emerald-400/35 text-emerald-300 font-extrabold text-xs">
              {formatINR(shopState.moneyPaise)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
