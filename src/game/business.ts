import {
  BUSINESS_LICENSES_CATALOG,
  PRODUCT_CATALOG,
  STAFF_ROLE_CATALOG,
  STORE_UPGRADES_CATALOG,
  TOOLS_CATALOG,
  VEHICLES_CATALOG,
  createInitialFinanceLedger,
  getFurnitureById,
  getProductById,
} from './catalog';
import { applyXpAndUnlocks, formatINR, restockShelfFromBox } from './economy';
import { getShelfCatalogId } from './placement';
import { normalizeWeather, pickDailyWeather } from './weather';
import type {
  BusinessLicenseId,
  ElectricityBreakdown,
  EndOfDaySummaryData,
  ProductCategory,
  PromoOfferState,
  ShelfState,
  ShopSaveState,
  StaffMember,
  StaffRoleId,
  StoreUpgradesState,
} from './types';

const STAFF_FIRST_NAMES = [
  'Karan', 'Sneha', 'Imran', 'Pooja', 'Aditya', 'Nisha', 'Raghav', 'Zoya',
];

export const PERISHABLE_CATEGORIES: ReadonlySet<ProductCategory> = new Set([
  'dairy',
  'bakery',
  'frozen',
]);

export function ensureBusinessStateFields(state: ShopSaveState): ShopSaveState {
  const baseFinance = createInitialFinanceLedger();
  const dayNumber = Math.max(1, state.dailyShift?.dayNumber ?? state.dailyObjectives?.dayNumber ?? 1);
  const vCount = Math.max(0, Math.min(3, Math.trunc(state.vending?.machineCount ?? 0)));
  const maxStock = vCount * 24;
  return {
    ...state,
    storageTier: Math.max(1, Math.min(3, Math.trunc(state.storageTier ?? 1))),
    upperFloorTier: Math.max(1, Math.min(3, Math.trunc(state.upperFloorTier ?? 1))),
    ownedToolIds: Array.isArray(state.ownedToolIds) ? [...state.ownedToolIds] : [],
    vehicleTier: Math.max(1, Math.min(3, Math.trunc(state.vehicleTier ?? 1))),
    bank: {
      activeLoanPaise: Math.max(0, Math.trunc(state.bank?.activeLoanPaise ?? 0)),
      totalBorrowedPaise: Math.max(0, Math.trunc(state.bank?.totalBorrowedPaise ?? 0)),
      totalRepaidPaise: Math.max(0, Math.trunc(state.bank?.totalRepaidPaise ?? 0)),
    },
    vending: {
      machineCount: vCount,
      stockUnits: Math.max(0, Math.min(maxStock, Math.trunc(state.vending?.stockUnits ?? 0))),
      maxStockUnits: maxStock,
      pendingRevenuePaise: Math.max(0, Math.trunc(state.vending?.pendingRevenuePaise ?? 0)),
      totalEarnedPaise: Math.max(0, Math.trunc(state.vending?.totalEarnedPaise ?? 0)),
    },
    musicTrackId: state.musicTrackId ?? 'none',
    staff: Array.isArray(state.staff) ? state.staff : [],
    upgrades: {
      digitalTags: Boolean(state.upgrades?.digitalTags),
      cctvSecurity: Boolean(state.upgrades?.cctvSecurity),
      freshnessMonitor: Boolean(state.upgrades?.freshnessMonitor),
      expressTrolleys: Boolean(state.upgrades?.expressTrolleys),
    },
    licenses: Array.isArray(state.licenses) ? state.licenses : [],
    customPrices: state.customPrices ? { ...state.customPrices } : {},
    activePromo: state.activePromo ? { ...state.activePromo } : null,
    dayMinutes:
      typeof state.dayMinutes === 'number' && Number.isFinite(state.dayMinutes)
        ? Math.max(480, Math.min(1320, state.dayMinutes))
        : 480,
    weather: normalizeWeather(state.weather),
    weatherAutoCycle: state.weatherAutoCycle !== false,
    lightsOn: state.lightsOn !== false,
    lightsOffMinutes:
      typeof state.lightsOffMinutes === 'number' && Number.isFinite(state.lightsOffMinutes)
        ? Math.max(0, state.lightsOffMinutes)
        : 0,
    dailyShift: state.dailyShift
      ? { ...state.dailyShift }
      : {
          dayNumber,
          customersServed: 0,
          itemsSold: 0,
          grossSalesPaise: 0,
          wholesaleSpendPaise: 0,
          xpEarned: 0,
        },
    finance: {
      ...baseFinance,
      ...(state.finance ?? {}),
      itemSalesCounts: { ...(state.finance?.itemSalesCounts ?? {}) },
      shelfFreshnessPct: { ...(state.finance?.shelfFreshnessPct ?? {}) },
      cleanlinessPct:
        typeof state.finance?.cleanlinessPct === 'number'
          ? Math.max(0, Math.min(100, state.finance.cleanlinessPct))
          : 100,
    },
  };
}

export function getEffectiveSellPricePaise(
  baseSellPaise: number,
  category: ProductCategory,
  state: Pick<ShopSaveState, 'upgrades' | 'licenses' | 'staff' | 'customPrices' | 'activePromo'>,
  productId?: string,
): number {
  const customOverride = productId ? state.customPrices?.[productId] : undefined;
  let retailPaise = baseSellPaise;
  if (typeof customOverride === 'number' && Number.isFinite(customOverride) && customOverride > 0) {
    retailPaise = Math.round(customOverride);
  } else {
    let multiplierBps = 10000;
    if (state.upgrades?.digitalTags) {
      multiplierBps += 800; // +8% digital tag dynamic pricing
    }
    if (
      state.licenses?.includes('cold_chain_permit') &&
      (category === 'dairy' || category === 'frozen')
    ) {
      multiplierBps += 1000; // +10% cold-chain margin
    }
    if (
      state.licenses?.includes('artisan_margin_permit') &&
      (category === 'bakery' || category === 'beverages')
    ) {
      multiplierBps += 1200; // +12% bakery & beverage margin
    }
    if (state.staff?.some((s) => s.active && s.role === 'manager')) {
      multiplierBps += 500; // +5% manager supervision tip/merchandising uplift
    }
    if (multiplierBps !== 10000) {
      retailPaise = Math.round((baseSellPaise * multiplierBps) / 10000);
    }
  }

  if (productId && state.activePromo && state.activePromo.productId === productId) {
    const pct = state.activePromo.discountPct;
    retailPaise = Math.max(100, Math.round((retailPaise * (100 - pct)) / 100));
  }
  return retailPaise;
}

export function setActivePromo(
  state: ShopSaveState,
  promo: PromoOfferState | null,
): ShopSaveState {
  return {
    ...state,
    activePromo: promo ? { ...promo } : null,
  };
}

export function recordFloorSpillCleaned(state: ShopSaveState): {
  state: ShopSaveState;
  xpEarned: number;
  cleanlinessPct: number;
  leveledUpTo: number | null;
} {
  const safe = ensureBusinessStateFields(state);
  const hasProBroom = safe.ownedToolIds?.includes('tool_broom_pro') ?? false;
  const gain = hasProBroom ? 12 : 8;
  const nextClean = Math.min(100, Math.round((safe.finance.cleanlinessPct + gain) * 10) / 10);
  const xpEarned = hasProBroom ? 16 : 12;
  const withClean: ShopSaveState = {
    ...safe,
    finance: {
      ...safe.finance,
      cleanlinessPct: nextClean,
    },
  };
  const progressed = applyXpAndUnlocks(withClean, xpEarned);
  return {
    state: progressed.state,
    xpEarned,
    cleanlinessPct: nextClean,
    leveledUpTo: progressed.leveledUpTo,
  };
}

export function setProductRetailPrice(
  state: ShopSaveState,
  productId: string,
  pricePaise: number,
): ShopSaveState {
  const safePrice = Math.max(100, Math.min(200000, Math.round(pricePaise)));
  return {
    ...state,
    customPrices: {
      ...(state.customPrices ?? {}),
      [productId]: safePrice,
    },
  };
}

export interface PriceDemandEvaluation {
  marginPct: number;
  marketRatio: number;
  demandLabel: 'High Demand' | 'Fair' | 'Overpriced';
  isOverpriced: boolean;
  buyProbability: number;
}

export function evaluatePriceDemand(
  unitCostPaise: number,
  marketSellPaise: number,
  retailSellPaise: number,
): PriceDemandEvaluation {
  const safeMarket = Math.max(100, marketSellPaise);
  const safeCost = Math.max(1, unitCostPaise);
  const marginPct = Math.round(((retailSellPaise - safeCost) / safeCost) * 100);
  const marketRatio = retailSellPaise / safeMarket;
  if (marketRatio <= 0.96) {
    return {
      marginPct,
      marketRatio,
      demandLabel: 'High Demand',
      isOverpriced: false,
      buyProbability: 1,
    };
  }
  if (marketRatio <= 1.2) {
    return {
      marginPct,
      marketRatio,
      demandLabel: 'Fair',
      isOverpriced: false,
      buyProbability: marketRatio <= 1.08 ? 0.96 : 0.85,
    };
  }
  return {
    marginPct,
    marketRatio,
    demandLabel: 'Overpriced',
    isOverpriced: true,
    buyProbability: marketRatio <= 1.4 ? 0.4 : 0.1,
  };
}

export interface DayClockInfo {
  minutes: number;
  formattedTime: string;
  phase: 'morning' | 'day' | 'sunset' | 'night';
  demandTag: string;
  sunProgress: number; // 0 at 08:00 AM -> 1 at 22:00 PM
  isClosingTime: boolean;
}

export function getDayClockInfo(dayMinutes = 480): DayClockInfo {
  const clamped = Math.max(480, Math.min(1320, dayMinutes));
  const totalMins = Math.floor(clamped);
  const hours24 = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  const suffix = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  const formattedTime = `${String(hours12).padStart(2, '0')}:${String(mins).padStart(2, '0')} ${suffix}`;
  const sunProgress = (clamped - 480) / (1320 - 480);

  let phase: DayClockInfo['phase'] = 'day';
  let demandTag = 'Steady Traffic';
  if (clamped < 630) {
    phase = 'morning';
    demandTag = 'Morning Rush';
  } else if (clamped < 990) {
    phase = 'day';
    demandTag = clamped < 840 ? 'Midday Sunny' : 'Afternoon Shoppers';
  } else if (clamped < 1140) {
    phase = 'sunset';
    demandTag = 'Evening Rush';
  } else {
    phase = 'night';
    demandTag = clamped >= 1275 ? 'Closing Soon' : 'Late Evening';
  }

  return {
    minutes: clamped,
    formattedTime,
    phase,
    demandTag,
    sunProgress,
    isClosingTime: clamped >= 1320,
  };
}

export function computeDailyElectricityBreakdown(state: ShopSaveState): ElectricityBreakdown {
  let fridgeCount = 0;
  for (const shelf of state.shelves) {
    const def = getFurnitureById(getShelfCatalogId(shelf));
    if (shelf.fixtureKind === 'refrigerator' || def?.kind === 'refrigerator') {
      fridgeCount += 1;
    }
  }
  const fridgeCostPaise = fridgeCount * 1200; // ₹12/day per active cooler or deep freezer
  const rawLightingHvacPaise = 1000 + Math.max(0, state.hallTier - 1) * 700; // ₹10 base + ₹7 per hall wing
  const lightingSharePaise = Math.round(rawLightingHvacPaise * 0.6);
  const offMinutes = Math.max(0, state.lightsOffMinutes ?? 0);
  let lightingSavedPaise = 0;
  if (offMinutes > 0) {
    lightingSavedPaise = Math.round(lightingSharePaise * Math.min(1, offMinutes / 720));
  } else if (state.lightsOn === false) {
    lightingSavedPaise = Math.round(lightingSharePaise * 0.5);
  }
  const lightingHvacPaise = Math.max(400, rawLightingHvacPaise - lightingSavedPaise);
  return {
    fridgeCount,
    fridgeCostPaise,
    lightingHvacPaise,
    totalPaise: fridgeCostPaise + lightingHvacPaise,
  };
}

export function computeEndOfDaySummary(state: ShopSaveState): EndOfDaySummaryData {
  const shift = state.dailyShift ?? {
    dayNumber: state.dailyObjectives?.dayNumber ?? 1,
    customersServed: 0,
    itemsSold: 0,
    grossSalesPaise: 0,
    wholesaleSpendPaise: 0,
    xpEarned: 0,
  };
  const rentAndUtilitiesPaise = 4000 + Math.max(0, state.hallTier - 1) * 2500; // ₹40 base + ₹25 per tier
  const electricityDetails = computeDailyElectricityBreakdown(state);
  const electricityPaise = electricityDetails.totalPaise;
  const activeStaffCount = (state.staff ?? []).filter((s) => s.active).length;
  const staffWagesPaise = activeStaffCount * 2000;
  const netProfitPaise =
    shift.grossSalesPaise -
    shift.wholesaleSpendPaise -
    rentAndUtilitiesPaise -
    electricityPaise -
    staffWagesPaise;

  return {
    dayNumber: shift.dayNumber,
    customersServed: shift.customersServed,
    itemsSold: shift.itemsSold,
    grossSalesPaise: shift.grossSalesPaise,
    wholesaleSpendPaise: shift.wholesaleSpendPaise,
    rentAndUtilitiesPaise,
    electricityPaise,
    electricityDetails,
    staffWagesPaise,
    netProfitPaise,
    xpEarned: shift.xpEarned,
  };
}

export function completeEndOfDayShift(state: ShopSaveState, nowMs = Date.now()): ShopSaveState {
  const safe = ensureBusinessStateFields(state);
  const summary = computeEndOfDaySummary(safe);
  const deduction = summary.rentAndUtilitiesPaise + summary.electricityPaise + summary.staffWagesPaise;
  const nextMoney = Math.max(0, safe.moneyPaise - deduction);
  const nextDayNumber = summary.dayNumber + 1;
  const nextWeather =
    safe.weatherAutoCycle !== false
      ? pickDailyWeather(nextDayNumber, normalizeWeather(safe.weather))
      : normalizeWeather(safe.weather);
  return {
    ...safe,
    moneyPaise: nextMoney,
    isOpen: false,
    dayMinutes: 480,
    weather: nextWeather,
    lightsOffMinutes: 0,
    dailyShift: {
      dayNumber: nextDayNumber,
      customersServed: 0,
      itemsSold: 0,
      grossSalesPaise: 0,
      wholesaleSpendPaise: 0,
      xpEarned: 0,
    },
    finance: {
      ...safe.finance,
      staffWagesPaise: safe.finance.staffWagesPaise + summary.staffWagesPaise,
    },
    savedAtMs: nowMs,
  };
}

export function hireStaffMember(
  state: ShopSaveState,
  role: StaffRoleId,
  nowMs = Date.now(),
): { ok: true; state: ShopSaveState; member: StaffMember } | { ok: false; error: string } {
  const def = STAFF_ROLE_CATALOG.find((r) => r.role === role);
  if (!def) return { ok: false, error: 'Unknown staff role.' };
  if (state.level < def.unlockLevel) {
    return { ok: false, error: `${def.title} unlocks at Shop Level ${def.unlockLevel}.` };
  }
  const existingCount = (state.staff ?? []).filter((s) => s.role === role).length;
  if (existingCount >= 2) {
    return { ok: false, error: `Maximum of 2 ${def.title}s allowed per store.` };
  }
  if (state.moneyPaise < def.hireCostPaise) {
    return { ok: false, error: `Need ${formatINR(def.hireCostPaise)} signing bonus to hire ${def.title}.` };
  }

  const safe = ensureBusinessStateFields(state);
  const nameIdx = (safe.staff.length + existingCount * 2) % STAFF_FIRST_NAMES.length;
  const member: StaffMember = {
    id: `staff-${role}-${nowMs.toString(36)}-${safe.staff.length}`,
    role,
    name: `${STAFF_FIRST_NAMES[nameIdx]}`,
    wagePerMinutePaise: def.wagePerMinutePaise,
    active: true,
    hiredAtMs: nowMs,
  };

  return {
    ok: true,
    member,
    state: {
      ...safe,
      moneyPaise: safe.moneyPaise - def.hireCostPaise,
      staff: [...safe.staff, member],
      finance: {
        ...safe.finance,
        upgradesSpendPaise: safe.finance.upgradesSpendPaise + def.hireCostPaise,
      },
      savedAtMs: nowMs,
    },
  };
}

export function toggleStaffActive(state: ShopSaveState, staffId: string): ShopSaveState {
  const safe = ensureBusinessStateFields(state);
  return {
    ...safe,
    staff: safe.staff.map((m) => (m.id === staffId ? { ...m, active: !m.active } : m)),
  };
}

export function dismissStaffMember(state: ShopSaveState, staffId: string): ShopSaveState {
  const safe = ensureBusinessStateFields(state);
  return {
    ...safe,
    staff: safe.staff.filter((m) => m.id !== staffId),
  };
}

export function purchaseStoreUpgrade(
  state: ShopSaveState,
  upgradeId: keyof StoreUpgradesState,
): { ok: true; state: ShopSaveState } | { ok: false; error: string } {
  const def = STORE_UPGRADES_CATALOG.find((u) => u.id === upgradeId);
  if (!def) return { ok: false, error: 'Unknown store upgrade.' };
  const safe = ensureBusinessStateFields(state);
  if (safe.upgrades[upgradeId]) {
    return { ok: false, error: `${def.name} is already installed.` };
  }
  if (safe.level < def.unlockLevel) {
    return { ok: false, error: `${def.name} unlocks at Shop Level ${def.unlockLevel}.` };
  }
  if (safe.moneyPaise < def.costPaise) {
    return { ok: false, error: `Need ${formatINR(def.costPaise)} to install ${def.name}.` };
  }

  return {
    ok: true,
    state: {
      ...safe,
      moneyPaise: safe.moneyPaise - def.costPaise,
      upgrades: {
        ...safe.upgrades,
        [upgradeId]: true,
      },
      finance: {
        ...safe.finance,
        upgradesSpendPaise: safe.finance.upgradesSpendPaise + def.costPaise,
      },
    },
  };
}

export function purchaseBusinessLicense(
  state: ShopSaveState,
  licenseId: BusinessLicenseId,
): { ok: true; state: ShopSaveState } | { ok: false; error: string } {
  const def = BUSINESS_LICENSES_CATALOG.find((l) => l.id === licenseId);
  if (!def) return { ok: false, error: 'Unknown business license.' };
  const safe = ensureBusinessStateFields(state);
  if (safe.licenses.includes(licenseId)) {
    return { ok: false, error: `${def.name} is already active.` };
  }
  if (safe.level < def.unlockLevel) {
    return { ok: false, error: `${def.name} unlocks at Shop Level ${def.unlockLevel}.` };
  }
  if (safe.moneyPaise < def.costPaise) {
    return { ok: false, error: `Need ${formatINR(def.costPaise)} to acquire ${def.name}.` };
  }

  return {
    ok: true,
    state: {
      ...safe,
      moneyPaise: safe.moneyPaise - def.costPaise,
      licenses: [...safe.licenses, licenseId],
      finance: {
        ...safe.finance,
        upgradesSpendPaise: safe.finance.upgradesSpendPaise + def.costPaise,
      },
    },
  };
}

export function processPayrollCycle(
  state: ShopSaveState,
): { state: ShopSaveState; wagesPaidPaise: number } {
  const safe = ensureBusinessStateFields(state);
  const activeStaff = safe.staff.filter((s) => s.active);
  if (activeStaff.length === 0) {
    return { state: safe, wagesPaidPaise: 0 };
  }
  const duePaise = activeStaff.reduce((sum, s) => sum + s.wagePerMinutePaise, 0);
  const paidPaise = Math.min(safe.moneyPaise, duePaise);
  if (paidPaise <= 0) {
    return { state: safe, wagesPaidPaise: 0 };
  }
  return {
    wagesPaidPaise: paidPaise,
    state: {
      ...safe,
      moneyPaise: safe.moneyPaise - paidPaise,
      finance: {
        ...safe.finance,
        staffWagesPaise: safe.finance.staffWagesPaise + paidPaise,
      },
    },
  };
}

export function refreshPerishableShelves(
  state: ShopSaveState,
): { ok: true; state: ShopSaveState; refreshedCount: number; costPaise: number } | { ok: false; error: string } {
  const safe = ensureBusinessStateFields(state);
  const shelfFreshness = { ...safe.finance.shelfFreshnessPct };
  let refreshedCount = 0;

  for (const s of safe.shelves) {
    const prod = getProductById(s.productId);
    if (!prod || s.quantity <= 0 || !PERISHABLE_CATEGORIES.has(prod.category)) continue;
    const current = shelfFreshness[s.id] ?? 100;
    if (current < 90) {
      shelfFreshness[s.id] = 100;
      refreshedCount++;
    }
  }

  if (refreshedCount === 0) {
    return { ok: false, error: 'All perishable displays are already fresh.' };
  }

  const costPaise = refreshedCount * 1500; // ₹15 per display rotation/ice pack
  if (safe.moneyPaise < costPaise) {
    return { ok: false, error: `Need ${formatINR(costPaise)} for cold-pack rotation.` };
  }

  return {
    ok: true,
    refreshedCount,
    costPaise,
    state: {
      ...safe,
      moneyPaise: safe.moneyPaise - costPaise,
      finance: {
        ...safe.finance,
        wasteLossPaise: safe.finance.wasteLossPaise + costPaise,
        shelfFreshnessPct: shelfFreshness,
      },
    },
  };
}

/**
 * Pure helper used by an active Aisle Stock Clerk NPC to transfer items from a floor box
 * onto a compatible empty or low-stock display shelf.
 */
export function performAutoStockerTransfer(
  state: ShopSaveState,
  maxItems = 6,
): {
  changed: boolean;
  state: ShopSaveState;
  shelfId?: string;
  productId?: string;
  placedCount?: number;
} {
  const safe = ensureBusinessStateFields(state);
  const availableBoxes = safe.boxes.filter((b) => !b.carriedByPlayerId && b.quantity > 0);
  if (availableBoxes.length === 0) {
    return { changed: false, state: safe };
  }

  // Prefer topping up matching partial shelves first, then empty compatible shelves
  for (const preferMatching of [true, false]) {
    for (const box of availableBoxes) {
      const boxProd = getProductById(box.productId);
      if (!boxProd) continue;

      const candidates = safe.shelves
        .filter((s) => {
          if (s.quantity >= s.capacity) return false;
          const furnDef = getFurnitureById(getShelfCatalogId(s));
          if (
            furnDef?.allowedStorageTypes &&
            !furnDef.allowedStorageTypes.includes(boxProd.storageType)
          ) {
            return false;
          }
          if (furnDef?.allowedCategories && !furnDef.allowedCategories.includes(boxProd.category)) {
            return false;
          }
          if (preferMatching) {
            return s.productId === box.productId && s.quantity > 0;
          }
          return s.productId === null || s.quantity === 0;
        })
        .sort((a, b) => a.quantity / Math.max(1, a.capacity) - b.quantity / Math.max(1, b.capacity));

      const targetShelf = candidates[0];
      if (!targetShelf) continue;

      const res = restockShelfFromBox(targetShelf, box, maxItems);
      if (!res.ok) continue;

      const nextShelves = safe.shelves.map((s) => (s.id === targetShelf.id ? res.shelf : s));
      const nextBoxes =
        res.box.quantity <= 0
          ? safe.boxes.filter((b) => b.id !== box.id)
          : safe.boxes.map((b) => (b.id === box.id ? res.box : b));

      const nextFreshness = { ...safe.finance.shelfFreshnessPct };
      nextFreshness[targetShelf.id] = 100;

      return {
        changed: true,
        shelfId: targetShelf.id,
        productId: box.productId,
        placedCount: res.placedCount,
        state: {
          ...safe,
          shelves: nextShelves,
          boxes: nextBoxes,
          finance: {
            ...safe.finance,
            shelfFreshnessPct: nextFreshness,
          },
        },
      };
    }
  }

  return { changed: false, state: safe };
}

export interface LowStockShelfAlert {
  shelfId: string;
  productId: string | null;
  productName: string;
  quantity: number;
  capacity: number;
  fillPct: number;
  boxStock: number;
}

export interface BusinessAnalyticsSummary {
  grossRevenuePaise: number;
  totalExpensesPaise: number;
  netProfitPaise: number;
  satisfactionPct: number;
  cleanlinessPct: number;
  activeStaffCount: number;
  wagePerMinuteTotalPaise: number;
  topSellers: Array<{ productId: string; name: string; unitsSold: number }>;
  slowMovers: Array<{ productId: string; name: string; unitsSold: number }>;
  lowStockAlerts: LowStockShelfAlert[];
  expiringShelves: Array<{ shelfId: string; productName: string; freshnessPct: number }>;
}

export function computeBusinessAnalytics(state: ShopSaveState): BusinessAnalyticsSummary {
  const safe = ensureBusinessStateFields(state);
  const f = safe.finance;
  const grossRevenuePaise = Math.max(f.grossRevenuePaise, safe.stats.totalRevenuePaise);
  const totalExpensesPaise =
    f.wholesaleSpendPaise +
    f.staffWagesPaise +
    f.upgradesSpendPaise +
    f.wasteLossPaise +
    f.shrinkageLostPaise;
  const netProfitPaise = grossRevenuePaise - totalExpensesPaise;

  const served = safe.stats.customersServed;
  const dissat = safe.stats.dissatisfiedCustomers;
  const baseSatisfaction =
    served + dissat === 0 ? 100 : Math.round((served / (served + dissat)) * 100);
  const satisfactionPct = Math.max(
    10,
    Math.min(100, Math.round(baseSatisfaction * (0.75 + 0.25 * (f.cleanlinessPct / 100)))),
  );

  const unlockedProducts = PRODUCT_CATALOG.filter((p) => p.unlockLevel <= safe.level);
  const salesRows = unlockedProducts.map((p) => ({
    productId: p.id,
    name: p.name,
    unitsSold: f.itemSalesCounts[p.id] ?? 0,
  }));

  const topSellers = [...salesRows]
    .filter((r) => r.unitsSold > 0)
    .sort((a, b) => b.unitsSold - a.unitsSold)
    .slice(0, 4);

  const slowMovers = [...salesRows]
    .sort((a, b) => a.unitsSold - b.unitsSold)
    .slice(0, 4);

  const boxStockByProd = new Map<string, number>();
  for (const b of safe.boxes) {
    boxStockByProd.set(b.productId, (boxStockByProd.get(b.productId) ?? 0) + b.quantity);
  }

  const lowStockAlerts: LowStockShelfAlert[] = [];
  const expiringShelves: Array<{ shelfId: string; productName: string; freshnessPct: number }> = [];

  for (const s of safe.shelves) {
    const fillPct = Math.round((s.quantity / Math.max(1, s.capacity)) * 100);
    const prod = getProductById(s.productId);
    if (s.quantity === 0 || fillPct < 25) {
      lowStockAlerts.push({
        shelfId: s.id,
        productId: s.productId,
        productName: prod?.name ?? 'Empty Display',
        quantity: s.quantity,
        capacity: s.capacity,
        fillPct,
        boxStock: s.productId ? (boxStockByProd.get(s.productId) ?? 0) : 0,
      });
    }
    if (prod && s.quantity > 0 && PERISHABLE_CATEGORIES.has(prod.category)) {
      const fresh = Math.round(f.shelfFreshnessPct[s.id] ?? 100);
      if (fresh < 70) {
        expiringShelves.push({
          shelfId: s.id,
          productName: prod.name,
          freshnessPct: fresh,
        });
      }
    }
  }

  const activeStaff = safe.staff.filter((s) => s.active);
  const wagePerMinuteTotalPaise = activeStaff.reduce((sum, s) => sum + s.wagePerMinutePaise, 0);

  return {
    grossRevenuePaise,
    totalExpensesPaise,
    netProfitPaise,
    satisfactionPct,
    cleanlinessPct: Math.round(f.cleanlinessPct),
    activeStaffCount: activeStaff.length,
    wagePerMinuteTotalPaise,
    topSellers,
    slowMovers,
    lowStockAlerts,
    expiringShelves,
  };
}

export function getLowStockProductIds(shelves: ShelfState[]): Set<string> {
  const low = new Set<string>();
  for (const s of shelves) {
    if (s.productId && s.quantity / Math.max(1, s.capacity) < 0.25) {
      low.add(s.productId);
    }
  }
  return low;
}

export function getBankCreditLimitPaise(level: number): number {
  return Math.max(1, Math.trunc(level)) * 100000; // ₹1,000 per Store Level
}

export function takeBankLoan(
  state: ShopSaveState,
  principalPaise: number,
): { ok: true; state: ShopSaveState; dueWithFeePaise: number } | { ok: false; error: string } {
  const safe = ensureBusinessStateFields(state);
  const cleanPrincipal = Math.trunc(principalPaise);
  if (!Number.isFinite(cleanPrincipal) || cleanPrincipal <= 0) {
    return { ok: false, error: 'Loan amount must be positive.' };
  }
  const creditLimit = getBankCreditLimitPaise(safe.level);
  const currentDebt = safe.bank?.activeLoanPaise ?? 0;
  const feePaise = Math.round(cleanPrincipal * 0.1);
  const dueWithFeePaise = cleanPrincipal + feePaise;
  if (currentDebt + dueWithFeePaise > creditLimit) {
    return {
      ok: false,
      error: `Exceeds Store Level ${safe.level} credit line (${formatINR(creditLimit)} max total debt).`,
    };
  }
  return {
    ok: true,
    dueWithFeePaise,
    state: {
      ...safe,
      moneyPaise: safe.moneyPaise + cleanPrincipal,
      bank: {
        activeLoanPaise: currentDebt + dueWithFeePaise,
        totalBorrowedPaise: (safe.bank?.totalBorrowedPaise ?? 0) + cleanPrincipal,
        totalRepaidPaise: safe.bank?.totalRepaidPaise ?? 0,
      },
    },
  };
}

export function repayBankLoan(
  state: ShopSaveState,
  amountPaise: number,
): { ok: true; state: ShopSaveState; paidPaise: number } | { ok: false; error: string } {
  const safe = ensureBusinessStateFields(state);
  const currentDebt = safe.bank?.activeLoanPaise ?? 0;
  if (currentDebt <= 0) {
    return { ok: false, error: 'No active bank loan to repay.' };
  }
  const targetPay = Math.min(currentDebt, Math.max(0, Math.trunc(amountPaise)));
  if (targetPay <= 0) {
    return { ok: false, error: 'Enter a valid repayment amount.' };
  }
  if (safe.moneyPaise < targetPay) {
    return { ok: false, error: `Insufficient cash to repay ${formatINR(targetPay)}.` };
  }
  return {
    ok: true,
    paidPaise: targetPay,
    state: {
      ...safe,
      moneyPaise: safe.moneyPaise - targetPay,
      bank: {
        activeLoanPaise: currentDebt - targetPay,
        totalBorrowedPaise: safe.bank?.totalBorrowedPaise ?? 0,
        totalRepaidPaise: (safe.bank?.totalRepaidPaise ?? 0) + targetPay,
      },
    },
  };
}

export const VENDING_MACHINE_COSTS_PAISE = [40000, 75000, 120000] as const;
export const VENDING_RESTOCK_COST_PAISE = 12000;

export function buyVendingMachineUnit(
  state: ShopSaveState,
): { ok: true; state: ShopSaveState; machineCount: number } | { ok: false; error: string } {
  const safe = ensureBusinessStateFields(state);
  const current = safe.vending?.machineCount ?? 0;
  if (current >= 3) {
    return { ok: false, error: 'Maximum of 3 sidewalk Vending Machines already installed.' };
  }
  const cost = VENDING_MACHINE_COSTS_PAISE[current] ?? 120000;
  if (safe.moneyPaise < cost) {
    return { ok: false, error: `Need ${formatINR(cost)} to install Vending Machine #${current + 1}.` };
  }
  const nextCount = current + 1;
  const nextMaxStock = nextCount * 24;
  return {
    ok: true,
    machineCount: nextCount,
    state: {
      ...safe,
      moneyPaise: safe.moneyPaise - cost,
      vending: {
        machineCount: nextCount,
        stockUnits: (safe.vending?.stockUnits ?? 0) + 12,
        maxStockUnits: nextMaxStock,
        pendingRevenuePaise: safe.vending?.pendingRevenuePaise ?? 0,
        totalEarnedPaise: safe.vending?.totalEarnedPaise ?? 0,
      },
    },
  };
}

export function restockVendingMachines(
  state: ShopSaveState,
): { ok: true; state: ShopSaveState; addedUnits: number } | { ok: false; error: string } {
  const safe = ensureBusinessStateFields(state);
  const v = safe.vending!;
  if (v.machineCount <= 0) {
    return { ok: false, error: 'Install a Vending Machine first.' };
  }
  const room = v.maxStockUnits - v.stockUnits;
  if (room <= 0) {
    return { ok: false, error: 'Vending machines are already 100% stocked.' };
  }
  const cost = VENDING_RESTOCK_COST_PAISE;
  if (safe.moneyPaise < cost) {
    return { ok: false, error: `Need ${formatINR(cost)} to restock vending snacks & cold drinks.` };
  }
  return {
    ok: true,
    addedUnits: room,
    state: {
      ...safe,
      moneyPaise: safe.moneyPaise - cost,
      vending: {
        ...v,
        stockUnits: v.maxStockUnits,
      },
    },
  };
}

export function collectVendingRevenue(
  state: ShopSaveState,
): { ok: true; state: ShopSaveState; collectedPaise: number } | { ok: false; error: string } {
  const safe = ensureBusinessStateFields(state);
  const pending = safe.vending?.pendingRevenuePaise ?? 0;
  if (pending <= 0) {
    return { ok: false, error: 'No pending vending cash to collect yet.' };
  }
  return {
    ok: true,
    collectedPaise: pending,
    state: {
      ...safe,
      moneyPaise: safe.moneyPaise + pending,
      vending: {
        ...safe.vending!,
        pendingRevenuePaise: 0,
      },
    },
  };
}

export function tickVendingPassiveSales(
  state: ShopSaveState,
  unitsSold: number,
  pricePerUnitPaise = 4500,
): ShopSaveState {
  const safe = ensureBusinessStateFields(state);
  const v = safe.vending!;
  if (v.machineCount <= 0 || v.stockUnits <= 0 || unitsSold <= 0) return safe;
  const sold = Math.min(v.stockUnits, Math.trunc(unitsSold));
  const earned = sold * pricePerUnitPaise;
  return {
    ...safe,
    vending: {
      ...v,
      stockUnits: v.stockUnits - sold,
      pendingRevenuePaise: v.pendingRevenuePaise + earned,
      totalEarnedPaise: v.totalEarnedPaise + earned,
    },
  };
}

export function purchaseStoreTool(
  state: ShopSaveState,
  toolId: string,
): { ok: true; state: ShopSaveState } | { ok: false; error: string } {
  const safe = ensureBusinessStateFields(state);
  const def = TOOLS_CATALOG.find((t) => t.id === toolId);
  if (!def) return { ok: false, error: 'Unknown store tool.' };
  if (safe.ownedToolIds?.includes(def.id)) {
    return { ok: false, error: `${def.name} is already owned.` };
  }
  if (safe.level < def.unlockLevel) {
    return { ok: false, error: `${def.name} unlocks at Store Level ${def.unlockLevel}.` };
  }
  if (safe.moneyPaise < def.costPaise) {
    return { ok: false, error: `Need ${formatINR(def.costPaise)} to buy ${def.name}.` };
  }
  return {
    ok: true,
    state: {
      ...safe,
      moneyPaise: safe.moneyPaise - def.costPaise,
      ownedToolIds: [...(safe.ownedToolIds ?? []), def.id],
      finance: {
        ...safe.finance,
        upgradesSpendPaise: safe.finance.upgradesSpendPaise + def.costPaise,
      },
    },
  };
}

export function purchaseDeliveryVehicle(
  state: ShopSaveState,
  vehicleId: string,
): { ok: true; state: ShopSaveState } | { ok: false; error: string } {
  const safe = ensureBusinessStateFields(state);
  const def = VEHICLES_CATALOG.find((v) => v.id === vehicleId);
  if (!def) return { ok: false, error: 'Unknown delivery vehicle.' };
  const currentTier = safe.vehicleTier ?? 1;
  if (currentTier >= def.tier) {
    return { ok: false, error: `${def.name} (or better) is already in your fleet.` };
  }
  if (safe.level < def.unlockLevel) {
    return { ok: false, error: `${def.name} unlocks at Store Level ${def.unlockLevel}.` };
  }
  if (safe.moneyPaise < def.costPaise) {
    return { ok: false, error: `Need ${formatINR(def.costPaise)} to upgrade to ${def.name}.` };
  }
  return {
    ok: true,
    state: {
      ...safe,
      moneyPaise: safe.moneyPaise - def.costPaise,
      vehicleTier: def.tier,
      finance: {
        ...safe.finance,
        upgradesSpendPaise: safe.finance.upgradesSpendPaise + def.costPaise,
      },
    },
  };
}
