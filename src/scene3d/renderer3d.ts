import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { SPECIAL_GUESTS, WEATHER_META } from '../data/extras.ts';
import { getRecipeById } from '../data/recipes.ts';
import { FORAGE_DEFS } from '../data/valleyGameplay.ts';
import {
  COUNTER_ZONE,
  GameEngine,
  PLOT_POSITIONS,
  type ValleyLandmarkId,
} from '../engine/game.ts';
import { isFirearmId } from '../data/equipment.ts';
import { getKnifeModelDef } from '../data/knives.ts';
import {
  getActionEmoteDef,
  getSkillDef,
  type ActionEmoteId,
  type SkillId,
} from '../data/skills.ts';
import type { FirearmId, HotbarItemId, TimePhase, WaterZone } from '../types.ts';
import type { FishingVisualState } from '../ui/fishingGame.ts';
import { getGroundHeight, MAX_ISLAND_RADIUS, OUTER_ISLAND, resolveWorldCollision } from './collision.ts';
import { simTo3D, world3DToSim } from './coords.ts';
import { createEnemySystem, type EnemySystem } from './enemySystem.ts';
import { ValleyForagingSystem } from './foragingSystem.ts';
import { FpvViewmodelRig } from './fpvWeapons.ts';
import { SkillVfxSystem } from './skillVfx.ts';
import { RemotePlayers3DSystem } from './remotePlayers.ts';
import { createVehicleSystem, type VehicleKind, type VehicleSystem } from './vehicleSystem.ts';
import type { LocalPlayerSnapshot, RemotePlayerState } from '../multiplayer/multiplayerManager.ts';
import {
  buildAccessoryMesh,
  buildCafeCabin,
  buildCatMesh,
  buildCourtyardDecor,
  buildEnvironmentAndPatio,
  buildGardenArea,
  buildPlayerAvatar,
  buildSpecialGuestMesh,
  buildVisitorMesh,
  type CafeCabinRig,
  type CatMeshRig,
  type CourtyardDecorRig,
  type GardenRig,
  type PlayerAvatarRig,
  type SpecialGuestMeshRig,
  type VisitorMeshRig,
} from './models.ts';
import { buildOceanCoast, type OceanCoastRig } from './oceanCoast.ts';
import { ShootingRangeSystem } from './shootingRange.ts';
import {
  buildValleyLivingProps,
  VALLEY_LANDMARKS,
  type ValleyLivingPropsRig,
} from './valleyLivingProps.ts';
import { ValleyWildlifeSystem } from './wildlifeSystem.ts';
import { buildWorldExpansion, type WorldExpansionRig } from './worldExpansion.ts';

export type CameraPreset = 'follow' | 'overview' | 'ocean' | 'pond' | 'cafe' | 'garden';

export interface NearbyPrompt {
  label: string;
  action: () => void;
}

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
    sunIntensity: 1.8,
    hemiSky: 0xd9f0ff,
    hemiGround: 0x89a86b,
    hemiIntensity: 0.98,
    groundTint: 0xffffff,
    sunPos: [-22, 24, 18],
    warmLights: 0.3,
    windowGlow: 0.25,
    starOpacity: 0,
  },
  afternoon: {
    bg: 0xaad6ec,
    fog: 0xe6eed6,
    sunColor: 0xfff6dc,
    sunIntensity: 1.98,
    hemiSky: 0xd4ecff,
    hemiGround: 0x84a866,
    hemiIntensity: 1.02,
    groundTint: 0xffffff,
    sunPos: [-12, 30, 20],
    warmLights: 0.2,
    windowGlow: 0.2,
    starOpacity: 0,
  },
  sunset: {
    bg: 0xe09675,
    fog: 0xdca082,
    sunColor: 0xffa65c,
    sunIntensity: 1.6,
    hemiSky: 0xffbf96,
    hemiGround: 0x676b50,
    hemiIntensity: 0.78,
    groundTint: 0xd9be9c,
    sunPos: [-28, 12, 14],
    warmLights: 2.0,
    windowGlow: 0.9,
    starOpacity: 0.35,
  },
  night: {
    bg: 0x223554,
    fog: 0x2b4161,
    sunColor: 0xb8d4ff,
    sunIntensity: 1.02,
    hemiSky: 0x5c80b2,
    hemiGround: 0x355046,
    hemiIntensity: 0.85,
    groundTint: 0x739686,
    sunPos: [20, 24, -12],
    warmLights: 3.1,
    windowGlow: 1.45,
    starOpacity: 0.95,
  },
};

const CAMERA_PRESETS: Record<
  CameraPreset,
  { pos: [number, number, number]; target: [number, number, number]; label: string }
> = {
  follow: { pos: [-1.2, 13.8, 19.6], target: [-0.6, 1.1, 0.4], label: '跟随小人' },
  overview: { pos: [-2.0, 29.0, 44.0], target: [1.5, 1.0, 1.0], label: '山谷全景' },
  ocean: { pos: [14.5, 17.5, 66.5], target: [-4.5, 3.6, 35.5], label: '碧蓝海湾' },
  pond: { pos: [31.5, 11.2, 15.5], target: [18.5, 1.2, 1.0], label: '小桥荷塘' },
  cafe: { pos: [2.8, 7.6, 13.6], target: [2.0, 1.9, -2.6], label: '吧台近景' },
  garden: { pos: [-13.5, 11.5, 14.5], target: [-11.5, 1.0, -0.4], label: '花圃水井' },
};

interface CollectibleMeshEntry {
  id: number;
  mesh: THREE.Mesh;
}

interface BurstParticle3D {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

function lerpAngle(current: number, target: number, t: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * t;
}

export class Scene3DRenderer {
  private webglCanvas: HTMLCanvasElement;
  private overlayCanvas: HTMLCanvasElement;
  private overlayCtx: CanvasRenderingContext2D;
  private engine: GameEngine;
  private onPromptChange?: (prompt: NearbyPrompt | null) => void;
  private onFpvChange?: (isFpv: boolean) => void;
  private onStartFishing?: (zone: WaterZone) => void;
  private onHotbarChange?: (item: HotbarItemId) => void;
  private onScopeChange?: (scoped: boolean) => void;
  private onHitMarker?: (bullseye: boolean, coins: number, distMeters: number) => void;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;

  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private sunOrb: THREE.Mesh;
  private skyDomeMat: THREE.ShaderMaterial;
  private ambientMotes: THREE.Points;
  private starField: THREE.Points;
  private starMat: THREE.PointsMaterial;

  private envGroup: THREE.Group;
  private groundMat: THREE.MeshStandardMaterial;
  private cloudsGroup: THREE.Group;
  private cafeRig: CafeCabinRig;
  private gardenRig: GardenRig;
  private decorRig: CourtyardDecorRig;
  private worldExpansion: WorldExpansionRig;
  private oceanCoast: OceanCoastRig;
  private livingProps: ValleyLivingPropsRig;
  private foraging: ValleyForagingSystem;
  private wildlife: ValleyWildlifeSystem;
  private vehicles: VehicleSystem;
  private enemies: EnemySystem;
  private skillVfx: SkillVfxSystem;
  private remotePlayers3D: RemotePlayers3DSystem;
  private shootingRange: ShootingRangeSystem;
  private fpvWeapons: FpvViewmodelRig;
  private activeVehicle: VehicleKind = 'none';
  private playerHp = 100;
  private playerRegenDelay = 0;
  private playerHurtFlash = 0;
  private pirateChestCooldown = 0;
  private skillCooldowns: Record<SkillId, number> = {
    dash: 0,
    whirlwind: 0,
    heal_nova: 0,
    thunder_storm: 0,
    meteor: 0,
    blade_domain: 0,
    frost_nova: 0,
    void_singularity: 0,
  };
  private battleFuryTimer = 0;
  private playerEmoteDuration = 1.5;
  private fishingBobber: THREE.Group;
  private fishingVisual: FishingVisualState = { active: false, biting: false, zone: 'freshwater' };
  private minimapCanvas: HTMLCanvasElement | null = null;
  private minimapCtx: CanvasRenderingContext2D | null = null;

  // v11.0 Hotbar, Firearms, Magazines, Reloading & Damage Popups
  private activeHotbarItem: HotbarItemId = 'hand';
  private isScoped = false;
  private fireCooldown = 0;
  private isTriggerHeld = false;
  private currentAimRangeMeters = 0;
  private ammoInMag: Record<FirearmId, number> = {
    sniper: 5,
    rifle: 30,
    pistol: 12,
    shotgun: 6,
    smg: 36,
  };
  private reloadingWeapon: FirearmId | null = null;
  private reloadTimer = 0;
  private reloadDuration = 1.5;
  private damagePopups3D: Array<{
    pos: THREE.Vector3;
    text: string;
    color: string;
    crit: boolean;
    life: number;
    maxLife: number;
  }> = [];

  // Playable 3D Barista Avatar
  private playerRig: PlayerAvatarRig;
  private playerPos = new THREE.Vector3(-0.8, 0.18, 0.6);
  private playerVelX = 0;
  private playerVelZ = 0;
  private playerYaw = 0;
  private playerBank = 0;
  private playerWalkPhase = 0;
  private playerHop = 0;
  private playerJumpY = 0;
  private playerVelY = 0;
  private isPlayerGrounded = true;
  private coyoteTimer = 0;
  private playerEmote: ActionEmoteId | null = null;
  private playerEmoteTimer = 0;
  private lastStepIndex = 0;
  private shootCombo = 0;
  private shootComboTimer = 0;
  private hasPlayerMoved = false;
  private walkDestination: THREE.Vector3 | null = null;
  private keysPressed = new Set<string>();
  private sprintToggled = false;
  private joyInputX = 0;
  private joyInputY = 0;
  private currentNearbyPrompt: NearbyPrompt | null = null;
  private lastPromptLabel = '';

  // First-Person View (FPV) state & v10.1 pointer-lock / mouse-follow smooth sensitivity
  private isFirstPerson = false;
  private isPointerLocked = false;
  private fpvYaw = Math.PI - 0.12;
  private fpvPitch = -0.05;
  private fpvYawTarget = Math.PI - 0.12;
  private fpvPitchTarget = -0.05;
  private lookSensitivity = 1.0;
  private invertLookY = false;
  private isDraggingFpv = false;
  private dragMovedDist = 0;
  private lastDragPos = { x: 0, y: 0 };
  private lastHoverPos: { x: number; y: number } | null = null;
  private savedThirdPersonPos = new THREE.Vector3();
  private savedThirdPersonTarget = new THREE.Vector3();
  private isGazingInteractive = false;

  private catRigs = new Map<string, CatMeshRig>();
  private catVisualPos = new Map<string, { x: number; z: number }>();
  private catHeading = new Map<string, number>();
  private visitorRigs = new Map<number, VisitorMeshRig>();
  private visitorPrevPos = new Map<number, { x: number; z: number }>();
  private specialGuestRig: SpecialGuestMeshRig | null = null;
  private collectibleMeshes = new Map<number, CollectibleMeshEntry>();
  private burstParticles3D: BurstParticle3D[] = [];
  private sharedBurstGeo = new THREE.SphereGeometry(0.14, 7, 7);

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

  private currentPreset: CameraPreset = 'follow';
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
    onPromptChange?: (prompt: NearbyPrompt | null) => void,
    onFpvChange?: (isFpv: boolean) => void,
    onStartFishing?: (zone: WaterZone) => void,
    onHotbarChange?: (item: HotbarItemId) => void,
    onScopeChange?: (scoped: boolean) => void,
    onHitMarker?: (bullseye: boolean, coins: number, distMeters: number) => void,
  ) {
    this.webglCanvas = webglCanvas;
    this.overlayCanvas = overlayCanvas;
    const octx = overlayCanvas.getContext('2d');
    if (!octx) throw new Error('Could not initialize 2D overlay context');
    this.overlayCtx = octx;
    this.engine = engine;
    this.onPromptChange = onPromptChange;
    this.onFpvChange = onFpvChange;
    this.onStartFishing = onStartFishing;
    this.onHotbarChange = onHotbarChange;
    this.onScopeChange = onScopeChange;
    this.onHitMarker = onHitMarker;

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
    this.renderer.toneMappingExposure = 1.1;

    this.scene = new THREE.Scene();
    this.scene.background = this.curBgColor.clone();
    this.scene.fog = new THREE.FogExp2(this.curFogColor.getHex(), 0.0034);
    // v22.0 Studio PMREM reflection map so 3-zone metallic PBR knife/gun skins & glass canisters gleam crisply!
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.88;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(42, 1.5, 0.12, 540);
    const p = CAMERA_PRESETS.follow;
    this.camera.position.set(...p.pos);
    // Attach camera to scene so First-Person 3D Weapons & Fishing Rod viewmodels render cleanly!
    this.scene.add(this.camera);

    this.fpvWeapons = new FpvViewmodelRig();
    this.camera.add(this.fpvWeapons.root);

    this.lookSensitivity = engine.state.settings.lookSensitivity ?? 1.0;
    this.invertLookY = Boolean(engine.state.settings.invertLookY);

    this.controls = new OrbitControls(this.camera, webglCanvas);
    this.controls.target.set(this.playerPos.x, 1.1, this.playerPos.z);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.095;
    this.controls.rotateSpeed = 0.54 * this.lookSensitivity;
    this.controls.zoomSpeed = 0.76;
    this.controls.enablePan = false;
    this.controls.minDistance = 8.0;
    this.controls.maxDistance = 64;
    this.controls.minPolarAngle = 0.26;
    this.controls.maxPolarAngle = Math.PI * 0.445;
    this.controls.addEventListener('start', () => {
      this.isLerpingCamera = false;
    });

    // Lights & Atmospheric Gradient Sky Dome
    this.hemiLight = new THREE.HemisphereLight(0xd8f0ff, 0x7fa462, 0.96);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff6dc, 1.95);
    this.sunLight.position.set(-12, 30, 20);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 115;
    const d = 42;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0003;
    this.sunLight.shadow.normalBias = 0.035;
    this.scene.add(this.sunLight);

    // Soft cool-sky fill light opposite sun so shadowed architectural faces look sculpted & luminous
    const fillLight = new THREE.DirectionalLight(0xcbe0ff, 0.44);
    fillLight.position.set(22, 16, -24);
    this.scene.add(fillLight);

    // Painterly atmospheric sky dome with zenith gradient & warm sun halo
    this.skyDomeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTopColor: { value: new THREE.Color(0x6fb7eb) },
        uHorizonColor: { value: new THREE.Color(0xf7ead2) },
        uSunColor: { value: new THREE.Color(0xfff2c6) },
        uSunDir: { value: new THREE.Vector3(-0.3, 0.75, 0.55).normalize() },
      },
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(wp.xyz);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uTopColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uSunColor;
        uniform vec3 uSunDir;
        varying vec3 vWorldDir;
        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = clamp(dir.y, 0.0, 1.0);
          vec3 col = mix(uHorizonColor, uTopColor, pow(h, 0.58));
          float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
          col += uSunColor * (pow(sunDot, 10.0) * 0.28 + pow(sunDot, 120.0) * 0.55);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(185, 32, 20), this.skyDomeMat);
    skyDome.renderOrder = -10;
    this.scene.add(skyDome);

    this.sunOrb = new THREE.Mesh(
      new THREE.SphereGeometry(2.6, 18, 14),
      new THREE.MeshBasicMaterial({ color: 0xfff5cc }),
    );
    this.scene.add(this.sunOrb);

    // Floating sunlit golden pollen / blossom motes across the café valley
    const moteCount = 90;
    const motePos = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      motePos[i * 3] = (Math.random() - 0.5) * 44;
      motePos[i * 3 + 1] = 0.8 + Math.random() * 6.5;
      motePos[i * 3 + 2] = (Math.random() - 0.5) * 38;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
    const moteMat = new THREE.PointsMaterial({
      color: 0xfff6d4,
      size: 0.16,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    this.ambientMotes = new THREE.Points(moteGeo, moteMat);
    this.scene.add(this.ambientMotes);

    const starGeo = new THREE.BufferGeometry();
    const starCount = 220;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.44;
      const r = 92;
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi) + 8;
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.starMat = new THREE.PointsMaterial({
      color: 0xfff7d6,
      size: 0.9,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.starField = new THREE.Points(starGeo, this.starMat);
    this.scene.add(this.starField);

    // Static & Upgradeable World Structures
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

    // v5.0 Expanded Sunlit Valley Landmarks, Stream, Lotus Pond, Arched Bridge & Instanced Flora!
    this.worldExpansion = buildWorldExpansion();
    this.scene.add(this.worldExpansion.group);

    // v8.0 Sunlit Southern Beach, Animated Ocean, Ocean Fishing Pier, Lighthouse & CC0 Sailboat!
    this.oceanCoast = buildOceanCoast();
    this.scene.add(this.oceanCoast.group);

    // v6.0 Living Valley Props: Waterwheel, Moored Rowboat, Signpost, Butterflies, Fireflies & Landmark Hitboxes!
    this.livingProps = buildValleyLivingProps();
    this.scene.add(this.livingProps.group);

    // v7.0 Valley Wild Ingredient Foraging Spots!
    this.foraging = new ValleyForagingSystem();
    this.scene.add(this.foraging.group);

    // v8.0 Animated CC0 GLB Valley Wildlife (Fox, Deer, Shiba Inu, Alpaca)!
    this.wildlife = new ValleyWildlifeSystem();
    this.scene.add(this.wildlife.group);

    // v14.0 Drivable Vehicles (Fishing Motorboat & Island Off-Road Car) + Hostile Enemies!
    this.vehicles = createVehicleSystem();
    this.scene.add(this.vehicles.group);
    this.enemies = createEnemySystem();
    this.scene.add(this.enemies.group);
    this.skillVfx = new SkillVfxSystem();
    this.scene.add(this.skillVfx.group);
    this.remotePlayers3D = new RemotePlayers3DSystem();
    this.scene.add(this.remotePlayers3D.root);
    this.playerHp = this.engine.getMaxPlayerHp();
    this.engine.onPlayerLevelUp = (newLv: number) => {
      this.playerHp = this.engine.getMaxPlayerHp();
      this.skillVfx.spawnHealNova(this.playerPos);
      this.spawn3DBurst(new THREE.Vector3(this.playerPos.x, this.playerPos.y + 1.5, this.playerPos.z), 0xffd64d, 30);
      this.damagePopups3D.push({
        pos: new THREE.Vector3(this.playerPos.x, this.playerPos.y + 2.4, this.playerPos.z),
        text: `🌟 LEVEL UP Lv.${newLv}!`,
        color: '#ffe066',
        crit: true,
        life: 0,
        maxLife: 1.4,
      });
    };

    // v8.0 Valley & Ocean Shooting Range Targets (Boards, Buoys, Balloons)!
    this.shootingRange = new ShootingRangeSystem();
    this.scene.add(this.shootingRange.group);

    // v7.0–v8.0 3D Pond & Ocean Fishing Red-White Bobber + Water Ripple Ring!
    this.fishingBobber = new THREE.Group();
    const bobTop = new THREE.Mesh(
      new THREE.SphereGeometry(0.2, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: '#e64942', roughness: 0.3, emissive: '#a8221c', emissiveIntensity: 0.18 }),
    );
    const bobBot = new THREE.Mesh(
      new THREE.SphereGeometry(0.2, 14, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: '#fffcf4', roughness: 0.3 }),
    );
    const bobRing = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.46, 24),
      new THREE.MeshBasicMaterial({ color: '#e6fbff', side: THREE.DoubleSide, transparent: true, opacity: 0.85 }),
    );
    bobRing.rotation.x = -Math.PI / 2;
    const bobTip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 0.26, 6),
      new THREE.MeshStandardMaterial({ color: '#ffe066', emissive: '#ffb830', emissiveIntensity: 0.35, roughness: 0.4 }),
    );
    bobTip.position.y = 0.26;
    this.fishingBobber.add(bobTop, bobBot, bobRing, bobTip);
    this.fishingBobber.position.set(20.2, 0.17, 6.2);
    this.fishingBobber.visible = false;
    this.scene.add(this.fishingBobber);

    // Bind Cozy Valley Minimap canvas + click-to-walk navigation (includes Ocean Pier!)
    const mm = document.getElementById('minimap-canvas') as HTMLCanvasElement | null;
    if (mm) {
      this.minimapCanvas = mm;
      this.minimapCtx = mm.getContext('2d');
      mm.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
      });
      mm.addEventListener('click', (e) => {
        e.stopPropagation();
        const rect = mm.getBoundingClientRect();
        const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
        const ny = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
        const mapSpan = MAX_ISLAND_RADIUS + 9.5;
        const wx = nx * mapSpan;
        const wz = ny * mapSpan;
        const safe = resolveWorldCollision(wx, wz, 0.58);
        const gy = getGroundHeight(safe.x, safe.z);
        this.walkDestination = new THREE.Vector3(safe.x, gy, safe.z);
        this.playerRig.walkTargetRing.position.set(safe.x, gy + 0.05, safe.z);
        this.playerRig.walkTargetRing.visible = true;
        this.engine.audio.unlock();
        this.engine.audio.playSparkle();
      });
    }

    // Playable 3D Barista Avatar!
    this.playerRig = buildPlayerAvatar();
    const startSafe = resolveWorldCollision(this.playerPos.x, this.playerPos.z, 0.58);
    this.playerPos.set(startSafe.x, getGroundHeight(startSafe.x, startSafe.z), startSafe.z);
    this.playerRig.group.position.copy(this.playerPos);
    this.scene.add(this.playerRig.group);
    this.scene.add(this.playerRig.walkTargetRing);

    // 3D Weather Particles covering the expanded valley
    const rainCount = 360;
    this.rainPositions = new Float32Array(rainCount * 6);
    for (let i = 0; i < rainCount; i++) {
      const rx = (Math.random() - 0.5) * 68;
      const ry = Math.random() * 22;
      const rz = (Math.random() - 0.5) * 62;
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

    const snowCount = 320;
    this.snowPositions = new Float32Array(snowCount * 3);
    for (let i = 0; i < snowCount; i++) {
      this.snowPositions[i * 3] = (Math.random() - 0.5) * 66;
      this.snowPositions[i * 3 + 1] = Math.random() * 20;
      this.snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 60;
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(this.snowPositions, 3));
    this.snowPoints = new THREE.Points(
      snowGeo,
      new THREE.PointsMaterial({ color: 0xffffff, size: 0.26, transparent: true, opacity: 0.88 }),
    );
    this.snowPoints.visible = false;
    this.scene.add(this.snowPoints);

    const petalCount = 200;
    this.petalPositions = new Float32Array(petalCount * 3);
    for (let i = 0; i < petalCount; i++) {
      this.petalPositions[i * 3] = (Math.random() - 0.5) * 62;
      this.petalPositions[i * 3 + 1] = Math.random() * 16;
      this.petalPositions[i * 3 + 2] = (Math.random() - 0.5) * 56;
    }
    const petalGeo = new THREE.BufferGeometry();
    petalGeo.setAttribute('position', new THREE.BufferAttribute(this.petalPositions, 3));
    this.petalPoints = new THREE.Points(
      petalGeo,
      new THREE.PointsMaterial({ color: 0xfcc8da, size: 0.3, transparent: true, opacity: 0.9 }),
    );
    this.petalPoints.visible = false;
    this.scene.add(this.petalPoints);

    this.bindInputEvents();
    this.resize();
  }

  public setJoystickInput(x: number, y: number): void {
    this.joyInputX = x;
    this.joyInputY = y;
    if (Math.hypot(x, y) > 0.05) {
      this.walkDestination = null;
      this.playerRig.walkTargetRing.visible = false;
    }
  }

  public toggleSprint(): boolean {
    this.sprintToggled = !this.sprintToggled;
    return this.sprintToggled;
  }

  public setFishingVisualState(state: FishingVisualState): void {
    this.fishingVisual = state;
    this.fishingBobber.visible = state.active;
    if (state.zone === 'saltwater') {
      this.fishingBobber.position.x = -1.5;
      this.fishingBobber.position.z = 46.8;
    } else {
      this.fishingBobber.position.x = 20.2;
      this.fishingBobber.position.z = 6.2;
    }
  }

  public spawnFishingSplash(zone: WaterZone = this.fishingVisual.zone): void {
    const pos =
      zone === 'saltwater' ? new THREE.Vector3(-1.5, 0.38, 46.8) : new THREE.Vector3(20.2, 0.38, 6.2);
    this.spawn3DBurst(pos, 0xccf4ff, 12);
  }

  public getHotbarItem(): HotbarItemId {
    return this.activeHotbarItem;
  }

  public setHotbarItem(item: HotbarItemId): void {
    if (isFirearmId(item) && !this.engine.hasEquipment(item)) {
      this.engine.pushToast('🏪', '尚未解锁该装备', '打开右上角「经营手账 → 装备商店」用金币购入即可使用！');
      return;
    }
    if (this.reloadingWeapon && this.reloadingWeapon !== item) {
      this.reloadingWeapon = null;
      this.reloadTimer = 0;
    }
    this.activeHotbarItem = item;
    if (item === 'knife') {
      this.syncKnifeAppearance();
      this.engine.audio.playKnifeInspect();
    }
    this.fpvWeapons.setItem(item);
    if (item !== 'sniper' && this.isScoped) {
      this.setSniperScope(false);
    }
    if (isFirearmId(item)) {
      const stats = this.engine.getWeaponStats(item);
      if (this.ammoInMag[item] > stats.magSize) {
        this.ammoInMag[item] = stats.magSize;
      }
    }
    this.onHotbarChange?.(item);
  }

  public syncKnifeAppearance(): void {
    this.fpvWeapons.setKnifeAppearance(
      this.engine.getEquippedKnife(),
      this.engine.getEquippedKnifeSkin(),
      this.engine.state.syncGunSkin,
    );
  }

  /** v18.0 Live open-sea / Outer Pirate Island compass objective banner */
  public getNavigationHint(): string | null {
    const dOuter = Math.hypot(this.playerPos.x - OUTER_ISLAND.x, this.playerPos.z - OUTER_ISLAND.z);
    if (this.activeVehicle === 'boat') {
      if (dOuter <= 34) {
        return '⚓ 已接近「海盗宝藏岛」北岸码头！按 B 键登岛挑战 👑黑胡子海盗王';
      }
      return `🧭 远洋航行中 · 距「海盗宝藏岛」${Math.round(dOuter)}m · 按 E 随时深海抛竿`;
    }
    if (dOuter <= OUTER_ISLAND.radius + 4) {
      return '🏴‍☠️ 海盗宝藏岛 · 击败 👑黑胡子海盗王 (420 HP) & 按 E 开启黄金宝箱！';
    }
    return null;
  }

  public getEnemyStatus(): { alive: number; total: number } {
    return this.enemies.getAliveCount();
  }

  public respawnEnemyWave(): number {
    this.engine.audio.unlock();
    const revived = this.enemies.respawnAllNow();
    this.engine.audio.playSkillThunder();
    this.engine.pushToast('⚔️', '全岛 18 名敌潮已集结刷新！', '西岸海盗营、东林骷髅、北山魔植与宝藏岛全军出击！');
    return revived;
  }

  public isKnifeEquipped(): boolean {
    return this.activeHotbarItem === 'knife';
  }

  public inspectKnife(): void {
    if (this.activeHotbarItem !== 'knife') return;
    this.engine.audio.unlock();
    this.engine.audio.playKnifeInspect();
    this.fpvWeapons.triggerKnifeInspect();
  }

  public isWeaponEquipped(): boolean {
    return isFirearmId(this.activeHotbarItem);
  }

  public getAmmoState(): {
    equipped: boolean;
    weapon: FirearmId | null;
    ammo: number;
    maxAmmo: number;
    reloading: boolean;
    reloadProgress: number;
  } {
    if (!isFirearmId(this.activeHotbarItem)) {
      return { equipped: false, weapon: null, ammo: 0, maxAmmo: 0, reloading: false, reloadProgress: 0 };
    }
    const w = this.activeHotbarItem;
    const stats = this.engine.getWeaponStats(w);
    const reloading = this.reloadingWeapon === w && this.reloadTimer > 0;
    const progress = reloading ? Math.max(0, Math.min(1, 1 - this.reloadTimer / Math.max(0.1, this.reloadDuration))) : 0;
    return {
      equipped: true,
      weapon: w,
      ammo: Math.min(this.ammoInMag[w] ?? stats.magSize, stats.magSize),
      maxAmmo: stats.magSize,
      reloading,
      reloadProgress: progress,
    };
  }

  public startReload(): boolean {
    if (!isFirearmId(this.activeHotbarItem)) return false;
    const w = this.activeHotbarItem;
    if (this.reloadingWeapon === w && this.reloadTimer > 0) return false;
    const stats = this.engine.getWeaponStats(w);
    if ((this.ammoInMag[w] ?? 0) >= stats.magSize) return false;
    if (this.isScoped) this.setSniperScope(false);
    this.reloadingWeapon = w;
    this.reloadDuration = stats.reloadSec;
    this.reloadTimer = stats.reloadSec;
    this.engine.audio.unlock();
    this.engine.audio.playReloadStart();
    return true;
  }

  public isSniperScoped(): boolean {
    return this.isScoped;
  }

  public getAimRangeMeters(): number {
    return this.currentAimRangeMeters;
  }

  public setSniperScope(scoped: boolean): void {
    if (scoped) {
      if (this.activeHotbarItem !== 'sniper') {
        this.setHotbarItem('sniper');
      }
      if (!this.isFirstPerson) {
        this.setFirstPerson(true);
      }
    }
    if (this.isScoped === scoped) return;
    this.isScoped = scoped;
    this.onScopeChange?.(this.isScoped);
  }

  public toggleSniperScope(): boolean {
    this.setSniperScope(!this.isScoped);
    return this.isScoped;
  }

  public setTriggerHeld(held: boolean): void {
    this.isTriggerHeld = held;
    if (held && (this.isWeaponEquipped() || this.isKnifeEquipped())) {
      this.fireActiveWeapon();
    }
  }

  /** Fires the currently equipped firearm (or slashes with melee knife!) with damage to targets, wildlife & enemies! */
  public fireActiveWeapon(ndc?: THREE.Vector2): boolean {
    if (this.activeHotbarItem === 'knife') {
      return this.slashKnife();
    }
    if (!isFirearmId(this.activeHotbarItem) || this.fireCooldown > 0) return false;
    const kind: FirearmId = this.activeHotbarItem;
    if (this.reloadingWeapon === kind && this.reloadTimer > 0) return false;

    const stats = this.engine.getWeaponStats(kind);
    const curAmmo = this.ammoInMag[kind] ?? stats.magSize;
    if (curAmmo <= 0) {
      this.engine.audio.unlock();
      this.engine.audio.playDryFire();
      this.startReload();
      return false;
    }

    this.ammoInMag[kind] = Math.max(0, curAmmo - 1);
    this.engine.audio.unlock();
    this.fireCooldown = stats.fireCooldown;

    if (kind === 'sniper') this.engine.audio.playSniperShot();
    else if (kind === 'rifle') this.engine.audio.playRifleShot();
    else if (kind === 'shotgun') this.engine.audio.playShotgunShot();
    else if (kind === 'smg') this.engine.audio.playSmgShot();
    else this.engine.audio.playPistolShot();

    this.fpvWeapons.triggerFire(kind);
    if (this.isFirstPerson) {
      this.fpvPitchTarget = Math.min(0.74, this.fpvPitchTarget + stats.recoilPitch);
    }

    const baseNdc = ndc ?? new THREE.Vector2(0, 0);
    const origin = this.isFirstPerson
      ? this.fpvWeapons.getMuzzleWorldPosition(this.camera)
      : new THREE.Vector3(this.playerPos.x, this.playerPos.y + 1.35, this.playerPos.z);

    let anyHit = false;
    let totalHitCoins = 0;
    let anyCritOrKill = false;
    let lastDist = 0;

    const shootableMeshes = [
      ...this.shootingRange.getShootableMeshes(),
      ...this.wildlife.getShootableMeshes(),
      ...this.enemies.hitMeshes,
    ];

    for (let p = 0; p < stats.pellets; p++) {
      const jitterX = stats.spread > 0 ? (Math.random() - 0.5) * 2 * stats.spread : 0;
      const jitterY = stats.spread > 0 ? (Math.random() - 0.5) * 2 * stats.spread : 0;
      const rayNdc = new THREE.Vector2(baseNdc.x + jitterX, baseNdc.y + jitterY);
      this.raycaster.setFromCamera(rayNdc, this.camera);

      const targetHits = this.raycaster.intersectObjects(shootableMeshes, false);
      if (targetHits.length > 0) {
        anyHit = true;
        const hit = targetHits[0];
        const data = hit.object.userData as {
          targetId?: number;
          wildlifeId?: string;
          enemyId?: string;
          isBullseye?: boolean;
        };
        const distMeters = Math.max(1, hit.distance);
        lastDist = distMeters;
        const isBullseye = Boolean(data.isBullseye);
        this.shootingRange.spawnTracer(origin, hit.point, isBullseye ? 0xffd24a : 0xfff3b0);
        this.spawn3DBurst(hit.point, isBullseye ? 0xffd54a : 0xf06553, isBullseye ? 12 : 6);

        if (data.enemyId !== undefined) {
          const isHeadshot = hit.point.y > (hit.object.parent?.position.y ?? 0) + 1.55;
          const dmg = Math.round(stats.damage * (isHeadshot ? 1.65 : 1.0));
          const eRes = this.enemies.applyHit(hit.object, dmg);
          if (eRes) {
            if (eRes.defeated) {
              this.spawn3DBurst(hit.point, 0xffd24a, 24);
              this.engine.recordEnemyKill(eRes.name, eRes.bountyCoins, eRes.bountyHearts);
              totalHitCoins += eRes.bountyCoins;
              anyCritOrKill = true;
            } else {
              this.engine.audio.playTargetHit(isHeadshot);
            }
            this.damagePopups3D.push({
              pos: hit.point.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.4, 0.55, 0)),
              text: eRes.defeated
                ? `⚔️ -${dmg} 击败!`
                : isHeadshot
                  ? `💥 -${dmg} 爆头`
                  : `-${dmg}`,
              color: eRes.defeated ? '#ffdf5e' : isHeadshot ? '#ff9f43' : '#ff5252',
              crit: isHeadshot || eRes.defeated,
              life: 0,
              maxLife: 0.95,
            });
            this.shootCombo = Math.min(8, this.shootCombo + 1);
            this.shootComboTimer = 6.0;
          }
        } else if (data.wildlifeId !== undefined) {
          const dmg = Math.round(stats.damage * (isBullseye ? 1.5 : 1.0));
          const wRes = this.wildlife.damageWildlife(data.wildlifeId, dmg);
          if (wRes) {
            if (wRes.destroyed) {
              this.spawn3DBurst(hit.point, 0xffd24a, 20);
            }
            this.damagePopups3D.push({
              pos: hit.point.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.4, 0.5, 0)),
              text: wRes.destroyed ? `💥 -${dmg} 捕获赏金!` : `-${dmg}`,
              color: wRes.destroyed ? '#ffdf5e' : '#ff6b6b',
              crit: wRes.destroyed,
              life: 0,
              maxLife: 0.95,
            });
            this.shootCombo = Math.min(8, this.shootCombo + 1);
            this.shootComboTimer = 6.0;
            const res = this.engine.recordTargetHit(
              isBullseye,
              distMeters,
              wRes.label,
              kind,
              wRes.destroyed,
              wRes.bountyMult,
            );
            const comboBonus =
              this.shootCombo > 1 ? Math.round(res.coins * (this.shootCombo - 1) * 0.2) : 0;
            if (comboBonus > 0) this.engine.state.coins += comboBonus;
            totalHitCoins += res.coins + comboBonus;
            if (wRes.destroyed || this.shootCombo >= 3) anyCritOrKill = true;
          }
        } else if (data.targetId !== undefined) {
          const dmg = Math.round(stats.damage * (isBullseye ? 2.0 : 1.0));
          const dmgRes = this.shootingRange.damageTarget(data.targetId, dmg);
          if (dmgRes) {
            if (dmgRes.destroyed) {
              this.spawn3DBurst(hit.point, 0xffc83b, dmgRes.entry.kind === 'boss' ? 28 : 18);
            }
            this.damagePopups3D.push({
              pos: hit.point.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.4, 0.45, 0)),
              text: dmgRes.destroyed
                ? `💥 -${dmg} 击毁!`
                : isBullseye
                  ? `⚡ -${dmg} 暴击`
                  : `-${dmg}`,
              color: dmgRes.destroyed ? '#ffdf5e' : isBullseye ? '#ff9f43' : '#ff6b6b',
              crit: isBullseye || dmgRes.destroyed,
              life: 0,
              maxLife: 0.95,
            });

            this.shootCombo = Math.min(8, this.shootCombo + 1);
            this.shootComboTimer = 6.0;
            const res = this.engine.recordTargetHit(
              isBullseye,
              distMeters,
              dmgRes.entry.label,
              kind,
              dmgRes.destroyed,
              dmgRes.entry.bountyMult,
            );
            const comboBonus =
              this.shootCombo > 1 ? Math.round(res.coins * (this.shootCombo - 1) * 0.2) : 0;
            if (comboBonus > 0) {
              this.engine.state.coins += comboBonus;
            }
            totalHitCoins += res.coins + comboBonus;
            if (isBullseye || dmgRes.destroyed || this.shootCombo >= 3) {
              anyCritOrKill = true;
            }
          }
        }
      } else {
        const endPoint = this.raycaster.ray.origin
          .clone()
          .add(this.raycaster.ray.direction.clone().multiplyScalar(110));
        this.shootingRange.spawnTracer(origin, endPoint, 0xffeaa0);
      }
    }

    if (anyHit) {
      this.onHitMarker?.(anyCritOrKill, totalHitCoins, lastDist);
    } else {
      this.shootCombo = 0;
      this.shootComboTimer = 0;
    }

    if (this.ammoInMag[kind] <= 0) {
      this.startReload();
    }
    return true;
  }

  /** v15.0–v16.0 Melee Knife Slash (left-click fast slash / right-click 1.8× Heavy Cleave!) */
  public slashKnife(heavy = false): boolean {
    if (this.activeHotbarItem !== 'knife' || this.fireCooldown > 0) return false;
    const knifeDef = getKnifeModelDef(this.engine.getEquippedKnife());
    this.engine.audio.unlock();
    this.engine.audio.playKnifeSlash();
    this.fpvWeapons.triggerKnifeSlash(heavy);
    this.fireCooldown = knifeDef.cooldown * (heavy ? 1.38 : 1.0);

    const fwd = new THREE.Vector3();
    if (this.isFirstPerson) {
      this.camera.getWorldDirection(fwd);
      fwd.y = 0;
    } else {
      fwd.set(Math.sin(this.playerYaw), 0, Math.cos(this.playerYaw));
    }
    if (fwd.lengthSq() < 0.001) fwd.set(0, 0, 1);
    fwd.normalize();

    const isCrit = heavy || Math.random() < 0.35;
    const hollowBonus = 1 + this.engine.getEquipmentLevel('hollow_ammo') * 0.15;
    const mult = heavy ? 1.8 : isCrit ? 1.5 : 1.0;
    const dmg = Math.round(knifeDef.damage * hollowBonus * mult);
    const reach = knifeDef.reach + (heavy ? 1.0 : 0);

    if (heavy) {
      const wavePos = new THREE.Vector3(
        this.playerPos.x + fwd.x * 1.8,
        this.playerPos.y + 1.15,
        this.playerPos.z + fwd.z * 1.8,
      );
      this.spawn3DBurst(wavePos, 0xffd24a, 14);
    }

    let anyHit = false;
    let totalCoins = 0;
    let bestDist = reach;

    // 1. Check hostile enemies within forward cleave cone
    for (const mesh of this.enemies.hitMeshes) {
      if (!mesh.parent || !mesh.parent.visible) continue;
      const wp = new THREE.Vector3();
      mesh.getWorldPosition(wp);
      const dx = wp.x - this.playerPos.x;
      const dz = wp.z - this.playerPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > reach) continue;
      const dot = (dx * fwd.x + dz * fwd.z) / (dist || 1);
      if (dot < 0.15 && dist > 1.6) continue;

      const eRes = this.enemies.applyHit(mesh, dmg);
      if (eRes) {
        anyHit = true;
        bestDist = Math.min(bestDist, dist);
        this.engine.audio.playKnifeHit(isCrit || eRes.defeated);
        this.spawn3DBurst(wp, isCrit ? 0xffe066 : 0x72f2ff, eRes.defeated ? 24 : 12);
        if (eRes.defeated) {
          this.engine.recordEnemyKill(eRes.name, eRes.bountyCoins, eRes.bountyHearts);
          totalCoins += eRes.bountyCoins;
        }
        this.damagePopups3D.push({
          pos: wp.clone().add(new THREE.Vector3(0, 0.7, 0)),
          text: eRes.defeated ? `🗡️ -${dmg} 斩杀!` : isCrit ? `⚡ -${dmg} 暴击` : `-${dmg}`,
          color: eRes.defeated ? '#ffdf5e' : isCrit ? '#72f2ff' : '#ff6b6b',
          crit: isCrit || eRes.defeated,
          life: 0,
          maxLife: 0.95,
        });
      }
    }

    // 2. Check close-range shooting targets & wildlife
    const closeMeshes = [
      ...this.shootingRange.getShootableMeshes(),
      ...this.wildlife.getShootableMeshes(),
    ];
    for (const mesh of closeMeshes) {
      if (!mesh.visible) continue;
      const wp = new THREE.Vector3();
      mesh.getWorldPosition(wp);
      const dx = wp.x - this.playerPos.x;
      const dz = wp.z - this.playerPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > reach) continue;
      const dot = (dx * fwd.x + dz * fwd.z) / (dist || 1);
      if (dot < 0.15 && dist > 1.6) continue;

      const data = mesh.userData as { targetId?: number; wildlifeId?: string };
      if (data.wildlifeId !== undefined) {
        const wRes = this.wildlife.damageWildlife(data.wildlifeId, dmg);
        if (wRes) {
          anyHit = true;
          bestDist = Math.min(bestDist, dist);
          this.engine.audio.playKnifeHit(isCrit || wRes.destroyed);
          this.spawn3DBurst(wp, 0x72f2ff, 12);
          const res = this.engine.recordTargetHit(isCrit, dist, wRes.label, 'pistol', wRes.destroyed, wRes.bountyMult);
          totalCoins += res.coins;
          this.damagePopups3D.push({
            pos: wp.clone().add(new THREE.Vector3(0, 0.55, 0)),
            text: wRes.destroyed ? `🗡️ -${dmg} 捕获!` : `-${dmg}`,
            color: wRes.destroyed ? '#ffdf5e' : '#72f2ff',
            crit: isCrit || wRes.destroyed,
            life: 0,
            maxLife: 0.9,
          });
          break;
        }
      } else if (data.targetId !== undefined) {
        const tRes = this.shootingRange.damageTarget(data.targetId, dmg);
        if (tRes) {
          anyHit = true;
          bestDist = Math.min(bestDist, dist);
          this.engine.audio.playKnifeHit(isCrit || tRes.destroyed);
          this.spawn3DBurst(wp, 0xffe066, 12);
          const res = this.engine.recordTargetHit(isCrit, dist, tRes.entry.label, 'pistol', tRes.destroyed, tRes.entry.bountyMult);
          totalCoins += res.coins;
          this.damagePopups3D.push({
            pos: wp.clone().add(new THREE.Vector3(0, 0.55, 0)),
            text: tRes.destroyed ? `🗡️ -${dmg} 斩断!` : `-${dmg}`,
            color: tRes.destroyed ? '#ffdf5e' : '#72f2ff',
            crit: isCrit || tRes.destroyed,
            life: 0,
            maxLife: 0.9,
          });
          break;
        }
      }
    }

    if (anyHit) {
      this.onHitMarker?.(isCrit, totalCoins, bestDist);
    }
    return true;
  }

  /** v14.0 Board/disembark drivable Boat or Off-Road Car (or summon boat at dock/pier!) */
  public toggleVehicle(): VehicleKind {
    this.engine.audio.unlock();
    if (this.activeVehicle !== 'none') {
      const prev = this.activeVehicle;
      const spot = this.vehicles.getDisembarkPos(prev);
      this.activeVehicle = 'none';
      this.playerPos.set(spot.x, getGroundHeight(spot.x, spot.z), spot.z);
      this.playerRig.group.visible = !this.isFirstPerson;
      this.walkDestination = null;
      this.engine.audio.playSparkle();
      this.engine.pushToast(prev === 'boat' ? '⚓' : '🚗', prev === 'boat' ? '已离船登岸' : '已下车', spot.note);
      return 'none';
    }

    const near = this.vehicles.getNearbyVehicle(this.playerPos.x, this.playerPos.z);
    if (near) {
      this.activeVehicle = near;
      this.walkDestination = null;
      this.playerRig.walkTargetRing.visible = false;
      this.playerRig.group.visible = false;
      const v = near === 'boat' ? this.vehicles.boat : this.vehicles.car;
      this.playerPos.set(v.x, v.y + 0.5, v.z);
      this.fpvYaw = v.heading;
      this.fpvYawTarget = v.heading;
      this.currentPreset = 'follow';
      this.engine.audio.playSparkle();
      this.engine.pushToast(
        v.icon,
        near === 'boat' ? '已登上渔力快艇！扬帆出海！' : '已坐上海岛越野车！',
        near === 'boat'
          ? 'WASD/摇杆驾驶出海 · 向南航行直达「海盗宝藏岛」 · 海上按 E 随时深海垂钓！'
          : 'WASD/摇杆驰骋海岛 · 按 B 随时下车',
      );
      return near;
    }

    // If far from both vehicles, if near south coast/pier or outer island, summon boat and board!
    if (this.playerPos.z > 24.0) {
      this.vehicles.summonBoatToDock(this.playerPos.x, this.playerPos.z);
      this.activeVehicle = 'boat';
      this.playerRig.group.visible = false;
      const b = this.vehicles.boat;
      this.playerPos.set(b.x, b.y + 0.5, b.z);
      this.fpvYaw = b.heading;
      this.fpvYawTarget = b.heading;
      this.currentPreset = 'follow';
      this.engine.audio.playSparkle();
      this.engine.pushToast(
        '🚤',
        '渔力快艇已靠泊并登船！',
        'WASD/摇杆向南驶向深海与海盗宝藏岛，海上按 E 随时抛竿！',
      );
      return 'boat';
    }

    // Otherwise summon & board the Island Off-Road Car right beside the player!
    const safeCar = resolveWorldCollision(this.playerPos.x + 2.2, this.playerPos.z + 1.5, 1.35, false);
    this.vehicles.car.x = safeCar.x;
    this.vehicles.car.z = Math.min(30.2, safeCar.z);
    this.vehicles.car.y = getGroundHeight(this.vehicles.car.x, this.vehicles.car.z) + 0.02;
    this.vehicles.car.speed = 0;
    this.activeVehicle = 'car';
    this.playerRig.group.visible = false;
    this.playerPos.set(this.vehicles.car.x, this.vehicles.car.y + 0.6, this.vehicles.car.z);
    this.currentPreset = 'follow';
    this.engine.audio.playSparkle();
    this.engine.pushToast('🚗', '海岛越野车已就位并上车！', 'WASD/摇杆疾驰海岛 · 前往南岸栈桥可换乘快艇出海');
    return 'car';
  }

  public getVehicleStatus(): {
    active: VehicleKind;
    nearby: 'boat' | 'car' | null;
    speedKnots: number;
    inOpenSea: boolean;
  } {
    const active = this.activeVehicle;
    const nearby = active === 'none' ? this.vehicles.getNearbyVehicle(this.playerPos.x, this.playerPos.z) : null;
    const rawSpeed =
      active === 'boat'
        ? Math.abs(this.vehicles.boat.speed)
        : active === 'car'
          ? Math.abs(this.vehicles.car.speed)
          : 0;
    return {
      active,
      nearby,
      speedKnots: Math.round(rawSpeed * 1.8),
      inOpenSea: active === 'boat' && this.playerPos.z > 46,
    };
  }

  public getPlayerHpStatus(): { hp: number; maxHp: number; hurtFlash: number } {
    const maxHp = this.engine.getMaxPlayerHp();
    if (this.playerHp > maxHp) this.playerHp = maxHp;
    return { hp: Math.ceil(this.playerHp), maxHp, hurtFlash: this.playerHurtFlash };
  }

  private damagePlayer(rawDamage: number, attackerName: string): void {
    const armorLv = this.engine.getArmorVestLevel();
    const reduced = Math.max(4, Math.round(rawDamage * (1 - armorLv * 0.12)));
    this.playerHp = Math.max(0, this.playerHp - reduced);
    this.playerRegenDelay = 5.0;
    this.playerHurtFlash = 0.65;
    this.engine.audio.playDryFire();
    this.damagePopups3D.push({
      pos: new THREE.Vector3(this.playerPos.x, this.playerPos.y + 2.0, this.playerPos.z),
      text: `-${reduced} HP`,
      color: '#ff4d4f',
      crit: true,
      life: 0,
      maxLife: 0.85,
    });

    if (this.playerHp <= 0) {
      // Safe cozy retreat back to the café courtyard with zero coin penalty!
      this.activeVehicle = 'none';
      this.playerHp = this.engine.getMaxPlayerHp();
      this.playerPos.set(-0.8, 0.18, 0.6);
      this.playerRig.group.visible = !this.isFirstPerson;
      this.engine.pushToast(
        '🏥',
        `被 ${attackerName} 击退！已安全撤回猫咖小院`,
        '生命值已回满（零金币损失）· 商店购买防护甲与高阶枪械再战宝藏岛！',
      );
    }
  }

  public setLookSensitivity(value: number): void {
    this.lookSensitivity = Math.max(0.3, Math.min(2.0, value));
    this.controls.rotateSpeed = 0.54 * this.lookSensitivity;
  }

  public setInvertLookY(invert: boolean): void {
    this.invertLookY = invert;
  }

  public getCameraPresetLabel(): string {
    return CAMERA_PRESETS[this.currentPreset].label;
  }

  public isInFirstPerson(): boolean {
    return this.isFirstPerson;
  }

  public triggerJump(): boolean {
    if (this.fishingVisual.active) return false;
    if (!this.isPlayerGrounded && this.coyoteTimer <= 0) return false;
    this.playerVelY = 7.4 * this.engine.getJumpVelocityMultiplier();
    this.isPlayerGrounded = false;
    this.coyoteTimer = 0;
    this.engine.audio.unlock();
    this.engine.audio.playJump();
    this.spawn3DBurst(
      new THREE.Vector3(this.playerPos.x, this.playerPos.y + 0.15, this.playerPos.z),
      0xf7eed8,
      5,
    );
    return true;
  }

  public triggerEmote(kind: ActionEmoteId): void {
    const def = getActionEmoteDef(kind);
    this.playerEmote = kind;
    this.playerEmoteDuration = def.durationSec;
    this.playerEmoteTimer = def.durationSec;
    this.engine.audio.unlock();

    if (kind === 'wave') {
      let nearbyCats = 0;
      for (const [id, pos] of this.catVisualPos.entries()) {
        if (Math.hypot(pos.x - this.playerPos.x, pos.z - this.playerPos.z) < 7.0) {
          nearbyCats++;
          const rig = this.catRigs.get(id);
          if (rig) {
            this.spawn3DBurst(
              new THREE.Vector3(pos.x, rig.group.position.y + 1.0, pos.z),
              0xff8fb1,
              6,
            );
          }
        }
      }
      const gained = this.engine.grantEmoteBonus(nearbyCats);
      if (nearbyCats > 0) this.engine.audio.playPurr();
      else this.engine.audio.playSparkle();
      this.spawn3DBurst(
        new THREE.Vector3(this.playerPos.x, this.playerPos.y + 1.7, this.playerPos.z),
        gained > 0 ? 0xff8fb1 : 0xffe484,
        8,
      );
    } else if (kind === 'backflip') {
      if (this.isPlayerGrounded && this.activeVehicle === 'none') {
        this.playerVelY = 8.4;
        this.isPlayerGrounded = false;
      }
      this.engine.audio.playJump();
      this.skillVfx.spawnActionRing(this.playerPos, '#72f2ff', 0.9);
      this.spawn3DBurst(
        new THREE.Vector3(this.playerPos.x, this.playerPos.y + 0.6, this.playerPos.z),
        0x72f2ff,
        12,
      );
    } else if (kind === 'dance') {
      this.engine.audio.playSparkle();
      this.skillVfx.spawnActionRing(this.playerPos, '#ff7cc8', 1.6);
      this.spawn3DBurst(
        new THREE.Vector3(this.playerPos.x, this.playerPos.y + 1.4, this.playerPos.z),
        0xff8fd4,
        14,
      );
    } else if (kind === 'meditate') {
      this.engine.audio.playSkillHeal();
      this.skillVfx.spawnActionRing(this.playerPos, '#63f59b', 2.2);
      this.engine.pushToast('🧘', '进入静心冥想状态', '浮空冥想期间持续恢复生命值（移动可随时取消）');
    } else if (kind === 'bow') {
      this.engine.audio.playSparkle();
      this.engine.grantEmoteBonus(1);
      this.skillVfx.spawnActionRing(this.playerPos, '#ffe484', 1.1);
      this.spawn3DBurst(
        new THREE.Vector3(this.playerPos.x, this.playerPos.y + 1.4, this.playerPos.z),
        0xffe484,
        10,
      );
    } else {
      this.engine.audio.playSparkle();
      this.spawn3DBurst(
        new THREE.Vector3(this.playerPos.x, this.playerPos.y + 1.85, this.playerPos.z),
        0xffe066,
        12,
      );
    }
  }

  public getSkillCooldowns(): Record<SkillId, number> {
    return { ...this.skillCooldowns };
  }

  /** v17.0–v19.0 Cast one of the 6 Active Combat & Exploration Skills (Q/C/X/Z/T/U)! */
  public castSkill(id: SkillId): boolean {
    if (this.skillCooldowns[id] > 0.05) return false;
    const def = getSkillDef(id);
    this.skillCooldowns[id] = Number((def.cooldownSec * this.engine.getSkillCooldownMultiplier()).toFixed(2));
    const furyMult = this.battleFuryTimer > 0 ? 1.35 : 1.0;
    const skillPow = this.engine.getSkillPowerMultiplier() * furyMult;
    this.engine.audio.unlock();

    const fwd = new THREE.Vector3();
    if (this.isFirstPerson) {
      this.camera.getWorldDirection(fwd);
      fwd.y = 0;
    } else {
      fwd.set(Math.sin(this.playerYaw), 0, Math.cos(this.playerYaw));
    }
    if (fwd.lengthSq() < 0.001) fwd.set(0, 0, 1);
    fwd.normalize();

    if (id === 'dash') {
      this.engine.audio.playSkillDash();
      this.skillVfx.spawnDashRing(this.playerPos, Math.atan2(fwd.x, fwd.z));
      if (this.activeVehicle === 'none') {
        for (let s = 0; s < 6; s++) {
          const next = resolveWorldCollision(
            this.playerPos.x + fwd.x * 1.58,
            this.playerPos.z + fwd.z * 1.58,
            0.58,
          );
          this.playerPos.x = next.x;
          this.playerPos.z = next.z;
        }
        this.playerPos.y = getGroundHeight(this.playerPos.x, this.playerPos.z);
        this.playerHop = 0.65;
      } else {
        const v = this.activeVehicle === 'boat' ? this.vehicles.boat : this.vehicles.car;
        v.speed = Math.max(v.speed, 26);
      }
      // v19.0 Wind-Slice AoE along dash landing!
      const dashDmg = Math.round(95 * skillPow);
      for (const mesh of this.enemies.hitMeshes) {
        if (!mesh.parent || !mesh.parent.visible) continue;
        const wp = new THREE.Vector3();
        mesh.getWorldPosition(wp);
        if (Math.hypot(wp.x - this.playerPos.x, wp.z - this.playerPos.z) <= 5.2) {
          const eRes = this.enemies.applyHit(mesh, dashDmg);
          if (eRes) {
            if (eRes.defeated) this.engine.recordEnemyKill(eRes.name, eRes.bountyCoins, eRes.bountyHearts);
            this.damagePopups3D.push({
              pos: wp.clone().add(new THREE.Vector3(0, 0.8, 0)),
              text: `💨 -${dashDmg}`,
              color: '#5cf2ff',
              crit: true,
              life: 0,
              maxLife: 0.9,
            });
          }
        }
      }
      this.spawn3DBurst(new THREE.Vector3(this.playerPos.x, this.playerPos.y + 1.1, this.playerPos.z), 0x5cf2ff, 20);
      return true;
    }

    if (id === 'whirlwind') {
      this.engine.audio.playSkillWhirlwind();
      this.skillVfx.spawnWhirlwind(this.playerPos);
      if (this.activeHotbarItem === 'knife') {
        this.fpvWeapons.triggerKnifeSlash(true);
      }
      const knifeBase = getKnifeModelDef(this.engine.getEquippedKnife()).damage;
      const hollowBonus = 1 + this.engine.getEquipmentLevel('hollow_ammo') * 0.18;
      const dmg = Math.round((150 + knifeBase * 1.15) * hollowBonus * skillPow);
      const radius = 8.5;
      let hits = 0;
      let totalCoins = 0;

      for (const mesh of this.enemies.hitMeshes) {
        if (!mesh.parent || !mesh.parent.visible) continue;
        const wp = new THREE.Vector3();
        mesh.getWorldPosition(wp);
        if (Math.hypot(wp.x - this.playerPos.x, wp.z - this.playerPos.z) > radius) continue;
        const eRes = this.enemies.applyHit(mesh, dmg);
        if (eRes) {
          hits++;
          this.spawn3DBurst(wp, 0xff78b6, eRes.defeated ? 26 : 14);
          if (eRes.defeated) {
            this.engine.recordEnemyKill(eRes.name, eRes.bountyCoins, eRes.bountyHearts);
            totalCoins += eRes.bountyCoins;
          }
          this.damagePopups3D.push({
            pos: wp.clone().add(new THREE.Vector3(0, 0.75, 0)),
            text: eRes.defeated ? `🌪️ -${dmg} 旋风斩杀!` : `🌪️ -${dmg}`,
            color: '#ff78b6',
            crit: true,
            life: 0,
            maxLife: 1.0,
          });
        }
      }
      for (const mesh of this.shootingRange.getShootableMeshes()) {
        if (!mesh.visible) continue;
        const wp = new THREE.Vector3();
        mesh.getWorldPosition(wp);
        const dist = Math.hypot(wp.x - this.playerPos.x, wp.z - this.playerPos.z);
        if (dist > radius) continue;
        const tid = (mesh.userData as { targetId?: number }).targetId;
        if (tid !== undefined) {
          const tRes = this.shootingRange.damageTarget(tid, dmg);
          if (tRes) {
            hits++;
            const res = this.engine.recordTargetHit(true, dist, tRes.entry.label, 'pistol', tRes.destroyed, tRes.entry.bountyMult);
            totalCoins += res.coins;
          }
        }
      }
      if (hits > 0) this.onHitMarker?.(true, totalCoins, 4);
      return true;
    }

    if (id === 'heal_nova') {
      this.engine.audio.playSkillHeal();
      this.skillVfx.spawnHealNova(this.playerPos);
      const maxHp = this.engine.getMaxPlayerHp();
      const healAmt = Math.round(100 * skillPow);
      const healed = Math.min(healAmt, maxHp - this.playerHp);
      this.playerHp = Math.min(maxHp, this.playerHp + healAmt);
      this.battleFuryTimer = 8.0; // 8s Battle Fury (+35% dmg, +20% speed!)
      this.engine.grantEmoteBonus(2);
      this.damagePopups3D.push({
        pos: new THREE.Vector3(this.playerPos.x, this.playerPos.y + 2.1, this.playerPos.z),
        text: healed > 0 ? `💚 +${Math.round(healed)} HP · 战意+35%!` : '💚 战意狂飙 +35%伤!',
        color: '#52e88a',
        crit: true,
        life: 0,
        maxLife: 1.2,
      });
      this.spawn3DBurst(new THREE.Vector3(this.playerPos.x, this.playerPos.y + 1.2, this.playerPos.z), 0x63f59b, 24);
      return true;
    }

    if (id === 'thunder_storm') {
      this.engine.audio.playSkillThunder();
      const hollowBonus = 1 + this.engine.getEquipmentLevel('hollow_ammo') * 0.2;
      const dmg = Math.round(280 * hollowBonus * skillPow);

      const candidates: Array<{ mesh: THREE.Object3D; pos: THREE.Vector3; dist: number }> = [];
      for (const mesh of this.enemies.hitMeshes) {
        if (!mesh.parent || !mesh.parent.visible) continue;
        const wp = new THREE.Vector3();
        mesh.getWorldPosition(wp);
        const dist = Math.hypot(wp.x - this.playerPos.x, wp.z - this.playerPos.z);
        if (dist <= 32) candidates.push({ mesh, pos: wp, dist });
      }
      candidates.sort((a, b) => a.dist - b.dist);
      const struck = candidates.slice(0, 5);

      let totalCoins = 0;
      if (struck.length > 0) {
        for (const t of struck) {
          this.skillVfx.spawnLightningBolt(new THREE.Vector3(t.pos.x, getGroundHeight(t.pos.x, t.pos.z), t.pos.z));
          this.spawn3DBurst(t.pos, 0xffd447, 24);
          const eRes = this.enemies.applyHit(t.mesh, dmg);
          if (eRes) {
            if (eRes.defeated) {
              this.engine.recordEnemyKill(eRes.name, eRes.bountyCoins, eRes.bountyHearts);
              totalCoins += eRes.bountyCoins;
            }
            this.damagePopups3D.push({
              pos: t.pos.clone().add(new THREE.Vector3(0, 0.9, 0)),
              text: eRes.defeated ? `⚡ -${dmg} 九霄天雷杀!` : `⚡ -${dmg}`,
              color: '#ffe066',
              crit: true,
              life: 0,
              maxLife: 1.1,
            });
          }
        }
        this.onHitMarker?.(true, totalCoins, Math.round(struck[0].dist));
      } else {
        for (let i = -2; i <= 2; i++) {
          const sx = this.playerPos.x + fwd.x * 10 + fwd.z * i * 2.6;
          const sz = this.playerPos.z + fwd.z * 10 - fwd.x * i * 2.6;
          this.skillVfx.spawnLightningBolt(new THREE.Vector3(sx, getGroundHeight(sx, sz), sz));
          this.spawn3DBurst(new THREE.Vector3(sx, getGroundHeight(sx, sz) + 0.8, sz), 0xffd447, 14);
        }
      }
      return true;
    }

    if (id === 'meteor') {
      this.engine.audio.playSkillThunder();
      const hollowBonus = 1 + this.engine.getEquipmentLevel('hollow_ammo') * 0.22;
      const dmg = Math.round(360 * hollowBonus * skillPow);

      // Lock onto nearest enemy within 28m or drop 10m ahead!
      let impactX = this.playerPos.x + fwd.x * 10;
      let impactZ = this.playerPos.z + fwd.z * 10;
      let bestDist = 28;
      for (const mesh of this.enemies.hitMeshes) {
        if (!mesh.parent || !mesh.parent.visible) continue;
        const wp = new THREE.Vector3();
        mesh.getWorldPosition(wp);
        const d = Math.hypot(wp.x - this.playerPos.x, wp.z - this.playerPos.z);
        if (d < bestDist) {
          bestDist = d;
          impactX = wp.x;
          impactZ = wp.z;
        }
      }
      const impactPos = new THREE.Vector3(impactX, getGroundHeight(impactX, impactZ), impactZ);
      this.skillVfx.spawnMeteorImpact(impactPos);
      this.spawn3DBurst(impactPos.clone().add(new THREE.Vector3(0, 1.2, 0)), 0xff6a22, 34);

      let hits = 0;
      let totalCoins = 0;
      for (const mesh of this.enemies.hitMeshes) {
        if (!mesh.parent || !mesh.parent.visible) continue;
        const wp = new THREE.Vector3();
        mesh.getWorldPosition(wp);
        if (Math.hypot(wp.x - impactX, wp.z - impactZ) <= 10.0) {
          const eRes = this.enemies.applyHit(mesh, dmg);
          if (eRes) {
            hits++;
            if (eRes.defeated) {
              this.engine.recordEnemyKill(eRes.name, eRes.bountyCoins, eRes.bountyHearts);
              totalCoins += eRes.bountyCoins;
            }
            this.damagePopups3D.push({
              pos: wp.clone().add(new THREE.Vector3(0, 1.1, 0)),
              text: eRes.defeated ? `☄️ -${dmg} 陨星焚灭!` : `☄️ -${dmg}`,
              color: '#ff8a4c',
              crit: true,
              life: 0,
              maxLife: 1.25,
            });
          }
        }
      }
      if (hits > 0) this.onHitMarker?.(true, totalCoins, Math.round(bestDist));
      return true;
    }

    if (id === 'blade_domain') {
      this.engine.audio.playSkillWhirlwind();
      this.engine.audio.playKnifeInspect();
      this.skillVfx.spawnBladeDomain(this.playerPos);
      if (this.activeHotbarItem === 'knife') {
        this.fpvWeapons.triggerKnifeInspect();
      }
      const knifeBase = getKnifeModelDef(this.engine.getEquippedKnife()).damage;
      const dmg = Math.round((210 + knifeBase * 1.6) * skillPow);
      let hits = 0;
      let totalCoins = 0;
      for (const mesh of this.enemies.hitMeshes) {
        if (!mesh.parent || !mesh.parent.visible) continue;
        const wp = new THREE.Vector3();
        mesh.getWorldPosition(wp);
        if (Math.hypot(wp.x - this.playerPos.x, wp.z - this.playerPos.z) <= 24.0) {
          const eRes = this.enemies.applyHit(mesh, dmg);
          if (eRes) {
            hits++;
            this.spawn3DBurst(wp, 0x66f5ff, 26);
            if (eRes.defeated) {
              this.engine.recordEnemyKill(eRes.name, eRes.bountyCoins, eRes.bountyHearts);
              totalCoins += eRes.bountyCoins;
            }
            this.damagePopups3D.push({
              pos: wp.clone().add(new THREE.Vector3(0, 1.0, 0)),
              text: eRes.defeated ? `⚔️ -${dmg} 万剑诛灭!` : `⚔️ -${dmg}`,
              color: '#66f5ff',
              crit: true,
              life: 0,
              maxLife: 1.25,
            });
          }
        }
      }
      if (hits > 0) this.onHitMarker?.(true, totalCoins, 10);
      return true;
    }

    if (id === 'frost_nova') {
      this.engine.audio.playSkillHeal();
      this.engine.audio.playSkillWhirlwind();
      this.skillVfx.spawnFrostDomain(this.playerPos);
      this.spawn3DBurst(this.playerPos.clone().add(new THREE.Vector3(0, 1.3, 0)), 0x8cf4ff, 34);
      const maxHp = this.engine.getMaxPlayerHp();
      this.playerHp = Math.min(maxHp, this.playerHp + 30);

      const dmg = Math.round(260 * skillPow);
      let hits = 0;
      let totalCoins = 0;
      for (const mesh of this.enemies.hitMeshes) {
        if (!mesh.parent || !mesh.parent.visible) continue;
        const wp = new THREE.Vector3();
        mesh.getWorldPosition(wp);
        if (Math.hypot(wp.x - this.playerPos.x, wp.z - this.playerPos.z) <= 13.0) {
          const eRes = this.enemies.applyHit(mesh, dmg);
          if (eRes) {
            hits++;
            this.spawn3DBurst(wp, 0xb8f7ff, 22);
            if (eRes.defeated) {
              this.engine.recordEnemyKill(eRes.name, eRes.bountyCoins, eRes.bountyHearts);
              totalCoins += eRes.bountyCoins;
            }
            this.damagePopups3D.push({
              pos: wp.clone().add(new THREE.Vector3(0, 1.1, 0)),
              text: eRes.defeated ? `❄️ -${dmg} 冰封碎灭!` : `❄️ -${dmg} 冻结`,
              color: '#8cf4ff',
              crit: true,
              life: 0,
              maxLife: 1.25,
            });
          }
        }
      }
      if (hits > 0) this.onHitMarker?.(true, totalCoins, 8);
      return true;
    }

    if (id === 'void_singularity') {
      this.engine.audio.playSkillThunder();
      let cx = this.playerPos.x + fwd.x * 11;
      let cz = this.playerPos.z + fwd.z * 11;
      let bestDist = 26;
      for (const mesh of this.enemies.hitMeshes) {
        if (!mesh.parent || !mesh.parent.visible) continue;
        const wp = new THREE.Vector3();
        mesh.getWorldPosition(wp);
        const d = Math.hypot(wp.x - this.playerPos.x, wp.z - this.playerPos.z);
        if (d < bestDist) {
          bestDist = d;
          cx = wp.x;
          cz = wp.z;
        }
      }
      const centerPos = new THREE.Vector3(cx, getGroundHeight(cx, cz), cz);
      this.skillVfx.spawnVoidSingularity(centerPos);
      this.spawn3DBurst(centerPos.clone().add(new THREE.Vector3(0, 2.0, 0)), 0xc066ff, 38);

      const dmg = Math.round(390 * skillPow);
      let hits = 0;
      let totalCoins = 0;
      for (const mesh of this.enemies.hitMeshes) {
        if (!mesh.parent || !mesh.parent.visible) continue;
        const wp = new THREE.Vector3();
        mesh.getWorldPosition(wp);
        const d = Math.hypot(wp.x - cx, wp.z - cz);
        if (d <= 16.0) {
          // Pull enemies toward the black hole singularity!
          if (mesh.parent) {
            mesh.parent.position.x = mesh.parent.position.x * 0.35 + cx * 0.65;
            mesh.parent.position.z = mesh.parent.position.z * 0.35 + cz * 0.65;
          }
          const eRes = this.enemies.applyHit(mesh, dmg);
          if (eRes) {
            hits++;
            this.spawn3DBurst(centerPos.clone().add(new THREE.Vector3(0, 1.4, 0)), 0xff9e44, 20);
            if (eRes.defeated) {
              this.engine.recordEnemyKill(eRes.name, eRes.bountyCoins, eRes.bountyHearts);
              totalCoins += eRes.bountyCoins;
            }
            this.damagePopups3D.push({
              pos: wp.clone().add(new THREE.Vector3(0, 1.2, 0)),
              text: eRes.defeated ? `🌀 -${dmg} 虚空湮灭!` : `🌀 -${dmg} 引力坍缩`,
              color: '#d47aff',
              crit: true,
              life: 0,
              maxLife: 1.35,
            });
          }
        }
      }
      if (hits > 0) this.onHitMarker?.(true, totalCoins, Math.round(bestDist));
      return true;
    }

    return false;
  }

  private requestFpvPointerLock(): void {
    try {
      const req = this.webglCanvas.requestPointerLock?.() as unknown as Promise<void> | undefined;
      if (req && typeof req.catch === 'function') {
        req.catch(() => {
          // Graceful fallback: hover mouse-follow & drag still work even if browser blocks pointer lock
        });
      }
    } catch {
      // Ignore if pointer lock is unsupported in this browser/webview
    }
  }

  private applyFpvLookDelta(rawDx: number, rawDy: number, trackDrag = false): void {
    const dx = Math.max(-72, Math.min(72, rawDx));
    const dy = Math.max(-72, Math.min(72, rawDy));
    if (trackDrag) this.dragMovedDist += Math.hypot(dx, dy);
    const baseSens = this.isScoped ? 0.00072 : 0.0023;
    const sens = baseSens * this.lookSensitivity;
    const ySign = this.invertLookY ? 1 : -1;
    this.fpvYawTarget -= dx * sens;
    this.fpvPitchTarget = Math.max(
      -0.82,
      Math.min(0.74, this.fpvPitchTarget + ySign * dy * (sens * 0.84)),
    );
  }

  public setFirstPerson(enabled: boolean): void {
    if (this.isFirstPerson === enabled) return;
    this.isFirstPerson = enabled;

    if (enabled) {
      this.savedThirdPersonPos.copy(this.camera.position);
      this.savedThirdPersonTarget.copy(this.controls.target);
      this.controls.enabled = false;
      this.isLerpingCamera = false;
      this.playerRig.group.visible = false;
      this.fpvYaw = this.hasPlayerMoved ? this.playerYaw : Math.PI - 0.14;
      this.fpvPitch = -0.05;
      this.fpvYawTarget = this.fpvYaw;
      this.fpvPitchTarget = this.fpvPitch;
      this.lastHoverPos = null;
      this.requestFpvPointerLock();
    } else {
      if (this.isScoped) this.setSniperScope(false);
      this.isDraggingFpv = false;
      this.lastHoverPos = null;
      if (document.pointerLockElement === this.webglCanvas) {
        try {
          document.exitPointerLock?.();
        } catch {
          // ignore
        }
      }
      this.playerRig.group.visible = true;
      this.controls.enabled = true;
      if (this.currentPreset === 'follow') {
        const gy = getGroundHeight(this.playerPos.x, this.playerPos.z);
        this.lerpTargetLook.set(this.playerPos.x, gy + 1.0, this.playerPos.z);
        this.lerpTargetPos.set(this.playerPos.x - 0.6, gy + 13.6, this.playerPos.z + 18.8);
      } else {
        this.lerpTargetPos.copy(this.savedThirdPersonPos);
        this.lerpTargetLook.copy(this.savedThirdPersonTarget);
      }
      this.isLerpingCamera = true;
    }

    this.onFpvChange?.(this.isFirstPerson);
  }

  public toggleFirstPerson(): boolean {
    this.setFirstPerson(!this.isFirstPerson);
    return this.isFirstPerson;
  }

  public cycleCameraPreset(): string {
    if (this.isFirstPerson) {
      this.setFirstPerson(false);
    }
    const order: CameraPreset[] = ['follow', 'overview', 'ocean', 'pond', 'cafe', 'garden'];
    const idx = order.indexOf(this.currentPreset);
    this.currentPreset = order[(idx + 1) % order.length];
    const preset = CAMERA_PRESETS[this.currentPreset];
    if (this.currentPreset === 'follow') {
      const gy = getGroundHeight(this.playerPos.x, this.playerPos.z);
      this.lerpTargetLook.set(this.playerPos.x, gy + 1.0, this.playerPos.z);
      this.lerpTargetPos.set(this.playerPos.x - 0.6, gy + 13.6, this.playerPos.z + 18.8);
    } else {
      this.lerpTargetPos.set(...preset.pos);
      this.lerpTargetLook.set(...preset.target);
    }
    this.isLerpingCamera = true;
    return preset.label;
  }

  public triggerNearbyInteraction(): boolean {
    if (!this.currentNearbyPrompt) return false;
    this.engine.audio.unlock();
    this.playerHop = 1;
    this.currentNearbyPrompt.action();
    return true;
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
    const list: THREE.Object3D[] = [
      this.cafeRig.hitBox,
      ...this.livingProps.hitBoxes,
      ...this.oceanCoast.hitBoxes,
      ...this.foraging.getActiveHitBoxes(),
    ];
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

  private bindInputEvents(): void {
    // Keyboard movement + Shift sprint + 1-5 hotbar + F sniper scope + E/Space interaction + V/Escape FPV toggle
    window.addEventListener('keydown', (e) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      const lowerKey = (e.key || '').toLowerCase();
      if (e.key === '1') {
        this.setHotbarItem('hand');
        return;
      } else if (e.key === '2') {
        this.setHotbarItem('rod');
        return;
      } else if (e.key === '3') {
        this.setHotbarItem('sniper');
        return;
      } else if (e.key === '4') {
        this.setHotbarItem('rifle');
        return;
      } else if (e.key === '5') {
        this.setHotbarItem('pistol');
        return;
      } else if (e.key === '6') {
        this.setHotbarItem('shotgun');
        return;
      } else if (e.key === '7') {
        this.setHotbarItem('smg');
        return;
      } else if (e.key === '8') {
        this.setHotbarItem('knife');
        return;
      } else if (e.code === 'KeyR' || lowerKey === 'r') {
        if (this.isWeaponEquipped()) {
          e.preventDefault();
          this.startReload();
        }
        return;
      } else if (e.code === 'KeyF' || lowerKey === 'f') {
        if (this.activeHotbarItem === 'knife') {
          e.preventDefault();
          this.inspectKnife();
        } else if (this.activeHotbarItem === 'sniper' || this.isScoped) {
          e.preventDefault();
          this.toggleSniperScope();
        }
        return;
      }

      if (
        [
          'KeyW',
          'KeyA',
          'KeyS',
          'KeyD',
          'ArrowUp',
          'ArrowDown',
          'ArrowLeft',
          'ArrowRight',
          'ShiftLeft',
          'ShiftRight',
        ].includes(e.code)
      ) {
        this.keysPressed.add(e.code);
        if (e.code !== 'ShiftLeft' && e.code !== 'ShiftRight') {
          this.walkDestination = null;
          this.playerRig.walkTargetRing.visible = false;
        }
      } else if (!this.fishingVisual.active && (e.code === 'Space' || e.key === ' ')) {
        e.preventDefault();
        this.triggerJump();
      } else if (!this.fishingVisual.active && (e.code === 'KeyE' || lowerKey === 'e')) {
        if (this.currentNearbyPrompt) {
          e.preventDefault();
          this.triggerNearbyInteraction();
        } else if (this.activeHotbarItem === 'rod') {
          const nearOcean = this.playerPos.z > 25.5 || this.activeVehicle === 'boat';
          const nearPond = Math.hypot(this.playerPos.x - 19.6, this.playerPos.z - 6.4) < 11.5;
          if (nearOcean || nearPond) {
            e.preventDefault();
            this.onStartFishing?.(nearOcean ? 'saltwater' : 'freshwater');
          }
        }
      } else if (!this.fishingVisual.active && (e.code === 'KeyB' || lowerKey === 'b')) {
        e.preventDefault();
        this.toggleVehicle();
      } else if (!this.fishingVisual.active && (e.code === 'KeyG' || lowerKey === 'g')) {
        e.preventDefault();
        this.triggerEmote('wave');
      } else if (!this.fishingVisual.active && (e.code === 'KeyH' || lowerKey === 'h')) {
        e.preventDefault();
        this.triggerEmote('cheer');
      } else if (!this.fishingVisual.active && (e.code === 'KeyJ' || lowerKey === 'j')) {
        e.preventDefault();
        this.triggerEmote('dance');
      } else if (!this.fishingVisual.active && (e.code === 'KeyK' || lowerKey === 'k')) {
        e.preventDefault();
        this.triggerEmote('backflip');
      } else if (!this.fishingVisual.active && (e.code === 'KeyL' || lowerKey === 'l')) {
        e.preventDefault();
        this.triggerEmote('meditate');
      } else if (!this.fishingVisual.active && (e.code === 'KeyN' || lowerKey === 'n')) {
        e.preventDefault();
        this.triggerEmote('bow');
      } else if (!this.fishingVisual.active && (e.code === 'KeyQ' || lowerKey === 'q')) {
        e.preventDefault();
        this.castSkill('dash');
      } else if (!this.fishingVisual.active && (e.code === 'KeyC' || lowerKey === 'c')) {
        e.preventDefault();
        this.castSkill('whirlwind');
      } else if (!this.fishingVisual.active && (e.code === 'KeyX' || lowerKey === 'x')) {
        e.preventDefault();
        this.castSkill('heal_nova');
      } else if (!this.fishingVisual.active && (e.code === 'KeyZ' || lowerKey === 'z')) {
        e.preventDefault();
        this.castSkill('thunder_storm');
      } else if (!this.fishingVisual.active && (e.code === 'KeyT' || lowerKey === 't')) {
        e.preventDefault();
        this.castSkill('meteor');
      } else if (!this.fishingVisual.active && (e.code === 'KeyU' || lowerKey === 'u')) {
        e.preventDefault();
        this.castSkill('blade_domain');
      } else if (!this.fishingVisual.active && (e.code === 'KeyY' || lowerKey === 'y')) {
        e.preventDefault();
        this.castSkill('frost_nova');
      } else if (!this.fishingVisual.active && (e.code === 'KeyO' || lowerKey === 'o')) {
        e.preventDefault();
        this.castSkill('void_singularity');
      } else if (e.code === 'KeyV' || lowerKey === 'v') {
        e.preventDefault();
        this.engine.audio.unlock();
        this.engine.audio.playSparkle();
        this.toggleFirstPerson();
      } else if ((e.code === 'Escape' || e.key === 'Escape') && (this.isScoped || this.isFirstPerson)) {
        if (this.isScoped) this.setSniperScope(false);
        else if (!this.isPointerLocked) this.setFirstPerson(false);
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keysPressed.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keysPressed.clear();
      this.isDraggingFpv = false;
      this.isTriggerHeld = false;
      this.lastHoverPos = null;
    });

    document.addEventListener('pointerlockchange', () => {
      this.isPointerLocked = document.pointerLockElement === this.webglCanvas;
      this.lastHoverPos = null;
      this.webglCanvas.style.cursor = this.isPointerLocked
        ? 'none'
        : this.isFirstPerson
          ? 'crosshair'
          : 'grab';
    });

    // Pointer-locked 360° mouse look in First-Person View (no button hold required!)
    document.addEventListener('mousemove', (e) => {
      if (this.isFirstPerson && this.isPointerLocked) {
        this.applyFpvLookDelta(e.movementX || 0, e.movementY || 0, false);
      }
    });

    // v24.0 Always suppress browser context menu on game canvas & during pointer lock
    const suppressContextMenu = (e: MouseEvent) => {
      if (this.isPointerLocked || e.target === this.webglCanvas) {
        e.preventDefault();
      }
    };
    this.webglCanvas.addEventListener('contextmenu', suppressContextMenu);
    window.addEventListener('contextmenu', suppressContextMenu);

    const handleRightClickDown = (e: PointerEvent | MouseEvent) => {
      e.preventDefault();
      if (this.activeHotbarItem === 'knife') {
        this.slashKnife(true);
      } else if (this.activeHotbarItem === 'sniper' || this.isScoped) {
        this.toggleSniperScope();
      } else if (this.isWeaponEquipped()) {
        // Tactical ADS Aim-Down-Sights Zoom while holding right-click on rifle/pistol/shotgun/smg!
        this.camera.fov = 31;
        this.camera.updateProjectionMatrix();
        this.engine.audio.playDryFire();
      } else if (this.currentNearbyPrompt) {
        this.currentNearbyPrompt.action();
      }
    };

    // Listen on window when pointer-locked (because pointerlock events target document/canvas)
    this.webglCanvas.addEventListener('pointerdown', (e) => {
      if (e.button === 2) {
        handleRightClickDown(e);
        return;
      }
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
      this.dragMovedDist = 0;
      if (this.isFirstPerson) {
        if (e.pointerType === 'mouse' && !this.isPointerLocked) {
          this.requestFpvPointerLock();
        }
        if ((this.isWeaponEquipped() || this.isKnifeEquipped()) && e.button === 0) {
          // Hold left-click for continuous full-auto fire or continuous melee slash!
          this.isTriggerHeld = true;
          this.fireActiveWeapon();
        }
        this.isDraggingFpv = true;
        this.lastDragPos = { x: e.clientX, y: e.clientY };
        this.webglCanvas.style.cursor = this.isPointerLocked ? 'none' : 'crosshair';
      }
    });

    window.addEventListener('pointerdown', (e) => {
      if (this.isPointerLocked && e.button === 2 && e.target !== this.webglCanvas) {
        handleRightClickDown(e);
      }
    });

    window.addEventListener('pointerup', (e) => {
      if (e.button === 2) {
        // Release ADS zoom cleanly if not in sniper scope
        if (!this.isScoped && this.camera.fov !== 42) {
          this.camera.fov = 42;
          this.camera.updateProjectionMatrix();
        }
        return;
      }
      const wasAutoFiring = this.isTriggerHeld;
      this.isTriggerHeld = false;
      if (this.isDraggingFpv) {
        this.isDraggingFpv = false;
        this.webglCanvas.style.cursor = this.isPointerLocked
          ? 'none'
          : this.isFirstPerson
            ? 'crosshair'
            : 'grab';
      }
      if (wasAutoFiring) return;
      if (!this.isPointerLocked && e.target !== this.webglCanvas) return;
      if (!this.isPointerLocked) {
        const dist = Math.hypot(
          e.clientX - this.pointerDownPos.x,
          e.clientY - this.pointerDownPos.y,
        );
        if (dist > 5 || this.dragMovedDist > 6) return;
      }
      this.handleCanvasTap(e.clientX, e.clientY);
    });

    this.webglCanvas.addEventListener('pointerleave', () => {
      this.lastHoverPos = null;
    });

    this.webglCanvas.addEventListener('pointermove', (e) => {
      if (this.isFirstPerson) {
        if (this.isPointerLocked) return; // handled by document mousemove with movementX/Y
        if (this.isDraggingFpv) {
          const rawDx = e.clientX - this.lastDragPos.x;
          const rawDy = e.clientY - this.lastDragPos.y;
          this.lastDragPos = { x: e.clientX, y: e.clientY };
          this.lastHoverPos = { x: e.clientX, y: e.clientY };
          this.applyFpvLookDelta(rawDx, rawDy, true);
          return;
        }
        // Seamless hover mouse-follow fallback when pointer isn't locked yet
        if (e.pointerType === 'mouse') {
          if (this.lastHoverPos) {
            const rawDx = e.clientX - this.lastHoverPos.x;
            const rawDy = e.clientY - this.lastHoverPos.y;
            this.applyFpvLookDelta(rawDx, rawDy, false);
          }
          this.lastHoverPos = { x: e.clientX, y: e.clientY };
          this.webglCanvas.style.cursor = 'crosshair';
          return;
        }
      }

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

  private spawn3DBurst(pos: THREE.Vector3, colorHex: number, count = 7): void {
    const mat = new THREE.MeshBasicMaterial({ color: colorHex });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this.sharedBurstGeo, mat);
      m.position.copy(pos);
      const a = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 1.4 + Math.random() * 1.8;
      this.scene.add(m);
      this.burstParticles3D.push({
        mesh: m,
        vx: Math.cos(a) * spd,
        vy: 2.2 + Math.random() * 1.8,
        vz: Math.sin(a) * spd,
        life: 0,
        maxLife: 0.65 + Math.random() * 0.35,
      });
    }
  }

  private facePlayerToward(tx: number, tz: number): void {
    const dx = tx - this.playerPos.x;
    const dz = tz - this.playerPos.z;
    if (Math.hypot(dx, dz) > 0.1) {
      this.playerYaw = Math.atan2(dx, dz);
    }
  }

  private handleCanvasTap(clientX: number, clientY: number): void {
    const ndc = this.getNDC(clientX, clientY);

    // If holding a firearm in First-Person View, left-click fires straight down the crosshair!
    if (this.isWeaponEquipped() && this.isFirstPerson) {
      this.fireActiveWeapon(new THREE.Vector2(0, 0));
      return;
    }

    this.raycaster.setFromCamera(ndc, this.camera);

    // If holding a firearm in 3rd-person and clicking a shooting target, fire straight at it!
    if (this.isWeaponEquipped()) {
      const targetHits = this.raycaster.intersectObjects(this.shootingRange.getShootableMeshes(), false);
      if (targetHits.length > 0) {
        this.facePlayerToward(targetHits[0].point.x, targetHits[0].point.z);
        this.fireActiveWeapon(ndc);
        return;
      }
    }

    const hits = this.raycaster.intersectObjects(this.getInteractiveTargets(), false);
    if (hits.length > 0) {
      const hit = hits[0];
      const data = hit.object.userData as {
        kind?: string;
        id?: string;
        landmarkId?: ValleyLandmarkId;
        spotId?: number;
        uid?: number;
        wx?: number;
        wy?: number;
      };

      this.facePlayerToward(hit.point.x, hit.point.z);
      this.playerHop = 0.8;

      if (data.kind === 'forage' && data.spotId !== undefined) {
        const harvested = this.foraging.harvestSpot(data.spotId);
        if (harvested) {
          this.engine.collectForageItem(harvested.kind);
          this.spawn3DBurst(new THREE.Vector3(harvested.x, 1.0, harvested.z), 0xffe485, 10);
        }
        return;
      }

      if (data.kind === 'landmark' && data.landmarkId) {
        if (data.landmarkId === 'koi') {
          this.onStartFishing?.('freshwater');
          return;
        }
        if (data.landmarkId === 'ocean_pier') {
          this.onStartFishing?.('saltwater');
          return;
        }
        const def = VALLEY_LANDMARKS.find((l) => l.id === data.landmarkId);
        if (def && this.engine.interactValleyLandmark(def.id)) {
          this.livingProps.triggerReaction(def.id);
          this.spawn3DBurst(new THREE.Vector3(def.x, 1.8, def.z), def.burstColor, 12);
        }
        return;
      }

      if (data.kind === 'specialGuest' && this.engine.specialGuest) {
        this.spawn3DBurst(hit.point.clone().add(new THREE.Vector3(0, 0.8, 0)), 0xffe07d, 10);
        this.engine.handleWorldClick(this.engine.specialGuest.x, this.engine.specialGuest.y - 20);
        return;
      }
      if (data.kind === 'collectible' && data.uid !== undefined) {
        const col = this.engine.collectibles.find((c) => c.id === data.uid);
        if (col) {
          this.spawn3DBurst(hit.point, 0xffe680, 8);
          this.engine.handleWorldClick(col.x, col.y);
          return;
        }
      }
      if (data.kind === 'cat' && data.id) {
        this.engine.audio.unlock();
        this.spawn3DBurst(hit.point.clone().add(new THREE.Vector3(0, 0.5, 0)), 0xf27d87, 7);
        this.engine.petCatById(data.id);
        return;
      }
      if (data.kind === 'visitor' && data.uid !== undefined) {
        const v = this.engine.visitors.find((x) => x.uid === data.uid);
        if (v) {
          this.spawn3DBurst(hit.point.clone().add(new THREE.Vector3(0, 0.6, 0)), 0xf5c969, 7);
          this.engine.handleWorldClick(v.x, v.y - 24);
          return;
        }
      }
      if (data.kind === 'plot' && data.wx !== undefined && data.wy !== undefined) {
        this.spawn3DBurst(hit.point.clone().add(new THREE.Vector3(0, 0.4, 0)), 0x76c7e3, 7);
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
        this.spawn3DBurst(hit.point.clone().add(new THREE.Vector3(0, 0.4, 0)), 0xfff5dc, 5);
        this.engine.handleWorldClick(clampedX, clampedY);
        return;
      }
    }

    // Clicked open meadow/patio -> walk our barista avatar smoothly to that spot!
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const pt = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(groundPlane, pt)) {
      const safe = resolveWorldCollision(pt.x, pt.z, 0.58);
      const gy = getGroundHeight(safe.x, safe.z);
      this.walkDestination = new THREE.Vector3(safe.x, gy, safe.z);
      this.playerRig.walkTargetRing.position.set(safe.x, gy + 0.05, safe.z);
      this.playerRig.walkTargetRing.visible = true;
      this.engine.audio.unlock();
    }
  }

  public capturePolaroidDataUrl(): string {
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

    // Update playable barista character movement & collision first!
    this.updatePlayer(safeDt);

    // Smooth FOV transition (18° 4× Sniper Scope vs 58° immersive FPV vs 42° scenic 3rd-person)
    const targetFov = this.isFirstPerson ? (this.isScoped ? 18 : 58) : 42;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, safeDt * 10.5);
      this.camera.updateProjectionMatrix();
    }
    if (this.fireCooldown > 0) {
      this.fireCooldown = Math.max(0, this.fireCooldown - safeDt);
    }
    if (this.isTriggerHeld && (this.isWeaponEquipped() || this.isKnifeEquipped()) && this.fireCooldown <= 0) {
      this.fireActiveWeapon();
    }

    const playerGroundY = getGroundHeight(this.playerPos.x, this.playerPos.z);

    if (this.isFirstPerson) {
      // Smooth exponential look damping removes pointer jitter while staying crisp & responsive
      const lookSmooth = 1 - Math.exp(-20 * safeDt);
      this.fpvYaw += (this.fpvYawTarget - this.fpvYaw) * lookSmooth;
      this.fpvPitch += (this.fpvPitchTarget - this.fpvPitch) * lookSmooth;
      this.playerYaw = this.fpvYaw;

      const hopY = Math.sin(this.playerHop * Math.PI) * 0.35;
      const headBob =
        this.playerWalkPhase > 0 && this.isPlayerGrounded
          ? Math.abs(Math.sin(this.playerWalkPhase)) * 0.055
          : Math.sin(this.elapsed * 2) * 0.01;
      const eyeY = playerGroundY + 1.62 + this.playerJumpY + hopY + (this.isScoped ? 0 : headBob);

      this.camera.position.lerp(
        new THREE.Vector3(this.playerPos.x, eyeY, this.playerPos.z),
        Math.min(1, safeDt * 18),
      );
      const swayYaw = this.isScoped ? Math.sin(this.elapsed * 1.35) * 0.0018 : 0;
      const swayPitch = this.isScoped ? Math.cos(this.elapsed * 0.95) * 0.0014 : 0;
      const lookDir = new THREE.Vector3(
        Math.sin(this.fpvYaw + swayYaw) * Math.cos(this.fpvPitch + swayPitch),
        Math.sin(this.fpvPitch + swayPitch),
        Math.cos(this.fpvYaw + swayYaw) * Math.cos(this.fpvPitch + swayPitch),
      );
      this.camera.lookAt(this.camera.position.clone().add(lookDir));

      // Check center gaze for range targets OR interactive cozy props
      this.raycaster.setFromCamera(new THREE.Vector2(0, 0), this.camera);
      if (this.isWeaponEquipped()) {
        const rangeHits = this.raycaster.intersectObjects(
          [...this.shootingRange.getShootableMeshes(), ...this.enemies.hitMeshes],
          false,
        );
        this.isGazingInteractive = rangeHits.length > 0;
        this.currentAimRangeMeters =
          rangeHits.length > 0 ? Math.round(rangeHits[0].distance) : 0;
      } else {
        const gazeHits = this.raycaster.intersectObjects(this.getInteractiveTargets(), false);
        this.isGazingInteractive = gazeHits.length > 0 && gazeHits[0].distance < 10;
        this.currentAimRangeMeters = 0;
      }
    } else {
      this.isGazingInteractive = false;
      this.currentAimRangeMeters = 0;
      if (this.isLerpingCamera) {
        this.camera.position.lerp(this.lerpTargetPos, Math.min(1, safeDt * 5.2));
        this.controls.target.lerp(this.lerpTargetLook, Math.min(1, safeDt * 5.2));
        if (this.camera.position.distanceTo(this.lerpTargetPos) < 0.08) {
          this.isLerpingCamera = false;
        }
      } else if (this.currentPreset === 'follow') {
        const followY = this.activeVehicle !== 'none' ? this.playerPos.y + 0.8 : playerGroundY + 1.0;
        const desiredTarget = new THREE.Vector3(this.playerPos.x, followY, this.playerPos.z);
        const delta = desiredTarget.clone().sub(this.controls.target);
        const step = delta.multiplyScalar(Math.min(1, safeDt * 6.5));
        this.controls.target.add(step);
        this.camera.position.add(step);
      }
      this.controls.update();
    }

    this.syncAtmosphere(safeDt);
    this.oceanCoast.update(this.elapsed, safeDt, PHASE_LIGHTING[this.engine.getTimePhase()].warmLights);
    this.livingProps.update(this.elapsed, safeDt, this.engine.getTimePhase());
    this.foraging.update(this.elapsed, safeDt);
    this.wildlife.update(safeDt, this.elapsed);
    this.vehicles.update(this.elapsed, safeDt, this.activeVehicle);
    this.enemies.update(
      this.elapsed,
      safeDt,
      this.playerPos.x,
      this.playerPos.z,
      this.activeVehicle === 'boat',
      (dmg, attacker) => this.damagePlayer(dmg, attacker),
    );
    this.skillVfx.update(safeDt);
    if (this.battleFuryTimer > 0) {
      this.battleFuryTimer = Math.max(0, this.battleFuryTimer - safeDt);
    }
    for (const sk of ['dash', 'whirlwind', 'heal_nova', 'thunder_storm', 'meteor', 'blade_domain', 'frost_nova', 'void_singularity'] as SkillId[]) {
      if (this.skillCooldowns[sk] > 0) {
        this.skillCooldowns[sk] = Math.max(0, this.skillCooldowns[sk] - safeDt);
      }
    }
    // Smooth out-of-combat player HP regeneration & hurt vignette decay
    if (this.pirateChestCooldown > 0) {
      this.pirateChestCooldown = Math.max(0, this.pirateChestCooldown - safeDt);
    }
    if (this.playerHurtFlash > 0) {
      this.playerHurtFlash = Math.max(0, this.playerHurtFlash - safeDt * 1.4);
    }
    if (this.playerRegenDelay > 0) {
      this.playerRegenDelay = Math.max(0, this.playerRegenDelay - safeDt);
    } else {
      const maxHp = this.engine.getMaxPlayerHp();
      if (this.playerHp < maxHp) {
        this.playerHp = Math.min(maxHp, this.playerHp + safeDt * 5.5);
      }
    }
    this.shootingRange.update(this.elapsed, safeDt);
    if (this.reloadingWeapon && this.reloadTimer > 0) {
      this.reloadTimer -= safeDt;
      if (this.reloadTimer <= 0) {
        const w = this.reloadingWeapon;
        const stats = this.engine.getWeaponStats(w);
        this.ammoInMag[w] = stats.magSize;
        this.reloadingWeapon = null;
        this.reloadTimer = 0;
        this.engine.audio.playReloadDone();
      }
    }
    for (let i = this.damagePopups3D.length - 1; i >= 0; i--) {
      const dp = this.damagePopups3D[i];
      dp.life += safeDt;
      dp.pos.y += safeDt * 1.45;
      if (dp.life >= dp.maxLife) this.damagePopups3D.splice(i, 1);
    }
    const reloadProg = this.getAmmoState().reloadProgress;
    this.fpvWeapons.update(safeDt, this.isFirstPerson, this.isScoped, this.playerWalkPhase > 0, reloadProg);
    if (this.fishingVisual.active) {
      const dip = this.fishingVisual.biting
        ? -0.09 + Math.sin(this.elapsed * 26) * 0.045
        : Math.sin(this.elapsed * 3.6) * 0.025;
      this.fishingBobber.position.y = 0.17 + dip;
      const ring = this.fishingBobber.children[2];
      if (ring) {
        const s = this.fishingVisual.biting
          ? 1.15 + Math.sin(this.elapsed * 18) * 0.35
          : 0.9 + Math.sin(this.elapsed * 4) * 0.15;
        ring.scale.setScalar(s);
      }
    }
    this.syncUpgradesAndPlots(safeDt);
    this.syncCats(safeDt);
    this.syncVisitors(safeDt);
    this.syncSpecialGuest();
    this.syncCollectibles();
    this.updateWeatherParticles(safeDt);
    this.updateBurstParticles3D(safeDt);
    this.updateNearbyPrompt();

    this.renderer.render(this.scene, this.camera);
    this.renderOverlay2D();
    this.renderMinimap();
  }

  private updatePlayer(dt: number): void {
    // 1. Determine movement intent from Virtual Analog Joystick + WASD / Arrow keys (camera-relative!)
    let inputForward = this.joyInputY;
    let inputRight = this.joyInputX;
    if (this.keysPressed.has('KeyW') || this.keysPressed.has('ArrowUp')) inputForward += 1;
    if (this.keysPressed.has('KeyS') || this.keysPressed.has('ArrowDown')) inputForward -= 1;
    if (this.keysPressed.has('KeyD') || this.keysPressed.has('ArrowRight')) inputRight += 1;
    if (this.keysPressed.has('KeyA') || this.keysPressed.has('ArrowLeft')) inputRight -= 1;

    // v14.0 Vehicle Driving Mode (Boat on open ocean OR Island Off-Road Car on land!)
    if (this.activeVehicle !== 'none') {
      const throttle = Math.max(-1, Math.min(1, inputForward));
      const steer = Math.max(-1, Math.min(1, inputRight));
      const state = this.vehicles.drive(
        this.activeVehicle,
        throttle,
        steer,
        dt,
        this.engine.getBoatEngineLevel(),
      );
      this.playerPos.set(
        state.x,
        state.y + (this.activeVehicle === 'boat' ? 0.55 : 0.7),
        state.z,
      );
      this.playerYaw = state.heading;
      this.playerWalkPhase = 0;
      this.playerJumpY = 0;
      this.playerVelY = 0;
      this.isPlayerGrounded = true;
      this.playerRig.group.visible = false;
      return;
    }

    const isSprinting =
      this.sprintToggled ||
      this.keysPressed.has('ShiftLeft') ||
      this.keysPressed.has('ShiftRight');

    const knifeSpeedMult =
      this.activeHotbarItem === 'knife'
        ? 1 + getKnifeModelDef(this.engine.getEquippedKnife()).speedBonus
        : 1;
    const walkSpeed = (this.isFirstPerson ? 5.2 : 5.6) * this.engine.getMoveSpeedMultiplier() * knifeSpeedMult;
    const runSpeed = walkSpeed * 1.62;
    const targetSpeed = isSprinting ? runSpeed : walkSpeed;
    const rawLen = Math.hypot(inputForward, inputRight);

    let desiredVx = 0;
    let desiredVz = 0;

    if (rawLen > 0.04) {
      const camForward = this.isFirstPerson
        ? new THREE.Vector3(Math.sin(this.fpvYaw), 0, Math.cos(this.fpvYaw))
        : new THREE.Vector3();
      if (!this.isFirstPerson) {
        this.camera.getWorldDirection(camForward);
        camForward.y = 0;
        if (camForward.lengthSq() < 0.001) camForward.set(0, 0, -1);
      }
      camForward.normalize();
      const camRight = new THREE.Vector3(-camForward.z, 0, camForward.x);

      const mag = Math.min(1, rawLen);
      const moveVec = camForward
        .multiplyScalar(inputForward / rawLen)
        .add(camRight.multiplyScalar(inputRight / rawLen));
      if (moveVec.lengthSq() > 0.001) {
        moveVec.normalize();
        desiredVx = moveVec.x * targetSpeed * mag;
        desiredVz = moveVec.z * targetSpeed * mag;
      }
    } else if (this.walkDestination) {
      const dx = this.walkDestination.x - this.playerPos.x;
      const dz = this.walkDestination.z - this.playerPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.28) {
        this.walkDestination = null;
        this.playerRig.walkTargetRing.visible = false;
      } else {
        const arrivalSpeed = Math.min(targetSpeed, dist * 3.8 + 0.9);
        desiredVx = (dx / dist) * arrivalSpeed;
        desiredVz = (dz / dist) * arrivalSpeed;
      }
    }

    // Smooth weighted acceleration & deceleration so starts/stops feel natural & physical
    const hasIntent = Math.hypot(desiredVx, desiredVz) > 0.05;
    const accelRate = hasIntent ? 11.5 : 14.0;
    const velLerp = 1 - Math.exp(-accelRate * dt);
    this.playerVelX += (desiredVx - this.playerVelX) * velLerp;
    this.playerVelZ += (desiredVz - this.playerVelZ) * velLerp;

    const moveX = this.playerVelX * dt;
    const moveZ = this.playerVelZ * dt;
    const prevX = this.playerPos.x;
    const prevZ = this.playerPos.z;

    if (Math.hypot(moveX, moveZ) > 0.0005) {
      this.hasPlayerMoved = true;
      const nextSafe = resolveWorldCollision(
        this.playerPos.x + moveX,
        this.playerPos.z + moveZ,
        0.58,
      );
      this.playerPos.x = nextSafe.x;
      this.playerPos.z = nextSafe.z;
    }

    const actualDx = this.playerPos.x - prevX;
    const actualDz = this.playerPos.z - prevZ;
    const actualSpeed = Math.hypot(actualDx, actualDz) / Math.max(0.001, dt);
    const isMoving = actualSpeed > 0.22;

    if (isMoving) {
      if (!this.isFirstPerson) {
        const targetYaw = Math.atan2(actualDx, actualDz);
        const prevYaw = this.playerYaw;
        this.playerYaw = lerpAngle(this.playerYaw, targetYaw, Math.min(1, dt * 11));
        let yawDiff = ((this.playerYaw - prevYaw + Math.PI) % (Math.PI * 2)) - Math.PI;
        if (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
        const targetBank = Math.max(-0.14, Math.min(0.14, -yawDiff * 2.4));
        this.playerBank += (targetBank - this.playerBank) * Math.min(1, dt * 9);
      } else {
        this.playerYaw = this.fpvYaw;
        this.playerBank += (0 - this.playerBank) * Math.min(1, dt * 10);
      }
      this.playerWalkPhase += dt * (isSprinting ? 13.5 : 8.2 + Math.min(1, actualSpeed / walkSpeed) * 3.8);
      if (this.isPlayerGrounded) {
        const stepIdx = Math.floor(this.playerWalkPhase / Math.PI);
        if (stepIdx !== this.lastStepIndex) {
          this.lastStepIndex = stepIdx;
          this.engine.audio.playFootstep(isSprinting);
        }
      }
      if (this.playerEmote) {
        this.playerEmote = null;
        this.playerEmoteTimer = 0;
      }
    } else {
      this.playerWalkPhase = 0;
      this.lastStepIndex = 0;
      this.playerBank += (0 - this.playerBank) * Math.min(1, dt * 10);
    }

    if (this.shootComboTimer > 0) {
      this.shootComboTimer -= dt;
      if (this.shootComboTimer <= 0) this.shootCombo = 0;
    }

    if (this.playerEmoteTimer > 0) {
      this.playerEmoteTimer -= dt;
      if (this.playerEmoteTimer <= 0) this.playerEmote = null;
    }

    if (this.playerHop > 0) {
      this.playerHop = Math.max(0, this.playerHop - dt * 3.8);
    }

    // Vertical jump arc & gravity physics (with 0.12s coyote time + landing dust & SFX)
    const GRAVITY = 21.5;
    const wasAirborne = !this.isPlayerGrounded;
    if (!this.isPlayerGrounded || this.playerJumpY > 0 || this.playerVelY > 0) {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
      this.playerVelY -= GRAVITY * dt;
      this.playerJumpY += this.playerVelY * dt;
      if (this.playerJumpY <= 0) {
        this.playerJumpY = 0;
        this.playerVelY = 0;
        this.isPlayerGrounded = true;
        if (wasAirborne) {
          this.engine.audio.playLand();
          this.spawn3DBurst(
            new THREE.Vector3(this.playerPos.x, this.playerPos.y + 0.12, this.playerPos.z),
            0xe8dfc8,
            4,
          );
        }
      }
    } else {
      this.coyoteTimer = 0.12;
    }

    // Drive real skeletal Idle / Walk / Run / Jump / Wave / Cheer crossfades matched to speed!
    const skelEmote: 'wave' | 'cheer' | 'idle' =
      this.playerEmote === 'wave'
        ? 'wave'
        : this.playerEmote === 'cheer' || this.playerEmote === 'dance'
          ? 'cheer'
          : 'idle';
    const mode: 'idle' | 'walk' | 'run' | 'jump' | 'wave' | 'cheer' =
      !this.isPlayerGrounded && this.playerJumpY > 0.06
        ? 'jump'
        : isMoving
          ? actualSpeed > walkSpeed * 1.22
            ? 'run'
            : 'walk'
          : skelEmote;
    const speedRatio = mode === 'run' ? actualSpeed / runSpeed : actualSpeed / walkSpeed;
    this.playerRig.updateLocomotion(mode, speedRatio, dt);

    // v17.0 Procedural Action Poses (Dance spin, Backflip 360°, Meditate levitate + HP regen, Bow)
    const emoteProg =
      this.playerEmote && this.playerEmoteDuration > 0
        ? Math.max(0, Math.min(1, 1 - this.playerEmoteTimer / this.playerEmoteDuration))
        : 0;
    let extraActionY = 0;
    let extraActionYaw = 0;
    let extraActionPitch = 0;
    if (this.playerEmote === 'dance') {
      extraActionYaw = emoteProg * Math.PI * 6;
      extraActionY = Math.abs(Math.sin(this.elapsed * 11)) * 0.16;
    } else if (this.playerEmote === 'backflip') {
      extraActionPitch = -emoteProg * Math.PI * 2;
    } else if (this.playerEmote === 'meditate') {
      const lev = Math.sin(Math.min(1, emoteProg * 4) * (Math.PI / 2));
      extraActionY = lev * 0.55 + Math.sin(this.elapsed * 3.2) * 0.08;
      // Passive rapid HP recovery while meditating!
      const maxHp = this.engine.getMaxPlayerHp();
      if (this.playerHp < maxHp) {
        this.playerHp = Math.min(maxHp, this.playerHp + dt * 12);
      }
    } else if (this.playerEmote === 'bow') {
      extraActionPitch = Math.sin(emoteProg * Math.PI) * 0.62;
    }

    // Smooth ground elevation across bridge, patio, gazebo & pier + vertical jump height
    const hopY = Math.sin(this.playerHop * Math.PI) * 0.42;
    const targetGroundY = getGroundHeight(this.playerPos.x, this.playerPos.z);
    this.playerPos.y += (targetGroundY - this.playerPos.y) * Math.min(1, dt * 18);

    if (this.playerRig.hasSkeletalRig) {
      // Real skeletal animation already moves knees/hips naturally — zero fake bobbing!
      this.playerRig.group.position.set(
        this.playerPos.x,
        this.playerPos.y + this.playerJumpY + hopY + extraActionY,
        this.playerPos.z,
      );
      this.playerRig.bodyPivot.rotation.x = extraActionPitch;
      this.playerRig.bodyPivot.rotation.y = this.playerYaw + extraActionYaw;
      this.playerRig.bodyPivot.rotation.z = this.playerBank;
    } else {
      // Fallback procedural animation if offline without GLB
      const stride = isMoving && this.isPlayerGrounded ? Math.sin(this.playerWalkPhase) : 0;
      const walkBob =
        isMoving && this.isPlayerGrounded
          ? Math.abs(Math.sin(this.playerWalkPhase)) * 0.12
          : Math.sin(this.elapsed * 2.4) * 0.025;
      this.playerRig.group.position.set(
        this.playerPos.x,
        this.playerPos.y + this.playerJumpY + hopY + walkBob,
        this.playerPos.z,
      );
      this.playerRig.bodyPivot.rotation.y = this.playerYaw;
      this.playerRig.bodyPivot.rotation.z = this.playerBank;
      this.playerRig.leftLeg.rotation.x = stride * 0.65;
      this.playerRig.rightLeg.rotation.x = -stride * 0.65;
      this.playerRig.leftArm.rotation.x = -stride * 0.55;
      this.playerRig.rightArm.rotation.x = stride * 0.55;
      this.playerRig.headGroup.rotation.z = isMoving ? Math.sin(this.playerWalkPhase) * 0.05 : 0;
    }

    if (this.playerRig.walkTargetRing.visible) {
      const pulse = 0.85 + Math.sin(this.elapsed * 7) * 0.2;
      this.playerRig.walkTargetRing.scale.setScalar(pulse);
    }
  }

  private updateNearbyPrompt(): void {
    let best: { dist: number; prompt: NearbyPrompt } | null = null;
    const consider = (dist: number, label: string, action: () => void) => {
      if (dist <= 3.6 && (!best || dist < best.dist)) {
        best = { dist, prompt: { label, action } };
      }
    };

    // 0. Wild Valley Foraging Spots (Mushrooms, Blueberries, Honeycomb, Golden Pinecones)
    for (const spot of this.foraging.spots) {
      if (!spot.available) continue;
      const d = Math.hypot(this.playerPos.x - spot.x, this.playerPos.z - spot.z);
      if (d <= 3.2) {
        const def = FORAGE_DEFS[spot.kind];
        consider(d * 0.72, `采集 ${def.name} ${def.icon}`, () => {
          this.facePlayerToward(spot.x, spot.z);
          const harvested = this.foraging.harvestSpot(spot.id);
          if (harvested) {
            this.engine.collectForageItem(harvested.kind);
            this.spawn3DBurst(new THREE.Vector3(harvested.x, 1.0, harvested.z), 0xffe485, 10);
          }
        });
      }
    }

    // 1. Special VIP guest
    if (this.engine.specialGuest && this.engine.specialGuest.state === 'waiting') {
      const g = this.engine.specialGuest;
      const gp = simTo3D(g.x, g.y, 0);
      const d = Math.hypot(this.playerPos.x - gp.x, this.playerPos.z - gp.z);
      const def = SPECIAL_GUESTS[g.id];
      consider(d - 0.6, `接待 ${def.name} ${def.icon}`, () => {
        this.facePlayerToward(gp.x, gp.z);
        this.spawn3DBurst(new THREE.Vector3(gp.x, 1.4, gp.z), 0xffe07d, 10);
        this.engine.handleWorldClick(g.x, g.y - 20);
      });
    }

    // 2. Cats
    for (const cat of this.engine.cats) {
      const cp = this.catVisualPos.get(cat.id);
      if (!cp) continue;
      const d = Math.hypot(this.playerPos.x - cp.x, this.playerPos.z - cp.z);
      const name = this.engine.getCatDisplayName(cat.id);
      consider(d, `摸摸${name} 💖`, () => {
        this.facePlayerToward(cp.x, cp.z);
        this.spawn3DBurst(new THREE.Vector3(cp.x, 1.2, cp.z), 0xf27d87, 7);
        this.engine.petCatById(cat.id);
      });
    }

    // 3. Waiting visitors
    for (const v of this.engine.visitors) {
      if (v.state !== 'waiting') continue;
      const vp = simTo3D(v.x, v.y, 0);
      const d = Math.hypot(this.playerPos.x - vp.x, this.playerPos.z - vp.z);
      consider(d, `招待 ${v.name} ☕`, () => {
        this.facePlayerToward(vp.x, vp.z);
        this.spawn3DBurst(new THREE.Vector3(vp.x, 1.4, vp.z), 0xf5c969, 7);
        this.engine.handleWorldClick(v.x, v.y - 24);
      });
    }

    // 4. Unlocked garden plots
    for (let i = 0; i < this.engine.state.plots.length; i++) {
      const plot = this.engine.state.plots[i];
      if (!plot.unlocked) continue;
      const def = PLOT_POSITIONS[i];
      const pp = simTo3D(def.x, def.y, 0);
      const d = Math.hypot(this.playerPos.x - pp.x, this.playerPos.z - pp.z);
      consider(d - 0.35, plot.progress >= 1 ? `采摘 ${def.label} ✨` : `给 ${def.label} 浇水 💧`, () => {
        this.facePlayerToward(pp.x, pp.z);
        this.spawn3DBurst(new THREE.Vector3(pp.x, 1.1, pp.z), plot.progress >= 1 ? 0x92d478 : 0x76c7e3, 7);
        this.engine.handleWorldClick(def.x, def.y);
      });
    }

    // 5. Café counter
    const counterFront = simTo3D(692, 415, 0);
    const dxC = Math.max(0, Math.abs(this.playerPos.x - counterFront.x) - 5.2);
    const dzC = Math.abs(this.playerPos.z - counterFront.z);
    const dCounter = Math.hypot(dxC, dzC);
    consider(dCounter, `吧台手冲咖啡 ☕`, () => {
      this.facePlayerToward(this.playerPos.x, counterFront.z - 2);
      this.spawn3DBurst(new THREE.Vector3(this.playerPos.x, 2.0, counterFront.z - 0.6), 0xfff5dc, 5);
      this.engine.handleWorldClick(COUNTER_ZONE.x + COUNTER_ZONE.w * 0.5, COUNTER_ZONE.y + 50);
    });

    // 6. Interactive Valley Landmarks (Well, Pond Freshwater Pier, Ocean Saltwater Pier, Campfire, Telescope, Picnic)
    for (const lm of VALLEY_LANDMARKS) {
      const d = Math.hypot(this.playerPos.x - lm.interactX, this.playerPos.z - lm.interactZ);
      if (d <= lm.interactRadius) {
        if (lm.id === 'koi' || lm.id === 'ocean_pier') {
          const waterZone: WaterZone = lm.id === 'ocean_pier' ? 'saltwater' : 'freshwater';
          consider(Math.min(3.3, d * 0.72), lm.promptLabel, () => {
            this.facePlayerToward(lm.x, lm.z);
            this.onStartFishing?.(waterZone);
          });
          continue;
        }
        const cd = this.engine.getLandmarkCooldown(lm.id);
        const label = cd > 0.5 ? `${lm.shortName}歇息中 (${Math.ceil(cd)}s) ${lm.icon}` : lm.promptLabel;
        consider(Math.min(3.4, d * 0.78), label, () => {
          this.facePlayerToward(lm.x, lm.z);
          if (this.engine.interactValleyLandmark(lm.id)) {
            this.livingProps.triggerReaction(lm.id);
            this.spawn3DBurst(new THREE.Vector3(lm.x, 1.8, lm.z), lm.burstColor, 12);
          }
        });
      }
    }

    // 7. v14.0 Open-Sea Boat Fishing OR Nearby Drivable Vehicle (Boat / Car) Prompt!
    if (this.activeVehicle === 'boat') {
      consider(0.1, '🎣 深海远洋抛竿海钓 (E)', () => {
        this.onStartFishing?.('saltwater');
      });
    } else if (this.activeVehicle === 'none') {
      const nearVeh = this.vehicles.getNearbyVehicle(this.playerPos.x, this.playerPos.z);
      if (nearVeh === 'boat') {
        consider(1.2, '🚤 登上渔力快艇出海 (E / B)', () => {
          this.toggleVehicle();
        });
      } else if (nearVeh === 'car') {
        consider(1.3, '🚗 驾驶海岛越野车 (E / B)', () => {
          this.toggleVehicle();
        });
      }
    }

    // 7b. v16.0 Outer Pirate Island Golden Treasure Chest at (0, 127.5)!
    if (this.activeVehicle === 'none') {
      const dChest = Math.hypot(this.playerPos.x - 0, this.playerPos.z - 127.5);
      if (dChest < 4.8) {
        const chestLabel =
          this.pirateChestCooldown > 0.5
            ? `👑 黄金宝箱冷却中 (${Math.ceil(this.pirateChestCooldown)}s)`
            : '👑 开启海盗黄金宝箱 (+120🪙 +6💛)';
        consider(0.6, chestLabel, () => {
          if (this.pirateChestCooldown > 0.5) return;
          this.pirateChestCooldown = 90;
          this.spawn3DBurst(new THREE.Vector3(0, 1.5, 127.5), 0xffd64d, 30);
          this.engine.claimPirateTreasureChest();
        });
      }
    }

    const nextPrompt: NearbyPrompt | null = best ? (best as { dist: number; prompt: NearbyPrompt }).prompt : null;
    this.currentNearbyPrompt = nextPrompt;
    const nextLabel = nextPrompt?.label ?? '';
    if (nextLabel !== this.lastPromptLabel) {
      this.lastPromptLabel = nextLabel;
      this.onPromptChange?.(nextPrompt);
    }
  }

  private updateBurstParticles3D(dt: number): void {
    for (let i = this.burstParticles3D.length - 1; i >= 0; i--) {
      const p = this.burstParticles3D[i];
      p.life += dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.vy -= 5.4 * dt;
      const s = Math.max(0.01, 1 - p.life / p.maxLife);
      p.mesh.scale.setScalar(s);
      if (p.life >= p.maxLife) {
        this.scene.remove(p.mesh);
        this.burstParticles3D.splice(i, 1);
      }
    }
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
      this.curGroundColor.lerp(new THREE.Color(0xe6f2f5), lerpSpeed * 0.4);
    }

    (this.scene.background as THREE.Color).copy(this.curBgColor);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(this.curFogColor);
    }
    this.groundMat.color.copy(this.curGroundColor);

    this.sunLight.color.lerp(new THREE.Color(target.sunColor), lerpSpeed);
    this.sunLight.intensity += (target.sunIntensity - this.sunLight.intensity) * lerpSpeed;
    this.sunLight.position.lerp(new THREE.Vector3(...target.sunPos), lerpSpeed);

    this.sunOrb.position.copy(this.sunLight.position).multiplyScalar(2.2);
    (this.sunOrb.material as THREE.MeshBasicMaterial).color.setHex(
      phase === 'night' ? 0xfff3c4 : phase === 'sunset' ? 0xffb86b : 0xfff8d6,
    );

    // Sync atmospheric sky dome gradient & sun halo
    const skyU = this.skyDomeMat.uniforms;
    (skyU.uTopColor.value as THREE.Color).copy(this.curBgColor).multiplyScalar(phase === 'night' ? 0.65 : 0.86);
    (skyU.uHorizonColor.value as THREE.Color).copy(this.curFogColor);
    (skyU.uSunColor.value as THREE.Color).setHex(
      phase === 'night' ? 0x9ec0f5 : phase === 'sunset' ? 0xff9f59 : 0xfff3c8,
    );
    (skyU.uSunDir.value as THREE.Vector3).copy(this.sunLight.position).normalize();

    // Gently drift sunlit pollen motes / dusk fireflies
    const moteAttr = this.ambientMotes.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < moteAttr.count; i++) {
      let mx = moteAttr.getX(i) + Math.sin(this.elapsed * 0.45 + i * 1.7) * dt * 0.22;
      let my = moteAttr.getY(i) + Math.cos(this.elapsed * 0.62 + i * 2.1) * dt * 0.14;
      if (mx > 22) mx = -22;
      if (mx < -22) mx = 22;
      if (my > 7.5) my = 0.8;
      if (my < 0.7) my = 7.0;
      moteAttr.setXY(i, mx, my);
    }
    moteAttr.needsUpdate = true;
    const moteMat = this.ambientMotes.material as THREE.PointsMaterial;
    moteMat.color.setHex(phase === 'night' ? 0xdff88a : phase === 'sunset' ? 0xffd28c : 0xfff6d4);
    moteMat.opacity = phase === 'night' ? 0.82 : 0.56;

    this.hemiLight.color.lerp(new THREE.Color(target.hemiSky), lerpSpeed);
    this.hemiLight.groundColor.lerp(new THREE.Color(target.hemiGround), lerpSpeed);
    this.hemiLight.intensity += (target.hemiIntensity - this.hemiLight.intensity) * lerpSpeed;

    this.starMat.opacity += (target.starOpacity - this.starMat.opacity) * lerpSpeed;

    this.cafeRig.porchLight.intensity = target.warmLights;
    this.cafeRig.windowMat.emissiveIntensity = target.windowGlow;
    for (const pl of this.decorRig.lanternLights) {
      pl.intensity = target.warmLights * 0.95;
    }
    for (const bm of this.decorRig.lanternBulbMats) {
      bm.emissiveIntensity = 0.45 + target.warmLights * 0.45;
    }
    for (const lm of this.decorRig.pathwayLanternMats) {
      lm.emissiveIntensity = 0.35 + target.warmLights * 0.45;
    }
    this.decorRig.fountainLight.intensity = 0.7 + target.warmLights * 0.6;

    // Gently animate rising café chimney smoke puffs
    this.cafeRig.smokePuffs.forEach((puff, idx) => {
      const cycle = ((this.elapsed * 0.28 + idx / this.cafeRig.smokePuffs.length) % 1);
      puff.position.set(
        4.1 + Math.sin(this.elapsed * 1.1 + idx) * 0.22 + cycle * 0.85,
        7.55 + cycle * 3.2,
        -1.0 + Math.cos(this.elapsed * 0.9 + idx) * 0.18,
      );
      const s = 0.55 + cycle * 1.15;
      puff.scale.setScalar(s);
      (puff.material as THREE.MeshStandardMaterial).opacity = Math.sin(cycle * Math.PI) * 0.42;
    });

    // Update animated eastern stream/pond, koi fish, campfire & lanterns!
    this.worldExpansion.update(this.elapsed, dt, target.warmLights);

    this.cloudsGroup.children.forEach((c, idx) => {
      c.position.x += dt * (0.48 + (idx % 3) * 0.15);
      if (c.position.x > 48) c.position.x = -48;
    });
  }

  private syncUpgradesAndPlots(dt: number): void {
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

    const cb = Math.sin(this.engine.counterBounce * Math.PI);
    this.cafeRig.counterGroup.scale.set(1 + cb * 0.04, 1 + cb * 0.11, 1 + cb * 0.04);

    // Properly pitched 3D snow roof blankets!
    this.cafeRig.snowRoofGroup.visible = this.engine.getWeather() === 'snowy';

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

  private syncCats(dt: number): void {
    const activeIds = new Set<string>();
    const smooth = Math.min(1, dt * 10);

    for (const cat of this.engine.cats) {
      activeIds.add(cat.id);
      let rig = this.catRigs.get(cat.id);
      if (!rig) {
        rig = buildCatMesh(cat.id);
        this.catRigs.set(cat.id, rig);
        this.scene.add(rig.group);
      }

      // Resolve 3D world collisions so cats NEVER clip through counter, tables, plots, or fountain!
      const raw = simTo3D(cat.x, cat.y, 0);
      const safe = resolveWorldCollision(raw.x, raw.z, 0.62);
      const prev = this.catVisualPos.get(cat.id) ?? safe;
      const dx = safe.x - prev.x;
      const dz = safe.z - prev.z;
      const speed = Math.hypot(dx, dz) / Math.max(0.001, dt);
      this.catVisualPos.set(cat.id, safe);

      const onPatio = safe.x > -4.8 && safe.x < 9.4 && safe.z > -2.8 && safe.z < 5.3;
      const baseY = onPatio ? 0.2 : 0.04;
      const isWalking = cat.state === 'walk' || speed > 0.18;

      // True 3D nose-first heading (local cat nose faces +X -> yaw = atan2(-dz, dx))!
      let targetAngle = this.catHeading.get(cat.id) ?? (cat.facing >= 0 ? 0 : Math.PI);
      if (speed > 0.14) {
        targetAngle = Math.atan2(-dz, dx);
        this.catHeading.set(cat.id, targetAngle);
      } else {
        const distToPlayer = Math.hypot(this.playerPos.x - safe.x, this.playerPos.z - safe.z);
        if (distToPlayer < 4.8) {
          // Curious cat turns softly to look at the player when nearby!
          targetAngle = Math.atan2(-(this.playerPos.z - safe.z), this.playerPos.x - safe.x);
        }
      }
      rig.bodyPivot.rotation.y = lerpAngle(rig.bodyPivot.rotation.y, targetAngle, Math.min(1, dt * 8.5));

      const p = cat.walkPhase;
      const sq = Math.sin(cat.squash * Math.PI);

      if (isWalking) {
        // Lively quadrupedal pitter-patter gait: crisp double-beat paw hop, trot pitch-rock & hip waddle!
        const hop = Math.pow(Math.abs(Math.sin(p)), 1.3) * 0.15;
        const trotPitch = Math.sin(p * 2) * 0.085;
        const hipRoll = Math.sin(p) * 0.095;
        const strideStretch = Math.sin(p * 2 - 0.55) * 0.055;

        rig.group.position.set(safe.x, baseY + cat.bounceY * 0.06 + hop, safe.z);
        rig.bodyPivot.rotation.z += (trotPitch - rig.bodyPivot.rotation.z) * smooth;
        rig.bodyPivot.rotation.x += (hipRoll - rig.bodyPivot.rotation.x) * smooth;
        rig.bodyPivot.scale.set(
          (1 + strideStretch) * (1 + sq * 0.22),
          (1 - strideStretch * 0.85) * (1 - sq * 0.16),
          (1 - strideStretch * 0.35) * (1 + sq * 0.22),
        );
      } else {
        // Relaxed breathing & playful happy hop when idle/petted
        const breath = Math.sin(this.elapsed * 2.4 + cat.x * 0.3);
        const happyHop = cat.state === 'happy' ? Math.abs(Math.sin(this.elapsed * 9.5)) * 0.16 : 0;
        const idleTilt = cat.state === 'happy' ? Math.sin(this.elapsed * 6.0) * 0.07 : breath * 0.018;

        rig.group.position.set(safe.x, baseY + cat.bounceY * 0.06 + happyHop, safe.z);
        rig.bodyPivot.rotation.z += (0 - rig.bodyPivot.rotation.z) * smooth;
        rig.bodyPivot.rotation.x += (idleTilt - rig.bodyPivot.rotation.x) * smooth;
        rig.bodyPivot.scale.set(
          (1 - breath * 0.016) * (1 + sq * 0.24),
          (1 + breath * 0.024) * (1 - sq * 0.18),
          (1 - breath * 0.016) * (1 + sq * 0.24),
        );
      }

      rig.tailPivot.rotation.y = Math.sin(this.elapsed * (cat.state === 'happy' ? 13 : 4.5)) * 0.48;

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
        this.catVisualPos.delete(id);
        this.catHeading.delete(id);
      }
    }
  }

  private syncVisitors(dt: number): void {
    const activeUids = new Set<number>();
    const smooth = Math.min(1, dt * 9.5);

    for (const v of this.engine.visitors) {
      activeUids.add(v.uid);
      let rig = this.visitorRigs.get(v.uid);
      if (!rig) {
        rig = buildVisitorMesh(v.uid, v.species);
        this.visitorRigs.set(v.uid, rig);
        this.scene.add(rig.group);
      }

      const raw = simTo3D(v.x, v.y, 0);
      const isSeated = v.state === 'waiting' || v.state === 'drinking';
      const posXZ = isSeated ? { x: raw.x, z: raw.z } : resolveWorldCollision(raw.x, raw.z, 0.55);
      const prev = this.visitorPrevPos.get(v.uid) ?? posXZ;
      const dx = posXZ.x - prev.x;
      const dz = posXZ.z - prev.z;
      const moveSpeed = Math.hypot(dx, dz) / Math.max(0.001, dt);
      this.visitorPrevPos.set(v.uid, posXZ);

      const baseY = isSeated ? 0.34 : 0.14;
      const sq = Math.sin(v.squash * Math.PI);

      if (!isSeated) {
        // Turn nose-first toward true 3D walking direction + lively bipedal stroll sway!
        if (moveSpeed > 0.12) {
          const walkYaw = Math.atan2(dx, dz);
          rig.bodyPivot.rotation.y = lerpAngle(rig.bodyPivot.rotation.y, walkYaw, Math.min(1, dt * 9.0));
        }
        const p = v.walkPhase;
        const stepLift = Math.pow(Math.abs(Math.sin(p)), 1.2) * 0.17;
        const sideSway = Math.sin(p) * 0.11;
        const fwdLean = 0.075 + Math.sin(p * 2) * 0.04;
        const stepElastic = Math.sin(p * 2 - 0.5) * 0.045;

        rig.group.position.set(posXZ.x, baseY + stepLift, posXZ.z);
        rig.bodyPivot.rotation.z += (sideSway - rig.bodyPivot.rotation.z) * smooth;
        rig.bodyPivot.rotation.x += (fwdLean - rig.bodyPivot.rotation.x) * smooth;
        rig.bodyPivot.scale.set(
          (1 - stepElastic * 0.6) * (1 + sq * 0.22),
          (1 + stepElastic) * (1 - sq * 0.16),
          (1 - stepElastic * 0.6) * (1 + sq * 0.22),
        );
      } else {
        // Seated calmly facing the café table (+Z) with relaxed breathing & happy sipping bob
        const sipWave = Math.sin(this.elapsed * 2.2 + v.uid);
        rig.group.position.set(posXZ.x, baseY, posXZ.z);
        rig.bodyPivot.rotation.y = lerpAngle(rig.bodyPivot.rotation.y, 0, Math.min(1, dt * 8));
        rig.bodyPivot.rotation.z += (sipWave * 0.032 - rig.bodyPivot.rotation.z) * smooth;
        rig.bodyPivot.rotation.x += (0 - rig.bodyPivot.rotation.x) * smooth;
        rig.bodyPivot.scale.set(
          (1 - sipWave * 0.012) * (1 + sq * 0.22),
          (1 + sipWave * 0.018) * (1 - sq * 0.16),
          (1 - sipWave * 0.012) * (1 + sq * 0.22),
        );
      }

      rig.cupMesh.visible = v.state === 'drinking';
    }

    for (const [uid, rig] of this.visitorRigs) {
      if (!activeUids.has(uid)) {
        this.scene.remove(rig.group);
        this.visitorRigs.delete(uid);
        this.visitorPrevPos.delete(uid);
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

    const raw = simTo3D(g.x, g.y, 0);
    const safe = resolveWorldCollision(raw.x, raw.z, 0.65);
    const bob =
      g.state !== 'waiting'
        ? Math.abs(Math.sin(g.walkPhase)) * 0.26
        : Math.sin(this.elapsed * 3) * 0.08;
    this.specialGuestRig.group.position.set(safe.x, 0.08 + g.bounceY * 0.06 + bob, safe.z);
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
        ctx.fillStyle =
          p.waterBoost > 0 || this.engine.getWeather() === 'rainy' ? '#74c6e3' : '#96d178';
        this.roundRect(ctx, -28, -3, 56 * p.progress, 6, 3);
        ctx.fill();
      }
      ctx.restore();
    }

    // 2. Waiting visitor drink order bubbles
    for (const v of this.engine.visitors) {
      if (v.state !== 'waiting') continue;
      const pt = this.projectToScreen(simTo3D(v.x, v.y, 2.7));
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
      const cp = this.catVisualPos.get(cat.id);
      if (!cp) continue;
      const pt = this.projectToScreen(new THREE.Vector3(cp.x, 2.25 + cat.bounceY * 0.05, cp.z));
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
      const raw = simTo3D(g.x, g.y, 0);
      const safe = resolveWorldCollision(raw.x, raw.z, 0.65);
      const pt = this.projectToScreen(new THREE.Vector3(safe.x, 3.1, safe.z));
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

    // 5b. Subtle glowing discovery badges above ready v6.0 valley landmarks when within 22 units
    for (const lm of VALLEY_LANDMARKS) {
      if (this.engine.getLandmarkCooldown(lm.id) > 0.2) continue;
      const dist = Math.hypot(this.playerPos.x - lm.x, this.playerPos.z - lm.z);
      if (dist > 22) continue;
      const pt = this.projectToScreen(new THREE.Vector3(lm.x, lm.id === 'telescope' ? 3.2 : 2.55, lm.z));
      if (!pt.visible) continue;

      const bob = Math.sin(this.elapsed * 3.2 + lm.x) * 3;
      const alpha = Math.max(0.25, Math.min(0.95, (22 - dist) / 8));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(pt.x, pt.y + bob * dpr);
      ctx.scale(dpr, dpr);
      ctx.fillStyle = 'rgba(255, 250, 236, 0.92)';
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#d98842';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.font = '13px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(lm.icon, 0, 1);
      ctx.restore();
    }

    // 5.5 Target HP Bars (shown for damaged targets, armored/boss targets, or whenever holding a firearm)
    const holdingGun = this.isWeaponEquipped();
    for (const t of this.shootingRange.targets) {
      if (!t.alive) continue;
      const damaged = t.hp < t.maxHp;
      const dist = this.camera.position.distanceTo(t.group.position);
      const isSpecial = t.kind === 'boss' || t.kind === 'armor';
      if (!damaged && !holdingGun && !isSpecial) continue;
      if (dist > (t.kind === 'boss' ? 110 : holdingGun ? 85 : 52)) continue;
      // Avoid showing undamaged northern target HP bars through the café cabin wall
      if (
        !damaged &&
        this.isFirstPerson &&
        this.playerPos.z > -1.5 &&
        t.group.position.z < -8 &&
        Math.abs(t.group.position.x - 2) < 9
      ) {
        continue;
      }

      const barWorld = new THREE.Vector3(
        t.group.position.x,
        t.group.position.y + t.barHeight,
        t.group.position.z,
      );
      const pt = this.projectToScreen(barWorld);
      if (!pt.visible) continue;

      const ratio = Math.max(0, Math.min(1, t.hp / t.maxHp));
      const bw = t.kind === 'boss' ? 96 : t.kind === 'armor' ? 66 : 52;
      const bh = t.kind === 'boss' ? 8 : 6;
      const fillCol = ratio > 0.55 ? '#66d17a' : ratio > 0.25 ? '#f5b841' : '#eb5757';

      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.scale(dpr, dpr);

      if (t.kind === 'boss' || damaged || (holdingGun && dist < 38)) {
        ctx.font = t.kind === 'boss' ? '700 11px "Noto Sans SC", sans-serif' : '600 10px "Noto Sans SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(20, 14, 10, 0.72)';
        ctx.fillText(`${t.label} ${t.hp}/${t.maxHp}`, 0, -bh - 3);
        ctx.fillStyle = t.kind === 'boss' ? '#ffe066' : '#fff8ec';
        ctx.fillText(`${t.label} ${t.hp}/${t.maxHp}`, -0.5, -bh - 3.5);
      }

      ctx.fillStyle = 'rgba(24, 18, 14, 0.72)';
      this.roundRect(ctx, -bw / 2 - 1.5, -bh / 2 - 1.5, bw + 3, bh + 3, 4);
      ctx.fill();

      ctx.fillStyle = fillCol;
      if (ratio > 0) {
        this.roundRect(ctx, -bw / 2, -bh / 2, Math.max(3, bw * ratio), bh, 3);
        ctx.fill();
      }
      ctx.restore();
    }

    // 5.55 Wildlife Animal & Bird HP Bars
    for (const w of this.wildlife.getHpEntries()) {
      const dist = this.camera.position.distanceTo(w.pos);
      if (!w.damaged && !holdingGun && dist > 30) continue;
      if (dist > (holdingGun ? 78 : 42)) continue;
      const barWorld = new THREE.Vector3(w.pos.x, w.pos.y + w.barHeight, w.pos.z);
      const pt = this.projectToScreen(barWorld);
      if (!pt.visible) continue;

      const ratio = Math.max(0, Math.min(1, w.hp / w.maxHp));
      const bw = 54;
      const bh = 5.5;
      const fillCol = ratio > 0.55 ? '#72db82' : ratio > 0.25 ? '#f5b841' : '#eb5757';

      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.scale(dpr, dpr);
      if (w.damaged || (holdingGun && dist < 44) || dist < 24) {
        ctx.font = '600 10px "Noto Sans SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(20, 14, 10, 0.72)';
        ctx.fillText(`${w.label} ${w.hp}/${w.maxHp}`, 0, -bh - 2.5);
        ctx.fillStyle = '#fff9ec';
        ctx.fillText(`${w.label} ${w.hp}/${w.maxHp}`, -0.5, -bh - 3);
      }
      ctx.fillStyle = 'rgba(24, 18, 14, 0.72)';
      this.roundRect(ctx, -bw / 2 - 1.2, -bh / 2 - 1.2, bw + 2.4, bh + 2.4, 3.5);
      ctx.fill();
      ctx.fillStyle = fillCol;
      if (ratio > 0) {
        this.roundRect(ctx, -bw / 2, -bh / 2, Math.max(3, bw * ratio), bh, 2.5);
        ctx.fill();
      }
      ctx.restore();
    }

    // 5.6 Floating 3D Damage Numbers (-65 / ⚡ -130 暴击 / 💥 击毁!)
    for (const dp of this.damagePopups3D) {
      const pt = this.projectToScreen(dp.pos);
      if (!pt.visible) continue;
      const alpha = Math.max(0, 1 - dp.life / dp.maxLife);
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.scale(dpr, dpr);
      ctx.globalAlpha = alpha;
      ctx.font = dp.crit ? '800 15px "Noto Sans SC", sans-serif' : '700 13px "Noto Sans SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(30, 18, 12, 0.85)';
      ctx.strokeText(dp.text, 0, 0);
      ctx.fillStyle = dp.color;
      ctx.fillText(dp.text, 0, 0);
      ctx.restore();
    }

    // 6. Subtle cozy center gaze dot / tactical crosshair in First-Person View
    if (this.isFirstPerson) {
      const cx = this.overlayCanvas.width * 0.5;
      const cy = this.overlayCanvas.height * 0.5;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(dpr, dpr);
      const r = this.isGazingInteractive ? 5.5 : 3.2;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fillStyle = this.isGazingInteractive
        ? 'rgba(255, 224, 128, 0.94)'
        : 'rgba(255, 252, 244, 0.78)';
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = this.isGazingInteractive
        ? 'rgba(184, 92, 42, 0.9)'
        : 'rgba(42, 32, 24, 0.55)';
      ctx.stroke();

      if (holdingGun && !this.isScoped) {
        const gap = this.isGazingInteractive ? 9 : 7;
        const len = 6;
        ctx.strokeStyle = this.isGazingInteractive ? '#ffd859' : 'rgba(255, 252, 244, 0.85)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(-gap - len, 0);
        ctx.lineTo(-gap, 0);
        ctx.moveTo(gap, 0);
        ctx.lineTo(gap + len, 0);
        ctx.moveTo(0, -gap - len);
        ctx.lineTo(0, -gap);
        ctx.moveTo(0, gap);
        ctx.lineTo(0, gap + len);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 7. Polaroid shutter flash
    if (this.engine.photoFlash > 0) {
      ctx.fillStyle = `rgba(255, 252, 245, ${this.engine.photoFlash * 0.78})`;
      ctx.fillRect(0, 0, this.overlayCanvas.width, this.overlayCanvas.height);
    }

    // 8. v14.0 Enemy hit red edge vignette
    if (this.playerHurtFlash > 0.01) {
      const ow = this.overlayCanvas.width;
      const oh = this.overlayCanvas.height;
      const grad = ctx.createRadialGradient(ow * 0.5, oh * 0.5, ow * 0.25, ow * 0.5, oh * 0.5, ow * 0.65);
      grad.addColorStop(0, 'rgba(220, 38, 38, 0)');
      grad.addColorStop(1, `rgba(220, 38, 38, ${(this.playerHurtFlash * 0.45).toFixed(3)})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, ow, oh);
    }
  }

  private renderMinimap(): void {
    const canvas = this.minimapCanvas;
    const ctx = this.minimapCtx;
    if (!canvas || !ctx) return;

    const W = canvas.width;
    const H = canvas.height;
    const cx = W * 0.5;
    const cy = H * 0.5;
    // Shift map center south when sailing out toward Outer Pirate Island!
    const mapCenterZ = Math.max(0, Math.min(95, this.playerPos.z - 22));
    const mapSpan = MAX_ISLAND_RADIUS + 26;
    const toX = (wx: number) => cx + (wx / mapSpan) * (W * 0.47);
    const toY = (wz: number) => cy + ((wz - mapCenterZ) / mapSpan) * (H * 0.47);
    const scaleR = (wr: number) => (wr / mapSpan) * (W * 0.47);

    ctx.clearRect(0, 0, W, H);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, W * 0.485, 0, Math.PI * 2);
    ctx.clip();

    // 1. Sunlit meadow base disc
    ctx.fillStyle = '#97c27c';
    ctx.fillRect(0, 0, W, H);

    // 1b. Southern Golden Beach & Sparkling Ocean!
    ctx.fillStyle = '#ecd7a4';
    ctx.fillRect(0, toY(24.5), W, scaleR(10.0));
    ctx.fillStyle = '#3daed0';
    ctx.fillRect(0, toY(32.5), W, H * 2);

    // 1b-2. v14.0 Outer Pirate Treasure Island!
    ctx.fillStyle = '#ecd7a4';
    ctx.beginPath();
    ctx.arc(toX(OUTER_ISLAND.x), toY(OUTER_ISLAND.z), scaleR(OUTER_ISLAND.radius + 1.5), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#63a355';
    ctx.beginPath();
    ctx.arc(toX(OUTER_ISLAND.x), toY(OUTER_ISLAND.z), scaleR(OUTER_ISLAND.radius - 4.5), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#a57146';
    ctx.fillRect(toX(-2.5), toY(94.5), scaleR(5.0), scaleR(8.0));

    // 1c. Ocean Fishing Pier & Red Coastal Lighthouse
    ctx.fillStyle = '#a57146';
    ctx.fillRect(toX(-3.7), toY(28.5), scaleR(4.4), scaleR(16.0));
    ctx.fillRect(toX(-5.0), toY(41.2), scaleR(7.0), scaleR(3.6));
    ctx.fillStyle = '#d44438';
    ctx.beginPath();
    ctx.arc(toX(-18.5), toY(31.8), 5.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff9ec';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // 1d. v14.0 Drivable Vehicles (Cyan Boat & Gold Car) + Hostile Enemies (Red Dots)
    ctx.fillStyle = '#38e4ff';
    ctx.beginPath();
    ctx.arc(toX(this.vehicles.boat.x), toY(this.vehicles.boat.z), 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0f3f52';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    ctx.fillStyle = '#ffd659';
    ctx.fillRect(toX(this.vehicles.car.x) - 3.2, toY(this.vehicles.car.z) - 3.2, 6.4, 6.4);
    ctx.strokeStyle = '#5c3c0e';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(toX(this.vehicles.car.x) - 3.2, toY(this.vehicles.car.z) - 3.2, 6.4, 6.4);

    for (const en of this.enemies.getPositions()) {
      if (en.dead) continue;
      ctx.fillStyle =
        en.kind === 'boss'
          ? '#ffd23f'
          : en.kind === 'monster'
            ? '#c84bff'
            : en.kind === 'skeleton'
              ? '#ff2a55'
              : '#ff6b4a';
      ctx.beginPath();
      ctx.arc(toX(en.x), toY(en.z), en.kind === 'boss' ? 5.6 : en.kind === 'skeleton' ? 4.4 : 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = en.kind === 'boss' ? '#b81d24' : '#fff5f5';
      ctx.lineWidth = en.kind === 'boss' ? 1.8 : 1.1;
      ctx.stroke();
    }

    // Soft forest border ring on northern/side perimeter
    ctx.strokeStyle = '#5e8f58';
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.arc(cx, toY(0), scaleR(MAX_ISLAND_RADIUS + 4), Math.PI * 0.88, Math.PI * 2.12);
    ctx.stroke();

    // 2. Eastern stream & lotus pond
    ctx.fillStyle = '#6ec2d8';
    ctx.fillRect(toX(16.4), toY(-26), scaleR(5.0), scaleR(62));
    ctx.beginPath();
    ctx.arc(toX(19.6), toY(6.4), scaleR(4.9), 0, Math.PI * 2);
    ctx.fill();

    // Walkable arched wooden bridge
    ctx.fillStyle = '#9c643b';
    ctx.fillRect(toX(14.8), toY(-3.5), scaleR(8.2), scaleR(2.7));

    // 3. Stone patio & terracotta café cabin
    ctx.fillStyle = '#e5d8bf';
    ctx.fillRect(toX(-4.9), toY(-2.9), scaleR(14.2), scaleR(8.2));
    ctx.fillStyle = '#b9593e';
    ctx.fillRect(toX(-3.6), toY(-8.6), scaleR(11.4), scaleR(4.6));

    // Garden plots
    ctx.fillStyle = '#6d503a';
    for (const p of PLOT_POSITIONS) {
      const pp = simTo3D(p.x, p.y, 0);
      ctx.fillRect(toX(pp.x - 1.7), toY(pp.z - 1.2), scaleR(3.4), scaleR(2.4));
    }

    // Northern gazebo dot
    ctx.fillStyle = '#b85c42';
    ctx.beginPath();
    ctx.arc(toX(-8.5), toY(-17.5), scaleR(3.4), 0, Math.PI * 2);
    ctx.fill();

    // 3b. Active wild forage spots (soft mint-white sparkles)
    for (const spot of this.foraging.spots) {
      if (!spot.available) continue;
      ctx.fillStyle = spot.kind === 'pinecone' ? '#ffe078' : '#7ff0a8';
      ctx.beginPath();
      ctx.arc(toX(spot.x), toY(spot.z), 3.0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3c. Active Shooting Range targets (crisp red bullseye dots)
    for (const tgt of this.shootingRange.targets) {
      if (!tgt.alive) continue;
      ctx.fillStyle = '#eb4b42';
      ctx.beginPath();
      ctx.arc(toX(tgt.group.position.x), toY(tgt.group.position.z), 3.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. Interactive Valley Landmarks (golden pulse when ready!)
    const pulse = 0.7 + Math.sin(this.elapsed * 4.5) * 0.3;
    for (const lm of VALLEY_LANDMARKS) {
      const lx = toX(lm.x);
      const ly = toY(lm.z);
      const ready = this.engine.getLandmarkCooldown(lm.id) <= 0.2;
      if (ready) {
        ctx.fillStyle = `rgba(255, 224, 112, ${0.42 * pulse})`;
        ctx.beginPath();
        ctx.arc(lx, ly, 9.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = ready ? '#f2a93b' : '#b7ab9a';
      ctx.beginPath();
      ctx.arc(lx, ly, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fff9ec';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    // 5. Cats (warm peach dots)
    for (const [, cp] of this.catVisualPos) {
      ctx.fillStyle = '#f2785c';
      ctx.beginPath();
      ctx.arc(toX(cp.x), toY(cp.z), 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fffaf0';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    // 6. Active walk-to destination ring if moving to a minimap click
    if (this.walkDestination) {
      ctx.strokeStyle = '#fff2a6';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(toX(this.walkDestination.x), toY(this.walkDestination.z), 6.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 7. Playable Barista Arrow Indicator (faces exact yaw!)
    const px = toX(this.playerPos.x);
    const py = toY(this.playerPos.z);
    const heading = this.isFirstPerson ? this.fpvYaw : this.playerYaw;
    ctx.save();
    ctx.translate(px, py);
    // In 3D: +X = right, +Z = down on minimap, yaw=0 faces +Z (down)
    ctx.rotate(-heading + Math.PI);
    ctx.fillStyle = '#cf5a38';
    ctx.strokeStyle = '#fffaf2';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, -10.5);
    ctx.lineTo(7.5, 8);
    ctx.lineTo(0, 4);
    ctx.lineTo(-7.5, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    ctx.restore();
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

  public getLocalPlayerSnapshot(): LocalPlayerSnapshot {
    return {
      x: this.playerPos.x,
      y: this.playerPos.y,
      z: this.playerPos.z,
      yaw: this.isFirstPerson ? this.fpvYaw : this.playerYaw,
      speed: Math.hypot(this.playerVelX, this.playerVelZ),
      jumpY: this.playerJumpY,
      level: this.engine.state.playerLevel ?? 1,
      hotbar: this.activeHotbarItem,
      knife: this.engine.getEquippedKnife(),
      knifeSkin: this.engine.getEquippedKnifeSkin(),
      emote: this.playerEmoteTimer > 0 ? this.playerEmote : null,
    };
  }

  public syncRemotePlayers(remoteMap: Map<string, RemotePlayerState>, dt: number): void {
    this.remotePlayers3D.sync(remoteMap, dt, this.elapsed);
  }

  public teleportToRemotePlayer(playerId: string): boolean {
    const pos = this.remotePlayers3D.getRemotePosition(playerId);
    if (!pos) return false;
    this.playerPos.set(pos.x + 1.6, getGroundHeight(pos.x + 1.6, pos.z + 1.4), pos.z + 1.4);
    this.playerVelX = 0;
    this.playerVelZ = 0;
    this.walkDestination = null;
    this.spawn3DBurst(new THREE.Vector3(this.playerPos.x, this.playerPos.y + 1.2, this.playerPos.z), 0x64f5ff, 22);
    return true;
  }

  public spawnRemoteSkillVfx(skillId: SkillId, x: number, y: number, z: number): void {
    const p = new THREE.Vector3(x, y, z);
    if (skillId === 'whirlwind') this.skillVfx.spawnWhirlwind(p);
    else if (skillId === 'heal_nova') this.skillVfx.spawnHealNova(p);
    else if (skillId === 'thunder_storm') this.skillVfx.spawnLightningBolt(p);
    else if (skillId === 'meteor') this.skillVfx.spawnMeteorImpact(p);
    else if (skillId === 'blade_domain') this.skillVfx.spawnBladeDomain(p);
    else if (skillId === 'frost_nova') this.skillVfx.spawnFrostDomain(p);
    else if (skillId === 'void_singularity') this.skillVfx.spawnVoidSingularity(p);
    else this.skillVfx.spawnActionRing(p, '#7cf7ff', 1.4);
  }
}
