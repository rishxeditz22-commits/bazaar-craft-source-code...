import React, { useMemo, useState } from 'react';
import {
  Search,
  ShoppingCart,
  Plus,
  Minus,
  Check,
  Lock,
  Eye,
  AlertTriangle,
  Package,
  Truck,
  Wrench,
  Paintbrush,
  Grid,
  Move,
} from 'lucide-react';
import {
  CUSTOMIZATION_CATALOG,
  FURNITURE_CATALOG,
  PRODUCT_CATALOG,
  TOOLS_CATALOG,
  VEHICLES_CATALOG,
  getFurnitureById,
  getProductById,
} from '../../game/catalog';
import {
  getEffectiveSellPricePaise,
  getLowStockProductIds,
  purchaseDeliveryVehicle,
  purchaseStoreTool,
} from '../../game/business';
import {
  applyCustomizationSelection,
  calculateOrderTotalPaise,
  formatINR,
  placeOrder,
} from '../../game/economy';
import { purchaseFurnitureToInventory } from '../../game/placement';
import type {
  FurnitureKind,
  ProductCategory,
  ProductDef,
  ShopCustomizationState,
  ShopSaveState,
} from '../../game/types';
import { FurniturePreview3D } from '../FurniturePreview3D';

export type MarketTab = 'products' | 'furnitures' | 'paints' | 'floor' | 'tools' | 'vehicles';

interface MarketAppWindowProps {
  shopState: ShopSaveState;
  previewModeId: string | null;
  onSetPreviewModeId: (id: string | null) => void;
  onUpdateState: (next: ShopSaveState) => void;
  onPreviewCustomization: (preview: ShopCustomizationState | null) => void;
  onPlaceFurniture: (catalogId: string, nextState?: ShopSaveState) => void;
  onToast: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}

const MARKET_TABS: Array<{ id: MarketTab; label: string }> = [
  { id: 'products', label: 'Products' },
  { id: 'furnitures', label: 'Furnitures' },
  { id: 'paints', label: 'Paints' },
  { id: 'floor', label: 'Floor' },
  { id: 'tools', label: 'Tools' },
  { id: 'vehicles', label: 'Vehicles' },
];

const ProductThumb: React.FC<{ product: ProductDef }> = ({ product }) => (
  <svg
    viewBox="0 0 64 64"
    className="w-12 h-12 shrink-0 rounded-lg bg-slate-950/75 border border-white/10"
    aria-hidden="true"
  >
    <rect
      x="14"
      y="12"
      width="36"
      height="40"
      rx="5"
      fill={product.primaryColor}
      stroke={product.accentColor}
      strokeWidth="2.5"
    />
    <rect x="14" y="25" width="36" height="14" fill={product.accentColor} />
    <text
      x="32"
      y="34"
      textAnchor="middle"
      fill="#ffffff"
      fontSize="8"
      fontWeight="bold"
      fontFamily="sans-serif"
    >
      {product.labelText.slice(0, 6)}
    </text>
  </svg>
);

export const MarketAppWindow: React.FC<MarketAppWindowProps> = ({
  shopState,
  previewModeId,
  onSetPreviewModeId,
  onUpdateState,
  onPreviewCustomization,
  onPlaceFurniture,
  onToast,
}) => {
  const [marketTab, setMarketTab] = useState<MarketTab>('products');
  const [displayMode, setDisplayMode] = useState<'all' | 'unlocked' | 'low_stock'>('all');
  const [prodCategory, setProdCategory] = useState<'all' | ProductCategory>('all');
  const [furnCategory, setFurnCategory] = useState<'all' | FurnitureKind>('all');
  const [sortFilter, setSortFilter] = useState<'featured' | 'price_asc' | 'price_desc' | 'level'>('featured');
  const [searchQuery, setSearchQuery] = useState('');
  const [cardAmounts, setCardAmounts] = useState<Record<string, number>>({});
  const [cart, setCart] = useState<Record<string, number>>({});
  const [selectedFurnId, setSelectedFurnId] = useState<string>(FURNITURE_CATALOG[0]?.id ?? 'furn_shelf_standard');

  const lowStockIds = useMemo(() => getLowStockProductIds(shopState.shelves), [shopState.shelves]);

  const stockByProduct = useMemo(() => {
    const map = new Map<string, { shelfStock: number; shelfCap: number; boxStock: number }>();
    for (const s of shopState.shelves) {
      if (!s.productId) continue;
      const cur = map.get(s.productId) ?? { shelfStock: 0, shelfCap: 0, boxStock: 0 };
      cur.shelfStock += s.quantity;
      cur.shelfCap += s.capacity;
      map.set(s.productId, cur);
    }
    for (const b of shopState.boxes) {
      const cur = map.get(b.productId) ?? { shelfStock: 0, shelfCap: 0, boxStock: 0 };
      cur.boxStock += b.quantity;
      map.set(b.productId, cur);
    }
    return map;
  }, [shopState.shelves, shopState.boxes]);

  const inventoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const id of shopState.furnitureInventory) {
      map.set(id, (map.get(id) ?? 0) + 1);
    }
    return map;
  }, [shopState.furnitureInventory]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = PRODUCT_CATALOG.filter((p) => {
      if (displayMode === 'unlocked' && p.unlockLevel > shopState.level) return false;
      if (displayMode === 'low_stock' && !lowStockIds.has(p.id)) return false;
      if (prodCategory !== 'all' && p.category !== prodCategory) return false;
      if (q && !p.name.toLowerCase().includes(q) && !p.category.toLowerCase().includes(q)) return false;
      return true;
    });
    if (sortFilter === 'price_asc') return [...list].sort((a, b) => a.unitCostPaise * a.boxQuantity - b.unitCostPaise * b.boxQuantity);
    if (sortFilter === 'price_desc') return [...list].sort((a, b) => b.unitCostPaise * b.boxQuantity - a.unitCostPaise * a.boxQuantity);
    if (sortFilter === 'level') return [...list].sort((a, b) => a.unlockLevel - b.unlockLevel);
    return list;
  }, [displayMode, lowStockIds, prodCategory, searchQuery, shopState.level, sortFilter]);

  const filteredFurniture = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = FURNITURE_CATALOG.filter((f) => {
      if (displayMode === 'unlocked' && f.unlockLevel > shopState.level) return false;
      if (furnCategory !== 'all' && f.kind !== furnCategory) return false;
      if (q && !f.name.toLowerCase().includes(q) && !f.description.toLowerCase().includes(q)) return false;
      return true;
    });
    if (sortFilter === 'price_asc') return [...list].sort((a, b) => a.costPaise - b.costPaise);
    if (sortFilter === 'price_desc') return [...list].sort((a, b) => b.costPaise - a.costPaise);
    if (sortFilter === 'level') return [...list].sort((a, b) => a.unlockLevel - b.unlockLevel);
    return list;
  }, [displayMode, furnCategory, searchQuery, shopState.level, sortFilter]);

  const selectedFurniture = useMemo(
    () =>
      filteredFurniture.find((f) => f.id === selectedFurnId) ??
      getFurnitureById(selectedFurnId) ??
      filteredFurniture[0] ??
      FURNITURE_CATALOG[0],
    [filteredFurniture, selectedFurnId],
  );

  const filteredPaints = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = CUSTOMIZATION_CATALOG.filter((c) => {
      if (c.category !== 'wall_paint' && c.category !== 'wallpaper' && c.category !== 'exterior_paint') {
        return false;
      }
      if (displayMode === 'unlocked' && c.unlockLevel > shopState.level) return false;
      if (q && !c.name.toLowerCase().includes(q) && !c.description.toLowerCase().includes(q)) return false;
      return true;
    });
    if (sortFilter === 'price_asc') return [...list].sort((a, b) => a.costPaise - b.costPaise);
    if (sortFilter === 'price_desc') return [...list].sort((a, b) => b.costPaise - a.costPaise);
    if (sortFilter === 'level') return [...list].sort((a, b) => a.unlockLevel - b.unlockLevel);
    return list;
  }, [displayMode, searchQuery, shopState.level, sortFilter]);

  const filteredFloors = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = CUSTOMIZATION_CATALOG.filter((c) => {
      if (c.category !== 'floor_material') return false;
      if (displayMode === 'unlocked' && c.unlockLevel > shopState.level) return false;
      if (q && !c.name.toLowerCase().includes(q) && !c.description.toLowerCase().includes(q)) return false;
      return true;
    });
    if (sortFilter === 'price_asc') return [...list].sort((a, b) => a.costPaise - b.costPaise);
    if (sortFilter === 'price_desc') return [...list].sort((a, b) => b.costPaise - a.costPaise);
    if (sortFilter === 'level') return [...list].sort((a, b) => a.unlockLevel - b.unlockLevel);
    return list;
  }, [displayMode, searchQuery, shopState.level, sortFilter]);

  const cartEntries = useMemo(
    () =>
      Object.entries(cart)
        .filter(([, boxes]) => boxes > 0)
        .map(([productId, boxes]) => ({ productId, boxes })),
    [cart],
  );

  const orderPreview = useMemo(
    () =>
      calculateOrderTotalPaise(
        cartEntries,
        shopState.level,
        shopState.licenses ?? [],
        shopState.vehicleTier ?? 1,
      ),
    [cartEntries, shopState.level, shopState.licenses, shopState.vehicleTier],
  );

  const canAffordOrder = orderPreview.ok && orderPreview.totalCostPaise <= shopState.moneyPaise;

  const getCardAmt = (id: string) => Math.max(1, cardAmounts[id] ?? 1);

  const stepCardAmt = (id: string, delta: number) => {
    setCardAmounts((prev) => ({
      ...prev,
      [id]: Math.max(1, Math.min(20, (prev[id] ?? 1) + delta)),
    }));
  };

  const addProductToCart = (productId: string, boxes: number) => {
    setCart((prev) => ({
      ...prev,
      [productId]: (prev[productId] ?? 0) + boxes,
    }));
    const p = getProductById(productId);
    onToast(`Added ${boxes} box(es) of ${p?.name ?? productId} to Cart.`, 'info');
  };

  const updateCartQty = (productId: string, delta: number) => {
    setCart((prev) => {
      const next = Math.max(0, (prev[productId] ?? 0) + delta);
      if (next === 0) {
        const copy = { ...prev };
        delete copy[productId];
        return copy;
      }
      return { ...prev, [productId]: next };
    });
  };

  const handlePlaceOrder = () => {
    if (!cartEntries.length) return;
    const res = placeOrder(shopState, cartEntries, Date.now(), `ord-${Date.now().toString(36)}`);
    if (!res.ok) {
      onToast(res.error, 'warning');
      return;
    }
    onUpdateState(res.state);
    setCart({});
    onToast(
      `Order confirmed (${formatINR(res.order.totalCostPaise)}). Curb delivery arriving!`,
      'success',
    );
    for (const done of res.completedObjectives) {
      onToast(`Objective Complete: ${done.title}`, 'success');
    }
    if (res.leveledUpTo) {
      onToast(`Shop Leveled Up to Level ${res.leveledUpTo}!`, 'success');
    }
  };

  const handleBuyFurniture = (catalogId: string, placeNow: boolean) => {
    const res = purchaseFurnitureToInventory(shopState, catalogId);
    if (!res.ok) {
      onToast(res.error, 'warning');
      return;
    }
    const def = getFurnitureById(catalogId);
    if (placeNow) {
      onToast(`Purchased ${def?.name ?? 'fixture'} — aim on floor & click to place!`, 'success');
      onPlaceFurniture(catalogId, res.state);
    } else {
      onUpdateState(res.state);
      onToast(`Purchased ${def?.name ?? 'fixture'} into storage.`, 'success');
    }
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
    if (def.category === 'wall_paint' || def.category === 'wallpaper') c.wallPaintId = def.id;
    else if (def.category === 'exterior_paint') c.exteriorPaintId = def.id;
    else if (def.category === 'floor_material') c.floorMaterialId = def.id;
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
    onToast(res.purchased ? 'Purchased & applied!' : 'Applied finish!', 'success');
  };

  const handleBuyTool = (toolId: string) => {
    const res = purchaseStoreTool(shopState, toolId);
    if (!res.ok) {
      onToast(res.error, 'warning');
      return;
    }
    onUpdateState(res.state);
    onToast('Store tool purchased and equipped!', 'success');
  };

  const handleBuyVehicle = (vehicleId: string) => {
    const res = purchaseDeliveryVehicle(shopState, vehicleId);
    if (!res.ok) {
      onToast(res.error, 'warning');
      return;
    }
    onUpdateState(res.state);
    onToast('Delivery fleet upgraded!', 'success');
  };

  const isCustomActive = (id: string) => {
    const c = shopState.customization;
    return c.wallPaintId === id || c.exteriorPaintId === id || c.floorMaterialId === id;
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      {/* Horizontal Market Sub-Navigation Tabs */}
      <div className="px-4 pt-3 pb-2 border-b border-white/10 flex flex-wrap items-center justify-between gap-2 bg-slate-900/50 shrink-0">
        <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label="Market sections">
          {MARKET_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={marketTab === t.id}
              data-testid={`market-tab-${t.id}`}
              onClick={() => {
                onSetPreviewModeId(null);
                onPreviewCustomization(null);
                setMarketTab(t.id);
              }}
              className={`ui-press px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                marketTab === t.id ? 'ui-btn-primary' : 'ui-btn-subtle'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* DISPLAY / CATEGORY / FILTER / Search bar */}
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1 text-[10px] font-extrabold tracking-wider text-slate-400">
            <span>DISPLAY</span>
            <select
              aria-label="Display filter"
              value={displayMode}
              onChange={(e) => setDisplayMode(e.target.value as 'all' | 'unlocked' | 'low_stock')}
              className="ui-input rounded-lg px-2 py-1 text-xs font-semibold"
            >
              <option value="all">All Items</option>
              <option value="unlocked">Unlocked</option>
              {marketTab === 'products' && <option value="low_stock">Low Stock ({lowStockIds.size})</option>}
            </select>
          </label>

          {marketTab === 'products' && (
            <label className="flex items-center gap-1 text-[10px] font-extrabold tracking-wider text-slate-400">
              <span>CATEGORY</span>
              <select
                aria-label="Product category filter"
                value={prodCategory}
                onChange={(e) => setProdCategory(e.target.value as 'all' | ProductCategory)}
                className="ui-input rounded-lg px-2 py-1 text-xs font-semibold"
              >
                <option value="all">All</option>
                <option value="dairy">Dairy</option>
                <option value="bakery">Bakery</option>
                <option value="snacks">Snacks</option>
                <option value="beverages">Beverages</option>
                <option value="frozen">Frozen</option>
                <option value="household">Household</option>
              </select>
            </label>
          )}

          {marketTab === 'furnitures' && (
            <label className="flex items-center gap-1 text-[10px] font-extrabold tracking-wider text-slate-400">
              <span>CATEGORY</span>
              <select
                aria-label="Furniture category filter"
                value={furnCategory}
                onChange={(e) => setFurnCategory(e.target.value as 'all' | FurnitureKind)}
                className="ui-input rounded-lg px-2 py-1 text-xs font-semibold"
              >
                <option value="all">All Fixtures</option>
                <option value="shelf">Shelves</option>
                <option value="refrigerator">Coolers & Freezers</option>
                <option value="table">Display Tables</option>
                <option value="checkout">Checkouts</option>
                <option value="computer">Computers</option>
                <option value="decor">Decor</option>
              </select>
            </label>
          )}

          <label className="flex items-center gap-1 text-[10px] font-extrabold tracking-wider text-slate-400">
            <span>FILTER</span>
            <select
              aria-label="Sort filter"
              value={sortFilter}
              onChange={(e) => setSortFilter(e.target.value as typeof sortFilter)}
              className="ui-input rounded-lg px-2 py-1 text-xs font-semibold"
            >
              <option value="featured">Featured</option>
              <option value="price_asc">Price: Low–High</option>
              <option value="price_desc">Price: High–Low</option>
              <option value="level">Unlock Level</option>
            </select>
          </label>

          <div className="relative w-44">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search..."
              aria-label="Search market items"
              className="ui-input w-full pl-8 pr-2.5 py-1 rounded-lg text-xs"
            />
          </div>
        </div>
      </div>

      {/* MARKET BODY */}
      {marketTab === 'products' && (
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12">
          <div className="lg:col-span-8 p-4 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-3 content-start">
            {filteredProducts.length === 0 ? (
              <div className="col-span-full py-12 text-center text-xs text-slate-400">
                No products match your search or filter.
              </div>
            ) : (
              filteredProducts.map((p) => {
                const locked = p.unlockLevel > shopState.level;
                const boxCost = p.unitCostPaise * p.boxQuantity;
                const amount = getCardAmt(p.id);
                const lineTotal = boxCost * amount;
                const inv = stockByProduct.get(p.id);
                const isLow = lowStockIds.has(p.id);
                const effSell = getEffectiveSellPricePaise(p.sellPricePaise, p.category, shopState, p.id);

                return (
                  <div
                    key={p.id}
                    className={`p-3.5 rounded-xl border flex flex-col justify-between gap-2.5 ${
                      locked ? 'ui-card-muted opacity-65' : 'ui-card hover:border-white/25'
                    }`}
                  >
                    <div className="flex gap-3">
                      <ProductThumb product={p} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <div className="font-display font-bold text-sm text-white truncate">{p.name}</div>
                          {isLow && !locked && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-300 shrink-0">
                              <AlertTriangle className="w-3 h-3" /> Low
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400 capitalize mt-0.5">
                          {p.category} · {p.storageType === 'freezer' ? 'Freezer -18°C' : p.storageType === 'fridge' ? 'Fridge 3°C' : 'Dry Shelf'} · {p.boxQuantity}/box
                        </div>
                        <div className="mt-1 flex items-center justify-between text-[11px] font-mono-num tabular-nums">
                          <span className="text-slate-300">
                            Unit Price: <strong className="text-white">{formatINR(p.unitCostPaise)}</strong>
                          </span>
                          <span className="text-emerald-300 font-bold">Retail {formatINR(effSell)}</span>
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono-num tabular-nums mt-0.5">
                          Shelf {inv?.shelfStock ?? 0}/{inv?.shelfCap ?? 24} · Boxes {inv?.boxStock ?? 0}
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-2">
                      {locked ? (
                        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-400">
                          <Lock className="w-3.5 h-3.5" /> Unlocks at Store Lv.{p.unlockLevel}
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center gap-1.5">
                            <span className="text-[10px] font-bold uppercase text-slate-400">Amount</span>
                            <button
                              type="button"
                              aria-label={`Decrease ${p.name} box amount`}
                              onClick={() => stepCardAmt(p.id, -1)}
                              className="ui-press ui-btn-subtle w-6 h-6 rounded flex items-center justify-center cursor-pointer"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="w-5 text-center font-mono-num text-xs font-bold tabular-nums">
                              {amount}
                            </span>
                            <button
                              type="button"
                              aria-label={`Increase ${p.name} box amount`}
                              onClick={() => stepCardAmt(p.id, 1)}
                              className="ui-press ui-btn-subtle w-6 h-6 rounded flex items-center justify-center cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>

                          <div className="flex items-center gap-2">
                            <span className="font-mono-num text-xs font-extrabold text-amber-300 tabular-nums">
                              {formatINR(lineTotal)}
                            </span>
                            <button
                              type="button"
                              data-testid={`add-cart-${p.id}`}
                              onClick={() => addProductToCart(p.id, amount)}
                              className="ui-press ui-btn-primary px-2.5 py-1 rounded-lg text-[11px] cursor-pointer whitespace-nowrap"
                            >
                              Add
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Right Cart Drawer */}
          <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-white/10 bg-slate-950/45 p-4 flex flex-col justify-between gap-3 min-h-0">
            <div className="flex-1 min-h-0 flex flex-col">
              <div className="flex items-center justify-between pb-2 border-b border-white/10">
                <div className="flex items-center gap-2 font-display text-sm font-extrabold text-white">
                  <ShoppingCart className="w-4 h-4 text-emerald-400" />
                  <span>Delivery Cart</span>
                </div>
                <span className="font-mono-num text-xs font-bold text-slate-300 tabular-nums">
                  {cartEntries.reduce((s, e) => s + e.boxes, 0)} box(es)
                </span>
              </div>

              {cartEntries.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center py-8 text-xs text-slate-400">
                  <Truck className="w-7 h-7 text-slate-500 mb-2" />
                  <p>Select box amounts and click Add to build your curbside delivery.</p>
                </div>
              ) : (
                <div className="flex-1 overflow-y-auto divide-y divide-white/10 mt-2">
                  {cartEntries.map(({ productId, boxes }) => {
                    const p = getProductById(productId);
                    if (!p) return null;
                    const rowCost = p.unitCostPaise * p.boxQuantity * boxes;
                    return (
                      <div key={productId} className="py-2 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <div className="font-bold text-white truncate">{p.name}</div>
                          <div className="font-mono-num text-[11px] text-slate-400 tabular-nums">
                            {boxes} × {formatINR(p.unitCostPaise * p.boxQuantity)} = {formatINR(rowCost)}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => updateCartQty(productId, -1)}
                            className="ui-press ui-btn-subtle w-6 h-6 rounded flex items-center justify-center cursor-pointer"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="w-5 text-center font-mono-num font-bold">{boxes}</span>
                          <button
                            type="button"
                            onClick={() => updateCartQty(productId, 1)}
                            className="ui-press ui-btn-subtle w-6 h-6 rounded flex items-center justify-center cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-white/10 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-mono-num tabular-nums">
                <span className="text-slate-400">Total Order Cost</span>
                <span className="text-base font-extrabold text-emerald-300">
                  {orderPreview.ok ? formatINR(orderPreview.totalCostPaise) : '₹0'}
                </span>
              </div>
              {orderPreview.ok && orderPreview.discountPaise > 0 && (
                <div className="text-[11px] text-emerald-300 font-semibold text-right">
                  Saved {formatINR(orderPreview.discountPaise)} via permits / fleet!
                </div>
              )}
              <button
                type="button"
                data-testid="place-order-btn"
                disabled={!canAffordOrder}
                onClick={handlePlaceOrder}
                className={`ui-press w-full py-2.5 px-4 rounded-xl text-xs font-extrabold cursor-pointer ${
                  canAffordOrder
                    ? 'ui-btn-primary'
                    : 'bg-slate-800 text-slate-500 border border-white/10 cursor-not-allowed'
                }`}
              >
                {cartEntries.length === 0
                  ? 'Add Items to Order'
                  : canAffordOrder
                    ? 'Buy & Dispatch Truck'
                    : 'Insufficient Cash'}
              </button>
            </div>
          </div>
        </div>
      )}

      {marketTab === 'furnitures' && (
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12">
          <div className="lg:col-span-7 p-4 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-3 content-start">
            {filteredFurniture.map((f) => {
              const locked = f.unlockLevel > shopState.level;
              const stored = inventoryCounts.get(f.id) ?? 0;
              const selected = selectedFurniture?.id === f.id;
              return (
                <div
                  key={f.id}
                  onClick={() => setSelectedFurnId(f.id)}
                  className={`p-3.5 rounded-xl border cursor-pointer flex flex-col justify-between gap-2.5 ${
                    selected
                      ? 'border-sky-400 bg-sky-500/10'
                      : locked
                        ? 'ui-card-muted opacity-65'
                        : 'ui-card hover:border-white/25'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-sm font-bold text-white truncate">{f.name}</span>
                      <span className="font-mono-num text-xs font-extrabold text-amber-300 shrink-0 tabular-nums">
                        {formatINR(f.costPaise)}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300 mt-1 line-clamp-2">{f.description}</p>
                    <div className="mt-1.5 text-[10px] font-mono-num text-slate-400 tabular-nums">
                      Lv.{f.unlockLevel} · {f.capacity > 0 ? `Cap ${f.capacity} · ` : ''}
                      {stored > 0 ? `${stored} in storage` : `${f.width.toFixed(1)}×${f.depth.toFixed(1)}m`}
                    </div>
                  </div>
                  <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-2">
                    {locked ? (
                      <span className="text-[11px] font-bold text-slate-400 flex items-center gap-1">
                        <Lock className="w-3 h-3" /> Level {f.unlockLevel}
                      </span>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleBuyFurniture(f.id, false);
                          }}
                          className="ui-press ui-btn-subtle px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer"
                        >
                          To Storage
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleBuyFurniture(f.id, true);
                          }}
                          className="ui-press ui-btn-primary px-2.5 py-1 rounded-lg text-[11px] cursor-pointer flex items-center gap-1"
                        >
                          <Move className="w-3 h-3" /> Buy & Place
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="lg:col-span-5 border-t lg:border-t-0 lg:border-l border-white/10 bg-slate-950/45 p-4 flex flex-col justify-between gap-3">
            {selectedFurniture && (
              <>
                <div>
                  <div className="font-display text-base font-extrabold text-white">
                    {selectedFurniture.name}
                  </div>
                  <div className="text-xs text-slate-300 mt-0.5">{selectedFurniture.description}</div>
                </div>
                <div className="flex-1 min-h-[190px] rounded-xl overflow-hidden border border-white/10 bg-slate-900">
                  <FurniturePreview3D item={selectedFurniture} shopName={shopState.shopName} />
                </div>
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
                  <span className="font-mono-num text-sm font-extrabold text-emerald-300 tabular-nums">
                    {formatINR(selectedFurniture.costPaise)}
                  </span>
                  <button
                    type="button"
                    disabled={selectedFurniture.unlockLevel > shopState.level}
                    onClick={() => handleBuyFurniture(selectedFurniture.id, true)}
                    className="ui-press ui-btn-primary px-3.5 py-2 rounded-xl text-xs cursor-pointer disabled:opacity-45"
                  >
                    Buy & Place in Store
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {(marketTab === 'paints' || marketTab === 'floor') && (
        <div className="flex-1 p-4 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 content-start">
          {(marketTab === 'paints' ? filteredPaints : filteredFloors).map((c) => {
            const locked = c.unlockLevel > shopState.level;
            const owned = shopState.ownedCustomizationIds.includes(c.id);
            const active = isCustomActive(c.id);
            const previewing = previewModeId === c.id;
            return (
              <div
                key={c.id}
                className={`p-3.5 rounded-xl border flex flex-col justify-between gap-2.5 ${
                  active
                    ? 'border-emerald-400/60 bg-emerald-500/10'
                    : locked
                      ? 'ui-card-muted opacity-65'
                      : 'ui-card'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className="w-11 h-11 rounded-lg border border-white/25 shrink-0 flex items-center justify-center"
                    style={{
                      background: c.secondaryHex
                        ? `linear-gradient(135deg, ${c.colorHex} 50%, ${c.secondaryHex} 50%)`
                        : c.colorHex,
                    }}
                  >
                    {marketTab === 'paints' ? (
                      <Paintbrush className="w-4 h-4 text-slate-900/70" />
                    ) : (
                      <Grid className="w-4 h-4 text-slate-900/70" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-display text-sm font-bold text-white truncate">{c.name}</div>
                    <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                      {c.category.replace('_', ' ')} · Lv.{c.unlockLevel}
                    </div>
                    <p className="text-[11px] text-slate-300 mt-1 line-clamp-2">{c.description}</p>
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
                      disabled={locked || active}
                      onClick={() => handleBuyOrApplyCustom(c.id)}
                      className={`ui-press px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                        active
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                          : locked
                            ? 'ui-btn-subtle opacity-45 cursor-not-allowed'
                            : 'ui-btn-primary'
                      }`}
                    >
                      {active ? 'Active' : owned ? 'Apply' : 'Buy & Apply'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {marketTab === 'tools' && (
        <div className="flex-1 p-4 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 content-start">
          {TOOLS_CATALOG.map((t) => {
            const owned = shopState.ownedToolIds?.includes(t.id) ?? false;
            const locked = t.unlockLevel > shopState.level;
            return (
              <div
                key={t.id}
                className={`p-4 rounded-xl border flex flex-col justify-between gap-3 ${
                  owned ? 'border-emerald-400/50 bg-emerald-500/10' : 'ui-card'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="w-9 h-9 rounded-lg bg-sky-500/20 border border-sky-400/35 flex items-center justify-center">
                      <Wrench className="w-4 h-4 text-sky-300" />
                    </span>
                    <span className="text-[11px] font-bold text-emerald-300">{t.perkLabel}</span>
                  </div>
                  <div className="font-display text-sm font-extrabold text-white mt-2.5">{t.name}</div>
                  <p className="text-xs text-slate-300 mt-1">{t.description}</p>
                </div>
                <div className="pt-2.5 border-t border-white/10 flex items-center justify-between">
                  <span className="font-mono-num text-sm font-extrabold text-amber-300 tabular-nums">
                    {formatINR(t.costPaise)}
                  </span>
                  {owned ? (
                    <span className="inline-flex items-center gap-1 text-xs font-extrabold text-emerald-300">
                      <Check className="w-3.5 h-3.5" /> Owned
                    </span>
                  ) : locked ? (
                    <span className="text-xs font-bold text-slate-400">Lv.{t.unlockLevel}</span>
                  ) : (
                    <button
                      type="button"
                      data-testid={`buy-tool-${t.id}`}
                      onClick={() => handleBuyTool(t.id)}
                      className="ui-press ui-btn-primary px-3 py-1.5 rounded-lg text-xs cursor-pointer"
                    >
                      Buy Tool
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {marketTab === 'vehicles' && (
        <div className="flex-1 p-4 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 content-start">
          {VEHICLES_CATALOG.map((v) => {
            const currentTier = shopState.vehicleTier ?? 1;
            const owned = currentTier >= v.tier;
            const isCurrent = currentTier === v.tier;
            const locked = v.unlockLevel > shopState.level;
            return (
              <div
                key={v.id}
                className={`p-4 rounded-xl border flex flex-col justify-between gap-3 ${
                  isCurrent ? 'border-emerald-400/50 bg-emerald-500/10' : 'ui-card'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="w-9 h-9 rounded-lg bg-amber-500/20 border border-amber-400/35 flex items-center justify-center">
                      <Package className="w-4 h-4 text-amber-300" />
                    </span>
                    <span className="text-[11px] font-bold text-sky-300">{v.perkLabel}</span>
                  </div>
                  <div className="font-display text-sm font-extrabold text-white mt-2.5">{v.name}</div>
                  <p className="text-xs text-slate-300 mt-1">{v.description}</p>
                </div>
                <div className="pt-2.5 border-t border-white/10 flex items-center justify-between">
                  <span className="font-mono-num text-sm font-extrabold text-amber-300 tabular-nums">
                    {v.costPaise === 0 ? 'Included' : formatINR(v.costPaise)}
                  </span>
                  {owned ? (
                    <span className="inline-flex items-center gap-1 text-xs font-extrabold text-emerald-300">
                      <Check className="w-3.5 h-3.5" /> {isCurrent ? 'Active Fleet' : 'Upgraded'}
                    </span>
                  ) : locked ? (
                    <span className="text-xs font-bold text-slate-400">Lv.{v.unlockLevel}</span>
                  ) : (
                    <button
                      type="button"
                      data-testid={`buy-vehicle-${v.id}`}
                      onClick={() => handleBuyVehicle(v.id)}
                      className="ui-press ui-btn-primary px-3 py-1.5 rounded-lg text-xs cursor-pointer"
                    >
                      Upgrade Fleet
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
