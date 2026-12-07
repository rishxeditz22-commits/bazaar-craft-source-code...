import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialShopSaveState } from './catalog';
import { buildNavGrid, findGridPath } from './pathfinding';
import {
  collectAllFixtures,
  computeCheckoutQueueSpot,
  computeDisplayFrontSpot,
  computeFixtureAABB,
} from './placement';

test('NPC pathfinding routes cleanly around starter checkout counter from shelf-1 to queue spot', () => {
  const state = createInitialShopSaveState();
  const fixtures = collectAllFixtures(state.shelves, state.furniture);
  const colliders = fixtures.map((f) => computeFixtureAABB(f, 0.04));
  const grid = buildNavGrid(state.hallTier, colliders, 0.24, 0.4);

  const shelf1 = state.shelves[0];
  const checkout1 = state.furniture.find((f) => f.id === 'checkout-1')!;
  const start = computeDisplayFrontSpot(shelf1);
  const goal = computeCheckoutQueueSpot(checkout1, 0);

  const path = findGridPath(grid, start.x, start.z, goal.x, goal.z);
  assert.ok(path.length >= 1, 'Path should reach checkout queue spot unobstructed');
  const last = path[path.length - 1];
  assert.ok(Math.hypot(last.x - goal.x, last.z - goal.z) < 0.01);

  // Verify no intermediate waypoint lands inside the checkout AABB
  const checkoutFixture = fixtures.find((f) => f.id === 'checkout-1')!;
  const checkoutRect = computeFixtureAABB(checkoutFixture, 0.04);
  for (const wp of path) {
    const insideCheckout =
      wp.x > checkoutRect.minX &&
      wp.x < checkoutRect.maxX &&
      wp.z > checkoutRect.minZ &&
      wp.z < checkoutRect.maxZ;
    assert.equal(insideCheckout, false, `Waypoint (${wp.x}, ${wp.z}) must not intersect checkout`);
  }
});

test('NPC pathfinding routes cleanly through multi-aisle shelf layout without blocking', () => {
  const colliders = [
    { minX: -3.6, maxX: -1.4, minZ: -0.6, maxZ: 0.4 },
    { minX: -0.4, maxX: 1.8, minZ: -0.6, maxZ: 0.4 },
  ];
  const grid = buildNavGrid(1, colliders, 0.24, 0.4);
  const path = findGridPath(grid, -2.5, -1.6, 0.8, 1.6);
  assert.ok(path.length >= 2);
  const last = path[path.length - 1];
  assert.equal(last.x, 0.8);
  assert.equal(last.z, 1.6);
});
