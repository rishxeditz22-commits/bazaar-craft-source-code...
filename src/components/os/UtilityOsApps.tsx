import React, { useMemo, useState } from 'react';
import {
  Search,
  RotateCcw,
  Plus,
  Minus,
  Landmark,
  Coins,
  Coffee,
  Music,
  Play,
  Pause,
  Square,
  Volume2,
  Package,
} from 'lucide-react';
import { MUSIC_TRACKS_CATALOG, PRODUCT_CATALOG } from '../../game/catalog';
import {
  VENDING_MACHINE_COSTS_PAISE,
  VENDING_RESTOCK_COST_PAISE,
  buyVendingMachineUnit,
  collectVendingRevenue,
  evaluatePriceDemand,
  getBankCreditLimitPaise,
  getEffectiveSellPricePaise,
  repayBankLoan,
  restockVendingMachines,
  setProductRetailPrice,
  takeBankLoan,
} from '../../game/business';
import { formatINR } from '../../game/economy';
import type { MusicTrackId, ProductDef, ShopSaveState } from '../../game/types';

/* -------------------------------------------------------------------------- */
/* PRICING APP                                                                */
/* -------------------------------------------------------------------------- */
export const PricingAppWindow: React.FC<{
  shopState: ShopSaveState;
  onUpdateState: (next: ShopSaveState) => void;
  onToast: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ shopState, onUpdateState, onToast }) => {
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return PRODUCT_CATALOG.filter((p) => {
      if (!q) return true;
      return p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q);
    });
  }, [search]);

  const adjustPrice = (product: ProductDef, nextPaise: number) => {
    onUpdateState(setProductRetailPrice(shopState, product.id, nextPaise));
  };

  const resetPrice = (product: ProductDef) => {
    const next = { ...(shopState.customPrices ?? {}) };
    delete next[product.id];
    onUpdateState({ ...shopState, customPrices: next });
    onToast(`Reset ${product.name} to market price.`, 'info');
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="px-4 py-3 border-b border-white/10 bg-slate-900/50 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="text-xs text-slate-300">
          Set shelf prices per SKU. Competitive pricing increases traffic; steep markups lower buy probability.
        </div>
        <div className="relative w-56">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search SKUs..."
            aria-label="Search pricing SKUs"
            className="ui-input w-full pl-8 pr-2.5 py-1 rounded-lg text-xs"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 grid grid-cols-1 md:grid-cols-2 gap-3 content-start">
        {filtered.map((p) => {
          const locked = p.unlockLevel > shopState.level;
          const eff = getEffectiveSellPricePaise(p.sellPricePaise, p.category, shopState, p.id);
          const ev = evaluatePriceDemand(p.unitCostPaise, p.sellPricePaise, eff);
          const hasCustom = typeof shopState.customPrices?.[p.id] === 'number';
          return (
            <div
              key={p.id}
              className={`p-3.5 rounded-xl border flex flex-col justify-between gap-2.5 ${
                locked ? 'ui-card-muted opacity-60' : 'ui-card'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-display text-sm font-bold text-white truncate">{p.name}</div>
                  <div className="font-mono-num text-[11px] text-slate-400 tabular-nums mt-0.5">
                    Cost {formatINR(p.unitCostPaise)} · Market {formatINR(p.sellPricePaise)} · Margin {ev.marginPct}%
                  </div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                    ev.demandLabel === 'High Demand'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : ev.demandLabel === 'Fair'
                        ? 'bg-sky-500/20 text-sky-300'
                        : 'bg-rose-500/20 text-rose-300'
                  }`}
                >
                  {ev.demandLabel}
                </span>
              </div>

              {!locked && (
                <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => adjustPrice(p, eff - 500)}
                      className="ui-press ui-btn-subtle px-2 py-1 rounded-lg text-xs font-bold flex items-center gap-0.5 cursor-pointer"
                    >
                      <Minus className="w-3 h-3" /> ₹5
                    </button>
                    <span className="font-mono-num text-sm font-extrabold text-emerald-300 min-w-[64px] text-center tabular-nums">
                      {formatINR(eff)}
                    </span>
                    <button
                      type="button"
                      onClick={() => adjustPrice(p, eff + 500)}
                      className="ui-press ui-btn-subtle px-2 py-1 rounded-lg text-xs font-bold flex items-center gap-0.5 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" /> ₹5
                    </button>
                  </div>
                  {hasCustom && (
                    <button
                      type="button"
                      onClick={() => resetPrice(p)}
                      className="ui-press ui-btn-subtle px-2 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" /> Reset
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* BANK APP                                                                   */
/* -------------------------------------------------------------------------- */
export const BankAppWindow: React.FC<{
  shopState: ShopSaveState;
  onUpdateState: (next: ShopSaveState) => void;
  onToast: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ shopState, onUpdateState, onToast }) => {
  const bank = shopState.bank ?? { activeLoanPaise: 0, totalBorrowedPaise: 0, totalRepaidPaise: 0 };
  const creditLimit = getBankCreditLimitPaise(shopState.level);
  const availableCredit = Math.max(0, creditLimit - bank.activeLoanPaise);

  const handleBorrow = (principalPaise: number) => {
    const res = takeBankLoan(shopState, principalPaise);
    if (!res.ok) {
      onToast(res.error, 'warning');
      return;
    }
    onUpdateState(res.state);
    onToast(`Borrowed ${formatINR(principalPaise)} (Total due +10% fee: ${formatINR(res.dueWithFeePaise)}).`, 'success');
  };

  const handleRepay = (amountPaise: number) => {
    const res = repayBankLoan(shopState, amountPaise);
    if (!res.ok) {
      onToast(res.error, 'warning');
      return;
    }
    onUpdateState(res.state);
    onToast(`Repaid ${formatINR(res.paidPaise)} toward store credit line!`, 'success');
  };

  return (
    <div className="flex-1 overflow-y-auto p-5 space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 font-mono-num tabular-nums">
        <div className="ui-card rounded-xl p-4">
          <div className="text-[11px] text-slate-400">Cash on Hand</div>
          <div className="text-xl font-extrabold text-emerald-300 mt-1">{formatINR(shopState.moneyPaise)}</div>
        </div>
        <div className="ui-card rounded-xl p-4">
          <div className="text-[11px] text-slate-400">Active Loan Balance</div>
          <div className="text-xl font-extrabold text-amber-300 mt-1">{formatINR(bank.activeLoanPaise)}</div>
        </div>
        <div className="ui-card rounded-xl p-4">
          <div className="text-[11px] text-slate-400">Store Lv.{shopState.level} Credit Line</div>
          <div className="text-xl font-extrabold text-sky-300 mt-1">{formatINR(creditLimit)}</div>
          <div className="text-[10px] text-slate-400 mt-0.5">Available headroom: {formatINR(availableCredit)}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="ui-card rounded-xl p-4 space-y-3">
          <div className="flex items-center gap-2 font-display text-sm font-extrabold text-white">
            <Landmark className="w-4 h-4 text-sky-400" /> Working Capital Loans (+10% Fee)
          </div>
          <p className="text-xs text-slate-300">
            Instant store expansion or stock liquidity. Credit limit grows by ₹1,000 per Store Level.
          </p>
          <div className="flex flex-wrap gap-2">
            {[25000, 50000, 100000].map((amt) => (
              <button
                key={amt}
                type="button"
                data-testid={`bank-borrow-${amt}`}
                onClick={() => handleBorrow(amt)}
                className="ui-press ui-btn-primary px-3 py-2 rounded-xl text-xs font-mono-num tabular-nums cursor-pointer"
              >
                Borrow {formatINR(amt)}
              </button>
            ))}
          </div>
        </div>

        <div className="ui-card rounded-xl p-4 space-y-3">
          <div className="flex items-center gap-2 font-display text-sm font-extrabold text-white">
            <Coins className="w-4 h-4 text-emerald-400" /> Repay Balance
          </div>
          <p className="text-xs text-slate-300">
            Lifetime borrowed: {formatINR(bank.totalBorrowedPaise)} · Repaid: {formatINR(bank.totalRepaidPaise)}
          </p>
          <div className="flex flex-wrap gap-2">
            {[25000, 50000].map((amt) => (
              <button
                key={amt}
                type="button"
                disabled={bank.activeLoanPaise <= 0}
                onClick={() => handleRepay(amt)}
                className="ui-press ui-btn-secondary px-3 py-2 rounded-xl text-xs font-mono-num tabular-nums cursor-pointer disabled:opacity-45"
              >
                Pay {formatINR(amt)}
              </button>
            ))}
            <button
              type="button"
              data-testid="bank-repay-full"
              disabled={bank.activeLoanPaise <= 0}
              onClick={() => handleRepay(bank.activeLoanPaise)}
              className="ui-press ui-btn-primary px-3 py-2 rounded-xl text-xs cursor-pointer disabled:opacity-45"
            >
              Pay Full Balance
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* VENDING MACHINE APP                                                        */
/* -------------------------------------------------------------------------- */
export const VendingAppWindow: React.FC<{
  shopState: ShopSaveState;
  onUpdateState: (next: ShopSaveState) => void;
  onToast: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ shopState, onUpdateState, onToast }) => {
  const v = shopState.vending ?? {
    machineCount: 0,
    stockUnits: 0,
    maxStockUnits: 0,
    pendingRevenuePaise: 0,
    totalEarnedPaise: 0,
  };
  const nextCost = VENDING_MACHINE_COSTS_PAISE[v.machineCount] ?? null;

  const handleInstall = () => {
    const res = buyVendingMachineUnit(shopState);
    if (!res.ok) {
      onToast(res.error, 'warning');
      return;
    }
    onUpdateState(res.state);
    onToast(`Installed Vending Machine #${res.machineCount} outside entrance!`, 'success');
  };

  const handleRestock = () => {
    const res = restockVendingMachines(shopState);
    if (!res.ok) {
      onToast(res.error, 'warning');
      return;
    }
    onUpdateState(res.state);
    onToast(`Restocked ${res.addedUnits} snacks & beverages into vending units!`, 'success');
  };

  const handleCollect = () => {
    const res = collectVendingRevenue(shopState);
    if (!res.ok) {
      onToast(res.error, 'warning');
      return;
    }
    onUpdateState(res.state);
    onToast(`Collected ${formatINR(res.collectedPaise)} from sidewalk vending machines!`, 'success');
  };

  return (
    <div className="flex-1 overflow-y-auto p-5 space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono-num tabular-nums">
        <div className="ui-card rounded-xl p-4">
          <div className="text-[11px] text-slate-400">Installed Units</div>
          <div className="text-xl font-extrabold text-white mt-1">{v.machineCount} / 3</div>
        </div>
        <div className="ui-card rounded-xl p-4">
          <div className="text-[11px] text-slate-400">Vending Stock</div>
          <div className="text-xl font-extrabold text-sky-300 mt-1">
            {v.stockUnits} / {v.maxStockUnits}
          </div>
        </div>
        <div className="ui-card rounded-xl p-4">
          <div className="text-[11px] text-slate-400">Pending Cashbox</div>
          <div className="text-xl font-extrabold text-emerald-300 mt-1">{formatINR(v.pendingRevenuePaise)}</div>
        </div>
      </div>

      <div className="ui-card rounded-xl p-4 space-y-3">
        <div className="flex items-center gap-2 font-display text-sm font-extrabold text-white">
          <Coffee className="w-4 h-4 text-amber-300" /> Sidewalk 24/7 Vending Operations
        </div>
        <p className="text-xs text-slate-300">
          Passersby purchase chilled sodas & snacks (₹45/item) automatically while your store is OPEN. Lifetime earned:{' '}
          <strong className="text-emerald-300 font-mono-num">{formatINR(v.totalEarnedPaise)}</strong>.
        </p>
        <div className="flex flex-wrap gap-2.5">
          {nextCost !== null && v.machineCount < 3 && (
            <button
              type="button"
              data-testid="vending-buy-btn"
              onClick={handleInstall}
              className="ui-press ui-btn-primary px-3.5 py-2 rounded-xl text-xs cursor-pointer"
            >
              Install Unit #{v.machineCount + 1} ({formatINR(nextCost)})
            </button>
          )}
          <button
            type="button"
            data-testid="vending-restock-btn"
            disabled={v.machineCount === 0 || v.stockUnits >= v.maxStockUnits}
            onClick={handleRestock}
            className="ui-press ui-btn-secondary px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
          >
            <Package className="w-3.5 h-3.5" /> Refill Stock ({formatINR(VENDING_RESTOCK_COST_PAISE)})
          </button>
          <button
            type="button"
            data-testid="vending-collect-btn"
            disabled={v.pendingRevenuePaise <= 0}
            onClick={handleCollect}
            className="ui-press ui-btn-primary px-3.5 py-2 rounded-xl text-xs cursor-pointer disabled:opacity-45"
          >
            Collect Cash ({formatINR(v.pendingRevenuePaise)})
          </button>
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* MUSIC PLAYER APP                                                           */
/* -------------------------------------------------------------------------- */
export const MusicPlayerAppWindow: React.FC<{
  activeTrackId: MusicTrackId;
  isPlaying: boolean;
  volume: number;
  onSelectTrack: (trackId: MusicTrackId, play: boolean) => void;
  onTogglePlay: () => void;
  onVolumeChange: (vol: number) => void;
}> = ({ activeTrackId, isPlaying, volume, onSelectTrack, onTogglePlay, onVolumeChange }) => {
  const current = MUSIC_TRACKS_CATALOG.find((t) => t.id === activeTrackId);

  return (
    <div className="flex-1 overflow-y-auto p-5 space-y-4">
      <div className="ui-card rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-violet-500/20 border border-violet-400/40 flex items-center justify-center">
            <Music className="w-5 h-5 text-violet-300" />
          </div>
          <div>
            <div className="font-display text-sm font-extrabold text-white">
              {current ? current.title : 'In-Store PA Radio — Idle'}
            </div>
            <div className="text-xs text-slate-400">
              {current ? `${current.mood} · ${current.bpm} BPM` : 'Select a station below to play ambient store music'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="music-play-pause-btn"
            onClick={onTogglePlay}
            className="ui-press ui-btn-primary px-3.5 py-2 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{isPlaying ? 'Pause' : 'Play'}</span>
          </button>
          <button
            type="button"
            onClick={() => onSelectTrack('none', false)}
            className="ui-press ui-btn-subtle px-2.5 py-2 rounded-xl text-xs flex items-center gap-1 cursor-pointer"
          >
            <Square className="w-3.5 h-3.5" /> Stop
          </button>
        </div>
      </div>

      <div className="ui-card rounded-xl p-4 flex items-center gap-3">
        <Volume2 className="w-4 h-4 text-slate-300 shrink-0" />
        <label className="text-xs font-bold text-slate-300 shrink-0" htmlFor="vexaro-music-vol">
          Radio Volume
        </label>
        <input
          id="vexaro-music-vol"
          type="range"
          min={0}
          max={100}
          value={Math.round(volume * 100)}
          onChange={(e) => onVolumeChange(Number(e.target.value) / 100)}
          className="flex-1 accent-emerald-400 cursor-pointer"
        />
        <span className="font-mono-num text-xs font-bold text-white w-10 text-right tabular-nums">
          {Math.round(volume * 100)}%
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {MUSIC_TRACKS_CATALOG.map((tr) => {
          const selected = activeTrackId === tr.id;
          return (
            <button
              key={tr.id}
              type="button"
              data-testid={`music-track-${tr.id}`}
              onClick={() => onSelectTrack(tr.id, true)}
              className={`ui-press p-4 rounded-xl border text-left cursor-pointer ${
                selected ? 'border-emerald-400/60 bg-emerald-500/15' : 'ui-card hover:border-white/25'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-sm font-bold text-white">{tr.title}</span>
                <span className="font-mono-num text-[11px] text-violet-300 font-bold">{tr.bpm} BPM</span>
              </div>
              <p className="text-xs text-slate-300 mt-1">{tr.mood}</p>
            </button>
          );
        })}
      </div>
    </div>
  );
};
