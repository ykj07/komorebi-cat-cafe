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

/** 1024x1024 UHD Procedural PBR Blade Artwork for CS2 & Valorant Masterpiece Skins */
function createKnifeSkinTexture(skinId: KnifeSkinId): THREE.CanvasTexture {
  const def = getKnifeSkinDef(skinId);
  const S = 1024;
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
    // Valorant Kuronami UHD: deep midnight obsidian + sharp Damascus wave ripples + razor silver-cyan edge
    ctx.fillStyle = '#070e1c';
    ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 36; i++) {
      ctx.strokeStyle = i % 3 === 0 ? 'rgba(92, 244, 255, 0.72)' : i % 2 === 0 ? 'rgba(22, 118, 178, 0.55)' : 'rgba(215, 253, 255, 0.42)';
      ctx.lineWidth = 2.5 + (i % 4) * 2.2;
      ctx.beginPath();
      const baseY = i * 30;
      for (let x = 0; x <= S; x += 12) {
        const y = baseY + Math.sin(x * 0.014 + i * 0.72) * 34 + Math.cos(x * 0.036 - i * 0.4) * 11;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    const rim = ctx.createLinearGradient(S * 0.76, 0, S, 0);
    rim.addColorStop(0, 'rgba(100, 245, 255, 0)');
    rim.addColorStop(0.7, 'rgba(130, 245, 255, 0.45)');
    rim.addColorStop(1, 'rgba(230, 255, 255, 0.96)');
    ctx.fillStyle = rim;
    ctx.fillRect(S * 0.76, 0, S * 0.24, S);
  } else if (def.pattern === 'rgx_cyber') {
    // Valorant RGX 11z Pro UHD: crisp woven carbon fiber + razor neon cyan/lime/magenta LED conduits
    ctx.fillStyle = '#0e1118';
    ctx.fillRect(0, 0, S, S);
    ctx.fillStyle = 'rgba(255,255,255,0.065)';
    for (let y = 0; y < S; y += 12) {
      for (let x = (y % 24 === 0 ? 0 : 6); x < S; x += 12) {
        ctx.fillRect(x, y, 5, 5);
      }
    }
    const led = ctx.createLinearGradient(0, 0, 0, S);
    led.addColorStop(0, '#00ffd5');
    led.addColorStop(0.48, '#38f2ff');
    led.addColorStop(1, '#ff3cac');
    ctx.fillStyle = led;
    ctx.fillRect(S * 0.44, 0, S * 0.12, S);
    ctx.strokeStyle = '#7affef';
    ctx.lineWidth = 4;
    for (let y = 32; y < S; y += 64) {
      ctx.beginPath();
      ctx.moveTo(S * 0.44, y);
      ctx.lineTo(S * 0.18, y);
      ctx.lineTo(S * 0.08, y + 28);
      ctx.moveTo(S * 0.56, y + 20);
      ctx.lineTo(S * 0.82, y + 20);
      ctx.lineTo(S * 0.94, y + 48);
      ctx.stroke();
    }
  } else if (def.pattern === 'reaver') {
    // Valorant Reaver 2.0 UHD: obsidian gothic forged steel + sharp cursed violet veins & runes
    ctx.fillStyle = '#0f091a';
    ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 28; i++) {
      const cx = (i * 157) % S;
      const cy = (i * 211) % S;
      const rg = ctx.createRadialGradient(cx, cy, 8, cx, cy, 165);
      rg.addColorStop(0, 'rgba(222, 118, 255, 0.58)');
      rg.addColorStop(0.45, 'rgba(108, 24, 198, 0.32)');
      rg.addColorStop(1, 'rgba(15, 9, 26, 0)');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, S, S);
    }
    ctx.strokeStyle = 'rgba(242, 185, 255, 0.88)';
    ctx.lineWidth = 4;
    for (let y = 48; y < S; y += 96) {
      ctx.beginPath();
      ctx.moveTo(S * 0.16, y);
      ctx.lineTo(S * 0.5, y - 34);
      ctx.lineTo(S * 0.84, y);
      ctx.lineTo(S * 0.5, y + 34);
      ctx.closePath();
      ctx.stroke();
    }
  } else if (def.pattern === 'champions') {
    // Valorant Champions UHD: obsidian brushed carbon + 24K molten gold chevron filigree & specular edge
    ctx.fillStyle = '#100f14';
    ctx.fillRect(0, 0, S, S);
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    for (let y = 0; y < S; y += 10) {
      for (let x = (y % 20 === 0 ? 0 : 5); x < S; x += 10) {
        ctx.fillRect(x, y, 4, 4);
      }
    }
    const goldGrad = ctx.createLinearGradient(0, 0, S, S);
    goldGrad.addColorStop(0, '#fff7bd');
    goldGrad.addColorStop(0.48, '#f5bc33');
    goldGrad.addColorStop(1, '#9c5f0b');
    ctx.strokeStyle = goldGrad;
    ctx.lineWidth = 10;
    for (let y = -80; y < S + 80; y += 72) {
      ctx.beginPath();
      ctx.moveTo(0, y + 72);
      ctx.lineTo(S * 0.5, y);
      ctx.lineTo(S, y + 72);
      ctx.stroke();
    }
    ctx.fillStyle = goldGrad;
    ctx.fillRect(S * 0.84, 0, S * 0.16, S);
  } else if (def.pattern === 'blue_gem') {
    // CS2 Case Hardened #387 Blue Gem UHD: deep electric cobalt + crisp heat-treated gold/violet flecks
    const bg = ctx.createLinearGradient(0, 0, S, S);
    bg.addColorStop(0, '#0068e6');
    bg.addColorStop(0.42, '#24ccff');
    bg.addColorStop(0.78, '#085ae8');
    bg.addColorStop(1, '#6848f0');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 42; i++) {
      const cx = (i * 137 + 41) % S;
      const cy = (i * 199 + 67) % S;
      const r = 48 + (i % 5) * 32;
      const rg = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
      if (i % 7 === 0) {
        rg.addColorStop(0, 'rgba(252, 214, 110, 0.78)');
        rg.addColorStop(1, 'rgba(252, 214, 110, 0)');
      } else if (i % 4 === 0) {
        rg.addColorStop(0, 'rgba(138, 82, 255, 0.56)');
        rg.addColorStop(1, 'rgba(138, 82, 255, 0)');
      } else {
        rg.addColorStop(0, 'rgba(148, 246, 255, 0.58)');
        rg.addColorStop(1, 'rgba(0, 110, 240, 0)');
      }
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, S, S);
    }
  } else if (def.pattern === 'marble_fade') {
    // CS2 Marble Fade Fire & Ice UHD
    const mf = ctx.createLinearGradient(0, 0, 0, S);
    mf.addColorStop(0.0, '#eb1438');
    mf.addColorStop(0.32, '#ffbe26');
    mf.addColorStop(0.65, '#125ef2');
    mf.addColorStop(1.0, '#eb1438');
    ctx.fillStyle = mf;
    ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 26; i++) {
      const cx = (i * 149) % S;
      const cy = (i * 113) % S;
      const rg = ctx.createRadialGradient(cx, cy, 8, cx, cy, 140);
      rg.addColorStop(0, i % 2 === 0 ? 'rgba(255,255,255,0.3)' : 'rgba(255, 64, 108, 0.34)');
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, S, S);
    }
  } else if (def.pattern === 'printstream') {
    // CS2 Printstream UHD: crisp pearlescent white + pastel holo sheen + tactical matte-black graphics
    const ps = ctx.createLinearGradient(0, 0, S, S);
    ps.addColorStop(0, '#ffffff');
    ps.addColorStop(0.45, '#ffe0f5');
    ps.addColorStop(0.75, '#d1f5ff');
    ps.addColorStop(1, '#f4f7fb');
    ctx.fillStyle = ps;
    ctx.fillRect(0, 0, S, S);
    ctx.fillStyle = '#141720';
    ctx.fillRect(0, 0, S * 0.16, S);
    for (let y = 56; y < S; y += 116) {
      ctx.fillRect(S * 0.22, y, S * 0.56, 12);
      ctx.fillRect(S * 0.22, y + 24, S * 0.32, 6);
    }
  } else if (def.pattern === 'nebula') {
    // CS2 Doppler Ruby / Gamma Doppler Emerald UHD
    for (let i = 0; i < 38; i++) {
      const cx = (i * 139 + 29) % S;
      const cy = (i * 211 + 53) % S;
      const rg = ctx.createRadialGradient(cx, cy, 10, cx, cy, 165);
      rg.addColorStop(0, def.colors[0]);
      rg.addColorStop(0.55, def.colors[1]);
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, S, S);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.32)';
    ctx.lineWidth = 6;
    for (let i = 0; i < 14; i++) {
      ctx.beginPath();
      ctx.moveTo(0, i * 76);
      ctx.bezierCurveTo(S * 0.33, i * 76 - 56, S * 0.66, i * 76 + 56, S, i * 76);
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

  // Fine forged steel micro-brush grain across all 1024px skins for authentic metallic crispness
  ctx.strokeStyle = 'rgba(255,255,255,0.055)';
  ctx.lineWidth = 1.2;
  for (let y = 0; y < S; y += 6) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(S, y + (y % 12 === 0 ? 3 : -3));
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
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
  private inspectRing2: THREE.Mesh;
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
  private inspectVariant = 0;
  private readonly inspectDuration = 3.2;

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

    // Dual Valorant-style glowing spin-trail halos visible during multi-stage F inspect!
    this.inspectRingMat = new THREE.MeshBasicMaterial({
      color: '#7cf7ff',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.inspectRing = new THREE.Mesh(new THREE.RingGeometry(0.11, 0.165, 32, 1, 0, Math.PI * 1.4), this.inspectRingMat);
    this.inspectRing.position.set(-0.08, 0.05, -0.02);
    this.inspectRing.visible = false;
    this.root.add(this.inspectRing);

    this.inspectRing2 = new THREE.Mesh(new THREE.RingGeometry(0.19, 0.225, 36, 1, Math.PI * 0.25, Math.PI * 1.25), this.inspectRingMat);
    this.inspectRing2.position.set(-0.08, 0.05, -0.03);
    this.inspectRing2.visible = false;
    this.root.add(this.inspectRing2);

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

          // Preserve original sculpted PBR materials, local Y bounds, & boost studio PMREM reflection
          inst.root.traverse((obj) => {
            const mesh = obj as THREE.Mesh;
            if (!mesh.isMesh) return;
            mesh.frustumCulled = false;
            if (mesh.geometry) {
              mesh.geometry.computeBoundingBox();
              const bb = mesh.geometry.boundingBox;
              if (bb) {
                mesh.userData.__minY = bb.min.y;
                mesh.userData.__maxY = bb.max.y;
              }
            }
            const origMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
            if (origMat) {
              const std = origMat as THREE.MeshStandardMaterial;
              if ('envMapIntensity' in std) {
                std.envMapIntensity = 2.1;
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
   * v22.0 3-Zone Sculpted PBR Shader for HD GLB knives:
   * - 'steel' restores the GLB's 100% authentic sculpted PBR albedo/normal/roughness maps.
   * - All 9 CS2/Valorant skins split the sculpted 19K-tri mesh into 3 realistic zones:
   *   1) Hilt/Grip (bottom 28%): dark wrapped leather/carbon preserving original grip normal & AO
   *   2) Guard/Tsuba (28%–38%): gleaming anodized titanium/gold metal
   *   3) Blade (top 38%–100%): 1024px UHD skin art blended with original fuller/bevel AO + Fresnel rim!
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
      let uniforms = mesh.userData.__skinUniforms as
        | {
            uMinY: { value: number };
            uMaxY: { value: number };
            uOrigMap: { value: THREE.Texture | null };
            uHasOrigMap: { value: number };
            uHiltColor: { value: THREE.Color };
            uGuardColor: { value: THREE.Color };
            uEdgeGlowColor: { value: THREE.Color };
          }
        | undefined;

      if (!skinMat || !uniforms) {
        const minY = typeof mesh.userData.__minY === 'number' ? mesh.userData.__minY : -0.5;
        const maxY = typeof mesh.userData.__maxY === 'number' ? mesh.userData.__maxY : 0.5;
        uniforms = {
          uMinY: { value: minY },
          uMaxY: { value: maxY },
          uOrigMap: { value: orig.map ?? null },
          uHasOrigMap: { value: orig.map ? 1.0 : 0.0 },
          uHiltColor: { value: new THREE.Color(skin.hiltColor) },
          uGuardColor: { value: new THREE.Color(skin.guardColor) },
          uEdgeGlowColor: { value: new THREE.Color(skin.edgeGlowColor) },
        };
        const capturedUniforms = uniforms;
        skinMat = new THREE.MeshPhysicalMaterial({
          color: '#ffffff',
          normalMap: orig.normalMap ?? null,
          normalScale: orig.normalScale ? orig.normalScale.clone().multiplyScalar(1.25) : new THREE.Vector2(1.25, 1.25),
          roughnessMap: orig.roughnessMap ?? null,
          aoMap: orig.aoMap ?? null,
          clearcoat: 1.0,
          clearcoatRoughness: 0.05,
          iridescenceIOR: 1.42,
          envMapIntensity: 2.6,
        });
        skinMat.onBeforeCompile = (shader) => {
          Object.assign(shader.uniforms, capturedUniforms);
          shader.vertexShader = shader.vertexShader
            .replace(
              '#include <common>',
              `#include <common>
              varying vec3 vKnifeLocalPos;
              varying vec2 vKnifeOrigUv;`,
            )
            .replace(
              '#include <begin_vertex>',
              `#include <begin_vertex>
              vKnifeLocalPos = position;
              #ifdef USE_UV
                vKnifeOrigUv = uv;
              #else
                vKnifeOrigUv = vec2(0.5);
              #endif`,
            );
          shader.fragmentShader = shader.fragmentShader
            .replace(
              '#include <common>',
              `#include <common>
              varying vec3 vKnifeLocalPos;
              varying vec2 vKnifeOrigUv;
              uniform float uMinY;
              uniform float uMaxY;
              uniform sampler2D uOrigMap;
              uniform float uHasOrigMap;
              uniform vec3 uHiltColor;
              uniform vec3 uGuardColor;
              uniform vec3 uEdgeGlowColor;`,
            )
            .replace(
              '#include <map_fragment>',
              `#include <map_fragment>
              float kH = clamp((vKnifeLocalPos.y - uMinY) / max(0.0001, uMaxY - uMinY), 0.0, 1.0);
              vec3 kOrigCol = uHasOrigMap > 0.5 ? texture2D(uOrigMap, vKnifeOrigUv).rgb : vec3(0.75);
              float kOrigLuma = clamp(dot(kOrigCol, vec3(0.299, 0.587, 0.114)), 0.18, 1.15);
              float kGuardMask = smoothstep(0.25, 0.29, kH) * (1.0 - smoothstep(0.35, 0.39, kH));
              float kBladeMask = smoothstep(0.35, 0.40, kH);
              float kHiltMask = clamp(1.0 - kBladeMask - kGuardMask, 0.0, 1.0);
              vec3 kHiltCol = uHiltColor * (0.38 + kOrigLuma * 0.95);
              vec3 kGuardCol = uGuardColor * (0.52 + kOrigLuma * 0.95);
              vec3 kBladeCol = diffuseColor.rgb * (0.48 + kOrigLuma * 0.85);
              diffuseColor.rgb = kHiltCol * kHiltMask + kGuardCol * kGuardMask + kBladeCol * kBladeMask;`,
            )
            .replace(
              '#include <roughnessmap_fragment>',
              `#include <roughnessmap_fragment>
              roughnessFactor = mix(roughnessFactor, 0.68, kHiltMask);`,
            )
            .replace(
              '#include <emissivemap_fragment>',
              `#include <emissivemap_fragment>
              float kFres = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 3.2);
              totalEmissiveRadiance = totalEmissiveRadiance * (kBladeMask * 0.45) + uEdgeGlowColor * (kFres * kBladeMask * 0.42);`,
            );
        };
        skinMat.customProgramCacheKey = () => 'knife-3zone-pbr-v22';
        mesh.userData.__skinMat = skinMat;
        mesh.userData.__skinUniforms = uniforms;
      }

      uniforms.uHiltColor.value.set(skin.hiltColor);
      uniforms.uGuardColor.value.set(skin.guardColor);
      uniforms.uEdgeGlowColor.value.set(skin.edgeGlowColor);

      skinMat.map = tex;
      skinMat.metalness = skin.metalness;
      skinMat.roughness = Math.max(0.09, skin.roughness);
      skinMat.emissive.set(skin.emissive);
      skinMat.emissiveIntensity = skin.emissiveIntensity * 0.65;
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
    // Cycle 3 distinct Valorant-style inspect choreographies every time player presses F!
    if (this.inspectTimer > 0.25) {
      this.inspectVariant = (this.inspectVariant + 1) % 3;
    } else {
      this.inspectVariant = (this.inspectVariant + 1) % 3;
    }
    this.inspectTimer = this.inspectDuration;
  }

  public update(dt: number, elapsed: number): void {
    this.pivot.position.set(0, 0, 0);
    this.pivot.rotation.set(0, 0, 0);
    this.bladeKeyLight.position.set(-0.28, 0.36, 0.42);

    // Animated UV energy flow for animated Mythic/Collector skins (RGX, Kuronami, Reaver, Champions!)
    const skin = getKnifeSkinDef(this.currentSkin);
    if (skin.flowSpeed > 0 && this.bladeMat.map) {
      this.bladeMat.map.offset.y = (this.bladeMat.map.offset.y + dt * skin.flowSpeed) % 1;
    }

    // Orbiting glowing energy embers along blade length!
    if (this.emberGroup.visible) {
      for (const e of this.emberMeshes) {
        const t = elapsed * e.speed + e.phase;
        const rise = (t * 0.28) % 1;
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
      this.inspectRing2.visible = false;
      return;
    }

    this.slashArc.visible = false;

    if (this.inspectTimer > 0) {
      this.inspectTimer = Math.max(0, this.inspectTimer - dt);
      const p = 1 - this.inspectTimer / this.inspectDuration; // 0 -> 1 over 3.2s
      const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
      const env = Math.sin(p * Math.PI);

      // Dynamic studio light sweep across the 1024px Damascus blade during inspect!
      this.bladeKeyLight.position.set(-0.4 + Math.sin(p * Math.PI * 2) * 0.65, 0.25 + Math.cos(p * Math.PI * 2) * 0.3, 0.48);

      // Dual counter-rotating Valorant spin-trail energy halos!
      const showRings = p > 0.04 && p < 0.94 && this.inspectVariant !== 2;
      this.inspectRing.visible = showRings;
      this.inspectRing2.visible = showRings;
      this.inspectRingMat.opacity = env * 0.62;
      this.inspectRing.rotation.z = -elapsed * 15;
      this.inspectRing2.rotation.z = elapsed * 10;
      this.inspectRing.scale.setScalar(0.88 + Math.sin(p * Math.PI * 4) * 0.22);
      this.inspectRing2.scale.setScalar(0.95 + Math.cos(p * Math.PI * 3) * 0.18);

      if (this.inspectVariant === 1) {
        // VARIANT 1: Valorant Reaver / Kuronami "Infinity Gyro Loop" — 10-revolution high-speed hypnotic spin + snap catch!
        const lift = Math.sin(Math.min(1, p / 0.15) * Math.PI * 0.5) * (p > 0.85 ? (1 - p) / 0.15 : 1);
        const wobble = Math.sin(p * Math.PI * 6) * 0.18;
        this.pivot.position.set(-0.15 * lift, 0.06 * lift + Math.sin(p * Math.PI * 4) * 0.025, -0.05 * lift);
        this.pivot.rotation.set(p * Math.PI * 16, 0.55 * lift + wobble, 0.32 * lift + Math.cos(p * Math.PI * 4) * 0.15);
        return;
      }

      if (this.inspectVariant === 2) {
        // VARIANT 2: Valorant "Slow-Mo Skin Showcase" — centers blade & flips both sculpted 19K-tri faces under sweeping light!
        const inOut = p < 0.18 ? ease(p / 0.18) : p > 0.82 ? ease((1 - p) / 0.18) : 1;
        const mid = Math.max(0, Math.min(1, (p - 0.18) / 0.64));
        const flipY = ease(mid) * Math.PI * 2;
        this.pivot.position.set(-0.17 * inOut, 0.05 * inOut + Math.sin(mid * Math.PI * 2) * 0.02, 0.06 * inOut);
        this.pivot.rotation.set(
          -0.25 * inOut + Math.sin(mid * Math.PI * 2) * 0.28,
          0.35 * inOut + flipY,
          0.72 * inOut + Math.sin(mid * Math.PI) * 0.25,
        );
        return;
      }

      // VARIANT 0: Authentic Signature Valorant Choreography per Weapon Class!
      if (this.currentModel === 'karambit') {
        // Reaver / Prime Karambit: 5x Ring Spin -> Vertical Toss -> Mid-Air Catch -> Reverse Wrist Gleam!
        if (p < 0.34) {
          const t = ease(p / 0.34);
          this.pivot.position.set(-0.12 * t, 0.05 * t, -0.04 * t);
          this.pivot.rotation.set(t * Math.PI * 10, 0.42 * t, 0.22 * t);
        } else if (p < 0.62) {
          const t = (p - 0.34) / 0.28;
          const arc = Math.sin(t * Math.PI);
          this.pivot.position.set(-0.12 - arc * 0.05, 0.05 + arc * 0.18, -0.04 - arc * 0.05);
          this.pivot.rotation.set(Math.PI * 10 + t * Math.PI * 4, 0.42 + arc * 1.1, 0.22 + arc * 0.9);
        } else {
          const t = ease((p - 0.62) / 0.38);
          const back = 1 - t;
          this.pivot.position.set(-0.12 * back, 0.05 * back, -0.04 * back);
          this.pivot.rotation.set(-t * Math.PI * 4, 0.42 * back + Math.sin(t * Math.PI) * 0.9, 0.22 * back);
        }
      } else if (this.currentModel === 'butterfly') {
        // RGX 11z Pro 6-Stage Balisong: Y2K Rollover -> Fanning Whirl -> Behind-the-8-Ball Aerial -> Flat Showcase -> Double Snap!
        const flap = Math.sin(p * Math.PI * 10);
        if (this.butterflyLeftHandle && this.butterflyRightHandle) {
          const fanOpen = p > 0.2 && p < 0.8 ? 2.3 : 1.7;
          this.butterflyLeftHandle.rotation.x = flap * fanOpen;
          this.butterflyRightHandle.rotation.x = -flap * fanOpen;
        }
        if (p < 0.45) {
          const t = p / 0.45;
          this.pivot.position.set(-0.12 * Math.sin(t * Math.PI * 0.5), 0.06 * t, -0.04 * t);
          this.pivot.rotation.set(Math.sin(t * Math.PI * 4) * 0.85, t * Math.PI * 4, Math.cos(t * Math.PI * 4) * 0.65);
        } else if (p < 0.72) {
          const t = (p - 0.45) / 0.27;
          const hop = Math.sin(t * Math.PI);
          this.pivot.position.set(-0.14, 0.06 + hop * 0.14, -0.04 + hop * 0.04);
          this.pivot.rotation.set(t * Math.PI * 2, Math.PI * 4 + hop * 0.7, 0.75 * hop);
        } else {
          const t = ease((p - 0.72) / 0.28);
          const back = 1 - t;
          this.pivot.position.set(-0.14 * back, 0.06 * back, -0.04 * back);
          this.pivot.rotation.set(0, 0.6 * back, 0.4 * back);
        }
      } else if (this.currentModel === 'kunai') {
        // Kuronami / Jett Kunai: Zero-G Telekinetic Horizontal Orbit + 1440° Spin -> Reverse Palm Catch!
        if (p < 0.72) {
          const t = p / 0.72;
          const lift = Math.sin(Math.min(1, t / 0.2) * Math.PI * 0.5);
          const orb = t * Math.PI * 2;
          this.pivot.position.set(-0.14 * lift + Math.cos(orb) * 0.07 * lift, 0.07 * lift + Math.sin(orb * 2) * 0.04, -0.06 * lift);
          this.pivot.rotation.set(t * Math.PI * 8, orb, Math.sin(orb) * 0.65);
        } else {
          const t = ease((p - 0.72) / 0.28);
          const back = 1 - t;
          this.pivot.position.set(-0.14 * back, 0.07 * back, -0.06 * back);
          this.pivot.rotation.set(0, 0.5 * back, -t * Math.PI * 2);
        }
      } else if (this.currentModel === 'katana') {
        // Oni / RGX Katana: Swift Iaido Draw -> Overhead Figure-8 Samurai Twirl -> Slow Horizontal Mirror-Check!
        if (p < 0.42) {
          const t = ease(p / 0.42);
          const fig8 = Math.sin(t * Math.PI * 2);
          this.pivot.position.set(-0.14 * t + fig8 * 0.07, 0.06 * t + Math.cos(t * Math.PI * 2) * 0.04, -0.06 * t);
          this.pivot.rotation.set(0.55 * t + fig8 * 0.6, -1.1 * t + t * Math.PI * 2, 0.85 * t);
        } else if (p < 0.82) {
          const t = (p - 0.42) / 0.4;
          // Iconic slow horizontal katana showcase across screen
          this.pivot.position.set(-0.18 + Math.sin(t * Math.PI) * 0.04, 0.05, 0.04);
          this.pivot.rotation.set(-0.2 + Math.sin(t * Math.PI) * 0.35, -0.35 + t * 0.9, 1.18 - t * 0.25);
        } else {
          const t = ease((p - 0.82) / 0.18);
          const back = 1 - t;
          this.pivot.position.set(-0.18 * back, 0.05 * back, 0.04 * back);
          this.pivot.rotation.set(-0.2 * back, 0.55 * back, 0.93 * back);
        }
      } else if (this.currentModel === 'greatsword') {
        // Ruination / Sentinels of Light Greatsword: Arcane Zero-G Levitation Spin -> Heavy Heroic Catch!
        const lift = p < 0.2 ? ease(p / 0.2) : p > 0.82 ? ease((1 - p) / 0.18) : 1;
        const floatY = Math.sin(p * Math.PI * 3) * 0.035;
        this.pivot.position.set(-0.16 * lift, 0.08 * lift + floatY, -0.04 * lift);
        this.pivot.rotation.set(0.28 * lift, p * Math.PI * 4, 0.55 * lift + Math.sin(p * Math.PI * 2) * 0.22);
      } else {
        // Xenohunter Tactical Knife: Reverse-Grip Flip -> Back-of-Hand Roll -> 720° Toss -> Bevel Tilt!
        if (p < 0.35) {
          const t = ease(p / 0.35);
          this.pivot.position.set(-0.1 * t, 0.04 * t, -0.04 * t);
          this.pivot.rotation.set(t * Math.PI, -0.8 * t, 0.4 * t);
        } else if (p < 0.68) {
          const t = (p - 0.35) / 0.33;
          const arc = Math.sin(t * Math.PI);
          this.pivot.position.set(-0.12, 0.04 + arc * 0.16, -0.04);
          this.pivot.rotation.set(Math.PI + t * Math.PI * 4, -0.8 + arc * 0.6, 0.4 + arc * 0.5);
        } else {
          const t = ease((p - 0.68) / 0.32);
          const back = 1 - t;
          this.pivot.position.set(-0.12 * back, 0.04 * back, -0.04 * back);
          this.pivot.rotation.set(0.35 * Math.sin(t * Math.PI), -0.8 * back, 0.4 * back);
        }
      }
      return;
    }

    this.inspectRing.visible = false;
    this.inspectRing2.visible = false;
    // Subtle idle metallic shimmer breath
    this.pivot.rotation.z = Math.sin(elapsed * 2.2) * 0.022;
  }

  public getCurrentSkin(): KnifeSkinId {
    return this.currentSkin;
  }
}
