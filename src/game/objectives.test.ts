import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialShopSaveState } from './catalog';
import {
  completeCheckoutTransaction,
  createCheckoutSession,
  generateCustomer,
  placeOrder,
  recordShopObjectiveEvents,
  scanCheckoutItem,
  startNextShiftObjectives,
} from './economy';
import {
  areAllDailyObjectivesCompleted,
  ensureDailyObjectivesState,
  generateDailyObjectives,
} from './objectives';

test('Initial Day 1 Daily Objectives contain starter tasks and zero progress', () => {
  const state = createInitialShopSaveState('Daily Test Mart');
  assert.equal(state.dailyObjectives.dayNumber, 1);
  assert.equal(state.dailyObjectives.objectives.length, 3);
  assert.equal(state.dailyObjectives.objectives.some((o) => o.type === 'restock_shelves' && o.target === 3), true);
  assert.equal(state.dailyObjectives.objectives.some((o) => o.type === 'sell_items' && o.target === 50), true);
  assert.equal(state.dailyObjectives.objectives.every((o) => !o.claimed && o.progress === 0), true);
});

test('Completing restock objective awards exact bonus money and XP once only', () => {
  let state = createInitialShopSaveState();
  const restockObj = state.dailyObjectives.objectives.find((o) => o.type === 'restock_shelves')!;
  const startMoney = state.moneyPaise;

  // 2 restocks -> not yet complete
  for (let i = 0; i < 2; i++) {
    const step = recordShopObjectiveEvents(state, [{ type: 'restock_shelves', amount: 1 }]);
    state = step.state;
    assert.equal(step.newlyCompleted.length, 0);
  }
  assert.equal(state.moneyPaise, startMoney);

  // 3rd restock -> completes and awards money + XP
  const doneStep = recordShopObjectiveEvents(state, [{ type: 'restock_shelves', amount: 1 }]);
  state = doneStep.state;
  assert.equal(doneStep.newlyCompleted.length, 1);
  assert.equal(doneStep.newlyCompleted[0].id, restockObj.id);
  assert.equal(state.moneyPaise, startMoney + restockObj.rewardMoneyPaise);
  assert.equal(state.xp, restockObj.rewardXp);
  assert.equal(state.dailyObjectives.completedTotal, 1);

  // 4th restock -> idempotent, no duplicate reward
  const extraStep = recordShopObjectiveEvents(state, [{ type: 'restock_shelves', amount: 1 }]);
  assert.equal(extraStep.newlyCompleted.length, 0);
  assert.equal(extraStep.state.moneyPaise, state.moneyPaise);
  assert.equal(extraStep.state.xp, state.xp);
});

test('Placing orders and completing checkout advance Daily Objectives and award rewards', () => {
  let state = { ...createInitialShopSaveState(), moneyPaise: 100000 }; // ₹1,000
  const o1 = placeOrder(state, [{ productId: 'chips_classic', boxes: 1 }], 1000, 'ord-a');
  assert.equal(o1.ok, true);
  if (!o1.ok) return;
  state = o1.state;
  assert.equal(o1.completedObjectives.length, 0);

  const o2 = placeOrder(state, [{ productId: 'chips_classic', boxes: 1 }], 2000, 'ord-b');
  assert.equal(o2.ok, true);
  if (!o2.ok) return;
  state = o2.state;
  assert.equal(o2.completedObjectives.length, 1);
  assert.equal(o2.completedObjectives[0].type, 'place_orders');

  // Simulate checkout sale of 10 items
  const customer = generateCustomer('cust-obj', state.shelves, 1, () => 0.25);
  customer.basketItems = Array.from({ length: 10 }, (_, i) => ({
    uid: `u-${i}`,
    productId: 'milk_fresh',
    pricePaise: 6000,
    scanned: false,
  }));
  let session = createCheckoutSession(customer);
  for (const item of customer.basketItems) {
    const s = scanCheckoutItem(session, item.uid);
    if (s.ok) session = s.session;
  }
  const tx = completeCheckoutTransaction(state, session, 3000);
  assert.equal(tx.ok, true);
  if (!tx.ok) return;

  const sellObj = tx.state.dailyObjectives.objectives.find((o) => o.type === 'sell_items')!;
  assert.equal(sellObj.progress, 10);
});

test('Next shift objectives unlock only when all current tasks complete and rotate cleanly', () => {
  let state = createInitialShopSaveState();
  const blocked = startNextShiftObjectives(state);
  assert.equal(blocked.ok, false);

  state = recordShopObjectiveEvents(state, [
    { type: 'restock_shelves', amount: 3 },
    { type: 'place_orders', amount: 2 },
    { type: 'sell_items', amount: 50 },
  ]).state;

  assert.equal(areAllDailyObjectivesCompleted(state.dailyObjectives), true);
  assert.equal(state.dailyObjectives.completedTotal, 3);
  assert.equal(state.level >= 2, true); // Bonus XP (40+35+90 = 165 XP) levels up Lv.1 -> Lv.2!

  const next = startNextShiftObjectives(state);
  assert.equal(next.ok, true);
  if (!next.ok) return;
  assert.equal(next.state.dailyObjectives.dayNumber, 2);
  assert.equal(next.state.dailyObjectives.completedTotal, 3);
  assert.equal(next.state.dailyObjectives.objectives.length, 3);
  assert.equal(next.state.dailyObjectives.objectives.every((o) => !o.claimed && o.progress === 0), true);
});

test('ensureDailyObjectivesState hydrates legacy saves and rolls over completed past days', () => {
  const legacyHydrated = ensureDailyObjectivesState(undefined, 1, '2026-11-25');
  assert.equal(legacyHydrated.dayNumber, 1);
  assert.equal(legacyHydrated.objectives.length, 3);

  const yesterdayDone = generateDailyObjectives(1, 2, '2026-11-24');
  yesterdayDone.objectives = yesterdayDone.objectives.map((o) => ({
    ...o,
    progress: o.target,
    claimed: true,
  }));
  yesterdayDone.completedTotal = 3;

  const rolled = ensureDailyObjectivesState(yesterdayDone, 2, '2026-11-25');
  assert.equal(rolled.dayNumber, 2);
  assert.equal(rolled.dateKey, '2026-11-25');
  assert.equal(rolled.completedTotal, 3);
  assert.equal(rolled.objectives.every((o) => !o.claimed), true);
});
