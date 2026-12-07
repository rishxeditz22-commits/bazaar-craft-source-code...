import React, { useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  BookmarkPlus,
  Building2,
  Check,
  Cpu,
  Eye,
  Lock,
  Move,
  Package,
  PauseCircle,
  PlayCircle,
  RotateCcw,
  ShieldCheck,
  Snowflake,
  TrendingUp,
  UserMinus,
  UserPlus,
  Zap,
} from 'lucide-react';
import {
  BUSINESS_LICENSES_CATALOG,
  CUSTOMIZATION_CATALOG,
  EXTRA_SHELF_SLOTS,
  STAFF_ROLE_CATALOG,
  STORE_UPGRADES_CATALOG,
  getFurnitureById,
} from '../../game/catalog';
import {
  computeBusinessAnalytics,
  computeDailyElectricityBreakdown,
  computeEndOfDaySummary,
  dismissStaffMember,
  hireStaffMember,
  purchaseBusinessLicense,
  purchaseStoreUpgrade,
  refreshPerishableShelves,
  toggleStaffActive,
} from '../../game/business';
import {
  applyCustomizationSelection,
  formatINR,
  purchaseExtraShelf,
  purchaseHallExpansion,
  purchaseStorageExpansion,
  purchaseUpperFloorExpansion,
} from '../../game/economy';
import {
  getHallBounds,
  getMallZoneDef,
  getStorageRoomBounds,
  getStorageRoomDef,
  getUpperFloorDef,
  restoreSavedShopLayout,
  saveCurrentShopLayout,
} from '../../game/placement';
import type {
  BusinessLicenseId,
  ShopCustomizationState,
  ShopSaveState,
  StaffRoleId,
  StoreUpgradesState,
} from '../../game/types';

export type ManagementSubTab =
  | 'licenses'
  | 'bills'
  | 'growth'
  | 'hiring'
  | 'storage'
  | 'customization';

interface ManagementAppWindowProps {
  shopState: ShopSaveState;
  previewModeId: string | null;
  onSetPreviewModeId: (id: string | null) => void;
  onUpdateState: (next: ShopSaveState) => void;
  onPreviewCustomization: (preview: ShopCustomizationState | null) => void;
  onPlaceFurniture: (catalogId: string, nextState?: ShopSaveState) => void;
  onOpenLayoutMode: () => void;
  onToast: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}

const MGMT_TABS: Array<{ id: ManagementSubTab; label: string }> = [
  { id: 'licenses', label: 'Licenses' },
  { id: 'bills', label: 'Bills' },
  { id: 'growth', label: 'Growth' },
  { id: 'hiring', label: 'Hiring' },
  { id: 'storage', label: 'Storage' },
  { id: 'customization', label: 'Customization' },
];

export const ManagementAppWindow: React.FC<ManagementAppWindowProps> = ({
  shopState,
  previewModeId,
  onSetPreviewModeId,
  onUpdateState,
  onPreviewCustomization,
  onPlaceFurniture,
  onOpenLayoutMode,
  onToast,
}) => {
  const [subTab, setSubTab] = useState<ManagementSubTab>('licenses');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unlocked' | 'owned'>('all');
  const [shopNameDraft, setShopNameDraft] = useState(shopState.shopName);
  const [layoutNameDraft, setLayoutNameDraft] = useState('');

  const analytics = useMemo(() => computeBusinessAnalytics(shopState), [shopState]);
  const elec = useMemo(() => computeDailyElectricityBreakdown(shopState), [shopState]);
  const eodEst = useMemo(() => computeEndOfDaySummary(shopState), [shopState]);
  const hallBounds = useMemo(() => getHallBounds(shopState.hallTier), [shopState.hallTier]);

  const nextZone = shopState.hallTier < 5 ? getMallZoneDef(shopState.hallTier + 1) : null;
  const currentStorageTier = Math.max(1, Math.min(3, Math.trunc(shopState.storageTier ?? 1)));
  const currentStorageBounds = getStorageRoomBounds(shopState.hallTier, currentStorageTier);
  const nextStorageDef = currentStorageTier < 3 ? getStorageRoomDef(currentStorageTier + 1) : null;
  const currentUpperTier = Math.max(1, Math.min(3, Math.trunc(shopState.upperFloorTier ?? 1)));
  const nextUpperDef = currentUpperTier < 3 ? getUpperFloorDef(currentUpperTier + 1) : null;

  const inventoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const cid of shopState.furnitureInventory) {
      counts.set(cid, (counts.get(cid) ?? 0) + 1);
    }
    return counts;
  }, [shopState.furnitureInventory]);

  const handleBuyLicense = (licenseId: BusinessLicenseId) => {
    const res = purchaseBusinessLicense(shopState, licenseId);
    if (!res.ok) {
      onToast(res.error, 'warning');
      return;
    }
    onUpdateState(res.state);
    onToast('Commercial permit activated!', 'success');
  };

  const handleBuyUpgrade = (upgradeId: keyof StoreUpgradesState) => {
    const res = purchaseStoreUpgrade(shopState, upgradeId);
    if (!res.ok) {
      onToast(res.error, 'warning');
      return;
    }
    onUpdateState(res.state);
    onToast('Store technology installed!', 'success');
  };

  const handleRefreshPerishables = () => {
    const res = refreshPerishableShelves(shopState);
    if (!res.ok) {
      onToast(res.error, 'warning');
      return;
    }
    onUpdateState(res.state);
    onToast(`Rotated cold-packs on ${res.refreshedCount} shelf(ves) (${formatINR(res.costPaise)}).`, 'success');
  };

  const handleExpandHall = () => {
    const res = purchaseHallExpansion(shopState);
    if (!res.ok) {
      onToast(res.error, 'warning');
      return;
    }
    const b = getHallBounds(res.state.hallTier);
    onUpdateState(res.state);
    onToast(`Expanded Store Hall to Tier ${res.state.hallTier} (${b.width}×${b.depth}m)!`, 'success');
  };

  const handleExpandUpperFloor = () => {
    const res = purchaseUpperFloorExpansion(shopState);
    if (!res.ok) {
      onToast(res.error, 'warning');
      return;
    }
    onUpdateState(res.state);
    onToast(`Unlocked Floor ${res.state.upperFloorTier} with interior staircase!`, 'success');
  };

  const handleExpandStorage = () => {
    const res = purchaseStorageExpansion(shopState);
    if (!res.ok) {
      onToast(res.error, 'warning');
      return;
    }
    onUpdateState(res.state);
    onToast(`Expanded Underground Basement to Tier ${res.state.storageTier}!`, 'success');
  };

  const handleBuyExtraShelf = (slotId: string) => {
    const res = purchaseExtraShelf(shopState, slotId);
    if (!res.ok) {
      onToast(res.error, 'warning');
      return;
    }
    onUpdateState(res.state);
    onToast(`Installed ${res.shelf.id}!`, 'success');
  };

  const handleHireStaff = (role: StaffRoleId) => {
    const res = hireStaffMember(shopState, role, Date.now());
    if (!res.ok) {
      onToast(res.error, 'warning');
      return;
    }
    onUpdateState(res.state);
    onToast(`Hired ${res.member.name} (${role})!`, 'success');
  };

  const handleSaveShopName = () => {
    const clean = shopNameDraft.trim().slice(0, 24);
    if (!clean) {
      onToast('Store name cannot be empty.', 'warning');
      return;
    }
    onUpdateState({ ...shopState, shopName: clean });
    onToast(`Storefront updated to "${clean}".`, 'success');
  };

  const handleSaveLayout = () => {
    const next = saveCurrentShopLayout(
      shopState,
      layoutNameDraft || `Floorplan ${shopState.savedLayouts.length + 1}`,
      `layout-${Date.now().toString(36)}`,
    );
    onUpdateState(next);
    setLayoutNameDraft('');
    onToast('Saved store layout snapshot!', 'success');
  };

  const handleRestoreLayout = (id: string) => {
    const res = restoreSavedShopLayout(shopState, id);
    if (!res.ok) {
      onToast(res.error, 'warning');
      return;
    }
    onUpdateState(res.state);
    onToast('Restored saved store layout!', 'success');
  };

  const handlePreviewCustom = (itemId: string) => {
    if (previewModeId === itemId) {
      onSetPreviewModeId(null);
      onPreviewCustomization(null);
      return;
    }
    const def = CUSTOMIZATION_CATALOG.find((c) => c.id === itemId);
    if (!def) return;
    const c = { ...shopState.customization };
    if (def.category === 'ambient_lighting') c.ambientLightId = def.id;
    else if (def.category === 'ceiling_light') c.ceilingLightId = def.id;
    else if (def.category === 'shelf_style') c.shelfStyleId = def.id;
    else if (def.category === 'checkout_style') c.checkoutStyleId = def.id;
    else if (def.category === 'signboard') c.signboardId = def.id;
    else if (!c.activeDecorIds.includes(def.id)) c.activeDecorIds = [...c.activeDecorIds, def.id];
    onSetPreviewModeId(itemId);
    onPreviewCustomization(c);
  };

  const handleBuyOrApplyCustom = (itemId: string) => {
    const res = applyCustomizationSelection(shopState, itemId);
    if (!res.ok) {
      onToast(res.error, 'warning');
      return;
    }
    onSetPreviewModeId(null);
    onPreviewCustomization(null);
    onUpdateState(res.state);
    onToast(res.purchased ? 'Purchased & applied customization!' : 'Updated customization!', 'success');
  };

  const customItems = CUSTOMIZATION_CATALOG.filter(
    (c) =>
      c.category !== 'wall_paint' &&
      c.category !== 'wallpaper' &&
      c.category !== 'exterior_paint' &&
      c.category !== 'floor_material',
  );

  const isCustomActive = (id: string) => {
    const c = shopState.customization;
    return (
      c.ambientLightId === id ||
      c.ceilingLightId === id ||
      c.shelfStyleId === id ||
      c.checkoutStyleId === id ||
      c.signboardId === id ||
      c.activeDecorIds.includes(id)
    );
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      {/* Management Top Sub-Tabs + Filter */}
      <div className="px-4 pt-3 pb-2 border-b border-white/10 flex flex-wrap items-center justify-between gap-2 bg-slate-900/50 shrink-0">
        <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label="Management sections">
          {MGMT_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={subTab === t.id}
              data-testid={`mgmt-tab-${t.id}`}
              onClick={() => {
                onSetPreviewModeId(null);
                onPreviewCustomization(null);
                setSubTab(t.id);
              }}
              className={`ui-press px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                subTab === t.id ? 'ui-btn-primary' : 'ui-btn-subtle'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <label className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
          <span>Show</span>
          <select
            aria-label="Filter management items"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            className="ui-input rounded-lg px-2 py-1 text-xs font-semibold"
          >
            <option value="all">All</option>
            <option value="unlocked">Unlocked Only</option>
            <option value="owned">Active / Owned</option>
          </select>
        </label>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* LICENSES & TECH UPGRADES */}
        {subTab === 'licenses' && (
          <>
            <div>
              <h3 className="font-display text-sm font-extrabold text-white mb-2.5 flex items-center gap-2">
                <Award className="w-4 h-4 text-amber-400" /> Business Permits & Licenses
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {BUSINESS_LICENSES_CATALOG.filter((lic) => {
                  const owned = shopState.licenses.includes(lic.id);
                  if (statusFilter === 'unlocked') return lic.unlockLevel <= shopState.level;
                  if (statusFilter === 'owned') return owned;
                  return true;
                }).map((lic) => {
                  const owned = shopState.licenses.includes(lic.id);
                  const locked = lic.unlockLevel > shopState.level;
                  return (
                    <div
                      key={lic.id}
                      className={`p-4 rounded-xl border flex flex-col justify-between gap-3 ${
                        owned ? 'border-emerald-400/45 bg-emerald-500/10' : 'ui-card'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display text-sm font-bold text-white">{lic.name}</span>
                          <span className="font-mono-num text-[11px] font-bold text-slate-300">Lv.{lic.unlockLevel}</span>
                        </div>
                        <p className="text-xs text-slate-300 mt-1">{lic.description}</p>
                      </div>
                      <div className="pt-2 border-t border-white/10 flex items-center justify-between">
                        <span className="font-mono-num text-sm font-extrabold text-amber-300 tabular-nums">
                          {formatINR(lic.costPaise)}
                        </span>
                        {owned ? (
                          <span className="text-xs font-extrabold text-emerald-300 flex items-center gap-1">
                            <Check className="w-3.5 h-3.5" /> Active
                          </span>
                        ) : locked ? (
                          <span className="text-xs text-slate-400 flex items-center gap-1">
                            <Lock className="w-3 h-3" /> Lv.{lic.unlockLevel}
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleBuyLicense(lic.id)}
                            className="ui-press ui-btn-primary px-3 py-1.5 rounded-lg text-xs cursor-pointer"
                          >
                            Acquire
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div>
              <h3 className="font-display text-sm font-extrabold text-white mb-2.5 flex items-center gap-2">
                <Cpu className="w-4 h-4 text-sky-400" /> Store Systems & Security Hardware
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {STORE_UPGRADES_CATALOG.filter((u) => {
                  const owned = Boolean(shopState.upgrades[u.id]);
                  if (statusFilter === 'unlocked') return u.unlockLevel <= shopState.level;
                  if (statusFilter === 'owned') return owned;
                  return true;
                }).map((u) => {
                  const owned = Boolean(shopState.upgrades[u.id]);
                  const locked = u.unlockLevel > shopState.level;
                  return (
                    <div
                      key={u.id}
                      className={`p-4 rounded-xl border flex flex-col justify-between gap-2.5 ${
                        owned ? 'border-emerald-400/45 bg-emerald-500/10' : 'ui-card'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-display text-sm font-bold text-white">{u.name}</div>
                          <p className="text-xs text-slate-300 mt-0.5">{u.description}</p>
                        </div>
                        <span className="font-mono-num text-[11px] font-bold text-slate-400 shrink-0">
                          Lv.{u.unlockLevel}
                        </span>
                      </div>
                      <div className="pt-2 border-t border-white/10 flex items-center justify-between">
                        <span className="font-mono-num text-sm font-extrabold text-amber-300 tabular-nums">
                          {formatINR(u.costPaise)}
                        </span>
                        {owned ? (
                          <span className="text-xs font-extrabold text-emerald-300 flex items-center gap-1">
                            <ShieldCheck className="w-3.5 h-3.5" /> Installed
                          </span>
                        ) : locked ? (
                          <span className="text-xs text-slate-400">Requires Lv.{u.unlockLevel}</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleBuyUpgrade(u.id)}
                            className="ui-press ui-btn-primary px-3 py-1.5 rounded-lg text-xs cursor-pointer"
                          >
                            Install
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}

        {/* BILLS & UTILITIES */}
        {subTab === 'bills' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="ui-card rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-extrabold text-white flex items-center gap-2">
                  <Zap className="w-4 h-4 text-amber-300" /> Daily Utility & Rent Breakdown
                </h3>
                <span className="text-[11px] font-bold text-slate-300">
                  Wall Lights: {shopState.lightsOn !== false ? 'ON' : 'OFF (Saving)'}
                </span>
              </div>
              <div className="divide-y divide-white/10 text-xs font-mono-num tabular-nums">
                <div className="py-2 flex justify-between">
                  <span className="text-slate-300">Commercial Lease & Rent (Tier {shopState.hallTier})</span>
                  <span className="font-bold text-white">{formatINR(eodEst.rentAndUtilitiesPaise)}</span>
                </div>
                <div className="py-2 flex justify-between">
                  <span className="text-slate-300">Chillers & Freezers ({elec.fridgeCount} units)</span>
                  <span className="font-bold text-sky-300">{formatINR(elec.fridgeCostPaise)}</span>
                </div>
                <div className="py-2 flex justify-between">
                  <span className="text-slate-300">Ceiling Lighting & HVAC</span>
                  <span className="font-bold text-amber-300">{formatINR(elec.lightingHvacPaise)}</span>
                </div>
                <div className="py-2 flex justify-between">
                  <span className="text-slate-300">Active Staff Payroll ({analytics.activeStaffCount})</span>
                  <span className="font-bold text-white">{formatINR(eodEst.staffWagesPaise)}</span>
                </div>
                <div className="py-2.5 flex justify-between text-sm font-extrabold">
                  <span className="text-slate-100">Total End-of-Day Deduction</span>
                  <span className="text-amber-300">
                    {formatINR(eodEst.rentAndUtilitiesPaise + eodEst.electricityPaise + eodEst.staffWagesPaise)}
                  </span>
                </div>
              </div>
            </div>

            <div className="ui-card rounded-xl p-4 space-y-3">
              <h3 className="font-display text-sm font-extrabold text-white flex items-center gap-2">
                <Snowflake className="w-4 h-4 text-sky-300" /> Cold-Chain Freshness & Waste Control
              </h3>
              <p className="text-xs text-slate-300">
                Rotate chilled cold-packs across dairy, bakery, and frozen shelves before freshness drops below 70%.
              </p>
              <div className="ui-card-muted rounded-lg p-3 text-xs font-mono-num tabular-nums flex justify-between">
                <span className="text-slate-400">Expiring Displays</span>
                <span className={`font-bold ${analytics.expiringShelves.length > 0 ? 'text-amber-300' : 'text-emerald-300'}`}>
                  {analytics.expiringShelves.length} alert(s)
                </span>
              </div>
              <button
                type="button"
                onClick={handleRefreshPerishables}
                className="ui-press ui-btn-secondary w-full py-2 rounded-xl text-xs font-bold cursor-pointer"
              >
                Rotate Cold-Packs (₹15 / shelf)
              </button>
              {(shopState.bank?.activeLoanPaise ?? 0) > 0 && (
                <div className="ui-card-muted rounded-lg p-3 text-xs font-mono-num tabular-nums flex justify-between border-amber-400/35">
                  <span className="text-amber-300">Outstanding Bank Loan</span>
                  <span className="font-extrabold text-amber-200">
                    {formatINR(shopState.bank!.activeLoanPaise)}
                  </span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* GROWTH (MALL TIERS, UPPER FLOORS, STORE NAME & P&L ANALYTICS) */}
        {subTab === 'growth' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Ground Floor Hall / Mall Expansion */}
              <div className="ui-card rounded-xl p-4 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-sm font-extrabold text-white flex items-center gap-2">
                      <Building2 className="w-4 h-4 text-emerald-400" /> Store & Mall Wing Expansion
                    </h3>
                    <span className="font-mono-num text-xs font-bold text-emerald-300">
                      Tier {shopState.hallTier}/5 · {hallBounds.width}×{hallBounds.depth}m
                    </span>
                  </div>
                  {nextZone ? (
                    <div className="mt-2 space-y-1 text-xs text-slate-300">
                      <div className="font-bold text-white">{nextZone.name}</div>
                      <p>{nextZone.description}</p>
                      <div className="font-mono-num text-slate-400">
                        Required Store Level: {nextZone.requiredLevel} · Cost: {formatINR(nextZone.costPaise)}
                      </div>
                    </div>
                  ) : (
                    <p className="mt-2 text-xs text-emerald-300 font-semibold">
                      Maximum Flagship Mall Wing (Tier 5) unlocked!
                    </p>
                  )}
                </div>
                {nextZone && (
                  <button
                    type="button"
                    data-testid="expand-hall-btn"
                    onClick={handleExpandHall}
                    className="ui-press ui-btn-primary w-full py-2 rounded-xl text-xs cursor-pointer"
                  >
                    Expand to {nextZone.name} ({formatINR(nextZone.costPaise)})
                  </button>
                )}
              </div>

              {/* Upper Building Floors 2 & 3 */}
              <div className="ui-card rounded-xl p-4 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-sm font-extrabold text-white flex items-center gap-2">
                      <TrendingUp className="w-4 h-4 text-violet-400" /> Upper Building Floors (1–3)
                    </h3>
                    <span className="font-mono-num text-xs font-bold text-violet-300">
                      {currentUpperTier}/3 Floors Active
                    </span>
                  </div>
                  {nextUpperDef ? (
                    <div className="mt-2 space-y-1 text-xs text-slate-300">
                      <div className="font-bold text-white">{nextUpperDef.name}</div>
                      <p>{nextUpperDef.description}</p>
                      <div className="font-mono-num text-slate-400">
                        Required Store Level: {nextUpperDef.requiredLevel} · Cost: {formatINR(nextUpperDef.costPaise)}
                      </div>
                    </div>
                  ) : (
                    <p className="mt-2 text-xs text-emerald-300 font-semibold">
                      All 3 floors inside the VEXARO building are open via the interior stairwell!
                    </p>
                  )}
                </div>
                {nextUpperDef && (
                  <button
                    type="button"
                    data-testid="expand-upper-floor-btn"
                    onClick={handleExpandUpperFloor}
                    className="ui-press ui-btn-primary w-full py-2 rounded-xl text-xs cursor-pointer"
                  >
                    Unlock {nextUpperDef.name} ({formatINR(nextUpperDef.costPaise)})
                  </button>
                )}
              </div>
            </div>

            {/* Storefront Identity + Live P&L */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="ui-card rounded-xl p-4 space-y-2.5">
                <div className="font-display text-sm font-extrabold text-white">Storefront Signboard Name</div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={shopNameDraft}
                    maxLength={24}
                    onChange={(e) => setShopNameDraft(e.target.value)}
                    aria-label="Shop name"
                    className="ui-input flex-1 rounded-lg px-3 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleSaveShopName}
                    className="ui-press ui-btn-secondary px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer"
                  >
                    Rename
                  </button>
                </div>
              </div>

              <div className="ui-card rounded-xl p-4">
                <div className="font-display text-sm font-extrabold text-white flex items-center gap-2 mb-2">
                  <BarChart3 className="w-4 h-4 text-sky-400" /> Store Financial Summary
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs font-mono-num tabular-nums">
                  <div className="ui-card-muted rounded-lg p-2.5">
                    <div className="text-[10px] text-slate-400">Gross Sales</div>
                    <div className="font-bold text-emerald-300 mt-0.5">{formatINR(analytics.grossRevenuePaise)}</div>
                  </div>
                  <div className="ui-card-muted rounded-lg p-2.5">
                    <div className="text-[10px] text-slate-400">Expenses</div>
                    <div className="font-bold text-amber-300 mt-0.5">{formatINR(analytics.totalExpensesPaise)}</div>
                  </div>
                  <div className="ui-card-muted rounded-lg p-2.5">
                    <div className="text-[10px] text-slate-400">Net P&L</div>
                    <div className={`font-bold mt-0.5 ${analytics.netProfitPaise >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                      {formatINR(analytics.netProfitPaise)}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* HIRING & STAFF ROSTER */}
        {subTab === 'hiring' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {STAFF_ROLE_CATALOG.map((r) => {
                const count = shopState.staff.filter((m) => m.role === r.role).length;
                const locked = r.unlockLevel > shopState.level;
                return (
                  <div key={r.role} className="ui-card rounded-xl p-4 flex flex-col justify-between gap-2.5">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-sm font-bold text-white">{r.title}</span>
                        <span className="font-mono-num text-[11px] font-bold text-slate-300">
                          {count}/2 · Lv.{r.unlockLevel}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 mt-1">{r.description}</p>
                    </div>
                    <div className="pt-2 border-t border-white/10 flex items-center justify-between text-xs font-mono-num tabular-nums">
                      <span className="text-amber-300 font-bold">
                        Hire {formatINR(r.hireCostPaise)} · {formatINR(r.wagePerMinutePaise)}/min
                      </span>
                      <button
                        type="button"
                        disabled={locked || count >= 2}
                        onClick={() => handleHireStaff(r.role)}
                        className="ui-press ui-btn-primary px-3 py-1.5 rounded-lg text-xs flex items-center gap-1 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                      >
                        <UserPlus className="w-3.5 h-3.5" /> {count >= 2 ? 'Max' : 'Hire'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="ui-card rounded-xl p-4">
              <h3 className="font-display text-sm font-extrabold text-white mb-2.5">
                Active Staff Roster ({shopState.staff.length})
              </h3>
              {shopState.staff.length === 0 ? (
                <p className="text-xs text-slate-400">No employees hired yet. Hire Cashiers or Stock Clerks above.</p>
              ) : (
                <div className="divide-y divide-white/10">
                  {shopState.staff.map((m) => (
                    <div key={m.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                      <div>
                        <span className="font-bold text-white">{m.name}</span>
                        <span className="ml-2 uppercase text-[10px] font-bold text-sky-300">{m.role}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onUpdateState(toggleStaffActive(shopState, m.id))}
                          className={`ui-press px-2.5 py-1 rounded-lg font-bold flex items-center gap-1 cursor-pointer ${
                            m.active ? 'bg-emerald-500/20 text-emerald-300' : 'ui-btn-subtle'
                          }`}
                        >
                          {m.active ? <PauseCircle className="w-3.5 h-3.5" /> : <PlayCircle className="w-3.5 h-3.5" />}
                          {m.active ? 'On Shift' : 'Paused'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateState(dismissStaffMember(shopState, m.id));
                            onToast('Staff member released.', 'info');
                          }}
                          className="ui-press ui-btn-subtle p-1.5 rounded-lg text-rose-300 cursor-pointer"
                          aria-label={`Dismiss ${m.name}`}
                        >
                          <UserMinus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* STORAGE (BASEMENT STORAGE EXPANSION, EXTRA SHELVES, INVENTORY & FLOORPLANS) */}
        {subTab === 'storage' && (
          <div className="space-y-4">
            <div className="ui-card rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="font-display text-sm font-extrabold text-white flex items-center gap-2">
                  <Package className="w-4 h-4 text-amber-400" />
                  Underground Basement Storage (Tier {currentStorageTier}/3 · {currentStorageBounds.width}×{currentStorageBounds.depth}m)
                </div>
                <p className="text-xs text-slate-300 mt-1">
                  {nextStorageDef
                    ? `${nextStorageDef.name}: ${nextStorageDef.description} (Requires Lv.${nextStorageDef.requiredLevel})`
                    : 'Maximum Underground Logistics Depot capacity unlocked!'}
                </p>
              </div>
              {nextStorageDef && (
                <button
                  type="button"
                  data-testid="expand-storage-btn"
                  onClick={handleExpandStorage}
                  className="ui-press ui-btn-primary px-3.5 py-2 rounded-xl text-xs whitespace-nowrap cursor-pointer"
                >
                  Expand ({formatINR(nextStorageDef.costPaise)})
                </button>
              )}
            </div>

            {/* Stored Furniture Inventory */}
            <div className="ui-card rounded-xl p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-extrabold text-white">
                  Stored Fixtures ({shopState.furnitureInventory.length})
                </h3>
                <button
                  type="button"
                  onClick={onOpenLayoutMode}
                  className="ui-press ui-btn-secondary px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Move className="w-3.5 h-3.5" /> Enter Layout Mode [B]
                </button>
              </div>
              {inventoryCounts.size === 0 ? (
                <p className="text-xs text-slate-400">
                  No fixtures in storage. Buy fixtures in Market → Furnitures or pack fixtures with [Del] in Layout Mode.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {Array.from(inventoryCounts.entries()).map(([cid, count]) => {
                    const def = getFurnitureById(cid);
                    return (
                      <div key={cid} className="ui-card-muted rounded-lg p-2.5 flex items-center justify-between gap-2 text-xs">
                        <div>
                          <div className="font-bold text-white">{def?.name ?? cid}</div>
                          <div className="font-mono-num text-[11px] text-slate-400">{count} stored</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onPlaceFurniture(cid)}
                          className="ui-press ui-btn-primary px-2.5 py-1 rounded-lg text-[11px] cursor-pointer"
                        >
                          Place
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Extra Preset Shelf Slots */}
            <div className="ui-card rounded-xl p-4 space-y-2.5">
              <h3 className="font-display text-sm font-extrabold text-white">Preset Aisle Expansion Slots</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                {EXTRA_SHELF_SLOTS.map((slot) => {
                  const installed = shopState.shelves.some((s) => s.id === slot.id);
                  const locked = slot.unlockLevel > shopState.level || slot.hallTierRequired > shopState.hallTier;
                  return (
                    <div key={slot.id} className="ui-card-muted rounded-lg p-2.5 flex items-center justify-between gap-2 text-xs">
                      <div>
                        <div className="font-bold text-white uppercase">{slot.id}</div>
                        <div className="text-[10px] text-slate-400">
                          Lv.{slot.unlockLevel} · Wing {slot.hallTierRequired} · {formatINR(slot.costPaise)}
                        </div>
                      </div>
                      {installed ? (
                        <span className="text-emerald-300 font-bold text-[11px]">Installed</span>
                      ) : (
                        <button
                          type="button"
                          disabled={locked}
                          onClick={() => handleBuyExtraShelf(slot.id)}
                          className="ui-press ui-btn-primary px-2.5 py-1 rounded-lg text-[11px] cursor-pointer disabled:opacity-40"
                        >
                          Install
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Saved Floorplans */}
            <div className="ui-card rounded-xl p-4 space-y-2.5">
              <div className="font-display text-sm font-extrabold text-white">Saved Floorplans</div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={layoutNameDraft}
                  onChange={(e) => setLayoutNameDraft(e.target.value)}
                  placeholder="Floorplan name..."
                  aria-label="Floorplan name"
                  className="ui-input flex-1 rounded-lg px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={handleSaveLayout}
                  className="ui-press ui-btn-secondary px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" /> Save Layout
                </button>
              </div>
              {shopState.savedLayouts.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {shopState.savedLayouts.map((lay) => (
                    <button
                      key={lay.id}
                      type="button"
                      onClick={() => handleRestoreLayout(lay.id)}
                      className="ui-press ui-btn-subtle px-2.5 py-1 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" /> {lay.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* CUSTOMIZATION (SIGNBOARDS, LIGHTS, FINISHES & DECOR) */}
        {subTab === 'customization' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {customItems
              .filter((c) => {
                if (statusFilter === 'unlocked') return c.unlockLevel <= shopState.level;
                if (statusFilter === 'owned') return shopState.ownedCustomizationIds.includes(c.id);
                return true;
              })
              .map((c) => {
                const locked = c.unlockLevel > shopState.level;
                const owned = shopState.ownedCustomizationIds.includes(c.id);
                const active = isCustomActive(c.id);
                const previewing = previewModeId === c.id;
                return (
                  <div
                    key={c.id}
                    className={`p-3.5 rounded-xl border flex flex-col justify-between gap-2.5 ${
                      active ? 'border-emerald-400/55 bg-emerald-500/10' : locked ? 'ui-card-muted opacity-65' : 'ui-card'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <span
                        className="w-9 h-9 rounded-lg border border-white/25 shrink-0"
                        style={{ backgroundColor: c.colorHex }}
                      />
                      <div className="min-w-0">
                        <div className="font-display text-sm font-bold text-white truncate">{c.name}</div>
                        <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                          {c.category.replace('_', ' ')} · Lv.{c.unlockLevel}
                        </div>
                        <p className="text-[11px] text-slate-300 mt-0.5 line-clamp-2">{c.description}</p>
                      </div>
                    </div>
                    <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-2">
                      <span className="font-mono-num text-xs font-extrabold text-amber-300 tabular-nums">
                        {owned ? 'Owned' : c.costPaise === 0 ? 'Free' : formatINR(c.costPaise)}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {!locked && (
                          <button
                            type="button"
                            onClick={() => handlePreviewCustom(c.id)}
                            className={`ui-press px-2 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                              previewing ? 'bg-sky-500 text-slate-950' : 'ui-btn-subtle'
                            }`}
                          >
                            <Eye className="w-3 h-3" /> {previewing ? 'Stop' : 'Preview'}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={locked}
                          onClick={() => handleBuyOrApplyCustom(c.id)}
                          className={`ui-press px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                            active ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40' : 'ui-btn-primary'
                          } disabled:opacity-45`}
                        >
                          {active ? (c.category === 'furniture_decor' || c.category === 'decorative_light' ? 'Remove' : 'Active') : owned ? 'Apply' : 'Buy'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
          </div>
        )}
      </div>
    </div>
  );
};
