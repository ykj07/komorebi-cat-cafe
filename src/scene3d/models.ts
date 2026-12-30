import * as THREE from 'three';
import { getCatById } from '../data/cats.ts';
import { PLOT_POSITIONS, SEAT_POSITIONS } from '../engine/game.ts';
import type { CatAccessoryId, CropType, SpecialGuestId, VisitorSpecies } from '../types.ts';
import { simTo3D } from './coords.ts';
import { findClip, swapWithHighPolyGLB } from './glbLoader.ts';
import {
  createChalkboardTexture,
  createGrassBumpTexture,
  createGrassTexture,
  createPatioBumpTexture,
  createPatioTexture,
  createPlasterWallTexture,
  createRoofBumpTexture,
  createRoofShingleTexture,
  createStoneMasonryTexture,
  createWoodBumpTexture,
  createWoodPlankTexture,
} from './textures.ts';

function matte(
  color: THREE.ColorRepresentation,
  roughness = 0.85,
  metalness = 0.04,
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function enableShadows(obj: THREE.Object3D, cast = true, receive = true): void {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = cast;
      child.receiveShadow = receive;
    }
  });
}

// === Playable 3D Barista Avatar (Player!) ===
export interface PlayerAvatarRig {
  group: THREE.Group;
  bodyPivot: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  headGroup: THREE.Group;
  walkTargetRing: THREE.Mesh;
  hasSkeletalRig: boolean;
  updateLocomotion: (
    mode: 'idle' | 'walk' | 'run' | 'jump' | 'wave' | 'cheer',
    speedRatio: number,
    dt: number,
  ) => void;
}

export function buildPlayerAvatar(): PlayerAvatarRig {
  const group = new THREE.Group();
  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  const skinMat = matte('#ffe0c2', 0.82);
  const hairMat = matte('#5b3b28', 0.86);
  const shirtMat = matte('#fff6e6', 0.88);
  const apronMat = matte('#c96844', 0.86);
  const pantsMat = matte('#526475', 0.9);
  const shoeMat = matte('#4d3324', 0.85);

  // Articulated Legs
  const makeLeg = (x: number): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.56, 0);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.3, 6, 8), pantsMat);
    leg.position.y = -0.22;
    pivot.add(leg);
    const shoe = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), shoeMat);
    shoe.scale.set(0.95, 0.65, 1.35);
    shoe.position.set(0, -0.46, 0.04);
    pivot.add(shoe);
    return pivot;
  };
  const leftLeg = makeLeg(-0.16);
  const rightLeg = makeLeg(0.16);
  bodyPivot.add(leftLeg, rightLeg);

  // Torso (cream knit sweater + terracotta café apron)
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.68, 14), shirtMat);
  torso.position.y = 0.88;
  bodyPivot.add(torso);

  const apron = new THREE.Mesh(new THREE.CylinderGeometry(0.295, 0.365, 0.62, 14, 1, false, -Math.PI * 0.42, Math.PI * 0.84), apronMat);
  apron.position.y = 0.84;
  bodyPivot.add(apron);

  // Apron pocket & little coffee pin + shoulder straps
  const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.05), matte('#b55937', 0.88));
  pocket.position.set(0, 0.72, 0.33);
  bodyPivot.add(pocket);

  for (const sx of [-0.14, 0.14]) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.34), apronMat);
    strap.position.set(sx, 1.06, 0.04);
    bodyPivot.add(strap);
  }

  // Cozy sage-green barista neckerchief scarf
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.065, 8, 16), matte('#689a6e', 0.86));
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 1.22;
  bodyPivot.add(scarf);
  const scarfKnot = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.22, 5), matte('#5a8c60', 0.86));
  scarfKnot.rotation.x = Math.PI - 0.35;
  scarfKnot.position.set(0.04, 1.11, 0.27);
  bodyPivot.add(scarfKnot);

  // Handwoven Wicker Foraging Backpack on back (holds collected valley ingredients!)
  const basketMat = matte('#c79156', 0.9);
  const basketTrim = matte('#8c5b34', 0.9);
  const backpack = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.17, 0.44, 10), basketMat);
  backpack.scale.set(1.1, 1, 0.78);
  backpack.position.set(0, 0.96, -0.38);
  bodyPivot.add(backpack);
  const bpRim = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.032, 6, 14), basketTrim);
  bpRim.rotation.x = Math.PI / 2;
  bpRim.scale.set(1.1, 0.78, 1);
  bpRim.position.set(0, 1.18, -0.38);
  bodyPivot.add(bpRim);
  // Cute tiny green sprout & berry peeking out of foraging backpack
  const bpLeaf = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), matte('#76be64', 0.82));
  bpLeaf.scale.set(1.2, 0.6, 0.8);
  bpLeaf.position.set(-0.07, 1.24, -0.36);
  bodyPivot.add(bpLeaf);
  const bpMush = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), matte('#de6056', 0.8));
  bpMush.position.set(0.08, 1.23, -0.4);
  bodyPivot.add(bpMush);

  // Articulated Arms with cozy cuff trim
  const makeArm = (x: number): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 1.14, 0);
    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.28, 6, 8), shirtMat);
    sleeve.position.y = -0.18;
    pivot.add(sleeve);
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.06, 10), matte('#e8d5bc', 0.88));
    cuff.position.y = -0.3;
    pivot.add(cuff);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 8), skinMat);
    hand.position.y = -0.38;
    pivot.add(hand);
    return pivot;
  };
  const leftArm = makeArm(-0.37);
  const rightArm = makeArm(0.37);
  bodyPivot.add(leftArm, rightArm);

  // Head + Hair + Barista Beret + Sparkling Eyes + Gentle Smile
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.54, 0);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 18, 16), skinMat);
  headGroup.add(head);

  // Cozy rounded hair cap + side bangs + fluffy back bun
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.385, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
    hairMat,
  );
  hairCap.rotation.x = -0.18;
  hairCap.position.set(0, 0.02, -0.02);
  headGroup.add(hairCap);

  const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 12), hairMat);
  hairBack.position.set(0, -0.05, -0.11);
  headGroup.add(hairBack);

  for (const bx of [-0.14, 0, 0.14]) {
    const bang = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), hairMat);
    bang.scale.set(1, 0.85, 0.55);
    bang.position.set(bx, 0.2, 0.31);
    headGroup.add(bang);
  }

  for (const ex of [-0.34, 0.34]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), skinMat);
    ear.position.set(ex, -0.02, 0);
    headGroup.add(ear);
  }

  const eyeMat = matte('#2a1e17', 0.2);
  const glintMat = matte('#ffffff', 0.1);
  const cheekMat = matte('#f28b94', 0.85);
  for (const ex of [-0.13, 0.13]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), eyeMat);
    eye.position.set(ex, 0.0, 0.33);
    headGroup.add(eye);

    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 6), glintMat);
    glint.position.set(ex + 0.018, 0.022, 0.375);
    headGroup.add(glint);

    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), cheekMat);
    cheek.scale.set(1.15, 0.6, 0.35);
    cheek.position.set(ex * 1.55, -0.08, 0.31);
    headGroup.add(cheek);
  }

  // Tiny warm smile curve
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.012, 6, 12, Math.PI), eyeMat);
  smile.rotation.z = Math.PI;
  smile.position.set(0, -0.08, 0.345);
  headGroup.add(smile);

  // Cozy Café Barista Beret Hat with tiny green coffee leaf pin
  const beret = new THREE.Mesh(new THREE.SphereGeometry(0.39, 16, 12), matte('#7f5234', 0.86));
  beret.scale.set(1.12, 0.42, 1.12);
  beret.position.set(-0.03, 0.33, -0.02);
  beret.rotation.z = 0.14;
  headGroup.add(beret);

  const beretPin = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), matte('#7cc46a', 0.7));
  beretPin.scale.set(1.3, 0.45, 0.7);
  beretPin.position.set(0.24, 0.36, 0.24);
  headGroup.add(beretPin);

  bodyPivot.add(headGroup);

  enableShadows(group, true, true);

  let mixer: THREE.AnimationMixer | null = null;
  let idleAction: THREE.AnimationAction | null = null;
  let walkAction: THREE.AnimationAction | null = null;
  let runAction: THREE.AnimationAction | null = null;
  let jumpAction: THREE.AnimationAction | null = null;
  let waveAction: THREE.AnimationAction | null = null;
  let cheerAction: THREE.AnimationAction | null = null;
  let currentMode: 'idle' | 'walk' | 'run' | 'jump' | 'wave' | 'cheer' = 'idle';

  // Soft glowing click-to-walk destination ring (added to scene separately by renderer3d)
  const walkTargetRing = new THREE.Mesh(
    new THREE.RingGeometry(0.32, 0.48, 24),
    new THREE.MeshBasicMaterial({
      color: '#ffe285',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    }),
  );
  walkTargetRing.rotation.x = -Math.PI / 2;
  walkTargetRing.position.y = 0.12;
  walkTargetRing.visible = false;

  const rig: PlayerAvatarRig = {
    group,
    bodyPivot,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    headGroup,
    walkTargetRing,
    hasSkeletalRig: false,
    updateLocomotion(mode, speedRatio, dt) {
      if (!mixer) return;
      if (mode !== currentMode) {
        currentMode = mode;
        const map = {
          idle: idleAction,
          walk: walkAction ?? idleAction,
          run: runAction ?? walkAction ?? idleAction,
          jump: jumpAction ?? runAction ?? idleAction,
          wave: waveAction ?? idleAction,
          cheer: cheerAction ?? idleAction,
        };
        const nextAct = map[mode];
        const fade = mode === 'jump' ? 0.1 : 0.18;
        if (nextAct) {
          for (const act of [idleAction, walkAction, runAction, jumpAction, waveAction, cheerAction]) {
            if (act && act !== nextAct) act.fadeOut(fade);
          }
          nextAct.reset().fadeIn(fade).play();
        }
      }
      if (mode === 'walk' && walkAction) {
        walkAction.timeScale = Math.max(0.7, Math.min(1.65, speedRatio * 1.18));
      } else if (mode === 'run' && runAction) {
        runAction.timeScale = Math.max(0.85, Math.min(1.55, speedRatio * 1.05));
      } else if (mode === 'jump' && jumpAction) {
        jumpAction.timeScale = 1.45;
      } else if (mode === 'wave' && waveAction) {
        waveAction.timeScale = 1.25;
      } else if (mode === 'cheer' && cheerAction) {
        cheerAction.timeScale = 1.1;
      } else if (mode === 'idle' && idleAction) {
        idleAction.timeScale = 1.0;
      }
      mixer.update(dt);
    },
  };

  // v10.2 Swap procedural avatar with CC0 skeletal-animated anime protagonist (idle / walk / jog / jump / greeting / cheer)!
  swapWithHighPolyGLB(
    bodyPivot,
    [...bodyPivot.children],
    'player_rigged.glb',
    {
      targetHeight: 1.88,
      groundAtZero: true,
      centerXZ: true,
    },
    (inst) => {
      if (inst.mixer) {
        mixer = inst.mixer;
        const idleClip = findClip(inst.clips, 'idle');
        const walkClip = findClip(inst.clips, 'walk');
        const runClip = findClip(inst.clips, 'jog') ?? findClip(inst.clips, 'run');
        const jumpClip = findClip(inst.clips, 'jump');
        const waveClip = findClip(inst.clips, 'greeting') ?? findClip(inst.clips, 'wave');
        const cheerClip = findClip(inst.clips, 'cheer');
        if (idleClip) idleAction = inst.mixer.clipAction(idleClip);
        if (walkClip) walkAction = inst.mixer.clipAction(walkClip);
        if (runClip) runAction = inst.mixer.clipAction(runClip);
        if (jumpClip) {
          jumpAction = inst.mixer.clipAction(jumpClip);
          jumpAction.setLoop(THREE.LoopOnce, 1);
          jumpAction.clampWhenFinished = true;
        }
        if (waveClip) {
          waveAction = inst.mixer.clipAction(waveClip);
          waveAction.setLoop(THREE.LoopOnce, 1);
          waveAction.clampWhenFinished = true;
        }
        if (cheerClip) {
          cheerAction = inst.mixer.clipAction(cheerClip);
          cheerAction.setLoop(THREE.LoopRepeat, Infinity);
        }
        const starter = idleAction ?? walkAction;
        if (starter) starter.play();
        rig.hasSkeletalRig = true;
      }
    },
  );

  return rig;
}

export interface CafeCabinRig {
  group: THREE.Group;
  counterGroup: THREE.Group;
  pourOverGroup: THREE.Group;
  espressoGroup: THREE.Group;
  matchaGroup: THREE.Group;
  bakeryGroup: THREE.Group;
  starlightGroup: THREE.Group;
  vinylGroup: THREE.Group;
  vinylDisc: THREE.Object3D;
  snowRoofGroup: THREE.Group;
  smokePuffs: THREE.Mesh[];
  windowMat: THREE.MeshStandardMaterial;
  porchLight: THREE.PointLight;
  hitBox: THREE.Mesh;
}

export function buildCafeCabin(): CafeCabinRig {
  const group = new THREE.Group();
  const center = simTo3D(692, 305, 0);
  group.position.set(center.x, 0, center.z);

  const woodTex = createWoodPlankTexture('#b68153');
  const darkWoodTex = createWoodPlankTexture('#9a663d');
  const woodBump = createWoodBumpTexture();
  const plasterTex = createPlasterWallTexture();
  const roofTex = createRoofShingleTexture();
  const roofBump = createRoofBumpTexture();
  const stoneTex = createStoneMasonryTexture();

  const deckMat = new THREE.MeshStandardMaterial({
    map: woodTex,
    bumpMap: woodBump,
    bumpScale: 0.04,
    roughness: 0.86,
  });
  const counterWoodMat = new THREE.MeshStandardMaterial({
    map: darkWoodTex,
    bumpMap: woodBump,
    bumpScale: 0.04,
    roughness: 0.86,
  });
  const wallMat = new THREE.MeshStandardMaterial({ map: plasterTex, roughness: 0.9 });
  const roofMat = new THREE.MeshStandardMaterial({
    map: roofTex,
    bumpMap: roofBump,
    bumpScale: 0.07,
    roughness: 0.84,
  });
  const stonePlinthMat = new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.92 });
  const beamMat = matte('#7a4e30', 0.88);
  const shutterMat = matte('#6d9470', 0.86);

  // Bevelled cut-stone foundation plinth + raised wooden cabin porch deck
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.56, 4.6), stonePlinthMat);
  plinth.position.set(0, 0.28, -0.35);
  group.add(plinth);

  const deck = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.36, 5.4), deckMat);
  deck.position.set(0, 0.18, 0.3);
  group.add(deck);

  // Main warm plaster cottage walls
  const body = new THREE.Mesh(new THREE.BoxGeometry(11.2, 4.1, 4.2), wallMat);
  body.position.set(0, 2.3, -0.35);
  group.add(body);

  // Timber corner & mid pillars
  for (const bx of [-5.52, -1.8, 1.8, 5.52]) {
    for (const bz of [-2.4, 1.72]) {
      if (Math.abs(bx) < 3 && bz > 0) continue; // Keep front serving window open
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.36, 4.25, 0.36), beamMat);
      post.position.set(bx, 2.32, bz);
      group.add(post);
    }
  }

  // Warm glowing café interior window + wooden mullions + interior shelves
  const windowMat = new THREE.MeshStandardMaterial({
    color: '#ffe5b0',
    emissive: '#f5a847',
    emissiveIntensity: 0.35,
    roughness: 0.45,
  });
  const windowPane = new THREE.Mesh(new THREE.BoxGeometry(9.4, 2.4, 0.16), windowMat);
  windowPane.position.set(0, 2.48, 1.72);
  group.add(windowPane);

  // Side Cottage Windows (Left & Right walls) with sage-green shutters & blooming flower boxes!
  for (const side of [-1, 1]) {
    const swGroup = new THREE.Group();
    swGroup.position.set(side * 5.62, 2.45, -0.35);
    swGroup.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;

    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.65, 1.45, 0.12), windowMat);
    swGroup.add(glass);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.85, 1.65, 0.08), beamMat);
    frame.position.z = -0.02;
    swGroup.add(frame);
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.48, 0.16), beamMat);
    swGroup.add(crossV);
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.09, 0.16), beamMat);
    swGroup.add(crossH);

    // Hinged sage-green shutters flanking the side window
    for (const sx of [-1.14, 1.14]) {
      const shutter = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.56, 0.09), shutterMat);
      shutter.position.set(sx, 0, 0.04);
      swGroup.add(shutter);
    }

    // Terracotta flower window-box + blossoms beneath sill
    const sillBox = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.32, 0.42), matte('#c76e4a', 0.86));
    sillBox.position.set(0, -0.92, 0.18);
    swGroup.add(sillBox);
    for (const fx of [-0.6, 0, 0.6]) {
      const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), matte('#5d9e59', 0.86));
      bush.position.set(fx, -0.68, 0.2);
      swGroup.add(bush);
      const fl = new THREE.Mesh(new THREE.SphereGeometry(0.09, 7, 7), matte(fx === 0 ? '#ffe082' : '#f7a8be', 0.78));
      fl.position.set(fx, -0.52, 0.28);
      swGroup.add(fl);
    }
    group.add(swGroup);
  }

  // Wooden window frame & decorative vertical mullions
  const frameTop = new THREE.Mesh(new THREE.BoxGeometry(9.7, 0.22, 0.28), beamMat);
  frameTop.position.set(0, 3.68, 1.78);
  group.add(frameTop);
  for (const mx of [-3.1, 0, 3.1]) {
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.35, 0.22), beamMat);
    mullion.position.set(mx, 2.48, 1.78);
    group.add(mullion);
  }
  const midMullion = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.1, 0.22), beamMat);
  midMullion.position.set(0, 2.95, 1.78);
  group.add(midMullion);

  // Hanging potted trailing ivy baskets on left & right eaves!
  for (const px of [-4.6, 4.6]) {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.2, 0.34, 10), matte('#c97752', 0.85));
    pot.position.set(px, 2.95, 2.35);
    group.add(pot);
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.65, 6), matte('#8a684a', 0.9));
    rope.position.set(px, 3.4, 2.35);
    group.add(rope);
    const foliage = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 1), matte('#5a9858', 0.85));
    foliage.position.set(px, 3.16, 2.35);
    group.add(foliage);
    const trail = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.55, 6), matte('#6aa862', 0.85));
    trail.rotation.x = Math.PI;
    trail.position.set(px + (px > 0 ? 0.12 : -0.12), 2.75, 2.48);
    group.add(trail);
  }

  // Pitched cozy shingled terracotta roof + exposed timber eaves rafters!
  const roofTrimMat = matte('#743826', 0.88);
  const roofLeft = new THREE.Mesh(new THREE.BoxGeometry(12.8, 0.32, 3.55), roofMat);
  roofLeft.position.set(0, 5.2, -1.6);
  roofLeft.rotation.x = -0.52;
  group.add(roofLeft);

  const roofRight = new THREE.Mesh(new THREE.BoxGeometry(12.8, 0.32, 3.55), roofMat);
  roofRight.position.set(0, 5.2, 1.1);
  roofRight.rotation.x = 0.52;
  group.add(roofRight);

  // Exposed wooden eaves rafters lining the underside of front & back slopes
  for (let r = -5; r <= 5; r++) {
    const rx = r * 1.18;
    const fRafter = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 3.4), beamMat);
    fRafter.position.set(rx, 4.98, 1.04);
    fRafter.rotation.x = 0.52;
    group.add(fRafter);

    const bRafter = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 3.4), beamMat);
    bRafter.position.set(rx, 4.98, -1.54);
    bRafter.rotation.x = -0.52;
    group.add(bRafter);
  }

  // Roof gable triangle fill
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-2.3, 0);
  gableShape.lineTo(2.3, 0);
  gableShape.lineTo(0, 1.8);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 11.1, bevelEnabled: false });
  gableGeo.rotateY(Math.PI / 2);
  gableGeo.translate(-5.55, 4.3, -0.25);
  const gable = new THREE.Mesh(gableGeo, wallMat);
  group.add(gable);

  // Ridge cap
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(12.92, 0.3, 0.42), roofTrimMat);
  ridge.position.set(0, 6.08, -0.25);
  group.add(ridge);

  // Properly angled pitched snow blanket matching the exact roof slopes!
  const snowRoofGroup = new THREE.Group();
  const snowMat = matte('#fbfdff', 0.72);
  const snowBack = new THREE.Mesh(new THREE.BoxGeometry(12.9, 0.18, 3.5), snowMat);
  snowBack.position.set(0, 5.38, -1.55);
  snowBack.rotation.x = -0.52;
  snowRoofGroup.add(snowBack);
  const snowFront = new THREE.Mesh(new THREE.BoxGeometry(12.9, 0.18, 3.5), snowMat);
  snowFront.position.set(0, 5.38, 1.05);
  snowFront.rotation.x = 0.52;
  snowRoofGroup.add(snowFront);
  const snowRidge = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 12.92, 10), snowMat);
  snowRidge.rotation.z = Math.PI / 2;
  snowRidge.position.set(0, 6.22, -0.25);
  snowRoofGroup.add(snowRidge);
  snowRoofGroup.visible = false;
  group.add(snowRoofGroup);

  // Brick chimney + gentle rising 3D smoke puffs!
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.3, 1.15), matte('#b4664e', 0.9));
  chimney.position.set(4.1, 6.1, -1.0);
  group.add(chimney);
  const chimneyCap = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.26, 1.38), matte('#944e39', 0.9));
  chimneyCap.position.set(4.1, 7.28, -1.0);
  group.add(chimneyCap);

  const smokePuffs: THREE.Mesh[] = [];
  for (let s = 0; s < 5; s++) {
    const puffMat = new THREE.MeshStandardMaterial({
      color: '#fff9f0',
      transparent: true,
      opacity: 0.45,
      roughness: 1,
    });
    const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 1), puffMat);
    puff.position.set(4.1, 7.6 + s * 0.65, -1.0);
    puff.castShadow = false;
    puff.receiveShadow = false;
    group.add(puff);
    smokePuffs.push(puff);
  }

  // Cute wooden cat-ear roof signboard clearly above eaves
  const signGroup = new THREE.Group();
  signGroup.position.set(0, 5.48, 2.15);
  const signBoard = new THREE.Mesh(new THREE.BoxGeometry(4.3, 1.18, 0.22), matte('#fff6e2', 0.82));
  signGroup.add(signBoard);
  const signFrame = new THREE.Mesh(new THREE.BoxGeometry(4.52, 1.38, 0.16), beamMat);
  signFrame.position.z = -0.05;
  signGroup.add(signFrame);
  for (const bx of [-1.45, 1.45]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.8, 0.8), beamMat);
    strut.position.set(bx, -0.55, -0.45);
    signGroup.add(strut);
  }
  const earGeo = new THREE.ConeGeometry(0.32, 0.52, 4);
  const earL = new THREE.Mesh(earGeo, beamMat);
  earL.position.set(-1.35, 0.85, -0.02);
  earL.rotation.y = Math.PI / 4;
  signGroup.add(earL);
  const earR = earL.clone();
  earR.position.x = 1.35;
  signGroup.add(earR);

  const signCanvas = document.createElement('canvas');
  signCanvas.width = 512;
  signCanvas.height = 140;
  const sctx = signCanvas.getContext('2d');
  if (sctx) {
    sctx.fillStyle = '#fff6e2';
    sctx.fillRect(0, 0, 512, 140);
    sctx.fillStyle = '#6b4226';
    sctx.font = '700 66px "Noto Serif SC", Georgia, serif';
    sctx.textAlign = 'center';
    sctx.textBaseline = 'middle';
    sctx.fillText('森 间 猫 咖', 256, 74);
  }
  const signTex = new THREE.CanvasTexture(signCanvas);
  signTex.colorSpace = THREE.SRGBColorSpace;
  const signFace = new THREE.Mesh(
    new THREE.PlaneGeometry(4.16, 1.08),
    new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.78 }),
  );
  signFace.position.z = 0.12;
  signGroup.add(signFace);
  group.add(signGroup);

  // Striped 3D sloped fabric awning with delicate front valance
  const awningGroup = new THREE.Group();
  awningGroup.position.set(0, 3.68, 2.38);
  const stripeCount = 10;
  const awWidth = 11.4;
  const stripeW = awWidth / stripeCount;
  for (let i = 0; i < stripeCount; i++) {
    const color = i % 2 === 0 ? '#d87454' : '#fdf5e6';
    const mat = matte(color, 0.84);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(stripeW - 0.015, 0.12, 1.65), mat);
    panel.position.set(-awWidth / 2 + (i + 0.5) * stripeW, 0.12, 0);
    panel.rotation.x = 0.34;
    awningGroup.add(panel);

    const flap = new THREE.Mesh(new THREE.BoxGeometry(stripeW - 0.04, 0.32, 0.08), mat);
    flap.position.set(-awWidth / 2 + (i + 0.5) * stripeW, -0.32, 0.76);
    awningGroup.add(flap);
  }

  // 3 Warm Brass Pendant Lamps hanging neatly beneath the striped awning
  const brassMat = matte('#c78d42', 0.36, 0.58);
  const pendantGlowMat = new THREE.MeshStandardMaterial({
    color: '#fff2c4',
    emissive: '#ffb84a',
    emissiveIntensity: 0.72,
    roughness: 0.3,
  });
  for (const lx of [-3.3, 0, 3.3]) {
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.42, 6), beamMat);
    cord.position.set(lx, -0.18, 0.22);
    awningGroup.add(cord);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.2, 12, 1, true), brassMat);
    shade.position.set(lx, -0.42, 0.22);
    awningGroup.add(shade);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), pendantGlowMat);
    bulb.position.set(lx, -0.5, 0.22);
    awningGroup.add(bulb);
  }
  group.add(awningGroup);

  // Visible Interior Wooden Shelf with Coffee Bean Jars & Ceramic Pitchers behind window mullions
  const shelfBar = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.1, 0.26), beamMat);
  shelfBar.position.set(0, 2.38, 1.84);
  group.add(shelfBar);
  // v22.0 High-Craft Glass & Brushed-Brass Coffee Bean Apothecary Canisters
  const beanColors = ['#3d2314', '#4e6b3e', '#b56e28', '#8f3f24', '#4a3222', '#c4923e'];
  const glassJarMat = new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    roughness: 0.08,
    metalness: 0.05,
    transmission: 0.55,
    transparent: true,
    opacity: 0.62,
    clearcoat: 1.0,
    envMapIntensity: 1.8,
  });
  const brassLidMat = new THREE.MeshPhysicalMaterial({
    color: '#d9a452',
    roughness: 0.22,
    metalness: 0.88,
    clearcoat: 0.7,
    envMapIntensity: 2.0,
  });
  const labelMat = matte('#f7efe0', 0.65);
  for (let j = 0; j < 6; j++) {
    const jx = -3.8 + j * 1.52;
    const fill = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.118, 0.24, 20), matte(beanColors[j], 0.52));
    fill.position.set(jx, 2.55, 1.85);
    group.add(fill);
    const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.138, 0.35, 24), glassJarMat);
    jar.position.set(jx, 2.6, 1.85);
    group.add(jar);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.136, 0.139, 0.11, 24), labelMat);
    band.position.set(jx, 2.6, 1.85);
    group.add(band);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.142, 0.138, 0.055, 24), brassLidMat);
    lid.position.set(jx, 2.79, 1.85);
    group.add(lid);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 10), brassLidMat);
    knob.position.set(jx, 2.835, 1.85);
    group.add(knob);
  }

  // v22.0 Replace blocky dodecahedron ivy blobs with sculpted HD PBR hanging hydrangea & fern baskets!
  for (const side of [-1, 1]) {
    const hangingPlanter = new THREE.Group();
    hangingPlanter.position.set(side * 5.45, 2.65, 2.05);
    swapWithHighPolyGLB(hangingPlanter, [], side < 0 ? 'fern_hd.glb' : 'hydrangea_hd.glb', {
      targetHeight: 1.05,
      groundAtZero: true,
      centerXZ: true,
      rotY: side * 0.7,
    });
    group.add(hangingPlanter);
    // Cozy Potted Lemon/Citrus Tree flanking porch ends (v10.2 HD PBR potted_lemon_hd.glb)
    const lemonSlot = new THREE.Group();
    lemonSlot.position.set(side * 5.55, 0.34, 2.48);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.26, 0.48, 10), matte('#c76e4a', 0.85));
    pot.position.y = 0.24;
    lemonSlot.add(pot);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.72, 7), beamMat);
    stem.position.y = 0.71;
    lemonSlot.add(stem);
    const bush = new THREE.Mesh(new THREE.IcosahedronGeometry(0.46, 1), matte('#5d9a57', 0.86));
    bush.position.y = 1.18;
    lemonSlot.add(bush);
    for (let o = 0; o < 3; o++) {
      const citrus = new THREE.Mesh(new THREE.SphereGeometry(0.08, 7, 7), matte('#f5a638', 0.55));
      citrus.position.set((o - 1) * 0.22, 1.14 + (o % 2) * 0.18, 0.38);
      lemonSlot.add(citrus);
    }
    swapWithHighPolyGLB(lemonSlot, [...lemonSlot.children], 'potted_lemon_hd.glb', {
      targetHeight: 1.95,
      groundAtZero: true,
      centerXZ: true,
      rotY: side > 0 ? 0.6 : -0.6,
    });
    group.add(lemonSlot);
  }

  // Interactive Serving Counter with plank texture & stacked ceramic mugs!
  const counterGroup = new THREE.Group();
  counterGroup.position.set(0, 0.35, 2.35);
  const counterBody = new THREE.Mesh(new THREE.BoxGeometry(10.2, 1.35, 1.25), counterWoodMat);
  counterBody.position.y = 0.68;
  counterGroup.add(counterBody);

  const counterTopMat = new THREE.MeshPhysicalMaterial({
    color: '#efe4d3',
    roughness: 0.24,
    metalness: 0.04,
    clearcoat: 0.72,
    clearcoatRoughness: 0.16,
    envMapIntensity: 1.4,
  });
  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.22, 1.5), counterTopMat);
  counterTop.position.y = 1.44;
  counterGroup.add(counterTop);
  const brassTrim = new THREE.Mesh(new THREE.BoxGeometry(10.64, 0.045, 0.04), brassLidMat);
  brassTrim.position.set(0, 1.44, 0.755);
  counterGroup.add(brassTrim);

  // Sculpted HD ceramic teacups accent on left edge of counter
  for (let m = 0; m < 2; m++) {
    const cupSlot = new THREE.Group();
    cupSlot.position.set(-4.2 + m * 0.42, 1.55, 0.12);
    const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.22, 12), matte(m === 0 ? '#fff9ee' : '#f4d3be', 0.5));
    mug.position.y = 0.11;
    cupSlot.add(mug);
    swapWithHighPolyGLB(cupSlot, [mug], 'teacup_hd.glb', {
      targetHeight: 0.34,
      groundAtZero: true,
      centerXZ: true,
      rotY: m * 1.1,
    });
    counterGroup.add(cupSlot);
  }

  // Equipment on counter (y = 1.55)
  const pourOverGroup = new THREE.Group();
  pourOverGroup.position.set(-2.3, 1.55, 0);
  const kettleBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.38, 0.62, 14),
    matte('#cc7d43', 0.38, 0.45),
  );
  kettleBody.position.y = 0.31;
  pourOverGroup.add(kettleBody);
  const kettleLid = new THREE.Mesh(
    new THREE.SphereGeometry(0.26, 12, 8),
    matte('#a65c2b', 0.4, 0.45),
  );
  kettleLid.scale.y = 0.5;
  kettleLid.position.y = 0.64;
  pourOverGroup.add(kettleLid);
  swapWithHighPolyGLB(pourOverGroup, [kettleBody, kettleLid], 'coffee_maker_hd.glb', {
    targetHeight: 0.92,
    groundAtZero: true,
    centerXZ: true,
  });
  counterGroup.add(pourOverGroup);

  const espressoGroup = new THREE.Group();
  espressoGroup.position.set(-2.3, 1.55, 0);
  const espBody = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.15, 0.85), matte('#c25444', 0.45, 0.25));
  espBody.position.y = 0.58;
  espressoGroup.add(espBody);
  const espPanel = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.48, 0.1), matte('#ece5d9', 0.35, 0.4));
  espPanel.position.set(0, 0.68, 0.42);
  espressoGroup.add(espPanel);
  const espCup = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.13, 0.24, 12), matte('#fffaf0', 0.5));
  espCup.position.set(0, 0.14, 0.36);
  espressoGroup.add(espCup);
  espressoGroup.visible = false;
  counterGroup.add(espressoGroup);

  const matchaGroup = new THREE.Group();
  matchaGroup.position.set(-0.6, 1.55, 0.1);
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.24, 0.32, 14), matte('#3d4c40', 0.8));
  bowl.position.y = 0.16;
  matchaGroup.add(bowl);
  const matchaTop = new THREE.Mesh(new THREE.CircleGeometry(0.32, 14), matte('#82bc64', 0.7));
  matchaTop.rotation.x = -Math.PI / 2;
  matchaTop.position.y = 0.325;
  matchaGroup.add(matchaTop);
  matchaGroup.visible = false;
  counterGroup.add(matchaGroup);

  const bakeryGroup = new THREE.Group();
  bakeryGroup.position.set(1.1, 1.55, 0.05);
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.62, 0.09, 18), matte('#f5dfc0', 0.7));
  plate.position.y = 0.045;
  bakeryGroup.add(plate);
  const croissant = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.1, 8, 12, Math.PI * 1.2), matte('#d98d44', 0.8));
  croissant.rotation.x = Math.PI / 2;
  croissant.position.set(-0.2, 0.18, 0.05);
  bakeryGroup.add(croissant);
  const cake = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.28, 12), matte('#f7bec6', 0.85));
  cake.position.set(0.22, 0.22, -0.05);
  bakeryGroup.add(cake);
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.62, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.32,
      roughness: 0.12,
      metalness: 0.1,
    }),
  );
  dome.position.y = 0.08;
  bakeryGroup.add(dome);
  bakeryGroup.visible = false;
  counterGroup.add(bakeryGroup);

  const starlightGroup = new THREE.Group();
  starlightGroup.position.set(2.6, 1.55, 0);
  const decGlass = new THREE.Mesh(
    new THREE.SphereGeometry(0.36, 14, 12),
    new THREE.MeshStandardMaterial({
      color: '#7da8f5',
      emissive: '#5d8be8',
      emissiveIntensity: 0.65,
      roughness: 0.25,
    }),
  );
  decGlass.position.y = 0.42;
  starlightGroup.add(decGlass);
  const decNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.28, 10), matte('#dbe8ff', 0.3));
  decNeck.position.y = 0.82;
  starlightGroup.add(decNeck);
  starlightGroup.visible = false;
  counterGroup.add(starlightGroup);

  const vinylGroup = new THREE.Group();
  vinylGroup.position.set(4.1, 1.55, 0);
  const vBox = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.34, 0.95), matte('#6d442b', 0.8));
  vBox.position.y = 0.17;
  vinylGroup.add(vBox);
  const vinylDisc = new THREE.Group();
  vinylDisc.position.set(0, 0.36, 0);
  const discMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 20), matte('#242329', 0.35));
  vinylDisc.add(discMesh);
  const discLabel = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.05, 14), matte('#db7754', 0.7));
  vinylDisc.add(discLabel);
  const discDot = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 0.04), matte('#ffe8be', 0.5));
  discDot.position.x = 0.24;
  vinylDisc.add(discDot);
  vinylGroup.add(vinylDisc);
  vinylGroup.visible = false;
  counterGroup.add(vinylGroup);

  group.add(counterGroup);

  const hitBox = new THREE.Mesh(
    new THREE.BoxGeometry(11.4, 3.2, 2.8),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitBox.position.set(0, 1.8, 2.3);
  hitBox.userData = { kind: 'counter' };
  group.add(hitBox);

  const porchLight = new THREE.PointLight('#ffbe6b', 1.4, 28, 1.25);
  porchLight.position.set(0, 4.1, 5.1);
  group.add(porchLight);

  enableShadows(group, true, true);
  dome.castShadow = false;
  hitBox.castShadow = false;
  hitBox.receiveShadow = false;
  for (const sp of smokePuffs) {
    sp.castShadow = false;
    sp.receiveShadow = false;
  }

  return {
    group,
    counterGroup,
    pourOverGroup,
    espressoGroup,
    matchaGroup,
    bakeryGroup,
    starlightGroup,
    vinylGroup,
    vinylDisc,
    snowRoofGroup,
    smokePuffs,
    windowMat,
    porchLight,
    hitBox,
  };
}

export interface PlotRig {
  index: number;
  group: THREE.Group;
  lockedGroup: THREE.Group;
  unlockedGroup: THREE.Group;
  soilMat: THREE.MeshStandardMaterial;
  plantsGroup: THREE.Group;
  fruitsGroup: THREE.Group;
  ripeStar: THREE.Mesh;
  hitBox: THREE.Mesh;
}

export interface GardenRig {
  group: THREE.Group;
  greenhouseGroup: THREE.Group;
  plots: PlotRig[];
}

export function buildGardenArea(): GardenRig {
  const group = new THREE.Group();
  const bedWoodTex = createWoodPlankTexture('#a47147');
  const bedWoodMat = new THREE.MeshStandardMaterial({ map: bedWoodTex, roughness: 0.88 });

  // Wooden fence behind garden plots
  const fenceCenter = simTo3D(260, 382, 0);
  const fenceGroup = new THREE.Group();
  fenceGroup.position.set(fenceCenter.x, 0, fenceCenter.z);
  const fenceMat = matte('#9d714a', 0.9);
  for (let i = -3; i <= 3; i++) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.15, 0.24), fenceMat);
    post.position.set(i * 1.55, 0.58, 0);
    fenceGroup.add(post);
  }
  const rail1 = new THREE.Mesh(new THREE.BoxGeometry(9.8, 0.16, 0.12), matte('#b6875d', 0.9));
  rail1.position.set(0, 0.85, 0);
  fenceGroup.add(rail1);
  const rail2 = rail1.clone();
  rail2.position.y = 0.42;
  fenceGroup.add(rail2);
  enableShadows(fenceGroup, true, true);
  group.add(fenceGroup);

  // Unlockable Arched Glass Greenhouse positioned cleanly outside all 4 beds
  const greenhouseGroup = new THREE.Group();
  const ghCenter = simTo3D(260, 520, 0);
  greenhouseGroup.position.set(ghCenter.x, 0, ghCenter.z);
  const frameMat = matte('#f0eadb', 0.72);
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#dff4ff',
    transparent: true,
    opacity: 0.2,
    roughness: 0.1,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });

  for (const gx of [-5.5, 5.5]) {
    for (const gz of [-4.6, 4.6]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.6, 0.22), frameMat);
      p.position.set(gx, 1.8, gz);
      greenhouseGroup.add(p);
    }
  }
  for (const gz of [-4.6, 0, 4.6]) {
    const arch = new THREE.Mesh(new THREE.TorusGeometry(5.5, 0.11, 8, 24, Math.PI), frameMat);
    arch.position.set(0, 3.5, gz);
    greenhouseGroup.add(arch);
  }
  const ghRoof = new THREE.Mesh(
    new THREE.CylinderGeometry(5.45, 5.45, 9.2, 20, 1, true, 0, Math.PI),
    glassMat,
  );
  ghRoof.rotation.z = Math.PI / 2;
  ghRoof.rotation.y = Math.PI / 2;
  ghRoof.position.set(0, 3.5, 0);
  greenhouseGroup.add(ghRoof);
  greenhouseGroup.visible = false;
  group.add(greenhouseGroup);

  const plots: PlotRig[] = [];
  const fruitColors: Record<CropType, string> = {
    coffee: '#c84b31',
    berry: '#e8556d',
    matcha: '#a8e070',
    honey: '#ffd65c',
  };

  for (let i = 0; i < PLOT_POSITIONS.length; i++) {
    const def = PLOT_POSITIONS[i];
    const pos = simTo3D(def.x, def.y, 0);
    const pGroup = new THREE.Group();
    pGroup.position.set(pos.x, 0, pos.z);

    const lockedGroup = new THREE.Group();
    const outline = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 0.12, 2.3),
      new THREE.MeshStandardMaterial({ color: '#6b8c58', roughness: 0.95, transparent: true, opacity: 0.65 }),
    );
    outline.position.y = 0.06;
    lockedGroup.add(outline);
    const stake = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.75, 0.14), matte('#8a6240', 0.9));
    stake.position.y = 0.38;
    lockedGroup.add(stake);
    const miniBoard = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.42, 0.1), matte('#dfcfb3', 0.88));
    miniBoard.position.y = 0.72;
    lockedGroup.add(miniBoard);
    pGroup.add(lockedGroup);

    const unlockedGroup = new THREE.Group();
    const bedFrame = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.52, 2.45), bedWoodMat);
    bedFrame.position.y = 0.26;
    unlockedGroup.add(bedFrame);

    // Timber corner posts for extra handcrafted detail
    const cornerMat = matte('#7c5030', 0.9);
    for (const cx of [-1.64, 1.64]) {
      for (const cz of [-1.16, 1.16]) {
        const cp = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.62, 0.2), cornerMat);
        cp.position.set(cx, 0.31, cz);
        unlockedGroup.add(cp);
      }
    }

    const soilMat = matte('#634431', 0.95);
    const soil = new THREE.Mesh(new THREE.BoxGeometry(3.02, 0.16, 2.08), soilMat);
    soil.position.y = 0.48;
    unlockedGroup.add(soil);

    const plantsGroup = new THREE.Group();
    plantsGroup.position.y = 0.56;
    const fruitsGroup = new THREE.Group();
    const fruitMat = matte(fruitColors[def.crop], 0.52);

    const bushCoords = [
      [-0.86, -0.18],
      [0, 0.24],
      [0.86, -0.18],
    ];

    if (def.crop === 'coffee') {
      // Sculpted woody coffee shrubs with glossy foliage & ruby coffee cherries
      const stemMat = matte('#6d4930', 0.9);
      const leafMat = matte('#3f7d47', 0.72);
      for (const [bx, bz] of bushCoords) {
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.55, 6), stemMat);
        stem.position.set(bx, 0.27, bz);
        plantsGroup.add(stem);
        const crown1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.38, 1), leafMat);
        crown1.scale.set(1.1, 0.78, 1.1);
        crown1.position.set(bx, 0.58, bz);
        plantsGroup.add(crown1);
        const crown2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.26, 1), matte('#539455', 0.75));
        crown2.position.set(bx + 0.18, 0.72, bz + 0.1);
        plantsGroup.add(crown2);
        for (const [fx, fy, fz] of [
          [-0.18, 0.64, 0.26],
          [0.2, 0.58, 0.22],
          [0.02, 0.84, -0.06],
        ]) {
          const cherry = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 8), fruitMat);
          cherry.position.set(bx + fx, fy, bz + fz);
          fruitsGroup.add(cherry);
        }
      }
    } else if (def.crop === 'berry') {
      // Trailing strawberry vines with white 5-petal blossoms & conical red berries
      const vineMat = matte('#539952', 0.82);
      const blossomMat = matte('#fffdf5', 0.7);
      for (const [bx, bz] of bushCoords) {
        const mound = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), vineMat);
        mound.scale.set(1.15, 0.52, 1.05);
        mound.position.set(bx, 0.16, bz);
        plantsGroup.add(mound);
        const blossom = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.06, 0.04, 5), blossomMat);
        blossom.position.set(bx - 0.18, 0.36, bz - 0.12);
        plantsGroup.add(blossom);
        for (const [fx, fy, fz] of [
          [-0.22, 0.24, 0.34],
          [0.2, 0.26, 0.32],
          [0.04, 0.4, 0.08],
        ]) {
          const berry = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.22, 7), fruitMat);
          berry.rotation.x = Math.PI;
          berry.position.set(bx + fx, fy, bz + fz);
          fruitsGroup.add(berry);
        }
      }
    } else if (def.crop === 'matcha') {
      // Manicured terraced Japanese green tea hedge rows with bright young shoots
      const baseTeaMat = matte('#458749', 0.86);
      const tipTeaMat = matte('#95d466', 0.78);
      for (const rz of [-0.46, 0.46]) {
        const row = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 2.0, 6, 10), baseTeaMat);
        row.rotation.z = Math.PI / 2;
        row.position.set(0, 0.28, rz);
        plantsGroup.add(row);
        for (let t = -3; t <= 3; t++) {
          const shoot = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.22, 5), tipTeaMat);
          shoot.position.set(t * 0.34, 0.62, rz);
          fruitsGroup.add(shoot);
        }
      }
    } else {
      // Tall golden honeyflower & sunflower stalks with glowing pollen centers
      const stalkMat = matte('#589452', 0.86);
      const petalMat = matte('#ffd452', 0.72);
      const centerMat = matte('#8c4f24', 0.85);
      for (const [bx, bz] of [
        [-0.95, -0.25],
        [-0.35, 0.32],
        [0.35, -0.2],
        [0.95, 0.25],
      ]) {
        const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.76, 6), stalkMat);
        stalk.position.set(bx, 0.38, bz);
        plantsGroup.add(stalk);
        const head = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.08, 10), petalMat);
        head.rotation.x = Math.PI / 2 - 0.35;
        head.position.set(bx, 0.82, bz + 0.04);
        fruitsGroup.add(head);
        const core = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), centerMat);
        core.scale.z = 0.5;
        core.position.set(bx, 0.84, bz + 0.09);
        fruitsGroup.add(core);
      }
    }

    plantsGroup.add(fruitsGroup);
    unlockedGroup.add(plantsGroup);

    const ripeStar = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.26, 0),
      new THREE.MeshStandardMaterial({
        color: '#ffe27a',
        emissive: '#f5b83d',
        emissiveIntensity: 0.7,
        roughness: 0.25,
      }),
    );
    ripeStar.position.set(0, 1.9, 0);
    ripeStar.visible = false;
    unlockedGroup.add(ripeStar);

    enableShadows(unlockedGroup, true, true);
    pGroup.add(unlockedGroup);

    const hitBox = new THREE.Mesh(
      new THREE.BoxGeometry(3.6, 1.8, 2.7),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hitBox.position.y = 0.9;
    hitBox.userData = { kind: 'plot', index: i, wx: def.x, wy: def.y };
    pGroup.add(hitBox);

    group.add(pGroup);
    plots.push({
      index: i,
      group: pGroup,
      lockedGroup,
      unlockedGroup,
      soilMat,
      plantsGroup,
      fruitsGroup,
      ripeStar,
      hitBox,
    });
  }

  return { group, greenhouseGroup, plots };
}

export interface CourtyardDecorRig {
  group: THREE.Group;
  sakuraGroup: THREE.Group;
  saplingGroup: THREE.Group;
  fountainGroup: THREE.Group;
  stonePlaceholderGroup: THREE.Group;
  lanternGroup: THREE.Group;
  lanternLights: THREE.PointLight[];
  lanternBulbMats: THREE.MeshStandardMaterial[];
  fountainStar: THREE.Mesh;
  fountainLight: THREE.PointLight;
  pathwayLanternMats: THREE.MeshStandardMaterial[];
}

export function buildCourtyardDecor(): CourtyardDecorRig {
  const group = new THREE.Group();

  // 1. Right Courtyard Sakura Tree vs Sapling
  const treePos = simTo3D(1055, 440, 0);
  const sakuraGroup = new THREE.Group();
  sakuraGroup.position.set(treePos.x, 0, treePos.z);

  const trunkMat = matte('#74503c', 0.92);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.56, 3.6, 10), trunkMat);
  trunk.position.y = 1.8;
  sakuraGroup.add(trunk);

  const branch1 = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 1.9, 8), trunkMat);
  branch1.position.set(-0.65, 3.3, 0.15);
  branch1.rotation.z = 0.65;
  sakuraGroup.add(branch1);

  const branch2 = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 1.9, 8), trunkMat);
  branch2.position.set(0.65, 3.4, -0.15);
  branch2.rotation.z = -0.6;
  sakuraGroup.add(branch2);

  const puffs: Array<[number, number, number, number, string]> = [
    [0, 4.7, 0, 1.85, '#f9c6d6'],
    [-1.45, 4.1, 0.35, 1.4, '#f5b1c6'],
    [1.45, 4.15, -0.25, 1.45, '#f7b9cd'],
    [-0.5, 5.4, -0.45, 1.3, '#fcd7e3'],
    [0.75, 5.2, 0.55, 1.25, '#fde0e9'],
  ];
  for (const [px, py, pz, r, col] of puffs) {
    const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), matte(col, 0.88));
    puff.position.set(px, py, pz);
    sakuraGroup.add(puff);
  }
  enableShadows(sakuraGroup, true, true);
  swapWithHighPolyGLB(sakuraGroup, [...sakuraGroup.children], 'sakura_tree_hd.glb', {
    targetHeight: 6.8,
    groundAtZero: true,
    centerXZ: true,
  });
  sakuraGroup.visible = false;
  group.add(sakuraGroup);

  const saplingGroup = new THREE.Group();
  saplingGroup.position.set(treePos.x, 0, treePos.z);
  const sTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 1.3, 8), trunkMat);
  sTrunk.position.y = 0.65;
  saplingGroup.add(sTrunk);
  const sCrown = new THREE.Mesh(new THREE.IcosahedronGeometry(0.95, 1), matte('#6ea565', 0.88));
  sCrown.position.y = 1.65;
  saplingGroup.add(sCrown);
  enableShadows(saplingGroup, true, true);
  swapWithHighPolyGLB(saplingGroup, [...saplingGroup.children], 'sakura_tree_hd.glb', {
    targetHeight: 3.1,
    groundAtZero: true,
    centerXZ: true,
  });
  group.add(saplingGroup);

  // 2. Starlight Wishing Fountain vs Mossy Stone Placeholder
  const fPos = simTo3D(1020, 610, 0);
  const fountainGroup = new THREE.Group();
  fountainGroup.position.set(fPos.x, 0, fPos.z);

  const stoneMat = matte('#e3ddd1', 0.82);
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(2.05, 2.2, 0.65, 20), stoneMat);
  basin.position.y = 0.32;
  fountainGroup.add(basin);

  const water = new THREE.Mesh(
    new THREE.CylinderGeometry(1.75, 1.75, 0.14, 20),
    new THREE.MeshStandardMaterial({
      color: '#6ec5e6',
      emissive: '#358fb8',
      emissiveIntensity: 0.38,
      roughness: 0.15,
      metalness: 0.12,
    }),
  );
  water.position.y = 0.62;
  fountainGroup.add(water);

  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.44, 1.65, 12), stoneMat);
  pillar.position.y = 1.15;
  fountainGroup.add(pillar);

  const topBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.42, 0.34, 16), stoneMat);
  topBowl.position.y = 1.82;
  fountainGroup.add(topBowl);

  const fountainStar = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.34, 0),
    new THREE.MeshStandardMaterial({
      color: '#ffe585',
      emissive: '#ffc44d',
      emissiveIntensity: 0.9,
      roughness: 0.2,
    }),
  );
  fountainStar.position.y = 2.55;
  fountainGroup.add(fountainStar);

  const fountainLight = new THREE.PointLight('#7ed8ff', 1.2, 12, 1.5);
  fountainLight.position.set(0, 2.4, 0);
  fountainGroup.add(fountainLight);

  enableShadows(fountainGroup, true, true);
  fountainGroup.visible = false;
  group.add(fountainGroup);

  const stonePlaceholderGroup = new THREE.Group();
  stonePlaceholderGroup.position.set(fPos.x, 0, fPos.z);
  const st1 = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 0.16, 12), matte('#c2bbb0', 0.92));
  st1.position.y = 0.08;
  stonePlaceholderGroup.add(st1);
  const st2 = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.52, 0.14, 10), matte('#b7b0a5', 0.92));
  st2.position.set(0.9, 0.07, 0.45);
  stonePlaceholderGroup.add(st2);
  enableShadows(stonePlaceholderGroup, true, true);
  group.add(stonePlaceholderGroup);

  // 3. Handcrafted Cozy Props: Chalkboard Menu Stand, Cat Tree, Woodland Mailbox & Pathway Bollards!
  // 3a. Wooden A-frame Chalkboard Menu Stand
  const menuPos = simTo3D(475, 430, 0);
  const menuGroup = new THREE.Group();
  menuGroup.position.set(menuPos.x, 0, menuPos.z);
  menuGroup.rotation.y = 0.35;
  const chalkTex = createChalkboardTexture();
  const boardFrame = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.28, 0.1), matte('#7f5232', 0.86));
  boardFrame.position.set(0, 0.68, 0.14);
  boardFrame.rotation.x = -0.18;
  menuGroup.add(boardFrame);
  const boardFace = new THREE.Mesh(
    new THREE.PlaneGeometry(0.78, 1.12),
    new THREE.MeshStandardMaterial({ map: chalkTex, roughness: 0.85 }),
  );
  boardFace.position.set(0, 0.68, 0.2);
  boardFace.rotation.x = -0.18;
  menuGroup.add(boardFace);
  const backLeg = new THREE.Mesh(new THREE.BoxGeometry(0.86, 1.22, 0.08), matte('#7f5232', 0.86));
  backLeg.position.set(0, 0.64, -0.18);
  backLeg.rotation.x = 0.2;
  menuGroup.add(backLeg);
  enableShadows(menuGroup, true, true);
  group.add(menuGroup);

  // 3b. Cozy Wooden Cat Tree / Scratching Post (right of café)
  const ctPos = simTo3D(915, 435, 0);
  const ctGroup = new THREE.Group();
  ctGroup.position.set(ctPos.x, 0, ctPos.z);
  const ctBase = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.84, 0.18, 14), matte('#e6d3b5', 0.9));
  ctBase.position.y = 0.09;
  ctGroup.add(ctBase);
  const sisalPost = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 1.45, 12), matte('#cfa977', 0.96));
  sisalPost.position.y = 0.88;
  ctGroup.add(sisalPost);
  const perch = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.14, 16), matte('#f4e6cf', 0.88));
  perch.position.y = 1.62;
  ctGroup.add(perch);
  const perchCushion = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.48, 0.12, 16), matte('#e59876', 0.9));
  perchCushion.position.y = 1.72;
  ctGroup.add(perchCushion);
  const toyBall = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), matte('#f5c969', 0.8));
  toyBall.position.set(0.42, 1.25, 0.2);
  ctGroup.add(toyBall);
  enableShadows(ctGroup, true, true);
  group.add(ctGroup);

  // 3c. Woodland Wooden Mailbox beside entrance path
  const mbPos = simTo3D(520, 695, 0);
  const mbGroup = new THREE.Group();
  mbGroup.position.set(mbPos.x, 0, mbPos.z);
  mbGroup.rotation.y = 0.45;
  const mbPost = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.1, 8), matte('#7f5232', 0.9));
  mbPost.position.y = 0.55;
  mbGroup.add(mbPost);
  const mbBox = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.68), matte('#5a8668', 0.82));
  mbBox.position.y = 1.18;
  mbGroup.add(mbBox);
  const mbTop = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.68, 12, 1, false, 0, Math.PI), matte('#5a8668', 0.82));
  mbTop.rotation.x = Math.PI / 2;
  mbTop.rotation.z = Math.PI / 2;
  mbTop.position.y = 1.35;
  mbGroup.add(mbTop);
  const mbFlag = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.24, 0.14), matte('#de5b54', 0.7));
  mbFlag.position.set(0.25, 1.34, 0.08);
  mbGroup.add(mbFlag);
  enableShadows(mbGroup, true, true);
  group.add(mbGroup);

  // 3d. Warm Timber Pathway Lantern Bollards lining entrance walkway
  const pathwayLanternMats: THREE.MeshStandardMaterial[] = [];
  for (const [lx, ly] of [
    [535, 755],
    [660, 755],
  ]) {
    const lp = simTo3D(lx, ly, 0);
    const bol = new THREE.Group();
    bol.position.set(lp.x, 0, lp.z);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.72, 0.24), matte('#795033', 0.9));
    post.position.y = 0.36;
    bol.add(post);
    const lampMat = new THREE.MeshStandardMaterial({
      color: '#ffe4a1',
      emissive: '#ffb84d',
      emissiveIntensity: 0.4,
      roughness: 0.4,
    });
    pathwayLanternMats.push(lampMat);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.18), lampMat);
    lamp.position.y = 0.82;
    bol.add(lamp);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.16, 4), matte('#684228', 0.9));
    cap.rotation.y = Math.PI / 4;
    cap.position.y = 1.0;
    bol.add(cap);
    enableShadows(bol, true, true);
    group.add(bol);
  }

  // 4. Hanging Rattan Lantern String across upper courtyard
  const lanternGroup = new THREE.Group();
  const lanternLights: THREE.PointLight[] = [];
  const lanternBulbMats: THREE.MeshStandardMaterial[] = [];

  const spans = [
    { start: simTo3D(115, 390, 4.1), end: simTo3D(495, 305, 4.6) },
    { start: simTo3D(885, 305, 4.6), end: simTo3D(1060, 410, 4.3) },
  ];

  const leftPolePos = simTo3D(115, 390, 0);
  const leftPole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 4.3, 8), trunkMat);
  leftPole.position.set(leftPolePos.x, 2.15, leftPolePos.z);
  lanternGroup.add(leftPole);

  for (const sp of spans) {
    const mid = sp.start.clone().lerp(sp.end, 0.5);
    mid.y -= 0.75;
    const curve = new THREE.QuadraticBezierCurve3(sp.start, mid, sp.end);
    const wire = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 18, 0.04, 6, false),
      matte('#4b3526', 0.9),
    );
    lanternGroup.add(wire);

    for (let i = 1; i <= 3; i++) {
      const pt = curve.getPoint(i / 4);
      const bulbMat = new THREE.MeshStandardMaterial({
        color: '#ffd480',
        emissive: '#ffaa3b',
        emissiveIntensity: 0.7,
        roughness: 0.45,
      });
      lanternBulbMats.push(bulbMat);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), bulbMat);
      bulb.scale.y = 1.25;
      bulb.position.set(pt.x, pt.y - 0.34, pt.z);
      lanternGroup.add(bulb);

      if (i === 2) {
        const pl = new THREE.PointLight('#ffbd59', 1.4, 16, 1.4);
        pl.position.set(pt.x, pt.y - 0.6, pt.z);
        lanternGroup.add(pl);
        lanternLights.push(pl);
      }
    }
  }
  lanternGroup.visible = false;
  group.add(lanternGroup);

  return {
    group,
    sakuraGroup,
    saplingGroup,
    fountainGroup,
    stonePlaceholderGroup,
    lanternGroup,
    lanternLights,
    lanternBulbMats,
    fountainStar,
    fountainLight,
    pathwayLanternMats,
  };
}

export function buildEnvironmentAndPatio(): {
  group: THREE.Group;
  groundMat: THREE.MeshStandardMaterial;
  cloudsGroup: THREE.Group;
} {
  const group = new THREE.Group();

  // Expanded v12.0 Painterly Dappled Meadow Mega-Island Floor (Radius 124!)
  const grassTex = createGrassTexture();
  grassTex.repeat.set(30, 30);
  const grassBump = createGrassBumpTexture();
  grassBump.repeat.set(30, 30);
  const groundMat = new THREE.MeshStandardMaterial({
    map: grassTex,
    bumpMap: grassBump,
    bumpScale: 0.05,
    color: 0xffffff,
    roughness: 0.94,
  });
  const ground = new THREE.Mesh(new THREE.CylinderGeometry(124, 128, 1.8, 84), groundMat);
  ground.position.set(0, -0.9, 0);
  ground.receiveShadow = true;
  group.add(ground);

  const rim = new THREE.Mesh(new THREE.CylinderGeometry(124.5, 118, 2.8, 84), matte('#7a5b42', 0.98));
  rim.position.set(0, -3.1, 0);
  group.add(rim);

  // Flagstone textured stone patio deck with tactile bump map
  const patioTex = createPatioTexture();
  const patioBump = createPatioBumpTexture();
  const patioPos = simTo3D(695, 560, 0);
  const patio = new THREE.Mesh(
    new THREE.BoxGeometry(14.2, 0.18, 8.2),
    new THREE.MeshStandardMaterial({
      map: patioTex,
      bumpMap: patioBump,
      bumpScale: 0.05,
      roughness: 0.88,
    }),
  );
  patio.position.set(patioPos.x, 0.09, patioPos.z);
  patio.receiveShadow = true;
  group.add(patio);

  const patioBorder = new THREE.Mesh(new THREE.BoxGeometry(14.6, 0.14, 8.6), matte('#c9b595', 0.92));
  patioBorder.position.set(patioPos.x, 0.07, patioPos.z);
  patioBorder.receiveShadow = true;
  group.add(patioBorder);

  // 3 Cozy 3D Patio Dining Sets: Crafted Wooden Spindle-Back Chairs + Decorated Café Tables!
  const chairWoodMat = matte('#8c5b37', 0.86);
  const clothMat = matte('#fcf4e4', 0.9);
  const candleGlowMat = new THREE.MeshStandardMaterial({
    color: '#ffe8a8',
    emissive: '#ffaa38',
    emissiveIntensity: 0.78,
    roughness: 0.3,
  });

  for (const seat of SEAT_POSITIONS) {
    const cushionPos = simTo3D(seat.x, seat.y, 0);
    const tGroup = new THREE.Group();
    tGroup.position.set(cushionPos.x, 0.18, cushionPos.z);

    // Crafted Wooden Café Chair right under visitor seat (backrest behind -Z so seated visitor never clips!)
    const chairSeat = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.08, 14), chairWoodMat);
    chairSeat.position.set(0, 0.24, 0);
    tGroup.add(chairSeat);
    const cushion = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.52, 0.12, 14), matte('#e29472', 0.9));
    cushion.position.set(0, 0.31, 0);
    tGroup.add(cushion);
    for (const [lx, lz] of [
      [-0.36, -0.34],
      [0.36, -0.34],
      [-0.36, 0.34],
      [0.36, 0.34],
    ]) {
      const cLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.035, 0.24, 6), chairWoodMat);
      cLeg.position.set(lx, 0.12, lz);
      tGroup.add(cLeg);
    }
    // Curved wooden backrest posts + top rail behind seat (-Z = -0.52)
    for (const bx of [-0.36, -0.12, 0.12, 0.36]) {
      const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.68, 6), chairWoodMat);
      spindle.position.set(bx, 0.58, -0.52 + Math.abs(bx) * 0.18);
      tGroup.add(spindle);
    }
    const backArc = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.12, 0.08), chairWoodMat);
    backArc.position.set(0, 0.92, -0.5);
    tGroup.add(backArc);

    // Round wooden café table positioned +1.55 units in front (+Z) -> 18,966-tri PBR bistro_table_hd.glb!
    const tableSub = new THREE.Group();
    tableSub.position.set(0, 0, 1.55);
    const baseFoot = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.08, 12), chairWoodMat);
    baseFoot.position.y = 0.04;
    tableSub.add(baseFoot);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 0.78, 10), matte('#7a4e30', 0.88));
    leg.position.y = 0.41;
    tableSub.add(leg);

    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.9, 0.12, 20), matte('#d4a170', 0.82));
    top.position.y = 0.82;
    tableSub.add(top);

    // v10.0 Upgrade wooden bistro table body to high-poly PBR bistro_table_hd.glb
    swapWithHighPolyGLB(tableSub, [baseFoot, leg, top], 'bistro_table_hd.glb', {
      targetHeight: 0.88,
      groundAtZero: true,
      centerXZ: true,
    });

    // Cream woven doily / linen centerpiece mat
    const doily = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.02, 16), clothMat);
    doily.position.y = 0.89;
    tableSub.add(doily);

    // Miniature glass candle lantern + flower vase + ceramic teacup & saucer!
    const lanternGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.18, 8), candleGlowMat);
    lanternGlass.position.set(-0.28, 0.99, 0.16);
    tableSub.add(lanternGlass);
    const lanternCap = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.08, 8), matte('#6d4428', 0.85));
    lanternCap.position.set(-0.28, 1.11, 0.16);
    tableSub.add(lanternCap);

    const vase = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.105, 0.24, 8), matte('#f6efe2', 0.55));
    vase.position.set(0.06, 1.01, -0.06);
    tableSub.add(vase);
    for (const [fx, fz, col] of [
      [0.02, -0.08, '#e88b98'],
      [0.12, -0.02, '#ffe082'],
    ] as const) {
      const fl = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), matte(col, 0.78));
      fl.position.set(fx, 1.16, fz);
      tableSub.add(fl);
    }

    const cupSlot = new THREE.Group();
    cupSlot.position.set(0.32, 0.89, 0.22);
    const saucer = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.11, 0.03, 12), clothMat);
    saucer.position.y = 0.02;
    cupSlot.add(saucer);
    const teacup = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.08, 0.12, 10), clothMat);
    teacup.position.y = 0.09;
    cupSlot.add(teacup);
    swapWithHighPolyGLB(cupSlot, [saucer, teacup], 'teacup_hd.glb', {
      targetMaxDim: 0.34,
      groundAtZero: true,
      centerXZ: true,
    });
    tableSub.add(cupSlot);

    tGroup.add(tableSub);
    enableShadows(tGroup, true, true);
    group.add(tGroup);
  }

  // Cozy Wooden Flower Planter Boxes framing the front-left & front-right patio corners
  const planterWoodMat = matte('#8c5c38', 0.88);
  for (const [px, pz] of [
    [patioPos.x - 6.3, patioPos.z + 3.5],
    [patioPos.x + 6.3, patioPos.z + 3.5],
  ]) {
    const pb = new THREE.Group();
    pb.position.set(px, 0.18, pz);
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.42, 0.58), planterWoodMat);
    box.position.y = 0.21;
    pb.add(box);
    const shrubFallback: THREE.Object3D[] = [];
    for (let k = -1; k <= 1; k++) {
      const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), matte('#569454', 0.86));
      bush.position.set(k * 0.42, 0.52, 0);
      pb.add(bush);
      shrubFallback.push(bush);
      const fl = new THREE.Mesh(
        new THREE.SphereGeometry(0.1, 7, 7),
        matte(k === 0 ? '#d8b4f8' : '#f7a4be', 0.78),
      );
      fl.position.set(k * 0.42, 0.72, 0.08);
      pb.add(fl);
      shrubFallback.push(fl);
    }
    const shrubSlot = new THREE.Group();
    shrubSlot.position.set(0, 0.36, 0);
    pb.add(shrubSlot);
    swapWithHighPolyGLB(shrubSlot, shrubFallback, 'hydrangea_hd.glb', {
      targetMaxDim: 1.45,
      groundAtZero: true,
      centerXZ: true,
    });
    enableShadows(pb, true, true);
    group.add(pb);
  }

  // Cobblestone entrance walkway
  const stoneSpots = [
    [595, 768, 1.02],
    [605, 730, 0.92],
    [594, 696, 0.86],
    [645, 748, 0.56],
    [550, 738, 0.54],
  ];
  for (const [sx, sy, sr] of stoneSpots) {
    const sp = simTo3D(sx, sy, 0.05);
    const stone = new THREE.Mesh(new THREE.CylinderGeometry(sr, sr * 1.06, 0.1, 10), matte('#d6c7ac', 0.92));
    stone.position.copy(sp);
    stone.receiveShadow = true;
    group.add(stone);
  }

  // Cute tiny red woodland mushrooms scattered in mossy corners
  const mushStemMat = matte('#fff5e0', 0.85);
  const mushCapMat = matte('#d95b54', 0.78);
  const mushSpots: Array<[number, number]> = [
    [-16.2, -9.5],
    [-23.5, 1.8],
    [-14.8, 13.5],
    [12.5, 12.2],
    [25.5, -6.5],
    [28.5, 5.8],
    [-3.2, -16.8],
    [6.8, -14.2],
  ];
  for (const [mx, mz] of mushSpots) {
    const m = new THREE.Group();
    m.position.set(mx, 0, mz);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.24, 8), mushStemMat);
    stem.position.y = 0.12;
    m.add(stem);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), mushCapMat);
    cap.position.y = 0.22;
    m.add(cap);
    group.add(m);
  }

  // Soft puffy 3D clouds drifting high across the expanded sky
  const cloudsGroup = new THREE.Group();
  const cloudMat = matte('#fffdf7', 0.95);
  for (let i = 0; i < 9; i++) {
    const cg = new THREE.Group();
    cg.position.set(-40 + i * 10, 15.5 + (i % 3) * 2.2, -26 + (i % 3) * 10);
    for (const [cx, cy, cz, cr] of [
      [0, 0, 0, 1.7],
      [1.45, -0.22, 0.25, 1.25],
      [-1.3, -0.18, -0.15, 1.2],
      [0.45, 0.55, -0.2, 1.1],
    ]) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(cr, 10, 8), cloudMat);
      puff.position.set(cx, cy, cz);
      cg.add(puff);
    }
    cloudsGroup.add(cg);
  }
  group.add(cloudsGroup);

  return { group, groundMat, cloudsGroup };
}

export function buildAccessoryMesh(acc: CatAccessoryId): THREE.Group {
  const g = new THREE.Group();
  if (acc === 'none') return g;

  if (acc === 'leaf') {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.24, 6), matte('#4a864a', 0.8));
    stem.position.y = 0.1;
    stem.rotation.z = -0.25;
    g.add(stem);
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), matte('#78c468', 0.78));
    leaf.scale.set(1.3, 0.35, 0.75);
    leaf.position.set(0.14, 0.22, 0);
    leaf.rotation.z = 0.3;
    g.add(leaf);
  } else if (acc === 'ribbon') {
    const mat = matte('#ec6b80', 0.7);
    const left = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), mat);
    left.scale.set(1.2, 0.75, 0.55);
    left.position.set(-0.14, 0.08, 0.08);
    g.add(left);
    const right = left.clone();
    right.position.x = 0.14;
    g.add(right);
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), matte('#ffd3de', 0.7));
    knot.position.set(0, 0.08, 0.1);
    g.add(knot);
  } else if (acc === 'beret') {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.38, 14, 10), matte('#9e5435', 0.88));
    cap.scale.set(1.1, 0.42, 1.05);
    cap.position.set(-0.04, 0.1, 0);
    cap.rotation.z = 0.16;
    g.add(cap);
    const nib = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.16, 6), matte('#6b3520', 0.9));
    nib.position.set(-0.08, 0.28, 0);
    g.add(nib);
  } else if (acc === 'chef') {
    const mat = matte('#fffdf8', 0.85);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.26, 0.24, 14), mat);
    band.position.y = 0.12;
    g.add(band);
    for (const [px, py, pz] of [
      [0, 0.34, 0],
      [-0.14, 0.28, 0.06],
      [0.14, 0.28, 0.06],
      [0, 0.28, -0.12],
    ]) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), mat);
      puff.position.set(px, py, pz);
      g.add(puff);
    }
  } else if (acc === 'flower') {
    const fg = new THREE.Group();
    fg.position.set(0.22, 0.05, 0.15);
    fg.rotation.z = -0.45;
    const pMat = matte('#f8a8c0', 0.78);
    for (let i = 0; i < 5; i++) {
      const a = (Math.PI * 2 * i) / 5;
      const pet = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), pMat);
      pet.scale.z = 0.4;
      pet.position.set(Math.cos(a) * 0.11, Math.sin(a) * 0.11, 0);
      fg.add(pet);
    }
    const center = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), matte('#ffe37a', 0.6));
    center.position.z = 0.03;
    fg.add(center);
    g.add(fg);
  } else if (acc === 'crown') {
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#f5c249',
      emissive: '#c48615',
      emissiveIntensity: 0.25,
      roughness: 0.28,
      metalness: 0.55,
    });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.21, 0.18, 8), goldMat);
    base.position.y = 0.1;
    g.add(base);
    for (let i = 0; i < 5; i++) {
      const a = (Math.PI * 2 * i) / 5;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.18, 5), goldMat);
      spike.position.set(Math.cos(a) * 0.2, 0.24, Math.sin(a) * 0.2);
      g.add(spike);
    }
    const gem = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), matte('#e85a6b', 0.2, 0.2));
    gem.position.set(0, 0.12, 0.22);
    g.add(gem);
  }

  enableShadows(g, true, false);
  return g;
}

export interface CatMeshRig {
  id: string;
  group: THREE.Group;
  bodyPivot: THREE.Group;
  tailPivot: THREE.Group;
  accessoryMount: THREE.Group;
  currentAcc: CatAccessoryId;
  hitBox: THREE.Mesh;
}

export function buildCatMesh(catId: string): CatMeshRig {
  const def = getCatById(catId);
  const primary = def?.primaryColor ?? '#e89b54';
  const secondary = def?.secondaryColor ?? '#fff5e4';
  const accent = def?.accentColor ?? '#c97132';
  const earInner = def?.earInner ?? '#f4b6a8';

  const group = new THREE.Group();
  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  const pMat = matte(primary, 0.84);
  const sMat = matte(secondary, 0.86);
  const aMat = matte(accent, 0.86);

  // Sculpted organic feline torso: chest, mid-body, and rounded haunches
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 0.48, 10, 18), pMat);
  torso.rotation.z = Math.PI / 2;
  torso.scale.set(1.0, 1.0, 0.96);
  torso.position.set(0, 0.52, 0);
  bodyPivot.add(torso);

  // Fluffy chest ruff & soft cream belly
  const chestFluff = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 12), sMat);
  chestFluff.scale.set(0.95, 1.02, 0.88);
  chestFluff.position.set(0.28, 0.49, 0);
  bodyPivot.add(chestFluff);

  const haunch = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 12), pMat);
  haunch.scale.set(1.05, 0.96, 0.95);
  haunch.position.set(-0.26, 0.49, 0);
  bodyPivot.add(haunch);

  // Distinct coat markings per cat breed!
  if (catId === 'mochi' || catId === 'dango') {
    for (const sx of [-0.18, 0.02, 0.2]) {
      const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.045, 6, 14, Math.PI * 0.85), aMat);
      stripe.rotation.y = Math.PI / 2;
      stripe.rotation.z = -0.42;
      stripe.position.set(sx, 0.56, 0);
      bodyPivot.add(stripe);
    }
  } else if (catId === 'oreo') {
    const saddle = new THREE.Mesh(new THREE.SphereGeometry(0.33, 12, 10), sMat);
    saddle.scale.set(0.85, 0.72, 0.98);
    saddle.position.set(-0.08, 0.62, 0);
    bodyPivot.add(saddle);
  }

  // Velvet collar + hanging brass jingle bell
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.045, 10, 20), matte('#d95a52', 0.72));
  collar.rotation.x = Math.PI / 2;
  collar.rotation.y = 0.34;
  collar.position.set(0.34, 0.72, 0);
  bodyPivot.add(collar);

  const bell = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), matte('#f7ca4d', 0.24, 0.68));
  bell.position.set(0.61, 0.65, 0);
  bodyPivot.add(bell);

  // 4 sculpted legs with dainty rounded white-sock paws
  const legSpecs: Array<[number, number, boolean]> = [
    [0.3, 0.19, true],
    [0.3, -0.19, true],
    [-0.28, 0.2, false],
    [-0.28, -0.2, false],
  ];
  for (const [lx, lz, isFront] of legSpecs) {
    const leg = new THREE.Mesh(
      new THREE.CapsuleGeometry(isFront ? 0.095 : 0.11, 0.22, 6, 10),
      pMat,
    );
    leg.position.set(lx, 0.24, lz);
    bodyPivot.add(leg);

    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 10), sMat);
    paw.scale.set(1.22, 0.72, 0.98);
    paw.position.set(lx + 0.05, 0.09, lz);
    bodyPivot.add(paw);
  }

  // Sculpted expressive cat head
  const head = new THREE.Group();
  head.position.set(0.42, 0.97, 0);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.43, 22, 18), pMat);
  skull.scale.set(0.95, 0.92, 1.08);
  head.add(skull);

  // Soft cheek ruffs for fluffy silhouette
  for (const cz of [-0.28, 0.28]) {
    const cheekFur = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), catId === 'cloud' ? sMat : pMat);
    cheekFur.scale.set(0.85, 0.72, 0.95);
    cheekFur.position.set(0.1, -0.12, cz);
    head.add(cheekFur);
  }

  // Dual plush whisker-pad muzzle ("w" mouth)
  for (const mz of [-0.085, 0.085]) {
    const pad = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 10), sMat);
    pad.scale.set(0.92, 0.78, 0.95);
    pad.position.set(0.36, -0.1, mz);
    head.add(pad);
  }

  // Forehead markings per breed
  if (catId === 'dango') {
    const spot1 = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 10), sMat);
    spot1.position.set(-0.16, 0.2, 0.24);
    head.add(spot1);
    const spot2 = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 10), aMat);
    spot2.position.set(0.18, 0.22, -0.2);
    head.add(spot2);
  } else if (catId === 'mochi') {
    for (const mz of [-0.07, 0, 0.07]) {
      const mMark = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.11, 4, 6), aMat);
      mMark.rotation.z = 0.35;
      mMark.position.set(0.33, 0.22, mz);
      head.add(mMark);
    }
  }

  // Sculpted triangular cat ears with recessed pink inner shells & tufts
  const earGeo = new THREE.ConeGeometry(0.17, 0.36, 5);
  const innerGeo = new THREE.ConeGeometry(0.095, 0.24, 5);
  const innerMat = matte(earInner, 0.82);
  for (const ez of [-0.25, 0.25]) {
    const ear = new THREE.Mesh(earGeo, pMat);
    ear.scale.set(0.75, 1.0, 1.15);
    ear.position.set(-0.02, 0.4, ez);
    ear.rotation.x = ez > 0 ? 0.28 : -0.28;
    ear.rotation.z = -0.08;
    head.add(ear);

    const inn = new THREE.Mesh(innerGeo, innerMat);
    inn.scale.set(0.6, 1.0, 1.05);
    inn.position.set(0.06, 0.38, ez);
    inn.rotation.x = ez > 0 ? 0.28 : -0.28;
    inn.rotation.z = -0.08;
    head.add(inn);
  }

  // Layered glossy eyes (iris + dark pupil + dual white catchlights) + rosy blush + 6 whiskers
  const irisHex =
    catId === 'soot'
      ? '#f5c842'
      : catId === 'cloud'
        ? '#5ea4dc'
        : catId === 'oreo'
          ? '#69b06c'
          : '#d6903a';
  const irisMat = matte(irisHex, 0.18, 0.08);
  const pupilMat = matte('#1e1714', 0.12);
  const glintMat = matte('#ffffff', 0.05);
  const whiskerMat = matte(catId === 'soot' ? '#9e9aa8' : '#574336', 0.85);
  for (const ez of [-0.165, 0.165]) {
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.088, 14, 12), irisMat);
    iris.scale.set(0.72, 1.05, 1.0);
    iris.position.set(0.37, 0.05, ez);
    head.add(iris);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 8), pupilMat);
    pupil.scale.set(0.65, 1.08, 0.82);
    pupil.position.set(0.41, 0.05, ez);
    head.add(pupil);

    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), glintMat);
    glint.position.set(0.445, 0.085, ez + (ez > 0 ? 0.024 : -0.024));
    head.add(glint);

    const glintSm = new THREE.Mesh(new THREE.SphereGeometry(0.013, 6, 6), glintMat);
    glintSm.position.set(0.44, 0.022, ez - (ez > 0 ? 0.02 : -0.02));
    head.add(glintSm);

    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), matte('#f28590', 0.85));
    cheek.scale.set(0.36, 0.58, 1.15);
    cheek.position.set(0.35, -0.08, ez * 1.55);
    head.add(cheek);

    // 3 gracefully fanned whiskers per cheek
    for (let wi = -1; wi <= 1; wi++) {
      const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.005, 0.25, 4), whiskerMat);
      wh.rotation.x = Math.PI / 2 + wi * 0.14;
      wh.rotation.z = ez > 0 ? -0.1 : 0.1;
      wh.position.set(0.36, -0.085 + wi * 0.032, ez * 2.15);
      head.add(wh);
    }
  }

  // Cute pink triangular nose
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.06, 3), matte('#eb848a', 0.62));
  nose.rotation.x = Math.PI;
  nose.rotation.y = Math.PI / 2;
  nose.position.set(0.44, -0.035, 0);
  head.add(nose);

  const accessoryMount = new THREE.Group();
  accessoryMount.position.set(0.24, 1.12, 0);
  bodyPivot.add(accessoryMount);

  bodyPivot.add(head);

  // Graceful S-curved fluffy cat tail using CatmullRomCurve3 + TubeGeometry!
  const tailPivot = new THREE.Group();
  tailPivot.position.set(-0.5, 0.52, 0);
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(-0.22, 0.18, 0.04),
    new THREE.Vector3(-0.28, 0.46, 0),
    new THREE.Vector3(-0.14, 0.68, -0.03),
  ]);
  const tailTube = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 14, 0.072, 10, false), pMat);
  const tailTip = new THREE.Mesh(new THREE.SphereGeometry(0.082, 10, 8), sMat);
  tailTip.position.set(-0.14, 0.69, -0.03);
  tailPivot.add(tailTube, tailTip);
  bodyPivot.add(tailPivot);

  enableShadows(group, true, true);

  // v9.0 Swap procedural cat with exact breed-matched 20,000-triangle full-PBR CC0 GLB!
  const catGlbMap: Record<string, string> = {
    mochi: 'cat_mochi.glb',
    oreo: 'cat_oreo.glb',
    cloud: 'cat_cloud.glb',
    dango: 'cat_dango.glb',
    soot: 'cat_soot.glb',
  };
  const catGlb = catGlbMap[catId] ?? 'cat_mochi.glb';
  const catFallbacks = bodyPivot.children.filter((c) => c !== accessoryMount);
  swapWithHighPolyGLB(bodyPivot, catFallbacks, catGlb, {
    targetHeight: 1.24,
    groundAtZero: true,
    centerXZ: true,
    rotY: Math.PI / 2,
  });

  const hitBox = new THREE.Mesh(
    new THREE.SphereGeometry(1.05, 8, 8),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitBox.position.set(0.1, 0.75, 0);
  hitBox.userData = { kind: 'cat', id: catId };
  group.add(hitBox);

  return {
    id: catId,
    group,
    bodyPivot,
    tailPivot,
    accessoryMount,
    currentAcc: 'none',
    hitBox,
  };
}

export interface VisitorMeshRig {
  uid: number;
  group: THREE.Group;
  bodyPivot: THREE.Group;
  cupMesh: THREE.Mesh;
  hitBox: THREE.Mesh;
}

export function buildVisitorMesh(uid: number, species: VisitorSpecies): VisitorMeshRig {
  const paletteMap = {
    shiba: { fur: '#df9d57', face: '#fff4e0', scarf: '#c95e4f', coat: '#d98a5b' },
    fox: { fur: '#d46c3b', face: '#fff3e2', scarf: '#4e8a5e', coat: '#5f8f6b' },
    bunny: { fur: '#f5efe6', face: '#ffffff', scarf: '#e3909b', coat: '#e8a8b2' },
    bear: { fur: '#8f6346', face: '#d8b796', scarf: '#58859e', coat: '#63899e' },
    owl: { fur: '#7d6b5e', face: '#ede3d5', scarf: '#d49a42', coat: '#a68256' },
  }[species];

  const group = new THREE.Group();
  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  const furMat = matte(paletteMap.fur, 0.86);
  const faceMat = matte(paletteMap.face, 0.88);
  const scarfMat = matte(paletteMap.scarf, 0.82);
  const coatMat = matte(paletteMap.coat, 0.84);
  const bootMat = matte('#4d382b', 0.88);

  // Cute boots & legs
  for (const lx of [-0.16, 0.16]) {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.18, 6, 8), furMat);
    leg.position.set(lx, 0.18, 0);
    bodyPivot.add(leg);
    const boot = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), bootMat);
    boot.scale.set(1, 0.68, 1.3);
    boot.position.set(lx, 0.08, 0.04);
    bodyPivot.add(boot);
  }

  // Cozy A-line knit coat + wooden buttons + scarf collar
  const coat = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.46, 0.78, 16), coatMat);
  coat.position.y = 0.56;
  bodyPivot.add(coat);

  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.085, 10, 18), scarfMat);
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 0.92;
  bodyPivot.add(scarf);

  const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.3, 0.07), scarfMat);
  scarfTail.position.set(0.18, 0.78, 0.31);
  scarfTail.rotation.z = -0.15;
  bodyPivot.add(scarfTail);

  for (const by of [0.5, 0.68]) {
    const btn = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 6), matte('#f5ebd6', 0.6));
    btn.position.set(0, by, 0.39);
    bodyPivot.add(btn);
  }

  // Sleeved arms + fuzzy hands
  for (const ax of [-0.4, 0.4]) {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.32, 6, 8), coatMat);
    arm.position.set(ax, 0.68, 0.06);
    arm.rotation.z = ax > 0 ? 0.3 : -0.3;
    bodyPivot.add(arm);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), furMat);
    hand.position.set(ax * 1.12, 0.5, 0.14);
    bodyPivot.add(hand);
  }

  // Species-authentic 3D animal tail!
  if (species === 'fox') {
    const fTail = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.45, 8, 12), furMat);
    fTail.position.set(0, 0.4, -0.48);
    fTail.rotation.x = -0.9;
    const fTip = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), faceMat);
    fTip.position.set(0, 0.54, -0.72);
    bodyPivot.add(fTail, fTip);
  } else if (species === 'shiba') {
    const sTail = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.075, 8, 14, Math.PI * 1.4), furMat);
    sTail.rotation.y = Math.PI / 2;
    sTail.position.set(0, 0.5, -0.45);
    bodyPivot.add(sTail);
  } else if (species === 'bunny' || species === 'bear') {
    const puff = new THREE.Mesh(
      new THREE.SphereGeometry(species === 'bunny' ? 0.15 : 0.12, 10, 8),
      species === 'bunny' ? faceMat : furMat,
    );
    puff.position.set(0, 0.38, -0.46);
    bodyPivot.add(puff);
  }

  // Finely sculpted animal head + cheeks + muzzle
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.45, 20, 16), furMat);
  head.scale.set(1.05, 0.96, 1.0);
  head.position.y = 1.24;
  bodyPivot.add(head);

  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 10), faceMat);
  muzzle.scale.set(1.12, 0.85, 0.95);
  muzzle.position.set(0, 1.14, 0.32);
  bodyPivot.add(muzzle);

  const innerEarMat = matte('#f3b0b8', 0.85);
  if (species === 'bunny') {
    for (const ex of [-0.18, 0.18]) {
      const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.48, 8, 10), furMat);
      ear.position.set(ex, 1.82, -0.02);
      ear.rotation.z = ex > 0 ? -0.14 : 0.14;
      bodyPivot.add(ear);
      const inn = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.34, 6, 8), innerEarMat);
      inn.position.set(ex, 1.8, 0.05);
      inn.rotation.z = ex > 0 ? -0.14 : 0.14;
      bodyPivot.add(inn);
    }
  } else if (species === 'bear') {
    for (const ex of [-0.34, 0.34]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), furMat);
      ear.position.set(ex, 1.58, 0);
      bodyPivot.add(ear);
      const inn = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), faceMat);
      inn.position.set(ex, 1.58, 0.08);
      bodyPivot.add(inn);
    }
  } else if (species === 'owl') {
    // Owl facial disc & feathered ear tufts + brass spectacles!
    for (const ex of [-0.26, 0.26]) {
      const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.3, 5), furMat);
      tuft.position.set(ex, 1.62, 0);
      tuft.rotation.z = ex > 0 ? -0.3 : 0.3;
      bodyPivot.add(tuft);
    }
    const specMat = matte('#d9a848', 0.3, 0.6);
    for (const ex of [-0.16, 0.16]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.016, 6, 16), specMat);
      rim.position.set(ex, 1.27, 0.43);
      bodyPivot.add(rim);
    }
  } else {
    for (const ex of [-0.26, 0.26]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.38, 5), furMat);
      ear.position.set(ex, 1.64, 0);
      ear.rotation.z = ex > 0 ? -0.16 : 0.16;
      bodyPivot.add(ear);
      const inn = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.24, 5), innerEarMat);
      inn.position.set(ex, 1.62, 0.06);
      inn.rotation.z = ex > 0 ? -0.16 : 0.16;
      bodyPivot.add(inn);
    }
  }

  // Glossy eyes + dual white glints + soft rosy cheeks
  const eyeMat = matte('#251c17', 0.15);
  const glintMat = matte('#ffffff', 0.05);
  for (const ex of [-0.16, 0.16]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), eyeMat);
    eye.position.set(ex, 1.27, 0.41);
    bodyPivot.add(eye);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 6), glintMat);
    glint.position.set(ex + 0.022, 1.295, 0.465);
    bodyPivot.add(glint);
    const blush = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), matte('#f08a94', 0.85));
    blush.scale.set(1.2, 0.6, 0.4);
    blush.position.set(ex * 1.45, 1.15, 0.39);
    bodyPivot.add(blush);
  }

  const nose = new THREE.Mesh(
    species === 'owl' ? new THREE.ConeGeometry(0.07, 0.14, 4) : new THREE.SphereGeometry(0.06, 10, 8),
    matte(species === 'owl' ? '#e5a23c' : '#3d2a20', 0.55),
  );
  if (species === 'owl') nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 1.16, 0.53);
  bodyPivot.add(nose);

  const cupMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.1, 0.22, 12), matte('#fff9ee', 0.55));
  cupMesh.position.set(0.45, 0.72, 0.34);
  cupMesh.visible = false;
  bodyPivot.add(cupMesh);

  enableShadows(group, true, true);

  // v9.0 Swap procedural animal visitor with exact 20,000-triangle full-PBR CC0 GLB!
  const visitorGlbMap: Record<VisitorSpecies, string> = {
    shiba: 'vis_shiba.glb',
    fox: 'vis_fox.glb',
    bunny: 'vis_bunny.glb',
    bear: 'vis_bear.glb',
    owl: 'vis_owl.glb',
  };
  const visFallbacks = bodyPivot.children.filter((c) => c !== cupMesh);
  swapWithHighPolyGLB(bodyPivot, visFallbacks, visitorGlbMap[species], {
    targetHeight: species === 'bear' ? 1.56 : species === 'owl' ? 1.38 : 1.44,
    groundAtZero: true,
    centerXZ: true,
  });

  const hitBox = new THREE.Mesh(
    new THREE.CylinderGeometry(0.9, 0.9, 2.2, 8),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitBox.position.y = 1.1;
  hitBox.userData = { kind: 'visitor', uid };
  group.add(hitBox);

  return { uid, group, bodyPivot, cupMesh, hitBox };
}

export interface SpecialGuestMeshRig {
  uid: number;
  group: THREE.Group;
  auraRing: THREE.Mesh;
  hitBox: THREE.Mesh;
}

export function buildSpecialGuestMesh(uid: number, id: SpecialGuestId): SpecialGuestMeshRig {
  const group = new THREE.Group();

  const auraRing = new THREE.Mesh(
    new THREE.RingGeometry(0.95, 1.32, 24),
    new THREE.MeshBasicMaterial({
      color: '#ffe07d',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.75,
    }),
  );
  auraRing.rotation.x = -Math.PI / 2;
  auraRing.position.y = 0.08;
  group.add(auraRing);

  const body = new THREE.Group();
  group.add(body);

  if (id === 'owl_poet') {
    const cloak = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.56, 1.05, 12), matte('#485a73', 0.85));
    cloak.position.y = 0.54;
    body.add(cloak);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.5, 14, 12), matte('#f8f5ee', 0.86));
    head.position.y = 1.3;
    body.add(head);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.08, 16), matte('#2e2b36', 0.7));
    brim.position.y = 1.76;
    body.add(brim);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.52, 16), matte('#2e2b36', 0.7));
    top.position.y = 2.02;
    body.add(top);
    const glassMat = matte('#e0a63a', 0.3, 0.6);
    for (const gx of [-0.18, 0.18]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.025, 8, 14), glassMat);
      ring.position.set(gx, 1.32, 0.48);
      body.add(ring);
    }
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.22, 4), matte('#e5a23c', 0.7));
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, 1.2, 0.52);
    body.add(beak);
  } else if (id === 'deer_postman') {
    const coat = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 1.02, 12), matte('#4b825a', 0.86));
    coat.position.y = 0.54;
    body.add(coat);
    const satchel = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 0.18), matte('#965e36', 0.85));
    satchel.position.set(0.45, 0.52, 0.15);
    body.add(satchel);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.48, 14, 12), matte('#d39762', 0.86));
    head.position.y = 1.3;
    body.add(head);
    const antMat = matte('#6f492d', 0.9);
    for (const dir of [-1, 1]) {
      const main = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 0.62, 6), antMat);
      main.position.set(dir * 0.28, 1.88, 0);
      main.rotation.z = -dir * 0.35;
      body.add(main);
      const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.3, 6), antMat);
      fork.position.set(dir * 0.22, 1.98, 0);
      fork.rotation.z = dir * 0.45;
      body.add(fork);
    }
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), matte('#3c6f4b', 0.85));
    cap.position.y = 1.66;
    body.add(cap);
  } else {
    const coat = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 1.0, 12), matte('#6f6b69', 0.88));
    coat.position.y = 0.52;
    body.add(coat);
    const bow = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.12), matte('#d94d4d', 0.7));
    bow.position.set(0, 0.88, 0.42);
    body.add(bow);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.48, 14, 12), matte('#9c9691', 0.88));
    head.position.y = 1.28;
    body.add(head);
    const mask = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.22, 0.2), matte('#3a3635', 0.88));
    mask.position.set(0, 1.3, 0.4);
    body.add(mask);
    for (const ex of [-0.3, 0.3]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 8), matte('#736e6a', 0.88));
      ear.position.set(ex, 1.65, 0);
      body.add(ear);
    }
  }

  enableShadows(body, true, true);

  const hitBox = new THREE.Mesh(
    new THREE.CylinderGeometry(1.15, 1.15, 2.6, 8),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitBox.position.y = 1.3;
  hitBox.userData = { kind: 'specialGuest' };
  group.add(hitBox);

  return { uid, group, auraRing, hitBox };
}
