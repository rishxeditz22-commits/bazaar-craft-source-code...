import React, { useEffect, useRef, useState } from 'react';
import {
  Volume2,
  VolumeX,
  Save,
  Users,
  Pause,
  Check,
  ChevronDown,
  ChevronUp,
  Target,
  RotateCw,
  Grid,
  Undo2,
  Redo2,
  PackageMinus,
  Monitor,
  Store,
  Truck,
  Receipt,
  AlertTriangle,
  Sun,
  Sunrise,
  Sunset,
  Moon,
  Sliders,
  Clock,
  Video,
  Cloud,
  CloudRain,
  Layers,
  Move,
} from 'lucide-react';
import { getDayClockInfo, getLowStockProductIds } from '../game/business';
import { getProductById } from '../game/catalog';
import { formatINR, formatStorageTypeLabel, getExpectedCashChangePaise } from '../game/economy';
import { areAllDailyObjectivesCompleted } from '../game/objectives';
import { getWeatherProfile } from '../game/weather';
import type {
  HoveredItemInspectorInfo,
  InteractionPromptInfo,
  LayoutPlacementInfo,
} from '../engine/SupermarketEngine';
import type { BoxState, CheckoutSession, ShopSaveState, WeatherType } from '../game/types';

export interface ToastItem {
  id: number;
  message: string;
  tone: 'info' | 'success' | 'warning';
}

interface FloatingDelta {
  id: number;
  deltaPaise: number;
}

interface GameHudProps {
  shopState: ShopSaveState;
  weather: WeatherType;
  playerFloor: number;
  overlayOpen?: boolean;
  prompt: InteractionPromptInfo | null;
  hoveredItem: HoveredItemInspectorInfo | null;
  heldBox: BoxState | null;
  activeCheckout: CheckoutSession | null;
  cctvActive: boolean;
  isMuted: boolean;
  roomCode: string;
  showObjectives: boolean;
  layoutInfo: LayoutPlacementInfo;
  canUndoLayout: boolean;
  canRedoLayout: boolean;
  toasts: ToastItem[];
  onCycleWeather: () => void;
  onToggleObjectives: () => void;
  onStartNextShiftObjectives: () => void;
  onToggleShopOpen: () => void;
  onToggleLayoutMode: () => void;
  onToggleCctv: () => void;
  onToggleGridSnap: () => void;
  onRotateGhost: () => void;
  onUndoLayout: () => void;
  onRedoLayout: () => void;
  onPackHovered: () => void;
  onOpenManagementPc: () => void;
  onOpenSettings: () => void;
  onEndDay: () => void;
  onToggleMute: () => void;
  onManualSave: () => void;
  onOpenMultiplayer: () => void;
  onOpenPause: () => void;
}

function renderPromptText(text: string): React.ReactNode {
  const tokens = text.split(/(\[[A-Za-z0-9/+\s–-]+\]|Press [A-Z]\b|Left Click\b|Right Click\b|Click\b)/g);
  return tokens.map((part, idx) => {
    if (!part) return null;
    if (/^\[[A-Za-z0-9/+\s–-]+\]$/.test(part)) {
      const inner = part.slice(1, -1);
      return (
        <kbd
          key={idx}
          className="inline-flex items-center justify-center px-1.5 py-0.5 mx-0.5 rounded bg-white/15 border border-white/25 shadow-[0_1px_0_rgba(0,0,0,0.45)] font-mono-num text-[10px] font-bold text-white"
        >
          {inner}
        </kbd>
      );
    }
    if (/^Press [A-Z]$/.test(part)) {
      const key = part.slice(-1);
      return (
        <span key={idx} className="inline-flex items-center gap-1">
          <span>Press</span>
          <kbd className="inline-flex items-center justify-center px-1.5 py-0.5 rounded bg-emerald-500/25 border border-emerald-400/45 font-mono-num text-[10px] font-bold text-emerald-200">
            {key}
          </kbd>
        </span>
      );
    }
    if (part === 'Click' || part === 'Left Click' || part === 'Right Click') {
      return (
        <kbd
          key={idx}
          className="inline-flex items-center justify-center px-1.5 py-0.5 mx-0.5 rounded bg-sky-500/25 border border-sky-400/45 font-mono-num text-[10px] font-bold text-sky-200"
        >
          {part}
        </kbd>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export const GameHud: React.FC<GameHudProps> = ({
  shopState,
  weather,
  playerFloor,
  overlayOpen = false,
  prompt,
  hoveredItem,
  heldBox,
  activeCheckout,
  cctvActive,
  isMuted,
  roomCode,
  showObjectives,
  layoutInfo,
  canUndoLayout,
  canRedoLayout,
  toasts,
  onCycleWeather,
  onToggleObjectives,
  onStartNextShiftObjectives,
  onToggleShopOpen,
  onToggleLayoutMode,
  onToggleCctv,
  onToggleGridSnap,
  onRotateGhost,
  onUndoLayout,
  onRedoLayout,
  onPackHovered,
  onOpenManagementPc,
  onOpenSettings,
  onEndDay,
  onToggleMute,
  onManualSave,
  onOpenMultiplayer,
  onOpenPause,
}) => {
  const heldProduct = heldBox ? getProductById(heldBox.productId) : null;
  const inTransitOrder = shopState.orders.find((o) => o.status === 'in_transit');
  const xpPct = Math.min(100, Math.round((shopState.xp / Math.max(1, shopState.xpToNext)) * 100));
  const daily = shopState.dailyObjectives;
  const doneCount = daily.objectives.filter((o) => o.claimed).length;
  const allObjectivesDone = areAllDailyObjectivesCompleted(daily);
  const lowStockCount = getLowStockProductIds(shopState.shelves).size;
  const clockInfo = getDayClockInfo(shopState.dayMinutes ?? 480);
  const weatherProfile = getWeatherProfile(weather);
  const WeatherIcon = weather === 'rainy' ? CloudRain : weather === 'overcast' ? Cloud : Sun;
  const floorLabel = playerFloor === -1 ? 'B1' : playerFloor >= 2 ? `F${playerFloor}` : null;

  const prevMoneyRef = useRef(shopState.moneyPaise);
  const [cashPulseKey, setCashPulseKey] = useState(0);
  const deltaSeqRef = useRef(1);
  const [floatingDeltas, setFloatingDeltas] = useState<FloatingDelta[]>([]);

  useEffect(() => {
    const diff = shopState.moneyPaise - prevMoneyRef.current;
    if (diff !== 0) {
      if (diff > 0) setCashPulseKey((k) => k + 1);
      const id = deltaSeqRef.current++;
      setFloatingDeltas((prev) => [...prev.slice(-3), { id, deltaPaise: diff }]);
      window.setTimeout(() => {
        setFloatingDeltas((prev) => prev.filter((d) => d.id !== id));
      }, 1450);
      prevMoneyRef.current = shopState.moneyPaise;
    }
  }, [shopState.moneyPaise]);

  const PhaseIcon =
    clockInfo.phase === 'morning'
      ? Sunrise
      : clockInfo.phase === 'day'
        ? Sun
        : clockInfo.phase === 'sunset'
          ? Sunset
          : Moon;

  return (
    <>
      {!overlayOpen && (
      <div className="fixed inset-0 z-20 pointer-events-none select-none">
        {/* TOP-LEFT: Compact Collapsible Tutorial / Objective Card [J] */}
        <div className="absolute top-3.5 left-3.5 w-[248px] max-w-[248px] flex flex-col gap-2">
          <section
            aria-label="Daily objectives"
            data-testid="hud-daily-objectives"
            className="vexaro-glass rounded-xl pointer-events-auto overflow-hidden"
          >
            <button
              type="button"
              tabIndex={-1}
              aria-expanded={showObjectives}
              aria-label="Toggle daily objectives"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleObjectives();
              }}
              className="ui-press w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-white/5 cursor-pointer"
            >
              <span className="flex items-center gap-1.5 min-w-0">
                <Target className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="font-display text-xs font-extrabold text-white tracking-tight truncate">
                  {shopState.shopName} · Objectives
                </span>
                <kbd className="px-1 py-0.2 rounded bg-white/10 border border-white/20 font-mono-num text-[9px] font-bold text-slate-200">
                  J
                </kbd>
              </span>
              <span className="flex items-center gap-1 shrink-0">
                <span className="font-mono-num text-[11px] font-bold text-emerald-300 tabular-nums">
                  {doneCount}/{daily.objectives.length}
                </span>
                {showObjectives ? (
                  <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                )}
              </span>
            </button>

            {showObjectives && (
              <div className="px-3 pb-2.5 pt-1.5 space-y-2 border-t border-white/10">
                {daily.objectives.map((obj) => {
                  const pct = Math.min(100, Math.round((obj.progress / Math.max(1, obj.target)) * 100));
                  const progressLabel =
                    obj.type === 'earn_revenue'
                      ? `${formatINR(obj.progress)}/${formatINR(obj.target)}`
                      : `${obj.progress}/${obj.target}`;
                  return (
                    <div key={obj.id}>
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span
                          className={`font-semibold truncate ${
                            obj.claimed ? 'text-emerald-300 line-through' : 'text-slate-100'
                          }`}
                        >
                          {obj.title}
                        </span>
                        <span
                          className={`font-mono-num text-[10px] shrink-0 flex items-center gap-0.5 font-bold tabular-nums ${
                            obj.claimed ? 'text-emerald-300' : 'text-slate-300'
                          }`}
                        >
                          {obj.claimed && <Check className="w-3 h-3" />}
                          {progressLabel}
                        </span>
                      </div>
                      <div className="mt-1 h-1 w-full bg-white/10 rounded-full overflow-hidden">
                        <div
                          className={`h-full transition-[width] duration-200 rounded-full ${
                            obj.claimed ? 'bg-emerald-400' : 'bg-amber-400'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}

                {allObjectivesDone && (
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="hud-next-shift-btn"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onStartNextShiftObjectives();
                    }}
                    className="ui-press ui-btn-primary w-full py-1.5 px-2.5 rounded-lg text-[11px] font-bold cursor-pointer whitespace-nowrap"
                  >
                    Start Day {daily.dayNumber + 1} Objectives
                  </button>
                )}
              </div>
            )}
          </section>

          {(inTransitOrder || lowStockCount > 0) && (
            <div className="vexaro-glass rounded-xl px-3 py-1.5 pointer-events-auto flex flex-col gap-1 text-[11px]">
              {inTransitOrder && (
                <div className="flex items-center gap-1.5 text-sky-300 font-semibold">
                  <Truck className="w-3.5 h-3.5 shrink-0" />
                  <span>Delivery truck arriving...</span>
                </div>
              )}
              {lowStockCount > 0 && (
                <div
                  data-testid="hud-low-stock-alert"
                  className="flex items-center justify-between gap-2 text-amber-300 font-semibold"
                >
                  <span className="flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>{lowStockCount} low-stock SKU{lowStockCount > 1 ? 's' : ''}</span>
                  </span>
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onOpenManagementPc();
                    }}
                    className="underline text-amber-200 hover:text-white font-bold cursor-pointer"
                  >
                    Order
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* TOP-RIGHT: Compact Status Pill (Level, Cash ₹, Day & Clock, OPEN/CLOSED) + Utility Icons */}
        <div className="absolute top-3.5 right-3.5 flex flex-col items-end gap-2">
          <div className="flex items-center gap-2 pointer-events-auto flex-wrap justify-end">
            <div
              data-testid="hud-status-pill"
              className="vexaro-glass rounded-xl px-3 py-1.5 flex items-center gap-3 whitespace-nowrap relative"
            >
              {/* Store OPEN/CLOSED Switch */}
              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-open-toggle"
                aria-label={shopState.isOpen ? 'Close store to customers' : 'Open store to customers'}
                title="Click to toggle store OPEN / CLOSED"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleShopOpen();
                }}
                className={`ui-press inline-flex items-center gap-1 text-[11px] font-extrabold tracking-wider px-2 py-0.5 rounded-md border cursor-pointer ${
                  shopState.isOpen
                    ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-300 hover:bg-emerald-500/30'
                    : 'bg-rose-500/20 border-rose-400/45 text-rose-300 hover:bg-rose-500/30'
                }`}
              >
                <Store className="w-3 h-3 shrink-0" />
                <span data-testid="shop-open-status">{shopState.isOpen ? 'OPEN' : 'CLOSED'}</span>
              </button>

              {/* Level + Micro XP Bar */}
              <div className="flex flex-col min-w-[54px]" title={`${shopState.xp}/${shopState.xpToNext} XP`}>
                <div className="flex items-center justify-between gap-1.5 text-[11px] font-mono-num font-bold text-slate-200 tabular-nums leading-none">
                  <span>Lv.{shopState.level}</span>
                  {floorLabel && (
                    <span
                      data-testid="hud-floor-badge"
                      className="text-[10px] text-violet-300 font-extrabold flex items-center gap-0.5"
                    >
                      <Layers className="w-2.5 h-2.5" />
                      {floorLabel}
                    </span>
                  )}
                </div>
                <div className="mt-1 h-1 w-full bg-white/10 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-400 transition-[width] duration-200 rounded-full"
                    style={{ width: `${xpPct}%` }}
                  />
                </div>
              </div>

              <span className="h-5 w-px bg-white/15" aria-hidden="true" />

              {/* Cash ₹ */}
              <div className="relative flex items-center">
                <span
                  key={cashPulseKey}
                  data-testid="hud-money"
                  className={`font-mono-num text-base font-extrabold text-emerald-300 leading-none tabular-nums ${
                    cashPulseKey > 0 ? 'anim-cash-pop' : ''
                  }`}
                >
                  {formatINR(shopState.moneyPaise)}
                </span>
                <div className="absolute left-0 top-6 pointer-events-none flex flex-col gap-0.5">
                  {floatingDeltas.map((d) => (
                    <span
                      key={d.id}
                      className={`anim-float-delta font-mono-num text-xs font-extrabold tabular-nums drop-shadow ${
                        d.deltaPaise >= 0 ? 'text-emerald-300' : 'text-rose-300'
                      }`}
                    >
                      {d.deltaPaise >= 0 ? '+' : ''}
                      {formatINR(d.deltaPaise)}
                    </span>
                  ))}
                </div>
              </div>

              <span className="h-5 w-px bg-white/15" aria-hidden="true" />

              {/* Day & Clock */}
              <div data-testid="hud-day-clock" className="flex items-center gap-1.5">
                <PhaseIcon
                  className={`w-3.5 h-3.5 shrink-0 ${
                    clockInfo.phase === 'night'
                      ? 'text-indigo-300'
                      : clockInfo.phase === 'sunset'
                        ? 'text-amber-300'
                        : 'text-amber-200'
                  }`}
                />
                <span className="font-mono-num text-xs font-bold text-white tabular-nums">
                  Day {shopState.dailyShift?.dayNumber ?? daily.dayNumber} · {clockInfo.formattedTime}
                </span>
              </div>

              {/* Compact Weather Cycle */}
              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-weather-toggle"
                title={`Weather: ${weatherProfile.shortLabel} (click to cycle)`}
                aria-label={`Weather ${weatherProfile.shortLabel}`}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onCycleWeather();
                }}
                className="ui-press p-1 rounded-md bg-white/10 hover:bg-white/20 text-slate-100 cursor-pointer"
              >
                <WeatherIcon
                  className={`w-3.5 h-3.5 ${
                    weather === 'rainy'
                      ? 'text-sky-300'
                      : weather === 'overcast'
                        ? 'text-slate-300'
                        : 'text-amber-300'
                  }`}
                />
              </button>
            </div>

            {/* Compact Utility Action Icons */}
            <div className="vexaro-glass rounded-xl p-1 flex items-center gap-1">
              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-open-pc-btn"
                title="Open VEXARO OS [Tab]"
                aria-label="Open VEXARO OS"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onOpenManagementPc();
                }}
                className="ui-press h-7 px-2 rounded-lg hover:bg-white/15 text-[11px] font-bold text-sky-300 flex items-center gap-1 cursor-pointer"
              >
                <Monitor className="w-3.5 h-3.5" />
                <span className="hidden lg:inline">OS</span>
              </button>
              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-layout-toggle"
                title="Layout Editing Mode [B]"
                aria-label="Toggle layout mode"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleLayoutMode();
                }}
                className={`ui-press h-7 px-2 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                  layoutInfo.active ? 'ui-btn-primary' : 'hover:bg-white/15 text-slate-200'
                }`}
              >
                <Move className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-cctv-toggle"
                title="CCTV Security Feed [C]"
                aria-label="Toggle CCTV"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleCctv();
                }}
                className={`ui-press h-7 px-2 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                  cctvActive ? 'bg-rose-500/30 text-rose-200' : 'hover:bg-white/15 text-slate-200'
                }`}
              >
                <Video className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-end-day-btn"
                title="End Day Summary"
                aria-label="End day"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onEndDay();
                }}
                className="ui-press h-7 px-2 rounded-lg hover:bg-white/15 text-amber-300 flex items-center cursor-pointer"
              >
                <Clock className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-settings-btn"
                title="Settings & Graphics"
                aria-label="Settings"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onOpenSettings();
                }}
                className="ui-press h-7 px-2 rounded-lg hover:bg-white/15 text-slate-200 flex items-center cursor-pointer"
              >
                <Sliders className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                tabIndex={-1}
                aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
                title={isMuted ? 'Unmute [M]' : 'Mute [M]'}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleMute();
                }}
                className="ui-press h-7 px-2 rounded-lg hover:bg-white/15 text-slate-200 flex items-center cursor-pointer"
              >
                {isMuted ? <VolumeX className="w-3.5 h-3.5 text-rose-400" /> : <Volume2 className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                tabIndex={-1}
                aria-label="Save game"
                title="Save Game [F5]"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onManualSave();
                }}
                className="ui-press h-7 px-2 rounded-lg hover:bg-white/15 text-emerald-300 flex items-center cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                tabIndex={-1}
                aria-label="Co-op multiplayer room"
                title={roomCode ? `Room ${roomCode}` : 'Co-op Multiplayer'}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onOpenMultiplayer();
                }}
                className={`ui-press h-7 px-2 rounded-lg hover:bg-white/15 flex items-center gap-1 cursor-pointer ${
                  roomCode ? 'text-emerald-300 font-bold' : 'text-slate-200'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                {roomCode && <span className="font-mono-num text-[10px]">{roomCode}</span>}
              </button>
              <button
                type="button"
                tabIndex={-1}
                aria-label="Pause game"
                title="Pause [Esc]"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onOpenPause();
                }}
                className="ui-press h-7 px-2 rounded-lg hover:bg-white/15 text-slate-200 flex items-center cursor-pointer"
              >
                <Pause className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Active Checkout Live Chip (only visible when serving a customer) */}
          {activeCheckout && (() => {
            const scannedCount = activeCheckout.items.filter((i) => i.scanned).length;
            const totalCount = activeCheckout.items.length;
            const allDone = activeCheckout.allScanned || scannedCount >= totalCount;
            const changeDue = getExpectedCashChangePaise(activeCheckout);
            const changeGiven = activeCheckout.changeGivenPaise ?? 0;
            return (
              <div
                data-testid="hud-billing-status"
                className="px-3 py-1 rounded-lg bg-amber-500/95 text-slate-950 text-[11px] font-extrabold border border-amber-300/70 whitespace-nowrap shadow flex items-center gap-1.5 pointer-events-auto"
              >
                <Receipt className="w-3.5 h-3.5 shrink-0" />
                <span className="font-mono-num tabular-nums">
                  {!allDone
                    ? `Scan Belt (${scannedCount}/${totalCount}) · ${formatINR(activeCheckout.scannedTotalPaise)}`
                    : activeCheckout.paymentMethod === 'cash'
                      ? `Cash Change ${formatINR(changeGiven)}/${formatINR(changeDue)}`
                      : `Card POS ${formatINR(activeCheckout.scannedTotalPaise)} · Enter "${activeCheckout.cardInputText || '—'}"`}
                </span>
              </div>
            );
          })()}
        </div>

        {/* CENTER CROSSHAIR: Tiny Single Dot */}
        {!cctvActive && (
          <div
            data-testid="hud-crosshair"
            className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          >
            <span
              className={`block w-1 h-1 rounded-full transition-colors duration-100 shadow-[0_0_0_1px_rgba(2,6,23,0.75)] ${
                layoutInfo.active
                  ? layoutInfo.valid
                    ? 'bg-sky-400'
                    : 'bg-rose-500'
                  : prompt
                    ? 'bg-emerald-400'
                    : 'bg-white'
              }`}
            />
          </div>
        )}

        {/* Compact Stock Inspector Card beside crosshair */}
        {hoveredItem && !layoutInfo.active && !cctvActive && (
          <div
            data-testid="hud-item-inspector"
            className="anim-prompt-enter fixed left-[53%] top-[44%] -translate-y-1/2 w-[224px] vexaro-glass rounded-xl px-3 py-2 pointer-events-none"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-display text-xs font-extrabold text-white truncate">
                {hoveredItem.title}
              </span>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-300 shrink-0">
                {hoveredItem.source === 'shelf' ? 'Display' : 'Box'}
              </span>
            </div>
            <div className="mt-1 grid grid-cols-2 gap-x-2 gap-y-0.5 text-[11px] font-mono-num tabular-nums">
              <div className="text-slate-400">Stock</div>
              <div className="text-right font-bold text-white">
                {hoveredItem.capacity !== undefined
                  ? `${hoveredItem.stockCount}/${hoveredItem.capacity}`
                  : `${hoveredItem.stockCount} pcs`}
              </div>
              <div className="text-slate-400">Retail</div>
              <div className="text-right font-bold text-emerald-300">
                {formatINR(hoveredItem.retailPricePaise)}
              </div>
              <div className="text-slate-400">Margin</div>
              <div className={`text-right font-bold ${hoveredItem.profitPaise >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                {hoveredItem.profitPaise >= 0 ? '+' : ''}
                {formatINR(hoveredItem.profitPaise)} ({hoveredItem.marginPct}%)
              </div>
            </div>
          </div>
        )}

        {/* Subtle Contextual Action / Key Prompt */}
        {prompt && !cctvActive && (
          <div
            data-testid="hud-prompt"
            className="anim-prompt-enter fixed left-1/2 top-[56%] -translate-x-1/2 w-max max-w-[90vw] vexaro-glass rounded-xl px-3.5 py-2 text-center"
          >
            <div className="text-xs font-bold text-white flex items-center justify-center gap-1 flex-wrap">
              {renderPromptText(prompt.text)}
            </div>
            {prompt.subtext && (
              <div className="text-[11px] text-slate-300 mt-0.5 flex items-center justify-center gap-1 flex-wrap">
                {renderPromptText(prompt.subtext)}
              </div>
            )}
          </div>
        )}

        {/* CCTV Security Camera Feed Overlay */}
        {cctvActive && (
          <div data-testid="hud-cctv-overlay" className="fixed inset-0 pointer-events-none">
            <div className="absolute inset-6 border border-white/15 rounded-2xl" />
            <div className="fixed bottom-4 left-1/2 -translate-x-1/2 vexaro-glass border-rose-400/40 rounded-xl px-3.5 py-1.5 pointer-events-auto flex items-center gap-3">
              <div className="flex items-center gap-2 text-xs font-mono-num font-bold text-white">
                <span className="w-2 h-2 rounded-full bg-rose-500" />
                <span className="text-rose-300 tracking-wider">REC</span>
                <span className="text-slate-400">·</span>
                <span>CAM-01 SALES FLOOR</span>
                <span className="text-slate-400">·</span>
                <span className="text-emerald-300 tabular-nums">{clockInfo.formattedTime}</span>
              </div>
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleCctv();
                }}
                className="ui-press ui-btn-secondary px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer flex items-center gap-1"
              >
                {renderPromptText('[C] Exit CCTV')}
              </button>
            </div>
          </div>
        )}

        {/* Layout Editing Mode Bottom Control Dock */}
        {layoutInfo.active && (
          <div
            data-testid="layout-mode-bar"
            className="anim-modal-enter fixed bottom-3.5 left-1/2 -translate-x-1/2 w-max max-w-[96vw] vexaro-glass border-emerald-400/40 rounded-xl px-3.5 py-2 pointer-events-auto flex items-center justify-center gap-2 whitespace-nowrap overflow-x-auto"
          >
            <div className="flex items-center gap-2 pr-2 border-r border-white/15">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-300">
                {layoutInfo.mode === 'browse'
                  ? 'Select Fixture'
                  : layoutInfo.mode === 'placing_new'
                    ? 'Placing New'
                    : 'Moving'}
              </span>
              {layoutInfo.fixtureName && (
                <span className="text-xs font-bold text-white max-w-[150px] truncate">
                  {layoutInfo.fixtureName}
                </span>
              )}
              {(layoutInfo.mode === 'moving' || layoutInfo.mode === 'placing_new') && (
                <span
                  className={`font-mono-num text-[11px] font-bold px-1.5 py-0.5 rounded border tabular-nums ${
                    layoutInfo.valid
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                      : 'bg-rose-500/20 text-rose-300 border-rose-400/40'
                  }`}
                >
                  {layoutInfo.rotationDeg}° · {layoutInfo.valid ? 'OK' : 'BLOCKED'}
                </span>
              )}
            </div>

            <button
              type="button"
              tabIndex={-1}
              data-testid="layout-snap-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleGridSnap();
              }}
              className={`ui-press px-2 py-1 rounded-lg text-[11px] font-bold border flex items-center gap-1 cursor-pointer ${
                layoutInfo.gridSnap ? 'bg-sky-500/25 border-sky-400/45 text-sky-200' : 'ui-btn-subtle'
              }`}
            >
              <Grid className="w-3 h-3" />
              <span>Snap [Z]</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              data-testid="layout-rotate-btn"
              disabled={layoutInfo.mode === 'browse'}
              onClick={(e) => {
                e.currentTarget.blur();
                onRotateGhost();
              }}
              className={`ui-press px-2 py-1 rounded-lg text-[11px] font-bold border flex items-center gap-1 ${
                layoutInfo.mode === 'browse'
                  ? 'ui-btn-subtle opacity-45 cursor-not-allowed'
                  : 'ui-btn-secondary cursor-pointer'
              }`}
            >
              <RotateCw className="w-3 h-3" />
              <span>Rotate [R]</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              data-testid="layout-undo-btn"
              disabled={!canUndoLayout}
              onClick={(e) => {
                e.currentTarget.blur();
                onUndoLayout();
              }}
              className={`ui-press px-2 py-1 rounded-lg text-[11px] font-bold border flex items-center gap-1 ${
                canUndoLayout ? 'ui-btn-secondary cursor-pointer' : 'ui-btn-subtle opacity-45 cursor-not-allowed'
              }`}
            >
              <Undo2 className="w-3 h-3" />
              <span>Undo</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              data-testid="layout-redo-btn"
              disabled={!canRedoLayout}
              onClick={(e) => {
                e.currentTarget.blur();
                onRedoLayout();
              }}
              className={`ui-press px-2 py-1 rounded-lg text-[11px] font-bold border flex items-center gap-1 ${
                canRedoLayout ? 'ui-btn-secondary cursor-pointer' : 'ui-btn-subtle opacity-45 cursor-not-allowed'
              }`}
            >
              <Redo2 className="w-3 h-3" />
              <span>Redo</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              data-testid="layout-pack-btn"
              disabled={!layoutInfo.canPackHovered}
              onClick={(e) => {
                e.currentTarget.blur();
                onPackHovered();
              }}
              className={`ui-press px-2 py-1 rounded-lg text-[11px] font-bold border flex items-center gap-1 ${
                layoutInfo.canPackHovered
                  ? 'bg-amber-500/20 hover:bg-amber-500/30 border-amber-400/45 text-amber-200 cursor-pointer'
                  : 'ui-btn-subtle opacity-45 cursor-not-allowed'
              }`}
            >
              <PackageMinus className="w-3 h-3" />
              <span>Pack [Del]</span>
            </button>
          </div>
        )}

        {/* Slim Bottom Keybind Bar OR Held Box Status */}
        {!cctvActive && !layoutInfo.active && heldBox && heldProduct ? (
          <div className="anim-modal-enter fixed bottom-3.5 left-1/2 -translate-x-1/2 w-max max-w-[94vw] vexaro-glass border-amber-400/40 rounded-xl px-4 py-1.5 text-center">
            <div className="text-xs font-extrabold text-amber-300 flex items-center justify-center gap-2 flex-wrap">
              <span>
                {heldBox.quantity === 0 ? 'Empty Carton: ' : 'Carrying: '}
                {heldProduct.name} ·{' '}
                <span className="font-mono-num tabular-nums">
                  {heldBox.quantity}/{heldBox.maxQuantity}
                </span>
              </span>
              <span className="text-[10px] text-slate-300">
                ({formatStorageTypeLabel(heldProduct.storageType)})
              </span>
            </div>
            <div className="text-[11px] text-slate-300 mt-0.5 flex items-center justify-center gap-1 flex-wrap">
              {renderPromptText(
                heldBox.quantity === 0
                  ? '[G] Throw · Aim at Outdoor Green Scrap Bin to Recycle (+₹15)'
                  : '[Click / E] Restock · [F] Box Flaps · [G] Throw Box',
              )}
            </div>
          </div>
        ) : (
          !cctvActive &&
          !layoutInfo.active && (
            <div
              data-testid="hud-keybinds-bar"
              className="fixed bottom-3.5 left-1/2 -translate-x-1/2 w-max max-w-[95vw] vexaro-glass rounded-xl px-3.5 py-1.5 text-[11px] font-semibold text-slate-200 flex items-center gap-1.5 flex-wrap justify-center"
            >
              {renderPromptText(
                '[WASD] Move · [Shift] Sprint · [E] Interact · [Tab] VEXARO OS · [B] Layout · [C] CCTV · [J] Objectives',
              )}
            </div>
          )
        )}
      </div>
      )}

      {/* Toast Notifications */}
      <div className="fixed top-16 right-3.5 z-40 flex flex-col gap-1.5 items-end max-w-sm pointer-events-none select-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`anim-toast-enter px-3.5 py-2 rounded-xl text-xs font-bold shadow-lg border ${
              t.tone === 'success'
                ? 'bg-emerald-950/90 border-emerald-400/45 text-emerald-200'
                : t.tone === 'warning'
                  ? 'bg-rose-950/90 border-rose-400/45 text-rose-200'
                  : 'vexaro-glass text-slate-100'
            }`}
          >
            {t.message}
          </div>
        ))}
      </div>
    </>
  );
};
