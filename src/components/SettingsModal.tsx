import React, { useState } from 'react';
import { X, Palette, Monitor, Volume2, Keyboard, Check, RotateCcw } from 'lucide-react';
import { DEFAULT_KEY_BINDINGS, GRAPHICS_PRESETS } from '../game/catalog';
import { DEFAULT_UI_THEME_ID, UI_THEME_LIST, type UiThemeId } from '../game/themes';
import type { GraphicsSettings, KeyBindings } from '../game/types';

interface SettingsModalProps {
  graphics: GraphicsSettings;
  keyBindings: KeyBindings;
  uiTheme: UiThemeId;
  onChangeGraphics: (next: GraphicsSettings) => void;
  onChangeKeyBindings: (next: KeyBindings) => void;
  onChangeUiTheme: (themeId: UiThemeId) => void;
  onClose: () => void;
}

const KEY_LABELS: Array<{ key: keyof KeyBindings; label: string }> = [
  { key: 'forward', label: 'Move Forward' },
  { key: 'backward', label: 'Move Backward' },
  { key: 'left', label: 'Strafe Left' },
  { key: 'right', label: 'Strafe Right' },
  { key: 'interact', label: 'Interact / Pick Up' },
  { key: 'drop', label: 'Throw / Drop Box' },
  { key: 'layoutMode', label: 'Layout Editing Mode' },
  { key: 'rotate', label: 'Rotate Furniture' },
  { key: 'gridSnap', label: 'Toggle Grid Snap' },
  { key: 'sprint', label: 'Sprint' },
  { key: 'jump', label: 'Jump' },
  { key: 'pause', label: 'Pause Menu' },
];

type SettingsSection = 'graphics' | 'audio' | 'controls' | 'appearance';

export const SettingsModal: React.FC<SettingsModalProps> = ({
  graphics,
  keyBindings,
  uiTheme,
  onChangeGraphics,
  onChangeKeyBindings,
  onChangeUiTheme,
  onClose,
}) => {
  const [section, setSection] = useState<SettingsSection>('graphics');
  const [capturingKey, setCapturingKey] = useState<keyof KeyBindings | null>(null);

  const applyPreset = (preset: 'low' | 'medium' | 'high') => {
    onChangeGraphics({
      ...graphics,
      ...GRAPHICS_PRESETS[preset],
    });
  };

  const handleKeyCapture = (e: React.KeyboardEvent, field: keyof KeyBindings) => {
    e.preventDefault();
    e.stopPropagation();
    onChangeKeyBindings({ ...keyBindings, [field]: e.code });
    setCapturingKey(null);
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center ui-scrim p-4 pointer-events-auto">
      <div className="anim-modal-enter w-full max-w-4xl max-h-[90vh] vexaro-os-shell rounded-3xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 bg-white/5 border-b border-white/10 shrink-0">
          <div>
            <h2 className="font-display text-lg font-extrabold text-white">
              VEXARO Preferences & Engine Settings
            </h2>
            <p className="text-xs text-slate-300">
              Graphics presets, camera FOV & mouse sensitivity, audio levels, and key bindings
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="ui-press ui-btn-subtle p-2 rounded-xl cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-6 py-3 bg-slate-900/60 border-b border-white/10 flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            data-testid="settings-tab-graphics"
            onClick={() => setSection('graphics')}
            className={`ui-press px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer whitespace-nowrap ${
              section === 'graphics' ? 'ui-btn-primary' : 'ui-btn-subtle'
            }`}
          >
            <Monitor className="w-3.5 h-3.5" />
            Graphics & Display
          </button>
          <button
            type="button"
            data-testid="settings-tab-audio"
            onClick={() => setSection('audio')}
            className={`ui-press px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer whitespace-nowrap ${
              section === 'audio' ? 'ui-btn-primary' : 'ui-btn-subtle'
            }`}
          >
            <Volume2 className="w-3.5 h-3.5" />
            Camera & Audio
          </button>
          <button
            type="button"
            data-testid="settings-tab-controls"
            onClick={() => setSection('controls')}
            className={`ui-press px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer whitespace-nowrap ${
              section === 'controls' ? 'ui-btn-primary' : 'ui-btn-subtle'
            }`}
          >
            <Keyboard className="w-3.5 h-3.5" />
            Key Bindings
          </button>
          <button
            type="button"
            data-testid="settings-tab-appearance"
            onClick={() => setSection('appearance')}
            className={`ui-press px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer whitespace-nowrap ${
              section === 'appearance' ? 'ui-btn-primary' : 'ui-btn-subtle'
            }`}
          >
            <Palette className="w-3.5 h-3.5" />
            HUD Accents
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-slate-950/40">
          {section === 'graphics' && (
            <div className="space-y-5">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">
                  Quality Preset
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {(['low', 'medium', 'high'] as const).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => applyPreset(p)}
                      className={`ui-press py-3 px-4 rounded-2xl text-xs font-bold capitalize border cursor-pointer ${
                        graphics.preset === p ? 'ui-btn-primary' : 'ui-btn-secondary'
                      }`}
                    >
                      {p}{' '}
                      <span className="font-normal opacity-85">
                        {p === 'low' ? '(720p Integrated)' : p === 'medium' ? '(Balanced 2K)' : '(Native 4K Max)'}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block ui-card-muted p-4 rounded-2xl">
                  <div className="flex justify-between text-xs font-bold mb-2 text-white">
                    <span>Render Resolution Scale</span>
                    <span className="font-mono-num text-emerald-300 tabular-nums">
                      {Math.round(graphics.resolutionScale * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={1.0}
                    step={0.05}
                    value={graphics.resolutionScale}
                    onChange={(e) => onChangeGraphics({ ...graphics, resolutionScale: Number(e.target.value) })}
                    className="w-full accent-emerald-400"
                  />
                </label>

                <label className="block ui-card-muted p-4 rounded-2xl">
                  <div className="flex justify-between text-xs font-bold mb-2 text-white">
                    <span>View Distance</span>
                    <span className="font-mono-num text-emerald-300 tabular-nums">{graphics.viewDistance}m</span>
                  </div>
                  <input
                    type="range"
                    min={50}
                    max={200}
                    step={10}
                    value={graphics.viewDistance}
                    onChange={(e) => onChangeGraphics({ ...graphics, viewDistance: Number(e.target.value) })}
                    className="w-full accent-emerald-400"
                  />
                </label>

                <label className="flex items-center justify-between ui-card-muted p-4 rounded-2xl cursor-pointer">
                  <span className="text-xs font-bold text-white">Dynamic Shadows</span>
                  <input
                    type="checkbox"
                    checked={graphics.shadows}
                    onChange={(e) => onChangeGraphics({ ...graphics, shadows: e.target.checked })}
                    className="w-4 h-4 accent-emerald-400"
                  />
                </label>

                <label className="flex items-center justify-between ui-card-muted p-4 rounded-2xl cursor-pointer">
                  <span className="text-xs font-bold text-white">VSync Frame Pacing</span>
                  <input
                    type="checkbox"
                    checked={graphics.vsync}
                    onChange={(e) => onChangeGraphics({ ...graphics, vsync: e.target.checked })}
                    className="w-4 h-4 accent-emerald-400"
                  />
                </label>

                <label className="flex items-center justify-between ui-card-muted p-4 rounded-2xl cursor-pointer">
                  <span className="text-xs font-bold text-white">Ambient Occlusion</span>
                  <input
                    type="checkbox"
                    checked={graphics.ambientOcclusion}
                    onChange={(e) => onChangeGraphics({ ...graphics, ambientOcclusion: e.target.checked })}
                    className="w-4 h-4 accent-emerald-400"
                  />
                </label>

                <label className="flex items-center justify-between ui-card-muted p-4 rounded-2xl">
                  <span className="text-xs font-bold text-white">NPC Crowd Density</span>
                  <select
                    value={graphics.npcDensity}
                    onChange={(e) =>
                      onChangeGraphics({
                        ...graphics,
                        npcDensity: e.target.value as GraphicsSettings['npcDensity'],
                      })
                    }
                    className="ui-input rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                  >
                    <option value="low">Low (Max 4)</option>
                    <option value="medium">Medium (Max 6)</option>
                    <option value="high">High (Max 6)</option>
                  </select>
                </label>
              </div>
            </div>
          )}

          {section === 'audio' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block ui-card-muted p-4 rounded-2xl">
                <div className="flex justify-between text-xs font-bold mb-2 text-white">
                  <span>Mouse Look Sensitivity</span>
                  <span className="font-mono-num text-emerald-300 tabular-nums">
                    {graphics.mouseSensitivity.toFixed(1)}x
                  </span>
                </div>
                <input
                  type="range"
                  min={0.4}
                  max={2.2}
                  step={0.1}
                  value={graphics.mouseSensitivity}
                  onChange={(e) => onChangeGraphics({ ...graphics, mouseSensitivity: Number(e.target.value) })}
                  className="w-full accent-emerald-400"
                />
              </label>

              <label className="block ui-card-muted p-4 rounded-2xl">
                <div className="flex justify-between text-xs font-bold mb-2 text-white">
                  <span>Camera Field of View (FOV)</span>
                  <span className="font-mono-num text-emerald-300 tabular-nums">
                    {Math.round(graphics.fov ?? 74)}°
                  </span>
                </div>
                <input
                  type="range"
                  data-testid="settings-fov-slider"
                  min={60}
                  max={95}
                  step={1}
                  value={graphics.fov ?? 74}
                  onChange={(e) => onChangeGraphics({ ...graphics, fov: Number(e.target.value) })}
                  className="w-full accent-emerald-400"
                />
              </label>

              <label className="block ui-card-muted p-4 rounded-2xl">
                <div className="flex justify-between text-xs font-bold mb-2 text-white">
                  <span>Master Volume</span>
                  <span className="font-mono-num text-emerald-300 tabular-nums">
                    {Math.round(graphics.masterVolume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={graphics.masterVolume}
                  onChange={(e) => onChangeGraphics({ ...graphics, masterVolume: Number(e.target.value) })}
                  className="w-full accent-emerald-400"
                />
              </label>

              <label className="block ui-card-muted p-4 rounded-2xl">
                <div className="flex justify-between text-xs font-bold mb-2 text-white">
                  <span>SFX Volume</span>
                  <span className="font-mono-num text-emerald-300 tabular-nums">
                    {Math.round(graphics.sfxVolume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={graphics.sfxVolume}
                  onChange={(e) => onChangeGraphics({ ...graphics, sfxVolume: Number(e.target.value) })}
                  className="w-full accent-emerald-400"
                />
              </label>
            </div>
          )}

          {section === 'controls' && (
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Key Bindings (Click to Rebind)
                </span>
                <button
                  type="button"
                  onClick={() => onChangeKeyBindings({ ...DEFAULT_KEY_BINDINGS })}
                  className="ui-press ui-btn-subtle px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset Defaults
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {KEY_LABELS.map(({ key, label }) => {
                  const active = capturingKey === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setCapturingKey(key)}
                      onKeyDown={(e) => {
                        if (active) handleKeyCapture(e, key);
                      }}
                      className={`ui-press px-3.5 py-2.5 rounded-xl border text-left flex items-center justify-between text-xs cursor-pointer ${
                        active
                          ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                          : 'ui-card-muted hover:border-white/25 text-white'
                      }`}
                    >
                      <span className="font-semibold">{label}</span>
                      <span className="font-mono-num font-bold px-2 py-0.5 rounded-md bg-white/10 border border-white/20 text-white">
                        {active ? 'Press Key...' : keyBindings[key]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {section === 'appearance' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-widest text-emerald-300">
                    Settings → Appearance → Saved Profile
                  </div>
                  <h3 className="font-display text-base font-extrabold text-white mt-0.5">
                    Interface Theme Preference
                  </h3>
                  <p className="text-xs text-slate-300 mt-0.5">
                    Select your preferred accent profile for VEXARO RetailOS.
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="theme-reset-btn"
                  disabled={uiTheme === DEFAULT_UI_THEME_ID}
                  onClick={() => onChangeUiTheme(DEFAULT_UI_THEME_ID)}
                  className={`ui-press px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${
                    uiTheme === DEFAULT_UI_THEME_ID
                      ? 'ui-btn-subtle opacity-50 cursor-default'
                      : 'ui-btn-secondary cursor-pointer'
                  }`}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset to Default
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {UI_THEME_LIST.map((theme) => {
                  const active = uiTheme === theme.id;
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      data-testid={`theme-card-${theme.id}`}
                      aria-pressed={active}
                      onClick={() => onChangeUiTheme(theme.id)}
                      className={`ui-press text-left rounded-2xl p-4 border-2 transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                        active
                          ? 'border-emerald-400 bg-emerald-500/15 shadow-md'
                          : 'border-white/10 bg-slate-900/60 hover:border-white/25'
                      }`}
                    >
                      <div
                        className="w-full h-20 rounded-xl border p-2.5 flex flex-col justify-between overflow-hidden"
                        style={{
                          backgroundColor: theme.swatches.bg,
                          borderColor: 'rgba(255,255,255,0.15)',
                        }}
                      >
                        <div className="flex items-center justify-between">
                          <div
                            className="h-2 w-16 rounded-full"
                            style={{ backgroundColor: theme.swatches.ink, opacity: 0.85 }}
                          />
                          <div
                            className="h-3 w-8 rounded-md"
                            style={{ backgroundColor: theme.swatches.accent }}
                          />
                        </div>
                        <div
                          className="rounded-lg p-1.5 flex items-center justify-between border"
                          style={{
                            backgroundColor: theme.swatches.surface,
                            borderColor: 'rgba(0,0,0,0.08)',
                          }}
                        >
                          <div
                            className="h-1.5 w-12 rounded-full"
                            style={{ backgroundColor: theme.swatches.ink, opacity: 0.6 }}
                          />
                          <div className="flex items-center gap-1">
                            <span
                              className="w-3 h-3 rounded-full border border-black/10"
                              style={{ backgroundColor: theme.swatches.accent }}
                            />
                          </div>
                        </div>
                      </div>

                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display text-sm font-extrabold text-white">{theme.name}</span>
                          {active && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-300">
                              <Check className="w-3.5 h-3.5" /> Active
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-300 mt-1 leading-snug">{theme.tagline}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
