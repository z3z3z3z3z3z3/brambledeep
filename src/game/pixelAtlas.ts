import { BiomeId, CropId } from './types';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return [c, ctx];
}

function bakeMatrix(
  rows: string[],
  palette: Record<string, string>,
  outlineColor?: string,
): HTMLCanvasElement {
  const h = rows.length;
  const w = Math.max(...rows.map((r) => r.length));
  const [c, ctx] = makeCanvas(w, h);

  // Optional 1px colored outline (Stardew signature warm dark outline)
  if (outlineColor) {
    ctx.fillStyle = outlineColor;
    for (let y = 0; y < h; y++) {
      const row = rows[y];
      for (let x = 0; x < row.length; x++) {
        const ch = row[x];
        if (ch !== '.' && ch !== ' ' && palette[ch]) {
          if (x > 0 && (row[x - 1] === '.' || row[x - 1] === ' ')) ctx.fillRect(x - 1, y, 1, 1);
          if (x + 1 < w && (!row[x + 1] || row[x + 1] === '.' || row[x + 1] === ' ')) ctx.fillRect(x + 1, y, 1, 1);
          if (y > 0 && (!rows[y - 1][x] || rows[y - 1][x] === '.' || rows[y - 1][x] === ' ')) ctx.fillRect(x, y - 1, 1, 1);
          if (y + 1 < h && (!rows[y + 1][x] || rows[y + 1][x] === '.' || rows[y + 1][x] === ' ')) ctx.fillRect(x, y + 1, 1, 1);
        }
      }
    }
  }

  for (let y = 0; y < h; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; x++) {
      const col = palette[row[x]];
      if (col) {
        ctx.fillStyle = col;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  return c;
}

function makeFlashCopy(src: HTMLCanvasElement): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(src.width, src.height);
  ctx.drawImage(src, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = '#fff9ee';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.globalCompositeOperation = 'source-over';
  return c;
}

function bakeNoisyTile(
  base: string,
  shades: string[],
  specks: string[],
  seed: number,
  borderShade?: string,
): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(16, 16);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 16, 16);
  let s = seed * 16807 + 91;
  const rnd = () => {
    s = (s * 48271) % 2147483647;
    return s / 2147483647;
  };
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const r = rnd();
      if (r < 0.22) {
        ctx.fillStyle = shades[Math.floor(rnd() * shades.length)];
        ctx.fillRect(x, y, 1, 1);
      } else if (r > 0.93 && specks.length > 0) {
        ctx.fillStyle = specks[Math.floor(rnd() * specks.length)];
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  if (borderShade) {
    ctx.fillStyle = borderShade;
    ctx.fillRect(0, 15, 16, 1);
    ctx.fillRect(15, 0, 1, 16);
  }
  return c;
}

// Crisp pixel-art tile for dungeons with cobblestone mortar lines & moss/crystal/ember detail
function bakeStoneTile(
  base: string,
  hi: string,
  lo: string,
  mortar: string,
  accent: string,
  seed: number,
): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(16, 16);
  ctx.fillStyle = mortar;
  ctx.fillRect(0, 0, 16, 16);

  // Two interlocking hand-beveled stone slabs
  const drawStone = (x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = base;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = hi;
    ctx.fillRect(x, y, w - 1, 1);
    ctx.fillRect(x, y, 1, h - 1);
    ctx.fillStyle = lo;
    ctx.fillRect(x + 1, y + h - 1, w - 1, 1);
    ctx.fillRect(x + w - 1, y + 1, 1, h - 1);
  };

  if (seed % 3 === 0) {
    drawStone(0, 0, 8, 7);
    drawStone(9, 0, 7, 7);
    drawStone(0, 8, 5, 8);
    drawStone(6, 8, 10, 8);
  } else if (seed % 3 === 1) {
    drawStone(0, 0, 10, 8);
    drawStone(11, 0, 5, 8);
    drawStone(0, 9, 7, 7);
    drawStone(8, 9, 8, 7);
  } else {
    drawStone(0, 0, 16, 7);
    drawStone(0, 8, 8, 8);
    drawStone(9, 8, 7, 8);
  }

  let s = seed * 31337 + 17;
  const rnd = () => {
    s = (s * 48271) % 2147483647;
    return s / 2147483647;
  };
  for (let i = 0; i < 6; i++) {
    const px = Math.floor(rnd() * 14) + 1;
    const py = Math.floor(rnd() * 14) + 1;
    ctx.fillStyle = rnd() > 0.5 ? hi : lo;
    ctx.fillRect(px, py, 1, 1);
  }
  if (rnd() > 0.42) {
    const ax = Math.floor(rnd() * 12) + 2;
    const ay = Math.floor(rnd() * 12) + 2;
    ctx.fillStyle = accent;
    ctx.fillRect(ax, ay, 2, 1);
    ctx.fillRect(ax + 1, ay + 1, 1, 1);
  }
  return c;
}

function bakeWallTile(
  topHi: string,
  top: string,
  faceHi: string,
  face: string,
  faceLo: string,
  crack: string,
  accent: string,
  seed: number,
): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(16, 16);
  // Upper cliff rim
  ctx.fillStyle = topHi;
  ctx.fillRect(0, 0, 16, 2);
  ctx.fillStyle = top;
  ctx.fillRect(0, 2, 16, 2);
  ctx.fillStyle = crack;
  ctx.fillRect(0, 4, 16, 1);
  // Brick/cliff vertical face
  ctx.fillStyle = face;
  ctx.fillRect(0, 5, 16, 11);
  ctx.fillStyle = faceHi;
  ctx.fillRect(1, 6, 6, 1);
  ctx.fillRect(9, 6, 6, 1);
  ctx.fillRect(0, 11, 4, 1);
  ctx.fillRect(6, 11, 7, 1);
  ctx.fillStyle = crack;
  ctx.fillRect(0, 9, 16, 1);
  ctx.fillRect(7, 5, 1, 5);
  ctx.fillRect(4, 10, 1, 6);
  ctx.fillRect(13, 10, 1, 6);
  ctx.fillStyle = faceLo;
  ctx.fillRect(0, 14, 16, 2);
  // Organic hanging moss / frost icicles / ember vein
  if (seed % 2 === 0) {
    ctx.fillStyle = accent;
    ctx.fillRect(2, 3, 4, 2);
    ctx.fillRect(3, 5, 2, 2);
    ctx.fillRect(11, 3, 3, 1);
    ctx.fillRect(12, 4, 1, 2);
  }
  return c;
}

function bakeGrassTile(seed: number): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(16, 16);
  ctx.fillStyle = seed % 2 === 0 ? '#6ea645' : '#659d3f';
  ctx.fillRect(0, 0, 16, 16);

  // Soft sunlit tuft dither
  const tufts: Array<[number, number]> = [
    [(seed * 3) % 13 + 1, (seed * 5) % 13 + 1],
    [(seed * 7 + 4) % 13 + 1, (seed * 2 + 6) % 13 + 1],
    [(seed * 5 + 9) % 13 + 1, (seed * 9 + 2) % 13 + 1],
  ];
  for (const [tx, ty] of tufts) {
    ctx.fillStyle = '#4f8231';
    ctx.fillRect(tx, ty + 2, 3, 1);
    ctx.fillStyle = '#85bf52';
    ctx.fillRect(tx, ty, 1, 2);
    ctx.fillRect(tx + 2, ty + 1, 1, 1);
    ctx.fillStyle = '#9dd461';
    ctx.fillRect(tx + 1, ty - 1, 1, 2);
  }

  // Subtle wildflower on a few variants
  if (seed === 2) {
    ctx.fillStyle = '#ffe97d';
    ctx.fillRect(11, 5, 1, 1);
    ctx.fillStyle = '#fff9de';
    ctx.fillRect(10, 5, 1, 1);
    ctx.fillRect(12, 5, 1, 1);
    ctx.fillRect(11, 4, 1, 1);
    ctx.fillRect(11, 6, 1, 1);
  } else if (seed === 3) {
    ctx.fillStyle = '#e86f68';
    ctx.fillRect(4, 11, 2, 2);
    ctx.fillStyle = '#ffe97d';
    ctx.fillRect(5, 11, 1, 1);
  }
  return c;
}

function bakeSwordIcon(blade: string, bladeHi: string, guard: string): HTMLCanvasElement {
  return bakeMatrix(
    [
      '..............HH',
      '.............HBB',
      '............HBB.',
      '...........HBB..',
      '..........HBB...',
      '.........HBB....',
      '........HBB.....',
      '....G..HBB......',
      '....GGHBB.......',
      '.....GGS........',
      '....WWGG........',
      '...WW..GG.......',
      '..WW............',
      '.PP.............',
      'PP..............',
      '................',
    ],
    {
      H: bladeHi,
      B: blade,
      S: '#57463a',
      G: guard,
      W: '#7a4b26',
      P: '#f2c96b',
    },
    '#24140d',
  );
}

function bakePlayerSprite(dir: 0 | 1 | 2 | 3, frame: 0 | 1, armorTier: number): HTMLCanvasElement {
  const tunics = [
    { main: '#3c77a8', hi: '#64a3d4', lo: '#264d70' },
    { main: '#8c5d38', hi: '#b57e52', lo: '#5c3a21' },
    { main: '#6f7e8d', hi: '#9fb0bf', lo: '#485461' },
    { main: '#4d9bbf', hi: '#8be0ff', lo: '#2c647d' },
    { main: '#b34632', hi: '#e37754', lo: '#702619' },
  ];
  const t = tunics[Math.min(armorTier, tunics.length - 1)];

  const pal: Record<string, string> = {
    h: '#e8bd5a', // straw hat bright
    H: '#c9963c', // straw hat shade
    r: '#a83c32', // hat band / scarf
    f: '#f5cfa6', // skin light
    F: '#d9a477', // skin shade
    k: '#59351e', // hair
    e: '#261812', // eye
    c: '#e89084', // rosy cheek
    t: t.main,
    T: t.hi,
    d: t.lo,
    b: '#f2c96b', // belt buckle
    w: '#4a2e19', // leather/boots
    p: '#3b4f66', // denim pants
    P: '#283647',
  };

  // 14x20 charming Stardew-proportion character
  const front0 = [
    '....hhhhhh....',
    '...hhhhhhhh...',
    '..hrrrrrrrrh..',
    '.HHHHHHHHHHHH.',
    '...kkkkkkkk...',
    '...kfkkkkfk...',
    '...kfeffefk...',
    '...kfcffcfk...',
    '....FFFFFF....',
    '...rrrrrrrr...',
    '..fTTTttTTdf..',
    '..ftTTttTTdf..',
    '..fwwdbbdwwf..',
    '...ppPPPPpp...',
    '...pp.PP.pp...',
    '...pp....pp...',
    '...ww....ww...',
    '...ww....ww...',
  ];
  const front1 = [
    '....hhhhhh....',
    '...hhhhhhhh...',
    '..hrrrrrrrrh..',
    '.HHHHHHHHHHHH.',
    '...kkkkkkkk...',
    '...kfkkkkfk...',
    '...kfeffefk...',
    '...kfcffcfk...',
    '....FFFFFF....',
    '...rrrrrrrr...',
    '..fTTTttTTdf..',
    '..ftTTttTTdf..',
    '..fwwdbbdwwf..',
    '...ppPPPPpp...',
    '...pp.PP.pp...',
    '...ww....pp...',
    '.........ww...',
    '..............',
  ];
  const back0 = [
    '....hhhhhh....',
    '...hhhhhhhh...',
    '..hrrrrrrrrh..',
    '.HHHHHHHHHHHH.',
    '...kkkkkkkk...',
    '..kkkkkkkkkk..',
    '..kkkkkkkkkk..',
    '...kkkkkkkk...',
    '....kk..kk....',
    '...rrrrrrrr...',
    '..dTTTttTTdd..',
    '..dTTTTTTTTd..',
    '..dwwwwwWwdd..',
    '...ppPPPPpp...',
    '...pp.PP.pp...',
    '...pp....pp...',
    '...ww....ww...',
    '...ww....ww...',
  ];
  const sideR0 = [
    '....hhhhhh....',
    '...hhhhhhhh...',
    '..hrrrrrrrrh..',
    '.HHHHHHHHHHHH.',
    '...kkkkkkk....',
    '...kkkkkffk...',
    '...kkkffefk...',
    '...kkkffcfk...',
    '....FFFFFF....',
    '...rrrrrrrr...',
    '...dTTTTttd...',
    '...dTTfTttd...',
    '...dwwbbwwd...',
    '....ppPPpp....',
    '....pp..pp....',
    '...pp....pp...',
    '...ww....ww...',
    '..............',
  ];
  const sideR1 = [
    '....hhhhhh....',
    '...hhhhhhhh...',
    '..hrrrrrrrrh..',
    '.HHHHHHHHHHHH.',
    '...kkkkkkk....',
    '...kkkkkffk...',
    '...kkkffefk...',
    '...kkkffcfk...',
    '....FFFFFF....',
    '...rrrrrrrr...',
    '...dTTTTttd...',
    '...dTTffttd...',
    '...dwwbbwwd...',
    '....ppPPpp....',
    '...ppp..ppp...',
    '...ww....ww...',
    '..............',
    '..............',
  ];

  const rows =
    dir === 0
      ? frame === 0
        ? front0
        : front1
      : dir === 3
      ? frame === 0
        ? back0
        : back0.slice(0, 15).concat(['...ww....pp...', '.........ww...', '..............'])
      : frame === 0
      ? sideR0
      : sideR1;

  const base = bakeMatrix(rows, { ...pal, W: '#59371e' }, '#291710');
  if (dir === 1) {
    const [flipped, fctx] = makeCanvas(base.width, base.height);
    fctx.translate(base.width, 0);
    fctx.scale(-1, 1);
    fctx.drawImage(base, 0, 0);
    return flipped;
  }
  return base;
}

export interface SpritePair {
  normal: HTMLCanvasElement;
  flash: HTMLCanvasElement;
}

class PixelAtlas {
  public ready = false;
  public grass: HTMLCanvasElement[] = [];
  public dirt: HTMLCanvasElement[] = [];
  public soil!: HTMLCanvasElement;
  public woodFloor!: HTMLCanvasElement;
  public bridge!: HTMLCanvasElement;
  public water: HTMLCanvasElement[] = [];

  public dungeonFloors: Record<BiomeId, HTMLCanvasElement[]> = {
    MOSS_MINES: [],
    FROST_CAVERN: [],
    EMBER_CORE: [],
  };
  public dungeonWalls: Record<BiomeId, HTMLCanvasElement[]> = {
    MOSS_MINES: [],
    FROST_CAVERN: [],
    EMBER_CORE: [],
  };
  public dungeonVoid: Record<BiomeId, HTMLCanvasElement> = {} as Record<BiomeId, HTMLCanvasElement>;

  public player: HTMLCanvasElement[][][] = []; // [armorTier][dir][frame]
  public playerFlash: HTMLCanvasElement[][][] = [];

  public enemies: Record<string, SpritePair[]> = {};
  public props: Record<string, SpritePair> = {};
  public crops: Record<CropId, HTMLCanvasElement> = {} as Record<CropId, HTMLCanvasElement>;
  public cropSprout!: HTMLCanvasElement;

  public icons: {
    swords: HTMLCanvasElement[];
    swordUrls: string[];
    bow: HTMLCanvasElement;
    bowUrl: string;
    bomb: HTMLCanvasElement;
    bombUrl: string;
    potion: HTMLCanvasElement;
    potionUrl: string;
    pickaxe: HTMLCanvasElement;
    pickaxeUrl: string;
    coin: HTMLCanvasElement;
    coinUrl: string;
    heart: HTMLCanvasElement;
    ores: Record<string, HTMLCanvasElement>;
  } = {} as PixelAtlas['icons'];

  public init(): void {
    if (this.ready || typeof document === 'undefined') return;
    this.ready = true;

    // Meadow grass variants
    for (let i = 0; i < 4; i++) this.grass.push(bakeGrassTile(i));

    // Dirt path
    for (let i = 0; i < 2; i++) {
      this.dirt.push(
        bakeNoisyTile('#c99d66', ['#b88a52', '#d6ad78', '#ad7f47'], ['#8c6234', '#e3bf8e'], i + 5),
      );
    }

    // Furrowed tilled garden soil
    this.soil = bakeNoisyTile('#754a29', ['#5e391e', '#855632'], ['#4a2a14'], 9);
    const sctx = this.soil.getContext('2d')!;
    for (let y = 2; y < 16; y += 4) {
      sctx.fillStyle = '#4f2f17';
      sctx.fillRect(1, y, 14, 1);
      sctx.fillStyle = '#8c5c37';
      sctx.fillRect(1, y + 1, 14, 1);
    }

    // Warm timber plaza planks
    const [wf, wfctx] = makeCanvas(16, 16);
    wfctx.fillStyle = '#8f5e36';
    wfctx.fillRect(0, 0, 16, 16);
    for (let y = 0; y < 16; y += 4) {
      wfctx.fillStyle = y % 8 === 0 ? '#a36f41' : '#96643a';
      wfctx.fillRect(0, y, 16, 3);
      wfctx.fillStyle = '#bc8652';
      wfctx.fillRect(0, y, 16, 1);
      wfctx.fillStyle = '#59361c';
      wfctx.fillRect(0, y + 3, 16, 1);
      const seam = y % 8 === 0 ? 7 : 12;
      wfctx.fillRect(seam, y, 1, 3);
      wfctx.fillStyle = '#3d2412';
      wfctx.fillRect(seam - 2, y + 1, 1, 1);
      wfctx.fillRect(seam + 2, y + 1, 1, 1);
    }
    this.woodFloor = wf;

    // Bridge planks
    const [br, brctx] = makeCanvas(16, 16);
    brctx.fillStyle = '#4d2e17';
    brctx.fillRect(0, 0, 16, 16);
    for (let x = 0; x < 16; x += 4) {
      brctx.fillStyle = x % 8 === 0 ? '#a87544' : '#966538';
      brctx.fillRect(x, 1, 3, 14);
      brctx.fillStyle = '#c48f5a';
      brctx.fillRect(x, 2, 3, 1);
      brctx.fillStyle = '#4a2d16';
      brctx.fillRect(x + 1, 4, 1, 1);
      brctx.fillRect(x + 1, 11, 1, 1);
    }
    this.bridge = br;

    // Water animation frames
    for (let f = 0; f < 3; f++) {
      const [wc, wctx] = makeCanvas(16, 16);
      wctx.fillStyle = '#2d7aa0';
      wctx.fillRect(0, 0, 16, 16);
      wctx.fillStyle = '#3c92b8';
      wctx.fillRect((f * 3) % 16, 2, 6, 1);
      wctx.fillRect((8 - f * 2 + 16) % 16, 7, 5, 1);
      wctx.fillRect((f * 4 + 2) % 16, 12, 6, 1);
      wctx.fillStyle = '#8ad3ed';
      wctx.fillRect((f * 3 + 1) % 15, 2, 2, 1);
      wctx.fillRect((f * 4 + 4) % 15, 12, 2, 1);
      this.water.push(wc);
    }

    // Biome tiles
    const biomeCfg: Record<
      BiomeId,
      { f: string; fHi: string; fLo: string; m: string; a: string; wTopHi: string; wTop: string; wHi: string; w: string; wLo: string; voidC: string }
    > = {
      MOSS_MINES: {
        f: '#615446',
        fHi: '#786857',
        fLo: '#4a4035',
        m: '#382f27',
        a: '#69994a',
        wTopHi: '#7a6856',
        wTop: '#544538',
        wHi: '#6b5a4b',
        w: '#4a3d33',
        wLo: '#30261f',
        voidC: '#241b15',
      },
      FROST_CAVERN: {
        f: '#425e78',
        fHi: '#5a7e9c',
        fLo: '#2f465c',
        m: '#203142',
        a: '#9ee8ff',
        wTopHi: '#85b6d6',
        wTop: '#4e7794',
        wHi: '#5882a3',
        w: '#35536b',
        wLo: '#1f3445',
        voidC: '#16222e',
      },
      EMBER_CORE: {
        f: '#52342e',
        fHi: '#6e473e',
        fLo: '#3b2420',
        m: '#291714',
        a: '#ff7b33',
        wTopHi: '#9e533e',
        wTop: '#663428',
        wHi: '#7a3f30',
        w: '#4d271e',
        wLo: '#2e150f',
        voidC: '#1a0f0c',
      },
    };

    for (const id of ['MOSS_MINES', 'FROST_CAVERN', 'EMBER_CORE'] as BiomeId[]) {
      const cfg = biomeCfg[id];
      for (let i = 0; i < 3; i++) {
        this.dungeonFloors[id].push(bakeStoneTile(cfg.f, cfg.fHi, cfg.fLo, cfg.m, cfg.a, i + 1));
      }
      for (let i = 0; i < 2; i++) {
        this.dungeonWalls[id].push(
          bakeWallTile(cfg.wTopHi, cfg.wTop, cfg.wHi, cfg.w, cfg.wLo, cfg.m, cfg.a, i),
        );
      }
      this.dungeonVoid[id] = bakeNoisyTile(cfg.voidC, [cfg.m], [cfg.wLo], 3);
    }

    // Player frames per armor tier
    for (let tier = 0; tier < 5; tier++) {
      const dirs: HTMLCanvasElement[][] = [];
      const fDirs: HTMLCanvasElement[][] = [];
      for (let d = 0; d < 4; d++) {
        const f0 = bakePlayerSprite(d as 0 | 1 | 2 | 3, 0, tier);
        const f1 = bakePlayerSprite(d as 0 | 1 | 2 | 3, 1, tier);
        dirs.push([f0, f1]);
        fDirs.push([makeFlashCopy(f0), makeFlashCopy(f1)]);
      }
      this.player.push(dirs);
      this.playerFlash.push(fDirs);
    }

    // Weapon & Tool icons
    const swordColors: Array<[string, string, string]> = [
      ['#a89882', '#d9cab3', '#705842'],
      ['#d97f43', '#ffbd82', '#91522b'],
      ['#b8c7d4', '#f2f7fc', '#8c693a'],
      ['#5ccbf2', '#d6f7ff', '#3a6280'],
      ['#f26b38', '#ffe082', '#5c2b21'],
      ['#f2cf5e', '#fffbd1', '#a66cf2'],
    ];
    this.icons.swords = swordColors.map(([b, h, g]) => bakeSwordIcon(b, h, g));
    this.icons.swordUrls = this.icons.swords.map((c) => c.toDataURL());

    this.icons.bow = bakeMatrix(
      [
        '....WW..S...',
        '...WW...S...',
        '..WW....S...',
        '.WW.....S...',
        '.W......S...',
        '.W...G..S...',
        '.W...GG.S...',
        '.W...G..S...',
        '.W......S...',
        '.WW.....S...',
        '..WW....S...',
        '...WW...S...',
        '....WW..S...',
      ],
      { W: '#9c6334', S: '#f2e6cf', G: '#f2c96b' },
      '#26150c',
    );
    this.icons.bowUrl = this.icons.bow.toDataURL();

    this.icons.bomb = bakeMatrix(
      [
        '..........FY',
        '........FFF.',
        '.......CC...',
        '.....BBBB...',
        '...BBBBBHH..',
        '..BBBBBBHHH.',
        '..BBBBBBBH..',
        '.BBBBBBBBBB.',
        '.BBBBBBBBBB.',
        '.BBBBBBDDDD.',
        '..BBBBDDDD..',
        '..DDDDDDDD..',
        '...DDDDDD...',
      ],
      { B: '#3e3d47', H: '#7a7887', D: '#23222b', C: '#a87d4a', F: '#ff9633', Y: '#fff07c' },
      '#141217',
    );
    this.icons.bombUrl = this.icons.bomb.toDataURL();

    this.icons.potion = bakeMatrix(
      [
        '.....CCCC.....',
        '.....CCCC.....',
        '......GG......',
        '.....GGGG.....',
        '....GHHHHG....',
        '...GRRRRRRG...',
        '..GRHRRRRRRG..',
        '..GRHRRRRRRG..',
        '..GRRRRRRRDG..',
        '..GRRRRRRDDG..',
        '...GRRRRDDG...',
        '....GGGGGG....',
      ],
      { C: '#c48f5a', G: '#d8ecf2', H: '#ffaca3', R: '#e64942', D: '#9e2626' },
      '#2e1615',
    );
    this.icons.potionUrl = this.icons.potion.toDataURL();

    this.icons.pickaxe = bakeMatrix(
      [
        '....SSSSSSS...',
        '..SSHHHHHHHSS.',
        '.SS....WW...SS',
        '.......WW.....',
        '......WW......',
        '.....WW.......',
        '....WW........',
        '...WW.........',
        '..WW..........',
        '.WW...........',
        'WW............',
      ],
      { S: '#7c92a6', H: '#c9e0f2', W: '#9c6638' },
      '#211814',
    );
    this.icons.pickaxeUrl = this.icons.pickaxe.toDataURL();

    this.icons.coin = bakeMatrix(
      [
        '..GGGG..',
        '.GHGGGD.',
        'GHGGGGGD',
        'GGGYGGGD',
        'GGGYGGGD',
        'GGGGGGDD',
        '.GDDDDD.',
        '..DDDD..',
      ],
      { G: '#f2be42', H: '#fff2a6', Y: '#d18e1f', D: '#9e6214' },
      '#361e09',
    );
    this.icons.coinUrl = this.icons.coin.toDataURL();

    this.icons.heart = bakeMatrix(
      [
        '.RR..RR.',
        'RHRRRRRR',
        'RHRRRRRD',
        'RRRRRRDD',
        '.RRRRDD.',
        '..RRDD..',
        '...DD...',
      ],
      { R: '#eb4d4b', H: '#ffa8a6', D: '#a32629' },
      '#301012',
    );

    const makeOreIcon = (gem: string, hi: string, lo: string) =>
      bakeMatrix(
        [
          '...HH...',
          '..HGGH..',
          '.HGGGGD.',
          'GGGGGDDD',
          'GGGGGDDD',
          '.GGDDDD.',
          '..DDDD..',
        ],
        { G: gem, H: hi, D: lo },
        '#241812',
      );
    this.icons.ores = {
      ORE_COPPER: makeOreIcon('#e08141', '#ffc28f', '#8f471e'),
      ORE_IRON: makeOreIcon('#b9ccd9', '#f2f9fc', '#607280'),
      ORE_FROST: makeOreIcon('#5ed6ff', '#d9f8ff', '#277294'),
      ORE_EMBER: makeOreIcon('#ff7034', '#ffe066', '#9e2b14'),
    };

    // Enemies (with 2-frame animation)
    const makeSlime = (body: string, hi: string, lo: string) => {
      const f0 = bakeMatrix(
        [
          '....HHHHHH....',
          '..HHBBBBBBH...',
          '.HBBBBBBBBBB..',
          '.BBBBBBBBBBBD.',
          'BBBeBBBBBeBBD.',
          'BBBeBBBBBeBBD.',
          'BBBBBBBBBBBBDD',
          'BDDDDDDDDDDDDD',
          '.DDDDDDDDDDDD.',
        ],
        { B: body, H: hi, D: lo, e: '#1d1c24' },
        '#1b2418',
      );
      const f1 = bakeMatrix(
        [
          '.....HHHH.....',
          '...HHBBBBH....',
          '..HBBBBBBBB...',
          '.BBBBBBBBBBB..',
          '.BBBeBBBBBeB..',
          '.BBBeBBBBBeB..',
          '.BBBBBBBBBBBD.',
          '.BDDDDDDDDDDD.',
          '..DDDDDDDDDD..',
          '..DDDDDDDDDD..',
        ],
        { B: body, H: hi, D: lo, e: '#1d1c24' },
        '#1b2418',
      );
      return [
        { normal: f0, flash: makeFlashCopy(f0) },
        { normal: f1, flash: makeFlashCopy(f1) },
      ];
    };
    this.enemies.SLIME_GREEN = makeSlime('#5cc44d', '#b8f593', '#2e7a2b');
    this.enemies.SLIME_FROST = makeSlime('#54b8e8', '#c9f3ff', '#24668c');
    this.enemies.SLIME_MAGMA = makeSlime('#e85631', '#ffba59', '#8c2214');

    const bat0 = bakeMatrix(
      [
        'W..W..BB..W..W',
        'WW.WBBBBBBW.WW',
        'WWWWBeBBeBWWWW',
        '.WWBBBBBBBBWW.',
        '...BBBWWBBB...',
        '....BBBBBB....',
      ],
      { W: '#7a5496', B: '#473059', e: '#ff5e5e' },
      '#1e1226',
    );
    const bat1 = bakeMatrix(
      [
        '....W.BB.W....',
        '...WWBBBBWW...',
        '..WWBeBBeBWW..',
        '.WWBBBBBBBBWW.',
        'WW..BBWWBB..WW',
        'W...BBBBBB...W',
      ],
      { W: '#7a5496', B: '#473059', e: '#ff5e5e' },
      '#1e1226',
    );
    this.enemies.BAT = [
      { normal: bat0, flash: makeFlashCopy(bat0) },
      { normal: bat1, flash: makeFlashCopy(bat1) },
    ];

    const crab = bakeMatrix(
      [
        '....HHHHHH....',
        '..HHSSSSSSHH..',
        '.HSSMSMSSMSSH.',
        '.SSSSSSSSSSSS.',
        'C.SSDDSSDDSS.C',
        'CCSSSSSSSSSSCC',
        '.CCeSSSSSSeCC.',
        'C..CCCCCCCC..C',
        '.C.CC....CC.C.',
      ],
      { S: '#7d6f65', H: '#aba096', D: '#524740', M: '#69994a', C: '#d96241', e: '#241510' },
      '#241812',
    );
    this.enemies.ROCK_CRAB = [{ normal: crab, flash: makeFlashCopy(crab) }];

    const archer = bakeMatrix(
      [
        '....RRRRRR....',
        '...RRKKKKRR...',
        '...RKeKKeKR...',
        '....KKKKKK....',
        '..wRRRRRRRR...',
        '..wRRBBBBBR...',
        '..w.RRRRRR.w..',
        '....RR..RR.w..',
        '....KK..KK....',
      ],
      { R: '#524066', K: '#e8dfd1', e: '#ff6b5e', B: '#8c6438', w: '#b07b43' },
      '#1f1526',
    );
    this.enemies.ARCHER = [{ normal: archer, flash: makeFlashCopy(archer) }];

    const shaman = bakeMatrix(
      [
        '....PPPPPP..G.',
        '..PPHPPPPPP.G.',
        '.PPPPPWWPP..w.',
        '..PPPMMMMP..w.',
        '...PMeMMeP..w.',
        '..RRRRRRRR..w.',
        '..RYYYYYYR..w.',
        '..RRRRRRRR..w.',
        '...RR..RR...w.',
      ],
      { P: '#8a3d6b', H: '#bd6699', W: '#f2e8cf', M: '#c7f09a', e: '#261421', R: '#542747', Y: '#f2c14e', w: '#784c28', G: '#88f575' },
      '#1f101d',
    );
    this.enemies.SHAMAN = [{ normal: shaman, flash: makeFlashCopy(shaman) }];

    // Boss Sprites (bigger detailed pixel art)
    const king = bakeMatrix(
      [
        '......Y..Y..Y......',
        '......YYYYYYY......',
        '......YYRRYYY......',
        '....HHHHHHHHHH.....',
        '..HHBBBBBBBBBBH....',
        '.HBBBBBBBBBBBBBB...',
        '.BBBBBBBBBBBBBBBD..',
        'BBBBeBBBBBBBeBBBD..',
        'BBBBeBBBBBBBeBBBD..',
        'BBBBBBBBBBBBBBBBDD.',
        'BBBBBBBBBBBBBBBBDD.',
        'BBDDDDDDDDDDDDDDDD.',
        '.DDDDDDDDDDDDDDDD..',
      ],
      { Y: '#f5c645', R: '#e84942', B: '#52bd48', H: '#b4f58f', D: '#246e2b', e: '#1d1c24' },
      '#162916',
    );
    this.enemies.BOSS_SLIME_KING = [{ normal: king, flash: makeFlashCopy(king) }];

    const frostBoss = bakeMatrix(
      [
        '..II...IIII...II..',
        '..III.IAIIAI.III..',
        '...IIIAAAAAAIII...',
        '....AAeAAAAeAA....',
        '...AAAAAAAAAAAA..S',
        '.CCAAAAWWWWAAAACC.',
        '.CCAAAWWWWWWAAACC.',
        '.CCAAAAAAAAAAAACC.',
        '.CC.AAAAAAAAA..S..',
        '.CC..AAA..AAA..S..',
        '.....CCC..CCC..S..',
      ],
      { I: '#d6f7ff', A: '#6fc3e8', W: '#effcff', C: '#264d73', e: '#0f1f2e', S: '#9be8ff' },
      '#0d1e2b',
    );
    this.enemies.BOSS_FROST_WARDEN = [{ normal: frostBoss, flash: makeFlashCopy(frostBoss) }];

    const emberBoss = bakeMatrix(
      [
        '.....RRRRRRRR.....',
        '....RYYYYYYYYR....',
        '...RReYRRRRYeRR...',
        '..RRRRRRRRRRRRRR..',
        'RMRRRRRRRRRRRRRRMR',
        'RM.RRRMMMMMMRRR.MR',
        'RR.RRMMYYYYMMRR.RR',
        '...RRRMMMMMMRRR...',
        '...RRRRRRRRRRRR...',
        '....RRRR..RRRR....',
        '....RRRR..RRRR....',
      ],
      { R: '#452822', M: '#ff6e26', Y: '#ffe066', e: '#fff6b3' },
      '#1f0d0a',
    );
    this.enemies.BOSS_CINDER_COLOSSUS = [{ normal: emberBoss, flash: makeFlashCopy(emberBoss) }];

    // Props
    const addProp = (key: string, canvas: HTMLCanvasElement) => {
      this.props[key] = { normal: canvas, flash: makeFlashCopy(canvas) };
    };

    addProp(
      'CRATE',
      bakeMatrix(
        [
          'WWWWWWWWWWWW',
          'WLLLLLLLLLLW',
          'WLBBBBBBBBLW',
          'WLWBBBBBBWLW',
          'WLWWBBBBWWLW',
          'WLBBWWWWBBLW',
          'WLBBWWWWBBLW',
          'WLWWBBBBWWLW',
          'WLWBBBBBBWLW',
          'WLBBBBBBBBLW',
          'WDDDDDDDDDDW',
          'DDDDDDDDDDDD',
        ],
        { W: '#8f5a2c', L: '#c98e51', B: '#a86e39', D: '#573418' },
        '#29160a',
      ),
    );

    addProp(
      'BARREL',
      bakeMatrix(
        [
          '..LLLLLLLL..',
          '.LBBBBBBBBL.',
          'IIIIIIIIIIII',
          'WBBBBBBBBBBW',
          'WLBBBBBBBBBW',
          'WBBBBBBBBBBW',
          'WBBBBBBBBBBW',
          'IIIIIIIIIIII',
          'WBBBBBBBBBBW',
          '.WDDDDDDDDW.',
          '..DDDDDDDD..',
        ],
        { L: '#c48a4f', B: '#945d2e', W: '#73441e', D: '#522f14', I: '#4a4a52' },
        '#24140a',
      ),
    );

    const makeRock = (gem?: string, gemHi?: string) =>
      bakeMatrix(
        [
          '....HHHHHH....',
          '..HHSSSSSSHH..',
          '.HSGSSSSSSSSH.',
          '.SSGGSSSSGGSS.',
          'SSSSSSSSSSSSSS',
          'SSSSSSGGSSSSSD',
          'SDSSSSGSSSSDDD',
          '.SDDDDDDDDDDD.',
          '..DDDDDDDDDD..',
        ],
        {
          S: '#786e68',
          H: '#a69a92',
          D: '#4a433f',
          G: gem ?? '#877c75',
        },
        gemHi ?? '#241c18',
      );
    addProp('BOULDER', makeRock());
    addProp('ORE_COPPER', makeRock('#e8833e', '#261812'));
    addProp('ORE_IRON', makeRock('#d9eaf5', '#1d242b'));
    addProp('ORE_FROST', makeRock('#6ee4ff', '#162836'));
    addProp('ORE_EMBER', makeRock('#ff7336', '#2e110c'));
    addProp('ORE_GOLD', makeRock('#ffd54f', '#33200a'));

    addProp(
      'CHEST',
      bakeMatrix(
        [
          '.GGGGGGGGGGGG.',
          'GLLLLLLLLLLLLG',
          'GWWWWWWWWWWWWG',
          'GGGGGGYYGGGGGG',
          'GDDDDDYYDDDDDG',
          'GDDDDDDDDDDDDG',
          'GDDDDDDDDDDDDG',
          '.GGGGGGGGGGGG.',
        ],
        { G: '#e6b84c', Y: '#fff08a', L: '#b87236', W: '#8f5222', D: '#613414' },
        '#29160a',
      ),
    );
    addProp(
      'CHEST_OPEN',
      bakeMatrix(
        [
          '.GGGGGGGGGGGG.',
          'GKKKKKKKKKKKKG',
          'GKKKKKKKKKKKKG',
          'GGGGGGGGGGGGGG',
          'GDDDDDDDDDDDDG',
          'GDDDDDDDDDDDDG',
          'GDDDDDDDDDDDDG',
          '.GGGGGGGGGGGG.',
        ],
        { G: '#d4a342', K: '#24150c', D: '#613414' },
        '#29160a',
      ),
    );

    addProp(
      'LADDER_DOWN',
      bakeMatrix(
        [
          'BBBBBBBBBBBB',
          'BKKKKKKKKKKB',
          'BKWWKKKKWWKB',
          'BKLLLLLLLLKB',
          'BKWWKKKKWWKB',
          'BKLLLLLLLLKB',
          'BKWWKKKKWWKB',
          'BKLLLLLLLLKB',
          'BKWWKKKKWWKB',
          'BKKKKKKKKKKB',
          'BBBBBBBBBBBB',
        ],
        { B: '#d9a44e', K: '#120b07', W: '#945e2e', L: '#c98f52' },
        '#2b180b',
      ),
    );

    addProp(
      'LADDER_UP',
      bakeMatrix(
        [
          'WW..LLLL..WW',
          'WWLLLLLLLLWW',
          'WW..LLLL..WW',
          'WWLLLLLLLLWW',
          'WW..LLLL..WW',
          'WWLLLLLLLLWW',
          'WW..LLLL..WW',
          'WWLLLLLLLLWW',
          'WW..LLLL..WW',
        ],
        { W: '#8c572b', L: '#c98f52' },
        '#29170b',
      ),
    );

    addProp(
      'TRAINING_DUMMY',
      bakeMatrix(
        [
          '.....HHHH.....',
          '....HHHHHH....',
          '....HeeeeH....',
          '.....HHHH.....',
          '.WWWWWWWWWWWW.',
          '..W..TTTT..W..',
          '.....TTTT.....',
          '.....TTTT.....',
          '......WW......',
          '......WW......',
          '.....WWWW.....',
        ],
        { H: '#e8c47a', e: '#4a311a', W: '#7d4e26', T: '#c99b5d' },
        '#2b190d',
      ),
    );

    addProp(
      'TREE',
      bakeMatrix(
        [
          '.......LLLLLL.......',
          '.....LLLLGGGGLL.....',
          '....LLGGGGGGGGGL....',
          '...LGGGGGGGGGGGGD...',
          '..LGGGGGGGGGGGGGDD..',
          '..LGGGGGGGGGGGGDDD..',
          '.LGGGGGGDDDDGGGGDDD.',
          '..GGGGDDDDDDDDGDDD..',
          '...DDDDDDDDDDDDDD...',
          '....DDDDDDDDDDDD....',
          '........WWWW........',
          '........WWWW........',
          '........WWDD........',
          '........WWDD........',
          '.......WWDDDD.......',
        ],
        { L: '#8cc953', G: '#519639', D: '#2d6328', W: '#8c5a32' },
        '#1b3317',
      ),
    );

    addProp(
      'BUSH',
      bakeMatrix(
        [
          '...LLLLLL...',
          '..LGGGGGGD..',
          '.LGGGRGGGGD.',
          '.GGGGGGGGGD.',
          '.GGGRGGGRDD.',
          '..GGGGDDDD..',
          '...DDDDDD...',
        ],
        { L: '#80c24b', G: '#4a8f34', D: '#295c24', R: '#e84d48' },
        '#1b3317',
      ),
    );

    addProp(
      'ANVIL',
      bakeMatrix(
        [
          '....HHHHHHHHH...',
          '.HHHHHHHHHHHHHH.',
          '..SSSSSSSSSSSS..',
          '....SSSSSSSS....',
          '....DDDDDDDD....',
          '..DDDDDDDDDDDD..',
        ],
        { H: '#a8b8c7', S: '#626f7a', D: '#394047' },
        '#1b1e21',
      ),
    );

    addProp(
      'WELL',
      bakeMatrix(
        [
          '...RRRRRRRRRR...',
          '..RRRRRRRRRRRR..',
          '.RRRRRRRRRRRRRR.',
          '..W..........W..',
          '..W..........W..',
          '..SSSSSSSSSSSS..',
          '.SSSWWWWWWWWSSS.',
          '.SSSWBBBBBBWSSS.',
          '..SSDDDDDDDDSS..',
          '...DDDDDDDDDD...',
        ],
        { R: '#9e3e33', W: '#7d4e26', S: '#968e86', D: '#544e49', B: '#3485ab' },
        '#241812',
      ),
    );

    addProp(
      'FENCE',
      bakeMatrix(
        [
          '.W........W.',
          '.WL......LW.',
          'LLLLLLLLLLLL',
          '.W........W.',
          'BBBBBBBBBBBB',
          '.W........W.',
          '.D........D.',
        ],
        { W: '#8f5b2d', L: '#c2884f', B: '#a36b38', D: '#573418' },
        '#2b180b',
      ),
    );

    addProp(
      'SIGN',
      bakeMatrix(
        [
          '.LLLLLLLLLL.',
          'LBBBBBBBBBBL',
          'LBWWWWWWWWBL',
          'LBBBBBBBBBBL',
          'LBWWWWWWBBBL',
          '.DDDDDDDDDD.',
          '.....WW.....',
          '.....WW.....',
          '.....DD.....',
        ],
        { L: '#c98e52', B: '#9c6635', W: '#f5e6c8', D: '#573418' },
        '#29160a',
      ),
    );

    // Garden crops
    this.cropSprout = bakeMatrix(
      [
        '..LL..LL..',
        '.LGGLLGGL.',
        '...GGGG...',
        '....GG....',
      ],
      { L: '#9be065', G: '#4a8f34' },
      '#1e3818',
    );
    this.crops.SUNBERRY = bakeMatrix(
      [
        '...LLLL...',
        '..LGGGGD..',
        '.GGRRRRGG.',
        '.GRHRRRDG.',
        '..GRRRDG..',
        '...DDDD...',
      ],
      { L: '#8fd15c', G: '#498c35', D: '#285922', R: '#eb4d48', H: '#ffb3a8' },
      '#241412',
    );
    this.crops.IRONROOT = bakeMatrix(
      [
        '..LL..LL..',
        '...GGGG...',
        '..OOOOOO..',
        '.OHHOOOOO.',
        '..ODDDDO..',
        '...DDDD...',
      ],
      { L: '#84c957', G: '#478234', O: '#d9913b', H: '#ffda99', D: '#8c511d' },
      '#26180d',
    );
    this.crops.GLOWCAP = bakeMatrix(
      [
        '..CCCCCC..',
        '.CCHCCCCH.',
        'CCCCCCCCCC',
        '.CCCCCCCC.',
        '...WWWW...',
        '...WWWW...',
      ],
      { C: '#5ec9f0', H: '#dffaff', W: '#ebe2cf' },
      '#162933',
    );
  }
}

export const pixelAtlas = new PixelAtlas();
