import * as THREE from 'three';
import { getGroundHeight, resolveWorldCollision } from './collision.ts';
import { findClip, instantiateNormalizedGLB } from './glbLoader.ts';

interface WildlifeAgent {
  id: string;
  label: string;
  file: string;
  targetHeight: number;
  homeX: number;
  homeZ: number;
  roamRadius: number;
  walkSpeed: number;
  runSpeed: number;
  rotYOffset?: number;
  group: THREE.Group;
  visualPivot: THREE.Group;
  mixer: THREE.AnimationMixer | null;
  walkAction: THREE.AnimationAction | null;
  runAction: THREE.AnimationAction | null;
  idleAction: THREE.AnimationAction | null;
  eatAction: THREE.AnimationAction | null;
  currentAnim: 'walk' | 'run' | 'idle' | 'eat';
  x: number;
  z: number;
  targetX: number;
  targetZ: number;
  yaw: number;
  currentSpeed: number;
  bankAngle: number;
  state: 'walk' | 'run' | 'idle' | 'eat';
  timer: number;
}

interface FlyingBird {
  group: THREE.Group;
  mixer: THREE.AnimationMixer | null;
  action: THREE.AnimationAction | null;
  cx: number;
  cz: number;
  rx: number;
  rz: number;
  baseY: number;
  speed: number;
  phase: number;
  flapSpeed: number;
}

const WILDLIFE_SPECS: Array<{
  id: string;
  label: string;
  file: string;
  targetHeight: number;
  homeX: number;
  homeZ: number;
  roamRadius: number;
  walkSpeed: number;
  runSpeed: number;
  rotYOffset?: number;
}> = [
  {
    id: 'meadow_deer',
    label: '林间花鹿',
    file: 'Deer.glb',
    targetHeight: 1.88,
    homeX: -11.5,
    homeZ: -9.5,
    roamRadius: 7.2,
    walkSpeed: 1.85,
    runSpeed: 3.9,
  },
  {
    id: 'valley_fox',
    label: '林间小赤狐',
    file: 'Fox.glb',
    targetHeight: 0.94,
    homeX: -14.2,
    homeZ: 8.8,
    roamRadius: 6.8,
    walkSpeed: 2.15,
    runSpeed: 4.3,
  },
  {
    id: 'meadow_shiba',
    label: '庭院小柴犬',
    file: 'ShibaInu.glb',
    targetHeight: 0.96,
    homeX: 6.8,
    homeZ: 10.6,
    roamRadius: 5.8,
    walkSpeed: 2.05,
    runSpeed: 4.1,
  },
  {
    id: 'coastal_alpaca',
    label: '草坪白羊驼',
    file: 'Alpaca.glb',
    targetHeight: 1.82,
    homeX: 11.5,
    homeZ: 19.5,
    roamRadius: 6.5,
    walkSpeed: 1.75,
    runSpeed: 3.5,
  },
  {
    id: 'east_deer',
    label: '溪岸小鹿',
    file: 'Deer.glb',
    targetHeight: 1.72,
    homeX: 26.5,
    homeZ: -8.5,
    roamRadius: 5.6,
    walkSpeed: 1.9,
    runSpeed: 3.85,
  },
];

const BIRD_SPECS: Array<{
  file: string;
  targetMaxDim: number;
  cx: number;
  cz: number;
  rx: number;
  rz: number;
  baseY: number;
  speed: number;
  phase: number;
  flapSpeed: number;
}> = [
  {
    file: 'Stork.glb',
    targetMaxDim: 1.55,
    cx: -5.5,
    cz: 38.5,
    rx: 15.5,
    rz: 10.5,
    baseY: 11.2,
    speed: 0.36,
    phase: 0.2,
    flapSpeed: 1.25,
  },
  {
    file: 'Flamingo.glb',
    targetMaxDim: 1.48,
    cx: 6.0,
    cz: 42.0,
    rx: 13.5,
    rz: 9.8,
    baseY: 13.4,
    speed: -0.32,
    phase: 2.4,
    flapSpeed: 1.18,
  },
  {
    file: 'Parrot.glb',
    targetMaxDim: 1.12,
    cx: 2.0,
    cz: 6.0,
    rx: 18.0,
    rz: 13.5,
    baseY: 12.6,
    speed: 0.42,
    phase: 4.1,
    flapSpeed: 1.55,
  },
];

/**
 * v9.1 100% Genuine Skeletal-Animated Wildlife (Fox, Deer, Shiba Inu, Alpaca)
 * + Morph-Target Wing-Flapping Soaring Birds (Stork, Flamingo, Parrot)
 * with smooth acceleration, speed-matched footstep animation (zero sliding),
 * and realistic turn-banking physics!
 */
export class ValleyWildlifeSystem {
  public readonly group = new THREE.Group();
  private agents: WildlifeAgent[] = [];
  private birds: FlyingBird[] = [];

  constructor() {
    for (const spec of WILDLIFE_SPECS) {
      const wrap = new THREE.Group();
      const visualPivot = new THREE.Group();
      wrap.add(visualPivot);
      const startY = getGroundHeight(spec.homeX, spec.homeZ);
      wrap.position.set(spec.homeX, startY, spec.homeZ);
      this.group.add(wrap);

      const agent: WildlifeAgent = {
        ...spec,
        group: wrap,
        visualPivot,
        mixer: null,
        walkAction: null,
        runAction: null,
        idleAction: null,
        eatAction: null,
        currentAnim: 'idle',
        x: spec.homeX,
        z: spec.homeZ,
        targetX: spec.homeX,
        targetZ: spec.homeZ,
        yaw: Math.random() * Math.PI * 2,
        currentSpeed: 0,
        bankAngle: 0,
        state: 'idle',
        timer: 0.8 + Math.random() * 2.2,
      };
      this.agents.push(agent);

      void instantiateNormalizedGLB(spec.file, {
        targetHeight: spec.targetHeight,
        groundAtZero: true,
        centerXZ: true,
        castShadow: true,
        receiveShadow: true,
        rotY: spec.rotYOffset,
      })
        .then((inst) => {
          visualPivot.add(inst.root);
          agent.mixer = inst.mixer;
          if (inst.mixer) {
            const walkClip = findClip(inst.clips, 'Walk');
            const runClip = findClip(inst.clips, 'Gallop') ?? findClip(inst.clips, 'Run');
            const idleClip =
              findClip(inst.clips, 'Idle') ??
              findClip(inst.clips, 'Survey') ??
              findClip(inst.clips, 'Idle_2');
            const eatClip = findClip(inst.clips, 'Eating') ?? findClip(inst.clips, 'Survey');

            if (walkClip) agent.walkAction = inst.mixer.clipAction(walkClip);
            if (runClip) agent.runAction = inst.mixer.clipAction(runClip);
            if (idleClip) agent.idleAction = inst.mixer.clipAction(idleClip);
            if (eatClip) agent.eatAction = inst.mixer.clipAction(eatClip);

            const starter = agent.idleAction ?? agent.walkAction;
            if (starter) {
              starter.time = Math.random() * 2.0;
              starter.play();
            }
          }
        })
        .catch(() => {
          // Silently skip if offline without ./models/
        });
    }

    // 3 Real Morph-Target Wing-Flapping Birds soaring gracefully over Ocean, Lighthouse & Valley!
    for (const bs of BIRD_SPECS) {
      const bg = new THREE.Group();
      bg.position.set(bs.cx, bs.baseY, bs.cz);
      this.group.add(bg);
      const bird: FlyingBird = {
        group: bg,
        mixer: null,
        action: null,
        cx: bs.cx,
        cz: bs.cz,
        rx: bs.rx,
        rz: bs.rz,
        baseY: bs.baseY,
        speed: bs.speed,
        phase: bs.phase,
        flapSpeed: bs.flapSpeed,
      };
      this.birds.push(bird);

      void instantiateNormalizedGLB(bs.file, {
        targetMaxDim: bs.targetMaxDim,
        groundAtZero: false,
        centerXZ: true,
        castShadow: false,
        receiveShadow: false,
      })
        .then((inst) => {
          bg.add(inst.root);
          bird.mixer = inst.mixer;
          if (inst.mixer && inst.clips.length > 0) {
            const act = inst.mixer.clipAction(inst.clips[0]);
            act.time = Math.random() * 1.2;
            act.setEffectiveTimeScale(bs.flapSpeed);
            act.play();
            bird.action = act;
          }
        })
        .catch(() => {});
    }
  }

  private switchAnim(agent: WildlifeAgent, next: 'walk' | 'run' | 'idle' | 'eat'): void {
    if (agent.currentAnim === next) return;
    agent.currentAnim = next;
    const map: Record<'walk' | 'run' | 'idle' | 'eat', THREE.AnimationAction | null> = {
      walk: agent.walkAction ?? agent.runAction,
      run: agent.runAction ?? agent.walkAction,
      idle: agent.idleAction ?? agent.walkAction,
      eat: agent.eatAction ?? agent.idleAction,
    };
    const nextAct = map[next];
    if (!nextAct) return;
    const all = [agent.walkAction, agent.runAction, agent.idleAction, agent.eatAction];
    for (const act of all) {
      if (act && act !== nextAct) act.fadeOut(0.26);
    }
    nextAct.reset().fadeIn(0.26).play();
  }

  public update(dt: number, elapsed = 0): void {
    for (const a of this.agents) {
      a.timer -= dt;
      const isMovingState = a.state === 'walk' || a.state === 'run';

      if (isMovingState) {
        const dx = a.targetX - a.x;
        const dz = a.targetZ - a.z;
        const dist = Math.hypot(dx, dz);

        if (dist < 0.42 || a.timer <= 0) {
          a.state = Math.random() < 0.55 ? 'eat' : 'idle';
          a.timer = 2.8 + Math.random() * 3.6;
          this.switchAnim(a, a.state);
        } else {
          // Smooth arrival deceleration + crisp acceleration
          const desiredSpeed =
            a.state === 'run'
              ? Math.min(a.runSpeed, dist * 1.8 + 0.6)
              : Math.min(a.walkSpeed, dist * 1.6 + 0.45);
          a.currentSpeed += (desiredSpeed - a.currentSpeed) * Math.min(1, dt * 4.8);

          // Smooth curved turning before rushing forward
          const desiredYaw = Math.atan2(dx, dz);
          let diff = ((desiredYaw - a.yaw + Math.PI) % (Math.PI * 2)) - Math.PI;
          if (diff < -Math.PI) diff += Math.PI * 2;
          const turnDelta = diff * Math.min(1, dt * 4.5);
          a.yaw += turnDelta;

          // Move along facing vector when mostly aligned, preventing crab-sliding!
          const alignFactor = Math.max(0.22, Math.cos(Math.min(Math.PI * 0.5, Math.abs(diff))));
          const step = Math.min(dist, a.currentSpeed * alignFactor * dt);
          const nx = a.x + Math.sin(a.yaw) * step;
          const nz = a.z + Math.cos(a.yaw) * step;
          const safe = resolveWorldCollision(nx, nz, 0.72);
          const actualDist = Math.hypot(safe.x - a.x, safe.z - a.z);
          a.x = safe.x;
          a.z = safe.z;

          // If blocked by an obstacle, pick a fresh peaceful idle/eat pause
          if (actualDist < step * 0.25 && step > 0.01) {
            a.state = 'idle';
            a.timer = 1.6 + Math.random() * 1.8;
            this.switchAnim(a, 'idle');
          } else {
            const actualSpeed = actualDist / Math.max(0.001, dt);
            const wantRun = a.state === 'run' && actualSpeed > a.walkSpeed * 1.28;
            this.switchAnim(a, wantRun ? 'run' : 'walk');

            // Match skeletal playback speed directly to actual ground speed (zero foot-sliding!)
            if (wantRun && a.runAction) {
              a.runAction.timeScale = Math.max(0.75, Math.min(1.45, actualSpeed / a.runSpeed));
            } else if (a.walkAction) {
              a.walkAction.timeScale = Math.max(0.65, Math.min(1.5, actualSpeed / a.walkSpeed));
            }

            // Natural subtle body lean into turns
            const targetBank = Math.max(-0.14, Math.min(0.14, -turnDelta * 2.2));
            a.bankAngle += (targetBank - a.bankAngle) * Math.min(1, dt * 8);
          }
        }
      } else {
        a.currentSpeed += (0 - a.currentSpeed) * Math.min(1, dt * 6);
        a.bankAngle += (0 - a.bankAngle) * Math.min(1, dt * 7);

        if (a.timer <= 0) {
          const ang = Math.random() * Math.PI * 2;
          const r = 2.4 + Math.random() * a.roamRadius;
          const safe = resolveWorldCollision(
            a.homeX + Math.cos(ang) * r,
            Math.min(24.5, a.homeZ + Math.sin(ang) * r),
            0.72,
          );
          const travelDist = Math.hypot(safe.x - a.x, safe.z - a.z);
          a.targetX = safe.x;
          a.targetZ = safe.z;
          // Occasionally trot/gallop playfully on longer meadow dashes!
          a.state = travelDist > 6.5 && Math.random() < 0.35 ? 'run' : 'walk';
          a.timer = 6.0 + Math.random() * 4.0;
          this.switchAnim(a, a.state);
        }
      }

      const gy = getGroundHeight(a.x, a.z);
      a.group.position.set(a.x, gy, a.z);
      a.group.rotation.y = a.yaw;
      a.visualPivot.rotation.z = a.bankAngle;
      a.mixer?.update(dt);
    }

    // Real Wing-Flapping Birds gliding & climbing over Ocean, Lighthouse & Sunlit Valley!
    for (const b of this.birds) {
      const t = elapsed * b.speed + b.phase;
      const nx = b.cx + Math.cos(t) * b.rx;
      const nz = b.cz + Math.sin(t) * b.rz;
      const dx = -Math.sin(t) * b.rx * b.speed;
      const dz = Math.cos(t) * b.rz * b.speed;
      const dy = Math.cos(t * 2.1) * 0.9 * 2.1 * Math.abs(b.speed);

      b.group.position.set(nx, b.baseY + Math.sin(t * 2.1) * 0.9, nz);
      b.group.rotation.y = Math.atan2(dx, dz);
      // Pitch gently up on climbs and down on glides, bank into turn!
      b.group.rotation.x = Math.max(-0.22, Math.min(0.22, -dy * 0.18));
      b.group.rotation.z = b.speed > 0 ? -0.22 : 0.22;

      if (b.mixer && b.action) {
        // Flap faster when climbing, glide calmly when dipping!
        const climbBoost = dy > 0 ? 1.25 : 0.62;
        b.action.setEffectiveTimeScale(b.flapSpeed * climbBoost);
        b.mixer.update(dt);
      }
    }
  }
}
