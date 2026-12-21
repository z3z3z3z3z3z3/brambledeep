import * as THREE from 'three';
import { GLTFLoader, GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

export type ModelKey =
  | 'knight'
  | 'mage'
  | 'rogue'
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

const MODEL_URLS: Record<ModelKey, string> = {
  knight: '/models/knight.glb',
  mage: '/models/mage.glb',
  rogue: '/models/rogue.glb',
  house: '/models/house.glb',
  blacksmith: '/models/blacksmith.glb',
  well: '/models/well.glb',
  pine_tree: '/models/pine_tree.glb',
  bush_berries: '/models/bush_berries.glb',
  rock_moss: '/models/rock_moss.glb',
  chest_gold: '/models/chest_gold.glb',
  barrel: '/models/barrel.glb',
  crate: '/models/crate.glb',
  pillar: '/models/pillar.glb',
  torch: '/models/torch.glb',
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

function loadOne(key: ModelKey): void {
  if (cache.has(key) || loading.has(key)) return;
  loading.add(key);
  _loader.load(
    MODEL_URLS[key],
    (gltf) => {
      // Ensure shadows & PBR color tuning on all imported meshes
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
    },
    undefined,
    () => {
      loading.delete(key);
    },
  );
}

let started = false;
export function preloadAllModels(): void {
  if (started) return;
  started = true;
  // Load lightweight environment props first, then rigged characters
  const order: ModelKey[] = [
    'house',
    'blacksmith',
    'well',
    'pine_tree',
    'bush_berries',
    'rock_moss',
    'chest_gold',
    'barrel',
    'crate',
    'pillar',
    'torch',
    'knight',
    'rogue',
    'mage',
  ];
  for (const key of order) loadOne(key);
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
    origEmissive: THREE.Color;
    origIntensity: number;
  }>;
  play: (name: string, once?: boolean, fade?: number) => void;
  update: (dt: number) => void;
}

export function createAnimatedChar(
  key: ModelKey,
  targetHeight: number,
  tintHex?: number,
): AnimatedCharRig | null {
  const entry = cache.get(key);
  if (!entry) return null;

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

  // Clone materials per character so hit-flashes don't flash every instance at once
  const baseMaterials: AnimatedCharRig['baseMaterials'] = [];
  const matCache = new Map<THREE.Material, THREE.MeshStandardMaterial>();
  cloned.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      // Avoid frustrating frustum-clipping of skinned meshes
      mesh.frustumCulled = false;
      const src = mesh.material;
      if (src instanceof THREE.MeshStandardMaterial) {
        let clonedMat = matCache.get(src);
        if (!clonedMat) {
          clonedMat = src.clone();
          if (tintHex !== undefined) {
            clonedMat.color.multiply(new THREE.Color(tintHex));
          }
          matCache.set(src, clonedMat);
          baseMaterials.push({
            mat: clonedMat,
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

  const rig: AnimatedCharRig = {
    root,
    inner: cloned,
    mixer,
    actions,
    currentAction: '',
    baseMaterials,
    play(name: string, once = false, fade = 0.14) {
      const next = actions.get(name) ?? actions.get('Idle');
      if (!next) return;
      if (rig.currentAction === name && !once) return;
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
      rig.currentAction = name;
    },
    update(dt: number) {
      mixer.update(dt);
    },
  };

  rig.play('Idle', false, 0);
  return rig;
}
