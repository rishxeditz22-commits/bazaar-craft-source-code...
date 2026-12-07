import {
  CURRENCY_SYMBOL,
  CUSTOMIZATION_CATALOG,
  EXTRA_SHELF_SLOTS,
  PRODUCT_CATALOG,
  VEHICLES_CATALOG,
  getCustomizationById,
  getFurnitureById,
  getProductById,
} from './catalog';
import {
  HALL_TIER_2_COST_PAISE,
  getMallZoneDef,
  getShelfCatalogId,
  getStorageRoomDef,
  getUpperFloorDef,
} from './placement';
import {
  type ObjectiveProgressEvent,
  advanceDailyObjectives,
  areAllDailyObjectivesCompleted,
  ensureDailyObjectivesState,
  generateDailyObjectives,
  getTodayDateKey,
} from './objectives';
import type {
  BoxState,
  BusinessLicenseId,
  CheckoutSession,
  CustomerAppearance,
  CustomerBasketItem,
  CustomerShoppingProfile,
  CustomerState,
  DailyObjective,
  OrderLineItem,
  OrderState,
  ShelfState,
  ShopSaveState,
  StorageType,
} from './types';

export function formatStorageTypeLabel(storageType: StorageType): string {
  if (storageType === 'fridge') return 'Fridge / Chiller';
  if (storageType === 'freezer') return 'Deep Freezer';
  return 'Dry Shelf / Display Table';
}

export const DELIVERY_DELAY_MS = 4500;
export const MAX_ITEMS_PER_RESTOCK = 12;
export const HALL_EXPANSION_COST_PAISE = HALL_TIER_2_COST_PAISE;

export const CASH_DENOMINATIONS_PAISE = [
  50000, // ₹500
  20000, // ₹200
  10000, // ₹100
  5000, // ₹50
  2000, // ₹20
  1000, // ₹10
  500, // ₹5
  200, // ₹2
  100, // ₹1
] as const;

/**
 * Formats integer paise deterministically into INR display without floating-point drift.
 */
export function formatINR(paise: number): string {
  const safe = Math.trunc(paise);
  const sign = safe < 0 ? '-' : '';
  const abs = Math.abs(safe);
  const rupees = Math.floor(abs / 100);
  const rem = abs % 100;
  if (rem === 0) {
    return `${sign}${CURRENCY_SYMBOL}${rupees.toLocaleString('en-IN')}`;
  }
  return `${sign}${CURRENCY_SYMBOL}${rupees.toLocaleString('en-IN')}.${String(rem).padStart(2, '0')}`;
}

/**
 * Parses a rupee string (e.g., "200", "200.50", "15.5") into exact integer paise.
 * Returns null if invalid, negative, or has >2 decimal places.
 */
export function parseINRToPaise(raw: string): number | null {
  const cleaned = raw.trim().replace(/^[₹\s]+/, '');
  if (!cleaned) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const [wholePart, fracPart = ''] = cleaned.split('.');
  const rupees = Number.parseInt(wholePart, 10);
  const paise = Number.parseInt(fracPart.padEnd(2, '0'), 10);
  if (!Number.isSafeInteger(rupees) || !Number.isSafeInteger(paise)) return null;
  const total = rupees * 100 + paise;
  if (!Number.isSafeInteger(total) || total <= 0) return null;
  return total;
}

export function getMaxRestockPerAction(state?: Pick<ShopSaveState, 'ownedToolIds'>): number {
  return state?.ownedToolIds?.includes('tool_trolley_pro') ? 24 : MAX_ITEMS_PER_RESTOCK;
}

export function getDeliveryDelayForVehicleTier(vehicleTier = 1): number {
  const def = VEHICLES_CATALOG.find((v) => v.tier === vehicleTier);
  return def?.deliveryDelayMs ?? DELIVERY_DELAY_MS;
}

export function calculateOrderTotalPaise(
  cart: Array<{ productId: string; boxes: number }>,
  shopLevel: number,
  licenses: BusinessLicenseId[] = [],
  vehicleTier = 1,
): { ok: true; lines: OrderLineItem[]; totalCostPaise: number; discountPaise: number } | { ok: false; error: string } {
  if (!cart.length) {
    return { ok: false, error: 'Order cart is empty.' };
  }
  const hasVipDiscount = licenses.includes('wholesale_vip_permit');
  const hasFreightRebate = vehicleTier >= 3;
  const lines: OrderLineItem[] = [];
  let subtotalCostPaise = 0;

  for (const entry of cart) {
    const boxes = Math.trunc(entry.boxes);
    if (!Number.isFinite(boxes) || boxes <= 0) {
      return { ok: false, error: 'Box quantity must be a positive whole number.' };
    }
    const product = getProductById(entry.productId);
    if (!product) {
      return { ok: false, error: `Unknown product: ${entry.productId}` };
    }
    if (product.unlockLevel > shopLevel) {
      return {
        ok: false,
        error: `${product.name} unlocks at Shop Level ${product.unlockLevel}.`,
      };
    }
    const unitBoxCostPaise = product.unitCostPaise * product.boxQuantity;
    const lineCost = unitBoxCostPaise * boxes;
    subtotalCostPaise += lineCost;
    lines.push({
      productId: product.id,
      boxes,
      unitBoxCostPaise,
    });
  }

  const discountPct = (hasVipDiscount ? 0.1 : 0) + (hasFreightRebate ? 0.05 : 0);
  const discountPaise = discountPct > 0 ? Math.round(subtotalCostPaise * discountPct) : 0;
  const totalCostPaise = Math.max(0, subtotalCostPaise - discountPaise);

  return { ok: true, lines, totalCostPaise, discountPaise };
}

export function placeOrder(
  state: ShopSaveState,
  cart: Array<{ productId: string; boxes: number }>,
  nowMs: number,
  orderId: string,
): {
  ok: true;
  state: ShopSaveState;
  order: OrderState;
  completedObjectives: DailyObjective[];
  leveledUpTo: number | null;
} | { ok: false; error: string } {
  const vehicleTier = state.vehicleTier ?? 1;
  const calc = calculateOrderTotalPaise(cart, state.level, state.licenses ?? [], vehicleTier);
  if (!calc.ok) return calc;

  if (calc.totalCostPaise > state.moneyPaise) {
    return {
      ok: false,
      error: `Insufficient funds. Need ${formatINR(calc.totalCostPaise)}, have ${formatINR(state.moneyPaise)}.`,
    };
  }

  const order: OrderState = {
    id: orderId,
    items: calc.lines,
    totalCostPaise: calc.totalCostPaise,
    orderedAtMs: nowMs,
    deliveryEtaMs: nowMs + getDeliveryDelayForVehicleTier(vehicleTier),
    status: 'in_transit',
  };

  const prevFinance = state.finance ?? {
    grossRevenuePaise: state.stats.totalRevenuePaise,
    wholesaleSpendPaise: 0,
    staffWagesPaise: 0,
    upgradesSpendPaise: 0,
    wasteLossPaise: 0,
    shrinkageLostPaise: 0,
    securityIncidentsPrevented: 0,
    cleanlinessPct: 100,
    itemSalesCounts: {},
    shelfFreshnessPct: {},
  };

  const prevShift = state.dailyShift ?? {
    dayNumber: state.dailyObjectives?.dayNumber ?? 1,
    customersServed: 0,
    itemsSold: 0,
    grossSalesPaise: 0,
    wholesaleSpendPaise: 0,
    xpEarned: 0,
  };

  const baseState: ShopSaveState = {
    ...state,
    moneyPaise: state.moneyPaise - calc.totalCostPaise,
    orders: [...state.orders, order],
    stats: {
      ...state.stats,
      ordersPlaced: state.stats.ordersPlaced + 1,
    },
    dailyShift: {
      ...prevShift,
      wholesaleSpendPaise: prevShift.wholesaleSpendPaise + calc.totalCostPaise,
    },
    finance: {
      ...prevFinance,
      wholesaleSpendPaise: prevFinance.wholesaleSpendPaise + calc.totalCostPaise,
    },
    savedAtMs: nowMs,
  };

  const objRes = recordShopObjectiveEvents(baseState, [{ type: 'place_orders', amount: 1 }]);
  return {
    ok: true,
    state: objRes.state,
    order,
    completedObjectives: objRes.newlyCompleted,
    leveledUpTo: objRes.leveledUpTo,
  };
}

export function createBoxesForDeliveredOrder(
  order: OrderState,
  dropOrigin: { x: number; z: number },
  idPrefix = 'box',
): BoxState[] {
  const boxes: BoxState[] = [];
  const cols = 3;
  const rows = 2;
  const boxesPerLayer = cols * rows;
  let idx = 0;
  for (const line of order.items) {
    const product = getProductById(line.productId);
    if (!product) continue;
    for (let b = 0; b < line.boxes; b++) {
      const col = idx % cols;
      const row = Math.floor(idx / cols) % rows;
      const stack = Math.floor(idx / boxesPerLayer);
      boxes.push({
        id: `${idPrefix}-${order.id}-${idx}`,
        productId: product.id,
        quantity: product.boxQuantity,
        maxQuantity: product.boxQuantity,
        x: dropOrigin.x + (col - 1) * 0.62,
        y: stack * 0.36,
        z: dropOrigin.z + (row - 0.5) * 0.62,
        rotationY: ((idx % 4) - 1.5) * 0.05,
        isOpen: false,
        carriedByPlayerId: null,
      });
      idx++;
    }
  }
  return boxes;
}

export function recordEmptyBoxRecycle(
  state: ShopSaveState,
  isEmptyBox: boolean,
): {
  state: ShopSaveState;
  moneyPaise: number;
  xpEarned: number;
  leveledUpTo: number | null;
} {
  if (!isEmptyBox) {
    return { state, moneyPaise: 0, xpEarned: 0, leveledUpTo: null };
  }
  const moneyPaise = 1500; // ₹15 eco rebate
  const xpEarned = 15;
  const withMoney: ShopSaveState = {
    ...state,
    moneyPaise: state.moneyPaise + moneyPaise,
  };
  const progressed = applyXpAndUnlocks(withMoney, xpEarned);
  return {
    state: progressed.state,
    moneyPaise,
    xpEarned,
    leveledUpTo: progressed.leveledUpTo,
  };
}

/**
 * Restocks a shelf from a held box, placing up to 12 items per interaction,
 * respecting remaining shelf capacity and exact box inventory without duplication or loss.
 */
export function restockShelfFromBox(
  shelf: ShelfState,
  box: BoxState,
  maxPerAction = MAX_ITEMS_PER_RESTOCK,
): {
  ok: true;
  placedCount: number;
  shelf: ShelfState;
  box: BoxState;
} | { ok: false; error: string } {
  if (box.quantity <= 0) {
    return { ok: false, error: 'This box is empty.' };
  }
  const boxProd = getProductById(box.productId);
  const furnDef = getFurnitureById(getShelfCatalogId(shelf));
  if (
    boxProd &&
    furnDef?.allowedStorageTypes &&
    !furnDef.allowedStorageTypes.includes(boxProd.storageType)
  ) {
    return {
      ok: false,
      error: `${boxProd.name} requires a ${formatStorageTypeLabel(boxProd.storageType)} — cannot place on ${furnDef.name}.`,
    };
  }
  if (boxProd && furnDef?.allowedCategories && !furnDef.allowedCategories.includes(boxProd.category)) {
    return {
      ok: false,
      error: `${furnDef.name} holds ${furnDef.allowedCategories.join(', ')} items only.`,
    };
  }
  if (shelf.productId !== null && shelf.quantity > 0 && shelf.productId !== box.productId) {
    const shelfProd = getProductById(shelf.productId);
    return {
      ok: false,
      error: `Display already holds ${shelfProd?.name ?? shelf.productId}.`,
    };
  }
  const remainingCapacity = shelf.capacity - shelf.quantity;
  if (remainingCapacity <= 0) {
    return { ok: false, error: 'Display is already at full capacity.' };
  }

  const placedCount = Math.min(maxPerAction, remainingCapacity, box.quantity);
  if (placedCount <= 0) {
    return { ok: false, error: 'Cannot place any more items on this shelf.' };
  }

  const nextShelf: ShelfState = {
    ...shelf,
    productId: box.productId,
    quantity: shelf.quantity + placedCount,
  };
  const nextBox: BoxState = {
    ...box,
    quantity: box.quantity - placedCount,
  };

  return { ok: true, placedCount, shelf: nextShelf, box: nextBox };
}

export function createCheckoutSession(customer: CustomerState): CheckoutSession {
  const items: CustomerBasketItem[] = customer.basketItems.map((it) => ({
    ...it,
    scanned: false,
  }));
  return {
    customerId: customer.id,
    customerName: customer.name,
    items,
    scannedTotalPaise: 0,
    allScanned: items.length === 0,
    paymentMethod: null,
    cashTenderedPaise: 0,
    changeGivenPaise: 0,
    cardInputText: '',
    cardTapped: false,
    cashDrawerOpened: false,
    errorMessage: null,
    successMessage: null,
  };
}

export function applyCardKeypadInput(session: CheckoutSession, key: string): CheckoutSession {
  const prev = session.cardInputText ?? '';
  let next = prev;
  if (key === 'CLR') {
    next = '';
  } else if (key === 'DEL') {
    next = prev.slice(0, -1);
  } else if (key === '.') {
    if (!prev.includes('.')) {
      next = prev.length === 0 ? '0.' : `${prev}.`;
    }
  } else if (/^\d$/.test(key)) {
    const dotIdx = prev.indexOf('.');
    if (dotIdx >= 0 && prev.length - dotIdx > 2) {
      next = prev;
    } else if (prev === '0' && key === '0') {
      next = prev;
    } else if (prev.length < 8) {
      next = prev === '0' ? key : `${prev}${key}`;
    }
  }
  return {
    ...session,
    cardInputText: next,
    errorMessage: null,
  };
}

export function addCashChangeDenomination(
  session: CheckoutSession,
  denomPaise: number,
): CheckoutSession {
  const cleanDenom = Math.max(0, Math.trunc(denomPaise));
  const nextGiven = Math.min(10000000, (session.changeGivenPaise ?? 0) + cleanDenom);
  return {
    ...session,
    changeGivenPaise: nextGiven,
    errorMessage: null,
  };
}

export function resetCashChangeGiven(session: CheckoutSession): CheckoutSession {
  return {
    ...session,
    changeGivenPaise: 0,
    errorMessage: null,
  };
}

export function getExpectedCashChangePaise(session: CheckoutSession): number {
  const tendered = session.cashTenderedPaise ?? session.scannedTotalPaise;
  return Math.max(0, tendered - session.scannedTotalPaise);
}

export function scanCheckoutItem(
  session: CheckoutSession,
  itemUid: string,
): { ok: true; session: CheckoutSession; scannedItem: CustomerBasketItem } | { ok: false; error: string } {
  const target = session.items.find((i) => i.uid === itemUid);
  if (!target) {
    return { ok: false, error: 'Item does not belong to this checkout.' };
  }
  if (target.scanned) {
    return { ok: false, error: 'Item already scanned.' };
  }

  const nextItems = session.items.map((i) => (i.uid === itemUid ? { ...i, scanned: true } : i));
  let scannedTotalPaise = 0;
  let allScanned = true;
  for (const item of nextItems) {
    if (item.scanned) {
      scannedTotalPaise += item.pricePaise;
    } else {
      allScanned = false;
    }
  }

  return {
    ok: true,
    scannedItem: { ...target, scanned: true },
    session: {
      ...session,
      items: nextItems,
      scannedTotalPaise,
      allScanned,
      errorMessage: null,
    },
  };
}

export function chooseCustomerCashTenderedPaise(totalPaise: number, rng = Math.random): number {
  if (totalPaise <= 0) return 0;
  // 40% exact cash, 60% rounds up to a common realistic INR note
  if (rng() < 0.4) {
    return totalPaise;
  }
  const notes = [5000, 10000, 20000, 50000, 100000, 200000];
  for (const note of notes) {
    if (note >= totalPaise) return note;
  }
  return Math.ceil(totalPaise / 50000) * 50000;
}

export function validateCashPayment(
  session: CheckoutSession,
  tenderedPaise: number,
  changeGivenPaise: number,
): { ok: true; changeDuePaise: number } | { ok: false; error: string } {
  if (!session.allScanned) {
    return { ok: false, error: 'Scan all items before accepting cash payment.' };
  }
  if (session.scannedTotalPaise <= 0) {
    return { ok: false, error: 'No scanned items to bill.' };
  }
  if (tenderedPaise < session.scannedTotalPaise) {
    return { ok: false, error: 'Customer cash tendered is insufficient.' };
  }
  const expectedChange = tenderedPaise - session.scannedTotalPaise;
  if (changeGivenPaise !== expectedChange) {
    return {
      ok: false,
      error: `Incorrect change! Due: ${formatINR(expectedChange)}, given: ${formatINR(changeGivenPaise)}.`,
    };
  }
  return { ok: true, changeDuePaise: expectedChange };
}

export function validateCardPayment(
  session: CheckoutSession,
  enteredAmountText: string,
): { ok: true; chargedPaise: number } | { ok: false; error: string } {
  if (!session.allScanned) {
    return { ok: false, error: 'Scan all items before using the card terminal.' };
  }
  if (session.scannedTotalPaise <= 0) {
    return { ok: false, error: 'No scanned items to charge.' };
  }
  const parsed = parseINRToPaise(enteredAmountText);
  if (parsed === null) {
    return { ok: false, error: 'Enter a valid amount (e.g. 200 or 145.50).' };
  }
  if (parsed !== session.scannedTotalPaise) {
    return {
      ok: false,
      error: `Card amount mismatch! Entered ${formatINR(parsed)}, bill is ${formatINR(session.scannedTotalPaise)}.`,
    };
  }
  return { ok: true, chargedPaise: parsed };
}

export function computeXpForNextLevel(level: number): number {
  return 100 + (level - 1) * 90;
}

export function applyXpAndUnlocks(state: ShopSaveState, gainedXp: number): {
  state: ShopSaveState;
  leveledUpTo: number | null;
  newlyUnlockedShelves: string[];
} {
  let level = state.level;
  let xp = state.xp + Math.max(0, Math.trunc(gainedXp));
  let xpToNext = state.xpToNext || computeXpForNextLevel(level);
  let leveledUpTo: number | null = null;

  while (xp >= xpToNext) {
    xp -= xpToNext;
    level += 1;
    xpToNext = computeXpForNextLevel(level);
    leveledUpTo = level;
  }

  const nextHallTier = state.hallTier;
  let shelves = state.shelves;
  const newlyUnlockedShelves: string[] = [];
  if (leveledUpTo !== null) {
    for (const slot of EXTRA_SHELF_SLOTS) {
      if (
        slot.unlockLevel <= level &&
        slot.hallTierRequired <= nextHallTier &&
        !shelves.some((s) => s.id === slot.id)
      ) {
        shelves = [
          ...shelves,
          {
            id: slot.id,
            x: slot.x,
            z: slot.z,
            rotationY: slot.rotationY,
            productId: null,
            quantity: 0,
            capacity: 24,
            styleId: state.customization.shelfStyleId,
          },
        ];
        newlyUnlockedShelves.push(slot.id);
      }
    }
  }

  return {
    leveledUpTo,
    newlyUnlockedShelves,
    state: {
      ...state,
      level,
      xp,
      xpToNext,
      hallTier: nextHallTier,
      shelves,
    },
  };
}

export function purchaseHallExpansion(
  state: ShopSaveState,
): { ok: true; state: ShopSaveState } | { ok: false; error: string } {
  if (state.hallTier >= 5) {
    return { ok: false, error: 'Store already owns all Flagship Mall Wings (Tier 5).' };
  }
  const targetTier = Math.max(2, Math.min(5, state.hallTier + 1));
  const zone = getMallZoneDef(targetTier);
  if (!zone) {
    return { ok: false, error: `Unknown mall expansion tier ${targetTier}.` };
  }
  if (state.level < zone.requiredLevel) {
    return {
      ok: false,
      error: `${zone.name} requires Store Level ${zone.requiredLevel} first (currently Lv.${state.level}).`,
    };
  }
  if (state.moneyPaise < zone.costPaise) {
    return {
      ok: false,
      error: `Need ${formatINR(zone.costPaise)} to unlock ${zone.name}.`,
    };
  }
  return {
    ok: true,
    state: {
      ...state,
      moneyPaise: state.moneyPaise - zone.costPaise,
      hallTier: targetTier,
    },
  };
}

export function purchaseStorageExpansion(
  state: ShopSaveState,
): { ok: true; state: ShopSaveState } | { ok: false; error: string } {
  const currentTier = Math.max(1, Math.min(3, Math.trunc(state.storageTier ?? 1)));
  if (currentTier >= 3) {
    return { ok: false, error: 'Backroom Storage is already at maximum Logistics Depot capacity (Tier 3).' };
  }
  const targetTier = currentTier + 1;
  const def = getStorageRoomDef(targetTier);
  if (!def) {
    return { ok: false, error: `Unknown storage tier ${targetTier}.` };
  }
  if (state.level < def.requiredLevel) {
    return {
      ok: false,
      error: `${def.name} requires Store Level ${def.requiredLevel} first (currently Lv.${state.level}).`,
    };
  }
  if (state.moneyPaise < def.costPaise) {
    return {
      ok: false,
      error: `Need ${formatINR(def.costPaise)} to unlock ${def.name}.`,
    };
  }
  return {
    ok: true,
    state: {
      ...state,
      moneyPaise: state.moneyPaise - def.costPaise,
      storageTier: targetTier,
    },
  };
}

export function purchaseUpperFloorExpansion(
  state: ShopSaveState,
): { ok: true; state: ShopSaveState } | { ok: false; error: string } {
  const currentTier = state.upperFloorTier ?? 1;
  if (currentTier >= 3) {
    return { ok: false, error: 'All upper building floors (Floors 1–3) are already unlocked!' };
  }
  const targetTier = currentTier + 1;
  const def = getUpperFloorDef(targetTier);
  if (!def) {
    return { ok: false, error: 'Unknown upper floor upgrade.' };
  }
  if (state.level < def.requiredLevel) {
    return {
      ok: false,
      error: `${def.name} requires Shop Level ${def.requiredLevel} first.`,
    };
  }
  if (state.moneyPaise < def.costPaise) {
    return {
      ok: false,
      error: `Need ${formatINR(def.costPaise)} to unlock ${def.name}.`,
    };
  }
  return {
    ok: true,
    state: {
      ...state,
      moneyPaise: state.moneyPaise - def.costPaise,
      upperFloorTier: targetTier,
    },
  };
}

export function purchaseExtraShelf(
  state: ShopSaveState,
  slotId: string,
): { ok: true; state: ShopSaveState; shelf: ShelfState } | { ok: false; error: string } {
  const slot = EXTRA_SHELF_SLOTS.find((s) => s.id === slotId);
  if (!slot) {
    return { ok: false, error: 'Unknown shelf expansion slot.' };
  }
  if (state.shelves.some((s) => s.id === slot.id)) {
    return { ok: false, error: 'This shelf is already installed in your store.' };
  }
  if (state.hallTier < slot.hallTierRequired) {
    return { ok: false, error: `Requires Tier ${slot.hallTierRequired} Hall Expansion first.` };
  }
  if (state.moneyPaise < slot.costPaise) {
    return {
      ok: false,
      error: `Need ${formatINR(slot.costPaise)} to install ${slot.id}.`,
    };
  }
  const newShelf: ShelfState = {
    id: slot.id,
    x: slot.x,
    z: slot.z,
    rotationY: slot.rotationY,
    productId: null,
    quantity: 0,
    capacity: 24,
    styleId: state.customization.shelfStyleId,
  };
  return {
    ok: true,
    shelf: newShelf,
    state: {
      ...state,
      moneyPaise: state.moneyPaise - slot.costPaise,
      shelves: [...state.shelves, newShelf],
    },
  };
}

export function recordShopObjectiveEvents(
  state: ShopSaveState,
  events: ObjectiveProgressEvent[],
): {
  state: ShopSaveState;
  newlyCompleted: DailyObjective[];
  bonusMoneyPaise: number;
  bonusXp: number;
  leveledUpTo: number | null;
  newlyUnlockedShelves: string[];
} {
  let daily = ensureDailyObjectivesState(state.dailyObjectives, state.level);
  let bonusMoneyPaise = 0;
  let bonusXp = 0;
  const newlyCompleted: DailyObjective[] = [];

  for (const ev of events) {
    const step = advanceDailyObjectives(daily, ev);
    daily = step.dailyObjectives;
    bonusMoneyPaise += step.bonusMoneyPaise;
    bonusXp += step.bonusXp;
    if (step.newlyCompleted.length > 0) {
      newlyCompleted.push(...step.newlyCompleted);
    }
  }

  const withBonusMoney: ShopSaveState = {
    ...state,
    moneyPaise: state.moneyPaise + bonusMoneyPaise,
    dailyObjectives: daily,
  };

  if (bonusXp > 0) {
    const progressed = applyXpAndUnlocks(withBonusMoney, bonusXp);
    return {
      state: progressed.state,
      newlyCompleted,
      bonusMoneyPaise,
      bonusXp,
      leveledUpTo: progressed.leveledUpTo,
      newlyUnlockedShelves: progressed.newlyUnlockedShelves,
    };
  }

  return {
    state: withBonusMoney,
    newlyCompleted,
    bonusMoneyPaise,
    bonusXp: 0,
    leveledUpTo: null,
    newlyUnlockedShelves: [],
  };
}

export function startNextShiftObjectives(
  state: ShopSaveState,
  nowMs = Date.now(),
): { ok: true; state: ShopSaveState } | { ok: false; error: string } {
  const current = ensureDailyObjectivesState(state.dailyObjectives, state.level, getTodayDateKey(nowMs));
  if (!areAllDailyObjectivesCompleted(current)) {
    return { ok: false, error: 'Complete all current daily objectives before starting the next shift.' };
  }
  const nextDaily = generateDailyObjectives(
    current.dayNumber + 1,
    state.level,
    getTodayDateKey(nowMs),
  );
  return {
    ok: true,
    state: {
      ...state,
      dailyObjectives: {
        ...nextDaily,
        completedTotal: current.completedTotal,
      },
      savedAtMs: nowMs,
    },
  };
}

export function completeCheckoutTransaction(
  state: ShopSaveState,
  session: CheckoutSession,
  nowMs: number,
): {
  ok: true;
  state: ShopSaveState;
  revenuePaise: number;
  xpEarned: number;
  leveledUpTo: number | null;
  completedObjectives: DailyObjective[];
} | { ok: false; error: string } {
  if (!session.customerId || !session.allScanned || session.scannedTotalPaise <= 0) {
    return { ok: false, error: 'Transaction is incomplete.' };
  }
  const verifiedTotal = session.items.reduce((sum, item) => sum + (item.scanned ? item.pricePaise : 0), 0);
  if (verifiedTotal !== session.scannedTotalPaise || verifiedTotal <= 0) {
    return { ok: false, error: 'Billing verification failed.' };
  }

  const prevFinance = state.finance ?? {
    grossRevenuePaise: state.stats.totalRevenuePaise,
    wholesaleSpendPaise: 0,
    staffWagesPaise: 0,
    upgradesSpendPaise: 0,
    wasteLossPaise: 0,
    shrinkageLostPaise: 0,
    securityIncidentsPrevented: 0,
    cleanlinessPct: 100,
    itemSalesCounts: {},
    shelfFreshnessPct: {},
  };

  const nextCounts = { ...prevFinance.itemSalesCounts };
  for (const it of session.items) {
    if (it.scanned) {
      nextCounts[it.productId] = (nextCounts[it.productId] ?? 0) + 1;
    }
  }

  const baseXp = 18 + session.items.length * 6;
  const xpEarned = state.ownedToolIds?.includes('tool_scanner_pro')
    ? Math.round(baseXp * 1.15)
    : baseXp;
  const prevShift = state.dailyShift ?? {
    dayNumber: state.dailyObjectives?.dayNumber ?? 1,
    customersServed: 0,
    itemsSold: 0,
    grossSalesPaise: 0,
    wholesaleSpendPaise: 0,
    xpEarned: 0,
  };
  const updatedBase: ShopSaveState = {
    ...state,
    moneyPaise: state.moneyPaise + verifiedTotal,
    stats: {
      ...state.stats,
      customersServed: state.stats.customersServed + 1,
      itemsSold: state.stats.itemsSold + session.items.length,
      totalRevenuePaise: state.stats.totalRevenuePaise + verifiedTotal,
    },
    dailyShift: {
      ...prevShift,
      customersServed: prevShift.customersServed + 1,
      itemsSold: prevShift.itemsSold + session.items.length,
      grossSalesPaise: prevShift.grossSalesPaise + verifiedTotal,
      xpEarned: prevShift.xpEarned + xpEarned,
    },
    finance: {
      ...prevFinance,
      grossRevenuePaise: prevFinance.grossRevenuePaise + verifiedTotal,
      itemSalesCounts: nextCounts,
    },
    savedAtMs: nowMs,
  };

  const progressed = applyXpAndUnlocks(updatedBase, xpEarned);
  const objRes = recordShopObjectiveEvents(progressed.state, [
    { type: 'sell_items', amount: session.items.length },
    { type: 'serve_customers', amount: 1 },
    { type: 'earn_revenue', amount: verifiedTotal },
  ]);

  return {
    ok: true,
    state: objRes.state,
    revenuePaise: verifiedTotal,
    xpEarned: xpEarned + objRes.bonusXp,
    leveledUpTo: objRes.leveledUpTo ?? progressed.leveledUpTo,
    completedObjectives: objRes.newlyCompleted,
  };
}

export function applyCustomizationSelection(
  state: ShopSaveState,
  itemId: string,
): {
  ok: true;
  state: ShopSaveState;
  purchased: boolean;
  completedObjectives: DailyObjective[];
  leveledUpTo: number | null;
} | { ok: false; error: string } {
  const def = getCustomizationById(itemId);
  if (!def) {
    return { ok: false, error: 'Unknown customization item.' };
  }
  if (def.unlockLevel > state.level) {
    return { ok: false, error: `Unlocks at Shop Level ${def.unlockLevel}.` };
  }

  const alreadyOwned = state.ownedCustomizationIds.includes(def.id);
  let moneyPaise = state.moneyPaise;
  let ownedCustomizationIds = state.ownedCustomizationIds;

  if (!alreadyOwned) {
    if (moneyPaise < def.costPaise) {
      return {
        ok: false,
        error: `Need ${formatINR(def.costPaise)} to buy ${def.name}.`,
      };
    }
    moneyPaise -= def.costPaise;
    ownedCustomizationIds = [...ownedCustomizationIds, def.id];
  }

  const c = { ...state.customization };
  switch (def.category) {
    case 'wall_paint':
    case 'wallpaper':
      c.wallPaintId = def.id;
      break;
    case 'floor_material':
      c.floorMaterialId = def.id;
      break;
    case 'ambient_lighting':
      c.ambientLightId = def.id;
      break;
    case 'ceiling_light':
      c.ceilingLightId = def.id;
      break;
    case 'shelf_style':
      c.shelfStyleId = def.id;
      break;
    case 'checkout_style':
      c.checkoutStyleId = def.id;
      break;
    case 'exterior_paint':
      c.exteriorPaintId = def.id;
      break;
    case 'signboard':
      c.signboardId = def.id;
      break;
    case 'furniture_decor':
    case 'decorative_light': {
      const exists = c.activeDecorIds.includes(def.id);
      if (alreadyOwned && exists) {
        c.activeDecorIds = c.activeDecorIds.filter((id) => id !== def.id);
      } else if (!exists) {
        c.activeDecorIds = [...c.activeDecorIds, def.id];
      }
      break;
    }
  }

  const nextShelves =
    def.category === 'shelf_style'
      ? state.shelves.map((s) => ({ ...s, styleId: def.id }))
      : state.shelves;

  const baseState: ShopSaveState = {
    ...state,
    moneyPaise,
    ownedCustomizationIds,
    customization: c,
    shelves: nextShelves,
  };

  const objRes = recordShopObjectiveEvents(baseState, [{ type: 'customize_store', amount: 1 }]);

  return {
    ok: true,
    purchased: !alreadyOwned,
    state: objRes.state,
    completedObjectives: objRes.newlyCompleted,
    leveledUpTo: objRes.leveledUpTo,
  };
}

const GIRL_NAMES = new Set([
  'Diya', 'Meera', 'Ananya', 'Priya', 'Neha', 'Tara', 'Kavya', 'Riya', 'Elena', 'Maya', 'Nadia',
]);
const FIRST_NAMES = [
  'Aarav', 'Diya', 'Kabir', 'Meera', 'Rohan', 'Ananya', 'Vikram', 'Priya',
  'Neha', 'Siddharth', 'Tara', 'Arjun', 'Kavya', 'Dev', 'Riya', 'Nikhil',
  'Elena', 'Lucas', 'Maya', 'Samir', 'Nadia', 'Omar',
];

const SHIRT_PALETTE = [
  '#2e4663', '#7c3234', '#2d5446', '#8c6234', '#4a4159',
  '#2d4c52', '#6b3a4a', '#3b434f', '#7a683a', '#3c445c',
];

const PANTS_PALETTE = ['#1e293b', '#334155', '#3f3f46', '#1f2937', '#44403c', '#292524'];
const SKIN_PALETTE = ['#f2c9ac', '#e0a984', '#c6865c', '#9f633e', '#f5d7c3', '#b3744c'];
const HAIR_PALETTE = ['#18181b', '#3f2a1d', '#6b4226', '#8d5b34', '#4b5563', '#27272a'];
const BOY_HAIR_STYLES: CustomerAppearance['hairStyle'][] = ['short', 'tall', 'cap', 'short'];
const GIRL_HAIR_STYLES: CustomerAppearance['hairStyle'][] = ['bob', 'tall', 'short', 'bob'];

export function generateCustomer(
  id: string,
  shelves: ShelfState[],
  shopLevel: number,
  rng = Math.random,
): CustomerState {
  const availableProducts = shelves
    .filter((s) => s.productId && s.quantity > 0)
    .map((s) => getProductById(s.productId)!)
    .filter(Boolean);

  const pool =
    availableProducts.length > 0
      ? availableProducts
      : PRODUCT_CATALOG.filter((p) => p.unlockLevel <= shopLevel);

  // Pick realistic distribution: 1-3 (45%), 4-8 (35%), 9-18 (15%), 15-25+ (5%), or browsingOnly (8%)
  const roll = rng();
  const browsingOnly = roll < 0.08;
  let desiredItemCount = 2;
  if (browsingOnly) {
    desiredItemCount = 0;
  } else if (roll < 0.50) {
    desiredItemCount = 1 + Math.floor(rng() * 3); // 1-3
  } else if (roll < 0.85) {
    desiredItemCount = 4 + Math.floor(rng() * 5); // 4-8
  } else if (roll < 0.96) {
    desiredItemCount = 9 + Math.floor(rng() * 10); // 9-18
  } else {
    desiredItemCount = 15 + Math.floor(rng() * 11); // 15-25
  }

  const prefersBudget = rng() < 0.4;
  const sortedPool = [...pool].sort((a, b) =>
    prefersBudget ? a.sellPricePaise - b.sellPricePaise : b.sellPricePaise - a.sellPricePaise,
  );

  const shoppingListMap = new Map<string, number>();
  let remaining = desiredItemCount;
  let safety = 0;
  while (remaining > 0 && sortedPool.length > 0 && safety < 40) {
    safety++;
    const idx = Math.floor(Math.pow(rng(), 1.35) * sortedPool.length);
    const prod = sortedPool[Math.min(idx, sortedPool.length - 1)];
    const qty = Math.min(remaining, 1 + Math.floor(rng() * 3));
    shoppingListMap.set(prod.id, (shoppingListMap.get(prod.id) ?? 0) + qty);
    remaining -= qty;
  }

  const shoppingList = Array.from(shoppingListMap.entries()).map(([productId, qty]) => ({
    productId,
    qty,
  }));

  const profile: CustomerShoppingProfile = {
    budgetPaise: 15000 + Math.floor(rng() * 250000),
    patienceSec: 25 + Math.floor(rng() * 30),
    walkSpeed: 1.55 + rng() * 0.55,
    desiredItemCount,
    prefersBudget,
    browsingOnly,
    preferredMethod: rng() < 0.58 ? 'cash' : 'card',
  };

  const name = FIRST_NAMES[Math.floor(rng() * FIRST_NAMES.length)];
  const gender: 'boy' | 'girl' = GIRL_NAMES.has(name) ? 'girl' : 'boy';
  const hairPool = gender === 'girl' ? GIRL_HAIR_STYLES : BOY_HAIR_STYLES;

  const appearance: CustomerAppearance = {
    gender,
    skinColor: SKIN_PALETTE[Math.floor(rng() * SKIN_PALETTE.length)],
    shirtColor: SHIRT_PALETTE[Math.floor(rng() * SHIRT_PALETTE.length)],
    pantsColor: PANTS_PALETTE[Math.floor(rng() * PANTS_PALETTE.length)],
    hairColor: HAIR_PALETTE[Math.floor(rng() * HAIR_PALETTE.length)],
    hairStyle: hairPool[Math.floor(rng() * hairPool.length)],
    heightScale: (gender === 'girl' ? 0.91 : 0.96) + rng() * 0.13,
  };

  return {
    id,
    name,
    appearance,
    profile,
    state: 'entering',
    hasBasket: false,
    hasTrolley: !browsingOnly && desiredItemCount >= 5,
    basketItems: [],
    shoppingList,
    x: (rng() - 0.5) * 2.0,
    z: 8.8,
    rotationY: Math.PI,
    targetShelfId: null,
    waitTimer: 0,
    dissatisfiedCount: 0,
    cashTenderedPaise: 0,
    paymentMethod: profile.preferredMethod,
  };
}

export function getUnlockedCustomizations(level: number) {
  return CUSTOMIZATION_CATALOG.filter((c) => c.unlockLevel <= level);
}
