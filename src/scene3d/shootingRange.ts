import * as THREE from 'three';

export type ShootingTargetKind = 'board' | 'buoy' | 'balloon' | 'armor' | 'boss';

export interface ShootingTargetEntry {
  id: number;
  label: string;
  kind: ShootingTargetKind;
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  bullseyeMesh: THREE.Mesh;
  baseX: number;
  baseY: number;
  baseZ: number;
  barHeight: number;
  patrolRadius: number;
  phase: number;
  hp: number;
  maxHp: number;
  bountyMult: number;
  recoilTilt: number;
  alive: boolean;
  respawnTimer: number;
}

interface BulletTracer {
  line: THREE.Line;
  life: number;
  maxLife: number;
}

function matte(
  color: THREE.ColorRepresentation,
  roughness = 0.72,
  metalness = 0.08,
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

const TARGET_SPECS: Array<{
  label: string;
  kind: ShootingTargetKind;
  x: number;
  y: number;
  z: number;
  rotY?: number;
  maxHp: number;
  bountyMult: number;
  patrolRadius?: number;
}> = [
  // Central Meadow & Valley Wooden Bullseye Boards (60 HP)
  { label: '西林靶盘', kind: 'board', x: -16.5, y: 0.02, z: -12.0, rotY: 0.5, maxHp: 60, bountyMult: 1 },
  { label: '花圃远靶', kind: 'board', x: -24.0, y: 0.02, z: 5.5, rotY: 1.2, maxHp: 60, bountyMult: 1 },
  { label: '东岸木桥靶', kind: 'board', x: 25.5, y: 0.02, z: -5.5, rotY: -1.1, maxHp: 60, bountyMult: 1 },
  { label: '山丘高台靶', kind: 'board', x: 5.5, y: 0.02, z: -21.5, rotY: 0.1, maxHp: 60, bountyMult: 1 },
  // Coastal Ocean Floating Buoys (95 HP)
  { label: '近海红心浮标', kind: 'buoy', x: -8.5, y: 0.15, z: 48.0, maxHp: 95, bountyMult: 1.4 },
  { label: '灯塔远海浮标', kind: 'buoy', x: -22.0, y: 0.15, z: 56.0, maxHp: 95, bountyMult: 1.5 },
  { label: '帆船旁海靶标', kind: 'buoy', x: 18.0, y: 0.15, z: 52.0, maxHp: 95, bountyMult: 1.4 },
  // Sky Target Balloons drifting gently (45 HP)
  { label: '云端红靶球', kind: 'balloon', x: -5.0, y: 6.8, z: 22.0, maxHp: 45, bountyMult: 1.1 },
  { label: '海风金靶球', kind: 'balloon', x: 10.5, y: 7.4, z: 36.0, maxHp: 45, bountyMult: 1.2 },
  // v11.0 Expanded World: Armored Patrol Steel Targets (150 HP, moving!)
  { label: '西野重甲巡逻靶', kind: 'armor', x: -34.0, y: 0.02, z: -6.0, rotY: 1.35, maxHp: 150, bountyMult: 2.2, patrolRadius: 4.5 },
  { label: '西高地重甲靶', kind: 'armor', x: -38.0, y: 0.02, z: 12.0, rotY: 1.1, maxHp: 150, bountyMult: 2.2, patrolRadius: 3.8 },
  { label: '东枫林铁甲哨靶', kind: 'armor', x: 35.5, y: 0.02, z: -8.0, rotY: -1.4, maxHp: 150, bountyMult: 2.3, patrolRadius: 4.2 },
  { label: '北岭精钢重靶', kind: 'armor', x: -10.0, y: 0.02, z: -36.0, rotY: 0.15, maxHp: 170, bountyMult: 2.5, patrolRadius: 5.0 },
  // v11.0 Expanded Ocean: Giant Boss Target Ship (300 HP!)
  { label: '深海巨型靶船 Boss', kind: 'boss', x: 2.0, y: 0.18, z: 62.0, rotY: 0.18, maxHp: 300, bountyMult: 4.5, patrolRadius: 6.5 },
];

/**
 * Valley & Expanded Ocean Shooting Range System (v11.0):
 * Real HP bars, hit knockback recoil, armored patrol targets, and a 300 HP Giant Boss Target Ship!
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
      let barHeight = 3.1;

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
        barHeight = 3.15;
      } else if (spec.kind === 'armor') {
        // Heavy Armored Steel Patrol Target with glowing amber core
        const base = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.36, 1.1), matte('#3c434d', 0.45, 0.72));
        base.position.y = 0.18;
        wrap.add(base);

        const torso = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.9, 0.34), matte('#4c5766', 0.38, 0.78));
        torso.position.y = 1.32;
        wrap.add(torso);

        const shoulderL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.7, 0.42), matte('#2d333c', 0.4, 0.8));
        shoulderL.position.set(-0.78, 1.82, 0);
        const shoulderR = shoulderL.clone();
        shoulderR.position.x = 0.78;
        wrap.add(shoulderL, shoulderR);

        const headPlate = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.65, 0.38), matte('#373f4a', 0.36, 0.82));
        headPlate.position.y = 2.55;
        wrap.add(headPlate);

        const core = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.32, 0),
          new THREE.MeshStandardMaterial({
            color: '#ff7b3b',
            emissive: '#ff521b',
            emissiveIntensity: 0.75,
            roughness: 0.25,
          }),
        );
        core.position.set(0, 1.65, 0.24);
        wrap.add(core);

        hitMesh = torso;
        bullseyeMesh = core;
        barHeight = 3.4;
      } else if (spec.kind === 'boss') {
        // Giant Ocean Boss Target Ship with twin masts & glowing ruby crystal bullseye!
        const hull = new THREE.Mesh(new THREE.BoxGeometry(6.4, 1.45, 2.5), matte('#5c3924', 0.82, 0.08));
        hull.position.y = 0.7;
        wrap.add(hull);

        const trim = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.28, 2.65), matte('#d9a441', 0.42, 0.65));
        trim.position.y = 1.45;
        wrap.add(trim);

        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 5.2, 10), matte('#4a2d1b', 0.85));
        mast.position.y = 3.8;
        wrap.add(mast);

        const sail = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.6, 0.12), matte('#f4ead5', 0.78));
        sail.position.set(0, 4.1, 0.18);
        wrap.add(sail);

        const skullRing = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.18, 18), matte('#d9413b', 0.5));
        skullRing.rotation.x = Math.PI / 2;
        skullRing.position.set(0, 4.1, 0.26);
        wrap.add(skullRing);

        const crystal = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.58, 0),
          new THREE.MeshStandardMaterial({
            color: '#ffdf4d',
            emissive: '#ff8c1a',
            emissiveIntensity: 0.85,
            roughness: 0.2,
          }),
        );
        crystal.position.set(0, 4.1, 0.42);
        wrap.add(crystal);

        hitMesh = sail;
        bullseyeMesh = crystal;
        barHeight = 6.9;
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
        barHeight = 2.95;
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
        barHeight = 1.35;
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
        barHeight,
        patrolRadius: spec.patrolRadius ?? 0,
        phase: idx * 1.35,
        hp: spec.maxHp,
        maxHp: spec.maxHp,
        bountyMult: spec.bountyMult,
        recoilTilt: 0,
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

  public damageTarget(
    targetId: number,
    damage: number,
  ): { entry: ShootingTargetEntry; destroyed: boolean; hp: number; maxHp: number } | null {
    const t = this.targets[targetId];
    if (!t || !t.alive) return null;
    t.hp = Math.max(0, t.hp - Math.max(1, Math.round(damage)));
    t.recoilTilt = 0.45;
    if (t.hp <= 0) {
      t.alive = false;
      t.respawnTimer = t.kind === 'boss' ? 12.0 : t.kind === 'armor' ? 8.0 : 5.5;
      t.group.visible = false;
      return { entry: t, destroyed: true, hp: 0, maxHp: t.maxHp };
    }
    return { entry: t, destroyed: false, hp: t.hp, maxHp: t.maxHp };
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
          t.hp = t.maxHp;
          t.recoilTilt = 0;
          t.group.visible = true;
          t.group.scale.setScalar(0.15);
        }
        continue;
      }

      if (t.group.scale.x < 1) {
        const s = Math.min(1, t.group.scale.x + dt * 3.8);
        t.group.scale.setScalar(s);
      }
      if (t.recoilTilt > 0) {
        t.recoilTilt = Math.max(0, t.recoilTilt - dt * 2.8);
      }

      if (t.kind === 'buoy') {
        t.group.position.y = t.baseY + Math.sin(elapsed * 2.2 + t.phase) * 0.18;
        t.group.rotation.z = Math.sin(elapsed * 1.6 + t.phase) * 0.1 + t.recoilTilt * 0.5;
        t.group.rotation.x = Math.cos(elapsed * 1.3 + t.phase) * 0.08 - t.recoilTilt;
      } else if (t.kind === 'balloon') {
        t.group.position.y = t.baseY + Math.sin(elapsed * 1.45 + t.phase) * 0.55;
        t.group.position.x = t.baseX + Math.sin(elapsed * 0.65 + t.phase) * 1.6;
        t.group.rotation.y = elapsed * 0.5 + t.phase;
        t.group.rotation.x = -t.recoilTilt * 0.8;
      } else if (t.kind === 'armor') {
        t.group.position.x = t.baseX + Math.sin(elapsed * 0.65 + t.phase) * t.patrolRadius;
        t.group.rotation.x = -t.recoilTilt * 0.75;
        t.bullseyeMesh.rotation.y = elapsed * 2.4;
      } else if (t.kind === 'boss') {
        t.group.position.x = t.baseX + Math.sin(elapsed * 0.35 + t.phase) * t.patrolRadius;
        t.group.position.y = t.baseY + Math.sin(elapsed * 1.4 + t.phase) * 0.22;
        t.group.rotation.z = Math.sin(elapsed * 1.1 + t.phase) * 0.05;
        t.group.rotation.x = -t.recoilTilt * 0.35;
        t.bullseyeMesh.rotation.y = elapsed * 1.8;
      } else {
        t.group.rotation.z = Math.sin(elapsed * 1.1 + t.phase) * 0.03;
        t.group.rotation.x = -t.recoilTilt * 0.85;
      }
    }

    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const tr = this.tracers[i];
      tr.life += dt;
      const mat = tr.line.material as THREE.LineBasicMaterial;
      mat.opacity = Math.max(0, 1 - tr.life / tr.maxLife);
      if (tr.life >= tr.maxLife) {
        this.group.remove(tr.line);
        tr.line.geometry.dispose();
        mat.dispose();
        this.tracers.splice(i, 1);
      }
    }
  }
}
