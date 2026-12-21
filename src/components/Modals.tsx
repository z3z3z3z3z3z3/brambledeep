import {
  ARMOR_TIERS,
  BOOTS_TIERS,
  CAMP_NPCS,
  CROPS,
  getFloorDisplayName,
  PICKAXE_TIERS,
  RELICS,
  SWORD_TIERS,
  UpgradeTier,
} from '../game/constants';
import { CropId, HudSnapshot, NpcRole } from '../game/types';
import { Sparkles, X } from 'lucide-react';

interface ModalsProps {
  hud: HudSnapshot;
  onStartNew: () => void;
  onContinue: () => void;
  onResume: () => void;
  onCloseModal: () => void;
  onBuyUpgrade: (cat: 'sword' | 'armor' | 'boots' | 'pickaxe') => void;
  onBuySupply: (kind: 'potion' | 'bomb') => void;
  onCraftRelic: (id: string) => void;
  onToggleRelic: (id: string) => void;
  onClaimBounty: (id: string) => void;
  onSelectNpc: (role: NpcRole) => void;
  onCycleBanter: () => void;
  onPlantCrop: (plotIndex: number, cropId: CropId) => void;
  onHarvestPlot: (plotIndex: number) => void;
  onEnterFloor: (floor: number) => void;
  onContinueEndless: () => void;
  onPickPerk: (id: string) => void;
  onPickBoon: (id: string) => void;
  onAcceptPact: (id: string) => void;
  onBuyPeddler: (id: string) => void;
  onRetryFloor: () => void;
  onReturnToCamp: () => void;
  onSleep: () => void;
}

export function Modals({
  hud,
  onStartNew,
  onContinue,
  onResume,
  onCloseModal,
  onBuyUpgrade,
  onBuySupply,
  onCraftRelic,
  onToggleRelic,
  onClaimBounty,
  onSelectNpc,
  onCycleBanter,
  onPlantCrop,
  onHarvestPlot,
  onEnterFloor,
  onContinueEndless,
  onPickPerk,
  onPickBoon,
  onAcceptPact,
  onBuyPeddler,
  onRetryFloor,
  onReturnToCamp,
  onSleep: _onSleep,
}: ModalsProps) {
  // Title Overlay — Full-bleed painted key art with clean floating wordmark & CTA
  if (hud.mode === 'TITLE') {
    return (
      <div className="fixed inset-0 z-20 flex flex-col items-center justify-between py-12 px-6 overflow-hidden bg-[#140e09]">
        {/* Full-bleed key art backdrop with gentle atmospheric breathing motion */}
        <img
          src="src/assets/images/brambledeep_title_keyart_1797818937302.jpg"
          alt="Brambledeep Village and Mine Entrance at Twilight"
          referrerPolicy="no-referrer"
          className="pointer-events-none absolute inset-0 w-full h-full object-cover object-center keyart-drift"
        />
        {/* Measured contrast scrim for crisp readability without muddying the painted art */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0d1421]/68 via-[#140e0a]/12 to-[#0e0906]/82" />

        {/* Top Wordmark */}
        <div className="relative z-10 flex flex-col items-center text-center pt-4">
          <h1
            className="font-display text-6xl sm:text-7xl md:text-8xl font-bold tracking-tight text-[#fff2d6]"
            style={{
              textShadow: '0 4px 0 #3a200e, 0 10px 36px rgba(10, 6, 3, 0.85)',
            }}
          >
            Brambledeep
          </h1>
          <p
            className="mt-3 text-sm sm:text-base text-[#f7e5c6] max-w-md font-medium"
            style={{ textShadow: '0 2px 10px rgba(0,0,0,0.9)' }}
          >
            Tend your hearthside camp, forge stronger blades, and delve deep into the mines.
          </p>
        </div>

        {/* Bottom Primary CTA & Controls Hint */}
        <div className="relative z-10 flex flex-col items-center gap-4 pb-2">
          <div className="flex flex-wrap items-center justify-center gap-3.5">
            {hud.hasSave ? (
              <>
                <button
                  type="button"
                  onClick={onContinue}
                  className="wood-button rounded-xl px-9 py-3.5 text-base font-bold whitespace-nowrap cursor-pointer"
                >
                  Continue Journey
                </button>
                <button
                  type="button"
                  onClick={onStartNew}
                  className="ghost-wood-button rounded-xl px-6 py-3.5 text-sm font-semibold whitespace-nowrap cursor-pointer"
                >
                  New Game
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onStartNew}
                className="wood-button rounded-xl px-10 py-3.5 text-base font-bold whitespace-nowrap cursor-pointer"
              >
                Start Game
              </button>
            )}
          </div>

          <div
            className="text-xs text-[#f0dec0] font-mono tracking-wide"
            style={{ textShadow: '0 1px 6px rgba(0,0,0,0.95)' }}
          >
            WASD Move · Click Attack · Right-Click / Q Spin · Space Dash · E Interact
          </div>
        </div>
      </div>
    );
  }

  // Pause Menu
  if (hud.mode === 'PAUSED') {
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/60">
        <div className="parchment-panel rounded-xl p-6 w-full max-w-sm space-y-5">
          <div className="text-center">
            <h2 className="font-display text-2xl font-bold text-[#3a2415]">Paused</h2>
            <p className="text-xs text-[#6e4c30] mt-1 font-mono tabular-nums">
              {hud.biomeName} · Best Floor {hud.bestFloor || 1} · {hud.totalKills} Slain
            </p>
          </div>
          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={onResume}
              className="wood-button rounded-lg py-2.5 text-sm font-bold cursor-pointer"
            >
              Resume
            </button>
            {hud.floor > 0 && (
              <button
                type="button"
                onClick={onReturnToCamp}
                className="ghost-wood-button rounded-lg py-2.5 text-sm font-semibold cursor-pointer"
              >
                Return to Camp
              </button>
            )}
            <button
              type="button"
              onClick={onStartNew}
              className="rounded-lg py-2 text-xs font-semibold text-[#7a4b2a] hover:text-[#3a2415] cursor-pointer"
            >
              Reset Progress
            </button>
          </div>
          <div className="border-t border-[#c4a678] pt-3 text-[11px] font-mono text-[#5c3e26] grid grid-cols-2 gap-y-1">
            <span>WASD / Arrows</span><span className="text-right">Move</span>
            <span>Left Click / J</span><span className="text-right">Attack Combo</span>
            <span>Right Click / Q</span><span className="text-right">Whirlwind Spin</span>
            <span>Space / Shift</span><span className="text-right">Dodge Dash</span>
            <span>1–5 / Scroll</span><span className="text-right">Switch Tool</span>
            <span>E</span><span className="text-right">Interact / Loot</span>
          </div>
        </div>
      </div>
    );
  }

  // Victory / Endless Abyss Unlock Modal (Floor 9 cleared)
  if (hud.mode === 'VICTORY') {
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/72">
        <div className="parchment-panel rounded-xl p-6 sm:p-7 w-full max-w-md space-y-5 text-center">
          <div>
            <div className="font-mono text-xs font-bold uppercase tracking-widest text-[#945814]">
              Heart of the Deep Cleared
            </div>
            <h2 className="font-display text-3xl font-bold text-[#3a2415] mt-1">
              Victory in Brambledeep
            </h2>
            <p className="text-sm text-[#5c3e26] mt-1.5">
              You felled the Cinder Colossus! The Endless Abyss (Floor 10+) is now open from the Mine Elevator.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 text-left bg-[#ebd6b0] rounded-lg p-3.5 border border-[#c4a373]">
            <div>
              <div className="text-[11px] text-[#705034]">Foes Slain</div>
              <div className="font-mono text-lg font-bold text-[#342114] tabular-nums">
                {hud.runStats.kills}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#705034]">Best Combo</div>
              <div className="font-mono text-lg font-bold text-[#8c5a18] tabular-nums">
                {hud.runStats.bestCombo}×
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#705034]">Gold Earned</div>
              <div className="font-mono text-lg font-bold text-[#8c5a18] tabular-nums">
                {hud.runStats.goldEarned}g
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#705034]">Ores Mined</div>
              <div className="font-mono text-lg font-bold text-[#342114] tabular-nums">
                {hud.runStats.oresEarned}
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={onContinueEndless}
              className="flex-1 wood-button rounded-lg py-2.5 text-sm font-bold cursor-pointer"
            >
              Enter Endless Abyss (F10)
            </button>
            <button
              type="button"
              onClick={onReturnToCamp}
              className="flex-1 ghost-wood-button rounded-lg py-2.5 text-sm font-semibold cursor-pointer"
            >
              Return to Camp
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Game Over Modal
  if (hud.mode === 'GAME_OVER') {
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/70">
        <div className="parchment-panel rounded-xl p-6 sm:p-7 w-full max-w-md space-y-5 text-center">
          <div>
            <h2 className="font-display text-3xl font-bold text-[#7c231c]">Knocked Out</h2>
            <p className="text-sm text-[#5c3e26] mt-1">
              You kept all collected gold, ore, and gear upgrades.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 text-left bg-[#ebd6b0] rounded-lg p-3.5 border border-[#c4a373]">
            <div>
              <div className="text-[11px] text-[#705034]">Floor Reached</div>
              <div className="font-mono text-lg font-bold text-[#342114] tabular-nums">
                {hud.runStats.floor}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#705034]">Foes Slain</div>
              <div className="font-mono text-lg font-bold text-[#342114] tabular-nums">
                {hud.runStats.kills}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#705034]">Gold Earned</div>
              <div className="font-mono text-lg font-bold text-[#8c5a18] tabular-nums">
                {hud.runStats.goldEarned}g
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#705034]">Ores Mined</div>
              <div className="font-mono text-lg font-bold text-[#342114] tabular-nums">
                {hud.runStats.oresEarned}
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={onReturnToCamp}
              className="flex-1 wood-button rounded-lg py-2.5 text-sm font-bold cursor-pointer"
            >
              Return to Camp
            </button>
            <button
              type="button"
              onClick={onRetryFloor}
              className="flex-1 ghost-wood-button rounded-lg py-2.5 text-sm font-semibold cursor-pointer"
            >
              Retry Floor {hud.runStats.floor}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Level-Up Perk Picker
  if (hud.activeModal === 'LEVEL_UP') {
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/68">
        <div className="parchment-panel rounded-xl p-6 w-full max-w-2xl space-y-5">
          <div className="text-center">
            <h2 className="font-display text-3xl font-bold text-[#3a2415]">
              Level {hud.level} Reached
            </h2>
            <p className="text-sm text-[#66452a] mt-1">
              Choose one perk to strengthen your adventurer.
            </p>
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            {hud.perkChoices.map((perk) => (
              <button
                key={perk.id}
                type="button"
                onClick={() => onPickPerk(perk.id)}
                className="text-left rounded-lg p-4 bg-[#f9eed6] border-2 border-[#a88154] hover:border-[#d99b38] hover:-translate-y-0.5 transition-all flex flex-col justify-between gap-3 cursor-pointer"
              >
                <div>
                  <div className="font-display text-base font-bold text-[#342114]">{perk.name}</div>
                  <p className="text-xs text-[#614229] mt-1.5 leading-relaxed">{perk.desc}</p>
                </div>
                <div
                  className="font-mono text-xs font-bold tabular-nums"
                  style={{ color: perk.accent }}
                >
                  {perk.statHint}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Boon Shrine Picker (3 Run Boons)
  if (hud.activeModal === 'BOON_SHRINE') {
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/70">
        <div className="parchment-panel rounded-xl p-6 w-full max-w-2xl space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="font-mono text-xs font-bold text-[#7d5228]">Ancient Cavern Blessing</div>
              <h2 className="font-display text-3xl font-bold text-[#3a2415]">Shrine of the Deep</h2>
              <p className="text-sm text-[#66452a] mt-0.5">
                Accept one patron boon for this mine run.
              </p>
            </div>
            <button
              type="button"
              onClick={onCloseModal}
              aria-label="Close Shrine"
              className="p-1.5 rounded-md hover:bg-[#dfc598] text-[#593c23] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            {hud.boonChoices.map((boon) => (
              <button
                key={boon.id}
                type="button"
                onClick={() => onPickBoon(boon.id)}
                className="text-left rounded-lg p-4 bg-[#f9eed6] border-2 border-[#a88154] hover:border-[#d99b38] hover:-translate-y-0.5 transition-all flex flex-col justify-between gap-3 cursor-pointer"
              >
                <div>
                  <div className="font-mono text-[11px] font-bold" style={{ color: '#6b451f' }}>
                    {boon.patron}
                  </div>
                  <div className="font-display text-base font-bold text-[#342114] mt-0.5">{boon.name}</div>
                  <p className="text-xs text-[#614229] mt-1.5 leading-relaxed">{boon.desc}</p>
                </div>
                <div className="font-mono text-xs font-bold text-[#7c4814] tabular-nums">
                  {boon.statHint}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Shadow Peddler Underground Shop Modal
  if (hud.activeModal === 'PEDDLER') {
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/68">
        <div className="parchment-panel rounded-xl p-5 sm:p-6 w-full max-w-lg space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-bold text-[#3a2415]">Shadow Peddler</h2>
              <p className="text-xs text-[#66452a] mt-0.5 font-mono tabular-nums">
                Lantern Caravan · Purse {hud.gold}g
              </p>
            </div>
            <button
              type="button"
              onClick={onCloseModal}
              aria-label="Leave Peddler"
              className="p-1.5 rounded-md hover:bg-[#dfc598] text-[#593c23] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="space-y-2.5">
            {hud.peddlerOffers.map((offer) => {
              const canBuy = !offer.sold && hud.gold >= offer.costGold;
              return (
                <div
                  key={offer.id}
                  className="rounded-lg p-3.5 bg-[#f7ebd2] border border-[#c4a272] flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="font-display font-bold text-[#342114] text-sm">{offer.name}</div>
                    <p className="text-xs text-[#614229] mt-0.5 leading-snug">{offer.desc}</p>
                  </div>
                  <button
                    type="button"
                    disabled={!canBuy}
                    onClick={() => onBuyPeddler(offer.id)}
                    className="wood-button rounded-md px-4 py-2 text-xs font-bold whitespace-nowrap cursor-pointer tabular-nums"
                  >
                    {offer.sold ? 'Sold' : `${offer.costGold}g`}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // Cursed Pact Altar Modal
  if (hud.activeModal === 'CURSED_ALTAR') {
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/72">
        <div className="parchment-panel rounded-xl p-6 w-full max-w-xl space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="font-mono text-xs font-bold text-[#7c231c]">Forbidden Bargain</div>
              <h2 className="font-display text-3xl font-bold text-[#3a2415]">Cursed Pact Altar</h2>
              <p className="text-sm text-[#66452a] mt-0.5">
                Trade safety for power during this delve, or refuse the altar.
              </p>
            </div>
            <button
              type="button"
              onClick={onCloseModal}
              aria-label="Leave Altar"
              className="p-1.5 rounded-md hover:bg-[#dfc598] text-[#593c23] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            {hud.cursedChoices.map((pact) => (
              <div
                key={pact.id}
                className="rounded-lg p-4 bg-[#f7ebd2] border-2 border-[#a88154] flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="font-display text-base font-bold text-[#342114]">{pact.name}</div>
                  <div className="text-xs font-semibold text-[#2d6931]">+ {pact.upside}</div>
                  <div className="text-xs font-semibold text-[#8f241e]">− {pact.downside}</div>
                </div>
                <button
                  type="button"
                  onClick={() => onAcceptPact(pact.id)}
                  className="wood-button rounded-md py-2 text-xs font-bold cursor-pointer"
                >
                  Accept Pact
                </button>
              </div>
            ))}
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={onCloseModal}
              className="ghost-wood-button rounded-lg px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              Leave Altar
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Blacksmith Forge Modal
  if (hud.activeModal === 'BLACKSMITH') {
    const canAfford = (tier: UpgradeTier) => {
      if (hud.gold < tier.goldCost) return false;
      if (tier.oreType && tier.oreCost) {
        return hud[tier.oreType] >= tier.oreCost;
      }
      return true;
    };

    const rows: Array<{
      cat: 'sword' | 'armor' | 'boots' | 'pickaxe';
      title: string;
      list: UpgradeTier[];
      current: number;
    }> = [
      { cat: 'sword', title: 'Weapon', list: SWORD_TIERS, current: hud.swordTier },
      { cat: 'armor', title: 'Armor', list: ARMOR_TIERS, current: hud.armorTier },
      { cat: 'boots', title: 'Boots', list: BOOTS_TIERS, current: hud.bootsTier },
      { cat: 'pickaxe', title: 'Pickaxe', list: PICKAXE_TIERS, current: hud.pickaxeTier },
    ];

    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/62">
        <div className="parchment-panel rounded-xl overflow-hidden w-full max-w-xl max-h-[90vh] flex flex-col">
          <div className="relative h-24 sm:h-28 shrink-0 w-full border-b-2 border-[#a8824e] overflow-hidden">
            <img
              src="src/assets/images/camp_header_forge_1797821239815.jpg"
              alt="Blacksmith Forge"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#1f1208]/90 via-[#1f1208]/30 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-4 flex items-end justify-between">
              <div>
                <h2 className="font-display text-2xl font-bold text-[#fbead0] drop-shadow">Blacksmith Forge</h2>
                <p className="text-xs text-[#e8cba0] font-mono tabular-nums mt-0.5">
                  {hud.gold}g · Cu {hud.oreCopper} · Fe {hud.oreIron} · Fr {hud.oreFrost} · Em {hud.oreEmber}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onCloseModal}
              aria-label="Close Forge"
              className="absolute top-2.5 right-2.5 p-1.5 rounded-md bg-black/45 hover:bg-black/70 text-[#f7e7c8] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="p-4 sm:p-5 space-y-4 overflow-y-auto">
            <div className="space-y-2">
              {rows.map((row) => {
                const cur = row.list[row.current];
                const next = row.list[row.current + 1];
                const affordable = next ? canAfford(next) : false;
                return (
                  <div
                    key={row.cat}
                    className="flex items-center justify-between gap-3 rounded-lg px-3.5 py-2.5 bg-[#f7ebd2] border border-[#c4a272]"
                  >
                    <div>
                      <div className="text-xs text-[#755336]">{row.title}</div>
                      <div className="font-display font-bold text-[#342114]">
                        {cur.name}{' '}
                        <span className="font-mono text-xs font-normal text-[#6e4e32]">
                          ({cur.statLabel})
                        </span>
                      </div>
                      {next && (
                        <div className="text-[11px] font-mono text-[#7c5328] mt-0.5">
                          Next: {next.name} ({next.statLabel})
                        </div>
                      )}
                    </div>

                    {next ? (
                      <button
                        type="button"
                        disabled={!affordable}
                        onClick={() => onBuyUpgrade(row.cat)}
                        className="wood-button rounded-md px-3.5 py-2 text-xs font-bold whitespace-nowrap cursor-pointer tabular-nums"
                      >
                        {next.goldCost}g
                        {next.oreCost && next.oreLabel ? ` + ${next.oreCost} ${next.oreLabel}` : ''}
                      </button>
                    ) : (
                      <span className="text-xs font-mono font-bold text-[#5d823b]">Max Tier</span>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Craftable Relics & Talismans (Max 2 Equipped) */}
            <div className="border-t border-[#c4a272] pt-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#4a301c] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#b57a1d]" />
                  Relic Talismans
                </span>
                <span className="font-mono text-[11px] text-[#755336] tabular-nums">
                  Equipped {hud.equippedRelics.length}/2
                </span>
              </div>
              <div className="grid sm:grid-cols-2 gap-2">
                {RELICS.map((rel) => {
                  const owned = hud.relicsOwned.includes(rel.id);
                  const equipped = hud.equippedRelics.includes(rel.id);
                  const canCraft = hud.gold >= rel.goldCost && hud[rel.oreType] >= rel.oreCost;
                  return (
                    <div
                      key={rel.id}
                      className={`rounded-lg p-2.5 border flex flex-col justify-between gap-2 ${
                        equipped
                          ? 'bg-[#efe0bb] border-[#c2872b]'
                          : 'bg-[#f7ebd2] border-[#c4a272]'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-display text-sm font-bold text-[#342114]">{rel.name}</span>
                          <span className="font-mono text-[10px] font-bold text-[#6e4e32]">
                            {rel.effectLabel}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#614229] mt-0.5 leading-snug">{rel.desc}</p>
                      </div>
                      {owned ? (
                        <button
                          type="button"
                          onClick={() => onToggleRelic(rel.id)}
                          className={`rounded-md py-1 text-xs font-bold cursor-pointer ${
                            equipped ? 'wood-button' : 'ghost-wood-button'
                          }`}
                        >
                          {equipped ? 'Equipped (Unequip)' : 'Equip'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={!canCraft}
                          onClick={() => onCraftRelic(rel.id)}
                          className="wood-button rounded-md py-1 text-xs font-bold tabular-nums cursor-pointer"
                        >
                          Craft {rel.goldCost}g + {rel.oreCost} {rel.oreLabel}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="border-t border-[#c4a272] pt-3 flex flex-wrap gap-2 justify-between items-center">
              <span className="text-xs font-semibold text-[#5c3e26]">Field Supplies</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={hud.gold < 35}
                  onClick={() => onBuySupply('potion')}
                  className="wood-button rounded-md px-3 py-1.5 text-xs font-bold whitespace-nowrap cursor-pointer"
                >
                  +1 Tonic (35g)
                </button>
                <button
                  type="button"
                  disabled={hud.gold < 25}
                  onClick={() => onBuySupply('bomb')}
                  className="wood-button rounded-md px-3 py-1.5 text-xs font-bold whitespace-nowrap cursor-pointer"
                >
                  +1 Bomb (25g)
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Garden Plots Modal
  if (hud.activeModal === 'GARDEN') {
    const cropIds: CropId[] = ['SUNBERRY', 'IRONROOT', 'GLOWCAP'];
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/62">
        <div className="parchment-panel rounded-xl overflow-hidden w-full max-w-xl">
          <div className="relative h-28 sm:h-32 w-full border-b-2 border-[#a8824e] overflow-hidden">
            <img
              src="src/assets/images/camp_header_garden_1797821239131.jpg"
              alt="Herb Garden"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#14200e]/90 via-[#14200e]/30 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-4 flex items-end justify-between">
              <div>
                <h2 className="font-display text-2xl font-bold text-[#f7f0d8] drop-shadow">Herb Garden</h2>
                <p className="text-xs text-[#dfeac6] mt-0.5">
                  Crops grow each time you clear a floor or sleep at the cottage · {hud.gold}g
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onCloseModal}
              aria-label="Close Garden"
              className="absolute top-2.5 right-2.5 p-1.5 rounded-md bg-black/45 hover:bg-black/70 text-[#f7e7c8] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="p-5 sm:p-6 space-y-4">

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {hud.plots.map((plot) => {
              const def = plot.cropId ? CROPS[plot.cropId] : null;
              return (
                <div
                  key={plot.index}
                  className="rounded-lg p-3.5 bg-[#f7ebd2] border border-[#c4a272] flex flex-col justify-between gap-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono text-[#735134]">Plot {plot.index + 1}</span>
                    {def && (
                      <span className="text-xs font-bold text-[#3e6b2c]">
                        {plot.ready ? 'Ready' : `${Math.round(plot.growth * 100)}%`}
                      </span>
                    )}
                  </div>

                  {def ? (
                    <>
                      <div>
                        <div className="font-display font-bold text-[#342114]">{def.name}</div>
                        <div className="text-xs text-[#614229]">{def.rewardLabel}</div>
                      </div>
                      {plot.ready && (
                        <button
                          type="button"
                          onClick={() => onHarvestPlot(plot.index)}
                          className="wood-button rounded-md py-1.5 text-xs font-bold cursor-pointer"
                        >
                          Harvest
                        </button>
                      )}
                    </>
                  ) : (
                    <div className="space-y-1.5">
                      {cropIds.map((cid) => {
                        const c = CROPS[cid];
                        return (
                          <button
                            key={cid}
                            type="button"
                            disabled={hud.gold < c.seedCost}
                            onClick={() => onPlantCrop(plot.index, cid)}
                            className="w-full flex items-center justify-between rounded-md px-2.5 py-1.5 bg-[#ebd6b0] hover:bg-[#e3c795] border border-[#bfa070] text-xs disabled:opacity-45 cursor-pointer"
                          >
                            <span className="font-semibold text-[#342114]">{c.name}</span>
                            <span className="font-mono text-[#7c5328] tabular-nums">
                              {c.seedCost}g
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          </div>
        </div>
      </div>
    );
  }

  // Camp NPC & Bounty Board Modal
  if (hud.activeModal === 'BOUNTY') {
    const roles: NpcRole[] = ['FOREMAN', 'BLACKSMITH', 'HERBALIST'];
    const activeRole = hud.activeNpcRole ?? 'FOREMAN';
    const npc = CAMP_NPCS[activeRole];
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/62">
        <div className="parchment-panel rounded-xl p-5 sm:p-6 w-full max-w-lg space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#7d5228]">
                {npc.title}
              </div>
              <h2 className="font-display text-2xl font-bold text-[#3a2415]">{npc.name}</h2>
            </div>
            <button
              type="button"
              onClick={onCloseModal}
              aria-label="Close Bounty Board"
              className="p-1.5 rounded-md hover:bg-[#dfc598] text-[#593c23] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex gap-1.5">
            {roles.map((role) => (
              <button
                key={role}
                type="button"
                onClick={() => onSelectNpc(role)}
                className={`rounded-md px-3 py-1.5 text-xs font-bold cursor-pointer ${
                  activeRole === role ? 'wood-button' : 'ghost-wood-button'
                }`}
              >
                {CAMP_NPCS[role].name}
              </button>
            ))}
          </div>

          <div className="rounded-lg p-3 bg-[#ebd6b0] border border-[#c4a272] flex items-center justify-between gap-3">
            <p className="text-sm text-[#4a301c] italic">
              “{hud.npcBanterLine || npc.greeting}”
            </p>
            <button
              type="button"
              onClick={onCycleBanter}
              className="ghost-wood-button rounded-md px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Chat
            </button>
          </div>

          <div className="space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-[#6e4c30]">
              Active Camp Bounties
            </div>
            {hud.bounties.map((b) => {
              const ready = !b.claimed && b.progress >= b.target;
              const pct = Math.min(100, (b.progress / Math.max(1, b.target)) * 100);
              return (
                <div
                  key={b.id}
                  className="rounded-lg p-3 bg-[#f7ebd2] border border-[#c4a272] flex items-center justify-between gap-3"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display font-bold text-[#342114] text-sm">{b.title}</span>
                      <span className="font-mono text-xs text-[#6e4e32] tabular-nums">
                        {b.progress}/{b.target}
                      </span>
                    </div>
                    <p className="text-xs text-[#614229] mt-0.5">{b.desc}</p>
                    <div className="h-1.5 w-full overflow-hidden rounded-sm bg-[#dec397] mt-2">
                      <div
                        className="h-full transition-all duration-200"
                        style={{
                          width: `${pct}%`,
                          background: ready ? '#5ba846' : '#c98834',
                        }}
                      />
                    </div>
                    <div className="font-mono text-[11px] font-semibold text-[#8c5a18] mt-1">
                      Reward: {b.rewardLabel}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!ready}
                    onClick={() => onClaimBounty(b.id)}
                    className="wood-button rounded-md px-3.5 py-2 text-xs font-bold whitespace-nowrap cursor-pointer"
                  >
                    {ready ? 'Claim' : 'In Progress'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // Mine Elevator Floor Picker
  if (hud.activeModal === 'ELEVATOR') {
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/62">
        <div className="parchment-panel rounded-xl p-6 w-full max-w-sm space-y-4">
          <div className="flex items-start justify-between">
            <div>
              <h2 className="font-display text-2xl font-bold text-[#3a2415]">Mine Elevator</h2>
              <p className="text-xs text-[#6b4b30] mt-0.5">Select a starting floor.</p>
            </div>
            <button
              type="button"
              onClick={onCloseModal}
              aria-label="Close Elevator"
              className="p-1.5 rounded-md hover:bg-[#dfc598] text-[#593c23] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex flex-col gap-2">
            {hud.unlockedCheckpoints.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => onEnterFloor(f)}
                className="wood-button rounded-lg px-4 py-2.5 flex items-center justify-between text-sm font-bold cursor-pointer"
              >
                <span>Floor {f}</span>
                <span className="text-xs font-normal opacity-90">
                  {getFloorDisplayName(f)}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return null;
}
