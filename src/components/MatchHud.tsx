import { useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Home,
  Moon,
  Shield,
  Sun,
  Sunset,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import type { CameraAngle, DeliveryType, HudSnapshot, ShotIntent, TimeOfDay } from '../game/types';

interface MatchHudProps {
  hud: HudSnapshot;
  onSwing: (intent?: ShotIntent) => void;
  onSetIntent: (intent: ShotIntent) => void;
  onSetAim: (aim: number) => void;
  onRun: () => void;
  onCancelRun: () => void;
  onStartBowl: () => void;
  onReleaseBowl: () => void;
  onSetDelivery: (type: DeliveryType) => void;
  onNudgeTarget: (dx: number, dz: number) => void;
  onToggleMute: () => void;
  onCycleCamera: (angle: CameraAngle) => void;
  onCycleSky: (mode: TimeOfDay) => void;
  onHome: () => void;
}

const DELIVERY_OPTIONS: Array<{ id: DeliveryType; label: string }> = [
  { id: 'fast', label: 'Fast' },
  { id: 'swing', label: 'Swing' },
  { id: 'spin', label: 'Spin' },
  { id: 'yorker', label: 'Yorker' },
  { id: 'bouncer', label: 'Bouncer' },
];

const CAMERA_ORDER: CameraAngle[] = ['broadcast', 'pro', 'aerial'];
const SKY_ORDER: TimeOfDay[] = ['night', 'sunset', 'day'];

export function MatchHud({
  hud,
  onSwing,
  onSetIntent,
  onSetAim,
  onRun,
  onCancelRun,
  onStartBowl,
  onReleaseBowl,
  onSetDelivery,
  onNudgeTarget,
  onToggleMute,
  onCycleCamera,
  onCycleSky,
  onHome,
}: MatchHudProps) {
  const [dockCollapsed, setDockCollapsed] = useState(false);

  const inSweetSpot = hud.timingValue >= hud.timingZoneStart && hud.timingValue <= hud.timingZoneEnd;
  const nextCamera = CAMERA_ORDER[(CAMERA_ORDER.indexOf(hud.cameraAngle) + 1) % CAMERA_ORDER.length];
  const nextSky = SKY_ORDER[(SKY_ORDER.indexOf(hud.timeOfDay) + 1) % SKY_ORDER.length];

  const bannerToneClass =
    hud.banner?.tone === 'gold'
      ? 'text-amber-300'
      : hud.banner?.tone === 'green'
        ? 'text-emerald-300'
        : hud.banner?.tone === 'red'
          ? 'text-rose-400'
          : hud.banner?.tone === 'blue'
            ? 'text-sky-300'
            : 'text-slate-100';

  const eventColor = (ev: string) => {
    if (ev === '6') return 'bg-amber-400 text-slate-950';
    if (ev === '4') return 'bg-emerald-400 text-slate-950';
    if (ev === 'W') return 'bg-rose-500 text-white';
    if (ev === '0') return 'bg-slate-700 text-slate-200';
    return 'bg-sky-500 text-slate-950';
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-2.5 sm:p-4">
      {/* Top Broadcast Scoreboard Bar */}
      <div className="flex items-start justify-between gap-2">
        <div
          className="pointer-events-auto flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-xl border border-amber-400/40 bg-[#071020]/90 px-3.5 py-2 shadow-xl"
          role="status"
          aria-live="polite"
        >
          <div className="flex items-center gap-2.5">
            <span
              className="inline-block h-7 w-1.5 rounded-full"
              style={{ backgroundColor: hud.battingTeam.cssPrimary }}
            />
            <div>
              <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-300">
                <span>
                  {hud.battingTeam.flag} {hud.battingTeam.shortName} vs {hud.bowlingTeam.shortName}
                </span>
                <span aria-hidden="true">·</span>
                <span>{hud.role === 'batting' ? 'Batting' : 'Bowling'}</span>
              </div>
              <div className="font-display flex items-baseline gap-2.5 leading-none">
                <span className="tabular-nums text-3xl font-extrabold text-white">
                  <span className="text-amber-400">{hud.runs}</span>/{hud.wickets}
                </span>
                <span className="tabular-nums text-sm font-semibold text-slate-200">
                  {hud.oversText} ov
                </span>
                <span className="text-xs font-medium text-emerald-300 whitespace-nowrap">
                  {hud.requiredText}
                </span>
              </div>
            </div>
          </div>

          <div className="hidden h-7 w-px bg-white/15 md:block" />

          <div className="hidden flex-col text-[11px] leading-tight text-slate-300 md:flex">
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-white">{hud.strikerName}*</span>
              <span className="tabular-nums text-amber-300">
                {hud.strikerRuns}({hud.strikerBalls})
              </span>
              <span aria-hidden="true">·</span>
              <span>RR {hud.runRate}</span>
            </div>
            <div className="flex items-center gap-1.5 text-slate-400">
              <span>{hud.bowlerName}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{hud.ballSpeedKmh} km/h</span>
            </div>
          </div>

          <div className="hidden items-center gap-1 lg:flex">
            {hud.thisOver.map((ev, i) => (
              <span
                key={`${ev}-${i}`}
                className={`tabular-nums flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-extrabold ${eventColor(ev)}`}
              >
                {ev}
              </span>
            ))}
            {Array.from({ length: Math.max(0, 6 - hud.thisOver.length) }).map((_, i) => (
              <span
                key={`empty-${i}`}
                className="flex h-6 w-6 items-center justify-center rounded-full border border-white/15 text-[10px] text-slate-500"
              >
                ·
              </span>
            ))}
          </div>
        </div>

        {/* Utility Icon Actions (top-right) */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onCycleCamera(nextCamera)}
            title={`Camera: ${hud.cameraAngle}`}
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-[#071020]/90 text-slate-200 transition hover:border-amber-400/60 hover:text-amber-300"
          >
            <Camera className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onCycleSky(nextSky)}
            title={`Lighting: ${hud.timeOfDay}`}
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-[#071020]/90 text-slate-200 transition hover:border-amber-400/60 hover:text-amber-300"
          >
            {hud.timeOfDay === 'night' ? (
              <Moon className="h-4 w-4" />
            ) : hud.timeOfDay === 'sunset' ? (
              <Sunset className="h-4 w-4" />
            ) : (
              <Sun className="h-4 w-4" />
            )}
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            title={hud.muted ? 'Unmute audio' : 'Mute audio'}
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-[#071020]/90 text-slate-200 transition hover:border-amber-400/60 hover:text-amber-300"
          >
            {hud.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={onHome}
            title="Main menu"
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-[#071020]/90 text-slate-200 transition hover:border-rose-400/60 hover:text-rose-300"
          >
            <Home className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Centered Outcome Banner */}
      {hud.banner && (
        <div
          key={hud.banner.id}
          className="animate-banner-pop pointer-events-none fixed left-1/2 top-[22%] z-20 -translate-x-1/2 text-center"
        >
          <div
            className={`font-display text-5xl font-extrabold tracking-tight drop-shadow-[0_6px_18px_rgba(0,0,0,0.85)] sm:text-7xl ${bannerToneClass}`}
          >
            {hud.banner.label}
          </div>
          {hud.banner.sublabel && (
            <div className="mt-0.5 text-sm font-bold tracking-wide text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
              {hud.banner.sublabel}
            </div>
          )}
        </div>
      )}

      {/* Bottom Collapsible Control Dock */}
      <div className="mx-auto flex w-full max-w-[780px] flex-col items-center">
        {/* Live Commentary Line */}
        {!dockCollapsed && (
          <div className="mb-1.5 max-w-full truncate rounded-lg border border-white/10 bg-[#071020]/85 px-3.5 py-1 text-xs font-semibold text-slate-100">
            {hud.commentary}
          </div>
        )}

        {/* Run Prompt Row when ball is live in outfield */}
        {hud.canRun && (
          <div className="pointer-events-auto mb-2 flex items-center gap-2">
            <button
              type="button"
              onClick={onRun}
              className="cursor-pointer rounded-xl bg-emerald-400 px-5 py-2.5 text-sm font-extrabold text-slate-950 shadow-lg transition hover:bg-emerald-300 active:scale-95"
            >
              {hud.isRunning ? 'Run Again (+1)' : 'Take Run (+1)'}
            </button>
            <button
              type="button"
              onClick={onCancelRun}
              className="cursor-pointer rounded-xl border border-white/25 bg-[#0a162b]/95 px-4 py-2.5 text-sm font-bold text-slate-100 transition hover:bg-slate-800 active:scale-95"
            >
              Stay Safe
            </button>
          </div>
        )}

        {/* Collapse / Expand Toggle */}
        <button
          type="button"
          onClick={() => setDockCollapsed((v) => !v)}
          className="pointer-events-auto mb-0.5 flex cursor-pointer items-center gap-1 rounded-t-lg border border-b-0 border-white/15 bg-[#071020]/90 px-3 py-0.5 text-[11px] font-semibold text-slate-300 transition hover:text-white"
        >
          {dockCollapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          <span>{dockCollapsed ? 'Show Controls' : 'Hide Controls'}</span>
        </button>

        {!dockCollapsed && (
          <div className="pointer-events-auto w-full rounded-2xl border border-white/15 bg-[#071020]/92 px-3 py-2.5 shadow-2xl sm:px-4 sm:py-3">
            {/* Timing Meter Bar */}
            <div className="mb-2.5 flex items-center gap-2.5">
              <span className="whitespace-nowrap text-[11px] font-bold text-slate-300">
                {hud.role === 'batting' ? 'Timing' : 'Release'}
              </span>
              <div className="relative h-3 flex-1 overflow-hidden rounded-full bg-slate-800">
                <div
                  className="absolute top-0 bottom-0 border-x-2 border-emerald-300 bg-emerald-400/35"
                  style={{
                    left: `${hud.timingZoneStart * 100}%`,
                    width: `${(hud.timingZoneEnd - hud.timingZoneStart) * 100}%`,
                  }}
                />
                <div
                  className="absolute top-0 bottom-0 w-1.5 -translate-x-1/2 rounded-full bg-white shadow"
                  style={{
                    left: `${hud.timingValue * 100}%`,
                    backgroundColor: inSweetSpot ? '#00ff88' : hud.timingActive ? '#ffd700' : '#94a3b8',
                  }}
                />
              </div>
              <span className="tabular-nums w-24 truncate text-right text-[11px] font-semibold text-amber-300">
                {hud.role === 'batting' ? hud.shotDirLabel : hud.selectedDeliveryLabel}
              </span>
            </div>

            {hud.role === 'batting' ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                {/* Shot Direction Selector */}
                <div className="flex items-center gap-1 rounded-lg bg-slate-900/90 p-1">
                  {[
                    { label: 'Off', aim: -0.68 },
                    { label: 'Straight', aim: 0 },
                    { label: 'Leg', aim: 0.68 },
                  ].map((d) => {
                    const isSelected =
                      d.aim === -0.68
                        ? hud.shotAimAngle < -0.25
                        : d.aim === 0.68
                          ? hud.shotAimAngle > 0.25
                          : Math.abs(hud.shotAimAngle) <= 0.25;
                    return (
                      <button
                        key={d.label}
                        type="button"
                        onClick={() => onSetAim(d.aim)}
                        className={`cursor-pointer whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-bold transition active:scale-95 ${
                          isSelected
                            ? 'bg-amber-400 text-slate-950'
                            : 'text-slate-300 hover:bg-slate-700 hover:text-white'
                        }`}
                      >
                        {d.label}
                      </button>
                    );
                  })}
                </div>

                {/* Primary Batting Action Buttons */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onSetIntent('defend');
                      onSwing('defend');
                    }}
                    className={`flex h-11 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 text-xs font-extrabold transition active:scale-95 ${
                      hud.shotIntent === 'defend'
                        ? 'bg-sky-400 text-slate-950'
                        : 'border border-sky-400/40 bg-sky-500/20 text-sky-200 hover:bg-sky-500/30'
                    }`}
                  >
                    <Shield className="h-3.5 w-3.5" />
                    <span>Defend</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSetIntent('attack');
                      onSwing('attack');
                    }}
                    className="h-12 cursor-pointer whitespace-nowrap rounded-xl bg-amber-400 px-6 text-sm font-extrabold text-slate-950 shadow-lg transition hover:bg-amber-300 active:scale-95"
                  >
                    {hud.phase === 'pre_ball' ? 'Face Ball' : 'Hit Shot'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSetIntent('loft');
                      onSwing('loft');
                    }}
                    className={`flex h-11 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 text-xs font-extrabold transition active:scale-95 ${
                      hud.shotIntent === 'loft'
                        ? 'bg-emerald-400 text-slate-950'
                        : 'border border-emerald-400/40 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                    }`}
                  >
                    <Zap className="h-3.5 w-3.5" />
                    <span>Loft 6</span>
                  </button>
                </div>

                <span className="hidden text-[11px] font-medium text-slate-400 sm:inline">
                  Swipe field or Space
                </span>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2">
                {/* Delivery Type Segmented Buttons */}
                <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-900/90 p-1">
                  {DELIVERY_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSetDelivery(opt.id)}
                      className={`cursor-pointer whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-bold transition ${
                        hud.deliveryType === opt.id
                          ? 'bg-amber-400 text-slate-950'
                          : 'text-slate-300 hover:bg-slate-700 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {/* Aim nudge + Bowl/Release trigger */}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onNudgeTarget(0.18, 0)}
                    className="h-10 w-10 cursor-pointer rounded-lg border border-white/15 bg-slate-800 text-xs font-bold text-slate-200 hover:bg-slate-700"
                    title="Aim left"
                  >
                    L
                  </button>
                  <button
                    type="button"
                    onClick={() => onNudgeTarget(-0.18, 0)}
                    className="h-10 w-10 cursor-pointer rounded-lg border border-white/15 bg-slate-800 text-xs font-bold text-slate-200 hover:bg-slate-700"
                    title="Aim right"
                  >
                    R
                  </button>
                  <button
                    type="button"
                    onClick={hud.phase === 'bowler_runup' ? onReleaseBowl : onStartBowl}
                    className={`h-12 cursor-pointer whitespace-nowrap rounded-xl px-6 text-sm font-extrabold shadow-lg transition active:scale-95 ${
                      hud.phase === 'bowler_runup'
                        ? 'bg-emerald-400 text-slate-950 hover:bg-emerald-300'
                        : 'bg-rose-500 text-white hover:bg-rose-400'
                    }`}
                  >
                    {hud.phase === 'bowler_runup' ? 'Release' : 'Bowl'}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
