import { useState } from 'react';
import { Play, RotateCcw, Trophy, Users } from 'lucide-react';
import {
  TEAMS,
  type CareerStats,
  type GameMode,
  type HudSnapshot,
  type MatchFormat,
} from '../game/types';

interface MenuOverlayProps {
  stats: CareerStats;
  onStartQuick: (mode: GameMode, format: MatchFormat, batFirst: boolean) => void;
  onOpenTeams: () => void;
}

export function MenuOverlay({ stats, onStartQuick, onOpenTeams }: MenuOverlayProps) {
  return (
    <div className="fixed inset-0 z-20 flex flex-col items-center justify-center bg-gradient-to-b from-[#040a16]/65 via-[#040a16]/45 to-[#040a16]/85 p-5 text-center">
      <div className="max-w-md">
        <p className="mb-2 text-xs font-semibold tracking-wider text-emerald-300">
          Floodlit Stadium 3D
        </p>
        <h1 className="font-display text-5xl font-extrabold leading-[0.95] tracking-tight text-white sm:text-7xl">
          Stickman <span className="text-emerald-400">Cricket</span>{' '}
          <span className="text-amber-400">Pro League</span>
        </h1>
        <p className="mx-auto mt-3 max-w-sm text-sm text-slate-200/90">
          Time the willow sweet spot, swipe to place drives and sixes, shatter stumps with pace or spin, and chase down totals.
        </p>

        {/* Quiet unboxed career stats line */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs font-medium text-slate-300 tabular-nums">
          <span>Best {stats.highScore}</span>
          <span aria-hidden="true">·</span>
          <span>Wins {stats.matchesWon}/{stats.matchesPlayed}</span>
          <span aria-hidden="true">·</span>
          <span>Sixes {stats.totalSixes}</span>
          <span aria-hidden="true">·</span>
          <span>Wickets {stats.totalWickets}</span>
        </div>

        <div className="mt-7 flex flex-col items-center gap-2.5">
          <button
            type="button"
            onClick={() => onStartQuick('match', 2, true)}
            className="flex w-full max-w-[320px] cursor-pointer items-center justify-center gap-2 rounded-xl bg-amber-400 px-6 py-3.5 text-base font-extrabold text-slate-950 shadow-xl transition hover:bg-amber-300 active:scale-[0.98]"
          >
            <Play className="h-5 w-5 fill-current" />
            <span>Quick Match (2 Overs)</span>
          </button>

          <button
            type="button"
            onClick={() => onStartQuick('chase', 2, true)}
            className="w-full max-w-[320px] cursor-pointer rounded-xl bg-emerald-400 px-6 py-3 text-sm font-extrabold text-slate-950 shadow-lg transition hover:bg-emerald-300 active:scale-[0.98]"
          >
            Quick Chase Challenge
          </button>

          <div className="flex w-full max-w-[320px] gap-2.5">
            <button
              type="button"
              onClick={() => onStartQuick('super_over', 1, true)}
              className="flex-1 cursor-pointer rounded-xl border border-white/25 bg-[#091529]/90 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-slate-800 active:scale-[0.98]"
            >
              Super Over
            </button>
            <button
              type="button"
              onClick={onOpenTeams}
              className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/25 bg-[#091529]/90 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-slate-800 active:scale-[0.98]"
            >
              <Users className="h-4 w-4" />
              <span>Teams</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface TeamSelectOverlayProps {
  hud: HudSnapshot;
  onSelectTeams: (playerTeamId: string, opponentTeamId: string) => void;
  onStart: (mode: GameMode, format: MatchFormat, batFirst: boolean) => void;
  onBack: () => void;
}

export function TeamSelectOverlay({ hud, onSelectTeams, onStart, onBack }: TeamSelectOverlayProps) {
  const [format, setFormat] = useState<MatchFormat>(2);
  const [batFirst, setBatFirst] = useState(true);
  const [mode, setMode] = useState<GameMode>('match');

  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center overflow-y-auto bg-[#040a16]/85 p-4">
      <div className="w-full max-w-xl rounded-2xl border border-white/15 bg-[#0a162b] p-5 shadow-2xl sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-3xl font-extrabold text-white">Match Setup</h2>
            <p className="text-xs text-slate-400">
              {hud.playerTeam.flag} {hud.playerTeam.name} vs {hud.opponentTeam.flag} {hud.opponentTeam.name}
            </p>
          </div>
          <button
            type="button"
            onClick={onBack}
            className="cursor-pointer rounded-lg border border-white/20 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800"
          >
            Back
          </button>
        </div>

        {/* Your Team */}
        <div className="mt-4">
          <div className="mb-1.5 text-xs font-semibold text-slate-300">Your Team</div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {TEAMS.map((t) => {
              const selected = hud.playerTeam.id === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onSelectTeams(t.id, hud.opponentTeam.id)}
                  className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-left transition ${
                    selected
                      ? 'border-amber-400 bg-amber-400/15 text-white'
                      : 'border-white/10 bg-slate-900/70 text-slate-300 hover:border-white/30'
                  }`}
                >
                  <span className="text-lg">{t.flag}</span>
                  <span className="truncate text-xs font-bold">{t.shortName}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Opponent Team */}
        <div className="mt-4">
          <div className="mb-1.5 text-xs font-semibold text-slate-300">Opponent</div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {TEAMS.map((t) => {
              const selected = hud.opponentTeam.id === t.id;
              const disabled = hud.playerTeam.id === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => onSelectTeams(hud.playerTeam.id, t.id)}
                  className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-left transition ${
                    disabled
                      ? 'cursor-not-allowed border-white/5 bg-slate-900/30 opacity-35'
                      : selected
                        ? 'border-emerald-400 bg-emerald-400/15 text-white'
                        : 'border-white/10 bg-slate-900/70 text-slate-300 hover:border-white/30'
                  }`}
                >
                  <span className="text-lg">{t.flag}</span>
                  <span className="truncate text-xs font-bold">{t.shortName}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Match Format + Toss Choice */}
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div>
            <div className="mb-1 text-xs font-semibold text-slate-300">Mode</div>
            <div className="flex rounded-lg bg-slate-900 p-1">
              {([
                { id: 'match', label: 'Full' },
                { id: 'chase', label: 'Chase' },
              ] as const).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMode(m.id)}
                  className={`flex-1 cursor-pointer rounded-md py-1.5 text-xs font-bold ${
                    mode === m.id ? 'bg-amber-400 text-slate-950' : 'text-slate-300'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-1 text-xs font-semibold text-slate-300">Overs</div>
            <div className="flex rounded-lg bg-slate-900 p-1">
              {([1, 2, 5] as MatchFormat[]).map((ov) => (
                <button
                  key={ov}
                  type="button"
                  onClick={() => setFormat(ov)}
                  className={`tabular-nums flex-1 cursor-pointer rounded-md py-1.5 text-xs font-bold ${
                    format === ov ? 'bg-amber-400 text-slate-950' : 'text-slate-300'
                  }`}
                >
                  {ov}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-1 text-xs font-semibold text-slate-300">Toss</div>
            <div className="flex rounded-lg bg-slate-900 p-1">
              <button
                type="button"
                onClick={() => setBatFirst(true)}
                className={`flex-1 cursor-pointer rounded-md py-1.5 text-xs font-bold ${
                  batFirst ? 'bg-emerald-400 text-slate-950' : 'text-slate-300'
                }`}
              >
                Bat
              </button>
              <button
                type="button"
                disabled={mode === 'chase'}
                onClick={() => setBatFirst(false)}
                className={`flex-1 cursor-pointer rounded-md py-1.5 text-xs font-bold disabled:opacity-40 ${
                  !batFirst && mode !== 'chase' ? 'bg-rose-500 text-white' : 'text-slate-300'
                }`}
              >
                Bowl
              </button>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onStart(mode, format, mode === 'chase' ? true : batFirst)}
          className="mt-5 w-full cursor-pointer rounded-xl bg-amber-400 py-3.5 text-base font-extrabold text-slate-950 shadow-lg transition hover:bg-amber-300 active:scale-[0.98]"
        >
          Start Match
        </button>
      </div>
    </div>
  );
}

interface InningsBreakOverlayProps {
  hud: HudSnapshot;
  onContinue: () => void;
}

export function InningsBreakOverlay({ hud, onContinue }: InningsBreakOverlayProps) {
  const first = hud.firstInningsScore;
  if (!first) return null;

  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center bg-[#040a16]/80 p-4">
      <div className="w-full max-w-sm rounded-2xl border border-amber-400/40 bg-[#0a162b] p-6 text-center shadow-2xl">
        <p className="text-xs font-semibold text-amber-300">Innings Break</p>
        <h2 className="font-display mt-1 text-4xl font-extrabold text-white">
          {first.team.flag} {first.team.shortName}
        </h2>
        <div className="font-display tabular-nums mt-2 text-5xl font-extrabold text-amber-400">
          {first.runs}/{first.wickets}
        </div>
        <p className="tabular-nums mt-1 text-sm text-slate-300">Overs {first.overs}</p>
        <p className="mt-4 text-sm font-semibold text-emerald-300">
          Target for {hud.role === 'batting' ? hud.opponentTeam.name : hud.playerTeam.name}:{' '}
          <span className="tabular-nums font-extrabold text-white">{first.runs + 1}</span>
        </p>
        <button
          type="button"
          onClick={onContinue}
          className="mt-5 w-full cursor-pointer rounded-xl bg-emerald-400 py-3 text-sm font-extrabold text-slate-950 transition hover:bg-emerald-300"
        >
          Start 2nd Innings
        </button>
      </div>
    </div>
  );
}

interface MatchOverOverlayProps {
  hud: HudSnapshot;
  onRematch: () => void;
  onMenu: () => void;
}

export function MatchOverOverlay({ hud, onRematch, onMenu }: MatchOverOverlayProps) {
  const s = hud.summary;
  if (!s) return null;

  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center bg-[#040a16]/85 p-4">
      <div className="w-full max-w-md rounded-2xl border border-amber-400/45 bg-[#0a162b] p-6 text-center shadow-2xl">
        <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-amber-400/20 text-amber-300">
          <Trophy className="h-6 w-6" />
        </div>
        <h2 className="font-display text-4xl font-extrabold text-white">
          {s.won ? 'Victory!' : s.tied ? 'Match Tied' : 'Match Complete'}
        </h2>
        <p className="mt-1 text-sm font-semibold text-emerald-300">{s.resultText}</p>

        <div className="mt-5 grid grid-cols-2 gap-3 rounded-xl bg-slate-900/80 p-3.5 text-center">
          <div>
            <div className="text-xs font-semibold text-slate-400">
              {s.playerTeam.flag} {s.playerTeam.shortName}
            </div>
            <div className="font-display tabular-nums text-3xl font-extrabold text-white">
              {s.playerRuns}/{s.playerWickets}
            </div>
            <div className="tabular-nums text-xs text-slate-400">{s.playerOvers} ov</div>
          </div>
          <div>
            <div className="text-xs font-semibold text-slate-400">
              {s.opponentTeam.flag} {s.opponentTeam.shortName}
            </div>
            <div className="font-display tabular-nums text-3xl font-extrabold text-white">
              {s.opponentRuns}/{s.opponentWickets}
            </div>
            <div className="tabular-nums text-xs text-slate-400">{s.opponentOvers} ov</div>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs font-medium text-slate-300 tabular-nums">
          <span>4s {s.fours}</span>
          <span aria-hidden="true">·</span>
          <span>6s {s.sixes}</span>
          <span aria-hidden="true">·</span>
          <span>Top Shot {s.bestShotSpeed} km/h</span>
          <span aria-hidden="true">·</span>
          <span>MVP {s.playerOfMatch}</span>
        </div>

        <div className="mt-5 flex gap-2.5">
          <button
            type="button"
            onClick={onRematch}
            className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-amber-400 py-3 text-sm font-extrabold text-slate-950 transition hover:bg-amber-300"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Rematch</span>
          </button>
          <button
            type="button"
            onClick={onMenu}
            className="flex-1 cursor-pointer rounded-xl border border-white/25 bg-slate-800 py-3 text-sm font-bold text-white transition hover:bg-slate-700"
          >
            Menu
          </button>
        </div>
      </div>
    </div>
  );
}
