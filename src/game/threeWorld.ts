import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { BiomePalette } from './constants';
import {
  AnimatedCharRig,
  applyKnightEquipment,
  clonePropModel,
  createAnimatedChar,
  getModelVersion,
  hasModel,
  preloadAllModels,
} from './modelLibrary';
import { buildEnemy3D, buildPlayer3D, buildProp3D, EnemyVisual, PlayerRig, UNIT_SCALE } from './threeModels';
import { getMonsterTextures, getTerrainTextures, getWorldTextures } from './threeTextures';
import {
  BombEntity,
  CropPlot,
  Enemy,
  EnemyDeathGhost,
  HazardZone,
  LightningArc,
  LootDrop,
  Particle,
  Projectile,
  SlashEffect,
  TileType,
  WorldProp,
} from './types';

export interface ThreeRenderState {
  mapKey: string;
  time: number;
  dt: number;
  inDungeon: boolean;
  biome: BiomePalette;
  tiles: TileType[][];
  props: WorldProp[];
  enemies: Enemy[];
  dyingEnemies: EnemyDeathGhost[];
  lightningArcs: LightningArc[];
  drops: LootDrop[];
  bombs: BombEntity[];
  projectiles: Projectile[];
  hazards: HazardZone[];
  particles: Particle[];
  slashes: SlashEffect[];
  decals: Array<{ x: number; y: number; r: number; color: string; alpha: number }>;
  plots: CropPlot[];
  px: number;
  py: number;
  aimAngle: number;
  moving: boolean;
  walkPhase: number;
  dashActive: boolean;
  attackAnimTimer: number;
  comboStep: number;
  playerFlashTimer: number;
  armorTier: number;
  swordTier: number;
  bossIntroPct?: number;
  shakeX: number;
  shakeY: number;
}

interface PropEntry {
  group: THREE.Group;
  type: WorldProp['type'];
  plotSig: string;
  baseX: number;
  baseZ: number;
}

interface DynamicMeshEntry {
  obj: THREE.Object3D;
  kind: string;
}

const _vec3 = new THREE.Vector3();
const _vec3b = new THREE.Vector3();
const _projVec = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _mat4 = new THREE.Matrix4();
const _scaleVec = new THREE.Vector3();
const _color = new THREE.Color();
const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _raycaster = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
const _camOffset = new THREE.Vector3(0, 11.4, 9.6);
const _camLookTarget = new THREE.Vector3();
const _whiteColor = new THREE.Color(0xffffff);

const sharedDropCoinGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.06, 12);
const sharedDropGemGeo = new THREE.OctahedronGeometry(0.16, 0);
const sharedDropSphereGeo = new THREE.SphereGeometry(0.17, 10, 8);
const sharedBombGeo = new THREE.SphereGeometry(0.24, 14, 12);
const sharedSparkGeo = new THREE.SphereGeometry(0.08, 8, 6);
const sharedRingGeo = new THREE.RingGeometry(0.76, 1.0, 28);
const sharedDiscGeo = new THREE.CircleGeometry(1.0, 28);
const sharedParticleBox = new THREE.BoxGeometry(1, 1, 1);
const sharedArrowGeo = new THREE.ConeGeometry(0.08, 0.65, 6);
sharedArrowGeo.rotateX(Math.PI / 2);

function makeJaggedRockGeo(): THREE.BufferGeometry {
  const geo = new THREE.DodecahedronGeometry(0.55, 1);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n =
      Math.sin(v.x * 7.3 + 0.9) * Math.cos(v.y * 6.1 - 0.5) * 0.22 +
      Math.cos(v.z * 8.4 + v.x * 3.7) * 0.16;
    v.multiplyScalar(1 + n);
    if (v.y < 0) v.y *= 0.68;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}
const sharedCavernRockGeo = makeJaggedRockGeo();

function makeRadialHaloTexture(): THREE.CanvasTexture {
  const sz = 128;
  const c = document.createElement('canvas');
  c.width = sz;
  c.height = sz;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(sz / 2, sz / 2, 2, sz / 2, sz / 2, sz / 2);
  grad.addColorStop(0, 'rgba(255,255,255,0.92)');
  grad.addColorStop(0.32, 'rgba(255,255,255,0.45)');
  grad.addColorStop(0.7, 'rgba(255,255,255,0.12)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, sz, sz);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeWallBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const sz = 128;
  const c = document.createElement('canvas');
  c.width = sz;
  c.height = sz;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#262626';
  ctx.fillRect(0, 0, sz, sz);
  for (let row = 0; row < 4; row++) {
    const y = row * 32;
    const shift = (row % 2) * 28;
    for (let col = -1; col < 3; col++) {
      const x = col * 64 + shift;
      const g = 185 + ((row * 17 + col * 31) % 45);
      ctx.fillStyle = `rgb(${g},${g},${g})`;
      ctx.fillRect(x + 3, y + 3, 58, 26);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

function makeFloorBumpTexture(style: 'GRASS' | 'STONE' | 'DIRT' | 'WOOD' | 'SOIL', maxAnisotropy: number): THREE.CanvasTexture {
  const sz = 128;
  const c = document.createElement('canvas');
  c.width = sz;
  c.height = sz;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, sz, sz);
  let s = 4201;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
  if (style === 'STONE') {
    ctx.fillStyle = '#c4c4c4';
    ctx.fillRect(4, 4, sz - 8, sz - 8);
    ctx.strokeStyle = '#202020';
    ctx.lineWidth = 5;
    ctx.strokeRect(2, 2, sz - 4, sz - 4);
    ctx.beginPath();
    ctx.moveTo(0, sz * 0.5);
    ctx.lineTo(sz, sz * 0.5);
    ctx.moveTo(sz * 0.5, 0);
    ctx.lineTo(sz * 0.5, sz * 0.5);
    ctx.moveTo(sz * 0.25, sz * 0.5);
    ctx.lineTo(sz * 0.25, sz);
    ctx.stroke();
  } else if (style === 'WOOD') {
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#bcbcbc' : '#a6a6a6';
      ctx.fillRect(0, i * 32 + 2, sz, 28);
      ctx.fillStyle = '#242424';
      ctx.fillRect(0, i * 32, sz, 3);
    }
  } else {
    for (let i = 0; i < 160; i++) {
      const g = 90 + Math.floor(rand() * 110);
      ctx.fillStyle = `rgb(${g},${g},${g})`;
      ctx.beginPath();
      ctx.arc(rand() * sz, rand() * sz, 2 + rand() * 7, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

const CINEMATIC_GRADE_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uVignette: { value: 0.28 },
    uSaturation: { value: 1.1 },
    uContrast: { value: 1.05 },
    uShadowTint: { value: new THREE.Color(0x10282a) },
    uHighlightTint: { value: new THREE.Color(0xffe8cc) },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uVignette;
    uniform float uSaturation;
    uniform float uContrast;
    uniform vec3 uShadowTint;
    uniform vec3 uHighlightTint;
    varying vec2 vUv;

    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 col = max(vec3(0.0), texel.rgb);

      // Gentle HDR-safe linear split-toning (tints shadows without crushing blacks)
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      float shadowMask = 1.0 - smoothstep(0.0, 0.32, lum);
      col += uShadowTint * shadowMask * 0.045;
      col = mix(col, col * uHighlightTint, smoothstep(0.35, 1.15, lum) * 0.14);

      // Linear pivot contrast around 18% middle gray (0.0 stays 0.0, zero black-crush!)
      col = pow(max(col, vec3(0.0)) / 0.18, vec3(uContrast)) * 0.18;

      // Clean jewel-toned saturation lift
      float newLum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(newLum), col, uSaturation);

      // Soft outer corner framing vignette (keeps center combat arena bright & readable)
      vec2 center = vUv - 0.5;
      float dist = dot(center, center);
      float vig = smoothstep(0.24, 0.9, dist * 1.35);
      col *= (1.0 - vig * uVignette);

      gl_FragColor = vec4(max(vec3(0.0), col), texel.a);
    }
  `,
};

function makeWaterShaderMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vWorldXZ;
      varying float vWave;
      void main() {
        #ifdef USE_INSTANCING
          vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
        #else
          vec4 wp = modelMatrix * vec4(position, 1.0);
        #endif
        float w = sin(wp.x * 2.3 + uTime * 2.1) * 0.024 + cos(wp.z * 2.7 - uTime * 1.7) * 0.02;
        wp.y += w;
        vWorldXZ = wp.xz;
        vWave = w;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vWorldXZ;
      varying float vWave;

      float causticPattern(vec2 p, float t) {
        float c1 = sin(p.x * 3.8 + sin(p.y * 2.9 + t * 1.1) + t * 1.3);
        float c2 = cos(p.y * 4.1 + cos(p.x * 3.1 - t * 0.9) - t * 1.15);
        return pow(clamp((c1 * c2) * 0.5 + 0.5, 0.0, 1.0), 3.0);
      }

      void main() {
        vec2 uv1 = vWorldXZ * 0.95 + vec2(uTime * 0.14, uTime * 0.09);
        vec2 uv2 = vWorldXZ * 1.35 - vec2(uTime * 0.11, -uTime * 0.13);
        float c = causticPattern(uv1, uTime) * 0.6 + causticPattern(uv2, uTime * 1.1) * 0.55;
        vec3 deep = vec3(0.08, 0.34, 0.58);
        vec3 shallow = vec3(0.18, 0.64, 0.85);
        vec3 foam = vec3(0.76, 0.96, 1.0);
        vec3 col = mix(deep, shallow, clamp(vWave * 11.0 + 0.52, 0.0, 1.0));
        col += foam * smoothstep(0.45, 0.95, c) * 0.42;
        // Soft glistening specular sun glint
        float spec = pow(clamp(sin(vWorldXZ.x * 5.2 + uTime * 2.8) * cos(vWorldXZ.y * 4.7 - uTime * 2.2), 0.0, 1.0), 10.0);
        col += vec3(0.95, 0.98, 1.0) * spec * 0.48;
        gl_FragColor = vec4(col, 0.88);
      }
    `,
  });
}

function makeLavaShaderMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vWorldXZ;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldXZ = wp.xz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vWorldXZ;
      void main() {
        vec2 p = vWorldXZ * 0.55;
        float f1 = sin(p.x * 2.1 + uTime * 0.85) * cos(p.y * 1.9 - uTime * 0.65);
        float f2 = sin((p.x + p.y) * 2.8 - uTime * 1.15);
        float vein = pow(clamp((f1 + f2) * 0.35 + 0.55, 0.0, 1.0), 3.2);
        vec3 crust = vec3(0.08, 0.03, 0.04);
        vec3 magma = vec3(0.95, 0.25, 0.04);
        vec3 hot = vec3(1.35, 0.78, 0.22);
        vec3 col = mix(crust, magma, smoothstep(0.18, 0.62, vein));
        col = mix(col, hot, smoothstep(0.65, 0.96, vein));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

function makeLightShaftMaterial(colorHex: number, opacity = 0.09): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        float fresnel = pow(abs(dot(vNormal, vViewDir)), 1.6);
        float vertical = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.15, vUv.y);
        float shimmer = 0.88 + 0.12 * sin(uTime * 1.4 + vUv.x * 12.0);
        gl_FragColor = vec4(uColor, uOpacity * fresnel * vertical * shimmer);
      }
    `,
  });
}

function makeHadesMoodEnv(pmrem: THREE.PMREMGenerator): THREE.WebGLRenderTarget {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x1b2738);

  const disposables: Array<{ geo: THREE.BufferGeometry; mat: THREE.Material }> = [];
  const addCard = (
    w: number,
    h: number,
    color: THREE.Color,
    x: number,
    y: number,
    z: number,
  ) => {
    const geo = new THREE.PlaneGeometry(w, h);
    const mat = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, toneMapped: false });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.lookAt(0, 0, 0);
    envScene.add(mesh);
    disposables.push({ geo, mat });
  };

  // Enclosed HDR gradient dome + warm/cool dual-tone specular cards for crisp Hades reflections
  const domeGeo = new THREE.SphereGeometry(20, 16, 12);
  const domeMat = new THREE.MeshStandardMaterial({
    color: 0x263c54,
    roughness: 0.9,
    metalness: 0.0,
    side: THREE.BackSide,
  });
  const dome = new THREE.Mesh(domeGeo, domeMat);
  const domeLight = new THREE.HemisphereLight(0x5280a8, 0x241634, 2.2);
  envScene.add(dome, domeLight);
  disposables.push({ geo: domeGeo, mat: domeMat });

  // Warm key softbox (left-front) + cool cyan/emerald rim softbox (right-back) + sky/ground accents
  addCard(10, 7, new THREE.Color(2.4, 1.55, 0.88), -9, 6, 5);
  addCard(11, 7, new THREE.Color(0.55, 1.85, 2.15), 10, 5, -9);
  addCard(12, 8, new THREE.Color(0.75, 1.1, 1.55), 0, 11, 0);
  addCard(12, 8, new THREE.Color(0.45, 0.25, 0.42), 0, -9, 0);

  const rt = pmrem.fromScene(envScene, 0.04);
  for (const d of disposables) {
    d.geo.dispose();
    d.mat.dispose();
  }
  return rt;
}

function detectSoftwareGl(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  try {
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (!dbg) return false;
    const rendererStr = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) ?? '');
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
  } catch {
    return false;
  }
}

function makeProceduralTileTexture(
  baseHex: string,
  altHex: string,
  speckHex: string,
  style: 'GRASS' | 'STONE' | 'DIRT' | 'WOOD' | 'WALL' | 'WATER' | 'SOIL',
  maxAnisotropy: number,
  seedOffset = 0,
): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  let s = 1337 + seedOffset * 97;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  if (style === 'GRASS') {
    for (let i = 0; i < 42; i++) {
      ctx.fillStyle = rand() > 0.5 ? altHex : speckHex;
      ctx.globalAlpha = 0.25 + rand() * 0.25;
      ctx.beginPath();
      ctx.ellipse(rand() * size, rand() * size, 6 + rand() * 14, 4 + rand() * 10, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = speckHex;
    ctx.lineWidth = 2;
    for (let i = 0; i < 28; i++) {
      const x = rand() * size;
      const y = rand() * size;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (rand() - 0.5) * 8, y - 5 - rand() * 8);
      ctx.stroke();
    }
  } else if (style === 'STONE') {
    // High-contrast painted flagstones with bold ink seams + glowing biome cracks
    ctx.globalAlpha = 0.45;
    ctx.strokeStyle = '#0c0806';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, size - 4, size - 4);
    ctx.beginPath();
    ctx.moveTo(0, size * 0.5);
    ctx.lineTo(size, size * 0.5);
    ctx.moveTo(size * 0.5, 0);
    ctx.lineTo(size * 0.5, size * 0.5);
    ctx.moveTo(size * 0.25, size * 0.5);
    ctx.lineTo(size * 0.25, size);
    ctx.stroke();

    // Painterly subtle bevel highlight on upper stone faces
    ctx.globalAlpha = 0.14;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(6, 6);
    ctx.lineTo(size * 0.5 - 4, 6);
    ctx.moveTo(6, size * 0.5 + 4);
    ctx.lineTo(size - 6, size * 0.5 + 4);
    ctx.stroke();

    for (let i = 0; i < 62; i++) {
      ctx.fillStyle = rand() > 0.35 ? altHex : speckHex;
      ctx.globalAlpha = 0.18 + rand() * 0.22;
      const r = 2 + rand() * 5;
      ctx.fillRect(rand() * size, rand() * size, r, r);
    }

    // Dramatic glowing biome veins (lava fissures / frost fractures / emerald moss cracks)
    if (rand() > 0.35) {
      ctx.globalAlpha = 0.52;
      ctx.strokeStyle = speckHex;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      const sx = rand() * size * 0.4;
      const sy = rand() * size;
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + 24 + rand() * 20, sy + (rand() - 0.5) * 28);
      ctx.lineTo(sx + 56 + rand() * 24, sy + (rand() - 0.5) * 34);
      ctx.stroke();
    }
  } else if (style === 'WALL') {
    // Layered masonry rock bricks
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);
    for (let row = 0; row < 4; row++) {
      const y = row * 32;
      const shift = (row % 2) * 28;
      for (let col = -1; col < 3; col++) {
        const x = col * 64 + shift;
        ctx.fillStyle = rand() > 0.45 ? altHex : baseHex;
        ctx.globalAlpha = 0.72;
        ctx.fillRect(x + 2, y + 2, 60, 28);
        ctx.strokeStyle = speckHex;
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 2, y + 2, 60, 28);
      }
    }
    // Slight mossy/top highlight noise
    for (let i = 0; i < 24; i++) {
      ctx.fillStyle = rand() > 0.5 ? '#ffffff' : '#000000';
      ctx.globalAlpha = 0.06;
      ctx.fillRect(rand() * size, rand() * size, 6 + rand() * 14, 4 + rand() * 8);
    }
  } else if (style === 'DIRT' || style === 'SOIL') {
    for (let i = 0; i < 75; i++) {
      ctx.fillStyle = rand() > 0.45 ? altHex : speckHex;
      ctx.globalAlpha = 0.28 + rand() * 0.28;
      ctx.beginPath();
      ctx.arc(rand() * size, rand() * size, 2 + rand() * 6, 0, Math.PI * 2);
      ctx.fill();
    }
    if (style === 'SOIL') {
      ctx.globalAlpha = 0.3;
      ctx.strokeStyle = '#241409';
      ctx.lineWidth = 5;
      for (let y = 16; y < size; y += 26) {
        ctx.beginPath();
        ctx.moveTo(8, y);
        ctx.lineTo(size - 8, y);
        ctx.stroke();
      }
    }
  } else if (style === 'WOOD') {
    for (let i = 0; i < 4; i++) {
      const y = i * 32;
      ctx.fillStyle = i % 2 === 0 ? baseHex : altHex;
      ctx.fillRect(0, y, size, 31);
      ctx.strokeStyle = speckHex;
      ctx.globalAlpha = 0.4;
      ctx.lineWidth = 2;
      ctx.strokeRect(1, y + 1, size - 2, 30);
    }
  } else if (style === 'WATER') {
    for (let i = 0; i < 16; i++) {
      ctx.strokeStyle = speckHex;
      ctx.globalAlpha = 0.32;
      ctx.lineWidth = 3;
      const y = (i / 16) * size;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.quadraticCurveTo(size * 0.25, y + 5, size * 0.5, y);
      ctx.quadraticCurveTo(size * 0.75, y - 5, size, y);
      ctx.stroke();
    }
  }

  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

function disposeObjectTree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      // Shared unit geometries from threeModels/threeWorld are kept alive; dispose only custom materials created per instance if needed
      // We dispose dynamic materials safely when clearing a map group only for terrain/instanced meshes we own.
      if (mesh.userData.disposeGeo && mesh.geometry) {
        mesh.geometry.dispose();
      }
      if (mesh.userData.disposeMat && mesh.material) {
        if (Array.isArray(mesh.material)) mesh.material.forEach((m) => m.dispose());
        else mesh.material.dispose();
      }
    }
  });
}

function getPlotSignature(p: WorldProp, plots: CropPlot[]): string {
  if (p.type === 'GARDEN_PLOT' && p.plotIndex !== undefined) {
    const pl = plots[p.plotIndex];
    if (!pl) return 'empty';
    return `${pl.cropId ?? 'none'}:${pl.ready ? 1 : 0}`;
  }
  return p.used ? 'used' : 'active';
}

export class ThreeWorldRenderer {
  private mount: HTMLDivElement;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private gradePass: ShaderPass | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private envRT: THREE.WebGLRenderTarget;
  private maxAnisotropy: number;
  private isSoftwareGl: boolean;

  private keyLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private playerLight: THREE.PointLight;
  private sconceLights: THREE.PointLight[] = [];

  private mapGroup: THREE.Group = new THREE.Group();
  private propsGroup: THREE.Group = new THREE.Group();
  private enemiesGroup: THREE.Group = new THREE.Group();
  private dynamicGroup: THREE.Group = new THREE.Group();
  private particlesMesh: THREE.InstancedMesh;
  private static readonly MAX_PARTICLES = 220;

  // Persistent 3D floor decals (slime splatters & bomb scorch marks)
  private decalMesh: THREE.InstancedMesh;
  private static readonly MAX_DECALS = 64;

  // Soft additive ground glow halos (drops, projectiles, braziers, ladders)
  private haloTex: THREE.CanvasTexture;
  private haloMesh: THREE.InstancedMesh;
  private static readonly MAX_HALOS = 96;

  // Expanding 3D shockwave rings (boss slams & bomb blasts)
  private shockwavePool: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; age: number; maxAge: number; maxRadius: number; active: boolean }> = [];
  private lastBombPositions = new Map<number, { x: number; z: number; r: number }>();
  private lastHazardPositions = new Map<number, { x: number; z: number; r: number; color: string }>();

  // Ambient floating biome motes (embers / frost crystals / spores / sunlit pollen)
  private moteMesh: THREE.InstancedMesh;
  private static readonly MAX_MOTES = 64;
  private moteSeeds: Array<{ ox: number; oz: number; h: number; speed: number; phase: number }> = [];

  private terrainTextures: THREE.Texture[] = [];
  private propMap = new Map<number, PropEntry>();
  private enemyMap = new Map<number, EnemyVisual>();
  private dropMap = new Map<number, DynamicMeshEntry>();
  private bombMap = new Map<number, DynamicMeshEntry>();
  private projMap = new Map<number, DynamicMeshEntry>();
  private hazardMap = new Map<number, THREE.Group>();
  private slashPool: THREE.Mesh[] = [];
  private slashMatPool: THREE.MeshBasicMaterial[] = [];
  private slashCorePool: THREE.Mesh[] = [];
  private slashCoreMatPool: THREE.MeshBasicMaterial[] = [];
  private slashArcGeo = new THREE.RingGeometry(0.42, 1.0, 24, 1, -0.78, 1.56);
  private slashCoreGeo = new THREE.RingGeometry(0.84, 1.03, 24, 1, -0.74, 1.48);
  private slashSpinGeo = new THREE.RingGeometry(0.4, 1.0, 32, 1, 0, Math.PI * 2);
  private slashSpinCoreGeo = new THREE.RingGeometry(0.82, 1.03, 32, 1, 0, Math.PI * 2);

  private playerRig: PlayerRig | null = null;
  private playerAnimChar: AnimatedCharRig | null = null;
  private playerAnimArmorTier = -1;
  private playerAnimSwordTier = -1;
  private lastModelVersion = 0;
  private pillarModelLoadedOnMap = false;
  private currentMapKey = '';
  private cameraInitialized = false;
  private waterMeshes: THREE.Mesh[] = [];
  private waterShaderMat: THREE.ShaderMaterial | null = null;
  private lavaShaderMat: THREE.ShaderMaterial | null = null;
  private lightShaftMats: THREE.ShaderMaterial[] = [];
  private lightningLines: Array<{ line: THREE.Line; mat: THREE.LineBasicMaterial; posAttr: THREE.BufferAttribute }> = [];
  private deathMeshMap = new Map<number, THREE.Mesh>();
  private contactShadowMesh: THREE.InstancedMesh;
  private static readonly MAX_CONTACT_SHADOWS = 140;
  private grassTuftMesh: THREE.InstancedMesh | null = null;
  private grassTuftSeeds: Array<{ x: number; z: number; s: number; p: number }> = [];
  private bossSigilRing: THREE.Mesh | null = null;
  private abyssBorderMat: THREE.MeshBasicMaterial | null = null;
  private basePlayerLightIntensity = 4.2;

  constructor(mount: HTMLDivElement) {
    this.mount = mount;
    preloadAllModels();
    const probe = document.createElement('canvas');
    const glProbe = probe.getContext('webgl2') || probe.getContext('webgl');
    this.isSoftwareGl = glProbe ? detectSoftwareGl(glProbe) : false;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.maxAnisotropy = this.renderer.capabilities.getMaxAnisotropy();

    const w = Math.max(320, mount.clientWidth || window.innerWidth);
    const h = Math.max(320, mount.clientHeight || window.innerHeight);
    this.renderer.setSize(w, h);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    mount.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x1a2230);
    this.scene.fog = new THREE.Fog(0x1a2230, 25, 58);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = makeHadesMoodEnv(pmrem);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.58;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.4, 140);
    this.camera.position.set(0, 11.4, 9.6);
    this.camera.lookAt(0, 0, 0);

    // Hades-inspired 3-point warm-key / jewel-shadow fill / opposite vivid back-rim rig
    this.hemiLight = new THREE.HemisphereLight(0x7ca2cf, 0x241a2b, 0.88);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xffd6a3, 2.2);
    this.keyLight.position.set(-10, 16, 5);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.radius = 2.4;
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 55;
    const d = 14;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.00035;
    this.keyLight.shadow.normalBias = 0.025;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    // Opposite vivid Hades rim light separating characters & rock silhouettes cleanly
    this.rimLight = new THREE.DirectionalLight(0x40ebba, 1.5);
    this.rimLight.position.set(11, 9, -11);
    this.scene.add(this.rimLight);

    // Wide, gentle personal lantern aura (positioned high enough not to blow out hero helmet)
    this.playerLight = new THREE.PointLight(0xffb45c, 1.15, 11.5, 1.5);
    this.playerLight.position.set(0, 2.75, 0);
    this.scene.add(this.playerLight);

    // Pre-allocate small pool of warm flickering torchlights in dungeons
    const maxSconces = this.isSoftwareGl ? 2 : 6;
    for (let i = 0; i < maxSconces; i++) {
      const pl = new THREE.PointLight(0xff923d, 0, 12.0, 1.45);
      pl.visible = false;
      this.scene.add(pl);
      this.sconceLights.push(pl);
    }

    this.scene.add(this.mapGroup);
    this.scene.add(this.propsGroup);
    this.scene.add(this.enemiesGroup);
    this.scene.add(this.dynamicGroup);

    // Instanced particle pool for zero-GC bursts
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particlesMesh = new THREE.InstancedMesh(sharedParticleBox, pMat, ThreeWorldRenderer.MAX_PARTICLES);
    this.particlesMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particlesMesh.count = 0;
    this.particlesMesh.frustumCulled = false;
    this.scene.add(this.particlesMesh);

    // Instanced subtle cavern dust & drifting ash motes
    const mMat = new THREE.MeshBasicMaterial({ color: 0xb5a282, transparent: true, opacity: 0.42 });
    this.moteMesh = new THREE.InstancedMesh(sharedParticleBox, mMat, ThreeWorldRenderer.MAX_MOTES);
    this.moteMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.moteMesh.frustumCulled = false;
    for (let i = 0; i < ThreeWorldRenderer.MAX_MOTES; i++) {
      this.moteSeeds.push({
        ox: (Math.random() - 0.5) * 22,
        oz: (Math.random() - 0.5) * 16,
        h: Math.random() * 5.2,
        speed: 0.45 + Math.random() * 0.9,
        phase: Math.random() * Math.PI * 2,
      });
    }
    this.scene.add(this.moteMesh);

    // Instanced persistent 3D floor decals (slime puddles, bomb scorch marks)
    const dGeo = new THREE.CircleGeometry(1.0, 18);
    dGeo.rotateX(-Math.PI / 2);
    const dMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    this.decalMesh = new THREE.InstancedMesh(dGeo, dMat, ThreeWorldRenderer.MAX_DECALS);
    this.decalMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.decalMesh.count = 0;
    this.decalMesh.frustumCulled = false;
    this.scene.add(this.decalMesh);

    // Soft additive ground glow halo pool (drops, projectiles, braziers, ladders)
    this.haloTex = makeRadialHaloTexture();
    const hGeo = new THREE.PlaneGeometry(2.0, 2.0);
    hGeo.rotateX(-Math.PI / 2);
    const hMat = new THREE.MeshBasicMaterial({
      map: this.haloTex,
      color: 0xffffff,
      transparent: true,
      opacity: 0.3,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.haloMesh = new THREE.InstancedMesh(hGeo, hMat, ThreeWorldRenderer.MAX_HALOS);
    this.haloMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.haloMesh.count = 0;
    this.haloMesh.frustumCulled = false;
    this.scene.add(this.haloMesh);

    // Pool of expanding 3D shockwave rings (boss slams & bomb detonations)
    for (let i = 0; i < 12; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffa842,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(sharedRingGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      this.scene.add(mesh);
      this.shockwavePool.push({ mesh, mat, age: 0, maxAge: 0.5, maxRadius: 2, active: false });
    }

    // Pre-allocate double-layer electric additive slash ribbons (saturated trail + white-hot edge)
    for (let i = 0; i < 8; i++) {
      const sm = new THREE.MeshBasicMaterial({
        color: 0xffb347,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(this.slashArcGeo, sm);
      ring.rotation.x = -Math.PI / 2;
      ring.visible = false;
      this.scene.add(ring);
      this.slashPool.push(ring);
      this.slashMatPool.push(sm);

      const cm = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const core = new THREE.Mesh(this.slashCoreGeo, cm);
      core.rotation.x = -Math.PI / 2;
      core.visible = false;
      this.scene.add(core);
      this.slashCorePool.push(core);
      this.slashCoreMatPool.push(cm);
    }

    // Soft ground contact shadow pool (grounds player, enemies, and props heavily on terrain)
    const csGeo = new THREE.PlaneGeometry(2.0, 2.0);
    csGeo.rotateX(-Math.PI / 2);
    const csMat = new THREE.MeshBasicMaterial({
      map: this.haloTex,
      color: 0x050304,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    this.contactShadowMesh = new THREE.InstancedMesh(csGeo, csMat, ThreeWorldRenderer.MAX_CONTACT_SHADOWS);
    this.contactShadowMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.contactShadowMesh.count = 0;
    this.contactShadowMesh.frustumCulled = false;
    this.scene.add(this.contactShadowMesh);

    // Pre-allocated jagged 3D lightning bolt line pool (zero runtime geo allocations)
    for (let i = 0; i < 10; i++) {
      const pts = new Float32Array(7 * 3);
      const geo = new THREE.BufferGeometry();
      const posAttr = new THREE.BufferAttribute(pts, 3);
      geo.setAttribute('position', posAttr);
      const mat = new THREE.LineBasicMaterial({
        color: 0x7ae8ff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
      });
      const line = new THREE.Line(geo, mat);
      line.visible = false;
      line.frustumCulled = false;
      this.scene.add(line);
      this.lightningLines.push({ line, mat, posAttr });
    }

    // Subtle restrained HDR Bloom + Hades Filmic Split-Tone Grading on hardware WebGL
    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.22, 0.35, 0.95);
      this.composer.addPass(this.bloomPass);
      this.gradePass = new ShaderPass(CINEMATIC_GRADE_SHADER);
      this.composer.addPass(this.gradePass);
      this.composer.addPass(new OutputPass());
    }
  }

  private spawnShockwave(x: number, z: number, maxRadius: number, color: THREE.ColorRepresentation, duration = 0.42): void {
    const slot = this.shockwavePool.find((s) => !s.active) ?? this.shockwavePool[0];
    slot.active = true;
    slot.age = 0;
    slot.maxAge = duration;
    slot.maxRadius = Math.max(0.8, maxRadius);
    slot.mat.color.set(color);
    slot.mat.opacity = 0.92;
    slot.mesh.position.set(x, 0.09, z);
    slot.mesh.scale.set(0.25, 0.25, 1);
    slot.mesh.visible = true;
  }

  public resize(width: number, height: number): void {
    const w = Math.max(320, width);
    const h = Math.max(320, height);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      this.bloomPass.setSize(w, h);
    }
  }

  public getAimWorldPoint(clientX: number, clientY: number): { x: number; y: number } | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    _raycaster.setFromCamera(_ndc, this.camera);
    const hit = _raycaster.ray.intersectPlane(_groundPlane, _vec3);
    if (!hit) return null;
    return { x: hit.x / UNIT_SCALE, y: hit.z / UNIT_SCALE };
  }

  public projectWorldToScreen(px: number, py: number, worldY = 1.0): { x: number; y: number; visible: boolean } {
    _projVec.set(px * UNIT_SCALE, worldY, py * UNIT_SCALE).project(this.camera);
    const w = this.renderer.domElement.clientWidth || 1;
    const h = this.renderer.domElement.clientHeight || 1;
    return {
      x: (_projVec.x * 0.5 + 0.5) * w,
      y: (-_projVec.y * 0.5 + 0.5) * h,
      visible: _projVec.z >= -1 && _projVec.z <= 1,
    };
  }

  private clearMap(): void {
    disposeObjectTree(this.mapGroup);
    this.mapGroup.clear();
    this.propsGroup.clear();
    this.propMap.clear();
    this.enemiesGroup.clear();
    this.enemyMap.clear();
    this.dynamicGroup.clear();
    this.dropMap.clear();
    this.bombMap.clear();
    this.projMap.clear();
    this.hazardMap.clear();
    for (const dm of this.deathMeshMap.values()) {
      this.dynamicGroup.remove(dm);
      disposeObjectTree(dm);
    }
    this.deathMeshMap.clear();
    this.waterMeshes = [];
    this.waterShaderMat = null;
    this.lavaShaderMat = null;
    this.lightShaftMats = [];
    this.grassTuftMesh = null;
    this.grassTuftSeeds = [];
    this.abyssBorderMat = null;
    this.lastBombPositions.clear();
    this.lastHazardPositions.clear();
    for (const tex of this.terrainTextures) tex.dispose();
    this.terrainTextures = [];
  }

  private buildTerrain(state: ThreeRenderState): void {
    this.clearMap();
    const { tiles, biome, inDungeon } = state;
    const rows = tiles.length;
    const cols = tiles[0].length;

    // Gloomy, atmospheric dark-fantasy lighting & deep fog per biome
    const moteMat = this.moteMesh.material as THREE.MeshBasicMaterial;
    const terrainTex = getTerrainTextures();
    const worldTex = getWorldTextures();

    if (!inDungeon) {
      // Twilight camp: warm golden sunset key vs cool blue-slate shadow fill
      const sky = 0x1a2230;
      this.scene.background = new THREE.Color(sky);
      this.scene.fog = new THREE.Fog(sky, 25, 58);
      this.scene.environmentIntensity = 0.62;
      this.hemiLight.color.setHex(0x7ca2cf);
      this.hemiLight.groundColor.setHex(0x2d2428);
      this.hemiLight.intensity = 0.92;
      this.keyLight.color.setHex(0xffd296);
      this.keyLight.intensity = 2.3;
      this.rimLight.color.setHex(0x6cb8ff);
      this.rimLight.intensity = 1.1;
      this.renderer.toneMappingExposure = 1.06;
      this.playerLight.color.setHex(0xffb45c);
      this.basePlayerLightIntensity = 0.55;
      this.playerLight.intensity = 0.55;
      moteMat.color.setHex(0xd9c282);
    } else if (biome.id === 'FROST_CAVERN') {
      // Styx / Elysium mood: deep sapphire shadows, crisp moonlight key, electric glacial rim
      const fogCol = 0x0b1322;
      this.scene.background = new THREE.Color(fogCol);
      this.scene.fog = new THREE.Fog(fogCol, 22, 52);
      this.scene.environmentIntensity = 0.55;
      this.hemiLight.color.setHex(0x568bc2);
      this.hemiLight.groundColor.setHex(0x1a1a34);
      this.hemiLight.intensity = 0.85;
      this.keyLight.color.setHex(0xe0f4ff);
      this.keyLight.intensity = 2.1;
      this.rimLight.color.setHex(0x4fd4ff);
      this.rimLight.intensity = 1.65;
      this.renderer.toneMappingExposure = 1.06;
      this.playerLight.color.setHex(0xa8e4ff);
      this.basePlayerLightIntensity = 1.15;
      this.playerLight.intensity = 1.15;
      moteMat.color.setHex(0x91cae6);
    } else if (biome.id === 'EMBER_CORE') {
      // Asphodel mood: rich plum-indigo shadows, warm furnace key, blazing crimson-orange rim
      const fogCol = 0x1a0b12;
      this.scene.background = new THREE.Color(fogCol);
      this.scene.fog = new THREE.Fog(fogCol, 22, 52);
      this.scene.environmentIntensity = 0.52;
      this.hemiLight.color.setHex(0x94584c);
      this.hemiLight.groundColor.setHex(0x261226);
      this.hemiLight.intensity = 0.85;
      this.keyLight.color.setHex(0xffcfa0);
      this.keyLight.intensity = 2.2;
      this.rimLight.color.setHex(0xff5a24);
      this.rimLight.intensity = 1.7;
      this.renderer.toneMappingExposure = 1.06;
      this.playerLight.color.setHex(0xffaa5c);
      this.basePlayerLightIntensity = 1.2;
      this.playerLight.intensity = 1.2;
      moteMat.color.setHex(0xe88242);
    } else {
      // Mossy Mines (Tartarus mood): cool teal-plum shadows, warm amber key, vivid emerald rim
      const fogCol = 0x0b1116;
      this.scene.background = new THREE.Color(fogCol);
      this.scene.fog = new THREE.Fog(fogCol, 22, 52);
      this.scene.environmentIntensity = 0.55;
      this.hemiLight.color.setHex(0x4e807a);
      this.hemiLight.groundColor.setHex(0x1c172b);
      this.hemiLight.intensity = 0.85;
      this.keyLight.color.setHex(0xffd8a8);
      this.keyLight.intensity = 2.15;
      this.rimLight.color.setHex(0x40ebba);
      this.rimLight.intensity = 1.55;
      this.renderer.toneMappingExposure = 1.06;
      this.playerLight.color.setHex(0xffb866);
      this.basePlayerLightIntensity = 1.15;
      this.playerLight.intensity = 1.15;
      moteMat.color.setHex(0xb8a378);
    }

    // Hades-style jewel-toned split grading (preserves all shadow detail)
    if (this.gradePass) {
      if (!inDungeon) {
        this.gradePass.uniforms.uVignette.value = 0.22;
        this.gradePass.uniforms.uSaturation.value = 1.08;
        this.gradePass.uniforms.uContrast.value = 1.04;
        this.gradePass.uniforms.uShadowTint.value.setHex(0x182238);
        this.gradePass.uniforms.uHighlightTint.value.setHex(0xffe6c7);
      } else if (biome.id === 'FROST_CAVERN') {
        this.gradePass.uniforms.uVignette.value = 0.28;
        this.gradePass.uniforms.uSaturation.value = 1.1;
        this.gradePass.uniforms.uContrast.value = 1.05;
        this.gradePass.uniforms.uShadowTint.value.setHex(0x122248);
        this.gradePass.uniforms.uHighlightTint.value.setHex(0xdcf4ff);
      } else if (biome.id === 'EMBER_CORE') {
        this.gradePass.uniforms.uVignette.value = 0.3;
        this.gradePass.uniforms.uSaturation.value = 1.12;
        this.gradePass.uniforms.uContrast.value = 1.06;
        this.gradePass.uniforms.uShadowTint.value.setHex(0x361028);
        this.gradePass.uniforms.uHighlightTint.value.setHex(0xffd7b0);
      } else {
        this.gradePass.uniforms.uVignette.value = 0.28;
        this.gradePass.uniforms.uSaturation.value = 1.1;
        this.gradePass.uniforms.uContrast.value = 1.05;
        this.gradePass.uniforms.uShadowTint.value.setHex(0x122c2a);
        this.gradePass.uniforms.uHighlightTint.value.setHex(0xffe8cc);
      }
    }

    // Extended ground apron beyond the playable area
    if (!inDungeon) {
      const outerTex = makeProceduralTileTexture('#4b6e39', '#39572b', '#638a47', 'GRASS', this.maxAnisotropy, 11);
      outerTex.repeat.set(36, 36);
      this.terrainTextures.push(outerTex);
      const outerMat = new THREE.MeshStandardMaterial({ map: outerTex, roughness: 0.96, metalness: 0.0 });
      const outerGeo = new THREE.PlaneGeometry(140, 140);
      const outerMesh = new THREE.Mesh(outerGeo, outerMat);
      outerMesh.rotation.x = -Math.PI / 2;
      outerMesh.position.set(cols * 0.5, -0.06, rows * 0.5);
      outerMesh.receiveShadow = true;
      outerMesh.userData.disposeGeo = true;
      outerMesh.userData.disposeMat = true;
      this.mapGroup.add(outerMesh);
    } else {
      let apronMat: THREE.Material;
      if (biome.id === 'EMBER_CORE') {
        this.lavaShaderMat = makeLavaShaderMaterial();
        apronMat = this.lavaShaderMat;
      } else {
        apronMat = new THREE.MeshStandardMaterial({
          color: biome.id === 'FROST_CAVERN' ? 0x0b121e : 0x0c1014,
          roughness: 0.98,
          metalness: 0.0,
        });
      }
      const apronGeo = new THREE.PlaneGeometry(140, 140);
      const apronMesh = new THREE.Mesh(apronGeo, apronMat);
      apronMesh.rotation.x = -Math.PI / 2;
      apronMesh.position.set(cols * 0.5, -0.1, rows * 0.5);
      apronMesh.userData.disposeGeo = true;
      apronMesh.userData.disposeMat = true;
      this.mapGroup.add(apronMesh);
    }

    // Bucket tile positions for fast instanced rendering
    const buckets: Record<string, Array<{ c: number; r: number }>> = {
      GRASS: [],
      STONE: [],
      DIRT: [],
      WOOD: [],
      SOIL: [],
      WATER: [],
      WALL: [],
      SOLID_VOID: [],
    };

    const isWalkableFloor = (tx: number, ty: number): boolean => {
      if (tx < 0 || ty < 0 || tx >= cols || ty >= rows) return false;
      const t = tiles[ty][tx];
      return t === 'FLOOR' || t === 'FLOOR_ALT' || t === 'DIRT_PATH' || t === 'BRIDGE' || t === 'FLOOR_WOOD';
    };

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const t = tiles[r][c];
        if (t === 'VOID') {
          if (inDungeon) {
            // Fill nearby void pockets with solid mountain rock mass so mines feel excavated underground
            let nearTunnel = false;
            for (let dy = -3; dy <= 3 && !nearTunnel; dy++) {
              for (let dx = -3; dx <= 3; dx++) {
                if (isWalkableFloor(c + dx, r + dy)) {
                  nearTunnel = true;
                  break;
                }
              }
            }
            if (nearTunnel) buckets.SOLID_VOID.push({ c, r });
          }
          continue;
        }
        if (t === 'WALL' || t === 'WALL_TOP') {
          buckets.WALL.push({ c, r });
        } else if (t === 'GRASS' || t === 'GRASS_ALT') {
          buckets.GRASS.push({ c, r });
        } else if (t === 'DIRT_PATH') {
          buckets.DIRT.push({ c, r });
        } else if (t === 'GARDEN_SOIL') {
          buckets.SOIL.push({ c, r });
        } else if (t === 'BRIDGE' || t === 'FLOOR_WOOD') {
          buckets.WOOD.push({ c, r });
        } else if (t === 'WATER') {
          buckets.WATER.push({ c, r });
        } else {
          buckets.STONE.push({ c, r });
        }
      }
    }

    const addInstancedFloor = (
      list: Array<{ c: number; r: number }>,
      tex: THREE.CanvasTexture,
      roughness: number,
      style: 'GRASS' | 'STONE' | 'DIRT' | 'WOOD' | 'SOIL' | 'WATER',
      yOffset = 0,
      isWater = false,
      pbrOverride?: {
        normalMap?: THREE.CanvasTexture;
        roughnessMap?: THREE.CanvasTexture;
        normalScale?: number;
        metalness?: number;
      },
    ) => {
      if (list.length === 0) return;
      const geo = isWater ? new THREE.PlaneGeometry(1.02, 1.02) : new THREE.BoxGeometry(1.0, 0.12, 1.0);
      if (isWater) geo.rotateX(-Math.PI / 2);
      let mat: THREE.Material;
      if (isWater) {
        const wMat = makeWaterShaderMaterial();
        this.waterShaderMat = wMat;
        mat = wMat;
      } else if (pbrOverride?.normalMap) {
        const nS = pbrOverride.normalScale ?? 1.25;
        mat = new THREE.MeshStandardMaterial({
          map: tex,
          normalMap: pbrOverride.normalMap,
          normalScale: new THREE.Vector2(nS, nS),
          roughnessMap: pbrOverride.roughnessMap,
          roughness,
          metalness: pbrOverride.metalness ?? 0.03,
        });
      } else {
        const bump = makeFloorBumpTexture(style as 'GRASS' | 'STONE' | 'DIRT' | 'WOOD' | 'SOIL', this.maxAnisotropy);
        this.terrainTextures.push(bump);
        mat = new THREE.MeshStandardMaterial({
          map: tex,
          bumpMap: bump,
          bumpScale: style === 'STONE' ? 0.055 : style === 'WOOD' ? 0.045 : 0.035,
          roughness,
          metalness: style === 'STONE' && biome.id === 'FROST_CAVERN' ? 0.08 : 0.02,
        });
      }
      const inst = new THREE.InstancedMesh(geo, mat, list.length);
      inst.receiveShadow = !isWater;
      inst.userData.disposeGeo = true;
      inst.userData.disposeMat = true;
      list.forEach(({ c, r }, i) => {
        const jitterY = isWater ? 0 : (((c * 19 + r * 37) % 11) - 5) * 0.0022;
        _mat4.makeTranslation(c + 0.5, isWater ? yOffset : yOffset - 0.06 + jitterY, r + 0.5);
        inst.setMatrixAt(i, _mat4);
        if (!isWater) {
          // Organic tonal grime variation across adjacent stone/earth tiles
          const v = 0.84 + (((c * 43 + r * 29) % 17) / 17) * 0.24;
          _color.setRGB(v, v * (style === 'GRASS' ? 1.02 : 1.0), v);
          inst.setColorAt(i, _color);
        }
      });
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      this.mapGroup.add(inst);
      if (isWater) {
        this.waterMeshes.push(inst);
      }
    };

    if (buckets.GRASS.length) {
      addInstancedFloor(buckets.GRASS, terrainTex.campGrass.map, 0.95, 'GRASS', 0, false, {
        normalMap: terrainTex.campGrass.normalMap,
        normalScale: 1.05,
      });
    }
    if (buckets.STONE.length) {
      if (inDungeon) {
        const mineFloorSet =
          biome.id === 'FROST_CAVERN'
            ? terrainTex.mineFloorFrost
            : biome.id === 'EMBER_CORE'
            ? terrainTex.mineFloorEmber
            : terrainTex.mineFloorMoss;
        addInstancedFloor(buckets.STONE, mineFloorSet.map, biome.id === 'FROST_CAVERN' ? 0.68 : 0.94, 'STONE', 0, false, {
          normalMap: mineFloorSet.normalMap,
          roughnessMap: mineFloorSet.roughnessMap,
          normalScale: 1.45,
          metalness: biome.id === 'FROST_CAVERN' ? 0.08 : 0.04,
        });
      } else {
        const cobbleTex = worldTex.cobble;
        addInstancedFloor(buckets.STONE, cobbleTex.map, 0.9, 'STONE', 0, false, {
          normalMap: cobbleTex.normalMap,
          normalScale: 1.15,
        });
      }
    }
    if (buckets.DIRT.length) {
      addInstancedFloor(buckets.DIRT, terrainTex.campDirt.map, 0.96, 'DIRT', 0.01, false, {
        normalMap: terrainTex.campDirt.normalMap,
        normalScale: 1.15,
      });
    }
    if (buckets.SOIL.length) {
      const tex = makeProceduralTileTexture('#402916', '#331f0f', '#543820', 'SOIL', this.maxAnisotropy, 4);
      this.terrainTextures.push(tex);
      addInstancedFloor(buckets.SOIL, tex, 0.97, 'SOIL', 0.02);
    }
    if (buckets.WOOD.length) {
      addInstancedFloor(buckets.WOOD, worldTex.mineTimber.map, 0.86, 'WOOD', 0.03, false, {
        normalMap: worldTex.mineTimber.normalMap,
        normalScale: 1.1,
      });
    }
    if (buckets.WATER.length) {
      const tex = makeProceduralTileTexture('#1e4f6e', '#163b54', '#3b7ea1', 'WATER', this.maxAnisotropy, 7);
      this.terrainTextures.push(tex);
      addInstancedFloor(buckets.WATER, tex, 0.14, 'WATER', -0.05, true);
    }

    // Scattered organic ground clutter: muted wild grass outdoors; dark rock scree & puddles underground
    if (!inDungeon && buckets.GRASS.length > 0) {
      const tuftCoords: Array<{ x: number; z: number; s: number; p: number }> = [];
      for (const { c, r } of buckets.GRASS) {
        if ((c * 17 + r * 31) % 3 === 0) {
          tuftCoords.push({
            x: c + 0.25 + ((c * 7 + r * 13) % 10) * 0.05,
            z: r + 0.25 + ((c * 11 + r * 5) % 10) * 0.05,
            s: 0.72 + ((c + r) % 4) * 0.14,
            p: c * 0.7 + r * 1.1,
          });
        }
      }
      if (tuftCoords.length > 0) {
        const tg = new THREE.ConeGeometry(0.1, 0.32, 4);
        tg.translate(0, 0.16, 0);
        const tm = new THREE.MeshStandardMaterial({ color: 0x3b522c, roughness: 0.92, metalness: 0 });
        const tInst = new THREE.InstancedMesh(tg, tm, tuftCoords.length);
        tInst.userData.disposeGeo = true;
        tInst.userData.disposeMat = true;
        tuftCoords.forEach((tc, i) => {
          _vec3b.set(tc.x, 0, tc.z);
          _quat.identity();
          _scaleVec.set(tc.s, tc.s, tc.s);
          _mat4.compose(_vec3b, _quat, _scaleVec);
          tInst.setMatrixAt(i, _mat4);
          _color.setHex(i % 6 === 0 ? 0x5c5335 : i % 8 === 0 ? 0x4c6138 : 0x3a522c);
          tInst.setColorAt(i, _color);
        });
        tInst.instanceMatrix.needsUpdate = true;
        if (tInst.instanceColor) tInst.instanceColor.needsUpdate = true;
        this.grassTuftMesh = tInst;
        this.grassTuftSeeds = tuftCoords;
        this.mapGroup.add(tInst);
      }
    } else if (inDungeon && buckets.STONE.length > 0) {
      // Matte fractured rock scree & fallen mine rubble (replaces glowing arcade stones)
      const screeList = buckets.STONE.filter(({ c, r }) => (c * 23 + r * 41) % 6 === 0);
      if (screeList.length > 0) {
        const screeMat = new THREE.MeshStandardMaterial({
          color: biome.id === 'FROST_CAVERN' ? 0x4b5c6b : biome.id === 'EMBER_CORE' ? 0x573b34 : 0x544e48,
          roughness: 0.92,
          metalness: 0.05,
        });
        const pInst = new THREE.InstancedMesh(sharedCavernRockGeo, screeMat, screeList.length);
        pInst.receiveShadow = true;
        pInst.userData.disposeMat = true;
        screeList.forEach(({ c, r }, i) => {
          const sx = 0.14 + ((c * 3 + r * 5) % 5) * 0.04;
          const nearWall = !isWalkableFloor(c - 1, r) || !isWalkableFloor(c + 1, r) || !isWalkableFloor(c, r - 1) || !isWalkableFloor(c, r + 1);
          const offX = nearWall ? 0.18 + ((c * 13) % 5) * 0.12 : 0.22 + ((c * 13) % 6) * 0.1;
          const offZ = nearWall ? 0.18 + ((r * 17) % 5) * 0.12 : 0.22 + ((r * 17) % 6) * 0.1;
          _vec3b.set(c + offX, sx * 0.3, r + offZ);
          _quat.setFromEuler(_euler.set(c * 0.5, r * 1.1, (c + r) * 0.3));
          _scaleVec.set(sx, sx * 0.58, sx * 0.9);
          _mat4.compose(_vec3b, _quat, _scaleVec);
          pInst.setMatrixAt(i, _mat4);
        });
        pInst.instanceMatrix.needsUpdate = true;
        this.mapGroup.add(pInst);
      }

      // Damp dark reflective cave puddles in low pockets (glisten under warm lantern light)
      const puddleList = buckets.STONE.filter(
        ({ c, r }) =>
          (c * 37 + r * 53) % 19 === 0 &&
          isWalkableFloor(c - 1, r) &&
          isWalkableFloor(c + 1, r) &&
          isWalkableFloor(c, r - 1) &&
          isWalkableFloor(c, r + 1),
      );
      if (puddleList.length > 0) {
        const pudGeo = new THREE.CircleGeometry(0.42, 16);
        pudGeo.rotateX(-Math.PI / 2);
        const pudMat = new THREE.MeshStandardMaterial({
          color: biome.id === 'EMBER_CORE' ? 0x26120c : 0x0b1116,
          roughness: 0.06,
          metalness: 0.22,
          transparent: true,
          opacity: 0.72,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        });
        const pudInst = new THREE.InstancedMesh(pudGeo, pudMat, puddleList.length);
        pudInst.receiveShadow = true;
        pudInst.userData.disposeGeo = true;
        pudInst.userData.disposeMat = true;
        puddleList.forEach(({ c, r }, i) => {
          const sx = 0.72 + ((c * 7 + r * 3) % 5) * 0.16;
          const sz = 0.68 + ((c * 5 + r * 11) % 5) * 0.16;
          _vec3b.set(c + 0.5, 0.008, r + 0.5);
          _quat.setFromEuler(_euler.set(0, (c + r) * 0.9, 0));
          _scaleVec.set(sx, 1, sz);
          _mat4.compose(_vec3b, _quat, _scaleVec);
          pudInst.setMatrixAt(i, _mat4);
        });
        pudInst.instanceMatrix.needsUpdate = true;
        this.mapGroup.add(pudInst);
      }
    }

    // Thick rough-hewn cavern walls + jagged rock buttresses + unexcavated mountain rock ceiling
    if (buckets.WALL.length) {
      const wallHeight = inDungeon ? 1.72 : 1.15;
      const wallTexSet = inDungeon
        ? biome.id === 'FROST_CAVERN'
          ? terrainTex.mineWallFrost
          : biome.id === 'EMBER_CORE'
          ? terrainTex.mineWallEmber
          : terrainTex.mineWallMoss
        : terrainTex.mineWallMoss;
      const wallGeo = new THREE.BoxGeometry(1.0, wallHeight, 1.0);
      const wallMat = new THREE.MeshStandardMaterial({
        map: wallTexSet.map,
        normalMap: wallTexSet.normalMap,
        normalScale: wallTexSet.normalMap ? new THREE.Vector2(1.65, 1.65) : undefined,
        roughnessMap: wallTexSet.roughnessMap,
        roughness: 0.92,
        metalness: 0.05,
      });
      const wallInst = new THREE.InstancedMesh(wallGeo, wallMat, buckets.WALL.length);
      wallInst.castShadow = !this.isSoftwareGl;
      wallInst.receiveShadow = true;
      wallInst.userData.disposeGeo = true;
      wallInst.userData.disposeMat = true;

      const capGeo = new THREE.BoxGeometry(1.04, 0.14, 1.04);
      const capMat = new THREE.MeshStandardMaterial({
        color: inDungeon
          ? biome.id === 'FROST_CAVERN'
            ? 0x16212e
            : biome.id === 'EMBER_CORE'
            ? 0x241516
            : 0x1c2022
          : biome.wallTop,
        roughness: 0.95,
        metalness: 0.04,
      });
      const capInst = new THREE.InstancedMesh(capGeo, capMat, buckets.WALL.length);
      capInst.receiveShadow = true;
      capInst.userData.disposeGeo = true;
      capInst.userData.disposeMat = true;

      // Craggy natural rock outcrops embedded on wall bases and wall edges to break blocky voxel grid
      const rockOutcrops: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; ry: number }> = [];

      buckets.WALL.forEach(({ c, r }, i) => {
        const hVar = inDungeon ? (((c * 31 + r * 17) % 7) - 3) * 0.09 : (((c * 13 + r * 29) % 5) - 2) * 0.04;
        const localH = wallHeight + hVar;
        _vec3b.set(c + 0.5, localH * 0.5, r + 0.5);
        _quat.identity();
        _scaleVec.set(1, localH / wallHeight, 1);
        _mat4.compose(_vec3b, _quat, _scaleVec);
        wallInst.setMatrixAt(i, _mat4);
        _mat4.makeTranslation(c + 0.5, localH + 0.06, r + 0.5);
        capInst.setMatrixAt(i, _mat4);

        const shade = 0.78 + (((c * 17 + r * 23) % 11) / 11) * 0.34;
        _color.setRGB(shade, shade, shade);
        wallInst.setColorAt(i, _color);

        if (inDungeon) {
          // Upper craggy rock ridge on wall tops
          if ((c + r) % 2 === 0) {
            rockOutcrops.push({
              x: c + 0.5 + (((c * 7) % 5) - 2) * 0.06,
              y: localH + 0.02,
              z: r + 0.5 + (((r * 11) % 5) - 2) * 0.06,
              sx: 0.92 + ((c * 3) % 4) * 0.14,
              sy: 0.36 + ((r * 5) % 4) * 0.12,
              sz: 0.92 + ((r * 7) % 4) * 0.14,
              ry: (c * 0.7 + r * 1.3) % Math.PI,
            });
          }
          // Jutting cave rock buttress along wall edges facing walkable tunnels
          if (isWalkableFloor(c, r + 1) && (c * 13 + r * 7) % 2 === 0) {
            rockOutcrops.push({
              x: c + 0.35 + ((c * 5) % 3) * 0.15,
              y: 0.42 + ((c + r) % 3) * 0.18,
              z: r + 0.98,
              sx: 0.52 + ((c * 3) % 3) * 0.14,
              sy: 0.85 + ((r * 7) % 4) * 0.22,
              sz: 0.34,
              ry: c * 0.9,
            });
          }
          if (isWalkableFloor(c + 1, r) && (c * 11 + r * 19) % 2 === 0) {
            rockOutcrops.push({
              x: c + 0.98,
              y: 0.38 + ((c + r) % 3) * 0.16,
              z: r + 0.4 + ((r * 5) % 3) * 0.12,
              sx: 0.34,
              sy: 0.82 + ((c * 5) % 4) * 0.22,
              sz: 0.52 + ((r * 3) % 3) * 0.14,
              ry: r * 0.8,
            });
          }
          if (isWalkableFloor(c - 1, r) && (c * 17 + r * 5) % 2 === 0) {
            rockOutcrops.push({
              x: c + 0.02,
              y: 0.38 + ((c + r) % 3) * 0.16,
              z: r + 0.4 + ((r * 7) % 3) * 0.12,
              sx: 0.34,
              sy: 0.82 + ((c * 5) % 4) * 0.22,
              sz: 0.52 + ((r * 3) % 3) * 0.14,
              ry: r * 0.6,
            });
          }
          // Chamfered diagonal inside-corner rock buttresses to soften grid corners organically
          const corners: Array<[number, number, number, number]> = [
            [1, 1, 0.96, 0.96],
            [-1, 1, 0.04, 0.96],
            [1, -1, 0.96, 0.04],
            [-1, -1, 0.04, 0.04],
          ];
          for (const [dx, dy, ox, oz] of corners) {
            if (isWalkableFloor(c + dx, r) && isWalkableFloor(c, r + dy) && isWalkableFloor(c + dx, r + dy)) {
              rockOutcrops.push({
                x: c + ox,
                y: 0.68,
                z: r + oz,
                sx: 0.48,
                sy: 1.28,
                sz: 0.48,
                ry: Math.PI / 4 + (c + r) * 0.3,
              });
            }
          }
        }
      });
      wallInst.instanceMatrix.needsUpdate = true;
      if (wallInst.instanceColor) wallInst.instanceColor.needsUpdate = true;
      capInst.instanceMatrix.needsUpdate = true;
      this.mapGroup.add(wallInst, capInst);

      if (rockOutcrops.length > 0) {
        const rockInst = new THREE.InstancedMesh(sharedCavernRockGeo, wallMat, rockOutcrops.length);
        rockInst.castShadow = !this.isSoftwareGl;
        rockInst.receiveShadow = true;
        rockOutcrops.forEach((ro, idx) => {
          _vec3b.set(ro.x, ro.y, ro.z);
          _quat.setFromEuler(_euler.set(0, ro.ry, 0));
          _scaleVec.set(ro.sx, ro.sy, ro.sz);
          _mat4.compose(_vec3b, _quat, _scaleVec);
          rockInst.setMatrixAt(idx, _mat4);
        });
        rockInst.instanceMatrix.needsUpdate = true;
        this.mapGroup.add(rockInst);
      }

      // Unexcavated solid rock ceiling mass around mine chambers so tunnels look deep underground
      if (inDungeon && buckets.SOLID_VOID.length > 0) {
        const voidGeo = new THREE.BoxGeometry(1.02, 0.25, 1.02);
        const voidMat = new THREE.MeshStandardMaterial({
          color: biome.id === 'FROST_CAVERN' ? 0x111924 : biome.id === 'EMBER_CORE' ? 0x1a0e10 : 0x14171a,
          roughness: 0.98,
          metalness: 0.0,
        });
        const voidInst = new THREE.InstancedMesh(voidGeo, voidMat, buckets.SOLID_VOID.length);
        voidInst.userData.disposeGeo = true;
        voidInst.userData.disposeMat = true;
        buckets.SOLID_VOID.forEach(({ c, r }, idx) => {
          _mat4.makeTranslation(c + 0.5, wallHeight + 0.04, r + 0.5);
          voidInst.setMatrixAt(idx, _mat4);
        });
        voidInst.instanceMatrix.needsUpdate = true;
        this.mapGroup.add(voidInst);
      }

      // Biome signature floor-edge details (bioluminescent mushrooms in Moss Mines / ice spires in Frost Cavern)
      if (inDungeon && biome.id !== 'EMBER_CORE') {
        const decoSpots: Array<{ x: number; z: number; s: number; ry: number }> = [];
        for (const { c, r } of buckets.WALL) {
          if (r + 1 < rows && isWalkableFloor(c, r + 1) && (c * 29 + r * 11) % 4 === 0) {
            decoSpots.push({
              x: c + 0.28 + ((c * 3) % 4) * 0.14,
              z: r + 1.14,
              s: 0.75 + ((c + r) % 4) * 0.18,
              ry: (c * 1.1 + r * 0.7) % Math.PI,
            });
          }
        }
        if (decoSpots.length > 0) {
          if (biome.id === 'MOSS_MINES') {
            const mushGeo = new THREE.ConeGeometry(0.14, 0.16, 7);
            const mushMat = new THREE.MeshStandardMaterial({
              color: 0x62f2b0,
              emissive: 0x26d98c,
              emissiveIntensity: 1.35,
              roughness: 0.3,
            });
            const mushInst = new THREE.InstancedMesh(mushGeo, mushMat, decoSpots.length);
            mushInst.userData.disposeGeo = true;
            mushInst.userData.disposeMat = true;
            decoSpots.forEach((ds, idx) => {
              _vec3b.set(ds.x, 0.14 * ds.s, ds.z);
              _quat.setFromEuler(_euler.set(0.12, ds.ry, -0.08));
              _scaleVec.setScalar(ds.s);
              _mat4.compose(_vec3b, _quat, _scaleVec);
              mushInst.setMatrixAt(idx, _mat4);
            });
            mushInst.instanceMatrix.needsUpdate = true;
            this.mapGroup.add(mushInst);
          } else if (biome.id === 'FROST_CAVERN') {
            const iceGeo = new THREE.OctahedronGeometry(0.16, 0);
            const iceMat = new THREE.MeshStandardMaterial({
              color: 0x99ecff,
              emissive: 0x3ec8ff,
              emissiveIntensity: 0.9,
              roughness: 0.12,
              metalness: 0.15,
            });
            const iceInst = new THREE.InstancedMesh(iceGeo, iceMat, decoSpots.length);
            iceInst.userData.disposeGeo = true;
            iceInst.userData.disposeMat = true;
            decoSpots.forEach((ds, idx) => {
              _vec3b.set(ds.x, 0.24 * ds.s, ds.z);
              _quat.setFromEuler(_euler.set(0.16, ds.ry, -0.14));
              _scaleVec.set(ds.s * 0.72, ds.s * 1.9, ds.s * 0.72);
              _mat4.compose(_vec3b, _quat, _scaleVec);
              iceInst.setMatrixAt(idx, _mat4);
            });
            iceInst.instanceMatrix.needsUpdate = true;
            this.mapGroup.add(iceInst);
          }
        }
      }

      // Hanging natural stalactites / moss vines / icicles / magma spikes on north rock faces
      if (inDungeon) {
        const dripCoords: Array<{ x: number; z: number; len: number }> = [];
        for (const { c, r } of buckets.WALL) {
          if (r + 1 < rows && isWalkableFloor(c, r + 1)) {
            if ((c * 19 + r * 13) % 3 === 0) {
              dripCoords.push({
                x: c + 0.25 + ((c * 7) % 5) * 0.12,
                z: r + 1.05,
                len: 0.42 + ((c * 11 + r * 3) % 5) * 0.16,
              });
            }
          }
        }
        if (dripCoords.length > 0) {
          const dripGeo = new THREE.ConeGeometry(0.085, 1.0, 5);
          dripGeo.rotateX(Math.PI);
          const dripMat =
            biome.id === 'FROST_CAVERN'
              ? new THREE.MeshStandardMaterial({ color: 0x6ba8bd, roughness: 0.2, metalness: 0.1, transparent: true, opacity: 0.88 })
              : biome.id === 'EMBER_CORE'
              ? new THREE.MeshStandardMaterial({ color: 0x3b1a14, emissive: 0xb8380b, emissiveIntensity: 0.55, roughness: 0.78 })
              : new THREE.MeshStandardMaterial({ color: 0x334024, roughness: 0.94 });
          const dripInst = new THREE.InstancedMesh(dripGeo, dripMat, dripCoords.length);
          dripInst.userData.disposeGeo = true;
          dripInst.userData.disposeMat = true;
          dripCoords.forEach((dc, idx) => {
            _vec3b.set(dc.x, wallHeight - dc.len * 0.44, dc.z);
            _quat.identity();
            _scaleVec.set(1, dc.len, 1);
            _mat4.compose(_vec3b, _quat, _scaleVec);
            dripInst.setMatrixAt(idx, _mat4);
          });
          dripInst.instanceMatrix.needsUpdate = true;
          this.mapGroup.add(dripInst);
        }
      }
    }

    // Authentic Subterranean Mine Architecture: Timber Pit-Prop Support Arches & Minecart Rails
    this.abyssBorderMat = null;
    if (inDungeon) {
      const timberMat = new THREE.MeshStandardMaterial({
        map: worldTex.mineTimber.map,
        normalMap: worldTex.mineTimber.normalMap,
        normalScale: worldTex.mineTimber.normalMap ? new THREE.Vector2(1.2, 1.2) : undefined,
        roughness: 0.9,
        metalness: 0.04,
      });
      const ironMat = new THREE.MeshStandardMaterial({
        map: worldTex.forgedSteel.map,
        normalMap: worldTex.forgedSteel.normalMap,
        color: 0x5c473e,
        roughness: 0.48,
        metalness: 0.85,
      });

      const isSolidWall = (tx: number, ty: number): boolean => {
        if (tx < 0 || ty < 0 || tx >= cols || ty >= rows) return true;
        const t = tiles[ty][tx];
        return t === 'WALL' || t === 'WALL_TOP' || t === 'VOID';
      };

      // 1) Heavy oak timber mine-shaft support frames spanning corridors (3 tiles wide)
      const shaftFrames: Array<{ x: number; z: number; span: number; rotY: number }> = [];
      const hasBoss = state.enemies.some((e) => e.isBoss);
      const frameInterval = hasBoss ? 3 : 4;
      for (let r = 2; r < rows - 2; r++) {
        for (let c = 2; c < cols - 2; c++) {
          if (!isWalkableFloor(c, r)) continue;
          // North-south tunnel span (walls on W and E across 2-3 tiles)
          if (r % frameInterval === 0 && isSolidWall(c - 2, r) && isSolidWall(c + 2, r) && isWalkableFloor(c - 1, r) && isWalkableFloor(c + 1, r)) {
            shaftFrames.push({ x: c + 0.5, z: r + 0.5, span: 2.94, rotY: 0 });
          } else if (
            c % frameInterval === 0 &&
            isSolidWall(c, r - 2) &&
            isSolidWall(c, r + 2) &&
            isWalkableFloor(c, r - 1) &&
            isWalkableFloor(c, r + 1)
          ) {
            shaftFrames.push({ x: c + 0.5, z: r + 0.5, span: 2.94, rotY: Math.PI / 2 });
          }
        }
      }

      if (shaftFrames.length > 0) {
        const postGeo = new THREE.BoxGeometry(0.18, 1.66, 0.18);
        const beamGeo = new THREE.BoxGeometry(1.0, 0.2, 0.2);
        const braceGeo = new THREE.BoxGeometry(0.42, 0.12, 0.14);
        const bracketGeo = new THREE.BoxGeometry(0.22, 0.22, 0.23);

        const postInst = new THREE.InstancedMesh(postGeo, timberMat, shaftFrames.length * 2);
        const beamInst = new THREE.InstancedMesh(beamGeo, timberMat, shaftFrames.length);
        const braceInst = new THREE.InstancedMesh(braceGeo, timberMat, shaftFrames.length * 2);
        const bracketInst = new THREE.InstancedMesh(bracketGeo, ironMat, shaftFrames.length * 2);
        postInst.castShadow = !this.isSoftwareGl;
        postInst.receiveShadow = true;
        beamInst.castShadow = !this.isSoftwareGl;
        beamInst.receiveShadow = true;
        for (const im of [postInst, beamInst, braceInst, bracketInst]) {
          im.userData.disposeGeo = true;
          im.userData.disposeMat = true;
        }

        const _localOff = new THREE.Vector3();
        const hangingLanterns: Array<{ x: number; z: number }> = [];
        shaftFrames.forEach((f, idx) => {
          const half = f.span * 0.5 - 0.08;
          // Left & right timber uprights hugged against the rock walls (path center stays 100% open)
          for (let side = 0; side < 2; side++) {
            const sgn = side === 0 ? -1 : 1;
            _localOff.set(sgn * half, 0.83, 0).applyAxisAngle(_vec3.set(0, 1, 0), f.rotY);
            _vec3b.set(f.x + _localOff.x, _localOff.y, f.z + _localOff.z);
            _quat.setFromEuler(_euler.set(0, f.rotY, 0));
            _scaleVec.set(1, 1, 1);
            _mat4.compose(_vec3b, _quat, _scaleVec);
            postInst.setMatrixAt(idx * 2 + side, _mat4);

            // Iron corner gusset bracket
            _localOff.set(sgn * half, 1.54, 0).applyAxisAngle(_vec3.set(0, 1, 0), f.rotY);
            _vec3b.set(f.x + _localOff.x, _localOff.y, f.z + _localOff.z);
            _mat4.compose(_vec3b, _quat, _scaleVec);
            bracketInst.setMatrixAt(idx * 2 + side, _mat4);

            // Diagonal 45-degree timber knee brace
            _localOff.set(sgn * (half - 0.16), 1.38, 0).applyAxisAngle(_vec3.set(0, 1, 0), f.rotY);
            _vec3b.set(f.x + _localOff.x, _localOff.y, f.z + _localOff.z);
            _quat.setFromEuler(_euler.set(0, f.rotY, sgn * 0.78));
            _mat4.compose(_vec3b, _quat, _scaleVec);
            braceInst.setMatrixAt(idx * 2 + side, _mat4);
          }

          // Heavy overhead oak crossbeam
          _vec3b.set(f.x, 1.56, f.z);
          _quat.setFromEuler(_euler.set(0, f.rotY, 0));
          _scaleVec.set(f.span, 1, 1);
          _mat4.compose(_vec3b, _quat, _scaleVec);
          beamInst.setMatrixAt(idx, _mat4);

          if (idx % 2 === 0) {
            _localOff.set(half * 0.45, 0, 0).applyAxisAngle(_vec3.set(0, 1, 0), f.rotY);
            hangingLanterns.push({ x: f.x + _localOff.x, z: f.z + _localOff.z });
          }
        });
        postInst.instanceMatrix.needsUpdate = true;
        beamInst.instanceMatrix.needsUpdate = true;
        braceInst.instanceMatrix.needsUpdate = true;
        bracketInst.instanceMatrix.needsUpdate = true;
        this.mapGroup.add(postInst, beamInst, braceInst, bracketInst);

        if (hangingLanterns.length > 0) {
          const chainGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.34, 5);
          const lanternGeo = new THREE.BoxGeometry(0.16, 0.22, 0.16);
          const lanternMat = new THREE.MeshStandardMaterial({
            color: 0xffd478,
            emissive: 0xff8a24,
            emissiveIntensity: 1.9,
            roughness: 0.2,
          });
          const chainInst = new THREE.InstancedMesh(chainGeo, ironMat, hangingLanterns.length);
          const lanternInst = new THREE.InstancedMesh(lanternGeo, lanternMat, hangingLanterns.length);
          chainInst.userData.disposeGeo = true;
          chainInst.userData.disposeMat = true;
          lanternInst.userData.disposeGeo = true;
          lanternInst.userData.disposeMat = true;
          hangingLanterns.forEach((hl, i) => {
            _mat4.makeTranslation(hl.x, 1.38, hl.z);
            chainInst.setMatrixAt(i, _mat4);
            _mat4.makeTranslation(hl.x, 1.15, hl.z);
            lanternInst.setMatrixAt(i, _mat4);
          });
          chainInst.instanceMatrix.needsUpdate = true;
          lanternInst.instanceMatrix.needsUpdate = true;
          this.mapGroup.add(chainInst, lanternInst);
        }
      }

      // 2) Rusted iron minecart rails & weathered wooden sleepers along straight corridor centerlines
      const railSegments: Array<{ x: number; z: number; rotY: number }> = [];
      const railSeen = new Set<string>();
      for (let r = 2; r < rows - 2; r++) {
        for (let c = 2; c < cols - 2; c++) {
          if (!isWalkableFloor(c, r)) continue;
          // Detect 3-wide corridor spine tile (don't clutter wide boss arena center)
          const isNsSpine =
            isSolidWall(c - 2, r) &&
            isSolidWall(c + 2, r) &&
            isWalkableFloor(c - 1, r) &&
            isWalkableFloor(c + 1, r) &&
            isWalkableFloor(c, r - 1) &&
            isWalkableFloor(c, r + 1);
          const isEwSpine =
            isSolidWall(c, r - 2) &&
            isSolidWall(c, r + 2) &&
            isWalkableFloor(c, r - 1) &&
            isWalkableFloor(c, r + 1) &&
            isWalkableFloor(c - 1, r) &&
            isWalkableFloor(c + 1, r);

          if (isNsSpine && !railSeen.has(`${c},${r}`)) {
            railSeen.add(`${c},${r}`);
            railSegments.push({ x: c + 0.5, z: r + 0.5, rotY: 0 });
          } else if (isEwSpine && !railSeen.has(`${c},${r}`)) {
            railSeen.add(`${c},${r}`);
            railSegments.push({ x: c + 0.5, z: r + 0.5, rotY: Math.PI / 2 });
          }
        }
      }

      if (railSegments.length > 0) {
        const sleeperGeo = new THREE.BoxGeometry(0.66, 0.025, 0.11);
        const railGeo = new THREE.BoxGeometry(0.045, 0.032, 1.02);
        const sleeperInst = new THREE.InstancedMesh(sleeperGeo, timberMat, railSegments.length * 3);
        const railInst = new THREE.InstancedMesh(railGeo, ironMat, railSegments.length * 2);
        sleeperInst.receiveShadow = true;
        railInst.receiveShadow = true;
        sleeperInst.userData.disposeGeo = true;
        sleeperInst.userData.disposeMat = true;
        railInst.userData.disposeGeo = true;
        railInst.userData.disposeMat = true;

        const _rOff = new THREE.Vector3();
        railSegments.forEach((seg, idx) => {
          for (let s = 0; s < 3; s++) {
            const dz = (s - 1) * 0.33;
            _rOff.set(0, 0.012, dz).applyAxisAngle(_vec3.set(0, 1, 0), seg.rotY);
            _vec3b.set(seg.x + _rOff.x, _rOff.y, seg.z + _rOff.z);
            _quat.setFromEuler(_euler.set(0, seg.rotY + (((idx + s) % 3) - 1) * 0.02, 0));
            _scaleVec.set(1, 1, 1);
            _mat4.compose(_vec3b, _quat, _scaleVec);
            sleeperInst.setMatrixAt(idx * 3 + s, _mat4);
          }
          for (let side = 0; side < 2; side++) {
            const dx = side === 0 ? -0.22 : 0.22;
            _rOff.set(dx, 0.03, 0).applyAxisAngle(_vec3.set(0, 1, 0), seg.rotY);
            _vec3b.set(seg.x + _rOff.x, _rOff.y, seg.z + _rOff.z);
            _quat.setFromEuler(_euler.set(0, seg.rotY, 0));
            _scaleVec.set(1, 1, 1);
            _mat4.compose(_vec3b, _quat, _scaleVec);
            railInst.setMatrixAt(idx * 2 + side, _mat4);
          }
        });
        sleeperInst.instanceMatrix.needsUpdate = true;
        railInst.instanceMatrix.needsUpdate = true;
        this.mapGroup.add(sleeperInst, railInst);
      }
    }

    // Ancient carved boss arena sigil + crumbling stone pillars & subtle mineral spires
    this.bossSigilRing = null;
    if (inDungeon && state.enemies.some((e) => e.isBoss)) {
      const sigCol =
        biome.id === 'FROST_CAVERN' ? 0x4ba5c9 : biome.id === 'EMBER_CORE' ? 0xd9561e : 0x739c44;
      const outerSigil = new THREE.Mesh(
        new THREE.RingGeometry(3.45, 3.85, 48),
        new THREE.MeshBasicMaterial({
          color: sigCol,
          transparent: true,
          opacity: 0.28,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      outerSigil.rotation.x = -Math.PI / 2;
      outerSigil.position.set(13, 0.025, 8);
      outerSigil.userData.disposeGeo = true;
      outerSigil.userData.disposeMat = true;

      const innerSigil = new THREE.Mesh(
        new THREE.RingGeometry(1.75, 2.02, 6),
        new THREE.MeshBasicMaterial({
          color: sigCol,
          transparent: true,
          opacity: 0.24,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      innerSigil.rotation.x = -Math.PI / 2;
      innerSigil.position.set(13, 0.03, 8);
      innerSigil.userData.disposeGeo = true;
      innerSigil.userData.disposeMat = true;
      this.bossSigilRing = innerSigil;
      this.mapGroup.add(outerSigil, innerSigil);

      // Decorative crumbling corner pillars & mineral spires lining the arena perimeter
      const rockTex = biome.id === 'EMBER_CORE' ? getMonsterTextures().magmaBasalt : biome.id === 'FROST_CAVERN' ? getMonsterTextures().glacialIce : getMonsterTextures().mossyRock;
      const pillarMat = new THREE.MeshStandardMaterial({
        map: rockTex.map,
        normalMap: rockTex.normalMap,
        normalScale: rockTex.normalMap ? new THREE.Vector2(1.2, 1.2) : undefined,
        bumpMap: rockTex.normalMap ? undefined : rockTex.bumpMap,
        bumpScale: 0.08,
        emissiveMap: rockTex.emissiveMap,
        emissive: rockTex.emissiveMap ? 0xffffff : 0x000000,
        emissiveIntensity: rockTex.emissiveMap ? 0.32 : 0,
        roughness: biome.id === 'FROST_CAVERN' ? 0.36 : 0.92,
        metalness: biome.id === 'FROST_CAVERN' ? 0.12 : 0.06,
      });
      const capTex = getWorldTextures().cobble;
      const capMat = new THREE.MeshStandardMaterial({
        map: capTex.map,
        normalMap: capTex.normalMap,
        normalScale: capTex.normalMap ? new THREE.Vector2(1.0, 1.0) : undefined,
        bumpMap: capTex.normalMap ? undefined : capTex.bumpMap,
        bumpScale: 0.06,
        roughness: 0.94,
      });
      const spireMat = new THREE.MeshStandardMaterial({
        color: sigCol,
        emissive: sigCol,
        emissiveIntensity: 0.62,
        roughness: 0.25,
        metalness: 0.2,
      });
      const pillarCoords: Array<[number, number, number]> = [
        [2.2, 2.2, 3.2],
        [cols - 2.2, 2.2, 2.9],
        [2.2, rows - 2.2, 2.5],
        [cols - 2.2, rows - 2.2, 3.1],
      ];
      const pillarTint = biome.id === 'EMBER_CORE' ? 0x5c372f : biome.id === 'FROST_CAVERN' ? 0x4d6b7a : 0x6b6a60;
      const hasPillarGlb = hasModel('pillar');
      this.pillarModelLoadedOnMap = hasPillarGlb;
      pillarCoords.forEach(([px, pz, ph], idx) => {
        const pGroup = new THREE.Group();
        pGroup.position.set(px, 0, pz);
        const modelPillar = hasPillarGlb ? clonePropModel('pillar', ph + 0.6, { tintHex: pillarTint, rotY: idx * (Math.PI / 2) }) : null;
        if (modelPillar) {
          pGroup.add(modelPillar);
        } else {
          const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.34, 1.3), capMat);
          plinth.position.y = 0.17;
          plinth.userData.disposeGeo = true;
          plinth.userData.disposeMat = true;
          const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.54, ph, 20), pillarMat);
          shaft.position.y = ph * 0.5 + 0.34;
          shaft.userData.disposeGeo = true;
          shaft.userData.disposeMat = true;
          pGroup.add(plinth, shaft);
        }
        // Subtle mineral crystal / stalactite accent crowning each ruined pillar
        const spire = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.88, 10), spireMat);
        spire.position.set((idx % 2 === 0 ? 1 : -1) * 0.14, ph + 0.72, 0.12);
        spire.rotation.z = idx % 2 === 0 ? -0.18 : 0.18;
        spire.userData.disposeGeo = true;
        spire.userData.disposeMat = true;
        pGroup.add(spire);
        this.mapGroup.add(pGroup);
      });

      // Restrained dusty cavern shaft descending onto the boss arena center
      const shaftMat = makeLightShaftMaterial(sigCol, 0.045);
      this.lightShaftMats.push(shaftMat);
      const shaftGeo = new THREE.CylinderGeometry(1.1, 3.8, 12, 24, 1, true);
      const shaftMesh = new THREE.Mesh(shaftGeo, shaftMat);
      shaftMesh.position.set(13, 5.8, 8);
      shaftMesh.userData.disposeGeo = true;
      shaftMesh.userData.disposeMat = true;
      this.mapGroup.add(shaftMesh);
    }

    // Soft dim twilight sunbeams in the Village Camp
    if (!inDungeon) {
      const sunMat = makeLightShaftMaterial(0xd4c4a8, 0.026);
      this.lightShaftMats.push(sunMat);
      for (const [sx, sz, tilt] of [
        [8.5, 6.5, 0.28],
        [17.5, 7.2, 0.24],
      ]) {
        const sg = new THREE.CylinderGeometry(1.2, 3.6, 13, 20, 1, true);
        const sm = new THREE.Mesh(sg, sunMat);
        sm.position.set(sx, 6.0, sz);
        sm.rotation.z = tilt;
        sm.userData.disposeGeo = true;
        sm.userData.disposeMat = true;
        this.mapGroup.add(sm);
      }
    }

    this.cameraInitialized = false;
  }

  private syncProps(props: WorldProp[], plots: CropPlot[], time: number, dt: number): void {
    const aliveIds = new Set<number>();

    for (const p of props) {
      aliveIds.add(p.id);
      const sig = getPlotSignature(p, plots);
      const existing = this.propMap.get(p.id);
      if (!existing || existing.type !== p.type || existing.plotSig !== sig) {
        if (existing) {
          this.propsGroup.remove(existing.group);
        }
        const g = buildProp3D(p, plots);
        const cx = (p.x + p.w * 0.5) * UNIT_SCALE;
        const cz = (p.y + p.h * 0.5) * UNIT_SCALE;
        g.position.set(cx, 0, cz);
        this.propsGroup.add(g);
        this.propMap.set(p.id, { group: g, type: p.type, plotSig: sig, baseX: cx, baseZ: cz });
      }
      const entry = this.propMap.get(p.id)!;
      if (p.shakeTimer > 0) {
        const s = Math.sin(time * 55) * 0.06;
        entry.group.position.set(entry.baseX + s, 0, entry.baseZ);
      } else {
        entry.group.position.set(entry.baseX, 0, entry.baseZ);
      }

      const npcChar = entry.group.userData.animChar as AnimatedCharRig | undefined;
      if (npcChar) {
        npcChar.update(dt);
      }

      // Gently sway camp trees, flicker flames, animate spike traps, hover shrine sigils & NPC markers
      for (const child of entry.group.children) {
        if (child.userData.sway) {
          const ph = Number(child.userData.swayPhase || 0);
          child.rotation.z = Math.sin(time * 1.45 + ph) * 0.045;
          child.rotation.x = Math.cos(time * 1.05 + ph) * 0.03;
        } else if (child.userData.flame) {
          const ph = Number(child.userData.phase || 0);
          const baseSy = Number(child.userData.baseSy || 0.35);
          const flick = 1 + Math.sin(time * 14 + ph) * 0.16 + Math.cos(time * 23 + ph) * 0.08;
          child.scale.y = baseSy * flick;
          child.rotation.z = Math.sin(time * 11 + ph) * 0.09;
        } else if (child.userData.npcMarker) {
          child.position.y = (p.type === 'PEDDLER' ? 1.62 : 1.78) + Math.sin(time * 3.6 + p.id) * 0.08;
          child.rotation.y += dt * 2.2;
        } else if (child.userData.shrineSigil) {
          child.rotation.y += dt * (p.used ? 0.3 : 1.8);
          child.position.y = (p.used ? 0.0 : Math.sin(time * 3.2 + p.id) * 0.08) + (p.type === 'CRYSTAL_HEAL' ? 0 : 1.2);
        } else if (child.userData.spikeGroup && p.type === 'SPIKE_TRAP') {
          const cycle = (time + (p.trapPhase ?? 0)) % 3.0;
          const targetY = cycle >= 2.4 ? 0.04 : cycle >= 2.0 ? -0.14 : -0.32;
          child.position.y = THREE.MathUtils.damp(child.position.y, targetY, 22, dt);
        }
      }
    }

    for (const [id, entry] of this.propMap.entries()) {
      if (!aliveIds.has(id)) {
        this.propsGroup.remove(entry.group);
        this.propMap.delete(id);
      }
    }

    // Place pooled warm point lights on nearest sconces / anvil / campfire / shrines / ladder
    const lightSources: Array<{ x: number; z: number; dist: number; col: number; intensity: number }> = [];
    const camPx = this.camera.position.x;
    const camPz = this.camera.position.z - _camOffset.z;
    for (const p of props) {
      if (
        p.type === 'SCONCE' ||
        p.type === 'ANVIL' ||
        p.type === 'CAMPFIRE' ||
        p.type === 'LADDER_DOWN' ||
        (!p.used && (p.type === 'BOON_SHRINE' || p.type === 'CRYSTAL_HEAL' || p.type === 'CURSED_ALTAR' || p.type === 'TRIAL_ALTAR'))
      ) {
        const lx = (p.x + p.w * 0.5) * UNIT_SCALE;
        const lz = (p.y + p.h * 0.5) * UNIT_SCALE;
        const dist = Math.hypot(lx - camPx, lz - camPz);
        if (dist < 22) {
          const fade = dist <= 15 ? 1 : Math.max(0, 1 - (dist - 15) / 7);
          const col =
            p.type === 'LADDER_DOWN'
              ? 0xffcf6e
              : p.type === 'ANVIL' || p.type === 'CAMPFIRE'
              ? 0xff7b2e
              : p.type === 'BOON_SHRINE'
              ? 0x6ce8ff
              : p.type === 'CRYSTAL_HEAL'
              ? 0x56f0b8
              : p.type === 'CURSED_ALTAR'
              ? 0xd04cff
              : p.type === 'TRIAL_ALTAR'
              ? 0xff4c29
              : 0xff9a44;
          const base = (p.type === 'CAMPFIRE' ? 3.2 : p.type === 'ANVIL' ? 2.8 : 2.5) * fade;
          lightSources.push({ x: lx, z: lz, dist, col, intensity: base });
        }
      }
    }
    lightSources.sort((a, b) => a.dist - b.dist);
    for (let i = 0; i < this.sconceLights.length; i++) {
      const pl = this.sconceLights[i];
      const src = lightSources[i];
      if (src) {
        pl.visible = true;
        pl.position.set(src.x, 1.85, src.z);
        pl.color.setHex(src.col);
        pl.intensity = src.intensity * (1 + Math.sin(time * 8.5 + i * 2.1) * 0.07);
      } else {
        pl.visible = false;
      }
    }
  }

  private syncPlayer(state: ThreeRenderState): void {
    const x = state.px * UNIT_SCALE;
    const z = state.py * UNIT_SCALE;
    const yaw = Math.atan2(Math.cos(state.aimAngle), Math.sin(state.aimAngle));

    // Try real rigged CC0 Knight model first; fall back to sculpted procedural Hero until loaded
    if (!this.playerAnimChar && hasModel('knight')) {
      const anim = createAnimatedChar('knight', 1.48);
      if (anim) {
        if (this.playerRig) {
          this.scene.remove(this.playerRig.root);
          this.playerRig = null;
        }
        this.playerAnimChar = anim;
        this.playerAnimArmorTier = -1;
        this.playerAnimSwordTier = -1;
        this.scene.add(anim.root);
      }
    }

    if (this.playerAnimChar) {
      const anim = this.playerAnimChar;
      if (
        this.playerAnimArmorTier !== state.armorTier ||
        this.playerAnimSwordTier !== state.swordTier
      ) {
        this.playerAnimArmorTier = state.armorTier;
        this.playerAnimSwordTier = state.swordTier;
        applyKnightEquipment(anim, state.armorTier, state.swordTier);
      }
      anim.root.position.set(x, 0, z);
      anim.root.rotation.y = yaw;

      if (state.playerFlashTimer > 0) {
        anim.play('Hit_A', true, 0.08);
      } else if (state.dashActive) {
        anim.play('Dodge_Forward', false, 0.08);
      } else if (state.attackAnimTimer > 0) {
        anim.play(
          state.comboStep === 1 ? '1H_Melee_Attack_Slice_Diagonal' : '1H_Melee_Attack_Slice_Horizontal',
          true,
          0.06,
        );
      } else if (state.moving) {
        anim.play('Running_A', false, 0.12);
      } else {
        anim.play('Idle', false, 0.15);
      }
      anim.update(state.dt);

      const flashing = state.playerFlashTimer > 0;
      for (const bm of anim.baseMaterials) {
        if (flashing) {
          bm.mat.emissive.copy(_whiteColor);
          bm.mat.emissiveIntensity = 0.72;
        } else {
          bm.mat.emissive.copy(bm.origEmissive);
          bm.mat.emissiveIntensity = bm.origIntensity;
        }
      }

      this.playerLight.position.set(x, 2.75, z);
      return;
    }

    if (
      !this.playerRig ||
      this.playerRig.armorTier !== state.armorTier ||
      this.playerRig.swordTier !== state.swordTier
    ) {
      if (this.playerRig) {
        this.scene.remove(this.playerRig.root);
      }
      this.playerRig = buildPlayer3D(state.armorTier, state.swordTier);
      this.scene.add(this.playerRig.root);
    }

    const rig = this.playerRig;
    rig.root.position.set(x, 0, z);
    // PlayerRig faces +Z; engine aimAngle 0 = +X, PI/2 = +Y (+Z)
    rig.root.rotation.y = yaw;

    // Walk bobbing & leg stride
    if (state.moving) {
      const stride = Math.sin(state.walkPhase * 12.5);
      rig.leftLeg.rotation.x = stride * 0.55;
      rig.rightLeg.rotation.x = -stride * 0.55;
      rig.body.position.y = Math.abs(Math.cos(state.walkPhase * 12.5)) * 0.07;
    } else {
      rig.leftLeg.rotation.x *= 0.8;
      rig.rightLeg.rotation.x *= 0.8;
      rig.body.position.y = Math.sin(state.time * 2.6) * 0.025;
    }

    // Dash forward lean
    rig.body.rotation.x = state.dashActive ? 0.34 : state.moving ? 0.08 : 0;

    // Scarf flutter
    rig.scarfTail.rotation.x = 0.5 + Math.sin(state.time * 7 + state.walkPhase * 4) * (state.moving ? 0.25 : 0.08);
    rig.scarfTail.rotation.z = Math.cos(state.time * 5.2) * 0.14;

    // 3D sword combo slash arc
    if (state.attackAnimTimer > 0) {
      const p = 1 - Math.min(1, state.attackAnimTimer / 0.18);
      const dir = state.comboStep === 1 ? -1 : 1;
      rig.swordPivot.rotation.y = dir * (-1.35 + p * 2.75);
      rig.swordPivot.rotation.x = -0.18 * Math.sin(p * Math.PI);
    } else {
      rig.swordPivot.rotation.y = THREE.MathUtils.damp(rig.swordPivot.rotation.y, -0.35, 12, state.dt);
      rig.swordPivot.rotation.x = THREE.MathUtils.damp(rig.swordPivot.rotation.x, 0.08, 12, state.dt);
    }

    // Hit flash rim
    rig.bladeMat.emissiveIntensity = state.playerFlashTimer > 0 ? 1.0 : state.swordTier >= 3 ? 0.45 : 0;
    this.playerLight.position.set(x, 2.75, z);
  }

  private syncEnemies(state: ThreeRenderState): void {
    const aliveIds = new Set<number>();

    for (const e of state.enemies) {
      aliveIds.add(e.id);
      let vis = this.enemyMap.get(e.id);
      if (!vis) {
        vis = buildEnemy3D(e);
        this.enemiesGroup.add(vis.root);
        this.enemyMap.set(e.id, vis);
      }

      const x = e.x * UNIT_SCALE;
      const z = e.y * UNIT_SCALE;
      vis.root.position.set(x, 0, z);

      // Face player or attack direction
      const ang =
        e.state === 'TELEGRAPH' || e.state === 'ATTACK'
          ? e.attackAngle
          : Math.atan2(state.py - e.y, state.px - e.x);
      vis.root.rotation.y = Math.atan2(Math.cos(ang), Math.sin(ang));

      const isSlime = e.kind.startsWith('SLIME_') || e.kind === 'BOSS_SLIME_KING';
      const t = state.time + e.id * 1.13;

      if (vis.animChar) {
        if (e.kind.startsWith('SLIME_')) {
          vis.animChar.play('Slime_Idle', false, 0.12);
          if (e.state === 'TELEGRAPH') {
            const pulse = Math.sin(t * 26) * 0.08;
            vis.body.scale.set(1.26 + pulse, 0.65 - pulse, 1.24 + pulse);
            vis.body.position.y = 0;
          } else if (e.state === 'ATTACK') {
            vis.body.scale.set(0.86, 1.22, 0.88);
            vis.body.position.y = Math.sin(Math.min(1, e.stateTimer * 4) * Math.PI) * 0.58;
          } else {
            vis.body.scale.set(1, 1, 1);
            vis.body.position.y = 0;
          }
        } else if (e.kind === 'BOSS_SLIME_KING') {
          if (e.state === 'TELEGRAPH' || e.state === 'ATTACK') {
            vis.animChar.play('Attack', true, 0.1);
          } else if (Math.hypot(e.vx, e.vy) > 8) {
            vis.animChar.play('Walk', false, 0.14);
          } else {
            vis.animChar.play('IdleFinal', false, 0.16);
          }
          if (vis.extra[0]) {
            vis.extra[0].position.y = 2.38 + Math.sin(t * 3.2) * 0.06;
          }
        } else if (e.kind === 'BOSS_FROST_WARDEN') {
          if (e.flashTimer > 0) {
            vis.animChar.play('Hit_A', true, 0.08);
          } else if (e.state === 'TELEGRAPH' || e.state === 'ATTACK') {
            vis.animChar.play('2H_Melee_Attack_Chop', true, 0.08);
          } else if (Math.hypot(e.vx, e.vy) > 10) {
            vis.animChar.play('Running_A', false, 0.14);
          } else {
            vis.animChar.play('Idle', false, 0.16);
          }
        } else {
          if (e.flashTimer > 0) {
            vis.animChar.play('Hit_A', true, 0.08);
          } else if (e.state === 'TELEGRAPH' || e.state === 'ATTACK') {
            vis.animChar.play(e.kind === 'ARCHER' ? '1H_Ranged_Shoot' : 'Spellcast_Shoot', true, 0.08);
          } else if (Math.hypot(e.vx, e.vy) > 10) {
            vis.animChar.play('Walking_A', false, 0.14);
          } else {
            vis.animChar.play('Idle', false, 0.16);
          }
        }
        vis.animChar.update(state.dt);
      } else if (isSlime) {
        const baseScale = e.isBoss ? 2.08 : 0.96;
        if (e.state === 'TELEGRAPH') {
          // Gross flat coil before leaping!
          const pulse = Math.sin(t * 28) * 0.08;
          vis.body.scale.set(baseScale * (1.28 + pulse), baseScale * (0.62 - pulse), baseScale * (1.25 + pulse));
        } else if (e.state === 'ATTACK') {
          vis.body.scale.set(baseScale * 0.85, baseScale * 1.24, baseScale * 0.88);
          vis.body.position.y = Math.sin(Math.min(1, e.stateTimer * 4) * Math.PI) * 0.65;
        } else {
          // Wet gelatinous breathing wobble
          const wob = Math.sin(t * 4.4);
          vis.body.scale.set(
            baseScale * (1 + wob * 0.075),
            baseScale * (1 - wob * 0.085),
            baseScale * (1 + Math.cos(t * 3.8) * 0.07),
          );
          vis.body.position.y = 0;
        }
        // Bob suspended femur bone/skull & pulse blisters inside gelatin!
        vis.extra.forEach((part, idx) => {
          if (idx < 2) {
            part.rotation.z += state.dt * (idx === 0 ? 0.45 : -0.35);
          } else {
            const pScale = 1 + Math.sin(t * 6.5 + idx) * 0.14;
            part.scale.setScalar(part.userData.baseS ?? (part.userData.baseS = part.scale.x));
            part.scale.multiplyScalar(pScale);
          }
        });
      } else if (e.kind === 'BAT') {
        vis.body.position.y = 0.78 + Math.sin(t * 6.5) * 0.12;
        const flap = Math.sin(t * 17) * 0.62;
        if (vis.extra[0]) vis.extra[0].rotation.z = flap;
        if (vis.extra[1]) vis.extra[1].rotation.z = -flap;
      } else if (e.kind === 'SHAMAN' && vis.extra[0]) {
        vis.extra[0].rotation.y += state.dt * 2.4;
        vis.extra[0].position.y = 1.32 + Math.sin(t * 4.2) * 0.08;
      } else if (e.kind === 'BOSS_CINDER_COLOSSUS' && vis.extra.length >= 2) {
        const fistLift = e.state === 'TELEGRAPH' ? 0.42 : e.state === 'ATTACK' ? -0.22 : 0;
        vis.extra[0].position.y = 0.76 + fistLift + Math.sin(t * 3.2) * 0.15;
        vis.extra[1].position.y = 0.76 + fistLift + Math.cos(t * 3.2) * 0.15;
        if (vis.extra[2]) {
          vis.extra[2].rotation.z += state.dt * (e.phase === 2 ? 2.2 : 1.15);
          const s = 1 + Math.sin(t * 4.2) * 0.06;
          vis.extra[2].scale.set(0.78 * s, 0.78 * s, 0.12);
        }
        if (vis.extra[3]) {
          const beat = 1 + Math.pow(Math.max(0, Math.sin(t * 5.2)), 4) * 0.24;
          vis.extra[3].scale.set(0.21 * beat, 0.25 * beat, 0.16 * beat);
        }
      } else if (e.kind === 'BOSS_FROST_WARDEN' && vis.extra[0]) {
        vis.extra[0].rotation.z = Math.sin(t * 2.6) * 0.08 + (e.state === 'TELEGRAPH' ? -0.35 : 0);
      } else if (e.state === 'TELEGRAPH') {
        vis.body.position.y = Math.sin(t * 32) * 0.06;
      } else {
        vis.body.position.y = 0;
      }

      // Hit flash, telegraph, chill & burn emissive tints
      const flashing = e.flashTimer > 0;
      const chilled = (e.chillTimer ?? 0) > 0;
      const burning = (e.burnTimer ?? 0) > 0;
      for (const bm of vis.baseMaterials) {
        if (flashing) {
          bm.mat.emissive.copy(_whiteColor);
          bm.mat.emissiveIntensity = 0.85;
        } else if (e.state === 'TELEGRAPH') {
          bm.mat.emissive.setHex(0xff3824);
          bm.mat.emissiveIntensity = 0.35 + Math.sin(t * 30) * 0.2;
        } else if (chilled) {
          bm.mat.emissive.setHex(0x52d4ff);
          bm.mat.emissiveIntensity = 0.42;
        } else if (burning) {
          bm.mat.emissive.setHex(0xff6a1f);
          bm.mat.emissiveIntensity = 0.46 + Math.sin(t * 18) * 0.14;
        } else {
          bm.mat.emissive.copy(bm.origEmissive);
          bm.mat.emissiveIntensity = bm.origIntensity;
        }
      }

      // Floating HP bar for injured non-boss enemies
      if (vis.hpBg && vis.hpFill) {
        const show = e.hp < e.maxHp && e.hp > 0;
        vis.hpBg.visible = show;
        vis.hpFill.visible = show;
        if (show) {
          const pct = Math.max(0.02, e.hp / e.maxHp);
          vis.hpFill.scale.x = 0.78 * pct;
          vis.hpFill.position.x = -0.39 * (1 - pct);
          // Billboard toward camera (undo parent rotation)
          vis.hpBg.quaternion.copy(vis.root.quaternion).invert().multiply(this.camera.quaternion);
          vis.hpFill.quaternion.copy(vis.hpBg.quaternion);
        }
      }
    }

    for (const [id, vis] of this.enemyMap.entries()) {
      if (!aliveIds.has(id)) {
        this.enemiesGroup.remove(vis.root);
        this.enemyMap.delete(id);
      }
    }
  }

  private syncDynamicEntities(state: ThreeRenderState): void {
    // 1) Loot Drops
    const aliveDrops = new Set<number>();
    for (const d of state.drops) {
      aliveDrops.add(d.id);
      let entry = this.dropMap.get(d.id);
      if (!entry) {
        let obj: THREE.Mesh;
        if (d.kind === 'GOLD') {
          const mat = new THREE.MeshStandardMaterial({ color: 0xf7c948, metalness: 0.9, roughness: 0.2, emissive: 0x8f6200, emissiveIntensity: 0.25 });
          obj = new THREE.Mesh(sharedDropCoinGeo, mat);
          obj.rotation.x = Math.PI / 2;
        } else if (d.kind === 'XP') {
          const mat = new THREE.MeshStandardMaterial({ color: 0x5ef0a0, roughness: 0.15, emissive: 0x22b568, emissiveIntensity: 0.7 });
          obj = new THREE.Mesh(sharedDropGemGeo, mat);
        } else if (d.kind === 'HEART') {
          const mat = new THREE.MeshStandardMaterial({ color: 0xf24b5c, roughness: 0.25, emissive: 0xa11a28, emissiveIntensity: 0.4 });
          obj = new THREE.Mesh(sharedDropSphereGeo, mat);
        } else if (d.kind === 'POTION') {
          const mat = new THREE.MeshStandardMaterial({ color: 0xf5629a, roughness: 0.18, emissive: 0x992452, emissiveIntensity: 0.35 });
          obj = new THREE.Mesh(sharedDropSphereGeo, mat);
        } else if (d.kind === 'BOMB') {
          const mat = new THREE.MeshStandardMaterial({ color: 0x3b3f47, metalness: 0.75, roughness: 0.35 });
          obj = new THREE.Mesh(sharedDropSphereGeo, mat);
        } else {
          const col =
            d.kind === 'ORE_COPPER' ? 0xe08b4f : d.kind === 'ORE_IRON' ? 0xd0d9e0 : d.kind === 'ORE_FROST' ? 0x6ee0ff : 0xff7324;
          const mat = new THREE.MeshStandardMaterial({ color: col, metalness: 0.78, roughness: 0.25, emissive: col, emissiveIntensity: 0.25 });
          obj = new THREE.Mesh(sharedDropGemGeo, mat);
        }
        obj.userData.disposeMat = true;
        this.dynamicGroup.add(obj);
        entry = { obj, kind: d.kind };
        this.dropMap.set(d.id, entry);
      }
      const bob = Math.sin(state.time * 5 + d.bobOffset) * 0.09;
      entry.obj.position.set(d.x * UNIT_SCALE, 0.26 + d.z * UNIT_SCALE + bob, d.y * UNIT_SCALE);
      entry.obj.rotation.y += state.dt * 2.8;
    }
    for (const [id, entry] of this.dropMap.entries()) {
      if (!aliveDrops.has(id)) {
        this.dynamicGroup.remove(entry.obj);
        disposeObjectTree(entry.obj);
        this.dropMap.delete(id);
      }
    }

    // 2) Bombs
    const aliveBombs = new Set<number>();
    for (const b of state.bombs) {
      aliveBombs.add(b.id);
      let entry = this.bombMap.get(b.id);
      if (!entry) {
        const g = new THREE.Group();
        const body = new THREE.Mesh(
          sharedBombGeo,
          new THREE.MeshStandardMaterial({ color: 0x2c3036, metalness: 0.8, roughness: 0.3 }),
        );
        body.castShadow = true;
        const spark = new THREE.Mesh(
          sharedSparkGeo,
          new THREE.MeshBasicMaterial({ color: 0xffc845 }),
        );
        spark.position.set(0, 0.28, 0);
        const warn = new THREE.Mesh(
          sharedRingGeo,
          new THREE.MeshBasicMaterial({ color: 0xff5a26, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }),
        );
        warn.rotation.x = -Math.PI / 2;
        warn.position.y = 0.04;
        const r = b.radius * UNIT_SCALE;
        warn.scale.set(r, r, 1);
        body.userData.disposeMat = true;
        spark.userData.disposeMat = true;
        warn.userData.disposeMat = true;
        g.add(body, spark, warn);
        g.userData = { spark, body, warn };
        this.dynamicGroup.add(g);
        entry = { obj: g, kind: 'BOMB' };
        this.bombMap.set(b.id, entry);
      }
      entry.obj.position.set(b.x * UNIT_SCALE, 0.24 + b.z * UNIT_SCALE, b.y * UNIT_SCALE);
      const pulse = 1 + Math.sin(state.time * 28) * 0.14;
      const body = entry.obj.userData.body as THREE.Mesh;
      body.scale.setScalar(pulse);
      const warn = entry.obj.userData.warn as THREE.Mesh;
      warn.position.y = -0.2 - b.z * UNIT_SCALE;
    }
    for (const [id, entry] of this.bombMap.entries()) {
      if (!aliveBombs.has(id)) {
        const info = this.lastBombPositions.get(id);
        if (info) {
          this.spawnShockwave(info.x, info.z, info.r * 1.25, 0xff7b29, 0.44);
          this.lastBombPositions.delete(id);
        }
        this.dynamicGroup.remove(entry.obj);
        disposeObjectTree(entry.obj);
        this.bombMap.delete(id);
      } else {
        const b = state.bombs.find((bb) => bb.id === id);
        if (b) {
          this.lastBombPositions.set(id, { x: b.x * UNIT_SCALE, z: b.y * UNIT_SCALE, r: b.radius * UNIT_SCALE });
        }
      }
    }

    // 3) Projectiles
    const aliveProjs = new Set<number>();
    for (const p of state.projectiles) {
      aliveProjs.add(p.id);
      let entry = this.projMap.get(p.id);
      if (!entry) {
        let obj: THREE.Mesh;
        if (p.kind === 'ARROW' || p.kind === 'ICE_LANCE') {
          const mat = new THREE.MeshStandardMaterial({
            color: p.kind === 'ICE_LANCE' ? 0xbef4ff : 0xf2e3c6,
            roughness: p.kind === 'ICE_LANCE' ? 0.15 : 0.4,
            emissive: p.kind === 'ICE_LANCE' ? 0x3ec8ff : 0xffd27a,
            emissiveIntensity: p.kind === 'ICE_LANCE' ? 0.85 : 0.35,
          });
          obj = new THREE.Mesh(sharedArrowGeo, mat);
          if (p.kind === 'ICE_LANCE') obj.scale.set(1.45, 1.45, 1.6);
        } else if (p.kind === 'CRESCENT_WAVE') {
          const mat = new THREE.MeshBasicMaterial({
            color: p.color || 0xffe478,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.92,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          });
          obj = new THREE.Mesh(this.slashArcGeo, mat);
          obj.rotation.x = -Math.PI / 2;
          obj.scale.set(0.68, 0.68, 1);
        } else {
          const mat = new THREE.MeshBasicMaterial({ color: p.color || 0xff7733 });
          obj = new THREE.Mesh(sharedDropSphereGeo, mat);
          obj.scale.setScalar(Math.max(0.7, (p.radius * UNIT_SCALE) / 0.17));
        }
        obj.userData.disposeMat = true;
        this.dynamicGroup.add(obj);
        entry = { obj, kind: p.kind };
        this.projMap.set(p.id, entry);
      }
      entry.obj.position.set(p.x * UNIT_SCALE, 0.62, p.y * UNIT_SCALE);
      if (p.kind === 'ARROW' || p.kind === 'ICE_LANCE') {
        entry.obj.rotation.y = Math.atan2(p.vx, p.vy);
      } else if (p.kind === 'CRESCENT_WAVE') {
        entry.obj.rotation.z = -Math.atan2(p.vy, p.vx);
      }
    }
    for (const [id, entry] of this.projMap.entries()) {
      if (!aliveProjs.has(id)) {
        this.dynamicGroup.remove(entry.obj);
        disposeObjectTree(entry.obj);
        this.projMap.delete(id);
      }
    }

    // 4) Ground Hazard Telegraphs & Lingering Blizzards
    const aliveHaz = new Set<number>();
    for (const h of state.hazards) {
      aliveHaz.add(h.id);
      let g = this.hazardMap.get(h.id);
      if (!g) {
        g = new THREE.Group();
        const r = h.radius * UNIT_SCALE;
        const fill = new THREE.Mesh(
          sharedDiscGeo,
          new THREE.MeshBasicMaterial({
            color: h.color,
            transparent: true,
            opacity: h.kind === 'BLIZZARD' ? 0.3 : 0.25,
            side: THREE.DoubleSide,
            depthWrite: false,
          }),
        );
        const rim = new THREE.Mesh(
          sharedRingGeo,
          new THREE.MeshBasicMaterial({ color: h.color, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }),
        );
        fill.rotation.x = -Math.PI / 2;
        rim.rotation.x = -Math.PI / 2;
        fill.position.y = 0.04;
        rim.position.y = 0.05;
        fill.userData.disposeMat = true;
        rim.userData.disposeMat = true;
        g.add(fill, rim);
        g.userData = { fill, rim, r };
        this.dynamicGroup.add(g);
        this.hazardMap.set(h.id, g);
      }
      g.position.set(h.x * UNIT_SCALE, 0, h.y * UNIT_SCALE);
      const r = g.userData.r as number;
      (g.userData.rim as THREE.Mesh).scale.set(r, r, 1);
      if (h.kind === 'BLIZZARD') {
        const pulse = 0.92 + Math.sin(state.time * 6 + h.id) * 0.08;
        (g.userData.fill as THREE.Mesh).scale.set(r * pulse, r * pulse, 1);
      } else {
        const pct = Math.min(1, h.timer / Math.max(0.01, h.duration));
        (g.userData.fill as THREE.Mesh).scale.set(r * pct, r * pct, 1);
      }
    }
    for (const [id, g] of this.hazardMap.entries()) {
      if (!aliveHaz.has(id)) {
        const info = this.lastHazardPositions.get(id);
        if (info) {
          this.spawnShockwave(info.x, info.z, info.r * 1.18, info.color || '#ff5a26', 0.48);
          this.lastHazardPositions.delete(id);
        }
        this.dynamicGroup.remove(g);
        disposeObjectTree(g);
        this.hazardMap.delete(id);
      } else {
        const hz = state.hazards.find((hh) => hh.id === id);
        if (hz) {
          this.lastHazardPositions.set(id, { x: hz.x * UNIT_SCALE, z: hz.y * UNIT_SCALE, r: hz.radius * UNIT_SCALE, color: hz.color });
        }
      }
    }

    // 5) Glowing double-layer electric 3D Slash Ribbons
    for (let i = 0; i < this.slashPool.length; i++) {
      const s = state.slashes[i];
      const mesh = this.slashPool[i];
      const mat = this.slashMatPool[i];
      const core = this.slashCorePool[i];
      const cmat = this.slashCoreMatPool[i];
      if (!s) {
        mesh.visible = false;
        core.visible = false;
        continue;
      }
      const wantGeo = s.spin ? this.slashSpinGeo : this.slashArcGeo;
      const wantCoreGeo = s.spin ? this.slashSpinCoreGeo : this.slashCoreGeo;
      if (mesh.geometry !== wantGeo) mesh.geometry = wantGeo;
      if (core.geometry !== wantCoreGeo) core.geometry = wantCoreGeo;
      const t = s.timer / Math.max(0.01, s.duration);
      const pop = Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.5);
      const rad = s.range * UNIT_SCALE * (0.86 + pop * 0.24);
      const rotZ = s.spin ? -s.angle - t * Math.PI * 2.4 : -s.angle + (s.comboStep === 1 ? -1 : 1) * (0.28 - t * 0.56);

      mesh.visible = true;
      mesh.position.set(s.x * UNIT_SCALE, 0.56, s.y * UNIT_SCALE);
      mesh.scale.set(rad, rad, 1);
      mesh.rotation.z = rotZ;
      mat.color.set(s.color || '#ffae42');
      mat.opacity = Math.max(0, (1 - t) * 0.92);

      core.visible = true;
      core.position.set(s.x * UNIT_SCALE, 0.59, s.y * UNIT_SCALE);
      core.scale.set(rad * 1.02, rad * 1.02, 1);
      core.rotation.z = rotZ;
      cmat.color.set(s.coreColor || '#ffffff');
      cmat.opacity = Math.max(0, (1 - t * t) * 0.96);
    }

    // 6) Instanced Particles
    const count = Math.min(ThreeWorldRenderer.MAX_PARTICLES, state.particles.length);
    for (let i = 0; i < count; i++) {
      const pt = state.particles[i];
      const lifePct = Math.max(0, 1 - pt.life / Math.max(0.01, pt.maxLife));
      const sz = Math.max(0.03, pt.size * UNIT_SCALE * 1.4 * lifePct);
      _vec3b.set(pt.x * UNIT_SCALE, Math.max(0.06, 0.35 + pt.z * UNIT_SCALE), pt.y * UNIT_SCALE);
      _quat.identity();
      _scaleVec.set(sz, pt.kind === 'RING' ? sz * 0.25 : sz, sz);
      _mat4.compose(_vec3b, _quat, _scaleVec);
      this.particlesMesh.setMatrixAt(i, _mat4);
      _color.set(pt.color || '#ffffff');
      this.particlesMesh.setColorAt(i, _color);
    }
    this.particlesMesh.count = count;
    this.particlesMesh.instanceMatrix.needsUpdate = true;
    if (this.particlesMesh.instanceColor) this.particlesMesh.instanceColor.needsUpdate = true;

    // 7) Persistent 3D Floor Decals (slime splatters & bomb scorch marks)
    const decalCount = Math.min(ThreeWorldRenderer.MAX_DECALS, state.decals.length);
    for (let i = 0; i < decalCount; i++) {
      const dc = state.decals[i];
      const rad = Math.max(0.18, dc.r * UNIT_SCALE);
      _vec3b.set(dc.x * UNIT_SCALE, 0.016 + i * 0.0002, dc.y * UNIT_SCALE);
      _quat.identity();
      _scaleVec.set(rad, 1, rad * 0.9);
      _mat4.compose(_vec3b, _quat, _scaleVec);
      this.decalMesh.setMatrixAt(i, _mat4);
      _color.set(dc.color || '#2a1f16');
      this.decalMesh.setColorAt(i, _color);
    }
    this.decalMesh.count = decalCount;
    this.decalMesh.instanceMatrix.needsUpdate = true;
    if (this.decalMesh.instanceColor) this.decalMesh.instanceColor.needsUpdate = true;

    // 8) Soft Additive Ground Glow Halos under loot drops, projectiles, braziers & ladders
    let hCount = 0;
    const pushHalo = (x: number, z: number, r: number, hex: THREE.ColorRepresentation) => {
      if (hCount >= ThreeWorldRenderer.MAX_HALOS) return;
      _vec3b.set(x, 0.032, z);
      _quat.identity();
      _scaleVec.set(r, 1, r);
      _mat4.compose(_vec3b, _quat, _scaleVec);
      this.haloMesh.setMatrixAt(hCount, _mat4);
      _color.set(hex);
      this.haloMesh.setColorAt(hCount, _color);
      hCount++;
    };
    for (const d of state.drops) {
      const col =
        d.kind === 'GOLD'
          ? 0xffd24d
          : d.kind === 'XP'
          ? 0x5ef0a0
          : d.kind === 'HEART' || d.kind === 'POTION'
          ? 0xff5e7a
          : d.kind === 'ORE_FROST'
          ? 0x6ce2ff
          : d.kind === 'ORE_EMBER'
          ? 0xff7b29
          : 0xe8b074;
      pushHalo(d.x * UNIT_SCALE, d.y * UNIT_SCALE, 0.56, col);
    }
    for (const pr of state.projectiles) {
      pushHalo(pr.x * UNIT_SCALE, pr.y * UNIT_SCALE, 0.52, pr.color || 0xff9438);
    }
    for (const p of state.props) {
      if (p.type === 'SCONCE' || p.type === 'CAMPFIRE') {
        const pulse = 1 + Math.sin(state.time * 10 + p.id) * 0.1;
        pushHalo((p.x + p.w * 0.5) * UNIT_SCALE, (p.y + p.h * 0.5) * UNIT_SCALE, (p.type === 'CAMPFIRE' ? 1.85 : 1.45) * pulse, 0xff8a30);
      } else if (p.type === 'LADDER_DOWN') {
        const pulse = 1 + Math.sin(state.time * 4) * 0.12;
        pushHalo((p.x + p.w * 0.5) * UNIT_SCALE, (p.y + p.h * 0.5) * UNIT_SCALE, 1.65 * pulse, 0xffe066);
      } else if (p.type === 'ANVIL') {
        pushHalo((p.x + p.w * 0.5) * UNIT_SCALE - 0.55, (p.y + p.h * 0.5) * UNIT_SCALE + 0.3, 1.5, 0xff6e24);
      } else if (!p.used && (p.type === 'BOON_SHRINE' || p.type === 'CRYSTAL_HEAL' || p.type === 'TRIAL_ALTAR' || p.type === 'CURSED_ALTAR')) {
        const col =
          p.type === 'BOON_SHRINE' ? 0x6ce8ff : p.type === 'CRYSTAL_HEAL' ? 0x56f0b8 : p.type === 'TRIAL_ALTAR' ? 0xff4c29 : 0xd04cff;
        pushHalo((p.x + p.w * 0.5) * UNIT_SCALE, (p.y + p.h * 0.5) * UNIT_SCALE, 1.45, col);
      }
    }
    this.haloMesh.count = hCount;
    this.haloMesh.instanceMatrix.needsUpdate = true;
    if (this.haloMesh.instanceColor) this.haloMesh.instanceColor.needsUpdate = true;

    // 8b) Dying Enemies Ragdoll Tumble Ghosts
    const aliveGhosts = new Set<number>();
    for (const dg of state.dyingEnemies) {
      aliveGhosts.add(dg.id);
      let dm = this.deathMeshMap.get(dg.id);
      if (!dm) {
        const col =
          dg.kind === 'SLIME_GREEN'
            ? 0x6cd950
            : dg.kind === 'SLIME_FROST'
            ? 0x6ee0ff
            : dg.kind === 'SLIME_MAGMA'
            ? 0xff702b
            : dg.kind === 'BAT'
            ? 0x614273
            : dg.kind === 'ROCK_CRAB'
            ? 0x918880
            : dg.kind === 'ARCHER'
            ? 0xd6cfc2
            : dg.kind === 'SHAMAN'
            ? 0xa15ec7
            : 0xf0c14b;
        const mat = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.35, roughness: 0.55 });
        dm = new THREE.Mesh(sharedDropSphereGeo, mat);
        dm.userData.disposeMat = true;
        this.dynamicGroup.add(dm);
        this.deathMeshMap.set(dg.id, dm);
      }
      const remain = Math.max(0.01, 1 - dg.life / Math.max(0.01, dg.maxLife));
      const baseSz = dg.kind.startsWith('BOSS_') ? 3.2 : 1.75;
      dm.position.set(dg.x * UNIT_SCALE, 0.35 + dg.z * UNIT_SCALE, dg.y * UNIT_SCALE);
      dm.rotation.set(dg.spinX, dg.rotY, dg.spinX * 0.6);
      dm.scale.setScalar(baseSz * remain);
    }
    for (const [id, dm] of this.deathMeshMap.entries()) {
      if (!aliveGhosts.has(id)) {
        this.dynamicGroup.remove(dm);
        disposeObjectTree(dm);
        this.deathMeshMap.delete(id);
      }
    }

    // 8c) 3D Jagged Electric Lightning Arcs
    for (let i = 0; i < this.lightningLines.length; i++) {
      const slot = this.lightningLines[i];
      const arc = state.lightningArcs[i];
      if (!arc) {
        slot.line.visible = false;
        continue;
      }
      slot.line.visible = true;
      const remain = Math.max(0, 1 - arc.life / Math.max(0.01, arc.maxLife));
      slot.mat.color.set(arc.color || '#7ae8ff');
      slot.mat.opacity = remain * 0.95;

      const x1 = arc.x1 * UNIT_SCALE;
      const z1 = arc.y1 * UNIT_SCALE;
      const x2 = arc.x2 * UNIT_SCALE;
      const z2 = arc.y2 * UNIT_SCALE;
      const arr = slot.posAttr.array as Float32Array;
      for (let s = 0; s <= 6; s++) {
        const t = s / 6;
        const j = s === 0 || s === 6 ? 0 : 0.24;
        arr[s * 3] = x1 + (x2 - x1) * t + (Math.random() - 0.5) * j;
        arr[s * 3 + 1] = 0.65 + (s === 0 || s === 6 ? 0 : (Math.random() - 0.35) * 0.35);
        arr[s * 3 + 2] = z1 + (z2 - z1) * t + (Math.random() - 0.5) * j;
      }
      slot.posAttr.needsUpdate = true;
    }

    // 9) Update expanding 3D shockwave rings
    for (const sw of this.shockwavePool) {
      if (!sw.active) continue;
      sw.age += state.dt;
      if (sw.age >= sw.maxAge) {
        sw.active = false;
        sw.mesh.visible = false;
        continue;
      }
      const t = sw.age / sw.maxAge;
      const eased = 1 - Math.pow(1 - t, 3);
      const rad = 0.25 + sw.maxRadius * eased;
      sw.mesh.scale.set(rad, rad, 1);
      sw.mat.opacity = Math.max(0, (1 - t) * 0.88);
    }

    // 10) Ground contact shadows beneath Hero, Enemies & Props
    let csCount = 0;
    const pushShadow = (x: number, z: number, r: number) => {
      if (csCount >= ThreeWorldRenderer.MAX_CONTACT_SHADOWS) return;
      _vec3b.set(x, 0.012, z);
      _quat.identity();
      _scaleVec.set(r, 1, r * 0.88);
      _mat4.compose(_vec3b, _quat, _scaleVec);
      this.contactShadowMesh.setMatrixAt(csCount, _mat4);
      csCount++;
    };
    pushShadow(state.px * UNIT_SCALE, state.py * UNIT_SCALE, 0.56);
    for (const e of state.enemies) {
      const r = e.isBoss ? 1.55 : e.kind === 'ROCK_CRAB' ? 0.68 : 0.48;
      pushShadow(e.x * UNIT_SCALE, e.y * UNIT_SCALE, r);
    }
    for (const p of state.props) {
      if (p.type === 'TREE' || p.type === 'BOULDER' || p.type.startsWith('ORE_') || p.type === 'CHEST' || p.type === 'CRATE' || p.type === 'BARREL') {
        pushShadow((p.x + p.w * 0.5) * UNIT_SCALE, (p.y + p.h * 0.5) * UNIT_SCALE, p.type === 'TREE' ? 0.92 : 0.55);
      }
    }
    this.contactShadowMesh.count = csCount;
    this.contactShadowMesh.instanceMatrix.needsUpdate = true;
  }

  public render(state: ThreeRenderState): void {
    if (state.mapKey !== this.currentMapKey) {
      this.currentMapKey = state.mapKey;
      this.buildTerrain(state);
    }

    // Seamlessly hot-swap procedural fallbacks as soon as CC0 GLB models finish loading
    const curVer = getModelVersion();
    if (curVer !== this.lastModelVersion) {
      this.lastModelVersion = curVer;
      this.propsGroup.clear();
      this.propMap.clear();
      this.enemiesGroup.clear();
      this.enemyMap.clear();
      if (!this.pillarModelLoadedOnMap && hasModel('pillar') && state.inDungeon && state.enemies.some((e) => e.isBoss)) {
        const wasCamInit = this.cameraInitialized;
        this.buildTerrain(state);
        this.cameraInitialized = wasCamInit;
      }
    }

    // Animate GLSL water shader ripples, magma fissures & volumetric light shaft shimmer
    if (this.waterShaderMat) {
      this.waterShaderMat.uniforms.uTime.value = state.time;
    }
    if (this.lavaShaderMat) {
      this.lavaShaderMat.uniforms.uTime.value = state.time;
    }
    for (const lsm of this.lightShaftMats) {
      lsm.uniforms.uTime.value = state.time;
    }

    // Gentle wind sway on Village Camp grass & wildflower tufts
    if (this.grassTuftMesh && this.grassTuftSeeds.length > 0) {
      const maxSway = Math.min(this.grassTuftSeeds.length, 320);
      for (let i = 0; i < maxSway; i++) {
        const tc = this.grassTuftSeeds[i];
        _vec3b.set(tc.x, 0, tc.z);
        _quat.setFromEuler(_euler.set(Math.cos(state.time * 1.9 + tc.p) * 0.08, 0, Math.sin(state.time * 2.2 + tc.p) * 0.14));
        _scaleVec.set(tc.s, tc.s, tc.s);
        _mat4.compose(_vec3b, _quat, _scaleVec);
        this.grassTuftMesh.setMatrixAt(i, _mat4);
      }
      this.grassTuftMesh.instanceMatrix.needsUpdate = true;
    }

    this.syncProps(state.props, state.plots, state.time, state.dt);
    this.syncPlayer(state);
    this.syncEnemies(state);
    this.syncDynamicEntities(state);

    // Rotate boss arena floor sigil softly & pulse abyss border
    if (this.bossSigilRing) {
      this.bossSigilRing.rotation.z += state.dt * 0.35;
    }
    if (this.abyssBorderMat) {
      this.abyssBorderMat.opacity = 0.18 + Math.sin(state.time * 2.4) * 0.06;
    }

    // Subtle organic oil-lantern flicker on playerLight
    this.playerLight.intensity =
      this.basePlayerLightIntensity *
      (1 + Math.sin(state.time * 7.8) * 0.055 + Math.cos(state.time * 13.4) * 0.03);

    // Drift subtle cavern dust / ash motes around player
    const tx = state.px * UNIT_SCALE;
    const tz = state.py * UNIT_SCALE;
    for (let i = 0; i < ThreeWorldRenderer.MAX_MOTES; i++) {
      const m = this.moteSeeds[i];
      const rise = ((state.time * m.speed * 0.55 + m.h) % 4.8);
      const swayX = Math.sin(state.time * 1.1 + m.phase) * 0.45;
      const swayZ = Math.cos(state.time * 0.9 + m.phase) * 0.35;
      const s = 0.045 + Math.sin(state.time * 2.8 + m.phase) * 0.015;
      _vec3b.set(tx + m.ox + swayX, 0.3 + rise, tz + m.oz + swayZ);
      _quat.identity();
      _scaleVec.setScalar(s);
      _mat4.compose(_vec3b, _quat, _scaleVec);
      this.moteMesh.setMatrixAt(i, _mat4);
    }
    this.moteMesh.instanceMatrix.needsUpdate = true;

    // Smooth angled top-down diorama camera follow + dramatic boss intro zoom
    const introZoom = state.bossIntroPct && state.bossIntroPct > 0 ? 1 - Math.sin(state.bossIntroPct * Math.PI) * 0.13 : 1;
    if (!this.cameraInitialized) {
      _camLookTarget.set(tx, 0.35, tz);
      this.camera.position.set(tx + _camOffset.x, _camOffset.y * introZoom, tz + _camOffset.z * introZoom);
      this.cameraInitialized = true;
    } else {
      _camLookTarget.x = THREE.MathUtils.damp(_camLookTarget.x, tx, 9.5, state.dt);
      _camLookTarget.z = THREE.MathUtils.damp(_camLookTarget.z, tz, 9.5, state.dt);
      const goalX = _camLookTarget.x + _camOffset.x + state.shakeX * UNIT_SCALE * 1.4;
      const goalY = _camOffset.y * introZoom;
      const goalZ = _camLookTarget.z + _camOffset.z * introZoom + state.shakeY * UNIT_SCALE * 1.4;
      this.camera.position.set(goalX, goalY, goalZ);
    }
    this.camera.lookAt(_camLookTarget);

    // Keep shadow frustum centered on player with strong diagonal Hades angle (opposite rimLight)
    this.keyLight.position.set(tx - 10, 16, tz + 5);
    this.keyLight.target.position.set(tx, 0, tz);
    this.keyLight.target.updateMatrixWorld();

    if (this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  public dispose(): void {
    this.clearMap();
    if (this.playerRig) {
      this.scene.remove(this.playerRig.root);
      this.playerRig = null;
    }
    if (this.playerAnimChar) {
      this.scene.remove(this.playerAnimChar.root);
      disposeObjectTree(this.playerAnimChar.root);
      this.playerAnimChar = null;
    }
    this.particlesMesh.geometry.dispose();
    (this.particlesMesh.material as THREE.Material).dispose();
    this.decalMesh.geometry.dispose();
    (this.decalMesh.material as THREE.Material).dispose();
    this.haloMesh.geometry.dispose();
    (this.haloMesh.material as THREE.Material).dispose();
    this.contactShadowMesh.geometry.dispose();
    (this.contactShadowMesh.material as THREE.Material).dispose();
    this.haloTex.dispose();
    (this.moteMesh.material as THREE.Material).dispose();
    for (const sw of this.shockwavePool) sw.mat.dispose();
    for (const ll of this.lightningLines) {
      ll.line.geometry.dispose();
      ll.mat.dispose();
    }
    this.lightningLines = [];
    for (let i = 0; i < this.slashPool.length; i++) {
      this.slashMatPool[i].dispose();
      this.slashCoreMatPool[i].dispose();
    }
    this.slashArcGeo.dispose();
    this.slashCoreGeo.dispose();
    this.slashSpinGeo.dispose();
    this.slashSpinCoreGeo.dispose();
    if (this.composer) {
      this.composer.dispose();
      this.composer = null;
      this.gradePass = null;
    }
    this.envRT.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.mount) {
      this.mount.removeChild(this.renderer.domElement);
    }
  }
}
