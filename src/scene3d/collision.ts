import { PLOT_POSITIONS, SEAT_POSITIONS } from '../engine/game.ts';
import { simTo3D } from './coords.ts';

export interface AabbObstacle {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface CircleObstacle {
  x: number;
  z: number;
  r: number;
}

const MAX_ISLAND_RADIUS = 17.6;

// Precomputed exact 3D solid obstacles matching models.ts geometry
export function getWorldObstacles(): {
  boxes: AabbObstacle[];
  circles: CircleObstacle[];
} {
  const boxes: AabbObstacle[] = [];
  const circles: CircleObstacle[] = [];

  // 1. Café cabin, wooden deck & serving counter
  const cabin = simTo3D(692, 305, 0);
  boxes.push({
    minX: cabin.x - 6.3,
    maxX: cabin.x + 6.3,
    minZ: cabin.z - 2.9,
    maxZ: cabin.z + 3.25,
  });

  // 2. Wooden garden fence behind plots
  const fence = simTo3D(260, 382, 0);
  boxes.push({
    minX: fence.x - 5.1,
    maxX: fence.x + 5.1,
    minZ: fence.z - 0.45,
    maxZ: fence.z + 0.45,
  });

  // 3. 4 Raised garden beds (solid boxes so player & cats walk cleanly along aisles!)
  for (const p of PLOT_POSITIONS) {
    const pos = simTo3D(p.x, p.y, 0);
    boxes.push({
      minX: pos.x - 1.78,
      maxX: pos.x + 1.78,
      minZ: pos.z - 1.3,
      maxZ: pos.z + 1.3,
    });
  }

  // 4. 3 Patio tables (table is +1.55 in front of seat cushion)
  for (const seat of SEAT_POSITIONS) {
    const pos = simTo3D(seat.x, seat.y, 0);
    circles.push({ x: pos.x, z: pos.z + 1.55, r: 1.05 });
  }

  // 5. Right courtyard sakura/sapling trunk & wishing fountain / stones
  const tree = simTo3D(1055, 440, 0);
  circles.push({ x: tree.x, z: tree.z, r: 0.95 });

  const fountain = simTo3D(1020, 610, 0);
  circles.push({ x: fountain.x, z: fountain.z, r: 2.35 });

  // 6. Cozy patio cat tree (right of café cabin) & entrance chalkboard stand
  const catTree = simTo3D(915, 435, 0);
  circles.push({ x: catTree.x, z: catTree.z, r: 0.95 });

  const menuStand = simTo3D(475, 430, 0);
  circles.push({ x: menuStand.x, z: menuStand.z, r: 0.65 });

  const mailbox = simTo3D(520, 695, 0);
  circles.push({ x: mailbox.x, z: mailbox.z, r: 0.55 });

  return { boxes, circles };
}

const CACHED_OBSTACLES = getWorldObstacles();

/**
 * Resolves circle-vs-AABB and circle-vs-circle collisions in 3D XZ plane,
 * keeping characters smoothly sliding along edges with zero clipping.
 */
export function resolveWorldCollision(
  x: number,
  z: number,
  radius: number,
  ignoreTableCircles = false,
): { x: number; z: number } {
  let rx = x;
  let rz = z;

  for (let iter = 0; iter < 2; iter++) {
    // Push out of AABBs
    for (const b of CACHED_OBSTACLES.boxes) {
      const closestX = Math.max(b.minX, Math.min(rx, b.maxX));
      const closestZ = Math.max(b.minZ, Math.min(rz, b.maxZ));
      const dx = rx - closestX;
      const dz = rz - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        if (distSq > 0.00001) {
          const dist = Math.sqrt(distSq);
          const push = radius - dist;
          rx += (dx / dist) * push;
          rz += (dz / dist) * push;
        } else {
          // Inside AABB: push out along nearest edge
          const dLeft = Math.abs(rx - b.minX);
          const dRight = Math.abs(b.maxX - rx);
          const dTop = Math.abs(rz - b.minZ);
          const dBottom = Math.abs(b.maxZ - rz);
          const m = Math.min(dLeft, dRight, dTop, dBottom);
          if (m === dLeft) rx = b.minX - radius;
          else if (m === dRight) rx = b.maxX + radius;
          else if (m === dTop) rz = b.minZ - radius;
          else rz = b.maxZ + radius;
        }
      }
    }

    // Push out of circular obstacles
    for (let i = 0; i < CACHED_OBSTACLES.circles.length; i++) {
      if (ignoreTableCircles && i < SEAT_POSITIONS.length) continue;
      const c = CACHED_OBSTACLES.circles[i];
      const dx = rx - c.x;
      const dz = rz - c.z;
      const minDist = radius + c.r;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist) {
        const dist = Math.sqrt(distSq) || 0.001;
        const push = minDist - dist;
        rx += (dx / dist) * push;
        rz += (dz / dist) * push;
      }
    }

    // Keep within sunlit forest clearing boundary
    const radialDist = Math.hypot(rx, rz + 1.0);
    if (radialDist > MAX_ISLAND_RADIUS) {
      const s = MAX_ISLAND_RADIUS / radialDist;
      rx *= s;
      rz = (rz + 1.0) * s - 1.0;
    }
  }

  return { x: rx, z: rz };
}
