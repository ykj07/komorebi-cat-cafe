import * as THREE from 'three';
import { getKnifeSkinDef } from '../data/knives.ts';
import type { FirearmId, HotbarItemId, KnifeModelId, KnifeSkinId } from '../types.ts';
import { instantiateNormalizedGLB } from './glbLoader.ts';
import { KnifeViewmodelRig } from './knifeViewmodel.ts';

function matte(
  color: THREE.ColorRepresentation,
  roughness = 0.55,
  metalness = 0.25,
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

/** Fallback procedural sniper rifle if GLB is still loading or offline */
function buildProceduralSniper(): THREE.Group {
  const g = new THREE.Group();
  const wood = matte('#3e5a3c', 0.65, 0.1);
  const steel = matte('#2f353d', 0.3, 0.82);
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.45), wood);
  stock.position.set(0, -0.02, 0.28);
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.09, 0.42), steel);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.68, 10), steel);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.02, -0.45);
  const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.028, 0.34, 12), matte('#1e2228', 0.24, 0.85));
  scope.rotation.x = Math.PI / 2;
  scope.position.set(0, 0.1, -0.04);
  const lens = new THREE.Mesh(
    new THREE.CylinderGeometry(0.026, 0.026, 0.01, 12),
    new THREE.MeshBasicMaterial({ color: '#58c7ff' }),
  );
  lens.rotation.x = Math.PI / 2;
  lens.position.set(0, 0.1, 0.135);
  g.add(stock, body, barrel, scope, lens);
  return g;
}

/** Sculpted M870 Tactical Pump Shotgun viewmodel (wood pump + double tube + brass bead sight) */
function buildTacticalShotgun(): THREE.Group {
  const g = new THREE.Group();
  const walnut = matte('#6d3f22', 0.68, 0.08);
  const gunmetal = matte('#292e36', 0.28, 0.85);
  const brass = matte('#d9a84e', 0.3, 0.8);

  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.11, 0.38), walnut);
  stock.position.set(0, -0.03, 0.32);
  stock.rotation.x = 0.09;
  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.095, 0.3), gunmetal);
  receiver.position.set(0, 0.0, 0.02);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.025, 0.62, 12), gunmetal);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.028, -0.38);
  const magTube = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.54, 10), gunmetal);
  magTube.rotation.x = Math.PI / 2;
  magTube.position.set(0, -0.012, -0.34);
  const pump = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.22, 12), walnut);
  pump.rotation.x = Math.PI / 2;
  pump.position.set(0, -0.014, -0.26);
  const bead = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 8), brass);
  bead.position.set(0, 0.056, -0.66);
  g.add(stock, receiver, barrel, magTube, pump, bead);
  return g;
}

/** Sculpted MP7 Compact High-ROF SMG viewmodel (polymer frame + holographic sight + extended mag) */
function buildTacticalSmg(): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = matte('#252a32', 0.42, 0.62);
  const accentMat = matte('#3c4552', 0.35, 0.75);
  const railMat = matte('#181c22', 0.3, 0.85);
  const holoMat = new THREE.MeshBasicMaterial({ color: '#4ef0b5' });

  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.105, 0.44), bodyMat);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.16, 0.072), accentMat);
  grip.position.set(0, -0.11, 0.05);
  grip.rotation.x = 0.18;
  const mag = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.22, 0.048), railMat);
  mag.position.set(0, -0.18, 0.05);
  mag.rotation.x = 0.18;
  const foregrip = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.11, 0.042), accentMat);
  foregrip.position.set(0, -0.085, -0.15);
  const suppressor = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.22, 12), railMat);
  suppressor.rotation.x = Math.PI / 2;
  suppressor.position.set(0, 0.018, -0.32);
  const sightBox = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.052, 0.09), railMat);
  sightBox.position.set(0, 0.078, 0.02);
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.007, 8, 8), holoMat);
  dot.position.set(0, 0.082, 0.068);
  g.add(frame, grip, mag, foregrip, suppressor, sightBox, dot);
  return g;
}

function buildProceduralHandMug(): THREE.Group {
  const g = new THREE.Group();
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.048, 0.12, 16), matte('#fff9ee', 0.35, 0.05));
  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.055, 0.055, 16), matte('#c98750', 0.82, 0));
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.018, 16), matte('#4a3529', 0.5, 0));
  lid.position.y = 0.066;
  g.add(cup, sleeve, lid);
  return g;
}

/**
 * First-Person Viewmodel Rig attached directly to the Three.js PerspectiveCamera!
 * Supports Hand Mug, Fishing Rod, AWP Sniper, AK-47 Rifle, Tactical Pistol, M870 Shotgun & MP7 SMG,
 * with recoil, muzzle flash, walking sway, and reload tilt animation.
 */
export class FpvViewmodelRig {
  public readonly root = new THREE.Group();
  private itemHolder = new THREE.Group();
  private muzzleFlash: THREE.Mesh;
  private itemGroups = new Map<HotbarItemId, THREE.Group>();
  private knifeRig: KnifeViewmodelRig;

  private activeItem: HotbarItemId = 'hand';
  private recoil = 0;
  private equipAnim = 0;
  private muzzleTimer = 0;
  private swayPhase = 0;
  private elapsed = 0;

  constructor() {
    this.root.add(this.itemHolder);
    this.root.visible = false;

    const flashMat = new THREE.MeshBasicMaterial({
      color: '#ffe585',
      transparent: true,
      opacity: 0.95,
    });
    this.muzzleFlash = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), flashMat);
    this.muzzleFlash.position.set(0.24, -0.16, -1.12);
    this.muzzleFlash.visible = false;
    this.root.add(this.muzzleFlash);

    // 1. Cozy Coffee Cup (Hand slot)
    const handG = new THREE.Group();
    handG.add(buildProceduralHandMug());
    handG.position.set(0.24, -0.24, -0.42);
    handG.rotation.set(0.08, -0.35, 0.05);
    this.registerSlot('hand', handG);

    // 2. Fishing Rod (CC0 FishingRod_Lvl3.glb)
    const rodG = new THREE.Group();
    rodG.position.set(0.28, -0.28, -0.58);
    rodG.rotation.set(-0.35, -0.22, 0.08);
    this.registerSlot('rod', rodG);
    this.loadGlbIntoSlot(rodG, 'FishingRod_Lvl3.glb', 1.15, new THREE.Euler(0, Math.PI, 0));

    // 3. AWP Sniper Rifle (awp_hd.glb)
    const sniperG = new THREE.Group();
    const fallbackSniper = buildProceduralSniper();
    sniperG.add(fallbackSniper);
    sniperG.position.set(0.26, -0.27, -0.64);
    sniperG.rotation.set(0.02, -0.02, 0);
    this.registerSlot('sniper', sniperG);
    this.loadGlbIntoSlot(sniperG, 'awp_hd.glb', 1.25, new THREE.Euler(0, 0, 0), fallbackSniper);

    // 4. AK-47 Rifle (ak47_hd.glb)
    const rifleG = new THREE.Group();
    rifleG.position.set(0.24, -0.27, -0.58);
    rifleG.rotation.set(0.02, -0.02, 0);
    this.registerSlot('rifle', rifleG);
    this.loadGlbIntoSlot(rifleG, 'ak47_hd.glb', 1.05, new THREE.Euler(0, 0, 0));

    // 5. Tactical Sidearm Pistol (Pistol_1.glb)
    const pistolG = new THREE.Group();
    pistolG.position.set(0.23, -0.24, -0.45);
    pistolG.rotation.set(0.02, -0.05, 0);
    this.registerSlot('pistol', pistolG);
    this.loadGlbIntoSlot(pistolG, 'Pistol_1.glb', 0.36, new THREE.Euler(0, Math.PI, 0));

    // 6. M870 Tactical Shotgun (unlocked in Equipment Shop!)
    const shotgunG = new THREE.Group();
    shotgunG.add(buildTacticalShotgun());
    shotgunG.position.set(0.25, -0.26, -0.52);
    shotgunG.rotation.set(0.02, -0.04, 0);
    this.registerSlot('shotgun', shotgunG);

    // 7. MP7 High-ROF SMG (unlocked in Equipment Shop!)
    const smgG = new THREE.Group();
    smgG.add(buildTacticalSmg());
    smgG.position.set(0.23, -0.25, -0.48);
    smgG.rotation.set(0.02, -0.04, 0);
    this.registerSlot('smg', smgG);

    // 8. v15.0 Melee Knife Mod + PBR Knife Skins!
    this.knifeRig = new KnifeViewmodelRig();
    this.registerSlot('knife', this.knifeRig.root);

    this.setItem('hand');
  }

  private registerSlot(id: HotbarItemId, g: THREE.Group): void {
    g.visible = false;
    this.itemHolder.add(g);
    this.itemGroups.set(id, g);
  }

  private loadGlbIntoSlot(
    targetGroup: THREE.Group,
    filename: string,
    maxDim: number,
    rot: THREE.Euler,
    placeholderToRemove?: THREE.Object3D,
  ): void {
    void instantiateNormalizedGLB(filename, {
      targetMaxDim: maxDim,
      groundAtZero: false,
      centerXZ: true,
      castShadow: false,
      receiveShadow: false,
    })
      .then((inst) => {
        if (placeholderToRemove) {
          targetGroup.remove(placeholderToRemove);
        }
        const box = new THREE.Box3().setFromObject(inst.root);
        const sz = new THREE.Vector3();
        box.getSize(sz);
        if (sz.x > sz.z * 1.25) {
          inst.root.rotation.set(0, Math.PI / 2, 0);
        } else {
          inst.root.rotation.copy(rot);
        }
        inst.root.traverse((c) => {
          if ((c as THREE.Mesh).isMesh) {
            c.frustumCulled = false;
          }
        });
        targetGroup.add(inst.root);
      })
      .catch(() => {
        // Keep fallback procedural geometry if offline
      });
  }

  public setItem(id: HotbarItemId): void {
    if (this.activeItem !== id) {
      this.activeItem = id;
      this.equipAnim = 1;
    }
    for (const [key, grp] of this.itemGroups) {
      grp.visible = key === id;
    }
  }

  public triggerFire(weapon: FirearmId): void {
    this.recoil =
      weapon === 'sniper' || weapon === 'shotgun'
        ? 1.05
        : weapon === 'rifle'
          ? 0.55
          : weapon === 'smg'
            ? 0.34
            : 0.42;
    this.muzzleTimer = 0.065;
    this.muzzleFlash.visible = true;
    this.muzzleFlash.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    const scale =
      weapon === 'shotgun'
        ? 1.55
        : weapon === 'sniper'
          ? 1.35
          : weapon === 'rifle'
            ? 1.0
            : 0.72;
    this.muzzleFlash.scale.setScalar(scale);
  }

  public setKnifeAppearance(modelId: KnifeModelId, skinId: KnifeSkinId, syncGuns = false): void {
    this.knifeRig.setKnife(modelId, skinId);
    this.applyGunSkin(syncGuns && skinId !== 'steel' ? skinId : null);
  }

  private applyGunSkin(skinId: KnifeSkinId | null): void {
    const gunSlots: HotbarItemId[] = ['sniper', 'rifle', 'pistol', 'shotgun', 'smg'];
    const skin = skinId ? getKnifeSkinDef(skinId) : null;
    for (const slot of gunSlots) {
      const grp = this.itemGroups.get(slot);
      if (!grp) continue;
      grp.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        const mat = mesh.material as THREE.MeshStandardMaterial | undefined;
        if (!mat || !(mat as THREE.MeshStandardMaterial).isMeshStandardMaterial) return;
        if (!mat.userData.__origColor) {
          mat.userData.__origColor = mat.color.clone();
          mat.userData.__origEmissive = mat.emissive.clone();
          mat.userData.__origEmissiveInt = mat.emissiveIntensity;
        }
        if (skin) {
          mat.color.set(skin.colors[1]).lerp(new THREE.Color(skin.colors[0]), 0.35);
          mat.emissive.set(skin.emissive);
          mat.emissiveIntensity = Math.min(0.32, skin.emissiveIntensity + 0.08);
          mat.metalness = Math.max(0.65, skin.metalness * 0.85);
          mat.roughness = Math.min(0.38, skin.roughness + 0.08);
        } else {
          mat.color.copy(mat.userData.__origColor as THREE.Color);
          mat.emissive.copy(mat.userData.__origEmissive as THREE.Color);
          mat.emissiveIntensity = mat.userData.__origEmissiveInt as number;
        }
        mat.needsUpdate = true;
      });
    }
  }

  public triggerKnifeSlash(heavy = false): void {
    this.knifeRig.triggerSlash(heavy);
  }

  public triggerKnifeInspect(): void {
    this.knifeRig.triggerInspect();
  }

  public getMuzzleWorldPosition(camera: THREE.Camera): THREE.Vector3 {
    const v = new THREE.Vector3(0.24, -0.16, -0.98);
    return v.applyMatrix4(camera.matrixWorld);
  }

  public update(
    dt: number,
    isFpv: boolean,
    isScoped: boolean,
    isMoving: boolean,
    reloadProgress = 0, // 0 = not reloading, 0..1 = reloading
  ): void {
    this.root.visible = isFpv && !isScoped;
    if (!this.root.visible) return;

    this.elapsed += dt;
    this.recoil = Math.max(0, this.recoil - dt * 5.2);
    this.equipAnim = Math.max(0, this.equipAnim - dt * 4.2);

    if (this.muzzleTimer > 0) {
      this.muzzleTimer -= dt;
      if (this.muzzleTimer <= 0) {
        this.muzzleFlash.visible = false;
      }
    }

    if (this.activeItem === 'knife') {
      this.knifeRig.update(dt, this.elapsed);
    }

    this.swayPhase += dt * (isMoving ? 9.5 : 2.1);
    const bobX = Math.cos(this.swayPhase * 0.5) * (isMoving ? 0.014 : 0.003);
    const bobY = Math.abs(Math.sin(this.swayPhase)) * (isMoving ? 0.016 : 0.004);
    const reloadArc = reloadProgress > 0 ? Math.sin(reloadProgress * Math.PI) : 0;

    this.itemHolder.position.set(
      bobX - reloadArc * 0.06,
      -bobY - this.equipAnim * 0.16 - reloadArc * 0.18 + this.recoil * 0.025,
      this.recoil * 0.14 + reloadArc * 0.05,
    );
    this.itemHolder.rotation.set(
      this.recoil * 0.17 - this.equipAnim * 0.35 - reloadArc * 0.52,
      reloadArc * 0.25,
      -bobX * 1.4 + reloadArc * 0.38,
    );
  }
}
