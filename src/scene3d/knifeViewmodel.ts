import * as THREE from 'three';
import { getKnifeSkinDef } from '../data/knives.ts';
import type { KnifeModelId, KnifeSkinId } from '../types.ts';

function createKnifeSkinTexture(skinId: KnifeSkinId): THREE.CanvasTexture {
  const def = getKnifeSkinDef(skinId);
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, def.colors[0]);
  grad.addColorStop(0.5, def.colors[1]);
  grad.addColorStop(1, def.colors[2]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  if (def.pattern === 'brushed') {
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    for (let y = 0; y < 256; y += 3) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y + (y % 6 === 0 ? 1 : -1));
      ctx.stroke();
    }
  } else if (def.pattern === 'fade') {
    // Anodized iridescent metallic sheen bands
    const sheen = ctx.createLinearGradient(0, 0, 0, 256);
    sheen.addColorStop(0, 'rgba(255, 240, 130, 0.35)');
    sheen.addColorStop(0.5, 'rgba(255, 90, 180, 0.25)');
    sheen.addColorStop(1, 'rgba(100, 80, 255, 0.35)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, 256, 256);
  } else if (def.pattern === 'nebula') {
    // Swirling Doppler Ruby plasma wisps
    for (let i = 0; i < 18; i++) {
      const cx = (i * 53) % 256;
      const cy = (i * 89) % 256;
      const rg = ctx.createRadialGradient(cx, cy, 4, cx, cy, 58);
      rg.addColorStop(0, 'rgba(255, 130, 165, 0.42)');
      rg.addColorStop(1, 'rgba(90, 5, 25, 0)');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, 256, 256);
    }
  } else if (def.pattern === 'web') {
    // Crimson Web dark spiderweb lines
    ctx.strokeStyle = 'rgba(18, 8, 12, 0.72)';
    ctx.lineWidth = 2.2;
    const hubs: Array<[number, number]> = [
      [88, 96],
      [190, 178],
    ];
    for (const [hx, hy] of hubs) {
      for (let a = 0; a < 8; a++) {
        const ang = (Math.PI * 2 * a) / 8;
        ctx.beginPath();
        ctx.moveTo(hx, hy);
        ctx.lineTo(hx + Math.cos(ang) * 140, hy + Math.sin(ang) * 140);
        ctx.stroke();
      }
      for (let r = 22; r <= 96; r += 24) {
        ctx.beginPath();
        ctx.arc(hx, hy, r, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  } else if (def.pattern === 'dragon') {
    // Imperial golden dragon-scale arcs
    ctx.strokeStyle = 'rgba(255, 248, 195, 0.48)';
    ctx.lineWidth = 2;
    for (let row = 0; row < 12; row++) {
      for (let col = 0; col < 10; col++) {
        const x = col * 28 + (row % 2) * 14;
        const y = row * 22;
        ctx.beginPath();
        ctx.arc(x, y, 13, 0, Math.PI);
        ctx.stroke();
      }
    }
  } else if (def.pattern === 'crystal') {
    // Frost-Amethyst faceted crystalline shards
    for (let i = 0; i < 24; i++) {
      const x = (i * 47) % 256;
      const y = (i * 71) % 256;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(200, 252, 255, 0.34)' : 'rgba(210, 125, 255, 0.28)';
      ctx.beginPath();
      ctx.moveTo(x, y - 28);
      ctx.lineTo(x + 22, y + 6);
      ctx.lineTo(x - 16, y + 26);
      ctx.closePath();
      ctx.fill();
    }
  } else if (def.pattern === 'sakura') {
    // Sakura Neon Cyber: glowing cyan circuit lines + pink blossom petals
    ctx.strokeStyle = 'rgba(56, 242, 255, 0.55)';
    ctx.lineWidth = 2.4;
    for (let y = 24; y < 256; y += 38) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(90, y);
      ctx.lineTo(125, y + 18);
      ctx.lineTo(256, y + 18);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255, 232, 246, 0.65)';
    for (let i = 0; i < 16; i++) {
      const px = (i * 61 + 19) % 256;
      const py = (i * 83 + 11) % 256;
      ctx.beginPath();
      ctx.ellipse(px, py, 9, 5, i * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export class KnifeViewmodelRig {
  public readonly root = new THREE.Group();
  private pivot = new THREE.Group();
  private bladeMat: THREE.MeshStandardMaterial;
  private edgeMat: THREE.MeshStandardMaterial;
  private gripMat: THREE.MeshStandardMaterial;
  private guardMat: THREE.MeshStandardMaterial;
  private slashArc: THREE.Mesh;
  private slashArcMat: THREE.MeshBasicMaterial;

  private models = new Map<KnifeModelId, THREE.Group>();
  private butterflyLeftHandle: THREE.Group | null = null;
  private butterflyRightHandle: THREE.Group | null = null;
  private skinTexCache = new Map<KnifeSkinId, THREE.CanvasTexture>();

  private currentModel: KnifeModelId = 'tactical';
  private currentSkin: KnifeSkinId = 'steel';
  private slashTimer = 0;
  private slashDuration = 0.34;
  private isHeavySlash = false;
  private slashDir = 1;
  private inspectTimer = 0;

  constructor() {
    this.root.add(this.pivot);
    this.root.position.set(0.27, -0.21, -0.56);

    this.bladeMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.22,
      metalness: 0.88,
    });
    this.edgeMat = new THREE.MeshStandardMaterial({
      color: '#eef6ff',
      emissive: '#ffffff',
      emissiveIntensity: 0.2,
      roughness: 0.14,
      metalness: 0.96,
    });
    this.gripMat = new THREE.MeshStandardMaterial({
      color: '#22262e',
      roughness: 0.72,
      metalness: 0.18,
    });
    this.guardMat = new THREE.MeshStandardMaterial({
      color: '#343b46',
      roughness: 0.35,
      metalness: 0.82,
    });

    // Glowing 3D crescent slash arc attached to root
    this.slashArcMat = new THREE.MeshBasicMaterial({
      color: '#aef6ff',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.slashArc = new THREE.Mesh(
      new THREE.RingGeometry(0.18, 0.34, 24, 1, -Math.PI * 0.35, Math.PI * 0.72),
      this.slashArcMat,
    );
    this.slashArc.position.set(-0.18, 0.08, -0.14);
    this.slashArc.visible = false;
    this.root.add(this.slashArc);

    this.buildTacticalKnife();
    this.buildKarambit();
    this.buildButterflyKnife();
    this.buildKunai();
    this.buildKatana();
    this.buildGreatsword();

    this.setKnife('tactical', 'steel');
  }

  private registerModel(id: KnifeModelId, g: THREE.Group): void {
    g.traverse((c) => {
      if ((c as THREE.Mesh).isMesh) c.frustumCulled = false;
    });
    g.visible = false;
    this.pivot.add(g);
    this.models.set(id, g);
  }

  /** 1. M9 Tactical Bayonet (serrated spine + fuller + crossguard + pommel) */
  private buildTacticalKnife(): void {
    const g = new THREE.Group();
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.16, 10), this.gripMat);
    grip.position.set(0, -0.09, 0);
    const pommel = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.022, 0.025, 10), this.guardMat);
    pommel.position.set(0, -0.175, 0);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.018, 0.092), this.guardMat);
    guard.position.set(0, -0.005, 0);

    // Sculpted blade using extruded shape
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(0.042, 0);
    shape.lineTo(0.044, 0.19);
    shape.lineTo(0.024, 0.28);
    shape.lineTo(0.0, 0.24);
    shape.lineTo(0, 0);
    const bladeGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.008,
      bevelEnabled: true,
      bevelThickness: 0.003,
      bevelSize: 0.003,
      bevelSegments: 2,
    });
    bladeGeo.translate(-0.021, 0.004, -0.004);
    const blade = new THREE.Mesh(bladeGeo, this.bladeMat);
    blade.rotation.y = Math.PI / 2;

    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.24, 0.008), this.edgeMat);
    edge.position.set(0, 0.135, -0.022);

    g.add(grip, pommel, guard, blade, edge);
    g.rotation.set(0.28, -0.35, 0.16);
    this.registerModel('tactical', g);
  }

  /** 2. Karambit Curved Talon Blade + Finger Retention Ring */
  private buildKarambit(): void {
    const g = new THREE.Group();
    // Finger ring at pommel
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.007, 10, 20), this.guardMat);
    ring.rotation.y = Math.PI / 2;
    ring.position.set(0, -0.12, 0.015);

    // Ergonomic curved handle
    const handleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.1, 0.01),
      new THREE.Vector3(0, -0.04, -0.015),
      new THREE.Vector3(0, 0.02, -0.01),
    ]);
    const handle = new THREE.Mesh(new THREE.TubeGeometry(handleCurve, 12, 0.019, 8, false), this.gripMat);

    // Iconic sickle-curved claw blade
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(0, 0);
    bladeShape.quadraticCurveTo(0.045, 0.09, 0.125, 0.15);
    bladeShape.quadraticCurveTo(0.165, 0.175, 0.195, 0.145);
    bladeShape.quadraticCurveTo(0.125, 0.105, 0.072, 0.035);
    bladeShape.quadraticCurveTo(0.04, 0.005, 0.028, -0.015);
    bladeShape.closePath();

    const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.007,
      bevelEnabled: true,
      bevelThickness: 0.003,
      bevelSize: 0.003,
      bevelSegments: 2,
    });
    bladeGeo.translate(-0.01, 0.02, -0.0035);
    const blade = new THREE.Mesh(bladeGeo, this.bladeMat);
    blade.rotation.y = Math.PI / 2;

    g.add(ring, handle, blade);
    g.rotation.set(0.18, -0.25, 0.12);
    this.registerModel('karambit', g);
  }

  /** 3. Butterfly Balisong Knife with Twin Articulated Handles that flip on inspect! */
  private buildButterflyKnife(): void {
    const g = new THREE.Group();

    const leftH = new THREE.Group();
    const leftMesh = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.16, 0.02), this.gripMat);
    leftMesh.position.set(0, -0.08, 0.014);
    const leftPin = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.022, 8), this.guardMat);
    leftPin.rotation.z = Math.PI / 2;
    leftH.add(leftMesh, leftPin);
    this.butterflyLeftHandle = leftH;

    const rightH = new THREE.Group();
    const rightMesh = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.16, 0.02), this.gripMat);
    rightMesh.position.set(0, -0.08, -0.014);
    const rightPin = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.022, 8), this.guardMat);
    rightPin.rotation.z = Math.PI / 2;
    rightH.add(rightMesh, rightPin);
    this.butterflyRightHandle = rightH;

    // Sleek recurve balisong blade
    const shape = new THREE.Shape();
    shape.moveTo(-0.016, 0);
    shape.lineTo(0.018, 0);
    shape.quadraticCurveTo(0.024, 0.11, 0.014, 0.21);
    shape.lineTo(0, 0.265);
    shape.lineTo(-0.016, 0.18);
    shape.closePath();

    const bladeGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.007,
      bevelEnabled: true,
      bevelThickness: 0.0025,
      bevelSize: 0.0025,
      bevelSegments: 2,
    });
    bladeGeo.translate(0, 0.005, -0.0035);
    const blade = new THREE.Mesh(bladeGeo, this.bladeMat);
    blade.rotation.y = Math.PI / 2;

    g.add(leftH, rightH, blade);
    g.rotation.set(0.24, -0.32, 0.14);
    this.registerModel('butterfly', g);
  }

  /** 4. Starfall Katana (long sleek curved blade + ornate gold tsuba + wrapped tsuka) */
  private buildKatana(): void {
    const g = new THREE.Group();
    const tsuka = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.22, 10), this.gripMat);
    tsuka.position.set(0, -0.11, 0);

    const tsubaMat = new THREE.MeshStandardMaterial({
      color: '#e5b84b',
      metalness: 0.9,
      roughness: 0.22,
    });
    const tsuba = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.01, 16), tsubaMat);
    tsuba.position.set(0, 0.0, 0);

    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(0.032, 0);
    shape.quadraticCurveTo(0.046, 0.24, 0.068, 0.46);
    shape.lineTo(0.048, 0.52);
    shape.quadraticCurveTo(0.02, 0.26, 0, 0);
    shape.closePath();

    const bladeGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.006,
      bevelEnabled: true,
      bevelThickness: 0.0025,
      bevelSize: 0.0025,
      bevelSegments: 2,
    });
    bladeGeo.translate(-0.016, 0.005, -0.003);
    const blade = new THREE.Mesh(bladeGeo, this.bladeMat);
    blade.rotation.y = Math.PI / 2;

    g.add(tsuka, tsuba, blade);
    g.scale.setScalar(0.82);
    g.position.set(0.02, -0.02, -0.08);
    g.rotation.set(-0.56, -0.34, 0.24);
    this.registerModel('katana', g);
  }

  /** 5. Shinobi Kunai (diamond-faceted throwing dagger + tail finger ring) */
  private buildKunai(): void {
    const g = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.006, 10, 20), this.guardMat);
    ring.position.set(0, -0.145, 0);
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.12, 8), this.gripMat);
    grip.position.set(0, -0.065, 0);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.016, 0.018, 8), this.guardMat);
    collar.position.set(0, 0, 0);

    // Sculpted 4-sided diamond kunai spearhead
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.21, 4), this.bladeMat);
    tip.scale.set(1.0, 1.0, 0.38);
    tip.position.set(0, 0.145, 0);
    const baseCone = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.055, 4), this.bladeMat);
    baseCone.scale.set(1.0, 1.0, 0.38);
    baseCone.rotation.z = Math.PI;
    baseCone.position.set(0, 0.015, 0);

    g.add(ring, grip, collar, tip, baseCone);
    g.rotation.set(0.22, -0.28, 0.16);
    this.registerModel('kunai', g);
  }

  /** 6. Runic Flame Greatsword (broad claymore blade + winged golden crossguard + glowing rune spine) */
  private buildGreatsword(): void {
    const g = new THREE.Group();
    const pommel = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.026, 0),
      new THREE.MeshStandardMaterial({ color: '#f2be42', metalness: 0.92, roughness: 0.2 }),
    );
    pommel.position.set(0, -0.18, 0);
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.18, 10), this.gripMat);
    grip.position.set(0, -0.085, 0);

    const goldGuardMat = new THREE.MeshStandardMaterial({
      color: '#f0b83a',
      emissive: '#9c5a0a',
      emissiveIntensity: 0.25,
      metalness: 0.92,
      roughness: 0.2,
    });
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.026, 0.19), goldGuardMat);
    guard.position.set(0, 0.005, 0);

    const shape = new THREE.Shape();
    shape.moveTo(-0.042, 0);
    shape.lineTo(0.042, 0);
    shape.lineTo(0.036, 0.42);
    shape.lineTo(0, 0.52);
    shape.lineTo(-0.036, 0.42);
    shape.closePath();
    const bladeGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.011,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.004,
      bevelSegments: 2,
    });
    bladeGeo.translate(0, 0.014, -0.0055);
    const blade = new THREE.Mesh(bladeGeo, this.bladeMat);
    blade.rotation.y = Math.PI / 2;

    const runeSpine = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.36, 0.012), this.edgeMat);
    runeSpine.position.set(0, 0.22, 0);

    g.add(pommel, grip, guard, blade, runeSpine);
    g.scale.setScalar(0.84);
    g.position.set(0.03, -0.04, -0.1);
    g.rotation.set(-0.52, -0.3, 0.2);
    this.registerModel('greatsword', g);
  }

  public setKnife(modelId: KnifeModelId, skinId: KnifeSkinId): void {
    if (this.currentModel !== modelId) {
      this.currentModel = modelId;
      this.inspectTimer = 0.65; // Quick equip flourish!
    }
    for (const [id, grp] of this.models) {
      grp.visible = id === modelId;
    }

    this.currentSkin = skinId;
    const skin = getKnifeSkinDef(skinId);
    let tex = this.skinTexCache.get(skinId);
    if (!tex) {
      tex = createKnifeSkinTexture(skinId);
      this.skinTexCache.set(skinId, tex);
    }
    this.bladeMat.map = tex;
    this.bladeMat.metalness = skin.metalness;
    this.bladeMat.roughness = skin.roughness;
    this.bladeMat.emissive.set(skin.emissive);
    this.bladeMat.emissiveIntensity = skin.emissiveIntensity;
    this.bladeMat.needsUpdate = true;

    this.edgeMat.emissive.set(skin.colors[0]);
    this.edgeMat.emissiveIntensity = Math.max(0.18, skin.emissiveIntensity + 0.12);
    this.slashArcMat.color.set(skin.colors[0]);
  }

  public triggerSlash(heavy = false): void {
    this.isHeavySlash = heavy;
    this.slashDuration = heavy ? 0.44 : 0.34;
    this.slashTimer = this.slashDuration;
    this.slashDir = -this.slashDir;
    this.inspectTimer = 0;
    const skin = getKnifeSkinDef(this.currentSkin);
    this.slashArcMat.color.set(heavy ? '#ffcf4d' : skin.colors[0]);
  }

  public triggerInspect(): void {
    this.inspectTimer = 1.35;
  }

  public update(dt: number, elapsed: number): void {
    this.pivot.position.set(0, 0, 0);
    this.pivot.rotation.set(0, 0, 0);

    // Reset butterfly handles smoothly
    if (this.butterflyLeftHandle && this.butterflyRightHandle) {
      this.butterflyLeftHandle.rotation.x = 0;
      this.butterflyRightHandle.rotation.x = 0;
    }

    if (this.slashTimer > 0) {
      this.slashTimer = Math.max(0, this.slashTimer - dt);
      const p = 1 - this.slashTimer / this.slashDuration; // 0 -> 1
      const swing = Math.sin(p * Math.PI);
      const amp = this.isHeavySlash ? 1.45 : 1.0;
      this.pivot.position.set(-swing * 0.28 * amp * this.slashDir, swing * 0.1 * amp, -swing * 0.22 * amp);
      this.pivot.rotation.set(
        -swing * 1.25 * amp,
        swing * 0.95 * this.slashDir,
        -swing * 1.4 * this.slashDir,
      );

      // Glowing crescent slash trail (huge golden shockwave on Heavy Slash!)
      this.slashArc.visible = p > 0.08 && p < 0.82;
      this.slashArcMat.opacity = Math.sin(((p - 0.08) / 0.74) * Math.PI) * (this.isHeavySlash ? 0.95 : 0.82);
      this.slashArc.rotation.z = (p * 2.4 - 1.2) * this.slashDir;
      this.slashArc.scale.setScalar((this.isHeavySlash ? 1.35 : 0.85) + p * 0.65);
      return;
    }

    this.slashArc.visible = false;

    if (this.inspectTimer > 0) {
      this.inspectTimer = Math.max(0, this.inspectTimer - dt);
      const p = 1 - this.inspectTimer / 1.35;
      const ease = Math.sin(p * Math.PI);

      if (this.currentModel === 'karambit' || this.currentModel === 'kunai') {
        // CS:GO Karambit / Shinobi Kunai smooth 720° finger-ring spin!
        this.pivot.position.set(-0.08 * ease, 0.06 * ease, -0.05 * ease);
        this.pivot.rotation.set(p * Math.PI * 4, ease * 0.45, ease * 0.25);
      } else if (this.currentModel === 'butterfly') {
        // Balisong twin-handle flip & spin flourish!
        this.pivot.position.set(-0.06 * ease, 0.05 * ease, -0.04 * ease);
        this.pivot.rotation.set(ease * 0.4, p * Math.PI * 2, ease * 0.35);
        const flap = Math.sin(p * Math.PI * 4);
        if (this.butterflyLeftHandle && this.butterflyRightHandle) {
          this.butterflyLeftHandle.rotation.x = flap * 1.85;
          this.butterflyRightHandle.rotation.x = -flap * 1.85;
        }
      } else {
        // Tactical / Katana / Greatsword stylish blade-gleam tilt inspection
        this.pivot.position.set(-0.1 * ease, 0.05 * ease, -0.06 * ease);
        this.pivot.rotation.set(ease * 0.35, -ease * 1.15, ease * 0.65);
      }
      return;
    }

    // Subtle idle gleam micro-breath
    this.pivot.rotation.z = Math.sin(elapsed * 2.2) * 0.02;
  }

  public getCurrentSkin(): KnifeSkinId {
    return this.currentSkin;
  }
}
