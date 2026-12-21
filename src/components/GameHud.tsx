import { useEffect, useMemo, useRef } from 'react';
import {
  Hammer,
  Pause,
  RotateCw,
  ScrollText,
  Sparkles,
  Sprout,
  Volume2,
  VolumeX,
  Wind,
} from 'lucide-react';
import { BOON_POOL, CURSED_PACTS, RELICS } from '../game/constants';
import { pixelAtlas } from '../game/pixelAtlas';
import { EnemyKind, HudSnapshot, ToolSlot } from '../game/types';

const BOSS_PORTRAITS: Partial<Record<EnemyKind, string>> = {
  BOSS_SLIME_KING: 'src/assets/images/boss_portrait_slime_king_1797820550538.jpg',
  BOSS_FROST_WARDEN: 'src/assets/images/boss_portrait_frost_warden_1797820551064.jpg',
  BOSS_CINDER_COLOSSUS: 'src/assets/images/boss_portrait_cinder_colossus_1797820552631.jpg',
};

interface GameHudProps {
  hud: HudSnapshot;
  onSelectSlot: (slot: ToolSlot) => void;
  onSpin: () => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onOpenModal: (modal: 'BLACKSMITH' | 'GARDEN' | 'ELEVATOR' | 'CONTROLS' | 'BOUNTY') => void;
  onEnterMines: () => void;
  onBindMinimap: (canvas: HTMLCanvasElement | null) => void;
}

export function GameHud({
  hud,
  onSelectSlot,
  onSpin,
  onToggleMute,
  onTogglePause,
  onOpenModal,
  onEnterMines,
  onBindMinimap,
}: GameHudProps) {
  const minimapRef = useRef<HTMLCanvasElement | null>(null);

  const iconUrls = useMemo(() => {
    pixelAtlas.init();
    return {
      swords: pixelAtlas.icons.swordUrls,
      bow: pixelAtlas.icons.bowUrl,
      bomb: pixelAtlas.icons.bombUrl,
      potion: pixelAtlas.icons.potionUrl,
      pickaxe: pixelAtlas.icons.pickaxeUrl,
      coin: pixelAtlas.icons.coinUrl,
    };
  }, []);

  useEffect(() => {
    onBindMinimap(hud.mode === 'DUNGEON' ? minimapRef.current : null);
    return () => onBindMinimap(null);
  }, [hud.mode, onBindMinimap]);

  if (hud.mode === 'TITLE') return null;

  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const stamPct = Math.max(0, Math.min(100, (hud.stamina / Math.max(1, hud.maxStamina)) * 100));
  const xpPct = Math.max(0, Math.min(100, (hud.xp / Math.max(1, hud.xpToNext)) * 100));

  const swordUrl = iconUrls.swords[Math.min(hud.swordTier, iconUrls.swords.length - 1)] ?? iconUrls.swords[0];

  const slots: Array<{
    slot: ToolSlot;
    keyLabel: string;
    label: string;
    imgUrl: string;
    count?: number;
  }> = [
    { slot: 0, keyLabel: '1', label: 'Sword', imgUrl: swordUrl },
    { slot: 1, keyLabel: '2', label: 'Bow', imgUrl: iconUrls.bow },
    { slot: 2, keyLabel: '3', label: 'Bomb', imgUrl: iconUrls.bomb, count: hud.bombs },
    { slot: 3, keyLabel: '4', label: 'Tonic', imgUrl: iconUrls.potion, count: hud.potions },
    { slot: 4, keyLabel: '5', label: 'Pickaxe', imgUrl: iconUrls.pickaxe },
  ];

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-3 sm:p-4">
      {/* Top Bar */}
      <div className="flex items-start justify-between gap-3">
        {/* Top-Left: Hero Portrait, Vitals & Level */}
        <div className="pointer-events-auto wood-panel rounded-lg p-2 sm:p-2.5 flex items-center gap-2.5 min-w-[248px] sm:min-w-[285px]">
          <div className="relative shrink-0 w-14 h-14 sm:w-16 sm:h-16 rounded-md overflow-hidden border-2 border-[#c8964e] bg-[#1f130c] shadow-inner">
            <img
              src="src/assets/images/hero_portrait_explorer_1797821237682.jpg"
              alt="Explorer"
              className="w-full h-full object-cover object-top"
            />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-3 mb-1">
              <span className="font-display text-sm font-semibold tracking-wide text-[#f7e7c8] whitespace-nowrap">
                Level {hud.level}
              </span>
              <span className="font-mono text-[11px] text-[#d9bd93] tabular-nums whitespace-nowrap">
                {hud.mode === 'VILLAGE' ? `Day ${hud.day}` : `Floor ${hud.floor}`}
              </span>
            </div>

            {/* HP Bar */}
            <div className="space-y-1.5">
              <div>
                <div className="flex justify-between text-[11px] font-mono tabular-nums text-[#f7e3c6] mb-0.5">
                  <span>HP</span>
                  <span>
                    {hud.hp}/{hud.maxHp}
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-sm bg-[#1f130c] border border-[#5e3e24]">
                  <div
                    className="h-full transition-all duration-150"
                    style={{
                      width: `${hpPct}%`,
                      background: hpPct < 28 ? '#e0483e' : 'linear-gradient(90deg, #c93f36 0%, #eb6b52 100%)',
                    }}
                  />
                </div>
              </div>

              {/* Stamina Bar */}
              <div>
                <div className="h-1.5 w-full overflow-hidden rounded-sm bg-[#1f130c] border border-[#5e3e24]">
                  <div
                    className="h-full transition-all duration-100"
                    style={{
                      width: `${stamPct}%`,
                      background: 'linear-gradient(90deg, #4b9444 0%, #8ed15e 100%)',
                    }}
                  />
                </div>
              </div>

              {/* XP Progress Strip */}
              <div className="h-1 w-full overflow-hidden rounded-sm bg-[#1f130c]">
                <div
                  className="h-full bg-[#6ec4f2] transition-all duration-200"
                  style={{ width: `${xpPct}%` }}
                />
              </div>
            </div>

            {(hud.buffAttackFloors > 0 || hud.buffSpeedFloors > 0 || hud.weaponElement || hud.equippedRelics.length > 0) && (
              <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px] font-mono text-[#ffe082] tabular-nums">
                {hud.weaponElement && (
                  <span className={hud.weaponElement === 'Frost' ? 'text-[#8ee4ff]' : 'text-[#ff9c47]'}>
                    {hud.weaponElement} Edge
                  </span>
                )}
                {hud.equippedRelics.map((rid) => {
                  const def = RELICS.find((r) => r.id === rid);
                  return def ? (
                    <span key={rid} className="inline-flex items-center gap-0.5" style={{ color: def.accent }}>
                      <Sparkles className="w-2.5 h-2.5" />
                      {def.name.split(' ')[0]}
                    </span>
                  ) : null;
                })}
                {hud.buffAttackFloors > 0 && <span>+25% DMG ({hud.buffAttackFloors}F)</span>}
                {hud.buffSpeedFloors > 0 && <span>+20% SPD ({hud.buffSpeedFloors}F)</span>}
              </div>
            )}
          </div>
        </div>

        {/* Top-Center: Location / Objective / Trial / Dummy DPS / Toast */}
        <div className="hidden md:flex flex-col items-center gap-2">
          <div className="wood-panel rounded-lg px-4 py-1.5 flex items-center gap-3 text-sm whitespace-nowrap">
            <span className="font-display font-semibold text-[#f8e9cb]">{hud.biomeName}</span>
            {hud.mode === 'DUNGEON' && (
              <>
                <span className="text-[#8c643f]">·</span>
                <span className="font-mono text-xs text-[#f0cfa0] tabular-nums">
                  {hud.ladderOpen
                    ? 'Ladder Open'
                    : hud.isBossFloor
                    ? 'Boss Chamber'
                    : `${hud.enemiesRemaining} foes left`}
                </span>
              </>
            )}
          </div>

          {hud.mode === 'DUNGEON' && hud.challengeActive && (
            <div className="wood-panel rounded-md px-3.5 py-1 text-xs font-semibold text-[#ff9f6e] border border-[#c94b36] tabular-nums">
              Trial of Blood · Wave {hud.challengeWave} of 2
            </div>
          )}

          {hud.mode === 'VILLAGE' && hud.dummyDps.active && (
            <div className="wood-panel rounded-md px-3.5 py-1.5 flex items-center gap-2.5 font-mono text-xs text-[#f7e7c8] tabular-nums whitespace-nowrap">
              <span className="font-sans font-semibold text-[#f2c96b]">Training Dummy</span>
              <span className="text-[#8c643f]">·</span>
              <span>DPS {hud.dummyDps.dps}</span>
              <span className="text-[#8c643f]">·</span>
              <span>Last {hud.dummyDps.lastHit}</span>
              <span className="text-[#8c643f]">·</span>
              <span className="text-[#ffd54f]">Max Crit {hud.dummyDps.maxCrit}</span>
            </div>
          )}

          {hud.mode === 'DUNGEON' && (hud.runBoons.length > 0 || hud.cursedPacts.length > 0) && (
            <div className="wood-panel rounded-md px-3 py-1 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-0.5 max-w-md text-[11px] font-mono">
              {hud.runBoons.map((id, idx) => {
                const boon = BOON_POOL.find((b) => b.id === id);
                if (!boon) return null;
                return (
                  <span key={`${id}-${idx}`} title={`${boon.patron}: ${boon.desc}`} style={{ color: boon.accent }}>
                    {boon.name}
                  </span>
                );
              })}
              {hud.cursedPacts.map((id, idx) => {
                const pact = CURSED_PACTS.find((p) => p.id === id);
                if (!pact) return null;
                return (
                  <span
                    key={`${id}-${idx}`}
                    title={`${pact.upside} / ${pact.downside}`}
                    className="text-[#ff8f9b]"
                  >
                    {pact.name}
                  </span>
                );
              })}
            </div>
          )}

          {hud.comboCount >= 2 && hud.mode === 'DUNGEON' && (
            <div className="font-display text-sm font-bold text-[#ffd54f] drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)]">
              {hud.comboCount}× Combo
            </div>
          )}

          {hud.toast && (
            <div className="wood-panel rounded-md px-3.5 py-1 text-xs font-medium text-[#fff4db]">
              {hud.toast}
            </div>
          )}
        </div>

        {/* Top-Right: Economy, Minimap & Controls */}
        <div className="pointer-events-auto flex flex-col items-end gap-2">
          <div className="flex items-center gap-1.5">
            <div className="wood-panel rounded-lg px-3 py-2 flex items-center gap-3 font-mono text-xs tabular-nums">
              <span className="flex items-center gap-1.5 text-[#ffd666] whitespace-nowrap">
                <img
                  src={iconUrls.coin}
                  alt="Gold"
                  className="w-4 h-4 object-contain"
                  style={{ imageRendering: 'pixelated' }}
                />
                {hud.gold}
              </span>
              <span className="text-[#704f32]">·</span>
              <span className="text-[#e08b4f] whitespace-nowrap" title="Copper Ore">
                Cu {hud.oreCopper}
              </span>
              <span className="text-[#cddae3] whitespace-nowrap" title="Iron Ore">
                Fe {hud.oreIron}
              </span>
              {(hud.oreFrost > 0 || hud.floor >= 4) && (
                <span className="text-[#7ce0ff] whitespace-nowrap" title="Frost Ore">
                  Fr {hud.oreFrost}
                </span>
              )}
              {(hud.oreEmber > 0 || hud.floor >= 7) && (
                <span className="text-[#ff8c42] whitespace-nowrap" title="Ember Ore">
                  Em {hud.oreEmber}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={onToggleMute}
              aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
              className="wood-panel rounded-lg p-2 text-[#f5e3c3] hover:text-[#ffd666] cursor-pointer"
            >
              {hud.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={onTogglePause}
              aria-label="Pause game"
              className="wood-panel rounded-lg p-2 text-[#f5e3c3] hover:text-[#ffd666] cursor-pointer"
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>

          {hud.mode === 'VILLAGE' && (
            <div className="flex flex-wrap justify-end gap-1.5">
              <button
                type="button"
                onClick={() => onOpenModal('BOUNTY')}
                className="ghost-wood-button rounded-md px-2.5 py-1.5 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <ScrollText className="w-3.5 h-3.5 text-[#ffe082]" />
                Bounties
                {hud.bounties.some((b) => !b.claimed && b.progress >= b.target) && (
                  <span className="font-mono text-[10px] font-bold text-[#ffe066]">· Ready</span>
                )}
              </button>
              <button
                type="button"
                onClick={() => onOpenModal('BLACKSMITH')}
                className="ghost-wood-button rounded-md px-2.5 py-1.5 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Hammer className="w-3.5 h-3.5 text-[#f2c96b]" />
                Forge
              </button>
              <button
                type="button"
                onClick={() => onOpenModal('GARDEN')}
                className="ghost-wood-button rounded-md px-2.5 py-1.5 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Sprout className="w-3.5 h-3.5 text-[#8ed15e]" />
                Garden
              </button>
              <button
                type="button"
                onClick={onEnterMines}
                className="wood-button rounded-md px-3 py-1.5 text-xs font-bold whitespace-nowrap cursor-pointer"
              >
                Enter Mines
              </button>
            </div>
          )}

          {hud.mode === 'DUNGEON' && (
            <div className="wood-panel rounded-lg p-1.5">
              <canvas ref={minimapRef} width={116} height={84} className="block rounded-sm" />
            </div>
          )}
        </div>
      </div>

      {/* Boss Entrance Banner */}
      {hud.bossIntro && (
        <div className="pointer-events-none flex justify-center">
          <div className="wood-panel rounded-xl px-6 py-3 border-2 border-[#f2c14e]/85 text-center shadow-[0_12px_36px_rgba(0,0,0,0.8)] animate-pulse">
            <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#f2c96b]">
              Floor {hud.bossIntro.floor} Guardian
            </div>
            <div className="font-display text-2xl sm:text-3xl font-bold text-[#fff2d6] tracking-wide mt-0.5">
              {hud.bossIntro.name}
            </div>
            <div className="text-xs text-[#e0c49a] mt-0.5">{hud.bossIntro.subtitle}</div>
          </div>
        </div>
      )}

      {/* Bottom Area: Boss Bar, Context Prompt, Wooden Hotbar */}
      <div className="flex flex-col items-center gap-2">
        {hud.boss && (
          <div className="w-full max-w-lg flex items-center gap-3 wood-panel rounded-xl px-3 py-2 border-2 border-[#c9953e]/75 shadow-[0_8px_28px_rgba(0,0,0,0.72)]">
            {BOSS_PORTRAITS[hud.boss.kind] && (
              <div className="relative shrink-0 w-14 h-14 sm:w-16 sm:h-16 rounded-lg overflow-hidden border-2 border-[#f2c14e] shadow-[0_0_16px_rgba(255,140,40,0.45)] bg-[#140c0a]">
                <img
                  src={BOSS_PORTRAITS[hud.boss.kind]}
                  alt={hud.boss.name}
                  className="w-full h-full object-cover"
                />
              </div>
            )}
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between text-xs sm:text-sm mb-1 gap-2">
                <span className="font-display font-bold text-[#ffd86b] tracking-wider uppercase truncate drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]">
                  {hud.boss.name}
                </span>
                <span className="font-mono text-xs text-[#f7e3c6] tabular-nums whitespace-nowrap">
                  {hud.boss.phase === 2 ? 'P2 · ' : ''}
                  {hud.boss.hp}/{hud.boss.maxHp}
                </span>
              </div>
              <div className="h-3.5 w-full overflow-hidden rounded-sm bg-[#1a0d08] border border-[#a86a2f] shadow-inner">
                <div
                  className="h-full transition-all duration-100"
                  style={{
                    width: `${(hud.boss.hp / Math.max(1, hud.boss.maxHp)) * 100}%`,
                    background:
                      hud.boss.kind === 'BOSS_FROST_WARDEN'
                        ? 'linear-gradient(90deg, #1b5c9e 0%, #3fbdf2 65%, #d6fbff 100%)'
                        : hud.boss.kind === 'BOSS_SLIME_KING'
                        ? 'linear-gradient(90deg, #2b6e1d 0%, #63bd37 65%, #d8ff66 100%)'
                        : 'linear-gradient(90deg, #8f1d14 0%, #e84e23 62%, #ffc44d 100%)',
                  }}
                />
              </div>
            </div>
          </div>
        )}

        {hud.interactPrompt && (
          <div className="wood-panel rounded-md px-3.5 py-1 text-xs font-semibold text-[#ffe6a3] tracking-wide">
            {hud.interactPrompt}
          </div>
        )}

        <div className="pointer-events-auto flex items-center gap-2">
          {/* Main 1-5 Wooden Hotbar */}
          <div className="wood-panel rounded-xl p-1.5 flex items-center gap-1.5">
            {slots.map((item) => {
              const active = hud.selectedSlot === item.slot;
              return (
                <button
                  key={item.slot}
                  type="button"
                  onClick={() => onSelectSlot(item.slot)}
                  title={`${item.label} (${item.keyLabel})`}
                  className={`relative w-12 h-12 sm:w-14 sm:h-14 rounded-lg flex flex-col items-center justify-center gap-0.5 transition-transform cursor-pointer ${
                    active ? 'slot-frame-active -translate-y-0.5' : 'slot-frame hover:border-[#b0804f]'
                  }`}
                >
                  <span className="absolute top-1 left-1.5 font-mono text-[10px] text-[#cbb08c]">
                    {item.keyLabel}
                  </span>
                  <img
                    src={item.imgUrl}
                    alt={item.label}
                    className="w-7 h-7 object-contain"
                    style={{ imageRendering: 'pixelated' }}
                  />
                  <span className="text-[10px] font-medium text-[#e9d6b8] leading-none">
                    {item.label}
                  </span>
                  {item.count !== undefined && (
                    <span className="absolute top-0.5 right-1.5 font-mono text-[10px] font-bold text-[#ffe6a3] tabular-nums">
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Ability Buttons: Spin [Q] & Dash [Space] */}
          <div className="hidden sm:flex items-center gap-1.5 wood-panel rounded-xl p-1.5">
            <button
              type="button"
              onClick={onSpin}
              title="Whirlwind Spin (Q or Right-Click)"
              className="relative overflow-hidden w-12 h-12 rounded-lg slot-frame flex flex-col items-center justify-center gap-0.5 cursor-pointer hover:border-[#f2c96b]"
            >
              {hud.spinCooldownPct > 0 && (
                <div
                  className="absolute inset-x-0 bottom-0 bg-black/65"
                  style={{ height: `${hud.spinCooldownPct * 100}%` }}
                />
              )}
              <RotateCw className="w-4 h-4 text-[#f2c96b] relative z-10" />
              <span className="text-[9px] font-mono text-[#e9d6b8] relative z-10">Q</span>
            </button>
            <div
              title="Dodge Roll (Space / Shift)"
              className="relative overflow-hidden w-12 h-12 rounded-lg slot-frame flex flex-col items-center justify-center gap-0.5"
            >
              {hud.dashCooldownPct > 0 && (
                <div
                  className="absolute inset-x-0 bottom-0 bg-black/65"
                  style={{ height: `${hud.dashCooldownPct * 100}%` }}
                />
              )}
              <Wind className="w-4 h-4 text-[#93d6e8] relative z-10" />
              <span className="text-[9px] font-mono text-[#e9d6b8] relative z-10">SPC</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
