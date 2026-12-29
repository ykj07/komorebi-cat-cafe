import * as THREE from 'three';
import { BRIDGE_CONFIG, getBridgeDeckHeight } from './collision.ts';
import { swapWithHighPolyGLB } from './glbLoader.ts';
import {
  createBirchBarkTexture,
  createPicnicBlanketTexture,
  createRoofBumpTexture,
  createRoofShingleTexture,
  createStoneMasonryTexture,
  createWaterBumpTexture,
  createWaterTexture,
  createWoodBumpTexture,
  createWoodPlankTexture,
} from './textures.ts';

function matte(
  color: THREE.ColorRepresentation,
  roughness = 0.85,
  metalness = 0.04,
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function enableShadows(obj: THREE.Object3D, cast = true, receive = true): void {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = cast;
      child.receiveShadow = receive;
    }
  });
}

/**
 * Builds a custom 3-blade splayed curved grass tuft BufferGeometry
 * (replaces rigid single cones with soft, natural painterly Ghibli meadow tufts).
 */
function createSplayedGrassTuftGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];

  const pushTri = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
  ) => {
    const vA = new THREE.Vector3(...a);
    const vB = new THREE.Vector3(...b);
    const vC = new THREE.Vector3(...c);
    const n = new THREE.Vector3()
      .subVectors(vB, vA)
      .cross(new THREE.Vector3().subVectors(vC, vA))
      .normalize();
    // Push double-sided lighting friendly upward-biased normal
    n.y = Math.max(0.55, Math.abs(n.y));
    n.normalize();
    positions.push(...a, ...b, ...c);
    normals.push(n.x, n.y, n.z, n.x, n.y, n.z, n.x, n.y, n.z);
  };

  const bladeSpecs: Array<[number, number, number, number]> = [
    [0, 0.36, 0.12, 0.08],
    [(Math.PI * 2) / 3 + 0.15, 0.31, 0.13, 0.075],
    [(Math.PI * 4) / 3 - 0.1, 0.28, 0.11, 0.07],
  ];

  for (const [ang, h, lean, halfW] of bladeSpecs) {
    const cos = Math.cos(ang);
    const sin = Math.sin(ang);
    const px = -sin * halfW;
    const pz = cos * halfW;
    const tipX = cos * lean;
    const tipZ = sin * lean;
    const baseOffX = cos * 0.03;
    const baseOffZ = sin * 0.03;

    const p0: [number, number, number] = [baseOffX - px, 0, baseOffZ - pz];
    const p1: [number, number, number] = [baseOffX + px, 0, baseOffZ + pz];
    const p2: [number, number, number] = [tipX, h, tipZ];
    pushTri(p0, p1, p2);
    pushTri(p1, p0, p2);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  return geo;
}

/**
 * Builds a unified continuous 2D Shape for the eastern stream + bulbous lotus pond
 * (zero z-fighting or seam between stream and pond!).
 */
function createRiverPondShape(extraMargin: number): THREE.Shape {
  const m = extraMargin;
  const shape = new THREE.Shape();
  // Coordinates in Shape (x = worldX, y = -worldZ) so rotateX(-PI/2) maps (x, y) -> (x, 0, -y)!
  // Start at northern mountain spring (worldZ = -24.5 -> shapeY = +24.5)
  shape.moveTo(16.6 - m, 24.5 + m);
  // West bank flowing south toward bridge (worldZ = -2.2 -> shapeY = +2.2)
  shape.bezierCurveTo(16.1 - m, 16.0, 16.5 - m, 8.5, 16.4 - m, 2.2);
  // Widen organically into West shore of Lotus Pond (center x=19.6, worldZ=6.4 -> shapeY=-6.4)
  shape.bezierCurveTo(16.2 - m, -1.5, 14.5 - m, -3.2, 14.7 - m, -6.4);
  shape.bezierCurveTo(14.8 - m, -9.8, 16.3 - m, -11.4, 16.6 - m, -14.2);
  // Continue meandering gently to southern island rim (worldZ = +54 -> shapeY = -54)
  shape.bezierCurveTo(16.9 - m, -26.0, 16.4 - m, -40.0, 16.8 - m, -54.0);
  // Bottom edge at southern rim
  shape.lineTo(21.4 + m, -54.0);
  // East bank going back north
  shape.bezierCurveTo(21.1 + m, -40.0, 21.5 + m, -26.0, 21.3 + m, -14.2);
  // Bulbous East shore of Lotus Pond (extends out toward lakeside pier)
  shape.bezierCurveTo(21.6 + m, -11.2, 24.4 + m, -9.6, 24.5 + m, -6.4);
  shape.bezierCurveTo(24.5 + m, -3.2, 22.0 + m, -1.2, 21.4 + m, 2.2);
  // East bank flowing north under bridge up to mountain spring
  shape.bezierCurveTo(21.3 + m, 8.5, 21.7 + m, 16.0, 21.2 + m, 24.5 + m);
  shape.closePath();
  return shape;
}

export interface WorldExpansionRig {
  group: THREE.Group;
  waterTex: THREE.CanvasTexture;
  waterBumpTex: THREE.CanvasTexture;
  waterfallTex: THREE.CanvasTexture;
  lotusGroup: THREE.Group;
  willowGarlands: THREE.Group;
  koiFish: Array<{
    mesh: THREE.Group;
    cx: number;
    cz: number;
    rx: number;
    rz: number;
    speed: number;
    phase: number;
  }>;
  campfireFlames: THREE.Mesh[];
  campfireLight: THREE.PointLight;
  warmLampMats: THREE.MeshStandardMaterial[];
  warmPointLights: THREE.PointLight[];
  update(elapsed: number, dt: number, warmLightIntensity: number): void;
}

/** Build a curved-trunk stylized broadleaf oak or golden-maple tree using CatmullRomCurve3 + TubeGeometry */
function buildBroadleafTree(trunkMat: THREE.Material, palette: string[], seed: number): THREE.Group {
  const g = new THREE.Group();
  const bendX = Math.sin(seed * 2.1) * 0.45;
  const bendZ = Math.cos(seed * 1.7) * 0.38;

  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(bendX * 0.4, 1.35, bendZ * 0.4),
    new THREE.Vector3(bendX, 2.75, bendZ),
  ]);
  const trunk = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.34, 8, false), trunkMat);
  g.add(trunk);

  const rootBase = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.56, 0.65, 8), trunkMat);
  rootBase.position.y = 0.32;
  g.add(rootBase);

  for (let b = 0; b < 2; b++) {
    const dir = b === 0 ? -1 : 1;
    const bCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(bendX * 0.8, 2.25, bendZ * 0.8),
      new THREE.Vector3(bendX + dir * 0.95, 3.2, bendZ + (b === 0 ? 0.35 : -0.35)),
    ]);
    const br = new THREE.Mesh(new THREE.TubeGeometry(bCurve, 6, 0.16, 6, false), trunkMat);
    g.add(br);
  }

  const puffs: Array<[number, number, number, number, number]> = [
    [bendX, 3.9, bendZ, 1.65, 0],
    [bendX - 1.15, 3.35, bendZ + 0.45, 1.25, 1],
    [bendX + 1.15, 3.45, bendZ - 0.35, 1.3, 2],
    [bendX - 0.35, 4.55, bendZ - 0.55, 1.15, 1],
    [bendX + 0.55, 4.4, bendZ + 0.5, 1.05, 0],
  ];
  for (const [px, py, pz, r, pi] of puffs) {
    const leaf = new THREE.Mesh(
      new THREE.IcosahedronGeometry(r, 1),
      matte(palette[pi % palette.length], 0.88),
    );
    leaf.position.set(px, py, pz);
    leaf.rotation.set(seed + pi, seed * 0.7, pi * 0.5);
    g.add(leaf);
  }
  const isAutumn = /^#[cdefCDEF]/.test(palette[0] ?? '');
  swapWithHighPolyGLB(
    g,
    [...g.children],
    isAutumn ? 'maple_tree_hd.glb' : 'oak_tree_hd.glb',
    {
      targetHeight: isAutumn ? 6.1 : 6.4,
      groundAtZero: true,
      centerXZ: true,
      rotY: seed * 1.37,
    },
  );
  return g;
}

/** Build a slender silver-white birch tree (upgraded to HD PBR maple/oak GLB) */
function buildBirchTree(birchMat: THREE.Material, seed: number): THREE.Group {
  const g = new THREE.Group();
  const bend = Math.sin(seed * 3.1) * 0.25;
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(bend * 0.5, 2.1, 0),
    new THREE.Vector3(bend, 4.2, Math.cos(seed) * 0.2),
  ]);
  const trunk = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.19, 8, false), birchMat);
  g.add(trunk);

  const birchGreens = ['#9ac96b', '#b5d979', '#83b560'];
  const clusters: Array<[number, number, number, number]> = [
    [bend, 4.45, 0, 1.18],
    [bend - 0.72, 3.8, 0.35, 0.92],
    [bend + 0.75, 4.05, -0.32, 0.88],
    [bend + 0.15, 5.15, 0.18, 0.82],
  ];
  clusters.forEach(([x, y, z, r], i) => {
    const c = new THREE.Mesh(
      new THREE.IcosahedronGeometry(r, 1),
      matte(birchGreens[i % birchGreens.length], 0.86),
    );
    c.position.set(x, y, z);
    g.add(c);
  });
  swapWithHighPolyGLB(
    g,
    [...g.children],
    seed % 3 === 0 ? 'maple_tree_hd.glb' : 'oak_tree_hd.glb',
    {
      targetHeight: 5.9,
      groundAtZero: true,
      centerXZ: true,
      rotY: seed * 2.1,
    },
  );
  return g;
}

/** Build a multi-tiered evergreen pine tree (upgraded to HD PBR pine_tree_hd.glb) */
function buildPineTree(trunkMat: THREE.Material, seed: number): THREE.Group {
  const g = new THREE.Group();
  const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.38, 1.8, 8), trunkMat);
  tr.position.y = 0.9;
  g.add(tr);

  const m1 = matte(seed % 2 === 0 ? '#467850' : '#528559', 0.9);
  const m2 = matte(seed % 2 === 0 ? '#5c9160' : '#659966', 0.9);
  const tiers: Array<[number, number, number, THREE.Material]> = [
    [1.75, 2.4, 2.25, m1],
    [1.38, 2.1, 3.45, m2],
    [0.98, 1.75, 4.5, m1],
    [0.58, 1.25, 5.35, m2],
  ];
  for (const [r, h, y, m] of tiers) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 8), m);
    cone.position.y = y;
    cone.rotation.y = seed * 0.4;
    g.add(cone);
  }
  swapWithHighPolyGLB(g, [...g.children], 'pine_tree_hd.glb', {
    targetHeight: 6.9,
    groundAtZero: true,
    centerXZ: true,
    rotY: seed * 1.7,
  });
  return g;
}

/** Build a graceful weeping willow with delicate tapered leaf garlands hovering above ground */
function buildWeepingWillow(trunkMat: THREE.Material): { group: THREE.Group; garlands: THREE.Group } {
  const g = new THREE.Group();
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(-0.32, 1.9, 0.22),
    new THREE.Vector3(-0.88, 3.9, 0.48),
  ]);
  const trunk = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.44, 9, false), trunkMat);
  g.add(trunk);

  const crownMat1 = matte('#6ba65c', 0.88);
  const crownMat2 = matte('#82bc6a', 0.88);
  const puffs: Array<[number, number, number, number, THREE.Material]> = [
    [-0.88, 4.65, 0.48, 2.0, crownMat1],
    [-2.1, 4.25, 0.88, 1.4, crownMat2],
    [0.25, 4.35, 0.12, 1.4, crownMat2],
    [-1.0, 5.35, -0.32, 1.32, crownMat1],
    [-0.35, 4.55, 1.35, 1.22, crownMat2],
  ];
  for (const [x, y, z, r, m] of puffs) {
    const p = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), m);
    p.scale.set(1.12, 0.82, 1.12);
    p.position.set(x, y, z);
    g.add(p);
  }

  // Delicate tapered hanging willow leaf garlands hovering gracefully at y = 1.65..3.9
  const garlands = new THREE.Group();
  garlands.position.set(-0.88, 4.05, 0.48);
  const leafTipMat = matte('#8fc972', 0.86);
  const leafMidMat = matte('#74b061', 0.88);
  for (let i = 0; i < 18; i++) {
    const ang = (Math.PI * 2 * i) / 18;
    const rad = 1.55 + (i % 3) * 0.34;
    const strand = new THREE.Group();
    strand.position.set(Math.cos(ang) * rad, 0, Math.sin(ang) * rad);

    // 3 cascading tiny diamond-leaf droplets per garland strand (never touches ground!)
    const drops = 3 + (i % 2);
    for (let d = 0; d < drops; d++) {
      const droplet = new THREE.Mesh(
        new THREE.ConeGeometry(0.11 - d * 0.018, 0.48, 5),
        d % 2 === 0 ? leafMidMat : leafTipMat,
      );
      droplet.rotation.x = Math.PI;
      droplet.position.set(Math.cos(ang) * d * 0.06, -0.35 - d * 0.42, Math.sin(ang) * d * 0.06);
      strand.add(droplet);
    }
    garlands.add(strand);
  }
  g.add(garlands);
  return { group: g, garlands };
}

/** Build a cluster of shoreline cattail reeds (香蒲草) */
function buildReedCluster(seed: number): THREE.Group {
  const g = new THREE.Group();
  const bladeMat = matte('#5c9653', 0.88);
  const headMat = matte('#6e442a', 0.92);
  for (let i = 0; i < 5; i++) {
    const a = (Math.PI * 2 * i) / 5 + seed;
    const h = 0.72 + (i % 3) * 0.24;
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.035, h, 5), bladeMat);
    stalk.position.set(Math.cos(a) * 0.16, h * 0.5, Math.sin(a) * 0.16);
    stalk.rotation.z = Math.cos(a) * 0.18;
    stalk.rotation.x = Math.sin(a) * 0.18;
    g.add(stalk);

    if (i < 2) {
      const cattail = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.16, 4, 6), headMat);
      cattail.position.set(
        Math.cos(a) * (0.16 - 0.14 * h),
        h * 0.92,
        Math.sin(a) * (0.16 + 0.14 * h),
      );
      g.add(cattail);
    }
  }
  return g;
}

/** Build the handcrafted walkable arched wooden footbridge over the eastern stream */
function buildArchedFootbridge(
  woodTex: THREE.CanvasTexture,
  woodBump: THREE.CanvasTexture,
  warmLampMats: THREE.MeshStandardMaterial[],
  warmPointLights: THREE.PointLight[],
): THREE.Group {
  const g = new THREE.Group();
  const { centerX, centerZ, halfSpanX, halfWidthZ } = BRIDGE_CONFIG;

  const plankMat = new THREE.MeshStandardMaterial({
    map: woodTex,
    bumpMap: woodBump,
    bumpScale: 0.04,
    roughness: 0.86,
  });
  const timberMat = matte('#6d4428', 0.9);
  const railMat = matte('#8c5a37', 0.85);

  const plankCount = 18;
  const span = halfSpanX * 2;
  const plankW = span / plankCount;
  for (let i = 0; i < plankCount; i++) {
    const px = centerX - halfSpanX + (i + 0.5) * plankW;
    const py = getBridgeDeckHeight(px);
    const pyNext = getBridgeDeckHeight(px + 0.08);
    const slope = Math.atan2(pyNext - py, 0.08);

    const plank = new THREE.Mesh(
      new THREE.BoxGeometry(plankW - 0.035, 0.14, halfWidthZ * 2 - 0.08),
      plankMat,
    );
    plank.position.set(px, py - 0.07, centerZ);
    plank.rotation.z = slope;
    g.add(plank);
  }

  for (const side of [-1, 1]) {
    const zEdge = centerZ + side * (halfWidthZ - 0.06);
    const beamPts: THREE.Vector3[] = [];
    const railPts: THREE.Vector3[] = [];
    const midRailPts: THREE.Vector3[] = [];
    for (let s = 0; s <= 12; s++) {
      const frac = s / 12;
      const x = centerX - halfSpanX + frac * span;
      const y = getBridgeDeckHeight(x);
      beamPts.push(new THREE.Vector3(x, y - 0.16, zEdge));
      railPts.push(new THREE.Vector3(x, y + 0.98, zEdge));
      midRailPts.push(new THREE.Vector3(x, y + 0.52, zEdge));
    }

    const beamMesh = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(beamPts), 24, 0.12, 8, false),
      timberMat,
    );
    g.add(beamMesh);

    const topRail = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(railPts), 24, 0.075, 8, false),
      railMat,
    );
    g.add(topRail);

    const midRail = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(midRailPts), 24, 0.045, 6, false),
      railMat,
    );
    g.add(midRail);

    for (let k = 0; k <= 6; k++) {
      const frac = k / 6;
      const x = centerX - halfSpanX + frac * span;
      const y = getBridgeDeckHeight(x);
      const isCorner = k === 0 || k === 6;
      const postH = isCorner ? 1.38 : 1.02;
      const postW = isCorner ? 0.18 : 0.1;
      const post = new THREE.Mesh(new THREE.BoxGeometry(postW, postH, postW), timberMat);
      post.position.set(x, y + postH * 0.5 - 0.08, zEdge);
      g.add(post);

      if (isCorner) {
        const lampMat = new THREE.MeshStandardMaterial({
          color: '#ffe5a8',
          emissive: '#ffae42',
          emissiveIntensity: 0.5,
          roughness: 0.38,
        });
        warmLampMats.push(lampMat);
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.18), lampMat);
        lamp.position.set(x, y + 1.42, zEdge);
        g.add(lamp);

        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.14, 4), timberMat);
        cap.rotation.y = Math.PI / 4;
        cap.position.set(x, y + 1.58, zEdge);
        g.add(cap);
      }
    }
  }

  const bridgeLight = new THREE.PointLight('#ffbd61', 0.9, 15, 1.5);
  bridgeLight.position.set(centerX, BRIDGE_CONFIG.baseY + BRIDGE_CONFIG.archHeight + 1.5, centerZ);
  g.add(bridgeLight);
  warmPointLights.push(bridgeLight);

  const stoneMat = matte('#b8ae9e', 0.92);
  for (const endX of [centerX - halfSpanX - 0.25, centerX + halfSpanX + 0.25]) {
    const abut = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.14, halfWidthZ * 2 + 0.2), stoneMat);
    abut.position.set(endX, 0.06, centerZ);
    g.add(abut);
  }

  enableShadows(g, true, true);
  return g;
}

/** Build the complete v5.0 Expanded Sunlit Valley world landmarks, unified river/pond, waterfall spring & instanced flora */
export function buildWorldExpansion(): WorldExpansionRig {
  const group = new THREE.Group();
  const warmLampMats: THREE.MeshStandardMaterial[] = [];
  const warmPointLights: THREE.PointLight[] = [];

  const woodTex = createWoodPlankTexture('#b68153');
  const woodBump = createWoodBumpTexture();
  const roofTex = createRoofShingleTexture();
  const roofBump = createRoofBumpTexture();
  const stoneTex = createStoneMasonryTexture();
  const birchTex = createBirchBarkTexture();
  const waterTex = createWaterTexture();
  const waterBumpTex = createWaterBumpTexture();
  const waterfallTex = createWaterTexture();
  waterfallTex.repeat.set(1.2, 2.4);

  const stoneMat = new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.92 });
  const roofMat = new THREE.MeshStandardMaterial({
    map: roofTex,
    bumpMap: roofBump,
    bumpScale: 0.06,
    roughness: 0.85,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    map: woodTex,
    bumpMap: woodBump,
    bumpScale: 0.04,
    roughness: 0.86,
  });
  const darkTimberMat = matte('#6d4428', 0.9);
  const birchMat = new THREE.MeshStandardMaterial({ map: birchTex, roughness: 0.9 });

  // =========================================================================
  // 1. EAST ZONE: UNIFIED SEAMLESS STREAM + LOTUS POND + MOUNTAIN WATERFALL SPRING
  // =========================================================================
  const waterGroup = new THREE.Group();

  // Unified sandy shoreline rim (0.55 wider than water surface)
  const sandRimShape = createRiverPondShape(0.55);
  const sandRimGeo = new THREE.ShapeGeometry(sandRimShape, 24);
  sandRimGeo.rotateX(-Math.PI / 2);
  const sandRimMesh = new THREE.Mesh(sandRimGeo, matte('#d5c6a3', 0.95));
  sandRimMesh.position.y = 0.02;
  sandRimMesh.receiveShadow = true;
  waterGroup.add(sandRimMesh);

  // Unified deep riverbed beneath translucent water
  const bedShape = createRiverPondShape(-0.08);
  const bedGeo = new THREE.ShapeGeometry(bedShape, 24);
  bedGeo.rotateX(-Math.PI / 2);
  const bedMesh = new THREE.Mesh(bedGeo, matte('#4e6e6c', 0.95));
  bedMesh.position.y = 0.036;
  waterGroup.add(bedMesh);

  // Unified continuous water surface with normalized UV tiling (ZERO overlap seam!)
  const waterShape = createRiverPondShape(0);
  const waterGeo = new THREE.ShapeGeometry(waterShape, 24);
  // Normalize UVs smoothly to world scale so scrolling water texture looks uniform
  const uvAttr = waterGeo.attributes.uv;
  for (let i = 0; i < uvAttr.count; i++) {
    const ux = uvAttr.getX(i);
    const uy = uvAttr.getY(i);
    uvAttr.setXY(i, ux * 0.14, uy * 0.08);
  }
  waterGeo.rotateX(-Math.PI / 2);

  const waterMat = new THREE.MeshStandardMaterial({
    map: waterTex,
    bumpMap: waterBumpTex,
    bumpScale: 0.12,
    color: '#7ed5e8',
    roughness: 0.12,
    metalness: 0.2,
    transparent: true,
    opacity: 0.9,
  });
  const waterSurf = new THREE.Mesh(waterGeo, waterMat);
  waterSurf.position.y = 0.068;
  waterSurf.receiveShadow = true;
  waterGroup.add(waterSurf);

  // Northern Mountain Waterfall Spring Mound at (18.9, -24.8) so the stream emerges naturally in view!
  const springGroup = new THREE.Group();
  springGroup.position.set(18.9, 0, -24.8);
  const cliffMat1 = matte('#8e8c84', 0.93);
  const cliffMat2 = matte('#7b8573', 0.92);
  const mossCapMat = matte('#639957', 0.9);
  const springBoulders: Array<[number, number, number, number, number, number, THREE.Material]> = [
    [0, 1.9, -1.6, 3.6, 2.5, 2.8, cliffMat1],
    [-2.8, 1.2, -0.5, 2.2, 1.7, 2.2, cliffMat2],
    [2.7, 1.3, -0.4, 2.3, 1.8, 2.1, cliffMat2],
    [-1.4, 2.9, -2.1, 2.1, 1.6, 1.8, cliffMat1],
    [1.6, 2.7, -2.0, 2.0, 1.5, 1.9, cliffMat1],
    [0, 3.3, -2.2, 2.4, 0.7, 2.0, mossCapMat],
  ];
  for (const [bx, by, bz, sx, sy, sz, mat] of springBoulders) {
    const b = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 1), mat);
    b.scale.set(sx, sy, sz);
    b.position.set(bx, by, bz);
    springGroup.add(b);
  }
  // Cascading animated waterfall sheet flowing down into the stream head
  const fallMat = new THREE.MeshStandardMaterial({
    map: waterfallTex,
    color: '#b8f0fa',
    emissive: '#58b3c9',
    emissiveIntensity: 0.22,
    roughness: 0.14,
    transparent: true,
    opacity: 0.9,
  });
  const fallSheet = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.45, 2.85, 12, 1, true, -0.7, 1.4), fallMat);
  fallSheet.position.set(0, 1.38, 0.55);
  fallSheet.rotation.x = 0.24;
  springGroup.add(fallSheet);

  // White frothy waterfall splash foam ring at base of cascade
  const foamMat = matte('#eefbff', 0.65);
  for (let f = 0; f < 6; f++) {
    const foam = new THREE.Mesh(new THREE.SphereGeometry(0.42 + (f % 2) * 0.15, 8, 8), foamMat);
    foam.scale.set(1.2, 0.4, 1.0);
    foam.position.set(-1.1 + f * 0.44, 0.14, 1.45 + (f % 2) * 0.24);
    springGroup.add(foam);
  }
  enableShadows(springGroup, true, true);

  // Softly rising & drifting 3D waterfall mist puffs at the plunge pool
  const waterfallMistPuffs: THREE.Mesh[] = [];
  for (let m = 0; m < 4; m++) {
    const mistMat = new THREE.MeshStandardMaterial({
      color: '#f2fcff',
      roughness: 1,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.55 + (m % 2) * 0.14, 10, 8), mistMat);
    puff.position.set((m - 1.5) * 0.45, 0.45, 1.55);
    springGroup.add(puff);
    waterfallMistPuffs.push(puff);
  }
  waterGroup.add(springGroup);

  // Mossy river boulders & cattail reed clusters lining both banks
  const rockMat1 = matte('#9c9a92', 0.92);
  const rockMat2 = matte('#828b78', 0.92);
  const bankRocks: Array<[number, number, number]> = [
    [16.0, -21.0, 0.78],
    [21.9, -18.5, 0.85],
    [15.8, -13.0, 0.72],
    [21.8, -10.5, 0.82],
    [15.9, -6.5, 0.66],
    [22.1, -6.0, 0.76],
    [15.9, 1.4, 0.68],
    [22.4, 1.8, 0.74],
    [14.4, 6.2, 0.88],
    [15.9, 10.6, 0.72],
    [23.3, 10.8, 0.68],
    [24.4, 5.2, 0.82],
    [16.3, 16.2, 0.75],
    [21.8, 17.8, 0.8],
    [16.5, 24.5, 0.85],
    [21.7, 26.5, 0.78],
  ];
  bankRocks.forEach(([rx, rz, rr], idx) => {
    const rockHolder = new THREE.Group();
    rockHolder.position.set(rx, -0.05, rz);
    rockHolder.scale.set(1.18, 0.52, 1.18);
    const rock = new THREE.Mesh(
      new THREE.DodecahedronGeometry(rr, 1),
      idx % 2 === 0 ? rockMat1 : rockMat2,
    );
    rock.scale.set(1.25, 0.58, 1.05);
    rock.position.y = rr * 0.24;
    rock.rotation.y = idx * 1.1;
    rock.castShadow = true;
    rock.receiveShadow = true;
    rockHolder.add(rock);
    swapWithHighPolyGLB(rockHolder, [rock], 'rock_hd.glb', {
      targetMaxDim: rr * 2.15,
      groundAtZero: true,
      centerXZ: true,
      rotY: idx * 1.35,
    });
    waterGroup.add(rockHolder);
  });

  // v10.0 Lush blooming hydrangea shrubs & Japanese stone lanterns along the creek & courtyard
  const hydrangeaSpots: Array<[number, number, number]> = [
    [14.2, -5.2, 1.45],
    [14.6, 2.2, 1.35],
    [23.2, -3.5, 1.5],
    [-12.2, -8.8, 1.4],
    [9.8, -6.4, 1.35],
    [-9.6, 9.2, 1.3],
  ];
  hydrangeaSpots.forEach(([hx, hz, hs], idx) => {
    const hGroup = new THREE.Group();
    hGroup.position.set(hx, 0, hz);
    swapWithHighPolyGLB(hGroup, [], 'hydrangea_hd.glb', {
      targetMaxDim: hs,
      groundAtZero: true,
      centerXZ: true,
      rotY: idx * 1.2,
    });
    waterGroup.add(hGroup);
  });

  const lanternSpots: Array<[number, number]> = [
    [13.8, -1.8],
    [13.8, 2.6],
    [23.4, -1.8],
    [-5.2, 10.6],
  ];
  lanternSpots.forEach(([lx, lz], idx) => {
    const lGroup = new THREE.Group();
    lGroup.position.set(lx, 0, lz);
    swapWithHighPolyGLB(lGroup, [], 'lantern_hd.glb', {
      targetHeight: 1.95,
      groundAtZero: true,
      centerXZ: true,
      rotY: idx * 0.8,
    });
    const lGlow = new THREE.PointLight('#ffca76', 0.75, 11, 1.6);
    lGlow.position.set(0, 1.45, 0);
    lGroup.add(lGlow);
    warmPointLights.push(lGlow);
    waterGroup.add(lGroup);
  });

  // v10.2 Scenic wooden park benches overlooking the lotus pond & southern meadow
  const benchSpots: Array<[number, number, number]> = [
    [12.6, 8.2, Math.PI * 0.52],
    [-4.2, 22.8, 0.15],
  ];
  benchSpots.forEach(([bx, bz, rotY]) => {
    const bGroup = new THREE.Group();
    bGroup.position.set(bx, 0, bz);
    swapWithHighPolyGLB(bGroup, [], 'garden_bench_hd.glb', {
      targetMaxDim: 2.35,
      groundAtZero: true,
      centerXZ: true,
      rotY,
    });
    waterGroup.add(bGroup);
  });

  // v11.0 Expanded Outer Island Groves (Western Highlands, Northern Ridge, Eastern Maple Woods)
  const outerTrees: Array<[number, number, 'pine' | 'oak' | 'maple', number]> = [
    [-46, -18, 'pine', 7.4],
    [-48, -4, 'maple', 6.8],
    [-45, 14, 'oak', 7.0],
    [-34, -36, 'pine', 7.6],
    [-18, -44, 'maple', 6.8],
    [4, -45, 'oak', 7.2],
    [28, -40, 'pine', 7.5],
    [44, -22, 'maple', 6.9],
    [47, -4, 'maple', 7.1],
    [44, 14, 'oak', 6.8],
    [38, 22, 'pine', 7.2],
    [-36, 22, 'pine', 6.9],
  ];
  outerTrees.forEach(([tx, tz, kind, h], idx) => {
    const tGroup = new THREE.Group();
    tGroup.position.set(tx, 0, tz);
    const glb =
      kind === 'pine'
        ? 'pine_tree_hd.glb'
        : kind === 'maple'
          ? 'maple_tree_hd.glb'
          : 'oak_tree_hd.glb';
    swapWithHighPolyGLB(tGroup, [], glb, {
      targetHeight: h,
      groundAtZero: true,
      centerXZ: true,
      rotY: idx * 1.4,
    });
    waterGroup.add(tGroup);
  });

  // v12.0 Mega-Island Outer Groves (NW Sakura Pine Forest, NE Maple Canyon, SW & SE Coastal Groves)
  const megaIslandTrees: Array<[number, number, string, number]> = [
    [-58, -32, 'sakura_tree_hd.glb', 6.8],
    [-62, -16, 'pine_tree_hd.glb', 8.2],
    [-58, 6, 'oak_tree_hd.glb', 7.4],
    [-52, 22, 'palm_tree_hd.glb', 7.2],
    [-42, -52, 'pine_tree_hd.glb', 8.4],
    [-22, -58, 'sakura_tree_hd.glb', 6.9],
    [14, -58, 'maple_tree_hd.glb', 7.6],
    [38, -52, 'pine_tree_hd.glb', 8.0],
    [56, -34, 'maple_tree_hd.glb', 7.8],
    [62, -14, 'oak_tree_hd.glb', 7.5],
    [58, 8, 'maple_tree_hd.glb', 7.2],
    [50, 22, 'palm_tree_hd.glb', 7.4],
  ];
  megaIslandTrees.forEach(([tx, tz, glb, h], idx) => {
    const tGroup = new THREE.Group();
    tGroup.position.set(tx, 0, tz);
    swapWithHighPolyGLB(tGroup, [], glb, {
      targetHeight: h,
      groundAtZero: true,
      centerXZ: true,
      rotY: idx * 1.15,
    });
    waterGroup.add(tGroup);
  });

  // v12.0 Lush HD Forest Ferns, Blooming Rose Bushes, Mossy Fallen Logs & Outdoor Picnic Tables
  const fernSpots: Array<[number, number, number]> = [
    [-14.5, -15.2, 1.35],
    [-18.8, -6.4, 1.25],
    [-26.5, -14.0, 1.5],
    [-32.0, 4.5, 1.4],
    [14.2, -12.8, 1.3],
    [24.2, -12.5, 1.45],
    [29.0, 2.5, 1.35],
    [34.5, -18.0, 1.55],
    [-6.5, -24.5, 1.4],
    [8.2, -23.0, 1.35],
    [-42.0, -10.0, 1.6],
    [40.0, -4.0, 1.55],
    [-22.0, 16.5, 1.3],
    [13.5, 15.0, 1.25],
  ];
  fernSpots.forEach(([fx, fz, fs], idx) => {
    const g = new THREE.Group();
    g.position.set(fx, 0, fz);
    swapWithHighPolyGLB(g, [], 'fern_hd.glb', {
      targetMaxDim: fs,
      groundAtZero: true,
      centerXZ: true,
      rotY: idx * 1.3,
    });
    waterGroup.add(g);
  });

  const roseSpots: Array<[number, number, number]> = [
    [-7.8, -4.8, 1.25],
    [11.4, 4.4, 1.3],
    [-11.8, 5.2, 1.25],
    [13.6, -7.2, 1.35],
    [-5.2, -13.2, 1.3],
    [26.0, 12.2, 1.35],
    [-20.5, -20.5, 1.4],
    [32.0, 14.0, 1.4],
  ];
  roseSpots.forEach(([rx, rz, rs], idx) => {
    const g = new THREE.Group();
    g.position.set(rx, 0, rz);
    swapWithHighPolyGLB(g, [], 'rose_bush_hd.glb', {
      targetMaxDim: rs,
      groundAtZero: true,
      centerXZ: true,
      rotY: idx * 1.1,
    });
    waterGroup.add(g);
  });

  const logSpots: Array<[number, number, number]> = [
    [-29.0, -18.5, 0.45],
    [-44.0, 4.0, 1.2],
    [33.5, -15.5, -0.6],
    [44.0, 11.5, 0.85],
    [-16.0, -34.0, 0.25],
  ];
  logSpots.forEach(([lx, lz, rotY]) => {
    const g = new THREE.Group();
    g.position.set(lx, 0, lz);
    swapWithHighPolyGLB(g, [], 'fallen_log_hd.glb', {
      targetMaxDim: 3.6,
      groundAtZero: true,
      centerXZ: true,
      rotY,
    });
    waterGroup.add(g);
  });

  const picnicSpots: Array<[number, number, number]> = [
    [-22.5, 11.5, 0.2],
    [31.5, 6.5, -0.35],
    [-16.5, -28.0, 0.1],
    [12.0, 23.5, -0.15],
  ];
  picnicSpots.forEach(([px, pz, rotY]) => {
    const g = new THREE.Group();
    g.position.set(px, 0, pz);
    swapWithHighPolyGLB(g, [], 'picnic_table_hd.glb', {
      targetMaxDim: 2.85,
      groundAtZero: true,
      centerXZ: true,
      rotY,
    });
    waterGroup.add(g);
  });

  // v12.0 Lush Instanced 3D Meadow Grass Tufts (340) & Colorful Wildflower Blooms (140)
  {
    const tuftGeo = createSplayedGrassTuftGeometry();
    const tuftMat = new THREE.MeshStandardMaterial({
      color: '#6ea856',
      roughness: 0.88,
      side: THREE.DoubleSide,
    });
    const outerGrassInst = new THREE.InstancedMesh(tuftGeo, tuftMat, 340);
    const dObj = new THREE.Object3D();
    const cTmp = new THREE.Color();
    const gPal = ['#72ad58', '#80ba61', '#5f9a4b', '#8dc46a'];
    let gIdx = 0;
    for (let i = 0; i < 600 && gIdx < 340; i++) {
      const ang = i * 2.39996;
      const rad = 11.5 + Math.sqrt(i / 600) * 56;
      const gx = Math.cos(ang) * rad;
      const gz = Math.sin(ang) * rad;
      if (gz > 24.5) continue;
      if (gx > -6.5 && gx < 10.5 && gz > -9.5 && gz < 7.0) continue;
      if (gx > 14.5 && gx < 23.5) continue;
      dObj.position.set(gx, 0.02, gz);
      dObj.rotation.set(0, (i * 1.7) % (Math.PI * 2), 0);
      const sc = 0.75 + (i % 5) * 0.14;
      dObj.scale.set(sc, sc * (0.85 + (i % 3) * 0.18), sc);
      dObj.updateMatrix();
      outerGrassInst.setMatrixAt(gIdx, dObj.matrix);
      cTmp.set(gPal[i % gPal.length]);
      outerGrassInst.setColorAt(gIdx, cTmp);
      gIdx++;
    }
    outerGrassInst.count = gIdx;
    outerGrassInst.instanceMatrix.needsUpdate = true;
    if (outerGrassInst.instanceColor) outerGrassInst.instanceColor.needsUpdate = true;
    outerGrassInst.receiveShadow = true;
    waterGroup.add(outerGrassInst);

    const outerFlowerGeo = new THREE.DodecahedronGeometry(0.11, 0);
    const outerFlowerMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7 });
    const outerFlowerInst = new THREE.InstancedMesh(outerFlowerGeo, outerFlowerMat, 140);
    const flowerColors = ['#fff7d6', '#ffd1dc', '#ffe066', '#d8b4f8', '#9be0ff'];
    let fIdx = 0;
    for (let i = 0; i < 320 && fIdx < 140; i++) {
      const ang = i * 2.39996 + 0.7;
      const rad = 12.0 + Math.sqrt(i / 320) * 50;
      const fx = Math.cos(ang) * rad;
      const fz = Math.sin(ang) * rad;
      if (fz > 23.5) continue;
      if (fx > -6.5 && fx < 10.5 && fz > -9.5 && fz < 7.0) continue;
      if (fx > 14.5 && fx < 23.5) continue;
      dObj.position.set(fx, 0.12, fz);
      dObj.rotation.set(i * 0.4, i * 0.9, 0);
      const sc = 0.7 + (i % 4) * 0.16;
      dObj.scale.set(sc, sc * 0.65, sc);
      dObj.updateMatrix();
      outerFlowerInst.setMatrixAt(fIdx, dObj.matrix);
      cTmp.set(flowerColors[i % flowerColors.length]);
      outerFlowerInst.setColorAt(fIdx, cTmp);
      fIdx++;
    }
    outerFlowerInst.count = fIdx;
    outerFlowerInst.instanceMatrix.needsUpdate = true;
    if (outerFlowerInst.instanceColor) outerFlowerInst.instanceColor.needsUpdate = true;
    waterGroup.add(outerFlowerInst);
  }

  const reedSpots: Array<[number, number]> = [
    [16.2, -25.2],
    [21.6, -24.0],
    [15.9, -16.5],
    [21.8, -14.2],
    [15.2, 3.2],
    [14.8, 8.8],
    [23.6, 3.2],
    [16.4, 13.8],
    [21.6, 14.5],
    [16.6, 21.5],
    [21.4, 22.8],
  ];
  reedSpots.forEach(([rx, rz], idx) => {
    const rc = buildReedCluster(idx * 1.3);
    rc.position.set(rx, 0, rz);
    waterGroup.add(rc);
  });

  // Floating 3D Lily Pads & Multi-Petal Lotus Flowers
  const lotusGroup = new THREE.Group();
  const padMat = matte('#4d9655', 0.78);
  const pinkPetalMat = matte('#f7a4be', 0.75);
  const creamPetalMat = matte('#fff5e4', 0.75);
  const lotusSpots: Array<[number, number, number, boolean]> = [
    [18.2, 5.2, 0.62, true],
    [20.8, 7.6, 0.7, true],
    [21.6, 4.6, 0.52, false],
    [17.6, 7.9, 0.56, true],
    [19.4, 9.2, 0.48, false],
    [18.5, -7.8, 0.5, false],
    [19.2, -10.5, 0.58, true],
    [18.7, -19.2, 0.52, true],
  ];
  lotusSpots.forEach(([lx, lz, lr, hasFlower], idx) => {
    const padWrap = new THREE.Group();
    padWrap.position.set(lx, 0.088, lz);
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(lr, lr, 0.035, 16, 1, false, 0.25, Math.PI * 1.82),
      padMat,
    );
    pad.rotation.y = idx * 1.3;
    padWrap.add(pad);

    if (hasFlower) {
      const fMat = idx % 2 === 0 ? pinkPetalMat : creamPetalMat;
      for (let p = 0; p < 6; p++) {
        const a = (Math.PI * 2 * p) / 6;
        const pet = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 5), fMat);
        pet.position.set(Math.cos(a) * 0.14, 0.14, Math.sin(a) * 0.14);
        pet.rotation.z = -Math.cos(a) * 0.55;
        pet.rotation.x = Math.sin(a) * 0.55;
        padWrap.add(pet);
      }
      const center = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), matte('#ffd85e', 0.6));
      center.position.y = 0.14;
      padWrap.add(center);
    }
    lotusGroup.add(padWrap);
  });
  waterGroup.add(lotusGroup);

  // Two animated 3D Koi Fish swimming gracefully in the lotus pond!
  const koiFish: WorldExpansionRig['koiFish'] = [];
  const koiSpecs = [
    { color: '#f06d38', spot: '#fff7eb', cx: 19.6, cz: 6.4, rx: 2.5, rz: 2.1, speed: 0.55, phase: 0 },
    { color: '#f5b83d', spot: '#fff8e0', cx: 19.4, cz: 6.0, rx: 1.8, rz: 2.6, speed: -0.46, phase: 2.4 },
  ];
  for (const ks of koiSpecs) {
    const fg = new THREE.Group();
    const fBody = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), matte(ks.color, 0.4));
    fBody.scale.set(0.7, 0.65, 2.0);
    fg.add(fBody);
    const fSpot = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), matte(ks.spot, 0.4));
    fSpot.position.set(0, 0.06, 0.08);
    fg.add(fSpot);
    const fTail = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.28, 4), matte(ks.color, 0.45));
    fTail.rotation.x = -Math.PI / 2;
    fTail.position.z = -0.38;
    fg.add(fTail);
    fg.position.set(ks.cx, 0.055, ks.cz);
    waterGroup.add(fg);
    koiFish.push({
      mesh: fg,
      cx: ks.cx,
      cz: ks.cz,
      rx: ks.rx,
      rz: ks.rz,
      speed: ks.speed,
      phase: ks.phase,
    });
  }
  group.add(waterGroup);

  // Handcrafted Walkable Arched Wooden Footbridge
  group.add(buildArchedFootbridge(woodTex, woodBump, warmLampMats, warmPointLights));

  // Lakeside Wooden Viewing Pier & Cozy Bench on East Shore (25.4, 8.8)
  const pierGroup = new THREE.Group();
  pierGroup.position.set(25.4, 0, 8.8);
  const pierDeck = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.22, 3.8), woodMat);
  pierDeck.position.y = 0.11;
  pierGroup.add(pierDeck);
  for (const px of [-1.9, 1.9]) {
    for (const pz of [-1.7, 1.7]) {
      const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.6, 8), darkTimberMat);
      piling.position.set(px, 0.3, pz);
      pierGroup.add(piling);
    }
  }
  const benchSeat = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.12, 2.3), woodMat);
  benchSeat.position.set(1.25, 0.65, 0);
  pierGroup.add(benchSeat);
  const benchBack = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.56, 2.3), darkTimberMat);
  benchBack.position.set(1.58, 0.96, 0);
  benchBack.rotation.z = -0.14;
  pierGroup.add(benchBack);
  for (const bz of [-0.95, 0.95]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.45, 0.14), darkTimberMat);
    leg.position.set(1.25, 0.42, bz);
    pierGroup.add(leg);
  }
  // Cozy Fishing Dock Details: Hanging Timber Lantern Post, Tackle Bucket & Leaning Bamboo Rod!
  const lampPost = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.5, 8), darkTimberMat);
  lampPost.position.set(-1.65, 1.35, -1.55);
  pierGroup.add(lampPost);
  const lampArm = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.08, 0.08), darkTimberMat);
  lampArm.position.set(-1.38, 2.48, -1.55);
  pierGroup.add(lampArm);
  const dockLampMat = new THREE.MeshStandardMaterial({
    color: '#ffe5a8',
    emissive: '#ffb245',
    emissiveIntensity: 0.65,
    roughness: 0.35,
  });
  warmLampMats.push(dockLampMat);
  const dockBulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), dockLampMat);
  dockBulb.scale.y = 1.25;
  dockBulb.position.set(-1.12, 2.24, -1.55);
  pierGroup.add(dockBulb);
  const dockLight = new THREE.PointLight('#ffc068', 0.9, 14, 1.5);
  dockLight.position.set(-1.12, 2.1, -1.55);
  pierGroup.add(dockLight);
  warmPointLights.push(dockLight);

  const tackleBucket = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.38, 10), woodMat);
  tackleBucket.position.set(-1.45, 0.4, 1.25);
  pierGroup.add(tackleBucket);
  const bambooRod = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.04, 2.6, 6), matte('#c7a45a', 0.78));
  bambooRod.position.set(-1.75, 1.15, 0.65);
  bambooRod.rotation.z = 0.62;
  pierGroup.add(bambooRod);

  enableShadows(pierGroup, true, true);
  group.add(pierGroup);

  // Graceful Weeping Willow by the East Bridge Bank -> 19,652-tri PBR willow_tree_hd.glb!
  const { group: willowGroup, garlands: willowGarlands } = buildWeepingWillow(matte('#6a4c35', 0.94));
  willowGroup.position.set(26.8, 0, -0.2);
  enableShadows(willowGroup, true, true);
  swapWithHighPolyGLB(willowGroup, [...willowGroup.children], 'willow_tree_hd.glb', {
    targetHeight: 7.4,
    groundAtZero: true,
    centerXZ: true,
    castShadow: false,
    receiveShadow: true,
  });
  group.add(willowGroup);

  // =========================================================================
  // 2. WEST GARDEN VILLAGE: STONE WATER WELL, POTTING BENCH & SPLIT-RAIL FENCE
  // =========================================================================
  const wellGroup = new THREE.Group();
  wellGroup.position.set(-20.6, 0, -1.8);
  const wellWall = new THREE.Mesh(new THREE.CylinderGeometry(1.32, 1.42, 1.15, 16), stoneMat);
  wellWall.position.y = 0.58;
  wellGroup.add(wellWall);
  const wellWater = new THREE.Mesh(new THREE.CircleGeometry(1.06, 16), matte('#4c9cb5', 0.2, 0.12));
  wellWater.rotation.x = -Math.PI / 2;
  wellWater.position.y = 1.02;
  wellGroup.add(wellWater);
  const wellRim = new THREE.Mesh(new THREE.TorusGeometry(1.22, 0.16, 8, 18), matte('#d4cbbd', 0.9));
  wellRim.rotation.x = Math.PI / 2;
  wellRim.position.y = 1.18;
  wellGroup.add(wellRim);
  for (const wx of [-1.18, 1.18]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.45, 0.2), darkTimberMat);
    post.position.set(wx, 2.2, 0);
    wellGroup.add(post);
  }
  const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 2.3, 10), woodMat);
  roller.rotation.z = Math.PI / 2;
  roller.position.y = 2.55;
  wellGroup.add(roller);
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.9, 6), matte('#c9b28a', 0.95));
  rope.position.y = 2.08;
  wellGroup.add(rope);
  const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.2, 0.36, 10), woodMat);
  bucket.position.y = 1.56;
  wellGroup.add(bucket);
  for (const side of [-1, 1]) {
    const slope = new THREE.Mesh(new THREE.BoxGeometry(3.05, 0.16, 1.45), roofMat);
    slope.position.set(0, 3.62, side * 0.56);
    slope.rotation.x = side * 0.58;
    wellGroup.add(slope);
  }
  enableShadows(wellGroup, true, true);
  swapWithHighPolyGLB(wellGroup, [...wellGroup.children], 'wishing_well_hd.glb', {
    targetHeight: 4.3,
    groundAtZero: true,
    centerXZ: true,
  });
  group.add(wellGroup);

  const benchGroup = new THREE.Group();
  benchGroup.position.set(-19.5, 0, 4.8);
  benchGroup.rotation.y = 0.28;
  const tableTop = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.14, 1.15), woodMat);
  tableTop.position.y = 1.05;
  benchGroup.add(tableTop);
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.1, 0.95), woodMat);
  shelf.position.y = 0.38;
  benchGroup.add(shelf);
  for (const bx of [-1.05, 1.05]) {
    for (const bz of [-0.46, 0.46]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.05, 0.14), darkTimberMat);
      leg.position.set(bx, 0.52, bz);
      benchGroup.add(leg);
    }
  }
  const backPanel = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.92, 0.1), darkTimberMat);
  backPanel.position.set(0, 1.54, -0.52);
  benchGroup.add(backPanel);
  const potMat = matte('#c96b48', 0.85);
  for (let p = 0; p < 3; p++) {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.13, 0.26, 10), potMat);
    pot.position.set(-0.78 + p * 0.42, 1.25, -0.1);
    benchGroup.add(pot);
    if (p < 2) {
      const plant = new THREE.Mesh(new THREE.DodecahedronGeometry(0.17, 0), matte('#5ea35c', 0.85));
      plant.position.set(-0.78 + p * 0.42, 1.46, -0.1);
      benchGroup.add(plant);
    }
  }
  const canBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.2, 0.32, 12),
    matte('#c98548', 0.38, 0.52),
  );
  canBody.position.set(0.68, 1.28, 0.12);
  benchGroup.add(canBody);
  enableShadows(benchGroup, true, true);
  group.add(benchGroup);

  // =========================================================================
  // 3. SOUTH ZONE: ENTRANCE PERGOLA ARCHWAY, CAMPFIRE & PICNIC MEADOW
  // =========================================================================
  const pathStoneMat = matte('#d5c7ad', 0.92);
  const walkwayStones: Array<[number, number, number]> = [
    [-0.5, 9.2, 0.92],
    [-0.7, 11.4, 0.88],
    [-0.4, 13.6, 0.94],
    [-0.5, 15.8, 1.02],
    [-0.6, 18.2, 0.92],
    [-0.5, 20.6, 0.84],
    [10.8, -1.6, 0.72],
    [12.8, -2.0, 0.76],
    [24.2, -1.8, 0.75],
    [25.6, 1.4, 0.72],
    [25.5, 4.4, 0.75],
    [-5.8, -9.8, 0.76],
    [-7.2, -12.2, 0.78],
    [-8.2, -14.2, 0.82],
  ];
  for (const [sx, sz, sr] of walkwayStones) {
    const st = new THREE.Mesh(new THREE.CylinderGeometry(sr, sr * 1.06, 0.09, 10), pathStoneMat);
    st.position.set(sx, 0.045, sz);
    st.receiveShadow = true;
    group.add(st);
  }

  // Handcrafted Vine-Covered Entrance Pergola Archway at (-0.5, 15.8)
  const pergola = new THREE.Group();
  pergola.position.set(-0.5, 0, 15.8);
  for (const px of [-2.6, 2.6]) {
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.55, 0.62), stoneMat);
    base.position.set(px, 0.28, 0);
    pergola.add(base);
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.36, 4.25, 0.36), darkTimberMat);
    col.position.set(px, 2.42, 0);
    pergola.add(col);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.1, 0.1), darkTimberMat);
    arm.position.set(px + (px < 0 ? 0.32 : -0.32), 3.25, 0);
    pergola.add(arm);
    const lMat = new THREE.MeshStandardMaterial({
      color: '#ffe5a8',
      emissive: '#ffb045',
      emissiveIntensity: 0.55,
      roughness: 0.35,
    });
    warmLampMats.push(lMat);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), lMat);
    bulb.scale.y = 1.25;
    bulb.position.set(px + (px < 0 ? 0.52 : -0.52), 2.98, 0);
    pergola.add(bulb);
  }
  const mainBeam = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.34, 0.38), darkTimberMat);
  mainBeam.position.set(0, 4.58, 0);
  pergola.add(mainBeam);
  for (let r = -3; r <= 3; r++) {
    const rafter = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 1.55), woodMat);
    rafter.position.set(r * 0.92, 4.86, 0);
    pergola.add(rafter);
  }
  // Raised ivy crown so the hanging welcome board stays 100% unobstructed!
  const ivyMat = matte('#539453', 0.88);
  const roseMat = matte('#f0829c', 0.8);
  for (let i = 0; i < 12; i++) {
    const ix = -2.7 + i * 0.49;
    const iy = i === 0 || i === 11 ? 3.85 : 5.05 + Math.sin(i) * 0.12;
    const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36 + (i % 2) * 0.1, 1), ivyMat);
    puff.position.set(ix, iy, (i % 2 === 0 ? 1 : -1) * 0.28);
    pergola.add(puff);
    if (i % 2 === 1) {
      const rose = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), roseMat);
      rose.position.set(ix, iy + 0.12, 0.48);
      pergola.add(rose);
    }
  }
  // Crisp unobstructed hanging welcome board ("日光小筑") with twin brass rods
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 320;
  signCanvas.height = 100;
  const sctx = signCanvas.getContext('2d');
  if (sctx) {
    sctx.fillStyle = '#f8ecd4';
    sctx.fillRect(0, 0, 320, 100);
    sctx.strokeStyle = '#7d5030';
    sctx.lineWidth = 8;
    sctx.strokeRect(4, 4, 312, 92);
    sctx.fillStyle = '#5e3a22';
    sctx.font = '700 44px "Noto Serif SC", Georgia, serif';
    sctx.textAlign = 'center';
    sctx.textBaseline = 'middle';
    sctx.fillText('日 光 小 筑', 160, 52);
  }
  const welcomeTex = new THREE.CanvasTexture(signCanvas);
  welcomeTex.colorSpace = THREE.SRGBColorSpace;
  const welcomeBoard = new THREE.Mesh(
    new THREE.BoxGeometry(2.35, 0.74, 0.12),
    new THREE.MeshStandardMaterial({ map: welcomeTex, roughness: 0.82 }),
  );
  welcomeBoard.position.set(0, 3.68, 0);
  pergola.add(welcomeBoard);
  for (const rx of [-0.85, 0.85]) {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.56, 6), darkTimberMat);
    rod.position.set(rx, 4.25, 0);
    pergola.add(rod);
  }
  const pergLight = new THREE.PointLight('#ffbd61', 0.9, 16, 1.5);
  pergLight.position.set(0, 3.4, 0.5);
  pergola.add(pergLight);
  warmPointLights.push(pergLight);
  enableShadows(pergola, true, true);
  group.add(pergola);

  // Cozy Campfire Circle on Southwest Meadow (-10.5, 15.2)
  const campGroup = new THREE.Group();
  campGroup.position.set(-10.5, 0, 15.2);
  for (let i = 0; i < 10; i++) {
    const a = (Math.PI * 2 * i) / 10;
    const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), rockMat1);
    stone.scale.set(1.2, 0.7, 1.0);
    stone.position.set(Math.cos(a) * 1.05, 0.16, Math.sin(a) * 1.05);
    campGroup.add(stone);
  }
  const emberBed = new THREE.Mesh(
    new THREE.CylinderGeometry(0.85, 0.92, 0.1, 14),
    new THREE.MeshStandardMaterial({
      color: '#4a2618',
      emissive: '#d94d1e',
      emissiveIntensity: 0.85,
      roughness: 0.9,
    }),
  );
  emberBed.position.y = 0.06;
  campGroup.add(emberBed);

  for (let i = 0; i < 4; i++) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 1.15, 7), darkTimberMat);
    log.rotation.z = Math.PI / 2 - 0.35;
    log.rotation.y = (Math.PI * i) / 2;
    log.position.y = 0.25;
    campGroup.add(log);
  }

  const campfireFlames: THREE.Mesh[] = [];
  const flameSpecs: Array<[number, number, number, number, string]> = [
    [0, 0.52, 0, 0.34, '#ff6b2b'],
    [-0.14, 0.44, 0.12, 0.24, '#ffa438'],
    [0.14, 0.48, -0.1, 0.22, '#ffd859'],
  ];
  for (const [fx, fy, fz, fr, col] of flameSpecs) {
    const fMat = new THREE.MeshStandardMaterial({
      color: col,
      emissive: col,
      emissiveIntensity: 1.5,
      roughness: 0.3,
    });
    const flame = new THREE.Mesh(new THREE.ConeGeometry(fr, fr * 2.4, 7), fMat);
    flame.position.set(fx, fy, fz);
    campGroup.add(flame);
    campfireFlames.push(flame);
  }
  const campfireLight = new THREE.PointLight('#ff9242', 1.8, 18, 1.4);
  campfireLight.position.set(0, 1.25, 0);
  campGroup.add(campfireLight);

  const logBench1 = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 2.7, 10), woodMat);
  logBench1.rotation.x = Math.PI / 2;
  logBench1.position.set(-2.5, 0.3, 0);
  campGroup.add(logBench1);

  const logBench2 = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 2.6, 10), woodMat);
  logBench2.rotation.z = Math.PI / 2;
  logBench2.position.set(0, 0.3, 2.9);
  campGroup.add(logBench2);

  enableShadows(campGroup, true, true);
  group.add(campGroup);

  // Sunlit Gingham Picnic Meadow at (+9.2, 15.5)
  const picnicGroup = new THREE.Group();
  picnicGroup.position.set(9.2, 0, 15.5);
  const blanketTex = createPicnicBlanketTexture();
  const blanket = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 0.04, 3.0),
    new THREE.MeshStandardMaterial({ map: blanketTex, roughness: 0.92 }),
  );
  blanket.position.y = 0.03;
  blanket.rotation.y = -0.18;
  blanket.receiveShadow = true;
  picnicGroup.add(blanket);

  const basket = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.56, 0.68), matte('#c28c53', 0.9));
  basket.position.set(1.0, 0.31, -0.6);
  basket.rotation.y = 0.3;
  picnicGroup.add(basket);
  const basketHandle = new THREE.Mesh(
    new THREE.TorusGeometry(0.34, 0.04, 6, 14, Math.PI),
    darkTimberMat,
  );
  basketHandle.position.set(1.0, 0.58, -0.6);
  basketHandle.rotation.y = 0.3;
  picnicGroup.add(basketHandle);

  const teapot = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), matte('#fff8ee', 0.45));
  teapot.position.set(-0.25, 0.23, 0.15);
  picnicGroup.add(teapot);
  const tartPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.3, 0.05, 14), matte('#f6e7ce', 0.7));
  tartPlate.position.set(-0.7, 0.08, -0.35);
  picnicGroup.add(tartPlate);
  const tart = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.14, 12), matte('#e67a7e', 0.8));
  tart.position.set(-0.7, 0.17, -0.35);
  picnicGroup.add(tart);
  enableShadows(picnicGroup, true, true);
  group.add(picnicGroup);

  // =========================================================================
  // 4. NORTH ZONE: WALKABLE OCTAGONAL STARGAZING GAZEBO (-8.5, -17.5)
  // =========================================================================
  const gazebo = new THREE.Group();
  gazebo.position.set(-8.5, 0, -17.5);
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.85, 0.28, 8), stoneMat);
  deck.position.y = 0.14;
  gazebo.add(deck);
  const innerFloor = new THREE.Mesh(new THREE.CylinderGeometry(3.25, 3.25, 0.05, 8), woodMat);
  innerFloor.position.y = 0.29;
  gazebo.add(innerFloor);

  for (let i = 0; i < 8; i++) {
    const ang = (Math.PI * 2 * i) / 8 + Math.PI / 8;
    const cx = Math.cos(ang) * 3.15;
    const cz = Math.sin(ang) * 3.15;
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 3.4, 8), darkTimberMat);
    pillar.position.set(cx, 1.98, cz);
    gazebo.add(pillar);

    if (i >= 3 && i <= 6) {
      const nextAng = (Math.PI * 2 * ((i + 1) % 8)) / 8 + Math.PI / 8;
      const nx = Math.cos(nextAng) * 3.15;
      const nz = Math.sin(nextAng) * 3.15;
      const mx = (cx + nx) * 0.5;
      const mz = (cz + nz) * 0.5;
      const len = Math.hypot(nx - cx, nz - cz);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.12, 0.12), woodMat);
      rail.position.set(mx, 1.02, mz);
      rail.rotation.y = -Math.atan2(nz - cz, nx - cx);
      gazebo.add(rail);
    }
  }

  const gRoof = new THREE.Mesh(new THREE.ConeGeometry(4.25, 2.2, 8), roofMat);
  gRoof.position.y = 4.75;
  gazebo.add(gRoof);
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), matte('#e5b449', 0.35, 0.6));
  finial.position.y = 5.95;
  gazebo.add(finial);

  const gLampMat = new THREE.MeshStandardMaterial({
    color: '#ffe6a8',
    emissive: '#ffb245',
    emissiveIntensity: 0.6,
    roughness: 0.35,
  });
  warmLampMats.push(gLampMat);
  const gLamp = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), gLampMat);
  gLamp.position.y = 3.45;
  gazebo.add(gLamp);
  const gLight = new THREE.PointLight('#ffc36b', 1.1, 18, 1.4);
  gLight.position.set(0, 3.2, 0);
  gazebo.add(gLight);
  warmPointLights.push(gLight);

  const scopeGroup = new THREE.Group();
  scopeGroup.position.set(-1.1, 0.3, -1.1);
  scopeGroup.rotation.y = 0.7;
  const brassMat = matte('#d4a14a', 0.32, 0.65);
  for (let leg = 0; leg < 3; leg++) {
    const la = (Math.PI * 2 * leg) / 3;
    const tLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 1.35, 6), darkTimberMat);
    tLeg.position.set(Math.cos(la) * 0.26, 0.64, Math.sin(la) * 0.26);
    tLeg.rotation.z = Math.cos(la) * 0.22;
    tLeg.rotation.x = -Math.sin(la) * 0.22;
    scopeGroup.add(tLeg);
  }
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.07, 1.25, 12), brassMat);
  tube.position.set(0, 1.48, 0.12);
  tube.rotation.x = -0.95;
  scopeGroup.add(tube);
  gazebo.add(scopeGroup);

  const gazeboFallback = gazebo.children.filter((c) => c !== gLight && c !== scopeGroup);
  swapWithHighPolyGLB(gazebo, gazeboFallback, 'gazebo_hd.glb', {
    targetHeight: 6.1,
    groundAtZero: true,
    centerXZ: true,
  });

  enableShadows(gazebo, true, true);
  group.add(gazebo);

  // =========================================================================
  // 5. DIVERSE 4-SPECIES STYLIZED FOREST RING + DISTANT GHIBLI ROLLING HILLS
  // =========================================================================
  const barkMat = matte('#6d4c36', 0.94);
  const oakGreens = ['#5e9b59', '#73ae62', '#82ba6c'];
  const autumnGold = ['#d98b44', '#e5a84e', '#c86e42'];

  // Outer lush perimeter woodland ring (r = 39.5..51.5) — open on southern ocean coastline!
  for (let i = 0; i < 68; i++) {
    const angle = (Math.PI * 2 * i) / 68;
    const radius = 39.6 + (i % 4) * 3.1;
    const tx = Math.cos(angle) * radius;
    const tz = Math.sin(angle) * radius;
    if (tz > 22.0) continue;
    if (tz > 18 && Math.abs(tx - 18.9) < 4.2) continue;

    let tree: THREE.Group;
    const mod = i % 5;
    if (mod === 0) {
      tree = buildBroadleafTree(barkMat, oakGreens, i);
    } else if (mod === 1) {
      tree = buildBirchTree(birchMat, i);
    } else if (mod === 4) {
      tree = buildBroadleafTree(barkMat, autumnGold, i + 7);
    } else {
      tree = buildPineTree(barkMat, i);
    }

    const scale = 0.94 + (i % 4) * 0.18;
    tree.position.set(tx, 0, tz);
    tree.scale.setScalar(scale);
    tree.rotation.y = i * 1.1;
    enableShadows(tree, true, true);
    group.add(tree);
  }

  // Framing grove directly behind the northern waterfall spring (18.9, -24.8)
  const springGrove: Array<[number, number, 'pine' | 'birch' | 'maple']> = [
    [14.2, -26.8, 'pine'],
    [23.6, -26.5, 'pine'],
    [16.5, -29.2, 'birch'],
    [21.5, -29.0, 'maple'],
  ];
  springGrove.forEach(([tx, tz, kind], idx) => {
    const t =
      kind === 'birch'
        ? buildBirchTree(birchMat, idx + 80)
        : kind === 'maple'
          ? buildBroadleafTree(barkMat, autumnGold, idx + 90)
          : buildPineTree(barkMat, idx + 100);
    t.position.set(tx, 0, tz);
    t.scale.setScalar(1.18);
    enableShadows(t, true, true);
    group.add(t);
  });

  // Inner accent landmark trees matching collision.ts trunks exactly!
  const innerTrees: Array<[number, number, 'oak' | 'birch' | 'maple' | 'pine']> = [
    [-25.5, -12.0, 'birch'],
    [-26.5, 11.5, 'oak'],
    [-19.0, 22.0, 'maple'],
    [10.5, -18.5, 'birch'],
    [29.0, -14.5, 'pine'],
    [29.5, 16.5, 'maple'],
  ];
  innerTrees.forEach(([tx, tz, kind], idx) => {
    const t =
      kind === 'birch'
        ? buildBirchTree(birchMat, idx + 30)
        : kind === 'maple'
          ? buildBroadleafTree(barkMat, autumnGold, idx + 40)
          : kind === 'pine'
            ? buildPineTree(barkMat, idx + 50)
            : buildBroadleafTree(barkMat, oakGreens, idx + 60);
    t.position.set(tx, 0, tz);
    t.scale.setScalar(1.08);
    enableShadows(t, true, true);
    group.add(t);
  });

  // Distant Rolling Ghibli Emerald Hill Silhouettes (kept north/east/west so southern ocean horizon stays wide open!)
  const hillColors = ['#77ab6a', '#6c9f69', '#82b372', '#649368'];
  for (let i = 0; i < 20; i++) {
    const ang = (Math.PI * 2 * i) / 20 + 0.12;
    const dist = 94 + (i % 3) * 12;
    const hx = Math.cos(ang) * dist;
    const hz = Math.sin(ang) * dist;
    if (hz > 24) continue;
    const r = 24 + (i % 4) * 4;
    const hill = new THREE.Mesh(
      new THREE.SphereGeometry(r, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
      matte(hillColors[i % hillColors.length], 0.96),
    );
    hill.scale.set(0.82, 0.58 + (i % 3) * 0.14, 1.55);
    hill.position.set(hx, -2.8, hz);
    hill.rotation.y = -ang;
    hill.receiveShadow = false;
    hill.castShadow = false;
    group.add(hill);
  }

  // =========================================================================
  // 6. HIGH-DENSITY INSTANCED SPLAYED 3-BLADE GRASS TUFTS & WILDFLOWERS
  // =========================================================================
  const isClearMeadow = (x: number, z: number): boolean => {
    if (Math.hypot(x, z) > 36.4) return false;
    if (z > 23.4) return false;
    if (x > -5.5 && x < 10.2 && z > -10.2 && z < 6.0) return false;
    if (x > -17.0 && x < -4.5 && z > -6.5 && z < 5.5) return false;
    if (x > 14.2 && x < 23.6) return false;
    if (Math.hypot(x - 19.6, z - 6.4) < 5.9) return false;
    if (Math.abs(x + 0.5) < 2.2 && z > 5.0 && z < 23.6) return false;
    if (Math.hypot(x + 8.5, z + 17.5) < 4.5) return false;
    if (Math.hypot(x + 10.5, z - 15.2) < 3.6) return false;
    if (Math.hypot(x - 9.2, z - 15.5) < 2.6) return false;
    return true;
  };

  // 460 Soft 3-Blade Splayed Grass Tufts (1 single InstancedMesh draw call!)
  const grassPositions: Array<[number, number, number, number]> = [];
  for (let i = 0; i < 720 && grassPositions.length < 460; i++) {
    const a = i * 2.3999632;
    const r = 6.5 + Math.sqrt((i + 1) / 720) * 30.2;
    const gx = Math.cos(a) * r;
    const gz = Math.sin(a) * r;
    if (!isClearMeadow(gx, gz)) continue;
    grassPositions.push([gx, gz, 0.78 + (i % 5) * 0.14, a]);
  }

  const grassGeo = createSplayedGrassTuftGeometry();
  const grassInstMat = new THREE.MeshStandardMaterial({
    roughness: 0.9,
    color: 0xffffff,
    side: THREE.DoubleSide,
  });
  const grassInst = new THREE.InstancedMesh(grassGeo, grassInstMat, grassPositions.length);
  const dummy = new THREE.Object3D();
  const grassPalette = [
    new THREE.Color('#6ca856'),
    new THREE.Color('#7eb862'),
    new THREE.Color('#5f9a4f'),
    new THREE.Color('#90c46c'),
  ];
  grassPositions.forEach(([gx, gz, sc, rot], idx) => {
    dummy.position.set(gx, 0, gz);
    dummy.rotation.set(0, rot, 0);
    dummy.scale.set(sc, sc * (0.85 + (idx % 3) * 0.18), sc);
    dummy.updateMatrix();
    grassInst.setMatrixAt(idx, dummy.matrix);
    grassInst.setColorAt(idx, grassPalette[idx % grassPalette.length]);
  });
  grassInst.instanceMatrix.needsUpdate = true;
  if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
  grassInst.receiveShadow = true;
  group.add(grassInst);

  // 170 Soft Low Wildflower Blossoms
  const flowerPositions: Array<[number, number, number]> = [];
  for (let i = 0; i < 340 && flowerPositions.length < 170; i++) {
    const a = i * 2.3999632 + 1.1;
    const r = 8.0 + Math.sqrt((i + 1) / 340) * 28.0;
    const fx = Math.cos(a) * r;
    const fz = Math.sin(a) * r;
    if (!isClearMeadow(fx, fz)) continue;
    flowerPositions.push([fx, fz, 0.72 + (i % 4) * 0.14]);
  }
  const flowerGeo = new THREE.CylinderGeometry(0.14, 0.08, 0.08, 6);
  const flowerInstMat = new THREE.MeshStandardMaterial({ roughness: 0.82, color: 0xffffff });
  const flowerInst = new THREE.InstancedMesh(flowerGeo, flowerInstMat, flowerPositions.length);
  const flowerPalette = [
    new THREE.Color('#fff5cf'),
    new THREE.Color('#f7b5cb'),
    new THREE.Color('#ffd86e'),
    new THREE.Color('#cce2ff'),
    new THREE.Color('#e2c4f5'),
  ];
  flowerPositions.forEach(([fx, fz, sc], idx) => {
    dummy.position.set(fx, 0.11, fz);
    dummy.rotation.set(0, idx * 0.7, 0);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    flowerInst.setMatrixAt(idx, dummy.matrix);
    flowerInst.setColorAt(idx, flowerPalette[idx % flowerPalette.length]);
  });
  flowerInst.instanceMatrix.needsUpdate = true;
  if (flowerInst.instanceColor) flowerInst.instanceColor.needsUpdate = true;
  group.add(flowerInst);

  return {
    group,
    waterTex,
    waterBumpTex,
    waterfallTex,
    lotusGroup,
    willowGarlands,
    koiFish,
    campfireFlames,
    campfireLight,
    warmLampMats,
    warmPointLights,
    update(elapsed: number, dt: number, warmLightIntensity: number) {
      // 1. Gently scroll stream, pond & cascading waterfall water
      waterTex.offset.y -= dt * 0.18;
      waterTex.offset.x = Math.sin(elapsed * 0.35) * 0.04;
      waterBumpTex.offset.y -= dt * 0.24;
      waterBumpTex.offset.x += dt * 0.05;
      waterfallTex.offset.y += dt * 0.95;

      // 1b. Gently drift & fade rising 3D waterfall mist puffs at plunge pool
      waterfallMistPuffs.forEach((puff, idx) => {
        const cyc = (elapsed * 0.42 + idx / waterfallMistPuffs.length) % 1;
        puff.position.set(
          (idx - 1.5) * 0.42 + Math.sin(elapsed * 1.4 + idx * 1.7) * 0.25,
          0.25 + cyc * 1.35,
          1.45 + cyc * 0.55,
        );
        puff.scale.setScalar(0.65 + cyc * 0.95);
        (puff.material as THREE.MeshStandardMaterial).opacity = Math.sin(cyc * Math.PI) * 0.4;
      });

      // 2. Bob floating lotus pads
      lotusGroup.children.forEach((pad, idx) => {
        pad.position.y = 0.088 + Math.sin(elapsed * 2.1 + idx * 1.4) * 0.015;
      });

      // 3. Gentle wind sway on weeping willow leaf garlands
      willowGarlands.rotation.z = Math.sin(elapsed * 1.35) * 0.045;
      willowGarlands.rotation.x = Math.cos(elapsed * 1.05) * 0.03;

      // 4. Swim Koi fish smoothly in pond ovals
      for (const koi of koiFish) {
        const t = elapsed * koi.speed + koi.phase;
        const nx = koi.cx + Math.cos(t) * koi.rx;
        const nz = koi.cz + Math.sin(t) * koi.rz;
        const dx = -Math.sin(t) * koi.rx * koi.speed;
        const dz = Math.cos(t) * koi.rz * koi.speed;
        koi.mesh.position.set(nx, 0.055, nz);
        koi.mesh.rotation.y = Math.atan2(dx, dz);
      }

      // 5. Flicker campfire flames & warm hearth light
      campfireFlames.forEach((flame, idx) => {
        const flick = 0.85 + Math.sin(elapsed * (9 + idx * 3) + idx * 2) * 0.22;
        flame.scale.set(0.92 + (1 - flick) * 0.25, flick, 0.92 + (1 - flick) * 0.25);
        flame.rotation.y = elapsed * (1.8 + idx);
      });
      campfireLight.intensity =
        (1.4 + warmLightIntensity * 0.75) * (0.9 + Math.sin(elapsed * 13) * 0.1);

      // 6. Sync bridge, pergola & gazebo warm evening lanterns
      for (const mat of warmLampMats) {
        mat.emissiveIntensity = 0.4 + warmLightIntensity * 0.45;
      }
      for (const pl of warmPointLights) {
        pl.intensity = 0.35 + warmLightIntensity * 0.75;
      }
    },
  };
}
