import React, { useState } from 'react';
import { X, CreditCard, Banknote, ScanBarcode, RotateCcw, Check } from 'lucide-react';
import { getProductById } from '../game/catalog';
import {
  CASH_DENOMINATIONS_PAISE,
  formatINR,
  validateCardPayment,
  validateCashPayment,
} from '../game/economy';
import type { CheckoutSession } from '../game/types';

interface CheckoutModalProps {
  session: CheckoutSession;
  shopName: string;
  onScanItem: (itemUid: string) => void;
  onCompleteSale: (session: CheckoutSession) => void;
  onPlayCardSound: (ok: boolean) => void;
  onToggleCashDrawer: (open: boolean) => void;
  onClose: () => void;
}

function noteStyle(denomPaise: number): string {
  switch (denomPaise) {
    case 50000:
      return 'bg-purple-500/20 hover:bg-purple-500/30 border-purple-400/50 text-purple-200';
    case 20000:
      return 'bg-orange-500/20 hover:bg-orange-500/30 border-orange-400/50 text-orange-200';
    case 10000:
      return 'bg-indigo-500/20 hover:bg-indigo-500/30 border-indigo-400/50 text-indigo-200';
    case 5000:
      return 'bg-cyan-500/20 hover:bg-cyan-500/30 border-cyan-400/50 text-cyan-200';
    case 2000:
      return 'bg-lime-500/20 hover:bg-lime-500/30 border-lime-400/50 text-lime-200';
    case 1000:
    default:
      return 'bg-amber-500/20 hover:bg-amber-500/30 border-amber-400/50 text-amber-200';
  }
}

export const CheckoutModal: React.FC<CheckoutModalProps> = ({
  session,
  shopName,
  onScanItem,
  onCompleteSale,
  onPlayCardSound,
  onToggleCashDrawer,
  onClose,
}) => {
  const [changeGivenPaise, setChangeGivenPaise] = useState(0);
  const [cardInput, setCardInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const scannedCount = session.items.filter((i) => i.scanned).length;
  const remainingItem = session.items.find((i) => !i.scanned) ?? null;
  const expectedChange = Math.max(0, session.cashTenderedPaise - session.scannedTotalPaise);

  const handleAddDenomination = (paise: number) => {
    onToggleCashDrawer(true);
    setErrorMsg(null);
    setChangeGivenPaise((prev) => prev + paise);
  };

  const handleCompleteCash = () => {
    const res = validateCashPayment(session, session.cashTenderedPaise, changeGivenPaise);
    if (!res.ok) {
      setErrorMsg(res.error);
      onPlayCardSound(false);
      return;
    }
    setErrorMsg(null);
    onCompleteSale({ ...session, changeGivenPaise });
  };

  const handleCardKey = (key: string) => {
    setErrorMsg(null);
    if (key === 'CLR') {
      setCardInput('');
    } else if (key === 'DEL') {
      setCardInput((prev) => prev.slice(0, -1));
    } else if (key === '.' && cardInput.includes('.')) {
      return;
    } else {
      if (cardInput.length < 9) setCardInput((prev) => prev + key);
    }
  };

  const handleCardSubmit = () => {
    const res = validateCardPayment(session, cardInput);
    if (!res.ok) {
      setErrorMsg(res.error);
      onPlayCardSound(false);
      return;
    }
    setErrorMsg(null);
    onPlayCardSound(true);
    onCompleteSale({ ...session, cardInputText: cardInput });
  };

  const noteDenoms = CASH_DENOMINATIONS_PAISE.filter((d) => d >= 1000);
  const coinDenoms = CASH_DENOMINATIONS_PAISE.filter((d) => d < 1000);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center ui-scrim p-4 pointer-events-auto">
      <div className="anim-modal-enter w-full max-w-4xl vexaro-os-shell rounded-3xl overflow-hidden">
        {/* Top Register Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-white/5 border-b border-white/10">
          <div>
            <h2 className="font-display text-lg sm:text-xl font-extrabold text-white leading-tight">
              {shopName} · POS Checkout Register
            </h2>
            <p className="text-xs text-slate-300 mt-0.5 font-mono-num tabular-nums">
              Customer: {session.customerName} · Scanned {scannedCount}/{session.items.length} items ·{' '}
              {session.paymentMethod === 'cash' ? 'Cash Payment' : 'Card / UPI Terminal'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close billing register"
            className="ui-press ui-btn-subtle p-2 rounded-xl cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-0">
          {/* Left: Conveyor Belt Tray + Crisp Thermal Paper Receipt */}
          <div className="md:col-span-6 p-5 border-b md:border-b-0 md:border-r border-white/10 flex flex-col justify-between gap-4 bg-slate-900/50">
            <div>
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Conveyor Belt ({session.items.length - scannedCount} remaining)
                </span>
                {remainingItem && (
                  <button
                    type="button"
                    data-testid="scan-next-btn"
                    onClick={() => onScanItem(remainingItem.uid)}
                    className="ui-press px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-sm"
                  >
                    <ScanBarcode className="w-3.5 h-3.5" />
                    Scan Next
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-2 mb-4 max-h-36 overflow-y-auto pr-1">
                {session.items.map((item) => {
                  const prod = getProductById(item.productId);
                  return (
                    <button
                      key={item.uid}
                      type="button"
                      disabled={item.scanned}
                      onClick={() => onScanItem(item.uid)}
                      className={`ui-press px-3 py-2 rounded-xl text-xs font-bold border flex items-center gap-2 ${
                        item.scanned
                          ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200 cursor-default opacity-75'
                          : 'ui-card hover:border-emerald-400/60 text-white cursor-pointer'
                      }`}
                    >
                      {item.scanned ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <ScanBarcode className="w-3.5 h-3.5 text-amber-400" />
                      )}
                      <span>{prod?.name ?? item.productId}</span>
                      <span className="font-mono-num text-emerald-300 tabular-nums">
                        {formatINR(item.pricePaise)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Authentic Crisp Thermal Paper Receipt */}
            <div className="bg-[#fffefb] text-slate-900 rounded-2xl shadow-lg border border-slate-300 overflow-hidden">
              <div className="px-4 py-2.5 border-b border-dashed border-slate-300 flex items-center justify-between text-[11px] font-mono-num text-slate-600 bg-slate-100/80">
                <span className="font-bold uppercase tracking-wider text-slate-900">{shopName}</span>
                <span>TAX INVOICE · #{(session.customerId ?? '0000').slice(-4).toUpperCase()}</span>
              </div>

              <div className="px-4 py-2 max-h-44 overflow-y-auto divide-y divide-dashed divide-slate-200">
                {session.items.filter((i) => i.scanned).length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-500 font-mono-num">
                    Scan items on conveyor belt to print receipt lines...
                  </div>
                ) : (
                  session.items
                    .filter((i) => i.scanned)
                    .map((item, idx) => {
                      const prod = getProductById(item.productId);
                      return (
                        <div key={item.uid} className="py-1.5 flex justify-between items-center text-xs font-mono-num">
                          <span className="text-slate-800 truncate pr-2">
                            {idx + 1}. {prod?.name ?? item.productId}
                          </span>
                          <span className="font-bold text-slate-950 shrink-0 tabular-nums">
                            {formatINR(item.pricePaise)}
                          </span>
                        </div>
                      );
                    })
                )}
              </div>

              <div className="px-4 py-3 bg-slate-100 border-t border-dashed border-slate-300 flex items-baseline justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Total Bill ({scannedCount} items)
                </span>
                <span
                  data-testid="checkout-total"
                  className="font-mono-num text-2xl font-extrabold text-emerald-700 tabular-nums"
                >
                  {formatINR(session.scannedTotalPaise)}
                </span>
              </div>
            </div>
          </div>

          {/* Right: Cash Register Drawer OR Dark-Glass Card Terminal */}
          <div className="md:col-span-6 p-5 flex flex-col justify-between bg-slate-950/60">
            {!session.allScanned ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-10">
                <div className="w-16 h-16 rounded-2xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center mb-3">
                  <ScanBarcode className="w-8 h-8 text-amber-300" />
                </div>
                <div className="font-display text-base font-extrabold text-white">
                  Scan All Conveyor Items First
                </div>
                <p className="text-xs text-slate-300 mt-1 max-w-xs leading-relaxed">
                  Click each item on the conveyor belt (or press Scan Next) before settling payment.
                </p>
              </div>
            ) : session.paymentMethod === 'card' ? (
              <div>
                <div className="mb-3 px-3 py-2 rounded-xl bg-sky-500/15 border border-sky-400/35 text-xs font-semibold text-sky-200">
                  Card ready from customer&apos;s hand — enter exact total on POS terminal.
                </div>
                <div className="flex items-center gap-2 text-sky-300 font-bold text-sm mb-3">
                  <CreditCard className="w-4 h-4 text-sky-400" />
                  <span>POS Card / UPI Terminal — Enter Exact Bill</span>
                </div>

                <div className="ui-card-muted rounded-2xl p-4 mb-4">
                  <div className="flex justify-between text-xs text-slate-300 mb-1.5 font-mono-num font-semibold">
                    <span>AMOUNT DUE</span>
                    <span className="text-emerald-300 font-bold tabular-nums">
                      {formatINR(session.scannedTotalPaise)}
                    </span>
                  </div>
                  <div className="mt-1 bg-sky-950/60 border border-sky-400/40 rounded-xl px-4 py-2.5 text-right font-mono-num text-2xl font-extrabold text-sky-200 tracking-wider tabular-nums">
                    ₹{cardInput || '0'}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 mb-4">
                  {['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'DEL'].map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => handleCardKey(k)}
                      className="ui-press ui-btn-secondary py-2.5 rounded-xl font-mono-num font-bold text-base cursor-pointer"
                    >
                      {k}
                    </button>
                  ))}
                </div>

                {errorMsg && (
                  <div className="mb-3 px-3.5 py-2 rounded-xl bg-rose-500/20 border border-rose-400/45 text-xs text-rose-200 font-semibold">
                    {errorMsg}
                  </div>
                )}

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleCardKey('CLR')}
                    className="ui-press ui-btn-subtle px-4 py-3 rounded-xl text-sm font-bold cursor-pointer"
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    data-testid="card-ok-btn"
                    onClick={handleCardSubmit}
                    className="ui-press flex-1 py-3 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-display font-extrabold text-base cursor-pointer shadow-md"
                  >
                    OK · Charge Card
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <div className="mb-3 px-3 py-2 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-xs font-semibold text-emerald-200">
                  Cash {formatINR(session.cashTenderedPaise)} received from customer&apos;s hand.
                </div>
                <div className="flex items-center gap-2 text-emerald-300 font-bold text-sm mb-3">
                  <Banknote className="w-4 h-4 text-emerald-400" />
                  <span>Cash Register Drawer</span>
                </div>

                <div className="grid grid-cols-3 gap-2 ui-card-muted rounded-2xl p-3.5 mb-4">
                  <div>
                    <div className="text-[11px] font-semibold text-slate-400">Bill Due</div>
                    <div className="font-mono-num text-base font-extrabold text-white tabular-nums">
                      {formatINR(session.scannedTotalPaise)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-semibold text-slate-400">Cash Given</div>
                    <div className="font-mono-num text-base font-extrabold text-amber-300 tabular-nums">
                      {formatINR(session.cashTenderedPaise)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-semibold text-slate-400">Change Due</div>
                    <div className="font-mono-num text-base font-extrabold text-emerald-300 tabular-nums">
                      {formatINR(expectedChange)}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-slate-300">
                    Handed Change:{' '}
                    <span className="font-mono-num text-amber-300 font-extrabold tabular-nums">
                      {formatINR(changeGivenPaise)}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setChangeGivenPaise(0);
                      setErrorMsg(null);
                    }}
                    className="ui-press text-xs font-semibold text-slate-300 hover:text-white flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Reset Tray
                  </button>
                </div>

                {/* Indian Rupee Notes Row (₹500, ₹200, ₹100, ₹50, ₹20, ₹10) */}
                <div className="grid grid-cols-3 gap-2 mb-2.5">
                  {noteDenoms.map((denom) => (
                    <button
                      key={denom}
                      type="button"
                      disabled={expectedChange === 0}
                      onClick={() => handleAddDenomination(denom)}
                      className={`ui-press py-2.5 px-2 rounded-xl border font-mono-num text-xs font-extrabold tracking-wide tabular-nums ${
                        expectedChange === 0
                          ? 'ui-btn-subtle opacity-45 cursor-not-allowed'
                          : `${noteStyle(denom)} cursor-pointer`
                      }`}
                    >
                      +{formatINR(denom)}
                    </button>
                  ))}
                </div>

                {/* Coins Compartment Row (₹5, ₹2, ₹1) */}
                <div className="grid grid-cols-3 gap-2 mb-4">
                  {coinDenoms.map((denom) => (
                    <button
                      key={denom}
                      type="button"
                      disabled={expectedChange === 0}
                      onClick={() => handleAddDenomination(denom)}
                      className={`ui-press py-2 px-2 rounded-full border font-mono-num text-xs font-bold tabular-nums ${
                        expectedChange === 0
                          ? 'ui-btn-subtle opacity-45 cursor-not-allowed'
                          : 'bg-amber-500/20 hover:bg-amber-500/30 border-amber-400/45 text-amber-200 cursor-pointer'
                      }`}
                    >
                      +{formatINR(denom)}
                    </button>
                  ))}
                </div>

                {errorMsg && (
                  <div className="mb-3 px-3.5 py-2 rounded-xl bg-rose-500/20 border border-rose-400/45 text-xs text-rose-200 font-semibold">
                    {errorMsg}
                  </div>
                )}

                <button
                  type="button"
                  data-testid="cash-complete-btn"
                  onClick={handleCompleteCash}
                  className="ui-press ui-btn-primary w-full py-3 rounded-xl font-display font-bold text-base cursor-pointer"
                >
                  {expectedChange === 0
                    ? 'Accept Exact Cash & Complete'
                    : `Hand Over ${formatINR(changeGivenPaise)} Change & Complete`}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
