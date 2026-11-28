import * as THREE from 'three';
import type { ProceduralTextureSet } from '../textures';
import type {
  AizahOutfitId,
  AyahOutfitId,
  CatId,
  IbuOutfitId,
  InteractableType,
  VehicleId,
} from '../types';

export interface HumanoidRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  pelvis: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  leftElbow: THREE.Group;
  rightArm: THREE.Group;
  rightElbow: THREE.Group;
  leftLeg: THREE.Group;
  leftKnee: THREE.Group;
  leftAnkle?: THREE.Group;
  rightLeg: THREE.Group;
  rightKnee: THREE.Group;
  rightAnkle?: THREE.Group;
  eyelids?: THREE.Mesh[];
  contactShadow?: THREE.Mesh;
  hitbox: THREE.Mesh;
  applyOutfit: (outfitId: string) => void;
}

export interface CatRig {
  id: CatId;
  name: string;
  root: THREE.Group;
  bodyGroup: THREE.Group;
  head: THREE.Group;
  tail: THREE.Group;
  tailTip: THREE.Group;
  legPivots: THREE.Group[];
  hitbox: THREE.Mesh;
}

export interface VehicleRig {
  id: VehicleId;
  name: string;
  root: THREE.Group;
  wheels: THREE.Mesh[];
  sirenLeft: THREE.MeshStandardMaterial;
  sirenRight: THREE.MeshStandardMaterial;
  seatAnchor: THREE.Vector3;
  hitbox: THREE.Mesh;
}

export interface CritterBundle {
  butterfly: THREE.Group;
  butterflyWings: [THREE.Mesh, THREE.Mesh];
  frog: THREE.Group;
}

function makeContactShadow(textures: ProceduralTextureSet, radius: number): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 24),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.68,
    }),
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.016;
  return m;
}

/**
 * Helper to create smooth sculpted LatheGeometry from [radius, y] profile pairs.
 */
function makeLathe(
  points: Array<[number, number]>,
  segments = 24,
  phiStart = 0,
  phiLength = Math.PI * 2,
): THREE.LatheGeometry {
  const pts = points.map(([r, y]) => new THREE.Vector2(Math.max(0.001, r), y));
  if (pts.length >= 2 && pts[0].y > pts[pts.length - 1].y) {
    pts.reverse();
  }
  const geo = new THREE.LatheGeometry(pts, segments, phiStart, phiLength);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Vertex-sculpted realistic anatomical head (flattened temples, subtle brow ridge,
 * defined cheekbones, tapered V-jawline and sculpted chin — NOT a round sphere!).
 */
function makeSculptedHeadGeo(
  rx: number,
  ry: number,
  rz: number,
  jawTaper = 0.28,
  chinProtrude = 0.14,
  browStrength = 0.06,
): THREE.BufferGeometry {
  // phiStart = -PI/2 puts UV seam at -Z (back of head under hair) and u = 0.5 dead-center on +Z front face!
  const geo = new THREE.SphereGeometry(1, 32, 24, -Math.PI / 2, Math.PI * 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    // Flatten side temples gently for realistic cranial planes
    if (y > 0.02 && Math.abs(x) > 0.45) {
      x *= 0.94;
    }

    // Taper lower face into realistic jawline & chin (smooth natural contour)
    if (y < 0) {
      const lower = Math.min(1, -y);
      const taper = 1 - jawTaper * Math.pow(lower, 1.2);
      x *= taper;
      if (z > 0) {
        const centerMask = Math.max(0, 1 - Math.abs(x) * 1.45);
        z += chinProtrude * lower * centerMask;
        y -= 0.05 * lower * lower * centerMask;
      } else {
        z *= 1 - 0.2 * lower;
      }
    }

    // Subtle brow ridge & smooth forehead plane
    if (z > 0.35 && y > 0.14 && y < 0.56) {
      const browBand = Math.exp(-Math.pow((y - 0.28) / 0.15, 2));
      z += browStrength * browBand * (1 - Math.abs(x) * 0.5);
    }

    // Smooth Gaussian orbital contour (zero sharp step crease over painted eyes!)
    if (z > 0.3) {
      const eyeMaskL = Math.exp(-Math.pow((x + 0.32) / 0.18, 2) - Math.pow((y - 0.06) / 0.14, 2));
      const eyeMaskR = Math.exp(-Math.pow((x - 0.32) / 0.18, 2) - Math.pow((y - 0.06) / 0.14, 2));
      z -= 0.018 * (eyeMaskL + eyeMaskR) * Math.max(0, z);
    }

    // Subtle soft cheekbone warmth contour
    if (z > 0.15 && y > -0.36 && y < 0.0 && Math.abs(x) > 0.32) {
      const cheekMask = Math.exp(-Math.pow((y + 0.17) / 0.15, 2));
      x *= 1 + 0.038 * cheekMask;
      z += 0.024 * cheekMask;
    }

    pos.setXYZ(i, x * rx, y * ry, z * rz);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Clean upper-hemisphere cranial hair cap so hair wraps snugly over the crown and back
 * without EVER poking through the front face, eyes, or cheeks.
 */
function makeHairCapGeo(rx: number, ry: number, rz: number, coverage = 0.56): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 28, 18, 0, Math.PI * 2, 0, Math.PI * coverage);
  geo.scale(rx, ry, rz);
  return geo;
}

/**
 * Smooth tapered sculpted hair lock along a 3D CatmullRomCurve3 spline (soft ribbon cross-section
 * tapering naturally to a soft rounded tip — zero blunt cylinders or boxy hair blocks!).
 */
function makeTaperedHairStrand(
  points: Array<[number, number, number]>,
  rStart: number,
  rMid: number,
  rEnd: number,
  tubularSegs = 14,
  radialSegs = 8,
  ribbonFlat = 0.72,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const frames = curve.computeFrenetFrames(tubularSegs, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const p = new THREE.Vector3();
  const v = new THREE.Vector3();

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    curve.getPointAt(t, p);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const omt = 1 - t;
    const rad = Math.max(0.0015, omt * omt * rStart + 2 * omt * t * rMid + t * t * rEnd);
    for (let j = 0; j <= radialSegs; j++) {
      const a = (j / radialSegs) * Math.PI * 2;
      const cosA = Math.cos(a) * rad * ribbonFlat;
      const sinA = Math.sin(a) * rad;
      v.copy(p).addScaledVector(N, cosA).addScaledVector(B, sinA);
      positions.push(v.x, v.y, v.z);
      uvs.push(j / radialSegs, t);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Vertex-sculpted realistic human torso with defined shoulders, chest, waist taper & hips.
 */
function makeSculptedTorsoGeo(
  shoulderW: number,
  waistW: number,
  hipW: number,
  chestD: number,
  waistD: number,
  height: number,
): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(1, 1, height, 22, 12, false);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const ux = pos.getX(i);
    const uy = pos.getY(i); // -h/2 .. +h/2
    const uz = pos.getZ(i);
    const t = (uy + height / 2) / height; // 0 = bottom hip, 1 = top shoulder/collar

    let w: number;
    let d: number;
    if (t < 0.35) {
      const k = t / 0.35;
      w = THREE.MathUtils.lerp(hipW, waistW, k);
      d = THREE.MathUtils.lerp(waistD * 1.08, waistD, k);
    } else if (t < 0.84) {
      const k = (t - 0.35) / 0.49;
      w = THREE.MathUtils.lerp(waistW, shoulderW, Math.pow(k, 0.85));
      d = THREE.MathUtils.lerp(waistD, chestD, Math.sin(k * Math.PI * 0.65));
    } else {
      const k = (t - 0.84) / 0.16;
      w = THREE.MathUtils.lerp(shoulderW, shoulderW * 0.42, k * k);
      d = THREE.MathUtils.lerp(chestD * 0.92, chestD * 0.48, k * k);
    }

    // Subtle chest sternum contour on front (+Z) and spine hollow on back (-Z)
    let zOff = 0;
    if (t > 0.45 && t < 0.85 && uz > 0.2) {
      zOff = 0.012 * Math.sin(((t - 0.45) / 0.4) * Math.PI);
    }
    pos.setXYZ(i, ux * w, uy + height / 2, uz * d + zOff);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Sculpted realistic flat-soled footwear whose outsole sits STRICTLY at local y = 0.0.
 */
function makeRealisticShoe(
  matUpper: THREE.Material,
  length: number,
  width: number,
  height: number,
  matSole?: THREE.Material,
): THREE.Group {
  const g = new THREE.Group();
  const soleH = matSole ? Math.max(0.012, height * 0.28) : height * 0.2;

  // Flat beveled outsole flush on y = 0.0
  const soleShape = new THREE.Shape();
  const hw = width * 0.48;
  const backZ = -length * 0.26;
  const frontZ = length * 0.74;
  soleShape.moveTo(-hw * 0.82, backZ);
  soleShape.lineTo(hw * 0.82, backZ);
  soleShape.quadraticCurveTo(hw * 1.02, length * 0.22, hw * 0.86, frontZ - width * 0.28);
  soleShape.quadraticCurveTo(0, frontZ + width * 0.1, -hw * 0.86, frontZ - width * 0.28);
  soleShape.quadraticCurveTo(-hw * 1.02, length * 0.22, -hw * 0.82, backZ);
  soleShape.closePath();

  const soleGeo = new THREE.ExtrudeGeometry(soleShape, {
    depth: soleH,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 2,
  });
  soleGeo.rotateX(Math.PI / 2);
  soleGeo.translate(0, soleH + 0.004, 0);
  const soleMesh = new THREE.Mesh(soleGeo, matSole ?? matUpper);
  g.add(soleMesh);

  // Structured upper shoe vamp & heel counter (flat planes + gentle toe slope, not a balloon)
  const upperShape = new THREE.Shape();
  upperShape.moveTo(backZ, 0);
  upperShape.lineTo(frontZ, 0);
  upperShape.quadraticCurveTo(frontZ, height * 0.42, frontZ - length * 0.28, height * 0.56);
  upperShape.lineTo(length * 0.12, height * 0.86);
  upperShape.lineTo(backZ + length * 0.06, height * 0.82);
  upperShape.closePath();

  const upperGeo = new THREE.ExtrudeGeometry(upperShape, {
    depth: width * 0.78,
    bevelEnabled: true,
    bevelThickness: width * 0.09,
    bevelSize: 0.006,
    bevelSegments: 2,
  });
  upperGeo.translate(0, 0, -width * 0.39);
  upperGeo.rotateY(-Math.PI / 2);
  upperGeo.translate(0, soleH * 0.88, 0);
  const upperMesh = new THREE.Mesh(upperGeo, matUpper);
  g.add(upperMesh);

  return g;
}

/**
 * Sculpted anatomical hand (flattened palm + distinct thumb & tapered fingers — NOT a ball!).
 */
function makeRealisticHand(matSkin: THREE.Material, scale: number, sx: number): THREE.Group {
  const g = new THREE.Group();
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.056 * scale, 0.064 * scale, 0.026 * scale), matSkin);
  palm.position.set(0, -0.032 * scale, 0);
  const fingers = new THREE.Mesh(new THREE.CylinderGeometry(0.022 * scale, 0.026 * scale, 0.058 * scale, 8), matSkin);
  fingers.scale.set(1.05, 1.0, 0.48);
  fingers.position.set(0, -0.088 * scale, 0.004 * scale);
  const thumb = new THREE.Mesh(new THREE.CylinderGeometry(0.009 * scale, 0.011 * scale, 0.044 * scale, 6), matSkin);
  thumb.position.set(-sx * 0.032 * scale, -0.042 * scale, 0.014 * scale);
  thumb.rotation.z = sx * 0.52;
  thumb.rotation.x = 0.25;
  g.add(palm, fingers, thumb);
  return g;
}

interface FaceSculptOpts {
  headW: number;
  headH: number;
  headD: number;
  eyeY: number;
  eyeSpread: number;
  eyeW: number;
  eyeH: number;
  noseY: number;
  noseStyle: 'button' | 'slender' | 'defined';
  skinMat: THREE.Material;
}

/**
 * Clean subtle 3D facial anatomy layered over the high-resolution reference-faithful PBR face texture:
 * contoured ears, soft skin-blended 3D nose, and smooth curved blinking eyelids (ZERO boxy eyebrows/lips!).
 */
function addFaceSculptDetails(head: THREE.Group, opts: FaceSculptOpts): THREE.Mesh[] {
  const { headW, headH, headD, eyeY, eyeSpread, eyeW, eyeH, noseY, noseStyle, skinMat } = opts;
  const eyelids: THREE.Mesh[] = [];

  for (const sx of [-1, 1]) {
    // Contoured anatomical ear nestled cleanly against side of skull
    const earOuter = new THREE.Mesh(new THREE.CylinderGeometry(headH * 0.105, headH * 0.078, 0.013, 12), skinMat);
    earOuter.scale.set(0.68, 1.0, 1.32);
    earOuter.rotation.z = Math.PI / 2 - sx * 0.18;
    earOuter.position.set(sx * headW * 0.96, -headH * 0.03, -headW * 0.05);
    head.add(earOuter);

    // Smooth curved skin-matched blinking eyelid (pre-scaled to eye size so scale.y=1 closes cleanly)
    const lidGeo = new THREE.SphereGeometry(1, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55);
    lidGeo.rotateX(Math.PI / 2);
    lidGeo.scale(eyeW * 1.18, eyeH * 1.12, 0.014);
    const eyelid = new THREE.Mesh(lidGeo, skinMat);
    eyelid.scale.set(1, 0.05, 1);
    const approxZ = Math.sqrt(Math.max(0.0001, 1 - (eyeSpread / headW) ** 2 - (eyeY / headH) ** 2)) * headD;
    eyelid.position.set(sx * eyeSpread, eyeY, approxZ + 0.002);
    eyelid.rotation.y = sx * 0.28;
    eyelid.visible = false;
    eyelids.push(eyelid);
    head.add(eyelid);
  }

  // Subtle sculpted 3D nose matching each character sheet's proportions
  const noseFrontZ = Math.sqrt(Math.max(0.0001, 1 - (noseY / headH) ** 2)) * headD;
  if (noseStyle === 'button') {
    // Adorable small soft button nose matching Aizah's reference sheet
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.0115, 14, 10), skinMat);
    nose.scale.set(1.08, 0.84, 0.95);
    nose.position.set(0, noseY, noseFrontZ + 0.004);
    head.add(nose);
  } else {
    // Graceful realistic nose bridge & soft rounded tip for Ayah / Ibu
    const scale = noseStyle === 'defined' ? 1.0 : 0.78;
    const bridge = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0055 * scale, 0.0105 * scale, 0.034 * scale, 10),
      skinMat,
    );
    bridge.scale.set(1.0, 1.0, 0.95);
    bridge.rotation.x = -0.26;
    bridge.position.set(0, noseY + 0.008 * scale, noseFrontZ + 0.005 * scale);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.0105 * scale, 12, 10), skinMat);
    tip.scale.set(1.12, 0.85, 1.05);
    tip.position.set(0, noseY - 0.007 * scale, noseFrontZ + 0.01 * scale);
    head.add(bridge, tip);
  }

  return eyelids;
}

/**
 * ============================================================================
 * 1. AIZAH (Realistic proportioned young girl ~1.04m, sculpted anatomy & exact y=0.0 sole)
 * Matches Aizah_Character_Sheet_3D & Princess_Outfit without blobby spherical limbs!
 * ============================================================================
 */
export function buildAizahRig(textures: ProceduralTextureSet, isSoftwareGl: boolean): HumanoidRig {
  const root = new THREE.Group();
  const contactShadow = makeContactShadow(textures, 0.3);
  root.add(contactShadow);

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Exact leg chain: 0.36 - 0.02 (hip) - 0.15 (knee) - 0.145 (ankle) - 0.045 (shoe) = 0.000!
  const pelvis = new THREE.Group();
  pelvis.position.y = 0.36;
  bodyGroup.add(pelvis);

  const torso = new THREE.Group();
  torso.position.y = 0.03;
  pelvis.add(torso);

  const matSkin = new THREE.MeshPhysicalMaterial({
    color: 0xf1c5ac,
    roughness: 0.48,
    sheen: 0.22,
    sheenColor: new THREE.Color(0xffb598),
    bumpMap: textures.skinBump,
    bumpScale: 0.0018,
  });
  const matHair = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: textures.hairBrown,
    bumpMap: textures.hairBump,
    bumpScale: 0.0024,
    roughness: 0.42,
    clearcoat: 0.24,
    clearcoatRoughness: 0.42,
    side: THREE.DoubleSide,
  });
  const matHairSheen = new THREE.MeshPhysicalMaterial({
    color: 0xf0dcd0,
    map: textures.hairBrown,
    bumpMap: textures.hairBump,
    bumpScale: 0.002,
    roughness: 0.38,
    clearcoat: 0.28,
    clearcoatRoughness: 0.38,
    side: THREE.DoubleSide,
  });
  const matTop = new THREE.MeshPhysicalMaterial({
    color: 0xd9738e,
    roughness: 0.72,
    sheen: 0.38,
    sheenColor: new THREE.Color(0xffd0de),
    bumpMap: textures.fabricBump,
    bumpScale: 0.004,
    side: THREE.DoubleSide,
  });
  const matSkirtLight = new THREE.MeshPhysicalMaterial({
    color: 0xf2a9bc,
    roughness: 0.64,
    sheen: 0.45,
    sheenColor: new THREE.Color(0xffe0ea),
    bumpMap: textures.fabricBump,
    bumpScale: 0.003,
    side: THREE.DoubleSide,
  });
  const matSkirtMid = new THREE.MeshPhysicalMaterial({
    color: 0xe688a2,
    roughness: 0.66,
    sheen: 0.42,
    bumpMap: textures.fabricBump,
    bumpScale: 0.003,
    side: THREE.DoubleSide,
  });
  const matPants = new THREE.MeshPhysicalMaterial({
    color: 0xf1c5ac,
    roughness: 0.52,
    bumpMap: textures.fabricBump,
    bumpScale: 0.002,
  });
  const matShoe = new THREE.MeshPhysicalMaterial({
    color: 0xd16382,
    roughness: 0.32,
    clearcoat: 0.35,
  });
  const matGold = new THREE.MeshStandardMaterial({ color: 0xe8be58, roughness: 0.22, metalness: 0.85 });
  const matWhiteFlower = new THREE.MeshStandardMaterial({ color: 0xfff8f2, roughness: 0.48 });

  // Sculpted realistic child torso (flat chest/back planes, tapered waist, structured shoulders)
  const bodiceMesh = new THREE.Mesh(makeSculptedTorsoGeo(0.118, 0.088, 0.102, 0.072, 0.062, 0.285), matTop);
  bodiceMesh.castShadow = !isSoftwareGl;
  torso.add(bodiceMesh);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.07, 12), matSkin);
  neck.position.y = 0.31;
  torso.add(neck);

  // Two crisp flat daisy buttons on bodice
  for (const by of [0.21, 0.16]) {
    const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.006, 8), matWhiteFlower);
    btn.rotation.x = Math.PI / 2;
    btn.position.set(0, by, 0.078);
    torso.add(btn);
  }

  // Structured pleated A-line princess skirt (faceted pleated tiers instead of round balloons)
  const princessSkirt = new THREE.Group();
  const tierTop = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.175, 0.11, 14, 1, true), matSkirtLight);
  tierTop.position.y = -0.02;
  const tierMid = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.215, 0.12, 16, 1, true), matSkirtMid);
  tierMid.position.y = -0.09;
  const tierBot = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.245, 0.12, 18, 1, true), matSkirtLight);
  tierBot.position.y = -0.16;
  const waistSash = new THREE.Mesh(new THREE.CylinderGeometry(0.094, 0.098, 0.026, 16), matSkirtMid);
  waistSash.position.y = 0.035;
  const waistClasp = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.012, 6), matWhiteFlower);
  waistClasp.rotation.x = Math.PI / 2;
  waistClasp.position.set(0, 0.035, 0.098);
  princessSkirt.add(tierTop, tierMid, tierBot, waistSash, waistClasp);
  pelvis.add(princessSkirt);

  const pyjamaFlare = new THREE.Mesh(new THREE.CylinderGeometry(0.096, 0.145, 0.18, 16), matTop);
  pyjamaFlare.position.y = -0.05;
  pelvis.add(pyjamaFlare);

  // Reference-Faithful Sculpted Child Head (matching Aizah_Character_Sheet_Princess_Outfit!)
  const head = new THREE.Group();
  head.position.set(0, 0.445, 0);
  torso.add(head);

  const headW = 0.138;
  const headH = 0.15;
  const headD = 0.138;
  const matHeadSkin = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: textures.faceAizah,
    roughness: 0.44,
    sheen: 0.25,
    sheenColor: new THREE.Color(0xffd8c8),
    bumpMap: textures.skinBump,
    bumpScale: 0.0012,
  });
  const skull = new THREE.Mesh(makeSculptedHeadGeo(headW, headH, headD, 0.18, 0.06, 0.02), matHeadSkin);
  skull.castShadow = !isSoftwareGl;
  head.add(skull);

  const eyelids = addFaceSculptDetails(head, {
    headW,
    headH,
    headD,
    eyeY: 0.007,
    eyeSpread: 0.044,
    eyeW: 0.024,
    eyeH: 0.02,
    noseY: -0.024,
    noseStyle: 'button',
    skinMat: matSkin,
  });

  // Silky Disney-CGI Chestnut Shoulder-Length Bob (matching Aizah_Character_Sheet_3D & Princess_Outfit!)
  // Continuous lush rounded crown dome -> inward-curving shoulder-length bob -> smooth bangs -> snug tiara!
  const hairCrown = new THREE.Mesh(makeHairCapGeo(headW * 1.13, headH * 1.09, headD * 1.14, 0.54), matHair);
  hairCrown.position.set(0, 0.015, -0.01);
  hairCrown.rotation.x = -0.18;
  head.add(hairCrown);

  // Lush inward-curving shoulder-length back & side bob (phiStart = 0.34*PI..1.66*PI keeps front face 100% open!)
  // Curves gently inward near shoulder tips instead of flaring outward like a hollow cone
  const aizahBobGeo = makeLathe(
    [
      [headW * 0.94, -0.215],
      [headW * 1.08, -0.195],
      [headW * 1.15, -0.125],
      [headW * 1.16, -0.035],
      [headW * 1.13, 0.038],
      [headW * 1.06, 0.075],
    ],
    26,
    Math.PI * 0.34,
    Math.PI * 1.32,
  );
  const aizahBob = new THREE.Mesh(aizahBobGeo, matHair);
  aizahBob.position.set(0, -0.004, -0.012);
  aizahBob.castShadow = !isSoftwareGl;
  head.add(aizahBob);

  // Softly curved silky bangs flowing directly from the dome down just above eyebrows (zero hard cylinder lip!)
  const bangsDomeGeo = new THREE.SphereGeometry(
    1,
    26,
    14,
    -Math.PI / 2 - 0.84,
    1.68,
    0.08 * Math.PI,
    0.242 * Math.PI,
  );
  bangsDomeGeo.scale(headW * 1.11, headH * 1.09, headD * 1.11);
  const bangsDome = new THREE.Mesh(bangsDomeGeo, matHairSheen);
  bangsDome.position.set(0, 0.018, 0.004);
  head.add(bangsDome);

  // Sleek curved cheek-framing tapered side tresses hugging smoothly inside Aizah's bob silhouette
  for (const sx of [-1, 1]) {
    const outerLock = new THREE.Mesh(
      makeTaperedHairStrand(
        [
          [sx * 0.106, 0.068, 0.052],
          [sx * 0.134, -0.008, 0.044],
          [sx * 0.134, -0.105, 0.036],
          [sx * 0.118, -0.202, 0.03],
        ],
        0.017,
        0.022,
        0.011,
        14,
        8,
        0.68,
      ),
      matHairSheen,
    );
    const innerLock = new THREE.Mesh(
      makeTaperedHairStrand(
        [
          [sx * 0.122, 0.064, 0.016],
          [sx * 0.146, -0.022, 0.008],
          [sx * 0.142, -0.132, 0.004],
          [sx * 0.122, -0.212, 0.008],
        ],
        0.021,
        0.027,
        0.013,
        12,
        8,
        0.74,
      ),
      matHair,
    );
    head.add(outerLock, innerLock);
  }

  // Delicate Golden Princess Tiara resting SNUGLY upright as a curved headband over the top crown!
  const tiara = new THREE.Group();
  const tiaraBand = new THREE.Mesh(new THREE.TorusGeometry(0.158, 0.0055, 8, 26, Math.PI * 0.54), matGold);
  tiaraBand.position.set(0, 0.018, 0.032);
  tiaraBand.rotation.set(-0.26, 0, Math.PI * 0.23);
  // Subtle upright filigree arches + petite central pink blossom seated directly atop the headband
  const crestCenter = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.0042, 6, 14, Math.PI), matGold);
  crestCenter.position.set(0, 0.172, 0.073);
  crestCenter.rotation.x = -0.22;
  for (const sx of [-1, 1]) {
    const crestSide = new THREE.Mesh(new THREE.TorusGeometry(0.013, 0.0038, 6, 12, Math.PI), matGold);
    crestSide.position.set(sx * 0.028, 0.166, 0.071);
    crestSide.rotation.set(-0.24, sx * 0.28, -sx * 0.18);
    tiara.add(crestSide);
  }
  const tiaraGem = new THREE.Mesh(new THREE.SphereGeometry(0.009, 10, 8), matSkirtLight);
  tiaraGem.position.set(0, 0.181, 0.076);
  tiara.add(tiaraBand, crestCenter, tiaraGem);
  head.add(tiara);

  // Tapered Realistic Articulated Arms
  const buildAizahArm = (sx: number) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(sx * 0.122, 0.245, 0);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.026, 0.135, 10), matTop);
    upper.position.y = -0.065;
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.y = -0.13;
    shoulder.add(elbow);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.02, 0.12, 10), matTop);
    forearm.position.y = -0.058;
    const hand = makeRealisticHand(matSkin, 0.62, sx);
    hand.position.y = -0.115;
    elbow.add(forearm, hand);
    return { shoulder, elbow };
  };
  const armL = buildAizahArm(-1);
  const armR = buildAizahArm(1);
  torso.add(armL.shoulder, armR.shoulder);

  // Tapered Realistic Legs with Flat-Soled Shoe STRICTLY at y = 0.0
  const buildAizahLeg = (sx: number) => {
    const hip = new THREE.Group();
    hip.position.set(sx * 0.058, -0.02, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.032, 0.155, 10), matPants);
    thigh.position.y = -0.075;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.15;
    hip.add(knee);

    const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.024, 0.15, 10), matPants);
    calf.position.y = -0.073;
    const ankle = new THREE.Group();
    ankle.position.set(0, -0.145, 0);
    const shoe = makeRealisticShoe(matShoe, 0.135, 0.068, 0.045);
    shoe.position.set(0, -0.045, 0);
    ankle.add(shoe);
    knee.add(calf, ankle);
    return { hip, knee, ankle };
  };
  const legL = buildAizahLeg(-1);
  const legR = buildAizahLeg(1);
  pelvis.add(legL.hip, legR.hip);

  const hitbox = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.28, 1.05, 10),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitbox.position.y = 0.52;
  root.add(hitbox);

  const applyOutfit = (outfitId: string) => {
    const id = outfitId as AizahOutfitId;
    if (id === 'princess') {
      matTop.color.setHex(0xd9738e);
      matSkirtLight.color.setHex(0xf2a9bc);
      matSkirtMid.color.setHex(0xe688a2);
      matPants.color.setHex(0xf1c5ac);
      matShoe.color.setHex(0xd16382);
      princessSkirt.visible = true;
      pyjamaFlare.visible = false;
      tiara.visible = true;
    } else if (id === 'pyjama') {
      matTop.color.setHex(0xed8ea2);
      matPants.color.setHex(0xe88398);
      matShoe.color.setHex(0xf1c5ac);
      princessSkirt.visible = false;
      pyjamaFlare.visible = true;
      tiara.visible = false;
    } else {
      matTop.color.setHex(0xefc04c);
      matPants.color.setHex(0x5e8eb8);
      matShoe.color.setHex(0xf5f2ed);
      princessSkirt.visible = false;
      pyjamaFlare.visible = true;
      tiara.visible = false;
    }
  };
  applyOutfit('princess');

  return {
    root,
    bodyGroup,
    pelvis,
    torso,
    head,
    leftArm: armL.shoulder,
    leftElbow: armL.elbow,
    rightArm: armR.shoulder,
    rightElbow: armR.elbow,
    leftLeg: legL.hip,
    leftKnee: legL.knee,
    leftAnkle: legL.ankle,
    rightLeg: legR.hip,
    rightKnee: legR.knee,
    rightAnkle: legR.ankle,
    eyelids,
    contactShadow,
    hitbox,
    applyOutfit,
  };
}

/**
 * ============================================================================
 * 2. AYAH (Realistic GTA-proportioned Adult Male ~1.76m, exact y=0.0 sneaker outsole!)
 * Defined V-taper shoulders, sculpted jawline, structured plaid shirt & collared neck,
 * tailored trousers, sculpted hands & realistic flat-soled sneakers.
 * ============================================================================
 */
export function buildAyahRig(textures: ProceduralTextureSet, isSoftwareGl: boolean): HumanoidRig {
  const root = new THREE.Group();
  const contactShadow = makeContactShadow(textures, 0.38);
  root.add(contactShadow);

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Exact leg chain: 0.88 - 0.04 (hip) - 0.39 (knee) - 0.38 (ankle) - 0.07 (shoe) = 0.000!
  const pelvis = new THREE.Group();
  pelvis.position.y = 0.88;
  bodyGroup.add(pelvis);

  const torso = new THREE.Group();
  torso.position.y = 0.04;
  pelvis.add(torso);

  const matSkin = new THREE.MeshPhysicalMaterial({
    color: 0xd19369,
    roughness: 0.48,
    sheen: 0.18,
    bumpMap: textures.skinBump,
    bumpScale: 0.002,
  });
  const matHair = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: textures.hairDark,
    bumpMap: textures.hairBump,
    bumpScale: 0.003,
    roughness: 0.44,
    clearcoat: 0.22,
    clearcoatRoughness: 0.46,
    side: THREE.DoubleSide,
  });
  const matShirt = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: textures.ayahPlaid,
    roughness: 0.78,
    sheen: 0.28,
    bumpMap: textures.fabricBump,
    bumpScale: 0.005,
  });
  const matPants = new THREE.MeshPhysicalMaterial({
    color: 0x222429,
    roughness: 0.82,
    sheen: 0.2,
    bumpMap: textures.fabricBump,
    bumpScale: 0.004,
  });
  const matBelt = new THREE.MeshStandardMaterial({ color: 0x2a1d15, roughness: 0.5 });
  const matShoe = new THREE.MeshPhysicalMaterial({ color: 0x23252b, roughness: 0.35, clearcoat: 0.25 });
  const matSole = new THREE.MeshStandardMaterial({ color: 0xeeeae2, roughness: 0.65 });
  const matTie = new THREE.MeshPhysicalMaterial({ color: 0x223b69, roughness: 0.42, sheen: 0.45 });

  // Sculpted Athletic Male V-Taper Torso
  const torsoMesh = new THREE.Mesh(makeSculptedTorsoGeo(0.228, 0.155, 0.168, 0.125, 0.105, 0.54), matShirt);
  torsoMesh.castShadow = !isSoftwareGl;
  torso.add(torsoMesh);

  // Tailored waist belt & structured trouser pelvis block
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.162, 0.164, 0.036, 16), matBelt);
  belt.scale.set(1.0, 1.0, 0.72);
  belt.position.y = 0.02;
  const hipBlock = new THREE.Mesh(new THREE.CylinderGeometry(0.162, 0.158, 0.12, 16), matPants);
  hipBlock.scale.set(1.0, 1.0, 0.72);
  hipBlock.position.y = -0.05;
  pelvis.add(belt, hipBlock);

  // Shirt collar flaps + realistic neck
  const collarBase = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.082, 0.045, 14), matShirt);
  collarBase.position.y = 0.54;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.1, 12), matSkin);
  neck.position.y = 0.58;
  torso.add(collarBase, neck);

  // Structured Tie (for work placeholder outfit)
  const tie = new THREE.Group();
  const tieKnot = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.036, 0.022), matTie);
  tieKnot.position.set(0, 0.515, 0.118);
  const tieBlade = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.32, 4), matTie);
  tieBlade.scale.set(1, 1, 0.25);
  tieBlade.rotation.x = Math.PI;
  tieBlade.position.set(0, 0.34, 0.128);
  tie.add(tieKnot, tieBlade);
  tie.visible = false;
  torso.add(tie);

  // Reference-Faithful Sculpted Adult Male Head (matching Ayah_Character_Sheet_Plaid_Outfit!)
  const head = new THREE.Group();
  head.position.set(0, 0.72, 0);
  torso.add(head);

  const headW = 0.12;
  const headH = 0.148;
  const headD = 0.13;
  const matHeadSkin = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: textures.faceAyah,
    roughness: 0.46,
    sheen: 0.18,
    bumpMap: textures.skinBump,
    bumpScale: 0.0014,
  });
  const skull = new THREE.Mesh(makeSculptedHeadGeo(headW, headH, headD, 0.3, 0.14, 0.05), matHeadSkin);
  skull.castShadow = !isSoftwareGl;
  head.add(skull);

  const eyelids = addFaceSculptDetails(head, {
    headW,
    headH,
    headD,
    eyeY: 0.018,
    eyeSpread: 0.036,
    eyeW: 0.019,
    eyeH: 0.013,
    noseY: -0.018,
    noseStyle: 'defined',
    skinMat: matSkin,
  });

  // Lush Sculpted Side-Parted Wavy Hair matching Ayah_Character_Sheet_Plaid_Outfit & 3D!
  const hairCrown = new THREE.Mesh(makeHairCapGeo(headW * 1.12, headH * 1.09, headD * 1.12, 0.52), matHair);
  hairCrown.position.set(0, 0.022, -0.014);
  hairCrown.rotation.x = -0.34;
  hairCrown.castShadow = !isSoftwareGl;

  // Smoothly tapered back & nape volume (zero harsh cylinder seam!)
  const hairBack = new THREE.Mesh(
    makeLathe(
      [
        [headW * 0.78, -0.095],
        [headW * 0.96, -0.05],
        [headW * 1.08, 0.015],
        [headW * 1.11, 0.08],
      ],
      22,
      Math.PI * 0.42,
      Math.PI * 1.16,
    ),
    matHair,
  );
  hairBack.position.set(0, 0.0, -0.012);

  // Layered Korean/Disney-CGI side-parted wavy ribbons sweeping gracefully left-to-right above forehead
  const ayahStrands: Array<{
    pts: Array<[number, number, number]>;
    r0: number;
    r1: number;
    r2: number;
  }> = [
    // Primary plush lifted wave sweeping right from the left part
    {
      pts: [
        [-0.052, 0.128, 0.055],
        [-0.005, 0.166, 0.082],
        [0.068, 0.152, 0.072],
        [0.122, 0.104, 0.036],
      ],
      r0: 0.024,
      r1: 0.038,
      r2: 0.018,
    },
    // Upper crown volume sweep supporting the main wave
    {
      pts: [
        [-0.044, 0.142, 0.018],
        [0.018, 0.174, 0.042],
        [0.086, 0.15, 0.022],
        [0.126, 0.092, -0.018],
      ],
      r0: 0.026,
      r1: 0.04,
      r2: 0.02,
    },
    // Lower front comma-curl tucking neatly right above the right brow
    {
      pts: [
        [-0.038, 0.118, 0.078],
        [0.024, 0.142, 0.098],
        [0.082, 0.12, 0.082],
        [0.118, 0.076, 0.045],
      ],
      r0: 0.018,
      r1: 0.028,
      r2: 0.014,
    },
    // Left side-parted wave curving cleanly down to left temple
    {
      pts: [
        [-0.048, 0.132, 0.052],
        [-0.088, 0.136, 0.058],
        [-0.122, 0.102, 0.034],
        [-0.126, 0.052, 0.008],
      ],
      r0: 0.02,
      r1: 0.032,
      r2: 0.016,
    },
    // Left upper volume balance
    {
      pts: [
        [-0.052, 0.146, 0.01],
        [-0.102, 0.132, 0.008],
        [-0.128, 0.084, -0.022],
      ],
      r0: 0.024,
      r1: 0.034,
      r2: 0.018,
    },
  ];

  for (const s of ayahStrands) {
    head.add(new THREE.Mesh(makeTaperedHairStrand(s.pts, s.r0, s.r1, s.r2, 14, 8, 0.68), matHair));
  }

  // Neat sculpted sideburns curving smoothly in front of both ears
  for (const sx of [-1, 1]) {
    const sideburn = new THREE.Mesh(
      makeTaperedHairStrand(
        [
          [sx * (headW * 0.99), 0.078, 0.024],
          [sx * (headW * 1.0), 0.034, 0.02],
          [sx * (headW * 0.96), -0.012, 0.012],
        ],
        0.018,
        0.015,
        0.006,
        8,
        6,
        0.55,
      ),
      matHair,
    );
    head.add(sideburn);
  }
  head.add(hairCrown, hairBack);

  // Tapered Muscular Arms + Rolled Plaid Cuffs + Sculpted Hands
  const buildAyahArm = (sx: number) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(sx * 0.232, 0.465, 0);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.048, 0.27, 10), matShirt);
    upper.position.y = -0.13;
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.y = -0.265;
    shoulder.add(elbow);

    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.05, 0.045, 10), matShirt);
    cuff.position.y = -0.015;
    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.033, 0.25, 10), matSkin);
    forearm.position.y = -0.135;
    const hand = makeRealisticHand(matSkin, 1.0, sx);
    hand.position.y = -0.25;
    elbow.add(cuff, forearm, hand);
    return { shoulder, elbow };
  };
  const armL = buildAyahArm(-1);
  const armR = buildAyahArm(1);
  torso.add(armL.shoulder, armR.shoulder);

  // Tailored Legs + Realistic Flat-Soled Sneakers STRICTLY at y = 0.0
  const calfMat = new THREE.MeshPhysicalMaterial({
    color: 0x222429,
    roughness: 0.82,
    bumpMap: textures.fabricBump,
    bumpScale: 0.004,
  });
  const buildAyahLeg = (sx: number) => {
    const hip = new THREE.Group();
    hip.position.set(sx * 0.095, -0.04, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.058, 0.4, 10), matPants);
    thigh.position.y = -0.195;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.39;
    hip.add(knee);

    const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.043, 0.39, 10), calfMat);
    calf.position.y = -0.19;
    const ankle = new THREE.Group();
    ankle.position.set(0, -0.38, 0);
    const shoe = makeRealisticShoe(matShoe, 0.24, 0.1, 0.07, matSole);
    shoe.position.set(0, -0.07, 0);
    ankle.add(shoe);
    knee.add(calf, ankle);
    return { hip, knee, ankle };
  };
  const legL = buildAyahLeg(-1);
  const legR = buildAyahLeg(1);
  pelvis.add(legL.hip, legR.hip);

  const hitbox = new THREE.Mesh(
    new THREE.CylinderGeometry(0.38, 0.38, 1.78, 10),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitbox.position.y = 0.89;
  hitbox.userData.interactable = { id: 'npc_ayah', type: 'parent' as InteractableType, title: 'Ayah', parentId: 'ayah' };
  root.add(hitbox);

  const applyOutfit = (outfitId: string) => {
    const id = outfitId as AyahOutfitId;
    if (id === 'plaid') {
      matShirt.map = textures.ayahPlaid;
      matShirt.color.setHex(0xffffff);
      matPants.color.setHex(0x222429);
      calfMat.color.setHex(0x222429);
      matShoe.color.setHex(0x23252b);
      matSole.color.setHex(0xeeeae2);
      tie.visible = false;
    } else if (id === 'casual') {
      matShirt.map = null;
      matShirt.color.setHex(0x282a2f);
      matPants.color.setHex(0x282a2f);
      calfMat.color.setHex(0xd19369);
      matShoe.color.setHex(0xd19369);
      matSole.color.setHex(0xd19369);
      tie.visible = false;
    } else {
      matShirt.map = null;
      matShirt.color.setHex(0x88b4da);
      matPants.color.setHex(0x414854);
      calfMat.color.setHex(0x414854);
      matShoe.color.setHex(0x1e1c1c);
      matSole.color.setHex(0x2a2a2a);
      tie.visible = true;
    }
    matShirt.needsUpdate = true;
  };
  applyOutfit('plaid');

  return {
    root,
    bodyGroup,
    pelvis,
    torso,
    head,
    leftArm: armL.shoulder,
    leftElbow: armL.elbow,
    rightArm: armR.shoulder,
    rightElbow: armR.elbow,
    leftLeg: legL.hip,
    leftKnee: legL.knee,
    leftAnkle: legL.ankle,
    rightLeg: legR.hip,
    rightKnee: legR.knee,
    rightAnkle: legR.ankle,
    eyelids,
    contactShadow,
    hitbox,
    applyOutfit,
  };
}

/**
 * ============================================================================
 * 3. IBU (Realistic proportioned Adult Woman ~1.62m, exact y=0.0 shoe sole!)
 * Sculpted feminine head, thin round glasses, structured bun OR draped baby-blue hijab,
 * tailored flowing daster / floral baby-blue gamis.
 * ============================================================================
 */
export function buildIbuRig(textures: ProceduralTextureSet, isSoftwareGl: boolean): HumanoidRig {
  const root = new THREE.Group();
  const contactShadow = makeContactShadow(textures, 0.36);
  root.add(contactShadow);

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Exact leg chain: 0.80 - 0.04 (hip) - 0.35 (knee) - 0.35 (ankle) - 0.06 (shoe) = 0.000!
  const pelvis = new THREE.Group();
  pelvis.position.y = 0.8;
  bodyGroup.add(pelvis);

  const torso = new THREE.Group();
  torso.position.y = 0.04;
  pelvis.add(torso);

  const matSkin = new THREE.MeshPhysicalMaterial({
    color: 0xeec2aa,
    roughness: 0.48,
    sheen: 0.2,
    bumpMap: textures.skinBump,
    bumpScale: 0.0018,
  });
  const matHair = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: textures.hairDark,
    bumpMap: textures.hairBump,
    bumpScale: 0.0028,
    roughness: 0.44,
    clearcoat: 0.22,
    clearcoatRoughness: 0.48,
    side: THREE.DoubleSide,
  });
  const matDress = new THREE.MeshPhysicalMaterial({
    color: 0xeae0d2,
    roughness: 0.78,
    sheen: 0.32,
    bumpMap: textures.fabricBump,
    bumpScale: 0.004,
    side: THREE.DoubleSide,
  });
  const matHijab = new THREE.MeshPhysicalMaterial({
    color: 0x92b2d1,
    roughness: 0.68,
    sheen: 0.38,
    bumpMap: textures.fabricBump,
    bumpScale: 0.003,
    side: THREE.DoubleSide,
  });
  const matInnerCap = new THREE.MeshStandardMaterial({ color: 0x7b9cc0, roughness: 0.78 });
  const matGlasses = new THREE.MeshStandardMaterial({ color: 0x868892, roughness: 0.2, metalness: 0.9 });
  const matShoe = new THREE.MeshPhysicalMaterial({ color: 0xe2d0be, roughness: 0.42, clearcoat: 0.2 });

  // Sculpted realistic feminine bodice + tailored flowing long dress/gamis
  const dressUpper = new THREE.Mesh(makeSculptedTorsoGeo(0.175, 0.132, 0.158, 0.106, 0.092, 0.48), matDress);
  dressUpper.castShadow = !isSoftwareGl;
  torso.add(dressUpper);

  const dressLower = new THREE.Mesh(
    makeLathe(
      [
        [0.156, 0.05],
        [0.188, -0.18],
        [0.23, -0.45],
        [0.268, -0.68],
      ],
      18,
    ),
    matDress,
  );
  dressLower.scale.set(1.0, 1.0, 0.82);
  dressLower.castShadow = !isSoftwareGl;
  pelvis.add(dressLower);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.05, 0.095, 12), matSkin);
  neck.position.y = 0.51;
  torso.add(neck);

  // Reference-Faithful Adult Female Head (matching Ibu_Character_Sheet_3D & Baby_Blue_Outfit!)
  const head = new THREE.Group();
  head.position.set(0, 0.645, 0);
  torso.add(head);

  const headW = 0.114;
  const headH = 0.14;
  const headD = 0.124;
  const matHeadSkin = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: textures.faceIbu,
    roughness: 0.46,
    sheen: 0.2,
    bumpMap: textures.skinBump,
    bumpScale: 0.0014,
  });
  const skull = new THREE.Mesh(makeSculptedHeadGeo(headW, headH, headD, 0.3, 0.12, 0.03), matHeadSkin);
  skull.castShadow = !isSoftwareGl;
  head.add(skull);

  const eyelids = addFaceSculptDetails(head, {
    headW,
    headH,
    headD,
    eyeY: 0.0135,
    eyeSpread: 0.0345,
    eyeW: 0.0185,
    eyeH: 0.0125,
    noseY: -0.02,
    noseStyle: 'slender',
    skinMat: matSkin,
  });

  // Thin round silver wire-frame glasses aligned dead-center over Ibu's painted almond eyes
  for (const sx of [-1, 1]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.0265, 0.0024, 8, 22), matGlasses);
    rim.position.set(sx * 0.036, 0.0135, 0.129);
    const temple = new THREE.Mesh(new THREE.BoxGeometry(0.0028, 0.0028, 0.095), matGlasses);
    temple.position.set(sx * 0.062, 0.015, 0.079);
    head.add(rim, temple);
  }
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.0028, 0.0028), matGlasses);
  bridge.position.set(0, 0.015, 0.129);
  head.add(bridge);

  // Soft Swept-Up Home Hair + Lush High Messy Chignon Bun + Wispy Face-Framing Locks (Ibu_Character_Sheet_3D!)
  const hairGroup = new THREE.Group();
  const hairCrown = new THREE.Mesh(makeHairCapGeo(headW * 1.11, headH * 1.07, headD * 1.11, 0.5), matHair);
  hairCrown.position.set(0, 0.022, -0.012);
  hairCrown.rotation.x = -0.42;
  hairCrown.castShadow = !isSoftwareGl;

  // Smooth tapered swept-up rear hairline rising cleanly toward the bun (no sharp cylinder seam!)
  const hairBackIbu = new THREE.Mesh(
    makeLathe(
      [
        [headW * 0.78, -0.088],
        [headW * 0.96, -0.042],
        [headW * 1.08, 0.018],
        [headW * 1.1, 0.078],
      ],
      22,
      Math.PI * 0.44,
      Math.PI * 1.12,
    ),
    matHair,
  );
  hairBackIbu.position.set(0, 0.0, -0.012);

  // Softly parted curved forehead sweeps + delicate face-framing wispy cheekbone locks (outside glasses!)
  for (const sx of [-1, 1]) {
    const frontSweep = new THREE.Mesh(
      makeTaperedHairStrand(
        [
          [sx * 0.008, 0.14, 0.054],
          [sx * 0.068, 0.132, 0.068],
          [sx * 0.114, 0.084, 0.044],
          [sx * 0.114, 0.022, 0.008],
        ],
        0.018,
        0.027,
        0.014,
        14,
        8,
        0.65,
      ),
      matHair,
    );
    const wispyCheek = new THREE.Mesh(
      makeTaperedHairStrand(
        [
          [sx * 0.106, 0.086, 0.048],
          [sx * 0.122, 0.028, 0.056],
          [sx * 0.112, -0.028, 0.058],
          [sx * 0.098, -0.062, 0.048],
        ],
        0.013,
        0.011,
        0.004,
        12,
        6,
        0.65,
      ),
      matHair,
    );
    const napeWisp = new THREE.Mesh(
      makeTaperedHairStrand(
        [
          [sx * 0.066, -0.048, -0.094],
          [sx * 0.072, -0.096, -0.098],
          [sx * 0.062, -0.128, -0.086],
        ],
        0.01,
        0.008,
        0.003,
        8,
        6,
        0.7,
      ),
      matHair,
    );
    hairGroup.add(frontSweep, wispyCheek, napeWisp);
  }

  // Generous, softly textured high messy chignon bun visible from front, side, and back!
  const bunCore = new THREE.Mesh(new THREE.SphereGeometry(0.078, 18, 14), matHair);
  bunCore.scale.set(1.12, 0.94, 1.02);
  bunCore.position.set(0, 0.145, -0.102);
  bunCore.castShadow = !isSoftwareGl;
  hairGroup.add(hairCrown, hairBackIbu, bunCore);

  const bunCoils: Array<Array<[number, number, number]>> = [
    [
      [-0.078, 0.135, -0.076],
      [-0.032, 0.214, -0.092],
      [0.052, 0.205, -0.118],
      [0.082, 0.132, -0.094],
    ],
    [
      [0.074, 0.112, -0.066],
      [0.025, 0.172, -0.168],
      [-0.056, 0.184, -0.146],
      [-0.08, 0.118, -0.084],
    ],
    [
      [-0.052, 0.194, -0.058],
      [0.018, 0.228, -0.112],
      [0.076, 0.164, -0.136],
    ],
  ];
  for (const pts of bunCoils) {
    hairGroup.add(new THREE.Mesh(makeTaperedHairStrand(pts, 0.024, 0.032, 0.016, 12, 8, 0.78), matHair));
  }
  head.add(hairGroup);

  // Shopping Outfit: Flowing Sculpted Baby-Blue Hijab
  const hijabGroup = new THREE.Group();
  const innerBand = new THREE.Mesh(
    new THREE.TorusGeometry(headW * 0.98, 0.012, 6, 18, Math.PI * 1.15),
    matInnerCap,
  );
  innerBand.position.set(0, 0.016, 0.055);
  innerBand.rotation.z = -Math.PI * 0.075;
  const hHood = new THREE.Mesh(
    makeSculptedHeadGeo(headW * 1.18, headH * 1.12, headD * 1.18, 0.08, 0, 0),
    matHijab,
  );
  hHood.position.set(0, 0.014, -0.026);
  const hCape = new THREE.Mesh(
    makeLathe(
      [
        [0.125, 0.0],
        [0.175, -0.1],
        [0.23, -0.24],
        [0.26, -0.34],
      ],
      18,
    ),
    matHijab,
  );
  hCape.scale.set(1.0, 1.0, 0.82);
  hCape.position.set(0, -0.06, -0.01);
  const frontV = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.25, 4), matHijab);
  frontV.rotation.x = Math.PI;
  frontV.scale.set(1.0, 1.0, 0.28);
  frontV.position.set(0, -0.41, 0.135);
  hijabGroup.add(innerBand, hHood, hCape, frontV);
  hijabGroup.visible = false;
  head.add(hijabGroup);

  // Tapered Feminine Arms + Sculpted Hands
  const matForearm = new THREE.MeshStandardMaterial({ color: 0xeec2aa, roughness: 0.48 });
  const buildIbuArm = (sx: number) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(sx * 0.185, 0.42, 0);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.038, 0.24, 10), matDress);
    upper.position.y = -0.115;
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.y = -0.235;
    shoulder.add(elbow);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.027, 0.23, 10), matForearm);
    forearm.position.y = -0.115;
    const hand = makeRealisticHand(matSkin, 0.86, sx);
    hand.position.y = -0.225;
    elbow.add(forearm, hand);
    return { shoulder, elbow };
  };
  const armL = buildIbuArm(-1);
  const armR = buildIbuArm(1);
  torso.add(armL.shoulder, armR.shoulder);

  // Tapered Legs + Flat-Soled Ballet Flats STRICTLY at y = 0.0
  const buildIbuLeg = (sx: number) => {
    const hip = new THREE.Group();
    hip.position.set(sx * 0.08, -0.04, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.042, 0.36, 10), matSkin);
    thigh.position.y = -0.175;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.35;
    hip.add(knee);

    const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.03, 0.36, 10), matSkin);
    calf.position.y = -0.175;
    const ankle = new THREE.Group();
    ankle.position.set(0, -0.35, 0);
    const shoe = makeRealisticShoe(matShoe, 0.2, 0.086, 0.06);
    shoe.position.set(0, -0.06, 0);
    ankle.add(shoe);
    knee.add(calf, ankle);
    return { hip, knee, ankle };
  };
  const legL = buildIbuLeg(-1);
  const legR = buildIbuLeg(1);
  pelvis.add(legL.hip, legR.hip);

  const hitbox = new THREE.Mesh(
    new THREE.CylinderGeometry(0.38, 0.38, 1.66, 10),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitbox.position.y = 0.83;
  hitbox.userData.interactable = { id: 'npc_ibu', type: 'parent' as InteractableType, title: 'Ibu', parentId: 'ibu' };
  root.add(hitbox);

  const applyOutfit = (outfitId: string) => {
    const id = outfitId as IbuOutfitId;
    if (id === 'shopping') {
      matDress.map = textures.ibuFloralBlue;
      matDress.color.setHex(0xffffff);
      matForearm.map = textures.ibuFloralBlue;
      matForearm.color.setHex(0xffffff);
      matShoe.color.setHex(0xe5d6c5);
      hairGroup.visible = false;
      hijabGroup.visible = true;
    } else {
      matDress.map = null;
      matDress.color.setHex(0xeae0d2);
      matForearm.map = null;
      matForearm.color.setHex(0xeec2aa);
      matShoe.color.setHex(0xeec2aa);
      hairGroup.visible = true;
      hijabGroup.visible = false;
    }
    matDress.needsUpdate = true;
    matForearm.needsUpdate = true;
  };
  applyOutfit('home');

  return {
    root,
    bodyGroup,
    pelvis,
    torso,
    head,
    leftArm: armL.shoulder,
    leftElbow: armL.elbow,
    rightArm: armR.shoulder,
    rightElbow: armR.elbow,
    leftLeg: legL.hip,
    leftKnee: legL.knee,
    leftAnkle: legL.ankle,
    rightLeg: legR.hip,
    rightKnee: legR.knee,
    rightAnkle: legR.ankle,
    eyelids,
    contactShadow,
    hitbox,
    applyOutfit,
  };
}

/**
 * ============================================================================
 * 4. KUCING OREN & KUCING PUTIH BETINA (Sculpted Realistic Domestic Cats — NOT round balls!)
 * Tapered ribcage/waist/haunches, angular feline head & muzzle wedge, triangular ears,
 * slender tapered legs with flat paws sitting strictly at y = 0.0, tapered curved tail.
 * ============================================================================
 */
export function buildCatRig(
  id: CatId,
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean,
): CatRig {
  const isOrange = id === 'kucing_oren';
  const name = isOrange ? 'Kucing Oren' : 'Kucing Putih';
  const root = new THREE.Group();
  root.add(makeContactShadow(textures, 0.26));

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const matCoat = isOrange
    ? new THREE.MeshStandardMaterial({ color: 0xffffff, map: textures.catOrangeTabby, roughness: 0.84 })
    : new THREE.MeshStandardMaterial({ color: 0xf7f4ef, roughness: 0.84 });
  const matBelly = new THREE.MeshStandardMaterial({ color: 0xfbf7f0, roughness: 0.88 });
  const matEarInner = new THREE.MeshStandardMaterial({ color: 0xe6a5b0, roughness: 0.72 });
  const matEarTip = isOrange ? matCoat : new THREE.MeshStandardMaterial({ color: 0xb8b2b4, roughness: 0.82 });
  const matCollar = new THREE.MeshStandardMaterial({ color: isOrange ? 0x3b8f8b : 0xa385c9, roughness: 0.5 });
  const matBell = new THREE.MeshStandardMaterial({ color: 0xdfb342, roughness: 0.22, metalness: 0.82 });
  const matIris = new THREE.MeshStandardMaterial({ color: isOrange ? 0x99581a : 0x2e8fc4, roughness: 0.1 });
  const matPupil = new THREE.MeshStandardMaterial({ color: 0x120e0b, roughness: 0.08 });
  const matNose = new THREE.MeshStandardMaterial({ color: 0xe08595, roughness: 0.48 });
  const matWhisker = new THREE.MeshStandardMaterial({ color: 0xf2eee8, roughness: 0.5 });

  // Sculpted slender feline body (deep chest -> tucked waist -> muscular haunches)
  const torso = new THREE.Mesh(
    makeLathe(
      [
        [0.045, -0.2],
        [0.088, -0.14],
        [0.082, -0.04],
        [0.078, 0.05],
        [0.095, 0.14],
        [0.062, 0.21],
      ],
      14,
    ),
    matCoat,
  );
  torso.rotation.x = Math.PI / 2;
  torso.scale.set(0.88, 1.0, 1.08);
  torso.position.set(0, 0.24, 0);
  torso.castShadow = !isSoftwareGl;

  // Slender neck + chest ruff
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.068, 0.12, 10), matBelly);
  neck.position.set(0, 0.305, 0.17);
  neck.rotation.x = 0.42;
  bodyGroup.add(torso, neck);

  // Collar + bell
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.062, 0.018, 14), matCollar);
  collar.position.set(0, 0.315, 0.18);
  collar.rotation.x = 0.45;
  const bell = new THREE.Mesh(new THREE.OctahedronGeometry(0.017, 1), matBell);
  bell.position.set(0, 0.282, 0.232);
  bodyGroup.add(collar, bell);

  // Sculpted Angular Feline Head (wedge cranium + projecting muzzle + triangular ears — NOT a round sphere!)
  const head = new THREE.Group();
  head.position.set(0, 0.375, 0.22);

  const cranium = new THREE.Mesh(makeSculptedHeadGeo(0.088, 0.078, 0.095, 0.32, 0.2, 0.06), matCoat);
  cranium.castShadow = !isSoftwareGl;
  head.add(cranium);

  // Distinct feline muzzle & chin wedge
  const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.048, 0.062, 8), matBelly);
  muzzle.rotation.x = Math.PI / 2;
  muzzle.scale.set(1.15, 1.0, 0.78);
  muzzle.position.set(0, -0.022, 0.088);
  const chin = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.022, 0.042), matBelly);
  chin.position.set(0, -0.044, 0.082);
  head.add(muzzle, chin);

  for (const sx of [-1, 1]) {
    // Crisp pointed triangular cat ears (3-sided cone flattened front-to-back!)
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.088, 4), matEarTip);
    ear.scale.set(0.92, 1.0, 0.48);
    ear.position.set(sx * 0.056, 0.088, -0.008);
    ear.rotation.z = -sx * 0.22;
    ear.rotation.y = sx * 0.2;
    const earIn = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.06, 4), matEarInner);
    earIn.scale.set(0.9, 1.0, 0.3);
    earIn.position.set(sx * 0.056, 0.084, 0.008);
    earIn.rotation.z = -sx * 0.22;
    earIn.rotation.y = sx * 0.2;

    // Expressive Disney-CGI feline eyes with bright catchlights
    const eyeI = new THREE.Mesh(new THREE.SphereGeometry(0.019, 12, 10), matIris);
    eyeI.scale.set(1.08, 0.92, 0.45);
    eyeI.position.set(sx * 0.038, 0.012, 0.086);
    const eyeP = new THREE.Mesh(new THREE.SphereGeometry(0.011, 10, 8), matPupil);
    eyeP.scale.set(0.68, 1.0, 0.45);
    eyeP.position.set(sx * 0.038, 0.012, 0.092);
    const eyeGleam = new THREE.Mesh(
      new THREE.SphereGeometry(0.0045, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
    );
    eyeGleam.position.set(sx * 0.038 + 0.005, 0.017, 0.096);

    // 2 crisp whiskers per side
    for (const wy of [-0.02, -0.032]) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.003, 0.003), matWhisker);
      w.position.set(sx * 0.075, wy, 0.095);
      w.rotation.z = -sx * (wy > -0.025 ? 0.08 : -0.12);
      head.add(w);
    }

    head.add(ear, earIn, eyeI, eyeP, eyeGleam);
  }

  // Cute pink triangular cat nose
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.013, 3), matNose);
  nose.rotation.x = Math.PI;
  nose.position.set(0, -0.012, 0.12);
  head.add(nose);
  bodyGroup.add(head);

  // 4 Slender Tapered Feline Legs with Flat-Bottomed Paws STRICTLY at y = 0.0
  // Exact leg math: pivot.y = 0.20, paw bottom at local -0.20 -> 0.20 - 0.20 = 0.000!
  const legPivots: THREE.Group[] = [];
  const legCoords: Array<[number, number]> = [
    [-0.056, 0.12],
    [0.056, 0.12],
    [-0.056, -0.12],
    [0.056, -0.12],
  ];
  for (const [lx, lz] of legCoords) {
    const pivot = new THREE.Group();
    pivot.position.set(lx, 0.2, lz);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.02, 0.11, 8), matCoat);
    upper.position.y = -0.052;
    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.016, 0.085, 8), matCoat);
    lower.position.y = -0.14;
    const paw = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.024, 0.052), matBelly);
    paw.position.set(0, -0.188, 0.012); // bottom at -0.188 - 0.012 = -0.200!
    pivot.add(upper, lower, paw);
    bodyGroup.add(pivot);
    legPivots.push(pivot);
  }

  // Slender Tapered 2-Segment Curved Tail (no ball tip!)
  const tail = new THREE.Group();
  tail.position.set(0, 0.265, -0.18);
  const tailCurve1 = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0.075, -0.075),
    new THREE.Vector3(0, 0.175, -0.11),
  ]);
  const tBase = new THREE.Mesh(new THREE.TubeGeometry(tailCurve1, 10, 0.019, 8, false), matCoat);
  tail.add(tBase);

  const tailTip = new THREE.Group();
  tailTip.position.set(0, 0.175, -0.11);
  const tailCurve2 = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0.085, -0.02),
    new THREE.Vector3(0, 0.145, 0.035),
  ]);
  const tUpper = new THREE.Mesh(new THREE.TubeGeometry(tailCurve2, 10, 0.014, 8, false), isOrange ? matCoat : matEarTip);
  tailTip.add(tUpper);
  tail.add(tailTip);
  bodyGroup.add(tail);

  const hitbox = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.28, 0.52, 8),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitbox.position.y = 0.26;
  hitbox.userData.interactable = { id, type: 'cat' as InteractableType, title: name, catId: id };
  root.add(hitbox);

  return { id, name, root, bodyGroup, head, tail, tailTip, legPivots, hitbox };
}

/**
 * ============================================================================
 * 5. GTA-GRADE CLEARCOAT SCULPTED POLICE CRUISER & AMBULANCE RIDE-ONS
 * Sculpted aerodynamic beveled ExtrudeGeometry body, glossy metallic clearcoat paint,
 * chrome grille & bumpers, tinted curved glass, deep-dish alloy rims & treaded rubber tires!
 * ============================================================================
 */
export function buildToyVehicle(
  id: VehicleId,
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean,
): VehicleRig {
  const isPolice = id === 'mobil_polisi';
  const name = isPolice ? 'Mobil Polisi Mainan' : 'Mobil Ambulans Mainan';
  const root = new THREE.Group();
  root.add(makeContactShadow(textures, 0.82));

  const matPaintWhite = new THREE.MeshPhysicalMaterial({
    color: 0xf4f5f7,
    roughness: 0.16,
    metalness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });
  const matPaintAccent = new THREE.MeshPhysicalMaterial({
    color: isPolice ? 0x163266 : 0xc62428,
    roughness: 0.15,
    metalness: 0.34,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
  });
  const matChrome = new THREE.MeshStandardMaterial({
    color: 0xe6ecf2,
    roughness: 0.12,
    metalness: 0.94,
  });
  const matDarkTrim = new THREE.MeshStandardMaterial({
    color: 0x1d2026,
    roughness: 0.62,
    metalness: 0.12,
  });
  const matSeat = new THREE.MeshPhysicalMaterial({
    color: 0x262a33,
    roughness: 0.68,
    sheen: 0.25,
    bumpMap: textures.fabricBump,
    bumpScale: 0.004,
  });
  const matTire = new THREE.MeshStandardMaterial({
    color: 0x1f2124,
    roughness: 0.86,
    bumpMap: textures.tireBump,
    bumpScale: 0.022,
  });
  const matAlloy = new THREE.MeshStandardMaterial({
    color: 0xd5dce3,
    roughness: 0.18,
    metalness: 0.9,
  });
  const matHeadlight = new THREE.MeshPhysicalMaterial({
    color: 0xfff8e2,
    emissive: 0xffe49c,
    emissiveIntensity: 1.15,
    roughness: 0.08,
    clearcoat: 1.0,
  });
  const matTailLight = new THREE.MeshPhysicalMaterial({
    color: 0xd91c1c,
    emissive: 0xaa1111,
    emissiveIntensity: 0.65,
    roughness: 0.12,
    clearcoat: 1.0,
  });
  const matWindshield = new THREE.MeshPhysicalMaterial({
    color: 0x23384a,
    roughness: 0.06,
    metalness: 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    transparent: true,
    opacity: 0.54,
  });

  // Sculpted beveled aerodynamic lower chassis (ExtrudeGeometry side silhouette, zero sharp box corners!)
  const bodyShape = new THREE.Shape();
  bodyShape.moveTo(-0.72, 0.18);
  bodyShape.lineTo(0.7, 0.18);
  bodyShape.quadraticCurveTo(0.78, 0.24, 0.76, 0.38);
  bodyShape.quadraticCurveTo(0.72, 0.54, 0.44, 0.58);
  bodyShape.lineTo(0.24, 0.62);
  bodyShape.lineTo(-0.66, 0.62);
  bodyShape.quadraticCurveTo(-0.76, 0.56, -0.75, 0.34);
  bodyShape.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
    depth: 0.74,
    bevelEnabled: true,
    bevelThickness: 0.065,
    bevelSize: 0.055,
    bevelSegments: 4,
  });
  bodyGeo.translate(0, 0, -0.37);
  bodyGeo.rotateY(-Math.PI / 2);
  const bodyMesh = new THREE.Mesh(bodyGeo, matPaintWhite);
  bodyMesh.castShadow = !isSoftwareGl;
  bodyMesh.receiveShadow = true;
  root.add(bodyMesh);

  // Sculpted clearcoat hood panel & chrome front grille + metallic bumpers
  const hood = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.32, 0.18, 8, 16),
    isPolice ? matPaintAccent : matPaintWhite,
  );
  hood.scale.set(1.18, 0.34, 0.92);
  hood.rotation.x = Math.PI / 2;
  hood.position.set(0, 0.56, 0.46);
  hood.castShadow = !isSoftwareGl;

  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.06), matDarkTrim);
  grille.position.set(0, 0.35, 0.76);
  for (let gx = -0.18; gx <= 0.185; gx += 0.06) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.12, 0.075), matChrome);
    slat.position.set(gx, 0.35, 0.765);
    root.add(slat);
  }

  const bumperFront = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.76, 8, 12), matChrome);
  bumperFront.rotation.z = Math.PI / 2;
  bumperFront.position.set(0, 0.21, 0.77);
  const bumperBack = bumperFront.clone();
  bumperBack.position.z = -0.76;
  root.add(hood, grille, bumperFront, bumperBack);

  // Side accent racing stripes, wheel-arch flares, side mirrors & insignia
  for (const sx of [-1, 1]) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.095, 1.04), matPaintAccent);
    stripe.position.set(sx * 0.435, 0.39, -0.02);
    root.add(stripe);

    // Side mirrors on aerodynamic stalks
    const mirror = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.055, 6, 10), matPaintAccent);
    mirror.rotation.z = Math.PI / 2;
    mirror.position.set(sx * 0.48, 0.65, 0.28);
    root.add(mirror);

    // Wheel-arch fender flares
    for (const wz of [0.44, -0.44]) {
      const flare = new THREE.Mesh(
        new THREE.TorusGeometry(0.215, 0.032, 8, 18, Math.PI),
        matDarkTrim,
      );
      flare.rotation.y = Math.PI / 2;
      flare.position.set(sx * 0.425, 0.2, wz);
      root.add(flare);
    }

    if (isPolice) {
      const badge = new THREE.Mesh(
        new THREE.CylinderGeometry(0.105, 0.105, 0.03, 5),
        new THREE.MeshStandardMaterial({ color: 0xf4c430, roughness: 0.22, metalness: 0.85 }),
      );
      badge.rotation.z = Math.PI / 2;
      badge.position.set(sx * 0.44, 0.4, 0.04);
      root.add(badge);
    } else {
      const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.22, 0.07), matPaintAccent);
      crossV.position.set(sx * 0.44, 0.72, -0.34);
      const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.07, 0.22), matPaintAccent);
      crossH.position.set(sx * 0.44, 0.72, -0.34);
      root.add(crossV, crossH);
    }
  }

  // Sleek tinted windshield with metallic A-pillars, sports steering wheel & bucket seat
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.32, 0.035), matWindshield);
  windshield.position.set(0, 0.76, 0.26);
  windshield.rotation.x = -0.36;
  const wsTop = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.72, 6, 8), matDarkTrim);
  wsTop.rotation.z = Math.PI / 2;
  wsTop.position.set(0, 0.9, 0.2);

  const dash = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.16, 0.24), matDarkTrim);
  dash.position.set(0, 0.59, 0.22);
  const steer = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.02, 8, 18), matDarkTrim);
  steer.position.set(0, 0.67, 0.11);
  steer.rotation.x = 0.68;

  const seatBack = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.34, 8, 12), matSeat);
  seatBack.scale.set(2.1, 1.0, 0.55);
  seatBack.position.set(0, 0.6, -0.26);
  seatBack.rotation.x = -0.14;
  const seatBase = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.11, 0.42), matSeat);
  seatBase.position.set(0, 0.38, -0.06);
  root.add(windshield, wsTop, dash, steer, seatBack, seatBase);

  if (isPolice) {
    // Sleek sculpted metallic rollbar arch for emergency lightbar
    const barCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.36, 0.56, -0.44),
      new THREE.Vector3(-0.33, 1.02, -0.44),
      new THREE.Vector3(0.33, 1.02, -0.44),
      new THREE.Vector3(0.36, 0.56, -0.44),
    ]);
    const rollBar = new THREE.Mesh(new THREE.TubeGeometry(barCurve, 22, 0.042, 10, false), matPaintWhite);
    rollBar.castShadow = !isSoftwareGl;
    root.add(rollBar);
  } else {
    // Sculpted beveled ambulance rear cabin
    const ambGeo = new THREE.ExtrudeGeometry(
      (() => {
        const s = new THREE.Shape();
        s.moveTo(-0.38, 0);
        s.lineTo(0.38, 0);
        s.lineTo(0.35, 0.52);
        s.quadraticCurveTo(0, 0.58, -0.35, 0.52);
        s.closePath();
        return s;
      })(),
      { depth: 0.52, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.045, bevelSegments: 4 },
    );
    ambGeo.translate(0, 0.56, -0.66);
    const ambBack = new THREE.Mesh(ambGeo, matPaintWhite);
    ambBack.castShadow = !isSoftwareGl;
    root.add(ambBack);
  }

  // Glossy emergency LED lightbar
  const sirenLeft = new THREE.MeshStandardMaterial({
    color: isPolice ? 0x1a75ff : 0xff2929,
    emissive: isPolice ? 0x1466ff : 0xff1c1c,
    emissiveIntensity: 0.75,
    roughness: 0.1,
  });
  const sirenRight = new THREE.MeshStandardMaterial({
    color: 0xff2929,
    emissive: 0xff1c1c,
    emissiveIntensity: 0.75,
    roughness: 0.1,
  });
  const sirenY = isPolice ? 1.1 : 1.18;
  const sL = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.1, 8, 12), sirenLeft);
  sL.rotation.z = Math.PI / 2;
  sL.position.set(-0.17, sirenY, -0.42);
  const sMid = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.085, 0.12), matChrome);
  sMid.position.set(0, sirenY, -0.42);
  const sR = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.1, 8, 12), sirenRight);
  sR.rotation.z = Math.PI / 2;
  sR.position.set(0.17, sirenY, -0.42);
  root.add(sL, sMid, sR);

  // Dual LED headlights + crimson rear tail light clusters
  for (const sx of [-0.28, 0.28]) {
    const hlRing = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.015, 8, 16), matChrome);
    hlRing.position.set(sx, 0.42, 0.75);
    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.082, 12, 10), matHeadlight);
    hl.scale.set(1, 0.85, 0.35);
    hl.position.set(sx, 0.42, 0.75);

    const tl = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.08, 6, 8), matTailLight);
    tl.rotation.z = Math.PI / 2;
    tl.position.set(sx, 0.42, -0.76);
    root.add(hlRing, hl, tl);
  }

  // Treaded rubber tires + deep-dish metallic 5-spoke alloy rims
  const wheels: THREE.Mesh[] = [];
  const wheelCoords: Array<[number, number]> = [[-0.45, 0.44], [0.45, 0.44], [-0.45, -0.44], [0.45, -0.44]];
  for (const [wx, wz] of wheelCoords) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.195, 0.15, 22), matTire);
    w.rotation.z = Math.PI / 2;
    w.position.set(wx, 0.195, wz);
    w.castShadow = !isSoftwareGl;
    const rimOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.158, 18), matAlloy);
    const rimCore = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.165, 12), matChrome);
    w.add(rimOuter, rimCore);
    // 5 alloy spokes
    for (let sp = 0; sp < 5; sp++) {
      const a = (sp / 5) * Math.PI * 2;
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.162, 0.2), matDarkTrim);
      spoke.rotation.y = a;
      w.add(spoke);
    }
    root.add(w);
    wheels.push(w);
  }

  const hitbox = new THREE.Mesh(
    new THREE.BoxGeometry(1.18, 1.28, 1.72),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitbox.position.y = 0.64;
  hitbox.userData.interactable = { id, type: 'vehicle' as InteractableType, title: name, vehicleId: id };
  root.add(hitbox);

  return {
    id,
    name,
    root,
    wheels,
    sirenLeft,
    sirenRight,
    seatAnchor: new THREE.Vector3(0, 0.26, -0.04),
    hitbox,
  };
}

/**
 * Friendly Yard Critters (Butterfly & Green Frog) that cats playfully chase!
 */
export function buildYardCritters(): CritterBundle {
  const butterfly = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.015, 0.06, 4, 6),
    new THREE.MeshStandardMaterial({ color: 0x3b2d24, roughness: 0.7 }),
  );
  body.rotation.x = Math.PI / 2;
  const wingMat = new THREE.MeshStandardMaterial({
    color: 0xffd166,
    emissive: 0xffb703,
    emissiveIntensity: 0.18,
    roughness: 0.45,
    side: THREE.DoubleSide,
  });
  const wingGeo = new THREE.CircleGeometry(0.075, 10);
  const wL = new THREE.Mesh(wingGeo, wingMat);
  wL.position.set(-0.055, 0, 0);
  wL.rotation.x = -Math.PI / 2;
  const wR = new THREE.Mesh(wingGeo, wingMat);
  wR.position.set(0.055, 0, 0);
  wR.rotation.x = -Math.PI / 2;
  butterfly.add(body, wL, wR);
  butterfly.position.set(2.2, 0.55, 5.2);

  const frog = new THREE.Group();
  const frogMat = new THREE.MeshStandardMaterial({ color: 0x56ab2f, roughness: 0.5 });
  const fBody = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), frogMat);
  fBody.scale.set(1.1, 0.72, 1.2);
  fBody.position.y = 0.06;
  const fEyeL = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 8), new THREE.MeshStandardMaterial({ color: 0xffffff }));
  fEyeL.position.set(-0.045, 0.12, 0.06);
  const fEyeR = fEyeL.clone();
  fEyeR.position.x = 0.045;
  frog.add(fBody, fEyeL, fEyeR);
  frog.position.set(3.4, 0, -0.5);

  return { butterfly, butterflyWings: [wL, wR], frog };
}
