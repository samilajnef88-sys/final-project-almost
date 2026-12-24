import { isSolidCell, tileToWorld, type AABB2D, type MapGridDefinition } from './maps';

export interface GridCoord {
  col: number;
  row: number;
}

const CARDINAL_DIRS: readonly GridCoord[] = [
  { col: 1, row: 0 },
  { col: -1, row: 0 },
  { col: 0, row: 1 },
  { col: 0, row: -1 },
];

/**
 * Shortest-path A* over the tile grid with Manhattan heuristic.
 * Uses a binary min-heap and flat typed arrays to eliminate per-repath GC churn.
 * Returns tile waypoints from start (excluded) to goal (included).
 * Returns [] if already on goal or unreachable.
 */
export function findGridPath(
  grid: MapGridDefinition,
  start: GridCoord,
  goal: GridCoord,
  maxIterations = 1500,
  blockedKeys?: ReadonlySet<number>,
): GridCoord[] {
  if (start.col === goal.col && start.row === goal.row) return [];
  if (isSolidCell(grid, goal.col, goal.row)) {
    // Nudge goal to nearest walkable neighbor
    let alt: GridCoord | undefined;
    for (let i = 0; i < CARDINAL_DIRS.length; i++) {
      const nc = goal.col + CARDINAL_DIRS[i].col;
      const nr = goal.row + CARDINAL_DIRS[i].row;
      if (!isSolidCell(grid, nc, nr)) {
        alt = { col: nc, row: nr };
        break;
      }
    }
    if (!alt) return [];
    goal = alt;
  }

  const w = grid.width;
  const h = grid.height;
  const total = w * h;
  if (start.col < 0 || start.row < 0 || start.col >= w || start.row >= h) return [];
  if (goal.col < 0 || goal.row < 0 || goal.col >= w || goal.row >= h) return [];

  const gScore = new Float32Array(total);
  gScore.fill(Infinity);
  const fScore = new Float32Array(total);
  fScore.fill(Infinity);
  const cameFrom = new Int32Array(total);
  cameFrom.fill(-1);
  const state = new Uint8Array(total); // 0 = unvisited, 1 = open, 2 = closed

  const startIdx = start.row * w + start.col;
  const goalIdx = goal.row * w + goal.col;

  gScore[startIdx] = 0;
  fScore[startIdx] = Math.abs(goal.col - start.col) + Math.abs(goal.row - start.row);
  state[startIdx] = 1;

  // Binary min-heap storing flat tile indices ordered by fScore
  const heap: number[] = [startIdx];
  const heapPush = (idx: number) => {
    let i = heap.length;
    heap.push(idx);
    const f = fScore[idx];
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (f >= fScore[heap[parent]]) break;
      heap[i] = heap[parent];
      i = parent;
    }
    heap[i] = idx;
  };
  const heapPop = (): number => {
    const top = heap[0];
    const last = heap.pop()!;
    const len = heap.length;
    if (len > 0) {
      const lastF = fScore[last];
      let i = 0;
      while (true) {
        let left = (i << 1) + 1;
        if (left >= len) break;
        const right = left + 1;
        let smallest = left;
        if (right < len && fScore[heap[right]] < fScore[heap[left]]) smallest = right;
        if (lastF <= fScore[heap[smallest]]) break;
        heap[i] = heap[smallest];
        i = smallest;
      }
      heap[i] = last;
    }
    return top;
  };

  let iterations = 0;
  while (heap.length > 0 && iterations++ < maxIterations) {
    const curIdx = heapPop();
    if (state[curIdx] === 2) continue;

    if (curIdx === goalIdx) {
      const path: GridCoord[] = [];
      let idx = curIdx;
      while (idx !== startIdx && idx !== -1) {
        const r = Math.floor(idx / w);
        const c = idx - r * w;
        path.push({ col: c, row: r });
        idx = cameFrom[idx];
      }
      path.reverse();
      return path;
    }

    state[curIdx] = 2;
    const curRow = Math.floor(curIdx / w);
    const curCol = curIdx - curRow * w;
    const tentativeG = gScore[curIdx] + 1;

    for (let d = 0; d < 4; d++) {
      const nc = curCol + CARDINAL_DIRS[d].col;
      const nr = curRow + CARDINAL_DIRS[d].row;
      if (nc < 0 || nr < 0 || nc >= w || nr >= h) continue;
      if (isSolidCell(grid, nc, nr)) continue;
      const nIdx = nr * w + nc;
      if (state[nIdx] === 2) continue;
      if (blockedKeys && blockedKeys.has(nIdx) && nIdx !== goalIdx) continue;

      if (tentativeG < gScore[nIdx]) {
        cameFrom[nIdx] = curIdx;
        gScore[nIdx] = tentativeG;
        fScore[nIdx] = tentativeG + Math.abs(goal.col - nc) + Math.abs(goal.row - nr);
        state[nIdx] = 1;
        heapPush(nIdx);
      }
    }
  }

  return [];
}

/**
 * Checks whether a clear line of sight exists between two world points.
 * Uses zero-allocation 2D DDA grid traversal (Amanatides-Woo).
 */
export function hasLineOfSight(
  grid: MapGridDefinition,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  maxDistance = Infinity,
): boolean {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const distSq = dx * dx + dz * dz;
  if (distSq > maxDistance * maxDistance) return false;
  if (distSq < 0.0025) return true;

  const ts = grid.meta.tileSize;
  const halfW = (grid.width * ts) / 2;
  const halfH = (grid.height * ts) / 2;

  const gx1 = (x1 + halfW) / ts;
  const gz1 = (z1 + halfH) / ts;
  const gx2 = (x2 + halfW) / ts;
  const gz2 = (z2 + halfH) / ts;

  let col = Math.floor(gx1);
  let row = Math.floor(gz1);
  const endCol = Math.floor(gx2);
  const endRow = Math.floor(gz2);

  if (col === endCol && row === endRow) {
    return !isSolidCell(grid, col, row);
  }

  const rayDX = gx2 - gx1;
  const rayDZ = gz2 - gz1;
  const stepX = rayDX > 0 ? 1 : rayDX < 0 ? -1 : 0;
  const stepZ = rayDZ > 0 ? 1 : rayDZ < 0 ? -1 : 0;

  const tDeltaX = stepX !== 0 ? Math.abs(1 / rayDX) : Infinity;
  const tDeltaZ = stepZ !== 0 ? Math.abs(1 / rayDZ) : Infinity;

  let tMaxX =
    stepX > 0 ? (col + 1 - gx1) * tDeltaX : stepX < 0 ? (gx1 - col) * tDeltaX : Infinity;
  let tMaxZ =
    stepZ > 0 ? (row + 1 - gz1) * tDeltaZ : stepZ < 0 ? (gz1 - row) * tDeltaZ : Infinity;

  // Walk interior tiles strictly before destination endpoint
  const maxSteps = grid.width + grid.height + 4;
  for (let i = 0; i < maxSteps; i++) {
    if (tMaxX < tMaxZ) {
      if (tMaxX >= 1) break;
      col += stepX;
      tMaxX += tDeltaX;
    } else {
      if (tMaxZ >= 1) break;
      row += stepZ;
      tMaxZ += tDeltaZ;
    }
    if (col === endCol && row === endRow) return true;
    if (isSolidCell(grid, col, row)) return false;
  }

  return true;
}

/**
 * Resolves a circle (radius r) against a list of axis-aligned 2D boxes with smooth wall sliding.
 * Performs 3 relaxation passes to prevent corner tunneling/pinning.
 * Boxes with an optional `height` can be jumped cleanly over when `entityY` clears the object top.
 */
export function resolveCircleCollisions(
  x: number,
  z: number,
  radius: number,
  colliders: readonly AABB2D[],
  entityY = 0,
): { x: number; z: number; collided: boolean } {
  let px = x;
  let pz = z;
  let collided = false;

  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < colliders.length; i++) {
      const b = colliders[i];
      // Allow clearing low objects (tables, desks, gurneys, consoles) while airborne
      if (b.height !== undefined && entityY >= b.height - 0.14) {
        continue;
      }
      // Broadphase skip
      if (px + radius < b.minX || px - radius > b.maxX || pz + radius < b.minZ || pz - radius > b.maxZ) {
        continue;
      }

      const closestX = Math.max(b.minX, Math.min(px, b.maxX));
      const closestZ = Math.max(b.minZ, Math.min(pz, b.maxZ));
      const dx = px - closestX;
      const dz = pz - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        collided = true;
        if (distSq > 1e-8) {
          const dist = Math.sqrt(distSq);
          const overlap = radius - dist;
          px += (dx / dist) * overlap;
          pz += (dz / dist) * overlap;
        } else {
          // Center lies strictly inside the box; push along shallowest exit axis
          const penLeft = Math.abs(px - b.minX);
          const penRight = Math.abs(b.maxX - px);
          const penTop = Math.abs(pz - b.minZ);
          const penBottom = Math.abs(b.maxZ - pz);
          const minPen = Math.min(penLeft, penRight, penTop, penBottom);
          if (minPen === penLeft) px = b.minX - radius;
          else if (minPen === penRight) px = b.maxX + radius;
          else if (minPen === penTop) pz = b.minZ - radius;
          else pz = b.maxZ + radius;
        }
      }
    }
  }

  return { x: px, z: pz, collided };
}

/**
 * Returns the highest walkable surface height (e.g., tabletop, desk, gurney) directly beneath a circle
 * when the entity's feet are above or stepping onto its top edge. Defaults to 0 (floor).
 */
export function getSupportHeightAt(
  x: number,
  z: number,
  radius: number,
  currentY: number,
  colliders: readonly AABB2D[],
): number {
  let supportY = 0;
  for (let i = 0; i < colliders.length; i++) {
    const b = colliders[i];
    if (b.height === undefined || b.height <= supportY) continue;
    if (currentY < b.height - 0.2) continue;
    const closestX = Math.max(b.minX, Math.min(x, b.maxX));
    const closestZ = Math.max(b.minZ, Math.min(z, b.maxZ));
    const dx = x - closestX;
    const dz = z - closestZ;
    if (dx * dx + dz * dz < radius * radius * 0.72) {
      supportY = b.height;
    }
  }
  return supportY;
}

/**
 * Verifies every enemy spawn tile has an unobstructed walkable path to the player spawn.
 */
export function verifyMapConnectivity(grid: MapGridDefinition): boolean {
  const start = { col: grid.spawnTile.col, row: grid.spawnTile.row };
  if (isSolidCell(grid, start.col, start.row)) return false;
  for (const spawn of grid.enemySpawns) {
    if (isSolidCell(grid, spawn.col, spawn.row)) return false;
    const path = findGridPath(grid, spawn, start, 3000);
    if (path.length === 0 && (spawn.col !== start.col || spawn.row !== start.row)) {
      return false;
    }
  }
  return true;
}

/**
 * Picks a valid walkable tile on the map farthest from the player (within reason) for dynamic spawns.
 */
export function pickSpawnTileAwayFrom(
  grid: MapGridDefinition,
  playerX: number,
  playerZ: number,
  minDistance: number,
): { x: number; z: number; col: number; row: number } {
  let best = grid.enemySpawns[0] ?? { col: 1, row: 1 };
  let bestScore = -1;

  for (let i = 0; i < grid.enemySpawns.length; i++) {
    const sp = grid.enemySpawns[i];
    const world = tileToWorld(grid, sp.col, sp.row);
    const dist = Math.hypot(world.x - playerX, world.z - playerZ);
    if (dist >= minDistance && dist > bestScore) {
      bestScore = dist;
      best = sp;
    }
  }

  if (bestScore < 0) {
    // Fallback to maximum-distance spawn even if below minDistance
    for (let i = 0; i < grid.enemySpawns.length; i++) {
      const sp = grid.enemySpawns[i];
      const world = tileToWorld(grid, sp.col, sp.row);
      const dist = Math.hypot(world.x - playerX, world.z - playerZ);
      if (dist > bestScore) {
        bestScore = dist;
        best = sp;
      }
    }
  }

  const pos = tileToWorld(grid, best.col, best.row);
  return { x: pos.x, z: pos.z, col: best.col, row: best.row };
}
