import {
  ArrowLeft,
  Check,
  Clock,
  Crosshair,
  Map,
  Play,
  Shield,
  Swords,
  Target,
  UserCheck,
  Users,
} from 'lucide-react';
import deathmatchThumb from '../assets/images/mode_deathmatch_1796003446371.jpg';
import searchDestroyThumb from '../assets/images/mode_search_destroy_1796003448197.jpg';
import teamElimThumb from '../assets/images/mode_team_elimination_1796003447478.jpg';
import trainingThumb from '../assets/images/mode_training_1796003448072.jpg';
import { getMapMetadata } from '../game/maps/mapCatalog';
import { getModeMetadata, MODE_CATALOG } from '../game/modes/modeCatalog';
import { getOperatorMetadata } from '../game/operators/operatorCatalog';
import type {
  AmmoMode,
  DifficultyLevel,
  GameModeId,
  MapId,
  MatchConfig,
  OperatorId,
  SearchRole,
} from '../types/game';

const MODE_THUMBNAILS: Record<GameModeId, string> = {
  deathmatch: deathmatchThumb,
  team_elimination: teamElimThumb,
  training: trainingThumb,
  search_destroy: searchDestroyThumb,
};

interface ModeSelectScreenProps {
  selectedModeId: GameModeId;
  matchConfig: MatchConfig;
  difficulty: DifficultyLevel;
  selectedMapId: MapId;
  selectedOperatorId: OperatorId;
  onSelectMode: (modeId: GameModeId) => void;
  onUpdateMatchConfig: (config: MatchConfig) => void;
  onSelectDifficulty: (difficulty: DifficultyLevel) => void;
  onOpenMapSelect: () => void;
  onOpenOperatorSelect: () => void;
  onStartMatch: () => void;
  onBackToMenu: () => void;
}

const DIFFICULTIES: Array<{ id: DifficultyLevel; label: string }> = [
  { id: 'easy', label: 'Fácil' },
  { id: 'normal', label: 'Normal' },
  { id: 'hard', label: 'Difícil' },
];

export function ModeSelectScreen({
  selectedModeId,
  matchConfig,
  difficulty,
  selectedMapId,
  selectedOperatorId,
  onSelectMode,
  onUpdateMatchConfig,
  onSelectDifficulty,
  onOpenMapSelect,
  onOpenOperatorSelect,
  onStartMatch,
  onBackToMenu,
}: ModeSelectScreenProps) {
  const activeMode = getModeMetadata(selectedModeId);
  const activeMap = getMapMetadata(selectedMapId);
  const activeOp = getOperatorMetadata(selectedOperatorId);

  const combatantOptions =
    selectedModeId === 'deathmatch'
      ? [4, 6, 8, 10]
      : selectedModeId === 'training'
        ? [0, 3, 5, 8]
        : [4, 6, 8, 10]; // 2v2, 3v3, 4v4, 5v5

  const timeOptions =
    selectedModeId === 'search_destroy'
      ? [90, 120, 180]
      : selectedModeId === 'training'
        ? []
        : [180, 240, 300];

  const formatDuration = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-[#080c12]/96 p-4 sm:p-6 overflow-y-auto">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3.5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackToMenu}
            className="flex h-10 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/90 px-3 font-display text-xs font-bold tracking-wider text-slate-200 hover:bg-slate-800"
          >
            <ArrowLeft className="h-4 w-4" />
            VOLTAR
          </button>
          <div>
            <h1 className="font-display text-xl font-bold tracking-wider text-white sm:text-2xl">
              MODOS DE JOGO
            </h1>
            <p className="text-xs text-slate-400">
              Escolha o modo, personalize a partida e confirme seu operador e mapa
            </p>
          </div>
        </div>

        {/* Quick Map & Operator Summary + Start Match */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenOperatorSelect}
            className="flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-700 bg-[#111824] px-3 py-1.5 text-xs hover:border-amber-400"
          >
            <UserCheck className="h-4 w-4 text-amber-400" />
            <span className="text-slate-400">OP:</span>
            <strong style={{ color: activeOp.accentColor }} className="font-display">
              {activeOp.name}
            </strong>
          </button>

          <button
            type="button"
            onClick={onOpenMapSelect}
            className="flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-700 bg-[#111824] px-3 py-1.5 text-xs hover:border-amber-400"
          >
            <Map className="h-4 w-4 text-amber-400" />
            <span className="text-slate-400">MAPA:</span>
            <strong className="font-display text-white">{activeMap.name}</strong>
          </button>

          <button
            type="button"
            onClick={onStartMatch}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-amber-500 px-5 py-2 font-display text-sm font-bold tracking-wider text-slate-950 shadow-lg hover:bg-amber-400 active:scale-95"
          >
            <Play className="h-4 w-4 fill-current" />
            INICIAR PARTIDA
          </button>
        </div>
      </div>

      {/* Main Content Grid: 4 Mode Cards + Config Panel */}
      <div className="mt-4 grid flex-1 gap-4 lg:grid-cols-[1.55fr_1fr]">
        {/* Left: 4 Mode Cards */}
        <div className="grid gap-3.5 sm:grid-cols-2">
          {MODE_CATALOG.map((mode) => {
            const selected = mode.id === selectedModeId;
            return (
              <div
                key={mode.id}
                className={`group relative flex flex-col overflow-hidden rounded-xl border text-left transition-all ${
                  selected
                    ? 'border-amber-400 bg-[#131b29] ring-1 ring-amber-400/60'
                    : 'border-white/10 bg-[#0e141f] hover:border-slate-500'
                }`}
              >
                {/* Mode Thumbnail */}
                <div className="relative h-32 w-full overflow-hidden bg-slate-950 sm:h-36">
                  <img
                    src={MODE_THUMBNAILS[mode.id]}
                    alt={mode.name}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0e141f] via-[#0e141f]/35 to-transparent" />
                  <span
                    style={{ borderColor: `${mode.accentColor}77`, color: mode.accentColor }}
                    className="absolute top-2.5 left-2.5 rounded border bg-[#090d14]/88 px-2 py-0.5 font-display text-[10px] font-bold tracking-wider"
                  >
                    {mode.badge}
                  </span>
                  {selected && (
                    <span className="absolute top-2.5 right-2.5 flex items-center gap-1 rounded bg-amber-500 px-2 py-0.5 font-display text-[10px] font-bold tracking-wider text-slate-950">
                      <Check className="h-3 w-3" />
                      ATIVO
                    </span>
                  )}
                </div>

                {/* Mode Details */}
                <div className="flex flex-1 flex-col justify-between p-3.5">
                  <div>
                    <h2 className="font-display text-base font-bold tracking-wider text-white">
                      {mode.name}
                    </h2>
                    <p
                      style={{ color: mode.accentColor }}
                      className="mt-0.5 font-display text-[11px] font-semibold tracking-wide"
                    >
                      {mode.tagline}
                    </p>
                    <p className="mt-2 text-xs leading-relaxed text-slate-300">
                      {mode.description}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectMode(mode.id)}
                    className={`mt-3 flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-lg font-display text-xs font-bold tracking-wider transition-colors ${
                      selected
                        ? 'bg-amber-500 text-slate-950'
                        : 'border border-slate-700 bg-slate-800/80 text-slate-100 hover:border-amber-400 hover:bg-slate-800'
                    }`}
                  >
                    {selected ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        MODO SELECIONADO
                      </>
                    ) : (
                      'SELECIONAR MODO'
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Right: Mode Configuration Panel */}
        <div className="flex flex-col justify-between rounded-xl border border-white/12 bg-[#0f1622] p-4 sm:p-5">
          <div>
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <span
                  style={{ color: activeMode.accentColor }}
                  className="font-display text-[11px] font-bold tracking-widest"
                >
                  CONFIGURAÇÃO DA PARTIDA
                </span>
                <h3 className="font-display text-xl font-bold tracking-wider text-white">
                  {activeMode.name}
                </h3>
              </div>
              <Crosshair className="h-5 w-5 text-amber-400" />
            </div>

            {/* Rules Summary */}
            <ul className="mt-3 space-y-1.5 text-xs text-slate-300">
              {activeMode.rules.map((rule) => (
                <li key={rule} className="flex items-start gap-2">
                  <span
                    style={{ backgroundColor: activeMode.accentColor }}
                    className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full"
                  />
                  <span>{rule}</span>
                </li>
              ))}
            </ul>

            {/* Dynamic Configuration Controls */}
            <div className="mt-5 space-y-4">
              {/* Combatants / Team Size */}
              <div>
                <label className="flex items-center gap-1.5 font-display text-xs font-bold tracking-wider text-slate-300">
                  <Users className="h-3.5 w-3.5 text-amber-400" />
                  {selectedModeId === 'training'
                    ? 'QUANTIDADE DE BOTS'
                    : selectedModeId === 'deathmatch'
                      ? 'COMBATENTES NA ARENA'
                      : 'TAMANHO DAS EQUIPES'}
                </label>
                <div className="mt-2 grid grid-cols-4 gap-1.5">
                  {combatantOptions.map((val) => {
                    const isActive = matchConfig.combatantCount === val;
                    const label =
                      selectedModeId === 'training'
                        ? val === 0
                          ? 'SEM BOTS'
                          : `${val} BOTS`
                        : selectedModeId === 'deathmatch'
                          ? `${val}`
                          : `${val / 2}v${val / 2}`;
                    return (
                      <button
                        key={val}
                        type="button"
                        onClick={() =>
                          onUpdateMatchConfig({ ...matchConfig, combatantCount: val })
                        }
                        className={`rounded-lg border py-2 font-display text-xs font-bold tracking-wider transition-colors ${
                          isActive
                            ? 'border-amber-400 bg-amber-500 text-slate-950'
                            : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-slate-500'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Time Limit (not shown in free Training) */}
              {timeOptions.length > 0 && (
                <div>
                  <label className="flex items-center gap-1.5 font-display text-xs font-bold tracking-wider text-slate-300">
                    <Clock className="h-3.5 w-3.5 text-amber-400" />
                    {selectedModeId === 'search_destroy'
                      ? 'TEMPO DA RODADA'
                      : 'LIMITE DE TEMPO'}
                  </label>
                  <div className="mt-2 grid grid-cols-3 gap-1.5">
                    {timeOptions.map((sec) => {
                      const isActive = matchConfig.timeLimitSec === sec;
                      return (
                        <button
                          key={sec}
                          type="button"
                          onClick={() =>
                            onUpdateMatchConfig({ ...matchConfig, timeLimitSec: sec })
                          }
                          className={`rounded-lg border py-2 font-mono-hud text-xs font-bold transition-colors ${
                            isActive
                              ? 'border-amber-400 bg-amber-500 text-slate-950'
                              : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-slate-500'
                          }`}
                        >
                          {formatDuration(sec)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Search & Destroy Side Selector */}
              {selectedModeId === 'search_destroy' && (
                <div>
                  <label className="flex items-center gap-1.5 font-display text-xs font-bold tracking-wider text-slate-300">
                    <Swords className="h-3.5 w-3.5 text-red-400" />
                    LADO NA RODADA
                  </label>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {(
                      [
                        { id: 'attack', label: 'ATAQUE (PLANTAR)' },
                        { id: 'defense', label: 'DEFESA (DESARMAR)' },
                      ] as Array<{ id: SearchRole; label: string }>
                    ).map((role) => (
                      <button
                        key={role.id}
                        type="button"
                        onClick={() =>
                          onUpdateMatchConfig({ ...matchConfig, searchPlayerRole: role.id })
                        }
                        className={`rounded-lg border py-2.5 font-display text-xs font-bold tracking-wider transition-colors ${
                          matchConfig.searchPlayerRole === role.id
                            ? 'border-amber-400 bg-amber-500 text-slate-950'
                            : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-slate-500'
                        }`}
                      >
                        {role.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Training Ammo Mode */}
              {selectedModeId === 'training' && (
                <div>
                  <label className="flex items-center gap-1.5 font-display text-xs font-bold tracking-wider text-slate-300">
                    <Target className="h-3.5 w-3.5 text-emerald-400" />
                    MUNIÇÃO DO TREINAMENTO
                  </label>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {(
                      [
                        { id: 'unlimited', label: 'INFINITA' },
                        { id: 'normal', label: 'PADRÃO (RESERVA)' },
                      ] as Array<{ id: AmmoMode; label: string }>
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          onUpdateMatchConfig({ ...matchConfig, ammoMode: opt.id })
                        }
                        className={`rounded-lg border py-2.5 font-display text-xs font-bold tracking-wider transition-colors ${
                          matchConfig.ammoMode === opt.id
                            ? 'border-emerald-400 bg-emerald-500 text-slate-950'
                            : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-slate-500'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Bot Difficulty */}
              <div>
                <label className="flex items-center gap-1.5 font-display text-xs font-bold tracking-wider text-slate-300">
                  <Shield className="h-3.5 w-3.5 text-amber-400" />
                  DIFICULDADE DOS BOTS
                </label>
                <div className="mt-2 grid grid-cols-3 gap-1.5">
                  {DIFFICULTIES.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelectDifficulty(item.id)}
                      className={`rounded-lg border py-2 font-display text-xs font-bold tracking-wider transition-colors ${
                        difficulty === item.id
                          ? 'border-amber-400 bg-amber-500 text-slate-950'
                          : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-slate-500'
                      }`}
                    >
                      {item.label.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onStartMatch}
            className="mt-6 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-5 py-3 font-display text-base font-bold tracking-wider text-slate-950 shadow-lg hover:bg-amber-400 active:scale-95"
          >
            <Play className="h-5 w-5 fill-current" />
            INICIAR {activeMode.name}
          </button>
        </div>
      </div>
    </div>
  );
}
