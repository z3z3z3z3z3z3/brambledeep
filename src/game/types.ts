export type GameMode = 'TITLE' | 'VILLAGE' | 'DUNGEON' | 'PAUSED' | 'GAME_OVER' | 'VICTORY';

export type ActiveModal =
  | null
  | 'BLACKSMITH'
  | 'GARDEN'
  | 'ELEVATOR'
  | 'LEVEL_UP'
  | 'CONTROLS'
  | 'BOUNTY'
  | 'BOON_SHRINE'
  | 'PEDDLER'
  | 'CURSED_ALTAR';

export type BiomeId = 'MOSS_MINES' | 'FROST_CAVERN' | 'EMBER_CORE';

export type ToolSlot = 0 | 1 | 2 | 3 | 4;
// 0: Sword, 1: Bow, 2: Bomb, 3: Tonic, 4: Pickaxe

export type TileType =
  | 'VOID'
  | 'FLOOR'
  | 'FLOOR_ALT'
  | 'WALL'
  | 'WALL_TOP'
  | 'GRASS'
  | 'GRASS_ALT'
  | 'DIRT_PATH'
  | 'WATER'
  | 'BRIDGE'
  | 'GARDEN_SOIL'
  | 'FLOOR_WOOD';

export type PropType =
  | 'CRATE'
  | 'BARREL'
  | 'EXPLOSIVE_BARREL'
  | 'SPIKE_TRAP'
  | 'CRYSTAL_HEAL'
  | 'BOON_SHRINE'
  | 'TRIAL_ALTAR'
  | 'PEDDLER'
  | 'CURSED_ALTAR'
  | 'ORE_COPPER'
  | 'ORE_IRON'
  | 'ORE_FROST'
  | 'ORE_EMBER'
  | 'ORE_GOLD'
  | 'BOULDER'
  | 'CHEST'
  | 'CHEST_OPEN'
  | 'LADDER_DOWN'
  | 'LADDER_UP'
  | 'SCONCE'
  | 'CAMPFIRE'
  | 'TREE'
  | 'BUSH'
  | 'FLOWERS'
  | 'COTTAGE'
  | 'ANVIL'
  | 'MINE_ENTRANCE'
  | 'TRAINING_DUMMY'
  | 'FENCE'
  | 'WELL'
  | 'SIGN'
  | 'GARDEN_PLOT'
  | 'NPC_BLACKSMITH'
  | 'NPC_HERBALIST'
  | 'NPC_FOREMAN';

export type EnemyKind =
  | 'SLIME_GREEN'
  | 'SLIME_FROST'
  | 'SLIME_MAGMA'
  | 'BAT'
  | 'ROCK_CRAB'
  | 'ARCHER'
  | 'SHAMAN'
  | 'BOSS_SLIME_KING'
  | 'BOSS_FROST_WARDEN'
  | 'BOSS_CINDER_COLOSSUS';

export type CropId = 'SUNBERRY' | 'IRONROOT' | 'GLOWCAP';

export type NpcRole = 'BLACKSMITH' | 'HERBALIST' | 'FOREMAN';

export type BountyKind = 'SLAY_ENEMIES' | 'MINE_ORES' | 'CLEAR_FLOORS' | 'DEFEAT_BOSS';

export interface BountyState {
  id: string;
  kind: BountyKind;
  title: string;
  desc: string;
  npc: NpcRole;
  target: number;
  progress: number;
  rewardGold: number;
  rewardLabel: string;
  rewardOreType?: 'oreCopper' | 'oreIron' | 'oreFrost' | 'oreEmber';
  rewardOreCount?: number;
  rewardPotions?: number;
  rewardBombs?: number;
  claimed: boolean;
}

export interface RelicDef {
  id: string;
  name: string;
  desc: string;
  effectLabel: string;
  goldCost: number;
  oreType: 'oreCopper' | 'oreIron' | 'oreFrost' | 'oreEmber';
  oreLabel: string;
  oreCost: number;
  accent: string;
}

export interface CropPlot {
  index: number;
  cropId: CropId | null;
  growth: number; // 0..1
  ready: boolean;
}

export interface SaveData {
  day: number;
  gold: number;
  oreCopper: number;
  oreIron: number;
  oreFrost: number;
  oreEmber: number;
  potions: number;
  bombs: number;
  swordTier: number;
  armorTier: number;
  bootsTier: number;
  pickaxeTier: number;
  level: number;
  xp: number;
  bestFloor: number;
  totalKills: number;
  unlockedCheckpoints: number[];
  plots: CropPlot[];
  buffAttackFloors: number;
  buffSpeedFloors: number;
  perks: string[];
  bossesDefeated: string[];
  relicsOwned: string[];
  equippedRelics: string[];
  bounties: BountyState[];
  endlessUnlocked: boolean;
}

export interface RoomRect {
  x: number;
  y: number;
  w: number;
  h: number;
  centerX: number;
  centerY: number;
  kind: 'START' | 'COMBAT' | 'TREASURE' | 'BOSS' | 'EXIT' | 'SHRINE' | 'CHALLENGE' | 'SHOP';
  explored: boolean;
}

export interface WorldProp {
  id: number;
  type: PropType;
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  solid: boolean;
  flashTimer: number;
  shakeTimer: number;
  plotIndex?: number;
  label?: string;
  used?: boolean;
  trapPhase?: number;
}

export interface Enemy {
  id: number;
  kind: EnemyKind;
  name: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  damage: number;
  speed: number;
  xpValue: number;
  goldValue: number;
  state: 'IDLE' | 'CHASE' | 'TELEGRAPH' | 'ATTACK' | 'COOLDOWN' | 'STUNNED';
  stateTimer: number;
  attackAngle: number;
  targetX: number;
  targetY: number;
  flashTimer: number;
  animTime: number;
  armored: boolean;
  isBoss: boolean;
  phase: number;
  splitDone?: boolean;
  chillTimer?: number;
  burnTimer?: number;
  burnTickTimer?: number;
  burnDmg?: number;
  spiralAngle?: number;
  hitIds: Set<number>;
}

export interface Projectile {
  id: number;
  fromPlayer: boolean;
  kind: 'ARROW' | 'BONE' | 'FROST_SHARD' | 'FIRE_ORB' | 'SHOCKWAVE' | 'CRESCENT_WAVE' | 'ICE_LANCE';
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  life: number;
  maxLife: number;
  pierce: number;
  color: string;
  hitIds: Set<number>;
}

export interface BombEntity {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  z: number;
  vz: number;
  fuse: number;
  maxFuse: number;
  radius: number;
  damage: number;
}

export interface HazardZone {
  id: number;
  x: number;
  y: number;
  radius: number;
  timer: number;
  duration: number;
  damage: number;
  color: string;
  triggered: boolean;
  kind?: 'BURST' | 'BLIZZARD' | 'METEOR';
  tickTimer?: number;
}

export interface LootDrop {
  id: number;
  kind: 'GOLD' | 'XP' | 'HEART' | 'POTION' | 'BOMB' | 'ORE_COPPER' | 'ORE_IRON' | 'ORE_FROST' | 'ORE_EMBER';
  x: number;
  y: number;
  vx: number;
  vy: number;
  z: number;
  vz: number;
  value: number;
  life: number;
  bobOffset: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  z: number;
  vz: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  gravity: number;
  kind: 'SQUARE' | 'RING' | 'SPARK' | 'LEAF';
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  scale: number;
  life: number;
  maxLife: number;
}

export interface SlashEffect {
  x: number;
  y: number;
  angle: number;
  arc: number;
  range: number;
  timer: number;
  duration: number;
  color: string;
  coreColor: string;
  comboStep: number;
  spin?: boolean;
}

export interface Afterimage {
  x: number;
  y: number;
  dir: number;
  life: number;
  maxLife: number;
}

export interface PerkDef {
  id: string;
  name: string;
  desc: string;
  statHint: string;
  accent: string;
}

export type BoonPatron = 'Stormheart' | 'Cinderforge' | 'Glaciervein';

export interface BoonDef {
  id: string;
  patron: BoonPatron;
  name: string;
  desc: string;
  statHint: string;
  accent: string;
}

export interface CursedPactDef {
  id: string;
  name: string;
  upside: string;
  downside: string;
  accent: string;
}

export interface PeddlerOffer {
  id: string;
  kind: 'TONIC' | 'BOMB' | 'MAX_HP' | 'BOON' | 'REFILL';
  name: string;
  desc: string;
  costGold: number;
  sold: boolean;
  accent: string;
}

export interface EnemyDeathGhost {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  z: number;
  vz: number;
  rotY: number;
  rotVel: number;
  spinX: number;
  life: number;
  maxLife: number;
}

export interface LightningArc {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface NpcBanterCallout {
  role: NpcRole;
  name: string;
  text: string;
  x: number;
  y: number;
  accent: string;
}

export interface DummyDpsInfo {
  dps: number;
  lastHit: number;
  maxCrit: number;
  active: boolean;
}

export interface RunStats {
  floor: number;
  kills: number;
  goldEarned: number;
  oresEarned: number;
  bossesSlain: number;
  bestCombo: number;
}

export interface BossHudInfo {
  kind: EnemyKind;
  name: string;
  hp: number;
  maxHp: number;
  phase: number;
}

export interface BossIntroInfo {
  kind: EnemyKind;
  name: string;
  subtitle: string;
  floor: number;
}

export interface HudSnapshot {
  mode: GameMode;
  activeModal: ActiveModal;
  hasSave: boolean;
  muted: boolean;
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  level: number;
  xp: number;
  xpToNext: number;
  day: number;
  gold: number;
  oreCopper: number;
  oreIron: number;
  oreFrost: number;
  oreEmber: number;
  potions: number;
  bombs: number;
  selectedSlot: ToolSlot;
  floor: number;
  biomeName: string;
  isBossFloor: boolean;
  enemiesRemaining: number;
  totalFloorEnemies: number;
  ladderOpen: boolean;
  spinCooldownPct: number;
  dashCooldownPct: number;
  interactPrompt: string | null;
  toast: string | null;
  boss: BossHudInfo | null;
  bossIntro: BossIntroInfo | null;
  weaponName: string;
  weaponElement: string | null;
  swordTier: number;
  armorTier: number;
  bootsTier: number;
  pickaxeTier: number;
  bestFloor: number;
  totalKills: number;
  unlockedCheckpoints: number[];
  plots: CropPlot[];
  buffAttackFloors: number;
  buffSpeedFloors: number;
  perks: string[];
  perkChoices: PerkDef[];
  runBoons: string[];
  boonChoices: BoonDef[];
  cursedPacts: string[];
  cursedChoices: CursedPactDef[];
  peddlerOffers: PeddlerOffer[];
  challengeActive: boolean;
  challengeWave: number;
  relicsOwned: string[];
  equippedRelics: string[];
  bounties: BountyState[];
  activeNpcRole: NpcRole | null;
  npcBanterLine: string;
  dummyDps: DummyDpsInfo;
  endlessUnlocked: boolean;
  runStats: RunStats;
  comboCount: number;
}
