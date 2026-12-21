import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { SWORD_TIERS } from './constants';
import { AnimatedCharRig, clonePropModel, createAnimatedChar } from './modelLibrary';
import { getMonsterTextures, getWorldTextures, PbrTexSet } from './threeTextures';
import { CropPlot, Enemy, WorldProp } from './types';

// Unit scale: 1 world tile (TILE_SIZE = 48px) === 1.0 Three.js unit
export const UNIT_SCALE = 1 / 48;

const sharedBox = new RoundedBoxGeometry(1, 1, 1, 3, 0.14);
const sharedSphere = new THREE.SphereGeometry(1, 32, 24);
const sharedLowSphere = new THREE.SphereGeometry(1, 20, 16);
const sharedCyl = new THREE.CylinderGeometry(1, 1, 1, 24);
const sharedCone = new THREE.ConeGeometry(1, 1, 24);
const sharedOcta = new THREE.OctahedronGeometry(1, 1);
const sharedDodeca = new THREE.DodecahedronGeometry(1, 2);
const sharedTorus = new THREE.TorusGeometry(1, 0.25, 16, 36);

// --- Custom Sculpted Organic & Fantasy Geometries ---

function makeDisplacedSphere(radius: number, segs: number, amp: number, freq: number, sag = 0): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(radius, segs, Math.round(segs * 0.78));
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n =
      Math.sin(v.x * freq + 0.7) * Math.cos(v.y * freq * 1.15 - 0.3) * Math.sin(v.z * freq * 0.9 + 1.2) +
      Math.sin(v.x * freq * 2.1 - v.z * freq * 1.7) * 0.4;
    let disp = 1 + n * amp;
    if (sag > 0 && v.y < 0) {
      // Flatten underside and bulge lower flanks like heavy sagging jelly
      const flat = Math.min(1, -v.y / radius);
      v.y *= 1 - flat * sag * 0.7;
      disp += flat * sag * 0.35;
    }
    v.x *= disp;
    v.z *= disp;
    if (v.y >= 0) v.y *= 1 + n * amp * 0.65;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

function makeBatWingGeo(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.14);
  shape.quadraticCurveTo(0.28, 0.42, 0.62, 0.34);
  shape.quadraticCurveTo(0.84, 0.28, 0.96, 0.14);
  // Scalloped trailing membrane cutouts
  shape.quadraticCurveTo(0.76, 0.04, 0.72, -0.18);
  shape.quadraticCurveTo(0.54, -0.02, 0.44, -0.22);
  shape.quadraticCurveTo(0.28, -0.04, 0.16, -0.2);
  shape.quadraticCurveTo(0.08, -0.06, 0, -0.08);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.024, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 1 });
  geo.translate(0, 0, -0.012);
  return geo;
}

function makeScytheBladeGeo(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.06);
  shape.quadraticCurveTo(0.52, 0.22, 1.08, -0.18);
  shape.quadraticCurveTo(1.24, -0.32, 1.32, -0.58);
  shape.quadraticCurveTo(1.06, -0.28, 0.68, -0.14);
  shape.quadraticCurveTo(0.32, -0.04, 0, -0.06);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.045, bevelEnabled: true, bevelThickness: 0.018, bevelSize: 0.012, bevelSegments: 2 });
  geo.translate(0, 0, -0.022);
  return geo;
}

function makeMushroomCapGeo(): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector2(0.0, 0.36),
    new THREE.Vector2(0.18, 0.34),
    new THREE.Vector2(0.36, 0.24),
    new THREE.Vector2(0.49, 0.1),
    new THREE.Vector2(0.52, -0.02),
    new THREE.Vector2(0.42, -0.05),
    new THREE.Vector2(0.14, 0.0),
  ];
  return new THREE.LatheGeometry(pts, 20);
}

function makeCloakSkirtGeo(): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector2(0.18, 0.78),
    new THREE.Vector2(0.24, 0.62),
    new THREE.Vector2(0.28, 0.38),
    new THREE.Vector2(0.39, 0.12),
    new THREE.Vector2(0.44, 0.0),
  ];
  return new THREE.LatheGeometry(pts, 18);
}

function makeRippledCapeGeo(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(0.92, 1.36, 10, 14);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const drop = Math.max(0, 0.68 - y) / 1.36;
    const wave = Math.sin(x * 7.5) * 0.08 * drop + Math.cos(y * 4.2) * 0.05 * drop;
    pos.setZ(i, wave - drop * 0.28);
    // Taper shoulders slightly narrower than billowing tattered hem
    pos.setX(i, x * (0.72 + drop * 0.45));
  }
  geo.computeVertexNormals();
  return geo;
}

function makeBrambleVineGeo(phase: number): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 20; i++) {
    const t = i / 20;
    const a = t * Math.PI * 2.2 + phase;
    const r = 0.56 + Math.sin(t * Math.PI) * 0.08;
    const y = 0.12 + t * 0.58 + Math.sin(t * Math.PI * 3) * 0.05;
    pts.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, 32, 0.036, 7, false);
}

function makeRecurveBowGeo(): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.44, -0.06),
    new THREE.Vector3(0, -0.24, 0.14),
    new THREE.Vector3(0, 0, 0.18),
    new THREE.Vector3(0, 0.24, 0.14),
    new THREE.Vector3(0, 0.44, -0.06),
  ]);
  return new THREE.TubeGeometry(curve, 20, 0.026, 7, false);
}

function makeGnarledStaffGeo(): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.03, 0.35, -0.02),
    new THREE.Vector3(-0.04, 0.72, 0.03),
    new THREE.Vector3(0.05, 1.02, 0.04),
    new THREE.Vector3(-0.03, 1.24, 0.09),
  ]);
  return new THREE.TubeGeometry(curve, 22, 0.034, 8, false);
}

const slimeBodyGeo = makeDisplacedSphere(0.56, 26, 0.16, 4.6, 0.58);
const crabShellGeo = makeDisplacedSphere(0.52, 22, 0.18, 5.2, 0.45);
const rockChunkGeo = makeDisplacedSphere(1.0, 14, 0.2, 3.6, 0.1);
const batWingGeo = makeBatWingGeo();
const scytheBladeGeo = makeScytheBladeGeo();
const mushroomCapGeo = makeMushroomCapGeo();
const cloakSkirtGeo = makeCloakSkirtGeo();
const rippledCapeGeo = makeRippledCapeGeo();
const brambleVineA = makeBrambleVineGeo(0);
const brambleVineB = makeBrambleVineGeo(Math.PI * 0.9);
const recurveBowGeo = makeRecurveBowGeo();
const gnarledStaffGeo = makeGnarledStaffGeo();
const thinRingGeo = new THREE.RingGeometry(0.75, 1.0, 32);

function makeHeroScarfGeo(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(0.19, 0.56, 4, 8);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const drop = Math.max(0, 0.28 - y) / 0.56;
    pos.setZ(i, Math.sin(drop * Math.PI * 1.4) * 0.065 - drop * 0.14);
    pos.setX(i, x * (0.8 + drop * 0.45));
  }
  geo.computeVertexNormals();
  return geo;
}

function makeHeroBladeGeo(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.056, 0);
  shape.lineTo(0.056, 0);
  shape.lineTo(0.044, 0.72);
  shape.lineTo(0, 0.96);
  shape.lineTo(-0.044, 0.72);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  geo.rotateX(Math.PI / 2);
  geo.translate(0, 0.011, 0);
  return geo;
}

const heroScarfGeo = makeHeroScarfGeo();
const heroBladeGeo = makeHeroBladeGeo();

// --- Materials Helpers ---

function matPbr(
  tex: PbrTexSet,
  opts: {
    color?: THREE.ColorRepresentation;
    roughness?: number;
    metalness?: number;
    bumpScale?: number;
    emissive?: THREE.ColorRepresentation;
    emissiveIntensity?: number;
    side?: THREE.Side;
    transparent?: boolean;
    opacity?: number;
  } = {},
): THREE.MeshStandardMaterial {
  const nScale = opts.bumpScale ? opts.bumpScale * 14 : 0.9;
  return new THREE.MeshStandardMaterial({
    color: opts.color ?? 0xffffff,
    map: tex.map,
    normalMap: tex.normalMap,
    normalScale: tex.normalMap ? new THREE.Vector2(nScale, nScale) : undefined,
    bumpMap: tex.normalMap ? undefined : tex.bumpMap,
    bumpScale: opts.bumpScale ?? 0.06,
    emissiveMap: tex.emissiveMap,
    emissive: opts.emissive ?? (tex.emissiveMap ? 0xffffff : 0x000000),
    emissiveIntensity: opts.emissiveIntensity ?? (tex.emissiveMap ? 1.0 : 0),
    roughness: opts.roughness ?? 0.72,
    metalness: opts.metalness ?? 0.12,
    side: opts.side ?? THREE.FrontSide,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
  });
}

function matStd(
  color: THREE.ColorRepresentation,
  roughness = 0.62,
  metalness = 0.18,
  emissive: THREE.ColorRepresentation = 0x000000,
  emissiveIntensity = 0,
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    emissive,
    emissiveIntensity,
  });
}

function matPhys(
  color: THREE.ColorRepresentation,
  opts: {
    tex?: PbrTexSet;
    roughness?: number;
    metalness?: number;
    bumpScale?: number;
    clearcoat?: number;
    clearcoatRoughness?: number;
    transparent?: boolean;
    opacity?: number;
    emissive?: THREE.ColorRepresentation;
    emissiveIntensity?: number;
  } = {},
): THREE.MeshPhysicalMaterial {
  const nScale = opts.bumpScale ? opts.bumpScale * 14 : 0.85;
  return new THREE.MeshPhysicalMaterial({
    color,
    map: opts.tex?.map,
    normalMap: opts.tex?.normalMap,
    normalScale: opts.tex?.normalMap ? new THREE.Vector2(nScale, nScale) : undefined,
    bumpMap: opts.tex?.normalMap ? undefined : opts.tex?.bumpMap,
    bumpScale: opts.bumpScale ?? 0.055,
    emissiveMap: opts.tex?.emissiveMap,
    roughness: opts.roughness ?? 0.14,
    metalness: opts.metalness ?? 0,
    clearcoat: opts.clearcoat ?? 1.0,
    clearcoatRoughness: opts.clearcoatRoughness ?? 0.05,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0,
  });
}

function addPart(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  sx = 1,
  sy = 1,
  sz = 1,
  rx = 0,
  ry = 0,
  rz = 0,
  castShadow = true,
  receiveShadow = true,
  _outline = 0,
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  m.rotation.set(rx, ry, rz);
  m.castShadow = castShadow;
  m.receiveShadow = receiveShadow;
  parent.add(m);
  return m;
}

// --- Player Rig ---

export interface PlayerRig {
  root: THREE.Group;
  body: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  swordPivot: THREE.Group;
  scarfTail: THREE.Mesh;
  bladeMat: THREE.MeshStandardMaterial;
  armorTier: number;
  swordTier: number;
}

const ARMOR_PALETTES = [
  { tunic: 0x3b78b3, trim: 0xd9a84e, cape: 0xb8352f, metal: 0.25 },
  { tunic: 0x945230, trim: 0x61361a, cape: 0x9e322c, metal: 0.32 },
  { tunic: 0x7b90a3, trim: 0xf2c14e, cape: 0xa62634, metal: 0.72 },
  { tunic: 0x3a94c4, trim: 0xe3f9ff, cape: 0x265c96, metal: 0.78 },
  { tunic: 0x7a2520, trim: 0xffb845, cape: 0xd9451c, metal: 0.84 },
];

export function buildPlayer3D(armorTier: number, swordTier: number): PlayerRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const wTex = getWorldTextures();
  const arm = ARMOR_PALETTES[Math.min(armorTier, ARMOR_PALETTES.length - 1)];
  const swDef = SWORD_TIERS[Math.min(swordTier, SWORD_TIERS.length - 1)];
  const bladeHex = swDef.bladeColor ?? '#d0d9e0';

  const bootMat = matPbr(wTex.leather, { color: 0x6e472c, roughness: 0.72, bumpScale: 0.045 });
  const pantsMat = matPbr(wTex.wovenTunic, { color: 0x3b3530, roughness: 0.86, bumpScale: 0.03 });
  const tunicMat = matPbr(wTex.wovenTunic, { color: arm.tunic, roughness: 0.48, metalness: arm.metal, bumpScale: 0.035 });
  const trimMat = matPbr(wTex.forgedSteel, { color: arm.trim, roughness: 0.24, metalness: 0.85, bumpScale: 0.025, emissive: arm.trim, emissiveIntensity: 0.06 });
  const skinMat = matStd(0xf0c6a2, 0.68, 0.0);
  const hatMat = matPbr(wTex.thatch, { color: 0xebc26c, roughness: 0.82, bumpScale: 0.045 });
  const bandMat = matPbr(wTex.wovenTunic, { color: arm.cape, roughness: 0.68, bumpScale: 0.035, emissive: arm.cape, emissiveIntensity: 0.08, side: THREE.DoubleSide });
  const packMat = matPbr(wTex.leather, { color: 0x8f562e, roughness: 0.78, bumpScale: 0.05 });
  const bedrollMat = matPbr(wTex.wovenTunic, { color: 0x4f8c46, roughness: 0.88, bumpScale: 0.04 });
  const bladeMat = matPbr(wTex.forgedSteel, {
    color: bladeHex,
    roughness: 0.14,
    metalness: 0.94,
    bumpScale: 0.02,
    emissive: bladeHex,
    emissiveIntensity: swordTier >= 3 ? 0.85 : 0.22,
  });

  const leftLeg = addPart(body, sharedBox, pantsMat, -0.11, 0.2, 0, 0.12, 0.26, 0.13, 0, 0, 0, true, true, 0.045);
  addPart(leftLeg, sharedBox, bootMat, 0, -0.48, 0.09, 1.12, 0.4, 1.4, 0, 0, 0, true, true, 0.04);
  const rightLeg = addPart(body, sharedBox, pantsMat, 0.11, 0.2, 0, 0.12, 0.26, 0.13, 0, 0, 0, true, true, 0.045);
  addPart(rightLeg, sharedBox, bootMat, 0, -0.48, 0.09, 1.12, 0.4, 1.4, 0, 0, 0, true, true, 0.04);

  addPart(body, sharedCyl, tunicMat, 0, 0.46, 0, 0.2, 0.38, 0.17, 0, 0, 0, true, true, 0.04);
  addPart(body, sharedBox, bootMat, 0, 0.33, 0, 0.42, 0.08, 0.34);
  addPart(body, sharedBox, matStd(0xffd25e, 0.18, 0.92, 0xd49c24, 0.18), 0, 0.33, 0.18, 0.11, 0.11, 0.05);
  // Sculpted layered pauldrons
  addPart(body, sharedDodeca, trimMat, -0.25, 0.59, 0, 0.13, 0.1, 0.13, 0.2, 0.2, 0.3, true, true, 0.045);
  addPart(body, sharedDodeca, trimMat, 0.25, 0.59, 0, 0.13, 0.1, 0.13, 0.2, -0.2, -0.3, true, true, 0.045);

  // Adventurer leather pack & rolled blanket
  addPart(body, sharedBox, packMat, 0, 0.5, -0.21, 0.32, 0.32, 0.17, 0, 0, 0, true, true, 0.04);
  addPart(body, sharedCyl, bedrollMat, 0, 0.69, -0.23, 0.09, 0.36, 0.09, 0, 0, Math.PI / 2, true, true, 0.04);
  addPart(body, sharedBox, trimMat, 0, 0.5, -0.3, 0.1, 0.12, 0.04);

  // Sculpted wind-swept cloth scarf
  addPart(body, sharedTorus, bandMat, 0, 0.65, 0, 0.17, 0.17, 0.18, Math.PI / 2, 0, 0);
  const scarfTail = addPart(body, heroScarfGeo, bandMat, 0.04, 0.49, -0.31, 1.0, 1.0, 1.0, 0.56, 0.06, 0, true, true, 0);
  addPart(scarfTail, sharedBox, trimMat, 0, -0.26, -0.14, 0.2, 0.05, 0.03, 0, 0, 0, false, false);

  addPart(body, sharedSphere, skinMat, 0, 0.8, 0, 0.18, 0.185, 0.18, 0, 0, 0, true, true, 0.04);
  const eyeMat = matStd(0x140d0a, 0.1, 0.1);
  addPart(body, sharedSphere, eyeMat, -0.068, 0.81, 0.16, 0.03, 0.04, 0.02, 0, 0, 0, false, false);
  addPart(body, sharedSphere, eyeMat, 0.068, 0.81, 0.16, 0.03, 0.04, 0.02, 0, 0, 0, false, false);

  // Woven straw adventurer hat with cloth band
  addPart(body, sharedCyl, hatMat, 0, 0.93, 0, 0.39, 0.048, 0.39, -0.05, 0, 0, true, true, 0.035);
  addPart(body, sharedCyl, hatMat, 0, 1.02, 0, 0.195, 0.16, 0.195, -0.05, 0, 0, true, true, 0.04);
  addPart(body, sharedCyl, bandMat, 0, 0.97, 0, 0.205, 0.06, 0.205, -0.05, 0, 0);

  addPart(body, sharedCyl, tunicMat, -0.26, 0.46, 0.05, 0.07, 0.28, 0.07, -0.28, 0, 0.28, true, true, 0.045);

  const swordPivot = new THREE.Group();
  swordPivot.position.set(0.26, 0.49, 0.05);
  body.add(swordPivot);

  addPart(swordPivot, sharedCyl, tunicMat, 0.02, -0.05, 0.15, 0.072, 0.24, 0.072, Math.PI / 2 - 0.15, 0, 0, true, true, 0.04);
  const hiltMat = matPbr(wTex.leather, { color: 0x61391c, roughness: 0.72, bumpScale: 0.04 });
  const guardMat = matPbr(wTex.forgedSteel, {
    color: swordTier >= 3 ? 0xffd25e : 0xa37b4b,
    roughness: 0.2,
    metalness: 0.92,
    bumpScale: 0.03,
    emissive: swordTier >= 3 ? 0xd99b26 : 0x000000,
    emissiveIntensity: swordTier >= 3 ? 0.35 : 0,
  });
  addPart(swordPivot, sharedCyl, hiltMat, 0.02, -0.05, 0.29, 0.038, 0.2, 0.038, Math.PI / 2, 0, 0);
  // Pommel gem
  addPart(swordPivot, sharedOcta, matStd(swordTier >= 2 ? 0x66e3ff : 0xffb84a, 0.15, 0.2, swordTier >= 2 ? 0x3ec8ff : 0xff9224, 0.9), 0.02, -0.05, 0.18, 0.048, 0.048, 0.055, 0, 0, 0, false, false);
  // Swept crossguard
  addPart(swordPivot, sharedBox, guardMat, 0.02, -0.05, 0.39, 0.32, 0.068, 0.078);
  // Sculpted beveled blade + glowing fuller rune inlay
  addPart(swordPivot, heroBladeGeo, bladeMat, 0.02, -0.05, 0.4, 1.0, 1.0, 1.0, 0, 0, 0, true, true, 0.032);
  addPart(
    swordPivot,
    sharedBox,
    matStd(bladeHex, 0.1, 0.2, bladeHex, swordTier >= 2 ? 1.45 : 0.45),
    0.02,
    -0.028,
    0.76,
    0.024,
    0.012,
    0.58,
    0,
    0,
    0,
    false,
    false,
  );

  return { root, body, leftLeg, rightLeg, swordPivot, scarfTail, bladeMat, armorTier, swordTier };
}

// --- Enemies & Bosses (Sculpted PBR Realism + Dramatic FX) ---

export interface EnemyVisual {
  root: THREE.Group;
  body: THREE.Group;
  extra: THREE.Object3D[];
  baseMaterials: Array<{
    mat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial;
    origEmissive: THREE.Color;
    origIntensity: number;
  }>;
  hpBg?: THREE.Mesh;
  hpFill?: THREE.Mesh;
  kind: Enemy['kind'];
  animChar?: AnimatedCharRig;
}

function collectMaterials(root: THREE.Object3D): EnemyVisual['baseMaterials'] {
  const out: EnemyVisual['baseMaterials'] = [];
  const seen = new Set<THREE.Material>();
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const m = (obj as THREE.Mesh).material;
      if (m instanceof THREE.MeshStandardMaterial && !seen.has(m)) {
        seen.add(m);
        out.push({ mat: m, origEmissive: m.emissive.clone(), origIntensity: m.emissiveIntensity });
      }
    }
  });
  return out;
}

function buildSlime3D(
  e: Enemy,
  tex: PbrTexSet,
  boneTex: PbrTexSet,
  cfg: { core: number; edge: number; pustule: number; eye: number; isKing?: boolean },
): { root: THREE.Group; body: THREE.Group; extra: THREE.Object3D[] } {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const extra: THREE.Object3D[] = [];
  const s = e.isBoss ? 2.08 : 0.96;
  body.scale.setScalar(s);

  // Sprawling glossy wet ooze puddle + splattered droplets
  const puddleMat = matPhys(cfg.edge, {
    tex,
    roughness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    transparent: true,
    opacity: 0.85,
  });
  addPart(root, sharedCyl, puddleMat, 0, 0.014, 0, 0.74 * s, 0.022, 0.68 * s, 0, 0, 0, false, true);
  for (let i = 0; i < (e.isBoss ? 9 : 5); i++) {
    const a = i * 0.95 + e.id;
    const dist = (0.76 + (i % 3) * 0.14) * s;
    addPart(root, rockChunkGeo, puddleMat, Math.cos(a) * dist, 0.02, Math.sin(a) * dist, 0.12 * s, 0.03 * s, 0.095 * s, 0, a, 0, false, true);
  }

  // Organic vertex-displaced veiny wet gelatin outer shell
  const gooMat = matPhys(0xffffff, {
    tex,
    roughness: 0.07,
    bumpScale: 0.065,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    transparent: true,
    opacity: 0.83,
    emissive: cfg.core,
    emissiveIntensity: 0.24,
  });
  const coreMat = matStd(cfg.core, 0.22, 0, cfg.core, 0.95);
  const darkSludge = matStd(cfg.edge, 0.18, 0.08);
  const pustuleMat = matPhys(cfg.pustule, {
    roughness: 0.08,
    clearcoat: 1.0,
    emissive: cfg.pustule,
    emissiveIntensity: 0.55,
  });
  const boneMat = matPbr(boneTex, { roughness: 0.78, bumpScale: 0.04 });

  // Displaced sagging organic gelatin mass (NO smooth egg!)
  const mainBlob = addPart(body, slimeBodyGeo, gooMat, 0, 0.34, 0, 1.02, 0.88, 0.96, 0, e.id * 0.8, 0, true, true, 0.035);
  mainBlob.renderOrder = 3;
  // Sagging secondary ooze lobes bulging off flanks
  addPart(body, rockChunkGeo, gooMat, -0.34, 0.24, 0.18, 0.27, 0.24, 0.25, 0.4, 0.2, 0.5, true, true).renderOrder = 3;
  addPart(body, rockChunkGeo, gooMat, 0.36, 0.26, -0.1, 0.26, 0.26, 0.28, -0.2, 0.7, -0.4, true, true).renderOrder = 3;
  addPart(body, rockChunkGeo, gooMat, 0.04, 0.54, -0.08, 0.3, 0.22, 0.27, 0.3, 1.2, 0, true, true).renderOrder = 3;

  // Inner murky glowing bile heart + suspended half-digested femur bone & human skull!
  addPart(body, sharedLowSphere, coreMat, 0, 0.32, 0, 0.22, 0.18, 0.2, 0, 0, 0, false, false);
  const boneGroup = new THREE.Group();
  boneGroup.position.set(-0.2, 0.31, 0.06);
  boneGroup.rotation.set(0.3, 0.4, -0.6);
  addPart(boneGroup, sharedCyl, boneMat, 0, 0, 0, 0.032, 0.3, 0.032, 0, 0, 0, false, false);
  addPart(boneGroup, sharedLowSphere, boneMat, -0.02, 0.15, 0, 0.044, 0.042, 0.042, 0, 0, 0, false, false);
  addPart(boneGroup, sharedLowSphere, boneMat, 0.02, 0.15, 0, 0.044, 0.042, 0.042, 0, 0, 0, false, false);
  addPart(boneGroup, sharedLowSphere, boneMat, -0.02, -0.15, 0, 0.044, 0.042, 0.042, 0, 0, 0, false, false);
  addPart(boneGroup, sharedLowSphere, boneMat, 0.02, -0.15, 0, 0.044, 0.042, 0.042, 0, 0, 0, false, false);
  body.add(boneGroup);
  extra.push(boneGroup);

  const skull = new THREE.Group();
  skull.position.set(0.21, 0.32, 0.11);
  skull.rotation.set(0.15, -0.35, 0.25);
  addPart(skull, sharedLowSphere, boneMat, 0, 0.02, 0, 0.105, 0.105, 0.1, 0, 0, 0, false, false);
  addPart(skull, sharedBox, boneMat, 0, -0.07, 0.04, 0.1, 0.06, 0.08, 0, 0, 0, false, false);
  addPart(skull, sharedBox, darkSludge, -0.038, 0.02, 0.088, 0.034, 0.038, 0.025, 0, 0, 0, false, false);
  addPart(skull, sharedBox, darkSludge, 0.038, 0.02, 0.088, 0.034, 0.038, 0.025, 0, 0, 0, false, false);
  body.add(skull);
  extra.push(skull);

  // Swollen pulsing pustules / blisters
  for (const [px, py, pz, pr] of [
    [-0.4, 0.54, 0.2, 0.11],
    [0.44, 0.46, 0.16, 0.1],
    [-0.18, 0.68, -0.18, 0.095],
    [0.24, 0.64, -0.22, 0.09],
    [0.08, 0.6, 0.34, 0.085],
    [-0.28, 0.36, 0.36, 0.07],
  ]) {
    const pust = addPart(body, sharedLowSphere, pustuleMat, px, py, pz, pr, pr * 0.85, pr);
    extra.push(pust);
  }

  // Long thick viscous hanging slime tendrils
  for (const [dx, dy, dz, len] of [
    [-0.48, 0.16, 0.18, 0.32],
    [0.46, 0.18, 0.14, 0.28],
    [0.22, 0.14, 0.42, 0.26],
    [-0.22, 0.12, 0.44, 0.22],
  ]) {
    addPart(body, sharedCone, gooMat, dx, dy, dz, 0.068, len, 0.068, Math.PI, 0, 0);
  }

  // Mismatched bloodshot protruding eyeballs
  const scleraMat = matPhys(0xf4f2d0, { roughness: 0.08, clearcoat: 1.0, emissive: 0x3b2c0a, emissiveIntensity: 0.1 });
  const pupilMat = matStd(0x140b0e, 0.08, 0.0, cfg.eye, 1.15);
  addPart(body, sharedSphere, scleraMat, -0.18, 0.44, 0.46, 0.105, 0.11, 0.09, 0, 0, 0, true, true, 0.045);
  addPart(body, sharedSphere, pupilMat, -0.16, 0.44, 0.54, 0.036, 0.042, 0.025, 0, 0, 0, false, false);
  addPart(body, sharedSphere, scleraMat, 0.19, 0.4, 0.45, 0.085, 0.09, 0.08, 0, 0, 0, true, true, 0.045);
  addPart(body, sharedSphere, pupilMat, 0.2, 0.4, 0.52, 0.04, 0.04, 0.025, 0, 0, 0, false, false);

  // Gaping drooling maw with jagged bone teeth & hanging slime strands
  addPart(body, sharedSphere, darkSludge, 0.01, 0.22, 0.47, 0.2, 0.085, 0.08);
  for (const tx of [-0.1, -0.03, 0.04, 0.11]) {
    addPart(body, sharedCone, boneMat, tx, 0.26, 0.53, 0.022, 0.055, 0.022, Math.PI, 0, 0, false, false);
  }
  addPart(body, sharedCyl, gooMat, -0.06, 0.12, 0.52, 0.026, 0.2, 0.026, 0.12, 0, 0, false, false);
  addPart(body, sharedLowSphere, gooMat, -0.06, 0.02, 0.53, 0.044, 0.052, 0.044, 0, 0, 0, false, false);

  // King Bramble Slime: curved spiraling thorny vines, ornate tarnished crown, trapped sword & pouring sludge!
  if (cfg.isKing) {
    const vineMat = matStd(0x1e3814, 0.86, 0.05);
    const crownMat = matStd(0xe0ad34, 0.28, 0.9, 0x6b4506, 0.2);
    const rubyMat = matPhys(0xff2e2e, { roughness: 0.05, clearcoat: 1.0, emissive: 0xa61212, emissiveIntensity: 0.85 });
    const emeraldMat = matPhys(0x4dff70, { roughness: 0.05, clearcoat: 1.0, emissive: 0x168a32, emissiveIntensity: 0.7 });

    addPart(body, brambleVineA, vineMat, 0, 0, 0, 1, 1, 1, 0, 0, 0, true, true, 0.04);
    addPart(body, brambleVineB, vineMat, 0, 0, 0, 1.02, 0.92, 1.02, 0.1, 0.4, -0.08, true, true, 0.04);
    // Sharp bramble thorns jutting off vines
    for (let i = 0; i < 8; i++) {
      const a = i * 0.78;
      addPart(body, sharedCone, matStd(0x14240d, 0.8, 0.1), Math.cos(a) * 0.62, 0.26 + (i % 3) * 0.14, Math.sin(a) * 0.62, 0.032, 0.14, 0.032, Math.sin(a) * 0.8, 0, -Math.cos(a) * 0.8);
    }

    const cy = 0.74;
    addPart(body, sharedCyl, crownMat, 0, cy, 0, 0.3, 0.14, 0.3, 0, 0, -0.1, true, true, 0.035);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      addPart(body, sharedCone, crownMat, Math.cos(a) * 0.28, cy + 0.16, Math.sin(a) * 0.28, 0.075, 0.23, 0.075, 0, 0, -0.1, true, true, 0.04);
    }
    addPart(body, sharedOcta, rubyMat, 0, cy + 0.02, 0.31, 0.064, 0.086, 0.042);
    addPart(body, sharedOcta, emeraldMat, -0.2, cy + 0.02, 0.23, 0.044, 0.058, 0.032);
    addPart(body, sharedOcta, emeraldMat, 0.2, cy + 0.02, 0.23, 0.044, 0.058, 0.032);

    // Embedded rusted broadsword stuck inside its gelatinous belly
    const swordGroup = new THREE.Group();
    swordGroup.position.set(-0.04, 0.36, 0.06);
    swordGroup.rotation.set(0.18, 0.3, -0.58);
    addPart(swordGroup, sharedBox, matStd(0xb8c8d4, 0.24, 0.9), 0, 0, 0, 0.065, 0.56, 0.026, 0, 0, 0, false, false);
    addPart(swordGroup, sharedBox, matStd(0x6e502e, 0.6, 0.4), 0, 0.26, 0, 0.2, 0.045, 0.045, 0, 0, 0, false, false);
    body.add(swordGroup);
    extra.push(swordGroup);

    // Thick pouring slime streams over the crown rim
    for (const dx of [-0.16, -0.02, 0.14]) {
      addPart(body, sharedCone, gooMat, dx, cy - 0.12, 0.29, 0.046, 0.28, 0.046, Math.PI, 0, 0);
    }
  }

  return { root, body, extra };
}

export function buildEnemy3D(e: Enemy): EnemyVisual {
  const texs = getMonsterTextures();
  let built: { root: THREE.Group; body: THREE.Group; extra: THREE.Object3D[]; animChar?: AnimatedCharRig };

  switch (e.kind) {
    case 'SLIME_GREEN':
    case 'SLIME_FROST':
    case 'SLIME_MAGMA': {
      const cfg =
        e.kind === 'SLIME_FROST'
          ? { tint: 0x6ce2ff, emissive: 0x1678a8, edge: 0x132c40 }
          : e.kind === 'SLIME_MAGMA'
          ? { tint: 0xff8c2e, emissive: 0xb82e09, edge: 0x451109 }
          : { tint: 0x94f046, emissive: 0x2c7814, edge: 0x1a3812 };
      const rig = createAnimatedChar('slime', 0.92, {
        tintHex: cfg.tint,
        emissiveHex: cfg.emissive,
        emissiveIntensity: 0.34,
        roughness: 0.16,
        metalness: 0.04,
      });
      if (rig) {
        const root = new THREE.Group();
        const body = new THREE.Group();
        body.add(rig.root);
        root.add(body);
        const puddleMat = matPhys(cfg.edge, {
          roughness: 0.06,
          clearcoat: 1.0,
          transparent: true,
          opacity: 0.72,
        });
        addPart(root, sharedCyl, puddleMat, 0, 0.014, 0, 0.66, 0.02, 0.62, 0, 0, 0, false, true);
        built = { root, body, extra: [], animChar: rig };
        break;
      }
      if (e.kind === 'SLIME_FROST') {
        built = buildSlime3D(e, texs.slimeFrost, texs.bone, { core: 0x99f0ff, edge: 0x132c40, pustule: 0x8ae8ff, eye: 0x7af2ff });
      } else if (e.kind === 'SLIME_MAGMA') {
        built = buildSlime3D(e, texs.slimeMagma, texs.bone, { core: 0xffc838, edge: 0x451109, pustule: 0xff8c1a, eye: 0xffe44d });
      } else {
        built = buildSlime3D(e, texs.slimeGreen, texs.bone, { core: 0xc2ff4a, edge: 0x1a3812, pustule: 0xd9e838, eye: 0xdcff59 });
      }
      break;
    }
    case 'BOSS_SLIME_KING': {
      const rig = createAnimatedChar('maw_gooey', 2.45, {
        tintHex: 0x94ff47,
        emissiveHex: 0x2f8c12,
        emissiveIntensity: 0.35,
        roughness: 0.18,
      });
      if (rig) {
        const root = new THREE.Group();
        const body = new THREE.Group();
        body.add(rig.root);
        root.add(body);
        addPart(root, thinRingGeo, matStd(0xa3ff54, 0.2, 0, 0x6ce826, 1.15), 0, 0.03, 0, 1.75, 1.75, 1, -Math.PI / 2, 0, 0, false, false);
        const vineMat = matStd(0x213d16, 0.8, 0.05);
        addPart(body, brambleVineA, vineMat, 0, 0.1, 0, 1.9, 1.7, 1.9);
        addPart(body, brambleVineB, vineMat, 0, 0.1, 0, 1.95, 1.6, 1.95, 0.08, 0.5, -0.06);
        const crownMat = matStd(0xe8b538, 0.24, 0.9, 0x704908, 0.25);
        const rubyMat = matPhys(0xff2e2e, { roughness: 0.05, clearcoat: 1.0, emissive: 0xa61212, emissiveIntensity: 0.85 });
        const crown = new THREE.Group();
        crown.position.set(0, 2.38, 0);
        addPart(crown, sharedCyl, crownMat, 0, 0, 0, 0.44, 0.22, 0.44, 0, 0, -0.08);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          addPart(crown, sharedCone, crownMat, Math.cos(a) * 0.4, 0.22, Math.sin(a) * 0.4, 0.11, 0.34, 0.11, 0, 0, -0.08);
        }
        addPart(crown, sharedOcta, rubyMat, 0, 0.04, 0.45, 0.09, 0.12, 0.06, 0, 0, 0, false, false);
        body.add(crown);
        built = { root, body, extra: [crown], animChar: rig };
        break;
      }
      built = buildSlime3D(e, texs.slimeKing, texs.bone, { core: 0xd6ff4a, edge: 0x14330c, pustule: 0xebe036, eye: 0xffe842, isKing: true });
      break;
    }
    case 'BAT': {
      // Sculpted terrifying cave bat with scalloped extruded leather wing membranes!
      const root = new THREE.Group();
      const body = new THREE.Group();
      body.position.y = 0.78;
      root.add(body);
      const furMat = matStd(0x2d1c3d, 0.92, 0.04);
      const wingMemMat = matPbr(texs.batWing, { roughness: 0.62, bumpScale: 0.05, side: THREE.DoubleSide });
      const boneMat = matPbr(texs.bone, { roughness: 0.72 });
      const eyeMat = matStd(0xff3838, 0.08, 0, 0xff1e1e, 1.85);

      // Lean arched torso + chest ruff + fanged snout
      addPart(body, rockChunkGeo, furMat, 0, 0, 0, 0.2, 0.25, 0.22, 0.35, 0, 0, true, true, 0.04);
      addPart(body, sharedSphere, matStd(0x4a2f5e, 0.95, 0), 0, 0.06, 0.09, 0.16, 0.14, 0.15);
      addPart(body, sharedBox, furMat, 0, 0.06, 0.24, 0.12, 0.09, 0.12, 0.1, 0, 0);
      // Fangs & glowing predator eyes
      addPart(body, sharedCone, boneMat, -0.036, 0.0, 0.29, 0.016, 0.055, 0.016, Math.PI, 0, 0, false, false);
      addPart(body, sharedCone, boneMat, 0.036, 0.0, 0.29, 0.016, 0.055, 0.016, Math.PI, 0, 0, false, false);
      addPart(body, sharedSphere, eyeMat, -0.075, 0.1, 0.21, 0.038, 0.038, 0.025, 0, 0, 0, false, false);
      addPart(body, sharedSphere, eyeMat, 0.075, 0.1, 0.21, 0.038, 0.038, 0.025, 0, 0, 0, false, false);
      // Tall notched pointed ears
      addPart(body, sharedCone, furMat, -0.12, 0.28, 0.04, 0.065, 0.24, 0.05, 0.2, 0, 0.34, true, true, 0.04);
      addPart(body, sharedCone, furMat, 0.12, 0.28, 0.04, 0.065, 0.24, 0.05, 0.2, 0, -0.34, true, true, 0.04);

      // Articulated scalloped bat wings with bony upper strut
      const wingL = new THREE.Group();
      wingL.position.set(-0.14, 0.06, 0.02);
      addPart(wingL, batWingGeo, wingMemMat, -0.02, 0, 0, -0.92, 0.92, 1.0, -0.25, 0, 0, true, true);
      addPart(wingL, sharedCyl, boneMat, -0.34, 0.24, 0.06, 0.022, 0.68, 0.022, 0, 0, 1.24);

      const wingR = new THREE.Group();
      wingR.position.set(0.14, 0.06, 0.02);
      addPart(wingR, batWingGeo, wingMemMat, 0.02, 0, 0, 0.92, 0.92, 1.0, -0.25, 0, 0, true, true);
      addPart(wingR, sharedCyl, boneMat, 0.34, 0.24, 0.06, 0.022, 0.68, 0.022, 0, 0, -1.24);

      body.add(wingL, wingR);
      built = { root, body, extra: [wingL, wingR] };
      break;
    }
    case 'ROCK_CRAB': {
      // Craggy mossy boulder crab with jointed chitin legs & snapping pincer claws!
      const root = new THREE.Group();
      const body = new THREE.Group();
      root.add(body);
      const rockMat = matPbr(texs.mossyRock, { roughness: 0.92, bumpScale: 0.1 });
      const chitinMat = matPbr(texs.chitin, { roughness: 0.38, metalness: 0.18, bumpScale: 0.06 });
      const crystalMat = matStd(0x7be0ff, 0.14, 0.5, 0x38a8d9, 0.65);
      const eyeMat = matStd(0xffa838, 0.08, 0, 0xff5a12, 1.65);

      // Rugged displaced boulder carapace + crystal/moss outcrops
      addPart(body, crabShellGeo, rockMat, 0, 0.44, 0, 1.08, 0.9, 0.94, 0.08, 0.3, 0, true, true, 0.03);
      addPart(body, sharedOcta, crystalMat, -0.24, 0.72, -0.14, 0.1, 0.2, 0.1, -0.2, 0.4, 0.35);
      addPart(body, sharedOcta, crystalMat, -0.12, 0.68, -0.22, 0.075, 0.14, 0.075, -0.35, 0.2, 0.15);
      // Glowing eyestalks peeking under rocky overhang
      for (const side of [-1, 1]) {
        addPart(body, sharedCyl, chitinMat, side * 0.16, 0.3, 0.42, 0.032, 0.16, 0.032, 0.7, 0, 0);
        addPart(body, sharedSphere, eyeMat, side * 0.16, 0.34, 0.49, 0.052, 0.052, 0.042, 0, 0, 0, false, false);
      }

      // 6 Multi-segment jointed chitin legs
      for (const dir of [-1, 1]) {
        for (let i = -1; i <= 1; i++) {
          const z = i * 0.24;
          const thigh = addPart(body, sharedCyl, chitinMat, dir * 0.46, 0.24, z, 0.048, 0.34, 0.048, 0, 0, -dir * 0.95);
          addPart(thigh, sharedCone, chitinMat, 0, -0.26, 0, 0.045, 0.32, 0.045, Math.PI, 0, -dir * 0.55);
        }
        // Oversized articulated snapping pincer claw (upper + lower jaw)
        const arm = new THREE.Group();
        arm.position.set(dir * 0.48, 0.24, 0.36);
        addPart(arm, sharedCyl, chitinMat, 0, 0, 0.12, 0.075, 0.28, 0.075, Math.PI / 2, 0, -dir * 0.25);
        addPart(arm, rockChunkGeo, chitinMat, dir * 0.06, 0.04, 0.3, 0.18, 0.12, 0.22, 0, 0, 0, true, true, 0.035);
        addPart(arm, sharedCone, chitinMat, dir * 0.04, 0.09, 0.52, 0.07, 0.24, 0.06, Math.PI / 2 - 0.15, 0, 0);
        addPart(arm, sharedCone, chitinMat, dir * 0.06, -0.02, 0.48, 0.05, 0.18, 0.05, Math.PI / 2 + 0.25, 0, 0);
        body.add(arm);
      }
      built = { root, body, extra: [] };
      break;
    }
    case 'ARCHER': {
      // Real rigged CC0 hooded Rogue archer model with skeletal animations (clean 1H Crossbow setup)
      const rig = createAnimatedChar('rogue', 1.48, {
        hideNodes: ['2H_Crossbow', 'Knife', 'Knife_Offhand', 'Throwable'],
      });
      if (rig) {
        built = { root: rig.root, body: rig.root, extra: [], animChar: rig };
        break;
      }
      // Undead hooded skeleton ranger with recurve bow, arrow & quiver!
      const root = new THREE.Group();
      const body = new THREE.Group();
      root.add(body);
      const cloakMat = matPbr(texs.cloakDark, { roughness: 0.86, bumpScale: 0.04, side: THREE.DoubleSide });
      const boneMat = matPbr(texs.bone, { roughness: 0.72, bumpScale: 0.04 });
      const eyeMat = matStd(0xffa438, 0.06, 0, 0xff6d12, 1.9);
      const woodMat = matStd(0x6e3d1d, 0.68, 0.12);
      const arrowGlow = matStd(0xffe07a, 0.06, 0, 0xffaa2b, 1.6);

      addPart(body, cloakSkirtGeo, cloakMat, 0, 0.0, 0, 0.94, 1.05, 0.88, 0, 0, 0, true, true, 0.03);
      // Exposed ribcage peeking through tattered cloak
      for (const ry of [0.5, 0.58, 0.66]) {
        addPart(body, sharedBox, boneMat, 0, ry, 0.18, 0.22, 0.035, 0.08);
      }
      // Deep hooded cowl + detailed skull face
      addPart(body, sharedDodeca, cloakMat, 0, 0.92, -0.04, 0.26, 0.27, 0.26, 0, 0, 0, true, true, 0.035);
      addPart(body, sharedSphere, boneMat, 0, 0.89, 0.09, 0.145, 0.165, 0.14);
      addPart(body, sharedBox, boneMat, 0, 0.77, 0.14, 0.11, 0.065, 0.09);
      addPart(body, sharedBox, matStd(0x0c070a, 0.95, 0), -0.055, 0.91, 0.22, 0.045, 0.048, 0.03, 0, 0, 0, false, false);
      addPart(body, sharedBox, matStd(0x0c070a, 0.95, 0), 0.055, 0.91, 0.22, 0.045, 0.048, 0.03, 0, 0, 0, false, false);
      addPart(body, sharedSphere, eyeMat, -0.055, 0.91, 0.235, 0.024, 0.024, 0.02, 0, 0, 0, false, false);
      addPart(body, sharedSphere, eyeMat, 0.055, 0.91, 0.235, 0.024, 0.024, 0.02, 0, 0, 0, false, false);
      // Leather quiver on back
      addPart(body, sharedCyl, woodMat, -0.14, 0.76, -0.22, 0.075, 0.44, 0.075, 0.15, 0, 0.28);
      // Curved recurve bow + taut string + nocked glowing arrow
      const bowGroup = new THREE.Group();
      bowGroup.position.set(0.28, 0.62, 0.26);
      addPart(bowGroup, recurveBowGeo, woodMat, 0, 0, 0, 1, 1, 1, 0, 0, 0, true, true, 0.035);
      addPart(bowGroup, sharedCyl, matStd(0xdcd6c8, 0.5, 0), 0, 0, -0.06, 0.008, 0.86, 0.008, 0, 0, 0, false, false);
      addPart(bowGroup, sharedCyl, arrowGlow, 0, 0, 0.18, 0.014, 0.58, 0.014, Math.PI / 2, 0, 0, false, false);
      body.add(bowGroup);
      built = { root, body, extra: [] };
      break;
    }
    case 'SHAMAN': {
      // Real rigged CC0 arcane Mage model with skeletal animations (clean Staff + Spellbook setup)
      const rig = createAnimatedChar('mage', 1.52, {
        hideNodes: ['1H_Wand', 'Spellbook_open'],
      });
      if (rig) {
        built = { root: rig.root, body: rig.root, extra: [], animChar: rig };
        break;
      }
      // Gnarled mushroom witch-doctor cultist with fluted cap, gnarled root staff & caged spore lantern!
      const root = new THREE.Group();
      const body = new THREE.Group();
      root.add(body);
      const robeMat = matPbr(texs.cloakShaman, { roughness: 0.88, bumpScale: 0.05, side: THREE.DoubleSide });
      const capMat = matPbr(texs.mushroomCap, { roughness: 0.46, bumpScale: 0.08 });
      const gillMat = matStd(0xede0c2, 0.9, 0.0);
      const boneMat = matPbr(texs.bone, { roughness: 0.72 });
      const staffMat = matStd(0x4a2f1a, 0.88, 0.05);
      const orbMat = matPhys(0x88ff6e, { roughness: 0.08, clearcoat: 1.0, emissive: 0x50e838, emissiveIntensity: 1.65 });

      addPart(body, cloakSkirtGeo, robeMat, 0, 0, 0, 0.96, 1.05, 0.96, 0, 0, 0, true, true, 0.03);
      // Bone necklace charm
      addPart(body, sharedTorus, boneMat, 0, 0.72, 0.06, 0.2, 0.18, 0.06, Math.PI / 2 + 0.35, 0, 0);
      // Pale fungal stem face + glowing emerald eyes beneath overhanging cap
      addPart(body, sharedCyl, gillMat, 0, 0.82, 0.03, 0.15, 0.26, 0.14);
      addPart(body, sharedSphere, orbMat, -0.055, 0.84, 0.16, 0.028, 0.028, 0.02, 0, 0, 0, false, false);
      addPart(body, sharedSphere, orbMat, 0.055, 0.84, 0.16, 0.028, 0.028, 0.02, 0, 0, 0, false, false);
      // Sculpted fluted toadstool umbrella cap
      addPart(body, mushroomCapGeo, capMat, 0, 0.9, 0, 1.0, 1.0, 1.0, -0.1, 0, 0.08, true, true, 0.03);
      // Crooked gnarled root staff + orbiting glowing spore lantern
      addPart(body, gnarledStaffGeo, staffMat, 0.38, 0.0, 0.1, 1, 1, 1, 0, 0, 0, true, true, 0.035);
      const orb = new THREE.Group();
      orb.position.set(0.35, 1.32, 0.2);
      addPart(orb, sharedOcta, orbMat, 0, 0, 0, 0.12, 0.17, 0.12, 0, 0, 0, false, false);
      addPart(orb, sharedTorus, matStd(0x3a2e26, 0.4, 0.75), 0, 0, 0, 0.18, 0.18, 0.04, 0.4, 0.4, 0, false, false);
      body.add(orb);
      built = { root, body, extra: [orb] };
      break;
    }
    case 'BOSS_FROST_WARDEN': {
      // Rigged CC0 Skeleton Warrior Lich Boss with glacial armor tint & attached frost scythe!
      const rig = createAnimatedChar('skeleton_warrior', 2.42, {
        tintHex: 0x8ce2ff,
        emissiveHex: 0x1882c4,
        emissiveIntensity: 0.42,
        metalness: 0.45,
        roughness: 0.34,
      });
      if (rig) {
        const root = new THREE.Group();
        const body = new THREE.Group();
        body.add(rig.root);
        root.add(body);
        const armorMat = matPbr(texs.glacialIce, { roughness: 0.18, metalness: 0.65, bumpScale: 0.08, emissive: 0x2ec2ff, emissiveIntensity: 0.72 });
        const darkSteel = matStd(0x1b2c40, 0.25, 0.9);
        const coreMat = matStd(0xe8fdff, 0.06, 0, 0x5be8ff, 2.0);
        addPart(root, thinRingGeo, matStd(0x62e2ff, 0.2, 0, 0x3fcfff, 1.15), 0, 0.03, 0, 1.7, 1.7, 1, -Math.PI / 2, 0, 0, false, false);
        const handSlot = rig.inner.getObjectByName('handslot.r');
        const scythe = new THREE.Group();
        addPart(scythe, sharedCyl, darkSteel, 0, 0.55, 0, 0.045, 2.05, 0.045, 0, 0, 0);
        addPart(scythe, scytheBladeGeo, armorMat, -0.04, 1.48, 0.08, 0.9, 0.92, 1.0, 0, 0.1, -0.08);
        addPart(scythe, sharedOcta, coreMat, -0.02, 1.48, 0.1, 0.11, 0.15, 0.08, 0, 0, 0, false, false);
        if (handSlot) {
          scythe.rotation.set(0, Math.PI / 2, 0);
          scythe.position.set(0, 0.03, 0);
          handSlot.add(scythe);
        } else {
          scythe.position.set(0.68, 0.85, 0.25);
          body.add(scythe);
        }
        built = { root, body, extra: [], animChar: rig };
        break;
      }
      // Towering glacial lich-knight boss with faceted PBR ice-crystal armor, rippling cape & curved crescent scythe!
      const root = new THREE.Group();
      const body = new THREE.Group();
      body.scale.setScalar(1.52);
      root.add(body);
      const armorMat = matPbr(texs.glacialIce, { roughness: 0.22, metalness: 0.58, bumpScale: 0.08, emissive: 0x1ea8e8, emissiveIntensity: 0.55 });
      const darkSteel = matStd(0x1b2c40, 0.28, 0.88);
      const capeMat = matPbr(texs.cloakFrost, { roughness: 0.82, bumpScale: 0.04, side: THREE.DoubleSide });
      const coreMat = matStd(0xe8fdff, 0.06, 0, 0x5be8ff, 2.0);

      // Frost aura ring etched on floor under boss
      addPart(root, thinRingGeo, matStd(0x62e2ff, 0.2, 0, 0x3fcfff, 1.1), 0, 0.03, 0, 1.65, 1.65, 1, -Math.PI / 2, 0, 0, false, false);

      // Rippling wind-swept royal navy cape
      addPart(body, rippledCapeGeo, capeMat, 0, 0.74, -0.32, 1.0, 1.0, 1.0, 0.1, 0, 0, true, true);
      // Armored greaves & waist tassets
      for (const side of [-1, 1]) {
        addPart(body, sharedBox, darkSteel, side * 0.2, 0.26, 0, 0.19, 0.52, 0.22, 0, 0, 0, true, true, 0.035);
        addPart(body, sharedCone, armorMat, side * 0.2, 0.44, 0.12, 0.08, 0.2, 0.08, 0.3, 0, 0);
      }
      // Sculpted layered glacial cuirass + glowing frost heart fissure
      addPart(body, sharedCyl, armorMat, 0, 0.82, 0, 0.38, 0.8, 0.29, 0, 0, 0, true, true, 0.03);
      addPart(body, sharedBox, darkSteel, 0, 0.52, 0, 0.62, 0.2, 0.44);
      addPart(body, sharedOcta, coreMat, 0, 0.86, 0.28, 0.16, 0.26, 0.08, 0, 0, 0, false, false);
      // Massive spiked crystalline pauldrons
      for (const dir of [-1, 1]) {
        addPart(body, rockChunkGeo, armorMat, dir * 0.46, 1.1, 0, 0.24, 0.18, 0.22, 0, 0, -dir * 0.2, true, true, 0.035);
        addPart(body, sharedCone, armorMat, dir * 0.58, 1.32, -0.02, 0.11, 0.48, 0.11, 0, 0, -dir * 0.45, true, true, 0.03);
        addPart(body, sharedCone, coreMat, dir * 0.44, 1.36, -0.08, 0.065, 0.36, 0.065, -0.2, 0, -dir * 0.22, false, false);
        // Articulated gauntleted arms
        addPart(body, sharedCyl, darkSteel, dir * 0.48, 0.78, 0.08, 0.09, 0.52, 0.09, 0.22, 0, -dir * 0.15);
      }
      // Horned ice-crown helm + shadowy visor + piercing cyan eyes
      addPart(body, sharedDodeca, darkSteel, 0, 1.38, 0, 0.25, 0.28, 0.25, 0, 0, 0, true, true, 0.035);
      addPart(body, sharedBox, matStd(0x060b14, 0.96, 0), 0, 1.36, 0.2, 0.22, 0.18, 0.09);
      addPart(body, sharedBox, coreMat, -0.065, 1.39, 0.255, 0.075, 0.035, 0.025, 0, 0, -0.18, false, false);
      addPart(body, sharedBox, coreMat, 0.065, 1.39, 0.255, 0.075, 0.035, 0.025, 0, 0, 0.18, false, false);
      addPart(body, sharedCone, armorMat, 0, 1.68, 0.08, 0.075, 0.38, 0.075, 0.15, 0, 0);
      addPart(body, sharedCone, armorMat, -0.28, 1.66, 0, 0.085, 0.54, 0.085, 0, 0, 0.52);
      addPart(body, sharedCone, armorMat, 0.28, 1.66, 0, 0.085, 0.54, 0.085, 0, 0, -0.52);
      // Giant ornate curved crescent glacial scythe!
      const scythe = new THREE.Group();
      scythe.position.set(0.62, 0.04, 0.22);
      addPart(scythe, sharedCyl, darkSteel, 0, 0.96, 0, 0.042, 2.04, 0.042, 0.1, 0, -0.08, true, true, 0.04);
      addPart(scythe, scytheBladeGeo, armorMat, -0.04, 1.9, 0.08, 0.85, 0.88, 1.0, 0, 0.1, -0.08, true, true, 0.03);
      addPart(scythe, sharedOcta, coreMat, -0.02, 1.9, 0.1, 0.1, 0.14, 0.08, 0, 0, 0, false, false);
      body.add(scythe);
      built = { root, body, extra: [scythe] };
      break;
    }
    default: {
      // BOSS_CINDER_COLOSSUS — monumental cracked volcanic basalt & molten magma titan!
      const root = new THREE.Group();
      const body = new THREE.Group();
      body.scale.setScalar(1.62);
      root.add(body);
      const basaltMat = matPbr(texs.magmaBasalt, {
        roughness: 0.78,
        metalness: 0.18,
        bumpScale: 0.12,
        emissive: 0xff5a12,
        emissiveIntensity: 1.15,
      });
      const darkObsidian = matStd(0x1f1412, 0.62, 0.35);
      const magmaMat = matStd(0xff9c24, 0.08, 0, 0xff4e00, 2.25);
      const coreWhite = matStd(0xfff5ba, 0.04, 0, 0xffaa24, 2.8);

      // Scorching magma fissure ring on arena floor beneath the Colossus
      addPart(root, thinRingGeo, matStd(0xff6b1a, 0.2, 0, 0xff4500, 1.35), 0, 0.03, 0, 1.85, 1.85, 1, -Math.PI / 2, 0, 0, false, false);

      // Heavy armored basalt legs with glowing molten knee fissures
      for (const side of [-1, 1]) {
        addPart(body, rockChunkGeo, basaltMat, side * 0.34, 0.22, 0, 0.24, 0.26, 0.26, 0, side * 0.3, 0, true, true, 0.03);
        addPart(body, sharedBox, basaltMat, side * 0.32, 0.44, 0.06, 0.26, 0.18, 0.28, 0.1, 0, 0, true, true, 0.03);
        addPart(body, sharedBox, magmaMat, side * 0.32, 0.34, 0.18, 0.18, 0.05, 0.06, 0, 0, 0, false, false);
      }

      // Tapered armored pelvis + incandescent roaring magma torso core
      addPart(body, sharedBox, basaltMat, 0, 0.56, 0, 0.72, 0.28, 0.46, 0, 0, 0, true, true, 0.03);
      addPart(body, rockChunkGeo, magmaMat, 0, 0.92, 0, 0.52, 0.44, 0.38, 0, 0, 0, false, false);

      // Split volcanic pectoral & rib armor plates exposing the blazing heart
      addPart(body, rockChunkGeo, basaltMat, -0.32, 0.98, 0.14, 0.32, 0.34, 0.3, 0.15, 0.3, 0.2, true, true, 0.03);
      addPart(body, rockChunkGeo, basaltMat, 0.32, 0.98, 0.14, 0.32, 0.34, 0.3, 0.15, -0.3, -0.2, true, true, 0.03);
      addPart(body, rockChunkGeo, basaltMat, 0, 1.02, -0.18, 0.48, 0.38, 0.3, -0.1, 0, 0, true, true, 0.03);
      // Pulsing incandescent heart core right in the center chest fissure
      const heartCore = addPart(body, sharedOcta, coreWhite, 0, 0.92, 0.34, 0.21, 0.25, 0.16, 0, 0, 0, false, false);

      // Towering spiked basalt shoulder pauldrons & back obsidian spine fins
      for (const dir of [-1, 1]) {
        addPart(body, rockChunkGeo, basaltMat, dir * 0.68, 1.18, 0, 0.32, 0.26, 0.3, 0, 0, -dir * 0.24, true, true, 0.03);
        addPart(body, sharedCone, darkObsidian, dir * 0.78, 1.5, -0.06, 0.14, 0.48, 0.14, -0.2, 0, -dir * 0.38, true, true, 0.03);
        addPart(body, sharedCone, basaltMat, dir * 0.56, 1.44, -0.24, 0.11, 0.4, 0.11, -0.38, 0, -dir * 0.2, true, true, 0.03);
      }

      // Fiercely sculpted volcanic stone head: furrowed brow, glowing cracks, jaw & slitted amber eyes
      const head = new THREE.Group();
      head.position.set(0, 1.52, 0.06);
      addPart(head, rockChunkGeo, basaltMat, 0, 0, 0, 0.34, 0.33, 0.32, 0.12, 0, 0, true, true, 0.03);
      addPart(head, sharedBox, basaltMat, 0, 0.12, 0.24, 0.42, 0.11, 0.16, 0.18, 0, 0);
      addPart(head, sharedBox, darkObsidian, 0, -0.18, 0.18, 0.32, 0.14, 0.2);
      addPart(head, sharedBox, coreWhite, -0.12, 0.04, 0.31, 0.13, 0.052, 0.045, 0, 0, -0.22, false, false);
      addPart(head, sharedBox, coreWhite, 0.12, 0.04, 0.31, 0.13, 0.052, 0.045, 0, 0, 0.22, false, false);
      addPart(head, sharedBox, magmaMat, 0, -0.13, 0.28, 0.24, 0.045, 0.04, 0, 0, 0, false, false);
      body.add(head);

      // Orbiting volcanic ember halo behind shoulders
      const halo = addPart(body, sharedTorus, magmaMat, 0, 1.18, -0.4, 0.78, 0.78, 0.12, 0, 0, 0, false, false);

      // Massive articulated arms + floating volcanic clawed gauntlets!
      const makeArmAndFist = (side: number) => {
        const fg = new THREE.Group();
        fg.position.set(side * 1.06, 0.76, 0.22);
        // Glowing magma joint tether orb
        addPart(fg, sharedOcta, magmaMat, -side * 0.22, 0.3, -0.16, 0.12, 0.14, 0.12, 0, 0, 0, false, false);
        // Craggy forearm & massive basalt fist
        addPart(fg, rockChunkGeo, basaltMat, 0, 0, 0, 0.34, 0.36, 0.32, 0.2, side * 0.3, 0, true, true, 0.03);
        addPart(fg, sharedBox, magmaMat, 0, -0.02, 0.24, 0.36, 0.1, 0.1, 0, 0, 0, false, false);
        // Sharp obsidian knuckle spikes
        for (const ky of [-0.12, 0.0, 0.12]) {
          addPart(fg, sharedCone, darkObsidian, ky * 1.2, 0.02, 0.34, 0.055, 0.16, 0.055, Math.PI / 2, 0, 0);
        }
        addPart(fg, sharedCone, darkObsidian, side * 0.18, 0.28, -0.08, 0.09, 0.26, 0.09, -0.2, 0, -side * 0.3, true, true, 0.03);
        body.add(fg);
        return fg;
      };
      const fistL = makeArmAndFist(-1);
      const fistR = makeArmAndFist(1);
      built = { root, body, extra: [fistL, fistR, halo, heartCore] };
      break;
    }
  }

  // Crisp bold floating HP bar for injured non-boss enemies
  let hpBg: THREE.Mesh | undefined;
  let hpFill: THREE.Mesh | undefined;
  if (!e.isBoss) {
    const barY = e.kind === 'BAT' ? 1.48 : 1.32;
    hpBg = addPart(built.root, sharedBox, matStd(0x120a07, 0.9, 0), 0, barY, 0, 0.86, 0.115, 0.04, 0, 0, 0, false, false);
    hpFill = addPart(built.root, sharedBox, matStd(0xff523b, 0.2, 0, 0xe0321f, 0.65), 0, barY, 0.026, 0.8, 0.078, 0.03, 0, 0, 0, false, false);
    hpBg.visible = false;
    hpFill.visible = false;
  }

  return {
    root: built.root,
    body: built.body,
    extra: built.extra,
    baseMaterials: built.animChar ? built.animChar.baseMaterials : collectMaterials(built.root),
    hpBg,
    hpFill,
    kind: e.kind,
    animChar: built.animChar,
  };
}

// --- Props & Environment Diorama Structures ---

export function buildProp3D(p: WorldProp, plots: CropPlot[]): THREE.Group {
  const g = new THREE.Group();
  const w = p.w * UNIT_SCALE;
  const d = p.h * UNIT_SCALE;
  const wTex = getWorldTextures();
  const mTex = getMonsterTextures();

  switch (p.type) {
    case 'COTTAGE': {
      const model = clonePropModel('house', 3.4);
      if (model) {
        g.add(model);
        break;
      }
      const stoneMat = matPbr(wTex.cobble, { roughness: 0.9, bumpScale: 0.08 });
      const wallMat = matPbr(wTex.plasterWall, { roughness: 0.84, bumpScale: 0.05 });
      const woodMat = matPbr(wTex.woodGrain, { color: 0x82502a, roughness: 0.82, bumpScale: 0.06 });
      const roofMat = matPbr(wTex.roofShingle, { roughness: 0.76, bumpScale: 0.08 });
      const glowWin = matStd(0xffe48c, 0.08, 0, 0xffb83d, 1.75);
      const chMat = matPbr(wTex.cobble, { color: 0x998e82, roughness: 0.92, bumpScale: 0.08 });

      addPart(g, sharedBox, stoneMat, 0, 0.26, 0, w * 0.92, 0.52, d * 0.84, 0, 0, 0, true, true, 0.025);
      addPart(g, sharedBox, wallMat, 0, 1.18, 0, w * 0.88, 1.4, d * 0.78, 0, 0, 0, true, true, 0.025);
      addPart(g, sharedBox, woodMat, -w * 0.43, 1.12, d * 0.39, 0.22, 1.66, 0.18);
      addPart(g, sharedBox, woodMat, w * 0.43, 1.12, d * 0.39, 0.22, 1.66, 0.18);
      addPart(g, sharedBox, woodMat, 0, 0.74, d * 0.41, 0.76, 1.16, 0.12);
      addPart(g, sharedBox, woodMat, 0, 1.32, d * 0.42, 0.94, 0.12, 0.16);
      addPart(g, sharedBox, glowWin, -w * 0.26, 1.06, d * 0.4, 0.62, 0.54, 0.08, 0, 0, 0, false, false);
      addPart(g, sharedBox, glowWin, w * 0.26, 1.06, d * 0.4, 0.62, 0.54, 0.08, 0, 0, 0, false, false);
      addPart(g, sharedCone, roofMat, 0, 2.58, 0, w * 0.78, 1.68, d * 0.78, 0, Math.PI / 4, 0, true, true, 0.028);
      addPart(g, sharedBox, chMat, w * 0.28, 2.68, -d * 0.1, 0.5, 1.44, 0.5);
      break;
    }
    case 'MINE_ENTRANCE': {
      const rockMat = matPbr(mTex.mossyRock, { color: 0x575049, roughness: 0.96, bumpScale: 0.1 });
      const mossMat = matPbr(wTex.pineLeaf, { color: 0x456330, roughness: 0.94, bumpScale: 0.06 });
      const timberMat = matPbr(wTex.mineTimber ?? wTex.woodGrain, { color: 0x6b4728, roughness: 0.9, bumpScale: 0.07 });
      const caveMat = matStd(0x030303, 0.99, 0.0);
      const lanternMat = matStd(0xffbe66, 0.12, 0, 0xff8c2b, 1.45);
      const railMat = matPbr(wTex.forgedSteel, { color: 0x59453c, roughness: 0.44, metalness: 0.86, bumpScale: 0.02 });
      addPart(g, sharedBox, rockMat, 0, 1.22, 0, w * 1.14, 2.44, d * 0.9, 0, 0, 0, true, true, 0.025);
      addPart(g, sharedBox, mossMat, 0, 2.44, 0.04, w * 1.16, 0.24, d * 0.94);
      addPart(g, sharedBox, caveMat, 0, 0.8, d * 0.45, 1.4, 1.56, 0.16, 0, 0, 0, false, false);
      addPart(g, sharedBox, timberMat, -0.78, 0.86, d * 0.49, 0.24, 1.74, 0.24);
      addPart(g, sharedBox, timberMat, 0.78, 0.86, d * 0.49, 0.24, 1.74, 0.24);
      addPart(g, sharedBox, timberMat, 0, 1.74, d * 0.49, 1.94, 0.28, 0.28);
      addPart(g, sharedBox, lanternMat, -0.78, 1.25, d * 0.63, 0.16, 0.24, 0.16, 0, 0, 0, false, false);
      addPart(g, sharedBox, lanternMat, 0.78, 1.25, d * 0.63, 0.16, 0.24, 0.16, 0, 0, 0, false, false);
      addPart(g, sharedBox, railMat, -0.26, 0.04, d * 0.6, 0.08, 0.05, 1.0);
      addPart(g, sharedBox, railMat, 0.26, 0.04, d * 0.6, 0.08, 0.05, 1.0);
      addPart(g, sharedBox, timberMat, -1.22, 0.28, d * 0.56, 0.52, 0.38, 0.4);
      addPart(g, sharedOcta, matStd(0xb56936, 0.34, 0.82, 0x8a4114, 0.22), -1.22, 0.54, d * 0.56, 0.19, 0.15, 0.17);
      break;
    }
    case 'ANVIL': {
      const model = clonePropModel('blacksmith', 3.1);
      if (model) {
        g.add(model);
        const fireMat = matStd(0xff8c2b, 0.08, 0, 0xff5a12, 2.3);
        const fire = addPart(g, sharedCone, fireMat, -0.15, 0.56, 0.85, 0.16, 0.34, 0.16, 0, 0, 0, false, false);
        fire.userData.flame = true;
        fire.userData.baseSy = 0.34;
        fire.userData.phase = p.id * 1.3;
        break;
      }
      const stoneMat = matPbr(wTex.cobble, { roughness: 0.9, bumpScale: 0.08 });
      const ironMat = matPbr(wTex.forgedSteel, { color: 0x454f59, roughness: 0.22, metalness: 0.92, bumpScale: 0.03 });
      const woodMat = matPbr(wTex.woodGrain, { color: 0x804e26, roughness: 0.85, bumpScale: 0.06 });
      const thatchMat = matPbr(wTex.thatch, { roughness: 0.88, bumpScale: 0.07 });
      const fireMat = matStd(0xff8c2b, 0.08, 0, 0xff5a12, 2.3);
      addPart(g, sharedBox, stoneMat, -0.55, 0.9, -0.1, 0.82, 1.8, 0.74);
      const fire = addPart(g, sharedBox, fireMat, -0.55, 0.44, 0.29, 0.48, 0.44, 0.12, 0, 0, 0, false, false);
      fire.userData.flame = true;
      fire.userData.baseSy = 0.44;
      addPart(g, sharedCyl, woodMat, 0.35, 0.24, 0.18, 0.24, 0.48, 0.24);
      addPart(g, sharedBox, ironMat, 0.35, 0.58, 0.18, 0.64, 0.25, 0.32);
      addPart(g, sharedBox, woodMat, -0.95, 1.02, -0.35, 0.16, 2.04, 0.16);
      addPart(g, sharedBox, woodMat, 0.95, 1.02, -0.35, 0.16, 2.04, 0.16);
      addPart(g, sharedBox, thatchMat, 0, 2.08, 0, 2.48, 0.24, 1.58, 0.18, 0, 0);
      break;
    }
    case 'TREE': {
      const treeH = 3.2 + ((p.id * 17) % 10) * 0.08;
      const model = clonePropModel('pine_tree', treeH, { rotY: p.id * 1.1, tintHex: 0xd8e2d2 });
      if (model) {
        const swayWrap = new THREE.Group();
        swayWrap.userData.sway = true;
        swayWrap.userData.swayPhase = p.id * 1.7;
        swayWrap.add(model);
        g.add(swayWrap);
        break;
      }
      const trunkMat = matPbr(wTex.bark, { color: 0x7a6554, roughness: 0.94, bumpScale: 0.08 });
      const leafA = matPbr(wTex.pineLeaf, { color: 0x527545, roughness: 0.9, bumpScale: 0.06 });
      const leafB = matPbr(wTex.pineLeaf, { color: 0x628750, roughness: 0.88, bumpScale: 0.06 });
      const tint = ((p.id * 37) % 10) / 50 - 0.1;
      leafA.color.offsetHSL(tint * 0.14, 0, tint * 0.24);
      addPart(g, sharedCyl, trunkMat, 0, 0.58, 0, 0.19, 1.18, 0.19);
      const canopy = new THREE.Group();
      canopy.position.set(0, 0.85, 0);
      canopy.userData.sway = true;
      canopy.userData.swayPhase = p.id * 1.7;
      addPart(canopy, sharedCone, leafA, 0, 0.55, 0, 0.92, 1.14, 0.92);
      addPart(canopy, sharedCone, leafB, 0, 1.15, 0, 0.72, 0.98, 0.72, 0, 0.4, 0);
      addPart(canopy, sharedCone, leafA, 0, 1.67, 0, 0.46, 0.76, 0.46, 0, 0.8, 0);
      g.add(canopy);
      break;
    }
    case 'BUSH': {
      const model = clonePropModel('bush_berries', 0.9, { rotY: p.id * 1.3, tintHex: 0xdce6d4 });
      if (model) {
        g.add(model);
        break;
      }
      const leafMat = matPbr(wTex.pineLeaf, { color: 0x5a7d4a, roughness: 0.92, bumpScale: 0.06 });
      addPart(g, rockChunkGeo, leafMat, -0.14, 0.24, 0.06, 0.34, 0.26, 0.3);
      addPart(g, rockChunkGeo, leafMat, 0.18, 0.22, -0.04, 0.28, 0.22, 0.26);
      addPart(g, sharedLowSphere, matStd(0xb53c36, 0.35, 0, 0x6e1a14, 0.35), -0.12, 0.35, 0.26, 0.065, 0.065, 0.065, 0, 0, 0, false, false);
      addPart(g, sharedLowSphere, matStd(0xb53c36, 0.35, 0, 0x6e1a14, 0.35), 0.16, 0.31, 0.18, 0.06, 0.06, 0.06, 0, 0, 0, false, false);
      break;
    }
    case 'WELL': {
      const model = clonePropModel('well', 2.0);
      if (model) {
        g.add(model);
        break;
      }
      const stoneMat = matPbr(wTex.cobble, { roughness: 0.9, bumpScale: 0.08 });
      const waterMat = matPhys(0x3ba8e8, { roughness: 0.05, clearcoat: 1.0, emissive: 0x1e8cd4, emissiveIntensity: 0.45 });
      const woodMat = matPbr(wTex.woodGrain, { color: 0x996032, roughness: 0.85, bumpScale: 0.05 });
      addPart(g, sharedCyl, stoneMat, 0, 0.28, 0, 0.54, 0.58, 0.54);
      addPart(g, sharedCyl, waterMat, 0, 0.54, 0, 0.43, 0.08, 0.43, 0, 0, 0, false, true);
      addPart(g, sharedBox, woodMat, -0.46, 0.88, 0, 0.1, 0.98, 0.1);
      addPart(g, sharedBox, woodMat, 0.46, 0.88, 0, 0.1, 0.98, 0.1);
      addPart(g, sharedCone, matPbr(wTex.roofShingle, { roughness: 0.78, bumpScale: 0.07 }), 0, 1.54, 0, 0.74, 0.54, 0.74, 0, Math.PI / 4, 0);
      break;
    }
    case 'TRAINING_DUMMY': {
      const woodMat = matPbr(wTex.woodGrain, { color: 0x966638, roughness: 0.88, bumpScale: 0.05 });
      const strawMat = matPbr(wTex.thatch, { color: 0xebd082, roughness: 0.92, bumpScale: 0.06 });
      addPart(g, sharedCyl, woodMat, 0, 0.48, 0, 0.08, 0.98, 0.08);
      addPart(g, sharedBox, strawMat, 0, 0.68, 0, 0.54, 0.44, 0.32);
      addPart(g, sharedBox, woodMat, 0, 0.72, 0, 0.98, 0.1, 0.1);
      addPart(g, sharedSphere, strawMat, 0, 1.08, 0, 0.21, 0.23, 0.21);
      break;
    }
    case 'GARDEN_PLOT': {
      const woodMat = matPbr(wTex.woodGrain, { color: 0x804e26, roughness: 0.88, bumpScale: 0.05 });
      const soilMat = matStd(0x472c16, 0.96, 0.0);
      addPart(g, sharedBox, woodMat, 0, 0.08, 0, 0.94, 0.16, 0.94);
      addPart(g, sharedBox, soilMat, 0, 0.12, 0, 0.82, 0.12, 0.82);
      const plot = p.plotIndex !== undefined ? plots[p.plotIndex] : null;
      if (plot?.cropId) {
        if (plot.ready) {
          const col = plot.cropId === 'SUNBERRY' ? 0xffc838 : plot.cropId === 'IRONROOT' ? 0x6cb8ff : 0x7eff96;
          addPart(g, sharedOcta, matStd(col, 0.18, 0, col, 1.35), 0, 0.42, 0, 0.24, 0.3, 0.24);
        } else {
          addPart(g, sharedCone, matPbr(wTex.pineLeaf, { color: 0xa2f078, roughness: 0.8 }), 0, 0.29, 0, 0.13, 0.28, 0.13);
        }
      }
      break;
    }
    case 'CRATE': {
      const model = clonePropModel('crate', 1.05, { rotY: p.id * 0.5, tintHex: 0xdfd4c7 });
      if (model) {
        g.add(model);
        break;
      }
      const woodMat = matPbr(wTex.mineTimber ?? wTex.woodGrain, { color: 0x996d46, roughness: 0.88, bumpScale: 0.06 });
      const trimMat = matPbr(wTex.mineTimber ?? wTex.woodGrain, { color: 0x5c3e24, roughness: 0.9, bumpScale: 0.05 });
      addPart(g, sharedBox, woodMat, 0, 0.33, 0, 0.66, 0.66, 0.66);
      addPart(g, sharedBox, trimMat, 0, 0.33, 0, 0.69, 0.11, 0.69);
      break;
    }
    case 'BARREL': {
      const model = clonePropModel('barrel', 0.92, { rotY: p.id * 0.7, tintHex: 0xdfd3c7 });
      if (model) {
        g.add(model);
        break;
      }
      const woodMat = matPbr(wTex.mineTimber ?? wTex.woodGrain, { color: 0x8f5f37, roughness: 0.86, bumpScale: 0.06 });
      const bandMat = matPbr(wTex.forgedSteel, { color: 0x454c56, roughness: 0.36, metalness: 0.88, bumpScale: 0.03 });
      addPart(g, sharedCyl, woodMat, 0, 0.35, 0, 0.31, 0.7, 0.31);
      addPart(g, sharedTorus, bandMat, 0, 0.5, 0, 0.31, 0.31, 0.12, Math.PI / 2, 0, 0);
      addPart(g, sharedTorus, bandMat, 0, 0.18, 0, 0.31, 0.31, 0.12, Math.PI / 2, 0, 0);
      break;
    }
    case 'BOULDER': {
      const model = clonePropModel('rock_moss', 0.9, { rotY: p.id * 0.9, tintHex: 0xc9c3ba });
      if (model) {
        g.add(model);
        break;
      }
      const rockMat = matPbr(mTex.mossyRock, { color: 0x615a53, roughness: 0.96, bumpScale: 0.1 });
      addPart(g, rockChunkGeo, rockMat, 0, 0.34, 0, 0.44, 0.36, 0.4, 0.3, 0.6, 0.1);
      break;
    }
    case 'ORE_COPPER':
    case 'ORE_IRON':
    case 'ORE_FROST':
    case 'ORE_EMBER':
    case 'ORE_GOLD': {
      const col =
        p.type === 'ORE_COPPER'
          ? 0xc46b33
          : p.type === 'ORE_IRON'
          ? 0xa2b3c2
          : p.type === 'ORE_FROST'
          ? 0x56b9d6
          : p.type === 'ORE_EMBER'
          ? 0xd6541e
          : 0xd9b13b;
      const rockMat = matPbr(mTex.mossyRock, { color: 0x544e48, roughness: 0.95, bumpScale: 0.1 });
      addPart(g, rockChunkGeo, rockMat, 0, 0.32, 0, 0.44, 0.35, 0.42, 0.2, 0.4, 0.1);
      const veinMat = matStd(col, 0.22, 0.85, col, p.type === 'ORE_FROST' || p.type === 'ORE_EMBER' ? 0.72 : 0.34);
      addPart(g, sharedOcta, veinMat, -0.18, 0.48, 0.18, 0.17, 0.26, 0.15, 0.4, 0.2, 0.3);
      addPart(g, sharedOcta, veinMat, 0.19, 0.42, -0.12, 0.15, 0.22, 0.15, -0.2, 0.6, -0.3);
      break;
    }
    case 'CHEST':
    case 'CHEST_OPEN': {
      const model = clonePropModel('chest_gold', 0.92, p.type === 'CHEST_OPEN' ? { tintHex: 0xa69b8d } : { tintHex: 0xfff2e0 });
      if (model) {
        g.add(model);
        break;
      }
      const woodMat = matPbr(wTex.woodGrain, { color: 0x7d4c25, roughness: 0.8, bumpScale: 0.06 });
      const goldMat = matPbr(wTex.forgedSteel, { color: 0xd9af41, roughness: 0.24, metalness: 0.92, emissive: 0x8f6206, emissiveIntensity: 0.32 });
      addPart(g, sharedBox, woodMat, 0, 0.22, 0, 0.78, 0.44, 0.56);
      addPart(g, sharedBox, goldMat, 0, 0.24, 0.29, 0.18, 0.22, 0.07);
      if (p.type === 'CHEST') {
        addPart(g, sharedBox, woodMat, 0, 0.49, 0, 0.8, 0.21, 0.58);
        addPart(g, sharedBox, goldMat, -0.29, 0.38, 0, 0.075, 0.48, 0.6);
        addPart(g, sharedBox, goldMat, 0.29, 0.38, 0, 0.075, 0.48, 0.6);
      } else {
        addPart(g, sharedBox, woodMat, 0, 0.6, -0.29, 0.8, 0.17, 0.56, -1.1, 0, 0);
      }
      break;
    }
    case 'LADDER_DOWN': {
      const pitMat = matStd(0x050403, 0.99, 0.0);
      const glowMat = matStd(0xffcc66, 0.18, 0, 0xd48b24, 0.95);
      const woodMat = matPbr(wTex.mineTimber ?? wTex.woodGrain, { color: 0x7a4e2a, roughness: 0.88, bumpScale: 0.06 });
      addPart(g, sharedBox, pitMat, 0, 0.02, 0, 0.92, 0.05, 0.92, 0, 0, 0, false, true);
      addPart(g, sharedBox, glowMat, 0, 0.044, 0, 0.68, 0.025, 0.68, 0, 0, 0, false, false);
      addPart(g, sharedBox, woodMat, -0.24, 0.065, 0, 0.085, 0.065, 0.82);
      addPart(g, sharedBox, woodMat, 0.24, 0.065, 0, 0.085, 0.065, 0.82);
      break;
    }
    case 'LADDER_UP': {
      const woodMat = matPbr(wTex.woodGrain, { color: 0xc27b40, roughness: 0.8, bumpScale: 0.05 });
      addPart(g, sharedBox, woodMat, -0.24, 0.65, 0, 0.08, 1.3, 0.08);
      addPart(g, sharedBox, woodMat, 0.24, 0.65, 0, 0.08, 1.3, 0.08);
      for (const ry of [0.25, 0.55, 0.85, 1.15]) {
        addPart(g, sharedBox, woodMat, 0, ry, 0, 0.5, 0.06, 0.06);
      }
      break;
    }
    case 'SCONCE': {
      const model = clonePropModel('torch', 1.42);
      if (model) {
        g.add(model);
        const flameOuter = matStd(0xff721f, 0.06, 0, 0xff5212, 2.35);
        const flameCore = matStd(0xfff49c, 0.04, 0, 0xffd042, 2.7);
        const outer = addPart(g, sharedCone, flameOuter, 0, 1.42, 0, 0.16, 0.36, 0.16, 0, 0, 0, false, false);
        const inner = addPart(g, sharedCone, flameCore, 0, 1.38, 0, 0.085, 0.22, 0.085, 0, 0, 0, false, false);
        outer.userData.flame = true;
        outer.userData.baseSy = 0.36;
        outer.userData.phase = p.id * 2.1;
        inner.userData.flame = true;
        inner.userData.baseSy = 0.22;
        inner.userData.phase = p.id * 2.1 + 0.9;
        break;
      }
      const ironMat = matPbr(wTex.forgedSteel, { color: 0x3b322e, roughness: 0.3, metalness: 0.9, bumpScale: 0.03 });
      const flameOuter = matStd(0xff721f, 0.06, 0, 0xff5212, 2.35);
      const flameCore = matStd(0xfff49c, 0.04, 0, 0xffd042, 2.7);
      addPart(g, sharedCyl, ironMat, 0, 0.14, 0, 0.26, 0.28, 0.26);
      addPart(g, sharedCyl, ironMat, 0, 0.52, 0, 0.09, 0.68, 0.09);
      addPart(g, sharedCone, ironMat, 0, 0.84, 0, 0.32, 0.24, 0.32, Math.PI, 0, 0);
      const outer = addPart(g, sharedCone, flameOuter, 0, 1.14, 0, 0.2, 0.42, 0.2, 0, 0, 0, false, false);
      const inner = addPart(g, sharedCone, flameCore, 0, 1.08, 0, 0.1, 0.26, 0.1, 0, 0, 0, false, false);
      outer.userData.flame = true;
      outer.userData.baseSy = 0.42;
      outer.userData.phase = p.id * 2.1;
      inner.userData.flame = true;
      inner.userData.baseSy = 0.26;
      inner.userData.phase = p.id * 2.1 + 0.9;
      break;
    }
    case 'FENCE': {
      const woodMat = matPbr(wTex.woodGrain, { color: 0xa36e3b, roughness: 0.86, bumpScale: 0.05 });
      addPart(g, sharedBox, woodMat, -0.34, 0.3, 0, 0.12, 0.6, 0.12);
      addPart(g, sharedBox, woodMat, 0.34, 0.3, 0, 0.12, 0.6, 0.12);
      addPart(g, sharedBox, woodMat, 0, 0.42, 0, 0.96, 0.09, 0.08);
      addPart(g, sharedBox, woodMat, 0, 0.2, 0, 0.96, 0.09, 0.08);
      break;
    }
    case 'SIGN': {
      const woodMat = matPbr(wTex.woodGrain, { color: 0xa6703c, roughness: 0.86, bumpScale: 0.05 });
      addPart(g, sharedBox, woodMat, 0, 0.34, 0, 0.1, 0.68, 0.1);
      addPart(g, sharedBox, matPbr(wTex.woodGrain, { color: 0xcc9256, roughness: 0.82, bumpScale: 0.04 }), 0, 0.66, 0, 0.68, 0.4, 0.085);
      break;
    }
    case 'NPC_BLACKSMITH':
    case 'NPC_HERBALIST':
    case 'NPC_FOREMAN': {
      const cfg =
        p.type === 'NPC_BLACKSMITH'
          ? {
              model: 'knight' as const,
              tint: 0xd96b3b,
              hatCol: 0x5c3624,
              tunicCol: 0xb54b2a,
              markerCol: 0xffb347,
              hide: ['1H_Sword', '1H_Sword_Offhand', '2H_Sword', 'Knight_Helmet'],
              rotY: -0.45,
            }
          : p.type === 'NPC_HERBALIST'
          ? {
              model: 'mage' as const,
              tint: 0x72d478,
              hatCol: 0x45873e,
              tunicCol: 0x5da84e,
              markerCol: 0x7ef58a,
              hide: ['1H_Wand', '2H_Staff', 'Spellbook_open'],
              rotY: 0.4,
            }
          : {
              model: 'rogue' as const,
              tint: 0xe6ad4c,
              hatCol: 0xd9a838,
              tunicCol: 0x8f6632,
              markerCol: 0xffe066,
              hide: ['2H_Crossbow', 'Knife', 'Knife_Offhand', 'Throwable'],
              rotY: 0.2,
            };

      const rig = createAnimatedChar(cfg.model, 1.38, {
        tintHex: cfg.tint,
        hideNodes: cfg.hide,
      });
      if (rig) {
        rig.root.rotation.y = cfg.rotY;
        rig.play('Idle', false, 0.1);
        g.add(rig.root);
        g.userData.animChar = rig;
      } else {
        const tunicMat = matPbr(wTex.wovenTunic, { color: cfg.tunicCol, roughness: 0.72 });
        const skinMat = matStd(0xf0c6a2, 0.68, 0);
        const hatMat = matPbr(wTex.leather, { color: cfg.hatCol, roughness: 0.76 });
        addPart(g, sharedCyl, tunicMat, 0, 0.46, 0, 0.22, 0.48, 0.19);
        addPart(g, sharedSphere, skinMat, 0, 0.84, 0, 0.18, 0.18, 0.18);
        addPart(g, sharedCone, hatMat, 0, 1.04, 0, 0.28, 0.22, 0.28);
        g.rotation.y = cfg.rotY;
      }
      const marker = addPart(
        g,
        sharedOcta,
        matStd(cfg.markerCol, 0.12, 0.2, cfg.markerCol, 1.5),
        0,
        1.78,
        0,
        0.13,
        0.19,
        0.13,
        0,
        0,
        0,
        false,
        false,
      );
      marker.userData.npcMarker = true;
      break;
    }
    case 'EXPLOSIVE_BARREL': {
      const crimsonWood = matPbr(wTex.mineTimber ?? wTex.woodGrain, { color: 0xb83528, roughness: 0.78, bumpScale: 0.06 });
      const bandMat = matPbr(wTex.forgedSteel, { color: 0x3b4047, roughness: 0.34, metalness: 0.88 });
      const dangerMat = matStd(0xffa73b, 0.14, 0, 0xff4814, 1.85);
      addPart(g, sharedCyl, crimsonWood, 0, 0.37, 0, 0.33, 0.74, 0.33);
      addPart(g, sharedTorus, bandMat, 0, 0.54, 0, 0.33, 0.33, 0.12, Math.PI / 2, 0, 0);
      addPart(g, sharedTorus, bandMat, 0, 0.19, 0, 0.33, 0.33, 0.12, Math.PI / 2, 0, 0);
      const spark = addPart(g, sharedOcta, dangerMat, 0, 0.82, 0, 0.12, 0.16, 0.12, 0, 0, 0, false, false);
      spark.userData.flame = true;
      spark.userData.baseSy = 0.16;
      spark.userData.phase = p.id * 1.7;
      break;
    }
    case 'SPIKE_TRAP': {
      const grateMat = matPbr(wTex.forgedSteel, { color: 0x2c3238, roughness: 0.45, metalness: 0.82 });
      const warnRimMat = matStd(0x82382b, 0.65, 0.3);
      const steelMat = matPbr(wTex.forgedSteel, { color: 0xd4e2ed, roughness: 0.18, metalness: 0.94 });
      addPart(g, sharedBox, grateMat, 0, 0.02, 0, 0.88, 0.04, 0.88, 0, 0, 0, false, true);
      addPart(g, sharedBox, warnRimMat, 0, 0.025, 0, 0.76, 0.042, 0.76, 0, 0, 0, false, true);
      const spikes = new THREE.Group();
      spikes.userData.spikeGroup = true;
      spikes.position.y = -0.24;
      for (const [sx, sz] of [
        [-0.22, -0.22],
        [0.22, -0.22],
        [0, 0],
        [-0.22, 0.22],
        [0.22, 0.22],
      ]) {
        addPart(spikes, sharedCone, steelMat, sx, 0.22, sz, 0.1, 0.44, 0.1, 0, 0, 0, true, false);
      }
      g.add(spikes);
      break;
    }
    case 'CRYSTAL_HEAL': {
      const stoneMat = matPbr(mTex.mossyRock, { color: 0x454f52, roughness: 0.92, bumpScale: 0.08 });
      const cryCol = p.used ? 0x3b4d4a : 0x56f0b8;
      const cryMat = matStd(cryCol, 0.12, 0.15, cryCol, p.used ? 0.15 : 1.7);
      addPart(g, sharedCyl, stoneMat, 0, 0.16, 0, 0.46, 0.32, 0.46);
      const orb = new THREE.Group();
      orb.userData.shrineSigil = true;
      addPart(orb, sharedOcta, cryMat, 0, 0.68, 0, 0.22, 0.42, 0.22, 0, 0, 0, false, false);
      addPart(orb, sharedOcta, cryMat, -0.22, 0.48, 0.12, 0.12, 0.26, 0.12, 0.25, 0.4, 0.2, false, false);
      addPart(orb, sharedOcta, cryMat, 0.21, 0.46, -0.1, 0.11, 0.24, 0.11, -0.2, -0.3, -0.2, false, false);
      g.add(orb);
      break;
    }
    case 'BOON_SHRINE': {
      const altarMat = matPbr(wTex.cobble, { color: 0x59534c, roughness: 0.85, bumpScale: 0.08 });
      const goldMat = matPbr(wTex.forgedSteel, { color: 0xe6b84c, roughness: 0.22, metalness: 0.92 });
      const gemCol = p.used ? 0x44525c : 0x6ce8ff;
      const gemMat = matStd(gemCol, 0.1, 0.15, gemCol, p.used ? 0.1 : 2.1);
      addPart(g, sharedBox, altarMat, 0, 0.16, 0, 0.96, 0.32, 0.96);
      addPart(g, sharedCyl, altarMat, 0, 0.56, 0, 0.34, 0.54, 0.34);
      addPart(g, sharedBox, goldMat, 0, 0.86, 0, 0.68, 0.12, 0.68);
      const sigil = addPart(g, sharedOcta, gemMat, 0, 1.32, 0, 0.24, 0.36, 0.24, 0, 0, 0, false, false);
      sigil.userData.shrineSigil = true;
      break;
    }
    case 'TRIAL_ALTAR': {
      const darkStone = matPbr(mTex.mossyRock, { color: 0x3b2c2a, roughness: 0.9, bumpScale: 0.09 });
      const bronzeMat = matPbr(wTex.forgedSteel, { color: 0xa66335, roughness: 0.32, metalness: 0.86 });
      const flameCol = p.used ? 0x4a3d3b : 0xff4c29;
      const gemMat = matStd(flameCol, 0.12, 0.1, flameCol, p.used ? 0.1 : 2.2);
      addPart(g, sharedCyl, darkStone, 0, 0.2, 0, 0.5, 0.4, 0.5);
      addPart(g, sharedCone, bronzeMat, 0, 0.65, 0, 0.44, 0.5, 0.44, Math.PI, 0, 0);
      const sigil = addPart(g, sharedOcta, gemMat, 0, 1.15, 0, 0.24, 0.34, 0.24, 0, 0, 0, false, false);
      sigil.userData.shrineSigil = true;
      break;
    }
    case 'CURSED_ALTAR': {
      const obsiMat = matPbr(wTex.cobble, { color: 0x221926, roughness: 0.72, bumpScale: 0.08 });
      const orbCol = p.used ? 0x3a2e42 : 0xd04cff;
      const orbMat = matStd(orbCol, 0.12, 0.1, orbCol, p.used ? 0.1 : 2.3);
      addPart(g, sharedBox, obsiMat, 0, 0.24, 0, 0.82, 0.48, 0.82);
      addPart(g, sharedCyl, obsiMat, 0, 0.68, 0, 0.24, 0.5, 0.24);
      const sigil = addPart(g, sharedSphere, orbMat, 0, 1.18, 0, 0.24, 0.24, 0.24, 0, 0, 0, false, false);
      sigil.userData.shrineSigil = true;
      break;
    }
    case 'PEDDLER': {
      const rugMat = matPbr(wTex.wovenTunic, { color: 0x6e2a38, roughness: 0.9 });
      addPart(g, sharedBox, rugMat, 0, 0.025, 0.18, 1.24, 0.04, 1.14, 0, 0, 0, false, true);
      const cloakMat = matPbr(wTex.wovenTunic, { color: 0x363952, roughness: 0.82 });
      const trimMat = matStd(0xe8b448, 0.3, 0.6);
      addPart(g, sharedCone, cloakMat, 0, 0.56, -0.08, 0.38, 1.04, 0.38);
      addPart(g, sharedSphere, matStd(0x211e2b, 0.8, 0), 0, 1.02, -0.06, 0.22, 0.22, 0.22);
      addPart(g, sharedOcta, matStd(0xffdf6b, 0.1, 0, 0xffaa2b, 1.6), 0.36, 0.66, 0.22, 0.11, 0.16, 0.11, 0, 0, 0, false, false);
      addPart(g, sharedBox, trimMat, -0.38, 0.24, 0.26, 0.34, 0.44, 0.34);
      const marker = addPart(g, sharedOcta, matStd(0xffdf6b, 0.1, 0.2, 0xffdf6b, 1.45), 0, 1.62, -0.06, 0.12, 0.18, 0.12, 0, 0, 0, false, false);
      marker.userData.npcMarker = true;
      break;
    }
    case 'CAMPFIRE': {
      const stoneMat = matPbr(wTex.cobble, { color: 0x696057, roughness: 0.92, bumpScale: 0.08 });
      const woodMat = matPbr(wTex.bark, { color: 0x523118, roughness: 0.95 });
      const emberMat = matStd(0xff5212, 0.25, 0, 0xff3b08, 1.6);
      const flameOuter = matStd(0xff8024, 0.08, 0, 0xff5a12, 2.5);
      const flameCore = matStd(0xfff199, 0.05, 0, 0xffcf40, 2.8);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        addPart(g, rockChunkGeo, stoneMat, Math.cos(a) * 0.4, 0.08, Math.sin(a) * 0.4, 0.14, 0.11, 0.14, 0, a, 0);
      }
      addPart(g, sharedCyl, emberMat, 0, 0.05, 0, 0.28, 0.06, 0.28, 0, 0, 0, false, false);
      addPart(g, sharedCyl, woodMat, 0, 0.14, 0, 0.075, 0.56, 0.075, 0.4, 0.5, 1.15);
      addPart(g, sharedCyl, woodMat, 0, 0.14, 0, 0.075, 0.56, 0.075, -0.35, -0.6, -1.1);
      const outer = addPart(g, sharedCone, flameOuter, 0, 0.36, 0, 0.22, 0.52, 0.22, 0, 0, 0, false, false);
      const inner = addPart(g, sharedCone, flameCore, 0, 0.29, 0, 0.12, 0.32, 0.12, 0, 0, 0, false, false);
      outer.userData.flame = true;
      outer.userData.baseSy = 0.52;
      outer.userData.phase = 0.4;
      inner.userData.flame = true;
      inner.userData.baseSy = 0.32;
      inner.userData.phase = 1.7;
      break;
    }
    default:
      for (const [fx, fz, col] of [
        [-0.2, 0.1, 0xffe466],
        [0.18, -0.1, 0xff7575],
        [0.0, 0.18, 0xfff8e0],
      ]) {
        addPart(g, sharedSphere, matStd(col, 0.55, 0, col, 0.24), fx, 0.1, fz, 0.095, 0.085, 0.095, 0, 0, 0, false, false);
      }
      break;
  }

  return g;
}
