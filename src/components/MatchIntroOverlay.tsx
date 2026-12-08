import { Map, Play, Settings2, Shield, UserCheck } from 'lucide-react';
import { getMapMetadata } from '../game/maps/mapCatalog';
import { getModeMetadata } from '../game/modes/modeCatalog';
import { getOperatorMetadata } from '../game/operators/operatorCatalog';
import type {
  DifficultyLevel,
  MapId,
  MatchConfig,
  OperatorId,
} from '../types/game';

interface MatchIntroOverlayProps {
  matchConfig: MatchConfig;
  difficulty: DifficultyLevel;
  selectedMapId: MapId;
  selectedOperatorId: OperatorId;
  onStartNow: () => void;
  onOpenModeSelect: () => void;
  onBackToMenu: () => void;
}

export function MatchIntroOverlay({
  matchConfig,
  difficulty,
  selectedMapId,
  selectedOperatorId,
  onStartNow,
  onOpenModeSelect,
  onBackToMenu,
}: MatchIntroOverlayProps) {
  const modeMeta = getModeMetadata(matchConfig.modeId);
  const mapMeta = getMapMetadata(selectedMapId);
  const opMeta = getOperatorMetadata(selectedOperatorId);

  const teamInfo =
    matchConfig.modeId === 'team_elimination'
      ? `Equipe AZUL (${matchConfig.combatantCount / 2}v${matchConfig.combatantCount / 2})`
      : matchConfig.modeId === 'search_destroy'
        ? matchConfig.searchPlayerRole === 'attack'
          ? 'Equipe AZUL · ATAQUE (Plantar C4)'
          : 'Equipe AZUL · DEFESA (Desarmar C4)'
        : matchConfig.modeId === 'deathmatch'
          ? `Individual · ${matchConfig.combatantCount} Combatentes`
          : `Treino Livre · ${matchConfig.combatantCount} Bots`;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#070b12]/88 p-4">
      <div className="w-full max-w-lg rounded-2xl border border-amber-500/35 bg-[#0e1522] p-6 shadow-2xl">
        <span
          style={{ color: modeMeta.accentColor }}
          className="font-display text-xs font-bold tracking-[0.2em]"
        >
          BRIEFING DA OPERAÇÃO
        </span>
        <h2 className="mt-1 font-display text-3xl font-bold tracking-wide text-white">
          {modeMeta.name}
        </h2>
        <p className="mt-2 text-xs leading-relaxed text-slate-300 sm:text-sm">
          {modeMeta.objectiveSummary}
        </p>

        <div className="mt-5 grid grid-cols-2 gap-2.5 border-y border-slate-800 py-4 text-xs">
          <div className="rounded-lg border border-white/8 bg-slate-900/70 p-2.5">
            <span className="flex items-center gap-1.5 text-[10px] font-bold tracking-wider text-slate-400">
              <Map className="h-3.5 w-3.5 text-amber-400" />
              MAPA TÁTICO
            </span>
            <p className="mt-1 font-display text-sm font-bold text-white">{mapMeta.name}</p>
          </div>

          <div className="rounded-lg border border-white/8 bg-slate-900/70 p-2.5">
            <span className="flex items-center gap-1.5 text-[10px] font-bold tracking-wider text-slate-400">
              <UserCheck className="h-3.5 w-3.5 text-amber-400" />
              OPERADOR
            </span>
            <p style={{ color: opMeta.accentColor }} className="mt-1 font-display text-sm font-bold">
              {opMeta.name} · {opMeta.abilityShortLabel}
            </p>
          </div>

          <div className="rounded-lg border border-white/8 bg-slate-900/70 p-2.5">
            <span className="flex items-center gap-1.5 text-[10px] font-bold tracking-wider text-slate-400">
              <Shield className="h-3.5 w-3.5 text-sky-400" />
              FORMAÇÃO
            </span>
            <p className="mt-1 font-display text-xs font-bold text-slate-100">{teamInfo}</p>
          </div>

          <div className="rounded-lg border border-white/8 bg-slate-900/70 p-2.5">
            <span className="text-[10px] font-bold tracking-wider text-slate-400">
              DIFICULDADE
            </span>
            <p className="mt-1 font-display text-sm font-bold text-amber-300">
              {difficulty === 'easy' ? 'FÁCIL' : difficulty === 'hard' ? 'DIFÍCIL' : 'NORMAL'}
            </p>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={onStartNow}
            className="flex-1 inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg bg-amber-500 px-5 py-3 font-display text-sm font-bold tracking-wider text-slate-950 shadow-lg hover:bg-amber-400 active:scale-95"
          >
            <Play className="h-4 w-4 fill-current" />
            ENTRAR NO COMBATE
          </button>

          <button
            type="button"
            onClick={onOpenModeSelect}
            className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-4 py-3 font-display text-xs font-bold tracking-wider text-slate-200 hover:bg-slate-700"
          >
            <Settings2 className="h-4 w-4 text-amber-400" />
            CONFIGURAR
          </button>

          <button
            type="button"
            onClick={onBackToMenu}
            className="inline-flex min-h-[48px] items-center justify-center rounded-lg border border-slate-800 px-4 py-3 font-display text-xs font-semibold tracking-wider text-slate-400 hover:bg-slate-800/70"
          >
            MENU
          </button>
        </div>
      </div>
    </div>
  );
}
