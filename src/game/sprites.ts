import { BiomePalette } from './constants';
import { drawHighResEnemy } from './monsterArt';
import { pixelAtlas } from './pixelAtlas';
import { drawHighResPlayer } from './playerArt';
import { CropPlot, Enemy, PropType, TileType, WorldProp } from './types';

function hash2d(x: number, y: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function drawSprite(
  ctx: CanvasRenderingContext2D,
  img: HTMLCanvasElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
): void {
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, Math.round(dx), Math.round(dy), Math.round(dw), Math.round(dh));
}

export function drawTile(
  ctx: CanvasRenderingContext2D,
  tile: TileType,
  tx: number,
  ty: number,
  x: number,
  y: number,
  size: number,
  biome: BiomePalette,
  time: number,
): void {
  pixelAtlas.init();
  const h = hash2d(tx, ty);

  switch (tile) {
    case 'VOID': {
      drawSprite(ctx, pixelAtlas.dungeonVoid[biome.id], x, y, size, size);
      return;
    }
    case 'FLOOR':
    case 'FLOOR_ALT': {
      const variants = pixelAtlas.dungeonFloors[biome.id];
      const idx = (tx * 7 + ty * 13) % variants.length;
      drawSprite(ctx, variants[idx], x, y, size, size);
      if (biome.id === 'EMBER_CORE' && h > 0.9) {
        const pulse = 0.45 + Math.sin(time * 3 + tx * 2 + ty) * 0.25;
        ctx.fillStyle = `rgba(255, 118, 46, ${pulse})`;
        ctx.fillRect(x + 9, y + 21, 15, 3);
        ctx.fillRect(x + 21, y + 24, 9, 3);
      }
      return;
    }
    case 'WALL_TOP': {
      drawSprite(ctx, pixelAtlas.dungeonVoid[biome.id], x, y, size, size);
      return;
    }
    case 'WALL': {
      const walls = pixelAtlas.dungeonWalls[biome.id];
      drawSprite(ctx, walls[(tx + ty) % walls.length], x, y, size, size);
      return;
    }
    case 'GRASS':
    case 'GRASS_ALT': {
      const idx = Math.floor(h * 10) < 7 ? (tx + ty) % 2 : 2 + ((tx + ty * 3) % 2);
      drawSprite(ctx, pixelAtlas.grass[idx], x, y, size, size);
      return;
    }
    case 'DIRT_PATH': {
      drawSprite(ctx, pixelAtlas.dirt[(tx + ty) % 2], x, y, size, size);
      return;
    }
    case 'GARDEN_SOIL': {
      drawSprite(ctx, pixelAtlas.soil, x, y, size, size);
      return;
    }
    case 'WATER': {
      const frame = Math.floor(time * 2.2 + tx * 0.4 + ty * 0.2) % pixelAtlas.water.length;
      drawSprite(ctx, pixelAtlas.water[Math.abs(frame)], x, y, size, size);
      return;
    }
    case 'BRIDGE': {
      drawSprite(ctx, pixelAtlas.bridge, x, y, size, size);
      return;
    }
    case 'FLOOR_WOOD': {
      drawSprite(ctx, pixelAtlas.woodFloor, x, y, size, size);
      return;
    }
  }
}

export function drawPlayer(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  dir: number, // 0 down, 1 left, 2 right, 3 up
  walkPhase: number,
  moving: boolean,
  attackTimer: number,
  invulnTimer: number,
  _swordColor: string,
  armorTier: number,
  flash: boolean,
  alpha = 1,
  swordTier = 0,
): void {
  drawHighResPlayer(
    ctx,
    x,
    y,
    dir,
    walkPhase,
    moving,
    attackTimer,
    invulnTimer,
    armorTier,
    flash,
    alpha,
    swordTier,
  );
  ctx.imageSmoothingEnabled = false;
}

export function drawEnemy(
  ctx: CanvasRenderingContext2D,
  e: Enemy,
  time: number,
): void {
  drawHighResEnemy(ctx, e, time);
  ctx.imageSmoothingEnabled = false;
}

export function drawProp(
  ctx: CanvasRenderingContext2D,
  p: WorldProp,
  time: number,
  plots?: CropPlot[],
): void {
  pixelAtlas.init();
  const shake = p.shakeTimer > 0 ? Math.sin(time * 65) * 3 : 0;
  const flash = p.flashTimer > 0;
  const x = p.x + shake;
  const y = p.y;
  const w = p.w;
  const h = p.h;

  // Standard pixel-atlas backed props
  const simple = pixelAtlas.props[p.type];
  if (simple) {
    const img = flash ? simple.flash : simple.normal;
    if (p.type === 'TREE') {
      // Soft angled golden-hour cast shadow
      ctx.fillStyle = 'rgba(22, 18, 10, 0.24)';
      ctx.beginPath();
      ctx.ellipse(x + w / 2 + 16, y + h - 2, 34, 13, 0.14, 0, Math.PI * 2);
      ctx.fill();
      const sway = Math.sin(time * 1.35 + p.id) * 2.1;
      drawSprite(ctx, img, x - 28 + sway, y - 64, 104, 110);
      return;
    }
    if (p.type === 'BUSH') {
      ctx.fillStyle = 'rgba(20, 14, 8, 0.24)';
      ctx.beginPath();
      ctx.ellipse(x + w / 2 + 6, y + h - 5, 20, 8, 0.1, 0, Math.PI * 2);
      ctx.fill();
      drawSprite(ctx, img, x + 2, y + 6, 44, 34);
      return;
    }
    if (p.type === 'LADDER_DOWN') {
      const pulse = 0.42 + Math.sin(time * 5) * 0.18;
      // Recessed stone pit lip showing downward cavern depth
      ctx.fillStyle = '#1b1410';
      ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
      ctx.fillStyle = '#5c4d42';
      ctx.fillRect(x - 2, y - 2, w + 4, 5);
      ctx.fillStyle = '#2e241d';
      ctx.fillRect(x - 2, y + h - 2, w + 4, 4);
      ctx.fillStyle = `rgba(242, 201, 107, ${pulse})`;
      ctx.beginPath();
      ctx.arc(x + w / 2, y + h / 2, 34, 0, Math.PI * 2);
      ctx.fill();
      drawSprite(ctx, img, x + 2, y + 3, w - 4, h - 5);
      return;
    }
    if (p.type === 'CHEST' || p.type === 'CHEST_OPEN') {
      if (p.type === 'CHEST') {
        const glow = 0.3 + Math.sin(time * 4) * 0.14;
        ctx.fillStyle = `rgba(255, 224, 102, ${glow})`;
        ctx.beginPath();
        ctx.arc(x + w / 2, y + h / 2, 30, 0, Math.PI * 2);
        ctx.fill();
      }
      // Angled 2.5D drop shadow
      ctx.fillStyle = 'rgba(12, 8, 5, 0.42)';
      ctx.beginPath();
      ctx.ellipse(x + w / 2 + 5, y + h - 3, 21, 8, 0.12, 0, Math.PI * 2);
      ctx.fill();
      // Shaded lower wooden skirt rim for extruded depth
      ctx.fillStyle = 'rgba(28, 16, 8, 0.45)';
      ctx.fillRect(x + 3, y + h - 8, w - 6, 5);
      drawSprite(ctx, img, x + 2, y + 1, w - 4, h - 5);
      if (p.type === 'CHEST') {
        ctx.fillStyle = 'rgba(255, 244, 200, 0.28)';
        ctx.fillRect(x + 6, y + 4, w - 12, 2);
      }
      return;
    }
    if (p.type === 'ANVIL') {
      // Cast shadow under outdoor blacksmith awning
      ctx.fillStyle = 'rgba(18, 12, 6, 0.38)';
      ctx.beginPath();
      ctx.ellipse(x + 44, y + 40, 58, 19, 0.08, 0, Math.PI * 2);
      ctx.fill();

      // Rear timber awning posts
      ctx.fillStyle = '#4f2f17';
      ctx.fillRect(x - 16, y - 34, 8, 72);
      ctx.fillRect(x + 86, y - 34, 8, 72);

      // Stone chimney furnace
      ctx.fillStyle = '#524943';
      ctx.fillRect(x - 12, y - 28, 38, 60);
      ctx.fillStyle = '#6e625a';
      ctx.fillRect(x - 9, y - 24, 32, 52);
      ctx.fillStyle = '#38302b';
      ctx.fillRect(x - 4, y - 48, 22, 22);
      // Mortar brick lines
      ctx.fillStyle = '#38302b';
      ctx.fillRect(x - 10, y - 10, 34, 2);
      ctx.fillRect(x - 10, y + 4, 34, 2);
      ctx.fillRect(x - 10, y + 18, 34, 2);
      // Arched blazing coal hearth
      ctx.fillStyle = '#1f100b';
      ctx.beginPath();
      ctx.arc(x + 7, y + 18, 13, Math.PI, 0);
      ctx.lineTo(x + 20, y + 26);
      ctx.lineTo(x - 6, y + 26);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ff6a1f';
      ctx.beginPath();
      ctx.arc(x + 7, y + 20, 10, Math.PI, 0);
      ctx.lineTo(x + 17, y + 26);
      ctx.lineTo(x - 3, y + 26);
      ctx.closePath();
      ctx.fill();
      const flicker = Math.sin(time * 14) * 2;
      ctx.fillStyle = '#ffe066';
      ctx.fillRect(x + 1, y + 16 + flicker * 0.3, 12, 8);

      // Weapon rack displaying blades on right
      ctx.fillStyle = '#5e391d';
      ctx.fillRect(x + 48, y - 4, 34, 6);
      ctx.fillStyle = '#d4e2ed';
      ctx.fillRect(x + 54, y - 14, 3, 24);
      ctx.fillRect(x + 64, y - 16, 3, 26);
      ctx.fillStyle = '#e08b4f';
      ctx.fillRect(x + 74, y - 12, 3, 22);

      // Oak stump & pixel anvil
      ctx.fillStyle = '#6e4526';
      ctx.fillRect(x + 40, y + 28, 22, 14);
      ctx.fillStyle = '#996438';
      ctx.fillRect(x + 42, y + 28, 18, 4);
      drawSprite(ctx, img, x + 28, y + 10, 48, 24);

      // Thatched timber awning roof overhanging forge
      ctx.fillStyle = 'rgba(18, 10, 5, 0.3)';
      ctx.fillRect(x - 22, y - 18, 122, 6);
      ctx.fillStyle = '#472a14';
      ctx.fillRect(x - 24, y - 24, 126, 6);
      ctx.fillStyle = '#b5843c';
      ctx.beginPath();
      ctx.moveTo(x - 26, y - 22);
      ctx.lineTo(x + 39, y - 56);
      ctx.lineTo(x + 104, y - 22);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#d4a454';
      ctx.beginPath();
      ctx.moveTo(x - 14, y - 26);
      ctx.lineTo(x + 39, y - 52);
      ctx.lineTo(x + 92, y - 26);
      ctx.closePath();
      ctx.fill();
      // Thatch ridge lines
      ctx.fillStyle = '#8a5f26';
      for (let tx = x - 14; tx < x + 90; tx += 12) {
        ctx.fillRect(tx, y - 26, 3, 6);
      }
      // Hanging lantern on right beam
      ctx.fillStyle = '#ffe082';
      ctx.fillRect(x + 87, y - 16, 6, 8);
      return;
    }
    if (p.type === 'WELL') {
      ctx.fillStyle = 'rgba(20, 14, 8, 0.32)';
      ctx.beginPath();
      ctx.ellipse(x + w / 2 + 9, y + h - 3, 32, 12, 0.12, 0, Math.PI * 2);
      ctx.fill();
      drawSprite(ctx, img, x - 6, y - 12, w + 12, h + 12);
      return;
    }
    if (p.type === 'TRAINING_DUMMY') {
      ctx.fillStyle = 'rgba(20, 14, 8, 0.34)';
      ctx.beginPath();
      ctx.ellipse(x + w / 2 + 5, y + h - 3, 16, 6, 0.1, 0, Math.PI * 2);
      ctx.fill();
      drawSprite(ctx, img, x + 2, y - 8, w - 4, h + 6);
      return;
    }
    // Crates, barrels, ores, boulders, ladders, fences, signs with 2.5D extrusion & angled shadows
    const isSolidTall =
      p.type === 'CRATE' ||
      p.type === 'BARREL' ||
      p.type === 'BOULDER' ||
      p.type === 'ORE_COPPER' ||
      p.type === 'ORE_IRON' ||
      p.type === 'ORE_FROST' ||
      p.type === 'ORE_EMBER';

    if (p.type !== 'LADDER_UP') {
      ctx.fillStyle = 'rgba(14, 10, 6, 0.42)';
      ctx.beginPath();
      ctx.ellipse(x + w / 2 + 5, y + h - 4, isSolidTall ? 20 : 16, isSolidTall ? 8 : 6, 0.12, 0, Math.PI * 2);
      ctx.fill();
    }
    if (isSolidTall) {
      // Subtle grounded 2.5D lower base skirt + lifted top rim highlight
      ctx.fillStyle = 'rgba(18, 12, 8, 0.48)';
      ctx.beginPath();
      ctx.ellipse(x + w / 2, y + h - 6, w * 0.4, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      drawSprite(ctx, img, x + 1, y - 3, w - 2, h);
      ctx.fillStyle = 'rgba(255, 248, 224, 0.22)';
      ctx.fillRect(x + 8, y, w - 16, 2);
    } else {
      drawSprite(ctx, img, x + 2, y + 2, w - 4, h - 4);
    }
    return;
  }

  switch (p.type as PropType) {
    case 'SCONCE': {
      const flicker = Math.sin(time * 12 + p.id) * 1.6;
      ctx.fillStyle = 'rgba(12, 8, 5, 0.36)';
      ctx.beginPath();
      ctx.ellipse(x + w / 2 + 4, y + h / 2 + 16, 10, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#241914';
      ctx.fillRect(x + w / 2 - 5, y + h / 2 - 6, 10, 22);
      ctx.fillStyle = '#63534b';
      ctx.fillRect(x + w / 2 - 3, y + h / 2 - 4, 6, 16);
      ctx.fillStyle = '#332924';
      ctx.fillRect(x + w / 2 - 7, y + h / 2 - 6, 14, 4);
      ctx.fillStyle = '#ff7d26';
      ctx.beginPath();
      ctx.arc(x + w / 2, y + h / 2 - 10 + flicker * 0.4, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff08a';
      ctx.beginPath();
      ctx.arc(x + w / 2, y + h / 2 - 9, 4.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'FLOWERS': {
      const colors = ['#ffe066', '#f27979', '#fff7e0'];
      for (let i = 0; i < 3; i++) {
        const fx = x + 8 + i * 11;
        const fy = y + 14 + (i % 2) * 8;
        ctx.fillStyle = 'rgba(18, 28, 12, 0.25)';
        ctx.fillRect(fx + 1, fy + 9, 5, 2);
        ctx.fillStyle = '#2d5c28';
        ctx.fillRect(fx + 2, fy + 5, 2, 5);
        ctx.fillStyle = colors[i];
        ctx.fillRect(fx, fy, 6, 6);
        ctx.fillStyle = '#e08d34';
        ctx.fillRect(fx + 2, fy + 2, 2, 2);
      }
      break;
    }
    case 'GARDEN_PLOT': {
      const plot = plots && p.plotIndex !== undefined ? plots[p.plotIndex] : null;
      // Raised planter drop shadow onto camp grass
      ctx.fillStyle = 'rgba(14, 18, 8, 0.34)';
      ctx.fillRect(x + 4, y + h - 1, w - 2, 5);
      // Raised wooden bed walls
      ctx.fillStyle = '#2e1a0e';
      ctx.fillRect(x + 2, y + 4, w - 4, h - 3);
      ctx.fillStyle = '#3b2414';
      ctx.fillRect(x + 2, y, w - 4, h - 4);
      ctx.fillStyle = '#85532c';
      ctx.fillRect(x + 3, y, w - 6, 2);
      ctx.fillStyle = '#6b4426';
      ctx.fillRect(x + 5, y + 3, w - 10, h - 10);
      ctx.fillStyle = '#4f311a';
      ctx.fillRect(x + 7, y + 10, w - 14, 3);
      ctx.fillRect(x + 7, y + 20, w - 14, 3);
      ctx.fillRect(x + 7, y + 30, w - 14, 3);

      if (plot && plot.cropId) {
        if (plot.ready) {
          const glow = 0.3 + Math.sin(time * 4 + p.id) * 0.14;
          ctx.fillStyle = `rgba(255, 232, 130, ${glow})`;
          ctx.beginPath();
          ctx.arc(x + w / 2, y + h / 2 - 2, 26, 0, Math.PI * 2);
          ctx.fill();
          drawSprite(ctx, pixelAtlas.crops[plot.cropId], x + 6, y + 2, w - 12, h - 10);
        } else {
          drawSprite(ctx, pixelAtlas.cropSprout, x + 10, y + 12, w - 20, h - 22);
        }
      }
      break;
    }
    case 'COTTAGE': {
      // Long warm golden-hour cast shadow
      ctx.fillStyle = 'rgba(20, 14, 8, 0.3)';
      ctx.beginPath();
      ctx.moveTo(x + 12, y + h - 8);
      ctx.lineTo(x + w + 28, y + h + 8);
      ctx.lineTo(x + w + 22, y + h - 42);
      ctx.lineTo(x + w - 10, y + h - 48);
      ctx.closePath();
      ctx.fill();

      // Cobblestone stepping stones leading from doorway
      ctx.fillStyle = '#aba092';
      ctx.fillRect(x + w / 2 - 14, y + h - 2, 12, 8);
      ctx.fillRect(x + w / 2 + 4, y + h + 2, 12, 8);
      ctx.fillRect(x + w / 2 - 8, y + h + 10, 14, 7);

      // Stone foundation with mortar
      ctx.fillStyle = '#6e645b';
      ctx.fillRect(x + 12, y + h - 18, w - 24, 18);
      ctx.fillStyle = '#4a423b';
      ctx.fillRect(x + 12, y + h - 4, w - 24, 4);
      ctx.fillStyle = '#8a7f74';
      for (let sx = x + 16; sx < x + w - 22; sx += 18) {
        ctx.fillRect(sx, y + h - 15, 13, 6);
        ctx.fillRect(sx + 6, y + h - 8, 12, 4);
      }

      // Warm plank plaster walls + cross-braced Tudor timber frame
      ctx.fillStyle = '#e3c091';
      ctx.fillRect(x + 12, y + 66, w - 24, h - 84);
      ctx.fillStyle = '#d1a975';
      for (let ly = y + 74; ly < y + h - 20; ly += 9) {
        ctx.fillRect(x + 12, ly, w - 24, 2);
      }
      ctx.fillStyle = '#573318';
      ctx.fillRect(x + 10, y + 64, 12, h - 64);
      ctx.fillRect(x + w - 22, y + 64, 12, h - 64);
      ctx.fillRect(x + w / 2 - 28, y + 66, 8, h - 84);
      ctx.fillRect(x + w / 2 + 20, y + 66, 8, h - 84);

      // Porch wooden deck & rain barrel + firewood stack
      ctx.fillStyle = '#754925';
      ctx.fillRect(x + w / 2 - 24, y + h - 8, 48, 10);
      ctx.fillStyle = '#9c6638';
      ctx.fillRect(x + w / 2 - 22, y + h - 8, 44, 4);
      // Stacked firewood pile under right eaves
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3 - r; c++) {
          ctx.fillStyle = '#6b4020';
          ctx.fillRect(x + w - 12 + c * 6 + r * 3, y + h - 10 - r * 5, 6, 6);
          ctx.fillStyle = '#c4925a';
          ctx.fillRect(x + w - 11 + c * 6 + r * 3, y + h - 9 - r * 5, 4, 4);
        }
      }
      // Flower barrel left of door
      ctx.fillStyle = '#6e4320';
      ctx.fillRect(x + w / 2 - 38, y + h - 18, 14, 16);
      ctx.fillStyle = '#474240';
      ctx.fillRect(x + w / 2 - 38, y + h - 13, 14, 2);
      ctx.fillStyle = '#53993b';
      ctx.fillRect(x + w / 2 - 39, y + h - 22, 16, 6);
      ctx.fillStyle = '#f27999';
      ctx.fillRect(x + w / 2 - 36, y + h - 24, 4, 4);
      ctx.fillRect(x + w / 2 - 29, y + h - 23, 4, 4);

      // Arched plank door with diamond pane & brass knob
      ctx.fillStyle = '#40230f';
      ctx.fillRect(x + w / 2 - 18, y + h - 54, 36, 46);
      ctx.fillStyle = '#855129';
      ctx.fillRect(x + w / 2 - 14, y + h - 50, 28, 42);
      ctx.fillStyle = '#5e3618';
      ctx.fillRect(x + w / 2 - 1, y + h - 50, 2, 42);
      ctx.fillStyle = '#ffda78';
      ctx.fillRect(x + w / 2 - 4, y + h - 40, 8, 8);
      ctx.fillStyle = '#f2c96b';
      ctx.fillRect(x + w / 2 + 7, y + h - 29, 5, 5);

      // Warm glowing mullioned windows with spilling light cones onto lawn
      for (const wx of [x + 28, x + w - 62]) {
        ctx.fillStyle = 'rgba(255, 206, 102, 0.16)';
        ctx.beginPath();
        ctx.moveTo(wx, y + 110);
        ctx.lineTo(wx + 32, y + 110);
        ctx.lineTo(wx + 48, y + h + 26);
        ctx.lineTo(wx - 16, y + h + 26);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#472812';
        ctx.fillRect(wx - 3, y + 80, 36, 30);
        ctx.fillStyle = '#ffcf66';
        ctx.fillRect(wx, y + 83, 30, 24);
        ctx.fillStyle = '#fff5c2';
        ctx.fillRect(wx + 3, y + 85, 8, 8);
        ctx.fillStyle = '#5c3518';
        ctx.fillRect(wx + 14, y + 83, 3, 24);
        ctx.fillRect(wx, y + 94, 30, 3);
        // Flower box
        ctx.fillStyle = '#7d4d27';
        ctx.fillRect(wx - 2, y + 109, 34, 7);
        ctx.fillStyle = '#4f9137';
        ctx.fillRect(wx + 1, y + 106, 28, 4);
        ctx.fillStyle = '#eb5e55';
        ctx.fillRect(wx + 4, y + 104, 5, 5);
        ctx.fillStyle = '#ffe066';
        ctx.fillRect(wx + 19, y + 104, 5, 5);
      }

      // Layered pitched roof with individual horizontal shingle scallops
      ctx.fillStyle = '#521a14';
      ctx.beginPath();
      ctx.moveTo(x - 14, y + 74);
      ctx.lineTo(x + w / 2, y + 2);
      ctx.lineTo(x + w + 14, y + 74);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#993328';
      ctx.beginPath();
      ctx.moveTo(x - 4, y + 70);
      ctx.lineTo(x + w / 2, y + 10);
      ctx.lineTo(x + w + 4, y + 70);
      ctx.closePath();
      ctx.fill();
      // Shingle rows
      for (let ry = 22; ry < 68; ry += 10) {
        const halfW = ((ry - 8) / 62) * (w / 2);
        const startX = x + w / 2 - halfW;
        ctx.fillStyle = '#73231b';
        ctx.fillRect(startX, y + ry, halfW * 2, 2);
        ctx.fillStyle = '#c45141';
        for (let sx = startX + 4; sx < startX + halfW * 2 - 8; sx += 14) {
          ctx.fillRect(sx, y + ry - 5, 10, 4);
        }
      }
      // Roof ridge beam cap
      ctx.fillStyle = '#c9884a';
      ctx.fillRect(x + w / 2 - 6, y + 2, 12, 8);

      // Glowing attic dormer window
      ctx.fillStyle = '#472812';
      ctx.fillRect(x + w / 2 - 14, y + 34, 28, 26);
      ctx.fillStyle = '#ffd26b';
      ctx.fillRect(x + w / 2 - 10, y + 38, 20, 18);
      ctx.fillStyle = '#5c3518';
      ctx.fillRect(x + w / 2 - 1, y + 38, 2, 18);
      ctx.fillRect(x + w / 2 - 10, y + 46, 20, 2);

      // Stone chimney + soft layered smoke rings
      ctx.fillStyle = '#4a413b';
      ctx.fillRect(x + w - 48, y + 10, 24, 34);
      ctx.fillStyle = '#7a6e64';
      ctx.fillRect(x + w - 45, y + 13, 18, 28);
      ctx.fillStyle = '#38302b';
      ctx.fillRect(x + w - 50, y + 8, 28, 5);
      for (let i = 0; i < 3; i++) {
        const smokeY = ((time * 22) + i * 16) % 48;
        ctx.fillStyle = `rgba(245, 236, 222, ${Math.max(0, 0.48 - smokeY / 56)})`;
        ctx.beginPath();
        ctx.arc(x + w - 36 + Math.sin(time * 2 + i) * 6, y + 4 - smokeY, 6 + smokeY * 0.16, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'MINE_ENTRANCE': {
      // Mossy rugged rocky cliff mound surrounding the cave portal
      ctx.fillStyle = '#2e2620';
      ctx.fillRect(x - 18, y + 6, w + 36, h - 6);
      ctx.fillStyle = '#4f433a';
      ctx.fillRect(x - 12, y - 4, w + 24, h - 2);
      ctx.fillStyle = '#6e5e51';
      ctx.fillRect(x - 4, y - 8, w + 8, 26);
      // Hanging moss caps across top cliff ledge
      ctx.fillStyle = '#5c913b';
      ctx.fillRect(x - 6, y - 10, 34, 9);
      ctx.fillRect(x + 42, y - 10, 26, 7);
      ctx.fillRect(x + w - 38, y - 10, 42, 10);
      ctx.fillStyle = '#85bf52';
      ctx.fillRect(x - 2, y - 10, 22, 4);
      ctx.fillRect(x + w - 32, y - 10, 28, 4);

      // Pitch-black vaulted cavern mouth
      ctx.fillStyle = '#0d0806';
      ctx.beginPath();
      ctx.arc(x + w / 2, y + h - 18, 38, Math.PI, 0);
      ctx.lineTo(x + w / 2 + 38, y + h);
      ctx.lineTo(x + w / 2 - 38, y + h);
      ctx.closePath();
      ctx.fill();

      // Gleaming iron minecart rails receding into cave
      ctx.fillStyle = '#754d2b';
      for (let ry = y + h - 28; ry < y + h + 10; ry += 7) {
        ctx.fillRect(x + w / 2 - 18, ry, 36, 3);
      }
      ctx.fillStyle = '#8d9aa6';
      ctx.fillRect(x + w / 2 - 14, y + h - 30, 4, 40);
      ctx.fillRect(x + w / 2 + 10, y + h - 30, 4, 40);

      // Parked overflowing ore minecart beside portal
      ctx.fillStyle = '#59371e';
      ctx.fillRect(x - 26, y + h - 26, 26, 16);
      ctx.fillStyle = '#332d2b';
      ctx.fillRect(x - 24, y + h - 10, 6, 6);
      ctx.fillRect(x - 8, y + h - 10, 6, 6);
      ctx.fillStyle = '#e8833e';
      ctx.fillRect(x - 23, y + h - 30, 9, 5);
      ctx.fillStyle = '#ffd54f';
      ctx.fillRect(x - 14, y + h - 31, 10, 6);

      // Heavy X-braced timber mine portal frame
      ctx.fillStyle = '#4f2c14';
      ctx.fillRect(x + w / 2 - 44, y + 18, 13, h - 18);
      ctx.fillRect(x + w / 2 + 31, y + 18, 13, h - 18);
      ctx.fillRect(x + w / 2 - 48, y + 12, 96, 13);
      ctx.fillStyle = '#8c572e';
      ctx.fillRect(x + w / 2 - 42, y + 20, 7, h - 20);
      ctx.fillRect(x + w / 2 + 33, y + 20, 7, h - 20);
      ctx.fillRect(x + w / 2 - 46, y + 14, 92, 6);
      // Angled brace struts
      ctx.strokeStyle = '#6e4220';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(x + w / 2 - 36, y + 40);
      ctx.lineTo(x + w / 2 - 18, y + 22);
      ctx.moveTo(x + w / 2 + 36, y + 40);
      ctx.lineTo(x + w / 2 + 18, y + 22);
      ctx.stroke();

      // Pulley hook hanging inside top beam
      ctx.fillStyle = '#626f7a';
      ctx.beginPath();
      ctx.arc(x + w / 2, y + 32, 6, 0, Math.PI * 2);
      ctx.fill();

      // Flickering warm golden hanging lanterns
      const glow = 0.38 + Math.sin(time * 6) * 0.1;
      ctx.fillStyle = `rgba(255, 198, 92, ${glow})`;
      ctx.beginPath();
      ctx.arc(x + w / 2 - 38, y + 38, 30, 0, Math.PI * 2);
      ctx.arc(x + w / 2 + 38, y + 38, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#291c12';
      ctx.fillRect(x + w / 2 - 42, y + 30, 8, 13);
      ctx.fillRect(x + w / 2 + 34, y + 30, 8, 13);
      ctx.fillStyle = '#ffe685';
      ctx.fillRect(x + w / 2 - 40, y + 32, 4, 8);
      ctx.fillRect(x + w / 2 + 36, y + 32, 4, 8);
      break;
    }
    case 'NPC_BLACKSMITH':
    case 'NPC_HERBALIST':
    case 'NPC_FOREMAN': {
      const bob = Math.sin(time * 3 + p.id) * 1.5;
      const tunic =
        p.type === 'NPC_BLACKSMITH' ? '#b54b2a' : p.type === 'NPC_HERBALIST' ? '#4f9c46' : '#8f6632';
      const hat =
        p.type === 'NPC_BLACKSMITH' ? '#4d2b18' : p.type === 'NPC_HERBALIST' ? '#3a7532' : '#e0aa36';
      const badge =
        p.type === 'NPC_BLACKSMITH' ? '#ffb347' : p.type === 'NPC_HERBALIST' ? '#82f58e' : '#ffe066';
      ctx.fillStyle = 'rgba(18, 12, 8, 0.34)';
      ctx.beginPath();
      ctx.ellipse(x + w / 2 + 4, y + h - 4, 15, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = tunic;
      ctx.fillRect(x + w / 2 - 11, y + 18 + bob, 22, 20);
      ctx.fillStyle = '#f0c6a2';
      ctx.fillRect(x + w / 2 - 8, y + 5 + bob, 16, 14);
      ctx.fillStyle = hat;
      ctx.fillRect(x + w / 2 - 10, y + 1 + bob, 20, 6);
      ctx.fillStyle = '#1b110b';
      ctx.fillRect(x + w / 2 - 5, y + 11 + bob, 2, 3);
      ctx.fillRect(x + w / 2 + 3, y + 11 + bob, 2, 3);
      // Floating quest indicator
      const qBob = Math.sin(time * 4.5 + p.id) * 2.5;
      ctx.fillStyle = badge;
      ctx.beginPath();
      ctx.arc(x + w / 2, y - 10 + qBob, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#241409';
      ctx.font = 'bold 9px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('!', x + w / 2, y - 7 + qBob);
      break;
    }
    case 'EXPLOSIVE_BARREL': {
      ctx.fillStyle = 'rgba(14, 10, 6, 0.42)';
      ctx.beginPath();
      ctx.ellipse(x + w / 2 + 4, y + h - 4, 18, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#992c22';
      ctx.fillRect(x + 9, y + 6, w - 18, h - 10);
      ctx.fillStyle = '#c43b2d';
      ctx.fillRect(x + 11, y + 8, w - 22, h - 14);
      ctx.fillStyle = '#3b3c42';
      ctx.fillRect(x + 9, y + 14, w - 18, 4);
      ctx.fillRect(x + 9, y + h - 14, w - 18, 4);
      ctx.fillStyle = Math.sin(time * 16) > 0 ? '#ffe466' : '#ff6b26';
      ctx.fillRect(x + w / 2 - 2, y + 2, 5, 5);
      break;
    }
    case 'SPIKE_TRAP': {
      const cycle = ((time + (p.trapPhase ?? 0)) % 3.0);
      const isWarning = cycle >= 2.0 && cycle < 2.4;
      const isUp = cycle >= 2.4;
      ctx.fillStyle = '#252a30';
      ctx.fillRect(x + 5, y + 5, w - 10, h - 10);
      ctx.strokeStyle = isWarning ? '#ff9d3b' : isUp ? '#ff4d4d' : '#4a5561';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 6, y + 6, w - 12, h - 12);
      for (const [sx, sy] of [
        [x + 14, y + 14],
        [x + w - 14, y + 14],
        [x + w / 2, y + h / 2],
        [x + 14, y + h - 14],
        [x + w - 14, y + h - 14],
      ]) {
        ctx.fillStyle = '#14171a';
        ctx.beginPath();
        ctx.arc(sx, sy, 4, 0, Math.PI * 2);
        ctx.fill();
        if (isUp) {
          ctx.fillStyle = '#e8f1f5';
          ctx.beginPath();
          ctx.moveTo(sx - 4, sy + 2);
          ctx.lineTo(sx, sy - 11);
          ctx.lineTo(sx + 4, sy + 2);
          ctx.closePath();
          ctx.fill();
        }
      }
      break;
    }
    case 'CRYSTAL_HEAL': {
      const col = p.used ? '#3f524c' : '#58f0b8';
      ctx.fillStyle = '#474f52';
      ctx.fillRect(x + 10, y + 26, w - 20, 14);
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(x + w / 2, y + 4);
      ctx.lineTo(x + w - 12, y + 22);
      ctx.lineTo(x + w / 2, y + 32);
      ctx.lineTo(x + 12, y + 22);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'BOON_SHRINE':
    case 'TRIAL_ALTAR':
    case 'CURSED_ALTAR': {
      const glowCol =
        p.used
          ? '#4b5059'
          : p.type === 'BOON_SHRINE'
          ? '#6ce8ff'
          : p.type === 'TRIAL_ALTAR'
          ? '#ff5a36'
          : '#c94be0';
      ctx.fillStyle = '#3b3733';
      ctx.fillRect(x + 7, y + 20, w - 14, 22);
      ctx.fillStyle = '#635c54';
      ctx.fillRect(x + 12, y + 12, w - 24, 14);
      ctx.fillStyle = glowCol;
      const bob = Math.sin(time * 4 + p.id) * 3;
      ctx.beginPath();
      ctx.moveTo(x + w / 2, y - 4 + bob);
      ctx.lineTo(x + w / 2 + 9, y + 8 + bob);
      ctx.lineTo(x + w / 2, y + 18 + bob);
      ctx.lineTo(x + w / 2 - 9, y + 8 + bob);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'PEDDLER': {
      ctx.fillStyle = '#5c2630';
      ctx.fillRect(x + 4, y + 24, w - 8, 20);
      ctx.fillStyle = '#34374f';
      ctx.fillRect(x + w / 2 - 11, y + 14, 22, 22);
      ctx.fillStyle = '#211f2b';
      ctx.beginPath();
      ctx.arc(x + w / 2, y + 10, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffdf6b';
      ctx.fillRect(x + w - 14, y + 20, 6, 8);
      break;
    }
    case 'CAMPFIRE': {
      ctx.fillStyle = '#5e564d';
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        ctx.fillRect(x + w / 2 + Math.cos(a) * 14 - 4, y + h / 2 + Math.sin(a) * 11 - 3, 8, 6);
      }
      ctx.fillStyle = '#54331a';
      ctx.fillRect(x + 12, y + 22, 24, 5);
      const flick = Math.sin(time * 13) * 2;
      ctx.fillStyle = '#ff6d1f';
      ctx.beginPath();
      ctx.arc(x + w / 2, y + 20 + flick * 0.3, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff08a';
      ctx.beginPath();
      ctx.arc(x + w / 2, y + 21, 5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }
}
