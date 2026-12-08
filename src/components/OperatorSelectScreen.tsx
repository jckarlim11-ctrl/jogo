import {
  ArrowLeft,
  Check,
  Cpu,
  EyeOff,
  HeartPulse,
  Map,
  Play,
  Radar,
  RotateCw,
  Shield,
  Zap,
} from 'lucide-react';
import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import type { HumanAnimState } from '../game/operators/humanSkeleton';
import {
  getOperatorMetadata,
  OPERATOR_CATALOG,
} from '../game/operators/operatorCatalog';
import { OperatorShowcaseRenderer } from '../game/operators/OperatorShowcaseRenderer';
import type { OperatorId } from '../types/game';

interface OperatorSelectScreenProps {
  selectedOperatorId: OperatorId;
  onSelectOperator: (operatorId: OperatorId) => void;
  onConfirmAndPlay: (operatorId: OperatorId) => void;
  onConfirmAndMapSelect: (operatorId: OperatorId) => void;
  onBackToMenu: () => void;
}

const OPERATOR_ICONS: Record<OperatorId, React.ComponentType<{ className?: string }>> = {
  assault: Zap,
  sentinel: Shield,
  recon: Radar,
  medic: HeartPulse,
  engineer: Cpu,
  ghost: EyeOff,
};

export function OperatorSelectScreen({
  selectedOperatorId,
  onSelectOperator,
  onConfirmAndPlay,
  onConfirmAndMapSelect,
  onBackToMenu,
}: OperatorSelectScreenProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const showcaseRef = useRef<OperatorShowcaseRenderer | null>(null);
  const dragPointerIdRef = useRef<number | null>(null);
  const lastDragXRef = useRef(0);
  const [animPreview, setAnimPreview] = useState<HumanAnimState>('idle');

  const selectedMeta = getOperatorMetadata(selectedOperatorId);
  const SelectedIcon = OPERATOR_ICONS[selectedOperatorId];

  useEffect(() => {
    const container = viewportRef.current;
    if (!container) return;

    const showcase = new OperatorShowcaseRenderer(container, selectedOperatorId);
    showcaseRef.current = showcase;

    return () => {
      showcase.dispose();
      showcaseRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    showcaseRef.current?.setOperator(selectedOperatorId);
  }, [selectedOperatorId]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragPointerIdRef.current !== null) return;
    dragPointerIdRef.current = e.pointerId;
    lastDragXRef.current = e.clientX;
    showcaseRef.current?.setDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragPointerIdRef.current !== e.pointerId) return;
    const dx = e.clientX - lastDragXRef.current;
    lastDragXRef.current = e.clientX;
    showcaseRef.current?.rotateByDelta(dx);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragPointerIdRef.current !== e.pointerId) return;
    dragPointerIdRef.current = null;
    showcaseRef.current?.setDragging(false);
    showcaseRef.current?.resumeAutoRotate();
  };

  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-[#080c14] text-slate-100">
      {/* Top Bar */}
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-[#0b1019] px-4 py-2.5 sm:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackToMenu}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-slate-700 bg-[#121a27] px-3.5 py-2 font-display text-xs font-bold tracking-wider text-slate-200 transition-colors hover:border-slate-500 hover:bg-slate-800 active:scale-95"
          >
            <ArrowLeft className="h-4 w-4 text-amber-400" />
            VOLTAR AO MENU
          </button>

          <div className="min-w-0">
            <h2 className="truncate font-display text-base font-bold tracking-wider text-white sm:text-xl">
              SELEÇÃO DE OPERADORES
            </h2>
            <p className="hidden text-xs text-slate-400 sm:block">
              Escolha e confirme seu especialista antes de iniciar a partida
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => onConfirmAndMapSelect(selectedOperatorId)}
            className="hidden min-h-[44px] items-center gap-2 whitespace-nowrap rounded-lg border border-slate-600 bg-[#121a27] px-4 py-2 font-display text-xs font-bold tracking-wider text-slate-100 transition-colors hover:border-slate-400 hover:bg-slate-800 sm:inline-flex"
          >
            <Map className="h-4 w-4 text-amber-400" />
            ESCOLHER MAPA
          </button>

          <button
            type="button"
            onClick={() => onConfirmAndPlay(selectedOperatorId)}
            className="inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-lg bg-amber-500 px-5 py-2.5 font-display text-sm font-bold tracking-wider text-slate-950 shadow-lg transition-transform hover:bg-amber-400 active:scale-95"
          >
            <Play className="h-4 w-4 fill-current" />
            CONFIRMAR E JOGAR
          </button>
        </div>
      </header>

      {/* Main Content: 3D Showcase + Operator Details & Selector Grid */}
      <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-12">
        {/* Live 3D Character Viewport */}
        <div
          ref={viewportRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="relative min-h-[210px] cursor-grab touch-none overflow-hidden bg-[#0a0f18] active:cursor-grabbing md:col-span-6 lg:col-span-7"
          aria-label={`Modelo 3D do operador ${selectedMeta.name}`}
        >
          <div className="pointer-events-none absolute top-3 left-4 flex items-center gap-2 text-xs text-slate-400">
            <RotateCw className="h-3.5 w-3.5 text-amber-400" />
            <span>Arraste para girar o modelo 3D</span>
          </div>

          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute top-3 right-3 flex flex-wrap justify-end gap-1"
          >
            {(
              [
                { id: 'idle', label: 'Parado' },
                { id: 'walk', label: 'Andar' },
                { id: 'run', label: 'Correr' },
                { id: 'aim', label: 'Mirar' },
                { id: 'reload', label: 'Recarga' },
                { id: 'fire', label: 'Disparo' },
              ] as const
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => {
                  if (btn.id !== 'fire') setAnimPreview(btn.id);
                  showcaseRef.current?.setPreviewState(btn.id);
                }}
                className={`rounded-md border px-2 py-1 text-[10px] font-bold tracking-wider transition-colors ${
                  animPreview === btn.id
                    ? 'border-amber-400 bg-amber-500 text-slate-950'
                    : 'border-white/15 bg-[#0c121c]/85 text-slate-300 hover:border-amber-400/50 hover:text-white'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>

          <div className="pointer-events-none absolute bottom-3 left-4">
            <p className="font-mono-hud text-[11px] text-slate-400">
              {selectedMeta.callsign}
            </p>
            <h3 className="font-display text-2xl font-bold tracking-wide text-white sm:text-3xl">
              {selectedMeta.name}
            </h3>
            <p className="text-xs font-medium text-amber-400">
              {selectedMeta.specialty}
            </p>
          </div>
        </div>

        {/* Right Column: Ability Specification + 6 Operator Cards */}
        <div className="flex min-h-0 flex-col justify-between gap-3 overflow-y-auto border-t border-white/10 bg-[#0d131e] p-4 md:col-span-6 md:border-t-0 md:border-l lg:col-span-5">
          {/* Active Operator Ability Breakdown */}
          <section className="rounded-xl border border-white/12 bg-[#111826] p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  style={{
                    borderColor: `${selectedMeta.accentColor}66`,
                    backgroundColor: `${selectedMeta.accentColor}1f`,
                    color: selectedMeta.accentColor,
                  }}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border"
                >
                  <SelectedIcon className="h-5 w-5" />
                </div>
                <div>
                  <span className="text-[11px] font-semibold tracking-wider text-slate-400">
                    HABILIDADE ESPECIAL
                  </span>
                  <h4 className="font-display text-lg font-bold text-white">
                    {selectedMeta.abilityName}
                  </h4>
                </div>
              </div>

              <div className="text-right font-mono-hud text-xs text-slate-300">
                <div>
                  DUR <strong className="text-white">{selectedMeta.durationSec.toFixed(1)}s</strong>
                </div>
                <div>
                  REC <strong className="text-amber-400">{selectedMeta.cooldownSec}s</strong>
                </div>
              </div>
            </div>

            <p className="mt-2.5 text-xs leading-relaxed text-slate-200 sm:text-sm">
              {selectedMeta.abilityDescription}
            </p>
            <p className="mt-2 text-xs text-slate-400">{selectedMeta.roleSummary}</p>
          </section>

          {/* 6-Operator Roster Selector */}
          <div>
            <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
              <span className="font-display font-bold tracking-wider">
                OPERADORES DISPONÍVEIS (6)
              </span>
              <span className="font-mono-hud">Tecla Q na partida</span>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-2">
              {OPERATOR_CATALOG.map((op) => {
                const isSelected = op.id === selectedOperatorId;
                const Icon = OPERATOR_ICONS[op.id];

                return (
                  <button
                    key={op.id}
                    type="button"
                    onClick={() => onSelectOperator(op.id)}
                    className={`flex min-h-[60px] items-center gap-2.5 rounded-lg border px-3 py-2 text-left transition-colors ${
                      isSelected
                        ? 'border-amber-400 bg-[#172133]'
                        : 'border-white/10 bg-[#101724] hover:border-white/25 hover:bg-[#141d2d]'
                    }`}
                  >
                    <div
                      style={{
                        borderColor: `${op.accentColor}55`,
                        backgroundColor: `${op.accentColor}1c`,
                        color: op.accentColor,
                      }}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border"
                    >
                      <Icon className="h-4 w-4" />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate font-display text-xs font-bold tracking-wider text-white">
                          {op.name}
                        </span>
                        {isSelected && (
                          <Check className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                        )}
                      </div>
                      <p className="truncate text-[11px] text-slate-400">
                        {op.abilityName}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
