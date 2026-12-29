import * as THREE from 'three';

export interface ShootingTargetEntry {
  id: number;
  label: string;
  kind: 'board' | 'buoy' | 'balloon';
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  bullseyeMesh: THREE.Mesh;
  baseX: number;
  baseY: number;
  baseZ: number;
  phase: number;
  alive: boolean;
  respawnTimer: number;
}

interface BulletTracer {
  line: THREE.Line;
  life: number;
  maxLife: number;
}

function matte(color: THREE.ColorRepresentation, roughness = 0.72): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.08 });
}

const TARGET_SPECS: Array<{
  label: string;
  kind: 'board' | 'buoy' | 'balloon';
  x: number;
  y: number;
  z: number;
  rotY?: number;
}> = [
  // Meadow & Valley Wooden Bullseye Boards
  { label: '西林靶盘', kind: 'board', x: -16.5, y: 0.02, z: -12.0, rotY: 0.5 },
  { label: '花圃远靶', kind: 'board', x: -24.0, y: 0.02, z: 5.5, rotY: 1.2 },
  { label: '东岸木桥靶', kind: 'board', x: 25.5, y: 0.02, z: -5.5, rotY: -1.1 },
  { label: '山丘高台靶', kind: 'board', x: 5.5, y: 0.02, z: -21.5, rotY: 0.1 },
  // Coastal Ocean Floating Buoys (epic long-range sniper targets!)
  { label: '近海红心浮标', kind: 'buoy', x: -8.5, y: 0.15, z: 48.0 },
  { label: '灯塔远海浮标', kind: 'buoy', x: -22.0, y: 0.15, z: 56.0 },
  { label: '帆船旁海靶标', kind: 'buoy', x: 18.0, y: 0.15, z: 52.0 },
  // Sky Target Balloons drifting gently
  { label: '云端红靶球', kind: 'balloon', x: -5.0, y: 6.8, z: 22.0 },
  { label: '海风金靶球', kind: 'balloon', x: 10.5, y: 7.4, z: 36.0 },
];

/**
 * Cozy Valley & Ocean Shooting Range System:
 * Wooden bullseye boards, bobbing ocean buoys, and sky target balloons
 * that pop with celebratory sparks & coin bounties when shot!
 */
export class ShootingRangeSystem {
  public readonly group = new THREE.Group();
  public readonly targets: ShootingTargetEntry[] = [];
  private tracers: BulletTracer[] = [];

  constructor() {
    TARGET_SPECS.forEach((spec, idx) => {
      const wrap = new THREE.Group();
      wrap.position.set(spec.x, spec.y, spec.z);
      if (spec.rotY) wrap.rotation.y = spec.rotY;

      let hitMesh: THREE.Mesh;
      let bullseyeMesh: THREE.Mesh;

      if (spec.kind === 'board') {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.8, 8), matte('#7a5336', 0.88));
        post.position.y = 0.9;
        wrap.add(post);

        const outer = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.14, 20), matte('#fffaf0', 0.72));
        outer.rotation.x = Math.PI / 2;
        outer.position.y = 1.95;
        wrap.add(outer);

        const mid = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.66, 0.16, 18), matte('#e0483e', 0.65));
        mid.rotation.x = Math.PI / 2;
        mid.position.y = 1.95;
        wrap.add(mid);

        const inner = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.18, 16), matte('#fffaf0', 0.65));
        inner.rotation.x = Math.PI / 2;
        inner.position.y = 1.95;
        wrap.add(inner);

        const bull = new THREE.Mesh(
          new THREE.CylinderGeometry(0.2, 0.2, 0.22, 14),
          new THREE.MeshStandardMaterial({
            color: '#ffce3b',
            emissive: '#ff9d22',
            emissiveIntensity: 0.35,
            roughness: 0.4,
          }),
        );
        bull.rotation.x = Math.PI / 2;
        bull.position.y = 1.95;
        wrap.add(bull);

        hitMesh = outer;
        bullseyeMesh = bull;
      } else if (spec.kind === 'buoy') {
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.95, 0.55, 14), matte('#e04b3e', 0.62));
        base.position.y = 0.25;
        wrap.add(base);

        const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.72, 0.5, 14), matte('#fffaf0', 0.62));
        stripe.position.y = 0.75;
        wrap.add(stripe);

        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.25, 8), matte('#4a5460', 0.5));
        mast.position.y = 1.5;
        wrap.add(mast);

        const beacon = new THREE.Mesh(
          new THREE.SphereGeometry(0.32, 12, 10),
          new THREE.MeshStandardMaterial({
            color: '#ffd84a',
            emissive: '#ffaa22',
            emissiveIntensity: 0.55,
            roughness: 0.3,
          }),
        );
        beacon.position.y = 2.18;
        wrap.add(beacon);

        hitMesh = base;
        bullseyeMesh = beacon;
      } else {
        const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.3, 4), matte('#e8dec8', 0.9));
        cord.position.y = -0.8;
        wrap.add(cord);

        const bal = new THREE.Mesh(
          new THREE.SphereGeometry(0.75, 16, 14),
          new THREE.MeshStandardMaterial({
            color: idx % 2 === 0 ? '#eb5952' : '#f5b841',
            emissive: idx % 2 === 0 ? '#7a1f1b' : '#7a5210',
            emissiveIntensity: 0.22,
            roughness: 0.35,
          }),
        );
        bal.scale.set(0.95, 1.12, 0.95);
        wrap.add(bal);

        const star = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.28, 0),
          new THREE.MeshStandardMaterial({
            color: '#fff4a8',
            emissive: '#ffcf48',
            emissiveIntensity: 0.5,
          }),
        );
        star.position.y = 0.05;
        wrap.add(star);

        hitMesh = bal;
        bullseyeMesh = star;
      }

      wrap.traverse((c) => {
        if ((c as THREE.Mesh).isMesh) {
          c.castShadow = spec.kind !== 'balloon';
          c.receiveShadow = true;
        }
      });

      hitMesh.userData = { targetId: idx, isBullseye: false };
      bullseyeMesh.userData = { targetId: idx, isBullseye: true };

      this.group.add(wrap);
      this.targets.push({
        id: idx,
        label: spec.label,
        kind: spec.kind,
        group: wrap,
        hitMesh,
        bullseyeMesh,
        baseX: spec.x,
        baseY: spec.y,
        baseZ: spec.z,
        phase: idx * 1.35,
        alive: true,
        respawnTimer: 0,
      });
    });
  }

  public getShootableMeshes(): THREE.Object3D[] {
    const out: THREE.Object3D[] = [];
    for (const t of this.targets) {
      if (!t.alive) continue;
      out.push(t.bullseyeMesh, t.hitMesh);
    }
    return out;
  }

  public markTargetHit(targetId: number): ShootingTargetEntry | null {
    const t = this.targets[targetId];
    if (!t || !t.alive) return null;
    t.alive = false;
    t.respawnTimer = 5.5;
    t.group.visible = false;
    return t;
  }

  public spawnTracer(from: THREE.Vector3, to: THREE.Vector3, colorHex = 0xffe484): void {
    const geo = new THREE.BufferGeometry().setFromPoints([from.clone(), to.clone()]);
    const mat = new THREE.LineBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.92,
    });
    const line = new THREE.Line(geo, mat);
    this.group.add(line);
    this.tracers.push({ line, life: 0, maxLife: 0.22 });
  }

  public update(elapsed: number, dt: number): void {
    for (const t of this.targets) {
      if (!t.alive) {
        t.respawnTimer -= dt;
        if (t.respawnTimer <= 0) {
          t.alive = true;
          t.group.visible = true;
          t.group.scale.setScalar(0.15);
        }
        continue;
      }

      // Smooth respawn pop-in scale
      if (t.group.scale.x < 0.99) {
        const s = Math.min(1, t.group.scale.x + dt * 4.5);
        t.group.scale.setScalar(s);
      }

      if (t.kind === 'buoy') {
        t.group.position.y = t.baseY + Math.sin(elapsed * 2.1 + t.phase) * 0.18;
        t.group.rotation.z = Math.sin(elapsed * 1.6 + t.phase) * 0.1;
      } else if (t.kind === 'balloon') {
        t.group.position.y = t.baseY + Math.sin(elapsed * 1.4 + t.phase) * 0.75;
        t.group.position.x = t.baseX + Math.cos(elapsed * 0.8 + t.phase) * 1.6;
        t.group.rotation.y = elapsed * 0.8;
      } else {
        // Gentle idle wind sway on wooden target boards
        t.group.rotation.z = Math.sin(elapsed * 1.8 + t.phase) * 0.025;
      }
    }

    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const tr = this.tracers[i];
      tr.life += dt;
      if (tr.life >= tr.maxLife) {
        this.group.remove(tr.line);
        tr.line.geometry.dispose();
        (tr.line.material as THREE.Material).dispose();
        this.tracers.splice(i, 1);
      } else {
        (tr.line.material as THREE.LineBasicMaterial).opacity = Math.max(0, 1 - tr.life / tr.maxLife);
      }
    }
  }
}
