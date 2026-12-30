import * as THREE from 'three';
import { getKnifeSkinDef } from '../data/knives.ts';
import type { KnifeModelId, KnifeSkinId } from '../types.ts';
import { instantiateNormalizedGLB } from './glbLoader.ts';

interface KnifeGlbSpec {
  file: string;
  targetMaxDim: number;
  pos: [number, number, number];
  rot: [number, number, number];
}

const KNIFE_GLB_CONFIG: Record<KnifeModelId, KnifeGlbSpec> = {
  tactical: {
    file: 'knife_tactical_hd.glb',
    targetMaxDim: 0.46,
    pos: [-0.02, 0.04, -0.02],
    rot: [0.16, -1.12, 0.24],
  },
  karambit: {
    file: 'knife_karambit_hd.glb',
    targetMaxDim: 0.48,
    pos: [-0.02, 0.04, -0.02],
    rot: [0.15, -1.12, 0.22],
  },
  butterfly: {
    file: 'knife_butterfly_hd.glb',
    targetMaxDim: 0.44,
    pos: [-0.02, 0.03, -0.02],
    rot: [0.18, -1.12, 0.2],
  },
  kunai: {
    file: 'knife_kunai_hd.glb',
    targetMaxDim: 0.56,
    pos: [-0.01, 0.03, -0.06],
    rot: [-0.14, -1.12, 0.24],
  },
  katana: {
    file: 'knife_katana_hd.glb',
    targetMaxDim: 0.72,
    pos: [-0.01, 0.02, -0.08],
    rot: [-0.22, -1.15, 0.26],
  },
  greatsword: {
    file: 'knife_greatsword_hd.glb',
    targetMaxDim: 0.72,
    pos: [0.0, 0.01, -0.09],
    rot: [-0.2, -0.95, 0.22],
  },
};

/**
 * Remaps ExtrudeGeometry UVs cleanly into [0, 1] x [0, 1] based on bounding box,
 * eliminating stretched side UVs so 512px CS2/Valorant-style blade artwork renders razor-sharp!
 */
function normalizeBladeUVs(geo: THREE.BufferGeometry): void {
  geo.computeBoundingBox();
  const box = geo.boundingBox;
  if (!box) return;
  const size = new THREE.Vector3();
  box.getSize(size);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  if (!pos || !uv) return;

  const spanX = Math.max(0.0001, size.x);
  const spanY = Math.max(0.0001, size.y);
  for (let i = 0; i < pos.count; i++) {
    const u = (pos.getX(i) - box.min.x) / spanX;
    const v = (pos.getY(i) - box.min.y) / spanY;
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
}

/** 512x512 High-Craft Procedural PBR Blade Artwork for CS2 & Valorant Masterpiece Skins */
function createKnifeSkinTexture(skinId: KnifeSkinId): THREE.CanvasTexture {
  const def = getKnifeSkinDef(skinId);
  const S = 512;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, S, S);
  grad.addColorStop(0, def.colors[0]);
  grad.addColorStop(0.52, def.colors[1]);
  grad.addColorStop(1, def.colors[2]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);

  if (def.pattern === 'kuronami') {
    // Valorant Kuronami: obsidian midnight blade + flowing turquoise wave mist + glowing silver-cyan edge
    for (let i = 0; i < 14; i++) {
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(100, 245, 255, 0.52)' : 'rgba(205, 252, 255, 0.35)';
      ctx.lineWidth = 4 + (i % 3) * 3;
      ctx.beginPath();
      const baseY = i * 38;
      for (let x = 0; x <= S; x += 16) {
        const y = baseY + Math.sin(x * 0.022 + i * 0.9) * 26;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    // Glowing white-cyan blade-edge rim highlight along right side (u -> 1)
    const rim = ctx.createLinearGradient(S * 0.72, 0, S, 0);
    rim.addColorStop(0, 'rgba(100, 245, 255, 0)');
    rim.addColorStop(1, 'rgba(180, 255, 255, 0.85)');
    ctx.fillStyle = rim;
    ctx.fillRect(S * 0.72, 0, S * 0.28, S);
  } else if (def.pattern === 'rgx_cyber') {
    // Valorant RGX 11z Pro: dark carbon tactical body + blazing neon cyan/lime/magenta LED strips!
    ctx.fillStyle = '#121620';
    ctx.fillRect(0, 0, S, S);
    // Carbon fiber micro-weave
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    for (let y = 0; y < S; y += 12) {
      for (let x = (y % 24 === 0 ? 0 : 6); x < S; x += 12) {
        ctx.fillRect(x, y, 5, 5);
      }
    }
    // Glowing central LED energy spine
    const led = ctx.createLinearGradient(0, 0, 0, S);
    led.addColorStop(0, '#00ffd5');
    led.addColorStop(0.5, '#38f2ff');
    led.addColorStop(1, '#ff3cac');
    ctx.fillStyle = led;
    ctx.fillRect(S * 0.42, 0, S * 0.18, S);
    // High-tech circuit branches
    ctx.strokeStyle = '#6bffea';
    ctx.lineWidth = 4;
    for (let y = 32; y < S; y += 64) {
      ctx.beginPath();
      ctx.moveTo(S * 0.42, y);
      ctx.lineTo(S * 0.16, y);
      ctx.lineTo(S * 0.08, y + 24);
      ctx.moveTo(S * 0.6, y + 20);
      ctx.lineTo(S * 0.84, y + 20);
      ctx.lineTo(S * 0.94, y + 44);
      ctx.stroke();
    }
  } else if (def.pattern === 'reaver') {
    // Valorant Reaver 2.0: dark obsidian gothic metal + glowing cursed violet energy veins & sigils
    ctx.fillStyle = '#140d21';
    ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 20; i++) {
      const cx = (i * 97) % S;
      const cy = (i * 131) % S;
      const rg = ctx.createRadialGradient(cx, cy, 8, cx, cy, 110);
      rg.addColorStop(0, 'rgba(218, 108, 255, 0.55)');
      rg.addColorStop(0.5, 'rgba(110, 28, 196, 0.35)');
      rg.addColorStop(1, 'rgba(20, 12, 34, 0)');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, S, S);
    }
    ctx.strokeStyle = 'rgba(235, 165, 255, 0.82)';
    ctx.lineWidth = 3.5;
    for (let y = 40; y < S; y += 72) {
      ctx.beginPath();
      ctx.moveTo(S * 0.15, y);
      ctx.lineTo(S * 0.5, y - 24);
      ctx.lineTo(S * 0.85, y);
      ctx.lineTo(S * 0.5, y + 24);
      ctx.closePath();
      ctx.stroke();
    }
  } else if (def.pattern === 'champions') {
    // Valorant Champions Black-Gold: obsidian carbon + imperial 24K molten gold V-chevron filigree
    ctx.fillStyle = '#141319';
    ctx.fillRect(0, 0, S, S);
    const goldGrad = ctx.createLinearGradient(0, 0, S, S);
    goldGrad.addColorStop(0, '#fff2a6');
    goldGrad.addColorStop(0.5, '#f2b830');
    goldGrad.addColorStop(1, '#a86b10');
    ctx.strokeStyle = goldGrad;
    ctx.lineWidth = 8;
    for (let y = -60; y < S + 60; y += 54) {
      ctx.beginPath();
      ctx.moveTo(0, y + 54);
      ctx.lineTo(S * 0.5, y);
      ctx.lineTo(S, y + 54);
      ctx.stroke();
    }
    // Radiant gold blade edge
    ctx.fillStyle = goldGrad;
    ctx.fillRect(S * 0.82, 0, S * 0.18, S);
  } else if (def.pattern === 'blue_gem') {
    // CS2 Case Hardened #387 Blue Gem: 92% electric sky-cobalt blue + authentic gold/purple heat flecks
    const bg = ctx.createLinearGradient(0, 0, S, S);
    bg.addColorStop(0, '#0088ff');
    bg.addColorStop(0.45, '#30d5ff');
    bg.addColorStop(0.82, '#0a6eff');
    bg.addColorStop(1, '#7a5cff');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, S, S);
    // Authentic heat-treated case-hardened marbling clouds
    for (let i = 0; i < 24; i++) {
      const cx = (i * 73 + 29) % S;
      const cy = (i * 113 + 41) % S;
      const r = 38 + (i % 4) * 24;
      const rg = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
      if (i % 6 === 0) {
        rg.addColorStop(0, 'rgba(248, 210, 108, 0.72)');
        rg.addColorStop(1, 'rgba(248, 210, 108, 0)');
      } else if (i % 4 === 0) {
        rg.addColorStop(0, 'rgba(148, 92, 255, 0.52)');
        rg.addColorStop(1, 'rgba(148, 92, 255, 0)');
      } else {
        rg.addColorStop(0, 'rgba(128, 240, 255, 0.55)');
        rg.addColorStop(1, 'rgba(0, 120, 255, 0)');
      }
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, S, S);
    }
  } else if (def.pattern === 'marble_fade') {
    // CS2 Marble Fade Fire & Ice: glossy metallic tri-color crimson, cobalt & molten gold waves
    const mf = ctx.createLinearGradient(0, 0, 0, S);
    mf.addColorStop(0.0, '#ff1f44');
    mf.addColorStop(0.32, '#ffbf26');
    mf.addColorStop(0.65, '#1868ff');
    mf.addColorStop(1.0, '#ff1f44');
    ctx.fillStyle = mf;
    ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 16; i++) {
      const cx = (i * 89) % S;
      const cy = (i * 67) % S;
      const rg = ctx.createRadialGradient(cx, cy, 6, cx, cy, 95);
      rg.addColorStop(0, i % 2 === 0 ? 'rgba(255,255,255,0.28)' : 'rgba(255, 70, 110, 0.32)');
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, S, S);
    }
  } else if (def.pattern === 'printstream') {
    // CS2 Printstream: ultra-clean pearl white + holographic pastel pink/cyan sheen + crisp black stripes
    const ps = ctx.createLinearGradient(0, 0, S, S);
    ps.addColorStop(0, '#ffffff');
    ps.addColorStop(0.45, '#ffe3f6');
    ps.addColorStop(0.75, '#d6f7ff');
    ps.addColorStop(1, '#f7f9fc');
    ctx.fillStyle = ps;
    ctx.fillRect(0, 0, S, S);
    ctx.fillStyle = '#1b1e28';
    ctx.fillRect(0, 0, S * 0.16, S);
    ctx.fillStyle = '#1b1e28';
    for (let y = 40; y < S; y += 92) {
      ctx.fillRect(S * 0.22, y, S * 0.56, 8);
      ctx.fillRect(S * 0.22, y + 18, S * 0.32, 4);
    }
  } else if (def.pattern === 'nebula') {
    // CS2 Doppler Ruby / Gamma Doppler Emerald swirling gemstone nebula
    for (let i = 0; i < 28; i++) {
      const cx = (i * 83 + 17) % S;
      const cy = (i * 127 + 31) % S;
      const rg = ctx.createRadialGradient(cx, cy, 8, cx, cy, 110);
      rg.addColorStop(0, def.colors[0]);
      rg.addColorStop(0.55, def.colors[1]);
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, S, S);
    }
    // Bright specular gem streaks
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 5;
    for (let i = 0; i < 10; i++) {
      ctx.beginPath();
      ctx.moveTo(0, i * 56);
      ctx.bezierCurveTo(S * 0.33, i * 56 - 40, S * 0.66, i * 56 + 40, S, i * 56);
      ctx.stroke();
    }
  } else {
    // Brushed metallic steel
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 2;
    for (let y = 0; y < S; y += 5) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(S, y + (y % 10 === 0 ? 2 : -2));
      ctx.stroke();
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
  private bladeMat: THREE.MeshPhysicalMaterial;
  private edgeMat: THREE.MeshPhysicalMaterial;
  private gripMat: THREE.MeshStandardMaterial;
  private guardMat: THREE.MeshPhysicalMaterial;
  private slashArc: THREE.Mesh;
  private slashArcMat: THREE.MeshBasicMaterial;
  private inspectRing: THREE.Mesh;
  private inspectRingMat: THREE.MeshBasicMaterial;
  private bladeKeyLight: THREE.PointLight;
  private bladeRimLight: THREE.PointLight;
  private emberGroup = new THREE.Group();
  private emberMeshes: Array<{ mesh: THREE.Mesh; phase: number; radius: number; speed: number }> = [];
  private emberMat: THREE.MeshBasicMaterial;

  private models = new Map<KnifeModelId, THREE.Group>();
  private hdModels = new Map<KnifeModelId, THREE.Group>();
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
  private readonly inspectDuration = 2.4;

  constructor() {
    this.root.add(this.pivot);
    this.root.position.set(0.27, -0.21, -0.56);

    // Dual studio camera-local lights (warm key + colored rim) for dazzling specular knife gleams!
    this.bladeKeyLight = new THREE.PointLight('#fff8eb', 3.4, 2.8);
    this.bladeKeyLight.position.set(-0.28, 0.36, 0.42);
    this.root.add(this.bladeKeyLight);

    this.bladeRimLight = new THREE.PointLight('#7cf7ff', 2.4, 2.4);
    this.bladeRimLight.position.set(0.32, -0.1, -0.25);
    this.root.add(this.bladeRimLight);

    // v20.0 Mirror-gloss MeshPhysicalMaterial with clearcoat + iridescence + PMREM reflection!
    this.bladeMat = new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      roughness: 0.12,
      metalness: 0.92,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      iridescence: 0.85,
      iridescenceIOR: 1.42,
      envMapIntensity: 2.5,
      bumpScale: 0.015,
    });
    this.edgeMat = new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      emissive: '#7cf7ff',
      emissiveIntensity: 0.72,
      roughness: 0.08,
      metalness: 0.98,
      clearcoat: 1.0,
      envMapIntensity: 2.8,
    });
    this.gripMat = new THREE.MeshStandardMaterial({
      color: '#181c24',
      roughness: 0.52,
      metalness: 0.32,
      envMapIntensity: 1.2,
    });
    this.guardMat = new THREE.MeshPhysicalMaterial({
      color: '#465063',
      roughness: 0.18,
      metalness: 0.94,
      clearcoat: 0.85,
      envMapIntensity: 2.2,
    });

    // Floating Mythic/Collector glowing energy embers orbiting the blade!
    this.emberMat = new THREE.MeshBasicMaterial({
      color: '#7cf7ff',
      transparent: true,
      opacity: 0.85,
    });
    const emberGeo = new THREE.OctahedronGeometry(0.009, 0);
    for (let i = 0; i < 10; i++) {
      const m = new THREE.Mesh(emberGeo, this.emberMat);
      m.frustumCulled = false;
      this.emberGroup.add(m);
      this.emberMeshes.push({
        mesh: m,
        phase: (Math.PI * 2 * i) / 10,
        radius: 0.055 + (i % 3) * 0.025,
        speed: 1.8 + (i % 4) * 0.45,
      });
    }
    this.pivot.add(this.emberGroup);

    // Glowing 3D crescent slash arc
    this.slashArcMat = new THREE.MeshBasicMaterial({
      color: '#7cf7ff',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.slashArc = new THREE.Mesh(
      new THREE.RingGeometry(0.18, 0.36, 28, 1, -Math.PI * 0.38, Math.PI * 0.78),
      this.slashArcMat,
    );
    this.slashArc.position.set(-0.18, 0.08, -0.14);
    this.slashArc.visible = false;
    this.root.add(this.slashArc);

    // Flashy glowing spin-trail ring visible during multi-stage F inspect!
    this.inspectRingMat = new THREE.MeshBasicMaterial({
      color: '#7cf7ff',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.inspectRing = new THREE.Mesh(new THREE.RingGeometry(0.12, 0.175, 32, 1, 0, Math.PI * 1.35), this.inspectRingMat);
    this.inspectRing.position.set(-0.04, 0.05, -0.02);
    this.inspectRing.visible = false;
    this.root.add(this.inspectRing);

    this.buildTacticalKnife();
    this.buildKarambit();
    this.buildButterflyKnife();
    this.buildKunai();
    this.buildKatana();
    this.buildGreatsword();

    this.setKnife('tactical', 'steel');
    this.loadAllHdKnives();
  }

  private registerModel(id: KnifeModelId, g: THREE.Group): void {
    g.traverse((c) => {
      if ((c as THREE.Mesh).isMesh) c.frustumCulled = false;
    });
    g.visible = false;
    this.pivot.add(g);
    this.models.set(id, g);
  }

  /**
   * v21.0: Loads all 6 sculpted high-poly (~19K-tri) CC0 PBR knife/sword GLB models
   * asynchronously, replacing the procedural fallbacks while preserving original sculpted
   * normalMap & roughnessMap detail under every CS2/Valorant skin!
   */
  private loadAllHdKnives(): void {
    const entries = Object.entries(KNIFE_GLB_CONFIG) as Array<[KnifeModelId, KnifeGlbSpec]>;
    for (const [id, spec] of entries) {
      instantiateNormalizedGLB(spec.file, {
        targetMaxDim: spec.targetMaxDim,
        groundAtZero: false,
        centerXZ: true,
        castShadow: false,
        receiveShadow: false,
      })
        .then((inst) => {
          const parent = this.models.get(id);
          if (!parent) return;

          // Center vertically around midpoint so 3D inspect spins pivot cleanly around center of mass
          inst.root.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(inst.root);
          const center = new THREE.Vector3();
          box.getCenter(center);
          inst.root.position.y -= center.y;

          // Preserve original sculpted PBR materials & boost studio PMREM reflection
          inst.root.traverse((obj) => {
            const mesh = obj as THREE.Mesh;
            if (!mesh.isMesh) return;
            mesh.frustumCulled = false;
            const origMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
            if (origMat) {
              const std = origMat as THREE.MeshStandardMaterial;
              if ('envMapIntensity' in std) {
                std.envMapIntensity = 2.0;
                std.needsUpdate = true;
              }
              mesh.userData.__origMat = origMat;
            }
          });

          // Hide procedural fallback meshes & reset parent transform so spec controls exact FPV framing
          for (const child of parent.children) {
            child.visible = false;
          }
          parent.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
          parent.rotation.set(spec.rot[0], spec.rot[1], spec.rot[2]);
          parent.scale.setScalar(1);

          parent.add(inst.root);
          this.hdModels.set(id, inst.root);
          this.applySkinToHdGroup(inst.root);
        })
        .catch(() => {
          // Keep procedural fallback if offline or GLB unavailable
        });
    }
  }

  /**
   * Applies the active skin to a sculpted HD GLB knife:
   * - 'steel' restores the GLB's 100% authentic sculpted PBR albedo/normal/roughness maps.
   * - All 9 Mythic/Collector skins upgrade meshes to mirror-gloss MeshPhysicalMaterial
   *   while preserving the GLB's original sculpted normalMap & roughnessMap!
   */
  private applySkinToHdGroup(hdGroup: THREE.Group): void {
    const skin = getKnifeSkinDef(this.currentSkin);
    const tex = this.skinTexCache.get(skin.id) ?? createKnifeSkinTexture(skin.id);
    this.skinTexCache.set(skin.id, tex);

    hdGroup.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const orig = mesh.userData.__origMat as THREE.MeshStandardMaterial | undefined;
      if (!orig) return;

      if (skin.id === 'steel') {
        mesh.material = orig;
        return;
      }

      let skinMat = mesh.userData.__skinMat as THREE.MeshPhysicalMaterial | undefined;
      if (!skinMat) {
        skinMat = new THREE.MeshPhysicalMaterial({
          color: '#ffffff',
          normalMap: orig.normalMap ?? null,
          normalScale: orig.normalScale ? orig.normalScale.clone() : new THREE.Vector2(1.15, 1.15),
          roughnessMap: orig.roughnessMap ?? null,
          aoMap: orig.aoMap ?? null,
          clearcoat: 1.0,
          clearcoatRoughness: 0.06,
          iridescenceIOR: 1.42,
          envMapIntensity: 2.5,
        });
        mesh.userData.__skinMat = skinMat;
      }

      skinMat.map = tex;
      skinMat.metalness = skin.metalness;
      skinMat.roughness = Math.max(0.1, skin.roughness);
      skinMat.emissive.set(skin.emissive);
      skinMat.emissiveIntensity = skin.emissiveIntensity * 0.85;
      skinMat.iridescence =
        skin.id === 'printstream' || skin.id === 'marble_fade' || skin.id === 'blue_gem' ? 1.0 : 0.72;
      skinMat.needsUpdate = true;
      mesh.material = skinMat;
    });
  }

  /** 1. M9 Tactical Bayonet */
  private buildTacticalKnife(): void {
    const g = new THREE.Group();
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.16, 12), this.gripMat);
    grip.position.set(0, -0.09, 0);
    const pommel = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.022, 0.026, 12), this.guardMat);
    pommel.position.set(0, -0.175, 0);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.02, 0.098), this.guardMat);
    guard.position.set(0, -0.005, 0);

    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(0.046, 0);
    shape.lineTo(0.048, 0.2);
    shape.lineTo(0.026, 0.3);
    shape.lineTo(0.0, 0.25);
    shape.closePath();
    const bladeGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.009,
      bevelEnabled: true,
      bevelThickness: 0.003,
      bevelSize: 0.003,
      bevelSegments: 2,
    });
    normalizeBladeUVs(bladeGeo);
    bladeGeo.translate(-0.023, 0.004, -0.0045);
    const blade = new THREE.Mesh(bladeGeo, this.bladeMat);
    blade.rotation.y = Math.PI / 2;

    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.26, 0.01), this.edgeMat);
    edge.position.set(0, 0.14, -0.025);

    g.add(grip, pommel, guard, blade, edge);
    g.rotation.set(0.28, -0.35, 0.16);
    this.registerModel('tactical', g);
  }

  /** 2. Karambit Curved Talon Blade + Finger Retention Ring */
  private buildKarambit(): void {
    const g = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.0075, 12, 24), this.guardMat);
    ring.rotation.y = Math.PI / 2;
    ring.position.set(0, -0.12, 0.015);

    const handleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.1, 0.01),
      new THREE.Vector3(0, -0.04, -0.015),
      new THREE.Vector3(0, 0.02, -0.01),
    ]);
    const handle = new THREE.Mesh(new THREE.TubeGeometry(handleCurve, 14, 0.02, 10, false), this.gripMat);

    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(0, 0);
    bladeShape.quadraticCurveTo(0.048, 0.095, 0.135, 0.165);
    bladeShape.quadraticCurveTo(0.178, 0.19, 0.215, 0.155);
    bladeShape.quadraticCurveTo(0.138, 0.115, 0.078, 0.038);
    bladeShape.quadraticCurveTo(0.044, 0.005, 0.03, -0.016);
    bladeShape.closePath();

    const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.008,
      bevelEnabled: true,
      bevelThickness: 0.003,
      bevelSize: 0.003,
      bevelSegments: 2,
    });
    normalizeBladeUVs(bladeGeo);
    bladeGeo.translate(-0.01, 0.02, -0.004);
    const blade = new THREE.Mesh(bladeGeo, this.bladeMat);
    blade.rotation.y = Math.PI / 2;

    g.add(ring, handle, blade);
    g.rotation.set(0.18, -0.25, 0.12);
    this.registerModel('karambit', g);
  }

  /** 3. Butterfly Balisong Knife with Twin Articulated Handles */
  private buildButterflyKnife(): void {
    const g = new THREE.Group();

    const leftH = new THREE.Group();
    const leftMesh = new THREE.Mesh(new THREE.BoxGeometry(0.017, 0.165, 0.022), this.gripMat);
    leftMesh.position.set(0, -0.082, 0.015);
    const leftTrim = new THREE.Mesh(new THREE.BoxGeometry(0.019, 0.14, 0.006), this.edgeMat);
    leftTrim.position.set(0, -0.082, 0.025);
    const leftPin = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.024, 10), this.guardMat);
    leftPin.rotation.z = Math.PI / 2;
    leftH.add(leftMesh, leftTrim, leftPin);
    this.butterflyLeftHandle = leftH;

    const rightH = new THREE.Group();
    const rightMesh = new THREE.Mesh(new THREE.BoxGeometry(0.017, 0.165, 0.022), this.gripMat);
    rightMesh.position.set(0, -0.082, -0.015);
    const rightTrim = new THREE.Mesh(new THREE.BoxGeometry(0.019, 0.14, 0.006), this.edgeMat);
    rightTrim.position.set(0, -0.082, -0.025);
    const rightPin = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.024, 10), this.guardMat);
    rightPin.rotation.z = Math.PI / 2;
    rightH.add(rightMesh, rightTrim, rightPin);
    this.butterflyRightHandle = rightH;

    const shape = new THREE.Shape();
    shape.moveTo(-0.018, 0);
    shape.lineTo(0.02, 0);
    shape.quadraticCurveTo(0.026, 0.12, 0.015, 0.22);
    shape.lineTo(0, 0.28);
    shape.lineTo(-0.018, 0.19);
    shape.closePath();

    const bladeGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.008,
      bevelEnabled: true,
      bevelThickness: 0.0025,
      bevelSize: 0.0025,
      bevelSegments: 2,
    });
    normalizeBladeUVs(bladeGeo);
    bladeGeo.translate(0, 0.005, -0.004);
    const blade = new THREE.Mesh(bladeGeo, this.bladeMat);
    blade.rotation.y = Math.PI / 2;

    g.add(leftH, rightH, blade);
    g.rotation.set(0.24, -0.32, 0.14);
    this.registerModel('butterfly', g);
  }

  /** 4. Shinobi Kunai */
  private buildKunai(): void {
    const g = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.0065, 10, 22), this.guardMat);
    ring.position.set(0, -0.148, 0);
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.12, 10), this.gripMat);
    grip.position.set(0, -0.065, 0);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.017, 0.02, 10), this.guardMat);
    collar.position.set(0, 0, 0);

    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.23, 4), this.bladeMat);
    tip.scale.set(1.0, 1.0, 0.38);
    tip.position.set(0, 0.15, 0);
    const baseCone = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.06, 4), this.bladeMat);
    baseCone.scale.set(1.0, 1.0, 0.38);
    baseCone.rotation.z = Math.PI;
    baseCone.position.set(0, 0.016, 0);

    g.add(ring, grip, collar, tip, baseCone);
    g.rotation.set(0.22, -0.28, 0.16);
    this.registerModel('kunai', g);
  }

  /** 5. Starfall Katana */
  private buildKatana(): void {
    const g = new THREE.Group();
    const tsuka = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.021, 0.22, 12), this.gripMat);
    tsuka.position.set(0, -0.11, 0);
    const tsuba = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.012, 18), this.guardMat);
    tsuba.position.set(0, 0, 0);

    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(0.036, 0);
    shape.quadraticCurveTo(0.052, 0.24, 0.074, 0.46);
    shape.lineTo(0.052, 0.53);
    shape.quadraticCurveTo(0.022, 0.26, 0, 0);
    shape.closePath();

    const bladeGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.007,
      bevelEnabled: true,
      bevelThickness: 0.0025,
      bevelSize: 0.0025,
      bevelSegments: 2,
    });
    normalizeBladeUVs(bladeGeo);
    bladeGeo.translate(-0.018, 0.005, -0.0035);
    const blade = new THREE.Mesh(bladeGeo, this.bladeMat);
    blade.rotation.y = Math.PI / 2;

    const edgeGlow = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.44, 0.009), this.edgeMat);
    edgeGlow.position.set(0, 0.24, -0.028);
    edgeGlow.rotation.x = -0.06;

    g.add(tsuka, tsuba, blade, edgeGlow);
    g.scale.setScalar(0.82);
    g.position.set(0.02, -0.02, -0.08);
    g.rotation.set(-0.56, -0.34, 0.24);
    this.registerModel('katana', g);
  }

  /** 6. Runic Flame Greatsword */
  private buildGreatsword(): void {
    const g = new THREE.Group();
    const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.028, 0), this.guardMat);
    pommel.position.set(0, -0.18, 0);
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.023, 0.18, 12), this.gripMat);
    grip.position.set(0, -0.085, 0);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.028, 0.2), this.guardMat);
    guard.position.set(0, 0.005, 0);

    const shape = new THREE.Shape();
    shape.moveTo(-0.046, 0);
    shape.lineTo(0.046, 0);
    shape.lineTo(0.04, 0.42);
    shape.lineTo(0, 0.53);
    shape.lineTo(-0.04, 0.42);
    shape.closePath();
    const bladeGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.012,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.004,
      bevelSegments: 2,
    });
    normalizeBladeUVs(bladeGeo);
    bladeGeo.translate(0, 0.014, -0.006);
    const blade = new THREE.Mesh(bladeGeo, this.bladeMat);
    blade.rotation.y = Math.PI / 2;

    const runeSpine = new THREE.Mesh(new THREE.BoxGeometry(0.017, 0.38, 0.013), this.edgeMat);
    runeSpine.position.set(0, 0.23, 0);

    g.add(pommel, grip, guard, blade, runeSpine);
    g.scale.setScalar(0.84);
    g.position.set(0.03, -0.04, -0.1);
    g.rotation.set(-0.52, -0.3, 0.2);
    this.registerModel('greatsword', g);
  }

  public setKnife(modelId: KnifeModelId, skinId: KnifeSkinId): void {
    if (this.currentModel !== modelId) {
      this.currentModel = modelId;
      this.inspectTimer = 1.1; // Flashy equip flourish!
    }
    for (const [id, grp] of this.models) {
      grp.visible = id === modelId;
    }

    const skin = getKnifeSkinDef(skinId);
    this.currentSkin = skin.id;
    let tex = this.skinTexCache.get(skin.id);
    if (!tex) {
      tex = createKnifeSkinTexture(skin.id);
      this.skinTexCache.set(skin.id, tex);
    }
    this.bladeMat.map = tex;
    this.bladeMat.bumpMap = tex;
    this.bladeMat.metalness = skin.metalness;
    this.bladeMat.roughness = skin.roughness;
    this.bladeMat.emissive.set(skin.emissive);
    this.bladeMat.emissiveIntensity = skin.emissiveIntensity;
    this.bladeMat.iridescence = skin.id === 'printstream' || skin.id === 'marble_fade' || skin.id === 'blue_gem' ? 1.0 : 0.72;
    this.bladeMat.needsUpdate = true;

    this.edgeMat.color.set(skin.edgeGlowColor);
    this.edgeMat.emissive.set(skin.edgeGlowColor);
    this.edgeMat.emissiveIntensity = Math.max(0.45, skin.emissiveIntensity + 0.3);
    this.gripMat.color.set(skin.hiltColor);
    this.guardMat.color.set(skin.guardColor);
    this.slashArcMat.color.set(skin.edgeGlowColor);
    this.inspectRingMat.color.set(skin.edgeGlowColor);
    this.bladeKeyLight.color.set(skin.edgeGlowColor).lerp(new THREE.Color('#fff9ee'), 0.72);
    this.bladeRimLight.color.set(skin.edgeGlowColor);
    this.emberMat.color.set(skin.edgeGlowColor);
    this.emberGroup.visible = skin.id !== 'steel';

    for (const hd of this.hdModels.values()) {
      this.applySkinToHdGroup(hd);
    }
  }

  public triggerSlash(heavy = false): void {
    this.isHeavySlash = heavy;
    this.slashDuration = heavy ? 0.44 : 0.34;
    this.slashTimer = this.slashDuration;
    this.slashDir = -this.slashDir;
    this.inspectTimer = 0;
    const skin = getKnifeSkinDef(this.currentSkin);
    this.slashArcMat.color.set(heavy ? '#ffcf4d' : skin.edgeGlowColor);
  }

  public triggerInspect(): void {
    this.inspectTimer = this.inspectDuration;
  }

  public update(dt: number, elapsed: number): void {
    this.pivot.position.set(0, 0, 0);
    this.pivot.rotation.set(0, 0, 0);

    // Animated UV energy flow for animated Mythic/Collector skins (RGX, Kuronami, Reaver, Champions!)
    const skin = getKnifeSkinDef(this.currentSkin);
    if (skin.flowSpeed > 0 && this.bladeMat.map) {
      this.bladeMat.map.offset.y = (this.bladeMat.map.offset.y + dt * skin.flowSpeed) % 1;
    }

    // Orbiting glowing energy embers along blade length!
    if (this.emberGroup.visible) {
      for (const e of this.emberMeshes) {
        const t = elapsed * e.speed + e.phase;
        const rise = ((t * 0.28) % 1);
        e.mesh.position.set(
          Math.cos(t) * e.radius,
          -0.02 + rise * 0.32,
          Math.sin(t) * e.radius - 0.02,
        );
        const s = Math.sin(rise * Math.PI) * 1.15;
        e.mesh.scale.setScalar(Math.max(0.05, s));
        e.mesh.rotation.y = t * 2;
      }
    }

    if (this.butterflyLeftHandle && this.butterflyRightHandle) {
      this.butterflyLeftHandle.rotation.x = 0;
      this.butterflyRightHandle.rotation.x = 0;
    }

    if (this.slashTimer > 0) {
      this.slashTimer = Math.max(0, this.slashTimer - dt);
      const p = 1 - this.slashTimer / this.slashDuration;
      const swing = Math.sin(p * Math.PI);
      const amp = this.isHeavySlash ? 1.45 : 1.0;
      this.pivot.position.set(-swing * 0.28 * amp * this.slashDir, swing * 0.1 * amp, -swing * 0.22 * amp);
      this.pivot.rotation.set(
        -swing * 1.25 * amp,
        swing * 0.95 * this.slashDir,
        -swing * 1.4 * this.slashDir,
      );

      this.slashArc.visible = p > 0.08 && p < 0.82;
      this.slashArcMat.opacity = Math.sin(((p - 0.08) / 0.74) * Math.PI) * (this.isHeavySlash ? 0.95 : 0.84);
      this.slashArc.rotation.z = (p * 2.4 - 1.2) * this.slashDir;
      this.slashArc.scale.setScalar((this.isHeavySlash ? 1.35 : 0.88) + p * 0.65);
      this.inspectRing.visible = false;
      return;
    }

    this.slashArc.visible = false;

    if (this.inspectTimer > 0) {
      this.inspectTimer = Math.max(0, this.inspectTimer - dt);
      const p = 1 - this.inspectTimer / this.inspectDuration; // 0 -> 1 over 2.4s
      const env = Math.sin(p * Math.PI);

      // Glowing dynamic spin-trail halo follows the flourish!
      this.inspectRing.visible = p > 0.05 && p < 0.92;
      this.inspectRingMat.opacity = env * 0.68;
      this.inspectRing.rotation.z = -elapsed * 14;
      this.inspectRing.scale.setScalar(0.85 + Math.sin(p * Math.PI * 3) * 0.22);

      if (this.currentModel === 'karambit') {
        // 3-Stage CS2/Valorant Karambit: 3x Rapid Reverse Spin -> Mid-Air Toss-Catch -> 3x Forward Gyro & Gleam!
        if (p < 0.38) {
          const t = p / 0.38;
          this.pivot.position.set(-0.08 * t, 0.05 * t, -0.05 * t);
          this.pivot.rotation.set(t * Math.PI * 6, 0.35 * t, 0.2 * t);
        } else if (p < 0.65) {
          const t = (p - 0.38) / 0.27;
          const arc = Math.sin(t * Math.PI);
          this.pivot.position.set(-0.1, 0.05 + arc * 0.14, -0.06 - arc * 0.04);
          this.pivot.rotation.set(Math.PI * 6 + t * Math.PI * 2, 0.35 + arc * 0.9, 0.2 + arc * 0.8);
        } else {
          const t = (p - 0.65) / 0.35;
          const back = 1 - t;
          this.pivot.position.set(-0.1 * back, 0.05 * back, -0.06 * back);
          this.pivot.rotation.set(-t * Math.PI * 4, 0.35 * back, 0.2 * back);
        }
      } else if (this.currentModel === 'butterfly') {
        // 4-Stage Balisong: Y2K Rollover -> Aerial Wide-Fan Spin -> Zero-G Flip -> Crisp Snap Lock-In!
        const flap = Math.sin(p * Math.PI * 8);
        if (this.butterflyLeftHandle && this.butterflyRightHandle) {
          const fanOpen = p > 0.25 && p < 0.78 ? 2.25 : 1.75;
          this.butterflyLeftHandle.rotation.x = flap * fanOpen;
          this.butterflyRightHandle.rotation.x = -flap * fanOpen;
        }
        const hop = Math.sin(Math.min(1, Math.max(0, (p - 0.25) / 0.5)) * Math.PI);
        this.pivot.position.set(-0.09 * env, 0.05 * env + hop * 0.1, -0.05 * env);
        this.pivot.rotation.set(
          Math.sin(p * Math.PI * 3) * 0.75,
          p * Math.PI * 4,
          Math.cos(p * Math.PI * 4) * 0.55,
        );
      } else if (this.currentModel === 'kunai') {
        // 1080° High-Speed Shinobi Ring Tornado -> Toss & Reverse Catch!
        const toss = p > 0.45 && p < 0.75 ? Math.sin(((p - 0.45) / 0.3) * Math.PI) : 0;
        this.pivot.position.set(-0.08 * env, 0.05 * env + toss * 0.15, -0.05 * env);
        this.pivot.rotation.set(p * Math.PI * 6, env * 0.55, toss * Math.PI * 2);
      } else if (this.currentModel === 'katana' || this.currentModel === 'greatsword') {
        // Iaido Draw Sweep -> Figure-8 Diagonal Sword Twirl -> Dramatic Edge Gleam!
        const fig8 = Math.sin(p * Math.PI * 2);
        const fig8Cos = Math.cos(p * Math.PI * 4);
        this.pivot.position.set(-0.12 * env + fig8 * 0.08, 0.06 * env + fig8Cos * 0.04, -0.08 * env);
        this.pivot.rotation.set(
          0.45 * env + Math.sin(p * Math.PI * 2) * 0.65,
          -1.25 * env + p * Math.PI * 2,
          0.75 * env + fig8 * 0.55,
        );
      } else {
        // M9 Tactical: Crisp Vertical Aerial Toss-Flip -> Reverse Catch -> Blade Showcase!
        const toss = p < 0.55 ? Math.sin((p / 0.55) * Math.PI) : 0;
        this.pivot.position.set(-0.1 * env, 0.04 * env + toss * 0.14, -0.06 * env);
        this.pivot.rotation.set(
          p < 0.55 ? (p / 0.55) * Math.PI * 4 : Math.sin(((p - 0.55) / 0.45) * Math.PI) * 0.45,
          -1.05 * env,
          0.55 * env,
        );
      }
      return;
    }

    this.inspectRing.visible = false;
    // Subtle idle metallic shimmer breath
    this.pivot.rotation.z = Math.sin(elapsed * 2.2) * 0.022;
  }

  public getCurrentSkin(): KnifeSkinId {
    return this.currentSkin;
  }
}
