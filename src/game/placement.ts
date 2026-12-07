import { getFurnitureById } from './catalog';
import type {
  FurnitureKind,
  MallZoneDef,
  PlacedFurnitureItem,
  SavedShopLayout,
  ShelfState,
  ShopSaveState,
  StorageRoomDef,
  UpperFloorDef,
} from './types';

export const INTERACT_MAX_REACH_M = 2.6;

export interface HallBounds {
  tier: number;
  width: number;
  depth: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  centerZ: number;
  areaSqM: number;
}

export function getHallBounds(hallTier: number): HallBounds {
  if (hallTier >= 5) {
    return {
      tier: 5,
      width: 26,
      depth: 22,
      minX: -13.0,
      maxX: 13.0,
      minZ: -18.0,
      maxZ: 4.0,
      centerZ: -7.0,
      areaSqM: 572,
    };
  }
  if (hallTier >= 4) {
    return {
      tier: 4,
      width: 22,
      depth: 20,
      minX: -11.0,
      maxX: 11.0,
      minZ: -16.0,
      maxZ: 4.0,
      centerZ: -6.0,
      areaSqM: 440,
    };
  }
  if (hallTier >= 3) {
    return {
      tier: 3,
      width: 18,
      depth: 16,
      minX: -9.0,
      maxX: 9.0,
      minZ: -12.0,
      maxZ: 4.0,
      centerZ: -4.0,
      areaSqM: 288,
    };
  }
  if (hallTier >= 2) {
    return {
      tier: 2,
      width: 15,
      depth: 13,
      minX: -7.5,
      maxX: 7.5,
      minZ: -9.0,
      maxZ: 4.0,
      centerZ: -2.5,
      areaSqM: 195,
    };
  }
  return {
    tier: 1,
    width: 12,
    depth: 10,
    minX: -6.0,
    maxX: 6.0,
    minZ: -6.0,
    maxZ: 4.0,
    centerZ: -1.0,
    areaSqM: 120,
  };
}

export const HALL_TIER_2_COST_PAISE = 45000; // ₹450.00 -> 15m × 13m (195 m²)
export const HALL_TIER_3_COST_PAISE = 110000; // ₹1,100.00 -> 18m × 16m (288 m²)
export const HALL_TIER_4_COST_PAISE = 220000; // ₹2,200.00 -> 22m × 20m (440 m²)
export const HALL_TIER_5_COST_PAISE = 380000; // ₹3,800.00 -> 26m × 22m (572 m²)

export const MALL_ZONES_CATALOG: MallZoneDef[] = [
  {
    tier: 1,
    name: 'Neighborhood Convenience Store',
    subtitle: '12m × 10m · 120 m²',
    requiredLevel: 1,
    costPaise: 0,
    description: 'Starter storefront floor with single aisle and checkout lane.',
  },
  {
    tier: 2,
    name: 'Side Retail Wing',
    subtitle: '15m × 13m · 195 m²',
    requiredLevel: 2,
    costPaise: HALL_TIER_2_COST_PAISE,
    description: 'Expands lateral floor wings and opens additional dry-goods aisles.',
  },
  {
    tier: 3,
    name: 'Cold & Beverage Hall',
    subtitle: '18m × 16m · 288 m²',
    requiredLevel: 3,
    costPaise: HALL_TIER_3_COST_PAISE,
    description: 'Dedicated chilled & deep-frozen corridor with twin checkout capacity.',
  },
  {
    tier: 4,
    name: 'Upper Floor Lifestyle & Electronics Gallery',
    subtitle: '22m × 20m · 440 m² + Mezzanine',
    requiredLevel: 4,
    costPaise: HALL_TIER_4_COST_PAISE,
    description: 'Adds an elevated architectural mezzanine balcony, staircase, and lifestyle showcase.',
  },
  {
    tier: 5,
    name: 'Food Court & Grand Mall Wing',
    subtitle: '26m × 22m · 572 m² Flagship',
    requiredLevel: 5,
    costPaise: HALL_TIER_5_COST_PAISE,
    description: 'Full flagship department mall floor with cafe bistro seating wing and grand signage.',
  },
];

export function getMallZoneDef(tier: number): MallZoneDef | undefined {
  return MALL_ZONES_CATALOG.find((z) => z.tier === tier);
}

export const STORAGE_TIER_2_COST_PAISE = 32000; // ₹320.00 -> 7.6m × 4.4m (33 m²)
export const STORAGE_TIER_3_COST_PAISE = 78000; // ₹780.00 -> 10.6m × 5.4m (57 m²)

export const STORAGE_ROOMS_CATALOG: StorageRoomDef[] = [
  {
    tier: 1,
    name: 'Compact Basement Storage',
    subtitle: '5.2m × 3.8m · 20 m² (Underground)',
    requiredLevel: 1,
    costPaise: 0,
    description: 'Underground basement vault reached via rear downward staircase for holding stock & empty cartons.',
  },
  {
    tier: 2,
    name: 'Expanded Basement Vault',
    subtitle: '7.8m × 4.8m · 37 m² (Underground)',
    requiredLevel: 2,
    costPaise: STORAGE_TIER_2_COST_PAISE,
    description: 'Expands underground basement bays with heavy-duty steel racking for wholesale pallets & scrap stacks.',
  },
  {
    tier: 3,
    name: 'Regional Sub-Level Depot',
    subtitle: '10.6m × 5.8m · 61 m² (Underground)',
    requiredLevel: 3,
    costPaise: STORAGE_TIER_3_COST_PAISE,
    description: 'Full-width underground distribution basement capable of staging large multi-aisle mall restocks.',
  },
];

export const FLOOR_BASEMENT_Y = -3.14;
export const FLOOR_1_Y = 0.06;
export const FLOOR_2_Y = 5.14;
export const FLOOR_3_Y = 10.22;

export const UPPER_FLOOR_2_COST_PAISE = 145000; // ₹1,450.00 -> Floor 2 Retail Gallery
export const UPPER_FLOOR_3_COST_PAISE = 280000; // ₹2,800.00 -> Floor 3 Flagship Department Floor

export const UPPER_FLOORS_CATALOG: UpperFloorDef[] = [
  {
    tier: 1,
    name: 'Ground Retail Floor (Floor 1)',
    subtitle: 'Street-Level Storefront + Basement Stairs',
    requiredLevel: 1,
    costPaise: 0,
    description: 'Primary street-facing VEXARO store floor with glass frontage and basement access.',
  },
  {
    tier: 2,
    name: 'Floor 2 · Upper Retail Gallery',
    subtitle: 'Interior Staircase + Full Walkable 2nd Floor',
    requiredLevel: 3,
    costPaise: UPPER_FLOOR_2_COST_PAISE,
    description: 'Unlocks Floor 2 inside the VEXARO building with a walkable staircase and full shelf/fixture placement.',
  },
  {
    tier: 3,
    name: 'Floor 3 · Executive Department Floor',
    subtitle: 'Twin-Flight Staircase + Top Retail Floor',
    requiredLevel: 5,
    costPaise: UPPER_FLOOR_3_COST_PAISE,
    description: 'Unlocks Floor 3 inside the VEXARO building for multi-floor department store expansion.',
  },
];

export function getUpperFloorDef(tier: number): UpperFloorDef | undefined {
  return UPPER_FLOORS_CATALOG.find((u) => u.tier === tier);
}

export function getFloorBaseY(floor = 1): number {
  if (floor === -1) return FLOOR_BASEMENT_Y;
  if (floor === 2) return FLOOR_2_Y;
  if (floor === 3) return FLOOR_3_Y;
  return FLOOR_1_Y;
}

export function getFloorIndexFromY(feetY: number): number {
  if (feetY < -1.1) return -1;
  if (feetY >= 8.2) return 3;
  if (feetY >= 3.2) return 2;
  return 1;
}

export interface StorageRoomBounds {
  tier: number;
  width: number;
  depth: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  centerX: number;
  centerZ: number;
  doorCenterX: number;
  doorHalfWidth: number;
  stairTopZ: number;
  stairBottomZ: number;
  areaSqM: number;
}

export function getStorageRoomDef(tier: number): StorageRoomDef | undefined {
  return STORAGE_ROOMS_CATALOG.find((s) => s.tier === tier);
}

export function getStorageRoomBounds(hallTier: number, storageTier = 1): StorageRoomBounds {
  const hall = getHallBounds(hallTier);
  const tier = Math.max(1, Math.min(3, Math.trunc(storageTier || 1)));
  const width = tier >= 3 ? 10.6 : tier === 2 ? 7.8 : 5.2;
  const depth = tier >= 3 ? 5.8 : tier === 2 ? 4.8 : 3.8;
  const doorCenterX = -1.9;
  const doorHalfWidth = 0.95;
  const centerX = doorCenterX;
  const minX = centerX - width * 0.5;
  const maxX = centerX + width * 0.5;
  const stairTopZ = hall.minZ;
  const stairBottomZ = hall.minZ - 4.2;
  const maxZ = stairBottomZ;
  const minZ = maxZ - depth;
  return {
    tier,
    width,
    depth,
    minX,
    maxX,
    minZ,
    maxZ,
    centerX,
    centerZ: (minZ + maxZ) * 0.5,
    doorCenterX,
    doorHalfWidth,
    stairTopZ,
    stairBottomZ,
    areaSqM: Math.round(width * depth),
  };
}

export interface StairwellFootprint {
  minX: number;
  maxX: number;
  topZ: number;
  bottomZ: number;
  centerX: number;
  width: number;
}

export function getUpperStairwellBounds(hallTier: number, flight: 1 | 2 = 1): StairwellFootprint {
  const hall = getHallBounds(hallTier);
  const width = 1.55;
  const centerX = flight === 2 ? hall.maxX - 3.25 : hall.maxX - 1.45;
  return {
    minX: centerX - width * 0.5,
    maxX: centerX + width * 0.5,
    bottomZ: hall.minZ + 5.2,
    topZ: hall.minZ + 0.85,
    centerX,
    width,
  };
}

export function getWalkSurfaceY(
  x: number,
  z: number,
  currentFeetY: number,
  hallTier: number,
  storageTier = 1,
  upperFloorTier = 1,
): number {
  const hall = getHallBounds(hallTier);
  const stor = getStorageRoomBounds(hallTier, storageTier);
  const stair1 = getUpperStairwellBounds(hallTier, 1);
  const stair2 = getUpperStairwellBounds(hallTier, 2);

  // 1. Underground Basement Staircase ramp (descending behind hall.minZ)
  if (
    x >= stor.doorCenterX - stor.doorHalfWidth - 0.15 &&
    x <= stor.doorCenterX + stor.doorHalfWidth + 0.15 &&
    z <= stor.stairTopZ + 0.08 &&
    z >= stor.stairBottomZ - 0.08 &&
    currentFeetY < 1.8
  ) {
    const t = Math.max(0, Math.min(1, (stor.stairTopZ - z) / (stor.stairTopZ - stor.stairBottomZ)));
    return FLOOR_1_Y + t * (FLOOR_BASEMENT_Y - FLOOR_1_Y);
  }

  // 2. Underground Basement Storage Vault floor
  if (
    currentFeetY < -0.6 &&
    x >= stor.minX - 0.4 &&
    x <= stor.maxX + 0.4 &&
    z >= stor.minZ - 0.4 &&
    z <= stor.maxZ + 0.3
  ) {
    return FLOOR_BASEMENT_Y;
  }

  // 3. Upper-floor interior staircases:
  // Flight 1 (right lane): Floor 1 (0.06) <-> Floor 2 (5.14)
  if (
    upperFloorTier >= 2 &&
    x >= stair1.minX - 0.15 &&
    x <= stair1.maxX + 0.15 &&
    z >= stair1.topZ - 0.08 &&
    z <= stair1.bottomZ + 0.08 &&
    currentFeetY <= FLOOR_2_Y + 0.65
  ) {
    const t = Math.max(0, Math.min(1, (stair1.bottomZ - z) / (stair1.bottomZ - stair1.topZ)));
    return FLOOR_1_Y + t * (FLOOR_2_Y - FLOOR_1_Y);
  }

  // Flight 2 (adjacent lane): Floor 2 (5.14) <-> Floor 3 (10.22)
  if (
    upperFloorTier >= 3 &&
    x >= stair2.minX - 0.15 &&
    x <= stair2.maxX + 0.15 &&
    z >= stair2.topZ - 0.08 &&
    z <= stair2.bottomZ + 0.08 &&
    currentFeetY >= FLOOR_2_Y - 0.65
  ) {
    const t = Math.max(0, Math.min(1, (stair2.bottomZ - z) / (stair2.bottomZ - stair2.topZ)));
    return FLOOR_2_Y + t * (FLOOR_3_Y - FLOOR_2_Y);
  }

  // 4. Flat floors inside VEXARO building footprint
  const inBuilding =
    x >= hall.minX - 0.25 && x <= hall.maxX + 0.25 && z >= hall.minZ - 0.25 && z <= hall.maxZ + 0.25;
  if (inBuilding) {
    if (upperFloorTier >= 3 && currentFeetY >= FLOOR_3_Y - 1.5) {
      return FLOOR_3_Y;
    }
    if (upperFloorTier >= 2 && currentFeetY >= FLOOR_2_Y - 1.5) {
      return FLOOR_2_Y;
    }
    if (z <= hall.maxZ && z >= hall.minZ) {
      return FLOOR_1_Y;
    }
  }

  return 0;
}

export interface UnifiedFixtureFootprint {
  id: string;
  catalogId: string;
  kind: FurnitureKind;
  x: number;
  z: number;
  rotationY: number;
  floor: number;
  width: number;
  depth: number;
}

export function getShelfCatalogId(shelf: ShelfState): string {
  if (shelf.catalogId) return shelf.catalogId;
  if (shelf.fixtureKind === 'refrigerator') return 'furn_fridge_single';
  if (shelf.fixtureKind === 'table') return 'furn_table_produce';
  return 'furn_shelf_standard';
}

export function getFixtureDimensions(catalogId: string): { width: number; depth: number; height: number } {
  const def = getFurnitureById(catalogId);
  if (def) {
    return { width: def.width, depth: def.depth, height: def.height };
  }
  return { width: 1.94, depth: 0.74, height: 1.85 };
}

export function collectAllFixtures(
  shelves: ShelfState[],
  furniture: PlacedFurnitureItem[],
): UnifiedFixtureFootprint[] {
  const list: UnifiedFixtureFootprint[] = [];
  for (const s of shelves) {
    const cid = getShelfCatalogId(s);
    const dim = getFixtureDimensions(cid);
    list.push({
      id: s.id,
      catalogId: cid,
      kind: s.fixtureKind ?? getFurnitureById(cid)?.kind ?? 'shelf',
      x: s.x,
      z: s.z,
      rotationY: s.rotationY,
      floor: s.floor ?? 1,
      width: dim.width,
      depth: dim.depth,
    });
  }
  for (const f of furniture) {
    const dim = getFixtureDimensions(f.catalogId);
    list.push({
      id: f.id,
      catalogId: f.catalogId,
      kind: f.kind,
      x: f.x,
      z: f.z,
      rotationY: f.rotationY,
      floor: f.floor ?? 1,
      width: dim.width,
      depth: dim.depth,
    });
  }
  return list;
}

export function snapPosition(
  x: number,
  z: number,
  gridSnap: boolean,
  gridStep = 0.5,
): { x: number; z: number } {
  if (!gridSnap || gridStep <= 0) {
    return {
      x: Math.round(x * 100) / 100,
      z: Math.round(z * 100) / 100,
    };
  }
  return {
    x: Math.round(x / gridStep) * gridStep,
    z: Math.round(z / gridStep) * gridStep,
  };
}

export function normalizeAngle(angleRad: number): number {
  let a = angleRad % (Math.PI * 2);
  if (a > Math.PI) a -= Math.PI * 2;
  if (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function stepRotation(currentRad: number, direction: 1 | -1, snap90: boolean): number {
  const step = snap90 ? Math.PI / 2 : Math.PI / 12; // 90° or 15°
  const snapped = Math.round((currentRad + direction * step) / step) * step;
  return normalizeAngle(snapped);
}

interface OBB2D {
  cx: number;
  cz: number;
  hx: number;
  hz: number;
  ux: number;
  uz: number;
  vx: number;
  vz: number;
}

function makeOBB(x: number, z: number, width: number, depth: number, rotationY: number, padding = 0): OBB2D {
  const c = Math.cos(rotationY);
  const s = Math.sin(rotationY);
  return {
    cx: x,
    cz: z,
    hx: Math.max(0.1, width * 0.5 + padding),
    hz: Math.max(0.1, depth * 0.5 + padding),
    ux: c,
    uz: -s,
    vx: s,
    vz: c,
  };
}

function getOBBProjectedExtents(obb: OBB2D): { halfSpanX: number; halfSpanZ: number } {
  return {
    halfSpanX: Math.abs(obb.ux) * obb.hx + Math.abs(obb.vx) * obb.hz,
    halfSpanZ: Math.abs(obb.uz) * obb.hx + Math.abs(obb.vz) * obb.hz,
  };
}

export function doOBBsOverlap(
  a: { x: number; z: number; width: number; depth: number; rotationY: number },
  b: { x: number; z: number; width: number; depth: number; rotationY: number },
  margin = 0.04,
): boolean {
  const oa = makeOBB(a.x, a.z, a.width, a.depth, a.rotationY, margin * 0.5);
  const ob = makeOBB(b.x, b.z, b.width, b.depth, b.rotationY, margin * 0.5);

  const dx = ob.cx - oa.cx;
  const dz = ob.cz - oa.cz;

  const axes: Array<[number, number]> = [
    [oa.ux, oa.uz],
    [oa.vx, oa.vz],
    [ob.ux, ob.uz],
    [ob.vx, ob.vz],
  ];

  for (const [ax, az] of axes) {
    const dist = Math.abs(dx * ax + dz * az);
    const ra = oa.hx * Math.abs(oa.ux * ax + oa.uz * az) + oa.hz * Math.abs(oa.vx * ax + oa.vz * az);
    const rb = ob.hx * Math.abs(ob.ux * ax + ob.uz * az) + ob.hz * Math.abs(ob.vx * ax + ob.vz * az);
    if (dist >= ra + rb) {
      return false;
    }
  }
  return true;
}

export function computeFixtureAABB(
  fixture: { x: number; z: number; width: number; depth: number; rotationY: number },
  pad = 0,
): { minX: number; maxX: number; minZ: number; maxZ: number } {
  const obb = makeOBB(fixture.x, fixture.z, fixture.width, fixture.depth, fixture.rotationY, pad);
  const { halfSpanX, halfSpanZ } = getOBBProjectedExtents(obb);
  return {
    minX: fixture.x - halfSpanX,
    maxX: fixture.x + halfSpanX,
    minZ: fixture.z - halfSpanZ,
    maxZ: fixture.z + halfSpanZ,
  };
}

export function clampPositionInsideHall(
  x: number,
  z: number,
  width: number,
  depth: number,
  rotationY: number,
  hallTier: number,
): { x: number; z: number } {
  const bounds = getHallBounds(hallTier);
  const obb = makeOBB(x, z, width, depth, rotationY, 0.14);
  const { halfSpanX, halfSpanZ } = getOBBProjectedExtents(obb);
  const minAllowedX = bounds.minX + halfSpanX;
  const maxAllowedX = bounds.maxX - halfSpanX;
  const minAllowedZ = bounds.minZ + halfSpanZ;
  const maxAllowedZ = bounds.maxZ - halfSpanZ;
  return {
    x: Math.max(minAllowedX, Math.min(maxAllowedX, x)),
    z: Math.max(minAllowedZ, Math.min(maxAllowedZ, z)),
  };
}

export interface PlacementValidationResult {
  valid: boolean;
  reason: string | null;
}

export function validateFurniturePlacement(
  candidate: {
    id?: string;
    catalogId: string;
    x: number;
    z: number;
    rotationY: number;
    floor?: number;
  },
  existingFixtures: UnifiedFixtureFootprint[],
  hallTier: number,
  upperFloorTier = 1,
): PlacementValidationResult {
  const targetFloor = candidate.floor ?? 1;
  const dim = getFixtureDimensions(candidate.catalogId);
  const bounds = getHallBounds(hallTier);
  const aabb = computeFixtureAABB(
    { x: candidate.x, z: candidate.z, width: dim.width, depth: dim.depth, rotationY: candidate.rotationY },
    0.12,
  );

  const lWing = computeCheckoutLWingFootprint({
    id: candidate.id ?? 'candidate',
    catalogId: candidate.catalogId,
    x: candidate.x,
    z: candidate.z,
    rotationY: candidate.rotationY,
    floor: targetFloor,
  });

  // Check interior walls
  if (
    aabb.minX < bounds.minX ||
    aabb.maxX > bounds.maxX ||
    aabb.minZ < bounds.minZ ||
    aabb.maxZ > bounds.maxZ
  ) {
    return { valid: false, reason: 'Too close to wall or outside store interior' };
  }
  if (lWing) {
    const lAabb = computeFixtureAABB(lWing, 0.12);
    if (
      lAabb.minX < bounds.minX ||
      lAabb.maxX > bounds.maxX ||
      lAabb.minZ < bounds.minZ ||
      lAabb.maxZ > bounds.maxZ
    ) {
      return { valid: false, reason: 'Checkout L-wing too close to wall or outside store interior' };
    }
  }

  if (targetFloor === 1) {
    // Keep front glass door entry clear for swinging doors & customer flow
    const doorZone = { x: 0, z: 3.15, width: 2.3, depth: 1.7, rotationY: 0 };
    if (
      doOBBsOverlap(
        { x: candidate.x, z: candidate.z, width: dim.width, depth: dim.depth, rotationY: candidate.rotationY },
        doorZone,
        0.04,
      ) ||
      (lWing && doOBBsOverlap(lWing, doorZone, 0.04))
    ) {
      return { valid: false, reason: 'Keep front entrance doorway clear' };
    }

    // Keep basket stack near entrance clear
    const basketZone = { x: -3.2, z: 3.3, width: 0.72, depth: 0.56, rotationY: 0 };
    if (
      doOBBsOverlap(
        { x: candidate.x, z: candidate.z, width: dim.width, depth: dim.depth, rotationY: candidate.rotationY },
        basketZone,
        0.04,
      ) ||
      (lWing && doOBBsOverlap(lWing, basketZone, 0.04))
    ) {
      return { valid: false, reason: 'Overlaps shopping basket rack' };
    }

    // Keep entrance promo signboard clear
    const promoBoardZone = { x: 1.95, z: 3.35, width: 0.72, depth: 0.62, rotationY: 0 };
    if (
      doOBBsOverlap(
        { x: candidate.x, z: candidate.z, width: dim.width, depth: dim.depth, rotationY: candidate.rotationY },
        promoBoardZone,
        0.04,
      ) ||
      (lWing && doOBBsOverlap(lWing, promoBoardZone, 0.04))
    ) {
      return { valid: false, reason: 'Overlaps store promo signboard' };
    }

    // Keep basement downward stair doorway threshold clear
    const basementPortalZone = { x: -1.9, z: bounds.minZ + 0.55, width: 2.0, depth: 1.0, rotationY: 0 };
    if (
      doOBBsOverlap(
        { x: candidate.x, z: candidate.z, width: dim.width, depth: dim.depth, rotationY: candidate.rotationY },
        basementPortalZone,
        0.04,
      ) ||
      (lWing && doOBBsOverlap(lWing, basementPortalZone, 0.04))
    ) {
      return { valid: false, reason: 'Keep Basement staircase doorway clear' };
    }
  }

  // Keep interior upward stairwell clear on unlocked multi-floor stores
  if ((upperFloorTier >= 2 && targetFloor <= 2) || targetFloor === 2) {
    const stair1 = getUpperStairwellBounds(hallTier, 1);
    const stairZone1 = {
      x: stair1.centerX,
      z: (stair1.topZ + stair1.bottomZ) * 0.5,
      width: stair1.width + 0.25,
      depth: stair1.bottomZ - stair1.topZ + 0.8,
      rotationY: 0,
    };
    if (
      doOBBsOverlap(
        { x: candidate.x, z: candidate.z, width: dim.width, depth: dim.depth, rotationY: candidate.rotationY },
        stairZone1,
        0.04,
      ) ||
      (lWing && doOBBsOverlap(lWing, stairZone1, 0.04))
    ) {
      return { valid: false, reason: 'Keep upper-floor staircase clear' };
    }
  }
  if ((upperFloorTier >= 3 && targetFloor >= 2) || targetFloor === 3) {
    const stair2 = getUpperStairwellBounds(hallTier, 2);
    const stairZone2 = {
      x: stair2.centerX,
      z: (stair2.topZ + stair2.bottomZ) * 0.5,
      width: stair2.width + 0.25,
      depth: stair2.bottomZ - stair2.topZ + 0.8,
      rotationY: 0,
    };
    if (
      doOBBsOverlap(
        { x: candidate.x, z: candidate.z, width: dim.width, depth: dim.depth, rotationY: candidate.rotationY },
        stairZone2,
        0.04,
      ) ||
      (lWing && doOBBsOverlap(lWing, stairZone2, 0.04))
    ) {
      return { valid: false, reason: 'Keep Floor 3 staircase clear' };
    }
  }

  for (const other of existingFixtures) {
    if (candidate.id && other.id === candidate.id) continue;
    if ((other.floor ?? 1) !== targetFloor) continue;
    const otherLWing = other.kind === 'checkout' ? computeCheckoutLWingFootprint(other) : null;
    const overlapsMain =
      doOBBsOverlap(
        { x: candidate.x, z: candidate.z, width: dim.width, depth: dim.depth, rotationY: candidate.rotationY },
        { x: other.x, z: other.z, width: other.width, depth: other.depth, rotationY: other.rotationY },
        0.06,
      ) ||
      (otherLWing
        ? doOBBsOverlap(
            { x: candidate.x, z: candidate.z, width: dim.width, depth: dim.depth, rotationY: candidate.rotationY },
            otherLWing,
            0.06,
          )
        : false);
    const overlapsCandidateWing = lWing
      ? doOBBsOverlap(
          lWing,
          { x: other.x, z: other.z, width: other.width, depth: other.depth, rotationY: other.rotationY },
          0.06,
        ) || (otherLWing ? doOBBsOverlap(lWing, otherLWing, 0.06) : false)
      : false;
    if (overlapsMain || overlapsCandidateWing) {
      const otherDef = getFurnitureById(other.catalogId);
      return {
        valid: false,
        reason: `Overlaps ${otherDef?.name ?? 'existing fixture'}`,
      };
    }
  }

  return { valid: true, reason: null };
}

/**
 * Computes world standing coordinates in front (+Z local) of a shelf, fridge, or table.
 */
export function computeDisplayFrontSpot(
  fixture: { x: number; z: number; rotationY: number; catalogId?: string },
  extraOffset = 0.86,
): { x: number; z: number; faceYaw: number } {
  const dim = fixture.catalogId ? getFixtureDimensions(fixture.catalogId) : { width: 1.94, depth: 0.74 };
  const dist = dim.depth * 0.5 + extraOffset;
  const fx = Math.sin(fixture.rotationY);
  const fz = Math.cos(fixture.rotationY);
  return {
    x: fixture.x + fx * dist,
    z: fixture.z + fz * dist,
    faceYaw: normalizeAngle(fixture.rotationY + Math.PI),
  };
}

/**
 * Computes customer queue position on the customer side (+Z local) of a checkout lane.
 * queueIndex = 0 stands 1.4 units in front of the customer-facing side facing the cashier,
 * with subsequent slots spaced 1.2 units behind it.
 */
export function computeCheckoutQueueSpot(
  checkout: { x: number; z: number; rotationY: number },
  queueIndex: number,
): { x: number; z: number; faceYaw: number } {
  // Local +Z is customer side (conveyor front); customer stands in front facing -Z local (towards cashier)
  const localZ = 1.4 + Math.max(0, queueIndex) * 1.2;
  const localX = 0.25;
  const c = Math.cos(checkout.rotationY);
  const s = Math.sin(checkout.rotationY);
  const wx = checkout.x + localX * c + localZ * s;
  const wz = checkout.z - localX * s + localZ * c;
  return {
    x: wx,
    z: wz,
    faceYaw: normalizeAngle(checkout.rotationY + Math.PI),
  };
}

/**
 * Returns an additional NPC-only nav blocker covering behind the cash register (-Z local)
 * so customers never walk inside or behind the checkout counter.
 */
export function computeCheckoutNpcRearBlocker(
  checkout: { id: string; catalogId?: string; x: number; z: number; rotationY: number },
): UnifiedFixtureFootprint {
  const dim = checkout.catalogId
    ? getFixtureDimensions(checkout.catalogId)
    : { width: 2.35, depth: 0.86 };
  const localZ = -(dim.depth * 0.5 + 0.36);
  const c = Math.cos(checkout.rotationY);
  const s = Math.sin(checkout.rotationY);
  return {
    id: `${checkout.id}-npc-rear`,
    catalogId: checkout.catalogId ?? 'furn_checkout_classic',
    kind: 'checkout',
    x: checkout.x + localZ * s,
    z: checkout.z + localZ * c,
    rotationY: checkout.rotationY,
    width: dim.width + 0.28,
    depth: 1.05,
    floor: 1,
  };
}

/**
 * Returns the perpendicular L-shaped return wing footprint for classic/express checkout counters
 * so both placement validation and static/NPC colliders make the full L-shape solid.
 */
export function computeCheckoutLWingFootprint(checkout: {
  id: string;
  catalogId?: string;
  x: number;
  z: number;
  rotationY: number;
  floor?: number;
}): UnifiedFixtureFootprint | null {
  const def = checkout.catalogId ? getFurnitureById(checkout.catalogId) : undefined;
  if (def && def.kind !== 'checkout') return null;
  const isSelf = def?.variant === 'self_checkout' || checkout.catalogId?.includes('self');
  if (isSelf) return null;

  const isExpress = def?.variant === 'express' || checkout.catalogId?.includes('express');
  const counterW = isExpress ? 1.56 : 2.35;
  const counterD = isExpress ? 0.8 : 0.86;
  const lWingW = 0.66;
  const lWingD = 0.96;

  const localX = -counterW * 0.5 + lWingW * 0.5;
  const localZ = -counterD * 0.5 - lWingD * 0.5 + 0.02;
  const c = Math.cos(checkout.rotationY);
  const s = Math.sin(checkout.rotationY);

  return {
    id: `${checkout.id}-lwing`,
    catalogId: checkout.catalogId ?? 'furn_checkout_classic',
    kind: 'checkout',
    x: checkout.x + localX * c + localZ * s,
    z: checkout.z - localX * s + localZ * c,
    rotationY: checkout.rotationY,
    width: lWingW,
    depth: lWingD,
    floor: checkout.floor ?? 1,
  };
}

// ============================================================================
// Layout Undo / Redo Snapshot Stack
// ============================================================================

export interface LayoutSnapshot {
  shelves: ShelfState[];
  furniture: PlacedFurnitureItem[];
  furnitureInventory: string[];
}

export interface LayoutHistory {
  past: LayoutSnapshot[];
  future: LayoutSnapshot[];
}

export const MAX_LAYOUT_HISTORY = 30;

export function captureLayoutSnapshot(state: ShopSaveState): LayoutSnapshot {
  return {
    shelves: structuredClone(state.shelves),
    furniture: structuredClone(state.furniture),
    furnitureInventory: [...state.furnitureInventory],
  };
}

export function createLayoutHistory(): LayoutHistory {
  return { past: [], future: [] };
}

export function pushLayoutHistory(history: LayoutHistory, current: LayoutSnapshot): LayoutHistory {
  const nextPast = [...history.past, structuredClone(current)];
  if (nextPast.length > MAX_LAYOUT_HISTORY) {
    nextPast.shift();
  }
  return {
    past: nextPast,
    future: [],
  };
}

export function undoLayoutHistory(
  history: LayoutHistory,
  current: LayoutSnapshot,
): { history: LayoutHistory; snapshot: LayoutSnapshot } | null {
  if (history.past.length === 0) return null;
  const nextPast = [...history.past];
  const prev = nextPast.pop()!;
  return {
    snapshot: structuredClone(prev),
    history: {
      past: nextPast,
      future: [...history.future, structuredClone(current)],
    },
  };
}

export function redoLayoutHistory(
  history: LayoutHistory,
  current: LayoutSnapshot,
): { history: LayoutHistory; snapshot: LayoutSnapshot } | null {
  if (history.future.length === 0) return null;
  const nextFuture = [...history.future];
  const restored = nextFuture.pop()!;
  return {
    snapshot: structuredClone(restored),
    history: {
      past: [...history.past, structuredClone(current)],
      future: nextFuture,
    },
  };
}

export function applyLayoutSnapshotToState(state: ShopSaveState, snap: LayoutSnapshot): ShopSaveState {
  return {
    ...state,
    shelves: structuredClone(snap.shelves),
    furniture: structuredClone(snap.furniture),
    furnitureInventory: [...snap.furnitureInventory],
  };
}

// ============================================================================
// Pure Furniture Purchase, Packing & Saved Layouts Reducers
// ============================================================================

export function purchaseFurnitureToInventory(
  state: ShopSaveState,
  catalogId: string,
): { ok: true; state: ShopSaveState } | { ok: false; error: string } {
  const def = getFurnitureById(catalogId);
  if (!def) return { ok: false, error: 'Unknown furniture item.' };
  if (def.unlockLevel > state.level) {
    return { ok: false, error: `${def.name} unlocks at Shop Level ${def.unlockLevel}.` };
  }
  if (state.moneyPaise < def.costPaise) {
    return { ok: false, error: `Insufficient funds for ${def.name}.` };
  }
  return {
    ok: true,
    state: {
      ...state,
      moneyPaise: state.moneyPaise - def.costPaise,
      furnitureInventory: [...state.furnitureInventory, def.id],
    },
  };
}

export function placeNewFurnitureFromInventory(
  state: ShopSaveState,
  catalogId: string,
  x: number,
  z: number,
  rotationY: number,
  newId: string,
  floor = 1,
): { ok: true; state: ShopSaveState; placedId: string } | { ok: false; error: string } {
  const def = getFurnitureById(catalogId);
  if (!def) return { ok: false, error: 'Unknown furniture item.' };
  const invIdx = state.furnitureInventory.indexOf(catalogId);
  if (invIdx < 0) return { ok: false, error: 'Item not in furniture storage.' };

  const targetFloor = floor >= 2 ? Math.min(state.upperFloorTier ?? 1, floor) : 1;
  const existing = collectAllFixtures(state.shelves, state.furniture);
  const check = validateFurniturePlacement(
    { catalogId, x, z, rotationY, floor: targetFloor },
    existing,
    state.hallTier,
    state.upperFloorTier ?? 1,
  );
  if (!check.valid) return { ok: false, error: check.reason ?? 'Invalid placement.' };

  const nextInv = [...state.furnitureInventory];
  nextInv.splice(invIdx, 1);

  if (def.kind === 'shelf' || def.kind === 'refrigerator' || def.kind === 'table') {
    const newShelf: ShelfState = {
      id: newId,
      catalogId: def.id,
      fixtureKind: def.kind,
      x,
      z,
      rotationY,
      floor: targetFloor,
      productId: null,
      quantity: 0,
      capacity: def.capacity,
      styleId: state.customization.shelfStyleId,
    };
    return {
      ok: true,
      placedId: newId,
      state: {
        ...state,
        shelves: [...state.shelves, newShelf],
        furnitureInventory: nextInv,
      },
    };
  }

  const placed: PlacedFurnitureItem = {
    id: newId,
    catalogId: def.id,
    kind: def.kind,
    x,
    z,
    rotationY,
    floor: targetFloor,
  };
  return {
    ok: true,
    placedId: newId,
    state: {
      ...state,
      furniture: [...state.furniture, placed],
      furnitureInventory: nextInv,
    },
  };
}

export function moveExistingFixture(
  state: ShopSaveState,
  fixtureId: string,
  x: number,
  z: number,
  rotationY: number,
  floor?: number,
): { ok: true; state: ShopSaveState } | { ok: false; error: string } {
  const shelf = state.shelves.find((s) => s.id === fixtureId);
  const furn = state.furniture.find((f) => f.id === fixtureId);
  if (!shelf && !furn) return { ok: false, error: 'Fixture not found.' };

  const targetFloor = floor ?? (shelf ? shelf.floor ?? 1 : furn!.floor ?? 1);
  const catalogId = shelf ? getShelfCatalogId(shelf) : furn!.catalogId;
  const existing = collectAllFixtures(state.shelves, state.furniture);
  const check = validateFurniturePlacement(
    { id: fixtureId, catalogId, x, z, rotationY, floor: targetFloor },
    existing,
    state.hallTier,
    state.upperFloorTier ?? 1,
  );
  if (!check.valid) return { ok: false, error: check.reason ?? 'Blocked placement.' };

  if (shelf) {
    return {
      ok: true,
      state: {
        ...state,
        shelves: state.shelves.map((s) => (s.id === fixtureId ? { ...s, x, z, rotationY, floor: targetFloor } : s)),
      },
    };
  }
  return {
    ok: true,
    state: {
      ...state,
      furniture: state.furniture.map((f) => (f.id === fixtureId ? { ...f, x, z, rotationY, floor: targetFloor } : f)),
    },
  };
}

export function packFixtureToInventory(
  state: ShopSaveState,
  fixtureId: string,
): { ok: true; state: ShopSaveState } | { ok: false; error: string } {
  const shelf = state.shelves.find((s) => s.id === fixtureId);
  if (shelf) {
    if (shelf.quantity > 0) {
      return { ok: false, error: 'Empty or sell products on this display before packing it away.' };
    }
    if (state.shelves.length <= 1) {
      return { ok: false, error: 'Keep at least 1 display shelf in your store.' };
    }
    const cid = getShelfCatalogId(shelf);
    return {
      ok: true,
      state: {
        ...state,
        shelves: state.shelves.filter((s) => s.id !== fixtureId),
        furnitureInventory: [...state.furnitureInventory, cid],
      },
    };
  }

  const furn = state.furniture.find((f) => f.id === fixtureId);
  if (!furn) return { ok: false, error: 'Fixture not found.' };

  if (furn.kind === 'checkout') {
    const count = state.furniture.filter((f) => f.kind === 'checkout').length;
    if (count <= 1) return { ok: false, error: 'Keep at least 1 checkout counter in your store.' };
  }
  if (furn.kind === 'computer') {
    const count = state.furniture.filter((f) => f.kind === 'computer').length;
    if (count <= 1) return { ok: false, error: 'Keep at least 1 management computer in your store.' };
  }

  return {
    ok: true,
    state: {
      ...state,
      furniture: state.furniture.filter((f) => f.id !== fixtureId),
      furnitureInventory: [...state.furnitureInventory, furn.catalogId],
    },
  };
}

export function saveCurrentShopLayout(
  state: ShopSaveState,
  name: string,
  layoutId: string,
  nowMs = Date.now(),
): ShopSaveState {
  const cleanName = name.trim().slice(0, 28) || `Layout ${state.savedLayouts.length + 1}`;
  const entry: SavedShopLayout = {
    id: layoutId,
    name: cleanName,
    savedAtMs: nowMs,
    shelves: state.shelves.map((s) => ({
      id: s.id,
      catalogId: getShelfCatalogId(s),
      x: s.x,
      z: s.z,
      rotationY: s.rotationY,
    })),
    furniture: structuredClone(state.furniture),
  };
  const next = [...state.savedLayouts.filter((l) => l.id !== layoutId), entry].slice(-6);
  return { ...state, savedLayouts: next };
}

export function restoreSavedShopLayout(
  state: ShopSaveState,
  layoutId: string,
): { ok: true; state: ShopSaveState } | { ok: false; error: string } {
  const layout = state.savedLayouts.find((l) => l.id === layoutId);
  if (!layout) return { ok: false, error: 'Saved layout not found.' };

  // Apply saved coordinates/rotations cleanly to matching existing fixtures inside current hall tier
  const bounds = getHallBounds(state.hallTier);
  const nextShelves = state.shelves.map((s) => {
    const match = layout.shelves.find((ls) => ls.id === s.id);
    if (!match) return s;
    const dim = getFixtureDimensions(getShelfCatalogId(s));
    const clamped = clampPositionInsideHall(match.x, match.z, dim.width, dim.depth, match.rotationY, bounds.tier);
    return { ...s, x: clamped.x, z: clamped.z, rotationY: match.rotationY };
  });

  const nextFurniture = state.furniture.map((f) => {
    const match = layout.furniture.find((lf) => lf.id === f.id);
    if (!match) return f;
    const dim = getFixtureDimensions(f.catalogId);
    const clamped = clampPositionInsideHall(match.x, match.z, dim.width, dim.depth, match.rotationY, bounds.tier);
    return { ...f, x: clamped.x, z: clamped.z, rotationY: match.rotationY };
  });

  return {
    ok: true,
    state: {
      ...state,
      shelves: nextShelves,
      furniture: nextFurniture,
    },
  };
}
