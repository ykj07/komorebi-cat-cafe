import * as THREE from 'three';

/**
 * Maps 2D simulation coordinates (WORLD_WIDTH=1200, WORLD_HEIGHT=780)
 * cleanly onto the 3D diorama ground plane (X, Z).
 */
export const ORIGIN_WX = 620;
export const ORIGIN_WY = 520;
export const PX_PER_UNIT = 34;

export function simTo3D(wx: number, wy: number, y = 0): THREE.Vector3 {
  return new THREE.Vector3(
    (wx - ORIGIN_WX) / PX_PER_UNIT,
    y,
    (wy - ORIGIN_WY) / PX_PER_UNIT,
  );
}

export function world3DToSim(x: number, z: number): { wx: number; wy: number } {
  return {
    wx: x * PX_PER_UNIT + ORIGIN_WX,
    wy: z * PX_PER_UNIT + ORIGIN_WY,
  };
}
