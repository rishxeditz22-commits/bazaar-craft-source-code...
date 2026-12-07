import React from 'react';
import { Tag, X, Percent, Sparkles, Check, Trash2 } from 'lucide-react';
import { PRODUCT_CATALOG, getProductById } from '../game/catalog';
import { getEffectiveSellPricePaise } from '../game/business';
import { formatINR } from '../game/economy';
import type { PromoOfferState, ShopSaveState } from '../game/types';

interface PromoBoardModalProps {
  shopState: ShopSaveState;
  onSelectPromo: (promo: PromoOfferState | null) => void;
  onClose: () => void;
}

export const PromoBoardModal: React.FC<PromoBoardModalProps> = ({
  shopState,
  onSelectPromo,
  onClose,
}) => {
  const unlockedProducts = PRODUCT_CATALOG.filter((p) => p.unlockLevel <= shopState.level);
  const activePromo = shopState.activePromo ?? null;
  const activeProduct = activePromo ? getProductById(activePromo.productId) : null;

  const getBasePriceWithoutPromo = (productId: string, baseSellPaise: number, category: (typeof PRODUCT_CATALOG)[number]['category']) =>
    getEffectiveSellPricePaise(
      baseSellPaise,
      category,
      { ...shopState, activePromo: null },
      productId,
    );

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center ui-scrim p-4 pointer-events-auto">
      <div
        data-testid="promo-board-modal"
        className="anim-modal-enter vexaro-os-shell rounded-3xl w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-6 py-4 bg-black/35 border-b border-white/10 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center shrink-0">
              <Tag className="w-5 h-5 text-amber-300" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-lg font-extrabold text-white truncate">
                Store Deal Signboard
              </h2>
              <p className="text-xs text-slate-300 truncate">
                Feature one discounted product on the entrance chalkboard to boost shopper appeal and happy reactions.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close promo signboard"
            className="ui-press ui-btn-subtle p-2 rounded-xl cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Active Promo Banner */}
        <div className="px-6 py-3.5 bg-white/[0.04] border-b border-white/10 flex flex-wrap items-center justify-between gap-3 shrink-0">
          {activePromo && activeProduct ? (
            <div className="flex items-center gap-2.5 text-sm">
              <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="text-slate-200 font-medium">Active Deal:</span>
              <span className="font-display font-extrabold text-white">{activeProduct.name}</span>
              <span className="px-2 py-0.5 rounded-md bg-amber-500/25 border border-amber-400/45 text-amber-200 font-mono-num text-xs font-extrabold">
                {activePromo.discountPct}% OFF
              </span>
            </div>
          ) : (
            <div className="text-xs font-medium text-slate-400">
              No active deal right now. Pick a product below to promote on the entrance A-frame board.
            </div>
          )}

          {activePromo && (
            <button
              type="button"
              data-testid="clear-promo-btn"
              onClick={() => onSelectPromo(null)}
              className="ui-press px-3 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear Active Deal
            </button>
          )}
        </div>

        {/* Product List */}
        <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {unlockedProducts.map((p) => {
            const regularPricePaise = getBasePriceWithoutPromo(p.id, p.sellPricePaise, p.category);
            const price10 = Math.max(100, Math.round((regularPricePaise * 90) / 100));
            const price15 = Math.max(100, Math.round((regularPricePaise * 85) / 100));
            const is10Active = activePromo?.productId === p.id && activePromo.discountPct === 10;
            const is15Active = activePromo?.productId === p.id && activePromo.discountPct === 15;
            const shelfQty = shopState.shelves
              .filter((s) => s.productId === p.id)
              .reduce((sum, s) => sum + s.quantity, 0);

            return (
              <div
                key={p.id}
                className={`p-4 rounded-2xl border flex flex-col justify-between gap-3 ${
                  is10Active || is15Active
                    ? 'bg-emerald-500/10 border-emerald-400/45'
                    : 'ui-card hover:border-white/25'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-display font-bold text-sm text-white truncate">{p.name}</div>
                    <div className="text-[11px] text-slate-400 capitalize mt-0.5 font-mono-num tabular-nums">
                      {p.category} · Cost {formatINR(p.unitCostPaise)} · Shelf {shelfQty}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                      Regular
                    </div>
                    <div className="font-mono-num text-sm font-extrabold text-slate-100 tabular-nums">
                      {formatINR(regularPricePaise)}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/10">
                  <button
                    type="button"
                    data-testid={`promo-10-${p.id}`}
                    onClick={() => onSelectPromo({ productId: p.id, discountPct: 10 })}
                    className={`ui-press px-3 py-2 rounded-xl border text-xs font-bold flex flex-col items-center gap-0.5 cursor-pointer ${
                      is10Active
                        ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                        : 'ui-btn-secondary hover:border-amber-400/45'
                    }`}
                  >
                    <span className="flex items-center gap-1 font-extrabold">
                      {is10Active ? <Check className="w-3.5 h-3.5" /> : <Percent className="w-3 h-3 text-amber-300" />}
                      10% OFF
                    </span>
                    <span
                      className={`font-mono-num text-[11px] tabular-nums ${
                        is10Active ? 'text-slate-900 font-bold' : 'text-emerald-300'
                      }`}
                    >
                      {formatINR(price10)} ({price10 - p.unitCostPaise >= 0 ? '+' : ''}
                      {formatINR(price10 - p.unitCostPaise)})
                    </span>
                  </button>

                  <button
                    type="button"
                    data-testid={`promo-15-${p.id}`}
                    onClick={() => onSelectPromo({ productId: p.id, discountPct: 15 })}
                    className={`ui-press px-3 py-2 rounded-xl border text-xs font-bold flex flex-col items-center gap-0.5 cursor-pointer ${
                      is15Active
                        ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                        : 'ui-btn-secondary hover:border-amber-400/45'
                    }`}
                  >
                    <span className="flex items-center gap-1 font-extrabold">
                      {is15Active ? <Check className="w-3.5 h-3.5" /> : <Percent className="w-3 h-3 text-amber-300" />}
                      15% OFF
                    </span>
                    <span
                      className={`font-mono-num text-[11px] tabular-nums ${
                        is15Active ? 'text-slate-900 font-bold' : 'text-emerald-300'
                      }`}
                    >
                      {formatINR(price15)} ({price15 - p.unitCostPaise >= 0 ? '+' : ''}
                      {formatINR(price15 - p.unitCostPaise)})
                    </span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
