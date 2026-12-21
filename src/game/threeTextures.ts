import * as THREE from 'three';

export interface PbrTexSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  normalMap?: THREE.CanvasTexture;
  roughnessMap?: THREE.CanvasTexture;
  emissiveMap?: THREE.CanvasTexture;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function finalizeTex(canvas: HTMLCanvasElement, isColor: boolean, repeat = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

// Convert a grayscale height/bump canvas into a tangent-space RGB normal map
function heightToNormalMap(bumpTex: THREE.CanvasTexture, strength = 2.6): THREE.CanvasTexture | undefined {
  const src = bumpTex.image as HTMLCanvasElement | undefined;
  if (!src || !src.width || !src.height) return undefined;
  const w = src.width;
  const h = src.height;
  const ctx = src.getContext('2d');
  if (!ctx) return undefined;
  const srcData = ctx.getImageData(0, 0, w, h).data;
  const [nc, nctx] = makeCanvas(w);
  const out = nctx.createImageData(w, h);
  const dst = out.data;

  const sample = (x: number, y: number): number => {
    const cx = ((x % w) + w) % w;
    const cy = ((y % h) + h) % h;
    return srcData[(cy * w + cx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (sample(x - 1, y) - sample(x + 1, y)) * strength;
      const dy = (sample(x, y - 1) - sample(x, y + 1)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);
      const idx = (y * w + x) * 4;
      dst[idx] = Math.round(((dx * invLen) * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round(((dy * invLen) * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round(((dz * invLen) * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  nctx.putImageData(out, 0, 0);
  return finalizeTex(nc, false, bumpTex.repeat.x);
}

function attachNormals(sets: Record<string, PbrTexSet>, strength = 2.6): Record<string, PbrTexSet> {
  for (const key of Object.keys(sets)) {
    const s = sets[key];
    if (!s.normalMap) {
      s.normalMap = heightToNormalMap(s.bumpMap, key.includes('slime') ? 3.2 : strength);
    }
  }
  return sets;
}

function makeCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return [c, c.getContext('2d')!];
}

// Cracked volcanic basalt rock with glowing molten lava veins (albedo + bump + emissive)
function buildMagmaBasalt(): PbrTexSet {
  const sz = 256;
  const rand = mulberry32(9012);
  const [ac, actx] = makeCanvas(sz);
  const [bc, bctx] = makeCanvas(sz);
  const [ec, ectx] = makeCanvas(sz);

  actx.fillStyle = '#261a18';
  actx.fillRect(0, 0, sz, sz);
  bctx.fillStyle = '#9a9a9a';
  bctx.fillRect(0, 0, sz, sz);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, sz, sz);

  // Layered jagged obsidian mineral grain
  for (let i = 0; i < 420; i++) {
    const x = rand() * sz;
    const y = rand() * sz;
    const r = 4 + rand() * 18;
    const shade = 20 + Math.floor(rand() * 38);
    actx.fillStyle = `rgba(${shade + 10}, ${shade}, ${shade - 2}, 0.35)`;
    actx.beginPath();
    actx.ellipse(x, y, r, r * (0.4 + rand() * 0.6), rand() * Math.PI, 0, Math.PI * 2);
    actx.fill();

    const bs = 110 + Math.floor(rand() * 110);
    bctx.fillStyle = `rgba(${bs}, ${bs}, ${bs}, 0.35)`;
    bctx.beginPath();
    bctx.ellipse(x, y, r * 0.9, r * 0.55, rand() * Math.PI, 0, Math.PI * 2);
    bctx.fill();
  }

  // Deep tectonic cracks filled with blazing molten magma
  const drawCrack = (sx: number, sy: number, ang: number, len: number, width: number, depth: number) => {
    let x = sx;
    let y = sy;
    let a = ang;
    for (let step = 0; step < len; step++) {
      const nx = x + Math.cos(a) * 10;
      const ny = y + Math.sin(a) * 10;

      // Dark charred rim on albedo + deep trench on bump
      actx.strokeStyle = '#120806';
      actx.lineWidth = width + 4;
      actx.lineCap = 'round';
      actx.beginPath();
      actx.moveTo(x, y);
      actx.lineTo(nx, ny);
      actx.stroke();

      bctx.strokeStyle = '#101010';
      bctx.lineWidth = width + 4;
      bctx.beginPath();
      bctx.moveTo(x, y);
      bctx.lineTo(nx, ny);
      bctx.stroke();

      // Molten orange outer glow
      actx.strokeStyle = '#ff5a14';
      actx.lineWidth = width + 1;
      actx.beginPath();
      actx.moveTo(x, y);
      actx.lineTo(nx, ny);
      actx.stroke();

      ectx.strokeStyle = '#ff4d00';
      ectx.lineWidth = width + 3;
      ectx.lineCap = 'round';
      ectx.beginPath();
      ectx.moveTo(x, y);
      ectx.lineTo(nx, ny);
      ectx.stroke();

      // White-yellow incandescent center core
      actx.strokeStyle = '#ffdf6b';
      actx.lineWidth = Math.max(1, width * 0.45);
      actx.beginPath();
      actx.moveTo(x, y);
      actx.lineTo(nx, ny);
      actx.stroke();

      ectx.strokeStyle = '#ffef85';
      ectx.lineWidth = Math.max(1.2, width * 0.55);
      ectx.beginPath();
      ectx.moveTo(x, y);
      ectx.lineTo(nx, ny);
      ectx.stroke();

      if (depth > 0 && rand() > 0.72) {
        drawCrack(nx, ny, a + (rand() > 0.5 ? 0.9 : -0.9), Math.floor(len * 0.5), Math.max(1.2, width * 0.6), depth - 1);
      }
      x = nx;
      y = ny;
      a += (rand() - 0.5) * 0.65;
    }
  };

  for (let i = 0; i < 8; i++) {
    drawCrack(rand() * sz, rand() * sz, rand() * Math.PI * 2, 10 + Math.floor(rand() * 8), 3.4, 1);
  }

  return {
    map: finalizeTex(ac, true),
    bumpMap: finalizeTex(bc, false),
    emissiveMap: finalizeTex(ec, true),
  };
}

// Faceted glacial frost armor with glowing cyan fractures
function buildGlacialIce(): PbrTexSet {
  const sz = 256;
  const rand = mulberry32(4411);
  const [ac, actx] = makeCanvas(sz);
  const [bc, bctx] = makeCanvas(sz);
  const [ec, ectx] = makeCanvas(sz);

  const grad = actx.createLinearGradient(0, 0, sz, sz);
  grad.addColorStop(0, '#4ca2cc');
  grad.addColorStop(0.5, '#255c85');
  grad.addColorStop(1, '#79d8f5');
  actx.fillStyle = grad;
  actx.fillRect(0, 0, sz, sz);

  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, sz, sz);
  ectx.fillStyle = '#04131c';
  ectx.fillRect(0, 0, sz, sz);

  // Overlapping crystalline facet shards
  for (let i = 0; i < 90; i++) {
    const cx = rand() * sz;
    const cy = rand() * sz;
    const pts = 3 + Math.floor(rand() * 2);
    const r = 12 + rand() * 34;
    actx.fillStyle = rand() > 0.5 ? 'rgba(185, 244, 255, 0.22)' : 'rgba(14, 48, 82, 0.25)';
    bctx.fillStyle = rand() > 0.5 ? 'rgba(220,220,220,0.4)' : 'rgba(50,50,50,0.4)';
    actx.beginPath();
    bctx.beginPath();
    for (let k = 0; k < pts; k++) {
      const a = (k / pts) * Math.PI * 2 + rand() * 0.5;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (k === 0) {
        actx.moveTo(px, py);
        bctx.moveTo(px, py);
      } else {
        actx.lineTo(px, py);
        bctx.lineTo(px, py);
      }
    }
    actx.closePath();
    bctx.closePath();
    actx.fill();
    bctx.fill();
  }

  // Luminous frost fractures
  for (let i = 0; i < 16; i++) {
    let x = rand() * sz;
    let y = rand() * sz;
    let a = rand() * Math.PI * 2;
    for (let j = 0; j < 7; j++) {
      const nx = x + Math.cos(a) * 18;
      const ny = y + Math.sin(a) * 18;
      actx.strokeStyle = 'rgba(225, 252, 255, 0.85)';
      actx.lineWidth = 1.6;
      actx.beginPath();
      actx.moveTo(x, y);
      actx.lineTo(nx, ny);
      actx.stroke();

      ectx.strokeStyle = '#62e5ff';
      ectx.lineWidth = 2.0;
      ectx.beginPath();
      ectx.moveTo(x, y);
      ectx.lineTo(nx, ny);
      ectx.stroke();

      bctx.strokeStyle = '#ffffff';
      bctx.lineWidth = 2;
      bctx.beginPath();
      bctx.moveTo(x, y);
      bctx.lineTo(nx, ny);
      bctx.stroke();

      x = nx;
      y = ny;
      a += (rand() - 0.5) * 1.1;
    }
  }

  return {
    map: finalizeTex(ac, true),
    bumpMap: finalizeTex(bc, false),
    emissiveMap: finalizeTex(ec, true),
  };
}

// Craggy mossy granite (Rock Crab shell & stone armor)
function buildMossyRock(): PbrTexSet {
  const sz = 256;
  const rand = mulberry32(2234);
  const [ac, actx] = makeCanvas(sz);
  const [bc, bctx] = makeCanvas(sz);

  actx.fillStyle = '#5c534a';
  actx.fillRect(0, 0, sz, sz);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, sz, sz);

  for (let i = 0; i < 650; i++) {
    const x = rand() * sz;
    const y = rand() * sz;
    const r = 2 + rand() * 14;
    const isLight = rand() > 0.48;
    actx.fillStyle = isLight ? 'rgba(130, 118, 104, 0.3)' : 'rgba(42, 36, 30, 0.35)';
    actx.beginPath();
    actx.ellipse(x, y, r, r * 0.7, rand() * Math.PI, 0, Math.PI * 2);
    actx.fill();

    const bv = isLight ? 180 + Math.floor(rand() * 65) : 30 + Math.floor(rand() * 70);
    bctx.fillStyle = `rgba(${bv},${bv},${bv},0.36)`;
    bctx.beginPath();
    bctx.ellipse(x, y, r, r * 0.7, rand() * Math.PI, 0, Math.PI * 2);
    bctx.fill();
  }

  // Clinging mossy lichen patches
  for (let i = 0; i < 36; i++) {
    const x = rand() * sz;
    const y = rand() * sz;
    const r = 6 + rand() * 20;
    actx.fillStyle = rand() > 0.5 ? 'rgba(72, 122, 46, 0.55)' : 'rgba(96, 150, 56, 0.4)';
    actx.beginPath();
    actx.arc(x, y, r, 0, Math.PI * 2);
    actx.fill();
  }

  return { map: finalizeTex(ac, true), bumpMap: finalizeTex(bc, false) };
}

// Disgusting veiny organic slime skin texture with murky speckles & streaks
function buildSlimeGoo(seed: number, baseHex: string, darkHex: string, veinHex: string, glowHex: string): PbrTexSet {
  const sz = 256;
  const rand = mulberry32(seed);
  const [ac, actx] = makeCanvas(sz);
  const [bc, bctx] = makeCanvas(sz);
  const [ec, ectx] = makeCanvas(sz);

  actx.fillStyle = baseHex;
  actx.fillRect(0, 0, sz, sz);
  bctx.fillStyle = '#888888';
  bctx.fillRect(0, 0, sz, sz);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, sz, sz);

  // Murky vertical ooze drips & mottled subsurface blotches
  for (let i = 0; i < 160; i++) {
    const x = rand() * sz;
    const y = rand() * sz;
    const w = 4 + rand() * 14;
    const h = 10 + rand() * 44;
    actx.fillStyle = rand() > 0.42 ? darkHex : veinHex;
    actx.globalAlpha = 0.25 + rand() * 0.22;
    actx.beginPath();
    actx.ellipse(x, y, w, h, (rand() - 0.5) * 0.25, 0, Math.PI * 2);
    actx.fill();

    bctx.fillStyle = rand() > 0.5 ? '#d8d8d8' : '#3a3a3a';
    bctx.globalAlpha = 0.28;
    bctx.beginPath();
    bctx.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
    bctx.fill();
  }
  actx.globalAlpha = 1;
  bctx.globalAlpha = 1;

  // Gross pulsing subsurface bile veins
  for (let i = 0; i < 20; i++) {
    let x = rand() * sz;
    let y = rand() * sz;
    let a = rand() * Math.PI * 2;
    for (let j = 0; j < 8; j++) {
      const nx = x + Math.cos(a) * 14;
      const ny = y + Math.sin(a) * 14;
      actx.strokeStyle = veinHex;
      actx.lineWidth = 2.0;
      actx.globalAlpha = 0.58;
      actx.beginPath();
      actx.moveTo(x, y);
      actx.lineTo(nx, ny);
      actx.stroke();

      ectx.strokeStyle = glowHex;
      ectx.lineWidth = 1.8;
      ectx.globalAlpha = 0.35;
      ectx.beginPath();
      ectx.moveTo(x, y);
      ectx.lineTo(nx, ny);
      ectx.stroke();

      bctx.strokeStyle = '#efefef';
      bctx.lineWidth = 2.5;
      bctx.globalAlpha = 0.65;
      bctx.beginPath();
      bctx.moveTo(x, y);
      bctx.lineTo(nx, ny);
      bctx.stroke();

      x = nx;
      y = ny;
      a += (rand() - 0.5) * 0.9;
    }
  }
  actx.globalAlpha = 1;
  bctx.globalAlpha = 1;
  ectx.globalAlpha = 1;

  // Tiny trapped air bubbles & festering spots
  for (let i = 0; i < 70; i++) {
    const x = rand() * sz;
    const y = rand() * sz;
    const r = 1.5 + rand() * 5.5;
    actx.strokeStyle = 'rgba(255,255,230,0.45)';
    actx.lineWidth = 1.2;
    actx.beginPath();
    actx.arc(x, y, r, 0, Math.PI * 2);
    actx.stroke();
    bctx.fillStyle = '#ffffff';
    bctx.beginPath();
    bctx.arc(x, y, r, 0, Math.PI * 2);
    bctx.fill();
  }

  return {
    map: finalizeTex(ac, true),
    bumpMap: finalizeTex(bc, false),
    emissiveMap: finalizeTex(ec, true),
  };
}

// Weathered woven cloth / tattered cloak texture
function buildCloth(seed: number, baseHex: string, darkHex: string, trimHex: string): PbrTexSet {
  const sz = 128;
  const rand = mulberry32(seed);
  const [ac, actx] = makeCanvas(sz);
  const [bc, bctx] = makeCanvas(sz);

  actx.fillStyle = baseHex;
  actx.fillRect(0, 0, sz, sz);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, sz, sz);

  // Fine woven crosshatch
  for (let i = 0; i < sz; i += 4) {
    actx.fillStyle = i % 8 === 0 ? 'rgba(0,0,0,0.14)' : 'rgba(255,255,255,0.06)';
    actx.fillRect(i, 0, 2, sz);
    actx.fillRect(0, i, sz, 2);
    bctx.fillStyle = i % 8 === 0 ? '#686868' : '#969696';
    bctx.fillRect(i, 0, 2, sz);
    bctx.fillRect(0, i, sz, 2);
  }
  // Grime & wear near edges
  for (let i = 0; i < 90; i++) {
    actx.fillStyle = darkHex;
    actx.globalAlpha = 0.14 + rand() * 0.18;
    actx.fillRect(rand() * sz, rand() * sz, 4 + rand() * 14, 3 + rand() * 10);
  }
  actx.globalAlpha = 0.7;
  actx.fillStyle = trimHex;
  actx.fillRect(0, sz - 10, sz, 6);
  actx.globalAlpha = 1;

  return { map: finalizeTex(ac, true), bumpMap: finalizeTex(bc, false) };
}

// Spotted mushroom cap with organic fibrous streaks
function buildMushroomCap(): PbrTexSet {
  const sz = 256;
  const rand = mulberry32(777);
  const [ac, actx] = makeCanvas(sz);
  const [bc, bctx] = makeCanvas(sz);

  actx.fillStyle = '#8f2c5b';
  actx.fillRect(0, 0, sz, sz);
  bctx.fillStyle = '#787878';
  bctx.fillRect(0, 0, sz, sz);

  for (let i = 0; i < 180; i++) {
    const x = rand() * sz;
    actx.strokeStyle = rand() > 0.5 ? 'rgba(180, 62, 118, 0.32)' : 'rgba(62, 14, 38, 0.32)';
    actx.lineWidth = 2 + rand() * 4;
    actx.beginPath();
    actx.moveTo(x, 0);
    actx.lineTo(x + (rand() - 0.5) * 16, sz);
    actx.stroke();
  }
  for (let i = 0; i < 24; i++) {
    const x = rand() * sz;
    const y = rand() * sz;
    const r = 6 + rand() * 18;
    actx.fillStyle = '#f5e4c4';
    actx.beginPath();
    actx.ellipse(x, y, r, r * 0.8, rand() * Math.PI, 0, Math.PI * 2);
    actx.fill();
    bctx.fillStyle = '#ececec';
    bctx.beginPath();
    bctx.ellipse(x, y, r, r * 0.8, rand() * Math.PI, 0, Math.PI * 2);
    bctx.fill();
  }
  return { map: finalizeTex(ac, true), bumpMap: finalizeTex(bc, false) };
}

// Aged bone & skull texture
function buildBone(): PbrTexSet {
  const sz = 128;
  const rand = mulberry32(313);
  const [ac, actx] = makeCanvas(sz);
  const [bc, bctx] = makeCanvas(sz);
  actx.fillStyle = '#dcd0b4';
  actx.fillRect(0, 0, sz, sz);
  bctx.fillStyle = '#909090';
  bctx.fillRect(0, 0, sz, sz);
  for (let i = 0; i < 180; i++) {
    actx.fillStyle = rand() > 0.5 ? 'rgba(160, 140, 108, 0.22)' : 'rgba(245, 238, 222, 0.22)';
    actx.fillRect(rand() * sz, rand() * sz, 2 + rand() * 12, 1 + rand() * 3);
    bctx.fillStyle = rand() > 0.5 ? '#b8b8b8' : '#646464';
    bctx.fillRect(rand() * sz, rand() * sz, 2 + rand() * 8, 1 + rand() * 2);
  }
  return { map: finalizeTex(ac, true), bumpMap: finalizeTex(bc, false) };
}

// Dark leathery bat wing membrane with fine veins
function buildBatWing(): PbrTexSet {
  const sz = 128;
  const rand = mulberry32(505);
  const [ac, actx] = makeCanvas(sz);
  const [bc, bctx] = makeCanvas(sz);
  actx.fillStyle = '#3f234d';
  actx.fillRect(0, 0, sz, sz);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, sz, sz);
  for (let i = 0; i < 24; i++) {
    actx.strokeStyle = rand() > 0.4 ? 'rgba(110, 48, 92, 0.48)' : 'rgba(22, 10, 28, 0.55)';
    actx.lineWidth = 1.5;
    actx.beginPath();
    actx.moveTo(rand() * sz, 0);
    actx.quadraticCurveTo(rand() * sz, sz * 0.5, rand() * sz, sz);
    actx.stroke();
    bctx.strokeStyle = '#c4c4c4';
    bctx.lineWidth = 1.5;
    bctx.beginPath();
    bctx.moveTo(rand() * sz, 0);
    bctx.quadraticCurveTo(rand() * sz, sz * 0.5, rand() * sz, sz);
    bctx.stroke();
  }
  return { map: finalizeTex(ac, true), bumpMap: finalizeTex(bc, false) };
}

// Chitin carapace texture (Rock Crab claws/legs)
function buildChitin(): PbrTexSet {
  const sz = 128;
  const rand = mulberry32(818);
  const [ac, actx] = makeCanvas(sz);
  const [bc, bctx] = makeCanvas(sz);
  const grad = actx.createLinearGradient(0, 0, 0, sz);
  grad.addColorStop(0, '#c43e25');
  grad.addColorStop(0.5, '#8f2618');
  grad.addColorStop(1, '#e0673d');
  actx.fillStyle = grad;
  actx.fillRect(0, 0, sz, sz);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, sz, sz);
  for (let i = 0; i < 180; i++) {
    const x = rand() * sz;
    const y = rand() * sz;
    const r = 1.5 + rand() * 4.5;
    actx.fillStyle = rand() > 0.5 ? 'rgba(255, 190, 120, 0.25)' : 'rgba(42, 10, 8, 0.32)';
    actx.beginPath();
    actx.arc(x, y, r, 0, Math.PI * 2);
    actx.fill();
    bctx.fillStyle = rand() > 0.5 ? '#c2c2c2' : '#4a4a4a';
    bctx.beginPath();
    bctx.arc(x, y, r, 0, Math.PI * 2);
    bctx.fill();
  }
  return { map: finalizeTex(ac, true), bumpMap: finalizeTex(bc, false) };
}

// Wood grain planks with knots & dark seams
function buildWoodGrain(seed: number, baseHex: string, darkHex: string, grainHex: string): PbrTexSet {
  const sz = 256;
  const rand = mulberry32(seed);
  const [ac, actx] = makeCanvas(sz);
  const [bc, bctx] = makeCanvas(sz);
  actx.fillStyle = baseHex;
  actx.fillRect(0, 0, sz, sz);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, sz, sz);

  const plankH = sz / 4;
  for (let p = 0; p < 4; p++) {
    const y0 = p * plankH;
    actx.fillStyle = p % 2 === 0 ? baseHex : darkHex;
    actx.globalAlpha = 0.25;
    actx.fillRect(0, y0, sz, plankH);
    actx.globalAlpha = 1;

    for (let i = 0; i < 28; i++) {
      const y = y0 + rand() * plankH;
      actx.strokeStyle = rand() > 0.4 ? grainHex : darkHex;
      actx.globalAlpha = 0.22 + rand() * 0.22;
      actx.lineWidth = 1 + rand() * 2.5;
      actx.beginPath();
      actx.moveTo(0, y);
      actx.bezierCurveTo(sz * 0.3, y + (rand() - 0.5) * 6, sz * 0.7, y + (rand() - 0.5) * 6, sz, y);
      actx.stroke();

      bctx.strokeStyle = rand() > 0.5 ? '#a8a8a8' : '#5c5c5c';
      bctx.globalAlpha = 0.35;
      bctx.lineWidth = 1.5;
      bctx.beginPath();
      bctx.moveTo(0, y);
      bctx.lineTo(sz, y);
      bctx.stroke();
    }
    actx.globalAlpha = 0.65;
    actx.fillStyle = '#1f1006';
    actx.fillRect(0, y0, sz, 3);
    bctx.globalAlpha = 1;
    bctx.fillStyle = '#202020';
    bctx.fillRect(0, y0, sz, 4);
  }
  actx.globalAlpha = 1;
  return { map: finalizeTex(ac, true), bumpMap: finalizeTex(bc, false) };
}

// Terracotta layered cottage roof shingles
function buildRoofShingles(): PbrTexSet {
  const sz = 256;
  const rand = mulberry32(601);
  const [ac, actx] = makeCanvas(sz);
  const [bc, bctx] = makeCanvas(sz);
  actx.fillStyle = '#8e2d22';
  actx.fillRect(0, 0, sz, sz);
  bctx.fillStyle = '#707070';
  bctx.fillRect(0, 0, sz, sz);

  const rows = 8;
  const cols = 6;
  const rh = sz / rows;
  const cw = sz / cols;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * cw + off;
      const y = r * rh;
      const shade = rand() > 0.5 ? '#a83c2c' : rand() > 0.5 ? '#7a251b' : '#963324';
      actx.fillStyle = shade;
      actx.fillRect(x + 1, y + 1, cw - 2, rh - 2);
      actx.strokeStyle = '#3b110c';
      actx.lineWidth = 2;
      actx.strokeRect(x + 1, y + 1, cw - 2, rh - 2);

      // Subtle bevel highlight near shingle lip
      actx.fillStyle = 'rgba(255, 200, 165, 0.16)';
      actx.fillRect(x + 3, y + rh - 6, cw - 6, 4);

      bctx.fillStyle = '#c8c8c8';
      bctx.fillRect(x + 2, y + 2, cw - 4, rh - 4);
      bctx.fillStyle = '#242424';
      bctx.fillRect(x, y + rh - 3, cw, 3);
    }
  }
  return { map: finalizeTex(ac, true, 2), bumpMap: finalizeTex(bc, false, 2) };
}

// Warm rustic stucco plaster wall
function buildPlaster(): PbrTexSet {
  const sz = 256;
  const rand = mulberry32(602);
  const [ac, actx] = makeCanvas(sz);
  const [bc, bctx] = makeCanvas(sz);
  actx.fillStyle = '#e5c99f';
  actx.fillRect(0, 0, sz, sz);
  bctx.fillStyle = '#828282';
  bctx.fillRect(0, 0, sz, sz);

  for (let i = 0; i < 380; i++) {
    const x = rand() * sz;
    const y = rand() * sz;
    const r = 4 + rand() * 18;
    actx.fillStyle = rand() > 0.5 ? 'rgba(252, 238, 212, 0.25)' : 'rgba(176, 138, 92, 0.2)';
    actx.beginPath();
    actx.arc(x, y, r, 0, Math.PI * 2);
    actx.fill();
    const bv = rand() > 0.5 ? 155 : 102;
    bctx.fillStyle = `rgba(${bv},${bv},${bv},0.3)`;
    bctx.beginPath();
    bctx.arc(x, y, r * 0.8, 0, Math.PI * 2);
    bctx.fill();
  }
  return { map: finalizeTex(ac, true), bumpMap: finalizeTex(bc, false) };
}

// Deep furrowed tree bark
function buildBark(): PbrTexSet {
  const sz = 128;
  const rand = mulberry32(603);
  const [ac, actx] = makeCanvas(sz);
  const [bc, bctx] = makeCanvas(sz);
  actx.fillStyle = '#5a381e';
  actx.fillRect(0, 0, sz, sz);
  bctx.fillStyle = '#707070';
  bctx.fillRect(0, 0, sz, sz);
  for (let i = 0; i < 64; i++) {
    const x = rand() * sz;
    actx.fillStyle = rand() > 0.45 ? '#3d2310' : '#754d2d';
    actx.fillRect(x, 0, 2 + rand() * 5, sz);
    bctx.fillStyle = rand() > 0.45 ? '#303030' : '#d2d2d2';
    bctx.fillRect(x, 0, 2 + rand() * 4, sz);
  }
  return { map: finalizeTex(ac, true), bumpMap: finalizeTex(bc, false) };
}

// Layered pine needle foliage texture
function buildPineLeaf(): PbrTexSet {
  const sz = 128;
  const rand = mulberry32(604);
  const [ac, actx] = makeCanvas(sz);
  const [bc, bctx] = makeCanvas(sz);
  actx.fillStyle = '#336b2a';
  actx.fillRect(0, 0, sz, sz);
  bctx.fillStyle = '#707070';
  bctx.fillRect(0, 0, sz, sz);
  for (let i = 0; i < 240; i++) {
    const x = rand() * sz;
    const y = rand() * sz;
    const a = rand() * Math.PI * 2;
    const len = 6 + rand() * 12;
    actx.strokeStyle = rand() > 0.5 ? '#539e3b' : '#234a1c';
    actx.lineWidth = 2.4;
    actx.beginPath();
    actx.moveTo(x, y);
    actx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    actx.stroke();
    bctx.strokeStyle = rand() > 0.5 ? '#dcdcdc' : '#404040';
    bctx.lineWidth = 2;
    bctx.beginPath();
    bctx.moveTo(x, y);
    bctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    bctx.stroke();
  }
  return { map: finalizeTex(ac, true, 2), bumpMap: finalizeTex(bc, false, 2) };
}

// Golden woven thatch / straw
function buildThatch(): PbrTexSet {
  const sz = 128;
  const rand = mulberry32(605);
  const [ac, actx] = makeCanvas(sz);
  const [bc, bctx] = makeCanvas(sz);
  actx.fillStyle = '#c48f3b';
  actx.fillRect(0, 0, sz, sz);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, sz, sz);
  for (let i = 0; i < 260; i++) {
    const x = rand() * sz;
    const y = rand() * sz;
    actx.strokeStyle = rand() > 0.5 ? '#e0b35e' : '#8f5e21';
    actx.lineWidth = 2;
    actx.beginPath();
    actx.moveTo(x, y);
    actx.lineTo(x + (rand() - 0.5) * 6, y + 12 + rand() * 16);
    actx.stroke();
    bctx.strokeStyle = rand() > 0.5 ? '#d0d0d0' : '#404040';
    bctx.lineWidth = 2;
    bctx.beginPath();
    bctx.moveTo(x, y);
    bctx.lineTo(x, y + 16);
    bctx.stroke();
  }
  return { map: finalizeTex(ac, true, 2), bumpMap: finalizeTex(bc, false, 2) };
}

// Rounded cobblestone masonry
function buildCobble(): PbrTexSet {
  const sz = 256;
  const rand = mulberry32(606);
  const [ac, actx] = makeCanvas(sz);
  const [bc, bctx] = makeCanvas(sz);
  actx.fillStyle = '#36302b';
  actx.fillRect(0, 0, sz, sz);
  bctx.fillStyle = '#252525';
  bctx.fillRect(0, 0, sz, sz);

  const rows = 6;
  const cols = 5;
  const rh = sz / rows;
  const cw = sz / cols;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (cw * 0.45);
    for (let c = -1; c <= cols; c++) {
      const cx = c * cw + off + cw * 0.5 + (rand() - 0.5) * 6;
      const cy = r * rh + rh * 0.5 + (rand() - 0.5) * 4;
      const rx = cw * (0.4 + rand() * 0.08);
      const ry = rh * (0.38 + rand() * 0.08);
      const v = 96 + Math.floor(rand() * 44);
      actx.fillStyle = `rgb(${v + 8}, ${v + 2}, ${v - 6})`;
      actx.beginPath();
      actx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      actx.fill();
      bctx.fillStyle = `rgb(${155 + Math.floor(rand() * 70)},${155 + Math.floor(rand() * 70)},${155 + Math.floor(rand() * 70)})`;
      bctx.beginPath();
      bctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      bctx.fill();
    }
  }
  return { map: finalizeTex(ac, true), bumpMap: finalizeTex(bc, false) };
}

// Creased saddle leather
function buildLeather(): PbrTexSet {
  const sz = 128;
  const rand = mulberry32(607);
  const [ac, actx] = makeCanvas(sz);
  const [bc, bctx] = makeCanvas(sz);
  actx.fillStyle = '#5c361d';
  actx.fillRect(0, 0, sz, sz);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, sz, sz);
  for (let i = 0; i < 200; i++) {
    const x = rand() * sz;
    const y = rand() * sz;
    const r = 2 + rand() * 7;
    actx.fillStyle = rand() > 0.5 ? 'rgba(130, 82, 46, 0.28)' : 'rgba(42, 20, 10, 0.28)';
    actx.beginPath();
    actx.arc(x, y, r, 0, Math.PI * 2);
    actx.fill();
    bctx.fillStyle = rand() > 0.5 ? '#b4b4b4' : '#585858';
    bctx.beginPath();
    bctx.arc(x, y, r * 0.8, 0, Math.PI * 2);
    bctx.fill();
  }
  return { map: finalizeTex(ac, true), bumpMap: finalizeTex(bc, false) };
}

// Brushed forged steel
function buildForgedSteel(): PbrTexSet {
  const sz = 128;
  const rand = mulberry32(608);
  const [ac, actx] = makeCanvas(sz);
  const [bc, bctx] = makeCanvas(sz);
  actx.fillStyle = '#bcc8d4';
  actx.fillRect(0, 0, sz, sz);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, sz, sz);
  for (let i = 0; i < 140; i++) {
    const y = rand() * sz;
    actx.strokeStyle = rand() > 0.5 ? 'rgba(255,255,255,0.3)' : 'rgba(65,78,94,0.28)';
    actx.lineWidth = 1 + rand() * 1.5;
    actx.beginPath();
    actx.moveTo(0, y);
    actx.lineTo(sz, y + (rand() - 0.5) * 4);
    actx.stroke();
    bctx.strokeStyle = rand() > 0.5 ? '#c4c4c4' : '#545454';
    bctx.lineWidth = 1.2;
    bctx.beginPath();
    bctx.moveTo(0, y);
    bctx.lineTo(sz, y);
    bctx.stroke();
  }
  return { map: finalizeTex(ac, true), bumpMap: finalizeTex(bc, false) };
}

// Realistic subterranean mine floor: packed shale gravel, damp earth, fractured stone slabs & wet patches
function buildRealisticMineFloor(
  seed: number,
  baseRgb: [number, number, number],
  stoneRgb: [number, number, number],
  accentRgb: [number, number, number],
  moistureBias: number,
): PbrTexSet {
  const sz = 256;
  const rand = mulberry32(seed);
  const [ac, actx] = makeCanvas(sz);
  const [bc, bctx] = makeCanvas(sz);
  const [rc, rctx] = makeCanvas(sz);

  actx.fillStyle = `rgb(${baseRgb[0]},${baseRgb[1]},${baseRgb[2]})`;
  actx.fillRect(0, 0, sz, sz);
  bctx.fillStyle = '#767676';
  bctx.fillRect(0, 0, sz, sz);
  rctx.fillStyle = '#ececec';
  rctx.fillRect(0, 0, sz, sz);

  // Broad damp earthen & crushed stone patches
  for (let i = 0; i < 90; i++) {
    const x = rand() * sz;
    const y = rand() * sz;
    const rx = 14 + rand() * 34;
    const ry = 10 + rand() * 26;
    const rot = rand() * Math.PI;
    const dark = rand() > 0.45;
    const dr = dark ? -9 : 8;
    actx.fillStyle = `rgba(${Math.max(8, stoneRgb[0] + dr)},${Math.max(8, stoneRgb[1] + dr)},${Math.max(8, stoneRgb[2] + dr)},${0.18 + rand() * 0.22})`;
    actx.beginPath();
    actx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
    actx.fill();

    const bv = dark ? 92 : 148;
    bctx.fillStyle = `rgba(${bv},${bv},${bv},0.22)`;
    bctx.beginPath();
    bctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
    bctx.fill();
  }

  // Irregular fractured mine floor slabs & scree stones
  for (let i = 0; i < 160; i++) {
    const x = rand() * sz;
    const y = rand() * sz;
    const w = 5 + rand() * 18;
    const h = 4 + rand() * 14;
    const tone = (rand() - 0.5) * 18;
    actx.fillStyle = `rgba(${Math.max(6, Math.round(stoneRgb[0] + tone))},${Math.max(6, Math.round(stoneRgb[1] + tone))},${Math.max(6, Math.round(stoneRgb[2] + tone))},0.34)`;
    actx.fillRect(x, y, w, h);
    const bh = 115 + Math.floor(rand() * 75);
    bctx.fillStyle = `rgba(${bh},${bh},${bh},0.32)`;
    bctx.fillRect(x, y, w, h);
  }

  // Fine gravel & mineral grit
  for (let i = 0; i < 520; i++) {
    const x = rand() * sz;
    const y = rand() * sz;
    const r = 1 + rand() * 2.8;
    const isAccent = rand() < 0.08;
    actx.fillStyle = isAccent
      ? `rgba(${accentRgb[0]},${accentRgb[1]},${accentRgb[2]},0.38)`
      : rand() > 0.5
      ? `rgba(${stoneRgb[0] + 18},${stoneRgb[1] + 18},${stoneRgb[2] + 18},0.32)`
      : 'rgba(10,9,8,0.42)';
    actx.fillRect(x, y, r, r);
    const bg = rand() > 0.5 ? 195 : 55;
    bctx.fillStyle = `rgba(${bg},${bg},${bg},0.35)`;
    bctx.fillRect(x, y, r, r);
  }

  // Natural hairline rock fractures (non-grid)
  for (let c = 0; c < 11; c++) {
    let x = rand() * sz;
    let y = rand() * sz;
    let ang = rand() * Math.PI * 2;
    const steps = 6 + Math.floor(rand() * 9);
    for (let s = 0; s < steps; s++) {
      const nx = x + Math.cos(ang) * (8 + rand() * 10);
      const ny = y + Math.sin(ang) * (8 + rand() * 10);
      actx.strokeStyle = 'rgba(8, 7, 6, 0.55)';
      actx.lineWidth = 1.2 + rand() * 1.6;
      actx.beginPath();
      actx.moveTo(x, y);
      actx.lineTo(nx, ny);
      actx.stroke();

      bctx.strokeStyle = '#181818';
      bctx.lineWidth = 2.2;
      bctx.beginPath();
      bctx.moveTo(x, y);
      bctx.lineTo(nx, ny);
      bctx.stroke();

      x = nx;
      y = ny;
      ang += (rand() - 0.5) * 0.85;
    }
  }

  // Damp glossy puddle/moisture patches on roughnessMap (dark = wet & shiny under lantern!)
  const wetCount = Math.round(6 + moistureBias * 8);
  for (let i = 0; i < wetCount; i++) {
    const x = rand() * sz;
    const y = rand() * sz;
    const rx = 18 + rand() * 34;
    const ry = 14 + rand() * 28;
    const rot = rand() * Math.PI;
    const grad = rctx.createRadialGradient(x, y, 2, x, y, Math.max(rx, ry));
    grad.addColorStop(0, 'rgba(38, 38, 38, 0.92)');
    grad.addColorStop(0.65, 'rgba(95, 95, 95, 0.6)');
    grad.addColorStop(1, 'rgba(230, 230, 230, 0)');
    rctx.fillStyle = grad;
    rctx.beginPath();
    rctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
    rctx.fill();

    actx.fillStyle = 'rgba(8, 10, 12, 0.22)';
    actx.beginPath();
    actx.ellipse(x, y, rx * 0.85, ry * 0.85, rot, 0, Math.PI * 2);
    actx.fill();
  }

  return {
    map: finalizeTex(ac, true),
    bumpMap: finalizeTex(bc, false),
    roughnessMap: finalizeTex(rc, false),
  };
}

// Quarried stratified mine rock wall: rugged shale strata, pickaxe fractures & mineral/soot streaks
function buildRealisticMineWall(
  seed: number,
  baseRgb: [number, number, number],
  ledgeRgb: [number, number, number],
  creviceRgb: [number, number, number],
): PbrTexSet {
  const sz = 256;
  const rand = mulberry32(seed);
  const [ac, actx] = makeCanvas(sz);
  const [bc, bctx] = makeCanvas(sz);
  const [rc, rctx] = makeCanvas(sz);

  actx.fillStyle = `rgb(${baseRgb[0]},${baseRgb[1]},${baseRgb[2]})`;
  actx.fillRect(0, 0, sz, sz);
  bctx.fillStyle = '#7c7c7c';
  bctx.fillRect(0, 0, sz, sz);
  rctx.fillStyle = '#e2e2e2';
  rctx.fillRect(0, 0, sz, sz);

  // Horizontal sedimentary rock strata bands with irregular jagged edges
  const bands = 8;
  for (let b = 0; b < bands; b++) {
    const y0 = (b / bands) * sz;
    const bh = sz / bands;
    const tone = (rand() - 0.5) * 14;
    actx.fillStyle = `rgba(${Math.max(6, Math.round(ledgeRgb[0] + tone))},${Math.max(6, Math.round(ledgeRgb[1] + tone))},${Math.max(6, Math.round(ledgeRgb[2] + tone))},0.36)`;
    actx.fillRect(0, y0 + 2, sz, bh - 4);

    const hVal = 110 + Math.floor(rand() * 80);
    bctx.fillStyle = `rgba(${hVal},${hVal},${hVal},0.35)`;
    bctx.fillRect(0, y0 + 2, sz, bh - 4);

    // Jagged dark stratum seam
    actx.strokeStyle = `rgba(${creviceRgb[0]},${creviceRgb[1]},${creviceRgb[2]},0.72)`;
    actx.lineWidth = 2 + rand() * 2;
    bctx.strokeStyle = '#1d1d1d';
    bctx.lineWidth = 3;
    actx.beginPath();
    bctx.beginPath();
    let py = y0 + (rand() - 0.5) * 6;
    actx.moveTo(0, py);
    bctx.moveTo(0, py);
    for (let x = 16; x <= sz; x += 16) {
      py = y0 + (rand() - 0.5) * 7;
      actx.lineTo(x, py);
      bctx.lineTo(x, py);
    }
    actx.stroke();
    bctx.stroke();
  }

  // Chiseled angular rock facets
  for (let i = 0; i < 140; i++) {
    const x = rand() * sz;
    const y = rand() * sz;
    const w = 10 + rand() * 34;
    const h = 6 + rand() * 18;
    const light = rand() > 0.55;
    actx.fillStyle = light
      ? `rgba(${ledgeRgb[0] + 14},${ledgeRgb[1] + 14},${ledgeRgb[2] + 14},0.22)`
      : `rgba(${creviceRgb[0]},${creviceRgb[1]},${creviceRgb[2]},0.34)`;
    actx.fillRect(x, y, w, h);

    const bh = light ? 185 : 55;
    bctx.fillStyle = `rgba(${bh},${bh},${bh},0.28)`;
    bctx.fillRect(x, y, w, h);
  }

  // Vertical soot / water seepage streaks down the rock face
  for (let i = 0; i < 24; i++) {
    const x = rand() * sz;
    const y = rand() * sz * 0.5;
    const len = 32 + rand() * 110;
    actx.strokeStyle = 'rgba(8, 8, 9, 0.28)';
    actx.lineWidth = 2 + rand() * 5;
    actx.beginPath();
    actx.moveTo(x, y);
    actx.lineTo(x + (rand() - 0.5) * 6, y + len);
    actx.stroke();

    rctx.strokeStyle = 'rgba(72, 72, 72, 0.45)';
    rctx.lineWidth = 4 + rand() * 6;
    rctx.beginPath();
    rctx.moveTo(x, y);
    rctx.lineTo(x, y + len);
    rctx.stroke();
  }

  return {
    map: finalizeTex(ac, true),
    bumpMap: finalizeTex(bc, false),
    roughnessMap: finalizeTex(rc, false),
  };
}

// Dark weathered forest turf / camp earth
function buildMoodyGround(
  seed: number,
  baseHex: string,
  darkHex: string,
  accentHex: string,
  isSoil = false,
): PbrTexSet {
  const sz = 256;
  const rand = mulberry32(seed);
  const [ac, actx] = makeCanvas(sz);
  const [bc, bctx] = makeCanvas(sz);
  actx.fillStyle = baseHex;
  actx.fillRect(0, 0, sz, sz);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, sz, sz);

  for (let i = 0; i < 160; i++) {
    const x = rand() * sz;
    const y = rand() * sz;
    const r = 4 + rand() * 16;
    actx.fillStyle = rand() > 0.45 ? darkHex : accentHex;
    actx.globalAlpha = 0.16 + rand() * 0.18;
    actx.beginPath();
    actx.ellipse(x, y, r, r * (0.5 + rand() * 0.6), rand() * Math.PI, 0, Math.PI * 2);
    actx.fill();
    const bg = rand() > 0.5 ? 148 : 98;
    bctx.fillStyle = `rgba(${bg},${bg},${bg},0.3)`;
    bctx.beginPath();
    bctx.ellipse(x, y, r * 0.85, r * 0.55, rand() * Math.PI, 0, Math.PI * 2);
    bctx.fill();
  }
  if (!isSoil) {
    actx.globalAlpha = 0.34;
    actx.strokeStyle = accentHex;
    actx.lineWidth = 1.6;
    for (let i = 0; i < 95; i++) {
      const x = rand() * sz;
      const y = rand() * sz;
      actx.beginPath();
      actx.moveTo(x, y);
      actx.lineTo(x + (rand() - 0.5) * 7, y - 4 - rand() * 7);
      actx.stroke();
    }
  }
  actx.globalAlpha = 1;
  return { map: finalizeTex(ac, true), bumpMap: finalizeTex(bc, false) };
}

let cachedSets: Record<string, PbrTexSet> | null = null;
let cachedWorldSets: Record<string, PbrTexSet> | null = null;
let cachedTerrainSets: Record<string, PbrTexSet> | null = null;

export function getMonsterTextures(): Record<string, PbrTexSet> {
  if (cachedSets) return cachedSets;
  cachedSets = attachNormals({
    magmaBasalt: buildMagmaBasalt(),
    glacialIce: buildGlacialIce(),
    mossyRock: buildMossyRock(),
    slimeGreen: buildSlimeGoo(101, '#3e8724', '#1d4012', '#b8eb44', '#a8ff36'),
    slimeFrost: buildSlimeGoo(202, '#2d7599', '#143347', '#9ceeff', '#5ce2ff'),
    slimeMagma: buildSlimeGoo(303, '#b83814', '#4a120a', '#ffaa2b', '#ff6f14'),
    slimeKing: buildSlimeGoo(404, '#2f781c', '#14360c', '#c8ff42', '#b8ff2e'),
    cloakDark: buildCloth(51, '#322245', '#170d24', '#8f6942'),
    cloakFrost: buildCloth(62, '#182b4a', '#0c1629', '#7ad8ff'),
    cloakShaman: buildCloth(73, '#5c2147', '#260c1c', '#82d15e'),
    mushroomCap: buildMushroomCap(),
    bone: buildBone(),
    batWing: buildBatWing(),
    chitin: buildChitin(),
  }, 2.8);
  return cachedSets;
}

export function getWorldTextures(): Record<string, PbrTexSet> {
  if (cachedWorldSets) return cachedWorldSets;
  cachedWorldSets = attachNormals({
    woodGrain: buildWoodGrain(611, '#5e3b20', '#3d2411', '#784e2b'),
    mineTimber: buildWoodGrain(615, '#473221', '#26190f', '#5c422c'),
    roofShingle: buildRoofShingles(),
    plasterWall: buildPlaster(),
    bark: buildBark(),
    pineLeaf: buildPineLeaf(),
    thatch: buildThatch(),
    cobble: buildCobble(),
    leather: buildLeather(),
    forgedSteel: buildForgedSteel(),
    wovenTunic: buildCloth(619, '#d9d9d9', '#8e8e8e', '#ffffff'),
  }, 2.6);
  return cachedWorldSets;
}

export function getTerrainTextures(): Record<string, PbrTexSet> {
  if (cachedTerrainSets) return cachedTerrainSets;
  cachedTerrainSets = attachNormals({
    mineFloorMoss: buildRealisticMineFloor(1101, [78, 74, 68], [94, 88, 80], [88, 122, 74], 0.9),
    mineFloorFrost: buildRealisticMineFloor(1102, [60, 78, 96], [76, 98, 118], [118, 186, 222], 1.2),
    mineFloorEmber: buildRealisticMineFloor(1103, [76, 54, 48], [92, 64, 56], [196, 86, 42], 0.55),
    mineWallMoss: buildRealisticMineWall(1201, [70, 66, 61], [94, 88, 80], [26, 24, 22]),
    mineWallFrost: buildRealisticMineWall(1202, [54, 74, 94], [76, 102, 126], [20, 28, 38]),
    mineWallEmber: buildRealisticMineWall(1203, [74, 46, 42], [100, 60, 52], [26, 14, 14]),
    campGrass: buildMoodyGround(1301, '#4b6e39', '#39572b', '#638a47', false),
    campDirt: buildMoodyGround(1302, '#785c42', '#5c4530', '#947455', true),
  }, 3.1);
  return cachedTerrainSets;
}
