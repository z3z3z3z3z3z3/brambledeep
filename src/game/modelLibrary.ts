import * as THREE from 'three';
import { GLTFLoader, GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

export type ModelKey =
  | 'knight'
  | 'mage'
  | 'rogue'
  | 'slime'
  | 'maw_gooey'
  | 'skeleton_warrior'
  | 'house'
  | 'blacksmith'
  | 'well'
  | 'pine_tree'
  | 'bush_berries'
  | 'rock_moss'
  | 'chest_gold'
  | 'barrel'
  | 'crate'
  | 'pillar'
  | 'torch';

// Relative paths ensure assets resolve cleanly at root ("/") AND on GitHub Pages subpaths ("/repo-name/")
const MODEL_URLS: Record<ModelKey, string> = {
  knight: 'models/knight.glb',
  mage: 'models/mage.glb',
  rogue: 'models/rogue.glb',
  slime: 'models/slime.glb',
  maw_gooey: 'models/maw_gooey.glb',
  skeleton_warrior: 'models/skeleton_warrior.glb',
  house: 'models/house.glb',
  blacksmith: 'models/blacksmith.glb',
  well: 'models/well.glb',
  pine_tree: 'models/pine_tree.glb',
  bush_berries: 'models/bush_berries.glb',
  rock_moss: 'models/rock_moss.glb',
  chest_gold: 'models/chest_gold.glb',
  barrel: 'models/barrel.glb',
  crate: 'models/crate.glb',
  pillar: 'models/pillar.glb',
  torch: 'models/torch.glb',
};

interface CachedModel {
  gltf: GLTF;
  size: THREE.Vector3;
  center: THREE.Vector3;
  minY: number;
}

const cache = new Map<ModelKey, CachedModel>();
const loading = new Set<ModelKey>();
let loadedVersion = 0;

const _loader = new GLTFLoader();
const _box = new THREE.Box3();
const _size = new THREE.Vector3();
const _center = new THREE.Vector3();

function loadOne(key: ModelKey, onDone?: () => void): void {
  if (cache.has(key) || loading.has(key)) {
    onDone?.();
    return;
  }
  loading.add(key);
  _loader.load(
    MODEL_URLS[key],
    (gltf) => {
      gltf.scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const m of mats) {
            if (m instanceof THREE.MeshStandardMaterial) {
              m.envMapIntensity = 0.85;
              if (m.roughness > 0.96) m.roughness = 0.82;
            }
          }
        }
      });

      _box.setFromObject(gltf.scene);
      _box.getSize(_size);
      _box.getCenter(_center);
      cache.set(key, {
        gltf,
        size: _size.clone(),
        center: _center.clone(),
        minY: _box.min.y,
      });
      loading.delete(key);
      loadedVersion++;
      onDone?.();
    },
    undefined,
    () => {
      loading.delete(key);
      onDone?.();
    },
  );
}

let started = false;
export function preloadAllModels(): void {
  if (started) return;
  started = true;
  const order: ModelKey[] = [
    'knight',
    'house',
    'blacksmith',
    'well',
    'pine_tree',
    'bush_berries',
    'rock_moss',
    'barrel',
    'crate',
    'chest_gold',
    'torch',
    'slime',
    'rogue',
    'mage',
    'pillar',
    'maw_gooey',
    'skeleton_warrior',
  ];
  let idx = 0;
  const next = () => {
    if (idx >= order.length) return;
    const key = order[idx++];
    loadOne(key, () => {
      window.setTimeout(next, 120);
    });
  };
  // Slight initial delay lets critical JS/HTML/portraits finish first
  window.setTimeout(next, 250);
}

export function getModelVersion(): number {
  return loadedVersion;
}

export function hasModel(key: ModelKey): boolean {
  return cache.has(key);
}

export function clonePropModel(
  key: ModelKey,
  targetHeight: number,
  opts: {
    tintHex?: number;
    emissiveHex?: number;
    emissiveIntensity?: number;
    rotY?: number;
  } = {},
): THREE.Group | null {
  const entry = cache.get(key);
  if (!entry) return null;

  const wrapper = new THREE.Group();
  const cloned = entry.gltf.scene.clone(true);
  const h = Math.max(0.001, entry.size.y);
  const scale = targetHeight / h;

  cloned.scale.setScalar(scale);
  cloned.position.set(
    -entry.center.x * scale,
    -entry.minY * scale,
    -entry.center.z * scale,
  );
  if (opts.rotY) {
    wrapper.rotation.y = opts.rotY;
  }

  if (opts.tintHex !== undefined || opts.emissiveHex !== undefined) {
    cloned.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh && mesh.material instanceof THREE.MeshStandardMaterial) {
        const m = mesh.material.clone();
        if (opts.tintHex !== undefined) m.color.multiply(new THREE.Color(opts.tintHex));
        if (opts.emissiveHex !== undefined) {
          m.emissive.setHex(opts.emissiveHex);
          m.emissiveIntensity = opts.emissiveIntensity ?? 0.25;
        }
        mesh.material = m;
        mesh.userData.disposeMat = true;
      }
    });
  }

  wrapper.add(cloned);
  return wrapper;
}

export interface AnimatedCharRig {
  root: THREE.Group;
  inner: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  actions: Map<string, THREE.AnimationAction>;
  currentAction: string;
  baseMaterials: Array<{
    mat: THREE.MeshStandardMaterial;
    origColor: THREE.Color;
    origEmissive: THREE.Color;
    origIntensity: number;
  }>;
  play: (name: string, once?: boolean, fade?: number) => void;
  update: (dt: number) => void;
}

export interface AnimatedCharOptions {
  tintHex?: number;
  emissiveHex?: number;
  emissiveIntensity?: number;
  roughness?: number;
  metalness?: number;
  transparent?: boolean;
  opacity?: number;
  hideNodes?: string[];
  rotYOffset?: number;
}

export function createAnimatedChar(
  key: ModelKey,
  targetHeight: number,
  opts: AnimatedCharOptions | number = {},
): AnimatedCharRig | null {
  const entry = cache.get(key);
  if (!entry) return null;

  const options: AnimatedCharOptions = typeof opts === 'number' ? { tintHex: opts } : opts;

  const root = new THREE.Group();
  const cloned = SkeletonUtils.clone(entry.gltf.scene);
  const h = Math.max(0.001, entry.size.y);
  const scale = targetHeight / h;

  cloned.scale.setScalar(scale);
  cloned.position.set(
    -entry.center.x * scale,
    -entry.minY * scale,
    -entry.center.z * scale,
  );
  if (options.rotYOffset) {
    cloned.rotation.y = options.rotYOffset;
  }

  const hideSet = options.hideNodes ? new Set(options.hideNodes) : null;

  const baseMaterials: AnimatedCharRig['baseMaterials'] = [];
  const matCache = new Map<THREE.Material, THREE.MeshStandardMaterial>();
  cloned.traverse((obj) => {
    if (hideSet && hideSet.has(obj.name)) {
      obj.visible = false;
    }
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      const src = mesh.material;
      if (src instanceof THREE.MeshStandardMaterial) {
        let clonedMat = matCache.get(src);
        if (!clonedMat) {
          clonedMat = src.clone();
          if (options.tintHex !== undefined) {
            clonedMat.color.multiply(new THREE.Color(options.tintHex));
          }
          if (options.emissiveHex !== undefined) {
            clonedMat.emissive.setHex(options.emissiveHex);
            clonedMat.emissiveIntensity = options.emissiveIntensity ?? 0.35;
          }
          if (options.roughness !== undefined) clonedMat.roughness = options.roughness;
          if (options.metalness !== undefined) clonedMat.metalness = options.metalness;
          if (options.transparent !== undefined) clonedMat.transparent = options.transparent;
          if (options.opacity !== undefined) clonedMat.opacity = options.opacity;
          matCache.set(src, clonedMat);
          baseMaterials.push({
            mat: clonedMat,
            origColor: clonedMat.color.clone(),
            origEmissive: clonedMat.emissive.clone(),
            origIntensity: clonedMat.emissiveIntensity,
          });
        }
        mesh.material = clonedMat;
        mesh.userData.disposeMat = true;
      }
    }
  });

  root.add(cloned);

  const mixer = new THREE.AnimationMixer(cloned);
  const actions = new Map<string, THREE.AnimationAction>();
  for (const clip of entry.gltf.animations) {
    actions.set(clip.name, mixer.clipAction(clip));
  }

  const firstAction = actions.values().next().value as THREE.AnimationAction | undefined;

  const rig: AnimatedCharRig = {
    root,
    inner: cloned,
    mixer,
    actions,
    currentAction: '',
    baseMaterials,
    play(name: string, once = false, fade = 0.14) {
      const next =
        actions.get(name) ??
        actions.get('Idle') ??
        actions.get('IdleFinal') ??
        actions.get('Slime_Idle') ??
        firstAction;
      if (!next) return;
      const resolvedName = next.getClip().name;
      if (rig.currentAction === resolvedName && !once) return;
      const prev = actions.get(rig.currentAction);
      next.reset();
      if (once) {
        next.setLoop(THREE.LoopOnce, 1);
        next.clampWhenFinished = true;
      } else {
        next.setLoop(THREE.LoopRepeat, Infinity);
      }
      if (prev && prev !== next) {
        prev.fadeOut(fade);
        next.fadeIn(fade);
      }
      next.play();
      rig.currentAction = resolvedName;
    },
    update(dt: number) {
      mixer.update(dt);
    },
  };

  rig.play('Idle', false, 0);
  return rig;
}

const KNIGHT_ARMOR_TINTS = [0xffffff, 0xc4926e, 0xd8e4f0, 0x8ad8ff, 0xe87358];
const KNIGHT_ARMOR_METAL = [0.15, 0.25, 0.58, 0.65, 0.72];
const KNIGHT_SWORD_TINTS = [0xc2b29f, 0xf29f5e, 0xe4edf5, 0x7ae8ff, 0xff8a3d, 0xffe670];

export function applyKnightEquipment(
  rig: AnimatedCharRig,
  armorTier: number,
  swordTier: number,
): void {
  const showHelmet = armorTier >= 2;
  const showCape = armorTier >= 1;
  const activeShield =
    armorTier <= 0
      ? ''
      : armorTier === 1
      ? 'Badge_Shield'
      : armorTier === 2
      ? 'Round_Shield'
      : armorTier === 3
      ? 'Rectangle_Shield'
      : 'Spike_Shield';
  const useTwoHand = swordTier >= 3;

  const shieldNames = new Set(['Badge_Shield', 'Round_Shield', 'Rectangle_Shield', 'Spike_Shield']);
  const swordTint = KNIGHT_SWORD_TINTS[Math.min(swordTier, KNIGHT_SWORD_TINTS.length - 1)];
  const armorTint = KNIGHT_ARMOR_TINTS[Math.min(armorTier, KNIGHT_ARMOR_TINTS.length - 1)];
  const armorMetal = KNIGHT_ARMOR_METAL[Math.min(armorTier, KNIGHT_ARMOR_METAL.length - 1)];

  rig.inner.traverse((obj) => {
    if (obj.name === 'Knight_Helmet') obj.visible = showHelmet;
    else if (obj.name === 'Knight_Cape') obj.visible = showCape;
    else if (shieldNames.has(obj.name)) obj.visible = obj.name === activeShield;
    else if (obj.name === '1H_Sword') obj.visible = !useTwoHand;
    else if (obj.name === '2H_Sword') obj.visible = useTwoHand;
    else if (obj.name === '1H_Sword_Offhand') obj.visible = false;

    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh && mesh.material instanceof THREE.MeshStandardMaterial) {
      if (obj.name === '1H_Sword' || obj.name === '2H_Sword' || shieldNames.has(obj.name)) {
        if (!mesh.userData.weaponCloned) {
          const clonedMat = mesh.material.clone() as THREE.MeshStandardMaterial;
          mesh.material = clonedMat;
          mesh.userData.weaponCloned = true;
          mesh.userData.origColor = clonedMat.color.clone();
          mesh.userData.disposeMat = true;
          rig.baseMaterials.push({
            mat: clonedMat,
            origColor: clonedMat.color.clone(),
            origEmissive: clonedMat.emissive.clone(),
            origIntensity: clonedMat.emissiveIntensity,
          });
        }
        const m = mesh.material as THREE.MeshStandardMaterial;
        const baseCol = (mesh.userData.origColor as THREE.Color | undefined) ?? new THREE.Color(0xffffff);
        if (obj.name === '1H_Sword' || obj.name === '2H_Sword') {
          m.color.copy(baseCol).multiply(new THREE.Color(swordTint));
          m.metalness = swordTier >= 2 ? 0.78 : 0.45;
          m.roughness = swordTier >= 2 ? 0.24 : 0.45;
          if (swordTier >= 3) {
            m.emissive.setHex(swordTint);
            m.emissiveIntensity = swordTier === 5 ? 0.95 : 0.65;
          } else {
            m.emissive.setHex(0x000000);
            m.emissiveIntensity = 0;
          }
        } else {
          m.color.copy(baseCol).multiply(new THREE.Color(armorTint));
          m.metalness = armorMetal;
        }
        const bm = rig.baseMaterials.find((entry) => entry.mat === m);
        if (bm) {
          bm.origEmissive.copy(m.emissive);
          bm.origIntensity = m.emissiveIntensity;
        }
      }
    }
  });

  // Update body armor tint & metallic sheen cleanly
  for (const bm of rig.baseMaterials) {
    // Only update shared body armor material (not custom sword/shield material)
    if (bm.mat.name === 'knight_texture') {
      bm.mat.color.copy(bm.origColor).multiply(new THREE.Color(armorTint));
      bm.mat.metalness = armorMetal;
      if (armorTier >= 3) {
        bm.origEmissive.setHex(armorTier === 4 ? 0x52180c : 0x163d54);
        bm.origIntensity = 0.28;
      } else {
        bm.origEmissive.setHex(0x000000);
        bm.origIntensity = 0;
      }
      bm.mat.emissive.copy(bm.origEmissive);
      bm.mat.emissiveIntensity = bm.origIntensity;
    }
  }
}
