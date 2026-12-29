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
  state: 'walk' | 'idle' | 'eat';
  timer: number;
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
}> = [
  {
    id: 'valley_fox',
    label: '林间赤狐',
    file: 'Fox.glb',
    targetHeight: 1.05,
    homeX: -14.5,
    homeZ: 8.5,
    roamRadius: 6.5,
    speed: 2.3,
  },
  {
    id: 'forest_deer',
    label: '日光梅花鹿',
    file: 'Deer.glb',
    targetHeight: 1.95,
    homeX: -12.0,
    homeZ: -10.5,
    roamRadius: 7.5,
    speed: 2.1,
  },
  {
    id: 'meadow_shiba',
    label: '柴犬阿黄',
    file: 'ShibaInu.glb',
    targetHeight: 0.98,
    homeX: 6.5,
    homeZ: 10.5,
    roamRadius: 5.5,
    speed: 2.2,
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
    label: '溪岸幼鹿',
    file: 'Deer.glb',
    targetHeight: 1.65,
    homeX: 26.5,
    homeZ: -8.5,
    roamRadius: 5.2,
    speed: 1.95,
  },
];

/**
 * Animated CC0 GLB Wildlife System (Quaternius Ultimate Animated Animals, CC0-1.0).
 * Brings finely-modeled, skeletal-animated Fox, Deer, Shiba Inu, and Alpaca roaming smoothly across the valley!
 */
export class ValleyWildlifeSystem {
  public readonly group = new THREE.Group();
  private agents: WildlifeAgent[] = [];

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

  public update(dt: number): void {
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
          a.group.position.set(a.x, 0.02, a.z);
          a.group.rotation.y = a.yaw;
          this.switchAnim(a, 'walk');
        }
      } else {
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
  }
}
