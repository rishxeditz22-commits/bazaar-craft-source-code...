import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialShopSaveState, PRODUCT_CATALOG } from './catalog';
import {
  addCashChangeDenomination,
  applyCardKeypadInput,
  applyCustomizationSelection,
  completeCheckoutTransaction,
  createBoxesForDeliveredOrder,
  createCheckoutSession,
  formatINR,
  generateCustomer,
  getExpectedCashChangePaise,
  getMaxRestockPerAction,
  parseINRToPaise,
  placeOrder,
  purchaseExtraShelf,
  purchaseHallExpansion,
  purchaseStorageExpansion,
  purchaseUpperFloorExpansion,
  resetCashChangeGiven,
  restockShelfFromBox,
  scanCheckoutItem,
  validateCardPayment,
  validateCashPayment,
} from './economy';

test('Level 1 starting state has strictly 1 shelf and valid capital', () => {
  const state = createInitialShopSaveState('Test Mart');
  assert.equal(state.level, 1);
  assert.equal(state.shopName, 'Test Mart');
  assert.equal(state.shelves.length, 1);
  assert.equal(state.moneyPaise, 50000);
});

test('Currency formatting and exact paise parsing avoid floating-point drift', () => {
  assert.equal(formatINR(20000), '₹200');
  assert.equal(formatINR(1995), '₹19.95');
  assert.equal(parseINRToPaise('200'), 20000);
  assert.equal(parseINRToPaise('19.95'), 1995);
  assert.equal(parseINRToPaise('19.999'), null);
  assert.equal(parseINRToPaise('-50'), null);
  assert.equal(parseINRToPaise('0'), null);
});

test('Product ordering deducts exact integer paise and prevents unaffordable orders', () => {
  const initial = createInitialShopSaveState();
  // milk_fresh costs 4200 * 12 = 50400 paise (₹504), initial money is 50000 (₹500) -> must reject!
  const unaffordable = placeOrder(initial, [{ productId: 'milk_fresh', boxes: 1 }], 1000, 'ord-1');
  assert.equal(unaffordable.ok, false);

  // bread_wheat costs 3200 * 12 = 38400 paise (₹384) -> succeeds!
  const placed = placeOrder(initial, [{ productId: 'bread_wheat', boxes: 1 }], 1000, 'ord-2');
  assert.equal(placed.ok, true);
  if (placed.ok) {
    assert.equal(placed.state.moneyPaise, 50000 - 38400);
    assert.equal(placed.order.deliveryEtaMs, 5500);
    const deliveredBoxes = createBoxesForDeliveredOrder(placed.order, { x: 0, z: 7 });
    assert.equal(deliveredBoxes.length, 1);
    assert.equal(deliveredBoxes[0].quantity, 12);
    assert.equal(deliveredBoxes[0].productId, 'bread_wheat');
  }
});

test('Shelf restocking caps at 12 items per interaction and preserves box remainder', () => {
  const shelf = {
    id: 'shelf-1',
    x: 0,
    z: 0,
    rotationY: 0,
    productId: null,
    quantity: 0,
    capacity: 24,
    styleId: 'shelf_steel_white',
  };
  const box = {
    id: 'box-1',
    productId: 'biscuits_choco',
    quantity: 20,
    maxQuantity: 20,
    x: 0,
    y: 0,
    z: 0,
    rotationY: 0,
    isOpen: true,
    carriedByPlayerId: 'local',
  };

  const first = restockShelfFromBox(shelf, box, 12);
  assert.equal(first.ok, true);
  if (first.ok) {
    assert.equal(first.placedCount, 12);
    assert.equal(first.shelf.quantity, 12);
    assert.equal(first.box.quantity, 8);
    assert.equal(first.shelf.productId, 'biscuits_choco');

    const second = restockShelfFromBox(first.shelf, first.box, 12);
    assert.equal(second.ok, true);
    if (second.ok) {
      assert.equal(second.placedCount, 8);
      assert.equal(second.shelf.quantity, 20);
      assert.equal(second.box.quantity, 0);
    }
  }
});

test('Checkout prevents duplicate scanning, validates exact cash change, and rejects wrong card amounts', () => {
  const customer = generateCustomer('cust-1', createInitialShopSaveState().shelves, 1, () => 0.25);
  customer.basketItems = [
    { uid: 'item-1', productId: 'milk_fresh', pricePaise: 6000, scanned: false },
    { uid: 'item-2', productId: 'cola_fizz', pricePaise: 14000, scanned: false },
  ];
  let session = createCheckoutSession(customer);

  // Payment blocked before scanning all items
  const earlyCash = validateCashPayment(session, 20000, 0);
  assert.equal(earlyCash.ok, false);

  const s1 = scanCheckoutItem(session, 'item-1');
  assert.equal(s1.ok, true);
  if (!s1.ok) return;
  session = s1.session;

  // Duplicate scan rejected
  const dup = scanCheckoutItem(session, 'item-1');
  assert.equal(dup.ok, false);

  const s2 = scanCheckoutItem(session, 'item-2');
  assert.equal(s2.ok, true);
  if (!s2.ok) return;
  session = s2.session;
  assert.equal(session.scannedTotalPaise, 20000);
  assert.equal(session.allScanned, true);

  // Cash: Bill is ₹200 (20000), Customer gives ₹500 (50000) -> change due ₹300 (30000)
  const wrongChange = validateCashPayment(session, 50000, 20000);
  assert.equal(wrongChange.ok, false);
  const rightChange = validateCashPayment(session, 50000, 30000);
  assert.equal(rightChange.ok, true);

  // Exact cash
  const exactCash = validateCashPayment(session, 20000, 0);
  assert.equal(exactCash.ok, true);

  // Card payment validation
  const badCard = validateCardPayment(session, '199');
  assert.equal(badCard.ok, false);
  const goodCard = validateCardPayment(session, '200.00');
  assert.equal(goodCard.ok, true);

  const state = createInitialShopSaveState();
  const tx = completeCheckoutTransaction(state, session, 5000);
  assert.equal(tx.ok, true);
  if (tx.ok) {
    assert.equal(tx.state.moneyPaise, 50000 + 20000);
    assert.equal(tx.state.stats.customersServed, 1);
    assert.equal(tx.state.stats.itemsSold, 2);
  }
});

test('Level-gated customization locks higher-level items at Level 1', () => {
  const state = createInitialShopSaveState();
  const locked = applyCustomizationSelection(state, 'wall_sage_grocer');
  assert.equal(locked.ok, false);
  assert.equal(PRODUCT_CATALOG.some((p) => p.unlockLevel > 1), true);
});

test('Store expansion purchases deduct exact paise, enforce Tier 2 level & prerequisite, and install shelves', () => {
  const initial = { ...createInitialShopSaveState(), moneyPaise: 120000 };
  // shelf-5 requires Tier 2 hall expansion first
  const blocked = purchaseExtraShelf(initial, 'shelf-5');
  assert.equal(blocked.ok, false);

  // Tier 2 expansion requires Store Level 2
  const blockedLv1 = purchaseHallExpansion(initial);
  assert.equal(blockedLv1.ok, false);

  const level2State = { ...initial, level: 2 };
  const expanded = purchaseHallExpansion(level2State);
  assert.equal(expanded.ok, true);
  if (!expanded.ok) return;
  assert.equal(expanded.state.hallTier, 2);
  assert.equal(expanded.state.moneyPaise, 120000 - 45000);

  const installed = purchaseExtraShelf(expanded.state, 'shelf-5');
  assert.equal(installed.ok, true);
  if (installed.ok) {
    assert.equal(installed.state.shelves.length, 2);
    assert.equal(installed.state.shelves[1].id, 'shelf-5');
    assert.equal(installed.state.moneyPaise, 120000 - 45000 - 40000);
  }
});

test('Strict fridge, freezer, and dry shelf storage rules reject mismatched products', () => {
  const dryShelf = {
    id: 'shelf-dry',
    catalogId: 'furn_shelf_standard',
    x: 0,
    z: 0,
    rotationY: 0,
    productId: null,
    quantity: 0,
    capacity: 24,
    styleId: 'shelf_steel_white',
  };
  const fridge = {
    id: 'shelf-fridge',
    catalogId: 'furn_fridge_single',
    x: 2,
    z: 0,
    rotationY: 0,
    productId: null,
    quantity: 0,
    capacity: 24,
    styleId: 'shelf_steel_white',
  };
  const freezer = {
    id: 'shelf-freezer',
    catalogId: 'furn_freezer_upright',
    x: 4,
    z: 0,
    rotationY: 0,
    productId: null,
    quantity: 0,
    capacity: 24,
    styleId: 'shelf_steel_white',
  };
  const mkBox = (productId: string) => ({
    id: `box-${productId}`,
    productId,
    quantity: 12,
    maxQuantity: 12,
    x: 0,
    y: 0,
    z: 0,
    rotationY: 0,
    isOpen: true,
    carriedByPlayerId: 'local',
  });

  // Milk (fridge) rejected on dry shelf, allowed in fridge
  assert.equal(restockShelfFromBox(dryShelf, mkBox('milk_fresh'), 12).ok, false);
  assert.equal(restockShelfFromBox(fridge, mkBox('milk_fresh'), 12).ok, true);

  // Ice cream (freezer) rejected in fridge & dry shelf, allowed in upright freezer
  assert.equal(restockShelfFromBox(fridge, mkBox('icecream_vanilla'), 12).ok, false);
  assert.equal(restockShelfFromBox(dryShelf, mkBox('icecream_vanilla'), 12).ok, false);
  assert.equal(restockShelfFromBox(freezer, mkBox('icecream_vanilla'), 12).ok, true);

  // Chips (shelf) rejected in freezer & fridge, allowed on dry shelf
  assert.equal(restockShelfFromBox(freezer, mkBox('chips_classic'), 12).ok, false);
  assert.equal(restockShelfFromBox(fridge, mkBox('chips_classic'), 12).ok, false);
  assert.equal(restockShelfFromBox(dryShelf, mkBox('chips_classic'), 12).ok, true);
});

test('Backroom Storage expansion requires both Shop Level and Cash ₹, deducting exact paise', () => {
  const lv1Rich = { ...createInitialShopSaveState(), moneyPaise: 200000, level: 1, storageTier: 1 };
  const blockedByLevel = purchaseStorageExpansion(lv1Rich);
  assert.equal(blockedByLevel.ok, false);

  const lv2Poor = { ...createInitialShopSaveState(), moneyPaise: 10000, level: 2, storageTier: 1 };
  const blockedByCash = purchaseStorageExpansion(lv2Poor);
  assert.equal(blockedByCash.ok, false);

  const lv2Rich = { ...createInitialShopSaveState(), moneyPaise: 150000, level: 2, storageTier: 1 };
  const t2 = purchaseStorageExpansion(lv2Rich);
  assert.equal(t2.ok, true);
  if (!t2.ok) return;
  assert.equal(t2.state.storageTier, 2);
  assert.equal(t2.state.moneyPaise, 150000 - 32000);

  // Tier 3 needs Level 3 + ₹780
  assert.equal(purchaseStorageExpansion(t2.state).ok, false);
  const t3 = purchaseStorageExpansion({ ...t2.state, level: 3 });
  assert.equal(t3.ok, true);
  if (t3.ok) {
    assert.equal(t3.state.storageTier, 3);
    assert.equal(t3.state.moneyPaise, 150000 - 32000 - 78000);
    assert.equal(purchaseStorageExpansion({ ...t3.state, level: 5 }).ok, false);
  }
});

test('One-click tactile restock places strictly 1 item per action when maxPerAction is 1', () => {
  const shelf = {
    id: 'shelf-one',
    x: 0,
    z: 0,
    rotationY: 0,
    productId: null,
    quantity: 0,
    capacity: 24,
    styleId: 'shelf_steel_white',
  };
  const box = {
    id: 'box-one',
    productId: 'bread_wheat',
    quantity: 12,
    maxQuantity: 12,
    x: 0,
    y: 0,
    z: 0,
    rotationY: 0,
    isOpen: true,
    carriedByPlayerId: 'local',
  };

  const step1 = restockShelfFromBox(shelf, box, 1);
  assert.equal(step1.ok, true);
  if (step1.ok) {
    assert.equal(step1.placedCount, 1);
    assert.equal(step1.shelf.quantity, 1);
    assert.equal(step1.box.quantity, 11);
  }
});

test('Buyable Upper Floors (Floor 2 & Floor 3) enforce both Shop Level and Cash ₹', () => {
  const lv2Rich = { ...createInitialShopSaveState(), moneyPaise: 500000, level: 2, upperFloorTier: 1 };
  assert.equal(purchaseUpperFloorExpansion(lv2Rich).ok, false);

  const lv3Poor = { ...lv2Rich, level: 3, moneyPaise: 50000 };
  assert.equal(purchaseUpperFloorExpansion(lv3Poor).ok, false);

  const lv3Rich = { ...lv2Rich, level: 3 };
  const f2 = purchaseUpperFloorExpansion(lv3Rich);
  assert.equal(f2.ok, true);
  if (!f2.ok) return;
  assert.equal(f2.state.upperFloorTier, 2);
  assert.equal(f2.state.moneyPaise, 500000 - 145000);

  // Floor 3 needs Level 5
  assert.equal(purchaseUpperFloorExpansion(f2.state).ok, false);
  const f3 = purchaseUpperFloorExpansion({ ...f2.state, level: 5 });
  assert.equal(f3.ok, true);
  if (f3.ok) {
    assert.equal(f3.state.upperFloorTier, 3);
    assert.equal(f3.state.moneyPaise, 500000 - 145000 - 280000);
    assert.equal(purchaseUpperFloorExpansion({ ...f3.state, level: 6 }).ok, false);
  }
});

test('3D Card Terminal keypad input and Cash Drawer denomination assembly validate exact amounts', () => {
  const base = createInitialShopSaveState();
  const cust = generateCustomer('cust-pos', base.shelves, 1, () => 0.4);
  cust.basketItems = [{ uid: 'u1', productId: 'chips_classic', pricePaise: 2500, scanned: false }];
  let sess = createCheckoutSession(cust);
  const sc = scanCheckoutItem(sess, 'u1');
  assert.equal(sc.ok, true);
  if (!sc.ok) return;
  sess = { ...sc.session, paymentMethod: 'card' };

  sess = applyCardKeypadInput(sess, '2');
  sess = applyCardKeypadInput(sess, '5');
  assert.equal(sess.cardInputText, '25');
  assert.equal(validateCardPayment(sess, sess.cardInputText).ok, true);

  sess = applyCardKeypadInput(sess, '.');
  sess = applyCardKeypadInput(sess, '5');
  sess = applyCardKeypadInput(sess, '0');
  sess = applyCardKeypadInput(sess, '9'); // ignored past 2 decimal places
  assert.equal(sess.cardInputText, '25.50');
  sess = applyCardKeypadInput(sess, 'DEL');
  assert.equal(sess.cardInputText, '25.5');
  sess = applyCardKeypadInput(sess, 'CLR');
  assert.equal(sess.cardInputText, '');

  // Cash drawer change assembly: ₹25 bill, customer tenders ₹100 -> ₹75 change
  let cashSess: typeof sc.session = { ...sc.session, paymentMethod: 'cash', cashTenderedPaise: 10000 };
  assert.equal(getExpectedCashChangePaise(cashSess), 7500);
  cashSess = addCashChangeDenomination(cashSess, 5000);
  cashSess = addCashChangeDenomination(cashSess, 2000);
  cashSess = addCashChangeDenomination(cashSess, 500);
  assert.equal(cashSess.changeGivenPaise, 7500);
  assert.equal(validateCashPayment(cashSess, cashSess.cashTenderedPaise, cashSess.changeGivenPaise).ok, true);
  cashSess = resetCashChangeGiven(cashSess);
  assert.equal(cashSess.changeGivenPaise, 0);

  assert.equal(getMaxRestockPerAction(base), 12);
  assert.equal(getMaxRestockPerAction({ ownedToolIds: ['tool_trolley_pro'] }), 24);
});



