import * as THREE from 'three';
import type { HotbarItemId } from '../types.ts';
import { instantiateNormalizedGLB } from './glbLoader.ts';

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
  const wood = matte('#7a4b2b', 0.75, 0.05);
  const steel = matte('#2f353d', 0.38, 0.72);
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.45), wood);
  stock.position.set(0, -0.02, 0.28);
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.09, 0.42), steel);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.68, 10), steel);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.02, -0.45);
  const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.028, 0.34, 12), matte('#1e2228', 0.28, 0.8));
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

function buildProceduralHandMug(): THREE.Group {
  const g = new THREE.Group();
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.048, 0.12, 14), matte('#fff9ee', 0.45, 0.05));
  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.055, 0.055, 14), matte('#c98750', 0.82, 0));
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.018, 14), matte('#4a3529', 0.55, 0));
  lid.position.y = 0.066;
  g.add(cup, sleeve, lid);
  return g;
}

/**
 * First-Person Viewmodel Rig attached directly to the Three.js PerspectiveCamera!
 * Displays real CC0 GLB 3D weapons (Sniper_1.glb, AR_1.glb, Pistol_1.glb) and FishingRod_Lvl3.glb
 * in the lower-right foreground with smooth walk sway, equip animation, gunshot recoil & muzzle flash.
 */
export class FpvViewmodelRig {
  public readonly root = new THREE.Group();
  private itemHolder = new THREE.Group();
  private muzzleFlash: THREE.Mesh;
  private itemGroups = new Map<HotbarItemId, THREE.Group>();

  private activeItem: HotbarItemId = 'hand';
  private recoil = 0;
  private equipAnim = 0;
  private muzzleTimer = 0;
  private swayPhase = 0;

  constructor() {
    this.root.add(this.itemHolder);
    this.root.visible = false;

    // Bright muzzle flash starburst at barrel tip
    const flashMat = new THREE.MeshBasicMaterial({
      color: '#ffe585',
      transparent: true,
      opacity: 0.95,
    });
    this.muzzleFlash = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), flashMat);
    this.muzzleFlash.position.set(0.24, -0.18, -1.08);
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

    // 3. Sniper Rifle (CC0 Sniper_1.glb + procedural instant preview)
    const sniperG = new THREE.Group();
    const fallbackSniper = buildProceduralSniper();
    sniperG.add(fallbackSniper);
    sniperG.position.set(0.28, -0.25, -0.62);
    sniperG.rotation.set(0.02, 0.04, 0);
    this.registerSlot('sniper', sniperG);
    this.loadGlbIntoSlot(sniperG, 'Sniper_1.glb', 0.95, new THREE.Euler(0, Math.PI, 0), fallbackSniper);

    // 4. Assault Carbine Rifle (CC0 AR_1.glb)
    const rifleG = new THREE.Group();
    rifleG.position.set(0.26, -0.25, -0.54);
    rifleG.rotation.set(0.03, -0.08, 0);
    this.registerSlot('rifle', rifleG);
    this.loadGlbIntoSlot(rifleG, 'AR_1.glb', 0.78, new THREE.Euler(0, Math.PI, 0));

    // 5. Tactical Sidearm Pistol (CC0 Pistol_1.glb)
    const pistolG = new THREE.Group();
    pistolG.position.set(0.23, -0.24, -0.45);
    pistolG.rotation.set(0.02, -0.05, 0);
    this.registerSlot('pistol', pistolG);
    this.loadGlbIntoSlot(pistolG, 'Pistol_1.glb', 0.36, new THREE.Euler(0, Math.PI, 0));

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
        // Orient longest axis cleanly forward along -Z for first-person view!
        const box = new THREE.Box3().setFromObject(inst.root);
        const sz = new THREE.Vector3();
        box.getSize(sz);
        if (sz.x > sz.z * 1.25) {
          // Model was authored pointing along +X/-X: rotate 90deg so barrel points straight ahead (-Z)
          inst.root.rotation.set(0, Math.PI / 2, 0);
        } else {
          inst.root.rotation.copy(rot);
        }
        // Prevent near-plane clipping & keep crisp lighting on viewmodels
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

  public triggerFire(weapon: 'sniper' | 'rifle' | 'pistol'): void {
    this.recoil = weapon === 'sniper' ? 1.0 : weapon === 'rifle' ? 0.55 : 0.42;
    this.muzzleTimer = 0.065;
    this.muzzleFlash.visible = true;
    this.muzzleFlash.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    const scale = weapon === 'sniper' ? 1.35 : weapon === 'rifle' ? 1.0 : 0.72;
    this.muzzleFlash.scale.setScalar(scale);
  }

  public getMuzzleWorldPosition(camera: THREE.Camera): THREE.Vector3 {
    const v = new THREE.Vector3(0.24, -0.16, -0.95);
    return v.applyMatrix4(camera.matrixWorld);
  }

  public update(dt: number, isFpv: boolean, isScoped: boolean, isMoving: boolean): void {
    this.root.visible = isFpv && !isScoped;
    if (!this.root.visible) return;

    this.recoil = Math.max(0, this.recoil - dt * 5.2);
    this.equipAnim = Math.max(0, this.equipAnim - dt * 4.2);

    if (this.muzzleTimer > 0) {
      this.muzzleTimer -= dt;
      if (this.muzzleTimer <= 0) {
        this.muzzleFlash.visible = false;
      }
    }

    this.swayPhase += dt * (isMoving ? 9.5 : 2.1);
    const bobX = Math.cos(this.swayPhase * 0.5) * (isMoving ? 0.014 : 0.003);
    const bobY = Math.abs(Math.sin(this.swayPhase)) * (isMoving ? 0.016 : 0.004);

    // Combine gentle walk bob, equip raise, and crisp gunshot recoil kick!
    this.itemHolder.position.set(
      bobX,
      -bobY - this.equipAnim * 0.16 + this.recoil * 0.025,
      this.recoil * 0.13,
    );
    this.itemHolder.rotation.set(
      this.recoil * 0.16 - this.equipAnim * 0.35,
      0,
      -bobX * 1.4,
    );
  }
}
