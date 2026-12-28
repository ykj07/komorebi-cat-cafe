import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { SPECIAL_GUESTS, WEATHER_META } from '../data/extras.ts';
import { getRecipeById } from '../data/recipes.ts';
import {
  COUNTER_ZONE,
  GameEngine,
  PLOT_POSITIONS,
} from '../engine/game.ts';
import type { TimePhase } from '../types.ts';
import { simTo3D, world3DToSim } from './coords.ts';
import {
  buildAccessoryMesh,
  buildCafeCabin,
  buildCatMesh,
  buildCourtyardDecor,
  buildEnvironmentAndPatio,
  buildGardenArea,
  buildSpecialGuestMesh,
  buildVisitorMesh,
  type CafeCabinRig,
  type CatMeshRig,
  type CourtyardDecorRig,
  type GardenRig,
  type SpecialGuestMeshRig,
  type VisitorMeshRig,
} from './models.ts';

export type CameraPreset = 'overview' | 'cafe' | 'garden';

interface PhaseLighting {
  bg: number;
  fog: number;
  sunColor: number;
  sunIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  groundTint: number;
  sunPos: [number, number, number];
  warmLights: number;
  windowGlow: number;
  starOpacity: number;
}

const PHASE_LIGHTING: Record<TimePhase, PhaseLighting> = {
  morning: {
    bg: 0xbfe2ee,
    fog: 0xdfeadb,
    sunColor: 0xfff3d1,
    sunIntensity: 1.75,
    hemiSky: 0xd9f0ff,
    hemiGround: 0x89a86b,
    hemiIntensity: 0.95,
    groundTint: 0x8db870,
    sunPos: [-16, 18, 12],
    warmLights: 0.3,
    windowGlow: 0.25,
    starOpacity: 0,
  },
  afternoon: {
    bg: 0xaad6ec,
    fog: 0xe6eed6,
    sunColor: 0xfff6dc,
    sunIntensity: 1.95,
    hemiSky: 0xd4ecff,
    hemiGround: 0x84a866,
    hemiIntensity: 1.0,
    groundTint: 0x87b36b,
    sunPos: [-8, 23, 15],
    warmLights: 0.2,
    windowGlow: 0.2,
    starOpacity: 0,
  },
  sunset: {
    bg: 0xe09675,
    fog: 0xdca082,
    sunColor: 0xffa65c,
    sunIntensity: 1.55,
    hemiSky: 0xffbf96,
    hemiGround: 0x676b50,
    hemiIntensity: 0.72,
    groundTint: 0x7e8a55,
    sunPos: [-22, 9, 10],
    warmLights: 1.85,
    windowGlow: 0.85,
    starOpacity: 0.35,
  },
  night: {
    bg: 0x223554,
    fog: 0x2b4161,
    sunColor: 0xb8d4ff,
    sunIntensity: 0.98,
    hemiSky: 0x5c80b2,
    hemiGround: 0x355046,
    hemiIntensity: 0.82,
    groundTint: 0x4d705a,
    sunPos: [16, 19, -8],
    warmLights: 3.1,
    windowGlow: 1.45,
    starOpacity: 0.95,
  },
};

const CAMERA_PRESETS: Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number]; label: string }> = {
  overview: { pos: [-1.8, 20.4, 31.6], target: [-1.2, 0.9, 0.2], label: '3D 全景' },
  cafe: { pos: [2.8, 7.6, 13.6], target: [2.0, 1.9, -2.6], label: '吧台近景' },
  garden: { pos: [-11.5, 10.5, 13.5], target: [-8.5, 0.9, -0.4], label: '花圃视角' },
};

interface CollectibleMeshEntry {
  id: number;
  mesh: THREE.Mesh;
}

export class Scene3DRenderer {
  private webglCanvas: HTMLCanvasElement;
  private overlayCanvas: HTMLCanvasElement;
  private overlayCtx: CanvasRenderingContext2D;
  private engine: GameEngine;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;

  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private sunOrb: THREE.Mesh;
  private starField: THREE.Points;
  private starMat: THREE.PointsMaterial;

  private envGroup: THREE.Group;
  private groundMat: THREE.MeshStandardMaterial;
  private cloudsGroup: THREE.Group;
  private cafeRig: CafeCabinRig;
  private gardenRig: GardenRig;
  private decorRig: CourtyardDecorRig;

  private catRigs = new Map<string, CatMeshRig>();
  private visitorRigs = new Map<number, VisitorMeshRig>();
  private specialGuestRig: SpecialGuestMeshRig | null = null;
  private collectibleMeshes = new Map<number, CollectibleMeshEntry>();

  // 3D Weather particle systems
  private rainLines: THREE.LineSegments;
  private rainPositions: Float32Array;
  private snowPoints: THREE.Points;
  private snowPositions: Float32Array;
  private petalPoints: THREE.Points;
  private petalPositions: Float32Array;

  private raycaster = new THREE.Raycaster();
  private pointerDownPos = { x: 0, y: 0 };
  private hoveredCatId: string | null = null;

  private currentPreset: CameraPreset = 'overview';
  private isLerpingCamera = false;
  private lerpTargetPos = new THREE.Vector3();
  private lerpTargetLook = new THREE.Vector3();

  private elapsed = 0;
  private curBgColor = new THREE.Color(PHASE_LIGHTING.afternoon.bg);
  private curFogColor = new THREE.Color(PHASE_LIGHTING.afternoon.fog);
  private curGroundColor = new THREE.Color(PHASE_LIGHTING.afternoon.groundTint);

  constructor(
    webglCanvas: HTMLCanvasElement,
    overlayCanvas: HTMLCanvasElement,
    engine: GameEngine,
  ) {
    this.webglCanvas = webglCanvas;
    this.overlayCanvas = overlayCanvas;
    const octx = overlayCanvas.getContext('2d');
    if (!octx) throw new Error('Could not initialize 2D overlay context');
    this.overlayCtx = octx;
    this.engine = engine;

    // 1. WebGLRenderer with soft shadows & Polaroid buffer preservation
    this.renderer = new THREE.WebGLRenderer({
      canvas: webglCanvas,
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;

    // 2. Scene, Fog & Camera
    this.scene = new THREE.Scene();
    this.scene.background = this.curBgColor.clone();
    this.scene.fog = new THREE.FogExp2(this.curFogColor.getHex(), 0.0115);

    this.camera = new THREE.PerspectiveCamera(40, 1.4, 0.5, 160);
    const p = CAMERA_PRESETS.overview;
    this.camera.position.set(...p.pos);

    this.controls = new OrbitControls(this.camera, webglCanvas);
    this.controls.target.set(...p.target);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.enablePan = false;
    this.controls.minDistance = 9.5;
    this.controls.maxDistance = 38;
    this.controls.minPolarAngle = 0.28;
    this.controls.maxPolarAngle = Math.PI * 0.44;
    this.controls.addEventListener('start', () => {
      this.isLerpingCamera = false;
    });

    // 3. Lights, Sun/Moon Orb & Starfield
    this.hemiLight = new THREE.HemisphereLight(0xd4ecff, 0x84a866, 1.0);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff6dc, 1.9);
    this.sunLight.position.set(-8, 23, 15);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 70;
    const d = 22;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);

    this.sunOrb = new THREE.Mesh(
      new THREE.SphereGeometry(2.1, 18, 14),
      new THREE.MeshBasicMaterial({ color: 0xfff5cc }),
    );
    this.scene.add(this.sunOrb);

    // 3D Starfield dome for sunset/night
    const starGeo = new THREE.BufferGeometry();
    const starCount = 160;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.42;
      const r = 68;
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi) + 6;
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.starMat = new THREE.PointsMaterial({
      color: 0xfff7d6,
      size: 0.75,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.starField = new THREE.Points(starGeo, this.starMat);
    this.scene.add(this.starField);

    // 4. Static & Upgradeable World Structures
    const env = buildEnvironmentAndPatio();
    this.envGroup = env.group;
    this.groundMat = env.groundMat;
    this.cloudsGroup = env.cloudsGroup;
    this.scene.add(this.envGroup);

    this.cafeRig = buildCafeCabin();
    this.scene.add(this.cafeRig.group);

    this.gardenRig = buildGardenArea();
    this.scene.add(this.gardenRig.group);

    this.decorRig = buildCourtyardDecor();
    this.scene.add(this.decorRig.group);

    // 5. 3D Weather Particle Systems
    const rainCount = 260;
    this.rainPositions = new Float32Array(rainCount * 6);
    for (let i = 0; i < rainCount; i++) {
      const rx = (Math.random() - 0.5) * 38;
      const ry = Math.random() * 20;
      const rz = (Math.random() - 0.5) * 30;
      this.rainPositions[i * 6] = rx;
      this.rainPositions[i * 6 + 1] = ry;
      this.rainPositions[i * 6 + 2] = rz;
      this.rainPositions[i * 6 + 3] = rx - 0.14;
      this.rainPositions[i * 6 + 4] = ry - 0.75;
      this.rainPositions[i * 6 + 5] = rz;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    this.rainLines = new THREE.LineSegments(
      rainGeo,
      new THREE.LineBasicMaterial({ color: 0xd8ecff, transparent: true, opacity: 0.52 }),
    );
    this.rainLines.visible = false;
    this.scene.add(this.rainLines);

    const snowCount = 220;
    this.snowPositions = new Float32Array(snowCount * 3);
    for (let i = 0; i < snowCount; i++) {
      this.snowPositions[i * 3] = (Math.random() - 0.5) * 36;
      this.snowPositions[i * 3 + 1] = Math.random() * 18;
      this.snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 28;
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(this.snowPositions, 3));
    this.snowPoints = new THREE.Points(
      snowGeo,
      new THREE.PointsMaterial({ color: 0xffffff, size: 0.24, transparent: true, opacity: 0.88 }),
    );
    this.snowPoints.visible = false;
    this.scene.add(this.snowPoints);

    const petalCount = 140;
    this.petalPositions = new Float32Array(petalCount * 3);
    for (let i = 0; i < petalCount; i++) {
      this.petalPositions[i * 3] = (Math.random() - 0.5) * 34;
      this.petalPositions[i * 3 + 1] = Math.random() * 14;
      this.petalPositions[i * 3 + 2] = (Math.random() - 0.5) * 24;
    }
    const petalGeo = new THREE.BufferGeometry();
    petalGeo.setAttribute('position', new THREE.BufferAttribute(this.petalPositions, 3));
    this.petalPoints = new THREE.Points(
      petalGeo,
      new THREE.PointsMaterial({ color: 0xfcc8da, size: 0.28, transparent: true, opacity: 0.9 }),
    );
    this.petalPoints.visible = false;
    this.scene.add(this.petalPoints);

    this.bindPointerEvents();
    this.resize();
  }

  public getCameraPresetLabel(): string {
    return CAMERA_PRESETS[this.currentPreset].label;
  }

  public cycleCameraPreset(): string {
    const order: CameraPreset[] = ['overview', 'cafe', 'garden'];
    const idx = order.indexOf(this.currentPreset);
    this.currentPreset = order[(idx + 1) % order.length];
    const preset = CAMERA_PRESETS[this.currentPreset];
    this.lerpTargetPos.set(...preset.pos);
    this.lerpTargetLook.set(...preset.target);
    this.isLerpingCamera = true;
    return preset.label;
  }

  public resize(): void {
    const rect = this.webglCanvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width));
    const h = Math.max(1, Math.floor(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();

    const ow = Math.max(1, Math.floor(w * dpr));
    const oh = Math.max(1, Math.floor(h * dpr));
    if (this.overlayCanvas.width !== ow || this.overlayCanvas.height !== oh) {
      this.overlayCanvas.width = ow;
      this.overlayCanvas.height = oh;
    }
  }

  private getInteractiveTargets(): THREE.Object3D[] {
    const list: THREE.Object3D[] = [this.cafeRig.hitBox];
    if (this.specialGuestRig) list.push(this.specialGuestRig.hitBox);
    for (const c of this.collectibleMeshes.values()) list.push(c.mesh);
    for (const cat of this.catRigs.values()) list.push(cat.hitBox);
    for (const v of this.visitorRigs.values()) list.push(v.hitBox);
    for (const p of this.gardenRig.plots) list.push(p.hitBox);
    return list;
  }

  private getNDC(clientX: number, clientY: number): THREE.Vector2 {
    const rect = this.webglCanvas.getBoundingClientRect();
    return new THREE.Vector2(
      ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
      -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1,
    );
  }

  private bindPointerEvents(): void {
    this.webglCanvas.addEventListener('pointerdown', (e) => {
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
    });

    this.webglCanvas.addEventListener('pointerup', (e) => {
      const dist = Math.hypot(
        e.clientX - this.pointerDownPos.x,
        e.clientY - this.pointerDownPos.y,
      );
      // Treat short taps (< 7px) as interactive clicks; longer drags orbit the 3D camera!
      if (dist > 7) return;
      this.handleCanvasTap(e.clientX, e.clientY);
    });

    this.webglCanvas.addEventListener('pointermove', (e) => {
      const ndc = this.getNDC(e.clientX, e.clientY);
      this.raycaster.setFromCamera(ndc, this.camera);
      const hits = this.raycaster.intersectObjects(this.getInteractiveTargets(), false);
      if (hits.length > 0) {
        this.webglCanvas.style.cursor = 'pointer';
        const data = hits[0].object.userData as { kind?: string; id?: string };
        this.hoveredCatId = data.kind === 'cat' && data.id ? data.id : null;
      } else {
        this.webglCanvas.style.cursor = 'grab';
        this.hoveredCatId = null;
      }
    });
  }

  private handleCanvasTap(clientX: number, clientY: number): void {
    const ndc = this.getNDC(clientX, clientY);
    this.raycaster.setFromCamera(ndc, this.camera);

    const hits = this.raycaster.intersectObjects(this.getInteractiveTargets(), false);
    if (hits.length > 0) {
      const hit = hits[0];
      const data = hit.object.userData as {
        kind?: string;
        id?: string;
        uid?: number;
        wx?: number;
        wy?: number;
      };

      if (data.kind === 'specialGuest' && this.engine.specialGuest) {
        this.engine.handleWorldClick(this.engine.specialGuest.x, this.engine.specialGuest.y - 20);
        return;
      }
      if (data.kind === 'collectible' && data.uid !== undefined) {
        const col = this.engine.collectibles.find((c) => c.id === data.uid);
        if (col) {
          this.engine.handleWorldClick(col.x, col.y);
          return;
        }
      }
      if (data.kind === 'cat' && data.id) {
        this.engine.audio.unlock();
        this.engine.petCatById(data.id);
        return;
      }
      if (data.kind === 'visitor' && data.uid !== undefined) {
        const v = this.engine.visitors.find((x) => x.uid === data.uid);
        if (v) {
          this.engine.handleWorldClick(v.x, v.y - 24);
          return;
        }
      }
      if (data.kind === 'plot' && data.wx !== undefined && data.wy !== undefined) {
        this.engine.handleWorldClick(data.wx, data.wy);
        return;
      }
      if (data.kind === 'counter') {
        const sim = world3DToSim(hit.point.x, hit.point.z);
        const clampedX = Math.max(
          COUNTER_ZONE.x + 15,
          Math.min(COUNTER_ZONE.x + COUNTER_ZONE.w - 15, sim.wx),
        );
        const clampedY = COUNTER_ZONE.y + COUNTER_ZONE.h * 0.5;
        this.engine.handleWorldClick(clampedX, clampedY);
        return;
      }
    }

    // Fallback ground-plane click
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const pt = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(groundPlane, pt)) {
      const sim = world3DToSim(pt.x, pt.z);
      this.engine.handleWorldClick(sim.wx, sim.wy);
    }
  }

  public capturePolaroidDataUrl(): string {
    // Render one fresh frame right before capture
    this.renderer.render(this.scene, this.camera);

    const out = document.createElement('canvas');
    const padX = 44;
    const padTop = 44;
    const padBottom = 112;
    const photoW = 960;
    const photoH = 624;
    out.width = photoW + padX * 2;
    out.height = photoH + padTop + padBottom;

    const octx = out.getContext('2d');
    if (!octx) return this.webglCanvas.toDataURL('image/png');

    octx.fillStyle = '#fcf8ef';
    octx.fillRect(0, 0, out.width, out.height);
    octx.strokeStyle = '#e5dac7';
    octx.lineWidth = 4;
    octx.strokeRect(padX - 2, padTop - 2, photoW + 4, photoH + 4);

    const srcAspect = this.webglCanvas.width / Math.max(1, this.webglCanvas.height);
    const dstAspect = photoW / photoH;
    let sx = 0;
    let sy = 0;
    let sw = this.webglCanvas.width;
    let sh = this.webglCanvas.height;
    if (srcAspect > dstAspect) {
      sw = this.webglCanvas.height * dstAspect;
      sx = (this.webglCanvas.width - sw) * 0.5;
    } else {
      sh = this.webglCanvas.width / dstAspect;
      sy = (this.webglCanvas.height - sh) * 0.5;
    }

    // Composite 3D WebGL frame + 2D crisp overlay badges!
    octx.drawImage(this.webglCanvas, sx, sy, sw, sh, padX, padTop, photoW, photoH);
    octx.drawImage(this.overlayCanvas, sx, sy, sw, sh, padX, padTop, photoW, photoH);

    const wMeta = WEATHER_META[this.engine.getWeather()];
    const today = new Date().toLocaleDateString('zh-CN');
    octx.fillStyle = '#5a3d28';
    octx.font = '700 26px "Noto Serif SC", Georgia, serif';
    octx.textAlign = 'left';
    octx.fillText(
      `森间猫咖 3D · 第 ${this.engine.state.dayCount} 天 ${wMeta.icon} ${wMeta.name}`,
      padX + 6,
      padTop + photoH + 54,
    );

    octx.fillStyle = '#9a806b';
    octx.font = '500 18px "Noto Sans SC", sans-serif';
    octx.fillText(
      `已招待 ${this.engine.state.stats.totalServed} 位访客 · ${this.engine.cats.length} 只猫咪营业中`,
      padX + 6,
      padTop + photoH + 86,
    );

    octx.textAlign = 'right';
    octx.fillText(`KOMOREBI CAFÉ 3D · ${today}`, padX + photoW - 6, padTop + photoH + 68);

    return out.toDataURL('image/png');
  }

  public render(dt: number): void {
    const safeDt = Math.min(dt, 0.1);
    this.elapsed += safeDt;
    this.resize();

    if (this.isLerpingCamera) {
      this.camera.position.lerp(this.lerpTargetPos, Math.min(1, safeDt * 5.2));
      this.controls.target.lerp(this.lerpTargetLook, Math.min(1, safeDt * 5.2));
      if (this.camera.position.distanceTo(this.lerpTargetPos) < 0.08) {
        this.isLerpingCamera = false;
      }
    }
    this.controls.update();

    this.syncAtmosphere(safeDt);
    this.syncUpgradesAndPlots(safeDt);
    this.syncCats();
    this.syncVisitors();
    this.syncSpecialGuest();
    this.syncCollectibles();
    this.updateWeatherParticles(safeDt);

    this.renderer.render(this.scene, this.camera);
    this.renderOverlay2D();
  }

  private syncAtmosphere(dt: number): void {
    const phase = this.engine.getTimePhase();
    const target = PHASE_LIGHTING[phase];
    const weather = this.engine.getWeather();
    const lerpSpeed = Math.min(1, dt * 2.4);

    this.curBgColor.lerp(new THREE.Color(target.bg), lerpSpeed);
    this.curFogColor.lerp(new THREE.Color(target.fog), lerpSpeed);
    this.curGroundColor.lerp(new THREE.Color(target.groundTint), lerpSpeed);

    if (weather === 'rainy') {
      this.curBgColor.lerp(new THREE.Color(0x6d8294), lerpSpeed * 0.45);
    } else if (weather === 'snowy') {
      this.curGroundColor.lerp(new THREE.Color(0xc2d5c4), lerpSpeed * 0.35);
    }

    (this.scene.background as THREE.Color).copy(this.curBgColor);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(this.curFogColor);
    }
    this.groundMat.color.copy(this.curGroundColor);

    this.sunLight.color.lerp(new THREE.Color(target.sunColor), lerpSpeed);
    this.sunLight.intensity += (target.sunIntensity - this.sunLight.intensity) * lerpSpeed;
    this.sunLight.position.lerp(new THREE.Vector3(...target.sunPos), lerpSpeed);

    this.sunOrb.position.copy(this.sunLight.position).multiplyScalar(2.1);
    (this.sunOrb.material as THREE.MeshBasicMaterial).color.setHex(
      phase === 'night' ? 0xfff3c4 : phase === 'sunset' ? 0xffb86b : 0xfff8d6,
    );

    this.hemiLight.color.lerp(new THREE.Color(target.hemiSky), lerpSpeed);
    this.hemiLight.groundColor.lerp(new THREE.Color(target.hemiGround), lerpSpeed);
    this.hemiLight.intensity += (target.hemiIntensity - this.hemiLight.intensity) * lerpSpeed;

    this.starMat.opacity += (target.starOpacity - this.starMat.opacity) * lerpSpeed;

    // Warm lights intensify smoothly at sunset & night
    this.cafeRig.porchLight.intensity = target.warmLights;
    this.cafeRig.windowMat.emissiveIntensity = target.windowGlow;
    for (const pl of this.decorRig.lanternLights) {
      pl.intensity = target.warmLights * 0.95;
    }
    for (const bm of this.decorRig.lanternBulbMats) {
      bm.emissiveIntensity = 0.45 + target.warmLights * 0.45;
    }
    this.decorRig.fountainLight.intensity = 0.7 + target.warmLights * 0.6;

    // Drift 3D clouds gently
    this.cloudsGroup.children.forEach((c, idx) => {
      c.position.x += dt * (0.45 + (idx % 3) * 0.14);
      if (c.position.x > 26) c.position.x = -26;
    });
  }

  private syncUpgradesAndPlots(dt: number): void {
    // Café counter equipment visibility
    const hasEsp = this.engine.hasUpgrade('craft_espresso');
    this.cafeRig.pourOverGroup.visible = !hasEsp;
    this.cafeRig.espressoGroup.visible = hasEsp;
    this.cafeRig.matchaGroup.visible = this.engine.hasUpgrade('craft_matcha');
    this.cafeRig.bakeryGroup.visible = this.engine.hasUpgrade('craft_bakery');
    this.cafeRig.starlightGroup.visible = this.engine.hasUpgrade('craft_starlight');
    this.cafeRig.vinylGroup.visible = this.engine.hasUpgrade('decor_vinyl');
    if (this.cafeRig.vinylGroup.visible) {
      this.cafeRig.vinylDisc.rotation.y += dt * 3.2;
    }

    // Counter elastic bounce on click
    const cb = Math.sin(this.engine.counterBounce * Math.PI);
    this.cafeRig.counterGroup.scale.set(1 + cb * 0.04, 1 + cb * 0.11, 1 + cb * 0.04);

    // Snow cap on roof in snowy weather
    this.cafeRig.snowRoofMesh.visible = this.engine.getWeather() === 'snowy';

    // Courtyard landmarks
    const hasSakura = this.engine.hasUpgrade('decor_sakura');
    this.decorRig.sakuraGroup.visible = hasSakura;
    this.decorRig.saplingGroup.visible = !hasSakura;
    if (hasSakura) {
      this.decorRig.sakuraGroup.rotation.z = Math.sin(this.elapsed * 1.2) * 0.025;
    }

    const hasFountain = this.engine.hasUpgrade('decor_fountain');
    this.decorRig.fountainGroup.visible = hasFountain;
    this.decorRig.stonePlaceholderGroup.visible = !hasFountain;
    if (hasFountain) {
      this.decorRig.fountainStar.rotation.y += dt * 1.8;
      this.decorRig.fountainStar.position.y = 2.55 + Math.sin(this.elapsed * 3) * 0.12;
    }

    this.decorRig.lanternGroup.visible = this.engine.hasUpgrade('decor_lanterns');

    // Garden glass greenhouse & 4 plots
    this.gardenRig.greenhouseGroup.visible = this.engine.hasUpgrade('garden_greenhouse');
    for (let i = 0; i < this.gardenRig.plots.length; i++) {
      const rig = this.gardenRig.plots[i];
      const state = this.engine.state.plots[i];
      rig.unlockedGroup.visible = state.unlocked;
      rig.lockedGroup.visible = !state.unlocked;

      if (state.unlocked) {
        const wet = state.waterBoost > 0 || this.engine.getWeather() === 'rainy';
        rig.soilMat.color.setHex(wet ? 0x453023 : 0x634431);
        const s = 0.32 + state.progress * 0.72;
        const sq = Math.sin((state.squash ?? 0) * Math.PI);
        rig.plantsGroup.scale.set(s * (1 + sq * 0.25), s * (1 - sq * 0.18), s * (1 + sq * 0.25));
        rig.fruitsGroup.visible = state.progress > 0.55;
        rig.ripeStar.visible = state.progress >= 1;
        if (rig.ripeStar.visible) {
          rig.ripeStar.rotation.y += dt * 2.4;
          rig.ripeStar.position.y = 1.9 + Math.sin(this.elapsed * 4.2 + i) * 0.16;
        }
      }
    }
  }

  private syncCats(): void {
    const activeIds = new Set<string>();
    for (const cat of this.engine.cats) {
      activeIds.add(cat.id);
      let rig = this.catRigs.get(cat.id);
      if (!rig) {
        rig = buildCatMesh(cat.id);
        this.catRigs.set(cat.id, rig);
        this.scene.add(rig.group);
      }

      // Keep cats clearly in front of the solid 3D counter front edge (wy >= 445 when in cabin X span)
      const safeWy = cat.x > 460 && cat.x < 920 && cat.y < 445 ? 448 : cat.y;
      const pos = simTo3D(cat.x, safeWy, 0.2);
      const walkBob =
        cat.state === 'walk'
          ? Math.abs(Math.sin(cat.walkPhase)) * 0.22
          : Math.sin(this.elapsed * 2.5 + cat.x) * 0.04;
      rig.group.position.set(pos.x, pos.y + cat.bounceY * 0.06 + walkBob, pos.z);

      // Face movement direction cleanly in 3D!
      const targetAngle = cat.facing >= 0 ? 0 : Math.PI;
      rig.bodyPivot.rotation.y += (targetAngle - rig.bodyPivot.rotation.y) * 0.15;

      // Squash & stretch
      const sq = Math.sin(cat.squash * Math.PI);
      rig.bodyPivot.scale.set(1 + sq * 0.24, 1 - sq * 0.18, 1 + sq * 0.24);

      // Wagging 3D tail
      rig.tailPivot.rotation.y = Math.sin(this.elapsed * (cat.state === 'happy' ? 13 : 4)) * 0.48;

      // Sync equipped 3D head accessory!
      const acc = this.engine.state.catAccessories[cat.id] ?? 'none';
      if (rig.currentAcc !== acc) {
        rig.accessoryMount.clear();
        if (acc !== 'none') {
          rig.accessoryMount.add(buildAccessoryMesh(acc));
        }
        rig.currentAcc = acc;
      }
    }

    for (const [id, rig] of this.catRigs) {
      if (!activeIds.has(id)) {
        this.scene.remove(rig.group);
        this.catRigs.delete(id);
      }
    }
  }

  private syncVisitors(): void {
    const activeUids = new Set<number>();
    for (const v of this.engine.visitors) {
      activeUids.add(v.uid);
      let rig = this.visitorRigs.get(v.uid);
      if (!rig) {
        rig = buildVisitorMesh(v.uid, v.species);
        this.visitorRigs.set(v.uid, rig);
        this.scene.add(rig.group);
      }

      const pos = simTo3D(v.x, v.y, 0.18);
      const walkBob =
        v.state === 'entering' || v.state === 'leaving'
          ? Math.abs(Math.sin(v.walkPhase)) * 0.24
          : Math.sin(this.elapsed * 2 + v.uid) * 0.03;
      rig.group.position.set(pos.x, pos.y + walkBob, pos.z);

      const sq = Math.sin(v.squash * Math.PI);
      rig.bodyPivot.scale.set(1 + sq * 0.22, 1 - sq * 0.16, 1 + sq * 0.22);
      rig.cupMesh.visible = v.state === 'drinking';
    }

    for (const [uid, rig] of this.visitorRigs) {
      if (!activeUids.has(uid)) {
        this.scene.remove(rig.group);
        this.visitorRigs.delete(uid);
      }
    }
  }

  private syncSpecialGuest(): void {
    const g = this.engine.specialGuest;
    if (!g) {
      if (this.specialGuestRig) {
        this.scene.remove(this.specialGuestRig.group);
        this.specialGuestRig = null;
      }
      return;
    }

    if (!this.specialGuestRig || this.specialGuestRig.uid !== g.uid) {
      if (this.specialGuestRig) this.scene.remove(this.specialGuestRig.group);
      this.specialGuestRig = buildSpecialGuestMesh(g.uid, g.id);
      this.scene.add(this.specialGuestRig.group);
    }

    const pos = simTo3D(g.x, g.y, 0.15);
    const bob =
      g.state !== 'waiting'
        ? Math.abs(Math.sin(g.walkPhase)) * 0.28
        : Math.sin(this.elapsed * 3) * 0.08;
    this.specialGuestRig.group.position.set(pos.x, pos.y + g.bounceY * 0.06 + bob, pos.z);
    const pulse = 1 + Math.sin(this.elapsed * 4.5) * 0.12;
    this.specialGuestRig.auraRing.scale.set(pulse, pulse, 1);
  }

  private syncCollectibles(): void {
    const activeIds = new Set<number>();
    for (const col of this.engine.collectibles) {
      activeIds.add(col.id);
      let entry = this.collectibleMeshes.get(col.id);
      if (!entry) {
        const color =
          col.kind === 'firefly' ? 0xffe580 : col.kind === 'snowflake' ? 0xd9f2ff : 0xffbdd4;
        const mesh = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.38, 1),
          new THREE.MeshStandardMaterial({
            color,
            emissive: color,
            emissiveIntensity: 0.9,
            roughness: 0.2,
          }),
        );
        mesh.userData = { kind: 'collectible', uid: col.id };
        this.scene.add(mesh);
        entry = { id: col.id, mesh };
        this.collectibleMeshes.set(col.id, entry);
      }

      const pos = simTo3D(col.x, col.y, 2.3 + Math.sin(col.phase) * 0.45);
      entry.mesh.position.copy(pos);
      entry.mesh.rotation.y = this.elapsed * 2.5 + col.phase;
      const pulse = 0.85 + Math.sin(this.elapsed * 6 + col.phase) * 0.22;
      entry.mesh.scale.setScalar(pulse);
    }

    for (const [id, entry] of this.collectibleMeshes) {
      if (!activeIds.has(id)) {
        this.scene.remove(entry.mesh);
        this.collectibleMeshes.delete(id);
      }
    }
  }

  private updateWeatherParticles(dt: number): void {
    const weather = this.engine.getWeather();
    const hasSakura = this.engine.hasUpgrade('decor_sakura');

    this.rainLines.visible = weather === 'rainy';
    if (this.rainLines.visible) {
      const pos = this.rainPositions;
      const count = pos.length / 6;
      for (let i = 0; i < count; i++) {
        let y = pos[i * 6 + 1] - dt * 19;
        let x = pos[i * 6] - dt * 2.8;
        if (y < 0) {
          y = 18 + Math.random() * 4;
          x = (Math.random() - 0.5) * 38;
        }
        pos[i * 6] = x;
        pos[i * 6 + 1] = y;
        pos[i * 6 + 3] = x - 0.14;
        pos[i * 6 + 4] = y - 0.75;
      }
      this.rainLines.geometry.attributes.position.needsUpdate = true;
    }

    this.snowPoints.visible = weather === 'snowy';
    if (this.snowPoints.visible) {
      const pos = this.snowPositions;
      const count = pos.length / 3;
      for (let i = 0; i < count; i++) {
        pos[i * 3] += Math.sin(this.elapsed * 1.4 + i) * dt * 0.7;
        pos[i * 3 + 1] -= dt * (1.8 + (i % 4) * 0.35);
        if (pos[i * 3 + 1] < 0) {
          pos[i * 3 + 1] = 16 + Math.random() * 3;
          pos[i * 3] = (Math.random() - 0.5) * 36;
        }
      }
      this.snowPoints.geometry.attributes.position.needsUpdate = true;
    }

    this.petalPoints.visible = weather === 'blossom' || hasSakura;
    if (this.petalPoints.visible) {
      const pos = this.petalPositions;
      const count = pos.length / 3;
      const speedMult = weather === 'blossom' ? 1.25 : 0.75;
      for (let i = 0; i < count; i++) {
        pos[i * 3] -= dt * (1.3 + (i % 3) * 0.4) * speedMult;
        pos[i * 3 + 1] -= dt * (1.1 + (i % 4) * 0.25) * speedMult;
        pos[i * 3 + 2] += Math.sin(this.elapsed * 2 + i) * dt * 0.5;
        if (pos[i * 3 + 1] < 0 || pos[i * 3] < -18) {
          pos[i * 3 + 1] = 11 + Math.random() * 4;
          pos[i * 3] = (Math.random() - 0.2) * 26;
        }
      }
      this.petalPoints.geometry.attributes.position.needsUpdate = true;
    }
  }

  private projectToScreen(vec3: THREE.Vector3): { x: number; y: number; visible: boolean } {
    const projected = vec3.clone().project(this.camera);
    const w = this.overlayCanvas.width;
    const h = this.overlayCanvas.height;
    return {
      x: (projected.x * 0.5 + 0.5) * w,
      y: (-projected.y * 0.5 + 0.5) * h,
      visible: projected.z >= -1 && projected.z <= 1,
    };
  }

  private renderOverlay2D(): void {
    const ctx = this.overlayCtx;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.overlayCanvas.width, this.overlayCanvas.height);

    // 1. Ripe garden plot badges & progress bars
    for (let i = 0; i < this.engine.state.plots.length; i++) {
      const p = this.engine.state.plots[i];
      if (!p.unlocked) continue;
      const pos = PLOT_POSITIONS[i];
      const anchor = simTo3D(pos.x, pos.y, p.progress >= 1 ? 2.45 : 1.3);
      const pt = this.projectToScreen(anchor);
      if (!pt.visible) continue;

      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.scale(dpr, dpr);
      if (p.progress >= 1) {
        const bob = Math.sin(this.elapsed * 4.5 + i) * 3;
        ctx.fillStyle = 'rgba(255, 250, 232, 0.95)';
        this.roundRect(ctx, -35, -12 + bob, 70, 22, 11);
        ctx.fill();
        ctx.strokeStyle = '#e5a93c';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.fillStyle = '#9c5a18';
        ctx.font = '700 11px "Noto Sans SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('可采摘 ✨', 0, 3 + bob);
      } else {
        ctx.fillStyle = 'rgba(30, 22, 16, 0.45)';
        this.roundRect(ctx, -28, -3, 56, 6, 3);
        ctx.fill();
        ctx.fillStyle = p.waterBoost > 0 || this.engine.getWeather() === 'rainy' ? '#74c6e3' : '#96d178';
        this.roundRect(ctx, -28, -3, 56 * p.progress, 6, 3);
        ctx.fill();
      }
      ctx.restore();
    }

    // 2. Waiting visitor drink order bubbles with progress ring
    for (const v of this.engine.visitors) {
      if (v.state !== 'waiting') continue;
      const pt = this.projectToScreen(simTo3D(v.x, v.y, 2.55));
      if (!pt.visible) continue;
      const recipe = getRecipeById(v.orderRecipeId);
      const pulse = Math.sin(this.elapsed * 5) * 2.5;

      ctx.save();
      ctx.translate(pt.x, pt.y + pulse * dpr);
      ctx.scale(dpr, dpr);
      ctx.fillStyle = 'rgba(255, 252, 244, 0.96)';
      ctx.beginPath();
      ctx.arc(0, 0, 19, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ece2d0';
      ctx.lineWidth = 3.2;
      ctx.stroke();
      ctx.strokeStyle = '#d9843b';
      ctx.beginPath();
      ctx.arc(0, 0, 18, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * v.waitProgress);
      ctx.stroke();
      ctx.font = '17px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(recipe?.icon ?? '☕', 0, 1);
      ctx.restore();
    }

    // 3. Cat speech bubbles, hover pills & sleeping Zzz
    for (const cat of this.engine.cats) {
      const safeWy = cat.x > 460 && cat.x < 920 && cat.y < 445 ? 448 : cat.y;
      const pt = this.projectToScreen(simTo3D(cat.x, safeWy, 2.25 + cat.bounceY * 0.05));
      if (!pt.visible) continue;

      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.scale(dpr, dpr);

      if (cat.speechText) {
        ctx.font = '600 12px "Noto Sans SC", sans-serif';
        const w = Math.max(76, ctx.measureText(cat.speechText).width + 22);
        ctx.fillStyle = 'rgba(255, 252, 245, 0.96)';
        this.roundRect(ctx, -w / 2, -14, w, 25, 12.5);
        ctx.fill();
        ctx.strokeStyle = '#e6c6a3';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = '#6c4428';
        ctx.textAlign = 'center';
        ctx.fillText(cat.speechText, 0, 3);
      } else if (this.hoveredCatId === cat.id) {
        const label = `摸摸${this.engine.getCatDisplayName(cat.id)} 💖`;
        ctx.font = '700 11px "Noto Sans SC", sans-serif';
        const w = Math.max(74, ctx.measureText(label).width + 20);
        ctx.fillStyle = 'rgba(255, 250, 240, 0.95)';
        this.roundRect(ctx, -w / 2, -12, w, 22, 11);
        ctx.fill();
        ctx.fillStyle = '#734a2d';
        ctx.textAlign = 'center';
        ctx.fillText(label, 0, 3);
      } else if (cat.state === 'sleep') {
        const zOff = (this.elapsed * 12) % 14;
        ctx.fillStyle = 'rgba(255, 252, 242, 0.9)';
        ctx.font = '700 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('z', 14, -zOff);
      }
      ctx.restore();
    }

    // 4. VIP Special Guest callout badge
    if (this.engine.specialGuest && this.engine.specialGuest.state === 'waiting') {
      const g = this.engine.specialGuest;
      const def = SPECIAL_GUESTS[g.id];
      const pt = this.projectToScreen(simTo3D(g.x, g.y, 3.1));
      if (pt.visible) {
        const pulse = Math.sin(this.elapsed * 5.5) * 3;
        ctx.save();
        ctx.translate(pt.x, pt.y + pulse * dpr);
        ctx.scale(dpr, dpr);
        ctx.fillStyle = '#fff9e6';
        this.roundRect(ctx, -52, -13, 104, 26, 13);
        ctx.fill();
        ctx.strokeStyle = '#e5a432';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#8b4e16';
        ctx.font = '700 12px "Noto Sans SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`点我接待 ${def.icon}`, 0, 4);
        ctx.restore();
      }
    }

    // 5. Floating feedback popups (+12 🪙, +2 💖)
    for (const f of this.engine.floatingTexts) {
      const riseUnits = (1 - Math.max(0, f.alpha)) * 2.4;
      const pt = this.projectToScreen(simTo3D(f.x, f.y, 1.8 + riseUnits));
      if (!pt.visible) continue;

      ctx.save();
      ctx.globalAlpha = Math.max(0, f.alpha);
      ctx.translate(pt.x, pt.y);
      ctx.scale(dpr, dpr);
      ctx.font = `700 ${Math.round(15 * f.scale)}px "Noto Sans SC", sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(255, 252, 245, 0.94)';
      ctx.strokeText(f.text, 0, 0);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, 0, 0);
      ctx.restore();
    }

    // 6. Polaroid shutter flash
    if (this.engine.photoFlash > 0) {
      ctx.fillStyle = `rgba(255, 252, 245, ${this.engine.photoFlash * 0.78})`;
      ctx.fillRect(0, 0, this.overlayCanvas.width, this.overlayCanvas.height);
    }
  }

  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
  ): void {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }
}
