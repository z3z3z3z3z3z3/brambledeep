import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { Modals } from './components/Modals';
import { BrambledeepEngine } from './game/engine';
import { CropId, HudSnapshot, ToolSlot } from './game/types';

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const threeMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<BrambledeepEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new BrambledeepEngine(canvas, (snapshot) => {
      setHud(snapshot);
    });
    engine.setThreeMount(threeMountRef.current);
    engineRef.current = engine;
    engine.start();
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const handleBindMinimap = useCallback((el: HTMLCanvasElement | null) => {
    engineRef.current?.setMinimapCanvas(el);
  }, []);

  const handleSelectSlot = useCallback((slot: ToolSlot) => {
    engineRef.current?.selectSlot(slot);
  }, []);

  const handleEnterMines = useCallback(() => {
    if (!engineRef.current || !hud) return;
    if (hud.unlockedCheckpoints.length > 1) {
      engineRef.current.openModal('ELEVATOR');
    } else {
      engineRef.current.enterDungeon(1);
    }
  }, [hud]);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#1b1410]">
      <div ref={threeMountRef} className="absolute inset-0" />
      <canvas ref={canvasRef} className="relative block w-full h-full cursor-crosshair" />

      {hud && (
        <>
          <GameHud
            hud={hud}
            onSelectSlot={handleSelectSlot}
            onSpin={() => engineRef.current?.triggerSpinAttack()}
            onToggleMute={() => engineRef.current?.toggleMute()}
            onTogglePause={() => engineRef.current?.togglePause()}
            onOpenModal={(m) => engineRef.current?.openModal(m)}
            onEnterMines={handleEnterMines}
            onBindMinimap={handleBindMinimap}
          />
          <Modals
            hud={hud}
            onStartNew={() => engineRef.current?.startNewGame()}
            onContinue={() => engineRef.current?.continueGame()}
            onResume={() => engineRef.current?.resumeGame()}
            onCloseModal={() => engineRef.current?.closeModal()}
            onBuyUpgrade={(cat) => engineRef.current?.buyUpgrade(cat)}
            onBuySupply={(kind) => engineRef.current?.buySupply(kind)}
            onCraftRelic={(id) => engineRef.current?.craftRelic(id)}
            onToggleRelic={(id) => engineRef.current?.toggleEquipRelic(id)}
            onClaimBounty={(id) => engineRef.current?.claimBounty(id)}
            onSelectNpc={(role) => engineRef.current?.openNpcBountyBoard(role)}
            onCycleBanter={() => engineRef.current?.cycleNpcBanter()}
            onPlantCrop={(idx: number, cid: CropId) => engineRef.current?.plantCrop(idx, cid)}
            onHarvestPlot={(idx: number) => engineRef.current?.harvestPlot(idx)}
            onEnterFloor={(f) => engineRef.current?.enterDungeon(f)}
            onContinueEndless={() => engineRef.current?.continueEndlessFromVictory()}
            onPickPerk={(id) => engineRef.current?.pickPerk(id)}
            onPickBoon={(id) => engineRef.current?.pickBoon(id)}
            onAcceptPact={(id) => engineRef.current?.acceptCursedPact(id)}
            onBuyPeddler={(id) => engineRef.current?.buyPeddlerOffer(id)}
            onRetryFloor={() => engineRef.current?.triggerRetryFloor()}
            onReturnToCamp={() => engineRef.current?.returnToCampFromSummary()}
            onSleep={() => engineRef.current?.sleepAtCottage()}
          />
        </>
      )}
    </div>
  );
}
