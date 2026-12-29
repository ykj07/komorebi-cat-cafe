import * as THREE from 'three';
import { resolveWorldCollision } from './collision.ts';
import { findClip, instantiateNormalizedGLB } from './glbLoader.ts';

interface WildlifeAgent {
  id: string;
  label: string;
  file: string;
  targetHeight: number;
  homeX: number;
  homeZ: number;
  roamRadius: number;
  speed: number;
  isStaticMesh?: boolean;
  group: THREE.Group;
  mixer: THREE.AnimationMixer | null;
  walkAction: THREE.AnimationAction | null;
  idleAction: THREE.AnimationAction | null;
  eatAction: THREE.AnimationAction | null;
  currentAnim: 'walk' | 'idle' | 'eat';
  x: number;
  z: number;
  targetX: number;
  targetZ: number;
  yaw: number;
  walkPhase: number;
  state: 'walk' | 'idle' | 'eat';
  timer: number;
}

interface FlyingBird {
  group: THREE.Group;
  cx: number;
  cz: number;
  rx: number;
  rz: number;
  baseY: number;
  speed: number;
  phase: number;
}

const WILDLIFE_SPECS: Array<{
  id: string;
  label: string;
  file: string;
  targetHeight: number;
  homeX: number;
  homeZ: number;
  roamRadius: number;
  speed: number;
  isStaticMesh?: boolean;
}> = [
  {
    id: 'meadow_deer_hd',
    label: '高精花鹿',
    file: 'deer_hd.glb',
    targetHeight: 1.92,
    homeX: -11.5,
    homeZ: -9.5,
    roamRadius: 6.5,
    speed: 2.0,
    isStaticMesh: true,
  },
  {
    id: 'valley_fox_hd',
    label: '林间小赤狐',
    file: 'vis_fox.glb',
    targetHeight: 1.05,
    homeX: -14.2,
    homeZ: 8.8,
    roamRadius: 5.8,
    speed: 2.2,
    isStaticMesh: true,
  },
  {
    id: 'meadow_shiba_hd',
    label: '庭院小柴犬',
    file: 'vis_shiba.glb',
    targetHeight: 1.02,
    homeX: 6.8,
    homeZ: 10.6,
    roamRadius: 5.2,
    speed: 2.1,
    isStaticMesh: true,
  },
  {
    id: 'coastal_alpaca',
    label: '草坪白羊驼',
    file: 'Alpaca.glb',
    targetHeight: 1.85,
    homeX: 11.5,
    homeZ: 19.5,
    roamRadius: 6.0,
    speed: 1.8,
  },
  {
    id: 'east_deer',
    label: '溪岸小鹿',
    file: 'Deer.glb',
    targetHeight: 1.72,
    homeX: 26.5,
    homeZ: -8.5,
    roamRadius: 5.2,
    speed: 1.95,
  },
];

/**
 * High-Poly PBR Wildlife + Coastal Seagulls System (20k-poly CC0 GLB animals + skeletal animated wildlife).
 */
export class ValleyWildlifeSystem {
  public readonly group = new THREE.Group();
  private agents: WildlifeAgent[] = [];
  private birds: FlyingBird[] = [];

  constructor() {
    for (const spec of WILDLIFE_SPECS) {
      const wrap = new THREE.Group();
      wrap.position.set(spec.homeX, 0.02, spec.homeZ);
      this.group.add(wrap);

      const agent: WildlifeAgent = {
        ...spec,
        group: wrap,
        mixer: null,
        walkAction: null,
        idleAction: null,
        eatAction: null,
        currentAnim: 'idle',
        x: spec.homeX,
        z: spec.homeZ,
        targetX: spec.homeX,
        targetZ: spec.homeZ,
        yaw: Math.random() * Math.PI * 2,
        walkPhase: Math.random() * Math.PI * 2,
        state: 'idle',
        timer: 1.0 + Math.random() * 2.5,
      };
      this.agents.push(agent);

      void instantiateNormalizedGLB(spec.file, {
        targetHeight: spec.targetHeight,
        groundAtZero: true,
        centerXZ: true,
        castShadow: true,
        receiveShadow: true,
      })
        .then((inst) => {
          wrap.add(inst.root);
          agent.mixer = inst.mixer;
          if (inst.mixer) {
            const walkClip = findClip(inst.clips, 'Walk');
            const idleClip = findClip(inst.clips, 'Idle');
            const eatClip = findClip(inst.clips, 'Eating');
            if (walkClip) agent.walkAction = inst.mixer.clipAction(walkClip);
            if (idleClip) agent.idleAction = inst.mixer.clipAction(idleClip);
            if (eatClip) agent.eatAction = inst.mixer.clipAction(eatClip);
            const starter = agent.idleAction ?? agent.walkAction;
            if (starter) starter.play();
          }
        })
        .catch(() => {
          // Silently skip if offline without ./models/
        });
    }

    // 2 High-Poly 20k-triangle PBR Seagulls gliding gracefully over the Southern Ocean & Lighthouse!
    const birdSpecs = [
      { cx: -6, cz: 39, rx: 14, rz: 9, baseY: 11.5, speed: 0.42, phase: 0 },
      { cx: 5, cz: 42, rx: 12, rz: 10, baseY: 13.8, speed: -0.36, phase: 2.6 },
    ];
    for (const bs of birdSpecs) {
      const bg = new THREE.Group();
      bg.position.set(bs.cx, bs.baseY, bs.cz);
      this.group.add(bg);
      this.birds.push({ group: bg, ...bs });
      void instantiateNormalizedGLB('seagull_hd.glb', {
        targetMaxDim: 0.92,
        groundAtZero: false,
        centerXZ: true,
        castShadow: false,
        receiveShadow: false,
      })
        .then((inst) => {
          bg.add(inst.root);
        })
        .catch(() => {});
    }
  }

  private switchAnim(agent: WildlifeAgent, next: 'walk' | 'idle' | 'eat'): void {
    if (agent.currentAnim === next) return;
    agent.currentAnim = next;
    const map = {
      walk: agent.walkAction,
      idle: agent.idleAction,
      eat: agent.eatAction ?? agent.idleAction,
    };
    const nextAct = map[next];
    if (!nextAct) return;
    for (const act of [agent.walkAction, agent.idleAction, agent.eatAction]) {
      if (act && act !== nextAct) act.fadeOut(0.28);
    }
    nextAct.reset().fadeIn(0.28).play();
  }

  public update(dt: number, elapsed = 0): void {
    for (const a of this.agents) {
      a.mixer?.update(dt);
      a.timer -= dt;

      if (a.state === 'walk') {
        const dx = a.targetX - a.x;
        const dz = a.targetZ - a.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.35 || a.timer <= 0) {
          a.state = Math.random() < 0.55 ? 'eat' : 'idle';
          a.timer = 2.6 + Math.random() * 3.2;
          this.switchAnim(a, a.state);
          a.group.rotation.z = 0;
          a.group.position.y = 0.02;
        } else {
          const step = Math.min(dist, a.speed * dt);
          const nx = a.x + (dx / dist) * step;
          const nz = a.z + (dz / dist) * step;
          const safe = resolveWorldCollision(nx, nz, 0.72);
          a.x = safe.x;
          a.z = safe.z;
          const desiredYaw = Math.atan2(dx, dz);
          let diff = ((desiredYaw - a.yaw + Math.PI) % (Math.PI * 2)) - Math.PI;
          if (diff < -Math.PI) diff += Math.PI * 2;
          a.yaw += diff * Math.min(1, dt * 6);
          a.walkPhase += dt * 7.5;
          const hop = a.isStaticMesh ? Math.abs(Math.sin(a.walkPhase)) * 0.1 : 0;
          a.group.position.set(a.x, 0.02 + hop, a.z);
          a.group.rotation.y = a.yaw;
          if (a.isStaticMesh) {
            a.group.rotation.z = Math.sin(a.walkPhase) * 0.04;
          }
          this.switchAnim(a, 'walk');
        }
      } else {
        if (a.isStaticMesh) {
          // Gentle organic breathing motion on 20k-poly sculpted PBR animals
          const breath = 1 + Math.sin(elapsed * 2.2 + a.walkPhase) * 0.015;
          a.group.scale.set(1, breath, 1);
        }
        if (a.timer <= 0) {
          const ang = Math.random() * Math.PI * 2;
          const r = 1.8 + Math.random() * a.roamRadius;
          const safe = resolveWorldCollision(
            a.homeX + Math.cos(ang) * r,
            Math.min(24.5, a.homeZ + Math.sin(ang) * r),
            0.72,
          );
          a.targetX = safe.x;
          a.targetZ = safe.z;
          a.state = 'walk';
          a.timer = 5.5 + Math.random() * 3.5;
          this.switchAnim(a, 'walk');
        }
      }
    }

    // Glide coastal 20k-poly PBR Seagulls gracefully over the Ocean & Lighthouse
    for (const b of this.birds) {
      const t = elapsed * b.speed + b.phase;
      const nx = b.cx + Math.cos(t) * b.rx;
      const nz = b.cz + Math.sin(t) * b.rz;
      const dx = -Math.sin(t) * b.rx * b.speed;
      const dz = Math.cos(t) * b.rz * b.speed;
      b.group.position.set(nx, b.baseY + Math.sin(t * 2.1) * 0.9, nz);
      b.group.rotation.y = Math.atan2(dx, dz);
      b.group.rotation.z = b.speed > 0 ? -0.18 : 0.18;
    }
  }
}
