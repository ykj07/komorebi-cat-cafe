import * as THREE from 'three';
import { getKnifeSkinDef } from '../data/knives.ts';
import type { KnifeModelId, KnifeSkinId } from '../types.ts';
import { instantiateNormalizedGLB } from './glbLoader.ts';

interface KnifeGlbSpec {
  file: string;
  targetMaxDim: number;
  pos: [number, number, number];
  rot: [number, number, number];
  tipLocalY: number;
  midLocalY: number;
}

const KNIFE_GLB_CONFIG: Record<KnifeModelId, KnifeGlbSpec> = {
  tactical: {
    file: 'knife_tactical_hd.glb',
    targetMaxDim: 0.46,
    pos: [-0.02, 0.04, -0.02],
    rot: [0.16, -1.12, 0.24],
    tipLocalY: 0.22,
    midLocalY: 0.04,
  },
  karambit: {
    file: 'knife_karambit_hd.glb',
    targetMaxDim: 0.48,
    pos: [-0.02, 0.04, -0.02],
    rot: [0.15, -1.12, 0.22],
    tipLocalY: 0.22,
    midLocalY: 0.03,
  },
  butterfly: {
    file: 'knife_butterfly_hd.glb',
    targetMaxDim: 0.44,
    pos: [-0.02, 0.03, -0.02],
    rot: [0.18, -1.12, 0.2],
    tipLocalY: 0.2,
    midLocalY: 0.02,
  },
  kunai: {
    file: 'knife_kunai_hd.glb',
    targetMaxDim: 0.56,
    pos: [-0.01, 0.03, -0.06],
    rot: [-0.14, -1.12, 0.24],
    tipLocalY: 0.27,
    midLocalY: 0.05,
  },
  katana: {
    file: 'knife_katana_hd.glb',
    targetMaxDim: 0.72,
    pos: [-0.01, 0.02, -0.08],
    rot: [-0.22, -1.15, 0.26],
    tipLocalY: 0.35,
    midLocalY: 0.08,
  },
  greatsword: {
    file: 'knife_greatsword_hd.glb',
    targetMaxDim: 0.72,
    pos: [0.0, 0.01, -0.09],
    rot: [-0.2, -0.95, 0.22],
    tipLocalY: 0.35,
    midLocalY: 0.08,
  },
};

function skinIdToShaderType(id: KnifeSkinId): number {
  switch (id) {
    case 'kuronami': return 1;
    case 'rgx_cyber': return 2;
    case 'reaver': return 3;
    case 'champions_gold': return 4;
    case 'blue_gem': return 5;
    case 'marble_fade': return 6;
    case 'printstream': return 7;
    case 'ruby': return 8;
    case 'emerald': return 9;
    default: return 0;
  }
}

/** Tactile Valorant-style multi-beat metallic SFX (whoosh, click-clack, crystalline catch chime) */
class InspectBeatAudio {
  private ctx: AudioContext | null = null;

  private getCtx(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (Ctx) this.ctx = new Ctx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public playBeat(kind: 'whoosh' | 'clack' | 'chime'): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (kind === 'whoosh') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(1150, now + 0.08);
      osc.frequency.exponentialRampToValueAtTime(240, now + 0.19);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.075, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.21);
    } else if (kind === 'clack') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1950, now);
      osc.frequency.exponentialRampToValueAtTime(760, now + 0.055);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.07);
    } else {
      // Crystalline Valorant Kuronami/Reaver catch chime (dual harmonic)
      for (const freq of [1318.5, 1975.5]) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.045, now);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.42);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.44);
      }
    }
  }
}

interface SkinShaderUniforms {
  uMinB: { value: THREE.Vector3 };
  uMaxB: { value: THREE.Vector3 };
  uOrigMap: { value: THREE.Texture | null };
  uHasOrigMap: { value: number };
  uHiltColor: { value: THREE.Color };
  uGuardColor: { value: THREE.Color };
  uEdgeGlowColor: { value: THREE.Color };
  uSkinType: { value: number };
  uTime: { value: number };
}

const TRAIL_SEGMENTS = 18;

export class KnifeViewmodelRig {
  public readonly root = new THREE.Group();
  private pivot = new THREE.Group();
  private tipMarker = new THREE.Object3D();
  private midMarker = new THREE.Object3D();

  // Real 3D Dynamic Blade-Tip Ribbon Trail (replaces flat donut rings!)
  private trailGeo: THREE.BufferGeometry;
  private trailPositions: Float32Array;
  private trailColors: Float32Array;
  private trailMat: THREE.MeshBasicMaterial;
  private trailMesh: THREE.Mesh;
  private trailHistory: Array<{ tip: THREE.Vector3; mid: THREE.Vector3 }> = [];
  private trailAccent = new THREE.Color('#7cf7ff');
  private tmpTip = new THREE.Vector3();
  private tmpMid = new THREE.Vector3();
  private tmpInvRoot = new THREE.Matrix4();

  private fallbackMat: THREE.MeshStandardMaterial;
  private bladeKeyLight: THREE.PointLight;
  private bladeRimLight: THREE.PointLight;
  private emberGroup = new THREE.Group();
  private emberMeshes: Array<{ mesh: THREE.Mesh; phase: number; radius: number; speed: number }> = [];
  private emberMat: THREE.MeshBasicMaterial;

  private models = new Map<KnifeModelId, THREE.Group>();
  private hdModels = new Map<KnifeModelId, THREE.Group>();
  private allShaderUniforms: SkinShaderUniforms[] = [];
  private beatAudio = new InspectBeatAudio();

  private currentModel: KnifeModelId = 'tactical';
  private currentSkin: KnifeSkinId = 'steel';
  private slashTimer = 0;
  private slashDuration = 0.34;
  private isHeavySlash = false;
  private slashDir = 1;
  private inspectTimer = 0;
  private inspectVariant = 0;
  private lastBeatStage = -1;
  private readonly inspectDuration = 3.2;

  constructor() {
    this.root.add(this.pivot);
    this.root.position.set(0.27, -0.21, -0.56);

    this.tipMarker.position.set(0, 0.28, 0);
    this.midMarker.position.set(0, 0.05, 0);
    this.pivot.add(this.tipMarker, this.midMarker);

    // Dual studio camera-local lights for sharp metallic reflections
    this.bladeKeyLight = new THREE.PointLight('#fff8eb', 3.6, 3.0);
    this.bladeKeyLight.position.set(-0.28, 0.36, 0.44);
    this.root.add(this.bladeKeyLight);

    this.bladeRimLight = new THREE.PointLight('#7cf7ff', 2.6, 2.6);
    this.bladeRimLight.position.set(0.32, -0.1, -0.25);
    this.root.add(this.bladeRimLight);

    this.fallbackMat = new THREE.MeshStandardMaterial({
      color: '#cfd8e3',
      roughness: 0.24,
      metalness: 0.88,
    });

    // Subtle floating Mythic energy embers along blade length
    this.emberMat = new THREE.MeshBasicMaterial({
      color: '#7cf7ff',
      transparent: true,
      opacity: 0.82,
    });
    const emberGeo = new THREE.OctahedronGeometry(0.0075, 0);
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(emberGeo, this.emberMat);
      m.frustumCulled = false;
      this.emberGroup.add(m);
      this.emberMeshes.push({
        mesh: m,
        phase: (Math.PI * 2 * i) / 8,
        radius: 0.048 + (i % 3) * 0.022,
        speed: 1.9 + (i % 4) * 0.42,
      });
    }
    this.pivot.add(this.emberGroup);

    // Build 18-segment 3D Dynamic Blade-Tip Ribbon Trail
    const vertCount = TRAIL_SEGMENTS * 2;
    this.trailPositions = new Float32Array(vertCount * 3);
    this.trailColors = new Float32Array(vertCount * 3);
    const indices: number[] = [];
    for (let i = 0; i < TRAIL_SEGMENTS - 1; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
    this.trailGeo = new THREE.BufferGeometry();
    this.trailGeo.setAttribute('position', new THREE.BufferAttribute(this.trailPositions, 3));
    this.trailGeo.setAttribute('color', new THREE.BufferAttribute(this.trailColors, 3));
    this.trailGeo.setIndex(indices);
    this.trailMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.trailMesh = new THREE.Mesh(this.trailGeo, this.trailMat);
    this.trailMesh.frustumCulled = false;
    this.trailMesh.visible = false;
    this.root.add(this.trailMesh);

    // Lightweight instant fallbacks until the 6 ~19K-tri sculpted GLBs finish loading (~40ms)
    for (const id of Object.keys(KNIFE_GLB_CONFIG) as KnifeModelId[]) {
      const g = new THREE.Group();
      const ph = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.34, 0.036), this.fallbackMat);
      ph.frustumCulled = false;
      g.add(ph);
      g.visible = false;
      this.pivot.add(g);
      this.models.set(id, g);
    }

    this.setKnife('tactical', 'steel');
    this.loadAllHdKnives();
  }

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

          inst.root.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(inst.root);
          const center = new THREE.Vector3();
          box.getCenter(center);
          inst.root.position.y -= center.y;

          inst.root.traverse((obj) => {
            const mesh = obj as THREE.Mesh;
            if (!mesh.isMesh) return;
            mesh.frustumCulled = false;
            if (mesh.geometry) {
              mesh.geometry.computeBoundingBox();
              const bb = mesh.geometry.boundingBox;
              if (bb) {
                mesh.userData.__minB = bb.min.clone();
                mesh.userData.__maxB = bb.max.clone();
              }
            }
            const origMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
            if (origMat) {
              const std = origMat as THREE.MeshStandardMaterial;
              if ('envMapIntensity' in std) {
                std.envMapIntensity = 2.2;
                std.needsUpdate = true;
              }
              mesh.userData.__origMat = origMat;
            }
          });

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
          // Keep fallback if offline
        });
    }
  }

  /**
   * v25.0 Infinite-Resolution 3D Object-Space Procedural PBR Shader:
   * Computes all 9 CS2/Valorant Collector Skins directly in 3D Object Space (ZERO UV seams, ZERO stretching!)
   * while preserving the 19K-tri GLB's original sculpted normalMap, roughnessMap, and fuller AO!
   */
  private applySkinToHdGroup(hdGroup: THREE.Group): void {
    const skin = getKnifeSkinDef(this.currentSkin);
    const skinType = skinIdToShaderType(skin.id);

    hdGroup.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const orig = mesh.userData.__origMat as THREE.MeshStandardMaterial | undefined;
      if (!orig) return;

      if (skinType === 0) {
        mesh.material = orig;
        return;
      }

      let skinMat = mesh.userData.__skinMat as THREE.MeshPhysicalMaterial | undefined;
      let uniforms = mesh.userData.__skinUniforms as SkinShaderUniforms | undefined;

      if (!skinMat || !uniforms) {
        const minB = (mesh.userData.__minB as THREE.Vector3 | undefined) ?? new THREE.Vector3(-0.2, -0.5, -0.2);
        const maxB = (mesh.userData.__maxB as THREE.Vector3 | undefined) ?? new THREE.Vector3(0.2, 0.5, 0.2);
        uniforms = {
          uMinB: { value: minB.clone() },
          uMaxB: { value: maxB.clone() },
          uOrigMap: { value: orig.map ?? null },
          uHasOrigMap: { value: orig.map ? 1.0 : 0.0 },
          uHiltColor: { value: new THREE.Color(skin.hiltColor) },
          uGuardColor: { value: new THREE.Color(skin.guardColor) },
          uEdgeGlowColor: { value: new THREE.Color(skin.edgeGlowColor) },
          uSkinType: { value: skinType },
          uTime: { value: 0 },
        };
        this.allShaderUniforms.push(uniforms);
        const captured = uniforms;

        skinMat = new THREE.MeshPhysicalMaterial({
          color: '#ffffff',
          normalMap: orig.normalMap ?? null,
          normalScale: orig.normalScale ? orig.normalScale.clone().multiplyScalar(1.3) : new THREE.Vector2(1.3, 1.3),
          roughnessMap: orig.roughnessMap ?? null,
          aoMap: orig.aoMap ?? null,
          clearcoat: 1.0,
          clearcoatRoughness: 0.04,
          iridescenceIOR: 1.45,
          envMapIntensity: 2.8,
        });

        skinMat.onBeforeCompile = (shader) => {
          Object.assign(shader.uniforms, captured);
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
              uniform vec3 uMinB;
              uniform vec3 uMaxB;
              uniform sampler2D uOrigMap;
              uniform float uHasOrigMap;
              uniform vec3 uHiltColor;
              uniform vec3 uGuardColor;
              uniform vec3 uEdgeGlowColor;
              uniform float uSkinType;
              uniform float uTime;

              float kHash(vec3 p) {
                p = fract(p * 0.3183099 + 0.1);
                p *= 17.0;
                return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
              }
              float kNoise(vec3 x) {
                vec3 i = floor(x);
                vec3 f = fract(x);
                f = f * f * (3.0 - 2.0 * f);
                return mix(
                  mix(mix(kHash(i + vec3(0,0,0)), kHash(i + vec3(1,0,0)), f.x),
                      mix(kHash(i + vec3(0,1,0)), kHash(i + vec3(1,1,0)), f.x), f.y),
                  mix(mix(kHash(i + vec3(0,0,1)), kHash(i + vec3(1,0,1)), f.x),
                      mix(kHash(i + vec3(0,1,1)), kHash(i + vec3(1,1,1)), f.x), f.y),
                  f.z
                );
              }
              float kFbm(vec3 p) {
                float v = 0.0;
                float a = 0.5;
                for (int i = 0; i < 4; i++) {
                  v += a * kNoise(p);
                  p = p * 2.04 + vec3(1.7, 9.2, 4.1);
                  a *= 0.5;
                }
                return v;
              }`,
            )
            .replace(
              '#include <map_fragment>',
              `#include <map_fragment>
              vec3 kp = clamp((vKnifeLocalPos - uMinB) / max(vec3(0.0001), uMaxB - uMinB), 0.0, 1.0);
              vec3 kOrigCol = uHasOrigMap > 0.5 ? texture2D(uOrigMap, vKnifeOrigUv).rgb : vec3(0.72);
              float kOrigLuma = clamp(dot(kOrigCol, vec3(0.299, 0.587, 0.114)), 0.16, 1.12);

              float kGuardMask = smoothstep(0.24, 0.28, kp.y) * (1.0 - smoothstep(0.34, 0.38, kp.y));
              float kBladeMask = smoothstep(0.34, 0.39, kp.y);
              float kHiltMask = clamp(1.0 - kBladeMask - kGuardMask, 0.0, 1.0);

              vec3 kBladeArt = vec3(0.8);
              vec3 kArtEmit = vec3(0.0);

              // 1: KURONAMI — Liquid Obsidian + Domain-Warped Flowing Turquoise Damascus + White-Cyan Razor Edge
              if (uSkinType < 1.5) {
                vec3 p = vec3(kp.x * 6.0, kp.y * 8.0 - uTime * 0.45, kp.z * 7.0);
                float q = kFbm(p);
                float w = kFbm(p + vec3(q * 2.6, -q * 1.8, q * 2.1));
                float wave = smoothstep(0.34, 0.72, w);
                float vein = smoothstep(0.58, 0.76, w);
                vec3 obs = vec3(0.025, 0.045, 0.095);
                vec3 teal = vec3(0.06, 0.48, 0.72);
                vec3 glowC = vec3(0.42, 0.96, 1.0);
                float edgeBand = smoothstep(0.74, 0.96, kp.z);
                kBladeArt = mix(obs, teal, wave);
                kBladeArt = mix(kBladeArt, glowC, vein * 0.65 + edgeBand * 0.75);
                kArtEmit = glowC * (vein * 0.35 + edgeBand * 0.55);
              }
              // 2: RGX 11z PRO — 3D Diagonal Carbon Weave + Blazing RGB/Cyan-Magenta Core Spine
              else if (uSkinType < 2.5) {
                float weave = step(0.5, fract((kp.y * 28.0 + kp.z * 16.0))) * step(0.5, fract((kp.y * 28.0 - kp.z * 16.0)));
                vec3 carbon = mix(vec3(0.055, 0.065, 0.09), vec3(0.11, 0.13, 0.17), weave);
                float spine = 1.0 - smoothstep(0.05, 0.16, abs(kp.z - 0.5));
                float hueT = fract(kp.y * 1.4 - uTime * 0.55);
                vec3 neon = mix(vec3(0.0, 1.0, 0.78), vec3(1.0, 0.18, 0.65), smoothstep(0.15, 0.85, sin(hueT * 6.283) * 0.5 + 0.5));
                float circuit = (1.0 - smoothstep(0.0, 0.045, abs(fract(kp.y * 9.0) - 0.5))) * smoothstep(0.12, 0.42, abs(kp.z - 0.5));
                kBladeArt = mix(carbon, neon, clamp(spine + circuit * 0.55, 0.0, 1.0));
                kArtEmit = neon * (spine * 0.95 + circuit * 0.45);
              }
              // 3: REAVER 2.0 — Cursed Volcanic Obsidian + Glowing Arcane Amethyst Cracks
              else if (uSkinType < 3.5) {
                vec3 p = vec3(kp.x * 5.0, kp.y * 7.5 - uTime * 0.25, kp.z * 6.0);
                float n1 = kFbm(p);
                float crack = 1.0 - smoothstep(0.0, 0.09, abs(n1 - 0.52));
                vec3 darkIron = vec3(0.05, 0.03, 0.09);
                vec3 violet = vec3(0.58, 0.16, 0.98);
                vec3 brightLav = vec3(0.92, 0.62, 1.0);
                kBladeArt = mix(darkIron, violet, smoothstep(0.35, 0.68, n1) * 0.55);
                kBladeArt = mix(kBladeArt, brightLav, crack * 0.92);
                kArtEmit = violet * crack * 1.1;
              }
              // 4: CHAMPIONS BLACK-GOLD — Matte Obsidian Carbon + 24K Mirror-Gold V-Filigree & Solid Gold Edge
              else if (uSkinType < 4.5) {
                float chev = abs(fract(kp.y * 10.0 - abs(kp.z - 0.5) * 4.5) - 0.5);
                float goldLine = 1.0 - smoothstep(0.03, 0.09, chev);
                float edgeGold = smoothstep(0.76, 0.92, kp.z);
                vec3 obs = vec3(0.05, 0.05, 0.065);
                vec3 gold = mix(vec3(0.86, 0.62, 0.12), vec3(1.0, 0.92, 0.58), smoothstep(0.2, 0.85, kp.y));
                float gMask = clamp(goldLine * 0.88 + edgeGold, 0.0, 1.0);
                kBladeArt = mix(obs, gold, gMask);
                kArtEmit = vec3(1.0, 0.78, 0.25) * (gMask * 0.28 * (0.7 + 0.3 * sin(uTime * 3.0 + kp.y * 8.0)));
              }
              // 5: CS2 CASE HARDENED #387 BLUE GEM — 3D Heat-Treated Electric Sapphire + Authentic Gold/Violet Flecks
              else if (uSkinType < 5.5) {
                vec3 p = vec3(kp.x * 5.0, kp.y * 6.5, kp.z * 6.0);
                float m = kFbm(p + kFbm(p * 1.4));
                vec3 deepBlue = vec3(0.01, 0.32, 0.92);
                vec3 skyBlue = vec3(0.14, 0.82, 1.0);
                vec3 heatGold = vec3(0.95, 0.74, 0.28);
                vec3 heatPurp = vec3(0.55, 0.24, 0.95);
                kBladeArt = mix(deepBlue, skyBlue, smoothstep(0.28, 0.68, m));
                kBladeArt = mix(kBladeArt, heatPurp, smoothstep(0.68, 0.79, m) * 0.65);
                kBladeArt = mix(kBladeArt, heatGold, smoothstep(0.76, 0.87, m) * 0.85);
                kArtEmit = skyBlue * 0.12;
              }
              // 6: CS2 MARBLE FADE FIRE & ICE — Seamless 3D Anodized Crimson / Molten Gold / Cobalt Chrome
              else if (uSkinType < 6.5) {
                float w = kp.y * 1.5 + kFbm(kp * 4.5) * 0.42;
                float t = fract(w);
                vec3 redC = vec3(0.94, 0.08, 0.22);
                vec3 goldC = vec3(1.0, 0.74, 0.12);
                vec3 blueC = vec3(0.06, 0.36, 0.98);
                if (t < 0.33) kBladeArt = mix(redC, goldC, t / 0.33);
                else if (t < 0.66) kBladeArt = mix(goldC, blueC, (t - 0.33) / 0.33);
                else kBladeArt = mix(blueC, redC, (t - 0.66) / 0.34);
                kArtEmit = kBladeArt * 0.16;
              }
              // 7: CS2 PRINTSTREAM — Pure Pearlescent White + View-Angle Holographic Pink/Cyan Iridescence + Black Stripes
              else if (uSkinType < 7.5) {
                float ndv = abs(dot(normalize(vNormal), normalize(vViewPosition)));
                vec3 holo = mix(vec3(1.0, 0.76, 0.94), vec3(0.72, 0.96, 1.0), smoothstep(0.2, 0.85, sin(ndv * 5.0 + kp.y * 4.0) * 0.5 + 0.5));
                vec3 pearl = mix(vec3(0.97, 0.98, 1.0), holo, 0.42);
                float stripe = step(0.84, fract(kp.y * 6.5)) * step(0.25, kp.z) * step(kp.z, 0.78);
                float spineBlk = 1.0 - smoothstep(0.14, 0.19, kp.z);
                kBladeArt = mix(pearl, vec3(0.06, 0.07, 0.1), clamp(stripe + spineBlk, 0.0, 1.0));
                kArtEmit = holo * 0.12;
              }
              // 8: DOPPLER RUBY — Deep Swirling Crimson Gemstone Nebula
              else if (uSkinType < 8.5) {
                vec3 p = vec3(kp.x * 5.5, kp.y * 7.0 - uTime * 0.22, kp.z * 6.0);
                float f = kFbm(p + kFbm(p * 1.6));
                kBladeArt = mix(vec3(0.22, 0.01, 0.06), vec3(1.0, 0.14, 0.32), smoothstep(0.22, 0.78, f));
                kArtEmit = vec3(1.0, 0.1, 0.28) * smoothstep(0.45, 0.85, f) * 0.45;
              }
              // 9: GAMMA DOPPLER EMERALD — Deep Swirling Radioactive Emerald Gemstone
              else {
                vec3 p = vec3(kp.x * 5.5, kp.y * 7.0 - uTime * 0.22, kp.z * 6.0);
                float f = kFbm(p + kFbm(p * 1.6));
                kBladeArt = mix(vec3(0.01, 0.18, 0.10), vec3(0.18, 1.0, 0.58), smoothstep(0.22, 0.78, f));
                kArtEmit = vec3(0.1, 1.0, 0.52) * smoothstep(0.45, 0.85, f) * 0.45;
              }

              // 3-Zone Composition preserving original sculpted GLB bevel & fuller micro-AO!
              vec3 kHiltCol = uHiltColor * (0.42 + kOrigLuma * 0.92);
              vec3 kGuardCol = uGuardColor * (0.58 + kOrigLuma * 0.95);
              vec3 kFinalBlade = kBladeArt * (0.58 + kOrigLuma * 0.72);
              diffuseColor.rgb = kHiltCol * kHiltMask + kGuardCol * kGuardMask + kFinalBlade * kBladeMask;`,
            )
            .replace(
              '#include <roughnessmap_fragment>',
              `#include <roughnessmap_fragment>
              roughnessFactor = mix(roughnessFactor, 0.68, kHiltMask);`,
            )
            .replace(
              '#include <emissivemap_fragment>',
              `#include <emissivemap_fragment>
              float kFres = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 3.4);
              totalEmissiveRadiance = (kArtEmit + uEdgeGlowColor * (kFres * 0.45)) * kBladeMask;`,
            );
        };
        skinMat.customProgramCacheKey = () => 'knife-3d-procedural-pbr-v25';
        mesh.userData.__skinMat = skinMat;
        mesh.userData.__skinUniforms = uniforms;
      }

      uniforms.uHiltColor.value.set(skin.hiltColor);
      uniforms.uGuardColor.value.set(skin.guardColor);
      uniforms.uEdgeGlowColor.value.set(skin.edgeGlowColor);
      uniforms.uSkinType.value = skinType;

      skinMat.metalness = skin.id === 'printstream' ? 0.55 : Math.max(0.88, skin.metalness);
      skinMat.roughness = Math.max(0.08, skin.roughness * 0.88);
      skinMat.iridescence =
        skin.id === 'printstream' || skin.id === 'marble_fade' || skin.id === 'blue_gem' ? 1.0 : 0.75;
      skinMat.needsUpdate = true;
      mesh.material = skinMat;
    });
  }

  public setKnife(modelId: KnifeModelId, skinId: KnifeSkinId): void {
    if (this.currentModel !== modelId) {
      this.currentModel = modelId;
      this.inspectVariant = 0;
      this.inspectTimer = 1.15;
      this.lastBeatStage = -1;
      this.trailHistory.length = 0;
    }
    for (const [id, grp] of this.models) {
      grp.visible = id === modelId;
    }
    const spec = KNIFE_GLB_CONFIG[modelId];
    this.tipMarker.position.set(0, spec.tipLocalY, 0);
    this.midMarker.position.set(0, spec.midLocalY, 0);

    const skin = getKnifeSkinDef(skinId);
    this.currentSkin = skin.id;
    this.trailAccent.set(skin.edgeGlowColor);
    this.bladeKeyLight.color.set(skin.edgeGlowColor).lerp(new THREE.Color('#fff9ee'), 0.76);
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
    this.trailHistory.length = 0;
    const skin = getKnifeSkinDef(this.currentSkin);
    this.trailAccent.set(heavy ? '#ffcf4d' : skin.edgeGlowColor);
  }

  public triggerInspect(): void {
    this.inspectVariant = (this.inspectVariant + 1) % 3;
    this.inspectTimer = this.inspectDuration;
    this.lastBeatStage = -1;
    this.trailHistory.length = 0;
    const skin = getKnifeSkinDef(this.currentSkin);
    this.trailAccent.set(skin.edgeGlowColor);
  }

  private updateRibbonTrail(active: boolean): void {
    if (!active) {
      if (this.trailHistory.length > 0) {
        this.trailHistory.pop();
      }
      if (this.trailHistory.length < 2) {
        this.trailMesh.visible = false;
        return;
      }
    } else {
      this.root.updateMatrixWorld(true);
      this.tmpInvRoot.copy(this.root.matrixWorld).invert();
      this.tipMarker.getWorldPosition(this.tmpTip).applyMatrix4(this.tmpInvRoot);
      this.midMarker.getWorldPosition(this.tmpMid).applyMatrix4(this.tmpInvRoot);
      this.trailHistory.unshift({ tip: this.tmpTip.clone(), mid: this.tmpMid.clone() });
      if (this.trailHistory.length > TRAIL_SEGMENTS) {
        this.trailHistory.pop();
      }
    }

    const n = this.trailHistory.length;
    if (n < 2) {
      this.trailMesh.visible = false;
      return;
    }

    this.trailMesh.visible = true;
    const r = this.trailAccent.r;
    const g = this.trailAccent.g;
    const b = this.trailAccent.b;
    for (let i = 0; i < TRAIL_SEGMENTS; i++) {
      const sample = this.trailHistory[Math.min(i, n - 1)];
      const fade = Math.max(0, 1 - i / (TRAIL_SEGMENTS - 1));
      const f2 = fade * fade;
      const vi = i * 6;
      this.trailPositions[vi] = sample.tip.x;
      this.trailPositions[vi + 1] = sample.tip.y;
      this.trailPositions[vi + 2] = sample.tip.z;
      this.trailPositions[vi + 3] = sample.mid.x;
      this.trailPositions[vi + 4] = sample.mid.y;
      this.trailPositions[vi + 5] = sample.mid.z;

      this.trailColors[vi] = r * f2;
      this.trailColors[vi + 1] = g * f2;
      this.trailColors[vi + 2] = b * f2;
      this.trailColors[vi + 3] = r * f2 * 0.25;
      this.trailColors[vi + 4] = g * f2 * 0.25;
      this.trailColors[vi + 5] = b * f2 * 0.25;
    }
    this.trailGeo.attributes.position.needsUpdate = true;
    this.trailGeo.attributes.color.needsUpdate = true;
  }

  public update(dt: number, elapsed: number): void {
    this.pivot.position.set(0, 0, 0);
    this.pivot.rotation.set(0, 0, 0);
    this.bladeKeyLight.position.set(-0.28, 0.36, 0.44);

    // Update live shader time for flowing 3D procedural skins
    for (const u of this.allShaderUniforms) {
      u.uTime.value = elapsed;
    }

    // Orbiting glowing embers
    if (this.emberGroup.visible) {
      for (const e of this.emberMeshes) {
        const t = elapsed * e.speed + e.phase;
        const rise = (t * 0.28) % 1;
        e.mesh.position.set(
          Math.cos(t) * e.radius,
          -0.02 + rise * 0.32,
          Math.sin(t) * e.radius - 0.02,
        );
        const s = Math.sin(rise * Math.PI) * 1.1;
        e.mesh.scale.setScalar(Math.max(0.05, s));
        e.mesh.rotation.y = t * 2;
      }
    }

    if (this.slashTimer > 0) {
      this.slashTimer = Math.max(0, this.slashTimer - dt);
      const p = 1 - this.slashTimer / this.slashDuration;
      const swing = Math.sin(p * Math.PI);
      const amp = this.isHeavySlash ? 1.42 : 1.0;
      this.pivot.position.set(-swing * 0.3 * amp * this.slashDir, swing * 0.1 * amp, -swing * 0.22 * amp);
      this.pivot.rotation.set(
        -swing * 1.28 * amp,
        swing * 0.98 * this.slashDir,
        -swing * 1.45 * this.slashDir,
      );
      this.updateRibbonTrail(p > 0.05 && p < 0.88);
      return;
    }

    if (this.inspectTimer > 0) {
      this.inspectTimer = Math.max(0, this.inspectTimer - dt);
      const p = 1 - this.inspectTimer / this.inspectDuration; // 0 -> 1 over 3.2s
      const easeOutBack = (t: number) => {
        const c1 = 1.70158;
        const c3 = c1 + 1;
        return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
      };
      const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

      // Multi-beat synced Valorant audio cues!
      const stage = p < 0.12 ? 0 : p < 0.42 ? 1 : p < 0.74 ? 2 : 3;
      if (stage !== this.lastBeatStage) {
        this.lastBeatStage = stage;
        if (stage === 0) this.beatAudio.playBeat('whoosh');
        else if (stage === 1) this.beatAudio.playBeat('clack');
        else if (stage === 2) this.beatAudio.playBeat('whoosh');
        else if (stage === 3) this.beatAudio.playBeat('chime');
      }

      // Sweeping studio key light so 3D procedural Damascus & Fresnel iridescence gleam dramatically
      this.bladeKeyLight.position.set(
        -0.42 + Math.sin(p * Math.PI * 2) * 0.72,
        0.24 + Math.cos(p * Math.PI * 2) * 0.34,
        0.52,
      );

      if (this.inspectVariant === 1) {
        // VARIANT 1: Valorant Reaver / Prime "Snappy Infinity Finger-Ring Spin" with anticipation + spring catch!
        const lift = p < 0.12 ? easeOutBack(p / 0.12) : p > 0.84 ? 1 - easeInOut((p - 0.84) / 0.16) : 1;
        const spinP = Math.max(0, Math.min(1, (p - 0.08) / 0.78));
        const whip = easeInOut(spinP) * Math.PI * 12;
        this.pivot.position.set(-0.15 * lift, 0.055 * lift + Math.sin(p * Math.PI * 4) * 0.018, -0.04 * lift);
        this.pivot.rotation.set(whip, 0.52 * lift + Math.sin(p * Math.PI * 3) * 0.22, 0.28 * lift);
        this.updateRibbonTrail(p > 0.1 && p < 0.85);
        return;
      }

      if (this.inspectVariant === 2) {
        // VARIANT 2: Valorant "Gallery Slow-Mo Showcase" — brings blade close, pauses, smoothly flips both sculpted faces!
        const enter = p < 0.16 ? easeOutBack(p / 0.16) : p > 0.84 ? 1 - easeInOut((p - 0.84) / 0.16) : 1;
        const mid = Math.max(0, Math.min(1, (p - 0.16) / 0.68));
        const flipY = easeInOut(mid) * Math.PI * 2;
        this.pivot.position.set(-0.18 * enter, 0.05 * enter + Math.sin(mid * Math.PI * 2) * 0.018, 0.07 * enter);
        this.pivot.rotation.set(
          -0.22 * enter + Math.sin(mid * Math.PI * 2) * 0.26,
          0.42 * enter + flipY,
          0.74 * enter + Math.sin(mid * Math.PI) * 0.22,
        );
        this.updateRibbonTrail(false);
        return;
      }

      // VARIANT 0: Snappy Signature Valorant Multi-Stage Choreography with Damped Catch!
      if (this.currentModel === 'katana') {
        // Oni / RGX Katana: Quick Draw Whip -> Overhead Figure-8 -> Slow Horizontal Mirror-Check -> Crisp Guard Lock
        if (p < 0.36) {
          const t = easeInOut(p / 0.36);
          const f8 = Math.sin(t * Math.PI * 2);
          this.pivot.position.set(-0.14 * t + f8 * 0.08, 0.06 * t + Math.cos(t * Math.PI * 2) * 0.04, -0.05 * t);
          this.pivot.rotation.set(0.5 * t + f8 * 0.65, -1.0 * t + t * Math.PI * 2, 0.82 * t);
        } else if (p < 0.8) {
          const t = easeInOut((p - 0.36) / 0.44);
          this.pivot.position.set(-0.18 + Math.sin(t * Math.PI) * 0.035, 0.055, 0.05);
          this.pivot.rotation.set(-0.18 + Math.sin(t * Math.PI) * 0.32, -0.3 + t * 0.95, 1.15 - t * 0.22);
        } else {
          const t = easeOutBack((p - 0.8) / 0.2);
          const back = Math.max(0, 1 - t);
          this.pivot.position.set(-0.18 * back, 0.055 * back, 0.05 * back);
          this.pivot.rotation.set(-0.18 * back, 0.65 * back, 0.93 * back);
        }
        this.updateRibbonTrail(p > 0.06 && p < 0.44);
      } else if (this.currentModel === 'karambit' || this.currentModel === 'kunai') {
        // Kuronami / Reaver: Whip Spin -> High Hang-Time Toss -> Snap Reverse Catch & Wrist Gleam
        if (p < 0.34) {
          const t = easeInOut(p / 0.34);
          this.pivot.position.set(-0.13 * t, 0.05 * t, -0.04 * t);
          this.pivot.rotation.set(t * Math.PI * 8, 0.45 * t, 0.25 * t);
        } else if (p < 0.64) {
          const t = (p - 0.34) / 0.3;
          const arc = Math.sin(t * Math.PI);
          this.pivot.position.set(-0.14 - arc * 0.04, 0.05 + arc * 0.19, -0.04 - arc * 0.05);
          this.pivot.rotation.set(Math.PI * 8 + easeInOut(t) * Math.PI * 4, 0.45 + arc * 1.0, 0.25 + arc * 0.85);
        } else {
          const t = easeOutBack((p - 0.64) / 0.36);
          const back = Math.max(0, 1 - t);
          this.pivot.position.set(-0.14 * back, 0.05 * back, -0.04 * back);
          this.pivot.rotation.set(0.35 * Math.sin((1 - back) * Math.PI), 0.45 * back + Math.sin((1 - back) * Math.PI) * 0.85, 0.25 * back);
        }
        this.updateRibbonTrail(p > 0.05 && p < 0.72);
      } else {
        // Xenohunter / RGX Butterfly / Ruination: Icepick Flip -> Aerial 720° -> Heroic Catch & Bevel Gleam
        if (p < 0.36) {
          const t = easeInOut(p / 0.36);
          this.pivot.position.set(-0.12 * t, 0.05 * t, -0.04 * t);
          this.pivot.rotation.set(t * Math.PI * 2, -0.75 * t, 0.45 * t);
        } else if (p < 0.68) {
          const t = (p - 0.36) / 0.32;
          const arc = Math.sin(t * Math.PI);
          this.pivot.position.set(-0.14, 0.05 + arc * 0.16, -0.04 + arc * 0.03);
          this.pivot.rotation.set(Math.PI * 2 + easeInOut(t) * Math.PI * 4, -0.75 + arc * 0.9, 0.45 + arc * 0.55);
        } else {
          const t = easeOutBack((p - 0.68) / 0.32);
          const back = Math.max(0, 1 - t);
          this.pivot.position.set(-0.14 * back, 0.05 * back, -0.04 * back);
          this.pivot.rotation.set(0.3 * Math.sin((1 - back) * Math.PI), -0.75 * back, 0.45 * back);
        }
        this.updateRibbonTrail(p > 0.06 && p < 0.74);
      }
      return;
    }

    this.updateRibbonTrail(false);
    // Subtle idle metallic shimmer breath
    this.pivot.rotation.z = Math.sin(elapsed * 2.2) * 0.02;
  }

  public getCurrentSkin(): KnifeSkinId {
    return this.currentSkin;
  }
}
