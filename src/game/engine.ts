import { gameAudio } from './audio';
import {
  ARMOR_TIERS,
  BiomePalette,
  BOON_POOL,
  BOOTS_TIERS,
  BOUNTY_POOL,
  CAMP_NPCS,
  createPeddlerOffers,
  CROPS,
  CURSED_PACTS,
  getBiomeForFloor,
  getFloorDisplayName,
  getNpcBanter,
  PERK_POOL,
  PICKAXE_TIERS,
  RELICS,
  SWORD_TIERS,
  TILE_SIZE,
  xpForLevel,
} from './constants';
import { DungeonFloor, generateDungeonFloor, spawnMinion } from './dungeon';
import { pixelAtlas } from './pixelAtlas';
import { drawEnemy, drawPlayer, drawProp, drawTile } from './sprites';
import { clearSave, hasSavedGame, loadSave, persistSave } from './storage';
import { ThreeWorldRenderer } from './threeWorld';
import {
  ActiveModal,
  Afterimage,
  BombEntity,
  BoonDef,
  BossIntroInfo,
  CropId,
  CursedPactDef,
  Enemy,
  EnemyDeathGhost,
  FloatingText,
  GameMode,
  HazardZone,
  HudSnapshot,
  LightningArc,
  LootDrop,
  NpcRole,
  Particle,
  PeddlerOffer,
  PerkDef,
  Projectile,
  RunStats,
  SaveData,
  SlashEffect,
  TileType,
  ToolSlot,
  WorldProp,
} from './types';
import { createVillageMap, VillageMap } from './village';

const VILLAGE_BIOME: BiomePalette = {
  id: 'MOSS_MINES',
  name: 'Brambledeep Camp',
  floorA: '#354f2d',
  floorB: '#2f4627',
  floorSpeck: '#4c6b3b',
  wallTop: '#14110f',
  wallEdge: '#473e36',
  wallFace: '#302a24',
  wallCrack: '#1d1814',
  accent: '#527841',
  ambientDarkness: 'rgba(10, 12, 14, 0.34)',
  lightColor: 'rgba(255, 192, 112, 0.22)',
  particleColor: '#c9b478',
};

let particleUid = 1;

export class BrambledeepEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private minimapCanvas: HTMLCanvasElement | null = null;
  private onHudUpdate: (snapshot: HudSnapshot) => void;

  private rafId: number | null = null;
  private lastTime = 0;
  private time = 0;
  private hudEmitTimer = 0;
  private width = 1280;
  private height = 720;

  private mode: GameMode = 'TITLE';
  private activeModal: ActiveModal = null;
  private save: SaveData = loadSave();

  private village: VillageMap = createVillageMap();
  private dungeon: DungeonFloor | null = null;

  // Player state
  private px = 0;
  private py = 0;
  private pvx = 0;
  private pvy = 0;
  private pDir = 0; // 0 down, 1 left, 2 right, 3 up
  private aimAngle = 0;
  private walkPhase = 0;
  private hp = 100;
  private stamina = 100;
  private maxStamina = 100;
  private selectedSlot: ToolSlot = 0;
  private attackCooldown = 0;
  private attackAnimTimer = 0;
  private comboStep = 0;
  private comboResetTimer = 0;
  private dashTimer = 0;
  private dashPostTimer = 0;
  private dashCooldown = 0;
  private dashDirX = 0;
  private dashDirY = 0;
  private invulnTimer = 0;
  private playerFlashTimer = 0;
  private spinCooldown = 0;
  private spinMaxCooldown = 2.6;
  private stepTimer = 0;

  // Camera & Juice
  private viewMode: '3D' | '2D' = '3D';
  private threeWorld: ThreeWorldRenderer | null = null;
  private threeMount: HTMLDivElement | null = null;
  private lastDt = 0.016;
  private lastClientX = 0;
  private lastClientY = 0;
  private hitMarkerTimer = 0;
  private camX = 0;
  private camY = 0;
  private shakeTimer = 0;
  private shakeMag = 0;
  private hitStopTimer = 0;

  // Dynamic entities
  private projectiles: Projectile[] = [];
  private bombs: BombEntity[] = [];
  private hazards: HazardZone[] = [];
  private drops: LootDrop[] = [];
  private particles: Particle[] = [];
  private texts: FloatingText[] = [];
  private slashes: SlashEffect[] = [];
  private afterimages: Afterimage[] = [];
  private decals: Array<{ x: number; y: number; r: number; color: string; alpha: number }> = [];
  private dyingEnemies: EnemyDeathGhost[] = [];
  private lightningArcs: LightningArc[] = [];
  private enemyTrapCooldown = new Map<number, number>();
  private lightCanvas: HTMLCanvasElement = document.createElement('canvas');
  private lightCtx: CanvasRenderingContext2D | null = this.lightCanvas.getContext('2d');
  private ambientMotes: Array<{ x: number; y: number; r: number; s: number; p: number }> = [];

  // Floor & Run Mechanics tracking
  private ladderOpen = false;
  private ladderSpawned = false;
  private interactPrompt: string | null = null;
  private nearTarget: { kind: string; prop?: WorldProp } | null = null;
  private toast: string | null = null;
  private toastTimer = 0;
  private bossIntro: BossIntroInfo | null = null;
  private bossIntroTimer = 0;
  private activeNpcRole: NpcRole | null = null;
  private npcBanterLine = '';
  private comboCount = 0;
  private comboDecayTimer = 0;
  private perkChoices: PerkDef[] = [];
  private runBoons: string[] = [];
  private boonChoices: BoonDef[] = [];
  private cursedPacts: string[] = [];
  private cursedChoices: CursedPactDef[] = [];
  private peddlerOffers: PeddlerOffer[] = [];
  private pendingInteractProp: WorldProp | null = null;
  private challengeActive = false;
  private challengeWave = 0;
  private challengeOrigin: { x: number; y: number } | null = null;
  private dummyHits: Array<{ time: number; dmg: number }> = [];
  private dummyMaxCrit = 0;
  private dummyLastHit = 0;
  private dummyIdleTimer = 0;
  private runStats: RunStats = {
    floor: 1,
    kills: 0,
    goldEarned: 0,
    oresEarned: 0,
    bossesSlain: 0,
    bestCombo: 0,
  };

  // Input state
  private keys = new Set<string>();
  private mouseX = 0;
  private mouseY = 0;
  private mouseDown = false;
  private hasMovedMouse = false;

  constructor(canvas: HTMLCanvasElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Could not initialize 2D context');
    this.ctx = context;
    this.onHudUpdate = onHudUpdate;

    this.px = this.village.spawnX;
    this.py = this.village.spawnY;
    this.camX = this.px;
    this.camY = this.py - 60;
    this.hp = this.getMaxHp();

    for (let i = 0; i < 34; i++) {
      this.ambientMotes.push({
        x: Math.random(),
        y: Math.random(),
        r: 1.5 + Math.random() * 2,
        s: 0.015 + Math.random() * 0.03,
        p: Math.random() * Math.PI * 2,
      });
    }

    this.bindEvents();
    this.resize();
    this.emitHud();
  }

  public setMinimapCanvas(el: HTMLCanvasElement | null): void {
    this.minimapCanvas = el;
  }

  public setThreeMount(el: HTMLDivElement | null): void {
    if (this.threeMount === el) return;
    if (this.threeWorld) {
      this.threeWorld.dispose();
      this.threeWorld = null;
    }
    this.threeMount = el;
    if (el) {
      try {
        this.threeWorld = new ThreeWorldRenderer(el);
        this.threeWorld.resize(this.width, this.height);
      } catch (err) {
        console.warn('WebGL 3D renderer unavailable, falling back to 2.5D view.', err);
        this.threeWorld = null;
        this.viewMode = '2D';
      }
    }
  }

  public start(): void {
    if (this.rafId !== null) return;
    this.lastTime = performance.now();
    const tick = (now: number) => {
      const rawDt = (now - this.lastTime) / 1000;
      this.lastTime = now;
      const dt = Math.min(rawDt, 0.05);
      this.update(dt);
      this.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.threeWorld) {
      this.threeWorld.dispose();
      this.threeWorld = null;
    }
    this.unbindEvents();
  }

  private getMaxHp(): number {
    const armor = ARMOR_TIERS[Math.min(this.save.armorTier, ARMOR_TIERS.length - 1)];
    const perkBonus = this.save.perks.filter((p) => p === 'iron_skin').length * 25;
    const base = armor.value + perkBonus;
    return this.hasPact('pact_fury') ? Math.max(40, Math.round(base * 0.8)) : base;
  }

  private getMoveSpeed(): number {
    const boots = BOOTS_TIERS[Math.min(this.save.bootsTier, BOOTS_TIERS.length - 1)];
    let spd = boots.value;
    if (this.save.perks.includes('swift_step')) spd *= 1.12;
    if (this.save.buffSpeedFloors > 0) spd *= 1.2;
    return spd;
  }

  private getSwordDamage(isDashStrike = false): { dmg: number; isCrit: boolean; color: string } {
    const sword = SWORD_TIERS[Math.min(this.save.swordTier, SWORD_TIERS.length - 1)];
    let dmg = sword.value + (this.save.level - 1) * 2;
    if (this.save.buffAttackFloors > 0) dmg *= 1.25;
    if (this.hasPact('pact_glass_cannon')) dmg *= 1.45;
    if (isDashStrike) dmg *= 1.3;
    let critChance = this.save.perks.includes('crit_surge') ? 0.24 : 0.12;
    if (isDashStrike && this.hasPact('pact_fury')) critChance += 0.18;
    const isCrit = Math.random() < critChance;
    if (isCrit) {
      dmg *= this.save.perks.includes('crit_surge') ? 1.9 : 1.65;
    }
    return {
      dmg: Math.round(dmg),
      isCrit,
      color: isDashStrike ? '#7ae8ff' : sword.bladeColor ?? '#f2e5ce',
    };
  }

  private hasPerk(id: string): boolean {
    return this.save.perks.includes(id);
  }

  private hasRelic(id: string): boolean {
    return this.save.equippedRelics.includes(id);
  }

  private hasBoon(id: string): boolean {
    return this.runBoons.includes(id);
  }

  private hasPact(id: string): boolean {
    return this.cursedPacts.includes(id);
  }

  // --- Public UI Actions ---

  public startNewGame(): void {
    gameAudio.unlock();
    gameAudio.playClick();
    this.save = clearSave();
    this.enterVillage(true);
  }

  public continueGame(): void {
    gameAudio.unlock();
    gameAudio.playClick();
    this.save = loadSave();
    this.enterVillage(true);
  }

  public enterVillage(fullHeal = false): void {
    this.mode = 'VILLAGE';
    this.activeModal = null;
    this.dungeon = null;
    this.runBoons = [];
    this.cursedPacts = [];
    this.boonChoices = [];
    this.cursedChoices = [];
    this.peddlerOffers = [];
    this.pendingInteractProp = null;
    this.challengeActive = false;
    this.challengeWave = 0;
    this.challengeOrigin = null;
    this.village = createVillageMap();
    this.px = this.village.spawnX;
    this.py = this.village.spawnY;
    this.pvx = 0;
    this.pvy = 0;
    this.camX = this.px;
    this.camY = this.py;
    this.aimAngle = Math.PI / 2;
    this.clearDynamicEntities();
    if (fullHeal) {
      this.hp = this.getMaxHp();
      this.stamina = this.maxStamina;
    }
    gameAudio.setMusicScene('VILLAGE', 0.1);
    this.emitHud();
  }

  public enterDungeon(floor = 1): void {
    gameAudio.unlock();
    gameAudio.playClick();
    this.activeModal = null;
    this.mode = 'DUNGEON';
    this.runBoons = [];
    this.cursedPacts = [];
    this.boonChoices = [];
    this.cursedChoices = [];
    this.pendingInteractProp = null;
    this.challengeActive = false;
    this.challengeWave = 0;
    this.challengeOrigin = null;
    this.runStats = {
      floor,
      kills: 0,
      goldEarned: 0,
      oresEarned: 0,
      bossesSlain: 0,
      bestCombo: 0,
    };
    this.loadFloor(floor);
    this.showToast(`Floor ${floor} · ${getFloorDisplayName(floor)}`);
    this.emitHud();
  }

  public continueEndlessFromVictory(): void {
    gameAudio.unlock();
    gameAudio.playClick();
    this.activeModal = null;
    this.mode = 'DUNGEON';
    this.hp = Math.min(this.getMaxHp(), this.hp + 40);
    this.stamina = this.maxStamina;
    this.loadFloor(10);
    this.showToast(`Endless Abyss · Floor 10`);
    this.emitHud();
  }

  private loadFloor(floor: number): void {
    this.clearDynamicEntities();
    this.dungeon = generateDungeonFloor(floor);
    this.peddlerOffers = createPeddlerOffers(floor);
    this.pendingInteractProp = null;
    this.challengeActive = false;
    this.challengeWave = 0;
    this.challengeOrigin = null;
    this.px = this.dungeon.spawnX;
    this.py = this.dungeon.spawnY;
    this.pvx = 0;
    this.pvy = 0;
    this.camX = this.px;
    this.camY = this.py;
    this.aimAngle = Math.PI / 2;
    this.ladderOpen = false;
    this.ladderSpawned = false;
    this.runStats.floor = Math.max(this.runStats.floor, floor);

    if (floor > this.save.bestFloor) {
      this.save.bestFloor = floor;
    }
    if (floor >= 10 && !this.save.endlessUnlocked) {
      this.save.endlessUnlocked = true;
    }
    // Unlock elevator checkpoints at floors 1, 4, 7, 10
    const checkpoint = floor >= 10 ? 10 : floor >= 7 ? 7 : floor >= 4 ? 4 : 1;
    if (!this.save.unlockedCheckpoints.includes(checkpoint)) {
      this.save.unlockedCheckpoints.push(checkpoint);
      this.save.unlockedCheckpoints.sort((a, b) => a - b);
      this.showToast(`Elevator unlocked: Floor ${checkpoint}`);
    }

    const boss = this.dungeon.enemies.find((e) => e.isBoss);
    if (boss) {
      const subtitleMap: Record<string, string> = {
        BOSS_SLIME_KING: floor >= 10 ? 'Abyssal Gelatin Sovereign' : 'Sovereign of the Mossy Depths',
        BOSS_FROST_WARDEN: floor >= 10 ? 'Abyssal Lich of Eternal Rime' : 'Lich of the Shattered Glacier',
        BOSS_CINDER_COLOSSUS: floor >= 10 ? 'Abyssal Titan of Living Magma' : 'Molten Titan of the Core',
      };
      this.bossIntro = {
        kind: boss.kind,
        name: boss.name,
        subtitle: subtitleMap[boss.kind] ?? 'Chamber Guardian',
        floor,
      };
      this.bossIntroTimer = 2.1;
      gameAudio.setMusicScene('BOSS', 0.6);
    } else {
      this.bossIntro = null;
      this.bossIntroTimer = 0;
      gameAudio.setMusicScene(getBiomeForFloor(floor).id, 0.3);
    }

    persistSave(this.save);
  }

  private clearDynamicEntities(): void {
    this.projectiles = [];
    this.bombs = [];
    this.hazards = [];
    this.drops = [];
    this.particles = [];
    this.texts = [];
    this.slashes = [];
    this.afterimages = [];
    this.decals = [];
    this.dyingEnemies = [];
    this.lightningArcs = [];
    this.enemyTrapCooldown.clear();
  }

  public selectSlot(slot: ToolSlot): void {
    this.selectedSlot = slot;
    gameAudio.playClick();
    if (slot === 3 && (this.mode === 'DUNGEON' || this.mode === 'VILLAGE') && !this.activeModal) {
      // Allow clicking tonic in village/dungeon to heal directly if hurt
      this.usePotion();
      this.selectedSlot = 0;
    }
    this.emitHud();
  }

  public togglePause(): void {
    if (this.activeModal) {
      this.activeModal = null;
      this.emitHud();
      return;
    }
    if (this.mode === 'DUNGEON' || this.mode === 'VILLAGE') {
      this.mode = 'PAUSED';
      this.keys.clear();
      this.mouseDown = false;
      this.emitHud();
    } else if (this.mode === 'PAUSED') {
      this.mode = this.dungeon ? 'DUNGEON' : 'VILLAGE';
      this.emitHud();
    }
  }

  public resumeGame(): void {
    if (this.mode === 'PAUSED') {
      this.mode = this.dungeon ? 'DUNGEON' : 'VILLAGE';
      this.emitHud();
    }
  }

  public toggleMute(): void {
    gameAudio.toggleMute();
    this.emitHud();
  }

  public openModal(modal: ActiveModal): void {
    gameAudio.playClick();
    this.activeModal = modal;
    this.keys.clear();
    this.mouseDown = false;
    this.emitHud();
  }

  public closeModal(): void {
    gameAudio.playClick();
    this.activeModal = null;
    this.emitHud();
  }

  public buyUpgrade(category: 'sword' | 'armor' | 'boots' | 'pickaxe'): boolean {
    const map = {
      sword: { list: SWORD_TIERS, key: 'swordTier' as const },
      armor: { list: ARMOR_TIERS, key: 'armorTier' as const },
      boots: { list: BOOTS_TIERS, key: 'bootsTier' as const },
      pickaxe: { list: PICKAXE_TIERS, key: 'pickaxeTier' as const },
    };
    const entry = map[category];
    const current = this.save[entry.key];
    if (current + 1 >= entry.list.length) return false;
    const next = entry.list[current + 1];
    if (this.save.gold < next.goldCost) return false;
    if (next.oreType && next.oreCost && this.save[next.oreType] < next.oreCost) return false;

    this.save.gold -= next.goldCost;
    if (next.oreType && next.oreCost) {
      this.save[next.oreType] -= next.oreCost;
    }
    this.save[entry.key] = next.tier;
    if (category === 'armor') {
      this.hp = this.getMaxHp();
    }
    persistSave(this.save);
    gameAudio.playUpgrade();
    this.showToast(`Forged ${next.name}`);
    this.spawnBurst(this.px, this.py, '#ffd54f', 16);
    this.emitHud();
    return true;
  }

  public buySupply(kind: 'potion' | 'bomb'): boolean {
    const cost = kind === 'potion' ? 35 : 25;
    if (this.save.gold < cost) return false;
    this.save.gold -= cost;
    if (kind === 'potion') this.save.potions += 1;
    else this.save.bombs += 1;
    persistSave(this.save);
    gameAudio.playCoin();
    this.emitHud();
    return true;
  }

  public craftRelic(relicId: string): boolean {
    const def = RELICS.find((r) => r.id === relicId);
    if (!def || this.save.relicsOwned.includes(relicId)) return false;
    if (this.save.gold < def.goldCost || this.save[def.oreType] < def.oreCost) return false;
    this.save.gold -= def.goldCost;
    this.save[def.oreType] -= def.oreCost;
    this.save.relicsOwned.push(relicId);
    if (this.save.equippedRelics.length < 2) {
      this.save.equippedRelics.push(relicId);
    }
    persistSave(this.save);
    gameAudio.playUpgrade();
    this.spawnBurst(this.px, this.py, def.accent, 18);
    this.showToast(`Crafted ${def.name}`);
    this.emitHud();
    return true;
  }

  public toggleEquipRelic(relicId: string): void {
    if (!this.save.relicsOwned.includes(relicId)) return;
    const idx = this.save.equippedRelics.indexOf(relicId);
    if (idx !== -1) {
      this.save.equippedRelics.splice(idx, 1);
    } else {
      if (this.save.equippedRelics.length >= 2) {
        this.save.equippedRelics.shift();
      }
      this.save.equippedRelics.push(relicId);
    }
    persistSave(this.save);
    gameAudio.playClick();
    this.emitHud();
  }

  public openNpcBountyBoard(role: NpcRole): void {
    this.activeNpcRole = role;
    const hpPct = this.hp / Math.max(1, this.getMaxHp());
    this.npcBanterLine = getNpcBanter(role, this.save, hpPct, false);
    this.openModal('BOUNTY');
  }

  public cycleNpcBanter(): void {
    if (!this.activeNpcRole) return;
    gameAudio.playClick();
    const hpPct = this.hp / Math.max(1, this.getMaxHp());
    this.npcBanterLine = getNpcBanter(this.activeNpcRole, this.save, hpPct, true);
    this.emitHud();
  }

  public pickBoon(boonId: string): void {
    const def = BOON_POOL.find((b) => b.id === boonId);
    if (!def) return;
    if (!this.runBoons.includes(boonId)) {
      this.runBoons.push(boonId);
    }
    if (this.pendingInteractProp) {
      this.pendingInteractProp.used = true;
      this.pendingInteractProp = null;
    }
    gameAudio.playBoon();
    this.spawnBurst(this.px, this.py, def.accent, 22, 185);
    this.addFloatingText(this.px, this.py - 32, def.name.toUpperCase(), def.accent, 1.15);
    this.showToast(`Boon Granted: ${def.name}`);
    this.boonChoices = [];
    this.activeModal = null;
    this.emitHud();
  }

  public acceptCursedPact(pactId: string): void {
    const def = CURSED_PACTS.find((p) => p.id === pactId);
    if (!def) return;
    if (!this.cursedPacts.includes(pactId)) {
      this.cursedPacts.push(pactId);
    }
    if (pactId === 'pact_fury') {
      this.hp = Math.min(this.hp, this.getMaxHp());
    }
    if (this.pendingInteractProp) {
      this.pendingInteractProp.used = true;
      this.pendingInteractProp = null;
    }
    gameAudio.playCurse();
    this.spawnBurst(this.px, this.py, def.accent, 24, 180);
    this.addFloatingText(this.px, this.py - 32, def.name, def.accent, 1.15);
    this.showToast(`Sealed ${def.name}`);
    this.cursedChoices = [];
    this.activeModal = null;
    this.emitHud();
  }

  public buyPeddlerOffer(offerId: string): boolean {
    const offer = this.peddlerOffers.find((o) => o.id === offerId);
    if (!offer || offer.sold || this.save.gold < offer.costGold) return false;
    this.save.gold -= offer.costGold;
    offer.sold = true;
    if (offer.kind === 'TONIC') {
      this.save.potions += 1;
    } else if (offer.kind === 'BOMB') {
      this.save.bombs += 2;
    } else if (offer.kind === 'MAX_HP') {
      this.save.perks.push('iron_skin');
      this.hp = Math.min(this.getMaxHp(), this.hp + 35);
    } else if (offer.kind === 'BOON') {
      const unowned = BOON_POOL.filter((b) => !this.runBoons.includes(b.id));
      const pick = unowned[Math.floor(Math.random() * Math.max(1, unowned.length))] ?? BOON_POOL[0];
      if (!this.runBoons.includes(pick.id)) this.runBoons.push(pick.id);
      this.showToast(`Scroll Granted: ${pick.name}`);
    }
    persistSave(this.save);
    gameAudio.playCoin();
    this.spawnBurst(this.px, this.py, offer.accent, 14);
    this.emitHud();
    return true;
  }

  public claimBounty(bountyId: string): boolean {
    const idx = this.save.bounties.findIndex((b) => b.id === bountyId);
    if (idx === -1) return false;
    const b = this.save.bounties[idx];
    if (b.claimed || b.progress < b.target) return false;

    this.save.gold += b.rewardGold;
    if (b.rewardOreType && b.rewardOreCount) {
      this.save[b.rewardOreType] += b.rewardOreCount;
    }
    if (b.rewardPotions) this.save.potions += b.rewardPotions;
    if (b.rewardBombs) this.save.bombs += b.rewardBombs;

    // Rotate in a fresh bounty template not currently active
    const activeIds = new Set(this.save.bounties.map((x) => x.id));
    const nextTpl =
      BOUNTY_POOL.find((tpl) => !activeIds.has(tpl.id)) ??
      BOUNTY_POOL[Math.floor(Math.random() * BOUNTY_POOL.length)];
    this.save.bounties[idx] = {
      ...nextTpl,
      id: `${nextTpl.id}_${Date.now()}`,
      progress: 0,
      claimed: false,
    };

    persistSave(this.save);
    gameAudio.playChest();
    this.spawnBurst(this.px, this.py, '#ffe066', 18);
    this.showToast(`Claimed ${b.rewardLabel}`);
    this.emitHud();
    return true;
  }

  private advanceBounty(kind: 'SLAY_ENEMIES' | 'MINE_ORES' | 'CLEAR_FLOORS' | 'DEFEAT_BOSS', delta = 1): void {
    let changed = false;
    for (const b of this.save.bounties) {
      if (b.claimed || b.kind !== kind) continue;
      if (b.progress < b.target) {
        const prev = b.progress;
        b.progress = Math.min(b.target, b.progress + delta);
        changed = true;
        if (prev < b.target && b.progress >= b.target) {
          this.showToast(`Bounty Ready: ${b.title}`);
        }
      }
    }
    if (changed) persistSave(this.save);
  }

  public plantCrop(plotIndex: number, cropId: CropId): boolean {
    const plot = this.save.plots[plotIndex];
    const def = CROPS[cropId];
    if (!plot || plot.cropId) return false;
    if (this.save.gold < def.seedCost) return false;
    this.save.gold -= def.seedCost;
    plot.cropId = cropId;
    plot.growth = 0;
    plot.ready = false;
    persistSave(this.save);
    gameAudio.playClick();
    this.showToast(`Planted ${def.name}`);
    this.emitHud();
    return true;
  }

  public harvestPlot(plotIndex: number): boolean {
    const plot = this.save.plots[plotIndex];
    if (!plot || !plot.cropId || !plot.ready) return false;
    const cropId = plot.cropId;
    plot.cropId = null;
    plot.growth = 0;
    plot.ready = false;

    if (cropId === 'SUNBERRY') {
      this.save.potions += 2;
      this.showToast('Harvested +2 Berry Tonics');
    } else if (cropId === 'IRONROOT') {
      this.save.buffAttackFloors += 3;
      this.showToast('Brewed +25% DMG Tonic (3 floors)');
    } else if (cropId === 'GLOWCAP') {
      this.save.bombs += 2;
      this.save.buffSpeedFloors += 3;
      this.showToast('+2 Bombs & +20% Speed (3 floors)');
    }
    persistSave(this.save);
    gameAudio.playHeal();
    this.spawnBurst(this.px, this.py, '#a5f285', 14);
    this.emitHud();
    return true;
  }

  public pickPerk(perkId: string): void {
    if (!this.save.perks.includes(perkId)) {
      this.save.perks.push(perkId);
    }
    if (perkId === 'iron_skin') {
      this.hp = Math.min(this.getMaxHp(), this.hp + 25);
    }
    persistSave(this.save);
    gameAudio.playHeal();
    this.activeModal = null;
    this.perkChoices = [];
    this.showToast('Perk unlocked!');
    this.emitHud();
  }

  public sleepAtCottage(): void {
    this.mode = 'VILLAGE';
    this.activeModal = null;
    this.save.day += 1;
    this.hp = this.getMaxHp();
    this.stamina = this.maxStamina;
    this.advanceCrops(1);
    persistSave(this.save);
    gameAudio.playHeal();
    this.spawnBurst(this.px, this.py, '#ffe082', 18);
    this.showToast(`Day ${this.save.day} · Rested & crops grown`);
    this.emitHud();
  }

  private advanceCrops(amount: number): void {
    for (const plot of this.save.plots) {
      if (plot.cropId && !plot.ready) {
        plot.growth = Math.min(1, plot.growth + amount);
        if (plot.growth >= 1) plot.ready = true;
      }
    }
  }

  public triggerRetryFloor(): void {
    const targetFloor = this.dungeon?.floor ?? 1;
    this.hp = this.getMaxHp();
    this.stamina = this.maxStamina;
    this.enterDungeon(targetFloor);
  }

  public returnToCampFromSummary(): void {
    this.advanceCrops(0.5);
    persistSave(this.save);
    this.enterVillage(true);
  }

  public triggerSpinAttack(): void {
    if ((this.mode !== 'DUNGEON' && this.mode !== 'VILLAGE') || this.activeModal) return;
    if (this.spinCooldown > 0 || this.stamina < 28) return;
    this.stamina -= 28;
    const cd = this.hasPerk('whirlwind_fury') ? this.spinMaxCooldown * 0.7 : this.spinMaxCooldown;
    this.spinCooldown = cd;
    this.attackAnimTimer = 0.28;
    gameAudio.playSpin();

    const { dmg, isCrit, color } = this.getSwordDamage();
    const spinDmg = Math.round(dmg * (this.hasPerk('whirlwind_fury') ? 1.65 : 1.35));
    const range = this.hasBoon('storm_spin') ? 110 : 88;
    this.slashes.push({
      x: this.px,
      y: this.py,
      angle: this.aimAngle,
      arc: Math.PI * 2,
      range,
      timer: 0,
      duration: 0.24,
      color: this.hasBoon('storm_spin') ? '#63d7ff' : color,
      coreColor: '#fff9e6',
      comboStep: 2,
      spin: true,
    });
    this.addShake(6, 0.14);
    this.applyMeleeHit(range, Math.PI * 2, this.aimAngle, spinDmg, isCrit, false, 290);
    if (this.hasBoon('storm_spin') && this.dungeon) {
      this.triggerChainLightning(this.px, this.py, Math.round(spinDmg * 0.55), 3, 185);
    }
    this.emitHud();
  }

  private usePotion(): void {
    if (this.save.potions <= 0) {
      this.showToast('No Berry Tonics left');
      return;
    }
    if (this.hp >= this.getMaxHp()) {
      this.showToast('Already at full health');
      return;
    }
    this.save.potions -= 1;
    const greedFactor = this.hasPact('pact_greed') ? 0.7 : 1;
    const healAmt = Math.round(this.getMaxHp() * 0.55 * greedFactor);
    this.hp = Math.min(this.getMaxHp(), this.hp + healAmt);
    persistSave(this.save);
    gameAudio.playHeal();
    this.addFloatingText(this.px, this.py - 28, `+${healAmt} HP`, '#7cf288', 1.15);
    this.spawnBurst(this.px, this.py, '#7cf288', 16);
    this.emitHud();
  }

  private showToast(msg: string): void {
    this.toast = msg;
    this.toastTimer = 2.6;
  }

  private addShake(mag: number, duration: number): void {
    if (mag >= this.shakeMag || this.shakeTimer <= 0) {
      this.shakeMag = mag;
      this.shakeTimer = duration;
    }
  }

  private addFloatingText(x: number, y: number, text: string, color: string, scale = 1): void {
    this.texts.push({
      x: x + (Math.random() - 0.5) * 14,
      y,
      vy: -56 - Math.random() * 18,
      text,
      color,
      scale,
      life: 0,
      maxLife: 0.72,
    });
  }

  private spawnBurst(x: number, y: number, color: string, count: number, speed = 135): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = speed * (0.35 + Math.random() * 0.8);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        z: 6,
        vz: 60 + Math.random() * 90,
        size: 3 + Math.random() * 4,
        color,
        alpha: 1,
        life: 0,
        maxLife: 0.28 + Math.random() * 0.28,
        gravity: 340,
        kind: 'SQUARE',
      });
    }
  }

  // --- Input Events ---

  private handleResize = () => this.resize();

  private handleKeyDown = (e: KeyboardEvent) => {
    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      e.preventDefault();
    }
    this.keys.add(code);
    gameAudio.unlock();

    if (code === 'Escape') {
      this.togglePause();
      return;
    }
    if (this.mode !== 'VILLAGE' && this.mode !== 'DUNGEON') return;
    if (this.activeModal) return;

    if (code === 'Digit1') this.selectSlot(0);
    else if (code === 'Digit2') this.selectSlot(1);
    else if (code === 'Digit3') this.selectSlot(2);
    else if (code === 'Digit4') {
      this.usePotion();
    } else if (code === 'Digit5') this.selectSlot(4);
    else if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') {
      this.tryDash();
    } else if (code === 'KeyQ') {
      this.triggerSpinAttack();
    } else if (code === 'KeyE') {
      this.tryInteract();
    } else if (code === 'KeyV') {
      if (!this.threeWorld && this.viewMode === '2D') {
        this.showToast('WebGL unavailable — staying in 2.5D');
      } else {
        this.viewMode = this.viewMode === '3D' ? '2D' : '3D';
        this.showToast(this.viewMode === '3D' ? '3D Top-Down View' : '2.5D Top-Down View');
      }
      this.emitHud();
    } else if (code === 'KeyJ' || code === 'Enter') {
      this.tryPrimaryAction();
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private handleMouseMove = (e: MouseEvent) => {
    const rect = this.canvas.getBoundingClientRect();
    this.mouseX = e.clientX - rect.left;
    this.mouseY = e.clientY - rect.top;
    this.lastClientX = e.clientX;
    this.lastClientY = e.clientY;
    this.hasMovedMouse = true;
  };

  private handleMouseDown = (e: MouseEvent) => {
    if (e.target !== this.canvas) return;
    gameAudio.unlock();
    if (this.mode !== 'VILLAGE' && this.mode !== 'DUNGEON') return;
    if (this.activeModal) return;

    this.lastClientX = e.clientX;
    this.lastClientY = e.clientY;
    this.hasMovedMouse = true;

    if (e.button === 2) {
      this.triggerSpinAttack();
      return;
    }
    this.mouseDown = true;
    this.tryPrimaryAction();
  };

  private handleMouseUp = () => {
    this.mouseDown = false;
  };

  private handleWheel = (e: WheelEvent) => {
    if (this.mode !== 'VILLAGE' && this.mode !== 'DUNGEON') return;
    if (this.activeModal) return;
    const order: ToolSlot[] = [0, 1, 2, 4];
    const idx = Math.max(0, order.indexOf(this.selectedSlot));
    const next = (idx + (e.deltaY > 0 ? 1 : -1) + order.length) % order.length;
    this.selectedSlot = order[next];
    this.emitHud();
  };

  private handleContextMenu = (e: MouseEvent) => {
    if (e.target === this.canvas) e.preventDefault();
  };

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('mousemove', this.handleMouseMove);
    window.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mouseup', this.handleMouseUp);
    window.addEventListener('wheel', this.handleWheel, { passive: true });
    window.addEventListener('contextmenu', this.handleContextMenu);
  }

  private unbindEvents(): void {
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('mousemove', this.handleMouseMove);
    window.removeEventListener('mousedown', this.handleMouseDown);
    window.removeEventListener('mouseup', this.handleMouseUp);
    window.removeEventListener('wheel', this.handleWheel);
    window.removeEventListener('contextmenu', this.handleContextMenu);
  }

  private resize(): void {
    const parent = this.canvas.parentElement;
    const w = parent ? parent.clientWidth : window.innerWidth;
    const h = parent ? parent.clientHeight : window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = Math.max(320, w);
    this.height = Math.max(320, h);
    this.canvas.width = Math.floor(this.width * dpr);
    this.canvas.height = Math.floor(this.height * dpr);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx.imageSmoothingEnabled = false;
    // Half-resolution offscreen lightmap for silky-soft 60fps 2D lighting
    this.lightCanvas.width = Math.max(160, Math.ceil(this.width / 2));
    this.lightCanvas.height = Math.max(160, Math.ceil(this.height / 2));
    this.threeWorld?.resize(this.width, this.height);
  }

  // --- Actions ---

  private triggerChainLightning(fromX: number, fromY: number, dmg: number, maxTargets: number, radius: number, excludeIds = new Set<number>()): void {
    if (!this.dungeon) return;
    let cx = fromX;
    let cy = fromY;
    let jumps = 0;
    const sorted = [...this.dungeon.enemies]
      .filter((e) => e.hp > 0 && !excludeIds.has(e.id))
      .sort((a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy));

    for (const target of sorted) {
      if (Math.hypot(target.x - cx, target.y - cy) > radius) continue;
      this.lightningArcs.push({
        x1: cx,
        y1: cy,
        x2: target.x,
        y2: target.y,
        color: '#6ce8ff',
        life: 0,
        maxLife: 0.22,
      });
      this.damageEnemy(target, dmg, false, false, Math.atan2(target.y - cy, target.x - cx), 70, true);
      cx = target.x;
      cy = target.y;
      jumps++;
      if (jumps >= maxTargets) break;
    }
    if (jumps > 0) gameAudio.playLightning();
  }

  private tryDash(): void {
    if (this.dashCooldown > 0 || this.stamina < 18) return;
    let dx = 0;
    let dy = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) dy -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) dy += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) dx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) dx += 1;
    if (dx === 0 && dy === 0) {
      dx = Math.cos(this.aimAngle);
      dy = Math.sin(this.aimAngle);
    }
    const len = Math.hypot(dx, dy) || 1;
    this.dashDirX = dx / len;
    this.dashDirY = dy / len;
    this.dashTimer = 0.17;
    this.dashPostTimer = 0.26;
    this.dashCooldown = this.hasPerk('swift_step') ? 0.44 : 0.62;
    this.invulnTimer = Math.max(this.invulnTimer, 0.24);
    this.stamina -= 18;
    gameAudio.playDash();
    this.spawnBurst(this.px, this.py + 10, '#f2e0be', 8, 105);

    if ((this.hasRelic('stormstep_band') || this.hasBoon('storm_dash')) && this.dungeon) {
      this.spawnBurst(this.px, this.py, '#7ce0ff', 14, 175);
      const zapDmg = (this.hasBoon('storm_dash') ? 24 : 20) + this.save.level * 3;
      this.triggerChainLightning(this.px, this.py, zapDmg, this.hasBoon('storm_dash') ? 3 : 2, 155);
    }

    if (this.hasBoon('frost_aura') && this.dungeon) {
      this.particles.push({
        x: this.px,
        y: this.py,
        vx: 0,
        vy: 0,
        z: 0,
        vz: 0,
        size: 98,
        color: '#98e9ff',
        alpha: 0.78,
        life: 0,
        maxLife: 0.24,
        gravity: 0,
        kind: 'RING',
      });
      for (const e of [...this.dungeon.enemies]) {
        if (Math.hypot(e.x - this.px, e.y - this.py) < 120 + e.radius) {
          e.chillTimer = Math.max(e.chillTimer ?? 0, 2.8);
          this.damageEnemy(e, 10 + this.save.level * 2, false, false, Math.atan2(e.y - this.py, e.x - this.px), 80, true);
        }
      }
    }

    if (this.hasBoon('cinder_trail') && this.dungeon) {
      this.bombs.push({
        id: particleUid++,
        x: this.px,
        y: this.py,
        vx: 0,
        vy: 0,
        z: 4,
        vz: 40,
        fuse: 0.45,
        maxFuse: 0.85,
        radius: 82,
        damage: 34 + this.save.level * 4,
      });
    }
  }

  private tryPrimaryAction(): void {
    if (this.attackCooldown > 0) return;
    const speedFactor = this.hasPact('pact_fury') ? 0.78 : 1;

    if (this.selectedSlot === 0) {
      // Sword 3-hit directional combo + Hades Dash-Strike!
      const isDashStrike = this.dashTimer > 0 || this.dashPostTimer > 0;
      const step = this.comboStep;
      const isFinisher = step === 2 && !isDashStrike;
      this.attackCooldown = (isFinisher ? 0.34 : isDashStrike ? 0.19 : 0.21) * speedFactor;
      this.attackAnimTimer = 0.18;
      this.comboResetTimer = 0.72;
      if (isDashStrike) {
        this.dashPostTimer = 0;
      } else {
        this.comboStep = (step + 1) % 3;
      }

      const { dmg, isCrit, color } = this.getSwordDamage(isDashStrike);
      const finalDmg = Math.round(dmg * (isFinisher ? 1.38 : 1));
      const range = isDashStrike ? 84 : isFinisher ? 78 : 66;
      const arc = isDashStrike ? Math.PI * 0.92 : isFinisher ? Math.PI * 0.95 : Math.PI * 0.72;

      gameAudio.playSlash(step, isDashStrike);
      if (isDashStrike) {
        this.addFloatingText(this.px, this.py - 32, 'DASH STRIKE!', '#7ce8ff', 0.95);
      }
      this.slashes.push({
        x: this.px,
        y: this.py,
        angle: this.aimAngle,
        arc,
        range,
        timer: 0,
        duration: isFinisher || isDashStrike ? 0.18 : 0.14,
        color,
        coreColor: isCrit ? '#ffe066' : '#fff8e7',
        comboStep: step,
      });

      if (isDashStrike && this.hasBoon('frost_cast')) {
        this.projectiles.push({
          id: particleUid++,
          fromPlayer: true,
          kind: 'ICE_LANCE',
          x: this.px + Math.cos(this.aimAngle) * 22,
          y: this.py + Math.sin(this.aimAngle) * 22,
          vx: Math.cos(this.aimAngle) * 510,
          vy: Math.sin(this.aimAngle) * 510,
          radius: 10,
          damage: Math.round(finalDmg * 0.75),
          life: 0,
          maxLife: 0.75,
          pierce: 2,
          color: '#98e9ff',
          hitIds: new Set(),
        });
      }

      // Elemental weapon spark trail along arc
      if (this.save.swordTier >= 3) {
        const elemCol =
          this.save.swordTier === 3 ? '#8ee4ff' : this.save.swordTier === 4 ? '#ff8c3a' : '#ffe57f';
        for (let i = 0; i < (isFinisher ? 6 : 3); i++) {
          const sa = this.aimAngle + (Math.random() - 0.5) * arc;
          const sr = range * (0.55 + Math.random() * 0.4);
          this.particles.push({
            x: this.px + Math.cos(sa) * sr,
            y: this.py + Math.sin(sa) * sr,
            vx: Math.cos(sa) * 45,
            vy: Math.sin(sa) * 45,
            z: 14,
            vz: 40,
            size: 4 + Math.random() * 2,
            color: elemCol,
            alpha: 1,
            life: 0,
            maxLife: 0.26,
            gravity: 180,
            kind: 'SPARK',
          });
        }
      }

      // Starforge Blade (Tier 5) fires a piercing crescent wave on the 3rd-hit combo finisher!
      if (isFinisher && this.save.swordTier >= 5) {
        this.projectiles.push({
          id: particleUid++,
          fromPlayer: true,
          kind: 'CRESCENT_WAVE',
          x: this.px + Math.cos(this.aimAngle) * 26,
          y: this.py + Math.sin(this.aimAngle) * 26,
          vx: Math.cos(this.aimAngle) * 460,
          vy: Math.sin(this.aimAngle) * 460,
          radius: 19,
          damage: Math.round(finalDmg * 0.68),
          life: 0,
          maxLife: 0.72,
          pierce: 4,
          color: '#ffe57f',
          hitIds: new Set(),
        });
        this.spawnBurst(this.px + Math.cos(this.aimAngle) * 24, this.py + Math.sin(this.aimAngle) * 24, '#ffe57f', 10, 150);
      }

      // Slight forward lunge on finisher / Dash-Strike
      const lungePush = isDashStrike ? 180 : isFinisher ? 150 : 65;
      this.pvx += Math.cos(this.aimAngle) * lungePush;
      this.pvy += Math.sin(this.aimAngle) * lungePush;

      this.applyMeleeHit(range, arc, this.aimAngle, finalDmg, isCrit, false, isFinisher || isDashStrike ? 275 : 170, isDashStrike);
    } else if (this.selectedSlot === 4) {
      // Pickaxe: cracks armor & destroys ore rapidly
      const pick = PICKAXE_TIERS[Math.min(this.save.pickaxeTier, PICKAXE_TIERS.length - 1)];
      this.attackCooldown = 0.32;
      this.attackAnimTimer = 0.2;
      gameAudio.playSlash(2);
      this.slashes.push({
        x: this.px,
        y: this.py,
        angle: this.aimAngle,
        arc: Math.PI * 0.56,
        range: 60,
        timer: 0,
        duration: 0.15,
        color: '#a8b8c8',
        coreColor: '#ffffff',
        comboStep: 0,
      });
      this.applyMeleeHit(60, Math.PI * 0.65, this.aimAngle, pick.value, false, true, 180);
    } else if (this.selectedSlot === 1) {
      // Bow ranged shot
      if (this.stamina < 10) return;
      this.stamina -= 10;
      this.attackCooldown = 0.32;
      const baseDmg = Math.round(
        (SWORD_TIERS[this.save.swordTier].value * 0.9 + this.save.level * 2) *
          (this.hasPact('pact_glass_cannon') ? 1.45 : 1),
      );
      const angles = this.hasPerk('twin_volley') ? [this.aimAngle - 0.11, this.aimAngle + 0.11] : [this.aimAngle];
      for (const a of angles) {
        this.projectiles.push({
          id: particleUid++,
          fromPlayer: true,
          kind: 'ARROW',
          x: this.px + Math.cos(a) * 18,
          y: this.py + Math.sin(a) * 18,
          vx: Math.cos(a) * 520,
          vy: Math.sin(a) * 520,
          radius: 6,
          damage: baseDmg,
          life: 0,
          maxLife: 1.15,
          pierce: 0,
          color: this.hasBoon('cinder_split') ? '#ff8a3d' : '#f2c96b',
          hitIds: new Set(),
        });
      }
      gameAudio.playBow();
    } else if (this.selectedSlot === 2) {
      // Throw bouncing bomb
      if (this.save.bombs <= 0) {
        this.showToast('No bombs left');
        return;
      }
      this.save.bombs -= 1;
      persistSave(this.save);
      this.attackCooldown = 0.45;
      const dmgBase = this.hasPerk('blast_radius') ? 130 : 90;
      this.bombs.push({
        id: particleUid++,
        x: this.px,
        y: this.py,
        vx: Math.cos(this.aimAngle) * 235,
        vy: Math.sin(this.aimAngle) * 235,
        z: 14,
        vz: 145,
        fuse: 0,
        maxFuse: 1.15,
        radius: this.hasPerk('blast_radius') ? 128 : 96,
        damage: dmgBase + this.save.level * 6,
      });
      gameAudio.playDash();
      this.emitHud();
    } else if (this.selectedSlot === 3) {
      this.usePotion();
    }
  }

  private recordDummyHit(damage: number, isCrit: boolean): void {
    this.dummyHits.push({ time: this.time, dmg: damage });
    this.dummyLastHit = damage;
    this.dummyIdleTimer = 3.5;
    if (isCrit || damage > this.dummyMaxCrit) {
      this.dummyMaxCrit = Math.max(this.dummyMaxCrit, damage);
    }
  }

  private detonateExplosiveBarrel(p: WorldProp, props: WorldProp[]): void {
    const bx = p.x + p.w / 2;
    const by = p.y + p.h / 2;
    const idx = props.indexOf(p);
    if (idx !== -1) props.splice(idx, 1);

    gameAudio.playExplosion();
    this.addShake(11, 0.24);
    this.spawnBurst(bx, by, '#ff6a26', 28, 230);
    this.spawnBurst(bx, by, '#ffe066', 14, 150);
    this.particles.push({
      x: bx,
      y: by,
      vx: 0,
      vy: 0,
      z: 0,
      vz: 0,
      size: 112,
      color: '#ff6a26',
      alpha: 0.85,
      life: 0,
      maxLife: 0.26,
      gravity: 0,
      kind: 'RING',
    });
    this.decals.push({ x: bx, y: by, r: 44, color: '#1c120d', alpha: 0.52 });
    if (this.decals.length > 60) this.decals.shift();

    const floor = this.dungeon?.floor ?? 1;
    const blastDmg = 95 + floor * 14;
    if (this.dungeon) {
      for (const e of [...this.dungeon.enemies]) {
        if (Math.hypot(e.x - bx, e.y - by) <= 116 + e.radius) {
          this.damageEnemy(e, blastDmg, true, true, Math.atan2(e.y - by, e.x - bx), 310, true);
        }
      }
    }
    // Chain nearby barrels & breakables
    for (let j = props.length - 1; j >= 0; j--) {
      const other = props[j];
      if (!['EXPLOSIVE_BARREL', 'CRATE', 'BARREL', 'BOULDER'].includes(other.type)) continue;
      if (Math.hypot(other.x + other.w / 2 - bx, other.y + other.h / 2 - by) <= 112) {
        if (other.type === 'EXPLOSIVE_BARREL') {
          this.detonateExplosiveBarrel(other, props);
        } else {
          this.breakProp(other);
          props.splice(j, 1);
        }
      }
    }
    if (Math.hypot(this.px - bx, this.py - by) < 76) {
      this.damagePlayer(14 + floor * 2, bx, by);
    }
  }

  private applyMeleeHit(
    range: number,
    arc: number,
    angle: number,
    damage: number,
    isCrit: boolean,
    isPickaxe: boolean,
    knockback: number,
    isDashStrike = false,
  ): void {
    const props = this.dungeon ? this.dungeon.props : this.village.props;

    // Hit props (ore, crates, barrels, explosive barrels, training dummy)
    for (let i = props.length - 1; i >= 0; i--) {
      const p = props[i];
      if (
        !['CRATE', 'BARREL', 'EXPLOSIVE_BARREL', 'BOULDER', 'TRAINING_DUMMY', 'ORE_COPPER', 'ORE_IRON', 'ORE_FROST', 'ORE_EMBER', 'ORE_GOLD'].includes(
          p.type,
        )
      ) {
        continue;
      }
      const cx = p.x + p.w / 2;
      const cy = p.y + p.h / 2;
      const dist = Math.hypot(cx - this.px, cy - this.py);
      if (dist > range + 20) continue;
      const diff = Math.abs(normalizeAngle(Math.atan2(cy - this.py, cx - this.px) - angle));
      if (arc < Math.PI * 1.9 && diff > arc / 2 + 0.3) continue;

      p.flashTimer = 0.08;
      p.shakeTimer = 0.16;
      if (p.type === 'TRAINING_DUMMY') {
        gameAudio.playHit(isCrit);
        this.recordDummyHit(damage, isCrit);
        this.addFloatingText(cx, cy - 22, `${damage}${isCrit ? '!' : ''}`, isCrit ? '#ffd54f' : '#ffffff', isCrit ? 1.25 : 1);
        this.spawnBurst(cx, cy, '#d9b574', 6, 95);
        continue;
      }
      if (p.type === 'EXPLOSIVE_BARREL') {
        this.detonateExplosiveBarrel(p, props);
        continue;
      }
      const isOre = p.type.startsWith('ORE') || p.type === 'BOULDER';
      const propDmg = isOre ? (isPickaxe ? damage * 1.8 : damage * 0.65) : damage;
      p.hp -= propDmg;
      if (isOre) {
        gameAudio.playOreHit();
        this.spawnBurst(cx, cy, '#d6cfc7', 6, 120);
      } else {
        gameAudio.playHit(false);
        this.spawnBurst(cx, cy, '#b8824e', 7, 130);
      }
      if (p.hp <= 0) {
        this.breakProp(p);
        props.splice(i, 1);
      }
    }

    if (!this.dungeon) return;

    // Hit enemies
    let landedAny = false;
    const hitSet = new Set<number>();
    let firstTarget: Enemy | null = null;
    for (let i = this.dungeon.enemies.length - 1; i >= 0; i--) {
      const e = this.dungeon.enemies[i];
      const dist = Math.hypot(e.x - this.px, e.y - this.py);
      if (dist > range + e.radius) continue;
      const diff = Math.abs(normalizeAngle(Math.atan2(e.y - this.py, e.x - this.px) - angle));
      if (arc < Math.PI * 1.9 && diff > arc / 2 + 0.28) continue;

      hitSet.add(e.id);
      if (!firstTarget) firstTarget = e;
      this.damageEnemy(e, damage, isCrit, isPickaxe, Math.atan2(e.y - this.py, e.x - this.px), knockback, false, isDashStrike);
      landedAny = true;
    }

    if (landedAny && !isPickaxe && this.hasBoon('storm_chain') && firstTarget) {
      this.triggerChainLightning(firstTarget.x, firstTarget.y, Math.max(8, Math.round(damage * 0.45)), 2, 165, hitSet);
    }

    if (landedAny) {
      this.addShake(isCrit || isDashStrike ? 8.5 : 4.2, isCrit ? 0.16 : 0.09);
      this.hitStopTimer = Math.max(this.hitStopTimer, isCrit ? 0.062 : 0.028);
    }
  }

  private damageEnemy(
    e: Enemy,
    rawDmg: number,
    isCrit: boolean,
    isPickaxe: boolean,
    hitAngle: number,
    knockback: number,
    isSecondaryProc = false,
    isDashStrike = false,
  ): void {
    let finalDmg = rawDmg;
    if (this.hasBoon('frost_shatter') && (e.chillTimer ?? 0) > 0 && !isSecondaryProc) {
      finalDmg = Math.round(finalDmg * 1.25);
    }
    if (isCrit && this.hasRelic('bloodruby_sigil')) {
      finalDmg = Math.round(finalDmg * 1.15);
      this.hp = Math.min(this.getMaxHp(), this.hp + 4);
    }
    let armoredBlock = false;
    if (e.armored && !isPickaxe && e.state !== 'STUNNED') {
      finalDmg = Math.max(4, Math.round(rawDmg * 0.45));
      armoredBlock = true;
    } else if (e.armored && isPickaxe) {
      finalDmg = Math.round(rawDmg * 1.75);
      e.state = 'STUNNED';
      e.stateTimer = 1.2;
      this.addFloatingText(e.x, e.y - 34, 'CRACK!', '#ffd54f', 1.1);
    }

    e.hp -= finalDmg;
    e.flashTimer = 0.1;
    this.hitMarkerTimer = 0.14;
    const kbMul = e.isBoss ? 0.18 : 1;
    e.vx += Math.cos(hitAngle) * knockback * kbMul;
    e.vy += Math.sin(hitAngle) * knockback * kbMul;

    // Elemental weapon tier status procs + Cinderforge ignite boon
    if (!isPickaxe && !isSecondaryProc) {
      if (this.save.swordTier === 3) {
        const wasChilled = (e.chillTimer ?? 0) > 0;
        e.chillTimer = 2.6;
        this.spawnBurst(e.x, e.y, '#8ee4ff', 6, 110);
        if (!wasChilled) {
          this.addFloatingText(e.x, e.y - e.radius - 26, 'CHILL', '#8ee4ff', 0.85);
        }
      } else if (this.save.swordTier >= 4 || (this.hasBoon('cinder_split') && isDashStrike)) {
        const wasBurning = (e.burnTimer ?? 0) > 0;
        e.burnTimer = 3.2;
        e.burnTickTimer = e.burnTickTimer ?? 0.55;
        e.burnDmg = Math.max(6, Math.round(finalDmg * 0.22));
        this.spawnBurst(e.x, e.y, '#ff8a3d', 6, 120);
        if (!wasBurning) {
          this.addFloatingText(e.x, e.y - e.radius - 26, 'BURN', '#ff9c47', 0.85);
        }
      }
    }

    gameAudio.playHit(isCrit, armoredBlock);
    this.addFloatingText(
      e.x,
      e.y - e.radius - 10,
      `${finalDmg}${isCrit ? '!' : ''}`,
      armoredBlock ? '#b8c0c8' : isCrit ? '#ffd54f' : '#ffffff',
      isCrit ? 1.25 : 1,
    );
    this.spawnBurst(e.x, e.y, e.isBoss ? '#ffe082' : '#d6e39b', isCrit ? 10 : 6, 150);

    if (e.hp <= 0) {
      this.killEnemy(e, hitAngle);
    } else if (e.phase === 1 && e.isBoss && e.hp <= e.maxHp * 0.5 && this.dungeon) {
      e.phase = 2;
      this.addShake(11, 0.28);
      if (e.kind === 'BOSS_SLIME_KING' && !e.splitDone) {
        e.splitDone = true;
        this.showToast('King Bramble Slime splits!');
        this.addFloatingText(e.x, e.y - 46, 'PHASE 2!', '#a3ff54', 1.35);
        this.dungeon.enemies.push(spawnMinion('SLIME_GREEN', e.x - 56, e.y + 18, this.dungeon.floor));
        this.dungeon.enemies.push(spawnMinion('SLIME_GREEN', e.x + 56, e.y + 18, this.dungeon.floor));
        this.spawnBurst(e.x, e.y, '#7be36f', 24, 190);
      } else if (e.kind === 'BOSS_FROST_WARDEN') {
        this.showToast('Frostbone Warden summons a Blizzard!');
        this.addFloatingText(e.x, e.y - 46, 'GLACIAL FURY!', '#7ce0ff', 1.35);
        this.spawnBurst(e.x, e.y, '#7ce0ff', 28, 210);
      } else if (e.kind === 'BOSS_CINDER_COLOSSUS') {
        this.showToast('Cinder Colossus enters Meltdown!');
        this.addFloatingText(e.x, e.y - 50, 'MELTDOWN!', '#ff7b29', 1.4);
        this.spawnBurst(e.x, e.y, '#ff7b29', 30, 220);
      }
    }
  }

  private killEnemy(e: Enemy, hitAngle = Math.atan2(e.y - this.py, e.x - this.px)): void {
    if (!this.dungeon) return;
    const idx = this.dungeon.enemies.indexOf(e);
    if (idx !== -1) this.dungeon.enemies.splice(idx, 1);

    // Spawn physics ragdoll tumble ghost!
    this.dyingEnemies.push({
      id: particleUid++,
      kind: e.kind,
      x: e.x,
      y: e.y,
      vx: Math.cos(hitAngle) * (e.isBoss ? 140 : 230),
      vy: Math.sin(hitAngle) * (e.isBoss ? 140 : 230),
      z: 8,
      vz: e.isBoss ? 185 : 155,
      rotY: hitAngle,
      rotVel: (Math.random() > 0.5 ? 1 : -1) * (5 + Math.random() * 5),
      spinX: 0,
      life: 0,
      maxLife: e.isBoss ? 0.55 : 0.36,
    });

    gameAudio.playKill();
    this.addShake(e.isBoss ? 14 : 4.5, e.isBoss ? 0.35 : 0.1);
    this.hitStopTimer = Math.max(this.hitStopTimer, e.isBoss ? 0.09 : 0.035);
    const splatterColor = e.kind.includes('FROST')
      ? '#4aa8cf'
      : e.kind.includes('MAGMA') || e.kind.includes('CINDER')
      ? '#3d1d16'
      : e.kind === 'BAT' || e.kind === 'SHAMAN'
      ? '#3b2447'
      : '#3f7836';
    this.decals.push({ x: e.x, y: e.y + 8, r: e.isBoss ? 44 : 18 + Math.random() * 10, color: splatterColor, alpha: 0.42 });
    if (this.decals.length > 60) this.decals.shift();

    this.spawnBurst(e.x, e.y, e.kind.includes('FROST') ? '#8be0ff' : e.kind.includes('MAGMA') || e.kind.includes('CINDER') ? '#ff7733' : '#7ae36f', e.isBoss ? 36 : 14, 180);
    this.particles.push({
      x: e.x,
      y: e.y,
      vx: 0,
      vy: 0,
      z: 0,
      vz: 0,
      size: e.isBoss ? 92 : 38,
      color: e.isBoss ? '#ffe082' : '#fff6d6',
      alpha: 0.65,
      life: 0,
      maxLife: 0.22,
      gravity: 0,
      kind: 'RING',
    });

    // Pyre Burst / Rime Shatter boon death procs
    if (this.hasBoon('cinder_nova')) {
      this.spawnBurst(e.x, e.y, '#ff7d45', 14, 190);
      for (const other of [...this.dungeon.enemies]) {
        if (Math.hypot(other.x - e.x, other.y - e.y) <= 105 + other.radius) {
          other.burnTimer = 2.8;
          other.burnDmg = Math.max(6, Math.round(e.maxHp * 0.14));
          this.damageEnemy(other, 18 + this.save.level * 3, false, false, Math.atan2(other.y - e.y, other.x - e.x), 150, true);
        }
      }
    }
    if (this.hasBoon('frost_shatter') && (e.chillTimer ?? 0) > 0) {
      this.spawnBurst(e.x, e.y, '#98e9ff', 14, 180);
      for (const other of [...this.dungeon.enemies]) {
        if (Math.hypot(other.x - e.x, other.y - e.y) <= 115 + other.radius) {
          other.chillTimer = Math.max(other.chillTimer ?? 0, 2.4);
          this.damageEnemy(other, 20 + this.save.level * 3, false, false, Math.atan2(other.y - e.y, other.x - e.x), 140, true);
        }
      }
    }

    this.comboCount += 1;
    this.comboDecayTimer = 3.2;
    this.runStats.kills += 1;
    this.runStats.bestCombo = Math.max(this.runStats.bestCombo, this.comboCount);
    this.save.totalKills += 1;
    this.advanceBounty('SLAY_ENEMIES', 1);

    if (this.hasPerk('vampiric')) {
      const greedFactor = this.hasPact('pact_greed') ? 0.7 : 1;
      this.hp = Math.min(this.getMaxHp(), this.hp + Math.round(4 * greedFactor));
    }

    // Loot drops
    const goldMul =
      (this.hasPerk('lucky_prospect') ? 1.35 : 1) *
      (this.hasRelic('magnet_lodestone') ? 1.2 : 1) *
      (this.hasPact('pact_greed') ? 1.65 : 1);
    const goldAmt = Math.round(e.goldValue * goldMul);
    const coinCount = e.isBoss ? 10 : Math.min(4, Math.max(1, Math.floor(goldAmt / 8)));
    for (let i = 0; i < coinCount; i++) {
      this.spawnDrop('GOLD', e.x, e.y, Math.max(1, Math.round(goldAmt / coinCount)));
    }
    this.spawnDrop('XP', e.x, e.y, e.xpValue);

    if (Math.random() < 0.16) this.spawnDrop('HEART', e.x, e.y, 18);
    if (Math.random() < 0.08) this.spawnDrop('BOMB', e.x, e.y, 1);

    // Check active Trial Altar wave progression
    if (this.challengeActive && this.dungeon.enemies.length === 0 && this.challengeOrigin) {
      if (this.challengeWave === 1) {
        this.challengeWave = 2;
        this.showToast('Trial Wave 2 · Incoming!');
        const biome = getBiomeForFloor(this.dungeon.floor);
        const slimeKind = biome.id === 'FROST_CAVERN' ? 'SLIME_FROST' : biome.id === 'EMBER_CORE' ? 'SLIME_MAGMA' : 'SLIME_GREEN';
        const kinds: Array<Enemy['kind']> = ['ROCK_CRAB', 'ARCHER', 'SHAMAN', slimeKind];
        for (let k = 0; k < 4; k++) {
          const ang = (k / 4) * Math.PI * 2 + 0.4;
          const sx = this.challengeOrigin.x + Math.cos(ang) * 76;
          const sy = this.challengeOrigin.y + Math.sin(ang) * 76;
          const safeX = this.collidesAt(sx, sy, 18) ? this.challengeOrigin.x : sx;
          const safeY = this.collidesAt(sx, sy, 18) ? this.challengeOrigin.y : sy;
          this.dungeon.enemies.push(spawnMinion(kinds[k % kinds.length], safeX, safeY, this.dungeon.floor));
          this.spawnBurst(safeX, safeY, '#ff5a36', 12, 140);
        }
        return;
      } else if (this.challengeWave === 2) {
        this.challengeActive = false;
        this.challengeWave = 0;
        gameAudio.playChest();
        this.dungeon.props.push({
          id: particleUid++,
          type: 'CHEST',
          x: this.challengeOrigin.x - TILE_SIZE / 2,
          y: this.challengeOrigin.y - TILE_SIZE / 2 + 32,
          w: TILE_SIZE,
          h: TILE_SIZE,
          hp: 999,
          maxHp: 999,
          solid: true,
          flashTimer: 0,
          shakeTimer: 0,
        });
        this.spawnBurst(this.challengeOrigin.x, this.challengeOrigin.y, '#ffe066', 28, 210);
        this.showToast('Trial Complete! Chest & Gold Rewarded');
        this.spawnDrop('GOLD', this.challengeOrigin.x, this.challengeOrigin.y, 45 + this.dungeon.floor * 8);
      }
    }

    if (e.isBoss) {
      this.runStats.bossesSlain += 1;
      if (!this.save.bossesDefeated.includes(e.kind)) {
        this.save.bossesDefeated.push(e.kind);
      }
      this.advanceBounty('DEFEAT_BOSS', 1);
      this.spawnDrop('POTION', e.x, e.y, 1);
      const oreKind =
        this.dungeon.floor <= 3 ? 'ORE_IRON' : this.dungeon.floor <= 6 ? 'ORE_FROST' : 'ORE_EMBER';
      for (let i = 0; i < 4; i++) this.spawnDrop(oreKind, e.x, e.y, 1);
      this.openLadder();

      if (e.kind === 'BOSS_CINDER_COLOSSUS' && this.dungeon.floor === 9 && !this.save.endlessUnlocked) {
        this.save.endlessUnlocked = true;
        if (!this.save.unlockedCheckpoints.includes(10)) {
          this.save.unlockedCheckpoints.push(10);
          this.save.unlockedCheckpoints.sort((a, b) => a - b);
        }
        persistSave(this.save);
        this.mode = 'VICTORY';
        this.keys.clear();
        this.mouseDown = false;
        this.emitHud();
        return;
      }

      this.showToast(`${e.name} Defeated! Ladder opened`);
      persistSave(this.save);
    } else if (!this.ladderOpen) {
      const remaining = this.dungeon.enemies.length;
      if (remaining === 0 || remaining <= Math.floor(this.dungeon.totalEnemies * 0.28)) {
        this.openLadder();
      }
    }
  }

  private openLadder(): void {
    if (!this.dungeon || this.ladderSpawned) return;
    this.ladderOpen = true;
    this.ladderSpawned = true;
    this.dungeon.props.push({
      id: particleUid++,
      type: 'LADDER_DOWN',
      x: this.dungeon.ladderX - TILE_SIZE / 2,
      y: this.dungeon.ladderY - TILE_SIZE / 2,
      w: TILE_SIZE,
      h: TILE_SIZE,
      hp: 999,
      maxHp: 999,
      solid: false,
      flashTimer: 0,
      shakeTimer: 0,
    });
    this.spawnBurst(this.dungeon.ladderX, this.dungeon.ladderY, '#f2c96b', 20, 140);
    if (!this.dungeon.isBossFloor) {
      this.showToast('Way down revealed! Follow the golden arrow');
    }
  }

  private breakProp(p: WorldProp): void {
    const cx = p.x + p.w / 2;
    const cy = p.y + p.h / 2;
    const bonusOre = this.hasPact('pact_greed') ? 1 : 0;
    if (p.type.startsWith('ORE_')) {
      this.advanceBounty('MINE_ORES', 1);
    }
    if (p.type === 'ORE_COPPER') {
      this.spawnDrop('ORE_COPPER', cx, cy, 1);
      if (Math.random() < 0.45 + bonusOre) this.spawnDrop('ORE_COPPER', cx, cy, 1);
    } else if (p.type === 'ORE_IRON') {
      this.spawnDrop('ORE_IRON', cx, cy, 1);
      if (Math.random() < 0.4 + bonusOre) this.spawnDrop('ORE_IRON', cx, cy, 1);
    } else if (p.type === 'ORE_FROST') {
      this.spawnDrop('ORE_FROST', cx, cy, 1);
      if (Math.random() < 0.4 + bonusOre) this.spawnDrop('ORE_FROST', cx, cy, 1);
    } else if (p.type === 'ORE_EMBER') {
      this.spawnDrop('ORE_EMBER', cx, cy, 1);
      if (Math.random() < 0.45 + bonusOre) this.spawnDrop('ORE_EMBER', cx, cy, 1);
    } else if (p.type === 'ORE_GOLD') {
      this.spawnDrop('GOLD', cx, cy, 24);
      this.spawnDrop('GOLD', cx, cy, 18);
    } else if (p.type === 'CRATE' || p.type === 'BARREL') {
      if (Math.random() < 0.55) this.spawnDrop('GOLD', cx, cy, 8 + Math.floor(Math.random() * 8));
      if (Math.random() < 0.24) this.spawnDrop('HEART', cx, cy, 16);
      if (Math.random() < 0.14) this.spawnDrop('BOMB', cx, cy, 1);
    } else if (p.type === 'BOULDER') {
      if (Math.random() < 0.35) this.spawnDrop('GOLD', cx, cy, 10);
      if (Math.random() < 0.25) this.spawnDrop('ORE_COPPER', cx, cy, 1);
    }
  }

  private spawnDrop(kind: LootDrop['kind'], x: number, y: number, value: number): void {
    const a = Math.random() * Math.PI * 2;
    const sp = 55 + Math.random() * 85;
    this.drops.push({
      id: particleUid++,
      kind,
      x,
      y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      z: 10,
      vz: 110 + Math.random() * 75,
      value,
      life: 0,
      bobOffset: Math.random() * Math.PI * 2,
    });
  }

  private collectDrop(d: LootDrop): void {
    if (d.kind === 'GOLD') {
      this.save.gold += d.value;
      this.runStats.goldEarned += d.value;
      gameAudio.playCoin();
    } else if (d.kind === 'XP') {
      this.gainXp(d.value);
    } else if (d.kind === 'HEART') {
      this.hp = Math.min(this.getMaxHp(), this.hp + d.value);
      this.addFloatingText(this.px, this.py - 22, `+${d.value}`, '#7cf288', 1);
      gameAudio.playHeal();
    } else if (d.kind === 'POTION') {
      this.save.potions += d.value;
      this.addFloatingText(this.px, this.py - 22, '+1 Tonic', '#7cf288', 1);
      gameAudio.playHeal();
    } else if (d.kind === 'BOMB') {
      this.save.bombs += d.value;
      this.addFloatingText(this.px, this.py - 22, '+1 Bomb', '#ffb74d', 1);
      gameAudio.playCoin();
    } else if (d.kind === 'ORE_COPPER') {
      this.save.oreCopper += d.value;
      this.runStats.oresEarned += d.value;
      this.addFloatingText(this.px, this.py - 22, '+Copper', '#e08b4f', 0.95);
      gameAudio.playCoin();
    } else if (d.kind === 'ORE_IRON') {
      this.save.oreIron += d.value;
      this.runStats.oresEarned += d.value;
      this.addFloatingText(this.px, this.py - 22, '+Iron', '#d0d9e0', 0.95);
      gameAudio.playCoin();
    } else if (d.kind === 'ORE_FROST') {
      this.save.oreFrost += d.value;
      this.runStats.oresEarned += d.value;
      this.addFloatingText(this.px, this.py - 22, '+Frost', '#7ce0ff', 0.95);
      gameAudio.playCoin();
    } else if (d.kind === 'ORE_EMBER') {
      this.save.oreEmber += d.value;
      this.runStats.oresEarned += d.value;
      this.addFloatingText(this.px, this.py - 22, '+Ember', '#ff8c42', 0.95);
      gameAudio.playCoin();
    }
  }

  private gainXp(amount: number): void {
    this.save.xp += amount;
    const needed = xpForLevel(this.save.level);
    if (this.save.xp >= needed) {
      this.save.xp -= needed;
      this.save.level += 1;
      this.hp = this.getMaxHp();
      this.stamina = this.maxStamina;
      gameAudio.playLevelUp();
      this.spawnBurst(this.px, this.py, '#ffe066', 28, 190);
      this.addFloatingText(this.px, this.py - 40, `LEVEL ${this.save.level}!`, '#ffe066', 1.35);

      // Present 3-perk choice modal
      const available = PERK_POOL.filter((p) => !this.save.perks.includes(p.id));
      const pool = available.length >= 3 ? available : PERK_POOL;
      const shuffled = [...pool].sort(() => Math.random() - 0.5);
      this.perkChoices = shuffled.slice(0, 3);
      this.activeModal = 'LEVEL_UP';
      this.keys.clear();
      this.mouseDown = false;
      persistSave(this.save);
      this.emitHud();
    }
  }

  private tryInteract(): void {
    if (!this.nearTarget) return;
    const { kind, prop } = this.nearTarget;
    if (kind === 'ANVIL') {
      this.openModal('BLACKSMITH');
    } else if (kind === 'NPC_BLACKSMITH') {
      this.openNpcBountyBoard('BLACKSMITH');
    } else if (kind === 'NPC_HERBALIST') {
      this.openNpcBountyBoard('HERBALIST');
    } else if (kind === 'NPC_FOREMAN') {
      this.openNpcBountyBoard('FOREMAN');
    } else if (kind === 'CAMPFIRE') {
      this.hp = this.getMaxHp();
      this.stamina = this.maxStamina;
      gameAudio.playHeal();
      this.spawnBurst(this.px, this.py, '#ff9c47', 16, 130);
      this.addFloatingText(this.px, this.py - 28, 'WARMED & HEALED', '#ffd578', 1.05);
      this.showToast('Warmed by the Hearth · Full HP');
      this.emitHud();
    } else if (kind === 'GARDEN') {
      if (prop && prop.plotIndex !== undefined && this.save.plots[prop.plotIndex]?.ready) {
        this.harvestPlot(prop.plotIndex);
      } else {
        this.openModal('GARDEN');
      }
    } else if (kind === 'COTTAGE') {
      this.sleepAtCottage();
    } else if (kind === 'MINE_ENTRANCE') {
      if (this.save.unlockedCheckpoints.length > 1) {
        this.openModal('ELEVATOR');
      } else {
        this.enterDungeon(1);
      }
    } else if (kind === 'BOON_SHRINE' && prop && !prop.used) {
      this.pendingInteractProp = prop;
      const available = BOON_POOL.filter((b) => !this.runBoons.includes(b.id));
      const pool = available.length >= 3 ? available : BOON_POOL;
      this.boonChoices = [...pool].sort(() => Math.random() - 0.5).slice(0, 3);
      this.openModal('BOON_SHRINE');
    } else if (kind === 'PEDDLER') {
      this.openModal('PEDDLER');
    } else if (kind === 'CURSED_ALTAR' && prop && !prop.used) {
      this.pendingInteractProp = prop;
      const available = CURSED_PACTS.filter((c) => !this.cursedPacts.includes(c.id));
      this.cursedChoices = (available.length >= 2 ? available : CURSED_PACTS).slice(0, 2);
      this.openModal('CURSED_ALTAR');
    } else if (kind === 'CRYSTAL_HEAL' && prop && !prop.used) {
      prop.used = true;
      const greedFactor = this.hasPact('pact_greed') ? 0.7 : 1;
      const healAmt = Math.round(this.getMaxHp() * 0.48 * greedFactor);
      this.hp = Math.min(this.getMaxHp(), this.hp + healAmt);
      gameAudio.playHeal();
      this.spawnBurst(prop.x + prop.w / 2, prop.y + prop.h / 2, '#56f0b8', 22, 165);
      this.addFloatingText(this.px, this.py - 28, `+${healAmt} HP`, '#56f0b8', 1.15);
      this.showToast('Healing Crystal Attuned');
      this.emitHud();
    } else if (kind === 'TRIAL_ALTAR' && prop && !prop.used && this.dungeon) {
      prop.used = true;
      this.challengeActive = true;
      this.challengeWave = 1;
      const cx = prop.x + prop.w / 2;
      const cy = prop.y + prop.h / 2;
      this.challengeOrigin = { x: cx, y: cy };
      gameAudio.playCurse();
      this.addShake(9, 0.25);
      this.spawnBurst(cx, cy, '#ff4c29', 26, 200);
      this.showToast('Trial Begun! Survive 2 Waves');
      const biome = getBiomeForFloor(this.dungeon.floor);
      const slimeKind = biome.id === 'FROST_CAVERN' ? 'SLIME_FROST' : biome.id === 'EMBER_CORE' ? 'SLIME_MAGMA' : 'SLIME_GREEN';
      for (let k = 0; k < 3; k++) {
        const ang = (k / 3) * Math.PI * 2;
        const sx = cx + Math.cos(ang) * 74;
        const sy = cy + Math.sin(ang) * 74;
        const safeX = this.collidesAt(sx, sy, 18) ? cx : sx;
        const safeY = this.collidesAt(sx, sy, 18) ? cy : sy;
        const kindSpawn: Enemy['kind'] = k === 0 ? slimeKind : k === 1 ? 'BAT' : 'ARCHER';
        this.dungeon.enemies.push(spawnMinion(kindSpawn, safeX, safeY, this.dungeon.floor));
      }
      this.emitHud();
    } else if (kind === 'CHEST' && prop && prop.type === 'CHEST') {
      prop.type = 'CHEST_OPEN';
      gameAudio.playChest();
      const cx = prop.x + prop.w / 2;
      const cy = prop.y + prop.h / 2;
      this.spawnBurst(cx, cy, '#ffe066', 24, 175);
      const floor = this.dungeon?.floor ?? 1;
      for (let i = 0; i < 6; i++) this.spawnDrop('GOLD', cx, cy, 12 + floor * 3);
      this.spawnDrop('POTION', cx, cy, 1);
      this.spawnDrop('BOMB', cx, cy, 2);
      const oreKind = floor <= 3 ? 'ORE_IRON' : floor <= 6 ? 'ORE_FROST' : 'ORE_EMBER';
      this.spawnDrop(oreKind, cx, cy, 2);
      this.showToast('Treasure opened!');
    } else if (kind === 'LADDER_DOWN' && this.dungeon) {
      if (this.save.buffAttackFloors > 0) this.save.buffAttackFloors -= 1;
      if (this.save.buffSpeedFloors > 0) this.save.buffSpeedFloors -= 1;
      this.advanceCrops(0.5);
      this.advanceBounty('CLEAR_FLOORS', 1);
      const nextFloor = this.dungeon.floor + 1;
      this.loadFloor(nextFloor);
      this.showToast(`Floor ${nextFloor} · ${getFloorDisplayName(nextFloor)}`);
      this.emitHud();
    } else if (kind === 'LADDER_UP') {
      this.advanceCrops(0.5);
      persistSave(this.save);
      this.enterVillage(false);
    }
  }

  private damagePlayer(dmg: number, sourceX: number, sourceY: number): void {
    if (this.invulnTimer > 0 || this.mode !== 'DUNGEON') return;
    let finalDmg = dmg;
    if (this.hasPact('pact_glass_cannon')) {
      finalDmg = Math.round(finalDmg * 1.25);
    }
    if (this.hasRelic('frostguard_charm')) {
      finalDmg = Math.max(1, Math.round(finalDmg * 0.82));
      this.spawnBurst(this.px, this.py, '#86e3ff', 10, 145);
      if (this.dungeon) {
        for (const e of this.dungeon.enemies) {
          if (Math.hypot(e.x - this.px, e.y - this.py) < 118) {
            e.chillTimer = Math.max(e.chillTimer ?? 0, 2.4);
          }
        }
      }
    }
    this.hp = Math.max(0, this.hp - finalDmg);
    this.invulnTimer = 0.72;
    this.playerFlashTimer = 0.14;
    const angle = Math.atan2(this.py - sourceY, this.px - sourceX);
    this.pvx += Math.cos(angle) * 260;
    this.pvy += Math.sin(angle) * 260;
    gameAudio.playPlayerHurt();
    this.addShake(8, 0.18);
    this.addFloatingText(this.px, this.py - 28, `-${finalDmg}`, '#ff6b6b', 1.18);
    this.spawnBurst(this.px, this.py, '#ff6b6b', 10, 140);

    if (this.hp <= 0) {
      this.mode = 'GAME_OVER';
      this.keys.clear();
      this.mouseDown = false;
      persistSave(this.save);
      this.emitHud();
    }
  }

  // --- Update Loop ---

  private update(dt: number): void {
    this.time += dt;
    this.lastDt = dt;

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toast = null;
    }

    if (this.bossIntroTimer > 0) {
      this.bossIntroTimer -= dt;
      if (this.bossIntroTimer <= 0) {
        this.bossIntroTimer = 0;
        this.bossIntro = null;
      }
    }

    if (this.mode === 'TITLE') {
      gameAudio.setMusicScene('TITLE', 0);
      // Gentle scenic camera drift across the village camp
      this.camX = this.village.spawnX + Math.sin(this.time * 0.25) * 90;
      this.camY = 8.0 * TILE_SIZE + Math.cos(this.time * 0.2) * 35;
      return;
    }

    if (this.mode === 'PAUSED' || this.mode === 'GAME_OVER' || this.mode === 'VICTORY' || this.activeModal) {
      return;
    }

    if (this.hitStopTimer > 0) {
      this.hitStopTimer -= dt;
      return;
    }

    this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    this.attackAnimTimer = Math.max(0, this.attackAnimTimer - dt);
    this.comboResetTimer = Math.max(0, this.comboResetTimer - dt);
    if (this.comboResetTimer <= 0) this.comboStep = 0;
    if (this.dashTimer <= 0 && this.dashPostTimer > 0) {
      this.dashPostTimer = Math.max(0, this.dashPostTimer - dt);
    }
    this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    this.playerFlashTimer = Math.max(0, this.playerFlashTimer - dt);
    this.hitMarkerTimer = Math.max(0, this.hitMarkerTimer - dt);
    this.spinCooldown = Math.max(0, this.spinCooldown - dt);
    if (this.comboDecayTimer > 0) {
      this.comboDecayTimer -= dt;
      if (this.comboDecayTimer <= 0) this.comboCount = 0;
    }

    // Update Training Dummy rolling DPS window
    while (this.dummyHits.length > 0 && this.time - this.dummyHits[0].time > 3.0) {
      this.dummyHits.shift();
    }
    if (this.dummyIdleTimer > 0) {
      this.dummyIdleTimer = Math.max(0, this.dummyIdleTimer - dt);
      if (this.dummyIdleTimer <= 0) this.dummyMaxCrit = 0;
    }

    if (this.shakeTimer > 0) {
      this.shakeTimer -= dt;
      if (this.shakeTimer <= 0) this.shakeMag = 0;
    }

    // Stamina regen
    const regen = this.hasPerk('deep_breath') ? 38 : 26;
    this.stamina = Math.min(this.maxStamina, this.stamina + regen * dt);

    // Top-down player movement
    let ix = 0;
    let iy = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) iy -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) iy += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) ix -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) ix += 1;
    const moving = Math.hypot(ix, iy) > 0.01;

    if (this.dashTimer > 0) {
      this.dashTimer -= dt;
      const dashSpeed = 590;
      this.moveEntityWithCollision(this.dashDirX * dashSpeed * dt, this.dashDirY * dashSpeed * dt, 13);
      this.afterimages.push({ x: this.px, y: this.py, dir: this.pDir, life: 0, maxLife: 0.16 });
    } else {
      const spd = this.getMoveSpeed();
      if (moving) {
        const len = Math.hypot(ix, iy);
        ix /= len;
        iy /= len;
        this.walkPhase += dt;
        this.stepTimer -= dt;
        if (this.stepTimer <= 0) {
          this.stepTimer = 0.28;
          gameAudio.playFootstep(this.dungeon ? 'STONE' : 'GRASS');
          const dustColor = !this.dungeon
            ? '#c9be8d'
            : getBiomeForFloor(this.dungeon.floor).id === 'FROST_CAVERN'
            ? '#bfe8ff'
            : '#a1917e';
          for (let d = 0; d < 2; d++) {
            this.particles.push({
              x: this.px + (Math.random() - 0.5) * 10,
              y: this.py + 8 + (Math.random() - 0.5) * 6,
              vx: -ix * (18 + Math.random() * 18) + (Math.random() - 0.5) * 16,
              vy: -iy * (18 + Math.random() * 18) + (Math.random() - 0.5) * 16,
              z: 2,
              vz: 16 + Math.random() * 14,
              size: 4 + Math.random() * 3,
              color: dustColor,
              alpha: 0.55,
              life: 0,
              maxLife: 0.34,
              gravity: 40,
              kind: 'SQUARE',
            });
          }
        }
      }
      const targetVx = ix * spd;
      const targetVy = iy * spd;
      this.pvx += (targetVx - this.pvx) * Math.min(1, dt * 16);
      this.pvy += (targetVy - this.pvy) * Math.min(1, dt * 16);
      this.moveEntityWithCollision(this.pvx * dt, this.pvy * dt, 13);
    }

    // Top-down aim angle (raycast onto 3D ground plane when in 3D mode)
    if (this.hasMovedMouse) {
      if (this.viewMode === '3D' && this.threeWorld) {
        const hit = this.threeWorld.getAimWorldPoint(this.lastClientX, this.lastClientY);
        if (hit) {
          this.aimAngle = Math.atan2(hit.y - this.py, hit.x - this.px);
        }
      } else {
        const worldMx = this.mouseX + this.camX - this.width / 2;
        const worldMy = this.mouseY + this.camY - this.height / 2;
        this.aimAngle = Math.atan2(worldMy - this.py, worldMx - this.px);
      }
    } else if (moving) {
      this.aimAngle = Math.atan2(iy, ix);
    }
    const cos = Math.cos(this.aimAngle);
    const sin = Math.sin(this.aimAngle);
    if (Math.abs(cos) > Math.abs(sin)) this.pDir = cos > 0 ? 2 : 1;
    else this.pDir = sin > 0 ? 0 : 3;

    // Hold-to-attack convenience
    if (this.mouseDown && this.attackCooldown <= 0 && (this.selectedSlot === 0 || this.selectedSlot === 1 || this.selectedSlot === 4)) {
      this.tryPrimaryAction();
    }

    // Smooth camera follow
    this.camX += (this.px - this.camX) * Math.min(1, dt * 9);
    this.camY += (this.py - this.camY) * Math.min(1, dt * 9);

    // Update room discovery for minimap
    if (this.dungeon) {
      const ptx = this.px / TILE_SIZE;
      const pty = this.py / TILE_SIZE;
      for (const room of this.dungeon.rooms) {
        if (!room.explored && ptx >= room.x - 1 && ptx <= room.x + room.w + 1 && pty >= room.y - 1 && pty <= room.y + room.h + 1) {
          room.explored = true;
        }
      }
    }

    // Update props flash/shake + spike trap cycle collisions
    const props = this.dungeon ? this.dungeon.props : this.village.props;
    for (const p of props) {
      if (p.flashTimer > 0) p.flashTimer -= dt;
      if (p.shakeTimer > 0) p.shakeTimer -= dt;
      if (p.type === 'SPIKE_TRAP' && this.dungeon) {
        const cycle = (this.time + (p.trapPhase ?? 0)) % 3.0;
        if (cycle >= 2.4) {
          const cx = p.x + p.w / 2;
          const cy = p.y + p.h / 2;
          if (Math.hypot(this.px - cx, this.py - cy) < 22 && this.dashTimer <= 0) {
            gameAudio.playSpikeTrap();
            this.damagePlayer(14 + this.dungeon.floor * 2, cx, cy);
          }
          for (const e of [...this.dungeon.enemies]) {
            if (e.isBoss || e.kind === 'BAT') continue;
            const lastTick = this.enemyTrapCooldown.get(e.id) ?? 0;
            if (this.time - lastTick > 0.7 && Math.hypot(e.x - cx, e.y - cy) < 22 + e.radius * 0.5) {
              this.enemyTrapCooldown.set(e.id, this.time);
              this.damageEnemy(e, 18 + this.dungeon.floor * 3, false, false, Math.atan2(e.y - cy, e.x - cx), 120, true);
            }
          }
        }
      }
    }

    this.updateNearbyInteractable();
    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.updateBombs(dt);
    this.updateHazards(dt);
    this.updateDrops(dt);
    this.updateEffects(dt);

    // Update adaptive music intensity smoothly
    if (this.dungeon) {
      const boss = this.dungeon.enemies.find((e) => e.isBoss);
      if (boss) {
        gameAudio.setMusicScene('BOSS', boss.phase === 2 ? 0.95 : 0.65);
      } else {
        const combatIntensity = this.dungeon.enemies.length > 0 ? Math.min(0.85, 0.25 + this.dungeon.enemies.length * 0.06) : 0.15;
        gameAudio.setMusicScene(getBiomeForFloor(this.dungeon.floor).id, combatIntensity);
      }
    } else {
      gameAudio.setMusicScene('VILLAGE', 0.1);
    }

    // Throttle React HUD snapshot updates
    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.08) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }
  }

  private moveEntityWithCollision(dx: number, dy: number, radius: number): void {
    const nextX = this.px + dx;
    if (!this.collidesAt(nextX, this.py, radius)) this.px = nextX;
    const nextY = this.py + dy;
    if (!this.collidesAt(this.px, nextY, radius)) this.py = nextY;
  }

  private collidesAt(x: number, y: number, radius: number): boolean {
    const tiles = this.dungeon ? this.dungeon.tiles : this.village.tiles;
    const props = this.dungeon ? this.dungeon.props : this.village.props;
    const rows = tiles.length;
    const cols = tiles[0].length;

    const minTx = Math.floor((x - radius) / TILE_SIZE);
    const maxTx = Math.floor((x + radius) / TILE_SIZE);
    const minTy = Math.floor((y - radius) / TILE_SIZE);
    const maxTy = Math.floor((y + radius) / TILE_SIZE);

    for (let ty = minTy; ty <= maxTy; ty++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        if (ty < 0 || ty >= rows || tx < 0 || tx >= cols) return true;
        const t = tiles[ty][tx];
        if (this.isSolidTile(t)) return true;
      }
    }

    for (const p of props) {
      if (!p.solid) continue;
      if (
        x + radius > p.x + 6 &&
        x - radius < p.x + p.w - 6 &&
        y + radius > p.y + 10 &&
        y - radius < p.y + p.h - 4
      ) {
        return true;
      }
    }
    return false;
  }

  private isSolidTile(t: TileType): boolean {
    return t === 'VOID' || t === 'WALL' || t === 'WALL_TOP' || t === 'WATER';
  }

  private updateNearbyInteractable(): void {
    this.nearTarget = null;
    this.interactPrompt = null;
    const props = this.dungeon ? this.dungeon.props : this.village.props;
    let bestDist = 86;

    for (const p of props) {
      const cx = p.x + p.w / 2;
      const cy = p.y + p.h / 2;
      const dist = Math.hypot(cx - this.px, cy - this.py);
      const limit = p.type === 'COTTAGE' || p.type === 'MINE_ENTRANCE' ? 120 : 80;
      if (dist > limit || dist > bestDist) continue;

      if (p.type === 'ANVIL') {
        bestDist = dist;
        this.nearTarget = { kind: 'ANVIL', prop: p };
        this.interactPrompt = 'Press E · Blacksmith Forge';
      } else if (p.type === 'NPC_BLACKSMITH') {
        bestDist = dist;
        this.nearTarget = { kind: 'NPC_BLACKSMITH', prop: p };
        this.interactPrompt = 'Press E · Talk to Garrick (Bounties)';
      } else if (p.type === 'NPC_HERBALIST') {
        bestDist = dist;
        this.nearTarget = { kind: 'NPC_HERBALIST', prop: p };
        this.interactPrompt = 'Press E · Talk to Rowan (Bounties)';
      } else if (p.type === 'NPC_FOREMAN') {
        bestDist = dist;
        this.nearTarget = { kind: 'NPC_FOREMAN', prop: p };
        this.interactPrompt = 'Press E · Talk to Maren (Bounties)';
      } else if (p.type === 'CAMPFIRE') {
        bestDist = dist;
        this.nearTarget = { kind: 'CAMPFIRE', prop: p };
        this.interactPrompt = 'Press E · Warm Up at Hearth (Full HP)';
      } else if (p.type === 'BOON_SHRINE' && !p.used) {
        bestDist = dist;
        this.nearTarget = { kind: 'BOON_SHRINE', prop: p };
        this.interactPrompt = 'Press E · Commune with Boon Shrine';
      } else if (p.type === 'PEDDLER') {
        bestDist = dist;
        this.nearTarget = { kind: 'PEDDLER', prop: p };
        this.interactPrompt = 'Press E · Cavern Peddler';
      } else if (p.type === 'CURSED_ALTAR' && !p.used) {
        bestDist = dist;
        this.nearTarget = { kind: 'CURSED_ALTAR', prop: p };
        this.interactPrompt = 'Press E · Cursed Pact Altar';
      } else if (p.type === 'CRYSTAL_HEAL' && !p.used) {
        bestDist = dist;
        this.nearTarget = { kind: 'CRYSTAL_HEAL', prop: p };
        this.interactPrompt = 'Press E · Attune Healing Crystal';
      } else if (p.type === 'TRIAL_ALTAR' && !p.used) {
        bestDist = dist;
        this.nearTarget = { kind: 'TRIAL_ALTAR', prop: p };
        this.interactPrompt = 'Press E · Begin Ambush Trial';
      } else if (p.type === 'GARDEN_PLOT') {
        bestDist = dist;
        this.nearTarget = { kind: 'GARDEN', prop: p };
        const plot = p.plotIndex !== undefined ? this.save.plots[p.plotIndex] : null;
        this.interactPrompt = plot?.ready ? 'Press E · Harvest Crop' : 'Press E · Garden Plots';
      } else if (p.type === 'COTTAGE') {
        bestDist = dist;
        this.nearTarget = { kind: 'COTTAGE', prop: p };
        this.interactPrompt = 'Press E · Rest & Save Day';
      } else if (p.type === 'MINE_ENTRANCE') {
        bestDist = dist;
        this.nearTarget = { kind: 'MINE_ENTRANCE', prop: p };
        this.interactPrompt =
          this.save.unlockedCheckpoints.length > 1 ? 'Press E · Mine Elevator' : 'Press E · Enter Mines';
      } else if (p.type === 'CHEST') {
        bestDist = dist;
        this.nearTarget = { kind: 'CHEST', prop: p };
        this.interactPrompt = 'Press E · Open Chest';
      } else if (p.type === 'LADDER_DOWN') {
        bestDist = dist;
        this.nearTarget = { kind: 'LADDER_DOWN', prop: p };
        this.interactPrompt = `Press E · Descend to Floor ${(this.dungeon?.floor ?? 1) + 1}`;
      } else if (p.type === 'LADDER_UP') {
        bestDist = dist;
        this.nearTarget = { kind: 'LADDER_UP', prop: p };
        this.interactPrompt = 'Press E · Return to Camp';
      }
    }
  }

  private updateEnemies(dt: number): void {
    if (!this.dungeon) return;

    for (const e of [...this.dungeon.enemies]) {
      if (e.hp <= 0) continue;
      e.animTime += dt;
      if (e.flashTimer > 0) e.flashTimer -= dt;
      e.stateTimer -= dt;

      if (e.chillTimer && e.chillTimer > 0) {
        e.chillTimer = Math.max(0, e.chillTimer - dt);
        if (Math.random() < dt * 4) {
          this.particles.push({
            x: e.x + (Math.random() - 0.5) * e.radius * 1.3,
            y: e.y + (Math.random() - 0.5) * e.radius * 0.8,
            vx: 0,
            vy: -16,
            z: 10,
            vz: 18,
            size: 3.5,
            color: '#9ee8ff',
            alpha: 0.75,
            life: 0,
            maxLife: 0.4,
            gravity: 0,
            kind: 'SPARK',
          });
        }
      }

      if (e.burnTimer && e.burnTimer > 0) {
        e.burnTimer = Math.max(0, e.burnTimer - dt);
        e.burnTickTimer = (e.burnTickTimer ?? 0.55) - dt;
        if (Math.random() < dt * 5) {
          this.particles.push({
            x: e.x + (Math.random() - 0.5) * e.radius * 1.2,
            y: e.y + (Math.random() - 0.5) * e.radius * 0.8,
            vx: (Math.random() - 0.5) * 20,
            vy: -24,
            z: 8,
            vz: 28,
            size: 4,
            color: '#ff903b',
            alpha: 0.85,
            life: 0,
            maxLife: 0.36,
            gravity: 0,
            kind: 'SPARK',
          });
        }
        if ((e.burnTickTimer ?? 0) <= 0) {
          e.burnTickTimer = 0.55;
          const bDmg = e.burnDmg ?? 5;
          e.hp -= bDmg;
          e.flashTimer = 0.06;
          this.addFloatingText(e.x, e.y - e.radius - 10, `${bDmg}`, '#ff9447', 0.85);
          if (e.hp <= 0) {
            this.killEnemy(e);
            continue;
          }
        }
      }

      const chillMul = (e.chillTimer ?? 0) > 0 ? 0.58 : 1;
      const moveSpeed = e.speed * chillMul;

      const dx = this.px - e.x;
      const dy = this.py - e.y;
      const dist = Math.hypot(dx, dy) || 1;
      const toPlayerAngle = Math.atan2(dy, dx);

      // Apply velocity drag
      e.vx *= Math.pow(0.05, dt);
      e.vy *= Math.pow(0.05, dt);

      if (e.state === 'STUNNED') {
        if (e.stateTimer <= 0) e.state = 'CHASE';
        this.moveEnemyWithSlide(e, e.vx * dt, e.vy * dt);
        continue;
      }

      if (e.isBoss) {
        this.updateBossAi(e, dt, dist, toPlayerAngle, chillMul);
      } else if (e.kind === 'ARCHER') {
        if (e.state === 'CHASE') {
          if (dist < 240 && dist > 110 && e.stateTimer <= 0) {
            e.state = 'TELEGRAPH';
            e.stateTimer = 0.65;
            e.attackAngle = toPlayerAngle;
          } else {
            const moveDir = dist < 120 ? -1 : dist > 230 ? 1 : 0;
            e.vx += Math.cos(toPlayerAngle) * moveSpeed * moveDir * dt * 8;
            e.vy += Math.sin(toPlayerAngle) * moveSpeed * moveDir * dt * 8;
          }
        } else if (e.state === 'TELEGRAPH') {
          e.attackAngle = toPlayerAngle;
          if (e.stateTimer <= 0) {
            this.projectiles.push({
              id: particleUid++,
              fromPlayer: false,
              kind: 'BONE',
              x: e.x,
              y: e.y,
              vx: Math.cos(e.attackAngle) * 285,
              vy: Math.sin(e.attackAngle) * 285,
              radius: 6,
              damage: e.damage,
              life: 0,
              maxLife: 2.2,
              pierce: 0,
              color: '#f5e8c8',
              hitIds: new Set(),
            });
            e.state = 'COOLDOWN';
            e.stateTimer = 1.45;
          }
        } else if (e.stateTimer <= 0) {
          e.state = 'CHASE';
          e.stateTimer = 0.5;
        }
      } else if (e.kind === 'SHAMAN') {
        if (e.state === 'CHASE') {
          if (dist < 270 && e.stateTimer <= 0) {
            e.state = 'TELEGRAPH';
            e.stateTimer = 0.6;
            this.hazards.push({
              id: particleUid++,
              x: this.px,
              y: this.py,
              radius: 52,
              timer: 0,
              duration: 0.95,
              damage: e.damage,
              color: '#a3eb6e',
              triggered: false,
              kind: 'BURST',
            });
          } else if (dist > 160) {
            e.vx += Math.cos(toPlayerAngle) * moveSpeed * dt * 6;
            e.vy += Math.sin(toPlayerAngle) * moveSpeed * dt * 6;
          }
        } else if (e.stateTimer <= 0) {
          e.state = 'CHASE';
          e.stateTimer = 2.0;
        }
      } else {
        // Melee lungers: Slimes, Bats, Rock Crabs
        if (e.state === 'CHASE' && dist < 340) {
          if (dist < (e.kind === 'BAT' ? 145 : 118) && e.stateTimer <= 0) {
            e.state = 'TELEGRAPH';
            e.stateTimer = e.kind === 'BAT' ? 0.34 : 0.48;
            e.attackAngle = toPlayerAngle;
          } else {
            const sway = e.kind === 'BAT' ? Math.sin(this.time * 7 + e.id) * 0.65 : 0;
            e.vx += Math.cos(toPlayerAngle + sway) * moveSpeed * dt * 7;
            e.vy += Math.sin(toPlayerAngle + sway) * moveSpeed * dt * 7;
          }
        } else if (e.state === 'TELEGRAPH') {
          if (e.stateTimer <= 0) {
            e.state = 'ATTACK';
            e.stateTimer = 0.28;
            const lunge = (e.kind === 'BAT' ? 320 : 280) * chillMul;
            e.vx = Math.cos(e.attackAngle) * lunge;
            e.vy = Math.sin(e.attackAngle) * lunge;
          }
        } else if (e.state === 'ATTACK') {
          if (e.stateTimer <= 0) {
            e.state = 'COOLDOWN';
            e.stateTimer = 0.65;
          }
        } else if (e.state === 'COOLDOWN' && e.stateTimer <= 0) {
          e.state = 'CHASE';
          e.stateTimer = 0.5;
        }
      }

      this.moveEnemyWithSlide(e, e.vx * dt, e.vy * dt);

      // Contact damage with player
      if (Math.hypot(this.px - e.x, this.py - e.y) < e.radius + 13) {
        this.damagePlayer(e.damage, e.x, e.y);
      }
    }
  }

  private updateBossAi(e: Enemy, dt: number, dist: number, toPlayerAngle: number, chillMul = 1): void {
    if (!this.dungeon) return;
    const bossSpeed = e.speed * chillMul * (e.phase === 2 ? 1.18 : 1);
    if (e.state === 'CHASE') {
      e.vx += Math.cos(toPlayerAngle) * bossSpeed * dt * 5;
      e.vy += Math.sin(toPlayerAngle) * bossSpeed * dt * 5;
      if (e.stateTimer <= 0 && dist < 500) {
        e.state = 'TELEGRAPH';
        e.attackAngle = toPlayerAngle;
        e.stateTimer = e.phase === 2 ? 0.48 : 0.58;
      }
    } else if (e.state === 'TELEGRAPH') {
      if (e.stateTimer <= 0) {
        e.state = 'ATTACK';
        e.stateTimer = 0.42;
        if (e.kind === 'BOSS_SLIME_KING') {
          e.vx = Math.cos(e.attackAngle) * (e.phase === 2 ? 430 : 380) * chillMul;
          e.vy = Math.sin(e.attackAngle) * (e.phase === 2 ? 430 : 380) * chillMul;
          this.addShake(e.phase === 2 ? 8 : 6, 0.18);
          const count = e.phase === 2 ? 12 : 7;
          for (let i = 0; i < count; i++) {
            const a = (i / count) * Math.PI * 2 + this.time;
            this.projectiles.push({
              id: particleUid++,
              fromPlayer: false,
              kind: 'SHOCKWAVE',
              x: e.x,
              y: e.y,
              vx: Math.cos(a) * (e.phase === 2 ? 215 : 190),
              vy: Math.sin(a) * (e.phase === 2 ? 215 : 190),
              radius: 9,
              damage: Math.round(e.damage * 0.8),
              life: 0,
              maxLife: 1.55,
              pierce: 0,
              color: '#88f575',
              hitIds: new Set(),
            });
          }
          // Phase 2 signature: summon reinforcements if outnumbered minions are cleared
          if (e.phase === 2 && this.dungeon.enemies.length < 4) {
            const ang = Math.random() * Math.PI * 2;
            const mx = e.x + Math.cos(ang) * 58;
            const my = e.y + Math.sin(ang) * 58;
            if (!this.collidesAt(mx, my, 16)) {
              this.dungeon.enemies.push(spawnMinion('SLIME_GREEN', mx, my, this.dungeon.floor));
              this.spawnBurst(mx, my, '#7be36f', 10, 120);
            }
          }
        } else if (e.kind === 'BOSS_FROST_WARDEN') {
          e.vx = Math.cos(e.attackAngle) * 440 * chillMul;
          e.vy = Math.sin(e.attackAngle) * 440 * chillMul;
          for (let i = -2; i <= 2; i++) {
            const a = e.attackAngle + i * 0.24;
            this.projectiles.push({
              id: particleUid++,
              fromPlayer: false,
              kind: 'FROST_SHARD',
              x: e.x,
              y: e.y,
              vx: Math.cos(a) * 300,
              vy: Math.sin(a) * 300,
              radius: 8,
              damage: e.damage,
              life: 0,
              maxLife: 1.8,
              pierce: 0,
              color: '#8ce6ff',
              hitIds: new Set(),
            });
          }
          // Phase 2 signature: cross-lance frost volley + lingering blizzard pools
          if (e.phase === 2) {
            for (let i = 0; i < 4; i++) {
              const a = e.attackAngle + (i * Math.PI) / 2 + Math.PI / 4;
              this.projectiles.push({
                id: particleUid++,
                fromPlayer: false,
                kind: 'ICE_LANCE',
                x: e.x,
                y: e.y,
                vx: Math.cos(a) * 345,
                vy: Math.sin(a) * 345,
                radius: 9,
                damage: Math.round(e.damage * 1.05),
                life: 0,
                maxLife: 1.9,
                pierce: 0,
                color: '#d4f6ff',
                hitIds: new Set(),
              });
            }
            if (this.hazards.filter((h) => h.kind === 'BLIZZARD').length < 3) {
              for (let k = 0; k < 2; k++) {
                this.hazards.push({
                  id: particleUid++,
                  x: this.px + (Math.random() - 0.5) * 140,
                  y: this.py + (Math.random() - 0.5) * 140,
                  radius: 64,
                  timer: 0,
                  duration: 4.4,
                  damage: e.damage,
                  color: '#7ce0ff',
                  triggered: false,
                  kind: 'BLIZZARD',
                  tickTimer: 0.45,
                });
              }
            }
          }
        } else if (e.kind === 'BOSS_CINDER_COLOSSUS') {
          this.addShake(e.phase === 2 ? 12 : 9, 0.24);
          const meteorCount = e.phase === 2 ? 5 : 3;
          for (let i = 0; i < meteorCount; i++) {
            const ox = (Math.random() - 0.5) * 200;
            const oy = (Math.random() - 0.5) * 180;
            this.hazards.push({
              id: particleUid++,
              x: this.px + ox * 0.65,
              y: this.py + oy * 0.65,
              radius: e.phase === 2 ? 64 : 58,
              timer: 0,
              duration: e.phase === 2 ? 0.78 : 0.9,
              damage: e.damage,
              color: '#ff7b29',
              triggered: false,
              kind: e.phase === 2 ? 'METEOR' : 'BURST',
            });
          }
          const orbCount = e.phase === 2 ? 14 : 10;
          e.spiralAngle = (e.spiralAngle ?? 0) + 0.55;
          for (let i = 0; i < orbCount; i++) {
            const a = (i / orbCount) * Math.PI * 2 + (e.phase === 2 ? e.spiralAngle : 0);
            this.projectiles.push({
              id: particleUid++,
              fromPlayer: false,
              kind: 'FIRE_ORB',
              x: e.x,
              y: e.y,
              vx: Math.cos(a) * (e.phase === 2 ? 235 : 215),
              vy: Math.sin(a) * (e.phase === 2 ? 235 : 215),
              radius: 9,
              damage: Math.round(e.damage * 0.85),
              life: 0,
              maxLife: 1.95,
              pierce: 0,
              color: '#ff8a3d',
              hitIds: new Set(),
            });
          }
        }
      }
    } else if (e.state === 'ATTACK' && e.stateTimer <= 0) {
      e.state = 'COOLDOWN';
      e.stateTimer = e.phase === 2 ? 0.72 : 1.1;
    } else if (e.state === 'COOLDOWN' && e.stateTimer <= 0) {
      e.state = 'CHASE';
      e.stateTimer = e.phase === 2 ? 0.55 : 0.7;
    }
  }

  private moveEnemyWithSlide(e: Enemy, dx: number, dy: number): void {
    const nx = e.x + dx;
    if (!this.collidesAt(nx, e.y, e.radius * 0.72)) e.x = nx;
    const ny = e.y + dy;
    if (!this.collidesAt(e.x, ny, e.radius * 0.72)) e.y = ny;
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      if (p.life >= p.maxLife || this.collidesAt(p.x, p.y, 4)) {
        this.spawnBurst(p.x, p.y, p.color, 4, 80);
        this.projectiles.splice(i, 1);
        continue;
      }

      if (p.fromPlayer) {
        const props = this.dungeon ? this.dungeon.props : this.village.props;
        let hitProp = false;
        for (const wp of props) {
          if (wp.type !== 'EXPLOSIVE_BARREL' && wp.type !== 'TRAINING_DUMMY') continue;
          const cx = wp.x + wp.w / 2;
          const cy = wp.y + wp.h / 2;
          if (Math.hypot(p.x - cx, p.y - cy) < 22 + p.radius) {
            if (wp.type === 'EXPLOSIVE_BARREL') {
              this.detonateExplosiveBarrel(wp, props);
              hitProp = true;
              break;
            } else if (wp.type === 'TRAINING_DUMMY') {
              wp.flashTimer = 0.08;
              wp.shakeTimer = 0.14;
              gameAudio.playHit(false);
              this.recordDummyHit(p.damage, false);
              this.addFloatingText(cx, cy - 22, `${p.damage}`, '#ffffff', 1);
              this.spawnBurst(cx, cy, '#d9b574', 5, 90);
              hitProp = true;
              break;
            }
          }
        }
        if (hitProp && p.pierce <= 0) {
          this.projectiles.splice(i, 1);
          continue;
        }
      }

      if (p.fromPlayer && this.dungeon) {
        let destroyed = false;
        for (const e of [...this.dungeon.enemies]) {
          if (p.hitIds.has(e.id)) continue;
          if (Math.hypot(p.x - e.x, p.y - e.y) < e.radius + p.radius) {
            p.hitIds.add(e.id);
            this.damageEnemy(e, p.damage, p.kind === 'CRESCENT_WAVE', false, Math.atan2(p.vy, p.vx), 130);
            if (this.hasBoon('cinder_split') && e.hp > 0) {
              e.burnTimer = 2.8;
              e.burnTickTimer = e.burnTickTimer ?? 0.55;
              e.burnDmg = Math.max(5, Math.round(p.damage * 0.2));
            }
            if (p.kind === 'ICE_LANCE' && e.hp > 0) {
              e.chillTimer = Math.max(e.chillTimer ?? 0, 2.5);
            }
            if (p.pierce > 0) {
              p.pierce -= 1;
            } else {
              destroyed = true;
              break;
            }
          }
        }
        if (destroyed) this.projectiles.splice(i, 1);
      } else if (!p.fromPlayer) {
        if (Math.hypot(p.x - this.px, p.y - this.py) < 14 + p.radius) {
          this.damagePlayer(p.damage, p.x, p.y);
          this.projectiles.splice(i, 1);
        }
      }
    }
  }

  private updateBombs(dt: number): void {
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const b = this.bombs[i];
      b.fuse += dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.vx *= Math.pow(0.18, dt);
      b.vy *= Math.pow(0.18, dt);
      b.vz -= 460 * dt;
      b.z += b.vz * dt;
      if (b.z < 0) {
        b.z = 0;
        b.vz = Math.abs(b.vz) * 0.42;
      }
      if (this.collidesAt(b.x, b.y, 8)) {
        b.vx *= -0.5;
        b.vy *= -0.5;
      }

      if (b.fuse >= b.maxFuse) {
        this.detonateBomb(b);
        this.bombs.splice(i, 1);
      }
    }
  }

  private detonateBomb(b: BombEntity): void {
    gameAudio.playExplosion();
    this.addShake(12, 0.28);
    this.spawnBurst(b.x, b.y, '#ff9838', 26, 230);
    this.spawnBurst(b.x, b.y, '#ffe066', 14, 150);
    this.particles.push({
      x: b.x,
      y: b.y,
      vx: 0,
      vy: 0,
      z: 0,
      vz: 0,
      size: b.radius,
      color: '#ff9633',
      alpha: 0.75,
      life: 0,
      maxLife: 0.26,
      gravity: 0,
      kind: 'RING',
    });
    this.decals.push({ x: b.x, y: b.y, r: b.radius * 0.45, color: '#1c120d', alpha: 0.52 });
    if (this.decals.length > 60) this.decals.shift();

    const props = this.dungeon ? this.dungeon.props : this.village.props;
    for (let i = props.length - 1; i >= 0; i--) {
      const p = props[i];
      if (!['CRATE', 'BARREL', 'EXPLOSIVE_BARREL', 'BOULDER', 'ORE_COPPER', 'ORE_IRON', 'ORE_FROST', 'ORE_EMBER', 'ORE_GOLD'].includes(p.type)) {
        continue;
      }
      if (Math.hypot(p.x + p.w / 2 - b.x, p.y + p.h / 2 - b.y) <= b.radius + 18) {
        if (p.type === 'EXPLOSIVE_BARREL') {
          this.detonateExplosiveBarrel(p, props);
        } else {
          this.breakProp(p);
          props.splice(i, 1);
        }
      }
    }

    if (this.dungeon) {
      for (const e of [...this.dungeon.enemies]) {
        const d = Math.hypot(e.x - b.x, e.y - b.y);
        if (d <= b.radius + e.radius) {
          this.damageEnemy(e, b.damage, true, true, Math.atan2(e.y - b.y, e.x - b.x), 340);
        }
      }
    }
  }

  private updateHazards(dt: number): void {
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i];
      h.timer += dt;
      if (h.kind === 'BLIZZARD') {
        if (Math.random() < dt * 8) {
          const a = Math.random() * Math.PI * 2;
          const r = Math.random() * h.radius;
          this.particles.push({
            x: h.x + Math.cos(a) * r,
            y: h.y + Math.sin(a) * r,
            vx: (Math.random() - 0.5) * 26,
            vy: -18,
            z: 8,
            vz: 22,
            size: 3.5,
            color: '#c2f2ff',
            alpha: 0.78,
            life: 0,
            maxLife: 0.45,
            gravity: 0,
            kind: 'SPARK',
          });
        }
        h.tickTimer = (h.tickTimer ?? 0.55) - dt;
        if ((h.tickTimer ?? 0) <= 0) {
          h.tickTimer = 0.68;
          if (Math.hypot(this.px - h.x, this.py - h.y) <= h.radius) {
            this.damagePlayer(Math.max(4, Math.round(h.damage * 0.45)), h.x, h.y);
          }
        }
        if (h.timer >= h.duration) {
          this.hazards.splice(i, 1);
        }
      } else if (h.timer >= h.duration) {
        this.spawnBurst(h.x, h.y, h.color, h.kind === 'METEOR' ? 24 : 18, 165);
        this.addShake(h.kind === 'METEOR' ? 7 : 5, 0.16);
        if (Math.hypot(this.px - h.x, this.py - h.y) <= h.radius) {
          this.damagePlayer(h.damage, h.x, h.y);
        }
        this.hazards.splice(i, 1);
      }
    }
  }

  private updateDrops(dt: number): void {
    const magnetRange = this.hasRelic('magnet_lodestone') ? 235 : 110;
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.life += dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.vx *= Math.pow(0.08, dt);
      d.vy *= Math.pow(0.08, dt);
      d.vz -= 420 * dt;
      d.z += d.vz * dt;
      if (d.z < 0) {
        d.z = 0;
        d.vz = Math.abs(d.vz) * 0.35;
      }

      const dist = Math.hypot(this.px - d.x, this.py - d.y);
      if (dist < magnetRange && d.life > 0.16) {
        const pull = (magnetRange > 150 ? 480 : 360) * (1 - dist / (magnetRange + 30)) + 140;
        const a = Math.atan2(this.py - d.y, this.px - d.x);
        d.x += Math.cos(a) * pull * dt;
        d.y += Math.sin(a) * pull * dt;
      }
      if (dist < 24 && d.life > 0.14) {
        this.collectDrop(d);
        this.drops.splice(i, 1);
      }
    }
  }

  private updateEffects(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vz -= p.gravity * dt;
      p.z = Math.max(0, p.z + p.vz * dt);
      p.alpha = 1 - p.life / p.maxLife;
    }

    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.life += dt;
      t.y += t.vy * dt;
      t.vy *= Math.pow(0.25, dt);
      if (t.life >= t.maxLife) this.texts.splice(i, 1);
    }

    for (let i = this.slashes.length - 1; i >= 0; i--) {
      const s = this.slashes[i];
      s.timer += dt;
      s.x = this.px;
      s.y = this.py;
      if (s.timer >= s.duration) this.slashes.splice(i, 1);
    }

    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      this.afterimages[i].life += dt;
      if (this.afterimages[i].life >= this.afterimages[i].maxLife) {
        this.afterimages.splice(i, 1);
      }
    }

    for (let i = this.dyingEnemies.length - 1; i >= 0; i--) {
      const dg = this.dyingEnemies[i];
      dg.life += dt;
      dg.x += dg.vx * dt;
      dg.y += dg.vy * dt;
      dg.vx *= Math.pow(0.12, dt);
      dg.vy *= Math.pow(0.12, dt);
      dg.vz -= 640 * dt;
      dg.z = Math.max(0, dg.z + dg.vz * dt);
      dg.rotY += dg.rotVel * dt;
      dg.spinX += 11 * dt;
      if (dg.life >= dg.maxLife) {
        this.dyingEnemies.splice(i, 1);
      }
    }

    for (let i = this.lightningArcs.length - 1; i >= 0; i--) {
      this.lightningArcs[i].life += dt;
      if (this.lightningArcs[i].life >= this.lightningArcs[i].maxLife) {
        this.lightningArcs.splice(i, 1);
      }
    }
  }

  // --- Render ---

  private render(): void {
    const ctx = this.ctx;
    const biome = this.dungeon ? getBiomeForFloor(this.dungeon.floor) : VILLAGE_BIOME;
    const tiles = this.dungeon ? this.dungeon.tiles : this.village.tiles;
    const props = this.dungeon ? this.dungeon.props : this.village.props;

    const shakeX = this.shakeTimer > 0 ? (Math.random() - 0.5) * this.shakeMag * 2 : 0;
    const shakeY = this.shakeTimer > 0 ? (Math.random() - 0.5) * this.shakeMag * 2 : 0;

    if (this.viewMode === '3D' && this.threeWorld && this.mode !== 'TITLE') {
      // Clear 2D overlay canvas to transparent so WebGL 3D scene shows through crisply
      ctx.clearRect(0, 0, this.width, this.height);
      const mapKey = this.dungeon ? `DUNGEON_${this.dungeon.floor}` : 'VILLAGE';
      this.threeWorld.render({
        mapKey,
        time: this.time,
        dt: Math.max(0.001, this.lastDt),
        inDungeon: Boolean(this.dungeon),
        biome,
        tiles,
        props,
        enemies: this.dungeon ? this.dungeon.enemies : [],
        dyingEnemies: this.dyingEnemies,
        lightningArcs: this.lightningArcs,
        drops: this.drops,
        bombs: this.bombs,
        projectiles: this.projectiles,
        hazards: this.hazards,
        particles: this.particles,
        slashes: this.slashes,
        decals: this.decals,
        plots: this.save.plots,
        px: this.px,
        py: this.py,
        aimAngle: this.aimAngle,
        moving: Math.hypot(this.pvx, this.pvy) > 18,
        walkPhase: this.walkPhase,
        dashActive: this.dashTimer > 0,
        attackAnimTimer: this.attackAnimTimer,
        comboStep: this.comboStep,
        playerFlashTimer: this.playerFlashTimer,
        armorTier: this.save.armorTier,
        swordTier: this.save.swordTier,
        bossIntroPct: this.bossIntroTimer > 0 ? Math.min(1, this.bossIntroTimer / 2.1) : 0,
        shakeX,
        shakeY,
      });

      // Screen-space projected floating damage numbers & proximity NPC banter over 3D world
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const ft of this.texts) {
        const sp = this.threeWorld.projectWorldToScreen(ft.x, ft.y, 1.35);
        if (!sp.visible) continue;
        const alpha = Math.max(0, 1 - ft.life / ft.maxLife);
        ctx.globalAlpha = alpha;
        const fontSize = Math.round(16 * ft.scale);
        ctx.font = `900 ${fontSize}px system-ui, -apple-system, sans-serif`;
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(20, 12, 8, 0.88)';
        ctx.strokeText(ft.text, sp.x, sp.y);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, sp.x, sp.y);
      }

      if (this.mode === 'VILLAGE') {
        const hpPct = this.hp / Math.max(1, this.getMaxHp());
        for (const np of props) {
          if (!np.type.startsWith('NPC_')) continue;
          const cx = np.x + np.w / 2;
          const cy = np.y + np.h / 2;
          const dist = Math.hypot(cx - this.px, cy - this.py);
          if (dist > 145) continue;
          const role = np.type.replace('NPC_', '') as NpcRole;
          const line = getNpcBanter(role, this.save, hpPct, false);
          const npcInfo = CAMP_NPCS[role];
          const sp = this.threeWorld.projectWorldToScreen(cx, cy, 2.35);
          if (!sp.visible) continue;
          ctx.globalAlpha = Math.min(1, (145 - dist) / 36);
          ctx.font = '600 12px "Plus Jakarta Sans", sans-serif';
          const shortLine = line.length > 52 ? `${line.slice(0, 49)}...` : line;
          const textW = Math.min(310, ctx.measureText(shortLine).width + 24);
          const bx = sp.x - textW / 2;
          const by = sp.y - 26;
          ctx.fillStyle = 'rgba(20, 13, 9, 0.88)';
          ctx.fillRect(bx, by, textW, 28);
          ctx.strokeStyle = npcInfo.accent;
          ctx.lineWidth = 1.5;
          ctx.strokeRect(bx, by, textW, 28);
          ctx.fillStyle = '#f8ebd2';
          ctx.fillText(shortLine, sp.x, by + 15, textW - 14);
        }
      }
      ctx.restore();

      // Golden edge-of-screen indicator toward open ladder
      if (this.ladderOpen && this.dungeon) {
        const lp = this.threeWorld.projectWorldToScreen(this.dungeon.ladderX, this.dungeon.ladderY, 0.4);
        const pad = 44;
        if (!lp.visible || lp.x < pad || lp.x > this.width - pad || lp.y < pad || lp.y > this.height - pad) {
          const ang = Math.atan2(this.dungeon.ladderY - this.py, this.dungeon.ladderX - this.px);
          const rx = this.width / 2 + Math.cos(ang) * (this.width / 2 - pad);
          const ry = this.height / 2 + Math.sin(ang) * (this.height / 2 - pad - 20);
          ctx.save();
          ctx.translate(Math.max(pad, Math.min(this.width - pad, rx)), Math.max(pad + 40, Math.min(this.height - pad - 40, ry)));
          ctx.rotate(ang);
          ctx.fillStyle = '#f5ca56';
          ctx.strokeStyle = '#3d240b';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(12, 0);
          ctx.lineTo(-9, -8);
          ctx.lineTo(-5, 0);
          ctx.lineTo(-9, 8);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }

      // Subtle low-HP vignette on transparent overlay
      const hpPct = this.hp / Math.max(1, this.getMaxHp());
      if (hpPct < 0.32 || this.playerFlashTimer > 0) {
        const vigAlpha = this.playerFlashTimer > 0 ? 0.32 : (0.32 - hpPct) * 0.9;
        const vg = ctx.createRadialGradient(
          this.width / 2,
          this.height / 2,
          Math.min(this.width, this.height) * 0.32,
          this.width / 2,
          this.height / 2,
          Math.max(this.width, this.height) * 0.68,
        );
        vg.addColorStop(0, 'rgba(0,0,0,0)');
        vg.addColorStop(1, `rgba(190, 28, 28, ${vigAlpha.toFixed(3)})`);
        ctx.fillStyle = vg;
        ctx.fillRect(0, 0, this.width, this.height);
      }

      // Brief hit confirmation ticks around cursor
      if (this.hitMarkerTimer > 0 && this.hasMovedMouse) {
        ctx.save();
        ctx.strokeStyle = '#ffe99e';
        ctx.lineWidth = 2;
        ctx.globalAlpha = Math.min(1, this.hitMarkerTimer / 0.14);
        const cx = this.mouseX;
        const cy = this.mouseY;
        for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          ctx.beginPath();
          ctx.moveTo(cx + sx * 5, cy + sy * 5);
          ctx.lineTo(cx + sx * 11, cy + sy * 11);
          ctx.stroke();
        }
        ctx.restore();
      }

      this.renderMinimap();
      return;
    }

    ctx.fillStyle = biome.wallTop;
    ctx.fillRect(0, 0, this.width, this.height);

    const offsetX = Math.round(this.width / 2 - this.camX + shakeX);
    const offsetY = Math.round(this.height / 2 - this.camY + shakeY);

    ctx.save();
    ctx.translate(offsetX, offsetY);

    // Visible tiles
    const startCol = Math.max(0, Math.floor((this.camX - this.width / 2) / TILE_SIZE) - 1);
    const endCol = Math.min(tiles[0].length - 1, Math.ceil((this.camX + this.width / 2) / TILE_SIZE) + 1);
    const startRow = Math.max(0, Math.floor((this.camY - this.height / 2) / TILE_SIZE) - 1);
    const endRow = Math.min(tiles.length - 1, Math.ceil((this.camY + this.height / 2) / TILE_SIZE) + 1);

    // Y-sorted render queue (props, enemies, player, bombs, 2.5D wall overhangs)
    const drawList: Array<{ y: number; draw: () => void }> = [];

    const isWalkableSurface = (tile: TileType): boolean =>
      tile === 'FLOOR' ||
      tile === 'FLOOR_ALT' ||
      tile === 'GRASS' ||
      tile === 'GRASS_ALT' ||
      tile === 'DIRT_PATH' ||
      tile === 'GARDEN_SOIL' ||
      tile === 'FLOOR_WOOD' ||
      tile === 'BRIDGE' ||
      tile === 'WATER';

    const isLandSurface = (tile: TileType): boolean =>
      tile === 'GRASS' || tile === 'GRASS_ALT' || tile === 'DIRT_PATH' || tile === 'GARDEN_SOIL';

    for (let ty = startRow; ty <= endRow; ty++) {
      for (let tx = startCol; tx <= endCol; tx++) {
        const t = tiles[ty][tx];
        const rx = tx * TILE_SIZE;
        const ry = ty * TILE_SIZE;
        drawTile(ctx, t, tx, ty, rx, ry, TILE_SIZE, biome, this.time);

        const above = ty > 0 ? tiles[ty - 1][tx] : 'VOID';
        const below = ty + 1 < tiles.length ? tiles[ty + 1][tx] : 'VOID';
        const left = tx > 0 ? tiles[ty][tx - 1] : 'VOID';
        const right = tx + 1 < tiles[0].length ? tiles[ty][tx + 1] : 'VOID';
        const seed = (tx * 73 + ty * 151) & 255;

        // 2.5D Extruded Cliff Walls
        if (t === 'WALL') {
          const openBelow = isWalkableSurface(below);
          const openAbove = isWalkableSurface(above);
          const openLeft = isWalkableSurface(left);
          const openRight = isWalkableSurface(right);

          if (openBelow) {
            // Tall stratified front cliff face
            const faceGrad = ctx.createLinearGradient(0, ry + 6, 0, ry + TILE_SIZE);
            faceGrad.addColorStop(0, biome.wallEdge);
            faceGrad.addColorStop(0.28, biome.wallFace);
            faceGrad.addColorStop(1, biome.wallCrack);
            ctx.fillStyle = faceGrad;
            ctx.fillRect(rx, ry + 4, TILE_SIZE, TILE_SIZE - 4);

            // Sedimentary stone strata ledges & carved joints
            ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
            ctx.fillRect(rx + 2, ry + 14, TILE_SIZE - 4, 2);
            ctx.fillRect(rx + 4, ry + 28, TILE_SIZE - 8, 2);
            ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
            ctx.fillRect(rx, ry + 16, TILE_SIZE, 2);
            ctx.fillRect(rx, ry + 30, TILE_SIZE, 2);
            ctx.fillRect(rx, ry + TILE_SIZE - 3, TILE_SIZE, 3);
            // Vertical rock seam
            const seamX = rx + 12 + (seed % 22);
            ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
            ctx.fillRect(seamX, ry + 6, 2, 11);
            ctx.fillRect(rx + ((seed * 3) % 34) + 6, ry + 18, 2, 12);

            // Raised upper cliff cap ledge with sunlit top bevel
            ctx.fillStyle = biome.wallTop;
            ctx.fillRect(rx, ry - 14, TILE_SIZE, 20);
            ctx.fillStyle = biome.wallEdge;
            ctx.fillRect(rx, ry + 3, TILE_SIZE, 5);
            ctx.fillStyle = 'rgba(255, 245, 225, 0.2)';
            ctx.fillRect(rx + 1, ry + 3, TILE_SIZE - 2, 2);
            ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
            ctx.fillRect(rx, ry + 8, TILE_SIZE, 3);

            // Biome-specific hanging 2.5D cliff details
            if (biome.id === 'MOSS_MINES' && seed % 3 === 0) {
              const vx = rx + 8 + (seed % 26);
              const vh = 10 + (seed % 14);
              ctx.fillStyle = '#4e7c33';
              ctx.fillRect(vx - 3, ry + 4, 12, 5);
              ctx.fillRect(vx, ry + 8, 4, vh);
              ctx.fillStyle = '#7ea654';
              ctx.fillRect(vx - 2, ry + 4, 9, 2);
              ctx.fillRect(vx + 1, ry + 8, 2, Math.max(4, vh - 4));
            } else if (biome.id === 'FROST_CAVERN' && seed % 2 === 0) {
              const ix = rx + 10 + (seed % 24);
              const ih = 11 + (seed % 13);
              ctx.fillStyle = '#bae6fd';
              ctx.beginPath();
              ctx.moveTo(ix - 4, ry + 6);
              ctx.lineTo(ix + 4, ry + 6);
              ctx.lineTo(ix, ry + 6 + ih);
              ctx.closePath();
              ctx.fill();
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(ix - 2, ry + 7, 2, Math.max(4, ih * 0.45));
            } else if (biome.id === 'EMBER_CORE' && seed % 3 === 1) {
              const mx = rx + 12 + (seed % 22);
              const pulse = 0.5 + Math.sin(this.time * 4 + seed) * 0.25;
              ctx.fillStyle = `rgba(255, 118, 38, ${pulse})`;
              ctx.fillRect(mx, ry + 16, 3, 18);
              ctx.fillRect(mx + 3, ry + 26, 6, 3);
              ctx.fillStyle = `rgba(255, 224, 120, ${pulse * 0.9})`;
              ctx.fillRect(mx + 1, ry + 18, 1.5, 12);
            }
          } else {
            // Subtle elevated dark plateau bevel on side/inner walls
            ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
            ctx.fillRect(rx, ry, TILE_SIZE, TILE_SIZE);
          }

          // Vertical cliff edge bevels where a wall flanks a corridor
          if (openLeft) {
            const leftGrad = ctx.createLinearGradient(rx, 0, rx + 8, 0);
            leftGrad.addColorStop(0, biome.wallEdge);
            leftGrad.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = leftGrad;
            ctx.fillRect(rx, openBelow ? ry - 14 : ry, 6, openBelow ? TILE_SIZE + 14 : TILE_SIZE);
            ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
            ctx.fillRect(rx, ry, 2, TILE_SIZE);
          }
          if (openRight) {
            const rightGrad = ctx.createLinearGradient(rx + TILE_SIZE, 0, rx + TILE_SIZE - 8, 0);
            rightGrad.addColorStop(0, biome.wallEdge);
            rightGrad.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = rightGrad;
            ctx.fillRect(rx + TILE_SIZE - 6, openBelow ? ry - 14 : ry, 6, openBelow ? TILE_SIZE + 14 : TILE_SIZE);
            ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
            ctx.fillRect(rx + TILE_SIZE - 2, ry, 2, TILE_SIZE);
          }

          // True 2.5D behind-wall occlusion: queue a slim raised stone rim overhang into Y-sort
          if (openAbove) {
            drawList.push({
              y: ry + 8,
              draw: () => {
                ctx.fillStyle = biome.wallTop;
                ctx.fillRect(rx, ry - 12, TILE_SIZE, 13);
                ctx.fillStyle = biome.wallEdge;
                ctx.fillRect(rx, ry - 12, TILE_SIZE, 4);
                ctx.fillStyle = 'rgba(255, 244, 214, 0.18)';
                ctx.fillRect(rx, ry - 12, TILE_SIZE, 1.5);
                if (biome.id === 'MOSS_MINES' && seed % 3 === 1) {
                  ctx.fillStyle = '#5e8c3d';
                  ctx.fillRect(rx + 6 + (seed % 24), ry - 13, 14, 4);
                } else if (biome.id === 'FROST_CAVERN' && seed % 3 === 0) {
                  ctx.fillStyle = '#c8ecff';
                  ctx.fillRect(rx + 8 + (seed % 22), ry - 13, 16, 3);
                }
              },
            });
          }
        }

        // Deep ambient occlusion & directional shadows cast from raised walls onto floors
        if (t === 'FLOOR' || t === 'FLOOR_ALT' || isLandSurface(t)) {
          if (above === 'WALL' || above === 'WALL_TOP') {
            const ao = ctx.createLinearGradient(0, ry, 0, ry + 26);
            ao.addColorStop(0, 'rgba(8, 5, 3, 0.56)');
            ao.addColorStop(0.45, 'rgba(8, 5, 3, 0.24)');
            ao.addColorStop(1, 'rgba(8, 5, 3, 0)');
            ctx.fillStyle = ao;
            ctx.fillRect(rx, ry, TILE_SIZE, 26);
          }
          if (left === 'WALL' || left === 'WALL_TOP') {
            const ao = ctx.createLinearGradient(rx, 0, rx + 14, 0);
            ao.addColorStop(0, 'rgba(8, 5, 3, 0.34)');
            ao.addColorStop(1, 'rgba(8, 5, 3, 0)');
            ctx.fillStyle = ao;
            ctx.fillRect(rx, ry, 14, TILE_SIZE);
          }
          if (right === 'WALL' || right === 'WALL_TOP') {
            const ao = ctx.createLinearGradient(rx + TILE_SIZE, 0, rx + TILE_SIZE - 12, 0);
            ao.addColorStop(0, 'rgba(8, 5, 3, 0.26)');
            ao.addColorStop(1, 'rgba(8, 5, 3, 0)');
            ctx.fillStyle = ao;
            ctx.fillRect(rx + TILE_SIZE - 12, ry, 12, TILE_SIZE);
          }
          if (below === 'WALL' || below === 'WALL_TOP') {
            const ao = ctx.createLinearGradient(0, ry + TILE_SIZE, 0, ry + TILE_SIZE - 10);
            ao.addColorStop(0, 'rgba(8, 5, 3, 0.22)');
            ao.addColorStop(1, 'rgba(8, 5, 3, 0)');
            ctx.fillStyle = ao;
            ctx.fillRect(rx, ry + TILE_SIZE - 10, TILE_SIZE, 10);
          }
        }

        // Grass-to-dirt rounded soft edges with subtle inset lip
        if (t === 'DIRT_PATH') {
          if (above === 'GRASS' || above === 'GRASS_ALT') {
            ctx.fillStyle = '#3d6926';
            ctx.fillRect(rx, ry, TILE_SIZE, 4);
            ctx.fillStyle = 'rgba(0,0,0,0.16)';
            ctx.fillRect(rx, ry + 4, TILE_SIZE, 3);
          }
          if (below === 'GRASS' || below === 'GRASS_ALT') {
            ctx.fillStyle = '#5c913b';
            ctx.fillRect(rx, ry + TILE_SIZE - 4, TILE_SIZE, 4);
          }
          if (left === 'GRASS' || left === 'GRASS_ALT') {
            ctx.fillStyle = '#4e7e31';
            ctx.fillRect(rx, ry, 4, TILE_SIZE);
          }
          if (right === 'GRASS' || right === 'GRASS_ALT') {
            ctx.fillStyle = '#4e7e31';
            ctx.fillRect(rx + TILE_SIZE - 4, ry, 4, TILE_SIZE);
          }
        }

        // Recessed 2.5D water embankments & animated shoreline foam
        if (t === 'WATER') {
          const foamShift = Math.sin(this.time * 2.6 + tx * 0.9 + ty * 0.5) * 1.5;
          if (isLandSurface(above)) {
            ctx.fillStyle = '#523b24';
            ctx.fillRect(rx, ry, TILE_SIZE, 10);
            ctx.fillStyle = '#6c5033';
            ctx.fillRect(rx, ry, TILE_SIZE, 3);
            ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
            ctx.fillRect(rx, ry + 10, TILE_SIZE, 4);
            ctx.fillStyle = 'rgba(208, 240, 255, 0.72)';
            ctx.fillRect(rx, ry + 11 + foamShift * 0.4, TILE_SIZE, 2.5);
          }
          if (isLandSurface(left)) {
            ctx.fillStyle = '#4a3520';
            ctx.fillRect(rx, ry, 6, TILE_SIZE);
            ctx.fillStyle = 'rgba(208, 240, 255, 0.6)';
            ctx.fillRect(rx + 6 + foamShift * 0.3, ry, 2, TILE_SIZE);
          }
          if (isLandSurface(right)) {
            ctx.fillStyle = '#4a3520';
            ctx.fillRect(rx + TILE_SIZE - 6, ry, 6, TILE_SIZE);
            ctx.fillStyle = 'rgba(208, 240, 255, 0.52)';
            ctx.fillRect(rx + TILE_SIZE - 8 - foamShift * 0.3, ry, 2, TILE_SIZE);
          }
          if (isLandSurface(below)) {
            ctx.fillStyle = '#6e9e4a';
            ctx.fillRect(rx, ry + TILE_SIZE - 4, TILE_SIZE, 4);
            ctx.fillStyle = 'rgba(208, 240, 255, 0.45)';
            ctx.fillRect(rx, ry + TILE_SIZE - 6, TILE_SIZE, 2);
          }
        }

        // Elevated 2.5D bridge & wooden plaza skirts with cast drop shadows
        if (t === 'BRIDGE' || t === 'FLOOR_WOOD') {
          if (below === 'WATER' || below === 'GRASS' || below === 'GRASS_ALT' || below === 'DIRT_PATH') {
            ctx.fillStyle = 'rgba(12, 10, 6, 0.38)';
            ctx.fillRect(rx, ry + TILE_SIZE, TILE_SIZE, 9);
            ctx.fillStyle = '#472a14';
            ctx.fillRect(rx, ry + TILE_SIZE - 8, TILE_SIZE, 8);
            ctx.fillStyle = '#6e4320';
            ctx.fillRect(rx, ry + TILE_SIZE - 8, TILE_SIZE, 3);
            ctx.fillStyle = '#331d0d';
            for (let px = rx + 8; px < rx + TILE_SIZE; px += 12) {
              ctx.fillRect(px, ry + TILE_SIZE - 8, 2, 8);
            }
          }
          if (t === 'BRIDGE' && (left === 'WATER' || right === 'WATER')) {
            ctx.fillStyle = 'rgba(255, 224, 168, 0.25)';
            if (left === 'WATER') ctx.fillRect(rx, ry, 3, TILE_SIZE);
            if (right === 'WATER') ctx.fillRect(rx + TILE_SIZE - 3, ry, 3, TILE_SIZE);
          }
        }
      }
    }

    // Lingering battlefield splatters & scorch craters
    for (const d of this.decals) {
      ctx.save();
      ctx.globalAlpha = d.alpha;
      ctx.fillStyle = d.color;
      ctx.beginPath();
      ctx.ellipse(d.x, d.y, d.r, d.r * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Ground hazard zones
    for (const h of this.hazards) {
      const pct = h.timer / h.duration;
      ctx.fillStyle = `${h.color}28`;
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = h.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.radius * pct, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.radius, 0, Math.PI * 2);
      ctx.stroke();
    }

    for (const p of props) {
      if (
        p.x + p.w < this.camX - this.width / 2 - 80 ||
        p.x > this.camX + this.width / 2 + 80 ||
        p.y + p.h < this.camY - this.height / 2 - 80 ||
        p.y > this.camY + this.height / 2 + 80
      ) {
        continue;
      }
      const sortY = p.type === 'LADDER_DOWN' || p.type === 'LADDER_UP' || p.type === 'FLOWERS' || p.type === 'GARDEN_PLOT'
        ? p.y - 40
        : p.y + p.h;
      drawList.push({ y: sortY, draw: () => drawProp(ctx, p, this.time, this.save.plots) });
    }

    // Drops
    for (const d of this.drops) {
      drawList.push({
        y: d.y,
        draw: () => this.drawDrop(ctx, d),
      });
    }

    // Bombs
    for (const b of this.bombs) {
      drawList.push({
        y: b.y,
        draw: () => {
          const flash = b.fuse > b.maxFuse * 0.6 && Math.floor(b.fuse * 14) % 2 === 0;
          ctx.fillStyle = 'rgba(0,0,0,0.32)';
          ctx.beginPath();
          ctx.ellipse(b.x, b.y + 4, 10, 5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = flash ? '#ff5733' : '#262326';
          ctx.beginPath();
          ctx.arc(b.x, b.y - b.z, 10, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffdd57';
          ctx.fillRect(b.x - 2, b.y - b.z - 14, 4, 5);
        },
      });
    }

    // Dash afterimages
    const swordColor = SWORD_TIERS[this.save.swordTier].bladeColor ?? '#d9b589';
    for (const img of this.afterimages) {
      drawList.push({
        y: img.y - 1,
        draw: () =>
          drawPlayer(ctx, img.x, img.y, img.dir, 0, false, 0, 0, swordColor, this.save.armorTier, false, (1 - img.life / img.maxLife) * 0.35),
      });
    }

    // Enemies
    if (this.dungeon) {
      for (const e of this.dungeon.enemies) {
        drawList.push({ y: e.y + e.radius * 0.5, draw: () => drawEnemy(ctx, e, this.time) });
      }
    }

    // Player
    if (this.mode !== 'TITLE') {
      const moving = Math.hypot(this.pvx, this.pvy) > 15;
      drawList.push({
        y: this.py + 12,
        draw: () =>
          drawPlayer(
            ctx,
            this.px,
            this.py,
            this.pDir,
            this.walkPhase,
            moving,
            this.attackAnimTimer,
            this.invulnTimer,
            swordColor,
            this.save.armorTier,
            this.playerFlashTimer > 0,
            1,
            this.save.swordTier,
          ),
      });
    }

    drawList.sort((a, b) => a.y - b.y);
    for (const item of drawList) item.draw();

    // Subtle camp landmark signposts in Village mode
    if (this.mode === 'VILLAGE') {
      ctx.save();
      ctx.font = '600 12px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      const labels: Array<{ text: string; propType: WorldProp['type']; offsetY: number }> = [
        { text: 'Mines', propType: 'MINE_ENTRANCE', offsetY: -6 },
        { text: 'Cottage', propType: 'COTTAGE', offsetY: -4 },
        { text: 'Forge', propType: 'ANVIL', offsetY: -10 },
        { text: 'Dummy', propType: 'TRAINING_DUMMY', offsetY: -10 },
        { text: 'Garrick', propType: 'NPC_BLACKSMITH', offsetY: -12 },
        { text: 'Rowan', propType: 'NPC_HERBALIST', offsetY: -12 },
        { text: 'Maren', propType: 'NPC_FOREMAN', offsetY: -12 },
      ];
      for (const l of labels) {
        const p = props.find((item) => item.type === l.propType);
        if (!p) continue;
        const lx = p.x + p.w / 2;
        const ly = p.y + l.offsetY + Math.sin(this.time * 2 + p.id) * 1.5;
        const tw = ctx.measureText(l.text).width + 14;
        ctx.fillStyle = 'rgba(42, 26, 16, 0.82)';
        ctx.fillRect(lx - tw / 2, ly - 14, tw, 20);
        ctx.strokeStyle = 'rgba(214, 164, 78, 0.75)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(lx - tw / 2, ly - 14, tw, 20);
        ctx.fillStyle = '#f7e7c8';
        ctx.fillText(l.text, lx, ly);
      }
      ctx.restore();
    }

    // Dynamic tapered crescent weapon slash smears (Hades / Dead Cells style)
    for (const s of this.slashes) {
      const pct = s.timer / s.duration;
      const alpha = Math.max(0, 1 - pct * pct);
      ctx.save();
      ctx.translate(s.x, s.y);
      const start = s.spin ? s.angle + pct * Math.PI * 2.2 : s.angle - s.arc / 2;
      const end = s.spin ? start + Math.PI * 1.6 : s.angle + s.arc / 2;
      const outerR = s.range * (0.86 + pct * 0.14);
      const maxThick = s.spin ? 22 : s.comboStep === 2 ? 26 : 18;
      const segs = 14;

      ctx.globalAlpha = alpha * 0.88;
      ctx.fillStyle = s.color;
      ctx.beginPath();
      for (let i = 0; i <= segs; i++) {
        const a = start + (end - start) * (i / segs);
        const rx = Math.cos(a) * outerR;
        const ry = Math.sin(a) * outerR;
        if (i === 0) ctx.moveTo(rx, ry);
        else ctx.lineTo(rx, ry);
      }
      for (let i = segs; i >= 0; i--) {
        const t = i / segs;
        const taper = Math.sin(t * Math.PI);
        const a = start + (end - start) * t;
        const r = Math.max(12, outerR - maxThick * taper * (1 - pct * 0.45));
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();

      // Bright white razor leading edge
      ctx.strokeStyle = s.coreColor;
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, outerR - 2, start + (end - start) * 0.15, end - (end - start) * 0.05);
      ctx.stroke();
      ctx.restore();
    }

    // Projectiles
    for (const p of this.projectiles) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.atan2(p.vy, p.vx));
      if (p.kind === 'ARROW' || p.kind === 'BONE') {
        ctx.fillStyle = p.color;
        ctx.fillRect(-10, -2, 20, 4);
        ctx.fillStyle = '#fff8e1';
        ctx.fillRect(6, -3, 5, 6);
      } else if (p.kind === 'CRESCENT_WAVE') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius, -1.05, 1.05);
        ctx.arc(-5, 0, p.radius * 0.72, 1.05, -1.05, true);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius - 1, -0.8, 0.8);
        ctx.stroke();
      } else if (p.kind === 'ICE_LANCE') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(16, 0);
        ctx.lineTo(-10, -5);
        ctx.lineTo(-6, 0);
        ctx.lineTo(-10, 5);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius + 4, 0, Math.PI * 2);
        ctx.globalAlpha = 0.28;
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(2, 0, p.radius * 0.45, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Particles & 2D lightning arcs fallback
    for (const arc of this.lightningArcs) {
      ctx.save();
      ctx.strokeStyle = arc.color;
      ctx.lineWidth = 3;
      ctx.globalAlpha = Math.max(0, 1 - arc.life / arc.maxLife);
      ctx.beginPath();
      ctx.moveTo(arc.x1, arc.y1);
      const midX = (arc.x1 + arc.x2) / 2 + (Math.random() - 0.5) * 18;
      const midY = (arc.y1 + arc.y2) / 2 + (Math.random() - 0.5) * 18;
      ctx.lineTo(midX, midY);
      ctx.lineTo(arc.x2, arc.y2);
      ctx.stroke();
      ctx.restore();
    }

    for (const p of this.particles) {
      ctx.save();
      ctx.globalAlpha = p.alpha;
      if (p.kind === 'RING') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 6 * p.alpha;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.4 + (p.life / p.maxLife) * 0.75), 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.size / 2, p.y - p.z - p.size / 2, p.size, p.size);
      }
      ctx.restore();
    }

    // Floating damage / pickup numbers
    ctx.textAlign = 'center';
    for (const t of this.texts) {
      const alpha = Math.max(0, 1 - t.life / t.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `700 ${Math.round(16 * t.scale)}px "JetBrains Mono", monospace`;
      ctx.fillStyle = '#1b110b';
      ctx.fillText(t.text, t.x + 1.5, t.y + 1.5);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
      ctx.restore();
    }

    ctx.restore();

    // True dynamic 2D subterranean darkness veil with smooth punched lantern holes
    if (this.dungeon && this.lightCtx) {
      const lw = this.lightCanvas.width;
      const lh = this.lightCanvas.height;
      const lctx = this.lightCtx;
      lctx.globalCompositeOperation = 'source-over';
      lctx.clearRect(0, 0, lw, lh);
      lctx.fillStyle =
        biome.id === 'MOSS_MINES'
          ? 'rgba(18, 12, 10, 0.54)'
          : biome.id === 'FROST_CAVERN'
          ? 'rgba(10, 22, 38, 0.58)'
          : 'rgba(26, 9, 6, 0.52)';
      lctx.fillRect(0, 0, lw, lh);

      const punchLight = (wx: number, wy: number, radius: number, strength = 1) => {
        const lx = (wx + offsetX) / 2;
        const ly = (wy + offsetY) / 2;
        const r = radius / 2;
        const g = lctx.createRadialGradient(lx, ly, r * 0.14, lx, ly, r);
        g.addColorStop(0, `rgba(0,0,0,${strength})`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        lctx.globalCompositeOperation = 'destination-out';
        lctx.fillStyle = g;
        lctx.fillRect(lx - r, ly - r, r * 2, r * 2);
      };

      punchLight(this.px, this.py, 265, 0.96);
      for (const p of props) {
        if (p.type === 'SCONCE' || p.type === 'LADDER_DOWN' || p.type === 'CHEST') {
          const flicker = 1 + Math.sin(this.time * 9 + p.id) * 0.05;
          punchLight(p.x + p.w / 2, p.y + p.h / 2, (p.type === 'LADDER_DOWN' ? 220 : 190) * flicker, 0.94);
        }
      }
      for (const b of this.bombs) {
        punchLight(b.x, b.y, 130, 0.8);
      }

      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(this.lightCanvas, 0, 0, this.width, this.height);
      ctx.restore();
    } else {
      // Moody overcast dusk wash across the Village Camp
      ctx.save();
      const duskGrad = ctx.createLinearGradient(0, 0, this.width * 0.85, this.height * 0.75);
      duskGrad.addColorStop(0, 'rgba(34, 46, 58, 0.18)');
      duskGrad.addColorStop(0.55, 'rgba(20, 24, 30, 0.12)');
      duskGrad.addColorStop(1, 'rgba(12, 10, 14, 0.22)');
      ctx.fillStyle = duskGrad;
      ctx.fillRect(0, 0, this.width, this.height);
      ctx.restore();
    }

    // Emissive warm light blooms drawn OVER darkness so torches/lanterns genuinely glow
    ctx.save();
    ctx.translate(offsetX, offsetY);
    ctx.globalCompositeOperation = 'lighter';
    if (this.dungeon) {
      for (const p of props) {
        if (p.type === 'SCONCE' || p.type === 'LADDER_DOWN' || p.type === 'CHEST') {
          const lx = p.x + p.w / 2;
          const ly = p.y + p.h / 2;
          const pulse = 1 + Math.sin(this.time * 7 + p.id) * 0.06;
          const rad = (p.type === 'LADDER_DOWN' ? 165 : 140) * pulse;
          const grad = ctx.createRadialGradient(lx, ly, 8, lx, ly, rad);
          grad.addColorStop(0, biome.lightColor);
          grad.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = grad;
          ctx.fillRect(lx - rad, ly - rad, rad * 2, rad * 2);
        }
      }
      const pGrad = ctx.createRadialGradient(this.px, this.py, 10, this.px, this.py, 210);
      pGrad.addColorStop(0, 'rgba(255, 212, 138, 0.22)');
      pGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = pGrad;
      ctx.fillRect(this.px - 210, this.py - 210, 420, 420);
    } else {
      for (const p of props) {
        if (p.type === 'SCONCE' || p.type === 'ANVIL' || p.type === 'MINE_ENTRANCE') {
          const lx = p.x + p.w / 2;
          const ly = p.y + p.h / 2;
          const rad = p.type === 'ANVIL' ? 155 : 128;
          const grad = ctx.createRadialGradient(lx, ly, 6, lx, ly, rad);
          grad.addColorStop(0, p.type === 'ANVIL' ? 'rgba(255, 138, 56, 0.26)' : 'rgba(255, 206, 112, 0.22)');
          grad.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = grad;
          ctx.fillRect(lx - rad, ly - rad, rad * 2, rad * 2);
        }
      }
    }
    ctx.restore();

    // Glowing fireflies (village) / embers & frost crystals (dungeon)
    for (const m of this.ambientMotes) {
      const mx = ((m.x + this.time * m.s * 0.4 + Math.sin(this.time + m.p) * 0.02) % 1) * this.width;
      const my = ((m.y - this.time * m.s * (this.dungeon ? 0.25 : 0.08) + 1) % 1) * this.height;
      const glow = 0.28 + Math.sin(this.time * 3 + m.p) * 0.24;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = biome.particleColor;
      ctx.globalAlpha = Math.max(0.06, glow * 0.45);
      ctx.beginPath();
      ctx.arc(mx, my, m.r * 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = Math.max(0.18, glow);
      ctx.beginPath();
      ctx.arc(mx, my, m.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;

    // HD-2D atmospheric horizon haze & tilt-shift foreground depth band
    const topHaze = ctx.createLinearGradient(0, 0, 0, this.height * 0.16);
    if (this.dungeon) {
      if (biome.id === 'FROST_CAVERN') {
        topHaze.addColorStop(0, 'rgba(18, 38, 62, 0.42)');
      } else if (biome.id === 'EMBER_CORE') {
        topHaze.addColorStop(0, 'rgba(62, 20, 10, 0.36)');
      } else {
        topHaze.addColorStop(0, 'rgba(22, 18, 12, 0.38)');
      }
      topHaze.addColorStop(1, 'rgba(0, 0, 0, 0)');
    } else {
      topHaze.addColorStop(0, 'rgba(255, 224, 152, 0.16)');
      topHaze.addColorStop(1, 'rgba(255, 224, 152, 0)');
    }
    ctx.fillStyle = topHaze;
    ctx.fillRect(0, 0, this.width, this.height * 0.16);

    const botHaze = ctx.createLinearGradient(0, this.height * 0.86, 0, this.height);
    botHaze.addColorStop(0, 'rgba(0, 0, 0, 0)');
    botHaze.addColorStop(1, this.dungeon ? 'rgba(8, 6, 12, 0.38)' : 'rgba(24, 18, 10, 0.24)');
    ctx.fillStyle = botHaze;
    ctx.fillRect(0, this.height * 0.86, this.width, this.height * 0.14);

    // Subtle foreground parallax silhouettes drifting faster than camera movement
    const paraX = (-this.camX * 0.24) % 160;
    const paraY = (-this.camY * 0.16) % 90;
    ctx.save();
    if (!this.dungeon) {
      // Soft out-of-focus sunlit canopy leaf clusters framing outer corners
      const sway = Math.sin(this.time * 0.9) * 8;
      ctx.fillStyle = 'rgba(24, 42, 16, 0.28)';
      ctx.beginPath();
      ctx.ellipse(-20 + paraX * 0.2 + sway, -12 + paraY * 0.15, 190, 95, 0.18, 0, Math.PI * 2);
      ctx.ellipse(this.width + 20 + paraX * 0.2 - sway, -10 + paraY * 0.15, 210, 90, -0.16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(66, 112, 42, 0.16)';
      ctx.beginPath();
      ctx.ellipse(85 + paraX * 0.3 + sway, 10, 120, 48, 0.12, 0, Math.PI * 2);
      ctx.ellipse(this.width - 95 + paraX * 0.3 - sway, 12, 130, 52, -0.1, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Dark rocky cavern stalactite / arch overhang silhouettes along top corners
      ctx.fillStyle = 'rgba(10, 8, 14, 0.42)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(220 + paraX * 0.2, 0);
      ctx.quadraticCurveTo(130 + paraX * 0.22, 68, 68 + paraX * 0.16, 118);
      ctx.lineTo(0, 160);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(this.width, 0);
      ctx.lineTo(this.width - 230 + paraX * 0.2, 0);
      ctx.quadraticCurveTo(this.width - 135 + paraX * 0.22, 66, this.width - 62 + paraX * 0.16, 116);
      ctx.lineTo(this.width, 165);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Gentle vignette for cozy/moody depth
    const vig = ctx.createRadialGradient(
      this.width / 2,
      this.height / 2,
      Math.min(this.width, this.height) * 0.34,
      this.width / 2,
      this.height / 2,
      Math.max(this.width, this.height) * 0.78,
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, this.dungeon ? biome.ambientDarkness : 'rgba(22, 16, 10, 0.28)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, this.width, this.height);

    // On-screen golden directional arrow pointing to unlocked ladder
    if (this.dungeon && this.ladderOpen) {
      const sx = this.dungeon.ladderX + offsetX;
      const sy = this.dungeon.ladderY + offsetY;
      if (sx < 40 || sx > this.width - 40 || sy < 40 || sy > this.height - 40) {
        const a = Math.atan2(sy - this.height / 2, sx - this.width / 2);
        const ax = Math.max(46, Math.min(this.width - 46, this.width / 2 + Math.cos(a) * (this.width * 0.42)));
        const ay = Math.max(82, Math.min(this.height - 110, this.height / 2 + Math.sin(a) * (this.height * 0.42)));
        ctx.save();
        ctx.translate(ax, ay);
        ctx.rotate(a);
        ctx.fillStyle = '#f2c96b';
        ctx.strokeStyle = '#3b2412';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(16, 0);
        ctx.lineTo(-10, -10);
        ctx.lineTo(-5, 0);
        ctx.lineTo(-10, 10);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    // Minimap rendering
    this.renderMinimap();
  }

  private drawDrop(ctx: CanvasRenderingContext2D, d: LootDrop): void {
    pixelAtlas.init();
    const bob = Math.sin(this.time * 5 + d.bobOffset) * 2.5;
    const x = d.x;
    const y = d.y - d.z + bob;
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.beginPath();
    ctx.ellipse(d.x, d.y + 4, 7, 3, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.imageSmoothingEnabled = false;
    if (d.kind === 'GOLD') {
      ctx.drawImage(pixelAtlas.icons.coin, Math.round(x - 9), Math.round(y - 9), 18, 18);
    } else if (d.kind === 'XP') {
      ctx.fillStyle = '#5ec9f0';
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e0f7ff';
      ctx.fillRect(x - 2, y - 2, 2, 2);
    } else if (d.kind === 'HEART') {
      ctx.drawImage(pixelAtlas.icons.heart, Math.round(x - 9), Math.round(y - 8), 18, 16);
    } else if (d.kind === 'POTION') {
      ctx.drawImage(pixelAtlas.icons.potion, Math.round(x - 11), Math.round(y - 12), 22, 20);
    } else if (d.kind === 'BOMB') {
      ctx.drawImage(pixelAtlas.icons.bomb, Math.round(x - 11), Math.round(y - 13), 22, 22);
    } else {
      const oreSprite = pixelAtlas.icons.ores[d.kind];
      if (oreSprite) {
        ctx.drawImage(oreSprite, Math.round(x - 10), Math.round(y - 9), 20, 18);
      }
    }
  }

  private renderMinimap(): void {
    if (!this.minimapCanvas || !this.dungeon) return;
    const mctx = this.minimapCanvas.getContext('2d');
    if (!mctx) return;
    const mw = this.minimapCanvas.width;
    const mh = this.minimapCanvas.height;
    mctx.fillStyle = '#1f1510';
    mctx.fillRect(0, 0, mw, mh);

    const sx = mw / this.dungeon.cols;
    const sy = mh / this.dungeon.rows;

    // Rooms color-coded by role
    for (const r of this.dungeon.rooms) {
      if (!r.explored) continue;
      mctx.fillStyle =
        r.kind === 'TREASURE'
          ? '#7a6332'
          : r.kind === 'BOSS'
          ? '#6b322e'
          : r.kind === 'SHRINE'
          ? '#2f6e7d'
          : r.kind === 'SHOP'
          ? '#8a6029'
          : r.kind === 'CHALLENGE'
          ? '#7d302b'
          : '#574a3e';
      mctx.fillRect(r.x * sx, r.y * sy, r.w * sx, r.h * sy);
    }

    // Ladder
    if (this.ladderOpen) {
      mctx.fillStyle = '#f2c96b';
      mctx.fillRect((this.dungeon.ladderX / TILE_SIZE) * sx - 3, (this.dungeon.ladderY / TILE_SIZE) * sy - 3, 6, 6);
    }

    // Enemies
    mctx.fillStyle = '#e8534d';
    for (const e of this.dungeon.enemies) {
      const ex = (e.x / TILE_SIZE) * sx;
      const ey = (e.y / TILE_SIZE) * sy;
      mctx.fillRect(ex - 1.5, ey - 1.5, e.isBoss ? 5 : 3, e.isBoss ? 5 : 3);
    }

    // Player position & subtle facing cone
    const pmx = (this.px / TILE_SIZE) * sx;
    const pmy = (this.py / TILE_SIZE) * sy;
    mctx.fillStyle = 'rgba(124, 242, 136, 0.2)';
    mctx.beginPath();
    mctx.moveTo(pmx, pmy);
    mctx.arc(pmx, pmy, 11, this.aimAngle - 0.5, this.aimAngle + 0.5);
    mctx.closePath();
    mctx.fill();

    // Player
    mctx.fillStyle = '#7cf288';
    mctx.beginPath();
    mctx.arc(pmx, pmy, 3, 0, Math.PI * 2);
    mctx.fill();
  }

  private emitHud(): void {
    const bossEntity = this.dungeon?.enemies.find((e) => e.isBoss) ?? null;
    const sword = SWORD_TIERS[Math.min(this.save.swordTier, SWORD_TIERS.length - 1)];
    const spinCdMax = this.hasPerk('whirlwind_fury') ? this.spinMaxCooldown * 0.7 : this.spinMaxCooldown;
    const dashCdMax = this.hasPerk('swift_step') ? 0.44 : 0.62;
    const totalDummyDmg = this.dummyHits.reduce((acc, h) => acc + h.dmg, 0);
    const dummyDpsVal = this.dummyHits.length > 0 ? Math.round(totalDummyDmg / 3.0) : 0;

    this.onHudUpdate({
      mode: this.mode,
      activeModal: this.activeModal,
      hasSave: hasSavedGame(),
      muted: gameAudio.muted,
      hp: Math.ceil(this.hp),
      maxHp: this.getMaxHp(),
      stamina: Math.round(this.stamina),
      maxStamina: this.maxStamina,
      level: this.save.level,
      xp: this.save.xp,
      xpToNext: xpForLevel(this.save.level),
      day: this.save.day,
      gold: this.save.gold,
      oreCopper: this.save.oreCopper,
      oreIron: this.save.oreIron,
      oreFrost: this.save.oreFrost,
      oreEmber: this.save.oreEmber,
      potions: this.save.potions,
      bombs: this.save.bombs,
      selectedSlot: this.selectedSlot,
      floor: this.dungeon?.floor ?? 0,
      biomeName: this.dungeon ? getFloorDisplayName(this.dungeon.floor) : 'Brambledeep Camp',
      isBossFloor: this.dungeon?.isBossFloor ?? false,
      enemiesRemaining: this.dungeon?.enemies.length ?? 0,
      totalFloorEnemies: this.dungeon?.totalEnemies ?? 0,
      ladderOpen: this.ladderOpen,
      spinCooldownPct: Math.max(0, Math.min(1, this.spinCooldown / spinCdMax)),
      dashCooldownPct: Math.max(0, Math.min(1, this.dashCooldown / dashCdMax)),
      interactPrompt: this.interactPrompt,
      toast: this.toast,
      boss: bossEntity
        ? {
            kind: bossEntity.kind,
            name: bossEntity.name,
            hp: Math.max(0, Math.ceil(bossEntity.hp)),
            maxHp: bossEntity.maxHp,
            phase: bossEntity.phase,
          }
        : null,
      bossIntro: this.bossIntro,
      weaponName: sword.name,
      weaponElement: sword.elementTag ?? null,
      swordTier: this.save.swordTier,
      armorTier: this.save.armorTier,
      bootsTier: this.save.bootsTier,
      pickaxeTier: this.save.pickaxeTier,
      bestFloor: this.save.bestFloor,
      totalKills: this.save.totalKills,
      unlockedCheckpoints: [...this.save.unlockedCheckpoints],
      plots: this.save.plots.map((p) => ({ ...p })),
      buffAttackFloors: this.save.buffAttackFloors,
      buffSpeedFloors: this.save.buffSpeedFloors,
      perks: [...this.save.perks],
      perkChoices: [...this.perkChoices],
      runBoons: [...this.runBoons],
      boonChoices: [...this.boonChoices],
      cursedPacts: [...this.cursedPacts],
      cursedChoices: [...this.cursedChoices],
      peddlerOffers: this.peddlerOffers.map((o) => ({ ...o })),
      challengeActive: this.challengeActive,
      challengeWave: this.challengeWave,
      relicsOwned: [...this.save.relicsOwned],
      equippedRelics: [...this.save.equippedRelics],
      bounties: this.save.bounties.map((b) => ({ ...b })),
      activeNpcRole: this.activeNpcRole,
      npcBanterLine: this.npcBanterLine,
      dummyDps: {
        dps: dummyDpsVal,
        lastHit: this.dummyLastHit,
        maxCrit: this.dummyMaxCrit,
        active: this.dummyIdleTimer > 0,
      },
      endlessUnlocked: this.save.endlessUnlocked,
      runStats: { ...this.runStats },
      comboCount: this.comboCount,
    });
  }
}

function normalizeAngle(a: number): number {
  let out = a;
  while (out > Math.PI) out -= Math.PI * 2;
  while (out < -Math.PI) out += Math.PI * 2;
  return out;
}
