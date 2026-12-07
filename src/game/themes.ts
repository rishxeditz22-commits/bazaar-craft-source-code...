export type UiThemeId =
  | 'pure_white'
  | 'luxury_gold'
  | 'sage_green'
  | 'sky_blue'
  | 'soft_pink';

export interface UiThemeDefinition {
  id: UiThemeId;
  name: string;
  tagline: string;
  isDefault?: boolean;
  swatches: {
    bg: string;
    surface: string;
    accent: string;
    ink: string;
  };
  vars: Record<string, string>;
}

export const UI_THEME_STORAGE_KEY = 'bazaarcraft_ui_theme_v1';
export const DEFAULT_UI_THEME_ID: UiThemeId = 'pure_white';

export const UI_THEMES: Record<UiThemeId, UiThemeDefinition> = {
  pure_white: {
    id: 'pure_white',
    name: 'Pure White',
    tagline: 'Crisp minimalist retail white with soft neutral elevation',
    isDefault: true,
    swatches: {
      bg: '#ffffff',
      surface: '#f8fafc',
      accent: '#059669',
      ink: '#0f172a',
    },
    vars: {
      '--ui-surface': '#ffffff',
      '--ui-surface-muted': '#f8fafc',
      '--ui-surface-subtle': '#f1f5f9',
      '--ui-hud-bg': 'rgba(255, 255, 255, 0.96)',
      '--ui-scrim': 'rgba(15, 23, 42, 0.32)',
      '--ui-border': '#e2e8f0',
      '--ui-border-strong': '#cbd5e1',
      '--ui-text': '#0f172a',
      '--ui-text-secondary': '#475569',
      '--ui-text-muted': '#64748b',
      '--ui-accent': '#059669',
      '--ui-accent-hover': '#047857',
      '--ui-accent-fg': '#ffffff',
      '--ui-accent-soft': '#ecfdf5',
      '--ui-accent-border': '#a7f3d0',
      '--ui-accent-text': '#065f46',
      '--ui-secondary-accent': '#0284c7',
      '--ui-secondary-hover': '#0369a1',
      '--ui-secondary-soft': '#f0f9ff',
      '--ui-secondary-border': '#bae6fd',
      '--ui-secondary-text': '#075985',
      '--ui-warm': '#d97706',
      '--ui-warm-soft': '#fffbeb',
      '--ui-warm-border': '#fde68a',
      '--ui-warm-text': '#92400e',
      '--ui-danger': '#dc2626',
      '--ui-danger-hover': '#b91c1c',
      '--ui-danger-soft': '#fef2f2',
      '--ui-danger-border': '#fecaca',
      '--ui-danger-text': '#991b1b',
      '--ui-kbd-bg': '#f1f5f9',
      '--ui-kbd-border': '#cbd5e1',
      '--ui-kbd-text': '#0f172a',
      '--ui-shadow': '0 10px 30px rgba(15, 23, 42, 0.08), 0 2px 8px rgba(15, 23, 42, 0.04)',
      '--ui-shadow-lg': '0 22px 50px rgba(15, 23, 42, 0.14), 0 4px 14px rgba(15, 23, 42, 0.06)',
    },
  },
  luxury_gold: {
    id: 'luxury_gold',
    name: 'Luxury Gold',
    tagline: 'Warm alabaster ivory with burnished champagne gold',
    swatches: {
      bg: '#fffdf8',
      surface: '#faf5ea',
      accent: '#b45309',
      ink: '#1f1a12',
    },
    vars: {
      '--ui-surface': '#fffdf8',
      '--ui-surface-muted': '#faf5ea',
      '--ui-surface-subtle': '#f3ead6',
      '--ui-hud-bg': 'rgba(255, 253, 248, 0.96)',
      '--ui-scrim': 'rgba(31, 26, 18, 0.34)',
      '--ui-border': '#e7dcc3',
      '--ui-border-strong': '#d4be91',
      '--ui-text': '#1f1a12',
      '--ui-text-secondary': '#574a36',
      '--ui-text-muted': '#786850',
      '--ui-accent': '#b45309',
      '--ui-accent-hover': '#92400e',
      '--ui-accent-fg': '#ffffff',
      '--ui-accent-soft': '#fef3c7',
      '--ui-accent-border': '#fcd34d',
      '--ui-accent-text': '#78350f',
      '--ui-secondary-accent': '#854d0e',
      '--ui-secondary-hover': '#713f12',
      '--ui-secondary-soft': '#fef9c3',
      '--ui-secondary-border': '#fde047',
      '--ui-secondary-text': '#713f12',
      '--ui-warm': '#a16207',
      '--ui-warm-soft': '#fef3c7',
      '--ui-warm-border': '#fcd34d',
      '--ui-warm-text': '#78350f',
      '--ui-danger': '#dc2626',
      '--ui-danger-hover': '#b91c1c',
      '--ui-danger-soft': '#fef2f2',
      '--ui-danger-border': '#fecaca',
      '--ui-danger-text': '#991b1b',
      '--ui-kbd-bg': '#f3ead6',
      '--ui-kbd-border': '#d4be91',
      '--ui-kbd-text': '#1f1a12',
      '--ui-shadow': '0 10px 30px rgba(68, 48, 12, 0.09), 0 2px 8px rgba(68, 48, 12, 0.04)',
      '--ui-shadow-lg': '0 22px 50px rgba(68, 48, 12, 0.16), 0 4px 14px rgba(68, 48, 12, 0.06)',
    },
  },
  sage_green: {
    id: 'sage_green',
    name: 'Sage Green',
    tagline: 'Organic botanical white-sage with fresh market greens',
    swatches: {
      bg: '#fafdfb',
      surface: '#f1f7f3',
      accent: '#15803d',
      ink: '#102419',
    },
    vars: {
      '--ui-surface': '#fafdfb',
      '--ui-surface-muted': '#f1f7f3',
      '--ui-surface-subtle': '#e4efe8',
      '--ui-hud-bg': 'rgba(250, 253, 251, 0.96)',
      '--ui-scrim': 'rgba(16, 36, 25, 0.32)',
      '--ui-border': '#cfe2d6',
      '--ui-border-strong': '#a6c8b3',
      '--ui-text': '#102419',
      '--ui-text-secondary': '#3b5747',
      '--ui-text-muted': '#5b7867',
      '--ui-accent': '#15803d',
      '--ui-accent-hover': '#166534',
      '--ui-accent-fg': '#ffffff',
      '--ui-accent-soft': '#dcfce7',
      '--ui-accent-border': '#86efac',
      '--ui-accent-text': '#14532d',
      '--ui-secondary-accent': '#0f766e',
      '--ui-secondary-hover': '#115e59',
      '--ui-secondary-soft': '#ccfbf1',
      '--ui-secondary-border': '#5eead4',
      '--ui-secondary-text': '#134e4a',
      '--ui-warm': '#b45309',
      '--ui-warm-soft': '#fffbeb',
      '--ui-warm-border': '#fde68a',
      '--ui-warm-text': '#92400e',
      '--ui-danger': '#dc2626',
      '--ui-danger-hover': '#b91c1c',
      '--ui-danger-soft': '#fef2f2',
      '--ui-danger-border': '#fecaca',
      '--ui-danger-text': '#991b1b',
      '--ui-kbd-bg': '#e4efe8',
      '--ui-kbd-border': '#a6c8b3',
      '--ui-kbd-text': '#102419',
      '--ui-shadow': '0 10px 30px rgba(16, 36, 25, 0.08), 0 2px 8px rgba(16, 36, 25, 0.04)',
      '--ui-shadow-lg': '0 22px 50px rgba(16, 36, 25, 0.14), 0 4px 14px rgba(16, 36, 25, 0.06)',
    },
  },
  sky_blue: {
    id: 'sky_blue',
    name: 'Sky Blue',
    tagline: 'Airy coastal porcelain with clear cobalt-sky accents',
    swatches: {
      bg: '#fbfdff',
      surface: '#f1f7fd',
      accent: '#0284c7',
      ink: '#0c1e33',
    },
    vars: {
      '--ui-surface': '#fbfdff',
      '--ui-surface-muted': '#f1f7fd',
      '--ui-surface-subtle': '#e4f0fb',
      '--ui-hud-bg': 'rgba(251, 253, 255, 0.96)',
      '--ui-scrim': 'rgba(12, 30, 51, 0.32)',
      '--ui-border': '#cfe2f5',
      '--ui-border-strong': '#a8cbe9',
      '--ui-text': '#0c1e33',
      '--ui-text-secondary': '#3b5673',
      '--ui-text-muted': '#5b7692',
      '--ui-accent': '#0284c7',
      '--ui-accent-hover': '#0369a1',
      '--ui-accent-fg': '#ffffff',
      '--ui-accent-soft': '#e0f2fe',
      '--ui-accent-border': '#7dd3fc',
      '--ui-accent-text': '#075985',
      '--ui-secondary-accent': '#2563eb',
      '--ui-secondary-hover': '#1d4ed8',
      '--ui-secondary-soft': '#dbeafe',
      '--ui-secondary-border': '#93c5fd',
      '--ui-secondary-text': '#1e40af',
      '--ui-warm': '#b45309',
      '--ui-warm-soft': '#fffbeb',
      '--ui-warm-border': '#fde68a',
      '--ui-warm-text': '#92400e',
      '--ui-danger': '#dc2626',
      '--ui-danger-hover': '#b91c1c',
      '--ui-danger-soft': '#fef2f2',
      '--ui-danger-border': '#fecaca',
      '--ui-danger-text': '#991b1b',
      '--ui-kbd-bg': '#e4f0fb',
      '--ui-kbd-border': '#a8cbe9',
      '--ui-kbd-text': '#0c1e33',
      '--ui-shadow': '0 10px 30px rgba(12, 30, 51, 0.08), 0 2px 8px rgba(12, 30, 51, 0.04)',
      '--ui-shadow-lg': '0 22px 50px rgba(12, 30, 51, 0.14), 0 4px 14px rgba(12, 30, 51, 0.06)',
    },
  },
  soft_pink: {
    id: 'soft_pink',
    name: 'Soft Pink',
    tagline: 'Boutique blush white with rose-quartz accents',
    swatches: {
      bg: '#fffbfd',
      surface: '#fdf2f7',
      accent: '#be185d',
      ink: '#29121d',
    },
    vars: {
      '--ui-surface': '#fffbfd',
      '--ui-surface-muted': '#fdf2f7',
      '--ui-surface-subtle': '#fae7f0',
      '--ui-hud-bg': 'rgba(255, 251, 253, 0.96)',
      '--ui-scrim': 'rgba(41, 18, 29, 0.30)',
      '--ui-border': '#f3d0e0',
      '--ui-border-strong': '#e6adc7',
      '--ui-text': '#29121d',
      '--ui-text-secondary': '#633c4f',
      '--ui-text-muted': '#855c70',
      '--ui-accent': '#be185d',
      '--ui-accent-hover': '#9d174d',
      '--ui-accent-fg': '#ffffff',
      '--ui-accent-soft': '#fce7f3',
      '--ui-accent-border': '#f9a8d4',
      '--ui-accent-text': '#831843',
      '--ui-secondary-accent': '#9333ea',
      '--ui-secondary-hover': '#7e22ce',
      '--ui-secondary-soft': '#f3e8ff',
      '--ui-secondary-border': '#d8b4fe',
      '--ui-secondary-text': '#6b21a8',
      '--ui-warm': '#b45309',
      '--ui-warm-soft': '#fffbeb',
      '--ui-warm-border': '#fde68a',
      '--ui-warm-text': '#92400e',
      '--ui-danger': '#dc2626',
      '--ui-danger-hover': '#b91c1c',
      '--ui-danger-soft': '#fef2f2',
      '--ui-danger-border': '#fecaca',
      '--ui-danger-text': '#991b1b',
      '--ui-kbd-bg': '#fae7f0',
      '--ui-kbd-border': '#e6adc7',
      '--ui-kbd-text': '#29121d',
      '--ui-shadow': '0 10px 30px rgba(41, 18, 29, 0.08), 0 2px 8px rgba(41, 18, 29, 0.04)',
      '--ui-shadow-lg': '0 22px 50px rgba(41, 18, 29, 0.14), 0 4px 14px rgba(41, 18, 29, 0.06)',
    },
  },
};

export const UI_THEME_LIST: UiThemeDefinition[] = [
  UI_THEMES.pure_white,
  UI_THEMES.luxury_gold,
  UI_THEMES.sage_green,
  UI_THEMES.sky_blue,
  UI_THEMES.soft_pink,
];

export function isValidUiThemeId(value: unknown): value is UiThemeId {
  return typeof value === 'string' && value in UI_THEMES;
}

export function loadUiTheme(storage?: Pick<Storage, 'getItem'>): UiThemeId {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    const raw = store?.getItem(UI_THEME_STORAGE_KEY);
    if (isValidUiThemeId(raw)) {
      return raw;
    }
    return DEFAULT_UI_THEME_ID;
  } catch {
    return DEFAULT_UI_THEME_ID;
  }
}

export function saveUiTheme(themeId: UiThemeId, storage?: Pick<Storage, 'setItem'>): void {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    store?.setItem(UI_THEME_STORAGE_KEY, themeId);
  } catch {
    // ignore storage errors
  }
}

export function applyUiThemeToDocument(themeId: UiThemeId): void {
  if (typeof document === 'undefined') return;
  const def = UI_THEMES[themeId] ?? UI_THEMES[DEFAULT_UI_THEME_ID];
  const root = document.documentElement;
  root.dataset.theme = def.id;
  for (const [key, val] of Object.entries(def.vars)) {
    root.style.setProperty(key, val);
  }
}
