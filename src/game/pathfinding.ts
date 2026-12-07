import { getHallBounds } from './placement';

export interface NavCollisionRect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface NavPoint {
  x: number;
  z: number;
}

export interface NavGrid {
  cellSize: number;
  cols: number;
  rows: number;
  originX: number;
  originZ: number;
  blocked: Uint8Array;
}

/**
 * Builds a compact 2D navigation grid covering the store interior + entrance sidewalk.
 * Grid cell resolution 0.4m keeps A* under ~0.15ms even on Tier 3 (18m x 16m).
 */
export function buildNavGrid(
  hallTier: number,
  colliders: NavCollisionRect[],
  agentRadius = 0.25,
  cellSize = 0.4,
): NavGrid {
  const bounds = getHallBounds(hallTier);
  const minX = bounds.minX - 0.8;
  const maxX = bounds.maxX + 0.8;
  const minZ = bounds.minZ - 0.4;
  const maxZ = 6.4; // Covers interior + doorway + entrance sidewalk

  const cols = Math.max(4, Math.ceil((maxX - minX) / cellSize));
  const rows = Math.max(4, Math.ceil((maxZ - minZ) / cellSize));
  const blocked = new Uint8Array(cols * rows);

  for (let r = 0; r < rows; r++) {
    const cz = minZ + (r + 0.5) * cellSize;
    for (let c = 0; c < cols; c++) {
      const cx = minX + (c + 0.5) * cellSize;

      // Exterior side regions outside hall bounds (except doorway corridor & sidewalk)
      if (cz <= 4.1) {
        if (cx < bounds.minX + agentRadius || cx > bounds.maxX - agentRadius || cz < bounds.minZ + agentRadius) {
          blocked[r * cols + c] = 1;
          continue;
        }
      }

      let hit = false;
      for (let i = 0; i < colliders.length; i++) {
        const rect = colliders[i];
        if (
          cx + agentRadius > rect.minX &&
          cx - agentRadius < rect.maxX &&
          cz + agentRadius > rect.minZ &&
          cz - agentRadius < rect.maxZ
        ) {
          hit = true;
          break;
        }
      }
      if (hit) blocked[r * cols + c] = 1;
    }
  }

  return {
    cellSize,
    cols,
    rows,
    originX: minX,
    originZ: minZ,
    blocked,
  };
}

function worldToCell(grid: NavGrid, x: number, z: number): { c: number; r: number } {
  const c = Math.max(0, Math.min(grid.cols - 1, Math.floor((x - grid.originX) / grid.cellSize)));
  const r = Math.max(0, Math.min(grid.rows - 1, Math.floor((z - grid.originZ) / grid.cellSize)));
  return { c, r };
}

function cellToWorld(grid: NavGrid, c: number, r: number): NavPoint {
  return {
    x: grid.originX + (c + 0.5) * grid.cellSize,
    z: grid.originZ + (r + 0.5) * grid.cellSize,
  };
}

function findNearestWalkableCell(
  grid: NavGrid,
  startC: number,
  startR: number,
  maxRadius = 8,
): { c: number; r: number } | null {
  if (grid.blocked[startR * grid.cols + startC] === 0) {
    return { c: startC, r: startR };
  }
  const visited = new Uint8Array(grid.cols * grid.rows);
  const queue: number[] = [startR * grid.cols + startC];
  visited[startR * grid.cols + startC] = 1;
  let head = 0;

  while (head < queue.length) {
    const idx = queue[head++];
    const cr = Math.floor(idx / grid.cols);
    const cc = idx % grid.cols;
    if (grid.blocked[idx] === 0) return { c: cc, r: cr };
    if (Math.abs(cc - startC) > maxRadius || Math.abs(cr - startR) > maxRadius) continue;

    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dc === 0 && dr === 0) continue;
        const nc = cc + dc;
        const nr = cr + dr;
        if (nc < 0 || nc >= grid.cols || nr < 0 || nr >= grid.rows) continue;
        const nIdx = nr * grid.cols + nc;
        if (visited[nIdx]) continue;
        visited[nIdx] = 1;
        queue.push(nIdx);
      }
    }
  }
  return null;
}

/**
 * Checks whether a straight segment between two world coordinates is clear on the nav grid.
 */
export function hasClearLineOfSight(grid: NavGrid, a: NavPoint, b: NavPoint): boolean {
  const dist = Math.hypot(b.x - a.x, b.z - a.z);
  const steps = Math.max(2, Math.ceil(dist / (grid.cellSize * 0.45)));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = a.x + (b.x - a.x) * t;
    const z = a.z + (b.z - a.z) * t;
    const { c, r } = worldToCell(grid, x, z);
    if (grid.blocked[r * grid.cols + c] === 1) {
      return false;
    }
  }
  return true;
}

/**
 * Computes a smoothed 2D A* path from (startX, startZ) to (goalX, goalZ) around store obstacles.
 */
export function findGridPath(
  grid: NavGrid,
  startX: number,
  startZ: number,
  goalX: number,
  goalZ: number,
): NavPoint[] {
  const rawStart = worldToCell(grid, startX, startZ);
  const rawGoal = worldToCell(grid, goalX, goalZ);

  const startCell = findNearestWalkableCell(grid, rawStart.c, rawStart.r);
  const goalCell = findNearestWalkableCell(grid, rawGoal.c, rawGoal.r);
  if (!startCell || !goalCell) {
    return [{ x: goalX, z: goalZ }];
  }

  // Fast-path straight line if unobstructed
  const startPt: NavPoint = { x: startX, z: startZ };
  const goalPt: NavPoint = { x: goalX, z: goalZ };
  if (
    grid.blocked[rawStart.r * grid.cols + rawStart.c] === 0 &&
    grid.blocked[rawGoal.r * grid.cols + rawGoal.c] === 0 &&
    hasClearLineOfSight(grid, startPt, goalPt)
  ) {
    return [goalPt];
  }

  const total = grid.cols * grid.rows;
  const gScore = new Float32Array(total).fill(Infinity);
  const fScore = new Float32Array(total).fill(Infinity);
  const cameFrom = new Int32Array(total).fill(-1);
  const closed = new Uint8Array(total);
  const openSet: number[] = [];

  const startIdx = startCell.r * grid.cols + startCell.c;
  const goalIdx = goalCell.r * grid.cols + goalCell.c;

  gScore[startIdx] = 0;
  fScore[startIdx] = Math.hypot(goalCell.c - startCell.c, goalCell.r - startCell.r);
  openSet.push(startIdx);

  const dirs: Array<[number, number, number]> = [
    [1, 0, 1],
    [-1, 0, 1],
    [0, 1, 1],
    [0, -1, 1],
    [1, 1, Math.SQRT2],
    [1, -1, Math.SQRT2],
    [-1, 1, Math.SQRT2],
    [-1, -1, Math.SQRT2],
  ];

  let found = false;
  while (openSet.length > 0) {
    let bestPos = 0;
    let bestF = fScore[openSet[0]];
    for (let i = 1; i < openSet.length; i++) {
      const f = fScore[openSet[i]];
      if (f < bestF) {
        bestF = f;
        bestPos = i;
      }
    }
    const curr = openSet[bestPos];
    openSet[bestPos] = openSet[openSet.length - 1];
    openSet.pop();

    if (curr === goalIdx) {
      found = true;
      break;
    }
    if (closed[curr]) continue;
    closed[curr] = 1;

    const cr = Math.floor(curr / grid.cols);
    const cc = curr % grid.cols;

    for (let d = 0; d < dirs.length; d++) {
      const [dc, dr, cost] = dirs[d];
      const nc = cc + dc;
      const nr = cr + dr;
      if (nc < 0 || nc >= grid.cols || nr < 0 || nr >= grid.rows) continue;
      const nIdx = nr * grid.cols + nc;
      if (closed[nIdx] || grid.blocked[nIdx] === 1) continue;

      // Disallow diagonal corner-cutting across blocked cardinal neighbors
      if (dc !== 0 && dr !== 0) {
        if (grid.blocked[cr * grid.cols + nc] === 1 || grid.blocked[nr * grid.cols + cc] === 1) {
          continue;
        }
      }

      const tentativeG = gScore[curr] + cost;
      if (tentativeG < gScore[nIdx]) {
        cameFrom[nIdx] = curr;
        gScore[nIdx] = tentativeG;
        fScore[nIdx] = tentativeG + Math.hypot(goalCell.c - nc, goalCell.r - nr);
        openSet.push(nIdx);
      }
    }
  }

  if (!found) {
    return [goalPt];
  }

  const rawPoints: NavPoint[] = [];
  let trace = goalIdx;
  while (trace !== -1 && trace !== startIdx) {
    const tr = Math.floor(trace / grid.cols);
    const tc = trace % grid.cols;
    rawPoints.push(cellToWorld(grid, tc, tr));
    trace = cameFrom[trace];
  }
  rawPoints.reverse();

  // Replace final cell center with exact world destination if walkable
  if (rawPoints.length > 0) {
    rawPoints[rawPoints.length - 1] = goalPt;
  } else {
    rawPoints.push(goalPt);
  }

  // String-pulling shortcut smoothing so NPCs walk crisp diagonal aisles
  const smoothed: NavPoint[] = [];
  let anchor: NavPoint = startPt;
  let i = 0;
  while (i < rawPoints.length) {
    let furthest = i;
    for (let j = rawPoints.length - 1; j > i; j--) {
      if (hasClearLineOfSight(grid, anchor, rawPoints[j])) {
        furthest = j;
        break;
      }
    }
    smoothed.push(rawPoints[furthest]);
    anchor = rawPoints[furthest];
    i = furthest + 1;
  }

  return smoothed;
}
