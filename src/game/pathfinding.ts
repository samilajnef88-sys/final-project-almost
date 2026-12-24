import { isSolidCell, tileToWorld, worldToTile, type AABB2D, type MapGridDefinition } from './maps';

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
    const alt = CARDINAL_DIRS.map((d) => ({ col: goal.col + d.col, row: goal.row + d.row })).find(
      (c) => !isSolidCell(grid, c.col, c.row),
    );
    if (!alt) return [];
    goal = alt;
  }

  const key = (c: number, r: number) => r * grid.width + c;
  const gScore = new Map<number, number>();
  const fScore = new Map<number, number>();
  const cameFrom = new Map<number, GridCoord>();
  const closed = new Set<number>();
  const open: GridCoord[] = [start];

  const startKey = key(start.col, start.row);
  gScore.set(startKey, 0);
  fScore.set(startKey, Math.abs(goal.col - start.col) + Math.abs(goal.row - start.row));

  let iterations = 0;
  while (open.length > 0 && iterations++ < maxIterations) {
    let bestIdx = 0;
    let bestF = fScore.get(key(open[0].col, open[0].row)) ?? Infinity;
    for (let i = 1; i < open.length; i++) {
      const f = fScore.get(key(open[i].col, open[i].row)) ?? Infinity;
      if (f < bestF) {
        bestF = f;
        bestIdx = i;
      }
    }

    const current = open.splice(bestIdx, 1)[0];
    if (current.col === goal.col && current.row === goal.row) {
      const path: GridCoord[] = [];
      let cur: GridCoord | undefined = current;
      while (cur && !(cur.col === start.col && cur.row === start.row)) {
        path.push(cur);
        cur = cameFrom.get(key(cur.col, cur.row));
      }
      path.reverse();
      return path;
    }

    const curKey = key(current.col, current.row);
    closed.add(curKey);
    const curG = gScore.get(curKey) ?? Infinity;

    for (const dir of CARDINAL_DIRS) {
      const nc = current.col + dir.col;
      const nr = current.row + dir.row;
      if (isSolidCell(grid, nc, nr)) continue;
      const nKey = key(nc, nr);
      if (closed.has(nKey)) continue;
      if (blockedKeys && blockedKeys.has(nKey) && !(nc === goal.col && nr === goal.row)) continue;

      const tentativeG = curG + 1;
      if (tentativeG < (gScore.get(nKey) ?? Infinity)) {
        cameFrom.set(nKey, current);
        gScore.set(nKey, tentativeG);
        fScore.set(nKey, tentativeG + Math.abs(goal.col - nc) + Math.abs(goal.row - nr));
        if (!open.some((node) => node.col === nc && node.row === nr)) {
          open.push({ col: nc, row: nr });
        }
      }
    }
  }

  return [];
}

/**
 * Checks whether a clear line of sight exists between two world points.
 * Uses fine step marching against solid cells.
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
  const dist = Math.hypot(dx, dz);
  if (dist > maxDistance) return false;
  if (dist < 0.05) return true;

  const step = Math.min(0.32, grid.meta.tileSize * 0.12);
  const steps = Math.ceil(dist / step);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const tile = worldToTile(grid, x1 + dx * t, z1 + dz * t);
    if (isSolidCell(grid, tile.col, tile.row)) {
      return false;
    }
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
