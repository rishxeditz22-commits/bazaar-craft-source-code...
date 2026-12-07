import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOX_HEIGHT,
  FIXED_PHYSICS_DT,
  PhysicsWorld,
  computeBoxStackSupportY,
  resolveCircleRectsPush,
  type PlayerPhysicsInput,
  type PlayerPhysicsState,
} from '../engine/PhysicsWorld';
import { FLOOR_BASEMENT_Y } from '../game/placement';
import type { BoxState } from '../game/types';

function makeBox(id: string, x: number, z: number, y = 0, floor = 1): BoxState {
  return {
    id,
    productId: 'prod_milk',
    quantity: 8,
    maxQuantity: 8,
    x,
    y,
    z,
    rotationY: 0,
    floor,
    isOpen: false,
    carriedByPlayerId: null,
  };
}

test('resolveCircleRectsPush slides smoothly around L-counter corners without overlapping', () => {
  const rects = [
    { minX: 1.0, maxX: 2.0, minZ: 0.0, maxZ: 2.5 },
    { minX: 1.0, maxX: 2.8, minZ: 1.8, maxZ: 2.5 },
  ];
  const res = resolveCircleRectsPush(0.85, 1.2, 0.34, rects);
  assert.ok(res.x <= 1.0 - 0.34 + 1e-6, `Expected circle pushed left of counter (got x=${res.x})`);
  assert.equal(res.hitX, true);
  assert.equal(res.hitZ, false);
});

test('computeBoxStackSupportY stacks multiple boxes vertically when footprints overlap', () => {
  const b1 = makeBox('b1', 0, 0, 0);
  const b2 = makeBox('b2', 0.05, -0.04, 0);
  const supportForB2 = computeBoxStackSupportY(b2, [b1, b2]);
  assert.ok(Math.abs(supportForB2 - BOX_HEIGHT) < 1e-6);

  b2.y = BOX_HEIGHT;
  const b3 = makeBox('b3', -0.02, 0.03, 0);
  const supportForB3 = computeBoxStackSupportY(b3, [b1, b2, b3]);
  assert.ok(Math.abs(supportForB3 - BOX_HEIGHT * 2) < 1e-6);
});

test('PhysicsWorld 60Hz sub-steps throw, bounce, stack upright, and wake when base removed', () => {
  const world = new PhysicsWorld();
  const bBase = makeBox('base', 1.0, 1.0, 0);
  const bTop = makeBox('top', 1.02, 0.98, 0);
  const boxes = [bBase, bTop];

  world.spawnThrownBox(bTop, 1.1, 0, 0.5, 0, 1.2);
  let bounces = 0;
  const player: PlayerPhysicsState = {
    x: 0,
    y: 1.76,
    z: 2,
    vx: 0,
    vz: 0,
    vy: 0,
    isGrounded: true,
    walkBobPhase: 0,
    bobWeight: 0,
    stepDistAccum: 0,
  };
  const input: PlayerPhysicsInput = {
    forward: 0,
    right: 0,
    sprint: false,
    holdingBox: false,
    yaw: 0,
    overlayOpen: false,
    hallTier: 1,
    storageTier: 1,
    upperFloorTier: 1,
    colliders: [],
  };

  // Run ~2 seconds at variable render dt to prove 60Hz accumulator settles cleanly onto bBase
  for (let i = 0; i < 90; i++) {
    world.stepAll(FIXED_PHYSICS_DT * 1.5, player, input, boxes, null, () => false, undefined, () => {
      bounces++;
    });
  }

  assert.ok(bounces >= 1, 'Expected at least 1 bounce when falling from height');
  assert.equal(world.hasActiveBoxBodies(), false, 'Box should settle upright and deactivate body');
  assert.ok(Math.abs(bTop.y - BOX_HEIGHT) < 1e-4, `Expected top box settled at y=${BOX_HEIGHT}, got ${bTop.y}`);

  // Remove base box -> top box wakes and drops to floor y=0
  boxes.shift();
  world.wakeUnsupportedStackedBoxes(boxes, null);
  assert.equal(world.hasActiveBoxBodies(), true, 'Top box should wake when support is picked up');
  for (let i = 0; i < 90; i++) {
    world.stepAll(FIXED_PHYSICS_DT * 1.5, player, input, boxes, null, () => false);
  }
  assert.ok(Math.abs(bTop.y) < 1e-4, `Expected unsupported box to settle on floor y=0, got ${bTop.y}`);
});

test('PhysicsWorld transitions player eye height cleanly down underground basement staircase', () => {
  const world = new PhysicsWorld();
  const player: PlayerPhysicsState = {
    x: -1.9,
    y: 1.76,
    z: -6.0, // hallTier 1 minZ = -6.0 -> top of basement stair
    vx: 0,
    vz: 0,
    vy: 0,
    isGrounded: true,
    walkBobPhase: 0,
    bobWeight: 0,
    stepDistAccum: 0,
  };
  const input: PlayerPhysicsInput = {
    forward: 1, // facing yaw=0 moves toward -Z down the staircase
    right: 0,
    sprint: true,
    holdingBox: false,
    yaw: 0,
    overlayOpen: false,
    hallTier: 1,
    storageTier: 1,
    upperFloorTier: 1,
    colliders: [],
  };

  for (let i = 0; i < 70; i++) {
    world.stepAll(FIXED_PHYSICS_DT, player, input, [], null, () => false);
  }
  assert.ok(player.z < -10.2 && player.z > -14.0, `Expected player inside basement vault (z=${player.z})`);
  assert.ok(
    Math.abs((player.y - 1.7) - FLOOR_BASEMENT_Y) < 0.08,
    `Expected player feet at basement level ${FLOOR_BASEMENT_Y}, got ${player.y - 1.7}`,
  );
});
