import * as THREE from 'three';
import { getCatById } from '../data/cats.ts';
import { PLOT_POSITIONS, SEAT_POSITIONS } from '../engine/game.ts';
import type { CatAccessoryId, CropType, SpecialGuestId, VisitorSpecies } from '../types.ts';
import { simTo3D } from './coords.ts';

function matte(color: THREE.ColorRepresentation, roughness = 0.85, metalness = 0.04): THREE.MeshStandardMaterial {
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
  snowRoofMesh: THREE.Mesh;
  windowMat: THREE.MeshStandardMaterial;
  porchLight: THREE.PointLight;
  hitBox: THREE.Mesh;
}

export function buildCafeCabin(): CafeCabinRig {
  const group = new THREE.Group();
  const center = simTo3D(692, 305, 0);
  group.position.set(center.x, 0, center.z);

  // Raised wooden cabin porch deck
  const deck = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.36, 5.2), matte('#b78355', 0.88));
  deck.position.set(0, 0.18, 0.2);
  group.add(deck);

  // Main warm cream cottage walls
  const wallMat = matte('#f5e8cf', 0.9);
  const body = new THREE.Mesh(new THREE.BoxGeometry(11.2, 4.1, 4.2), wallMat);
  body.position.set(0, 2.3, -0.35);
  group.add(body);

  // Timber corner beams
  const beamMat = matte('#7f5232', 0.88);
  for (const bx of [-5.5, 5.5]) {
    for (const bz of [-2.4, 1.7]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.38, 4.2, 0.38), beamMat);
      post.position.set(bx, 2.3, bz);
      group.add(post);
    }
  }

  // Warm glowing café interior window recessed behind counter
  const windowMat = new THREE.MeshStandardMaterial({
    color: '#ffe4ad',
    emissive: '#f5a847',
    emissiveIntensity: 0.35,
    roughness: 0.5,
  });
  const windowPane = new THREE.Mesh(new THREE.BoxGeometry(9.2, 2.35, 0.18), windowMat);
  windowPane.position.set(0, 2.45, 1.72);
  group.add(windowPane);

  // Window wood trim
  const frameTop = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.22, 0.28), beamMat);
  frameTop.position.set(0, 3.65, 1.78);
  group.add(frameTop);

  // Pitched cozy shingled terracotta roof
  const roofMat = matte('#9d513b', 0.86);
  const roofTrimMat = matte('#743826', 0.88);
  const roofLeft = new THREE.Mesh(new THREE.BoxGeometry(12.8, 0.32, 3.55), roofMat);
  roofLeft.position.set(0, 5.2, -1.6);
  roofLeft.rotation.x = -0.52;
  group.add(roofLeft);

  const roofRight = new THREE.Mesh(new THREE.BoxGeometry(12.8, 0.32, 3.55), roofMat);
  roofRight.position.set(0, 5.2, 1.1);
  roofRight.rotation.x = 0.52;
  group.add(roofRight);

  // Roof gable triangle fill (left & right)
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
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(12.9, 0.3, 0.42), roofTrimMat);
  ridge.position.set(0, 6.08, -0.25);
  group.add(ridge);

  // Snow blanket cap along roof (visible in snowy weather)
  const snowRoofMesh = new THREE.Mesh(
    new THREE.BoxGeometry(12.95, 0.26, 1.65),
    matte('#fbfdff', 0.72),
  );
  snowRoofMesh.position.set(0, 6.08, -0.22);
  snowRoofMesh.visible = false;
  group.add(snowRoofMesh);

  // Brick chimney
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.3, 1.15), matte('#b4664e', 0.9));
  chimney.position.set(4.1, 6.1, -1.0);
  group.add(chimney);
  const chimneyCap = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.26, 1.38), matte('#944e39', 0.9));
  chimneyCap.position.set(4.1, 7.28, -1.0);
  group.add(chimneyCap);

  // Cute wooden cat-ear roof signboard perched clearly above the front eaves
  const signGroup = new THREE.Group();
  signGroup.position.set(0, 5.45, 2.15);
  const signBoard = new THREE.Mesh(new THREE.BoxGeometry(4.3, 1.18, 0.22), matte('#fff6e2', 0.82));
  signGroup.add(signBoard);
  const signFrame = new THREE.Mesh(new THREE.BoxGeometry(4.52, 1.38, 0.16), beamMat);
  signFrame.position.z = -0.05;
  signGroup.add(signFrame);

  // Support brackets holding the signboard onto the roof slope
  for (const bx of [-1.45, 1.45]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.8, 0.8), beamMat);
    strut.position.set(bx, -0.55, -0.45);
    signGroup.add(strut);
  }

  // Signboard cat ears
  const earGeo = new THREE.ConeGeometry(0.32, 0.52, 4);
  const earL = new THREE.Mesh(earGeo, beamMat);
  earL.position.set(-1.35, 0.85, -0.02);
  earL.rotation.y = Math.PI / 4;
  signGroup.add(earL);
  const earR = earL.clone();
  earR.position.x = 1.35;
  signGroup.add(earR);

  // Canvas texture for crisp "森 间 猫 咖" lettering on the 3D sign!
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

  // Striped 3D sloped fabric awning with neat thin front valance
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

    // Delicate hanging valance flap along front edge
    const flap = new THREE.Mesh(new THREE.BoxGeometry(stripeW - 0.04, 0.34, 0.08), mat);
    flap.position.set(-awWidth / 2 + (i + 0.5) * stripeW, -0.32, 0.76);
    awningGroup.add(flap);
  }
  group.add(awningGroup);

  // Interactive Serving Counter
  const counterGroup = new THREE.Group();
  counterGroup.position.set(0, 0.35, 2.35);
  const counterBody = new THREE.Mesh(new THREE.BoxGeometry(10.2, 1.35, 1.25), matte('#a46d44', 0.88));
  counterBody.position.y = 0.68;
  counterGroup.add(counterBody);

  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.22, 1.5), matte('#d7a574', 0.78));
  counterTop.position.y = 1.44;
  counterGroup.add(counterTop);

  // Equipment on counter (y = 1.55)
  // 1a. Copper Pour-over Kettle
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
  counterGroup.add(pourOverGroup);

  // 1b. Vintage Red Espresso Machine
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

  // 2. Matcha Stone Bowl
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

  // 3. Glass Pastry Cloche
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

  // 4. Starlight Special Glowing Decanter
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

  // 5. Spinning Vintage Vinyl Player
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

  // Invisible generous raycast hitbox for clicking the café counter
  const hitBox = new THREE.Mesh(
    new THREE.BoxGeometry(11.4, 3.2, 2.8),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitBox.position.set(0, 1.8, 2.3);
  hitBox.userData = { kind: 'counter' };
  group.add(hitBox);

  // Warm interior/porch point light illuminating counter & patio evenly
  const porchLight = new THREE.PointLight('#ffbe6b', 1.4, 28, 1.25);
  porchLight.position.set(0, 4.1, 5.1);
  group.add(porchLight);

  enableShadows(group, true, true);
  // Don't let transparent dome or hitbox cast ugly shadows
  dome.castShadow = false;
  hitBox.castShadow = false;
  hitBox.receiveShadow = false;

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
    snowRoofMesh,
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

  // Unlockable Arched Glass Greenhouse over all 4 plots!
  const greenhouseGroup = new THREE.Group();
  const ghCenter = simTo3D(260, 520, 0);
  greenhouseGroup.position.set(ghCenter.x, 0, ghCenter.z);
  const frameMat = matte('#f0eadb', 0.72);
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#dff4ff',
    transparent: true,
    opacity: 0.22,
    roughness: 0.1,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });

  // 4 tall corner posts + arched ribs
  for (const gx of [-5.2, 5.2]) {
    for (const gz of [-4.4, 4.4]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.6, 0.22), frameMat);
      p.position.set(gx, 1.8, gz);
      greenhouseGroup.add(p);
    }
  }
  for (const gz of [-4.4, 0, 4.4]) {
    const arch = new THREE.Mesh(new THREE.TorusGeometry(5.2, 0.11, 8, 24, Math.PI), frameMat);
    arch.position.set(0, 3.5, gz);
    greenhouseGroup.add(arch);
  }
  const ghRoof = new THREE.Mesh(
    new THREE.CylinderGeometry(5.15, 5.15, 8.8, 20, 1, true, 0, Math.PI),
    glassMat,
  );
  ghRoof.rotation.z = Math.PI / 2;
  ghRoof.rotation.y = Math.PI / 2;
  ghRoof.position.set(0, 3.5, 0);
  greenhouseGroup.add(ghRoof);

  // Translucent back wall
  const ghBack = new THREE.Mesh(new THREE.PlaneGeometry(10.4, 3.5), glassMat);
  ghBack.position.set(0, 1.75, -4.4);
  greenhouseGroup.add(ghBack);
  greenhouseGroup.visible = false;
  group.add(greenhouseGroup);

  // Build 4 individual raised garden beds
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

    // Locked visual: subtle mossy frame + wooden stake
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

    // Unlocked raised timber bed
    const unlockedGroup = new THREE.Group();
    const bedFrame = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.52, 2.45), matte('#9c6b43', 0.88));
    bedFrame.position.y = 0.26;
    unlockedGroup.add(bedFrame);

    const soilMat = matte('#634431', 0.95);
    const soil = new THREE.Mesh(new THREE.BoxGeometry(3.02, 0.16, 2.08), soilMat);
    soil.position.y = 0.48;
    unlockedGroup.add(soil);

    // 3 stylized crop bushes inside the bed
    const plantsGroup = new THREE.Group();
    plantsGroup.position.y = 0.56;
    const fruitsGroup = new THREE.Group();
    const leafMat = matte(def.crop === 'matcha' ? '#6cb562' : '#4e8c54', 0.84);
    const fruitMat = matte(fruitColors[def.crop], 0.55);

    const bushCoords = [
      [-0.85, -0.15],
      [0, 0.2],
      [0.85, -0.15],
    ];
    for (const [bx, bz] of bushCoords) {
      const bush = new THREE.Group();
      bush.position.set(bx, 0, bz);
      const b1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 1), leafMat);
      b1.position.y = 0.32;
      bush.add(b1);
      const b2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.3, 1), leafMat);
      b2.position.set(0.24, 0.22, 0.12);
      bush.add(b2);
      plantsGroup.add(bush);

      // Fruits/blossoms perched on bush
      for (const [fx, fy, fz] of [
        [-0.14, 0.52, 0.24],
        [0.18, 0.44, 0.26],
        [0.02, 0.64, -0.08],
      ]) {
        const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), fruitMat);
        fruit.position.set(bx + fx, fy, bz + fz);
        fruitsGroup.add(fruit);
      }
    }
    plantsGroup.add(fruitsGroup);
    unlockedGroup.add(plantsGroup);

    // Floating golden ripe star crystal above bed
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

    // Raycast hitbox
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

  // 3. Hanging Rattan Lantern String across the upper courtyard!
  const lanternGroup = new THREE.Group();
  const lanternLights: THREE.PointLight[] = [];
  const lanternBulbMats: THREE.MeshStandardMaterial[] = [];

  const spans = [
    { start: simTo3D(115, 390, 4.1), end: simTo3D(495, 330, 4.6) },
    { start: simTo3D(885, 330, 4.6), end: simTo3D(1060, 410, 4.3) },
  ];

  // Wooden support pole on left edge of garden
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
        const pl = new THREE.PointLight('#ffbd59', 1.4, 14, 1.5);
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
  };
}

export function buildEnvironmentAndPatio(): {
  group: THREE.Group;
  groundMat: THREE.MeshStandardMaterial;
  cloudsGroup: THREE.Group;
} {
  const group = new THREE.Group();

  // Lush rolling circular diorama meadow base
  const groundMat = matte('#87b36b', 0.96);
  const ground = new THREE.Mesh(new THREE.CylinderGeometry(34, 35, 1.6, 48), groundMat);
  ground.position.set(0, -0.8, 0);
  ground.receiveShadow = true;
  group.add(ground);

  // Subtle dirt rim underneath the floating clearing
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(34.2, 32, 2.2, 48), matte('#7a5b42', 0.98));
  rim.position.set(0, -2.5, 0);
  group.add(rim);

  // Warm stone patio deck under seating area
  const patioPos = simTo3D(695, 550, 0);
  const patio = new THREE.Mesh(new THREE.BoxGeometry(14.2, 0.18, 7.6), matte('#dfd0b6', 0.9));
  patio.position.set(patioPos.x, 0.09, patioPos.z);
  patio.receiveShadow = true;
  group.add(patio);

  // Patio stone border
  const patioBorder = new THREE.Mesh(new THREE.BoxGeometry(14.55, 0.14, 7.95), matte('#c9b595', 0.92));
  patioBorder.position.set(patioPos.x, 0.07, patioPos.z);
  patioBorder.receiveShadow = true;
  group.add(patioBorder);

  // 3 Cozy 3D Patio Tables placed neatly in front of the seat cushions so visitors sit cleanly without clipping!
  for (const seat of SEAT_POSITIONS) {
    const cushionPos = simTo3D(seat.x, seat.y, 0);
    const tGroup = new THREE.Group();
    tGroup.position.set(cushionPos.x, 0.18, cushionPos.z);

    // Seat cushion right under the visitor's seat coordinates
    const cushion = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.68, 0.18, 14), matte('#e29472', 0.9));
    cushion.position.set(0, 0.09, 0);
    tGroup.add(cushion);

    // Round wooden table positioned +1.45 units in front of the cushion (+Z)
    const tableSub = new THREE.Group();
    tableSub.position.set(0, 0, 1.45);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.2, 0.78, 10), matte('#855836', 0.88));
    leg.position.y = 0.39;
    tableSub.add(leg);

    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.88, 0.12, 18), matte('#d4a170', 0.82));
    top.position.y = 0.82;
    tableSub.add(top);

    // Tiny centerpiece bud vase + pink flower
    const vase = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.24, 8), matte('#f6efe2', 0.6));
    vase.position.y = 1.0;
    tableSub.add(vase);
    const flower = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), matte('#e88b98', 0.8));
    flower.position.y = 1.16;
    tableSub.add(flower);

    tGroup.add(tableSub);
    enableShadows(tGroup, true, true);
    group.add(tGroup);
  }

  // Cobblestone entrance walkway
  const stoneSpots = [
    [595, 765, 1.05],
    [605, 725, 0.95],
    [592, 688, 0.9],
    [645, 745, 0.62],
    [550, 735, 0.58],
  ];
  for (const [sx, sy, sr] of stoneSpots) {
    const sp = simTo3D(sx, sy, 0.05);
    const stone = new THREE.Mesh(new THREE.CylinderGeometry(sr, sr * 1.06, 0.1, 10), matte('#d4c5aa', 0.92));
    stone.position.copy(sp);
    stone.receiveShadow = true;
    group.add(stone);
  }

  // Surrounding Woodland Pine Ring & Wildflowers
  const pineTrunkMat = matte('#6d4c36', 0.94);
  const pineLeavesMat1 = matte('#538559', 0.9);
  const pineLeavesMat2 = matte('#639664', 0.9);

  for (let i = 0; i < 24; i++) {
    const angle = (Math.PI * 2 * i) / 24;
    // Leave front entrance open!
    if (angle > Math.PI * 0.28 && angle < Math.PI * 0.72) continue;
    const radius = 19.5 + (i % 3) * 2.8;
    const tx = Math.cos(angle) * radius;
    const tz = Math.sin(angle) * radius - 2.5;
    const scale = 0.85 + (i % 4) * 0.22;

    const tree = new THREE.Group();
    tree.position.set(tx, 0, tz);
    tree.scale.setScalar(scale);

    const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.36, 1.6, 8), pineTrunkMat);
    tr.position.y = 0.8;
    tree.add(tr);

    const c1 = new THREE.Mesh(new THREE.ConeGeometry(1.55, 2.6, 8), i % 2 === 0 ? pineLeavesMat1 : pineLeavesMat2);
    c1.position.y = 2.4;
    tree.add(c1);

    const c2 = new THREE.Mesh(new THREE.ConeGeometry(1.15, 2.2, 8), i % 2 === 0 ? pineLeavesMat2 : pineLeavesMat1);
    c2.position.y = 3.7;
    tree.add(c2);

    enableShadows(tree, true, true);
    group.add(tree);
  }

  // Scatter cute meadow flowers
  const flowerColors = ['#fff5d1', '#f7bed0', '#ffe082'];
  for (let i = 0; i < 22; i++) {
    const ang = (i * 2.399) % (Math.PI * 2);
    const dist = 12 + (i % 5) * 1.9;
    const fx = Math.cos(ang) * dist;
    const fz = Math.sin(ang) * dist;
    if (Math.abs(fx - 2) < 8 && Math.abs(fz - 1) < 5) continue;
    const fl = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 7, 7),
      matte(flowerColors[i % flowerColors.length], 0.85),
    );
    fl.position.set(fx, 0.14, fz);
    group.add(fl);
  }

  // Soft puffy 3D clouds drifting high above
  const cloudsGroup = new THREE.Group();
  const cloudMat = matte('#fffdf7', 0.95);
  for (let i = 0; i < 6; i++) {
    const cg = new THREE.Group();
    cg.position.set(-22 + i * 9, 13 + (i % 3) * 1.8, -14 - (i % 2) * 5);
    for (const [cx, cy, cz, cr] of [
      [0, 0, 0, 1.4],
      [1.2, -0.2, 0.2, 1.05],
      [-1.1, -0.15, -0.1, 1.0],
      [0.4, 0.45, -0.2, 0.95],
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

  const pMat = matte(primary, 0.88);
  const sMat = matte(secondary, 0.88);
  const aMat = matte(accent, 0.88);

  // Plump rounded body
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 12), pMat);
  body.scale.set(1.2, 0.85, 0.92);
  body.position.set(0, 0.48, 0);
  bodyPivot.add(body);

  // Soft cream belly patch
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 10), sMat);
  belly.scale.set(1.0, 0.72, 0.75);
  belly.position.set(0.12, 0.36, 0.22);
  bodyPivot.add(belly);

  // 4 cute little paws
  for (const [px, pz] of [
    [-0.32, 0.22],
    [0.32, 0.22],
    [-0.32, -0.22],
    [0.32, -0.22],
  ]) {
    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), sMat);
    paw.position.set(px, 0.13, pz);
    bodyPivot.add(paw);
  }

  // Head
  const head = new THREE.Group();
  head.position.set(0.36, 0.92, 0);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.46, 16, 14), pMat);
  head.add(skull);

  // Calico / Tabby spots
  if (catId === 'dango') {
    const spot1 = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), sMat);
    spot1.position.set(-0.2, 0.2, 0.24);
    head.add(spot1);
    const spot2 = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), aMat);
    spot2.position.set(0.22, 0.22, -0.18);
    head.add(spot2);
  } else if (catId === 'oreo') {
    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), sMat);
    muzzle.position.set(0.24, -0.1, 0);
    head.add(muzzle);
  }

  // Pointed 3D Cat Ears
  const earGeo = new THREE.ConeGeometry(0.16, 0.34, 4);
  const innerGeo = new THREE.ConeGeometry(0.09, 0.22, 4);
  const innerMat = matte(earInner, 0.85);
  for (const ez of [-0.24, 0.24]) {
    const ear = new THREE.Mesh(earGeo, pMat);
    ear.position.set(-0.02, 0.42, ez);
    ear.rotation.x = ez > 0 ? 0.25 : -0.25;
    head.add(ear);

    const inn = new THREE.Mesh(innerGeo, innerMat);
    inn.position.set(0.06, 0.4, ez);
    inn.rotation.x = ez > 0 ? 0.25 : -0.25;
    head.add(inn);
  }

  // Eyes (facing +X forward)
  const eyeColor = catId === 'soot' ? '#ffd95e' : catId === 'cloud' ? '#6ca8d9' : '#2b211a';
  const eyeMat = matte(eyeColor, 0.25);
  for (const ez of [-0.16, 0.16]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), eyeMat);
    eye.position.set(0.41, 0.04, ez);
    head.add(eye);

    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), matte('#f0828c', 0.85));
    cheek.scale.set(0.4, 0.6, 1.1);
    cheek.position.set(0.39, -0.07, ez * 1.45);
    head.add(cheek);
  }

  // Tiny pink nose
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), matte('#ea8d8d', 0.7));
  nose.position.set(0.46, -0.04, 0);
  head.add(nose);

  // Head Accessory Mount
  const accessoryMount = new THREE.Group();
  accessoryMount.position.set(0, 0.44, 0);
  head.add(accessoryMount);

  bodyPivot.add(head);

  // Animated Wagging Tail
  const tailPivot = new THREE.Group();
  tailPivot.position.set(-0.56, 0.48, 0);
  const tailSeg = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.56, 6, 10), pMat);
  tailSeg.position.set(-0.18, 0.28, 0);
  tailSeg.rotation.z = 0.55;
  tailPivot.add(tailSeg);
  bodyPivot.add(tailPivot);

  enableShadows(group, true, true);

  // Generous invisible hitbox for easy petting!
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
    shiba: { fur: '#df9d57', face: '#fff4e0', scarf: '#c95e4f' },
    fox: { fur: '#d46c3b', face: '#fff3e2', scarf: '#4e8a5e' },
    bunny: { fur: '#f5efe6', face: '#ffffff', scarf: '#e3909b' },
    bear: { fur: '#8f6346', face: '#d8b796', scarf: '#58859e' },
    owl: { fur: '#7d6b5e', face: '#ede3d5', scarf: '#d49a42' },
  }[species];

  const group = new THREE.Group();
  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  const furMat = matte(paletteMap.fur, 0.88);
  const faceMat = matte(paletteMap.face, 0.88);
  const scarfMat = matte(paletteMap.scarf, 0.85);

  // Cozy coat body
  const coat = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.48, 0.88, 12), scarfMat);
  coat.position.y = 0.48;
  bodyPivot.add(coat);

  // Head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.46, 14, 12), furMat);
  head.position.y = 1.15;
  bodyPivot.add(head);

  // Muzzle / face
  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), faceMat);
  muzzle.position.set(0, 1.06, 0.3);
  bodyPivot.add(muzzle);

  // Species ears
  if (species === 'bunny') {
    for (const ex of [-0.18, 0.18]) {
      const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.45, 6, 8), furMat);
      ear.position.set(ex, 1.72, 0);
      ear.rotation.z = ex > 0 ? -0.14 : 0.14;
      bodyPivot.add(ear);
    }
  } else if (species === 'bear') {
    for (const ex of [-0.34, 0.34]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), furMat);
      ear.position.set(ex, 1.5, 0);
      bodyPivot.add(ear);
    }
  } else {
    for (const ex of [-0.26, 0.26]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.36, 4), furMat);
      ear.position.set(ex, 1.56, 0);
      bodyPivot.add(ear);
    }
  }

  // Eyes & nose
  const eyeMat = matte('#2b211a', 0.25);
  for (const ex of [-0.16, 0.16]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), eyeMat);
    eye.position.set(ex, 1.18, 0.42);
    bodyPivot.add(eye);
  }
  const nose = new THREE.Mesh(
    new THREE.SphereGeometry(0.06, 8, 8),
    matte(species === 'owl' ? '#e5a23c' : '#4a3529', 0.6),
  );
  nose.position.set(0, 1.08, 0.52);
  bodyPivot.add(nose);

  // Steaming coffee cup shown while drinking
  const cupMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.1, 0.22, 10), matte('#fff9ee', 0.6));
  cupMesh.position.set(0.42, 0.72, 0.34);
  cupMesh.visible = false;
  bodyPivot.add(cupMesh);

  enableShadows(group, true, true);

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

  // Golden pulsing halo ring on ground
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
    // Top hat
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.08, 16), matte('#2e2b36', 0.7));
    brim.position.y = 1.76;
    body.add(brim);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.52, 16), matte('#2e2b36', 0.7));
    top.position.y = 2.02;
    body.add(top);
    // Golden glasses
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
    // Branching antlers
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
    // Red bowtie
    const bow = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.12), matte('#d94d4d', 0.7));
    bow.position.set(0, 0.88, 0.42);
    body.add(bow);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.48, 14, 12), matte('#9c9691', 0.88));
    head.position.y = 1.28;
    body.add(head);
    // Mask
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
