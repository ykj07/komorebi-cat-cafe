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

/** Expanded v12.0 sunlit mega-island walkable radius (4x original valley!) */
export const MAX_ISLAND_RADIUS = 74.0;

/** v14.0 Outer Pirate Treasure Island (海盗宝藏岛 · 深海鱼王礁) reachable by boat! */
export const OUTER_ISLAND = {
  x: 0,
  z: 122,
  radius: 22.0,
  jettyMinX: -2.6,
  jettyMaxX: 2.6,
  jettyMinZ: 94.5,
  jettyMaxZ: 102.5,
} as const;

export function isOnOuterIsland(x: number, z: number, margin = 2.0): boolean {
  const onMainLand = Math.hypot(x - OUTER_ISLAND.x, z - OUTER_ISLAND.z) <= OUTER_ISLAND.radius + margin;
  const onJetty =
    x >= OUTER_ISLAND.jettyMinX - 0.8 &&
    x <= OUTER_ISLAND.jettyMaxX + 0.8 &&
    z >= OUTER_ISLAND.jettyMinZ - 0.8 &&
    z <= OUTER_ISLAND.jettyMaxZ + 1.5;
  return onMainLand || onJetty;
}

/** Single source of truth for the walkable arched wooden footbridge over the eastern stream */
export const BRIDGE_CONFIG = {
  centerX: 18.9,
  centerZ: -2.2,
  halfSpanX: 4.1, // x from 14.8 to 23.0
  halfWidthZ: 1.38, // z from -3.58 to -0.82
  archHeight: 1.18,
  baseY: 0.08,
} as const;

/** Exact parabolic deck height at a given X on the eastern wooden bridge */
export function getBridgeDeckHeight(x: number): number {
  const t = Math.max(-1, Math.min(1, (x - BRIDGE_CONFIG.centerX) / BRIDGE_CONFIG.halfSpanX));
  return BRIDGE_CONFIG.baseY + (1 - t * t) * BRIDGE_CONFIG.archHeight;
}

/** Returns true if (x, z) is inside the walkable bridge corridor */
export function isOnBridge(x: number, z: number, marginX = 0.25): boolean {
  return (
    Math.abs(x - BRIDGE_CONFIG.centerX) <= BRIDGE_CONFIG.halfSpanX + marginX &&
    Math.abs(z - BRIDGE_CONFIG.centerZ) <= BRIDGE_CONFIG.halfWidthZ - 0.12
  );
}

/**
 * Smooth ground elevation query used by the playable avatar, FPV eye-height,
 * and walking destination marker so characters walk smoothly over the patio,
 * the arched wooden bridge, the northern gazebo stone deck, the lakeside pier,
 * and the v14.0 Outer Pirate Island!
 */
export function getGroundHeight(x: number, z: number): number {
  // 0. v14.0 Outer Pirate Island & North Wooden Jetty
  if (
    x >= OUTER_ISLAND.jettyMinX &&
    x <= OUTER_ISLAND.jettyMaxX &&
    z >= OUTER_ISLAND.jettyMinZ &&
    z <= OUTER_ISLAND.jettyMaxZ
  ) {
    return 0.48;
  }
  const dOuter = Math.hypot(x - OUTER_ISLAND.x, z - OUTER_ISLAND.z);
  if (dOuter <= OUTER_ISLAND.radius + 1.2) {
    const t = Math.max(0, 1 - dOuter / (OUTER_ISLAND.radius + 1.2));
    return 0.14 + t * 0.48;
  }

  // 1. Walkable arched wooden footbridge over eastern stream
  if (isOnBridge(x, z, 0.2)) {
    return getBridgeDeckHeight(x);
  }

  // 2. Central sandstone café patio
  if (x > -4.9 && x < 9.35 && z > -2.95 && z < 5.3) {
    return 0.18;
  }

  // 3. Northern Stargazing Gazebo octagonal raised stone terrace at (-8.5, -17.5)
  const dGazebo = Math.hypot(x - -8.5, z - -17.5);
  if (dGazebo < 3.65) {
    return 0.28;
  }

  // 4. Lakeside wooden viewing pier on east pond shore at (25.2, 8.8)
  if (x > 23.4 && x < 27.6 && z > 6.8 && z < 10.8) {
    return 0.22;
  }

  // 5. Southern Ocean Fishing Pier walkway & T-head platform at x = -1.5, z ∈ [26.8, 44.8]
  if (z >= 26.8 && z <= 44.9) {
    const onWalkway = x >= -3.8 && x <= 0.8 && z <= 41.3;
    const onHead = x >= -5.2 && x <= 2.2 && z > 41.1;
    if (onWalkway || onHead) {
      if (z < 29.1) {
        const t = Math.max(0, Math.min(1, (z - 26.8) / 2.3));
        return 0.03 + t * 0.51;
      }
      return 0.54;
    }
  }

  return 0.02;
}

// Precomputed exact 3D solid obstacles matching models.ts & worldExpansion.ts geometry
export function getWorldObstacles(): {
  boxes: AabbObstacle[];
  circles: CircleObstacle[];
} {
  const boxes: AabbObstacle[] = [];
  const circles: CircleObstacle[] = [];

  // 1. Café cabin, wooden deck & serving counter
  const cabin = simTo3D(692, 305, 0);
  boxes.push({
    minX: cabin.x - 6.35,
    maxX: cabin.x + 6.35,
    minZ: cabin.z - 2.95,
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

  // 3. 4 Raised garden beds
  for (const p of PLOT_POSITIONS) {
    const pos = simTo3D(p.x, p.y, 0);
    boxes.push({
      minX: pos.x - 1.78,
      maxX: pos.x + 1.78,
      minZ: pos.z - 1.3,
      maxZ: pos.z + 1.3,
    });
  }

  // 4. 3 Patio tables (kept first in circles[] so ignoreTableCircles works!)
  for (const seat of SEAT_POSITIONS) {
    const pos = simTo3D(seat.x, seat.y, 0);
    circles.push({ x: pos.x, z: pos.z + 1.55, r: 1.05 });
  }

  // 5. Right courtyard sakura/sapling trunk & wishing fountain / stones
  const tree = simTo3D(1055, 440, 0);
  circles.push({ x: tree.x, z: tree.z, r: 0.95 });

  const fountain = simTo3D(1020, 610, 0);
  circles.push({ x: fountain.x, z: fountain.z, r: 2.35 });

  // 6. Cozy patio props: cat tree, chalkboard stand, mailbox
  const catTree = simTo3D(915, 435, 0);
  circles.push({ x: catTree.x, z: catTree.z, r: 0.95 });

  const menuStand = simTo3D(475, 430, 0);
  circles.push({ x: menuStand.x, z: menuStand.z, r: 0.65 });

  const mailbox = simTo3D(520, 695, 0);
  circles.push({ x: mailbox.x, z: mailbox.z, r: 0.55 });

  // === v5.0 EXPANDED WORLD LANDMARK COLLIDERS ===

  // 7. Eastern Stream & Lotus Pond water barriers (leaves bridge corridor z ∈ [-3.5, -0.9] completely walkable!)
  // 7a. Northern stream segment (north of bridge: z from -30 to -3.85)
  boxes.push({ minX: 16.2, maxX: 21.6, minZ: -30.0, maxZ: -3.85 });
  // 7b. Southern stream neck (south of bridge: z from -0.55 to +3.2)
  boxes.push({ minX: 16.2, maxX: 21.6, minZ: -0.55, maxZ: 3.2 });
  // 7c. Lotus Pond main water basin (centered at x: 19.6, z: 6.4, r: 4.55)
  circles.push({ x: 19.6, z: 6.4, r: 4.55 });
  // 7c-2. Prominent pond shoreline boulders (prevent barista/cats stepping through rocks)
  circles.push({ x: 14.4, z: 6.2, r: 1.05 });
  circles.push({ x: 15.9, z: 10.6, r: 0.85 });
  circles.push({ x: 24.4, z: 5.2, r: 0.96 });
  circles.push({ x: 23.3, z: 10.8, r: 0.82 });
  // 7d. Southern stream outflow (z from 10.6 to 28.0)
  boxes.push({ minX: 16.5, maxX: 21.3, minZ: 10.6, maxZ: 28.0 });

  // 7e. Arched wooden bridge side guardrails (keeps player safely on the bridge deck!)
  boxes.push({
    minX: BRIDGE_CONFIG.centerX - BRIDGE_CONFIG.halfSpanX + 0.15,
    maxX: BRIDGE_CONFIG.centerX + BRIDGE_CONFIG.halfSpanX - 0.15,
    minZ: BRIDGE_CONFIG.centerZ - BRIDGE_CONFIG.halfWidthZ - 0.22,
    maxZ: BRIDGE_CONFIG.centerZ - BRIDGE_CONFIG.halfWidthZ + 0.16,
  });
  boxes.push({
    minX: BRIDGE_CONFIG.centerX - BRIDGE_CONFIG.halfSpanX + 0.15,
    maxX: BRIDGE_CONFIG.centerX + BRIDGE_CONFIG.halfSpanX - 0.15,
    minZ: BRIDGE_CONFIG.centerZ + BRIDGE_CONFIG.halfWidthZ - 0.16,
    maxZ: BRIDGE_CONFIG.centerZ + BRIDGE_CONFIG.halfWidthZ + 0.22,
  });

  // 8. East Bank Landmarks: Weeping Willow trunk + Lakeside Bench
  circles.push({ x: 26.8, z: -0.2, r: 1.05 });
  boxes.push({ minX: 26.1, maxX: 27.3, minZ: 7.5, maxZ: 10.1 });

  // 9. West Garden Village: Stone Water Well + Botanist's Potting Bench
  circles.push({ x: -20.6, z: -1.8, r: 1.65 });
  boxes.push({ minX: -20.8, maxX: -18.2, minZ: 3.9, maxZ: 5.7 });

  // 10. South Entrance Pergola Archway pillars (wide open 4.6u center corridor!)
  circles.push({ x: -3.1, z: 15.8, r: 0.55 });
  circles.push({ x: 2.1, z: 15.8, r: 0.55 });

  // 11. Southwest Campfire Stone Hearth & Log Benches
  circles.push({ x: -10.5, z: 15.2, r: 1.35 });
  boxes.push({ minX: -13.6, maxX: -12.4, minZ: 13.7, maxZ: 16.7 });
  boxes.push({ minX: -11.9, maxX: -9.1, minZ: 17.6, maxZ: 18.6 });

  // 12. Southeast Picnic Basket (blanket itself is walkable!)
  circles.push({ x: 10.2, z: 14.9, r: 0.65 });

  // 13. Northern Stargazing Gazebo perimeter pillars (walkable inside via south & east openings!)
  const gx = -8.5;
  const gz = -17.5;
  const gr = 3.15;
  for (let i = 0; i < 8; i++) {
    const ang = (Math.PI * 2 * i) / 8 + Math.PI / 8;
    circles.push({ x: gx + Math.cos(ang) * gr, z: gz + Math.sin(ang) * gr, r: 0.28 });
  }
  // Telescope stand inside gazebo edge
  circles.push({ x: gx - 1.1, z: gz - 1.1, r: 0.45 });

  // 13b. v6.0 Stream Waterwheel stone pier & Crossroads Signpost
  circles.push({ x: 15.1, z: -14.2, r: 1.05 });
  circles.push({ x: 2.35, z: 7.45, r: 0.42 });

  // 14. Accent landmark trees & Coastal Palms + Lighthouse cliff inside the valley
  const innerTreeTrunks: Array<[number, number, number]> = [
    [-25.5, -12.0, 0.85],
    [-26.5, 11.5, 0.85],
    [-19.0, 22.0, 0.85],
    [10.5, -18.5, 0.9],
    [29.0, -14.5, 0.9],
    [29.5, 16.5, 0.9],
    // Coastal Lighthouse rock cliff & beach palm trunks
    [-18.5, 31.8, 3.45],
    [-11.5, 27.6, 0.5],
    [7.8, 27.2, 0.5],
    [13.4, 28.4, 0.5],
    [-25.5, 28.2, 0.5],
  ];
  for (const [tx, tz, tr] of innerTreeTrunks) {
    circles.push({ x: tx, z: tz, r: tr });
  }

  return { boxes, circles };
}

const CACHED_OBSTACLES = getWorldObstacles();

/**
 * Resolves circle-vs-AABB and circle-vs-circle collisions in 3D XZ plane,
 * keeping characters smoothly sliding along edges with zero clipping,
 * while allowing seamless walking onto the Golden Beach and Southern Ocean Fishing Pier.
 */
export function resolveWorldCollision(
  x: number,
  z: number,
  radius: number,
  ignoreTableCircles = false,
): { x: number; z: number } {
  let rx = x;
  let rz = z;

  for (let iter = 0; iter < 3; iter++) {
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

    // v14.0 Outer Pirate Island walking bounds (z > 82 means player is on Outer Island!)
    if (rz > 82.0) {
      const onOuterJetty =
        rx >= OUTER_ISLAND.jettyMinX - 0.1 &&
        rx <= OUTER_ISLAND.jettyMaxX + 0.1 &&
        rz >= OUTER_ISLAND.jettyMinZ &&
        rz <= OUTER_ISLAND.jettyMaxZ + 1.5;
      if (onOuterJetty) {
        rx = Math.max(OUTER_ISLAND.jettyMinX + 0.3, Math.min(OUTER_ISLAND.jettyMaxX - 0.3, rx));
        rz = Math.max(OUTER_ISLAND.jettyMinZ + 0.3, rz);
      } else {
        const dxO = rx - OUTER_ISLAND.x;
        const dzO = rz - OUTER_ISLAND.z;
        const distO = Math.hypot(dxO, dzO);
        const maxR = OUTER_ISLAND.radius - radius;
        if (distO > maxR) {
          const s = maxR / (distO || 1);
          rx = OUTER_ISLAND.x + dxO * s;
          rz = OUTER_ISLAND.z + dzO * s;
        }
      }
      continue;
    }

    // Southern Ocean & Walkable Ocean Fishing Pier corridor (x = -1.5, z ∈ [28, 44.3])
    const onOceanPierApproach = rx >= -3.65 && rx <= 0.65 && rz > 31.2;
    const onOceanPierHead = rx >= -4.85 && rx <= 1.85 && rz >= 41.15;
    if (onOceanPierHead) {
      rx = Math.max(-4.75, Math.min(1.75, rx));
      rz = Math.min(44.2, rz);
    } else if (onOceanPierApproach) {
      rx = Math.max(-3.35, Math.min(0.35, rx));
      rz = Math.min(44.2, rz);
    } else {
      // Sandy shoreline water edge
      if (rz > 31.9) {
        rz = 31.9;
      }
      // Keep within expanded sunlit forest valley boundary on N/E/W
      const radialDist = Math.hypot(rx, rz);
      if (radialDist > MAX_ISLAND_RADIUS) {
        const s = MAX_ISLAND_RADIUS / radialDist;
        rx *= s;
        rz *= s;
      }
    }
  }

  return { x: rx, z: rz };
}

/**
 * v14.0 Ocean navigation collision for the drivable Fishing Motorboat!
 * Keeps the boat in open water (z ∈ [36, 195], x ∈ [-125, 125]), sliding smoothly
 * around the Main Fishing Pier, Lighthouse cliff, and Outer Pirate Island.
 */
export function resolveBoatCollision(x: number, z: number): { x: number; z: number } {
  let rx = Math.max(-125, Math.min(125, x));
  let rz = Math.max(36.2, Math.min(195, z));

  // Main Fishing Pier AABB exclusion (x ∈ [-6.4, 3.3], z ∈ [28, 45.8])
  const pMinX = -6.4;
  const pMaxX = 3.3;
  const pMinZ = 28.0;
  const pMaxZ = 45.8;
  if (rx > pMinX && rx < pMaxX && rz > pMinZ && rz < pMaxZ) {
    const dLeft = rx - pMinX;
    const dRight = pMaxX - rx;
    const dBottom = pMaxZ - rz;
    const m = Math.min(dLeft, dRight, dBottom);
    if (m === dLeft) rx = pMinX;
    else if (m === dRight) rx = pMaxX;
    else rz = pMaxZ;
  }

  // Outer Pirate Island solid circular shore (radius 25.0)
  const dxO = rx - OUTER_ISLAND.x;
  const dzO = rz - OUTER_ISLAND.z;
  const distO = Math.hypot(dxO, dzO);
  const minBoatR = OUTER_ISLAND.radius + 3.4;
  if (distO < minBoatR) {
    const s = minBoatR / (distO || 1);
    rx = OUTER_ISLAND.x + dxO * s;
    rz = OUTER_ISLAND.z + dzO * s;
  }

  return { x: rx, z: rz };
}
