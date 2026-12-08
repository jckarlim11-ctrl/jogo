import { Bone, Crosshair, Map, Play, Settings, Shield, SlidersHorizontal, UserCheck } from 'lucide-react';
import { getMapMetadata } from '../game/maps/mapCatalog';
import { getModeMetadata } from '../game/modes/modeCatalog';
import { getOperatorMetadata } from '../game/operators/operatorCatalog';
import type { DifficultyLevel, GameModeId, MapId, OperatorId } from '../types/game';

interface MainMenuProps {
  difficulty: DifficultyLevel;
  selectedModeId: GameModeId;
  selectedMapId: MapId;
  selectedOperatorId: OperatorId;
  onSelectDifficulty: (difficulty: DifficultyLevel) => void;
  onPlay: () => void;
  onOpenModeSelect: () => void;
  onOpenOperatorSelect: () => void;
  onOpenMapSelect: () => void;
  onOpenWeaponShowcase: () => void;
  onOpenMixamoPreview: () => void;
  onOpenSettings: () => void;
}

const DIFFICULTIES: Array<{ id: DifficultyLevel; label: string }> = [
  { id: 'easy', label: 'Fácil' },
  { id: 'normal', label: 'Normal' },
  { id: 'hard', label: 'Difícil' },
];

export function MainMenu({
  difficulty,
  selectedModeId,
  selectedMapId,
  selectedOperatorId,
  onSelectDifficulty,
  onPlay,
  onOpenModeSelect,
  onOpenOperatorSelect,
  onOpenMapSelect,
  onOpenWeaponShowcase,
  onOpenMixamoPreview,
  onOpenSettings,
}: MainMenuProps) {
  const activeMode = getModeMetadata(selectedModeId);
  const activeMap = getMapMetadata(selectedMapId);
  const activeOp = getOperatorMetadata(selectedOperatorId);

  return (
    <div className="fixed inset-0 z-30 flex flex-col justify-between bg-gradient-to-r from-[#090d14]/92 via-[#090d14]/72 to-[#090d14]/35 p-5 sm:p-8 md:p-12 overflow-y-auto">
      {/* Top Tactical Brand Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-amber-500/50 bg-amber-500/15 text-amber-400">
            <Crosshair className="h-5 w-5" />
          </div>
          <div>
            <span className="font-display text-sm font-bold tracking-[0.2em] text-amber-400">
              KARLIM TACTICAL
            </span>
            <p className="text-xs text-slate-400">
              Versão 1.0 · Atualização Gráfica 1.0 · 4 Modos · 6 Operadores · 4 Mapas 3D
            </p>
          </div>
        </div>
      </div>

      {/* Main Focal Anchor */}
      <div className="my-auto max-w-3xl">
        <h1 className="font-display text-4xl font-bold tracking-tight text-white sm:text-5xl md:text-6xl">
          KARLIM <span className="text-amber-400">TACTICAL</span>
        </h1>
        <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
          Combate FPS tático contra bots de IA em 4 modos completos: Mata-Mata, Eliminação por Equipes, Treinamento com alvos móveis e Buscar e Desarmar.
        </p>

        {/* Active Mode, Operator, Map & Difficulty Row */}
        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenModeSelect}
            className="flex min-h-[40px] items-center gap-2 rounded-lg border border-amber-400/50 bg-[#0d131d]/90 px-3 py-1.5 text-left transition-colors hover:border-amber-400 hover:bg-[#141d2c]"
          >
            <SlidersHorizontal className="h-4 w-4 text-amber-400" />
            <div className="text-xs">
              <span className="text-slate-400">MODO: </span>
              <strong style={{ color: activeMode.accentColor }} className="font-display tracking-wider">
                {activeMode.name}
              </strong>
            </div>
          </button>

          <button
            type="button"
            onClick={onOpenOperatorSelect}
            className="flex min-h-[40px] items-center gap-2 rounded-lg border border-white/15 bg-[#0d131d]/90 px-3 py-1.5 text-left transition-colors hover:border-amber-400 hover:bg-[#141d2c]"
          >
            <UserCheck className="h-4 w-4 text-amber-400" />
            <div className="text-xs">
              <span className="text-slate-400">OPERADOR: </span>
              <strong style={{ color: activeOp.accentColor }} className="font-display tracking-wider">
                {activeOp.name}
              </strong>
            </div>
          </button>

          <button
            type="button"
            onClick={onOpenMapSelect}
            className="flex min-h-[40px] items-center gap-2 rounded-lg border border-amber-500/40 bg-[#0d131d]/90 px-3 py-1.5 text-left transition-colors hover:border-amber-400 hover:bg-[#141d2c]"
          >
            <Map className="h-4 w-4 text-amber-400" />
            <div className="text-xs">
              <span className="text-slate-400">MAPA: </span>
              <strong className="font-display tracking-wider text-white">
                {activeMap.name}
              </strong>
            </div>
          </button>

          <div className="flex items-center gap-2">
            <span className="font-display text-xs font-bold tracking-wider text-slate-400">
              DIFICULDADE:
            </span>
            <div className="flex rounded-lg border border-slate-700/80 bg-[#0d131d]/90 p-1">
              {DIFFICULTIES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectDifficulty(item.id)}
                  className={`rounded-md px-3 py-1 font-display text-xs font-bold tracking-wider transition-colors ${
                    difficulty === item.id
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {item.label.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Primary Actions */}
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onPlay}
            className="inline-flex min-h-[48px] items-center gap-2.5 rounded-lg bg-amber-500 px-7 py-3 font-display text-base font-bold tracking-wider text-slate-950 shadow-lg transition-transform hover:bg-amber-400 active:scale-95"
          >
            <Play className="h-5 w-5 fill-current" />
            JOGAR
          </button>

          <button
            type="button"
            onClick={onOpenModeSelect}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-lg border border-amber-500/45 bg-[#121926]/92 px-5 py-3 font-display text-sm font-semibold tracking-wider text-amber-300 transition-colors hover:border-amber-400 hover:bg-slate-800 active:scale-95"
          >
            <SlidersHorizontal className="h-4 w-4 text-amber-400" />
            MODOS DE JOGO
          </button>

          <button
            type="button"
            onClick={onOpenOperatorSelect}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-lg border border-slate-600/80 bg-[#121926]/92 px-5 py-3 font-display text-sm font-semibold tracking-wider text-slate-100 transition-colors hover:border-slate-400 hover:bg-slate-800 active:scale-95"
          >
            <UserCheck className="h-4 w-4 text-amber-400" />
            OPERADORES
          </button>

          <button
            type="button"
            onClick={onOpenMapSelect}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-lg border border-slate-600/80 bg-[#121926]/92 px-5 py-3 font-display text-sm font-semibold tracking-wider text-slate-100 transition-colors hover:border-slate-400 hover:bg-slate-800 active:scale-95"
          >
            <Map className="h-4 w-4 text-amber-400" />
            MAPAS
          </button>

          <button
            type="button"
            onClick={onOpenWeaponShowcase}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-lg border border-slate-600/80 bg-[#121926]/92 px-5 py-3 font-display text-sm font-semibold tracking-wider text-slate-100 transition-colors hover:border-amber-400 hover:bg-slate-800 active:scale-95"
          >
            <Crosshair className="h-4 w-4 text-amber-400" />
            ARSENAL 3D
          </button>

          <button
            type="button"
            onClick={onOpenMixamoPreview}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-lg border border-cyan-500/45 bg-[#121926]/92 px-5 py-3 font-display text-sm font-semibold tracking-wider text-cyan-200 transition-colors hover:border-cyan-400 hover:bg-slate-800 active:scale-95"
          >
            <Bone className="h-4 w-4 text-cyan-400" />
            TESTE FBX (IDLE)
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-lg border border-slate-600/80 bg-[#121926]/90 px-5 py-3 font-display text-sm font-semibold tracking-wider text-slate-100 transition-colors hover:border-slate-400 hover:bg-slate-800 active:scale-95"
          >
            <Settings className="h-4 w-4 text-amber-400" />
            CONFIGURAÇÕES
          </button>
        </div>
      </div>

      {/* Compact Controls Summary */}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-white/10 pt-3.5 text-xs text-slate-300">
        <div className="flex items-center gap-2">
          <Shield className="h-3.5 w-3.5 text-amber-400" />
          <span>Mobile: Joystick esquerdo · Arraste direito · Habilidade · Plantar/Desarmar bomba</span>
        </div>
        <span className="hidden text-slate-500 sm:inline">·</span>
        <span className="text-slate-400">
          Desktop: WASD + Mouse · Q Habilidade · F Bomba · TAB Placar · 1/2/3 Armas · R Recarregar
        </span>
      </div>
    </div>
  );
}

