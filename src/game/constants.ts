import { BiomeId, CropId, PerkDef, SaveData } from './types';

export const TILE_SIZE = 48; // 16px art scaled 3x

export interface BiomePalette {
  id: BiomeId;
  name: string;
  floorA: string;
  floorB: string;
  floorSpeck: string;
  wallTop: string;
  wallEdge: string;
  wallFace: string;
  wallCrack: string;
  accent: string;
  ambientDarkness: string;
  lightColor: string;
  particleColor: string;
}

export const BIOMES: Record<BiomeId, BiomePalette> = {
  MOSS_MINES: {
    id: 'MOSS_MINES',
    name: 'Mossy Mines',
    floorA: '#4a4338',
    floorB: '#413b31',
    floorSpeck: '#5c6b43',
    wallTop: '#241d18',
    wallEdge: '#5e5043',
    wallFace: '#3e332b',
    wallCrack: '#292019',
    accent: '#7ea654',
    ambientDarkness: 'rgba(18, 12, 8, 0.34)',
    lightColor: 'rgba(255, 196, 112, 0.30)',
    particleColor: '#d9c496',
  },
  FROST_CAVERN: {
    id: 'FROST_CAVERN',
    name: 'Frost Cavern',
    floorA: '#33485c',
    floorB: '#2b3e50',
    floorSpeck: '#6ba8c7',
    wallTop: '#16212c',
    wallEdge: '#5f87a6',
    wallFace: '#2c4257',
    wallCrack: '#1b2c3b',
    accent: '#7dd3fc',
    ambientDarkness: 'rgba(10, 20, 34, 0.38)',
    lightColor: 'rgba(148, 220, 255, 0.32)',
    particleColor: '#d6f2ff',
  },
  EMBER_CORE: {
    id: 'EMBER_CORE',
    name: 'Ember Core',
    floorA: '#422c28',
    floorB: '#382421',
    floorSpeck: '#b84b2a',
    wallTop: '#1a100e',
    wallEdge: '#804538',
    wallFace: '#4d261f',
    wallCrack: '#2b130f',
    accent: '#f97316',
    ambientDarkness: 'rgba(24, 9, 6, 0.36)',
    lightColor: 'rgba(255, 146, 72, 0.34)',
    particleColor: '#ffb36b',
  },
};

export function getBiomeForFloor(floor: number): BiomePalette {
  if (floor <= 3) return BIOMES.MOSS_MINES;
  if (floor <= 6) return BIOMES.FROST_CAVERN;
  return BIOMES.EMBER_CORE;
}

export interface UpgradeTier {
  tier: number;
  name: string;
  statLabel: string;
  value: number;
  goldCost: number;
  oreType?: 'oreCopper' | 'oreIron' | 'oreFrost' | 'oreEmber';
  oreLabel?: string;
  oreCost?: number;
  bladeColor?: string;
}

export const SWORD_TIERS: UpgradeTier[] = [
  { tier: 0, name: 'Rusty Blade', statLabel: '16 DMG', value: 16, goldCost: 0, bladeColor: '#b59d84' },
  { tier: 1, name: 'Copper Claymore', statLabel: '24 DMG', value: 24, goldCost: 80, oreType: 'oreCopper', oreLabel: 'Copper', oreCost: 4, bladeColor: '#e08b4f' },
  { tier: 2, name: 'Iron Broadsword', statLabel: '34 DMG', value: 34, goldCost: 170, oreType: 'oreIron', oreLabel: 'Iron', oreCost: 5, bladeColor: '#d0d9e0' },
  { tier: 3, name: 'Frostbite Edge', statLabel: '48 DMG', value: 48, goldCost: 300, oreType: 'oreFrost', oreLabel: 'Frost', oreCost: 5, bladeColor: '#8ee4ff' },
  { tier: 4, name: 'Ember Katana', statLabel: '64 DMG', value: 64, goldCost: 480, oreType: 'oreEmber', oreLabel: 'Ember', oreCost: 6, bladeColor: '#ff964d' },
  { tier: 5, name: 'Starforge Blade', statLabel: '86 DMG', value: 86, goldCost: 750, oreType: 'oreEmber', oreLabel: 'Ember', oreCost: 10, bladeColor: '#ffe57f' },
];

export const ARMOR_TIERS: UpgradeTier[] = [
  { tier: 0, name: 'Farm Tunic', statLabel: '100 Max HP', value: 100, goldCost: 0 },
  { tier: 1, name: 'Leather Vest', statLabel: '130 Max HP', value: 130, goldCost: 75, oreType: 'oreCopper', oreLabel: 'Copper', oreCost: 3 },
  { tier: 2, name: 'Iron Mail', statLabel: '165 Max HP', value: 165, goldCost: 160, oreType: 'oreIron', oreLabel: 'Iron', oreCost: 4 },
  { tier: 3, name: 'Glacial Plate', statLabel: '210 Max HP', value: 210, goldCost: 290, oreType: 'oreFrost', oreLabel: 'Frost', oreCost: 5 },
  { tier: 4, name: 'Basalt Aegis', statLabel: '265 Max HP', value: 265, goldCost: 460, oreType: 'oreEmber', oreLabel: 'Ember', oreCost: 6 },
];

export const BOOTS_TIERS: UpgradeTier[] = [
  { tier: 0, name: 'Worn Boots', statLabel: 'Base Speed', value: 205, goldCost: 0 },
  { tier: 1, name: 'Trail Runners', statLabel: '+12% Speed', value: 228, goldCost: 70, oreType: 'oreCopper', oreLabel: 'Copper', oreCost: 2 },
  { tier: 2, name: 'Miner Greaves', statLabel: '+22% Speed', value: 248, goldCost: 150, oreType: 'oreIron', oreLabel: 'Iron', oreCost: 3 },
  { tier: 3, name: 'Windstep Boots', statLabel: '+32% Speed', value: 268, goldCost: 280, oreType: 'oreFrost', oreLabel: 'Frost', oreCost: 4 },
];

export const PICKAXE_TIERS: UpgradeTier[] = [
  { tier: 0, name: 'Old Pickaxe', statLabel: '20 Ore DMG', value: 20, goldCost: 0 },
  { tier: 1, name: 'Copper Pick', statLabel: '35 Ore DMG', value: 35, goldCost: 65, oreType: 'oreCopper', oreLabel: 'Copper', oreCost: 3 },
  { tier: 2, name: 'Steel Pick', statLabel: '55 Ore DMG', value: 55, goldCost: 145, oreType: 'oreIron', oreLabel: 'Iron', oreCost: 4 },
  { tier: 3, name: 'Crystal Pick', statLabel: '80 Ore DMG', value: 80, goldCost: 260, oreType: 'oreFrost', oreLabel: 'Frost', oreCost: 4 },
];

export interface CropDef {
  id: CropId;
  name: string;
  seedCost: number;
  rewardLabel: string;
  color: string;
  leafColor: string;
  desc: string;
}

export const CROPS: Record<CropId, CropDef> = {
  SUNBERRY: {
    id: 'SUNBERRY',
    name: 'Sunberry',
    seedCost: 25,
    rewardLabel: '+2 Berry Tonics',
    color: '#e65345',
    leafColor: '#5fa64e',
    desc: 'Grows each time you clear a floor or sleep.',
  },
  IRONROOT: {
    id: 'IRONROOT',
    name: 'Ironroot',
    seedCost: 40,
    rewardLabel: '+25% DMG (3 floors)',
    color: '#d9984e',
    leafColor: '#4f8545',
    desc: 'Hearty root brewed into a strength tonic.',
  },
  GLOWCAP: {
    id: 'GLOWCAP',
    name: 'Glowcap',
    seedCost: 45,
    rewardLabel: '+2 Bombs & +20% SPD',
    color: '#6ec4e8',
    leafColor: '#457a7d',
    desc: 'Cave mushroom crackling with spark energy.',
  },
};

export const PERK_POOL: PerkDef[] = [
  { id: 'vampiric', name: 'Vampiric Edge', desc: 'Heal 4 HP on every enemy slain.', statHint: '+4 HP / kill', accent: '#dc4c4c' },
  { id: 'crit_surge', name: 'Keen Strike', desc: 'Critical chance +12% and harder crits.', statHint: '+12% Crit', accent: '#f0b43c' },
  { id: 'swift_step', name: 'Fleet Foot', desc: 'Move 12% faster and dash recovers sooner.', statHint: '+12% Speed', accent: '#5db874' },
  { id: 'iron_skin', name: 'Iron Skin', desc: 'Gain +25 Max HP and heal immediately.', statHint: '+25 Max HP', accent: '#6fa4c4' },
  { id: 'twin_volley', name: 'Twin Volley', desc: 'Bow fires an extra angled arrow.', statHint: '+1 Arrow', accent: '#d98a4a' },
  { id: 'blast_radius', name: 'Powder Keg', desc: 'Bombs deal +45% damage in a wider blast.', statHint: '+45% Bomb', accent: '#e8663a' },
  { id: 'lucky_prospect', name: 'Lucky Prospect', desc: 'Enemies drop +35% more Gold coins.', statHint: '+35% Gold', accent: '#f2c94c' },
  { id: 'whirlwind_fury', name: 'Whirlwind Fury', desc: 'Spin attack hits harder with 30% lower cooldown.', statHint: '-30% Spin CD', accent: '#8e8be8' },
  { id: 'deep_breath', name: 'Second Wind', desc: 'Stamina regenerates 40% faster.', statHint: '+40% Stamina', accent: '#6ec4a7' },
];

export const INITIAL_SAVE: SaveData = {
  day: 1,
  gold: 60,
  oreCopper: 0,
  oreIron: 0,
  oreFrost: 0,
  oreEmber: 0,
  potions: 2,
  bombs: 3,
  swordTier: 0,
  armorTier: 0,
  bootsTier: 0,
  pickaxeTier: 0,
  level: 1,
  xp: 0,
  bestFloor: 0,
  totalKills: 0,
  unlockedCheckpoints: [1],
  plots: [
    { index: 0, cropId: 'SUNBERRY', growth: 1, ready: true },
    { index: 1, cropId: 'IRONROOT', growth: 0.5, ready: false },
    { index: 2, cropId: null, growth: 0, ready: false },
    { index: 3, cropId: null, growth: 0, ready: false },
  ],
  buffAttackFloors: 0,
  buffSpeedFloors: 0,
  perks: [],
  bossesDefeated: [],
};

export function xpForLevel(level: number): number {
  return 70 + (level - 1) * 55;
}
