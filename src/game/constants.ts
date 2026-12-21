import { BiomeId, BoonDef, BountyState, CropId, CursedPactDef, NpcRole, PeddlerOffer, PerkDef, RelicDef, SaveData } from './types';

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
    floorA: '#2f2b27',
    floorB: '#282420',
    floorSpeck: '#3f4931',
    wallTop: '#100e0d',
    wallEdge: '#423a33',
    wallFace: '#27221d',
    wallCrack: '#161310',
    accent: '#6a8a48',
    ambientDarkness: 'rgba(8, 7, 6, 0.56)',
    lightColor: 'rgba(255, 184, 96, 0.28)',
    particleColor: '#bfa984',
  },
  FROST_CAVERN: {
    id: 'FROST_CAVERN',
    name: 'Frost Cavern',
    floorA: '#212d38',
    floorB: '#1c2630',
    floorSpeck: '#3c5d73',
    wallTop: '#0b1016',
    wallEdge: '#3e5466',
    wallFace: '#1c2733',
    wallCrack: '#10171f',
    accent: '#63b3d6',
    ambientDarkness: 'rgba(6, 11, 18, 0.6)',
    lightColor: 'rgba(136, 204, 240, 0.28)',
    particleColor: '#a8cbe0',
  },
  EMBER_CORE: {
    id: 'EMBER_CORE',
    name: 'Ember Core',
    floorA: '#291c19',
    floorB: '#221714',
    floorSpeck: '#6e2e1b',
    wallTop: '#0e0807',
    wallEdge: '#522c23',
    wallFace: '#2b1612',
    wallCrack: '#160a08',
    accent: '#d9611e',
    ambientDarkness: 'rgba(12, 5, 4, 0.58)',
    lightColor: 'rgba(255, 134, 62, 0.30)',
    particleColor: '#d98c54',
  },
};

export function getBiomeForFloor(floor: number): BiomePalette {
  const mod = ((Math.max(1, floor) - 1) % 9) + 1;
  if (mod <= 3) return BIOMES.MOSS_MINES;
  if (mod <= 6) return BIOMES.FROST_CAVERN;
  return BIOMES.EMBER_CORE;
}

export function getFloorDisplayName(floor: number): string {
  const b = getBiomeForFloor(floor);
  return floor >= 10 ? `Endless Abyss · ${b.name}` : b.name;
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
  elementTag?: string;
}

export const SWORD_TIERS: UpgradeTier[] = [
  { tier: 0, name: 'Rusty Blade', statLabel: '16 DMG', value: 16, goldCost: 0, bladeColor: '#b59d84' },
  { tier: 1, name: 'Copper Claymore', statLabel: '24 DMG', value: 24, goldCost: 80, oreType: 'oreCopper', oreLabel: 'Copper', oreCost: 4, bladeColor: '#e08b4f' },
  { tier: 2, name: 'Iron Broadsword', statLabel: '34 DMG', value: 34, goldCost: 170, oreType: 'oreIron', oreLabel: 'Iron', oreCost: 5, bladeColor: '#d0d9e0' },
  { tier: 3, name: 'Frostbite Edge', statLabel: '48 DMG · Chill', value: 48, goldCost: 300, oreType: 'oreFrost', oreLabel: 'Frost', oreCost: 5, bladeColor: '#8ee4ff', elementTag: 'Frost Chill' },
  { tier: 4, name: 'Ember Katana', statLabel: '64 DMG · Burn', value: 64, goldCost: 480, oreType: 'oreEmber', oreLabel: 'Ember', oreCost: 6, bladeColor: '#ff964d', elementTag: 'Ember Burn' },
  { tier: 5, name: 'Starforge Blade', statLabel: '86 DMG · Wave', value: 86, goldCost: 750, oreType: 'oreEmber', oreLabel: 'Ember', oreCost: 10, bladeColor: '#ffe57f', elementTag: 'Starforge Wave' },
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

export const RELICS: RelicDef[] = [
  {
    id: 'magnet_lodestone',
    name: 'Magnet Lodestone',
    desc: 'Pulls drops from twice as far and boosts Gold gains by 20%.',
    effectLabel: '2× Magnet · +20% Gold',
    goldCost: 130,
    oreType: 'oreCopper',
    oreLabel: 'Copper',
    oreCost: 4,
    accent: '#f2c94c',
  },
  {
    id: 'stormstep_band',
    name: 'Stormstep Band',
    desc: 'Dashing unleashes crackling lightning bolts that zap nearby foes.',
    effectLabel: 'Lightning Dash',
    goldCost: 190,
    oreType: 'oreIron',
    oreLabel: 'Iron',
    oreCost: 3,
    accent: '#7ce0ff',
  },
  {
    id: 'frostguard_charm',
    name: 'Frostguard Charm',
    desc: 'Reduces incoming damage by 18% and chills attackers on contact.',
    effectLabel: '-18% DMG Taken · Chill',
    goldCost: 260,
    oreType: 'oreFrost',
    oreLabel: 'Frost',
    oreCost: 4,
    accent: '#8ee4ff',
  },
  {
    id: 'bloodruby_sigil',
    name: 'Bloodruby Sigil',
    desc: 'Critical strikes restore +4 HP and deal +15% bonus crit impact.',
    effectLabel: '+4 HP / Crit',
    goldCost: 330,
    oreType: 'oreEmber',
    oreLabel: 'Ember',
    oreCost: 4,
    accent: '#ff6b5b',
  },
];

export const CAMP_NPCS: Record<
  NpcRole,
  { name: string; title: string; greeting: string; accent: string }
> = {
  BLACKSMITH: {
    name: 'Garrick',
    title: 'Master Forgesmith',
    greeting: 'Bring back ore from the deep veins and I will temper your steel—and bind relics too.',
    accent: '#ff9c47',
  },
  HERBALIST: {
    name: 'Rowan',
    title: 'Camp Herbalist',
    greeting: 'Sunberries soothe bruised ribs, and Ironroot steeps courage right into the blade.',
    accent: '#8ed15e',
  },
  FOREMAN: {
    name: 'Maren',
    title: 'Delve Foreman',
    greeting: 'Watch the floor telegraphs below Floor 3. Claim your bounty slips once the mine is swept!',
    accent: '#7ce0ff',
  },
};

export const BOUNTY_POOL: Array<Omit<BountyState, 'progress' | 'claimed'>> = [
  {
    id: 'bounty_slime_sweep',
    kind: 'SLAY_ENEMIES',
    title: 'Cavern Sweep',
    desc: 'Defeat 12 dungeon foes on any floor.',
    npc: 'FOREMAN',
    target: 12,
    rewardGold: 95,
    rewardLabel: '+95g & +2 Iron',
    rewardOreType: 'oreIron',
    rewardOreCount: 2,
  },
  {
    id: 'bounty_ore_haul',
    kind: 'MINE_ORES',
    title: 'Ore Requisition',
    desc: 'Break 6 glowing ore veins underground.',
    npc: 'BLACKSMITH',
    target: 6,
    rewardGold: 85,
    rewardLabel: '+85g & +2 Bombs',
    rewardBombs: 2,
  },
  {
    id: 'bounty_deep_delve',
    kind: 'CLEAR_FLOORS',
    title: 'Herbalist Expedition',
    desc: 'Descend 2 floors deeper in the mines.',
    npc: 'HERBALIST',
    target: 2,
    rewardGold: 110,
    rewardLabel: '+110g & +2 Tonics',
    rewardPotions: 2,
  },
  {
    id: 'bounty_boss_hunt',
    kind: 'DEFEAT_BOSS',
    title: 'Warden Bounty',
    desc: 'Vanquish a Guardian Boss in a boss chamber.',
    npc: 'FOREMAN',
    target: 1,
    rewardGold: 220,
    rewardLabel: '+220g & +3 Frost Ore',
    rewardOreType: 'oreFrost',
    rewardOreCount: 3,
  },
  {
    id: 'bounty_ember_forge',
    kind: 'SLAY_ENEMIES',
    title: 'Steel Temper Test',
    desc: 'Defeat 18 foes to prove your tempered edge.',
    npc: 'BLACKSMITH',
    target: 18,
    rewardGold: 145,
    rewardLabel: '+145g & +2 Ember Ore',
    rewardOreType: 'oreEmber',
    rewardOreCount: 2,
  },
];

export function createInitialBounties(): BountyState[] {
  return BOUNTY_POOL.slice(0, 3).map((b) => ({
    ...b,
    progress: 0,
    claimed: false,
  }));
}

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
  relicsOwned: [],
  equippedRelics: [],
  bounties: createInitialBounties(),
  endlessUnlocked: false,
};

export const BOON_POOL: BoonDef[] = [
  {
    id: 'storm_chain',
    patron: 'Stormheart',
    name: 'Tempest Edge',
    desc: 'Sword hits arc crackling lightning to up to 2 nearby foes.',
    statHint: 'Chain Zap',
    accent: '#63d7ff',
  },
  {
    id: 'storm_dash',
    patron: 'Stormheart',
    name: 'Thunder Dash',
    desc: 'Dashing calls down static bolts on foes along your wake.',
    statHint: 'Dash Bolt',
    accent: '#63d7ff',
  },
  {
    id: 'storm_spin',
    patron: 'Stormheart',
    name: 'Cyclone Surge',
    desc: 'Whirlwind spins gain +25% radius and fire storm arcs.',
    statHint: '+Spin & Zap',
    accent: '#63d7ff',
  },
  {
    id: 'cinder_trail',
    patron: 'Cinderforge',
    name: 'Cinder Wake',
    desc: 'Dashing leaves an explosive ember mine that ignites foes.',
    statHint: 'Dash Blast',
    accent: '#ff7d45',
  },
  {
    id: 'cinder_nova',
    patron: 'Cinderforge',
    name: 'Pyre Burst',
    desc: 'Slain enemies erupt in an ember shockwave, burning neighbors.',
    statHint: 'Kill Nova',
    accent: '#ff7d45',
  },
  {
    id: 'cinder_split',
    patron: 'Cinderforge',
    name: 'Searing Volley',
    desc: 'Arrows & Dash-Strikes ignite foes for heavy burn damage.',
    statHint: '+Ignite DMG',
    accent: '#ff7d45',
  },
  {
    id: 'frost_shatter',
    patron: 'Glaciervein',
    name: 'Rime Shatter',
    desc: 'Chilled enemies take +25% melee damage and burst on death.',
    statHint: '+25% vs Chill',
    accent: '#98e9ff',
  },
  {
    id: 'frost_aura',
    patron: 'Glaciervein',
    name: 'Glacial Ward',
    desc: 'Dashing emits a frost pulse that slows and chills nearby foes.',
    statHint: 'Dash Chill',
    accent: '#98e9ff',
  },
  {
    id: 'frost_cast',
    patron: 'Glaciervein',
    name: 'Hoarfrost Edge',
    desc: 'Dash-Strikes launch piercing ice lances downrange.',
    statHint: 'Ice Lance',
    accent: '#98e9ff',
  },
];

export const CURSED_PACTS: CursedPactDef[] = [
  {
    id: 'pact_glass_cannon',
    name: 'Pact of Ruin',
    upside: '+45% Weapon & Bow Damage',
    downside: '+25% Damage Taken from hits',
    accent: '#e05368',
  },
  {
    id: 'pact_greed',
    name: 'Pact of Avarice',
    upside: '+65% Gold & +1 Extra Ore Vein Loot',
    downside: 'Healing restores 30% less HP',
    accent: '#f0b849',
  },
  {
    id: 'pact_fury',
    name: 'Pact of Bloodlust',
    upside: '+22% Attack Speed & Dash-Strike Crit +18%',
    downside: '-20% Max HP for this delve',
    accent: '#c94be0',
  },
];

export function createPeddlerOffers(floor: number): PeddlerOffer[] {
  const randomBoon = BOON_POOL[Math.floor(Math.random() * BOON_POOL.length)];
  return [
    {
      id: 'peddler_tonic',
      kind: 'TONIC',
      name: 'Berry Tonic',
      desc: 'Refills +1 portable Berry Tonic for emergencies.',
      costGold: 35 + floor * 3,
      sold: false,
      accent: '#e65345',
    },
    {
      id: 'peddler_bombs',
      kind: 'BOMB',
      name: 'Satchel of Bombs',
      desc: 'Stock +2 Mining Bombs to crack stone & crowds.',
      costGold: 40 + floor * 3,
      sold: false,
      accent: '#f09348',
    },
    {
      id: 'peddler_boon',
      kind: 'BOON',
      name: `Scroll: ${randomBoon.name}`,
      desc: `${randomBoon.patron} — ${randomBoon.desc}`,
      costGold: 90 + floor * 6,
      sold: false,
      accent: randomBoon.accent,
    },
    {
      id: 'peddler_heart',
      kind: 'MAX_HP',
      name: 'Heartstone Draught',
      desc: 'Grants +20 Max HP and restores 35 HP immediately.',
      costGold: 65 + floor * 5,
      sold: false,
      accent: '#6ed48f',
    },
  ];
}

export function getNpcBanter(role: NpcRole, save: SaveData, hpPct: number, randomPick = false): string {
  const lines: string[] = [];
  if (role === 'BLACKSMITH') {
    if (hpPct < 0.45) lines.push('You look battered! Sit by the hearth fire or step into your cottage first.');
    if (save.bossesDefeated.includes('BOSS_CINDER_COLOSSUS')) {
      lines.push('Even the Cinder Colossus fell to your steel—the forge sings your name tonight!');
    } else if (save.bossesDefeated.includes('BOSS_SLIME_KING')) {
      lines.push('Saw the moss-crown dent on your blade. Frost ore down on Floor 4 will temper it sharper.');
    }
    if (save.oreCopper + save.oreIron + save.oreFrost + save.oreEmber >= 4) {
      lines.push('Hear that anvil ring? Your satchel is heavy with ore—let me hammer out an upgrade.');
    }
    if (save.swordTier >= 3) {
      lines.push('Fine balance on that blade now. Have you tried testing a Dash-Strike on the training dummy?');
    }
    lines.push(
      'Copper warms quick, iron holds an edge, and ember stone remembers fire.',
      'Give me raw ore and coin—I will give you steel that splits carapace.',
    );
  } else if (role === 'HERBALIST') {
    const readyCount = save.plots.filter((p) => p.ready).length;
    if (readyCount > 0) {
      lines.push(`Your garden beds are bursting! ${readyCount} harvest${readyCount > 1 ? 's' : ''} ready to pluck.`);
    }
    if (hpPct < 0.5) {
      lines.push('Hold still—drink a Sunberry tonic or warm up by the campfire before descending.');
    }
    if (save.bestFloor >= 4) {
      lines.push('Watch for healing crystals in the deep halls, and never step on iron floor grates without looking.');
    }
    lines.push(
      'Ironroot roots deep; steep it right and your sword arm will not tire.',
      'The glowing mushrooms in the mines hum louder whenever a Boon Shrine wakes nearby.',
    );
  } else {
    if (save.bounties.some((b) => !b.claimed && b.progress >= b.target)) {
      lines.push('You have a completed bounty slip waiting! Step closer and collect your coin.');
    }
    if (save.bestFloor >= 6) {
      lines.push('Crew spotted a shadowy Peddler pitching lantern-camp past Floor 2—bring extra gold.');
    }
    if (save.bestFloor === 0) {
      lines.push('First shift in Brambledeep? Clear out the slimes on Floor 1 and watch for glowing shrines.');
    }
    lines.push(
      'Red barrels down in the tunnels hold blasting powder—clip one from afar when enemies crowd it.',
      'Cursed altars offer fierce power, though the cavern always extracts a toll.',
    );
  }
  if (randomPick) {
    return lines[Math.floor(Math.random() * lines.length)];
  }
  return lines[0];
}

export function xpForLevel(level: number): number {
  return 70 + (level - 1) * 55;
}
