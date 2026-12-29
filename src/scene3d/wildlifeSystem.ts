import * as THREE from 'three';
import { getGroundHeight, resolveWorldCollision } from './collision.ts';
import { findClip, instantiateNormalizedGLB } from './glbLoader.ts';

export interface WildlifeHpEntry {
  id: string;
  label: string;
  pos: THREE.Vector3;
  barHeight: number;
  hp: number;
  maxHp: number;
  damaged: boolean;
}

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
  maxHp: number;
  hp: number;
  bountyMult: number;
  alive: boolean;
  respawnTimer: number;
  panicTimer: number;
  hitHop: number;
  rotYOffset?: number;
  group: THREE.Group;
  visualPivot: THREE.Group;
  hitProxy: THREE.Mesh;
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
  id: string;
  label: string;
  group: THREE.Group;
  hitProxy: THREE.Mesh;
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
  hp: number;
  maxHp: number;
  bountyMult: number;
  alive: boolean;
  respawnTimer: number;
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
  maxHp: number;
  bountyMult: number;
  rotYOffset?: number;
}> = [
  {
    id: 'meadow_deer',
    label: '林间花鹿',
    file: 'Deer.glb',
    targetHeight: 1.88,
    homeX: -11.5,
    homeZ: -9.5,
    roamRadius: 7.5,
    walkSpeed: 1.85,
    runSpeed: 4.1,
    maxHp: 110,
    bountyMult: 1.5,
  },
  {
    id: 'valley_fox',
    label: '林间小赤狐',
    file: 'Fox.glb',
    targetHeight: 0.94,
    homeX: -14.2,
    homeZ: 8.8,
    roamRadius: 7.0,
    walkSpeed: 2.15,
    runSpeed: 4.5,
    maxHp: 80,
    bountyMult: 1.3,
  },
  {
    id: 'meadow_shiba',
    label: '庭院小柴犬',
    file: 'ShibaInu.glb',
    targetHeight: 0.96,
    homeX: 6.8,
    homeZ: 10.6,
    roamRadius: 6.0,
    walkSpeed: 2.05,
    runSpeed: 4.2,
    maxHp: 75,
    bountyMult: 1.2,
  },
  {
    id: 'coastal_alpaca',
    label: '草坪白羊驼',
    file: 'Alpaca.glb',
    targetHeight: 1.82,
    homeX: 11.5,
    homeZ: 19.5,
    roamRadius: 6.8,
    walkSpeed: 1.75,
    runSpeed: 3.6,
    maxHp: 130,
    bountyMult: 1.6,
  },
  {
    id: 'east_deer',
    label: '溪岸小鹿',
    file: 'Deer.glb',
    targetHeight: 1.72,
    homeX: 26.5,
    homeZ: -8.5,
    roamRadius: 6.2,
    walkSpeed: 1.9,
    runSpeed: 4.0,
    maxHp: 110,
    bountyMult: 1.5,
  },
  // v12.0 Expanded Island Outer Wildlife
  {
    id: 'west_stag',
    label: '西林巨角鹿',
    file: 'Deer.glb',
    targetHeight: 2.15,
    homeX: -40.0,
    homeZ: -16.0,
    roamRadius: 9.5,
    walkSpeed: 1.95,
    runSpeed: 4.4,
    maxHp: 165,
    bountyMult: 2.2,
  },
  {
    id: 'north_fox',
    label: '北岭赤狐',
    file: 'Fox.glb',
    targetHeight: 1.02,
    homeX: 4.0,
    homeZ: -38.0,
    roamRadius: 8.5,
    walkSpeed: 2.25,
    runSpeed: 4.7,
    maxHp: 95,
    bountyMult: 1.6,
  },
  {
    id: 'east_alpaca',
    label: '枫林雪羊驼',
    file: 'Alpaca.glb',
    targetHeight: 1.92,
    homeX: 42.0,
    homeZ: 6.0,
    roamRadius: 8.5,
    walkSpeed: 1.8,
    runSpeed: 3.7,
    maxHp: 145,
    bountyMult: 1.9,
  },
  {
    id: 'south_shiba',
    label: '椰林浪犬',
    file: 'ShibaInu.glb',
    targetHeight: 0.98,
    homeX: -28.0,
    homeZ: 20.0,
    roamRadius: 7.5,
    walkSpeed: 2.1,
    runSpeed: 4.3,
    maxHp: 85,
    bountyMult: 1.4,
  },
];

const BIRD_SPECS: Array<{
  id: string;
  label: string;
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
  maxHp: number;
  bountyMult: number;
}> = [
  {
    id: 'bird_stork',
    label: '海湾白鹳',
    file: 'Stork.glb',
    targetMaxDim: 1.95,
    cx: -14,
    cz: 36,
    rx: 15,
    rz: 9.5,
    baseY: 11.2,
    speed: 0.34,
    phase: 0.4,
    flapSpeed: 1.15,
    maxHp: 55,
    bountyMult: 1.8,
  },
  {
    id: 'bird_flamingo',
    label: '灯塔火烈鸟',
    file: 'Flamingo.glb',
    targetMaxDim: 1.75,
    cx: 12,
    cz: 32,
    rx: 13.5,
    rz: 8.5,
    baseY: 12.6,
    speed: 0.29,
    phase: 2.5,
    flapSpeed: 1.05,
    maxHp: 55,
    bountyMult: 1.8,
  },
  {
    id: 'bird_parrot',
    label: '山谷彩鹦鹉',
    file: 'Parrot.glb',
    targetMaxDim: 1.15,
    cx: 4,
    cz: -4,
    rx: 16,
    rz: 12,
    baseY: 10.2,
    speed: 0.42,
    phase: 4.1,
    flapSpeed: 1.35,
    maxHp: 45,
    bountyMult: 1.7,
  },
  {
    id: 'bird_west_stork',
    label: '西崖飞鹳',
    file: 'Stork.glb',
    targetMaxDim: 2.0,
    cx: -42,
    cz: 2,
    rx: 14,
    rz: 12,
    baseY: 13.2,
    speed: 0.31,
    phase: 1.4,
    flapSpeed: 1.1,
    maxHp: 60,
    bountyMult: 2.0,
  },
  {
    id: 'bird_east_flamingo',
    label: '枫林火烈鸟',
    file: 'Flamingo.glb',
    targetMaxDim: 1.8,
    cx: 40,
    cz: -10,
    rx: 13,
    rz: 11,
    baseY: 12.4,
    speed: 0.33,
    phase: 3.7,
    flapSpeed: 1.08,
    maxHp: 60,
    bountyMult: 2.0,
  },
];

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

function angleDelta(a: number, b: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

const HIT_PROXY_MAT = new THREE.MeshBasicMaterial({
  color: 0xffffff,
  transparent: true,
  opacity: 0,
  depthWrite: false,
});

/**
 * Living Valley & Expanded Island Wildlife System (v12.0):
 * - 9 skeletal-animated ground animals + 5 morph-target wing-flapping birds
 * - Real HP bars, hit reactions (panic sprint + hop recoil), hunting bounties & respawn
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

      // Generous invisible hit proxy for crisp raycasting in combat
      const hitProxy = new THREE.Mesh(
        new THREE.BoxGeometry(spec.targetHeight * 0.72, spec.targetHeight * 0.95, spec.targetHeight * 1.15),
        HIT_PROXY_MAT,
      );
      hitProxy.position.y = spec.targetHeight * 0.48;
      hitProxy.userData = { wildlifeId: spec.id, isBullseye: false };
      wrap.add(hitProxy);

      this.group.add(wrap);

      const agent: WildlifeAgent = {
        ...spec,
        hp: spec.maxHp,
        alive: true,
        respawnTimer: 0,
        panicTimer: 0,
        hitHop: 0,
        group: wrap,
        visualPivot,
        hitProxy,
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
        .catch(() => {});
    }

    for (const bs of BIRD_SPECS) {
      const bg = new THREE.Group();
      bg.position.set(bs.cx, bs.baseY, bs.cz);
      const hitProxy = new THREE.Mesh(
        new THREE.SphereGeometry(bs.targetMaxDim * 0.65, 8, 6),
        HIT_PROXY_MAT,
      );
      hitProxy.userData = { wildlifeId: bs.id, isBullseye: true };
      bg.add(hitProxy);
      this.group.add(bg);

      const bird: FlyingBird = {
        id: bs.id,
        label: bs.label,
        group: bg,
        hitProxy,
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
        hp: bs.maxHp,
        maxHp: bs.maxHp,
        bountyMult: bs.bountyMult,
        alive: true,
        respawnTimer: 0,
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

  public getShootableMeshes(): THREE.Object3D[] {
    const out: THREE.Object3D[] = [];
    for (const a of this.agents) {
      if (a.alive) out.push(a.hitProxy);
    }
    for (const b of this.birds) {
      if (b.alive) out.push(b.hitProxy);
    }
    return out;
  }

  public getHpEntries(): WildlifeHpEntry[] {
    const out: WildlifeHpEntry[] = [];
    for (const a of this.agents) {
      if (!a.alive) continue;
      out.push({
        id: a.id,
        label: a.label,
        pos: a.group.position,
        barHeight: a.targetHeight + 0.55,
        hp: a.hp,
        maxHp: a.maxHp,
        damaged: a.hp < a.maxHp,
      });
    }
    for (const b of this.birds) {
      if (!b.alive) continue;
      out.push({
        id: b.id,
        label: b.label,
        pos: b.group.position,
        barHeight: 1.1,
        hp: b.hp,
        maxHp: b.maxHp,
        damaged: b.hp < b.maxHp,
      });
    }
    return out;
  }

  public damageWildlife(
    wildlifeId: string,
    damage: number,
  ): { label: string; bountyMult: number; destroyed: boolean; hp: number; maxHp: number } | null {
    const a = this.agents.find((x) => x.id === wildlifeId);
    if (a && a.alive) {
      a.hp = Math.max(0, a.hp - Math.max(1, Math.round(damage)));
      a.hitHop = 1.0;
      if (a.hp <= 0) {
        a.alive = false;
        a.respawnTimer = 12.0;
        a.group.visible = false;
        return { label: a.label, bountyMult: a.bountyMult, destroyed: true, hp: 0, maxHp: a.maxHp };
      }
      // Startle & sprint away!
      a.panicTimer = 4.5;
      a.state = 'run';
      a.timer = 4.5;
      const fleeAngle = Math.random() * Math.PI * 2;
      a.targetX = a.homeX + Math.cos(fleeAngle) * a.roamRadius;
      a.targetZ = a.homeZ + Math.sin(fleeAngle) * a.roamRadius;
      this.switchAnim(a, 'run');
      return { label: a.label, bountyMult: a.bountyMult, destroyed: false, hp: a.hp, maxHp: a.maxHp };
    }

    const b = this.birds.find((x) => x.id === wildlifeId);
    if (b && b.alive) {
      b.hp = Math.max(0, b.hp - Math.max(1, Math.round(damage)));
      if (b.hp <= 0) {
        b.alive = false;
        b.respawnTimer = 14.0;
        b.group.visible = false;
        return { label: b.label, bountyMult: b.bountyMult, destroyed: true, hp: 0, maxHp: b.maxHp };
      }
      return { label: b.label, bountyMult: b.bountyMult, destroyed: false, hp: b.hp, maxHp: b.maxHp };
    }

    return null;
  }

  private switchAnim(agent: WildlifeAgent, next: 'walk' | 'run' | 'idle' | 'eat'): void {
    if (agent.currentAnim === next) return;
    agent.currentAnim = next;
    if (!agent.mixer) return;
    const map = {
      walk: agent.walkAction ?? agent.idleAction,
      run: agent.runAction ?? agent.walkAction ?? agent.idleAction,
      idle: agent.idleAction ?? agent.walkAction,
      eat: agent.eatAction ?? agent.idleAction,
    };
    const nextAct = map[next];
    if (!nextAct) return;
    for (const act of [agent.walkAction, agent.runAction, agent.idleAction, agent.eatAction]) {
      if (act && act !== nextAct) act.fadeOut(0.24);
    }
    nextAct.reset().fadeIn(0.24).play();
  }

  public update(dt: number, elapsed: number): void {
    const safeDt = Math.min(dt, 0.08);

    for (const a of this.agents) {
      if (!a.alive) {
        a.respawnTimer -= safeDt;
        if (a.respawnTimer <= 0) {
          a.alive = true;
          a.hp = a.maxHp;
          a.panicTimer = 0;
          a.x = a.homeX;
          a.z = a.homeZ;
          a.group.visible = true;
          a.group.scale.setScalar(0.2);
        }
        continue;
      }

      if (a.group.scale.x < 1) {
        a.group.scale.setScalar(Math.min(1, a.group.scale.x + safeDt * 3.0));
      }
      if (a.hitHop > 0) a.hitHop = Math.max(0, a.hitHop - safeDt * 4.2);
      if (a.panicTimer > 0) a.panicTimer = Math.max(0, a.panicTimer - safeDt);

      a.timer -= safeDt;
      if (a.timer <= 0) {
        if (a.state === 'idle' || a.state === 'eat') {
          const angle = Math.random() * Math.PI * 2;
          const dist = 2.6 + Math.random() * (a.roamRadius - 2.0);
          const candidateX = a.homeX + Math.cos(angle) * dist;
          const candidateZ = a.homeZ + Math.sin(angle) * dist;
          const safe = resolveWorldCollision(candidateX, candidateZ, 0.72);
          a.targetX = safe.x;
          a.targetZ = safe.z;
          const wantsRun = Math.random() < 0.25 && dist > 4.2;
          a.state = wantsRun ? 'run' : 'walk';
          a.timer = wantsRun ? 2.5 + Math.random() * 2.0 : 4.2 + Math.random() * 4.5;
          this.switchAnim(a, a.state);
        } else {
          a.state = Math.random() < 0.48 && a.eatAction ? 'eat' : 'idle';
          a.timer = 2.6 + Math.random() * 3.6;
          this.switchAnim(a, a.state);
        }
      }

      let desiredSpeed = 0;
      if (a.state === 'walk' || a.state === 'run') {
        const dx = a.targetX - a.x;
        const dz = a.targetZ - a.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.45) {
          a.state = Math.random() < 0.5 && a.eatAction ? 'eat' : 'idle';
          a.timer = 2.2 + Math.random() * 3.2;
          this.switchAnim(a, a.state);
        } else {
          const desiredYaw = Math.atan2(dx, dz);
          const turnDiff = angleDelta(a.yaw, desiredYaw);
          const turnRate = a.state === 'run' ? 6.5 : 4.4;
          a.yaw = lerpAngle(a.yaw, desiredYaw, Math.min(1, safeDt * turnRate));

          const alignment = Math.max(0.15, Math.cos(Math.min(Math.PI * 0.5, Math.abs(turnDiff))));
          const slowNearStop = Math.min(1, dist / 1.4);
          const baseSpd = a.state === 'run' ? a.runSpeed * (a.panicTimer > 0 ? 1.25 : 1) : a.walkSpeed;
          desiredSpeed = baseSpd * alignment * slowNearStop;

          const targetBank = Math.max(-0.14, Math.min(0.14, -turnDiff * 0.22));
          a.bankAngle += (targetBank - a.bankAngle) * Math.min(1, safeDt * 6);
        }
      } else {
        a.bankAngle += (0 - a.bankAngle) * Math.min(1, safeDt * 6);
      }

      const accel = desiredSpeed > a.currentSpeed ? 5.5 : 7.5;
      a.currentSpeed += (desiredSpeed - a.currentSpeed) * Math.min(1, safeDt * accel);

      if (a.currentSpeed > 0.05) {
        const nx = a.x + Math.sin(a.yaw) * a.currentSpeed * safeDt;
        const nz = a.z + Math.cos(a.yaw) * a.currentSpeed * safeDt;
        const safe = resolveWorldCollision(nx, nz, 0.68);
        const moved = Math.hypot(safe.x - a.x, safe.z - a.z);
        a.x = safe.x;
        a.z = safe.z;
        if (moved < a.currentSpeed * safeDt * 0.25 && a.state !== 'idle') {
          a.timer = 0;
        }
      }

      const gy = getGroundHeight(a.x, a.z);
      const hopOffset = Math.sin(a.hitHop * Math.PI) * 0.45;
      a.group.position.set(a.x, gy + hopOffset, a.z);
      a.group.rotation.y = a.yaw;
      a.visualPivot.rotation.z = a.bankAngle;

      if (a.mixer) {
        if (a.currentAnim === 'walk' && a.walkAction) {
          a.walkAction.timeScale = Math.max(0.55, Math.min(1.5, a.currentSpeed / a.walkSpeed));
        } else if (a.currentAnim === 'run' && a.runAction) {
          a.runAction.timeScale = Math.max(0.75, Math.min(1.75, a.currentSpeed / a.runSpeed));
        }
        a.mixer.update(safeDt);
      }
    }

    for (const b of this.birds) {
      if (!b.alive) {
        b.respawnTimer -= safeDt;
        if (b.respawnTimer <= 0) {
          b.alive = true;
          b.hp = b.maxHp;
          b.group.visible = true;
        }
        continue;
      }
      const t = elapsed * b.speed + b.phase;
      const nx = b.cx + Math.cos(t) * b.rx;
      const nz = b.cz + Math.sin(t) * b.rz;
      const ny = b.baseY + Math.sin(t * 2.1) * 1.15;

      const vx = -Math.sin(t) * b.rx * b.speed;
      const vz = Math.cos(t) * b.rz * b.speed;
      const vy = Math.cos(t * 2.1) * 1.15 * 2.1 * b.speed;

      b.group.position.set(nx, ny, nz);
      b.group.rotation.y = Math.atan2(vx, vz);
      b.group.rotation.x = Math.max(-0.22, Math.min(0.22, -vy * 0.08));
      b.group.rotation.z = -0.24;

      if (b.mixer) {
        if (b.action) {
          b.action.setEffectiveTimeScale(b.flapSpeed * (vy > 0.2 ? 1.28 : 0.88));
        }
        b.mixer.update(safeDt);
      }
    }
  }
}
