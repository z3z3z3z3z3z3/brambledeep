import { getBiomeForFloor, TILE_SIZE } from './constants';
import { Enemy, EnemyKind, PropType, RoomRect, TileType, WorldProp } from './types';

export interface DungeonFloor {
  floor: number;
  cols: number;
  rows: number;
  tiles: TileType[][];
  rooms: RoomRect[];
  props: WorldProp[];
  enemies: Enemy[];
  spawnX: number;
  spawnY: number;
  ladderX: number;
  ladderY: number;
  isBossFloor: boolean;
  totalEnemies: number;
}

let nextEntityId = 1000;
function uid(): number {
  return nextEntityId++;
}

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function makeEnemy(kind: EnemyKind, x: number, y: number, floor: number): Enemy {
  const scale = 1 + (floor - 1) * 0.16;
  const base: Record<
    EnemyKind,
    {
      name: string;
      hp: number;
      dmg: number;
      spd: number;
      radius: number;
      xp: number;
      gold: number;
      armored?: boolean;
      boss?: boolean;
    }
  > = {
    SLIME_GREEN: { name: 'Moss Slime', hp: 36, dmg: 10, spd: 86, radius: 16, xp: 18, gold: 9 },
    SLIME_FROST: { name: 'Frost Slime', hp: 58, dmg: 14, spd: 96, radius: 17, xp: 26, gold: 14 },
    SLIME_MAGMA: { name: 'Magma Slime', hp: 82, dmg: 19, spd: 106, radius: 18, xp: 35, gold: 20 },
    BAT: { name: 'Cave Bat', hp: 28, dmg: 11, spd: 138, radius: 14, xp: 20, gold: 10 },
    ROCK_CRAB: { name: 'Rock Crab', hp: 62, dmg: 15, spd: 76, radius: 17, xp: 28, gold: 16, armored: true },
    ARCHER: { name: 'Bone Archer', hp: 44, dmg: 14, spd: 82, radius: 15, xp: 30, gold: 15 },
    SHAMAN: { name: 'Spore Shaman', hp: 56, dmg: 17, spd: 72, radius: 16, xp: 38, gold: 21 },
    BOSS_SLIME_KING: {
      name: 'King Bramble Slime',
      hp: 340,
      dmg: 18,
      spd: 92,
      radius: 36,
      xp: 160,
      gold: 130,
      boss: true,
    },
    BOSS_FROST_WARDEN: {
      name: 'Frostbone Warden',
      hp: 540,
      dmg: 23,
      spd: 112,
      radius: 34,
      xp: 260,
      gold: 210,
      boss: true,
    },
    BOSS_CINDER_COLOSSUS: {
      name: 'Cinder Colossus',
      hp: 820,
      dmg: 28,
      spd: 96,
      radius: 40,
      xp: 380,
      gold: 320,
      boss: true,
    },
  };

  const b = base[kind];
  const isAbyss = floor >= 10;
  const cycleIdx = Math.max(0, Math.floor((floor - 3) / 9));
  const hpMul = b.boss
    ? 1 + cycleIdx * 0.55 + (isAbyss ? (floor - 9) * 0.08 : 0)
    : scale * (isAbyss ? 1 + (floor - 9) * 0.08 : 1);
  const dmgMul = b.boss
    ? 1 + cycleIdx * 0.25 + (isAbyss ? (floor - 9) * 0.04 : 0)
    : 1 + (floor - 1) * 0.1;
  const maxHp = Math.round(b.hp * hpMul);

  return {
    id: uid(),
    kind,
    name: b.boss && isAbyss ? `Abyssal ${b.name}` : b.name,
    x,
    y,
    vx: 0,
    vy: 0,
    radius: b.radius,
    hp: maxHp,
    maxHp,
    damage: Math.round(b.dmg * dmgMul),
    speed: b.spd * (b.boss && isAbyss ? 1.12 : 1),
    xpValue: b.xp,
    goldValue: b.gold,
    state: 'CHASE',
    stateTimer: 0.6 + Math.random() * 0.8,
    attackAngle: 0,
    targetX: x,
    targetY: y,
    flashTimer: 0,
    animTime: Math.random() * 6,
    armored: Boolean(b.armored),
    isBoss: Boolean(b.boss),
    phase: 1,
    hitIds: new Set(),
  };
}

export function spawnMinion(kind: EnemyKind, x: number, y: number, floor: number): Enemy {
  return makeEnemy(kind, x, y, floor);
}

function carveRect(tiles: TileType[][], x: number, y: number, w: number, h: number): void {
  for (let ry = y; ry < y + h; ry++) {
    for (let rx = x; rx < x + w; rx++) {
      if (ry > 1 && ry < tiles.length - 1 && rx > 0 && rx < tiles[0].length - 1) {
        tiles[ry][rx] = (rx + ry) % 2 === 0 ? 'FLOOR' : 'FLOOR_ALT';
      }
    }
  }
}

function carveCorridor(tiles: TileType[][], ax: number, ay: number, bx: number, by: number): void {
  let x = Math.round(ax);
  let y = Math.round(ay);
  const tx = Math.round(bx);
  const ty = Math.round(by);
  while (x !== tx) {
    carveRect(tiles, x - 1, y - 1, 3, 3);
    x += x < tx ? 1 : -1;
  }
  while (y !== ty) {
    carveRect(tiles, x - 1, y - 1, 3, 3);
    y += y < ty ? 1 : -1;
  }
}

function applyWallFaces(tiles: TileType[][]): void {
  const rows = tiles.length;
  const cols = tiles[0].length;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (tiles[y][x] === 'VOID') {
        if (y + 1 < rows && (tiles[y + 1][x] === 'FLOOR' || tiles[y + 1][x] === 'FLOOR_ALT')) {
          tiles[y][x] = 'WALL';
        } else if (
          (y > 0 && tiles[y - 1][x].startsWith('FLOOR')) ||
          (x > 0 && tiles[y][x - 1].startsWith('FLOOR')) ||
          (x + 1 < cols && tiles[y][x + 1].startsWith('FLOOR'))
        ) {
          tiles[y][x] = 'WALL_TOP';
        }
      }
    }
  }
}

export function generateDungeonFloor(floor: number): DungeonFloor {
  const isBossFloor = floor % 3 === 0;
  const biome = getBiomeForFloor(floor);
  const cols = isBossFloor ? 26 : 38;
  const rows = isBossFloor ? 20 : 28;

  const tiles: TileType[][] = Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => 'VOID' as TileType),
  );
  const rooms: RoomRect[] = [];
  const props: WorldProp[] = [];
  const enemies: Enemy[] = [];

  if (isBossFloor) {
    // Grand symmetrical boss arena
    const startRoom: RoomRect = {
      x: 9,
      y: 14,
      w: 8,
      h: 4,
      centerX: 13,
      centerY: 16,
      kind: 'START',
      explored: true,
    };
    const arenaRoom: RoomRect = {
      x: 4,
      y: 3,
      w: 18,
      h: 10,
      centerX: 13,
      centerY: 8,
      kind: 'BOSS',
      explored: true,
    };
    rooms.push(startRoom, arenaRoom);
    carveRect(tiles, startRoom.x, startRoom.y, startRoom.w, startRoom.h);
    carveRect(tiles, arenaRoom.x, arenaRoom.y, arenaRoom.w, arenaRoom.h);
    carveCorridor(tiles, startRoom.centerX, startRoom.centerY, arenaRoom.centerX, arenaRoom.centerY);
    applyWallFaces(tiles);

    // Arena pillars / braziers & corner crates
    const corners: Array<[number, number]> = [
      [5, 4],
      [20, 4],
      [5, 11],
      [20, 11],
    ];
    for (const [cx, cy] of corners) {
      props.push({
        id: uid(),
        type: 'SCONCE',
        x: cx * TILE_SIZE,
        y: cy * TILE_SIZE,
        w: TILE_SIZE,
        h: TILE_SIZE,
        hp: 999,
        maxHp: 999,
        solid: false,
        flashTimer: 0,
        shakeTimer: 0,
      });
    }
    props.push({
      id: uid(),
      type: 'CRATE',
      x: 10 * TILE_SIZE,
      y: 15 * TILE_SIZE,
      w: TILE_SIZE,
      h: TILE_SIZE,
      hp: 20,
      maxHp: 20,
      solid: true,
      flashTimer: 0,
      shakeTimer: 0,
    });
    props.push({
      id: uid(),
      type: 'BARREL',
      x: 15 * TILE_SIZE,
      y: 15 * TILE_SIZE,
      w: TILE_SIZE,
      h: TILE_SIZE,
      hp: 20,
      maxHp: 20,
      solid: true,
      flashTimer: 0,
      shakeTimer: 0,
    });
    // Tactical explosive barrels inside boss arena flanks
    props.push({
      id: uid(),
      type: 'EXPLOSIVE_BARREL',
      x: 7 * TILE_SIZE,
      y: 8 * TILE_SIZE,
      w: TILE_SIZE,
      h: TILE_SIZE,
      hp: 15,
      maxHp: 15,
      solid: true,
      flashTimer: 0,
      shakeTimer: 0,
    });
    props.push({
      id: uid(),
      type: 'EXPLOSIVE_BARREL',
      x: 18 * TILE_SIZE,
      y: 8 * TILE_SIZE,
      w: TILE_SIZE,
      h: TILE_SIZE,
      hp: 15,
      maxHp: 15,
      solid: true,
      flashTimer: 0,
      shakeTimer: 0,
    });

    const modFloor = ((floor - 1) % 9) + 1;
    const bossKind: EnemyKind =
      modFloor <= 3 ? 'BOSS_SLIME_KING' : modFloor <= 6 ? 'BOSS_FROST_WARDEN' : 'BOSS_CINDER_COLOSSUS';
    enemies.push(makeEnemy(bossKind, arenaRoom.centerX * TILE_SIZE, arenaRoom.centerY * TILE_SIZE - 24, floor));

    const spawnX = startRoom.centerX * TILE_SIZE;
    const spawnY = startRoom.centerY * TILE_SIZE;
    props.push({
      id: uid(),
      type: 'LADDER_UP',
      x: (startRoom.centerX - 0.5) * TILE_SIZE,
      y: (startRoom.y + startRoom.h - 1.2) * TILE_SIZE,
      w: TILE_SIZE,
      h: TILE_SIZE,
      hp: 999,
      maxHp: 999,
      solid: false,
      flashTimer: 0,
      shakeTimer: 0,
    });

    return {
      floor,
      cols,
      rows,
      tiles,
      rooms,
      props,
      enemies,
      spawnX,
      spawnY,
      ladderX: arenaRoom.centerX * TILE_SIZE,
      ladderY: (arenaRoom.y + 1.8) * TILE_SIZE,
      isBossFloor: true,
      totalEnemies: enemies.length,
    };
  }

  // Standard multi-room procedural floor
  const targetRooms = 6 + Math.min(2, Math.floor(floor / 3));
  for (let attempt = 0; attempt < 90 && rooms.length < targetRooms; attempt++) {
    const w = randInt(6, 9);
    const h = randInt(5, 8);
    const x = randInt(2, cols - w - 2);
    const y = randInt(3, rows - h - 2);

    const overlaps = rooms.some(
      (r) => x < r.x + r.w + 2 && x + w + 2 > r.x && y < r.y + r.h + 2 && y + h + 2 > r.y,
    );
    if (overlaps) continue;

    rooms.push({
      x,
      y,
      w,
      h,
      centerX: x + w / 2,
      centerY: y + h / 2,
      kind: 'COMBAT',
      explored: false,
    });
    carveRect(tiles, x, y, w, h);
  }

  // Connect rooms in chain + extra loop for fluid exploration
  for (let i = 1; i < rooms.length; i++) {
    const a = rooms[i - 1];
    const b = rooms[i];
    carveCorridor(tiles, a.centerX, a.centerY, b.centerX, b.centerY);
  }
  if (rooms.length >= 4) {
    carveCorridor(tiles, rooms[0].centerX, rooms[0].centerY, rooms[rooms.length - 1].centerX, rooms[rooms.length - 1].centerY);
  }

  // Assign room roles
  rooms[0].kind = 'START';
  rooms[0].explored = true;
  let exitRoom = rooms[rooms.length - 1];
  let bestDist = 0;
  for (const r of rooms) {
    const d = Math.hypot(r.centerX - rooms[0].centerX, r.centerY - rooms[0].centerY);
    if (d > bestDist) {
      bestDist = d;
      exitRoom = r;
    }
  }
  exitRoom.kind = 'EXIT';
  const treasureRoom = rooms.find((r) => r.kind === 'COMBAT') ?? null;
  if (treasureRoom) treasureRoom.kind = 'TREASURE';

  const shrineRoom = rooms.find((r) => r.kind === 'COMBAT') ?? null;
  if (shrineRoom) shrineRoom.kind = 'SHRINE';

  if (floor >= 2) {
    const shopRoom = rooms.find((r) => r.kind === 'COMBAT') ?? null;
    if (shopRoom) shopRoom.kind = 'SHOP';
  }
  if (floor >= 2) {
    const challengeRoom = rooms.find((r) => r.kind === 'COMBAT') ?? null;
    if (challengeRoom) challengeRoom.kind = 'CHALLENGE';
  }

  applyWallFaces(tiles);

  const oreType: PropType =
    biome.id === 'MOSS_MINES'
      ? Math.random() < 0.65
        ? 'ORE_COPPER'
        : 'ORE_IRON'
      : biome.id === 'FROST_CAVERN'
      ? Math.random() < 0.65
        ? 'ORE_FROST'
        : 'ORE_IRON'
      : Math.random() < 0.72
      ? 'ORE_EMBER'
      : 'ORE_GOLD';

  const slimeKind: EnemyKind =
    biome.id === 'MOSS_MINES'
      ? 'SLIME_GREEN'
      : biome.id === 'FROST_CAVERN'
      ? 'SLIME_FROST'
      : 'SLIME_MAGMA';

  const occupied = new Set<string>();
  const key = (tx: number, ty: number) => `${tx},${ty}`;

  for (const room of rooms) {
    // Wall torch sconces on corners
    const sconceSpots: Array<[number, number]> = [
      [room.x, room.y],
      [room.x + room.w - 1, room.y],
    ];
    for (const [sx, sy] of sconceSpots) {
      props.push({
        id: uid(),
        type: 'SCONCE',
        x: sx * TILE_SIZE,
        y: sy * TILE_SIZE,
        w: TILE_SIZE,
        h: TILE_SIZE,
        hp: 999,
        maxHp: 999,
        solid: false,
        flashTimer: 0,
        shakeTimer: 0,
      });
      occupied.add(key(sx, sy));
    }

    if (room.kind === 'START') {
      props.push({
        id: uid(),
        type: 'LADDER_UP',
        x: (room.centerX - 0.5) * TILE_SIZE,
        y: (room.y + 0.2) * TILE_SIZE,
        w: TILE_SIZE,
        h: TILE_SIZE,
        hp: 999,
        maxHp: 999,
        solid: false,
        flashTimer: 0,
        shakeTimer: 0,
      });
      continue;
    }

    if (room.kind === 'SHRINE') {
      props.push({
        id: uid(),
        type: 'BOON_SHRINE',
        x: (room.centerX - 0.5) * TILE_SIZE,
        y: (room.centerY - 0.5) * TILE_SIZE,
        w: TILE_SIZE,
        h: TILE_SIZE,
        hp: 999,
        maxHp: 999,
        solid: true,
        flashTimer: 0,
        shakeTimer: 0,
        used: false,
      });
      occupied.add(key(Math.floor(room.centerX), Math.floor(room.centerY)));
      continue;
    }

    if (room.kind === 'SHOP') {
      props.push({
        id: uid(),
        type: 'PEDDLER',
        x: (room.centerX - 0.8) * TILE_SIZE,
        y: (room.centerY - 0.5) * TILE_SIZE,
        w: TILE_SIZE,
        h: TILE_SIZE,
        hp: 999,
        maxHp: 999,
        solid: true,
        flashTimer: 0,
        shakeTimer: 0,
      });
      props.push({
        id: uid(),
        type: 'CRYSTAL_HEAL',
        x: (room.centerX + 0.9) * TILE_SIZE,
        y: (room.centerY - 0.5) * TILE_SIZE,
        w: TILE_SIZE,
        h: TILE_SIZE,
        hp: 999,
        maxHp: 999,
        solid: true,
        flashTimer: 0,
        shakeTimer: 0,
        used: false,
      });
      if (floor >= 2) {
        props.push({
          id: uid(),
          type: 'CURSED_ALTAR',
          x: (room.x + 1.1) * TILE_SIZE,
          y: (room.y + room.h - 1.7) * TILE_SIZE,
          w: TILE_SIZE,
          h: TILE_SIZE,
          hp: 999,
          maxHp: 999,
          solid: true,
          flashTimer: 0,
          shakeTimer: 0,
          used: false,
        });
      }
      continue;
    }

    if (room.kind === 'CHALLENGE') {
      props.push({
        id: uid(),
        type: 'TRIAL_ALTAR',
        x: (room.centerX - 0.5) * TILE_SIZE,
        y: (room.centerY - 0.5) * TILE_SIZE,
        w: TILE_SIZE,
        h: TILE_SIZE,
        hp: 999,
        maxHp: 999,
        solid: true,
        flashTimer: 0,
        shakeTimer: 0,
        used: false,
      });
      props.push({
        id: uid(),
        type: 'EXPLOSIVE_BARREL',
        x: (room.x + 1.2) * TILE_SIZE,
        y: (room.y + 1.2) * TILE_SIZE,
        w: TILE_SIZE,
        h: TILE_SIZE,
        hp: 16,
        maxHp: 16,
        solid: true,
        flashTimer: 0,
        shakeTimer: 0,
      });
      props.push({
        id: uid(),
        type: 'EXPLOSIVE_BARREL',
        x: (room.x + room.w - 2.2) * TILE_SIZE,
        y: (room.y + room.h - 2.2) * TILE_SIZE,
        w: TILE_SIZE,
        h: TILE_SIZE,
        hp: 16,
        maxHp: 16,
        solid: true,
        flashTimer: 0,
        shakeTimer: 0,
      });
      continue;
    }

    // Treasure chest room
    if (room.kind === 'TREASURE') {
      props.push({
        id: uid(),
        type: 'CHEST',
        x: (room.centerX - 0.5) * TILE_SIZE,
        y: (room.centerY - 0.5) * TILE_SIZE,
        w: TILE_SIZE,
        h: TILE_SIZE,
        hp: 999,
        maxHp: 999,
        solid: true,
        flashTimer: 0,
        shakeTimer: 0,
      });
      occupied.add(key(Math.floor(room.centerX), Math.floor(room.centerY)));
    }

    // Scatter breakables, explosive barrels, and ore nodes around edges
    const propCount = randInt(2, 5);
    for (let i = 0; i < propCount; i++) {
      const px = randInt(room.x + 1, room.x + room.w - 2);
      const py = randInt(room.y + 1, room.y + room.h - 2);
      if (occupied.has(key(px, py))) continue;
      if (Math.hypot(px - room.centerX, py - room.centerY) < 1.2) continue;
      occupied.add(key(px, py));

      const roll = Math.random();
      const type: PropType =
        roll < 0.34
          ? oreType
          : roll < 0.52
          ? 'CRATE'
          : roll < 0.68
          ? 'BARREL'
          : roll < 0.84
          ? 'EXPLOSIVE_BARREL'
          : 'BOULDER';

      props.push({
        id: uid(),
        type,
        x: px * TILE_SIZE,
        y: py * TILE_SIZE,
        w: TILE_SIZE,
        h: TILE_SIZE,
        hp: type.startsWith('ORE') ? 40 : type === 'BOULDER' ? 50 : type === 'EXPLOSIVE_BARREL' ? 16 : 22,
        maxHp: type.startsWith('ORE') ? 40 : type === 'BOULDER' ? 50 : type === 'EXPLOSIVE_BARREL' ? 16 : 22,
        solid: true,
        flashTimer: 0,
        shakeTimer: 0,
      });
    }

    // Add spike trap hazard in combat/exit rooms (max 1-2 per room)
    if ((room.kind === 'COMBAT' || room.kind === 'EXIT') && Math.random() < 0.72) {
      const tx = Math.floor(room.centerX + (Math.random() < 0.5 ? -1 : 1));
      const ty = Math.floor(room.centerY);
      if (!occupied.has(key(tx, ty))) {
        occupied.add(key(tx, ty));
        props.push({
          id: uid(),
          type: 'SPIKE_TRAP',
          x: tx * TILE_SIZE,
          y: ty * TILE_SIZE,
          w: TILE_SIZE,
          h: TILE_SIZE,
          hp: 999,
          maxHp: 999,
          solid: false,
          flashTimer: 0,
          shakeTimer: 0,
          trapPhase: Math.random() * 3.0,
        });
      }
    }

    // Populate enemies
    const enemyCount =
      room.kind === 'EXIT'
        ? randInt(3, 4)
        : room.kind === 'TREASURE'
        ? randInt(2, 3)
        : randInt(2, 4);

    for (let i = 0; i < enemyCount; i++) {
      const ex = (room.x + 1.2 + Math.random() * (room.w - 2.4)) * TILE_SIZE;
      const ey = (room.y + 1.2 + Math.random() * (room.h - 2.4)) * TILE_SIZE;
      const roll = Math.random();
      let kind: EnemyKind = slimeKind;
      if (roll < 0.34) kind = slimeKind;
      else if (roll < 0.54) kind = 'BAT';
      else if (roll < 0.72) kind = 'ROCK_CRAB';
      else if (roll < 0.88) kind = 'ARCHER';
      else kind = 'SHAMAN';

      enemies.push(makeEnemy(kind, ex, ey, floor));
    }
  }

  return {
    floor,
    cols,
    rows,
    tiles,
    rooms,
    props,
    enemies,
    spawnX: rooms[0].centerX * TILE_SIZE,
    spawnY: rooms[0].centerY * TILE_SIZE,
    ladderX: exitRoom.centerX * TILE_SIZE,
    ladderY: exitRoom.centerY * TILE_SIZE,
    isBossFloor: false,
    totalEnemies: enemies.length,
  };
}
