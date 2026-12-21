import { BiomePalette, SWORD_TIERS, TILE_SIZE } from './constants';
import { pixelAtlas } from './pixelAtlas';
import { drawEnemy, drawProp } from './sprites';
import {
  BombEntity,
  CropPlot,
  Enemy,
  FloatingText,
  HazardZone,
  LootDrop,
  Particle,
  Projectile,
  SlashEffect,
  TileType,
  ToolSlot,
  WorldProp,
} from './types';

export interface FirstPersonState {
  width: number;
  height: number;
  time: number;
  inDungeon: boolean;
  biome: BiomePalette;
  tiles: TileType[][];
  props: WorldProp[];
  enemies: Enemy[];
  drops: LootDrop[];
  bombs: BombEntity[];
  projectiles: Projectile[];
  hazards: HazardZone[];
  particles: Particle[];
  texts: FloatingText[];
  slashes: SlashEffect[];
  plots: CropPlot[];
  px: number;
  py: number;
  viewAngle: number;
  walkPhase: number;
  moving: boolean;
  shakeX: number;
  shakeY: number;
  selectedSlot: ToolSlot;
  swordTier: number;
  attackAnimTimer: number;
  comboStep: number;
  spinCooldown: number;
  spinMaxCooldown: number;
  playerFlashTimer: number;
  ladderOpen: boolean;
  ladderX: number;
  ladderY: number;
  pointerLocked: boolean;
  hitMarkerTimer: number;
  hpPct: number;
  interactPrompt: string | null;
}

interface TexData {
  w: number;
  h: number;
  data: Uint32Array;
}

interface Rgba {
  r: number;
  g: number;
  b: number;
}

function hexToRgba(hex: string): Rgba {
  const clean = hex.replace('#', '');
  const num = parseInt(clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function extractTex(canvas: HTMLCanvasElement): TexData {
  const ctx = canvas.getContext('2d');
  if (!ctx) return { w: 16, h: 16, data: new Uint32Array(256) };
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return {
    w: canvas.width,
    h: canvas.height,
    data: new Uint32Array(img.data.buffer.slice(0)),
  };
}

const FOG_COLORS: Record<string, Rgba> = {
  MOSS_MINES: { r: 22, g: 18, b: 14 },
  FROST_CAVERN: { r: 16, g: 29, b: 44 },
  EMBER_CORE: { r: 34, g: 13, b: 9 },
  VILLAGE: { r: 196, g: 205, b: 190 },
};

export class FirstPersonRenderer {
  private bufCanvas: HTMLCanvasElement = document.createElement('canvas');
  private bufCtx: CanvasRenderingContext2D | null = this.bufCanvas.getContext('2d');
  private bufImg: ImageData | null = null;
  private bufPixels: Uint32Array | null = null;
  private texCache = new WeakMap<HTMLCanvasElement, TexData>();
  private zBuffer: Float32Array = new Float32Array(640);

  // Offscreen high-res sprite cache for billboarded props (keeps crisp drawing & avoids transform bugs)
  private billboardCanvas: HTMLCanvasElement = document.createElement('canvas');
  private billboardCtx: CanvasRenderingContext2D | null = this.billboardCanvas.getContext('2d');

  constructor() {
    this.billboardCanvas.width = 256;
    this.billboardCanvas.height = 256;
  }

  private getTex(c: HTMLCanvasElement): TexData {
    let cached = this.texCache.get(c);
    if (!cached) {
      cached = extractTex(c);
      this.texCache.set(c, cached);
    }
    return cached;
  }

  private ensureFloorBuffer(bw: number, bh: number): void {
    if (this.bufCanvas.width !== bw || this.bufCanvas.height !== bh || !this.bufImg) {
      this.bufCanvas.width = bw;
      this.bufCanvas.height = bh;
      this.bufCtx = this.bufCanvas.getContext('2d');
      if (this.bufCtx) {
        this.bufImg = this.bufCtx.createImageData(bw, bh);
        this.bufPixels = new Uint32Array(this.bufImg.data.buffer);
      }
    }
  }

  private getFloorTexForTile(tile: TileType, tx: number, ty: number, biome: BiomePalette, time: number): TexData {
    switch (tile) {
      case 'GRASS':
      case 'GRASS_ALT': {
        const idx = Math.abs(tx * 7 + ty * 13) % pixelAtlas.grass.length;
        return this.getTex(pixelAtlas.grass[idx]);
      }
      case 'DIRT_PATH':
        return this.getTex(pixelAtlas.dirt[Math.abs(tx + ty) % pixelAtlas.dirt.length]);
      case 'GARDEN_SOIL':
        return this.getTex(pixelAtlas.soil);
      case 'WATER': {
        const f = Math.abs(Math.floor(time * 2.2 + tx * 0.4 + ty * 0.2)) % pixelAtlas.water.length;
        return this.getTex(pixelAtlas.water[f]);
      }
      case 'BRIDGE':
        return this.getTex(pixelAtlas.bridge);
      case 'FLOOR_WOOD':
        return this.getTex(pixelAtlas.woodFloor);
      default: {
        const floors = pixelAtlas.dungeonFloors[biome.id];
        return this.getTex(floors[Math.abs(tx * 5 + ty * 11) % floors.length]);
      }
    }
  }

  public render(ctx: CanvasRenderingContext2D, s: FirstPersonState): void {
    pixelAtlas.init();
    const { width, height, inDungeon, biome, tiles, time } = s;
    const rows = tiles.length;
    const cols = tiles[0].length;

    const dirX = Math.cos(s.viewAngle);
    const dirY = Math.sin(s.viewAngle);
    // ~68° horizontal FOV for punchy action-RPG presence
    const planeScale = 0.68;
    const planeX = -dirY * planeScale;
    const planeY = dirX * planeScale;

    const posX = s.px / TILE_SIZE;
    const posY = s.py / TILE_SIZE;

    // Head bob when walking + subtle idle breathing + screen shake
    const bobAmount = s.moving ? Math.sin(s.walkPhase * 11.5) * 9 : Math.sin(time * 2.2) * 1.6;
    const bobSway = s.moving ? Math.cos(s.walkPhase * 5.75) * 5 : 0;
    const horizonY = Math.round(height * 0.5 + bobAmount + s.shakeY * 1.8);

    const fog = inDungeon ? FOG_COLORS[biome.id] ?? FOG_COLORS.MOSS_MINES : FOG_COLORS.VILLAGE;
    const maxFogDist = inDungeon ? 9.5 : 18.0;

    // 1. Sky Dome (Village) or Dark Vault Base (Dungeon)
    if (!inDungeon) {
      this.drawVillageSky(ctx, width, Math.max(0, horizonY + 8), s.viewAngle, time);
    } else {
      ctx.fillStyle = `rgb(${fog.r},${fog.g},${fog.b})`;
      ctx.fillRect(0, 0, width, height);
    }

    // Collect bright dynamic light sources (player lantern + sconces + forge hearth)
    const lights: Array<{ x: number; y: number; r: number; r2: number; tintR: number; tintG: number; tintB: number }> = [];
    if (inDungeon) {
      const flicker = 0.94 + Math.sin(time * 9.5) * 0.06;
      lights.push({ x: posX, y: posY, r: 4.6 * flicker, r2: (4.6 * flicker) ** 2, tintR: 255, tintG: 205, tintB: 132 });
      for (const p of s.props) {
        if (p.type === 'SCONCE' || p.type === 'LADDER_DOWN') {
          const lx = (p.x + p.w / 2) / TILE_SIZE;
          const ly = (p.y + p.h / 2) / TILE_SIZE;
          const dist = Math.hypot(lx - posX, ly - posY);
          if (dist < 10) {
            const rad = p.type === 'LADDER_DOWN' ? 3.8 : 3.2;
            lights.push({
              x: lx,
              y: ly,
              r: rad,
              r2: rad * rad,
              tintR: biome.id === 'FROST_CAVERN' ? 160 : 255,
              tintG: biome.id === 'FROST_CAVERN' ? 230 : 190,
              tintB: biome.id === 'FROST_CAVERN' ? 255 : 108,
            });
          }
        }
      }
    }

    // 2. Perspective-Correct Textured Floor (& Ceiling inside Dungeon) via fast low-res ImageData buffer
    const bw = Math.min(280, Math.max(180, Math.round(width / 4.2)));
    const bh = Math.min(160, Math.max(100, Math.round(height / 4.2)));
    this.ensureFloorBuffer(bw, bh);
    if (this.bufPixels && this.bufImg && this.bufCtx) {
      const pixels = this.bufPixels;
      const bHorizon = Math.max(1, Math.min(bh - 1, Math.round((horizonY / height) * bh)));
      const posZ = 0.5 * bh;

      const rayDirX0 = dirX - planeX;
      const rayDirY0 = dirY - planeY;
      const rayDirX1 = dirX + planeX;
      const rayDirY1 = dirY + planeY;

      const ceilTex = inDungeon
        ? this.getTex(pixelAtlas.dungeonWalls[biome.id][0] ?? pixelAtlas.dungeonVoid[biome.id])
        : null;
      const defaultFloor = this.getTex(pixelAtlas.dungeonFloors[biome.id][0]);

      // Clear sky section of buffer to transparent so Village sky & hills show through
      if (!inDungeon) {
        pixels.fill(0, 0, bHorizon * bw);
      } else {
        const bgABGR = (255 << 24) | (fog.b << 16) | (fog.g << 8) | fog.r;
        pixels.fill(bgABGR, 0, bh * bw);
      }

      const startY = inDungeon ? 0 : bHorizon;
      for (let y = startY; y < bh; y++) {
        const isFloor = y >= bHorizon;
        const p = isFloor ? y - bHorizon : bHorizon - y;
        if (p === 0) continue;
        const rowDistance = posZ / p;
        if (rowDistance > maxFogDist * 1.15) continue;

        const floorStepX = (rowDistance * (rayDirX1 - rayDirX0)) / bw;
        const floorStepY = (rowDistance * (rayDirY1 - rayDirY0)) / bw;
        let fx = posX + rowDistance * rayDirX0;
        let fy = posY + rowDistance * rayDirY0;

        const fogAmt = Math.min(1, Math.max(0, (rowDistance - (inDungeon ? 1.8 : 4.5)) / maxFogDist));
        const invFog = 1 - fogAmt;
        const baseShade = isFloor ? (inDungeon ? 0.92 : 1.0) : 0.62;
        const rowOffset = y * bw;

        for (let x = 0; x < bw; x++) {
          const tx = Math.floor(fx);
          const ty = Math.floor(fy);

          let tex = defaultFloor;
          if (tx >= 0 && tx < cols && ty >= 0 && ty < rows) {
            if (isFloor) {
              const t = tiles[ty][tx];
              tex = this.getFloorTexForTile(t, tx, ty, biome, time);
            } else if (ceilTex) {
              tex = ceilTex;
            }
          } else if (!inDungeon) {
            // Endless meadow outside camp borders
            tex = this.getTex(pixelAtlas.grass[Math.abs(tx + ty) % pixelAtlas.grass.length]);
          }

          const u = ((Math.floor(fx * tex.w) % tex.w) + tex.w) % tex.w;
          const v = ((Math.floor(fy * tex.h) % tex.h) + tex.h) % tex.h;
          const raw = tex.data[v * tex.w + u];

          let r = raw & 255;
          let g = (raw >> 8) & 255;
          let b = (raw >> 16) & 255;

          // Dynamic warm lighting inside dungeon
          let light = baseShade;
          if (inDungeon && lights.length > 0) {
            let bestGlow = 0;
            for (let li = 0; li < lights.length; li++) {
              const l = lights[li];
              const ddx = fx - l.x;
              const ddy = fy - l.y;
              const d2 = ddx * ddx + ddy * ddy;
              if (d2 < l.r2) {
                const k = 1 - Math.sqrt(d2) / l.r;
                if (k > bestGlow) bestGlow = k;
              }
            }
            light = baseShade * (0.45 + bestGlow * 0.92);
            r = Math.min(255, r * light + bestGlow * 28);
            g = Math.min(255, g * light + bestGlow * 18);
            b = Math.min(255, b * light + bestGlow * 6);
          } else {
            r *= light;
            g *= light;
            b *= light;
          }

          const fr = (r * invFog + fog.r * fogAmt) | 0;
          const fg = (g * invFog + fog.g * fogAmt) | 0;
          const fb = (b * invFog + fog.b * fogAmt) | 0;
          pixels[rowOffset + x] = (255 << 24) | (fb << 16) | (fg << 8) | fr;

          fx += floorStepX;
          fy += floorStepY;
        }
      }

      this.bufCtx.putImageData(this.bufImg, 0, 0);
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(this.bufCanvas, 0, 0, width, height);
      ctx.restore();
    }

    // 3. Textured DDA Wall Raycaster
    const numRays = Math.min(360, Math.max(200, Math.ceil(width / 3.2)));
    const stripW = width / numRays;
    if (this.zBuffer.length < numRays) {
      this.zBuffer = new Float32Array(numRays);
    }

    const wallImgs = pixelAtlas.dungeonWalls[biome.id];
    const fogHexBase = `rgb(${fog.r},${fog.g},${fog.b})`;
    const edgeAccent = hexToRgba(biome.accent);

    for (let i = 0; i < numRays; i++) {
      const cameraX = (2 * i) / numRays - 1;
      const rayDirX = dirX + planeX * cameraX;
      const rayDirY = dirY + planeY * cameraX;

      let mapX = Math.floor(posX);
      let mapY = Math.floor(posY);

      const deltaDistX = rayDirX === 0 ? 1e30 : Math.abs(1 / rayDirX);
      const deltaDistY = rayDirY === 0 ? 1e30 : Math.abs(1 / rayDirY);

      let stepX = 1;
      let sideDistX = 0;
      if (rayDirX < 0) {
        stepX = -1;
        sideDistX = (posX - mapX) * deltaDistX;
      } else {
        stepX = 1;
        sideDistX = (mapX + 1.0 - posX) * deltaDistX;
      }

      let stepY = 1;
      let sideDistY = 0;
      if (rayDirY < 0) {
        stepY = -1;
        sideDistY = (posY - mapY) * deltaDistY;
      } else {
        stepY = 1;
        sideDistY = (mapY + 1.0 - posY) * deltaDistY;
      }

      let hit = false;
      let side = 0;
      let hitTile: TileType = 'WALL';
      let steps = 0;

      while (!hit && steps < 28) {
        steps++;
        if (sideDistX < sideDistY) {
          sideDistX += deltaDistX;
          mapX += stepX;
          side = 0;
        } else {
          sideDistY += deltaDistY;
          mapY += stepY;
          side = 1;
        }

        if (mapX < 0 || mapX >= cols || mapY < 0 || mapY >= rows) {
          // Village has open meadow horizon on south/east/west edges, cliffs only north
          if (!inDungeon && mapY >= 0) {
            break;
          }
          hit = true;
          hitTile = 'WALL';
          break;
        }
        const t = tiles[mapY][mapX];
        if (t === 'WALL' || t === 'WALL_TOP' || t === 'VOID') {
          hit = true;
          hitTile = t;
        }
      }

      if (!hit) {
        this.zBuffer[i] = 1e6;
        continue;
      }

      const perpWallDist = Math.max(0.12, side === 0 ? sideDistX - deltaDistX : sideDistY - deltaDistY);
      this.zBuffer[i] = perpWallDist;

      // Taller dramatic cavern cliffs inside dungeons
      const wallScale = inDungeon ? 1.18 : 1.08;
      const lineHeight = (height / perpWallDist) * wallScale;
      const drawStart = Math.round(horizonY - lineHeight * 0.56);
      const drawHeight = Math.round(lineHeight);

      let wallX = side === 0 ? posY + perpWallDist * rayDirY : posX + perpWallDist * rayDirX;
      wallX -= Math.floor(wallX);

      const wallImg = wallImgs[Math.abs(mapX + mapY) % wallImgs.length] ?? wallImgs[0];
      let texX = Math.floor(wallX * wallImg.width);
      if ((side === 0 && rayDirX > 0) || (side === 1 && rayDirY < 0)) {
        texX = wallImg.width - texX - 1;
      }
      texX = Math.max(0, Math.min(wallImg.width - 1, texX));

      const screenX = i * stripW + s.shakeX * 0.6;

      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(wallImg, texX, 0, 1, wallImg.height, screenX, drawStart, stripW + 0.7, drawHeight);

      // Subtle top/bottom ambient occlusion strips on walls for 3D solidity
      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      ctx.fillRect(screenX, drawStart + drawHeight - Math.max(3, drawHeight * 0.08), stripW + 0.7, Math.max(3, drawHeight * 0.08));
      if (!inDungeon) {
        // Lush mossy cliff grass overhang cap in Village Camp
        ctx.fillStyle = '#4f8232';
        ctx.fillRect(screenX, drawStart, stripW + 0.7, Math.max(4, drawHeight * 0.1));
        ctx.fillStyle = '#7bb84d';
        ctx.fillRect(screenX, drawStart, stripW + 0.7, Math.max(2, drawHeight * 0.04));
      } else if (hitTile === 'WALL' && biome.id === 'MOSS_MINES' && (mapX + mapY) % 3 === 0) {
        ctx.fillStyle = `rgba(${edgeAccent.r},${edgeAccent.g},${edgeAccent.b},0.35)`;
        ctx.fillRect(screenX, drawStart, stripW + 0.7, Math.max(3, drawHeight * 0.06));
      }

      // East/West side directional shading + smooth atmospheric distance fog
      const sideShade = side === 1 ? 0.24 : 0;
      const fogAlpha = Math.min(0.95, Math.max(0, (perpWallDist - (inDungeon ? 1.5 : 5.5)) / maxFogDist));
      if (sideShade > 0) {
        ctx.fillStyle = `rgba(0,0,0,${sideShade})`;
        ctx.fillRect(screenX, drawStart, stripW + 0.7, drawHeight);
      }
      if (fogAlpha > 0.01) {
        ctx.globalAlpha = fogAlpha;
        ctx.fillStyle = fogHexBase;
        ctx.fillRect(screenX, drawStart, stripW + 0.7, drawHeight);
        ctx.globalAlpha = 1;
      }
    }

    // 4. Collect & Depth-Sort All 3D Billboards (Props, Monsters, Drops, Bombs, Projectiles, Hazards)
    interface Billboard {
      depth: number;
      screenX: number;
      draw: (clipStart: number, clipEnd: number) => void;
      halfW: number;
      rawX: number;
      rawY: number;
    }

    const billboards: Billboard[] = [];
    const invDet = 1.0 / (planeX * dirY - dirX * planeY);

    const project = (wx: number, wy: number) => {
      const rx = wx / TILE_SIZE - posX;
      const ry = wy / TILE_SIZE - posY;
      const tx = invDet * (dirY * rx - dirX * ry);
      const ty = invDet * (-planeY * rx + planeX * ry);
      if (ty <= 0.14) return null;
      const screenX = (width * 0.5) * (1 + tx / ty) + bobSway + s.shakeX * 0.8;
      return { depth: ty, screenX };
    };

    // Props
    for (const p of s.props) {
      if (p.type === 'FLOWERS') continue; // subtle ground clutter already covered by grass texture
      const cx = p.x + p.w / 2;
      const cy = p.y + p.h / 2;
      const proj = project(cx, cy);
      if (!proj || proj.depth > maxFogDist * 1.4) continue;

      let heightMult = 0.82;
      let widthMult = 0.82;
      let groundAnchor = 0.48;
      let flatOnFloor = false;

      if (p.type === 'COTTAGE') {
        heightMult = 2.6;
        widthMult = 3.2;
        groundAnchor = 0.44;
      } else if (p.type === 'MINE_ENTRANCE') {
        heightMult = 2.2;
        widthMult = 2.8;
        groundAnchor = 0.46;
      } else if (p.type === 'TREE') {
        heightMult = 2.35;
        widthMult = 2.05;
        groundAnchor = 0.46;
      } else if (p.type === 'ANVIL') {
        heightMult = 1.45;
        widthMult = 1.75;
        groundAnchor = 0.48;
      } else if (p.type === 'WELL') {
        heightMult = 1.15;
        widthMult = 1.25;
      } else if (p.type === 'TRAINING_DUMMY') {
        heightMult = 1.05;
        widthMult = 0.9;
      } else if (p.type === 'BUSH') {
        heightMult = 0.66;
        widthMult = 0.82;
      } else if (p.type === 'GARDEN_PLOT') {
        heightMult = 0.55;
        widthMult = 0.88;
        flatOnFloor = true;
      } else if (p.type === 'LADDER_DOWN' || p.type === 'LADDER_UP') {
        heightMult = 0.85;
        widthMult = 0.85;
        flatOnFloor = true;
      } else if (p.type === 'SCONCE') {
        heightMult = 0.78;
        widthMult = 0.62;
      } else if (p.type === 'CHEST' || p.type === 'CHEST_OPEN') {
        heightMult = 0.68;
        widthMult = 0.78;
      } else if (p.type === 'FENCE') {
        heightMult = 0.62;
        widthMult = 0.95;
      }

      const sh = (height / proj.depth) * heightMult;
      const sw = (height / proj.depth) * widthMult;
      if (proj.screenX + sw < 0 || proj.screenX - sw > width) continue;

      const floorY = horizonY + (height / proj.depth) * groundAnchor;
      const drawTop = flatOnFloor ? floorY - sh * 0.55 : floorY - sh;

      billboards.push({
        depth: proj.depth,
        screenX: proj.screenX,
        halfW: sw * 0.52,
        rawX: cx,
        rawY: cy,
        draw: () => {
          const bCtx = this.billboardCtx;
          if (!bCtx) return;

          // Warm radiant light shaft rising from dungeon ladder
          if (p.type === 'LADDER_DOWN') {
            const beamGrad = ctx.createLinearGradient(0, floorY, 0, floorY - sh * 2.4);
            beamGrad.addColorStop(0, 'rgba(255, 224, 128, 0.42)');
            beamGrad.addColorStop(1, 'rgba(255, 224, 128, 0)');
            ctx.fillStyle = beamGrad;
            ctx.fillRect(proj.screenX - sw * 0.42, floorY - sh * 2.4, sw * 0.84, sh * 2.4);
          }

          // Flickering additive flame halo for sconces
          if (p.type === 'SCONCE') {
            const pulse = 0.88 + Math.sin(time * 12 + p.id) * 0.14;
            const g = ctx.createRadialGradient(
              proj.screenX,
              drawTop + sh * 0.3,
              2,
              proj.screenX,
              drawTop + sh * 0.3,
              sh * 0.9 * pulse,
            );
            g.addColorStop(0, 'rgba(255, 198, 92, 0.52)');
            g.addColorStop(1, 'rgba(255, 140, 42, 0)');
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(proj.screenX, drawTop + sh * 0.3, sh * 0.9 * pulse, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }

          // Draw existing crisp artwork onto clean scratch canvas centered
          bCtx.clearRect(0, 0, 256, 256);
          bCtx.save();
          const padScale = p.type === 'COTTAGE' ? 0.85 : p.type === 'TREE' ? 1.15 : p.type === 'MINE_ENTRANCE' ? 0.95 : p.type === 'ANVIL' ? 1.1 : 2.1;
          bCtx.translate(128, 170);
          bCtx.scale(padScale, padScale);
          bCtx.translate(-(p.x + p.w / 2), -(p.y + p.h));
          drawProp(bCtx, p, time, s.plots);
          bCtx.restore();

          const fogAlpha = Math.min(0.86, Math.max(0, (proj.depth - (inDungeon ? 2.4 : 7.5)) / (maxFogDist * 1.1)));
          const drawScale = sw / (p.type === 'COTTAGE' ? 185 : p.type === 'TREE' ? 115 : p.type === 'MINE_ENTRANCE' ? 150 : 96);
          const outW = 256 * drawScale;
          const outH = 256 * drawScale;
          const outX = proj.screenX - outW / 2;
          const outY = (flatOnFloor ? floorY - sh * 0.12 : floorY) - outH * (170 / 256);

          ctx.globalAlpha = 1 - fogAlpha * 0.32;
          ctx.imageSmoothingEnabled = true;
          ctx.drawImage(this.billboardCanvas, outX, outY, outW, outH);
          ctx.globalAlpha = 1;
        },
      });
    }

    // Ground hazards (rendered as flat warning ellipses on the floor plane)
    for (const h of s.hazards) {
      const proj = project(h.x, h.y);
      if (!proj || proj.depth > maxFogDist * 1.2) continue;
      const pct = h.timer / h.duration;
      const rw = (height / proj.depth) * ((h.radius * 2) / TILE_SIZE);
      const rh = rw * 0.28;
      const fy = horizonY + (height / proj.depth) * 0.48;
      billboards.push({
        depth: proj.depth + 0.05,
        screenX: proj.screenX,
        halfW: rw,
        rawX: h.x,
        rawY: h.y,
        draw: () => {
          ctx.fillStyle = `${h.color}38`;
          ctx.beginPath();
          ctx.ellipse(proj.screenX, fy, rw, rh, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = h.color;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.ellipse(proj.screenX, fy, rw * pct, rh * pct, 0, 0, Math.PI * 2);
          ctx.stroke();
        },
      });
    }

    // Loot Drops
    for (const d of s.drops) {
      const proj = project(d.x, d.y);
      if (!proj || proj.depth > maxFogDist * 1.2) continue;
      const ds = Math.max(8, (height / proj.depth) * 0.34);
      const bob = Math.sin(time * 5 + d.bobOffset) * (ds * 0.14);
      const fy = horizonY + (height / proj.depth) * 0.42 - (d.z / TILE_SIZE) * (height / proj.depth) + bob;
      billboards.push({
        depth: proj.depth,
        screenX: proj.screenX,
        halfW: ds * 0.6,
        rawX: d.x,
        rawY: d.y,
        draw: () => {
          ctx.imageSmoothingEnabled = false;
          if (d.kind === 'GOLD') {
            ctx.drawImage(pixelAtlas.icons.coin, proj.screenX - ds / 2, fy - ds / 2, ds, ds);
          } else if (d.kind === 'XP') {
            ctx.fillStyle = '#5ec9f0';
            ctx.beginPath();
            ctx.arc(proj.screenX, fy, ds * 0.32, 0, Math.PI * 2);
            ctx.fill();
          } else if (d.kind === 'HEART') {
            ctx.drawImage(pixelAtlas.icons.heart, proj.screenX - ds / 2, fy - ds / 2, ds, ds);
          } else if (d.kind === 'BOMB') {
            ctx.drawImage(pixelAtlas.icons.bomb, proj.screenX - ds / 2, fy - ds / 2, ds, ds);
          } else if (d.kind === 'POTION') {
            ctx.drawImage(pixelAtlas.icons.potion, proj.screenX - ds / 2, fy - ds / 2, ds, ds);
          } else {
            const ore = pixelAtlas.icons.ores[d.kind];
            if (ore) ctx.drawImage(ore, proj.screenX - ds / 2, fy - ds / 2, ds, ds);
          }
        },
      });
    }

    // Bombs
    for (const b of s.bombs) {
      const proj = project(b.x, b.y);
      if (!proj || proj.depth > maxFogDist * 1.2) continue;
      const rad = Math.max(6, (height / proj.depth) * 0.22);
      const fy = horizonY + (height / proj.depth) * 0.44 - (b.z / TILE_SIZE) * (height / proj.depth);
      billboards.push({
        depth: proj.depth,
        screenX: proj.screenX,
        halfW: rad,
        rawX: b.x,
        rawY: b.y,
        draw: () => {
          const flash = b.fuse > b.maxFuse * 0.6 && Math.floor(b.fuse * 14) % 2 === 0;
          ctx.fillStyle = flash ? '#ff5733' : '#262326';
          ctx.beginPath();
          ctx.arc(proj.screenX, fy, rad, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffdd57';
          ctx.beginPath();
          ctx.arc(proj.screenX, fy - rad * 1.05, rad * 0.35, 0, Math.PI * 2);
          ctx.fill();
        },
      });
    }

    // Projectiles
    for (const pr of s.projectiles) {
      const proj = project(pr.x, pr.y);
      if (!proj || proj.depth > maxFogDist * 1.3) continue;
      const rad = Math.max(5, (height / proj.depth) * 0.16);
      const fy = horizonY + (height / proj.depth) * 0.08;
      billboards.push({
        depth: proj.depth,
        screenX: proj.screenX,
        halfW: rad * 1.4,
        rawX: pr.x,
        rawY: pr.y,
        draw: () => {
          ctx.fillStyle = pr.color;
          ctx.beginPath();
          ctx.arc(proj.screenX, fy, rad, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fffce0';
          ctx.beginPath();
          ctx.arc(proj.screenX - rad * 0.25, fy - rad * 0.25, rad * 0.4, 0, Math.PI * 2);
          ctx.fill();
        },
      });
    }

    // High-Res Enemies (our grotesque goopy slimes, bats, crabs, archers, shamans & towering bosses!)
    for (const e of s.enemies) {
      const proj = project(e.x, e.y);
      if (!proj || proj.depth > maxFogDist * 1.4) continue;

      const isSlime = e.kind.startsWith('SLIME') || e.kind === 'BOSS_SLIME_KING';
      const worldH = e.isBoss ? 2.15 : e.kind === 'BAT' ? 0.92 : isSlime ? 0.94 : 1.08;
      const drawSize = (height / proj.depth) * worldH;
      const floorY = horizonY + (height / proj.depth) * (e.kind === 'BAT' ? 0.12 : 0.48);

      billboards.push({
        depth: proj.depth,
        screenX: proj.screenX,
        halfW: drawSize * 0.65,
        rawX: e.x,
        rawY: e.y,
        draw: () => {
          const bCtx = this.billboardCtx;
          if (!bCtx) return;

          // Render the exact painted high-res enemy onto our crisp 256×256 scratch canvas
          bCtx.clearRect(0, 0, 256, 256);
          bCtx.save();
          const eScale = e.isBoss ? 1.05 : isSlime ? 2.0 : 2.15;
          bCtx.translate(128, 175);
          bCtx.scale(eScale, eScale);
          bCtx.translate(-e.x, -e.y);
          // Hide world-space mini health bar during scratch render (we draw clean scaled one in FP view)
          const savedHp = e.hp;
          const savedIsBoss = e.isBoss;
          if (!savedIsBoss) e.hp = e.maxHp;
          drawEnemy(bCtx, e, time);
          e.hp = savedHp;
          bCtx.restore();

          const outSize = drawSize * (e.isBoss ? 1.45 : 1.78);
          const outX = proj.screenX - outSize / 2;
          const outY = floorY - outSize * (192 / 256);

          const fogAlpha = Math.min(0.75, Math.max(0, (proj.depth - 3.2) / maxFogDist));
          ctx.imageSmoothingEnabled = true;
          ctx.globalAlpha = 1 - fogAlpha * 0.25;
          ctx.drawImage(this.billboardCanvas, outX, outY, outSize, outSize);
          ctx.globalAlpha = 1;

          // Crisp depth-scaled enemy health bar above wounded non-boss enemies
          if (!e.isBoss && e.hp < e.maxHp) {
            const bw = Math.max(28, Math.min(92, drawSize * 0.62));
            const bh = Math.max(4, Math.min(7, drawSize * 0.06));
            const bx = proj.screenX - bw / 2;
            const by = floorY - drawSize * 0.96 - 10;
            ctx.fillStyle = 'rgba(18, 10, 6, 0.88)';
            ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
            ctx.fillStyle = '#e04c3e';
            ctx.fillRect(bx, by, bw * Math.max(0, e.hp / e.maxHp), bh);
          }
        },
      });
    }

    // Sort far-to-near and draw with wall z-buffer clipping!
    billboards.sort((a, b) => b.depth - a.depth);
    for (const bb of billboards) {
      const leftPx = Math.max(0, Math.floor(bb.screenX - bb.halfW));
      const rightPx = Math.min(width, Math.ceil(bb.screenX + bb.halfW));
      if (rightPx <= leftPx) continue;

      const startRay = Math.max(0, Math.floor(leftPx / stripW));
      const endRay = Math.min(numRays - 1, Math.ceil(rightPx / stripW));

      // Group contiguous unoccluded ray spans so smooth artwork stays razor-sharp without vertical seams
      let spanStart = -1;
      for (let r = startRay; r <= endRay; r++) {
        const visible = bb.depth < this.zBuffer[r];
        if (visible && spanStart === -1) {
          spanStart = r;
        } else if (!visible && spanStart !== -1) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(spanStart * stripW, 0, (r - spanStart) * stripW + 1, height);
          ctx.clip();
          bb.draw(spanStart * stripW, r * stripW);
          ctx.restore();
          spanStart = -1;
        }
      }
      if (spanStart !== -1) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(spanStart * stripW, 0, (endRay - spanStart + 1) * stripW + 2, height);
        ctx.clip();
        bb.draw(spanStart * stripW, (endRay + 1) * stripW);
        ctx.restore();
      }
    }

    // 5. Floating 3D-Projected Damage Numbers
    ctx.save();
    ctx.textAlign = 'center';
    for (const t of s.texts) {
      const proj = project(t.x, t.y);
      if (!proj || proj.depth > 10) continue;
      const alpha = 1 - t.life / t.maxLife;
      const floatOff = (t.life / t.maxLife) * 65;
      const sy = horizonY - (height / proj.depth) * 0.25 - floatOff;
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.font = `800 ${Math.round(Math.min(34, Math.max(14, (22 / Math.max(1, proj.depth * 0.45)) * t.scale)))}px "Plus Jakarta Sans", sans-serif`;
      ctx.strokeStyle = 'rgba(20, 12, 8, 0.9)';
      ctx.lineWidth = 4;
      ctx.strokeText(t.text, proj.screenX, sy);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, proj.screenX, sy);
    }
    ctx.restore();

    // 6. First-Person Tapered Glowing Slash Arc across screen during melee swing
    for (const sl of s.slashes) {
      const pct = sl.timer / sl.duration;
      const alpha = Math.max(0, 1 - pct * pct);
      ctx.save();
      ctx.globalAlpha = alpha * 0.9;
      ctx.translate(width * 0.5 + bobSway, height * 0.56);
      const sweepAngle = sl.spin
        ? -Math.PI + pct * Math.PI * 2.4
        : sl.comboStep === 1
        ? -0.9 + pct * 2.2
        : 0.9 - pct * 2.2;
      ctx.rotate(sl.spin ? sweepAngle : sl.comboStep === 2 ? -Math.PI * 0.5 : 0);
      ctx.strokeStyle = sl.color;
      ctx.lineWidth = (1 - pct * 0.6) * (sl.comboStep === 2 ? 32 : 22);
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (sl.spin) {
        ctx.arc(0, 0, Math.min(width, height) * 0.36, -0.9, 1.3);
      } else {
        const startA = -1.1 + pct * 0.45;
        const endA = 0.65 + pct * 0.7;
        ctx.ellipse(0, 0, width * 0.3, height * 0.24, sl.comboStep === 1 ? -0.35 : 0.35, startA, endA);
      }
      ctx.stroke();

      ctx.strokeStyle = sl.coreColor;
      ctx.lineWidth = (1 - pct * 0.6) * 8;
      ctx.stroke();
      ctx.restore();
    }

    // 7. Ambient dungeon embers / frost crystals / village fireflies
    for (let i = 0; i < 24; i++) {
      const px = ((i * 0.173 + time * 0.02 * (i % 2 === 0 ? 1 : -1) - s.viewAngle * 0.25) % 1 + 1) % 1;
      const py = ((i * 0.291 - time * (inDungeon ? 0.04 : 0.015) + Math.sin(time + i) * 0.02) % 1 + 1) % 1;
      const glow = 0.2 + Math.sin(time * 3 + i * 2) * 0.16;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = biome.particleColor;
      ctx.globalAlpha = Math.max(0.06, glow);
      ctx.beginPath();
      ctx.arc(px * width, py * height, 2.2 + (i % 3), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 8. Vignette & Damage Hurt Flash
    const vig = ctx.createRadialGradient(
      width / 2,
      height / 2,
      Math.min(width, height) * 0.32,
      width / 2,
      height / 2,
      Math.max(width, height) * 0.78,
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, inDungeon ? 'rgba(8, 5, 4, 0.48)' : 'rgba(20, 14, 8, 0.26)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);

    if (s.playerFlashTimer > 0 || s.hpPct < 0.25) {
      const intensity =
        s.playerFlashTimer > 0
          ? 0.38
          : (0.25 - s.hpPct) * 1.1 * (0.55 + Math.sin(time * 6) * 0.35);
      const redVig = ctx.createRadialGradient(width / 2, height / 2, width * 0.15, width / 2, height / 2, width * 0.65);
      redVig.addColorStop(0, 'rgba(220, 28, 28, 0)');
      redVig.addColorStop(1, `rgba(220, 28, 28, ${intensity})`);
      ctx.fillStyle = redVig;
      ctx.fillRect(0, 0, width, height);
    }

    // 9. First-Person Equipped Weapon Viewmodel in Foreground
    this.drawFirstPersonWeapon(ctx, s, bobSway, bobAmount);

    // 10. Crisp Center Reticle & Hitmarker
    const rx = width / 2;
    const ry = height / 2;
    ctx.save();
    ctx.translate(rx, ry);
    if (s.hitMarkerTimer > 0) {
      ctx.strokeStyle = '#ffdf6b';
      ctx.lineWidth = 2.5;
      const d = 11 + (1 - s.hitMarkerTimer / 0.14) * 5;
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(sx * 5, sy * 5);
          ctx.lineTo(sx * d, sy * d);
          ctx.stroke();
        }
      }
    }
    ctx.fillStyle = s.interactPrompt ? '#ffe066' : 'rgba(255, 244, 214, 0.85)';
    ctx.strokeStyle = 'rgba(26, 16, 10, 0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.lineTo(5, 0);
    ctx.lineTo(0, 5);
    ctx.lineTo(-5, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 11. Golden Compass Chevron pointing to unlocked Dungeon Ladder
    if (inDungeon && s.ladderOpen) {
      const targetAngle = Math.atan2(s.ladderY - s.py, s.ladderX - s.px);
      let diff = targetAngle - s.viewAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const norm = Math.max(-1, Math.min(1, diff / (Math.PI * 0.45)));
      const cx = width * 0.5 + norm * (width * 0.28);
      const cy = 62;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.fillStyle = '#f2c96b';
      ctx.strokeStyle = '#3b2412';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, 12);
      ctx.lineTo(-10, -4);
      ctx.lineTo(10, -4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.font = '700 10px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff3cf';
      ctx.fillText('LADDER', 0, -9);
      ctx.restore();
    }
  }

  private drawVillageSky(
    ctx: CanvasRenderingContext2D,
    width: number,
    skyH: number,
    viewAngle: number,
    time: number,
  ): void {
    const grad = ctx.createLinearGradient(0, 0, 0, Math.max(1, skyH));
    grad.addColorStop(0, '#365f91');
    grad.addColorStop(0.5, '#7eb0cf');
    grad.addColorStop(0.84, '#e6c592');
    grad.addColorStop(1, '#f7d89c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, skyH);

    // Warm golden sun glowing in the eastern-south sky
    const sunAngle = -0.35;
    let diff = sunAngle - viewAngle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    if (Math.abs(diff) < 1.2) {
      const sunX = width * 0.5 + (diff / 1.1) * width * 0.65;
      const sunY = skyH * 0.36;
      const sGrad = ctx.createRadialGradient(sunX, sunY, 12, sunX, sunY, 160);
      sGrad.addColorStop(0, '#fff9de');
      sGrad.addColorStop(0.28, 'rgba(255, 224, 138, 0.72)');
      sGrad.addColorStop(1, 'rgba(255, 200, 110, 0)');
      ctx.fillStyle = sGrad;
      ctx.beginPath();
      ctx.arc(sunX, sunY, 160, 0, Math.PI * 2);
      ctx.fill();
    }

    // Soft drifting parallax clouds
    const angleShift = -viewAngle * (width * 0.45);
    ctx.fillStyle = 'rgba(255, 246, 232, 0.46)';
    for (let i = 0; i < 6; i++) {
      const cx = (((i * 290 + time * 8 + angleShift * 0.55) % (width + 320)) + (width + 320)) % (width + 320) - 160;
      const cy = skyH * (0.2 + (i % 3) * 0.14);
      ctx.beginPath();
      ctx.ellipse(cx, cy, 85 + (i % 2) * 32, 22, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 38, cy - 8, 52, 18, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Distant misty rolling hills & pine silhouettes scrolling with viewAngle
    ctx.fillStyle = '#5c7f6f';
    ctx.beginPath();
    ctx.moveTo(0, skyH);
    for (let x = 0; x <= width + 40; x += 36) {
      const worldA = (x - angleShift * 0.75) * 0.0045;
      const h = Math.sin(worldA) * 28 + Math.cos(worldA * 2.1) * 16 + 44;
      ctx.lineTo(x, skyH - h);
    }
    ctx.lineTo(width, skyH);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#385c3a';
    ctx.beginPath();
    ctx.moveTo(0, skyH);
    for (let x = 0; x <= width + 32; x += 26) {
      const worldA = (x - angleShift * 0.92) * 0.007;
      const h = Math.sin(worldA + 1.2) * 16 + Math.cos(worldA * 3.8) * 9 + 24;
      ctx.lineTo(x, skyH - h);
    }
    ctx.lineTo(width, skyH);
    ctx.closePath();
    ctx.fill();
  }

  private drawFirstPersonWeapon(
    ctx: CanvasRenderingContext2D,
    s: FirstPersonState,
    bobX: number,
    bobY: number,
  ): void {
    const { width, height, selectedSlot, swordTier, attackAnimTimer, comboStep } = s;
    const swinging = attackAnimTimer > 0;
    const swingP = swinging ? 1 - Math.min(1, attackAnimTimer / 0.24) : 0;
    const swingEase = Math.sin(swingP * Math.PI);

    const baseX = width * 0.72 + bobX * 1.4;
    const baseY = height * 0.96 + bobY * 0.8 + (s.moving ? Math.abs(Math.sin(s.walkPhase * 11.5)) * 10 : 0);

    ctx.save();
    ctx.translate(baseX, baseY);

    if (selectedSlot === 0) {
      // Equipped tiered sword!
      const tier = SWORD_TIERS[Math.min(swordTier, SWORD_TIERS.length - 1)];
      const bladeColor = tier.bladeColor ?? '#d0d9e0';

      let rot = -0.34;
      let tx = 0;
      let ty = 0;
      if (swinging) {
        if (comboStep === 1) {
          // Right-to-left wide slash
          rot = -0.35 - swingEase * 1.75;
          tx = -swingEase * 240;
          ty = -swingEase * 95;
        } else if (comboStep === 2) {
          // Left-to-right backhand
          rot = -1.6 + swingEase * 2.15;
          tx = -160 + swingEase * 220;
          ty = -swingEase * 80;
        } else {
          // Heavy overhead cleave finisher
          rot = -0.15 - swingEase * 1.15;
          tx = -swingEase * 130;
          ty = -140 + swingEase * 190;
        }
      }

      ctx.translate(tx, ty);
      ctx.rotate(rot);

      // Luminous blade aura on high-tier enchanted swords
      if (swordTier >= 3) {
        ctx.shadowColor = bladeColor;
        ctx.shadowBlur = 22;
      }

      // Blade body
      const bGrad = ctx.createLinearGradient(-18, -280, 18, -50);
      bGrad.addColorStop(0, '#ffffff');
      bGrad.addColorStop(0.32, bladeColor);
      bGrad.addColorStop(1, '#3b424a');
      ctx.fillStyle = bGrad;
      ctx.strokeStyle = '#1b1410';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(-18, -68);
      ctx.lineTo(-14, -250);
      ctx.lineTo(0, -296);
      ctx.lineTo(14, -250);
      ctx.lineTo(18, -68);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Central fuller sheen
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.fillRect(-3, -258, 6, 178);

      // Ornate crossguard & pommel
      ctx.fillStyle = swordTier >= 4 ? '#f2c14e' : '#8c6943';
      ctx.beginPath();
      ctx.roundRect(-48, -74, 96, 18, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#472c1a';
      ctx.fillRect(-10, -56, 20, 52);
      ctx.strokeRect(-10, -56, 20, 52);

      // Leather gauntlet hand gripping sword
      ctx.fillStyle = '#6e4526';
      ctx.beginPath();
      ctx.roundRect(-24, -46, 48, 38, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#8c5a34';
      ctx.fillRect(-18, -36, 36, 10);
    } else if (selectedSlot === 1) {
      // Recurve Bow viewmodel
      ctx.translate(-width * 0.16, -24 + (swinging ? swingEase * 18 : 0));
      ctx.rotate(-0.18);
      ctx.strokeStyle = '#6e4220';
      ctx.lineWidth = 14;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(-80, -135, 130, -0.82, 0.82);
      ctx.stroke();
      ctx.strokeStyle = '#b87a42';
      ctx.lineWidth = 5;
      ctx.stroke();

      // Bowstring
      const pull = swinging ? -38 * swingEase : -10;
      ctx.strokeStyle = '#f0e5cc';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(8, -230);
      ctx.lineTo(pull, -135);
      ctx.lineTo(8, -40);
      ctx.stroke();

      // Loaded arrow
      ctx.strokeStyle = '#5c3c22';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(pull, -135);
      ctx.lineTo(pull + 110, -135);
      ctx.stroke();
      ctx.fillStyle = '#d4e2ed';
      ctx.beginPath();
      ctx.moveTo(pull + 118, -135);
      ctx.lineTo(pull + 96, -144);
      ctx.lineTo(pull + 96, -126);
      ctx.closePath();
      ctx.fill();
    } else if (selectedSlot === 2) {
      // Cast-iron Bomb with sizzling spark fuse
      ctx.translate(-20, -40 - swingEase * 90);
      ctx.fillStyle = '#242126';
      ctx.strokeStyle = '#0d0b0d';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, -100, 48, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.beginPath();
      ctx.arc(-16, -118, 12, 0, Math.PI * 2);
      ctx.fill();
      // Fuse spark
      ctx.strokeStyle = '#c4a472';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(0, -148);
      ctx.quadraticCurveTo(18, -172, 28, -158);
      ctx.stroke();
      const sparkR = 11 + Math.sin(s.time * 24) * 5;
      ctx.fillStyle = '#ffdf5e';
      ctx.beginPath();
      ctx.arc(28, -158, sparkR, 0, Math.PI * 2);
      ctx.fill();
    } else if (selectedSlot === 4) {
      // Heavy forged Pickaxe viewmodel
      ctx.rotate(-0.28 - swingEase * 1.45);
      ctx.translate(-swingEase * 110, -swingEase * 40);
      ctx.fillStyle = '#734a26';
      ctx.strokeStyle = '#24140a';
      ctx.lineWidth = 3;
      ctx.fillRect(-10, -240, 20, 230);
      ctx.strokeRect(-10, -240, 20, 230);

      // Curved steel pick head
      ctx.fillStyle = '#b8c8d4';
      ctx.beginPath();
      ctx.moveTo(-12, -238);
      ctx.quadraticCurveTo(-85, -246, -110, -178);
      ctx.quadraticCurveTo(-60, -210, 0, -210);
      ctx.quadraticCurveTo(60, -210, 110, -178);
      ctx.quadraticCurveTo(85, -246, 12, -238);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#6e4526';
      ctx.beginPath();
      ctx.roundRect(-24, -46, 48, 38, 12);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }
}
