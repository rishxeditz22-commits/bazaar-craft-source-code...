import React from 'react';
import { Receipt, Sun, ArrowRight, X } from 'lucide-react';
import { computeEndOfDaySummary } from '../game/business';
import { formatINR } from '../game/economy';
import type { ShopSaveState } from '../game/types';

interface EndOfDayModalProps {
  shopState: ShopSaveState;
  forcedClosing: boolean;
  onStartNextDay: () => void;
  onClose?: () => void;
}

export const EndOfDayModal: React.FC<EndOfDayModalProps> = ({
  shopState,
  forcedClosing,
  onStartNextDay,
  onClose,
}) => {
  const summary = computeEndOfDaySummary(shopState);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center ui-scrim p-4 pointer-events-auto">
      <div
        data-testid="end-of-day-modal"
        className="anim-modal-enter w-full max-w-md vexaro-os-shell rounded-3xl p-6 flex flex-col gap-4"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-400/35 flex items-center justify-center text-amber-300">
              <Receipt className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-widest text-emerald-300">
                Daily Shift Settlement
              </div>
              <h2 className="font-display text-lg font-extrabold text-white leading-tight">
                Day {summary.dayNumber} Closing Summary
              </h2>
            </div>
          </div>
          {!forcedClosing && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Continue current day"
              className="ui-press ui-btn-subtle p-2 rounded-xl cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Printed Thermal Store Receipt */}
        <div
          data-testid="eod-receipt"
          className="bg-[#fffefb] text-slate-900 rounded-2xl border border-slate-300 shadow-lg overflow-hidden font-mono-num"
        >
          <div className="px-5 py-3.5 bg-slate-100/90 border-b border-dashed border-slate-300 text-center">
            <div className="font-display font-black text-base tracking-wider text-slate-900 uppercase">
              {shopState.shopName}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              DAILY SHIFT RECEIPT · DAY #{summary.dayNumber} · 22:00 PM
            </div>
          </div>

          <div className="px-5 py-3.5 space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-600">Customers Served</span>
              <span className="font-bold text-slate-900 tabular-nums">{summary.customersServed}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Items Sold</span>
              <span className="font-bold text-slate-900 tabular-nums">{summary.itemsSold}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">XP Earned Today</span>
              <span className="font-bold text-indigo-700 tabular-nums">+{summary.xpEarned} XP</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Walk-Outs / Dissatisfied</span>
              <span className={`font-bold tabular-nums ${shopState.stats.dissatisfiedCustomers > 0 ? 'text-rose-600' : 'text-slate-900'}`}>
                {shopState.stats.dissatisfiedCustomers}
              </span>
            </div>

            <div className="my-2 border-t border-dashed border-slate-300" />

            <div className="flex justify-between">
              <span className="text-slate-700 font-semibold">Gross Sales Revenue</span>
              <span className="font-bold text-emerald-700 tabular-nums">
                +{formatINR(summary.grossSalesPaise)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Wholesale Stock Spend</span>
              <span className="font-bold text-slate-800 tabular-nums">
                -{formatINR(summary.wholesaleSpendPaise)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Store Rent (Tier {shopState.hallTier})</span>
              <span className="font-bold text-rose-700 tabular-nums">
                -{formatINR(summary.rentAndUtilitiesPaise)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">
                Electricity (Fridges & Freezers: {summary.electricityDetails.fridgeCount})
              </span>
              <span className="font-bold text-rose-700 tabular-nums">
                -{formatINR(summary.electricityDetails.fridgeCostPaise)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Electricity (Lighting & HVAC)</span>
              <span className="font-bold text-rose-700 tabular-nums">
                -{formatINR(summary.electricityDetails.lightingHvacPaise)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Daily Staff Wages</span>
              <span className="font-bold text-rose-700 tabular-nums">
                -{formatINR(summary.staffWagesPaise)}
              </span>
            </div>

            <div className="my-2 border-t-2 border-dashed border-slate-400" />

            <div className="flex justify-between items-baseline pt-0.5">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                Net Shift Profit
              </span>
              <span
                data-testid="eod-net-profit"
                className={`text-lg font-extrabold tabular-nums ${
                  summary.netProfitPaise >= 0 ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                {summary.netProfitPaise >= 0 ? '+' : ''}
                {formatINR(summary.netProfitPaise)}
              </span>
            </div>
          </div>

          <div className="px-5 py-2.5 bg-slate-50 border-t border-dashed border-slate-300 flex items-center justify-between text-[11px] text-slate-600">
            <span>Store Lv.{shopState.level}</span>
            <span>
              Next Day Balance:{' '}
              {formatINR(
                Math.max(
                  0,
                  shopState.moneyPaise -
                    summary.rentAndUtilitiesPaise -
                    summary.electricityPaise -
                    summary.staffWagesPaise,
                ),
              )}
            </span>
          </div>
        </div>

        <button
          type="button"
          data-testid="start-next-day-btn"
          onClick={onStartNextDay}
          className="ui-press ui-btn-primary w-full py-3.5 px-4 rounded-xl font-display font-bold text-sm cursor-pointer flex items-center justify-center gap-2"
        >
          <Sun className="w-4 h-4" />
          <span>Start Day {summary.dayNumber + 1} (08:00 AM)</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
