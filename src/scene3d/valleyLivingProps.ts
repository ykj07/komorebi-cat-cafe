import * as THREE from 'three';
import type { ValleyLandmarkId } from '../engine/game.ts';
import type { TimePhase } from '../types.ts';
import { instantiateNormalizedGLB, swapWithHighPolyGLB } from './glbLoader.ts';
import { createStoneMasonryTexture, createWoodPlankTexture } from './textures.ts';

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

export interface ValleyLandmarkDef {
  id: ValleyLandmarkId;
  x: number;
  z: number;
  interactX: number;
  interactZ: number;
  interactRadius: number;
  icon: string;
  shortName: string;
  promptLabel: string;
  burstColor: number;
}

/** Shared source of truth for the 5 interactive v6.0 valley landmarks (3D interaction + Minimap) */
export const VALLEY_LANDMARKS: ReadonlyArray<ValleyLandmarkDef> = [
  {
    id: 'well',
    x: -20.6,
    z: -1.8,
    interactX: -20.6,
    interactZ: -1.8,
    interactRadius: 4.1,
    icon: '🪣',
    shortName: '石井',
    promptLabel: '摇井打山泉（全花圃浇水）🪣',
    burstColor: 0x76d0eb,
  },
  {
    id: 'koi',
    x: 22.8,
    z: 8.6,
    interactX: 24.8,
    interactZ: 8.8,
    interactRadius: 4.8,
    icon: '🎣',
    shortName: '淡水钓',
    promptLabel: '荷塘栈桥垂钓（淡水鱼换钱）🎣',
    burstColor: 0x76d6f0,
  },
  {
    id: 'ocean_pier',
    x: -1.5,
    z: 43.2,
    interactX: -1.5,
    interactZ: 42.6,
    interactRadius: 5.4,
    icon: '🌊',
    shortName: '海钓',
    promptLabel: '海钓灯塔栈桥（咸水海鱼换钱）🌊',
    burstColor: 0x4bc2e8,
  },
  {
    id: 'campfire',
    x: -10.5,
    z: 15.2,
    interactX: -10.5,
    interactZ: 15.2,
    interactRadius: 4.2,
    icon: '🔥',
    shortName: '篝火',
    promptLabel: '添柴烤棉花糖 🔥',
    burstColor: 0xff8c42,
  },
  {
    id: 'telescope',
    x: -9.6,
    z: -18.6,
    interactX: -8.5,
    interactZ: -17.5,
    interactRadius: 4.4,
    icon: '🔭',
    shortName: '观星亭',
    promptLabel: '望远镜观星抽诗签 🔭',
    burstColor: 0xffe485,
  },
  {
    id: 'picnic',
    x: 9.2,
    z: 15.5,
    interactX: 9.2,
    interactZ: 15.5,
    interactRadius: 3.8,
    icon: '🧺',
    shortName: '野餐',
    promptLabel: '享用草坪野餐茶歇 🧺',
    burstColor: 0xf7a4be,
  },
];

interface ButterflyRig {
  group: THREE.Group;
  visualPivot: THREE.Group;
  leftWing: THREE.Mesh;
  rightWing: THREE.Mesh;
  hasGlb: boolean;
  cx: number;
  cz: number;
  rx: number;
  rz: number;
  baseY: number;
  speed: number;
  phase: number;
}

interface BeeRig {
  group: THREE.Group;
  visualPivot: THREE.Group;
  cx: number;
  cz: number;
  rx: number;
  rz: number;
  baseY: number;
  speed: number;
  phase: number;
}

interface FireflyOrb {
  mesh: THREE.Mesh;
  cx: number;
  cy: number;
  cz: number;
  phase: number;
  radius: number;
}

export interface ValleyLivingPropsRig {
  group: THREE.Group;
  hitBoxes: THREE.Mesh[];
  triggerReaction(id: ValleyLandmarkId): void;
  update(elapsed: number, dt: number, phase: TimePhase): void;
}

/** Build a slowly rotating wooden waterwheel on a mossy stone pier at (15.1, -14.2) */
function buildWaterwheel(
  woodMat: THREE.Material,
  darkTimberMat: THREE.Material,
  stoneMat: THREE.Material,
): { group: THREE.Group; wheelPivot: THREE.Group } {
  const g = new THREE.Group();
  g.position.set(15.1, 0, -14.2);

  // Mossy stone support pier on west bank
  const pier = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.95, 1.6), stoneMat);
  pier.position.set(0, 0.98, 0);
  g.add(pier);

  const cap = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.16, 1.8), matte('#c7bfb0', 0.9));
  cap.position.set(0, 2.02, 0);
  g.add(cap);

  // Wooden timber axle protruding east into the stream
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.95, 10), darkTimberMat);
  axle.rotation.z = Math.PI / 2;
  axle.position.set(0.95, 1.38, 0);
  g.add(axle);

  // Rotating spoked wheel assembly
  const wheelPivot = new THREE.Group();
  wheelPivot.position.set(1.42, 1.38, 0);

  for (const ox of [-0.32, 0.32]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.085, 8, 22), darkTimberMat);
    rim.rotation.y = Math.PI / 2;
    rim.position.x = ox;
    wheelPivot.add(rim);

    const innerRim = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.055, 6, 18), woodMat);
    innerRim.rotation.y = Math.PI / 2;
    innerRim.position.x = ox;
    wheelPivot.add(innerRim);
  }

  for (let i = 0; i < 8; i++) {
    const ang = (Math.PI * 2 * i) / 8;
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.8, 0.1), darkTimberMat);
    spoke.position.x = -0.32;
    spoke.rotation.x = ang;
    wheelPivot.add(spoke);

    const spoke2 = spoke.clone();
    spoke2.position.x = 0.32;
    wheelPivot.add(spoke2);

    // Wide wooden water scoop paddle
    const paddle = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.08, 0.36), woodMat);
    paddle.position.set(0, Math.cos(ang) * 1.35, Math.sin(ang) * 1.35);
    paddle.rotation.x = ang + 0.35;
    wheelPivot.add(paddle);
  }

  g.add(wheelPivot);

  // Tiny frothy water splash foam beneath the wheel
  const foamMat = matte('#eefbff', 0.65);
  for (let i = 0; i < 4; i++) {
    const foam = new THREE.Mesh(new THREE.SphereGeometry(0.22 + (i % 2) * 0.08, 7, 7), foamMat);
    foam.scale.set(1.2, 0.38, 1.1);
    foam.position.set(1.42 + (i - 1.5) * 0.2, 0.1, 0.35 + (i % 2) * 0.3);
    g.add(foam);
  }

  enableShadows(g, true, true);
  return { group: g, wheelPivot };
}

/** Build a cozy moored wooden rowboat gently rocking in the southern pond cove */
function buildMooredRowboat(
  woodMat: THREE.Material,
  darkTimberMat: THREE.Material,
): { group: THREE.Group; boatPivot: THREE.Group } {
  const g = new THREE.Group();
  g.position.set(20.1, 0, 12.9);

  // Lakeside mooring piling post
  const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 1.1, 8), darkTimberMat);
  piling.position.set(1.35, 0.48, -0.25);
  g.add(piling);

  // Rocking boat hull pivot
  const boatPivot = new THREE.Group();
  boatPivot.position.set(0, 0.18, 0);
  boatPivot.rotation.y = 0.42;

  const hull = new THREE.Mesh(
    new THREE.SphereGeometry(1.15, 16, 10, 0, Math.PI * 2, Math.PI * 0.48, Math.PI * 0.52),
    woodMat,
  );
  hull.scale.set(0.68, 0.48, 1.48);
  hull.position.y = 0.25;
  boatPivot.add(hull);

  // Gunwale rim
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.065, 8, 22), darkTimberMat);
  rim.rotation.x = Math.PI / 2;
  rim.scale.set(0.72, 1.52, 1);
  rim.position.y = 0.28;
  boatPivot.add(rim);

  // Wooden bench seats inside boat
  for (const bz of [-0.45, 0.35]) {
    const bench = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.08, 0.28), darkTimberMat);
    bench.position.set(0, 0.22, bz);
    boatPivot.add(bench);
  }

  // Pair of wooden oars resting cleanly across the benches
  const oarMat = matte('#d4a672', 0.85);
  for (const ox of [-0.24, 0.24]) {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.75, 6), oarMat);
    shaft.rotation.x = Math.PI / 2;
    shaft.rotation.z = ox > 0 ? 0.08 : -0.08;
    shaft.position.set(ox, 0.3, -0.05);
    boatPivot.add(shaft);
  }

  g.add(boatPivot);
  enableShadows(g, true, true);
  return { group: g, boatPivot };
}

/** Build a handcrafted crossroads wooden signpost near the café courtyard entrance */
function buildCrossroadsSignpost(darkTimberMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  g.position.set(2.35, 0, 7.45);

  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 2.35, 8), darkTimberMat);
  post.position.y = 1.18;
  g.add(post);

  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.18, 6), darkTimberMat);
  cap.position.y = 2.42;
  g.add(cap);

  const plaques: Array<{ text: string; y: number; rotY: number; offset: number }> = [
    { text: '小桥荷塘 →', y: 2.02, rotY: 0.08, offset: 0.42 },
    { text: '← 花圃水井', y: 1.66, rotY: -0.14, offset: -0.42 },
    { text: '篝火野餐 ↓', y: 1.32, rotY: -0.62, offset: 0.36 },
  ];

  for (const p of plaques) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 68;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#f5e6ca';
      ctx.fillRect(0, 0, 256, 68);
      ctx.strokeStyle = '#805232';
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, 250, 62);
      ctx.fillStyle = '#5a3820';
      ctx.font = '700 30px "Noto Sans SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.text, 128, 36);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 });
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.3, 0.08), mat);
    board.position.set(p.offset * Math.cos(p.rotY), p.y, -p.offset * Math.sin(p.rotY));
    board.rotation.y = p.rotY;
    g.add(board);
  }

  enableShadows(g, true, true);
  return g;
}

/** Build all v6.0 living props, butterflies, night fireflies, embers, and interactive hitboxes */
export function buildValleyLivingProps(): ValleyLivingPropsRig {
  const group = new THREE.Group();
  const woodTex = createWoodPlankTexture('#b68153');
  const stoneTex = createStoneMasonryTexture();
  const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.86 });
  const darkTimberMat = matte('#6d4428', 0.9);
  const stoneMat = new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.92 });

  // 1. Slow-turning Timber Waterwheel by northern stream
  const { group: wheelGroup, wheelPivot } = buildWaterwheel(woodMat, darkTimberMat, stoneMat);
  group.add(wheelGroup);

  // 2. Gently rocking Moored Wooden Rowboat in lotus pond cove
  const { group: boatGroup, boatPivot } = buildMooredRowboat(woodMat, darkTimberMat);
  group.add(boatGroup);

  // 3. Handcrafted Crossroads Directional Signpost
  group.add(buildCrossroadsSignpost(darkTimberMat));

  // 4. Sculpted High-Poly PBR Butterflies (butterfly_hd.glb) + Fuzzy Bumblebees (bee_hd.glb)
  const butterfliesGroup = new THREE.Group();
  const butterflies: ButterflyRig[] = [];
  const bfSpecs: Array<[number, number, number, number, number, number, string]> = [
    [-10.5, 0.2, 3.8, 2.8, 1.75, 0.72, '#ffd45e'],
    [-12.2, -1.5, 2.6, 3.2, 2.1, -0.65, '#f7a6c4'],
    [9.2, 15.5, 2.4, 2.2, 1.55, 0.82, '#8ed8f8'],
    [10.8, 14.2, 3.1, 2.5, 1.9, -0.7, '#fff2b2'],
    [19.4, 6.2, 3.4, 2.8, 1.65, 0.62, '#f9b0d0'],
    [18.8, -2.0, 2.8, 2.2, 2.25, -0.78, '#ffd45e'],
    [-20.2, -1.5, 2.5, 2.4, 1.95, 0.68, '#9be0a8'],
    [-8.5, -17.0, 3.2, 3.0, 2.15, -0.58, '#c8b8f8'],
  ];

  const wingGeo = new THREE.PlaneGeometry(0.19, 0.26);
  wingGeo.translate(0.095, 0, 0);
  const bodyGeo = new THREE.CapsuleGeometry(0.02, 0.12, 4, 5);
  const bfBodyMat = matte('#403025', 0.9);

  bfSpecs.forEach(([cx, cz, rx, rz, baseY, speed, col], idx) => {
    const bGroup = new THREE.Group();
    const visualPivot = new THREE.Group();
    bGroup.add(visualPivot);

    const wingMat = new THREE.MeshStandardMaterial({
      color: col,
      emissive: col,
      emissiveIntensity: 0.18,
      roughness: 0.55,
      side: THREE.DoubleSide,
    });
    const body = new THREE.Mesh(bodyGeo, bfBodyMat);
    body.rotation.x = Math.PI / 2;
    visualPivot.add(body);

    const leftWing = new THREE.Mesh(wingGeo, wingMat);
    leftWing.rotation.y = Math.PI;
    visualPivot.add(leftWing);

    const rightWing = new THREE.Mesh(wingGeo, wingMat);
    visualPivot.add(rightWing);

    bGroup.position.set(cx, baseY, cz);
    butterfliesGroup.add(bGroup);

    const rig: ButterflyRig = {
      group: bGroup,
      visualPivot,
      leftWing,
      rightWing,
      hasGlb: false,
      cx,
      cz,
      rx,
      rz,
      baseY,
      speed,
      phase: idx * 1.15,
    };
    butterflies.push(rig);

    swapWithHighPolyGLB(
      visualPivot,
      [body, leftWing, rightWing],
      'butterfly_hd.glb',
      {
        targetMaxDim: 0.5,
        groundAtZero: false,
        centerXZ: true,
        castShadow: false,
        receiveShadow: false,
      },
      () => {
        rig.hasGlb = true;
      },
    );
  });
  group.add(butterfliesGroup);

  // 4b. Sculpted Full-PBR Fuzzy Bumblebees (bee_hd.glb) buzzing around garden plots & wild honeycombs!
  const beesGroup = new THREE.Group();
  const bees: BeeRig[] = [];
  const beeSpecs: Array<[number, number, number, number, number, number]> = [
    [-11.8, -0.4, 2.2, 1.8, 1.35, 1.05], // Garden flower beds (coffee & berry plots)
    [-9.4, 1.2, 2.0, 1.7, 1.48, -0.95], // Garden honeyflower & matcha plots
    [-7.2, -2.5, 1.8, 1.5, 1.62, 1.12], // Courtyard sakura & flower border
    [-1.8, -18.5, 1.6, 1.4, 1.28, 1.18], // Northern wild honeycomb
    [28.4, 4.5, 1.7, 1.5, 1.32, -1.08], // Eastern wild honeycomb
    [3.8, 5.2, 2.1, 1.6, 1.45, 0.92], // Café patio floral planters
  ];

  beeSpecs.forEach(([cx, cz, rx, rz, baseY, speed], idx) => {
    const beeGroup = new THREE.Group();
    const visualPivot = new THREE.Group();
    beeGroup.add(visualPivot);
    beeGroup.position.set(cx, baseY, cz);
    beesGroup.add(beeGroup);
    bees.push({
      group: beeGroup,
      visualPivot,
      cx,
      cz,
      rx,
      rz,
      baseY,
      speed,
      phase: idx * 1.35,
    });

    void instantiateNormalizedGLB('bee_hd.glb', {
      targetMaxDim: 0.36,
      groundAtZero: false,
      centerXZ: true,
      castShadow: false,
      receiveShadow: false,
    })
      .then((inst) => {
        visualPivot.add(inst.root);
      })
      .catch(() => {});
  });
  group.add(beesGroup);

  // 5. Ambient Sunset & Nighttime Glowing 3D Fireflies (24 orbs)
  const firefliesGroup = new THREE.Group();
  const fireflies: FireflyOrb[] = [];
  const ffGeo = new THREE.SphereGeometry(0.085, 7, 7);
  const ffMat = new THREE.MeshBasicMaterial({ color: '#fff08a', transparent: true, opacity: 0.85 });
  for (let i = 0; i < 24; i++) {
    const ang = (Math.PI * 2 * i) / 24;
    const rad = 12 + (i % 4) * 6.5;
    const cx = Math.cos(ang) * rad;
    const cz = Math.sin(ang) * rad;
    const cy = 1.1 + (i % 5) * 0.45;
    const m = new THREE.Mesh(ffGeo, ffMat);
    m.position.set(cx, cy, cz);
    firefliesGroup.add(m);
    fireflies.push({ mesh: m, cx, cy, cz, phase: i * 0.9, radius: 1.4 + (i % 3) * 0.6 });
  }
  firefliesGroup.visible = false;
  group.add(firefliesGroup);

  // 6. Rising 3D Campfire Embers above (-10.5, 15.2)
  const embers: THREE.Mesh[] = [];
  const emberGeo = new THREE.SphereGeometry(0.055, 6, 6);
  const emberMat = new THREE.MeshBasicMaterial({ color: '#ffbd4a' });
  for (let i = 0; i < 10; i++) {
    const e = new THREE.Mesh(emberGeo, emberMat);
    e.position.set(-10.5, 0.8 + i * 0.3, 15.2);
    group.add(e);
    embers.push(e);
  }

  // 7. Interactive Landmark Raycast HitBoxes so players can ALSO click landmarks directly!
  const hitBoxes: THREE.Mesh[] = [];
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  for (const lm of VALLEY_LANDMARKS) {
    const hb = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.9, 2.8, 8), hitMat);
    hb.position.set(lm.x, 1.3, lm.z);
    hb.userData = { kind: 'landmark', landmarkId: lm.id };
    group.add(hb);
    hitBoxes.push(hb);
  }

  // Physical reaction pulse timers
  let campfireBoost = 0;
  let wheelBoost = 0;

  return {
    group,
    hitBoxes,
    triggerReaction(id: ValleyLandmarkId) {
      if (id === 'campfire') campfireBoost = 2.6;
      if (id === 'koi' || id === 'well') wheelBoost = 2.4;
    },
    update(elapsed: number, dt: number, phase: TimePhase) {
      if (campfireBoost > 0) campfireBoost = Math.max(0, campfireBoost - dt);
      if (wheelBoost > 0) wheelBoost = Math.max(0, wheelBoost - dt);

      // 1. Rotate timber waterwheel continuously
      wheelPivot.rotation.x += dt * (0.72 + wheelBoost * 0.35);

      // 2. Gently rock moored wooden rowboat on pond ripples
      boatPivot.rotation.z = Math.sin(elapsed * 1.4) * 0.055;
      boatPivot.rotation.x = Math.cos(elapsed * 1.1) * 0.04;
      boatPivot.position.y = 0.18 + Math.sin(elapsed * 1.8) * 0.022;

      // 3. Daytime PBR butterflies & buzzing fuzzy bumblebees flutter gracefully
      const isDay = phase === 'morning' || phase === 'afternoon';
      butterfliesGroup.visible = isDay;
      beesGroup.visible = isDay || phase === 'sunset';
      if (isDay) {
        for (const bf of butterflies) {
          const t = elapsed * bf.speed + bf.phase;
          const nx = bf.cx + Math.cos(t) * bf.rx;
          const nz = bf.cz + Math.sin(t * 2) * bf.rz * 0.55;
          const dx = -Math.sin(t) * bf.rx * bf.speed;
          const dz = Math.cos(t * 2) * bf.rz * 1.1 * bf.speed;
          const lift = Math.sin(elapsed * 4.4 + bf.phase) * 0.24;
          bf.group.position.set(nx, bf.baseY + lift, nz);
          bf.group.rotation.y = Math.atan2(dx, dz);

          if (bf.hasGlb) {
            // Organic wing-beat pulse & airy banking on sculpted PBR butterfly
            const flutter = Math.sin(elapsed * 15 + bf.phase);
            bf.visualPivot.scale.set(1 - Math.abs(flutter) * 0.24, 1 + flutter * 0.1, 1);
            bf.visualPivot.rotation.z = Math.sin(t) * 0.26;
            bf.visualPivot.rotation.x = Math.cos(elapsed * 4.4 + bf.phase) * 0.16;
          } else {
            const flap = Math.sin(elapsed * 16 + bf.phase) * 0.72;
            bf.leftWing.rotation.z = -flap;
            bf.rightWing.rotation.z = flap;
          }
        }
      }

      if (beesGroup.visible) {
        for (const bee of bees) {
          // Authentic bumblebee flight: gentle figure-8 swoops with brief nectar-hover slowdowns & micro-buzz!
          const rawT = elapsed * bee.speed + bee.phase;
          const hoverWarp = rawT + Math.sin(rawT * 2.0) * 0.28;
          const nx = bee.cx + Math.sin(hoverWarp) * bee.rx;
          const nz = bee.cz + Math.sin(hoverWarp * 2.0) * bee.rz * 0.6;
          const dx = Math.cos(hoverWarp) * bee.rx * bee.speed;
          const dz = Math.cos(hoverWarp * 2.0) * 2.0 * bee.rz * 0.6 * bee.speed;
          const microBuzz = Math.sin(elapsed * 42 + bee.phase * 7) * 0.028;
          const flowerDip = Math.sin(elapsed * 2.6 + bee.phase) * 0.26;

          bee.group.position.set(nx, bee.baseY + flowerDip + microBuzz, nz);
          bee.group.rotation.y = Math.atan2(dx, dz);
          bee.visualPivot.rotation.z = Math.sin(hoverWarp) * 0.2 + Math.sin(elapsed * 36 + bee.phase) * 0.05;
          bee.visualPivot.rotation.x = 0.14 + Math.cos(elapsed * 2.6 + bee.phase) * 0.12;
        }
      }

      // 4. Sunset & nighttime glowing fireflies drift organically
      const isEvening = phase === 'sunset' || phase === 'night';
      firefliesGroup.visible = isEvening;
      if (isEvening) {
        ffMat.opacity = phase === 'night' ? 0.9 : 0.52;
        for (const ff of fireflies) {
          const t = elapsed * 0.65 + ff.phase;
          ff.mesh.position.set(
            ff.cx + Math.cos(t) * ff.radius,
            ff.cy + Math.sin(elapsed * 2.1 + ff.phase) * 0.35,
            ff.cz + Math.sin(t * 1.3) * ff.radius,
          );
          const pulse = 0.7 + Math.sin(elapsed * 5 + ff.phase) * 0.45;
          ff.mesh.scale.setScalar(pulse);
        }
      }

      // 5. Rising campfire embers (faster & higher when roasting marshmallows!)
      const emberSpeed = campfireBoost > 0 ? 0.62 : 0.34;
      embers.forEach((em, idx) => {
        const cycle = (elapsed * emberSpeed + idx / embers.length) % 1;
        const spread = campfireBoost > 0 ? 0.75 : 0.42;
        em.position.set(
          -10.5 + Math.sin(elapsed * 2.6 + idx * 1.7) * spread * cycle,
          0.55 + cycle * (campfireBoost > 0 ? 3.8 : 2.5),
          15.2 + Math.cos(elapsed * 2.2 + idx * 1.3) * spread * cycle,
        );
        const s = Math.sin(cycle * Math.PI) * (campfireBoost > 0 ? 1.45 : 1.0);
        em.scale.setScalar(Math.max(0.01, s));
      });
    },
  };
}
