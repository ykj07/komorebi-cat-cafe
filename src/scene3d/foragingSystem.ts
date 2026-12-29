import * as THREE from 'three';
import { FORAGE_DEFS } from '../data/valleyGameplay.ts';
import type { ForageKind } from '../types.ts';
import { swapWithHighPolyGLB } from './glbLoader.ts';

function matte(color: THREE.ColorRepresentation, roughness = 0.82): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.05 });
}

const FORAGE_GLB_SPECS: Record<ForageKind, { file: string; targetHeight: number }> = {
  truffle: { file: 'mushroom_hd.glb', targetHeight: 0.86 },
  blueberry: { file: 'blueberry_hd.glb', targetHeight: 0.82 },
  honeycomb: { file: 'honeycomb_hd.glb', targetHeight: 0.78 },
  pinecone: { file: 'pinecone_hd.glb', targetHeight: 0.82 },
};

export interface ForageSpotRuntime {
  id: number;
  kind: ForageKind;
  x: number;
  z: number;
  available: boolean;
  respawnTimer: number;
  group: THREE.Group;
  modelPivot: THREE.Group;
  auraRing: THREE.Mesh;
  hitBox: THREE.Mesh;
}

const FORAGE_LOCATIONS: ReadonlyArray<{ x: number; z: number; kind: ForageKind }> = [
  // West orchard & stone well meadow
  { x: -16.8, z: -7.5, kind: 'truffle' },
  { x: -24.8, z: 3.4, kind: 'blueberry' },
  // North stargazing hill & birch clearing
  { x: -1.8, z: -18.5, kind: 'honeycomb' },
  { x: 9.2, z: -15.2, kind: 'pinecone' },
  // East bank across the arched wooden bridge!
  { x: 26.2, z: -6.2, kind: 'truffle' },
  { x: 28.4, z: 4.5, kind: 'honeycomb' },
  // South campfire & picnic forest edge
  { x: -15.6, z: 19.2, kind: 'blueberry' },
  { x: 12.2, z: 19.4, kind: 'pinecone' },
];

function buildForageVisual(kind: ForageKind): THREE.Group {
  const g = new THREE.Group();
  const def = FORAGE_DEFS[kind];

  if (kind === 'truffle') {
    const stemMat = matte('#fff4df', 0.85);
    const capMat = matte('#d95b54', 0.72);
    const dotMat = matte('#fff9eb', 0.8);
    for (const [ox, oz, sc] of [
      [0, 0, 1.0],
      [0.24, 0.14, 0.72],
      [-0.2, 0.16, 0.65],
    ]) {
      const m = new THREE.Group();
      m.position.set(ox, 0, oz);
      m.scale.setScalar(sc);
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.34, 8), stemMat);
      st.position.y = 0.17;
      m.add(st);
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.26, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56),
        capMat,
      );
      cap.position.y = 0.32;
      m.add(cap);
      for (let d = 0; d < 4; d++) {
        const a = (Math.PI * 2 * d) / 4;
        const dot = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 6), dotMat);
        dot.position.set(Math.cos(a) * 0.16, 0.44, Math.sin(a) * 0.16);
        m.add(dot);
      }
      g.add(m);
    }
  } else if (kind === 'blueberry') {
    const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 1), matte('#4c8c52', 0.86));
    bush.scale.set(1.15, 0.78, 1.15);
    bush.position.y = 0.3;
    g.add(bush);
    const berryMat = new THREE.MeshStandardMaterial({
      color: def.color,
      emissive: '#3852a8',
      emissiveIntensity: 0.25,
      roughness: 0.35,
    });
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI * 2 * i) / 6;
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 8), berryMat);
      b.position.set(Math.cos(a) * 0.32, 0.34 + (i % 2) * 0.16, Math.sin(a) * 0.32);
      g.add(b);
    }
  } else if (kind === 'honeycomb') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.38, 6), new THREE.MeshStandardMaterial({
      color: '#f5be48',
      emissive: '#d48d1e',
      emissiveIntensity: 0.35,
      roughness: 0.32,
    }));
    base.position.y = 0.26;
    g.add(base);
    const flowerRing = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.06, 6, 12), matte('#ffe894', 0.6));
    flowerRing.rotation.x = Math.PI / 2;
    flowerRing.position.y = 0.46;
    g.add(flowerRing);
  } else {
    // Rare glowing Golden Pinecone!
    const coneMat = new THREE.MeshStandardMaterial({
      color: '#e6a03c',
      emissive: '#cf7d1c',
      emissiveIntensity: 0.45,
      roughness: 0.32,
      metalness: 0.25,
    });
    const body = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), coneMat);
    body.scale.set(0.85, 1.35, 0.85);
    body.position.y = 0.34;
    g.add(body);
    const star = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.14, 0),
      new THREE.MeshBasicMaterial({ color: '#fff2a6' }),
    );
    star.position.y = 0.82;
    g.add(star);
  }

  g.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) {
      c.castShadow = true;
      c.receiveShadow = true;
    }
  });

  // v9.1 Upgrade wild forageables to full-PBR sculpted CC0 3D models!
  const spec = FORAGE_GLB_SPECS[kind];
  swapWithHighPolyGLB(g, [...g.children], spec.file, {
    targetHeight: spec.targetHeight,
    groundAtZero: true,
    centerXZ: true,
    castShadow: true,
    receiveShadow: true,
  });

  return g;
}

export class ValleyForagingSystem {
  public group = new THREE.Group();
  public spots: ForageSpotRuntime[] = [];

  constructor() {
    FORAGE_LOCATIONS.forEach((loc, idx) => {
      const def = FORAGE_DEFS[loc.kind];
      const spotGroup = new THREE.Group();
      spotGroup.position.set(loc.x, 0.02, loc.z);

      const modelPivot = buildForageVisual(loc.kind);
      spotGroup.add(modelPivot);

      const auraRing = new THREE.Mesh(
        new THREE.RingGeometry(0.48, 0.64, 20),
        new THREE.MeshBasicMaterial({
          color: def.accent,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.72,
        }),
      );
      auraRing.rotation.x = -Math.PI / 2;
      auraRing.position.y = 0.05;
      spotGroup.add(auraRing);

      const hitBox = new THREE.Mesh(
        new THREE.CylinderGeometry(1.0, 1.0, 1.6, 8),
        new THREE.MeshBasicMaterial({ visible: false }),
      );
      hitBox.position.y = 0.8;
      hitBox.userData = { kind: 'forage', spotId: idx };
      spotGroup.add(hitBox);

      this.group.add(spotGroup);
      this.spots.push({
        id: idx,
        kind: loc.kind,
        x: loc.x,
        z: loc.z,
        available: true,
        respawnTimer: 0,
        group: spotGroup,
        modelPivot,
        auraRing,
        hitBox,
      });
    });
  }

  public getActiveHitBoxes(): THREE.Object3D[] {
    return this.spots.filter((s) => s.available).map((s) => s.hitBox);
  }

  public harvestSpot(spotId: number): ForageSpotRuntime | null {
    const spot = this.spots[spotId];
    if (!spot || !spot.available) return null;
    spot.available = false;
    spot.respawnTimer = 18 + Math.random() * 8;
    spot.group.visible = false;
    return spot;
  }

  public update(elapsed: number, dt: number): void {
    for (const s of this.spots) {
      if (!s.available) {
        s.respawnTimer -= dt;
        if (s.respawnTimer <= 0) {
          s.available = true;
          s.group.visible = true;
        }
        continue;
      }
      s.modelPivot.position.y = Math.sin(elapsed * 2.8 + s.id * 1.3) * 0.06;
      s.modelPivot.rotation.y = elapsed * (s.kind === 'pinecone' ? 1.1 : 0.45) + s.id;
      const pulse = 0.9 + Math.sin(elapsed * 4.2 + s.id) * 0.16;
      s.auraRing.scale.setScalar(pulse);
    }
  }
}
