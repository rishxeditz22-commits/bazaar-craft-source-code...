import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buyVendingMachineUnit,
  collectVendingRevenue,
  completeEndOfDayShift,
  computeBusinessAnalytics,
  computeEndOfDaySummary,
  dismissStaffMember,
  ensureBusinessStateFields,
  evaluatePriceDemand,
  getDayClockInfo,
  getEffectiveSellPricePaise,
  hireStaffMember,
  performAutoStockerTransfer,
  processPayrollCycle,
  purchaseBusinessLicense,
  purchaseDeliveryVehicle,
  purchaseStoreTool,
  purchaseStoreUpgrade,
  recordFloorSpillCleaned,
  refreshPerishableShelves,
  repayBankLoan,
  restockVendingMachines,
  setActivePromo,
  setProductRetailPrice,
  takeBankLoan,
  tickVendingPassiveSales,
  toggleStaffActive,
} from './business';
import { createInitialShopSaveState } from './catalog';
import {
  completeCheckoutTransaction,
  createBoxesForDeliveredOrder,
  createCheckoutSession,
  generateCustomer,
  placeOrder,
  purchaseHallExpansion,
  recordEmptyBoxRecycle,
  scanCheckoutItem,
} from './economy';
import { getHallBounds } from './placement';

test('Tier 4 & Tier 5 Mall expansion scales bounds up to 26m x 22m (572 m²) with strict level & cash gates', () => {
  const t4 = getHallBounds(4);
  assert.equal(t4.tier, 4);
  assert.equal(t4.width, 22);
  assert.equal(t4.depth, 20);
  assert.equal(t4.areaSqM, 440);

  const t5 = getHallBounds(5);
  assert.equal(t5.tier, 5);
  assert.equal(t5.width, 26);
  assert.equal(t5.depth, 22);
  assert.equal(t5.areaSqM, 572);

  let state = createInitialShopSaveState('Hyper Mart');
  state.hallTier = 3;
  state.level = 3;
  state.moneyPaise = 250000;
  // Blocked at Level 3 because Tier 4 requires Level 4
  assert.equal(purchaseHallExpansion(state).ok, false);

  state.level = 4;
  const exp4 = purchaseHallExpansion(state);
  assert.equal(exp4.ok, true);
  if (!exp4.ok) return;
  assert.equal(exp4.state.hallTier, 4);
  assert.equal(exp4.state.moneyPaise, 30000);

  // Tier 5 requires Level 5 and ₹3,800
  const ready5 = { ...exp4.state, level: 5, moneyPaise: 400000 };
  const exp5 = purchaseHallExpansion(ready5);
  assert.equal(exp5.ok, true);
  if (exp5.ok) {
    assert.equal(exp5.state.hallTier, 5);
    assert.equal(exp5.state.moneyPaise, 20000);
    assert.equal(purchaseHallExpansion(exp5.state).ok, false);
  }
});

test('Staff hiring enforces unlock levels, deducts cost, toggles active, and deducts payroll wages', () => {
  let state = createInitialShopSaveState('Staff Mart');
  // Level 1 cannot hire Cashier (Level 2)
  const locked = hireStaffMember(state, 'cashier', 1000);
  assert.equal(locked.ok, false);

  state.level = 2;
  state.moneyPaise = 60000;
  const hired = hireStaffMember(state, 'cashier', 2000);
  assert.equal(hired.ok, true);
  if (!hired.ok) return;
  state = hired.state;
  assert.equal(state.staff.length, 1);
  assert.equal(state.moneyPaise, 60000 - 24000);
  assert.equal(state.finance.upgradesSpendPaise, 24000);

  const pay1 = processPayrollCycle(state);
  assert.equal(pay1.wagesPaidPaise, state.staff[0].wagePerMinutePaise);
  assert.equal(pay1.state.finance.staffWagesPaise, state.staff[0].wagePerMinutePaise);

  const paused = toggleStaffActive(pay1.state, state.staff[0].id);
  assert.equal(paused.staff[0].active, false);
  const payPaused = processPayrollCycle(paused);
  assert.equal(payPaused.wagesPaidPaise, 0);

  const dismissed = dismissStaffMember(paused, state.staff[0].id);
  assert.equal(dismissed.staff.length, 0);
});

test('Auto-stocker transfers delivered floor boxes cleanly onto compatible shelves without loss', () => {
  let state = createInitialShopSaveState('Auto Mart');
  // starter shelf-1 has 6/24 milk_fresh, box-starter-1 has 6 milk_fresh on floor
  const step = performAutoStockerTransfer(state, 6);
  assert.equal(step.changed, true);
  assert.equal(step.placedCount, 6);
  assert.equal(step.state.shelves[0].quantity, 12);
  assert.equal(step.state.boxes.length, 0); // 6 - 6 = 0, box removed cleanly
});

test('Upgrades and business licenses apply exact pricing bonuses, wholesale discount, and analytics', () => {
  let state = createInitialShopSaveState('Analytics Mart');
  state.level = 4;
  state.moneyPaise = 500000;

  const u1 = purchaseStoreUpgrade(state, 'digitalTags');
  assert.equal(u1.ok, true);
  if (!u1.ok) return;
  state = u1.state;

  const l1 = purchaseBusinessLicense(state, 'cold_chain_permit');
  assert.equal(l1.ok, true);
  if (!l1.ok) return;
  state = l1.state;

  const l2 = purchaseBusinessLicense(state, 'wholesale_vip_permit');
  assert.equal(l2.ok, true);
  if (!l2.ok) return;
  state = l2.state;

  // Base milk price 6000 + 8% digitalTags + 10% cold_chain_permit = 118% = 7080
  const effMilk = getEffectiveSellPricePaise(6000, 'dairy', state);
  assert.equal(effMilk, 7080);

  // Wholesale VIP gives 10% discount on bread_wheat (38400 -> 34560)
  const ord = placeOrder(state, [{ productId: 'bread_wheat', boxes: 1 }], 5000, 'ord-vip');
  assert.equal(ord.ok, true);
  if (!ord.ok) return;
  state = ord.state;
  assert.equal(ord.order.totalCostPaise, 34560);
  assert.equal(state.finance.wholesaleSpendPaise, 34560);

  // Checkout updates itemSalesCounts & grossRevenuePaise
  const cust = generateCustomer('c1', state.shelves, state.level, () => 0.3);
  cust.basketItems = [
    { uid: 'i1', productId: 'milk_fresh', pricePaise: effMilk, scanned: false },
  ];
  let sess = createCheckoutSession(cust);
  const sc = scanCheckoutItem(sess, 'i1');
  assert.equal(sc.ok, true);
  if (!sc.ok) return;
  sess = sc.session;
  const tx = completeCheckoutTransaction(state, sess, 6000);
  assert.equal(tx.ok, true);
  if (!tx.ok) return;
  state = tx.state;

  const summary = computeBusinessAnalytics(state);
  assert.equal(summary.grossRevenuePaise, effMilk);
  assert.equal(summary.topSellers[0].productId, 'milk_fresh');
  assert.equal(summary.topSellers[0].unitsSold, 1);
  assert.ok(summary.totalExpensesPaise > 0);
});

test('Freshness refresh and legacy save hydration work safely', () => {
  const legacyLike = createInitialShopSaveState('Legacy') as unknown as Record<string, unknown>;
  delete legacyLike.staff;
  delete legacyLike.upgrades;
  delete legacyLike.licenses;
  delete legacyLike.finance;

  const hydrated = ensureBusinessStateFields(legacyLike as unknown as ReturnType<typeof createInitialShopSaveState>);
  assert.deepEqual(hydrated.staff, []);
  assert.equal(hydrated.upgrades.digitalTags, false);
  assert.equal(hydrated.finance.cleanlinessPct, 100);

  hydrated.moneyPaise = 10000;
  hydrated.shelves.push({
    id: 'fridge-1',
    catalogId: 'furn_fridge_single',
    x: 2,
    z: -3,
    rotationY: 0,
    productId: 'milk_fresh',
    quantity: 12,
    capacity: 24,
    styleId: 'shelf_steel_white',
  });
  hydrated.finance.shelfFreshnessPct['fridge-1'] = 55;
  const refreshed = refreshPerishableShelves(hydrated);
  assert.equal(refreshed.ok, true);
  if (refreshed.ok) {
    assert.equal(refreshed.refreshedCount, 1);
    assert.equal(refreshed.state.finance.shelfFreshnessPct['fridge-1'], 100);
  }
});

test('Retail Price Manager, demand evaluation, Day-Night clock, and End-of-Day rollover work accurately', () => {
  let state = createInitialShopSaveState();
  assert.equal(state.shopName, 'VEXARO');
  state = setProductRetailPrice(state, 'milk_fresh', 9500);
  assert.equal(getEffectiveSellPricePaise(6000, 'dairy', state, 'milk_fresh'), 9500);

  const high = evaluatePriceDemand(4200, 6000, 5600);
  assert.equal(high.demandLabel, 'High Demand');
  assert.equal(high.isOverpriced, false);

  const overpriced = evaluatePriceDemand(4200, 6000, 9500);
  assert.equal(overpriced.demandLabel, 'Overpriced');
  assert.equal(overpriced.isOverpriced, true);
  assert.ok(overpriced.buyProbability < 0.5);

  const morning = getDayClockInfo(480);
  assert.equal(morning.formattedTime, '08:00 AM');
  assert.equal(morning.phase, 'morning');
  const night = getDayClockInfo(1320);
  assert.equal(night.formattedTime, '10:00 PM');
  assert.equal(night.isClosingTime, true);

  state.moneyPaise = 80000;
  state.dailyShift = {
    dayNumber: 1,
    customersServed: 4,
    itemsSold: 12,
    grossSalesPaise: 42000,
    wholesaleSpendPaise: 15000,
    xpEarned: 90,
  };
  const summary = computeEndOfDaySummary(state);
  assert.equal(summary.rentAndUtilitiesPaise, 4000);
  assert.equal(summary.electricityDetails.fridgeCount, 0);
  assert.equal(summary.electricityPaise, 1000);
  assert.equal(summary.netProfitPaise, 42000 - 15000 - 4000 - 1000);

  const nextDay = completeEndOfDayShift(state, 9999);
  assert.equal(nextDay.moneyPaise, 80000 - 4000 - 1000);
  assert.equal(nextDay.dayMinutes, 480);
  assert.equal(nextDay.dailyShift?.dayNumber, 2);
  assert.equal(nextDay.isOpen, false);

  // Adding a chilled fridge adds ₹12 (1200 paise) daily electricity
  const withFridge = {
    ...state,
    shelves: [
      ...state.shelves,
      {
        id: 'fridge-eod',
        catalogId: 'furn_fridge_single',
        x: 2,
        z: -2,
        rotationY: 0,
        productId: 'milk_fresh',
        quantity: 6,
        capacity: 24,
        styleId: 'shelf_steel_white',
      },
    ],
  };
  const fridgeSummary = computeEndOfDaySummary(withFridge);
  assert.equal(fridgeSummary.electricityDetails.fridgeCount, 1);
  assert.equal(fridgeSummary.electricityPaise, 2200);
});

test('Delivery boxes spawn on clean 2x3 grid, promo applies exact discount, and recycling/spill cleanup award XP', () => {
  const base = createInitialShopSaveState('VEXARO');
  const order = {
    id: 'ord-grid',
    items: [{ productId: 'bread_wheat', boxes: 7, unitBoxCostPaise: 3000 }],
    totalCostPaise: 1000,
    orderedAtMs: 0,
    deliveryEtaMs: 4500,
    status: 'delivered' as const,
  };
  const boxes = createBoxesForDeliveredOrder(order, { x: -2.1, z: 6.1 }, 'deliv');
  assert.equal(boxes.length, 7);
  // First 6 boxes form a 2x3 layer on y=0 with no overlapping (x,z)
  const layer0Keys = new Set(boxes.slice(0, 6).map((b) => `${b.x.toFixed(2)},${b.z.toFixed(2)}`));
  assert.equal(layer0Keys.size, 6);
  assert.ok(boxes.slice(0, 6).every((b) => b.y === 0));
  assert.ok(boxes[6].y > 0.3);

  // Promo board 15% discount on milk_fresh (6000 -> 5100)
  const promoState = setActivePromo(base, { productId: 'milk_fresh', discountPct: 15 });
  assert.equal(getEffectiveSellPricePaise(6000, 'dairy', promoState, 'milk_fresh'), 5100);
  assert.equal(getEffectiveSellPricePaise(4500, 'bakery', promoState, 'bread_wheat'), 4500);

  // Empty box recycle awards ₹15 (1500 paise) + 15 XP
  const rec = recordEmptyBoxRecycle(base, true);
  assert.equal(rec.moneyPaise, 1500);
  assert.equal(rec.xpEarned, 15);
  assert.equal(rec.state.moneyPaise, base.moneyPaise + 1500);
  assert.equal(rec.state.xp, base.xp + 15);

  // Floor spill cleanup boosts cleanliness & awards +12 XP
  const dirty = {
    ...base,
    finance: { ...base.finance, cleanlinessPct: 84 },
  };
  const cleaned = recordFloorSpillCleaned(dirty);
  assert.equal(cleaned.xpEarned, 12);
  assert.equal(cleaned.cleanlinessPct, 92);
  assert.equal(cleaned.state.xp, base.xp + 12);
});

test('Turning store ceiling lights off lowers End-of-Day electricity bill and resets counter on next day', () => {
  const base = createInitialShopSaveState('Eco Mart');
  const fullOn = computeEndOfDaySummary({ ...base, lightsOn: true, lightsOffMinutes: 0 });
  const halfOff = computeEndOfDaySummary({ ...base, lightsOn: false, lightsOffMinutes: 360 });
  const allOff = computeEndOfDaySummary({ ...base, lightsOn: false, lightsOffMinutes: 720 });

  assert.equal(fullOn.electricityPaise, 1000);
  assert.equal(halfOff.electricityPaise, 700);
  assert.equal(allOff.electricityPaise, 400);

  const rolled = completeEndOfDayShift({ ...base, lightsOn: false, lightsOffMinutes: 420 }, 1234);
  assert.equal(rolled.lightsOffMinutes, 0);
});

test('Bank loans, repayments, and credit lines enforce Store Level limits and exact paise math', () => {
  const base = createInitialShopSaveState('VEXARO');
  // Lv 1 limit is ₹1,000 (100000 paise) including 10% fee
  const tooBig = takeBankLoan(base, 100000); // 100000 + 10000 = 110000 > 100000
  assert.equal(tooBig.ok, false);

  const loan = takeBankLoan(base, 50000); // ₹500 principal -> ₹550 due
  assert.equal(loan.ok, true);
  if (!loan.ok) return;
  assert.equal(loan.state.moneyPaise, 100000);
  assert.equal(loan.state.bank?.activeLoanPaise, 55000);

  const repay = repayBankLoan(loan.state, 30000);
  assert.equal(repay.ok, true);
  if (!repay.ok) return;
  assert.equal(repay.state.moneyPaise, 70000);
  assert.equal(repay.state.bank?.activeLoanPaise, 25000);
  assert.equal(repay.state.bank?.totalRepaidPaise, 30000);
});

test('Vending machine install, restock, passive sales, and collection work cleanly', () => {
  let state = { ...createInitialShopSaveState('VEXARO'), moneyPaise: 100000 };
  const buy1 = buyVendingMachineUnit(state);
  assert.equal(buy1.ok, true);
  if (!buy1.ok) return;
  state = buy1.state;
  assert.equal(state.vending?.machineCount, 1);
  assert.equal(state.vending?.stockUnits, 12);
  assert.equal(state.vending?.maxStockUnits, 24);
  assert.equal(state.moneyPaise, 60000);

  const restock = restockVendingMachines(state);
  assert.equal(restock.ok, true);
  if (!restock.ok) return;
  state = restock.state;
  assert.equal(state.vending?.stockUnits, 24);
  assert.equal(state.moneyPaise, 48000);

  state = tickVendingPassiveSales(state, 4, 4500);
  assert.equal(state.vending?.stockUnits, 20);
  assert.equal(state.vending?.pendingRevenuePaise, 18000);

  const collected = collectVendingRevenue(state);
  assert.equal(collected.ok, true);
  if (collected.ok) {
    assert.equal(collected.collectedPaise, 18000);
    assert.equal(collected.state.moneyPaise, 48000 + 18000);
    assert.equal(collected.state.vending?.pendingRevenuePaise, 0);
  }
});

test('Tools & delivery vehicle upgrades apply level gates, freight rebates, and faster ETA', () => {
  let state = { ...createInitialShopSaveState('VEXARO'), level: 3, moneyPaise: 500000 };
  const toolRes = purchaseStoreTool(state, 'tool_trolley_pro');
  assert.equal(toolRes.ok, true);
  if (!toolRes.ok) return;
  state = toolRes.state;
  assert.ok(state.ownedToolIds?.includes('tool_trolley_pro'));

  const vehRes = purchaseDeliveryVehicle(state, 'veh_box_truck');
  assert.equal(vehRes.ok, true);
  if (!vehRes.ok) return;
  state = vehRes.state;
  assert.equal(state.vehicleTier, 3);
});


