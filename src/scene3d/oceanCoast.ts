import * as THREE from 'three';
import { findClip, instantiateNormalizedGLB } from './glbLoader.ts';
import {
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

function createBeachSandTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ecd7a4';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle sunlit sand ripples
  for (let y = 0; y < 256; y += 16) {
    ctx.strokeStyle = 'rgba(205, 174, 118, 0.28)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let x = 0; x <= 256; x += 16) {
      const py = y + Math.sin((x / 256) * Math.PI * 2) * 3.5;
      if (x === 0) ctx.moveTo(x, py);
      else ctx.lineTo(x, py);
    }
    ctx.stroke();
  }
  for (let i = 0; i < 650; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,248,225,0.42)' : 'rgba(182,148,96,0.28)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 4);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildCoastalPalm(seed: number): THREE.Group {
  const g = new THREE.Group();
  const leanX = Math.sin(seed * 2.1) * 1.15;
  const leanZ = Math.cos(seed * 1.5) * 0.95;
  const trunkMat = matte('#8c6646', 0.92);

  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(leanX * 0.35, 2.2, leanZ * 0.35),
    new THREE.Vector3(leanX * 0.85, 4.4, leanZ * 0.85),
    new THREE.Vector3(leanX, 5.7, leanZ),
  ]);
  const trunk = new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.24, 8, false), trunkMat);
  g.add(trunk);

  // Palm frond crown
  const frondMat = matte('#4d9a54', 0.82);
  const top = new THREE.Vector3(leanX, 5.75, leanZ);
  for (let i = 0; i < 7; i++) {
    const a = (Math.PI * 2 * i) / 7 + seed * 0.4;
    const frond = new THREE.Group();
    frond.position.copy(top);
    frond.rotation.y = a;
    const blade = new THREE.Mesh(new THREE.ConeGeometry(0.45, 2.55, 5), frondMat);
    blade.scale.set(1.0, 1.0, 0.22);
    blade.rotation.z = -1.18;
    blade.position.set(1.15, 0.12, 0);
    frond.add(blade);
    g.add(frond);
  }

  // 3 Coconuts nestled at crown
  const cocoMat = matte('#634128', 0.85);
  for (let c = 0; c < 3; c++) {
    const ca = (Math.PI * 2 * c) / 3;
    const coco = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), cocoMat);
    coco.position.set(top.x + Math.cos(ca) * 0.24, top.y - 0.2, top.z + Math.sin(ca) * 0.24);
    g.add(coco);
  }
  enableShadows(g, true, true);
  return g;
}

export interface OceanCoastRig {
  group: THREE.Group;
  hitBoxes: THREE.Mesh[];
  update(elapsed: number, dt: number, warmLightIntensity: number): void;
}

/**
 * Builds the Sunlit Southern Sandy Beach, Sparkling Animated Ocean,
 * Walkable Ocean Fishing Pier, Red-and-White Striped Lighthouse,
 * Moored CC0 Sailboat & Animated Ocean Clownfish!
 */
export function buildOceanCoast(): OceanCoastRig {
  const group = new THREE.Group();
  const hitBoxes: THREE.Mesh[] = [];

  const sandTex = createBeachSandTexture();
  const woodTex = createWoodPlankTexture();
  const woodBump = createWoodBumpTexture();
  const oceanTex = createWaterTexture();
  oceanTex.repeat.set(22, 12);
  const oceanBump = createWaterBumpTexture();
  oceanBump.repeat.set(24, 14);

  // 1. Golden Sandy Beach Strip spanning the entire southern coast (z ∈ [24.2, 34.8])
  const beachGeo = new THREE.PlaneGeometry(118, 12.6, 24, 4);
  beachGeo.rotateX(-Math.PI / 2);
  const beachMesh = new THREE.Mesh(
    beachGeo,
    new THREE.MeshStandardMaterial({
      map: sandTex,
      color: '#f5e2b5',
      roughness: 0.94,
    }),
  );
  beachMesh.position.set(0, 0.032, 29.8);
  beachMesh.receiveShadow = true;
  group.add(beachMesh);

  // Soft grass-to-sand transition dunes
  const duneMat = matte('#e8d19e', 0.95);
  for (let i = -5; i <= 5; i++) {
    const dune = new THREE.Mesh(new THREE.SphereGeometry(4.4, 12, 8), duneMat);
    dune.scale.set(1.6, 0.09, 0.85);
    dune.position.set(i * 9.5 + (i % 2) * 2.2, 0.02, 24.4 + (i % 3) * 0.6);
    dune.receiveShadow = true;
    group.add(dune);
  }

  // 2. Vast Animated Sparkling Turquoise-Cobalt Open Ocean (z ∈ [25, 305] for v14.0 sailing!)
  oceanTex.repeat.set(42, 28);
  oceanBump.repeat.set(44, 30);
  const oceanBed = new THREE.Mesh(
    new THREE.PlaneGeometry(440, 280),
    matte('#154f6b', 0.95),
  );
  oceanBed.rotation.x = -Math.PI / 2;
  oceanBed.position.set(0, -0.28, 165);
  group.add(oceanBed);

  const oceanMat = new THREE.MeshStandardMaterial({
    map: oceanTex,
    bumpMap: oceanBump,
    bumpScale: 0.14,
    color: '#32add0',
    roughness: 0.18,
    metalness: 0.24,
    transparent: true,
    opacity: 0.9,
  });
  const oceanSurf = new THREE.Mesh(new THREE.PlaneGeometry(440, 280), oceanMat);
  oceanSurf.rotation.x = -Math.PI / 2;
  oceanSurf.position.set(0, 0.055, 165);
  oceanSurf.receiveShadow = true;
  group.add(oceanSurf);

  // Animated Shoreline White Surf Foam Bands surging gently on the sand
  const foamBands: THREE.Mesh[] = [];
  const foamMat = new THREE.MeshStandardMaterial({
    color: '#f2fcff',
    roughness: 0.5,
    transparent: true,
    opacity: 0.72,
  });
  for (let b = 0; b < 2; b++) {
    const foam = new THREE.Mesh(new THREE.PlaneGeometry(130, 1.35 - b * 0.35), foamMat);
    foam.rotation.x = -Math.PI / 2;
    foam.position.set(0, 0.068 + b * 0.004, 32.8 + b * 1.4);
    group.add(foam);
    foamBands.push(foam);
  }

  // 3. Walkable Ocean Fishing Pier (海钓栈桥) at x = -1.5, z ∈ [28.6, 44.4]
  const pierGroup = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({
    map: woodTex,
    bumpMap: woodBump,
    bumpScale: 0.045,
    color: '#b9885c',
    roughness: 0.84,
  });
  const darkTimberMat = matte('#6d4b33', 0.88);
  const warmLampMats: THREE.MeshStandardMaterial[] = [];
  const warmPointLights: THREE.PointLight[] = [];

  // Main walkway planks
  const deck = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.24, 15.8), woodMat);
  deck.position.set(-1.5, 0.4, 36.5);
  pierGroup.add(deck);

  // Widened T-head fishing platform at the ocean end (z ∈ [41.2, 44.6])
  const pierHead = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.26, 3.6), woodMat);
  pierHead.position.set(-1.5, 0.41, 42.9);
  pierGroup.add(pierHead);

  // Entry ramp connecting beach sand to pier deck smoothly
  const ramp = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.2, 2.4), woodMat);
  ramp.position.set(-1.5, 0.22, 28.0);
  ramp.rotation.x = 0.16;
  pierGroup.add(ramp);

  // Support pilings & side rope bollards
  const ropeMat = matte('#d8be92', 0.9);
  for (let pz = 29.5; pz <= 44.0; pz += 3.5) {
    const hw = pz >= 41.0 ? 3.35 : 2.05;
    for (const side of [-1, 1]) {
      const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 1.5, 8), darkTimberMat);
      piling.position.set(-1.5 + side * hw, 0.22, pz);
      pierGroup.add(piling);
    }
  }
  // Wooden safety side rails along walkway (leaves front ocean edge completely open for fishing!)
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 11.4, 6), ropeMat);
    rail.rotation.x = Math.PI / 2;
    rail.position.set(-1.5 + side * 2.05, 0.86, 35.2);
    pierGroup.add(rail);
  }

  // Pier End Lantern Posts + Warm Ocean Lights + Tackle Crate + Fish Signboard
  for (const side of [-1, 1]) {
    const lp = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.5, 8), darkTimberMat);
    lp.position.set(-1.5 + side * 3.25, 1.65, 41.5);
    pierGroup.add(lp);
    const lMat = new THREE.MeshStandardMaterial({
      color: '#ffe8ae',
      emissive: '#ffaf3d',
      emissiveIntensity: 0.75,
      roughness: 0.35,
    });
    warmLampMats.push(lMat);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), lMat);
    bulb.position.set(-1.5 + side * 3.25, 2.95, 41.5);
    pierGroup.add(bulb);
  }
  const pierLight = new THREE.PointLight('#ffc066', 1.2, 18, 1.5);
  pierLight.position.set(-1.5, 2.8, 42.2);
  pierGroup.add(pierLight);
  warmPointLights.push(pierLight);

  // Fish cooler crate & wooden bucket on pier
  const fishCrate = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.55, 0.65), matte('#4a91b8', 0.65));
  fishCrate.position.set(1.2, 0.8, 42.4);
  pierGroup.add(fishCrate);
  const crateLid = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.1, 0.72), matte('#f6f8fa', 0.5));
  crateLid.position.set(1.2, 1.1, 42.4);
  pierGroup.add(crateLid);

  // Clickable invisible hitbox for Ocean Saltwater Fishing!
  const oceanFishHit = new THREE.Mesh(
    new THREE.BoxGeometry(7.8, 2.6, 5.2),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  oceanFishHit.position.set(-1.5, 1.2, 43.2);
  oceanFishHit.userData = { kind: 'landmark', landmarkId: 'ocean_pier' };
  pierGroup.add(oceanFishHit);
  hitBoxes.push(oceanFishHit);

  enableShadows(pierGroup, true, true);
  group.add(pierGroup);

  // 4. Red-and-White Striped Coastal Lighthouse on Rocky West Cape (-18.5, 31.8)
  const lhGroup = new THREE.Group();
  lhGroup.position.set(-18.5, 0, 31.8);
  const cliffMat = matte('#83817a', 0.93);
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI * 2 * i) / 6;
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.9 + (i % 2) * 0.5, 1), cliffMat);
    rock.scale.set(1.3, 0.75, 1.2);
    rock.position.set(Math.cos(a) * 1.9, 0.55, Math.sin(a) * 1.9);
    lhGroup.add(rock);
  }
  const baseCliff = new THREE.Mesh(new THREE.CylinderGeometry(2.7, 3.5, 1.4, 10), cliffMat);
  baseCliff.position.y = 0.7;
  lhGroup.add(baseCliff);

  // Striped red & cream tower tiers
  const stripeColors = ['#f7f2e8', '#c94338', '#f7f2e8', '#c94338', '#f7f2e8'];
  for (let t = 0; t < stripeColors.length; t++) {
    const rBot = 1.65 - t * 0.14;
    const rTop = 1.65 - (t + 1) * 0.14;
    const tier = new THREE.Mesh(
      new THREE.CylinderGeometry(rTop, rBot, 1.85, 16),
      matte(stripeColors[t], 0.78),
    );
    tier.position.y = 1.4 + t * 1.85 + 0.92;
    lhGroup.add(tier);
  }
  // Gallery balcony, glass lantern room & crimson dome
  const gallery = new THREE.Mesh(new THREE.CylinderGeometry(1.32, 1.18, 0.35, 16), matte('#3c434d', 0.6, 0.3));
  gallery.position.y = 10.7;
  lhGroup.add(gallery);

  const beaconMat = new THREE.MeshStandardMaterial({
    color: '#fff4c2',
    emissive: '#ffcf5c',
    emissiveIntensity: 1.1,
    roughness: 0.2,
  });
  warmLampMats.push(beaconMat);
  const lanternRoom = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.86, 1.35, 12), beaconMat);
  lanternRoom.position.y = 11.5;
  lhGroup.add(lanternRoom);

  const lhDome = new THREE.Mesh(new THREE.ConeGeometry(1.1, 1.25, 14), matte('#b8382e', 0.7));
  lhDome.position.y = 12.78;
  lhGroup.add(lhDome);

  // Rotating Lighthouse Volumetric Light Beam
  const beamPivot = new THREE.Group();
  beamPivot.position.y = 11.5;
  const beamMat = new THREE.MeshBasicMaterial({
    color: '#fff2b0',
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const beamCone = new THREE.Mesh(new THREE.ConeGeometry(2.6, 18, 12, 1, true), beamMat);
  beamCone.rotation.z = Math.PI / 2;
  beamCone.position.x = 9.2;
  beamPivot.add(beamCone);
  lhGroup.add(beamPivot);

  const lhLight = new THREE.PointLight('#ffd980', 1.4, 28, 1.4);
  lhLight.position.y = 11.6;
  lhGroup.add(lhLight);
  warmPointLights.push(lhLight);

  enableShadows(lhGroup, true, true);
  // Swap procedural tower tiers & rocks with 19,256-tri full-PBR Coastal Lighthouse while keeping live rotating beam & light!
  const lhFallbacks = lhGroup.children.filter((c) => c !== beamPivot && c !== lhLight);
  void instantiateNormalizedGLB('lighthouse_hd.glb', {
    targetHeight: 13.8,
    groundAtZero: true,
    centerXZ: true,
    castShadow: true,
    receiveShadow: true,
  })
    .then((inst) => {
      for (const fb of lhFallbacks) fb.visible = false;
      lhGroup.add(inst.root);
    })
    .catch(() => {});
  group.add(lhGroup);

  // 5. Beach Details: 20k-poly PBR Coastal Palms, Striped Umbrellas, Starfish & Driftwood
  const palmSpots: Array<[number, number, number]> = [
    [-11.5, 27.6, 1.1],
    [7.8, 27.2, 2.3],
    [13.4, 28.4, 3.7],
    [-25.5, 28.2, 4.9],
  ];
  for (const [px, pz, seed] of palmSpots) {
    const palmWrap = new THREE.Group();
    palmWrap.position.set(px, 0.02, pz);
    const palmFallback = buildCoastalPalm(seed);
    palmWrap.add(palmFallback);
    void instantiateNormalizedGLB('palm_tree_hd.glb', {
      targetHeight: 6.4 + (seed % 1.2),
      groundAtZero: true,
      centerXZ: true,
      castShadow: false,
      receiveShadow: true,
      rotY: seed * 1.4,
    })
      .then((inst) => {
        palmFallback.visible = false;
        palmWrap.add(inst.root);
      })
      .catch(() => {});
    group.add(palmWrap);
  }

  // Cozy Beach Umbrella & Lounge Mat on East Beach (6.5, 29.8)
  const umbGroup = new THREE.Group();
  umbGroup.position.set(6.5, 0.04, 29.8);
  const umbPole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.5, 8), matte('#e8dec8', 0.8));
  umbPole.position.y = 1.25;
  umbPole.rotation.z = 0.14;
  umbGroup.add(umbPole);
  const umbTop = new THREE.Mesh(new THREE.ConeGeometry(1.65, 0.65, 10), matte('#e66553', 0.8));
  umbTop.position.set(-0.18, 2.42, 0);
  umbTop.rotation.z = 0.14;
  umbGroup.add(umbTop);
  const towel = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.04, 2.1), matte('#5ba8cf', 0.9));
  towel.position.set(0.6, 0.03, 0.2);
  towel.rotation.y = 0.25;
  umbGroup.add(towel);
  enableShadows(umbGroup, true, true);
  group.add(umbGroup);

  // Colorful Starfish & Shells scattered along the golden sand
  const starColors = ['#f07a5a', '#f5b858', '#f08ea8'];
  const starSpots: Array<[number, number]> = [
    [-6.2, 30.8],
    [2.8, 31.4],
    [11.4, 30.6],
    [-13.5, 31.2],
  ];
  starSpots.forEach(([sx, sz], i) => {
    const star = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.26, 0.06, 5),
      matte(starColors[i % starColors.length], 0.8),
    );
    star.position.set(sx, 0.06, sz);
    star.rotation.y = i * 0.9;
    group.add(star);
  });

  // 6. Moored 20k-poly PBR Sailboat (sailboat_hd.glb) & Animated Ocean Clownfish (Clownfish.glb)!
  const sailboatWrap = new THREE.Group();
  sailboatWrap.position.set(11.5, 0.08, 43.2);
  group.add(sailboatWrap);

  void instantiateNormalizedGLB('sailboat_hd.glb', {
    targetHeight: 7.8,
    groundAtZero: true,
    centerXZ: true,
    castShadow: true,
    receiveShadow: true,
  })
    .then((inst) => {
      inst.root.position.y = -0.55;
      inst.root.rotation.y = -0.65;
      sailboatWrap.add(inst.root);
    })
    .catch(() => {
      // Fallback stylized sailboat if GLB unavailable
      const hull = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.8, 5.2), matte('#965c38', 0.85));
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 4.8, 8), matte('#6d4b33', 0.85));
      mast.position.y = 2.4;
      const sail = new THREE.Mesh(new THREE.ConeGeometry(1.7, 3.6, 3), matte('#fff9ed', 0.8));
      sail.position.set(0, 2.7, 0.4);
      sailboatWrap.add(hull, mast, sail);
    });

  // Animated CC0 Ocean Clownfish swimming visibly around the Ocean Pier!
  const oceanFishSwimmers: Array<{
    group: THREE.Group;
    mixer: THREE.AnimationMixer | null;
    cx: number;
    cz: number;
    rx: number;
    rz: number;
    speed: number;
    phase: number;
  }> = [];
  const fishOrbits = [
    { cx: -1.5, cz: 47.2, rx: 3.4, rz: 2.0, speed: 0.62, phase: 0 },
    { cx: 4.2, cz: 43.8, rx: 2.5, rz: 2.6, speed: -0.54, phase: 1.8 },
    { cx: -6.8, cz: 43.5, rx: 2.8, rz: 2.2, speed: 0.48, phase: 3.6 },
  ];
  for (const orb of fishOrbits) {
    const fg = new THREE.Group();
    fg.position.set(orb.cx, 0.04, orb.cz);
    group.add(fg);
    const entry = {
      group: fg,
      mixer: null as THREE.AnimationMixer | null,
      ...orb,
    };
    oceanFishSwimmers.push(entry);

    void instantiateNormalizedGLB('Clownfish.glb', {
      targetMaxDim: 0.85,
      groundAtZero: false,
      centerXZ: true,
      castShadow: false,
      receiveShadow: false,
    })
      .then((inst) => {
        fg.add(inst.root);
        if (inst.mixer) {
          const swim = findClip(inst.clips, 'Swimming_Normal') ?? inst.clips[0];
          if (swim) inst.mixer.clipAction(swim).play();
          entry.mixer = inst.mixer;
        }
      })
      .catch(() => {
        const fallback = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), matte('#ff7b3b', 0.45));
        fallback.scale.set(0.65, 0.8, 1.8);
        fg.add(fallback);
      });
  }

  // 7. v13.0–v14.0 《渔力全开》 Golden Boiling Fish-School Rings (Near Pier + Open Sea + Outer Island!)
  const fishSchoolRings: Array<{ mesh: THREE.Mesh; phase: number }> = [];
  const schoolCoords: Array<[number, number]> = [
    [-1.5, 47.6],
    [5.8, 45.2],
    [-9.5, 44.5],
    // v14.0 Open-Sea & Deep-Sea Golden Fish Schools!
    [-18.0, 74.0],
    [22.0, 82.0],
    [-26.0, 122.0],
    [26.5, 126.0],
    [0.0, 152.0],
  ];
  for (let s = 0; s < schoolCoords.length; s++) {
    const [sx, sz] = schoolCoords[s];
    for (let k = 0; k < 2; k++) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.95, 1.38, 24),
        new THREE.MeshBasicMaterial({
          color: k === 0 ? '#ffe169' : '#aef6ff',
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.55,
          depthWrite: false,
        }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(sx, 0.14 + k * 0.01, sz);
      group.add(ring);
      fishSchoolRings.push({ mesh: ring, phase: s * 1.4 + k * Math.PI });
    }
  }

  // 8. v14.0 Outer Pirate Treasure Island (海盗宝藏岛 · 深海鱼王礁) at (0, 122), radius 23
  const outerIsland = new THREE.Group();
  outerIsland.position.set(0, 0, 122);

  // Sandy island base + raised lush tropical grass hill
  const islandSand = new THREE.Mesh(
    new THREE.CylinderGeometry(22.4, 24.8, 0.55, 32),
    new THREE.MeshStandardMaterial({ map: sandTex, color: '#f3ddaa', roughness: 0.94 }),
  );
  islandSand.position.y = 0.05;
  islandSand.receiveShadow = true;
  outerIsland.add(islandSand);

  const islandGrass = new THREE.Mesh(
    new THREE.CylinderGeometry(16.2, 18.8, 0.52, 28),
    matte('#63a355', 0.9),
  );
  islandGrass.position.y = 0.36;
  islandGrass.receiveShadow = true;
  outerIsland.add(islandGrass);

  // North Wooden Landing Jetty (facing main island at local z ∈ [-27.5, -19.5] => world z ∈ [94.5, 102.5])
  const jettyDeck = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.24, 8.2), woodMat);
  jettyDeck.position.set(0, 0.36, -23.5);
  outerIsland.add(jettyDeck);
  for (const jz of [-27.0, -23.5, -20.2]) {
    for (const side of [-2.2, 2.2]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.18, 1.35, 8), darkTimberMat);
      post.position.set(side, 0.22, jz);
      outerIsland.add(post);
    }
  }
  // Warm docking beacon lantern on the jetty
  const jettyLampPost = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.6, 8), darkTimberMat);
  jettyLampPost.position.set(2.2, 1.5, -26.8);
  outerIsland.add(jettyLampPost);
  const jettyBulbMat = new THREE.MeshStandardMaterial({
    color: '#ffe9a8',
    emissive: '#ffaa33',
    emissiveIntensity: 0.9,
    roughness: 0.3,
  });
  warmLampMats.push(jettyBulbMat);
  const jettyBulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), jettyBulbMat);
  jettyBulb.position.set(2.2, 2.85, -26.8);
  outerIsland.add(jettyBulb);

  // 6 Tropical Palm Trees around Outer Island
  const outerPalms: Array<[number, number, number]> = [
    [-12.5, -8.5, 11],
    [13.2, -6.0, 12],
    [-14.0, 9.5, 13],
    [12.0, 11.5, 14],
    [-4.5, 14.5, 15],
    [6.5, -13.2, 16],
  ];
  for (const [px, pz, seed] of outerPalms) {
    const p = buildCoastalPalm(seed);
    p.position.set(px, 0.45, pz);
    outerIsland.add(p);
  }

  // Pirate Treasure Chest & Jolly Flag Landmark at center-south (0, 0.62, 5.5)
  const chestGroup = new THREE.Group();
  chestGroup.position.set(0, 0.62, 5.5);
  const chestBody = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.82, 0.95), matte('#7a4b25', 0.78));
  chestBody.position.y = 0.41;
  chestGroup.add(chestBody);
  const chestGold = new THREE.Mesh(
    new THREE.BoxGeometry(1.32, 0.28, 0.78),
    new THREE.MeshStandardMaterial({
      color: '#ffd64d',
      emissive: '#ffaa00',
      emissiveIntensity: 0.45,
      metalness: 0.75,
      roughness: 0.25,
    }),
  );
  chestGold.position.y = 0.85;
  chestGroup.add(chestGold);
  const chestLid = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.24, 0.98), matte('#6b3f1e', 0.8));
  chestLid.position.set(0, 1.05, -0.35);
  chestLid.rotation.x = -0.68;
  chestGroup.add(chestLid);
  outerIsland.add(chestGroup);

  // Tall Pirate Flag Pole visible from the main island shore!
  const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 8.8, 8), darkTimberMat);
  flagPole.position.set(2.4, 4.8, 5.2);
  outerIsland.add(flagPole);
  const flagCloth = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 1.5, 0.08),
    matte('#222632', 0.85),
  );
  flagCloth.position.set(3.75, 8.2, 5.2);
  outerIsland.add(flagCloth);
  const flagEmblem = new THREE.Mesh(
    new THREE.SphereGeometry(0.36, 10, 8),
    matte('#fff2d6', 0.7),
  );
  flagEmblem.scale.set(1, 1.15, 0.35);
  flagEmblem.position.set(3.75, 8.25, 5.26);
  outerIsland.add(flagEmblem);

  // Rugged rock boulders on outer island flanks
  const outerRockPositions: Array<[number, number, number]> = [
    [-16.5, 1.5, 2.9],
    [16.8, 3.2, 2.6],
    [0.5, 16.5, 3.3],
  ];
  for (const [rx, rz, sz] of outerRockPositions) {
    void instantiateNormalizedGLB('rock_hd.glb', {
      targetMaxDim: sz,
      groundAtZero: true,
      centerXZ: true,
      castShadow: true,
      receiveShadow: true,
    })
      .then((inst) => {
        inst.root.position.set(rx, 0.15, rz);
        inst.root.rotation.y = rx * 0.7;
        outerIsland.add(inst.root);
      })
      .catch(() => {});
  }

  enableShadows(outerIsland, true, true);
  group.add(outerIsland);

  return {
    group,
    hitBoxes,
    update(elapsed: number, dt: number, warmLightIntensity: number) {
      // 1. Gently animate sparkling ocean surface & wave bump
      oceanTex.offset.y += dt * 0.075;
      oceanTex.offset.x = Math.sin(elapsed * 0.25) * 0.06;
      oceanBump.offset.y += dt * 0.11;
      oceanBump.offset.x -= dt * 0.04;

      // 2. Surging white shoreline surf foam
      foamBands.forEach((band, idx) => {
        const wave = Math.sin(elapsed * 1.35 + idx * 1.9);
        band.position.z = 32.7 + idx * 1.45 + wave * 0.55;
        (band.material as THREE.MeshStandardMaterial).opacity = 0.42 + (wave * 0.5 + 0.5) * 0.38;
      });

      // 3. Rotate lighthouse golden beam & warm glow
      beamPivot.rotation.y = elapsed * 0.65;
      beamMat.opacity = 0.12 + warmLightIntensity * 0.22;
      for (const m of warmLampMats) {
        m.emissiveIntensity = 0.45 + warmLightIntensity * 0.65;
      }
      for (const l of warmPointLights) {
        l.intensity = 0.55 + warmLightIntensity * 1.15;
      }

      // 4. Gently rock the moored CC0 sailboat on ocean swells
      sailboatWrap.position.y = 0.08 + Math.sin(elapsed * 1.5) * 0.12;
      sailboatWrap.rotation.z = Math.sin(elapsed * 1.15) * 0.048;
      sailboatWrap.rotation.x = Math.cos(elapsed * 0.95) * 0.032;

      // 5. Swim & periodically LEAP animated CC0 Ocean Clownfish around the pier!
      for (const f of oceanFishSwimmers) {
        const t = elapsed * f.speed + f.phase;
        const nx = f.cx + Math.cos(t) * f.rx;
        const nz = f.cz + Math.sin(t) * f.rz;
        const dx = -Math.sin(t) * f.rx * f.speed;
        const dz = Math.cos(t) * f.rz * f.speed;
        const leapCycle = (elapsed * 0.52 + f.phase) % 3.4;
        const leapY = leapCycle < 0.85 ? Math.sin((leapCycle / 0.85) * Math.PI) * 1.35 : 0;
        f.group.position.set(nx, 0.02 + Math.sin(elapsed * 2.4 + f.phase) * 0.05 + leapY, nz);
        f.group.rotation.y = Math.atan2(dx, dz);
        f.group.rotation.x = leapCycle < 0.85 ? -Math.cos((leapCycle / 0.85) * Math.PI) * 0.55 : 0;
        f.mixer?.update(dt);
      }

      // 6. Pulse golden boiling fish-school rings
      for (const r of fishSchoolRings) {
        const cyc = (elapsed * 0.85 + r.phase) % 1;
        const s = 0.55 + cyc * 1.25;
        r.mesh.scale.setScalar(s);
        (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - cyc) * 0.65;
      }
    },
  };
}
