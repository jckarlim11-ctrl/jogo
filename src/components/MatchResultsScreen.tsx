import { Home, RotateCcw, SlidersHorizontal, Trophy } from 'lucide-react';
import type { MatchResultSummary } from '../types/game';

interface MatchResultsScreenProps {
  summary: MatchResultSummary;
  onPlayAgain: () => void;
  onOpenModeSelect: () => void;
  onExitToMenu: () => void;
}

export function MatchResultsScreen({
  summary,
  onPlayAgain,
  onOpenModeSelect,
  onExitToMenu,
}: MatchResultsScreenProps) {
  const isVictory = summary.outcome === 'victory' || summary.outcome === 'completed';
  const isTeamMode =
    summary.modeId === 'team_elimination' || summary.modeId === 'search_destroy';

  const formatTime = (sec: number) =>
    `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#06090f]/94 p-4 overflow-y-auto">
      <div
        className={`w-full max-w-2xl rounded-2xl border bg-[#0f1622] p-5 sm:p-6 shadow-2xl ${
          isVictory
            ? 'border-amber-400/50'
            : summary.outcome === 'draw'
              ? 'border-sky-400/40'
              : 'border-red-500/45'
        }`}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
          <div>
            <span
              className={`font-display text-xs font-bold tracking-[0.2em] ${
                isVictory
                  ? 'text-amber-400'
                  : summary.outcome === 'draw'
                    ? 'text-sky-400'
                    : 'text-red-400'
              }`}
            >
              {summary.modeName} · {summary.mapName}
            </span>
            <h2 className="mt-0.5 font-display text-2xl font-bold tracking-wide text-white sm:text-3xl">
              {summary.title}
            </h2>
            <p className="mt-1 text-xs text-slate-300">{summary.reason}</p>
          </div>

          <div
            className={`flex h-12 w-12 items-center justify-center rounded-xl border ${
              isVictory
                ? 'border-amber-400/40 bg-amber-500/15 text-amber-400'
                : 'border-red-500/40 bg-red-500/15 text-red-400'
            }`}
          >
            <Trophy className="h-6 w-6" />
          </div>
        </div>

        {/* Team Score Banner when applicable */}
        {isTeamMode && (
          <div className="mt-4 flex items-center justify-center gap-6 rounded-xl border border-white/10 bg-slate-900/80 py-3">
            <div className="text-center">
              <p className="font-display text-[10px] font-bold tracking-widest text-sky-400">
                EQUIPE AZUL (SUA)
              </p>
              <p className="font-mono-hud text-3xl font-bold text-white">{summary.blueScore}</p>
            </div>
            <span className="font-display text-lg font-bold text-slate-500">VS</span>
            <div className="text-center">
              <p className="font-display text-[10px] font-bold tracking-widest text-red-400">
                EQUIPE VERMELHA
              </p>
              <p className="font-mono-hud text-3xl font-bold text-white">{summary.redScore}</p>
            </div>
          </div>
        )}

        {/* Personal Match Stats */}
        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          <div className="rounded-lg border border-white/8 bg-slate-900/70 p-2.5 text-center">
            <p className="text-[10px] text-slate-400">ELIMINAÇÕES</p>
            <p className="font-mono-hud text-xl font-bold text-amber-400">{summary.playerKills}</p>
          </div>
          <div className="rounded-lg border border-white/8 bg-slate-900/70 p-2.5 text-center">
            <p className="text-[10px] text-slate-400">MORTES</p>
            <p className="font-mono-hud text-xl font-bold text-white">{summary.playerDeaths}</p>
          </div>
          <div className="rounded-lg border border-white/8 bg-slate-900/70 p-2.5 text-center">
            <p className="text-[10px] text-slate-400">PRECISÃO</p>
            <p className="font-mono-hud text-xl font-bold text-emerald-400">{summary.accuracy}%</p>
          </div>
          <div className="rounded-lg border border-white/8 bg-slate-900/70 p-2.5 text-center">
            <p className="text-[10px] text-slate-400">PONTUAÇÃO</p>
            <p className="font-mono-hud text-xl font-bold text-white">{summary.playerScore}</p>
          </div>
          <div className="col-span-2 rounded-lg border border-white/8 bg-slate-900/70 p-2.5 text-center sm:col-span-1">
            <p className="text-[10px] text-slate-400">DURAÇÃO</p>
            <p className="font-mono-hud text-xl font-bold text-slate-200">
              {formatTime(summary.durationSec)}
            </p>
          </div>
        </div>

        {/* Scoreboard Table */}
        {summary.scoreboard.length > 0 && (
          <div className="mt-4 max-h-48 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950/70">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-slate-900/95 font-display text-[10px] tracking-wider text-slate-400">
                <tr>
                  <th className="px-3 py-2">#</th>
                  <th className="px-3 py-2">COMBATENTE</th>
                  <th className="px-3 py-2">EQUIPE</th>
                  <th className="px-3 py-2 text-right">ABATES</th>
                  <th className="px-3 py-2 text-right">MORTES</th>
                  <th className="px-3 py-2 text-right">PONTOS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {summary.scoreboard.map((entry, idx) => (
                  <tr
                    key={entry.id}
                    className={
                      entry.isPlayer
                        ? 'bg-amber-500/12 font-semibold text-amber-200'
                        : 'text-slate-300'
                    }
                  >
                    <td className="px-3 py-1.5 font-mono-hud text-slate-500">{idx + 1}</td>
                    <td className="px-3 py-1.5 font-display">{entry.name}</td>
                    <td className="px-3 py-1.5">
                      <span
                        className={`rounded px-1.5 py-0.5 font-display text-[10px] font-bold ${
                          entry.team === 'blue'
                            ? 'bg-sky-500/20 text-sky-300'
                            : entry.team === 'red'
                              ? 'bg-red-500/20 text-red-300'
                              : 'bg-amber-500/20 text-amber-300'
                        }`}
                      >
                        {entry.team === 'blue' ? 'AZUL' : entry.team === 'red' ? 'VERM' : 'SOLO'}
                      </span>
                    </td>
                    <td className="px-3 py-1.5 text-right font-mono-hud">{entry.kills}</td>
                    <td className="px-3 py-1.5 text-right font-mono-hud">{entry.deaths}</td>
                    <td className="px-3 py-1.5 text-right font-mono-hud">{entry.score}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Actions */}
        <div className="mt-5 flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={onPlayAgain}
            className="flex-1 inline-flex min-h-[46px] items-center justify-center gap-2 rounded-lg bg-amber-500 px-5 py-2.5 font-display text-sm font-bold tracking-wider text-slate-950 hover:bg-amber-400 active:scale-95"
          >
            <RotateCcw className="h-4 w-4" />
            JOGAR NOVAMENTE
          </button>
          <button
            type="button"
            onClick={onOpenModeSelect}
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-4 py-2.5 font-display text-xs font-bold tracking-wider text-slate-100 hover:bg-slate-700"
          >
            <SlidersHorizontal className="h-4 w-4 text-amber-400" />
            TROCAR MODO
          </button>
          <button
            type="button"
            onClick={onExitToMenu}
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-4 py-2.5 font-display text-xs font-bold tracking-wider text-slate-200 hover:bg-slate-700"
          >
            <Home className="h-4 w-4" />
            RETORNAR AO MENU
          </button>
        </div>
      </div>
    </div>
  );
}
