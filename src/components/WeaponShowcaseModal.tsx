import { Crosshair, Flame, RotateCcw, RefreshCw, X } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent, type WheelEvent } from 'react';
import { soundEngine } from '../game/sound';
import { WEAPON_CONFIGS, WEAPON_ORDER } from '../game/weapons';
import { WeaponShowcaseRenderer } from '../game/WeaponShowcaseRenderer';
import type { WeaponId } from '../types/game';

interface WeaponShowcaseModalProps {
  onClose: () => void;
}

const WEAPON_NOTES: Record<WeaponId, string> = {
  rifle: 'Carabina tática modular 5.56mm com mira holográfica, guarda-mão M-LOK e alto controle automático.',
  pistol: 'Pistola semi-automática 9mm com miras de trítio, lanterna tática e ferrolho com blowback.',
  sniper: 'Fuzil de precisão .338 Magnum com luneta variável, bipé frontal e ferrolho manual de alto impacto.',
};

export function WeaponShowcaseModal({ onClose }: WeaponShowcaseModalProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<WeaponShowcaseRenderer | null>(null);
  const lastDragPosRef = useRef<{ x: number; y: number } | null>(null);

  const [selectedWeapon, setSelectedWeapon] = useState<WeaponId>('rifle');
  const [glbInfo, setGlbInfo] = useState<{ usedGLB: boolean; byteLength: number } | null>(null);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const showcase = new WeaponShowcaseRenderer(el, selectedWeapon, (info) => {
      setGlbInfo({ usedGLB: info.usedGLB, byteLength: info.byteLength });
    });
    rendererRef.current = showcase;

    return () => {
      showcase.dispose();
      rendererRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setGlbInfo(null);
    rendererRef.current?.setWeapon(selectedWeapon);
  }, [selectedWeapon]);

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    lastDragPosRef.current = { x: e.clientX, y: e.clientY };
    rendererRef.current?.setDragging(true);
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!lastDragPosRef.current) return;
    const dx = e.clientX - lastDragPosRef.current.x;
    const dy = e.clientY - lastDragPosRef.current.y;
    lastDragPosRef.current = { x: e.clientX, y: e.clientY };
    rendererRef.current?.rotateByDelta(dx, dy);
  };

  const handlePointerUp = () => {
    lastDragPosRef.current = null;
    rendererRef.current?.setDragging(false);
  };

  const handleWheel = (e: WheelEvent<HTMLDivElement>) => {
    rendererRef.current?.adjustZoom(e.deltaY);
  };

  const handleFirePreview = () => {
    soundEngine.unlock();
    if (selectedWeapon === 'pistol') soundEngine.playPistolShot();
    else if (selectedWeapon === 'sniper') soundEngine.playSniperShot();
    else soundEngine.playRifleShot();
    rendererRef.current?.triggerShot();
  };

  const handleReloadPreview = () => {
    soundEngine.unlock();
    soundEngine.playReloadStart();
    rendererRef.current?.triggerReload();
  };

  const cfg = WEAPON_CONFIGS[selectedWeapon];
  const rpm = Math.round(60 / cfg.fireInterval);

  return (
    <div className="fixed inset-0 z-40 flex flex-col justify-between bg-[#070b12]/95 p-4 sm:p-6 overflow-y-auto">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/10 pb-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-amber-500/40 bg-amber-500/15 text-amber-400">
            <Crosshair className="h-4 w-4" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold tracking-wider text-white sm:text-xl">
              ARSENAL 3D · INSPEÇÃO DE ARMAS
            </h2>
            <p className="text-xs text-slate-400">
              Modelagem PBR detalhada em 3D · Arraste para inspecionar e testar animações
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-200 transition-colors hover:bg-slate-800 hover:text-white"
        >
          <X className="h-4 w-4" />
          FECHAR
        </button>
      </div>

      {/* Main Content */}
      <div className="my-4 grid flex-1 gap-4 lg:grid-cols-[1.35fr_1fr] items-stretch">
        {/* 3D Viewport */}
        <div className="relative min-h-[280px] overflow-hidden rounded-xl border border-slate-700/75 bg-[#090e17]">
          <div
            ref={viewportRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onWheel={handleWheel}
            className="h-full w-full cursor-grab active:cursor-grabbing touch-none"
            aria-label={`Visualização 3D da arma ${cfg.name}`}
          />

          <div className="pointer-events-none absolute top-3 left-3 flex flex-wrap items-center gap-2">
            <span className="rounded bg-black/70 px-2.5 py-1 font-display text-xs font-bold tracking-wider text-amber-400">
              {cfg.caliberLabel} · {cfg.automatic ? 'AUTOMÁTICA' : 'SEMI / FERROLHO'}
            </span>
            {glbInfo && glbInfo.usedGLB && (
              <span className="rounded bg-black/70 px-2 py-1 font-mono-hud text-[11px] text-emerald-300">
                GLB {(glbInfo.byteLength / 1024).toFixed(0)} KB
              </span>
            )}
          </div>

          <div className="absolute right-3 bottom-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleFirePreview}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 font-display text-xs font-bold tracking-wider text-slate-950 transition-colors hover:bg-amber-400 active:scale-95"
            >
              <Flame className="h-3.5 w-3.5" />
              DISPARAR
            </button>
            <button
              type="button"
              onClick={handleReloadPreview}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-600 bg-slate-900/90 px-3 py-1.5 font-display text-xs font-semibold tracking-wider text-slate-100 transition-colors hover:border-amber-400 hover:bg-slate-800 active:scale-95"
            >
              <RefreshCw className="h-3.5 w-3.5 text-amber-400" />
              RECARREGAR
            </button>
            <button
              type="button"
              onClick={() => rendererRef.current?.resumeAutoRotate()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/90 px-2.5 py-1.5 text-xs text-slate-300 hover:text-white"
              title="Retomar rotação automática"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Weapon Selector & Specs */}
        <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-800 bg-[#0d131d] p-4 sm:p-5">
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2">
              {WEAPON_ORDER.map((id) => {
                const item = WEAPON_CONFIGS[id];
                const active = selectedWeapon === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setSelectedWeapon(id)}
                    className={`rounded-lg border px-2.5 py-2.5 text-left transition-colors ${
                      active
                        ? 'border-amber-400 bg-amber-500/15 text-white'
                        : 'border-slate-700/80 bg-slate-900/80 text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    <p className="font-display text-xs font-bold tracking-wider">{item.shortLabel}</p>
                    <p className="mt-0.5 truncate text-[11px] text-slate-400">{item.caliberLabel}</p>
                  </button>
                );
              })}
            </div>

            <div>
              <h3 className="font-display text-2xl font-bold tracking-wide text-white">
                {cfg.name}
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                {WEAPON_NOTES[selectedWeapon]}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-3">
                <p className="text-[11px] text-slate-400">Dano Corpo / Cabeça</p>
                <p className="font-mono-hud mt-0.5 text-base font-bold text-amber-400">
                  {cfg.bodyDamage} / {cfg.headDamage}
                </p>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-3">
                <p className="text-[11px] text-slate-400">Cadência</p>
                <p className="font-mono-hud mt-0.5 text-base font-bold text-white">{rpm} RPM</p>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-3">
                <p className="text-[11px] text-slate-400">Carregador / Reserva</p>
                <p className="font-mono-hud mt-0.5 text-base font-bold text-white">
                  {cfg.magSize} / {cfg.initialReserve}
                </p>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-3">
                <p className="text-[11px] text-slate-400">Recarga / Alcance</p>
                <p className="font-mono-hud mt-0.5 text-base font-bold text-white">
                  {cfg.reloadDuration.toFixed(2)}s · {cfg.range}m
                </p>
              </div>
            </div>
          </div>

          <p className="border-t border-slate-800 pt-3 text-[11px] text-slate-400">
            Dica: arraste na visualização 3D para girar a arma em 360° ou use a roda do mouse para aproximar os detalhes PBR.
          </p>
        </div>
      </div>
    </div>
  );
}
