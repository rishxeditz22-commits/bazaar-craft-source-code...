import assert from 'node:assert/strict';
import test from 'node:test';
import { createInitialShopSaveState } from './catalog';
import { purchaseHallExpansion } from './economy';
import {
  FLOOR_1_Y,
  FLOOR_2_Y,
  FLOOR_3_Y,
  FLOOR_BASEMENT_Y,
  INTERACT_MAX_REACH_M,
  applyLayoutSnapshotToState,
  captureLayoutSnapshot,
  collectAllFixtures,
  computeCheckoutLWingFootprint,
  computeCheckoutNpcRearBlocker,
  computeCheckoutQueueSpot,
  computeDisplayFrontSpot,
  computeFixtureAABB,
  createLayoutHistory,
  doOBBsOverlap,
  getHallBounds,
  getStorageRoomBounds,
  getUpperStairwellBounds,
  getWalkSurfaceY,
  moveExistingFixture,
  packFixtureToInventory,
  placeNewFurnitureFromInventory,
  purchaseFurnitureToInventory,
  pushLayoutHistory,
  redoLayoutHistory,
  restoreSavedShopLayout,
  saveCurrentShopLayout,
  snapPosition,
  stepRotation,
  undoLayoutHistory,
  validateFurniturePlacement,
} from './placement';

test('Enlarged starting Tier 1 and multi-tier hall expansions expand bounds accurately', () => {
  const t1 = getHallBounds(1);
  const t2 = getHallBounds(2);
  const t3 = getHallBounds(3);

  assert.equal(t1.width, 12);
  assert.equal(t1.depth, 10);
  assert.equal(t1.areaSqM, 120);

  assert.equal(t2.width, 15);
  assert.equal(t2.depth, 13);
  assert.ok(t2.areaSqM > t1.areaSqM);

  assert.equal(t3.width, 18);
  assert.equal(t3.depth, 16);
  assert.ok(t3.areaSqM > t2.areaSqM);

  let state = createInitialShopSaveState('Test Mart');
  state.moneyPaise = 200000;
  state.level = 2;
  const exp2 = purchaseHallExpansion(state);
  assert.equal(exp2.ok, true);
  if (exp2.ok) {
    assert.equal(exp2.state.hallTier, 2);
    const exp3 = purchaseHallExpansion({ ...exp2.state, level: 3 });
    assert.equal(exp3.ok, true);
    if (exp3.ok) {
      assert.equal(exp3.state.hallTier, 3);
    }
  }
});

test('Grid snapping and rotation step work smoothly in snapped and free modes', () => {
  const snapped = snapPosition(1.32, -2.74, true, 0.5);
  assert.deepEqual(snapped, { x: 1.5, z: -2.5 });

  const free = snapPosition(1.324, -2.746, false, 0.5);
  assert.deepEqual(free, { x: 1.32, z: -2.75 });

  const rot90 = stepRotation(0, 1, true);
  assert.ok(Math.abs(rot90 - Math.PI / 2) < 1e-6);

  const rot15 = stepRotation(0, 1, false);
  assert.ok(Math.abs(rot15 - Math.PI / 12) < 1e-6);
});

test('OBB collision detects rotated overlap, wall out-of-bounds, and doorway obstruction', () => {
  assert.equal(
    doOBBsOverlap(
      { x: 0, z: 0, width: 2, depth: 0.7, rotationY: 0 },
      { x: 1.2, z: 0.4, width: 2, depth: 0.7, rotationY: Math.PI / 2 },
    ),
    true,
  );
  assert.equal(
    doOBBsOverlap(
      { x: -2, z: 0, width: 1.9, depth: 0.7, rotationY: 0 },
      { x: 2, z: 0, width: 1.9, depth: 0.7, rotationY: 0 },
    ),
    false,
  );

  const state = createInitialShopSaveState('Test Mart');
  const existing = collectAllFixtures(state.shelves, state.furniture);

  // Outside Tier 1 wall (x = 5.8 with width 1.94 exceeds 6.0)
  const wallCheck = validateFurniturePlacement(
    { catalogId: 'furn_shelf_standard', x: 5.8, z: 0, rotationY: 0 },
    existing,
    1,
  );
  assert.equal(wallCheck.valid, false);

  // Blocking front doorway at (0, 3.2)
  const doorCheck = validateFurniturePlacement(
    { catalogId: 'furn_shelf_standard', x: 0, z: 3.2, rotationY: 0 },
    existing,
    1,
  );
  assert.equal(doorCheck.valid, false);

  // Clear center aisle spot
  const validCheck = validateFurniturePlacement(
    { catalogId: 'furn_fridge_single', x: 0.5, z: -2.5, rotationY: 0 },
    existing,
    1,
  );
  assert.equal(validCheck.valid, true);
});

test('Furniture purchase, placement, moving, packing, undo/redo, and saved layouts preserve exact state', () => {
  let state = createInitialShopSaveState('Layout Mart');
  state.moneyPaise = 200000;

  // Buy a refrigerator & a display table
  const buy1 = purchaseFurnitureToInventory(state, 'furn_fridge_single');
  assert.equal(buy1.ok, true);
  if (!buy1.ok) return;
  state = buy1.state;
  assert.deepEqual(state.furnitureInventory, ['furn_fridge_single']);

  let history = createLayoutHistory();
  history = pushLayoutHistory(history, captureLayoutSnapshot(state));

  // Place fridge cleanly in store
  const place1 = placeNewFurnitureFromInventory(state, 'furn_fridge_single', 1.2, -3.2, 0, 'fridge-1');
  assert.equal(place1.ok, true);
  if (!place1.ok) return;
  state = place1.state;
  assert.equal(state.furnitureInventory.length, 0);
  assert.equal(state.shelves.length, 2);

  // Move & rotate checkout counter cleanly
  history = pushLayoutHistory(history, captureLayoutSnapshot(state));
  const move1 = moveExistingFixture(state, 'checkout-1', 3.4, 0.2, Math.PI);
  assert.equal(move1.ok, true);
  if (!move1.ok) return;
  state = move1.state;
  const movedCheckout = state.furniture.find((f) => f.id === 'checkout-1')!;
  assert.equal(movedCheckout.x, 3.4);
  assert.equal(movedCheckout.rotationY, Math.PI);

  // Save layout preset
  state = saveCurrentShopLayout(state, 'Express Right', 'layout-1');
  assert.equal(state.savedLayouts.length, 1);

  // Undo checkout move -> restores (3.1, 1.5, Math.PI/2)
  const undone = undoLayoutHistory(history, captureLayoutSnapshot(state));
  assert.ok(undone);
  state = applyLayoutSnapshotToState(state, undone.snapshot);
  history = undone.history;
  assert.equal(state.furniture.find((f) => f.id === 'checkout-1')!.x, 3.1);

  // Redo checkout move -> restores (3.4, 0.2, Math.PI)
  const redone = redoLayoutHistory(history, captureLayoutSnapshot(state));
  assert.ok(redone);
  state = applyLayoutSnapshotToState(state, redone.snapshot);
  assert.equal(state.furniture.find((f) => f.id === 'checkout-1')!.x, 3.4);

  // Cannot pack last checkout or last computer
  const packCheckout = packFixtureToInventory(state, 'checkout-1');
  assert.equal(packCheckout.ok, false);
  const packPc = packFixtureToInventory(state, 'pc-1');
  assert.equal(packPc.ok, false);

  // Can pack empty fridge back to storage
  const packFridge = packFixtureToInventory(state, 'fridge-1');
  assert.equal(packFridge.ok, true);
  if (packFridge.ok) {
    assert.deepEqual(packFridge.state.furnitureInventory, ['furn_fridge_single']);
    assert.equal(packFridge.state.shelves.length, 1);
  }

  // Restore saved layout moves checkout back to saved spot
  const tempMoved = moveExistingFixture(state, 'checkout-1', 2.6, -1.2, 0);
  assert.equal(tempMoved.ok, true);
  if (tempMoved.ok) {
    const restored = restoreSavedShopLayout(tempMoved.state, 'layout-1');
    assert.equal(restored.ok, true);
    if (restored.ok) {
      assert.equal(restored.state.furniture.find((f) => f.id === 'checkout-1')!.x, 3.4);
    }
  }
});

test('Dynamic front stand spot and checkout queue spot respect rotation', () => {
  const front0 = computeDisplayFrontSpot({ x: 0, z: 0, rotationY: 0, catalogId: 'furn_shelf_standard' });
  assert.ok(front0.z > 0.8 && Math.abs(front0.x) < 0.01);

  const front90 = computeDisplayFrontSpot({ x: 0, z: 0, rotationY: Math.PI / 2, catalogId: 'furn_shelf_standard' });
  assert.ok(front90.x > 0.8 && Math.abs(front90.z) < 0.01);

  const q0 = computeCheckoutQueueSpot({ x: 3.1, z: 1.5, rotationY: -Math.PI / 2 }, 0);
  const q1 = computeCheckoutQueueSpot({ x: 3.1, z: 1.5, rotationY: -Math.PI / 2 }, 1);
  const q2 = computeCheckoutQueueSpot({ x: 3.1, z: 1.5, rotationY: -Math.PI / 2 }, 2);
  assert.ok(Math.hypot(q1.x - q0.x, q1.z - q0.z) >= 1.19);
  assert.ok(Math.hypot(q2.x - q1.x, q2.z - q1.z) >= 1.19);
  // Customer stands 1.4u in front of customer-facing side (-X) of counter facing +X toward cashier
  assert.ok(Math.abs(q0.x - (3.1 - 1.4)) < 1e-5);
  assert.ok(Math.abs(q0.faceYaw - Math.PI / 2) < 1e-5);

  // Verify queueSlot[0..2] are strictly outside both the counter AABB and rear cashier blocker
  const coFootprint = {
    id: 'checkout-1',
    catalogId: 'furn_checkout_classic',
    kind: 'checkout' as const,
    x: 3.1,
    z: 1.5,
    rotationY: -Math.PI / 2,
    width: 2.35,
    depth: 0.86,
  };
  const coRect = computeFixtureAABB(coFootprint, 0.2);
  const rearRect = computeFixtureAABB(computeCheckoutNpcRearBlocker(coFootprint), 0.2);
  for (const slot of [q0, q1, q2]) {
    const insideCounter =
      slot.x > coRect.minX && slot.x < coRect.maxX && slot.z > coRect.minZ && slot.z < coRect.maxZ;
    const insideRear =
      slot.x > rearRect.minX && slot.x < rearRect.maxX && slot.z > rearRect.minZ && slot.z < rearRect.maxZ;
    assert.equal(insideCounter, false, 'Queue slot must stay clear of counter');
    assert.equal(insideRear, false, 'Queue slot must stay clear of cashier rear zone');
  }
});

test('Underground Basement Storage bounds align with downward stairs and expand across tiers', () => {
  const hall1 = getHallBounds(1);
  const s1 = getStorageRoomBounds(1, 1);
  const s2 = getStorageRoomBounds(1, 2);
  const s3 = getStorageRoomBounds(5, 3);

  assert.equal(s1.stairTopZ, hall1.minZ);
  assert.ok(s1.maxZ < s1.stairTopZ);
  assert.equal(s1.doorCenterX, -1.9);
  assert.ok(s2.areaSqM > s1.areaSqM);
  assert.ok(s3.areaSqM > s2.areaSqM);
  assert.equal(s3.stairTopZ, getHallBounds(5).minZ);

  // Walking down rear stairs smoothly interpolates from FLOOR_1_Y (0.06) to FLOOR_BASEMENT_Y (-3.14)
  const midZ = (s1.stairTopZ + s1.stairBottomZ) * 0.5;
  const midY = getWalkSurfaceY(-1.9, midZ, FLOOR_1_Y, 1, 1, 1);
  assert.ok(Math.abs(midY - (FLOOR_1_Y + FLOOR_BASEMENT_Y) * 0.5) < 1e-5);
  const bottomY = getWalkSurfaceY(-1.9, s1.minZ + 1.0, FLOOR_BASEMENT_Y, 1, 1, 1);
  assert.equal(bottomY, FLOOR_BASEMENT_Y);
});

test('Buyable Upper Floors support stairwell climb and floor-scoped fixture placement', () => {
  const st1 = getUpperStairwellBounds(1, 1);
  const st2 = getUpperStairwellBounds(1, 2);
  const midZ = (st1.topZ + st1.bottomZ) * 0.5;

  // Climb Floor 1 -> Floor 2
  const f12 = getWalkSurfaceY(st1.centerX, midZ, FLOOR_1_Y, 1, 1, 2);
  assert.ok(Math.abs(f12 - (FLOOR_1_Y + FLOOR_2_Y) * 0.5) < 1e-5);
  assert.equal(getWalkSurfaceY(0, 0, FLOOR_2_Y, 1, 1, 2), FLOOR_2_Y);

  // Climb Floor 2 -> Floor 3
  const f23 = getWalkSurfaceY(st2.centerX, midZ, FLOOR_2_Y, 1, 1, 3);
  assert.ok(Math.abs(f23 - (FLOOR_2_Y + FLOOR_3_Y) * 0.5) < 1e-5);
  assert.equal(getWalkSurfaceY(0, 0, FLOOR_3_Y, 1, 1, 3), FLOOR_3_Y);

  // Floor 2 shelf can be placed at same (x, z) as Floor 1 shelf without overlap
  const state = { ...createInitialShopSaveState('Multi Mart'), upperFloorTier: 2 };
  const existing = collectAllFixtures(state.shelves, state.furniture);
  const onF1 = validateFurniturePlacement(
    { catalogId: 'furn_shelf_standard', x: -2.8, z: 0.2, rotationY: 0, floor: 1 },
    existing,
    1,
    2,
  );
  assert.equal(onF1.valid, false);
  const onF2 = validateFurniturePlacement(
    { catalogId: 'furn_shelf_standard', x: -2.8, z: 0.2, rotationY: 0, floor: 2 },
    existing,
    1,
    2,
  );
  assert.equal(onF2.valid, true);
});

test('Interaction reach stays close-up and Checkout L-wing footprint blocks collisions across all rotations', () => {
  assert.equal(INTERACT_MAX_REACH_M, 2.6);

  // Self-checkout has no L-wing
  assert.equal(
    computeCheckoutLWingFootprint({
      id: 'co-self',
      catalogId: 'furn_checkout_self',
      x: 0,
      z: 0,
      rotationY: 0,
    }),
    null,
  );

  // Classic checkout L-wing local (-0.845, -0.89) transforms accurately across cardinal rotations
  const w0 = computeCheckoutLWingFootprint({ id: 'co', catalogId: 'furn_checkout_classic', x: 0, z: 0, rotationY: 0 })!;
  assert.ok(Math.abs(w0.x - -0.845) < 1e-5 && Math.abs(w0.z - -0.89) < 1e-5);

  const w90 = computeCheckoutLWingFootprint({ id: 'co', catalogId: 'furn_checkout_classic', x: 0, z: 0, rotationY: Math.PI / 2 })!;
  assert.ok(Math.abs(w90.x - -0.89) < 1e-5 && Math.abs(w90.z - 0.845) < 1e-5);

  const w180 = computeCheckoutLWingFootprint({ id: 'co', catalogId: 'furn_checkout_classic', x: 0, z: 0, rotationY: Math.PI })!;
  assert.ok(Math.abs(w180.x - 0.845) < 1e-5 && Math.abs(w180.z - 0.89) < 1e-5);

  const wNeg90 = computeCheckoutLWingFootprint({ id: 'co', catalogId: 'furn_checkout_classic', x: 0, z: 0, rotationY: -Math.PI / 2 })!;
  assert.ok(Math.abs(wNeg90.x - 0.89) < 1e-5 && Math.abs(wNeg90.z - -0.845) < 1e-5);

  // Starter checkout-1 at (3.1, 1.5, -Math.PI/2) puts L-wing around (3.99, 0.655);
  // placing a fixture inside the L-wing must be rejected!
  const state = createInitialShopSaveState('L-Wing Mart');
  const existing = collectAllFixtures(state.shelves, state.furniture);
  const overlapWing = validateFurniturePlacement(
    { catalogId: 'furn_decor_plant', x: 4.0, z: 0.65, rotationY: 0, floor: 1 },
    existing,
    1,
  );
  assert.equal(overlapWing.valid, false);
});
