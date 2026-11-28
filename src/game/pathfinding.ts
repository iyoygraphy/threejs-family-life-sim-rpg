import { DOOR_DEFINITIONS, HOUSE_BOUNDS, HOUSE_FLOOR_Y, YARD_BOUNDS } from './config';
import type { DoorId, ZoneId } from './types';

export interface Point2D {
  x: number;
  z: number;
}

interface RectObstacle {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  doorId?: DoorId;
}

const CELL_SIZE = 0.28;
const GRID_MIN_X = YARD_BOUNDS.minX;
const GRID_MAX_X = YARD_BOUNDS.maxX;
const GRID_MIN_Z = YARD_BOUNDS.minZ;
const GRID_MAX_Z = YARD_BOUNDS.maxZ;
const COLS = Math.ceil((GRID_MAX_X - GRID_MIN_X) / CELL_SIZE);
const ROWS = Math.ceil((GRID_MAX_Z - GRID_MIN_Z) / CELL_SIZE);

/**
 * Determine which room or outdoor zone a world position (x, z) is in.
 */
export function getZoneAt(x: number, z: number): ZoneId {
  if (x >= HOUSE_BOUNDS.minX && x <= HOUSE_BOUNDS.maxX && z >= HOUSE_BOUNDS.minZ && z <= HOUSE_BOUNDS.maxZ) {
    if (z > -3.1) return 'ruang_tamu';
    if (z >= -5.65) {
      if (x < -0.45) return 'dapur';
      if (x > 0.45) return 'kamar_mandi';
      return 'koridor';
    }
    // Back bedroom zone (-10.0 to -5.65)
    if (z > -6.85 && x >= -0.45 && x <= 0.45) return 'koridor';
    if (x < 0) return 'kamar_aizah';
    return 'kamar_ortu';
  }
  if (x >= -1.8 && x <= 1.8 && z > 0.0 && z <= 1.45) {
    return 'teras';
  }
  return 'halaman_depan';
}

export function isInsideHouse(x: number, z: number): boolean {
  return (
    x >= HOUSE_BOUNDS.minX &&
    x <= HOUSE_BOUNDS.maxX &&
    z >= HOUSE_BOUNDS.minZ &&
    z <= HOUSE_BOUNDS.maxZ
  );
}

/**
 * Exact surface top Y coordinate at any world (x, z) so shoes & cat paws rest flush
 * ON TOP of interior floors, front porch deck, stone walkway, playground mat, and lawn
 * with zero sinking or floating.
 */
export function getGroundHeightAt(x: number, z: number): number {
  if (isInsideHouse(x, z)) {
    return HOUSE_FLOOR_Y;
  }
  // Raised front porch deck (porchTile top is at 0.155)
  if (Math.abs(x) <= 1.32 && z > 0.0 && z <= 1.25) {
    return 0.155;
  }
  // Stone paver walkway from porch to front gate (top at 0.035)
  if (Math.abs(x) <= 0.78 && z > 1.25 && z <= 8.38) {
    return 0.035;
  }
  // Playground safety mat (top at 0.025)
  if (Math.hypot(x - 4.15, z - 3.35) <= 2.15) {
    return 0.026;
  }
  // Lawn surface
  return 0.002;
}

/**
 * Static structural walls & solid furniture footprints (padded slightly for character radius ~0.22m).
 * Kitchen is open-concept (no partition walls or kitchen door) for airy modern flow.
 */
function buildStaticObstacles(doorsOpen: Record<DoorId, boolean>): RectObstacle[] {
  const pad = 0.14;
  const wallHalf = HOUSE_BOUNDS.wallThickness / 2 + pad;
  const obs: RectObstacle[] = [];

  const addWall = (minX: number, maxX: number, minZ: number, maxZ: number) => {
    obs.push({ minX: minX - pad, maxX: maxX + pad, minZ: minZ - pad, maxZ: maxZ + pad });
  };

  // --- OUTER HOUSE WALLS (6m x 10m: X=-3..3, Z=-10..0) ---
  addWall(-3.0, 3.0, -10.075, -9.925);
  addWall(-3.075, -2.925, -10.0, 0.0);
  addWall(2.925, 3.075, -10.0, 0.0);
  addWall(-3.0, -0.68, -0.075, 0.075);
  addWall(0.68, 3.0, -0.075, 0.075);

  // --- INTERIOR PARTITION WALLS (Open-Concept Kitchen: NO wall at Z=-3.1 left or X=-0.45 kitchen!) ---
  // Living room <-> Bathroom wall (Z = -3.1, X = +0.45 .. +3.0)
  addWall(0.45, 3.0, -3.175, -3.025);

  // Kitchen <-> Aizah bedroom wall (Z = -5.65, X = -3.0 .. -0.45)
  addWall(-3.0, -0.45, -5.725, -5.575);
  // Bathroom <-> Parents bedroom wall (Z = -5.65, X = +0.45 .. +3.0)
  addWall(0.45, 3.0, -5.725, -5.575);

  // Corridor left wall ONLY at bedroom section (Aizah door at -5.93..-6.77); kitchen side is completely open!
  addWall(-0.525, -0.375, -5.88, -5.65);

  // Corridor right wall (X = +0.45) with bathroom door (-3.33..-4.17) and Parents door (-5.93..-6.77)
  addWall(0.375, 0.525, -5.65, -4.22);
  addWall(0.375, 0.525, -5.88, -5.65);

  // Divider wall between Aizah's bedroom and Parents' bedroom (X = 0, Z = -10 .. -6.85)
  addWall(-0.075, 0.075, -10.0, -6.82);

  // --- SOLID FURNITURE FOOTPRINTS ---
  // Living room sofa on left wall & bookcase at front-left
  addWall(-2.78, -1.92, -2.55, -0.82);
  addWall(-2.85, -2.25, -0.55, -0.15);
  // Living room family dining table facing TV
  addWall(-0.78, 0.08, -2.28, -1.02);
  // Living room TV console on right wall
  addWall(2.15, 2.82, -2.65, -0.88);
  // Indoor Cat House corner (front-right of living room)
  addWall(2.05, 2.75, -0.78, -0.24);

  // Open Kitchen back counter, fridge, and sleek kitchen island (leaves generous walk lanes!)
  addWall(-2.85, -0.78, -5.55, -4.92);
  addWall(-2.85, -2.22, -4.85, -4.15);
  addWall(-2.32, -1.12, -3.62, -3.14);

  // Bathroom toilet (left-back) & vanity (right-front)
  addWall(0.68, 1.25, -5.45, -4.88);
  addWall(2.25, 2.85, -4.35, -3.45);

  // Kamar Aizah: bed (headboard along back wall Z=-9.84), wardrobe, study desk
  addWall(-2.78, -1.58, -9.84, -7.9);
  addWall(-0.88, -0.18, -9.82, -9.2);
  addWall(-2.85, -2.18, -7.25, -6.2);

  // Kamar Ayah & Ibu: double bed (headboard along back wall Z=-9.84), wardrobe, vanity
  addWall(1.22, 2.78, -9.84, -7.88);
  addWall(0.18, 0.88, -9.82, -9.2);
  addWall(1.45, 2.55, -6.28, -5.78);

  // Yard playground tower & slide base
  addWall(2.75, 4.35, 2.55, 4.15);
  // Outdoor Cat House (right side near front porch, clear of playground ramp)
  addWall(1.48, 2.35, 1.48, 2.22);
  // Shade tree trunk on right side yard
  addWall(4.55, 5.35, -2.55, -1.75);

  // Closed door blockers (only when door is closed!)
  for (const door of DOOR_DEFINITIONS) {
    if (!doorsOpen[door.id]) {
      if (door.orientation === 'horizontal') {
        obs.push({
          minX: door.x - door.width / 2,
          maxX: door.x + door.width / 2,
          minZ: door.z - wallHalf,
          maxZ: door.z + wallHalf,
          doorId: door.id,
        });
      } else {
        obs.push({
          minX: door.x - wallHalf,
          maxX: door.x + wallHalf,
          minZ: door.z - door.width / 2,
          maxZ: door.z + door.width / 2,
          doorId: door.id,
        });
      }
    }
  }

  return obs;
}

function worldToGrid(x: number, z: number): { c: number; r: number } {
  const c = Math.max(0, Math.min(COLS - 1, Math.floor((x - GRID_MIN_X) / CELL_SIZE)));
  const r = Math.max(0, Math.min(ROWS - 1, Math.floor((z - GRID_MIN_Z) / CELL_SIZE)));
  return { c, r };
}

function gridToWorld(c: number, r: number): Point2D {
  return {
    x: GRID_MIN_X + (c + 0.5) * CELL_SIZE,
    z: GRID_MIN_Z + (r + 0.5) * CELL_SIZE,
  };
}

function isBlocked(x: number, z: number, obstacles: RectObstacle[]): boolean {
  if (x < GRID_MIN_X + 0.25 || x > GRID_MAX_X - 0.25 || z < GRID_MIN_Z + 0.25 || z > GRID_MAX_Z - 0.25) {
    return true;
  }
  for (let i = 0; i < obstacles.length; i++) {
    const o = obstacles[i];
    if (x >= o.minX && x <= o.maxX && z >= o.minZ && z <= o.maxZ) {
      return true;
    }
  }
  return false;
}

function findNearestWalkable(
  startC: number,
  startR: number,
  blocked: Uint8Array,
): { c: number; r: number } {
  if (!blocked[startR * COLS + startC]) return { c: startC, r: startR };
  for (let radius = 1; radius <= 10; radius++) {
    for (let dr = -radius; dr <= radius; dr++) {
      for (let dc = -radius; dc <= radius; dc++) {
        if (Math.abs(dr) !== radius && Math.abs(dc) !== radius) continue;
        const nc = startC + dc;
        const nr = startR + dr;
        if (nc >= 0 && nc < COLS && nr >= 0 && nr < ROWS && !blocked[nr * COLS + nc]) {
          return { c: nc, r: nr };
        }
      }
    }
  }
  return { c: startC, r: startR };
}

/**
 * Check if a world (x, z) point is free of walls, closed doors, and solid furniture.
 * Used by manual keyboard (WASD/Arrow) movement so characters slide along walls instead of clipping through them.
 */
export function isWalkablePoint(
  x: number,
  z: number,
  doorsOpen: Record<DoorId, boolean>,
  options?: { outdoorOnly?: boolean; interiorOnly?: boolean },
): boolean {
  if (options?.outdoorOnly && isInsideHouse(x, z)) return false;
  if (options?.interiorOnly && !isInsideHouse(x, z) && z > 0.35) return false;
  const obstacles = buildStaticObstacles(doorsOpen);
  return !isBlocked(x, z, obstacles);
}

/**
 * Exact world coordinates of the top surface of the playground swing seat for a given swingPivot.rotation.x.
 * Pivot is at world (5.0, 2.02, 3.15), seat top is at local (0, -1.39, 0):
 * rotating (0, -1.39, 0) around +X by angle gives y' = -1.39*cos(a), z' = -1.39*sin(a).
 * Therefore negative swingAngle swings FORWARD (+Z), positive swingAngle swings BACKWARD (-Z).
 */
export function computeSwingSeatWorldPos(swingAngle: number): { x: number; y: number; z: number } {
  const ropeLenToSeatTop = 1.39;
  return {
    x: 5.0,
    y: 2.02 - Math.cos(swingAngle) * ropeLenToSeatTop,
    z: 3.15 - Math.sin(swingAngle) * ropeLenToSeatTop,
  };
}

export interface PathResult {
  points: Point2D[];
  reachable: boolean;
}

/**
 * Pure 8-directional A* pathfinder with corner-cutting prevention & path smoothing.
 * Used by Aizah, Ayah, Ibu, Cats, and Toy Cars (yard-only option).
 */
export function findPath(
  start: Point2D,
  goal: Point2D,
  doorsOpen: Record<DoorId, boolean>,
  options?: { outdoorOnly?: boolean; ignoreDoors?: boolean },
): PathResult {
  const effectiveDoors: Record<DoorId, boolean> = options?.ignoreDoors
    ? {
        pintu_depan: true,
        pintu_kamar_mandi: true,
        pintu_kamar_aizah: true,
        pintu_kamar_ortu: true,
        gerbang_halaman: true,
      }
    : doorsOpen;

  const obstacles = buildStaticObstacles(effectiveDoors);
  const blocked = new Uint8Array(COLS * ROWS);

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = gridToWorld(c, r);
      if (options?.outdoorOnly && isInsideHouse(p.x, p.z)) {
        blocked[r * COLS + c] = 1;
      } else if (isBlocked(p.x, p.z, obstacles)) {
        blocked[r * COLS + c] = 1;
      }
    }
  }

  const sRaw = worldToGrid(start.x, start.z);
  const gRaw = worldToGrid(goal.x, goal.z);
  const s = findNearestWalkable(sRaw.c, sRaw.r, blocked);
  const g = findNearestWalkable(gRaw.c, gRaw.r, blocked);

  const startIdx = s.r * COLS + s.c;
  const goalIdx = g.r * COLS + g.c;

  if (startIdx === goalIdx) {
    return { points: [gridToWorld(g.c, g.r)], reachable: true };
  }

  const size = COLS * ROWS;
  const gScore = new Float32Array(size).fill(Infinity);
  const fScore = new Float32Array(size).fill(Infinity);
  const cameFrom = new Int32Array(size).fill(-1);
  const closed = new Uint8Array(size);
  const inOpen = new Uint8Array(size);

  const openList: number[] = [startIdx];
  gScore[startIdx] = 0;
  fScore[startIdx] = Math.hypot(g.c - s.c, g.r - s.r);
  inOpen[startIdx] = 1;

  const dirs = [
    [1, 0, 1],
    [-1, 0, 1],
    [0, 1, 1],
    [0, -1, 1],
    [1, 1, 1.414],
    [-1, 1, 1.414],
    [1, -1, 1.414],
    [-1, -1, 1.414],
  ];

  let found = false;
  let closestIdx = startIdx;
  let closestDist = Math.hypot(g.c - s.c, g.r - s.r);

  while (openList.length > 0) {
    let bestPos = 0;
    let bestF = fScore[openList[0]];
    for (let i = 1; i < openList.length; i++) {
      const f = fScore[openList[i]];
      if (f < bestF) {
        bestF = f;
        bestPos = i;
      }
    }

    const current = openList[bestPos];
    openList[bestPos] = openList[openList.length - 1];
    openList.pop();
    inOpen[current] = 0;

    if (current === goalIdx) {
      found = true;
      break;
    }

    closed[current] = 1;
    const cc = current % COLS;
    const cr = Math.floor(current / COLS);

    const hCurr = Math.hypot(g.c - cc, g.r - cr);
    if (hCurr < closestDist) {
      closestDist = hCurr;
      closestIdx = current;
    }

    for (let d = 0; d < dirs.length; d++) {
      const [dc, dr, cost] = dirs[d];
      const nc = cc + dc;
      const nr = cr + dr;
      if (nc < 0 || nc >= COLS || nr < 0 || nr >= ROWS) continue;
      const nIdx = nr * COLS + nc;
      if (closed[nIdx] || blocked[nIdx]) continue;

      // Prevent diagonal corner clipping through walls
      if (dc !== 0 && dr !== 0) {
        if (blocked[cr * COLS + nc] || blocked[nr * COLS + cc]) continue;
      }

      const tentativeG = gScore[current] + cost;
      if (tentativeG < gScore[nIdx]) {
        cameFrom[nIdx] = current;
        gScore[nIdx] = tentativeG;
        fScore[nIdx] = tentativeG + Math.hypot(g.c - nc, g.r - nr);
        if (!inOpen[nIdx]) {
          openList.push(nIdx);
          inOpen[nIdx] = 1;
        }
      }
    }
  }

  const endIdx = found ? goalIdx : closestIdx;
  const rawPoints: Point2D[] = [];
  let trace = endIdx;
  while (trace !== -1 && trace !== startIdx) {
    const tc = trace % COLS;
    const tr = Math.floor(trace / COLS);
    rawPoints.push(gridToWorld(tc, tr));
    trace = cameFrom[trace];
  }
  rawPoints.reverse();

  // Line-of-sight string-pulling so characters glide along clean straight segments without grid zig-zags
  const hasLineOfSight = (a: Point2D, b: Point2D): boolean => {
    const dist = Math.hypot(b.x - a.x, b.z - a.z);
    const steps = Math.max(2, Math.ceil(dist / (CELL_SIZE * 0.45)));
    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      const px = a.x + (b.x - a.x) * t;
      const pz = a.z + (b.z - a.z) * t;
      if (options?.outdoorOnly && isInsideHouse(px, pz)) return false;
      if (isBlocked(px, pz, obstacles)) return false;
    }
    return true;
  };

  if (rawPoints.length <= 2) {
    return { points: rawPoints, reachable: found };
  }

  const smoothed: Point2D[] = [];
  let anchor: Point2D = { x: start.x, z: start.z };
  let idx = 0;
  while (idx < rawPoints.length) {
    let furthest = idx;
    for (let j = rawPoints.length - 1; j > idx; j--) {
      if (hasLineOfSight(anchor, rawPoints[j])) {
        furthest = j;
        break;
      }
    }
    smoothed.push(rawPoints[furthest]);
    anchor = rawPoints[furthest];
    idx = furthest + 1;
  }

  return { points: smoothed, reachable: found };
}
