import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_UI_THEME_ID,
  UI_THEMES,
  UI_THEME_LIST,
  UI_THEME_STORAGE_KEY,
  isValidUiThemeId,
  loadUiTheme,
  saveUiTheme,
} from './themes';

test('Pure White is the strict default theme and all 5 themes are registered', () => {
  assert.equal(DEFAULT_UI_THEME_ID, 'pure_white');
  assert.equal(UI_THEME_LIST.length, 5);
  assert.deepEqual(
    UI_THEME_LIST.map((t) => t.id),
    ['pure_white', 'luxury_gold', 'sage_green', 'sky_blue', 'soft_pink'],
  );
  assert.equal(UI_THEMES.pure_white.vars['--ui-surface'], '#ffffff');
  assert.equal(UI_THEMES.pure_white.isDefault, true);
});

test('UI theme persistence saves, loads, and safely falls back to Pure White on invalid data', () => {
  const mem = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => {
      mem.set(k, v);
    },
  };

  assert.equal(loadUiTheme(mockStorage), 'pure_white');

  saveUiTheme('luxury_gold', mockStorage);
  assert.equal(mem.get(UI_THEME_STORAGE_KEY), 'luxury_gold');
  assert.equal(loadUiTheme(mockStorage), 'luxury_gold');

  saveUiTheme('soft_pink', mockStorage);
  assert.equal(loadUiTheme(mockStorage), 'soft_pink');

  mem.set(UI_THEME_STORAGE_KEY, 'charcoal_dark');
  assert.equal(isValidUiThemeId('charcoal_dark'), false);
  assert.equal(loadUiTheme(mockStorage), 'pure_white');
});
