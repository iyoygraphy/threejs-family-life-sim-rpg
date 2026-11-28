import * as THREE from 'three';
import { DOOR_DEFINITIONS, HOUSE_BOUNDS, HOUSE_FLOOR_Y } from '../config';
import type { ProceduralTextureSet } from '../textures';
import type { DoorId, InteractableType } from '../types';

export interface DoorRig {
  id: DoorId;
  label: string;
  pivots: Array<{ pivot: THREE.Group; openAngle: number }>;
  currentFactor: number; // 0 closed, 1 open
  targetOpen: boolean;
}

export interface WallGroups {
  front: THREE.Group;
  back: THREE.Group;
  left: THREE.Group;
  right: THREE.Group;
  interior: THREE.Group;
}

export interface HouseAndYardBundle {
  root: THREE.Group;
  exteriorGroup: THREE.Group;
  wallGroups: WallGroups;
  roofGroup: THREE.Group;
  walkableMeshes: THREE.Object3D[];
  interactableMeshes: THREE.Object3D[];
  doors: Record<DoorId, DoorRig>;
  swingPivot: THREE.Group;
  tvScreenMaterial: THREE.MeshStandardMaterial;
  cookedFoodGroup: THREE.Group;
  lampMaterials: THREE.MeshStandardMaterial[];
  wetSurfaces: THREE.MeshStandardMaterial[];
  indoorLights: THREE.PointLight[];
  porchLight: THREE.PointLight;
}

function tagInteractable(
  mesh: THREE.Object3D,
  id: string,
  type: InteractableType,
  title: string,
  extra?: Record<string, unknown>,
): void {
  mesh.userData.interactable = { id, type, title, ...extra };
}

/**
 * Creates a crisp, non-blobby architectural/botanical leaf frond cluster (layered splayed flat
 * angled leaf blades instead of round spheres).
 */
function buildLeafyPlantMesh(
  leafMat: THREE.Material,
  bladeCount: number,
  spreadRadius: number,
  bladeHeight: number,
): THREE.Group {
  const g = new THREE.Group();
  const bladeGeo = new THREE.ConeGeometry(spreadRadius * 0.32, bladeHeight, 3);
  bladeGeo.scale(1.0, 1.0, 0.24);
  bladeGeo.translate(0, bladeHeight * 0.5, 0);

  for (let i = 0; i < bladeCount; i++) {
    const ring = i < Math.ceil(bladeCount * 0.45) ? 0 : 1;
    const angle = (i / bladeCount) * Math.PI * 2 + ring * 0.45;
    const tilt = ring === 0 ? 0.34 : 0.72;
    const scaleH = ring === 0 ? 1.0 : 0.78;
    const blade = new THREE.Mesh(bladeGeo, leafMat);
    blade.rotation.set(tilt, angle, 0, 'YXZ');
    blade.scale.set(1, scaleH, 1);
    g.add(blade);
  }
  return g;
}

export function buildHouseAndYard(
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean,
): HouseAndYardBundle {
  const root = new THREE.Group();
  const exteriorGroup = new THREE.Group();
  root.add(exteriorGroup);

  const FLOOR_Y = HOUSE_FLOOR_Y; // 0.10m exact interior floor surface

  const wallGroups: WallGroups = {
    front: new THREE.Group(),
    back: new THREE.Group(),
    left: new THREE.Group(),
    right: new THREE.Group(),
    interior: new THREE.Group(),
  };
  for (const wg of Object.values(wallGroups)) {
    wg.position.y = FLOOR_Y;
    root.add(wg);
  }

  const walkableMeshes: THREE.Object3D[] = [];
  const interactableMeshes: THREE.Object3D[] = [];
  const lampMaterials: THREE.MeshStandardMaterial[] = [];
  const wetSurfaces: THREE.MeshStandardMaterial[] = [];

  // Shared photorealistic PBR materials
  const matCreamWall = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.stuccoWall,
    bumpMap: textures.stuccoBump,
    bumpScale: 0.032,
    roughness: 0.88,
    metalness: 0.0,
  });
  const matWallTopCap = new THREE.MeshStandardMaterial({
    color: 0x8f8a83,
    bumpMap: textures.stuccoBump,
    bumpScale: 0.02,
    roughness: 0.78,
    metalness: 0.03,
  });
  const matTrimGrey = new THREE.MeshStandardMaterial({
    color: 0x9c968e,
    bumpMap: textures.stuccoBump,
    bumpScale: 0.024,
    roughness: 0.84,
    metalness: 0.03,
  });
  const matPlinthDark = new THREE.MeshStandardMaterial({
    color: 0x5c5852,
    bumpMap: textures.stuccoBump,
    bumpScale: 0.03,
    roughness: 0.86,
    metalness: 0.04,
  });
  const matSage = new THREE.MeshStandardMaterial({
    color: 0x4e756e,
    bumpMap: textures.woodBump,
    bumpScale: 0.012,
    roughness: 0.46,
    metalness: 0.05,
  });
  const matSageDark = new THREE.MeshStandardMaterial({
    color: 0x385751,
    roughness: 0.52,
    metalness: 0.06,
  });
  const matWoodWarm = new THREE.MeshStandardMaterial({
    color: 0xa66d38,
    bumpMap: textures.woodBump,
    bumpScale: 0.022,
    roughness: 0.48,
    metalness: 0.04,
  });
  const matWoodHoney = new THREE.MeshStandardMaterial({
    color: 0xc68e53,
    bumpMap: textures.woodBump,
    bumpScale: 0.018,
    roughness: 0.44,
    metalness: 0.03,
  });
  const matWoodDark = new THREE.MeshStandardMaterial({
    color: 0x6b401f,
    bumpMap: textures.woodBump,
    bumpScale: 0.026,
    roughness: 0.56,
    metalness: 0.04,
  });
  const matWoodFloor = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.woodFloor,
    bumpMap: textures.woodBump,
    bumpScale: 0.02,
    roughness: 0.42,
    metalness: 0.03,
  });
  const matKitchenFloor = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.kitchenTile,
    bumpMap: textures.stuccoBump,
    bumpScale: 0.01,
    roughness: 0.28,
    metalness: 0.03,
  });
  const matBathTile = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.bathroomTile,
    roughness: 0.22,
    metalness: 0.04,
  });
  const matAizahFloor = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.aizahRoomFloor,
    bumpMap: textures.woodBump,
    bumpScale: 0.016,
    roughness: 0.44,
    metalness: 0.02,
  });
  const matOrtuFloor = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.ortuRoomFloor,
    bumpMap: textures.woodBump,
    bumpScale: 0.02,
    roughness: 0.4,
    metalness: 0.03,
  });
  const matLawn = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.lawnGrass,
    bumpMap: textures.grassBump,
    bumpScale: 0.042,
    roughness: 0.92,
    metalness: 0.0,
  });
  wetSurfaces.push(matLawn);

  const matStonePath = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.stonePath,
    bumpMap: textures.stoneBump,
    bumpScale: 0.038,
    roughness: 0.72,
    metalness: 0.03,
  });
  wetSurfaces.push(matStonePath);

  const matAsphalt = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.asphaltRoad,
    bumpMap: textures.asphaltBump,
    bumpScale: 0.045,
    roughness: 0.84,
    metalness: 0.05,
  });
  wetSurfaces.push(matAsphalt);

  const matSidewalk = new THREE.MeshStandardMaterial({
    color: 0xbcb7ae,
    bumpMap: textures.stuccoBump,
    bumpScale: 0.025,
    roughness: 0.82,
    metalness: 0.02,
  });
  wetSurfaces.push(matSidewalk);

  const matRoof = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.terracottaRoof,
    bumpMap: textures.roofBump,
    bumpScale: 0.058,
    roughness: 0.62,
    metalness: 0.04,
  });
  const matPorcelain = new THREE.MeshPhysicalMaterial({
    color: 0xf4f6f8,
    roughness: 0.12,
    metalness: 0.04,
    clearcoat: 0.9,
    clearcoatRoughness: 0.08,
  });
  const matChrome = new THREE.MeshStandardMaterial({ color: 0xd0d8df, roughness: 0.15, metalness: 0.92 });
  const matDarkSteel = new THREE.MeshStandardMaterial({ color: 0x2c3239, roughness: 0.36, metalness: 0.78 });
  const matBrass = new THREE.MeshStandardMaterial({ color: 0xd4a952, roughness: 0.22, metalness: 0.86 });
  const matSofa = new THREE.MeshPhysicalMaterial({
    color: 0xe6dac9,
    bumpMap: textures.fabricBump,
    bumpScale: 0.016,
    roughness: 0.88,
    sheen: 0.38,
    sheenRoughness: 0.78,
  });
  const matPillowCoral = new THREE.MeshPhysicalMaterial({
    color: 0xd9806c,
    bumpMap: textures.fabricBump,
    bumpScale: 0.016,
    roughness: 0.86,
    sheen: 0.35,
    sheenRoughness: 0.75,
  });
  const matPinkBlanket = new THREE.MeshPhysicalMaterial({
    color: 0xe58c9d,
    bumpMap: textures.fabricBump,
    bumpScale: 0.016,
    roughness: 0.86,
    sheen: 0.35,
    sheenRoughness: 0.75,
  });
  const matBlueBlanket = new THREE.MeshPhysicalMaterial({
    color: 0x6f96c2,
    bumpMap: textures.fabricBump,
    bumpScale: 0.016,
    roughness: 0.86,
    sheen: 0.35,
    sheenRoughness: 0.75,
  });
  const matCurtain = new THREE.MeshPhysicalMaterial({
    color: 0xede0cc,
    bumpMap: textures.fabricBump,
    bumpScale: 0.014,
    roughness: 0.9,
    sheen: 0.3,
    sheenRoughness: 0.8,
  });
  const matWindowGlass = new THREE.MeshPhysicalMaterial({
    color: 0x7ab0cc,
    roughness: 0.05,
    metalness: 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    transparent: true,
    opacity: 0.62,
  });
  const matFrostedGlass = new THREE.MeshPhysicalMaterial({
    color: 0xd8eef7,
    roughness: 0.25,
    metalness: 0.05,
    transparent: true,
    opacity: 0.45,
  });
  const matTreeBark = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.treeBark,
    bumpMap: textures.treeBarkBump,
    bumpScale: 0.062,
    roughness: 0.92,
    metalness: 0.0,
  });
  const matFoliageDeep = new THREE.MeshStandardMaterial({ color: 0x2c4e1e, roughness: 0.84, metalness: 0.0, flatShading: true });
  const matFoliage = new THREE.MeshStandardMaterial({ color: 0x3e6929, roughness: 0.8, metalness: 0.0, flatShading: true });
  const matFoliageBright = new THREE.MeshStandardMaterial({ color: 0x528034, roughness: 0.76, metalness: 0.0, flatShading: true });
  const matFlowerPink = new THREE.MeshStandardMaterial({ color: 0xd96885, roughness: 0.62, metalness: 0.0 });
  const matCoralRoof = new THREE.MeshStandardMaterial({
    color: 0xc95a47,
    bumpMap: textures.roofBump,
    bumpScale: 0.032,
    roughness: 0.58,
    metalness: 0.04,
  });
  const matSlideYellow = new THREE.MeshPhysicalMaterial({
    color: 0xeeb828,
    roughness: 0.22,
    metalness: 0.02,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
  });
  const matSisal = new THREE.MeshStandardMaterial({ color: 0xc9a978, roughness: 0.95, metalness: 0.0 });
  const matCatPad = new THREE.MeshPhysicalMaterial({
    color: 0xe9a178,
    bumpMap: textures.fabricBump,
    bumpScale: 0.02,
    roughness: 0.88,
    sheen: 0.35,
  });

  // =========================================================================
  // 1. EXTENDED NEIGHBORHOOD WORLD + PLAYABLE YARD (Zero void, zero blobby spheres!)
  // =========================================================================
  const outerGround = new THREE.Mesh(
    new THREE.CircleGeometry(82, 48),
    new THREE.MeshStandardMaterial({
      color: 0x456b2e,
      bumpMap: textures.grassBump,
      bumpScale: 0.035,
      roughness: 0.94,
      metalness: 0.0,
    }),
  );
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.position.set(0, -0.05, 0);
  outerGround.receiveShadow = true;
  exteriorGroup.add(outerGround);

  // Raised concrete sidewalk & beveled curb along front garden wall
  const frontSidewalk = new THREE.Mesh(new THREE.BoxGeometry(92, 0.1, 1.38), matSidewalk);
  frontSidewalk.position.set(0, 0.01, 8.98);
  frontSidewalk.receiveShadow = true;
  exteriorGroup.add(frontSidewalk);

  const frontCurb = new THREE.Mesh(new THREE.BoxGeometry(92, 0.12, 0.18), matTrimGrey);
  frontCurb.position.set(0, 0.02, 9.72);
  frontCurb.receiveShadow = true;
  exteriorGroup.add(frontCurb);

  // Realistic 2-lane asphalt residential street
  const street = new THREE.Mesh(new THREE.PlaneGeometry(96, 5.4), matAsphalt);
  street.rotation.x = -Math.PI / 2;
  street.position.set(0, -0.012, 12.5);
  street.receiveShadow = true;
  exteriorGroup.add(street);

  const farCurb = new THREE.Mesh(new THREE.BoxGeometry(92, 0.12, 0.18), matTrimGrey);
  farCurb.position.set(0, 0.02, 15.26);
  farCurb.receiveShadow = true;
  exteriorGroup.add(farCurb);

  const farSidewalk = new THREE.Mesh(new THREE.BoxGeometry(92, 0.1, 1.32), matSidewalk);
  farSidewalk.position.set(0, 0.01, 16.0);
  farSidewalk.receiveShadow = true;
  exteriorGroup.add(farSidewalk);

  // Modern neighborhood streetlamps
  const addStreetLamp = (x: number, z: number, faceDir = 1) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const footing = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.35, 8), matPlinthDark);
    footing.position.y = 0.175;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.085, 4.35, 8), matDarkSteel);
    pole.position.y = 2.25;
    pole.castShadow = !isSoftwareGl;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 1.05), matDarkSteel);
    arm.position.set(0, 4.38, faceDir * 0.48);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.09, 0.46), matDarkSteel);
    head.position.set(0, 4.36, faceDir * 0.94);
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xfff3d4,
      emissive: 0xffc870,
      emissiveIntensity: 0.35,
      roughness: 0.25,
    });
    lampMaterials.push(bulbMat);
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.34), bulbMat);
    bulb.position.set(0, 4.31, faceDir * 0.94);
    g.add(footing, pole, arm, head, bulb);
    exteriorGroup.add(g);
  };
  addStreetLamp(-11.0, 9.35, 1);
  addStreetLamp(-3.8, 9.35, 1);
  addStreetLamp(5.8, 9.35, 1);
  addStreetLamp(13.5, 9.35, 1);
  addStreetLamp(-7.2, 15.6, -1);
  addStreetLamp(9.5, 15.6, -1);

  // Distant neighboring suburban homes
  const addNeighborHouse = (x: number, z: number, ry: number, wallHex: number, roofHex: number) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    const wMat = new THREE.MeshStandardMaterial({
      color: wallHex,
      bumpMap: textures.stuccoBump,
      bumpScale: 0.025,
      roughness: 0.88,
    });
    const rMat = new THREE.MeshStandardMaterial({
      color: roofHex,
      bumpMap: textures.roofBump,
      bumpScale: 0.04,
      roughness: 0.66,
    });
    const body = new THREE.Mesh(new THREE.BoxGeometry(6.8, 3.2, 8.6), wMat);
    body.position.y = 1.6;
    body.receiveShadow = true;
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(6.95, 0.35, 8.75), matPlinthDark);
    plinth.position.y = 0.175;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(5.8, 2.2, 4), rMat);
    roof.position.y = 4.3;
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(0.95, 1.0, 1.18);
    const nWinMat = new THREE.MeshStandardMaterial({
      color: 0xaad4ec,
      emissive: 0xffd28a,
      emissiveIntensity: 0.3,
      roughness: 0.12,
      metalness: 0.25,
    });
    lampMaterials.push(nWinMat);
    for (const wx of [-1.8, 1.8]) {
      const wf = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.05, 0.14), matDarkSteel);
      wf.position.set(wx, 1.8, 4.32);
      const wg = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.88, 0.16), nWinMat);
      wg.position.set(wx, 1.8, 4.33);
      g.add(wf, wg);
    }
    const nDoor = new THREE.Mesh(new THREE.BoxGeometry(1.05, 2.1, 0.14), matWoodDark);
    nDoor.position.set(0, 1.05, 4.32);
    g.add(body, plinth, roof, nDoor);
    exteriorGroup.add(g);
  };
  addNeighborHouse(-14.5, -4.5, 0.04, 0xd8cec0, 0x8f4e37);
  addNeighborHouse(15.5, -4.2, -0.05, 0xd3d8d4, 0x615d58);
  addNeighborHouse(-10.5, 23.0, Math.PI, 0xe2d2be, 0x9c553b);
  addNeighborHouse(9.0, 23.5, Math.PI, 0xcfd6db, 0x5c646b);

  // Faceted ridged distant terrain hills (crisp natural ridges, NOT round spheres)
  const hillMat = new THREE.MeshStandardMaterial({
    color: 0x4b6e3a,
    roughness: 0.96,
    metalness: 0.0,
    flatShading: true,
  });
  const hillSpecs: Array<[number, number, number, number, number]> = [
    [-36, -34, 24, 6.2, 0.4],
    [8, -42, 30, 7.8, 1.1],
    [40, -28, 22, 5.8, 0.8],
    [-44, 10, 20, 4.6, 2.0],
    [46, 12, 24, 5.4, 0.3],
    [-28, 46, 26, 6.0, 1.5],
    [26, 46, 28, 6.5, 2.6],
  ];
  for (const [hx, hz, hr, hh, rot] of hillSpecs) {
    const hill = new THREE.Mesh(new THREE.ConeGeometry(hr, hh, 6), hillMat);
    hill.position.set(hx, hh * 0.42 - 0.35, hz);
    hill.scale.set(1.35, 1.0, 0.92);
    hill.rotation.y = rot;
    exteriorGroup.add(hill);
  }

  // Playable lawn (top at Y = 0.0)
  const yardLawn = new THREE.Mesh(new THREE.PlaneGeometry(13.2, 19.8), matLawn);
  yardLawn.rotation.x = -Math.PI / 2;
  yardLawn.position.set(0.6, 0.0, -0.8);
  yardLawn.receiveShadow = true;
  exteriorGroup.add(yardLawn);
  walkableMeshes.push(yardLawn);

  // Stone path from front sidewalk/gate to porch (top at Y = 0.0345)
  const stoneWalkway = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.045, 7.4), matStonePath);
  stoneWalkway.position.set(0, 0.012, 4.68);
  stoneWalkway.receiveShadow = true;
  exteriorGroup.add(stoneWalkway);
  walkableMeshes.push(stoneWalkway);

  // Front porch steps & deck (porchTile top at Y = 0.155)
  const porchBase = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.14, 1.3), matTrimGrey);
  porchBase.position.set(0, 0.07, 0.65);
  porchBase.receiveShadow = true;
  exteriorGroup.add(porchBase);

  const porchTile = new THREE.Mesh(
    new THREE.BoxGeometry(2.45, 0.02, 1.1),
    new THREE.MeshStandardMaterial({ color: 0xefe2d4, roughness: 0.65 }),
  );
  porchTile.position.set(0, 0.145, 0.62);
  porchTile.receiveShadow = true;
  exteriorGroup.add(porchTile);
  walkableMeshes.push(porchTile);

  const doormat = new THREE.Mesh(
    new THREE.BoxGeometry(0.86, 0.012, 0.44),
    new THREE.MeshStandardMaterial({ color: 0xc28a52, roughness: 0.94 }),
  );
  doormat.position.set(0, 0.16, 0.45);
  exteriorGroup.add(doormat);

  // Porch pillars + sculpted leafy potted ferns (NOT round balls!)
  for (const px of [-1.1, 1.1]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.55, 0.24), matCreamWall);
    pillar.position.set(px, 1.4, 1.12);
    pillar.castShadow = !isSoftwareGl;
    pillar.receiveShadow = true;
    exteriorGroup.add(pillar);

    const base = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.32), matTrimGrey);
    base.position.set(px, 0.18, 1.12);
    exteriorGroup.add(base);

    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.11, 0.26, 8),
      new THREE.MeshStandardMaterial({ color: 0xc9734a, roughness: 0.72 }),
    );
    pot.position.set(px * 0.76, 0.28, 0.88);
    exteriorGroup.add(pot);

    const fern = buildLeafyPlantMesh(matFoliageBright, 9, 0.18, 0.34);
    fern.position.set(px * 0.76, 0.39, 0.88);
    exteriorGroup.add(fern);
  }

  // Porch coffee table & chair (front-left)
  const coffeeGroup = new THREE.Group();
  coffeeGroup.position.set(-1.95, 0.0, 1.35);
  const cTableTop = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.05, 0.62), matWoodWarm);
  cTableTop.position.y = 0.52;
  const cTableLeg = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.52, 0.09), matWoodDark);
  cTableLeg.position.y = 0.26;
  const cTableBase = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.04, 0.38), matWoodDark);
  cTableBase.position.y = 0.02;
  const coffeeMug = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.09, 10), matPorcelain);
  coffeeMug.position.set(0.08, 0.59, 0.03);
  const chairSeat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.44), matWoodWarm);
  chairSeat.position.set(-0.55, 0.42, 0);
  const chairBack = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.44), matWoodWarm);
  chairBack.position.set(-0.75, 0.64, 0);
  for (const [lx, lz] of [[-0.72, -0.17], [-0.72, 0.17], [-0.38, -0.17], [-0.38, 0.17]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, 0.05), matWoodDark);
    leg.position.set(lx, 0.21, lz);
    coffeeGroup.add(leg);
  }
  coffeeGroup.add(cTableTop, cTableLeg, cTableBase, coffeeMug, chairSeat, chairBack);
  exteriorGroup.add(coffeeGroup);

  // Laundry clothesline & basket on left side yard
  const laundryGroup = new THREE.Group();
  laundryGroup.position.set(-4.35, 0, 1.2);
  for (const pz of [-0.95, 0.95]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.75, 8), matChrome);
    post.position.set(0, 0.875, pz);
    laundryGroup.add(post);
  }
  const line = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 1.9, 6), matTrimGrey);
  line.rotation.x = Math.PI / 2;
  line.position.set(0, 1.65, 0);
  laundryGroup.add(line);
  const clothColors = [0xf29bb2, 0x9bbbd4, 0xf7df8b];
  clothColors.forEach((c, idx) => {
    const cloth = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.46, 0.34),
      new THREE.MeshStandardMaterial({ color: c, roughness: 0.86 }),
    );
    cloth.position.set(0, 1.4, -0.5 + idx * 0.5);
    laundryGroup.add(cloth);
  });
  const basket = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.32, 0.38),
    new THREE.MeshStandardMaterial({ color: 0xdcb98a, roughness: 0.85 }),
  );
  basket.position.set(0.35, 0.16, 0.2);
  laundryGroup.add(basket);
  exteriorGroup.add(laundryGroup);

  // =========================================================================
  // 2. HOUSE 6.0m x 10.0m FLOOR SLABS (COLORED PER ROOM!) & OPEN-CONCEPT WALLS
  // =========================================================================
  // Plinth foundation sits STRICTLY BELOW floor (top at Y = 0.07) so colored floors are 100% visible!
  const houseFoundation = new THREE.Mesh(new THREE.BoxGeometry(6.22, 0.14, 10.22), matPlinthDark);
  houseFoundation.position.set(0, 0.0, -5.0);
  houseFoundation.receiveShadow = true;
  root.add(houseFoundation);

  // Exterior corner downspouts, porch lanterns, outdoor AC condenser
  for (const [dx, dz] of [[-3.11, -0.05], [3.11, -0.05], [-3.11, -9.95], [3.11, -9.95]]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 2.86, 8), matDarkSteel);
    pipe.position.set(dx, 1.43, dz);
    exteriorGroup.add(pipe);
  }

  const sconceMat = new THREE.MeshStandardMaterial({
    color: 0xfff0cc,
    emissive: 0xffc66e,
    emissiveIntensity: 0.4,
    roughness: 0.3,
  });
  lampMaterials.push(sconceMat);
  for (const sx of [-0.88, 0.88]) {
    const mount = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, 0.08), matDarkSteel);
    mount.position.set(sx, 2.02, 0.14);
    const lantern = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 0.12), sconceMat);
    lantern.position.set(sx, 1.98, 0.2);
    exteriorGroup.add(mount, lantern);
  }

  const acGroup = new THREE.Group();
  acGroup.position.set(3.22, 1.92, -6.1);
  const acBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.56, 0.78),
    new THREE.MeshStandardMaterial({ color: 0xe2e4e6, roughness: 0.45, metalness: 0.18 }),
  );
  const acFan = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.04, 16), matDarkSteel);
  acFan.rotation.z = Math.PI / 2;
  acFan.position.set(0.16, 0, -0.1);
  acGroup.add(acBox, acFan);
  exteriorGroup.add(acGroup);

  // --- COLORED ROOM FLOORS (ALL TOP AT Y = 0.098 .. 0.102, NEVER BURIED!) ---
  // 1) Main Golden Honey-Oak Hardwood Floor (Ruang Tamu & Koridor)
  const mainWoodFloor = new THREE.Mesh(new THREE.BoxGeometry(5.88, 0.03, 9.88), matWoodFloor);
  mainWoodFloor.position.set(0, 0.083, -5.0); // top at 0.098
  mainWoodFloor.receiveShadow = true;
  root.add(mainWoodFloor);
  walkableMeshes.push(mainWoodFloor);

  // 2) Open Kitchen Floor (Warm Cream & Terracotta Checkered Ceramic Tile)
  const kitchenFloor = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.008, 2.6), matKitchenFloor);
  kitchenFloor.position.set(-1.7, 0.098, -4.35); // top at 0.102
  kitchenFloor.receiveShadow = true;
  root.add(kitchenFloor);
  walkableMeshes.push(kitchenFloor);

  // 3) Bathroom Floor (Vibrant Coastal Aqua Ceramic Tile)
  const bathFloor = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.008, 2.55), matBathTile);
  bathFloor.position.set(1.7, 0.098, -4.38); // top at 0.102
  bathFloor.receiveShadow = true;
  root.add(bathFloor);
  walkableMeshes.push(bathFloor);

  // 4) Kamar Aizah Floor (Pastel Blush-Cream Soft Wood)
  const aizahFloor = new THREE.Mesh(new THREE.BoxGeometry(2.86, 0.008, 4.2), matAizahFloor);
  aizahFloor.position.set(-1.5, 0.098, -7.82); // top at 0.102
  aizahFloor.receiveShadow = true;
  root.add(aizahFloor);
  walkableMeshes.push(aizahFloor);

  // 5) Kamar Ayah & Ibu Floor (Warm Rich Walnut Wood)
  const ortuFloor = new THREE.Mesh(new THREE.BoxGeometry(2.86, 0.008, 4.2), matOrtuFloor);
  ortuFloor.position.set(1.5, 0.098, -7.82); // top at 0.102
  ortuFloor.receiveShadow = true;
  root.add(ortuFloor);
  walkableMeshes.push(ortuFloor);

  // Indoor front-door exit mat
  const indoorExitMat = new THREE.Mesh(
    new THREE.BoxGeometry(1.06, 0.012, 0.52),
    new THREE.MeshStandardMaterial({ color: 0xd9a874, roughness: 0.9 }),
  );
  indoorExitMat.position.set(0, FLOOR_Y + 0.006, -0.34);
  tagInteractable(indoorExitMat, 'pintu_depan', 'door', 'Pintu Depan Rumah', { doorId: 'pintu_depan' });
  root.add(indoorExitMat);
  interactableMeshes.push(indoorExitMat);

  // Wall segment builder (pivoted cleanly at FLOOR_Y = 0.10)
  const addWallSeg = (
    targetGroup: THREE.Group,
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    height: number = HOUSE_BOUNDS.wallHeight,
    mat: THREE.Material = matCreamWall,
    yBase = FLOOR_Y,
    hideOnCutaway = false,
  ) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.02) return;
    const localY = yBase - FLOOR_Y;
    const wall = new THREE.Mesh(new THREE.BoxGeometry(len, height, HOUSE_BOUNDS.wallThickness), mat);
    wall.position.set((x1 + x2) / 2, localY + height / 2, (z1 + z2) / 2);
    wall.rotation.y = -Math.atan2(dz, dx);
    wall.castShadow = !isSoftwareGl;
    wall.receiveShadow = true;
    if (hideOnCutaway) wall.userData.hideOnCutaway = true;
    targetGroup.add(wall);

    if (height >= 2.2) {
      const cap = new THREE.Mesh(
        new THREE.BoxGeometry(len + 0.02, 0.06, HOUSE_BOUNDS.wallThickness + 0.02),
        matWallTopCap,
      );
      cap.position.set((x1 + x2) / 2, localY + height + 0.03, (z1 + z2) / 2);
      cap.rotation.y = -Math.atan2(dz, dx);
      targetGroup.add(cap);
    }
  };

  // --- OUTER WALLS (6m x 10m) ---
  addWallSeg(wallGroups.back, -3.0, -10.0, 3.0, -10.0);
  addWallSeg(wallGroups.left, -3.0, -10.0, -3.0, 0.0);
  addWallSeg(wallGroups.right, 3.0, -10.0, 3.0, 0.0);
  addWallSeg(wallGroups.front, -3.0, 0.0, -0.62, 0.0);
  addWallSeg(wallGroups.front, 0.62, 0.0, 3.0, 0.0);
  addWallSeg(wallGroups.front, -0.62, 0.0, 0.62, 0.0, 0.65, matCreamWall, 2.25, true);

  // --- INTERIOR PARTITION WALLS (OPEN-CONCEPT KITCHEN: NO kitchen wall or door!) ---
  // Living room <-> Bathroom ONLY (left kitchen side at Z=-3.1 is completely open!)
  addWallSeg(wallGroups.interior, 0.45, -3.1, 3.0, -3.1);
  // Kitchen/Bath <-> Bedrooms (Z = -5.65)
  addWallSeg(wallGroups.interior, -3.0, -5.65, -0.45, -5.65);
  addWallSeg(wallGroups.interior, 0.45, -5.65, 3.0, -5.65);
  // Corridor left wall ONLY at Aizah's bedroom door jambs (kitchen side -3.1..-5.65 is completely open!)
  addWallSeg(wallGroups.interior, -0.45, -5.65, -0.45, -5.92);
  addWallSeg(wallGroups.interior, -0.45, -6.78, -0.45, -6.92);
  // Corridor right wall (bathroom door + Parents bedroom door)
  addWallSeg(wallGroups.interior, 0.45, -3.1, 0.45, -3.32);
  addWallSeg(wallGroups.interior, 0.45, -4.18, 0.45, -5.92);
  addWallSeg(wallGroups.interior, 0.45, -6.78, 0.45, -6.92);
  // Bedroom central divider
  addWallSeg(wallGroups.interior, 0.0, -10.0, 0.0, -6.85);
  addWallSeg(wallGroups.interior, -0.45, -6.85, 0.45, -6.85);

  // Bathroom blue wall tiling
  const addBathPanel = (targetGroup: THREE.Group, w: number, x: number, z: number, ry: number) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, 2.55), matBathTile);
    p.position.set(x, 1.3, z);
    p.rotation.y = ry;
    targetGroup.add(p);
  };
  addBathPanel(wallGroups.interior, 2.38, 1.7, -5.56, 0);
  addBathPanel(wallGroups.interior, 2.38, 1.7, -3.19, Math.PI);
  addBathPanel(wallGroups.right, 2.38, 2.91, -4.38, -Math.PI / 2);

  // Decorative windows with sculpted leafy flower boxes (NO spheres!)
  const addWindow = (targetGroup: THREE.Group, x: number, z: number, ry: number, withFlowerBox = false) => {
    const g = new THREE.Group();
    g.position.set(x, 1.47, z);
    g.rotation.y = ry;
    g.userData.hideOnCutaway = true;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.06, 1.02, 0.2), matSage);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.84, 0.22), matWindowGlass);
    const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.86, 0.23), matSageDark);
    const mullionH = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.05, 0.23), matSageDark);
    const curtainL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.92, 0.06), matCurtain);
    curtainL.position.set(-0.34, 0, -0.1);
    const curtainR = curtainL.clone();
    curtainR.position.x = 0.34;
    g.add(frame, glass, mullionV, mullionH, curtainL, curtainR);

    if (withFlowerBox) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.24, 0.34), matCreamWall);
      box.position.set(0, -1.32, 0.28);
      g.add(box);
      for (let i = -2; i <= 2; i++) {
        const sprig = buildLeafyPlantMesh(matFoliageBright, 5, 0.12, 0.2);
        sprig.position.set(i * 0.22, -1.21, 0.28);
        g.add(sprig);
        const blossom = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.06, 5), matFlowerPink);
        blossom.rotation.x = Math.PI;
        blossom.position.set(i * 0.22 + 0.03, -1.04, 0.31);
        g.add(blossom);
      }
    }
    targetGroup.add(g);
  };
  addWindow(wallGroups.front, -1.82, 0.02, 0, true);
  addWindow(wallGroups.front, 1.82, 0.02, 0, true);
  addWindow(wallGroups.back, -1.5, -10.02, Math.PI, false);
  addWindow(wallGroups.back, 1.5, -10.02, Math.PI, false);
  addWindow(wallGroups.right, 3.02, -2.0, Math.PI / 2, false);
  addWindow(wallGroups.right, 3.02, -7.8, Math.PI / 2, false);

  // =========================================================================
  // 3. INTERACTIVE HINGED DOORS (Front, Bathroom, 2 Bedrooms, Yard Gate — NO kitchen door!)
  // =========================================================================
  const doors = {} as Record<DoorId, DoorRig>;

  for (const def of DOOR_DEFINITIONS) {
    const isGate = def.id === 'gerbang_halaman';
    const isFrontDoor = def.id === 'pintu_depan';
    const doorHeight = isGate ? 1.05 : 2.1;
    const targetParent = isGate
      ? exteriorGroup
      : isFrontDoor
        ? wallGroups.front
        : wallGroups.interior;
    const yBase = isGate ? 0.05 : 0.0;
    const pivots: Array<{ pivot: THREE.Group; openAngle: number }> = [];

    if (def.isDouble) {
      const leafW = def.width / 2 - 0.02;
      for (const side of [-1, 1] as const) {
        const pivot = new THREE.Group();
        pivot.position.set(def.x + side * (def.width / 2), yBase, def.z);
        if (isFrontDoor) pivot.userData.hideOnCutaway = true;
        const leaf = new THREE.Mesh(new THREE.BoxGeometry(leafW, doorHeight, 0.07), matSage);
        leaf.position.set(-side * (leafW / 2), doorHeight / 2, 0);
        leaf.castShadow = !isSoftwareGl;
        const inset = new THREE.Mesh(new THREE.BoxGeometry(leafW * 0.72, doorHeight * 0.76, 0.085), matSageDark);
        inset.position.copy(leaf.position);
        const handle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.14, 0.09), matBrass);
        handle.position.set(-side * (leafW - 0.09), doorHeight * 0.48, 0);
        pivot.add(leaf, inset, handle);

        tagInteractable(leaf, def.id, 'door', def.label, { doorId: def.id });
        interactableMeshes.push(leaf);

        const openAngle = side === -1 ? Math.PI * 0.56 : -Math.PI * 0.56;
        pivot.rotation.y = def.defaultOpen ? openAngle : 0;
        targetParent.add(pivot);
        pivots.push({ pivot, openAngle });
      }
    } else {
      const pivot = new THREE.Group();
      const leafW = def.width;
      if (def.orientation === 'vertical') {
        pivot.position.set(def.x, yBase, def.z + def.hingeSide * (leafW / 2));
        const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.06, doorHeight, leafW), matSage);
        leaf.position.set(0, doorHeight / 2, -def.hingeSide * (leafW / 2));
        leaf.castShadow = !isSoftwareGl;
        const handle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.03, 0.12), matBrass);
        handle.position.set(0, doorHeight * 0.48, -def.hingeSide * (leafW - 0.1));
        pivot.add(leaf, handle);

        tagInteractable(leaf, def.id, 'door', def.label, { doorId: def.id });
        interactableMeshes.push(leaf);

        const openAngle = def.swingDir * def.hingeSide * Math.PI * 0.52;
        pivot.rotation.y = def.defaultOpen ? openAngle : 0;
        targetParent.add(pivot);
        pivots.push({ pivot, openAngle });
      }
    }

    doors[def.id] = {
      id: def.id,
      label: def.label,
      pivots,
      currentFactor: def.defaultOpen ? 1 : 0,
      targetOpen: def.defaultOpen,
    };
  }

  // =========================================================================
  // REUSABLE ARCHITECTURAL WOODEN RUMAH KUCING BUILDER (Outdoor & Indoor)
  // =========================================================================
  const buildCatHouse = (
    x: number,
    y: number,
    z: number,
    ry: number,
    id: string,
    title: string,
    targetParent: THREE.Group,
  ) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = ry;

    // 4 short wooden legs lifting the base off the ground cleanly
    for (const [lx, lz] of [[-0.31, -0.26], [0.31, -0.26], [-0.31, 0.26], [0.31, 0.26]]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.06, 0.055), matWoodDark);
      leg.position.set(lx, 0.03, lz);
      g.add(leg);
    }

    // Timber floor deck & plush cushioned mat inside
    const floorDeck = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.045, 0.62), matWoodWarm);
    floorDeck.position.set(0, 0.08, 0);
    floorDeck.castShadow = !isSoftwareGl;
    floorDeck.receiveShadow = true;
    const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.05, 0.5), matCatPad);
    cushion.position.set(0, 0.125, -0.01);
    g.add(floorDeck, cushion);

    // Side & back timber walls (slatted cabin style)
    const wallH = 0.42;
    const backW = new THREE.Mesh(new THREE.BoxGeometry(0.7, wallH, 0.045), matWoodHoney);
    backW.position.set(0, 0.1 + wallH / 2, -0.28);
    backW.castShadow = !isSoftwareGl;
    const leftW = new THREE.Mesh(new THREE.BoxGeometry(0.045, wallH, 0.58), matWoodHoney);
    leftW.position.set(-0.33, 0.1 + wallH / 2, 0);
    leftW.castShadow = !isSoftwareGl;
    const rightW = leftW.clone();
    rightW.position.x = 0.33;
    g.add(backW, leftW, rightW);

    // Front facade with generous cat doorway cutout (left pillar, right pillar, top gable beam)
    const frontL = new THREE.Mesh(new THREE.BoxGeometry(0.18, wallH, 0.045), matWoodHoney);
    frontL.position.set(-0.26, 0.1 + wallH / 2, 0.28);
    const frontR = frontL.clone();
    frontR.position.x = 0.26;
    const frontTop = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.045), matWoodHoney);
    frontTop.position.set(0, 0.46, 0.28);
    // Decorative sage trim around doorway + cat-ear wooden nameplate
    const doorTrimL = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.32, 0.06), matSage);
    doorTrimL.position.set(-0.175, 0.26, 0.285);
    const doorTrimR = doorTrimL.clone();
    doorTrimR.position.x = 0.175;
    const namePlate = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.075, 0.025), matSage);
    namePlate.position.set(0, 0.47, 0.312);
    g.add(frontL, frontR, frontTop, doorTrimL, doorTrimR, namePlate);

    // Overhanging pitched shingled gable roof
    const roofL = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.045, 0.78), matCoralRoof);
    roofL.position.set(-0.2, 0.61, 0.02);
    roofL.rotation.z = 0.44;
    roofL.castShadow = !isSoftwareGl;
    const roofR = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.045, 0.78), matCoralRoof);
    roofR.position.set(0.2, 0.61, 0.02);
    roofR.rotation.z = -0.44;
    roofR.castShadow = !isSoftwareGl;
    const ridgeCap = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.8), matWoodDark);
    ridgeCap.position.set(0, 0.72, 0.02);
    g.add(roofL, roofR, ridgeCap);

    // Side sisal scratching post + top lookout perch
    const postBase = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.035, 0.24), matWoodDark);
    postBase.position.set(0.47, 0.018, 0.02);
    const scratchPost = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.46, 10), matSisal);
    scratchPost.position.set(0.47, 0.26, 0.02);
    const perch = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 0.28), matWoodWarm);
    perch.position.set(0.47, 0.5, 0.02);
    const perchPad = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.025, 0.24), matCatPad);
    perchPad.position.set(0.47, 0.53, 0.02);
    g.add(postBase, scratchPost, perch, perchPad);

    targetParent.add(g);

    // Generous tap hitbox
    const hit = new THREE.Mesh(
      new THREE.BoxGeometry(1.18, 0.86, 0.84),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hit.position.set(x, y + 0.43, z);
    hit.rotation.y = ry;
    tagInteractable(hit, id, 'cat_house', title);
    targetParent.add(hit);
    interactableMeshes.push(hit);
  };

  // =========================================================================
  // 4. RICH ABUNDANT INTERIOR FURNITURE (All resting flush at FLOOR_Y = 0.10!)
  // =========================================================================
  const addLamp = (x: number, z: number, height = 0.88, yStart = FLOOR_Y) => {
    const g = new THREE.Group();
    g.position.set(x, yStart, z);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.03, 10), matWoodDark);
    base.position.y = 0.015;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.035, height, 8), matWoodDark);
    pole.position.y = height / 2;
    const shadeMat = new THREE.MeshStandardMaterial({
      color: 0xfff0cc,
      emissive: 0xffc978,
      emissiveIntensity: 0.4,
      roughness: 0.6,
    });
    lampMaterials.push(shadeMat);
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.17, 0.22, 10), shadeMat);
    shade.position.y = height + 0.06;
    g.add(base, pole, shade);
    root.add(g);
  };

  const addWallArt = (
    targetGroup: THREE.Group,
    x: number,
    y: number,
    z: number,
    ry: number,
    w: number,
    h: number,
    canvasHex: number,
  ) => {
    const frame = new THREE.Group();
    frame.position.set(x, y - FLOOR_Y, z);
    frame.rotation.y = ry;
    frame.userData.hideOnCutaway = true;
    const border = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.035), matWoodDark);
    const art = new THREE.Mesh(
      new THREE.BoxGeometry(w - 0.08, h - 0.08, 0.042),
      new THREE.MeshStandardMaterial({ color: canvasHex, roughness: 0.72 }),
    );
    frame.add(border, art);
    targetGroup.add(frame);
  };

  // --- RUANG TAMU (Living Room + Family Dining While Watching TV) ---
  const livingRug = new THREE.Mesh(
    new THREE.PlaneGeometry(3.15, 2.38),
    new THREE.MeshStandardMaterial({ color: 0xffffff, map: textures.wovenRug, roughness: 0.94 }),
  );
  livingRug.rotation.x = -Math.PI / 2;
  livingRug.position.set(-0.65, FLOOR_Y + 0.005, -1.65);
  livingRug.receiveShadow = true;
  root.add(livingRug);

  // Architectural Sofa with wooden legs & crisp beveled rectangular cushions (NO spheres!)
  const sofa = new THREE.Group();
  sofa.position.set(-2.35, FLOOR_Y, -1.7);
  for (const [lx, lz] of [[-0.32, -0.78], [0.32, -0.78], [-0.32, 0.78], [0.32, 0.78]]) {
    const sLeg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 0.06), matWoodDark);
    sLeg.position.set(lx, 0.05, lz);
    sofa.add(sLeg);
  }
  const sofaDeck = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.16, 1.72), matSofa);
  sofaDeck.position.y = 0.18;
  // 3 distinct crisp seat cushions
  for (const cz of [-0.52, 0, 0.52]) {
    const seatCush = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.14, 0.5), matSofa);
    seatCush.position.set(0.03, 0.33, cz);
    sofa.add(seatCush);
  }
  const sofaBack = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.54, 1.72), matSofa);
  sofaBack.position.set(-0.28, 0.52, 0);
  const armL = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.42, 0.15), matSofa);
  armL.position.set(0, 0.34, -0.82);
  const armR = armL.clone();
  armR.position.z = 0.82;
  // Crisp rectangular angled throw cushions (NOT round spheres!)
  const pillow1 = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.28, 0.3), matPillowCoral);
  pillow1.position.set(-0.11, 0.53, -0.56);
  pillow1.rotation.set(0.08, 0.16, -0.24);
  const pillow2 = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.28, 0.3), matSage);
  pillow2.position.set(-0.11, 0.53, 0.56);
  pillow2.rotation.set(-0.08, -0.16, -0.24);
  sofa.add(sofaDeck, sofaBack, armL, armR, pillow1, pillow2);
  root.add(sofa);

  // Tall Wooden Bookcase at front-left of Living Room (filled with crisp books facing into the room)
  const bookcase = new THREE.Group();
  bookcase.position.set(-2.65, FLOOR_Y, -0.45);
  bookcase.rotation.y = Math.PI / 2;
  const bcFrame = new THREE.Mesh(new THREE.BoxGeometry(0.56, 1.52, 0.34), matWoodWarm);
  bcFrame.position.y = 0.76;
  bcFrame.castShadow = !isSoftwareGl;
  bookcase.add(bcFrame);
  const bookPalette = [0xc95a47, 0x4e756e, 0xd89b44, 0x5c7ca8, 0x9b5a7c, 0x7a9a58];
  for (let row = 0; row < 4; row++) {
    const sy = 0.22 + row * 0.34;
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.03, 0.32), matWoodDark);
    shelf.position.set(0, sy, 0.01);
    bookcase.add(shelf);
    for (let b = 0; b < 5; b++) {
      const bh = 0.18 + ((row + b) % 3) * 0.03;
      const book = new THREE.Mesh(
        new THREE.BoxGeometry(0.065, bh, 0.22),
        new THREE.MeshStandardMaterial({ color: bookPalette[(row * 5 + b) % bookPalette.length], roughness: 0.75 }),
      );
      book.position.set(-0.18 + b * 0.09, sy + 0.015 + bh / 2, 0.03);
      bookcase.add(book);
    }
  }
  root.add(bookcase);

  // Potted Indoor Parlor Palm beside sofa (non-blobby leafy fronds!)
  const palmPot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.14, 0.28, 8),
    new THREE.MeshStandardMaterial({ color: 0xe2d5c4, roughness: 0.65 }),
  );
  palmPot.position.set(-2.55, FLOOR_Y + 0.14, -2.76);
  const palmLeaves = buildLeafyPlantMesh(matFoliage, 10, 0.26, 0.56);
  palmLeaves.position.set(-2.55, FLOOR_Y + 0.26, -2.76);
  root.add(palmPot, palmLeaves);

  // Cozy Family Dining Table in Living Room facing the TV (realistic non-blobby tableware!)
  const diningTable = new THREE.Group();
  diningTable.position.set(-0.35, FLOOR_Y, -1.65);
  const dtTop = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.055, 1.24), matWoodWarm);
  dtTop.position.y = 0.48;
  dtTop.castShadow = !isSoftwareGl;
  const runner = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.01, 1.18),
    new THREE.MeshStandardMaterial({ color: 0xf4e3cf, roughness: 0.9 }),
  );
  runner.position.y = 0.512;
  diningTable.add(dtTop, runner);

  for (const [lx, lz] of [[-0.31, -0.52], [0.31, -0.52], [-0.31, 0.52], [0.31, 0.52]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.48, 0.055), matWoodDark);
    leg.position.set(lx, 0.24, lz);
    diningTable.add(leg);
  }

  const matRice = new THREE.MeshStandardMaterial({ color: 0xfff8e6, roughness: 0.8 });
  const matDishOrange = new THREE.MeshStandardMaterial({ color: 0xd97530, roughness: 0.65 });
  const matVeggie = new THREE.MeshStandardMaterial({ color: 0x5d9c49, roughness: 0.72 });
  const matCup = new THREE.MeshStandardMaterial({ color: 0x8fb8ca, roughness: 0.35 });
  const matTeapot = new THREE.MeshStandardMaterial({ color: 0xe38b6b, roughness: 0.35 });
  const matPlacemat = new THREE.MeshStandardMaterial({ color: 0xd9c2a3, roughness: 0.9 });

  for (const pz of [-0.42, 0.0, 0.42]) {
    const pm = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.008, 0.34), matPlacemat);
    pm.position.set(-0.18, 0.512, pz);
    const pDish = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.085, 0.022, 10), matPorcelain);
    pDish.position.set(-0.18, 0.525, pz);
    const pRice = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.062, 0.038, 8), matRice);
    pRice.position.set(-0.19, 0.548, pz);
    const pSide = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.022, 0.042), matDishOrange);
    pSide.position.set(-0.13, 0.545, pz + 0.04);
    const pCup = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.025, 0.08, 10), matCup);
    pCup.position.set(-0.04, 0.555, pz - 0.1);
    diningTable.add(pm, pDish, pRice, pSide, pCup);
  }
  const mainPlatter = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.026, 0.32), matPorcelain);
  mainPlatter.position.set(0.17, 0.525, -0.12);
  const mainDish = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.042, 0.2), matDishOrange);
  mainDish.position.set(0.17, 0.555, -0.12);
  const vegBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.078, 0.055, 10), matPorcelain);
  vegBowl.position.set(0.17, 0.54, 0.24);
  const vegFill = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.022, 8), matVeggie);
  vegFill.position.set(0.17, 0.568, 0.24);
  // Realistic cylindrical teapot with lid & spout
  const teapotBody = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.068, 0.11, 10), matTeapot);
  teapotBody.position.set(0.17, 0.565, -0.44);
  const teapotLid = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.024, 10), matTeapot);
  teapotLid.position.set(0.17, 0.625, -0.44);
  const teapotSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.018, 0.07, 6), matTeapot);
  teapotSpout.position.set(0.11, 0.575, -0.44);
  teapotSpout.rotation.z = 0.72;
  diningTable.add(mainPlatter, mainDish, vegBowl, vegFill, teapotBody, teapotLid, teapotSpout);
  root.add(diningTable);

  // 3 Square Tufted Floor Dining Cushions (non-blobby!)
  const cushionColors = [0x6f94b0, 0xf2a0b4, 0x8fb596];
  [-2.18, -1.65, -1.12].forEach((cz, idx) => {
    const cush = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.09, 0.46),
      new THREE.MeshStandardMaterial({ color: cushionColors[idx], roughness: 0.88 }),
    );
    cush.position.set(-1.2, FLOOR_Y + 0.045, cz);
    root.add(cush);
  });

  const diningHitbox = new THREE.Mesh(
    new THREE.BoxGeometry(1.05, 0.95, 1.45),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  diningHitbox.position.set(-0.35, FLOOR_Y + 0.46, -1.65);
  tagInteractable(diningHitbox, 'meja_makan_ruang_tamu', 'dining_tv', 'Meja Makan & TV Ruang Tamu');
  root.add(diningHitbox);
  interactableMeshes.push(diningHitbox);

  // TV Media Credenza + Soundbar + Flat-Screen TV
  const tvGroup = new THREE.Group();
  tvGroup.position.set(2.55, FLOOR_Y, -1.72);
  const tvCab = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.5, 1.75), matWoodWarm);
  tvCab.position.y = 0.25;
  const tvDrawerLine = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.03, 1.65), matWoodDark);
  tvDrawerLine.position.y = 0.25;
  const soundbar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 0.85), matDarkSteel);
  soundbar.position.set(-0.14, 0.53, 0);
  const tvStand = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.36), matDarkSteel);
  tvStand.position.set(0.02, 0.55, 0);
  const tvFrame = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.7, 1.22), matDarkSteel);
  tvFrame.position.set(-0.02, 0.95, 0);
  const tvScreenMaterial = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.tvTexture,
    emissive: 0xffffff,
    emissiveMap: textures.tvTexture,
    emissiveIntensity: 0.65,
    roughness: 0.15,
  });
  const tvScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.14, 0.62), tvScreenMaterial);
  tvScreen.rotation.y = -Math.PI / 2;
  tvScreen.position.set(-0.055, 0.95, 0);
  tvGroup.add(tvCab, tvDrawerLine, soundbar, tvStand, tvFrame, tvScreen);
  root.add(tvGroup);

  // Indoor wall-mounted split AC unit in living room (hides cleanly on right wall cutaway)
  const indoorAc = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.26, 0.86),
    new THREE.MeshStandardMaterial({ color: 0xf4f5f7, roughness: 0.35 }),
  );
  indoorAc.position.set(2.81, 2.38 - FLOOR_Y, -1.72);
  indoorAc.userData.hideOnCutaway = true;
  wallGroups.right.add(indoorAc);

  // Framed family wall art on left living room wall
  addWallArt(wallGroups.left, -2.91, 1.75, -1.7, Math.PI / 2, 0.72, 0.52, 0x89b3c4);
  addWallArt(wallGroups.left, -2.91, 1.75, -0.92, Math.PI / 2, 0.48, 0.42, 0xe8b594);

  const tvHitbox = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 1.45, 1.85),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  tvHitbox.position.set(2.45, FLOOR_Y + 0.72, -1.72);
  tagInteractable(tvHitbox, 'tv_ruang_tamu', 'tv', 'TV Ruang Tamu');
  root.add(tvHitbox);
  interactableMeshes.push(tvHitbox);

  const sofaHitbox = new THREE.Mesh(
    new THREE.BoxGeometry(1.0, 0.9, 1.75),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  sofaHitbox.position.set(-2.3, FLOOR_Y + 0.48, -1.7);
  tagInteractable(sofaHitbox, 'tv_ruang_tamu', 'tv', 'Sofa & TV Ruang Tamu');
  root.add(sofaHitbox);
  interactableMeshes.push(sofaHitbox);

  addLamp(-2.52, -0.82, 0.82);

  // INDOOR RUMAH KUCING (Front-right corner of Living Room)
  buildCatHouse(2.35, FLOOR_Y, -0.52, -Math.PI / 2, 'rumah_kucing_dalam', 'Rumah Kucing Dalam', root);

  // --- OPEN-CONCEPT DAPUR (Abundant Modern Furniture, NO kitchen walls or door!) ---
  const kitchenCounter = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.82, 0.58), matSage);
  kitchenCounter.position.set(-1.84, FLOOR_Y + 0.41, -5.26);
  const counterTop = new THREE.Mesh(
    new THREE.BoxGeometry(2.18, 0.06, 0.62),
    new THREE.MeshStandardMaterial({ color: 0xf4ece0, roughness: 0.35 }),
  );
  counterTop.position.set(-1.84, FLOOR_Y + 0.85, -5.26);
  // Cabinet door trim handles
  for (const cx of [-2.48, -1.84, -1.2]) {
    const cHandle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.025, 0.03), matBrass);
    cHandle.position.set(cx, FLOOR_Y + 0.68, -4.96);
    root.add(cHandle);
  }
  const sink = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.06, 0.36), matChrome);
  sink.position.set(-2.42, FLOOR_Y + 0.86, -5.26);
  const faucet = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.24, 8), matChrome);
  faucet.position.set(-2.42, FLOOR_Y + 1.0, -5.42);
  // 2-burner stove + stainless pot + skillet
  const stovePlate = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.04, 0.44), matDarkSteel);
  stovePlate.position.set(-1.32, FLOOR_Y + 0.89, -5.24);
  const potCook = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.11, 0.13, 12), matChrome);
  potCook.position.set(-1.46, FLOOR_Y + 0.97, -5.24);
  const skillet = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.1, 0.04, 12), matDarkSteel);
  skillet.position.set(-1.14, FLOOR_Y + 0.93, -5.24);
  // Rice cooker & Microwave on counter
  const riceCooker = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.18, 12), matPorcelain);
  riceCooker.position.set(-1.95, FLOOR_Y + 0.97, -5.36);
  const cuttingBoard = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.02, 0.22), matWoodHoney);
  cuttingBoard.position.set(-1.95, FLOOR_Y + 0.89, -5.12);

  // Cooked meal visual (non-blobby!)
  const cookedFoodGroup = new THREE.Group();
  cookedFoodGroup.position.set(-1.82, FLOOR_Y + 0.9, -5.12);
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.11, 0.025, 10), matPorcelain);
  const foodRice = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.08, 0.045, 8), matRice);
  foodRice.position.y = 0.032;
  const foodSide = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.03, 0.06), matDishOrange);
  foodSide.position.set(0.06, 0.03, 0.03);
  cookedFoodGroup.add(plate, foodRice, foodSide);
  cookedFoodGroup.visible = false;

  // Double-door modern refrigerator with silver handles
  const fridge = new THREE.Group();
  fridge.position.set(-2.55, FLOOR_Y, -4.48);
  const fridgeBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.62, 1.66, 0.64),
    new THREE.MeshStandardMaterial({ color: 0xd9d6cf, roughness: 0.3, metalness: 0.28 }),
  );
  fridgeBody.position.y = 0.83;
  fridgeBody.castShadow = !isSoftwareGl;
  const fSeam = new THREE.Mesh(new THREE.BoxGeometry(0.63, 0.02, 0.65), matDarkSteel);
  fSeam.position.y = 1.08;
  const fHandleTop = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.34, 0.03), matChrome);
  fHandleTop.position.set(0.32, 1.32, 0.22);
  const fHandleBot = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.42, 0.03), matChrome);
  fHandleBot.position.set(0.32, 0.78, 0.22);
  fridge.add(fridgeBody, fSeam, fHandleTop, fHandleBot);

  // Upper hanging wall cabinets & range hood (attached to interior wall group so they hide on cutaway!)
  const upperCab = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.56, 0.34), matSage);
  upperCab.position.set(-2.25, 1.98 - FLOOR_Y, -5.4);
  upperCab.userData.hideOnCutaway = true;
  const rangeHood = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.16, 0.42), matChrome);
  rangeHood.position.set(-1.32, 1.72 - FLOOR_Y, -5.34);
  rangeHood.userData.hideOnCutaway = true;
  const hoodChimney = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.65, 0.22), matChrome);
  hoodChimney.position.set(-1.32, 2.1 - FLOOR_Y, -5.44);
  hoodChimney.userData.hideOnCutaway = true;
  wallGroups.interior.add(upperCab, rangeHood, hoodChimney);

  // Modern Kitchen Island / Breakfast Bar opening seamlessly to Living Room + 2 Bar Stools!
  const island = new THREE.Group();
  island.position.set(-1.72, FLOOR_Y, -3.38);
  const islandBase = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.82, 0.44), matSageDark);
  islandBase.position.y = 0.41;
  islandBase.castShadow = !isSoftwareGl;
  const islandTop = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.06, 0.54), matWoodHoney);
  islandTop.position.y = 0.85;
  // Fruit tray + spice jars on island
  const fruitTray = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.22), matPorcelain);
  fruitTray.position.set(-0.28, 0.9, 0);
  const spice1 = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.1, 8), matCoralRoof);
  spice1.position.set(0.28, 0.93, -0.06);
  const spice2 = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.1, 8), matSlideYellow);
  spice2.position.set(0.38, 0.93, 0.04);
  island.add(islandBase, islandTop, fruitTray, spice1, spice2);
  // 2 sleek wooden bar stools tucked on the living-room side
  for (const sx of [-0.3, 0.3]) {
    const stoolSeat = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.05, 0.3), matWoodWarm);
    stoolSeat.position.set(sx, 0.58, 0.36);
    island.add(stoolSeat);
    for (const [lx, lz] of [[-0.12, 0.25], [0.12, 0.25], [-0.12, 0.47], [0.12, 0.47]]) {
      const sLeg = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.58, 0.035), matDarkSteel);
      sLeg.position.set(sx + lx, 0.29, lz);
      island.add(sLeg);
    }
  }
  root.add(kitchenCounter, counterTop, sink, faucet, stovePlate, potCook, skillet, riceCooker, cuttingBoard, cookedFoodGroup, fridge, island);

  const stoveHitbox = new THREE.Mesh(
    new THREE.BoxGeometry(1.85, 1.2, 0.95),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  stoveHitbox.position.set(-1.75, FLOOR_Y + 0.65, -5.15);
  tagInteractable(stoveHitbox, 'kompor_dapur', 'stove', 'Kompor & Meja Dapur');
  root.add(stoveHitbox);
  interactableMeshes.push(stoveHitbox);

  // --- KAMAR MANDI (Abundant Realistic Fixtures) ---
  const toiletGroup = new THREE.Group();
  toiletGroup.position.set(0.95, FLOOR_Y, -5.15);
  const tTank = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.2), matPorcelain);
  tTank.position.set(0, 0.56, -0.18);
  const tBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.4, 12), matPorcelain);
  tBowl.position.set(0, 0.2, 0.05);
  const tLid = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.04, 12), matPorcelain);
  tLid.position.set(0, 0.42, 0.05);
  toiletGroup.add(tTank, tBowl, tLid);
  root.add(toiletGroup);

  const toiletHitbox = new THREE.Mesh(
    new THREE.BoxGeometry(0.75, 1.1, 0.8),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  toiletHitbox.position.set(0.95, FLOOR_Y + 0.5, -5.1);
  tagInteractable(toiletHitbox, 'toilet_kamar_mandi', 'toilet', 'Toilet Kamar Mandi');
  root.add(toiletHitbox);
  interactableMeshes.push(toiletHitbox);

  // Shower corner + Frosted Glass Divider Panel + Soap Caddy
  const showerGroup = new THREE.Group();
  showerGroup.position.set(2.45, FLOOR_Y, -5.22);
  const shPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.85, 8), matChrome);
  shPipe.position.set(0.28, 1.05, 0);
  const shArm = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.36, 8), matChrome);
  shArm.rotation.z = Math.PI / 2;
  shArm.position.set(0.12, 1.95, 0);
  const shHead = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.11, 0.08, 12), matChrome);
  shHead.position.set(-0.04, 1.89, 0);
  const shDrain = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.015, 10), matChrome);
  shDrain.position.set(-0.04, 0.01, 0);
  const shGlass = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.88, 0.82), matFrostedGlass);
  shGlass.position.set(-0.56, 0.94, 0.08);
  const shGlassFrame = new THREE.Mesh(new THREE.BoxGeometry(0.045, 1.9, 0.04), matChrome);
  shGlassFrame.position.set(-0.56, 0.95, 0.49);
  showerGroup.add(shPipe, shArm, shHead, shDrain, shGlass, shGlassFrame);
  root.add(showerGroup);

  const showerHitbox = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 2.0, 0.95),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  showerHitbox.position.set(2.35, FLOOR_Y + 0.98, -5.15);
  tagInteractable(showerHitbox, 'shower_kamar_mandi', 'shower', 'Shower Mandi');
  root.add(showerHitbox);
  interactableMeshes.push(showerHitbox);

  // Bathroom vanity + faucet + illuminated mirror + bath mat + towel rack + laundry hamper
  const vanity = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.78, 0.82), matWoodWarm);
  vanity.position.set(2.64, FLOOR_Y + 0.39, -3.9);
  const vSink = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.12, 0.62), matPorcelain);
  vSink.position.set(2.61, FLOOR_Y + 0.81, -3.9);
  const vFaucet = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.16, 8), matChrome);
  vFaucet.position.set(2.78, FLOOR_Y + 0.92, -3.9);
  const mirrorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.68, 0.58), matWoodDark);
  mirrorFrame.position.set(2.87, FLOOR_Y + 1.44, -3.9);
  const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.6, 0.5), matWindowGlass);
  mirror.position.set(2.86, FLOOR_Y + 1.44, -3.9);
  const bathMat = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.015, 0.72),
    new THREE.MeshStandardMaterial({ color: 0xeaf5f9, roughness: 0.95 }),
  );
  bathMat.position.set(1.92, FLOOR_Y + 0.008, -3.92);
  const hamper = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.48, 0.36),
    new THREE.MeshStandardMaterial({ color: 0xc9a882, roughness: 0.9 }),
  );
  hamper.position.set(0.84, FLOOR_Y + 0.24, -4.42);
  // Folded towel rack
  const towelBar = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.56, 8), matChrome);
  towelBar.rotation.z = Math.PI / 2;
  towelBar.position.set(1.55, FLOOR_Y + 1.18, -3.22);
  const towelHang = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 0.44, 0.05),
    new THREE.MeshStandardMaterial({ color: 0xf4b6c2, roughness: 0.92 }),
  );
  towelHang.position.set(1.55, FLOOR_Y + 0.98, -3.23);
  root.add(vanity, vSink, vFaucet, mirrorFrame, mirror, bathMat, hamper, towelBar, towelHang);

  // =========================================================================
  // REALISTIC BED BUILDER (Headboard at back wall Z=-9.84, Mattress top EXACTLY Y=0.54!)
  // =========================================================================
  const buildBed = (
    x: number,
    zCenter: number,
    width: number,
    length: number,
    blanketMat: THREE.Material,
    pillowCount: 1 | 2,
  ) => {
    const g = new THREE.Group();
    g.position.set(x, FLOOR_Y, zCenter);

    // 4 solid corner wooden legs
    for (const [lx, lz] of [
      [-width / 2 + 0.06, -length / 2 + 0.06],
      [width / 2 - 0.06, -length / 2 + 0.06],
      [-width / 2 + 0.06, length / 2 - 0.06],
      [width / 2 - 0.06, length / 2 - 0.06],
    ]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 0.08), matWoodDark);
      leg.position.set(lx, 0.08, lz);
      g.add(leg);
    }

    // Slatted wood platform frame (top at local 0.26 => world 0.36)
    const frame = new THREE.Mesh(new THREE.BoxGeometry(width, 0.16, length), matWoodWarm);
    frame.position.y = 0.18;
    frame.castShadow = !isSoftwareGl;
    frame.receiveShadow = true;

    // Headboard flush against back wall (-Z edge)
    const headboard = new THREE.Mesh(new THREE.BoxGeometry(width + 0.04, 0.86, 0.09), matWoodWarm);
    headboard.position.set(0, 0.52, -length / 2 + 0.045);
    const headTrim = new THREE.Mesh(new THREE.BoxGeometry(width + 0.06, 0.06, 0.11), matWoodDark);
    headTrim.position.set(0, 0.95, -length / 2 + 0.045);
    // Low footboard at +Z edge
    const footboard = new THREE.Mesh(new THREE.BoxGeometry(width + 0.02, 0.34, 0.06), matWoodWarm);
    footboard.position.set(0, 0.26, length / 2 - 0.03);

    // Thick comfortable mattress (local 0.26 .. 0.44 => world TOP = 0.10 + 0.44 = 0.54 = BED_MATTRESS_TOP_Y!)
    const mattress = new THREE.Mesh(new THREE.BoxGeometry(width - 0.08, 0.18, length - 0.14), matPorcelain);
    mattress.position.set(0, 0.35, 0.01);
    mattress.receiveShadow = true;

    // Draped duvet blanket covering foot & middle of mattress (top at local 0.446 => world 0.546)
    const duvetLen = length * 0.68;
    const blanket = new THREE.Mesh(new THREE.BoxGeometry(width - 0.02, 0.06, duvetLen), blanketMat);
    blanket.position.set(0, 0.425, length / 2 - duvetLen / 2 - 0.07);
    const duvetFold = new THREE.Mesh(new THREE.BoxGeometry(width - 0.04, 0.04, 0.16), matSofa);
    duvetFold.position.set(0, 0.448, length / 2 - duvetLen - 0.01);

    // Crisp rectangular pillows at head end (world Z ≈ -9.48)
    const pillowXs = pillowCount === 1 ? [0] : [-width * 0.25, width * 0.25];
    for (const px of pillowXs) {
      const pillow = new THREE.Mesh(
        new THREE.BoxGeometry(pillowCount === 1 ? 0.64 : 0.6, 0.1, 0.36),
        matSofa,
      );
      pillow.position.set(px, 0.48, -length / 2 + 0.34);
      g.add(pillow);
    }

    g.add(frame, headboard, headTrim, footboard, mattress, blanket, duvetFold);
    root.add(g);
  };

  // Wardrobe builder
  const buildWardrobe = (x: number, z: number, id: string, type: InteractableType, title: string) => {
    const g = new THREE.Group();
    g.position.set(x, FLOOR_Y, z);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.82, 0.52), matWoodWarm);
    body.position.y = 0.91;
    body.castShadow = !isSoftwareGl;
    const crown = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.06, 0.56), matWoodDark);
    crown.position.y = 1.84;
    const doorL = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.66, 0.04), matWoodHoney);
    doorL.position.set(-0.18, 0.9, 0.26);
    const doorR = doorL.clone();
    doorR.position.x = 0.18;
    const hL = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.14, 0.04), matBrass);
    hL.position.set(-0.04, 0.92, 0.29);
    const hR = hL.clone();
    hR.position.x = 0.04;
    g.add(body, crown, doorL, doorR, hL, hR);
    root.add(g);

    const hit = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 1.85, 0.78),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hit.position.set(x, FLOOR_Y + 0.92, z);
    tagInteractable(hit, id, type, title);
    root.add(hit);
    interactableMeshes.push(hit);
  };

  // --- KAMAR AIZAH (Back-Left: X -3..0, Z -10..-5.65) ---
  buildBed(-2.18, -8.86, 1.18, 1.92, matPinkBlanket, 1);

  // Soft pastel bedroom rug
  const aizahRug = new THREE.Mesh(
    new THREE.PlaneGeometry(1.45, 1.85),
    new THREE.MeshStandardMaterial({ color: 0xf7d2dc, roughness: 0.94 }),
  );
  aizahRug.rotation.x = -Math.PI / 2;
  aizahRug.position.set(-1.12, FLOOR_Y + 0.006, -7.85);
  aizahRug.receiveShadow = true;
  root.add(aizahRug);

  // Bedside nightstand + lamp next to Aizah's bed
  const aStand = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.48, 0.42), matWoodHoney);
  aStand.position.set(-1.3, FLOOR_Y + 0.24, -9.55);
  root.add(aStand);
  addLamp(-1.3, -9.55, 0.26, FLOOR_Y + 0.48);

  const aizahBedHit = new THREE.Mesh(
    new THREE.BoxGeometry(1.36, 0.9, 2.02),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  aizahBedHit.position.set(-2.18, FLOOR_Y + 0.46, -8.86);
  tagInteractable(aizahBedHit, 'kasur_aizah', 'bed_aizah', 'Tempat Tidur Aizah');
  root.add(aizahBedHit);
  interactableMeshes.push(aizahBedHit);

  buildWardrobe(-0.52, -9.52, 'lemari_aizah', 'wardrobe_aizah', 'Lemari Baju Aizah');

  // Kids Study Desk + Wooden Chair + Open Book + Desk Lamp
  const studyGroup = new THREE.Group();
  studyGroup.position.set(-2.55, FLOOR_Y, -6.72);
  const deskTop = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.05, 0.96), matWoodHoney);
  deskTop.position.y = 0.64;
  for (const [lx, lz] of [[-0.24, -0.42], [0.24, -0.42], [-0.24, 0.42], [0.24, 0.42]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.64, 0.05), matWoodWarm);
    leg.position.set(lx, 0.32, lz);
    studyGroup.add(leg);
  }
  const openBook = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.02, 0.32), matPorcelain);
  openBook.position.set(0.02, 0.68, -0.05);
  const studyChair = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.05, 0.38), matPinkBlanket);
  studyChair.position.set(0.42, 0.38, 0);
  const studyChairBack = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.36, 0.38), matPinkBlanket);
  studyChairBack.position.set(0.59, 0.56, 0);
  for (const [lx, lz] of [[0.26, -0.15], [0.56, -0.15], [0.26, 0.15], [0.56, 0.15]]) {
    const cLeg = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.38, 0.04), matWoodDark);
    cLeg.position.set(lx, 0.19, lz);
    studyGroup.add(cLeg);
  }
  studyGroup.add(deskTop, openBook, studyChair, studyChairBack);
  root.add(studyGroup);
  addLamp(-2.6, -7.02, 0.22, FLOOR_Y + 0.66);

  // Wooden Toy Chest in Kamar Aizah
  const toyChest = new THREE.Group();
  toyChest.position.set(-1.68, FLOOR_Y, -5.94);
  const tcBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.74, 0.4, 0.38),
    new THREE.MeshStandardMaterial({ color: 0xf4c2cf, roughness: 0.75 }),
  );
  tcBody.position.y = 0.2;
  const tcLid = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.05, 0.42), matWoodHoney);
  tcLid.position.y = 0.42;
  toyChest.add(tcBody, tcLid);
  root.add(toyChest);

  addWallArt(wallGroups.left, -2.91, 1.72, -8.86, Math.PI / 2, 0.64, 0.48, 0xf2a8bc);

  // --- KAMAR AYAH & IBU (Back-Right: X 0..+3, Z -10..-5.65) ---
  buildBed(1.98, -8.86, 1.58, 1.96, matBlueBlanket, 2);

  // Cozy bedroom rug
  const ortuRug = new THREE.Mesh(
    new THREE.PlaneGeometry(1.7, 1.3),
    new THREE.MeshStandardMaterial({ color: 0xdccab4, roughness: 0.94 }),
  );
  ortuRug.rotation.x = -Math.PI / 2;
  ortuRug.position.set(1.92, FLOOR_Y + 0.006, -7.25);
  ortuRug.receiveShadow = true;
  root.add(ortuRug);

  // Nightstand + warm bedside lamp
  const oStand = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.48, 0.42), matWoodDark);
  oStand.position.set(1.0, FLOOR_Y + 0.24, -9.55);
  root.add(oStand);
  addLamp(1.0, -9.55, 0.26, FLOOR_Y + 0.48);

  const ortuBedHit = new THREE.Mesh(
    new THREE.BoxGeometry(1.7, 0.9, 2.08),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  ortuBedHit.position.set(1.98, FLOOR_Y + 0.46, -8.86);
  tagInteractable(ortuBedHit, 'kasur_ortu', 'bed_ortu', 'Tempat Tidur Ayah & Ibu');
  root.add(ortuBedHit);
  interactableMeshes.push(ortuBedHit);

  buildWardrobe(0.52, -9.52, 'lemari_ortu', 'wardrobe_ortu', 'Lemari Ayah & Ibu');

  // Dressing Vanity Table + Mirror + Upholstered Stool
  const vanityOrtu = new THREE.Group();
  vanityOrtu.position.set(1.98, FLOOR_Y, -6.02);
  const voTop = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.05, 0.44), matWoodWarm);
  voTop.position.y = 0.72;
  const voDrawer = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.14, 0.4), matWoodHoney);
  voDrawer.position.y = 0.62;
  for (const [lx, lz] of [[-0.44, -0.18], [0.44, -0.18], [-0.44, 0.18], [0.44, 0.18]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.72, 0.05), matWoodDark);
    leg.position.set(lx, 0.36, lz);
    vanityOrtu.add(leg);
  }
  const voMirrorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.56, 0.04), matWoodDark);
  voMirrorFrame.position.set(0, 1.06, 0.18);
  const voMirrorGlass = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.48, 0.05), matWindowGlass);
  voMirrorGlass.position.set(0, 1.06, 0.175);
  const voStool = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.42, 0.34), matSofa);
  voStool.position.set(0, 0.21, -0.44);
  vanityOrtu.add(voTop, voDrawer, voMirrorFrame, voMirrorGlass, voStool);
  root.add(vanityOrtu);

  // Chest of drawers along right wall of Parents' bedroom
  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.84, 0.78), matWoodWarm);
  chest.position.set(2.7, FLOOR_Y + 0.42, -7.02);
  root.add(chest);

  // Prayer mat (Sajadah)
  const sajadah = new THREE.Mesh(
    new THREE.BoxGeometry(0.66, 0.014, 1.12),
    new THREE.MeshStandardMaterial({ color: 0x3f7b6e, roughness: 0.92 }),
  );
  sajadah.position.set(0.68, FLOOR_Y + 0.007, -7.85);
  const sajadahBorder = new THREE.Mesh(
    new THREE.BoxGeometry(0.52, 0.016, 0.96),
    new THREE.MeshStandardMaterial({ color: 0xd9b36c, roughness: 0.85 }),
  );
  sajadahBorder.position.set(0.68, FLOOR_Y + 0.008, -7.85);
  root.add(sajadah, sajadahBorder);

  // =========================================================================
  // 5. TERRACOTTA HIP ROOF (6m x 10m proportion)
  // =========================================================================
  const roofGroup = new THREE.Group();
  const roofWidth = 6.7;
  const roofLen = 10.6;
  const roofPeakH = 1.95;
  const hw = roofWidth / 2;
  const hl = roofLen / 2;
  const ridgeHalfL = hl - hw * 0.72;
  const verts = new Float32Array([
    -hw, 0, -hl, -hw, 0, hl, 0, roofPeakH, ridgeHalfL,
    -hw, 0, -hl, 0, roofPeakH, ridgeHalfL, 0, roofPeakH, -ridgeHalfL,
    hw, 0, hl, hw, 0, -hl, 0, roofPeakH, -ridgeHalfL,
    hw, 0, hl, 0, roofPeakH, -ridgeHalfL, 0, roofPeakH, ridgeHalfL,
    -hw, 0, hl, hw, 0, hl, 0, roofPeakH, ridgeHalfL,
    hw, 0, -hl, -hw, 0, -hl, 0, roofPeakH, -ridgeHalfL,
  ]);
  const uvs = new Float32Array([
    0, 0, 2, 0, 1.7, 1, 0, 0, 1.7, 1, 0.3, 1,
    0, 0, 2, 0, 1.7, 1, 0, 0, 1.7, 1, 0.3, 1,
    0, 0, 1.2, 0, 0.6, 1,
    0, 0, 1.2, 0, 0.6, 1,
  ]);
  const roofGeo = new THREE.BufferGeometry();
  roofGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  roofGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  roofGeo.computeVertexNormals();
  const roofMesh = new THREE.Mesh(roofGeo, matRoof);
  roofMesh.position.set(0, 2.88, -5.0);
  roofMesh.castShadow = !isSoftwareGl;
  roofMesh.receiveShadow = true;
  roofGroup.add(roofMesh);

  const porchRoof = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.16, 1.45), matRoof);
  porchRoof.position.set(0, 2.76, 0.68);
  porchRoof.rotation.x = 0.16;
  roofGroup.add(porchRoof);
  root.add(roofGroup);

  // =========================================================================
  // 6. FRONT & SIDE YARD: GARDEN WALL, PLAYGROUND, OUTDOOR RUMAH KUCING, TREES
  // =========================================================================
  const addFenceWall = (x1: number, z1: number, x2: number, z2: number) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const m = new THREE.Mesh(new THREE.BoxGeometry(len, 1.05, 0.22), matCreamWall);
    m.position.set((x1 + x2) / 2, 0.525, (z1 + z2) / 2);
    m.rotation.y = -Math.atan2(dz, dx);
    m.castShadow = !isSoftwareGl;
    m.receiveShadow = true;
    exteriorGroup.add(m);

    const coping = new THREE.Mesh(new THREE.BoxGeometry(len + 0.04, 0.07, 0.28), matWallTopCap);
    coping.position.set((x1 + x2) / 2, 1.08, (z1 + z2) / 2);
    coping.rotation.y = -Math.atan2(dz, dx);
    exteriorGroup.add(coping);
  };
  addFenceWall(-5.4, 8.2, -0.78, 8.2);
  addFenceWall(0.78, 8.2, 6.6, 8.2);
  addFenceWall(-5.4, -10.2, -5.4, 8.2);
  addFenceWall(6.6, -10.2, 6.6, 8.2);
  addFenceWall(-5.4, -10.2, 6.6, -10.2);

  for (const gx of [-0.9, 0.9]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.32, 0.38), matCreamWall);
    post.position.set(gx, 0.66, 8.2);
    post.castShadow = !isSoftwareGl;
    post.receiveShadow = true;
    const postCap = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.46), matPlinthDark);
    postCap.position.set(gx, 1.35, 8.2);
    const gateLampMat = new THREE.MeshStandardMaterial({
      color: 0xfff0cc,
      emissive: 0xffc76e,
      emissiveIntensity: 0.4,
      roughness: 0.28,
    });
    lampMaterials.push(gateLampMat);
    const gateLamp = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.18), gateLampMat);
    gateLamp.position.set(gx, 1.49, 8.2);
    const gateLampRoof = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.09, 4), matDarkSteel);
    gateLampRoof.position.set(gx, 1.64, 8.2);
    gateLampRoof.rotation.y = Math.PI / 4;
    exteriorGroup.add(post, postCap, gateLamp, gateLampRoof);
  }

  // OUTDOOR RUMAH KUCING (Right side beside front porch, clear of playground ramp!)
  buildCatHouse(1.85, 0.0, 1.85, 0, 'rumah_kucing_luar', 'Rumah Kucing Halaman', exteriorGroup);

  // Cat food & water bowls right next to Outdoor Rumah Kucing
  const bowl1 = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.055, 10), matCoralRoof);
  bowl1.position.set(1.12, 0.028, 1.88);
  const bowl2 = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.055, 10), matSage);
  bowl2.position.set(1.34, 0.028, 1.88);
  exteriorGroup.add(bowl1, bowl2);

  // --- PLAYGROUND ---
  const pgMat = new THREE.Mesh(
    new THREE.CircleGeometry(2.15, 28),
    new THREE.MeshStandardMaterial({ color: 0xffffff, map: textures.playgroundMat, roughness: 0.82 }),
  );
  pgMat.rotation.x = -Math.PI / 2;
  pgMat.position.set(4.15, 0.025, 3.35);
  pgMat.receiveShadow = true;
  exteriorGroup.add(pgMat);
  walkableMeshes.push(pgMat);

  const tower = new THREE.Group();
  tower.position.set(3.55, 0, 3.15);
  for (const [px, pz] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, 2.15, 0.11), matWoodWarm);
    post.position.set(px, 1.075, pz);
    post.castShadow = !isSoftwareGl;
    tower.add(post);
  }
  const deck = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.1, 1.16), matWoodWarm);
  deck.position.y = 1.15;
  tower.add(deck);
  const tRoofL = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.09, 1.38), matCoralRoof);
  tRoofL.position.set(-0.34, 2.34, 0);
  tRoofL.rotation.z = 0.52;
  const tRoofR = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.09, 1.38), matCoralRoof);
  tRoofR.position.set(0.34, 2.34, 0);
  tRoofR.rotation.z = -0.52;
  tower.add(tRoofL, tRoofR);
  const climbRamp = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.1, 0.72), matWoodWarm);
  climbRamp.position.set(-0.88, 0.58, 0.1);
  climbRamp.rotation.z = 0.85;
  tower.add(climbRamp);
  const slideChute = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.08, 1.65), matSlideYellow);
  slideChute.position.set(-0.15, 0.62, 1.08);
  slideChute.rotation.x = 0.68;
  const slideRailL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.16, 1.68), matSlideYellow);
  slideRailL.position.set(-0.43, 0.68, 1.08);
  slideRailL.rotation.x = 0.68;
  const slideRailR = slideRailL.clone();
  slideRailR.position.x = 0.13;
  tower.add(slideChute, slideRailL, slideRailR);
  exteriorGroup.add(tower);

  const slideHitbox = new THREE.Mesh(
    new THREE.BoxGeometry(1.25, 1.75, 1.85),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  slideHitbox.position.set(3.42, 0.88, 3.68);
  tagInteractable(slideHitbox, 'perosotan_halaman', 'slide', 'Perosotan Taman Bermain');
  exteriorGroup.add(slideHitbox);
  interactableMeshes.push(slideHitbox);

  const swingGroup = new THREE.Group();
  swingGroup.position.set(4.95, 0, 3.15);
  const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.65, 10), matSage);
  topBar.rotation.z = Math.PI / 2;
  topBar.position.set(-0.1, 2.02, 0);
  const legF = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 2.15, 8), matSage);
  legF.position.set(0.68, 1.0, 0.45);
  legF.rotation.x = -0.22;
  const legB = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 2.15, 8), matSage);
  legB.position.set(0.68, 1.0, -0.45);
  legB.rotation.x = 0.22;
  swingGroup.add(topBar, legF, legB);

  const swingPivot = new THREE.Group();
  swingPivot.position.set(0.05, 2.02, 0);
  const ropeL = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.42, 6), matWoodDark);
  ropeL.position.set(-0.22, -0.71, 0);
  const ropeR = ropeL.clone();
  ropeR.position.x = 0.22;
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.06, 0.28), matSlideYellow);
  seat.position.set(0, -1.42, 0);
  swingPivot.add(ropeL, ropeR, seat);
  swingGroup.add(swingPivot);
  exteriorGroup.add(swingGroup);

  const swingHitbox = new THREE.Mesh(
    new THREE.BoxGeometry(1.55, 2.25, 1.55),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  swingHitbox.position.set(5.12, 1.12, 3.15);
  tagInteractable(swingHitbox, 'ayunan_halaman', 'swing', 'Ayunan Taman Bermain');
  exteriorGroup.add(swingHitbox);
  interactableMeshes.push(swingHitbox);

  // --- REALISTIC NON-BLOBBY ARCHITECTURAL TREES (Layered faceted botanical canopy plates!) ---
  const buildTree = (x: number, z: number, scale = 1.0, withStoneBorder = false) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.scale.setScalar(scale);

    const rootFlare = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.36, 0.48, 7), matTreeBark);
    rootFlare.position.y = 0.24;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.23, 2.3, 7), matTreeBark);
    trunk.position.y = 1.25;
    trunk.castShadow = !isSoftwareGl;
    trunk.receiveShadow = true;
    g.add(rootFlare, trunk);

    // 4 diverging angular wooden branches
    const branchSpecs: Array<[number, number, number, number, number]> = [
      [0.36, 2.15, 0.16, 0.56, -0.62],
      [-0.38, 2.08, 0.24, -0.5, 0.58],
      [0.14, 2.24, -0.36, -0.58, -0.25],
      [-0.2, 2.38, -0.18, 0.45, 0.35],
    ];
    for (const [bx, by, bz, rx, rz] of branchSpecs) {
      const br = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.095, 1.2, 6), matTreeBark);
      br.position.set(bx, by, bz);
      br.rotation.set(rx, 0, rz);
      br.castShadow = !isSoftwareGl;
      g.add(br);
    }

    // Layered planar-angled polygonal botanical boughs (crisp natural leaf tiers, ZERO cotton balls!)
    const tierSpecs: Array<[number, number, number, number, number, number, THREE.Material]> = [
      [0.0, 2.48, 0.0, 1.48, 0.58, 0.1, matFoliageDeep],
      [-0.78, 2.38, 0.48, 0.96, 0.46, 0.9, matFoliage],
      [0.84, 2.42, -0.34, 0.98, 0.48, 1.7, matFoliage],
      [0.42, 2.66, 0.72, 0.88, 0.44, 2.3, matFoliage],
      [-0.5, 2.74, -0.68, 0.92, 0.46, 0.6, matFoliageDeep],
      [0.12, 3.06, 0.14, 1.12, 0.54, 1.2, matFoliageBright],
      [-0.36, 3.16, -0.22, 0.84, 0.44, 2.1, matFoliageBright],
      [0.48, 3.08, -0.18, 0.78, 0.42, 0.4, matFoliageBright],
      [0.0, 3.55, 0.0, 0.74, 0.56, 1.6, matFoliageBright],
    ];
    for (const [cx, cy, cz, cr, ch, rotY, mat] of tierSpecs) {
      const bough = new THREE.Mesh(new THREE.ConeGeometry(cr, ch, 6), mat);
      bough.position.set(cx, cy, cz);
      bough.rotation.set(0.08 * Math.sin(rotY), rotY, 0.08 * Math.cos(rotY));
      bough.castShadow = !isSoftwareGl;
      bough.receiveShadow = true;
      g.add(bough);
    }

    if (withStoneBorder) {
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const stone = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.14), matTrimGrey);
        stone.position.set(Math.cos(a) * 0.72, 0.05, Math.sin(a) * 0.72);
        stone.rotation.y = -a + Math.PI / 2;
        g.add(stone);
      }
    }
    exteriorGroup.add(g);
  };

  buildTree(4.95, -2.1, 1.08, true);

  const outerTrees: Array<[number, number, number]> = [
    [-9.2, -5.8, 1.25], [-10.2, 2.4, 1.32], [-8.5, -13.5, 1.2], [10.4, -7.8, 1.35],
    [11.2, 1.8, 1.18], [9.8, 7.6, 1.25], [-3.2, -15.5, 1.42], [4.8, -15.2, 1.24],
    [-15.5, 8.6, 1.15], [16.5, 8.6, 1.22], [-4.5, 17.5, 1.28], [6.2, 17.8, 1.2],
  ];
  outerTrees.forEach(([tx, tz, ts]) => buildTree(tx, tz, ts, false));

  // Realistic trimmed architectural boxwood hedges & leafy ornamental garden shrubs (NO balls!)
  const hedgeSpecs: Array<[number, number, number, number, number]> = [
    [-4.85, 7.45, 0.95, 0.62, 0.56],
    [5.85, 7.45, 0.95, 0.62, 0.56],
    [-4.95, 4.4, 0.52, 0.54, 1.75],
    [6.02, 0.4, 0.52, 0.54, 1.85],
    [-4.88, -1.6, 0.56, 0.58, 1.4],
    [-3.05, 7.65, 1.1, 0.48, 0.46],
    [2.55, 7.65, 1.2, 0.48, 0.46],
  ];
  for (const [hx, hz, hw2, hh2, hd2] of hedgeSpecs) {
    const hedge = new THREE.Mesh(new THREE.BoxGeometry(hw2, hh2, hd2), matFoliage);
    hedge.position.set(hx, hh2 / 2, hz);
    hedge.castShadow = !isSoftwareGl;
    hedge.receiveShadow = true;
    const trimTop = new THREE.Mesh(new THREE.BoxGeometry(hw2 - 0.06, 0.08, hd2 - 0.06), matFoliageBright);
    trimTop.position.set(hx, hh2 + 0.03, hz);
    exteriorGroup.add(hedge, trimTop);
  }

  // Instanced soft multi-blade grass clumps along yard edges
  const buildGrassClumpGeo = (): THREE.BufferGeometry => {
    const pos: number[] = [];
    const norm: number[] = [];
    const blades = 5;
    for (let b = 0; b < blades; b++) {
      const ang = (b / blades) * Math.PI * 2 + 0.3;
      const tilt = 0.045 + (b % 2) * 0.025;
      const h = 0.085 + (b % 3) * 0.022;
      const w = 0.018;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const px = -sa * w;
      const pz = ca * w;
      const tipX = ca * tilt;
      const tipZ = sa * tilt;
      pos.push(
        px, 0, pz, -px, 0, -pz, tipX, h, tipZ,
        -px, 0, -pz, px, 0, pz, tipX, h, tipZ,
      );
      for (let k = 0; k < 6; k++) norm.push(0, 1, 0);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
    return geo;
  };
  const grassBladeGeo = buildGrassClumpGeo();
  const grassTuftMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, metalness: 0.0 });
  const grassCoords: Array<[number, number, number, number]> = [];
  let gSeed = 1337;
  const gRand = () => {
    gSeed = (gSeed * 16807) % 2147483647;
    return (gSeed - 1) / 2147483646;
  };
  for (let i = 0; i < 220; i++) {
    const gx = -5.15 + gRand() * 11.45;
    const gz = -9.6 + gRand() * 17.5;
    const inHouse = gx > -3.45 && gx < 3.45 && gz > -10.2 && gz < 2.1;
    const onPath = Math.abs(gx) < 1.1 && gz > 0.7 && gz < 8.4;
    const onPlayground = Math.hypot(gx - 4.15, gz - 3.35) < 2.25;
    const nearEdge =
      gx < -4.0 ||
      gx > 5.3 ||
      gz > 6.9 ||
      Math.hypot(gx - 4.95, gz + 2.1) < 1.9 ||
      (Math.abs(gx) < 1.45 && gz > 1.3 && gz < 7.8);
    if (inHouse || onPath || onPlayground || !nearEdge) continue;
    grassCoords.push([gx, gz, 0.8 + gRand() * 0.55, gRand() * Math.PI * 2]);
  }
  const dummy = new THREE.Object3D();
  const cColor = new THREE.Color();
  const grassInst = new THREE.InstancedMesh(grassBladeGeo, grassTuftMat, grassCoords.length);
  const grassPalette = [0x3d6326, 0x4a732f, 0x568036, 0x355821];
  grassCoords.forEach(([gx, gz, gs, gr], idx) => {
    dummy.position.set(gx, 0.0, gz);
    dummy.scale.set(gs, gs, gs);
    dummy.rotation.set(0, gr, 0);
    dummy.updateMatrix();
    grassInst.setMatrixAt(idx, dummy.matrix);
    cColor.setHex(grassPalette[idx % grassPalette.length]);
    grassInst.setColorAt(idx, cColor);
  });
  grassInst.receiveShadow = true;
  grassInst.computeBoundingSphere();
  exteriorGroup.add(grassInst);

  // =========================================================================
  // 7. INTERIOR WARM POINT LIGHTS (<= 4 unshadowed lights)
  // =========================================================================
  const indoorLights: THREE.PointLight[] = [];
  const lightPositions: Array<[number, number, number]> = [
    [0.0, 2.4, -1.6],
    [-1.6, 2.4, -4.4],
    [-1.5, 2.4, -8.0],
    [1.5, 2.4, -8.0],
  ];
  for (const [lx, ly, lz] of lightPositions) {
    const pl = new THREE.PointLight(0xffdfb0, 0.35, 8.5, 1.8);
    pl.position.set(lx, ly, lz);
    root.add(pl);
    indoorLights.push(pl);
  }
  const porchLight = new THREE.PointLight(0xffd79b, 0.35, 6.5, 1.8);
  porchLight.position.set(0, 2.55, 0.85);
  exteriorGroup.add(porchLight);

  return {
    root,
    exteriorGroup,
    wallGroups,
    roofGroup,
    walkableMeshes,
    interactableMeshes,
    doors,
    swingPivot,
    tvScreenMaterial,
    cookedFoodGroup,
    lampMaterials,
    wetSurfaces,
    indoorLights,
    porchLight,
  };
}
