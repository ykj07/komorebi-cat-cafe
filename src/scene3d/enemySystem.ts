import * as THREE from 'three';
import { getGroundHeight, isOnOuterIsland, resolveWorldCollision } from './collision.ts';
import { instantiateNormalizedGLB } from './glbLoader.ts';

export type EnemyKind = 'pirate' | 'skeleton' | 'boss';

export interface EnemyHitResult {
  name: string;
  damage: number;
  hp: number;
  maxHp: number;
  defeated: boolean;
  bountyCoins: number;
  bountyHearts: number;
  worldPos: THREE.Vector3;
}

interface EnemyAgent {
  id: string;
  kind: EnemyKind;
  name: string;
  group: THREE.Group;
  modelWrap: THREE.Group;
  hitMesh: THREE.Mesh;
  hpSprite: THREE.Sprite;
  hpCanvas: HTMLCanvasElement;
  hpTex: THREE.CanvasTexture;
  homeX: number;
  homeZ: number;
  onOuterIsland: boolean;
  x: number;
  z: number;
  heading: number;
  hp: number;
  maxHp: number;
  speed: number;
  aggroRange: number;
  attackRange: number;
  attackDamage: number;
  attackCooldown: number;
  attackTimer: number;
  bountyCoins: number;
  bountyHearts: number;
  dead: boolean;
  respawnTimer: number;
  hitFlash: number;
  knockY: number;
  patrolPhase: number;
  alerted: boolean;
}

export interface EnemySystem {
  group: THREE.Group;
  hitMeshes: THREE.Mesh[];
  applyHit(hitMesh: THREE.Object3D, damage: number): EnemyHitResult | null;
  getPositions(): Array<{ x: number; z: number; dead: boolean; kind: EnemyKind }>;
  update(
    elapsed: number,
    dt: number,
    playerX: number,
    playerZ: number,
    playerInBoat: boolean,
    onPlayerDamaged: (damage: number, attackerName: string) => void,
  ): void;
}

function redrawEnemyHpBar(
  canvas: HTMLCanvasElement,
  tex: THREE.CanvasTexture,
  name: string,
  hp: number,
  maxHp: number,
  alerted: boolean,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // Dark pill backdrop
  ctx.fillStyle = 'rgba(26, 18, 20, 0.78)';
  ctx.beginPath();
  ctx.roundRect(8, 6, w - 16, h - 12, 12);
  ctx.fill();

  // Name + alert icon
  ctx.font = 'bold 20px "Noto Sans SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = alerted ? '#ff7c6b' : '#ffe9cc';
  ctx.fillText(alerted ? `⚠️ ${name}` : name, w / 2, 30);

  // HP bar track
  const bx = 22;
  const by = 40;
  const bw = w - 44;
  const bh = 16;
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath();
  ctx.roundRect(bx, by, bw, bh, 8);
  ctx.fill();

  const ratio = Math.max(0, Math.min(1, hp / maxHp));
  ctx.fillStyle = ratio > 0.45 ? '#ef5350' : '#ff9800';
  if (ratio > 0) {
    ctx.beginPath();
    ctx.roundRect(bx, by, Math.max(8, bw * ratio), bh, 8);
    ctx.fill();
  }

  ctx.font = 'bold 12px monospace';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`${Math.ceil(hp)}/${maxHp}`, w / 2, by + 12.5);

  tex.needsUpdate = true;
}

export function createEnemySystem(): EnemySystem {
  const group = new THREE.Group();
  const hitMeshes: THREE.Mesh[] = [];
  const agents: EnemyAgent[] = [];

  const spawns: Array<{
    id: string;
    kind: EnemyKind;
    x: number;
    z: number;
    onOuter: boolean;
  }> = [
    // 2 Main-Island outer wilderness raiders (well away from cozy café courtyard!)
    { id: 'pirate_west', kind: 'pirate', x: -38.0, z: 12.5, onOuter: false },
    { id: 'pirate_east', kind: 'pirate', x: 42.0, z: -15.5, onOuter: false },
    // 4 Outer Pirate Treasure Island guardians (including 👑 Pirate King Boss!)
    { id: 'outer_pirate_1', kind: 'pirate', x: -8.5, z: 113.5, onOuter: true },
    { id: 'outer_pirate_2', kind: 'pirate', x: 9.2, z: 114.5, onOuter: true },
    { id: 'outer_boss_1', kind: 'boss', x: 0.5, z: 125.0, onOuter: true },
    { id: 'outer_boss_2', kind: 'skeleton', x: -10.5, z: 128.5, onOuter: true },
  ];

  spawns.forEach((sp, idx) => {
    const isPirateKing = sp.kind === 'boss';
    const isHeavy = sp.kind === 'skeleton' || isPirateKing;
    const name = isPirateKing ? '👑 黑胡子海盗王' : sp.kind === 'skeleton' ? '重甲骷髅船长' : '海盗掠夺者';
    const maxHp = isPirateKing ? 420 : sp.kind === 'skeleton' ? 220 : 120;

    const root = new THREE.Group();
    const gy = getGroundHeight(sp.x, sp.z);
    root.position.set(sp.x, gy, sp.z);
    group.add(root);

    const modelWrap = new THREE.Group();
    root.add(modelWrap);

    // Subtle hostile ground ring (radiant gold aura for Pirate King Boss!)
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(isPirateKing ? 1.05 : 0.68, isPirateKing ? 1.42 : 0.88, 24),
      new THREE.MeshBasicMaterial({
        color: isPirateKing ? '#ffd23f' : isHeavy ? '#ff3d57' : '#ff7b4a',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: isPirateKing ? 0.72 : 0.45,
        depthWrite: false,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.06;
    root.add(ring);

    // Generous invisible hitbox cylinder for crisp firearm & knife hit detection
    const hitMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(isPirateKing ? 0.92 : 0.68, isPirateKing ? 0.95 : 0.72, isPirateKing ? 2.9 : isHeavy ? 2.45 : 2.1, 10),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hitMesh.position.y = isPirateKing ? 1.45 : isHeavy ? 1.22 : 1.05;
    hitMesh.userData = { enemyId: sp.id };
    root.add(hitMesh);
    hitMeshes.push(hitMesh);

    // 3D Floating HP Bar Sprite
    const hpCanvas = document.createElement('canvas');
    hpCanvas.width = 256;
    hpCanvas.height = 68;
    const hpTex = new THREE.CanvasTexture(hpCanvas);
    hpTex.colorSpace = THREE.SRGBColorSpace;
    const hpSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: hpTex, transparent: true, depthTest: false }),
    );
    hpSprite.scale.set(isPirateKing ? 3.1 : 2.5, isPirateKing ? 0.82 : 0.66, 1);
    hpSprite.position.set(0, isPirateKing ? 3.35 : isHeavy ? 2.85 : 2.48, 0);
    root.add(hpSprite);
    redrawEnemyHpBar(hpCanvas, hpTex, name, maxHp, maxHp, false);

    // Load optimized CC0 PBR enemy model
    const glbFile = sp.kind === 'skeleton' ? 'enemy_skeleton_hd.glb' : 'enemy_pirate_hd.glb';
    void instantiateNormalizedGLB(glbFile, {
      targetMaxDim: isPirateKing ? 2.75 : isHeavy ? 2.25 : 1.95,
      groundAtZero: true,
      centerXZ: true,
      castShadow: true,
      receiveShadow: true,
    })
      .then((inst) => {
        modelWrap.add(inst.root);
      })
      .catch(() => {
        const body = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.4, 1.1, 6, 10),
          new THREE.MeshStandardMaterial({ color: isHeavy ? '#7b3f52' : '#9c3d2e', roughness: 0.7 }),
        );
        body.position.y = 1.0;
        modelWrap.add(body);
      });

    agents.push({
      id: sp.id,
      kind: sp.kind,
      name,
      group: root,
      modelWrap,
      hitMesh,
      hpSprite,
      hpCanvas,
      hpTex,
      homeX: sp.x,
      homeZ: sp.z,
      onOuterIsland: sp.onOuter,
      x: sp.x,
      z: sp.z,
      heading: idx * 1.1,
      hp: maxHp,
      maxHp,
      speed: isPirateKing ? 3.4 : isHeavy ? 3.1 : 3.7,
      aggroRange: isPirateKing ? 22 : isHeavy ? 20 : 18,
      attackRange: isPirateKing ? 2.8 : 2.45,
      attackDamage: isPirateKing ? 24 : isHeavy ? 18 : 12,
      attackCooldown: isPirateKing ? 1.35 : isHeavy ? 1.45 : 1.2,
      attackTimer: 0.4,
      bountyCoins: isPirateKing ? 220 : isHeavy ? 95 : 48,
      bountyHearts: isPirateKing ? 12 : isHeavy ? 5 : 2,
      dead: false,
      respawnTimer: 0,
      hitFlash: 0,
      knockY: 0,
      patrolPhase: idx * 1.7,
      alerted: false,
    });
  });

  return {
    group,
    hitMeshes,

    applyHit(hitMesh: THREE.Object3D, damage: number): EnemyHitResult | null {
      const id = (hitMesh.userData as { enemyId?: string } | undefined)?.enemyId;
      if (!id) return null;
      const e = agents.find((a) => a.id === id);
      if (!e || e.dead) return null;

      e.hp = Math.max(0, e.hp - damage);
      e.hitFlash = 0.22;
      e.knockY = 0.42;
      e.alerted = true;
      const defeated = e.hp <= 0;
      if (defeated) {
        e.dead = true;
        e.respawnTimer = 18.0;
        e.group.visible = false;
      } else {
        redrawEnemyHpBar(e.hpCanvas, e.hpTex, e.name, e.hp, e.maxHp, true);
      }

      return {
        name: e.name,
        damage,
        hp: e.hp,
        maxHp: e.maxHp,
        defeated,
        bountyCoins: defeated ? e.bountyCoins : 0,
        bountyHearts: defeated ? e.bountyHearts : 0,
        worldPos: new THREE.Vector3(e.x, getGroundHeight(e.x, e.z) + 1.8, e.z),
      };
    },

    getPositions() {
      return agents.map((e) => ({ x: e.x, z: e.z, dead: e.dead, kind: e.kind }));
    },

    update(elapsed, dt, playerX, playerZ, playerInBoat, onPlayerDamaged) {
      const playerOnOuter = isOnOuterIsland(playerX, playerZ, 3.0);

      for (const e of agents) {
        if (e.dead) {
          e.respawnTimer -= dt;
          if (e.respawnTimer <= 0) {
            e.dead = false;
            e.hp = e.maxHp;
            e.x = e.homeX;
            e.z = e.homeZ;
            e.alerted = false;
            e.group.visible = true;
            redrawEnemyHpBar(e.hpCanvas, e.hpTex, e.name, e.hp, e.maxHp, false);
          }
          continue;
        }

        if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
        if (e.knockY > 0) e.knockY = Math.max(0, e.knockY - dt * 2.2);
        if (e.attackTimer > 0) e.attackTimer = Math.max(0, e.attackTimer - dt);

        // Only aggro when player is on the same island and not safely far out in the boat
        const sameIsland = e.onOuterIsland ? playerOnOuter : !playerOnOuter && !playerInBoat;
        const distPlayer = Math.hypot(playerX - e.x, playerZ - e.z);
        const distHome = Math.hypot(e.x - e.homeX, e.z - e.homeZ);

        const shouldChase = sameIsland && distPlayer < e.aggroRange && distHome < 28;
        if (shouldChase !== e.alerted) {
          e.alerted = shouldChase;
          redrawEnemyHpBar(e.hpCanvas, e.hpTex, e.name, e.hp, e.maxHp, e.alerted);
        }

        let moveX = 0;
        let moveZ = 0;
        let moving = false;

        if (shouldChase) {
          if (distPlayer > e.attackRange * 0.85) {
            const nx = (playerX - e.x) / (distPlayer || 1);
            const nz = (playerZ - e.z) / (distPlayer || 1);
            moveX = nx * e.speed * dt;
            moveZ = nz * e.speed * dt;
            e.heading = Math.atan2(nx, nz);
            moving = true;
          } else {
            e.heading = Math.atan2(playerX - e.x, playerZ - e.z);
            if (e.attackTimer <= 0) {
              e.attackTimer = e.attackCooldown;
              onPlayerDamaged(e.attackDamage, e.name);
            }
          }
        } else {
          // Calm circular patrol around home point
          const t = elapsed * 0.45 + e.patrolPhase;
          const tx = e.homeX + Math.cos(t) * 4.5;
          const tz = e.homeZ + Math.sin(t) * 4.5;
          const dx = tx - e.x;
          const dz = tz - e.z;
          const d = Math.hypot(dx, dz);
          if (d > 0.25) {
            const step = Math.min(d, e.speed * 0.45 * dt);
            moveX = (dx / d) * step;
            moveZ = (dz / d) * step;
            e.heading = Math.atan2(dx, dz);
            moving = true;
          }
        }

        if (moving) {
          const res = resolveWorldCollision(e.x + moveX, e.z + moveZ, 0.55, false);
          e.x = res.x;
          e.z = res.z;
        }

        const gy = getGroundHeight(e.x, e.z);
        const strideBob = moving ? Math.abs(Math.sin(elapsed * (shouldChase ? 11 : 6.5) + e.patrolPhase)) * 0.14 : 0;
        e.group.position.set(e.x, gy + strideBob + e.knockY, e.z);
        e.modelWrap.rotation.y = e.heading;
        e.modelWrap.rotation.z = moving ? Math.sin(elapsed * (shouldChase ? 11 : 6.5) + e.patrolPhase) * 0.08 : 0;
        // Scale pop slightly on hit flash
        const s = 1 + e.hitFlash * 0.35;
        e.modelWrap.scale.set(s, 1 / s, s);
      }
    },
  };
}
