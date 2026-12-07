import { getFloorBaseY, getWalkSurfaceY, FLOOR_BASEMENT_Y } from '../game/placement';
import type { BoxState } from '../game/types';

export const FIXED_PHYSICS_DT = 1 / 60;
export const BOX_WIDTH = 0.44;
export const BOX_HEIGHT = 0.32;
export const BOX_DEPTH = 0.36;
export const BOX_COLLISION_RADIUS = 0.22;
export const MAX_BOX_STACK_HEIGHT = BOX_HEIGHT * 5;

export interface PhysicsRect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface BoxBodyState {
  boxId: string;
  y: number;
  vy: number;
  vx: number;
  vz: number;
  rotVelY: number;
  rotX: number;
  rotZ: number;
  rotVelX: number;
  rotVelZ: number;
}

export interface PlayerPhysicsInput {
  forward: number;
  right: number;
  sprint: boolean;
  holdingBox: boolean;
  yaw: number;
  overlayOpen: boolean;
  hallTier: number;
  storageTier: number;
  upperFloorTier: number;
  colliders: readonly PhysicsRect[];
  worldBounds?: { minX: number; maxX: number; minZ: number; maxZ: number };
}

export interface PlayerPhysicsState {
  x: number;
  y: number; // eye height
  z: number;
  vx: number;
  vz: number;
  vy: number;
  isGrounded: boolean;
  walkBobPhase: number;
  bobWeight: number;
  stepDistAccum: number;
}

const DEFAULT_WORLD_BOUNDS = {
  minX: -55.16,
  maxX: 55.16,
  minZ: -25.16,
  maxZ: 22.06,
};

/**
 * Resolves a 2D circle (x, z, radius) against an axis-aligned rectangle array using
 * minimum-penetration push-out so sliding along angled approaches or L-counters never snags.
 */
export function resolveCircleRectsPush(
  x: number,
  z: number,
  radius: number,
  rects: readonly PhysicsRect[],
  bounds = DEFAULT_WORLD_BOUNDS,
): { x: number; z: number; hitX: boolean; hitZ: boolean } {
  let px = Math.max(bounds.minX, Math.min(bounds.maxX, x));
  let pz = Math.max(bounds.minZ, Math.min(bounds.maxZ, z));
  let hitX = px !== x;
  let hitZ = pz !== z;

  for (let pass = 0; pass < 3; pass++) {
    let movedAny = false;
    for (let i = 0; i < rects.length; i++) {
      const r = rects[i];
      const closestX = px < r.minX ? r.minX : px > r.maxX ? r.maxX : px;
      const closestZ = pz < r.minZ ? r.minZ : pz > r.maxZ ? r.maxZ : pz;
      const dx = px - closestX;
      const dz = pz - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        movedAny = true;
        if (distSq > 1e-8) {
          const dist = Math.sqrt(distSq);
          const overlap = radius - dist;
          const nx = dx / dist;
          const nz = dz / dist;
          px += nx * overlap;
          pz += nz * overlap;
          if (Math.abs(nx) > 0.35) hitX = true;
          if (Math.abs(nz) > 0.35) hitZ = true;
        } else {
          // Center inside rect — push out via shallowest edge
          const penLeft = Math.abs(px - r.minX);
          const penRight = Math.abs(r.maxX - px);
          const penTop = Math.abs(pz - r.minZ);
          const penBot = Math.abs(r.maxZ - pz);
          const minPen = Math.min(penLeft, penRight, penTop, penBot);
          if (minPen === penLeft) {
            px = r.minX - radius;
            hitX = true;
          } else if (minPen === penRight) {
            px = r.maxX + radius;
            hitX = true;
          } else if (minPen === penTop) {
            pz = r.minZ - radius;
            hitZ = true;
          } else {
            pz = r.maxZ + radius;
            hitZ = true;
          }
        }
      }
    }
    if (!movedAny) break;
  }

  return { x: px, z: pz, hitX, hitZ };
}

/**
 * Computes the vertical offset above floor surface where a dropped box should rest,
 * supporting stable vertical box-on-box stacking when footprints overlap.
 */
export function computeBoxStackSupportY(
  targetBox: Pick<BoxState, 'id' | 'x' | 'z' | 'floor'>,
  allBoxes: readonly BoxState[],
  heldBoxId: string | null = null,
): number {
  const floorIdx = targetBox.floor ?? 1;
  let supportY = 0;

  for (let i = 0; i < allBoxes.length; i++) {
    const other = allBoxes[i];
    if (other.id === targetBox.id || other.id === heldBoxId || other.carriedByPlayerId) continue;
    if ((other.floor ?? 1) !== floorIdx) continue;

    // Conservative footprint overlap check (covers 90deg rotated boxes)
    const dx = Math.abs(targetBox.x - other.x);
    const dz = Math.abs(targetBox.z - other.z);
    if (dx < 0.32 && dz < 0.32) {
      const topY = Math.max(0, other.y) + BOX_HEIGHT;
      if (topY <= MAX_BOX_STACK_HEIGHT && topY > supportY) {
        supportY = topY;
      }
    }
  }
  return supportY;
}

export class PhysicsWorld {
  private accumulator = 0;
  private boxBodies = new Map<string, BoxBodyState>();

  public hasActiveBoxBodies(): boolean {
    return this.boxBodies.size > 0;
  }

  public getBoxBody(boxId: string): BoxBodyState | undefined {
    return this.boxBodies.get(boxId);
  }

  public clearBoxBody(boxId: string): void {
    this.boxBodies.delete(boxId);
  }

  public spawnThrownBox(
    box: BoxState,
    initialLocalY: number,
    vx: number,
    vy: number,
    vz: number,
    rotVelY: number,
  ): void {
    this.boxBodies.set(box.id, {
      boxId: box.id,
      y: initialLocalY,
      vy,
      vx,
      vz,
      rotVelY,
      rotX: (Math.random() - 0.5) * 0.28,
      rotZ: (Math.random() - 0.5) * 0.28,
      rotVelX: (Math.random() - 0.5) * 4.5,
      rotVelZ: (Math.random() - 0.5) * 4.5,
    });
  }

  /**
   * Re-checks any resting stacked boxes after a box is picked up or removed so unsupported
   * upper boxes fall gracefully onto the surface beneath them.
   */
  public wakeUnsupportedStackedBoxes(boxes: BoxState[], heldBoxId: string | null): void {
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (b.id === heldBoxId || b.carriedByPlayerId) continue;
      if (b.y > 0.02 && !this.boxBodies.has(b.id)) {
        const support = computeBoxStackSupportY(b, boxes, heldBoxId);
        if (b.y > support + 0.04) {
          const curY = b.y;
          b.y = 0;
          this.boxBodies.set(b.id, {
            boxId: b.id,
            y: curY,
            vy: -0.25,
            vx: 0,
            vz: 0,
            rotVelY: 0,
            rotX: 0,
            rotZ: 0,
            rotVelX: 0,
            rotVelZ: 0,
          });
        }
      }
    }
  }

  public stepAll(
    dt: number,
    playerState: PlayerPhysicsState,
    playerInput: PlayerPhysicsInput,
    boxes: BoxState[],
    heldBoxId: string | null,
    staticColliderFn: (x: number, z: number, radius: number, feetY: number) => boolean,
    onFootstep?: (outdoor: boolean) => void,
    onBoxBounce?: (box: BoxState) => void,
  ): { movedDist: number; isMoving: boolean } {
    const clampedDt = Math.min(0.15, Math.max(0.0001, dt));
    this.accumulator += clampedDt;

    let steps = 0;
    let movedDistTotal = 0;
    const maxStepsPerFrame = 8;

    while (this.accumulator >= FIXED_PHYSICS_DT && steps < maxStepsPerFrame) {
      this.accumulator -= FIXED_PHYSICS_DT;
      steps++;
      movedDistTotal += this.stepPlayerSubStep(
        FIXED_PHYSICS_DT,
        playerState,
        playerInput,
        onFootstep,
      );
      this.stepBoxesSubStep(
        FIXED_PHYSICS_DT,
        boxes,
        heldBoxId,
        staticColliderFn,
        onBoxBounce,
      );
    }

    // Clamp excess accumulator on extreme CPU stalls
    if (steps >= maxStepsPerFrame) {
      this.accumulator = Math.min(this.accumulator, FIXED_PHYSICS_DT);
    }

    const isMoving = Math.hypot(playerState.vx, playerState.vz) > 0.05 && !playerInput.overlayOpen;
    return { movedDist: movedDistTotal, isMoving };
  }

  private stepPlayerSubStep(
    dt: number,
    p: PlayerPhysicsState,
    input: PlayerPhysicsInput,
    onFootstep?: (outdoor: boolean) => void,
  ): number {
    let movedDist = 0;

    if (!input.overlayOpen) {
      const baseSpeed = input.sprint ? 5.15 : 3.48;
      const speed = input.holdingBox ? baseSpeed * 0.84 : baseSpeed;
      let targetVx = 0;
      let targetVz = 0;

      if (input.forward !== 0 || input.right !== 0) {
        const len = Math.hypot(input.forward, input.right);
        const nf = input.forward / len;
        const nr = input.right / len;
        const sinY = Math.sin(input.yaw);
        const cosY = Math.cos(input.yaw);
        targetVx = (-sinY * nf + cosY * nr) * speed;
        targetVz = (-cosY * nf - sinY * nr) * speed;
      }

      const accel = 1 - Math.exp(-20 * dt);
      p.vx += (targetVx - p.vx) * accel;
      p.vz += (targetVz - p.vz) * accel;
      if (Math.hypot(p.vx, p.vz) < 0.025 && targetVx === 0 && targetVz === 0) {
        p.vx = 0;
        p.vz = 0;
      }

      if (Math.hypot(p.vx, p.vz) > 0.01) {
        const prevX = p.x;
        const prevZ = p.z;
        const candX = p.x + p.vx * dt;
        const candZ = p.z + p.vz * dt;
        const resolved = resolveCircleRectsPush(
          candX,
          candZ,
          0.34,
          input.colliders,
          input.worldBounds ?? DEFAULT_WORLD_BOUNDS,
        );
        p.x = resolved.x;
        p.z = resolved.z;
        if (resolved.hitX) p.vx *= 0.25;
        if (resolved.hitZ) p.vz *= 0.25;

        movedDist = Math.hypot(p.x - prevX, p.z - prevZ);
        p.walkBobPhase += movedDist * 3.05;
        p.stepDistAccum += movedDist;
        if (p.stepDistAccum >= 1.45) {
          p.stepDistAccum = 0;
          onFootstep?.(p.z > 4.1);
        }
      }
    } else {
      p.vx = 0;
      p.vz = 0;
    }

    const walkY = getWalkSurfaceY(
      p.x,
      p.z,
      p.y - 1.7,
      input.hallTier,
      input.storageTier,
      input.upperFloorTier,
    );
    const targetEyeY = walkY + 1.7;

    if (!p.isGrounded) {
      p.vy -= 12.8 * dt;
      p.y += p.vy * dt;
      if (p.y <= targetEyeY) {
        p.y = targetEyeY;
        p.vy = 0;
        p.isGrounded = true;
      }
    } else {
      const climbLerp = 1 - Math.exp(-24 * dt);
      p.y += (targetEyeY - p.y) * climbLerp;
    }

    const isMoving = Math.hypot(p.vx, p.vz) > 0.05 && !input.overlayOpen;
    const bobLerp = 1 - Math.exp(-12 * dt);
    p.bobWeight += ((isMoving ? 1 : 0) - p.bobWeight) * bobLerp;

    return movedDist;
  }

  private stepBoxesSubStep(
    dt: number,
    boxes: BoxState[],
    heldBoxId: string | null,
    staticColliderFn: (x: number, z: number, radius: number, feetY: number) => boolean,
    onBoxBounce?: (box: BoxState) => void,
  ): void {
    if (this.boxBodies.size === 0) return;

    for (const [boxId, body] of this.boxBodies.entries()) {
      const box = boxes.find((b) => b.id === boxId);
      if (!box || boxId === heldBoxId || box.carriedByPlayerId) {
        this.boxBodies.delete(boxId);
        continue;
      }

      const boxFeetY = (box.floor ?? 1) <= 0 ? FLOOR_BASEMENT_Y : getFloorBaseY(box.floor ?? 1);
      const nextX = box.x + body.vx * dt;
      if (!staticColliderFn(nextX, box.z, BOX_COLLISION_RADIUS, boxFeetY)) {
        box.x = nextX;
      } else {
        body.vx = -body.vx * 0.35;
      }

      const nextZ = box.z + body.vz * dt;
      if (!staticColliderFn(box.x, nextZ, BOX_COLLISION_RADIUS, boxFeetY)) {
        box.z = nextZ;
      } else {
        body.vz = -body.vz * 0.35;
      }

      box.rotationY += body.rotVelY * dt;
      body.rotX += body.rotVelX * dt;
      body.rotZ += body.rotVelZ * dt;

      body.vy -= 14.5 * dt;
      body.y += body.vy * dt;

      const supportY = computeBoxStackSupportY(box, boxes, heldBoxId);
      if (body.y <= supportY) {
        body.y = supportY;
        const slideDamp = Math.exp(-10.5 * dt);
        body.vx *= slideDamp;
        body.vz *= slideDamp;
        body.rotVelY *= Math.exp(-14 * dt);
        body.rotVelX *= 0.45;
        body.rotVelZ *= 0.45;
        // Settle box flat upright onto floor or supporting box top
        const uprightDamp = 1 - Math.exp(-18 * dt);
        body.rotX += (0 - body.rotX) * uprightDamp;
        body.rotZ += (0 - body.rotZ) * uprightDamp;

        if (Math.abs(body.vy) > 1.35) {
          body.vy = -body.vy * 0.28;
          onBoxBounce?.(box);
        } else {
          body.vy = 0;
          if (
            Math.hypot(body.vx, body.vz) < 0.06 &&
            Math.abs(body.rotX) < 0.015 &&
            Math.abs(body.rotZ) < 0.015
          ) {
            box.y = supportY;
            this.boxBodies.delete(boxId);
          }
        }
      }
    }
  }
}
