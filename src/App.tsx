/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import { MatchHud } from './components/MatchHud';
import {
  InningsBreakOverlay,
  MatchOverOverlay,
  MenuOverlay,
  TeamSelectOverlay,
} from './components/Overlays';
import { CricketGameEngine, loadCareerStats } from './game/engine';
import type { CareerStats, GameMode, HudSnapshot, MatchFormat } from './game/types';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<CricketGameEngine | null>(null);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [stats, setStats] = useState<CareerStats>(() => loadCareerStats());
  const lastMatchConfigRef = useRef<{ mode: GameMode; format: MatchFormat; batFirst: boolean }>({
    mode: 'match',
    format: 2,
    batFirst: true,
  });

  useEffect(() => {
    if (!mountRef.current) return;
    const engine = new CricketGameEngine(mountRef.current, (snapshot) => {
      setHud(snapshot);
      if (snapshot.screen === 'match_over' || snapshot.screen === 'menu') {
        setStats(loadCareerStats());
      }
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleStart = (mode: GameMode, format: MatchFormat, batFirst: boolean) => {
    lastMatchConfigRef.current = { mode, format, batFirst };
    engineRef.current?.startMatch(mode, format, batFirst);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    engineRef.current?.unlockAudio();
    swipeStartRef.current = { x: e.clientX, y: e.clientY };
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    engineRef.current?.handleCanvasSwipe(dx, dy);
  };

  return (
    <div className="relative h-dvh w-screen overflow-hidden bg-[#060b16]">
      {/* Dedicated WebGL canvas container (zero sibling re-renders tear it down) */}
      <div
        ref={mountRef}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        className="absolute inset-0 h-full w-full cursor-pointer"
      />

      {hud?.screen === 'menu' && (
        <MenuOverlay
          stats={stats}
          onStartQuick={handleStart}
          onOpenTeams={() => engineRef.current?.setScreen('teams')}
        />
      )}

      {hud?.screen === 'teams' && (
        <TeamSelectOverlay
          hud={hud}
          onSelectTeams={(p, o) => engineRef.current?.setTeams(p, o)}
          onStart={handleStart}
          onBack={() => engineRef.current?.setScreen('menu')}
        />
      )}

      {hud?.screen === 'playing' && (
        <MatchHud
          hud={hud}
          onSwing={(intent) => engineRef.current?.swingBat(intent)}
          onSetIntent={(intent) => engineRef.current?.setShotIntent(intent)}
          onSetAim={(aim) => engineRef.current?.setShotAim(aim)}
          onRun={() => engineRef.current?.triggerRun()}
          onCancelRun={() => engineRef.current?.cancelRun()}
          onStartBowl={() => engineRef.current?.startPlayerBowl()}
          onReleaseBowl={() => engineRef.current?.releasePlayerBowl()}
          onSetDelivery={(t) => engineRef.current?.setDeliveryType(t)}
          onNudgeTarget={(dx, dz) => engineRef.current?.nudgeBowlingTarget(dx, dz)}
          onToggleMute={() => engineRef.current?.setMuted(!hud.muted)}
          onCycleCamera={(angle) => engineRef.current?.setCameraAngle(angle)}
          onCycleSky={(mode) => engineRef.current?.setTimeOfDay(mode)}
          onHome={() => engineRef.current?.returnToMenu()}
        />
      )}

      {hud?.screen === 'innings_break' && (
        <InningsBreakOverlay
          hud={hud}
          onContinue={() => engineRef.current?.startSecondInnings()}
        />
      )}

      {hud?.screen === 'match_over' && (
        <MatchOverOverlay
          hud={hud}
          onRematch={() => {
            const cfg = lastMatchConfigRef.current;
            engineRef.current?.startMatch(cfg.mode, cfg.format, cfg.batFirst);
          }}
          onMenu={() => engineRef.current?.returnToMenu()}
        />
      )}
    </div>
  );
}
