import type {
  DailyObjective,
  DailyObjectiveType,
  DailyObjectivesState,
} from './types';

export interface ObjectiveProgressEvent {
  type: DailyObjectiveType;
  amount: number;
}

export function getTodayDateKey(nowMs = Date.now()): string {
  const d = new Date(nowMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatRupeesCompact(paise: number): string {
  const rupees = Math.round(paise / 100);
  return `₹${rupees.toLocaleString('en-IN')}`;
}

export function generateDailyObjectives(
  dayNumber: number,
  shopLevel: number,
  dateKey = getTodayDateKey(),
): DailyObjectivesState {
  const safeDay = Math.max(1, Math.trunc(dayNumber));
  const safeLevel = Math.max(1, Math.trunc(shopLevel));

  if (safeDay === 1) {
    return {
      dayNumber: 1,
      dateKey,
      completedTotal: 0,
      objectives: [
        {
          id: 'obj-d1-restock',
          type: 'restock_shelves',
          title: 'Restock 3 shelves',
          target: 3,
          progress: 0,
          rewardMoneyPaise: 15000,
          rewardXp: 40,
          claimed: false,
        },
        {
          id: 'obj-d1-orders',
          type: 'place_orders',
          title: 'Place 2 wholesale orders',
          target: 2,
          progress: 0,
          rewardMoneyPaise: 12000,
          rewardXp: 35,
          claimed: false,
        },
        {
          id: 'obj-d1-sell',
          type: 'sell_items',
          title: 'Sell 50 items',
          target: 50,
          progress: 0,
          rewardMoneyPaise: 35000,
          rewardXp: 90,
          claimed: false,
        },
      ],
    };
  }

  const sellTarget = Math.min(80, 30 + (safeLevel - 1) * 12 + (safeDay % 3) * 10);
  const restockTarget = Math.min(8, 3 + Math.floor((safeLevel + safeDay) / 3));
  const customerTarget = Math.min(12, 4 + safeLevel + (safeDay % 2));
  const revenueTargetPaise = (500 + safeLevel * 250 + (safeDay % 3) * 150) * 100;
  const orderTarget = Math.min(5, 2 + Math.floor(safeLevel / 2));

  const pool: DailyObjective[] = [
    {
      id: `obj-d${safeDay}-sell`,
      type: 'sell_items',
      title: `Sell ${sellTarget} items`,
      target: sellTarget,
      progress: 0,
      rewardMoneyPaise: sellTarget * 700,
      rewardXp: Math.round(sellTarget * 1.8),
      claimed: false,
    },
    {
      id: `obj-d${safeDay}-restock`,
      type: 'restock_shelves',
      title: `Restock ${restockTarget} shelves`,
      target: restockTarget,
      progress: 0,
      rewardMoneyPaise: restockTarget * 5500,
      rewardXp: restockTarget * 15,
      claimed: false,
    },
    {
      id: `obj-d${safeDay}-customers`,
      type: 'serve_customers',
      title: `Serve ${customerTarget} customers`,
      target: customerTarget,
      progress: 0,
      rewardMoneyPaise: customerTarget * 4500,
      rewardXp: customerTarget * 14,
      claimed: false,
    },
    {
      id: `obj-d${safeDay}-revenue`,
      type: 'earn_revenue',
      title: `Earn ${formatRupeesCompact(revenueTargetPaise)} in sales`,
      target: revenueTargetPaise,
      progress: 0,
      rewardMoneyPaise: Math.round(revenueTargetPaise * 0.25),
      rewardXp: 60 + safeLevel * 15,
      claimed: false,
    },
    {
      id: `obj-d${safeDay}-orders`,
      type: 'place_orders',
      title: `Place ${orderTarget} wholesale orders`,
      target: orderTarget,
      progress: 0,
      rewardMoneyPaise: orderTarget * 6500,
      rewardXp: orderTarget * 18,
      claimed: false,
    },
    {
      id: `obj-d${safeDay}-customize`,
      type: 'customize_store',
      title: 'Apply 1 store customization',
      target: 1,
      progress: 0,
      rewardMoneyPaise: 12500,
      rewardXp: 45,
      claimed: false,
    },
  ];

  // Pick 3 distinct objectives deterministically based on dayNumber
  const offset = (safeDay - 2) % pool.length;
  const picked: DailyObjective[] = [];
  for (let i = 0; i < 3; i++) {
    picked.push(pool[(offset + i * 2) % pool.length]);
  }

  return {
    dayNumber: safeDay,
    dateKey,
    objectives: picked,
    completedTotal: 0,
  };
}

export function createInitialDailyObjectivesState(
  shopLevel = 1,
  dateKey = getTodayDateKey(),
): DailyObjectivesState {
  return generateDailyObjectives(1, shopLevel, dateKey);
}

export function ensureDailyObjectivesState(
  existing: DailyObjectivesState | undefined | null,
  shopLevel: number,
  dateKey = getTodayDateKey(),
): DailyObjectivesState {
  if (!existing || !Array.isArray(existing.objectives) || existing.objectives.length === 0) {
    return createInitialDailyObjectivesState(shopLevel, dateKey);
  }

  const allClaimed = existing.objectives.every((o) => o.claimed);
  if (existing.dateKey !== dateKey && allClaimed) {
    const next = generateDailyObjectives(existing.dayNumber + 1, shopLevel, dateKey);
    return {
      ...next,
      completedTotal: existing.completedTotal ?? 0,
    };
  }

  return {
    dayNumber: Math.max(1, Math.trunc(existing.dayNumber || 1)),
    dateKey: existing.dateKey || dateKey,
    completedTotal: Math.max(0, Math.trunc(existing.completedTotal || 0)),
    objectives: existing.objectives.map((o) => ({
      ...o,
      target: Math.max(1, Math.trunc(o.target)),
      progress: Math.max(0, Math.min(Math.trunc(o.target), Math.trunc(o.progress))),
      rewardMoneyPaise: Math.max(0, Math.trunc(o.rewardMoneyPaise)),
      rewardXp: Math.max(0, Math.trunc(o.rewardXp)),
      claimed: Boolean(o.claimed),
    })),
  };
}

export function areAllDailyObjectivesCompleted(daily: DailyObjectivesState): boolean {
  return daily.objectives.length > 0 && daily.objectives.every((o) => o.claimed);
}

export function advanceDailyObjectives(
  daily: DailyObjectivesState,
  event: ObjectiveProgressEvent,
): {
  dailyObjectives: DailyObjectivesState;
  bonusMoneyPaise: number;
  bonusXp: number;
  newlyCompleted: DailyObjective[];
} {
  const delta = Math.trunc(event.amount);
  if (!Number.isFinite(delta) || delta <= 0) {
    return {
      dailyObjectives: daily,
      bonusMoneyPaise: 0,
      bonusXp: 0,
      newlyCompleted: [],
    };
  }

  let changed = false;
  let bonusMoneyPaise = 0;
  let bonusXp = 0;
  const newlyCompleted: DailyObjective[] = [];

  const nextObjectives = daily.objectives.map((obj) => {
    if (obj.type !== event.type || obj.claimed) {
      return obj;
    }
    const nextProgress = Math.min(obj.target, obj.progress + delta);
    if (nextProgress === obj.progress) {
      return obj;
    }
    changed = true;
    const completedNow = nextProgress >= obj.target;
    const updated: DailyObjective = {
      ...obj,
      progress: nextProgress,
      claimed: completedNow,
    };
    if (completedNow) {
      bonusMoneyPaise += obj.rewardMoneyPaise;
      bonusXp += obj.rewardXp;
      newlyCompleted.push(updated);
    }
    return updated;
  });

  if (!changed) {
    return {
      dailyObjectives: daily,
      bonusMoneyPaise: 0,
      bonusXp: 0,
      newlyCompleted: [],
    };
  }

  return {
    dailyObjectives: {
      ...daily,
      objectives: nextObjectives,
      completedTotal: daily.completedTotal + newlyCompleted.length,
    },
    bonusMoneyPaise,
    bonusXp,
    newlyCompleted,
  };
}
