import {
  DEFAULT_GRAPHICS_SETTINGS,
  DEFAULT_KEY_BINDINGS,
  createInitialShopSaveState,
} from './catalog';
import { ensureBusinessStateFields } from './business';
import { ensureDailyObjectivesState } from './objectives';
import type { GraphicsSettings, KeyBindings, ShopSaveState } from './types';
import { normalizeWeather } from './weather';

const SAVE_STORAGE_KEY = 'bazaarcraft_shop_save_v1';
const SETTINGS_STORAGE_KEY = 'bazaarcraft_graphics_settings_v1';
const KEYS_STORAGE_KEY = 'bazaarcraft_key_bindings_v1';

export function saveShopStateLocal(state: ShopSaveState): boolean {
  try {
    const payload: ShopSaveState = {
      ...state,
      savedAtMs: Date.now(),
    };
    window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function loadShopStateLocal(): ShopSaveState | null {
  try {
    const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ShopSaveState>;
    if (!parsed || typeof parsed.moneyPaise !== 'number' || !Array.isArray(parsed.shelves)) {
      return null;
    }
    const base = createInitialShopSaveState(parsed.shopName || 'VEXARO');
    const migratedShelves = parsed.shelves.map((s) => ({
      ...s,
      catalogId: s.catalogId ?? 'furn_shelf_standard',
      fixtureKind: s.fixtureKind ?? 'shelf',
    }));
    const hydrated: ShopSaveState = {
      ...base,
      ...parsed,
      shelves: migratedShelves,
      furniture: Array.isArray(parsed.furniture) && parsed.furniture.length > 0
        ? parsed.furniture
        : base.furniture,
      furnitureInventory: Array.isArray(parsed.furnitureInventory) ? parsed.furnitureInventory : [],
      savedLayouts: Array.isArray(parsed.savedLayouts) ? parsed.savedLayouts : [],
      moneyPaise: Math.max(0, Math.trunc(parsed.moneyPaise)),
      level: Math.max(1, Math.trunc(parsed.level ?? 1)),
      storageTier: Math.max(1, Math.min(3, Math.trunc(parsed.storageTier ?? 1))),
      xp: Math.max(0, Math.trunc(parsed.xp ?? 0)),
      xpToNext: Math.max(50, Math.trunc(parsed.xpToNext ?? 100)),
      customization: {
        ...base.customization,
        ...(parsed.customization ?? {}),
      },
      stats: {
        ...base.stats,
        ...(parsed.stats ?? {}),
      },
      dailyObjectives: ensureDailyObjectivesState(
        parsed.dailyObjectives,
        Math.max(1, Math.trunc(parsed.level ?? 1)),
      ),
      boxes: Array.isArray(parsed.boxes)
        ? parsed.boxes.map((b) => ({ ...b, carriedByPlayerId: null, isOpen: false }))
        : base.boxes,
      orders: Array.isArray(parsed.orders) ? parsed.orders : [],
      customPrices: parsed.customPrices && typeof parsed.customPrices === 'object' ? parsed.customPrices : {},
      dayMinutes:
        typeof parsed.dayMinutes === 'number' && Number.isFinite(parsed.dayMinutes)
          ? Math.max(480, Math.min(1320, parsed.dayMinutes))
          : 480,
      weather: normalizeWeather(parsed.weather),
      weatherAutoCycle: parsed.weatherAutoCycle !== false,
      lightsOn: parsed.lightsOn !== false,
      lightsOffMinutes:
        typeof parsed.lightsOffMinutes === 'number' && Number.isFinite(parsed.lightsOffMinutes)
          ? Math.max(0, parsed.lightsOffMinutes)
          : 0,
      dailyShift: parsed.dailyShift
        ? parsed.dailyShift
        : {
            dayNumber: Math.max(1, parsed.dailyObjectives?.dayNumber ?? 1),
            customersServed: 0,
            itemsSold: 0,
            grossSalesPaise: 0,
            wholesaleSpendPaise: 0,
            xpEarned: 0,
          },
    };
    return ensureBusinessStateFields(hydrated);
  } catch {
    return null;
  }
}

export function clearShopSaveLocal(): void {
  try {
    window.localStorage.removeItem(SAVE_STORAGE_KEY);
  } catch {
    // ignore storage failures
  }
}

export function saveGraphicsSettings(settings: GraphicsSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore
  }
}

export function loadGraphicsSettings(): GraphicsSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_GRAPHICS_SETTINGS };
    return { ...DEFAULT_GRAPHICS_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_GRAPHICS_SETTINGS };
  }
}

export function saveKeyBindings(keys: KeyBindings): void {
  try {
    window.localStorage.setItem(KEYS_STORAGE_KEY, JSON.stringify(keys));
  } catch {
    // ignore
  }
}

export function loadKeyBindings(): KeyBindings {
  try {
    const raw = window.localStorage.getItem(KEYS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_KEY_BINDINGS };
    return { ...DEFAULT_KEY_BINDINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_KEY_BINDINGS };
  }
}
