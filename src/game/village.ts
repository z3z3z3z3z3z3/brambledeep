import { TILE_SIZE } from './constants';
import { TileType, WorldProp } from './types';

export interface VillageMap {
  cols: number;
  rows: number;
  tiles: TileType[][];
  props: WorldProp[];
  spawnX: number;
  spawnY: number;
}

export function createVillageMap(): VillageMap {
  const cols = 26;
  const rows = 18;
  const tiles: TileType[][] = Array.from({ length: rows }, (_, y) =>
    Array.from({ length: cols }, (_, x) => ((x + y) % 2 === 0 ? 'GRASS' : 'GRASS_ALT')),
  );

  const props: WorldProp[] = [];
  let idCounter = 1;
  const addProp = (
    type: WorldProp['type'],
    tx: number,
    ty: number,
    wTiles = 1,
    hTiles = 1,
    solid = true,
    extra: Partial<WorldProp> = {},
  ) => {
    props.push({
      id: idCounter++,
      type,
      x: tx * TILE_SIZE,
      y: ty * TILE_SIZE,
      w: wTiles * TILE_SIZE,
      h: hTiles * TILE_SIZE,
      hp: 999,
      maxHp: 999,
      solid,
      flashTimer: 0,
      shakeTimer: 0,
      ...extra,
    });
  };

  // Cliff walls along the northern edge bordering the mines
  for (let x = 0; x < cols; x++) {
    tiles[0][x] = 'WALL_TOP';
    tiles[1][x] = 'WALL';
  }

  // Sparkling brook curving across the south-east meadow
  for (let x = 0; x < cols; x++) {
    if (x >= 17 && x <= 24) {
      tiles[12][x] = 'WATER';
      tiles[13][x] = 'WATER';
    }
  }
  for (let y = 12; y < rows; y++) {
    tiles[y][17] = 'WATER';
    tiles[y][18] = 'WATER';
  }
  tiles[12][19] = 'BRIDGE';
  tiles[12][20] = 'BRIDGE';
  tiles[13][19] = 'BRIDGE';
  tiles[13][20] = 'BRIDGE';

  // Cozy dirt paths connecting Cottage, Anvil, Garden, and Mine Entrance
  for (let y = 2; y <= 10; y++) {
    tiles[y][12] = 'DIRT_PATH';
    tiles[y][13] = 'DIRT_PATH';
  }
  for (let x = 5; x <= 20; x++) {
    tiles[9][x] = 'DIRT_PATH';
    tiles[10][x] = 'DIRT_PATH';
  }
  for (let y = 7; y <= 11; y++) {
    tiles[y][5] = 'DIRT_PATH';
    tiles[y][6] = 'DIRT_PATH';
  }
  // Wooden plaza under blacksmith anvil
  for (let y = 5; y <= 7; y++) {
    for (let x = 16; x <= 19; x++) {
      tiles[y][x] = 'FLOOR_WOOD';
    }
  }

  // Garden soil bed area
  for (let y = 11; y <= 13; y++) {
    for (let x = 5; x <= 9; x++) {
      tiles[y][x] = 'GARDEN_SOIL';
    }
  }

  // Hero landmarks
  addProp('MINE_ENTRANCE', 11.5, 1.1, 3, 2, true, { label: 'MINE_ENTRANCE' });
  addProp('COTTAGE', 3.5, 3.2, 4, 3.2, true, { label: 'COTTAGE' });
  addProp('ANVIL', 17.1, 5.4, 1.6, 1, true, { label: 'ANVIL' });
  addProp('WELL', 12.2, 12.2, 1.2, 1.2, true);
  addProp('TRAINING_DUMMY', 19.6, 7.6, 1, 1, true, {
    hp: 9999,
    maxHp: 9999,
    label: 'TRAINING_DUMMY',
  });
  addProp('SIGN', 10.2, 3.3, 1, 1, true, { label: 'MINE_SIGN' });
  addProp('CAMPFIRE', 9.2, 7.3, 1, 1, true, { label: 'CAMPFIRE' });

  // Friendly Village Camp NPCs beside Forge, Garden, and Mine Entrance
  addProp('NPC_BLACKSMITH', 18.6, 5.7, 0.9, 0.9, true, { label: 'BLACKSMITH' });
  addProp('NPC_HERBALIST', 8.5, 11.4, 0.9, 0.9, true, { label: 'HERBALIST' });
  addProp('NPC_FOREMAN', 10.6, 4.3, 0.9, 0.9, true, { label: 'FOREMAN' });

  // 4 Interactive crop plots
  addProp('GARDEN_PLOT', 5.4, 11.2, 1, 1, false, { plotIndex: 0, label: 'GARDEN' });
  addProp('GARDEN_PLOT', 6.8, 11.2, 1, 1, false, { plotIndex: 1, label: 'GARDEN' });
  addProp('GARDEN_PLOT', 5.4, 12.5, 1, 1, false, { plotIndex: 2, label: 'GARDEN' });
  addProp('GARDEN_PLOT', 6.8, 12.5, 1, 1, false, { plotIndex: 3, label: 'GARDEN' });

  // Warm lanterns flanking main paths
  addProp('SCONCE', 10.8, 6.2, 1, 1, false);
  addProp('SCONCE', 14.4, 6.2, 1, 1, false);
  addProp('SCONCE', 8.5, 10.8, 1, 1, false);
  addProp('SCONCE', 15.6, 10.8, 1, 1, false);

  // Fence framing garden & pasture
  for (const fx of [4, 5, 6, 7, 8, 9]) {
    addProp('FENCE', fx, 14.2, 1, 1, true);
  }

  // Lush framing trees along camp perimeter
  const treeCoords: Array<[number, number]> = [
    [0.5, 2.2],
    [1.8, 3.8],
    [0.6, 6.5],
    [0.8, 10.4],
    [1.2, 14.0],
    [8.2, 2.3],
    [15.6, 2.3],
    [20.2, 2.4],
    [22.4, 3.6],
    [23.5, 6.2],
    [22.8, 9.6],
    [22.0, 14.2],
    [14.2, 15.0],
    [9.4, 15.2],
    [4.4, 15.2],
  ];
  for (const [tx, ty] of treeCoords) {
    addProp('TREE', tx, ty, 1, 1, true);
  }

  const bushCoords: Array<[number, number]> = [
    [2.6, 8.2],
    [8.8, 5.2],
    [15.4, 8.0],
    [10.2, 13.6],
    [21.4, 7.2],
    [20.8, 11.1],
  ];
  for (const [bx, by] of bushCoords) {
    addProp('BUSH', bx, by, 1, 1, true);
  }

  const flowerCoords: Array<[number, number]> = [
    [4.2, 7.8],
    [9.4, 7.8],
    [11.0, 11.4],
    [14.6, 12.6],
    [18.8, 10.6],
    [16.2, 3.8],
  ];
  for (const [fx, fy] of flowerCoords) {
    addProp('FLOWERS', fx, fy, 1, 1, false);
  }

  return {
    cols,
    rows,
    tiles,
    props,
    spawnX: 12.5 * TILE_SIZE,
    spawnY: 8.6 * TILE_SIZE,
  };
}
