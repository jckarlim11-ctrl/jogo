import {
  ArrowUp,
  Bomb,
  CheckCircle2,
  Crosshair,
  Cpu,
  EyeOff,
  Heart,
  HeartPulse,
  Home,
  ListOrdered,
  Map,
  Maximize2,
  Pause,
  Play,
  Radar,
  RotateCcw,
  Settings,
  Shield,
  SlidersHorizontal,
  UserCheck,
  Zap,
} from 'lucide-react';
import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import { getOperatorMetadata } from '../game/operators/operatorCatalog';
import type {
  GameScreen,
  GameSettings,
  HUDState,
  OperatorId,
  WeaponId,
} from '../types/game';
import { requestLandscapeFullscreen } from './OrientationGuard';
import { VirtualJoystick } from './VirtualJoystick';

const ABILITY_ICONS: Record<OperatorId, React.ComponentType<{ className?: string }>> = {
  assault: Zap,
  sentinel: Shield,
  recon: Radar,
  medic: HeartPulse,
  engineer: Cpu,
  ghost: EyeOff,
};

interface GameHUDProps {
  screen: GameScreen;
  hud: HUDState;
  settings: GameSettings;
  onJoystickMove: (x: number, y: number) => void;
  onLookDelta: (dx: number, dy: number) => void;
  onFireChange: (firing: boolean) => void;
  onAimChange: (aiming: boolean) => void;
  onAimToggle: () => void;
  onSprintChange: (sprinting: boolean) => void;
  onJump: () => void;
  onReload: () => void;
  onSwitchWeapon: (weaponId: WeaponId) => void;
  onActivateAbility: () => void;
  onBombInteractChange: (active: boolean) => void;
  onFinishTraining: () => void;
  onPause: () => void;
  onResume: () => void;
  onRestart: () => void;
  onOpenModeSelect: () => void;
  onOpenMapSelect: () => void;
  onOpenOperatorSelect: () => void;
  onOpenSettings: () => void;
  onExitToMenu: () => void;
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function GameHUD({
  screen,
  hud,
  settings,
  onJoystickMove,
  onLookDelta,
  onFireChange,
  onAimChange,
  onAimToggle,
  onSprintChange,
  onJump,
  onReload,
  onSwitchWeapon,
  onActivateAbility,
  onBombInteractChange,
  onFinishTraining,
  onPause,
  onResume,
  onRestart,
  onOpenModeSelect,
  onOpenMapSelect,
  onOpenOperatorSelect,
  onOpenSettings,
  onExitToMenu,
}: GameHUDProps) {
  const lookZoneRef = useRef<HTMLDivElement>(null);
  const onLookDeltaRef = useRef(onLookDelta);
  onLookDeltaRef.current = onLookDelta;

  const lookTouchIdRef = useRef<number | null>(null);
  const lastTouchPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const lookMouseDownRef = useRef(false);
  const lastMousePosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const firePointerIdRef = useRef<number | null>(null);
  const lastFirePosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [firePressed, setFirePressed] = useState(false);
  const [sprintLocked, setSprintLocked] = useState(false);
  const [scoreboardOpen, setScoreboardOpen] = useState(false);

  // Desktop TAB key scoreboard toggle
  useEffect(() => {
    if (screen !== 'playing') {
      setScoreboardOpen(false);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Tab') {
        e.preventDefault();
        setScoreboardOpen(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Tab') {
        e.preventDefault();
        setScoreboardOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [screen]);

  // Native non-passive TouchEvent listeners on the right-side camera zone
  useEffect(() => {
    const el = lookZoneRef.current;
    if (!el || screen !== 'playing' || hud.isPointerLocked) return;

    const onTouchStart = (e: TouchEvent) => {
      e.preventDefault();
      if (lookTouchIdRef.current !== null) {
        let stillActive = false;
        for (let i = 0; i < e.touches.length; i++) {
          if (e.touches[i].identifier === lookTouchIdRef.current) {
            stillActive = true;
            break;
          }
        }
        if (!stillActive) lookTouchIdRef.current = null;
      }

      if (lookTouchIdRef.current === null && e.changedTouches.length > 0) {
        const t = e.changedTouches[0];
        lookTouchIdRef.current = t.identifier;
        lastTouchPosRef.current = { x: t.clientX, y: t.clientY };
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      e.preventDefault();
      if (lookTouchIdRef.current === null) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (t.identifier === lookTouchIdRef.current) {
          const dx = t.clientX - lastTouchPosRef.current.x;
          const dy = t.clientY - lastTouchPosRef.current.y;
          lastTouchPosRef.current = { x: t.clientX, y: t.clientY };
          onLookDeltaRef.current(dx, dy);
          break;
        }
      }
    };

    const onTouchEndOrCancel = (e: TouchEvent) => {
      if (lookTouchIdRef.current === null) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === lookTouchIdRef.current) {
          lookTouchIdRef.current = null;
          break;
        }
      }
    };

    el.addEventListener('touchstart', onTouchStart, { passive: false });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEndOrCancel);
    el.addEventListener('touchcancel', onTouchEndOrCancel);

    return () => {
      lookTouchIdRef.current = null;
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEndOrCancel);
      el.removeEventListener('touchcancel', onTouchEndOrCancel);
    };
  }, [screen, hud.isPointerLocked]);

  const handleLookMouseDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (screen !== 'playing' || e.pointerType === 'touch') return;
    lookMouseDownRef.current = true;
    lastMousePosRef.current = { x: e.clientX, y: e.clientY };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
  };

  const handleLookMouseMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!lookMouseDownRef.current || e.pointerType === 'touch') return;
    const dx = e.clientX - lastMousePosRef.current.x;
    const dy = e.clientY - lastMousePosRef.current.y;
    lastMousePosRef.current = { x: e.clientX, y: e.clientY };
    onLookDelta(dx, dy);
  };

  const handleLookMouseUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    lookMouseDownRef.current = false;
  };

  const handleFireDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (firePointerIdRef.current !== null) return;
    firePointerIdRef.current = e.pointerId;
    lastFirePosRef.current = { x: e.clientX, y: e.clientY };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    setFirePressed(true);
    onFireChange(true);
  };

  const handleFireMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (firePointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    const dx = e.clientX - lastFirePosRef.current.x;
    const dy = e.clientY - lastFirePosRef.current.y;
    lastFirePosRef.current = { x: e.clientX, y: e.clientY };
    onLookDelta(dx, dy);
  };

  const handleFireUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (firePointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    firePointerIdRef.current = null;
    setFirePressed(false);
    onFireChange(false);
  };

  const handleSprintTap = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    const next = !sprintLocked;
    setSprintLocked(next);
    onSprintChange(next);
  };

  const handleAimDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (settings.aimToggle) {
      if (!hud.isAiming) setSprintLocked(false);
      onAimToggle();
    } else {
      setSprintLocked(false);
      onAimChange(true);
    }
  };

  const handleAimUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (!settings.aimToggle) {
      onAimChange(false);
    }
  };

  const hpPct = Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100));
  const isLowHp = hud.hp <= 35;
  const isLowAmmo = hud.ammo <= Math.max(2, Math.floor(hud.magSize * 0.25));
  const canReload =
    !hud.isReloading &&
    hud.ammo < hud.magSize &&
    (hud.unlimitedAmmo || hud.reserveAmmo > 0);
  const isSniperScoped = hud.weaponId === 'sniper' && hud.isAiming && !hud.isReloading;
  const accuracy =
    hud.shotsFired > 0 ? Math.round((hud.shotsHit / hud.shotsFired) * 100) : 0;
  const opMeta = getOperatorMetadata(hud.operatorId);
  const AbilityIcon = ABILITY_ICONS[hud.operatorId];
  const isAbilityReady = hud.abilityPhase === 'ready';
  const isAbilityActive = hud.abilityPhase === 'active';
  const abilityProgressPct = isAbilityActive
    ? Math.round(
        (hud.abilityTimeRemaining / Math.max(0.1, hud.abilityDurationTotal)) * 100
      )
    : hud.abilityPhase === 'cooldown'
      ? Math.round(
          (1 - hud.abilityTimeRemaining / Math.max(0.1, hud.abilityCooldownTotal)) * 100
        )
      : 100;

  const ffaLeader = hud.scoreboard[0];
  const isBombPlanted = hud.bombStatus === 'planted' || hud.bombStatus === 'defusing';

  return (
    <div className="pointer-events-none fixed inset-0 z-20 select-none overflow-hidden">
      {/* Operator Active Ability Screen Overlays */}
      {screen === 'playing' && isAbilityActive && hud.operatorId === 'sentinel' && (
        <div
          style={{ boxShadow: 'inset 0 0 60px rgba(56, 189, 248, 0.35)' }}
          className="pointer-events-none fixed inset-0 z-10 border-2 border-sky-400/35"
        />
      )}
      {screen === 'playing' && isAbilityActive && hud.operatorId === 'ghost' && (
        <div
          style={{ boxShadow: 'inset 0 0 70px rgba(167, 139, 250, 0.34)' }}
          className="pointer-events-none fixed inset-0 z-10 border border-violet-400/30"
        />
      )}
      {screen === 'playing' && isAbilityActive && hud.operatorId === 'assault' && (
        <div
          style={{ boxShadow: 'inset 0 0 55px rgba(245, 158, 11, 0.28)' }}
          className="pointer-events-none fixed inset-0 z-10"
        />
      )}
      {screen === 'playing' && isAbilityActive && hud.operatorId === 'medic' && (
        <div
          style={{ boxShadow: 'inset 0 0 55px rgba(16, 185, 129, 0.3)' }}
          className="pointer-events-none fixed inset-0 z-10"
        />
      )}

      {/* Recon Active Enemy Radar Blips Strip */}
      {screen === 'playing' && isAbilityActive && hud.operatorId === 'recon' && (
        <div className="pointer-events-none fixed top-20 left-1/2 z-30 -translate-x-1/2 flex items-center gap-2 rounded-lg border border-cyan-400/45 bg-[#08101a]/90 px-3 py-1.5 text-[11px] text-cyan-200">
          <Radar className="h-3.5 w-3.5 text-cyan-400" />
          <span className="font-display font-bold tracking-wider">PULSO ATIVO:</span>
          {hud.reconBlips.length === 0 ? (
            <span className="text-slate-400">Nenhum inimigo próximo</span>
          ) : (
            <div className="flex items-center gap-2 font-mono-hud">
              {hud.reconBlips.slice(0, 4).map((b) => {
                const arrow = b.bearingDeg > 35 ? '→' : b.bearingDeg < -35 ? '←' : '↑';
                return (
                  <span key={b.id} className="text-cyan-300">
                    {arrow} {b.distance}m
                  </span>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Sniper Telescopic Scope Overlay */}
      {screen === 'playing' && isSniperScoped && (
        <div
          style={{
            background:
              'radial-gradient(circle at center, transparent 28%, rgba(5, 8, 14, 0.94) 44%)',
          }}
          className="pointer-events-none fixed inset-0 z-10 flex items-center justify-center"
        >
          <div className="relative flex h-[56vmin] w-[56vmin] items-center justify-center rounded-full border-2 border-slate-700/90">
            <div className="absolute inset-x-0 h-[1px] bg-slate-950/90" />
            <div className="absolute inset-x-8 h-[1px] bg-amber-300/60" />
            <div className="absolute inset-y-0 w-[1px] bg-slate-950/90" />
            <div className="absolute inset-y-8 w-[1px] bg-amber-300/60" />
            <div className="h-1.5 w-1.5 rounded-full bg-red-500 shadow" />
          </div>
        </div>
      )}

      {/* Damage Vignette Flash */}
      {hud.damageFlash > 0.01 && (
        <div
          style={{
            opacity: hud.damageFlash * 0.75,
            background:
              'radial-gradient(circle at center, transparent 42%, rgba(220, 38, 38, 0.75) 100%)',
          }}
          className="pointer-events-none fixed inset-0 z-10"
        />
      )}

      {/* Right-Side Camera Look Zone */}
      {screen === 'playing' && !hud.isPointerLocked && (
        <div
          ref={lookZoneRef}
          onPointerDown={handleLookMouseDown}
          onPointerMove={handleLookMouseMove}
          onPointerUp={handleLookMouseUp}
          onPointerCancel={handleLookMouseUp}
          onLostPointerCapture={handleLookMouseUp}
          style={{ backgroundColor: 'rgba(0, 0, 0, 0.001)' }}
          className="pointer-events-auto fixed top-0 right-0 bottom-0 left-[35%] z-10 touch-none"
          aria-label="Área de controle da câmera"
        />
      )}

      {/* Center Dynamic Tactical Crosshair & Hitmarker */}
      {screen === 'playing' && hud.playerRespawnTimer <= 0 && (
        <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center">
          {!isSniperScoped && (
            <div
              className={`relative flex items-center justify-center transition-opacity duration-100 ${
                hud.isAiming ? 'opacity-25' : 'opacity-95'
              }`}
            >
              <div className="h-1 w-1 rounded-full bg-amber-300 shadow" />
              <div
                style={{ transform: `translateY(-${hud.crosshairSpread}px)` }}
                className="absolute h-2.5 w-0.5 bg-white/90 shadow"
              />
              <div
                style={{ transform: `translateY(${hud.crosshairSpread}px)` }}
                className="absolute h-2.5 w-0.5 bg-white/90 shadow"
              />
              <div
                style={{ transform: `translateX(-${hud.crosshairSpread}px)` }}
                className="absolute h-0.5 w-2.5 bg-white/90 shadow"
              />
              <div
                style={{ transform: `translateX(${hud.crosshairSpread}px)` }}
                className="absolute h-0.5 w-2.5 bg-white/90 shadow"
              />
            </div>
          )}

          {hud.hitMarker !== 'none' && (
            <div className="absolute flex items-center justify-center">
              <div
                className={`h-6 w-0.5 rotate-45 ${
                  hud.hitMarker === 'head' ? 'bg-red-500' : 'bg-white'
                }`}
              />
              <div
                className={`absolute h-6 w-0.5 -rotate-45 ${
                  hud.hitMarker === 'head' ? 'bg-red-500' : 'bg-white'
                }`}
              />
            </div>
          )}

          {hud.isReloading && (
            <div className="absolute translate-y-12 flex flex-col items-center gap-1 rounded-md border border-white/15 bg-[#0b0f16]/88 px-3 py-1.5">
              <span className="font-display text-[11px] font-bold tracking-wider text-amber-400">
                RECARREGANDO
              </span>
              <div className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-800">
                <div
                  style={{ width: `${Math.round(hud.reloadProgress * 100)}%` }}
                  className="h-full bg-amber-400"
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Respawn Waiting Banner (for Deathmatch / Team Elimination / Training) */}
      {screen === 'playing' && hud.playerRespawnTimer > 0 && (
        <div className="pointer-events-none fixed inset-0 z-30 flex items-center justify-center bg-[#060910]/65">
          <div className="rounded-xl border border-red-500/45 bg-[#0d131d]/95 px-6 py-4 text-center">
            <p className="font-display text-xs font-bold tracking-widest text-red-400">
              OPERADOR ABATIDO
            </p>
            <p className="mt-1 font-display text-2xl font-bold text-white">
              RENASCENDO EM{' '}
              <span className="font-mono-hud text-amber-400">
                {hud.playerRespawnTimer.toFixed(1)}s
              </span>
            </p>
          </div>
        </div>
      )}

      {/* Search & Destroy Bomb Action Progress & Interactive Button */}
      {screen === 'playing' &&
        hud.modeId === 'search_destroy' &&
        (hud.canInteractBomb || hud.bombActionProgress > 0.02) && (
          <div className="pointer-events-auto fixed bottom-32 left-1/2 z-30 -translate-x-1/2 flex flex-col items-center gap-2">
            {hud.bombActionProgress > 0.02 && (
              <div className="w-48 rounded-lg border border-amber-400/50 bg-[#0b0f16]/92 px-3 py-2 text-center">
                <span className="font-display text-[11px] font-bold tracking-wider text-amber-300">
                  {hud.bombStatus === 'planting'
                    ? 'PLANTANDO CARGA C4...'
                    : 'DESARMANDO BOMBA...'}
                </span>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    style={{ width: `${Math.round(hud.bombActionProgress * 100)}%` }}
                    className={`h-full ${
                      hud.bombStatus === 'defusing' ? 'bg-sky-400' : 'bg-red-500'
                    }`}
                  />
                </div>
              </div>
            )}

            {hud.canInteractBomb && (
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onBombInteractChange(true);
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  onBombInteractChange(false);
                }}
                onPointerCancel={() => onBombInteractChange(false)}
                onPointerLeave={() => onBombInteractChange(false)}
                className={`flex min-h-[46px] items-center gap-2 rounded-xl border-2 px-5 py-2.5 font-display text-xs font-bold tracking-wider shadow-xl touch-none active:scale-95 ${
                  hud.bombInteractAction === 'defuse'
                    ? 'border-sky-300 bg-sky-500 text-slate-950'
                    : 'border-red-300 bg-red-600 text-white'
                }`}
              >
                <Bomb className="h-4 w-4" />
                {hud.bombInteractAction === 'defuse'
                  ? 'SEGURE P/ DESARMAR (F)'
                  : `SEGURE P/ PLANTAR NO PONTO ${hud.nearSiteLabel ?? 'A'} (F)`}
              </button>
            )}
          </div>
        )}

      {/* Top HUD Bar */}
      {screen === 'playing' && (
        <div className="pointer-events-none relative z-30 flex items-start justify-between gap-2 p-3 sm:p-4">
          {/* Top-Left: Health & Operator Info */}
          <div className="pointer-events-none flex flex-col gap-2">
            <div className="flex items-center gap-3 rounded-lg border border-white/12 bg-[#0b0f16]/82 px-3.5 py-2">
              <Heart
                className={`h-4 w-4 shrink-0 ${
                  isLowHp ? 'text-red-500 fill-red-500' : 'text-emerald-400 fill-emerald-400'
                }`}
              />
              <div className="flex flex-col gap-1">
                <div className="flex items-baseline gap-2">
                  <span
                    className={`font-mono-hud text-lg font-bold leading-none ${
                      isLowHp ? 'text-red-400' : 'text-white'
                    }`}
                  >
                    {hud.hp}
                  </span>
                  <span className="text-[11px] font-medium text-slate-400">
                    {isLowHp ? 'VIDA CRÍTICA' : 'VIDA'}
                  </span>
                </div>
                <div className="h-1.5 w-28 overflow-hidden rounded-full bg-slate-800">
                  <div
                    style={{ width: `${hpPct}%` }}
                    className={`h-full transition-[width] duration-150 ${
                      isLowHp ? 'bg-red-500' : 'bg-emerald-400'
                    }`}
                  />
                </div>
              </div>
            </div>

            <div className="hidden sm:flex flex-wrap items-center gap-2 rounded-lg border border-white/10 bg-[#0b0f16]/78 px-3 py-1.5 text-xs text-slate-300">
              <span style={{ color: opMeta.accentColor }} className="font-display font-bold">
                {hud.operatorName}
              </span>
              <span className="text-slate-600">·</span>
              <span className="font-display font-bold text-white">{hud.mapName}</span>
              <span className="text-slate-600">·</span>
              <span>
                ABATES <strong className="font-mono-hud text-amber-300">{hud.playerKills}</strong>
              </span>
              <span className="text-slate-600">·</span>
              <span>
                PREC <strong className="font-mono-hud text-white">{accuracy}%</strong>
              </span>
            </div>

            {isAbilityActive && hud.shieldHp > 0 && (
              <div className="flex items-center gap-2 self-start rounded-lg border border-sky-400/40 bg-[#081523]/85 px-3 py-1 text-xs text-sky-200">
                <Shield className="h-3.5 w-3.5 text-sky-400" />
                <span className="font-display font-bold">ESCUDO</span>
                <strong className="font-mono-hud text-white">{hud.shieldHp} HP</strong>
              </div>
            )}
          </div>

          {/* Top-Center: Mode Objective, Score & Clock */}
          <div className="pointer-events-auto flex flex-col items-center gap-1">
            {hud.modeId === 'deathmatch' && (
              <div className="flex items-center gap-3 rounded-lg border border-amber-500/35 bg-[#0b0f16]/88 px-3.5 py-1.5 text-xs">
                <span className="font-display font-bold text-amber-400">MATA-MATA</span>
                <span className="font-mono-hud text-sm font-bold text-white">
                  {formatClock(hud.matchTimeRemaining)}
                </span>
                <span className="text-slate-600">|</span>
                <span className="text-slate-300">
                  VOCÊ{' '}
                  <strong className="font-mono-hud text-amber-300">
                    {hud.playerKills}/{hud.killLimit}
                  </strong>
                </span>
                {ffaLeader && !ffaLeader.isPlayer && (
                  <span className="hidden md:inline text-slate-400">
                    LÍDER: {ffaLeader.name} ({ffaLeader.kills})
                  </span>
                )}
              </div>
            )}

            {hud.modeId === 'team_elimination' && (
              <div className="flex items-center gap-3 rounded-lg border border-white/15 bg-[#0b0f16]/88 px-4 py-1.5 text-xs">
                <span className="font-display font-bold text-sky-400">
                  AZUL <strong className="font-mono-hud text-base text-white">{hud.blueScore}</strong>
                </span>
                <div className="flex flex-col items-center px-1">
                  <span className="font-mono-hud text-sm font-bold text-amber-300">
                    {formatClock(hud.matchTimeRemaining)}
                  </span>
                  <span className="text-[9px] font-bold text-slate-400">META {hud.killLimit}</span>
                </div>
                <span className="font-display font-bold text-red-400">
                  <strong className="font-mono-hud text-base text-white">{hud.redScore}</strong> VERM
                </span>
              </div>
            )}

            {hud.modeId === 'training' && (
              <div className="flex items-center gap-2.5 rounded-lg border border-emerald-500/35 bg-[#0b0f16]/88 px-3.5 py-1.5 text-xs">
                <span className="font-display font-bold text-emerald-400">TREINO</span>
                <span className="font-mono-hud text-sm font-bold text-white">
                  {formatClock(hud.matchElapsed)}
                </span>
                <span className="text-slate-600">|</span>
                <span className="text-slate-300">
                  ALVOS <strong className="font-mono-hud text-white">{hud.trainingTargetsHit}</strong>
                </span>
                <span className="hidden sm:inline text-slate-300">
                  BOTS <strong className="font-mono-hud text-white">{hud.activeTargets}</strong>
                </span>
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={onFinishTraining}
                  className="ml-1 flex items-center gap-1 rounded bg-emerald-500 px-2 py-0.5 font-display text-[10px] font-bold text-slate-950 hover:bg-emerald-400"
                >
                  <CheckCircle2 className="h-3 w-3" />
                  CONCLUIR
                </button>
              </div>
            )}

            {hud.modeId === 'search_destroy' && (
              <div className="flex flex-col items-center gap-1">
                {isBombPlanted ? (
                  <div className="flex items-center gap-2.5 rounded-lg border border-red-500 bg-red-950/90 px-4 py-1.5 text-xs text-white">
                    <Bomb className="h-4 w-4 text-red-400" />
                    <span className="font-display font-bold tracking-wider">
                      BOMBA PLANTADA · PONTO {hud.bombSiteLabel}
                    </span>
                    <span className="font-mono-hud text-base font-bold text-amber-300">
                      {hud.bombTimerRemaining.toFixed(1)}s
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center gap-3 rounded-lg border border-white/15 bg-[#0b0f16]/88 px-3.5 py-1.5 text-xs">
                    <span className="font-display font-bold text-sky-400">
                      AZUL ({hud.blueAlive})
                    </span>
                    <span className="font-mono-hud text-sm font-bold text-amber-300">
                      {formatClock(hud.matchTimeRemaining)}
                    </span>
                    <span className="font-display font-bold text-red-400">
                      VERM ({hud.redAlive})
                    </span>
                    <span className="hidden sm:inline text-slate-400">
                      · {hud.searchPlayerRole === 'attack' ? 'ATAQUE (PLANTAR A/B)' : 'DEFESA (PROTEGER A/B)'}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Top-Right: Scoreboard, Restart, Fullscreen & Pause */}
          <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => setScoreboardOpen((prev) => !prev)}
              className={`flex h-10 items-center gap-1.5 rounded-lg border px-2.5 font-display text-xs font-bold tracking-wider transition-colors active:scale-95 ${
                scoreboardOpen
                  ? 'border-amber-400 bg-amber-500 text-slate-950'
                  : 'border-white/15 bg-[#0b0f16]/82 text-slate-200 hover:bg-slate-800'
              }`}
              aria-label="Abrir placar"
            >
              <ListOrdered className="h-3.5 w-3.5" />
              <span className="hidden md:inline">PLACAR</span>
            </button>
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={onRestart}
              className="flex h-10 items-center gap-1.5 rounded-lg border border-white/15 bg-[#0b0f16]/82 px-2.5 font-display text-xs font-bold tracking-wider text-slate-200 transition-colors hover:bg-slate-800 active:scale-95"
              aria-label="Reiniciar partida"
            >
              <RotateCcw className="h-3.5 w-3.5 text-amber-400" />
            </button>
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => void requestLandscapeFullscreen()}
              className="hidden sm:flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-[#0b0f16]/82 text-slate-200 transition-colors hover:bg-slate-800 active:scale-95"
              aria-label="Tela cheia horizontal"
            >
              <Maximize2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={onPause}
              className="flex h-10 items-center gap-1.5 rounded-lg border border-white/15 bg-[#0b0f16]/82 px-3 font-display text-xs font-bold tracking-wider text-slate-100 transition-colors hover:bg-slate-800 active:scale-95"
            >
              <Pause className="h-4 w-4 text-amber-400" />
              <span className="hidden sm:inline">PAUSAR</span>
            </button>
          </div>
        </div>
      )}

      {/* Live Scoreboard Overlay (TAB or PLACAR button) */}
      {screen === 'playing' && scoreboardOpen && (
        <div className="pointer-events-none fixed inset-x-0 top-16 z-30 flex justify-center px-4">
          <div className="w-full max-w-lg rounded-xl border border-white/15 bg-[#0b1019]/94 p-3 shadow-2xl">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-display font-bold tracking-wider text-amber-400">
                PLACAR · {hud.modeName}
              </span>
              <span className="text-slate-400">{hud.mapName}</span>
            </div>
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 font-display text-[10px] text-slate-400">
                <tr>
                  <th className="py-1">COMBATENTE</th>
                  <th className="py-1">TIME</th>
                  <th className="py-1 text-right">ABATES</th>
                  <th className="py-1 text-right">MORTES</th>
                  <th className="py-1 text-right">PTS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {hud.scoreboard.map((row) => (
                  <tr
                    key={row.id}
                    className={row.isPlayer ? 'text-amber-300 font-semibold' : 'text-slate-300'}
                  >
                    <td className="py-1 font-display">
                      {row.name} {!row.alive && <span className="text-[10px] text-red-400">(X)</span>}
                    </td>
                    <td className="py-1 text-[10px] font-bold">
                      {row.team === 'blue' ? (
                        <span className="text-sky-400">AZUL</span>
                      ) : row.team === 'red' ? (
                        <span className="text-red-400">VERM</span>
                      ) : (
                        <span className="text-amber-400">SOLO</span>
                      )}
                    </td>
                    <td className="py-1 text-right font-mono-hud">{row.kills}</td>
                    <td className="py-1 text-right font-mono-hud">{row.deaths}</td>
                    <td className="py-1 text-right font-mono-hud">{row.score}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Bottom Touch Controls, Weapon Switcher & Ammo HUD */}
      {screen === 'playing' && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex items-end justify-between px-4 pb-3 sm:px-6 sm:pb-4">
          {/* Bottom-Left: Sprint Button + Virtual Joystick */}
          <div className="pointer-events-none flex flex-col items-start gap-2.5">
            <button
              type="button"
              onPointerDown={handleSprintTap}
              className={`pointer-events-auto flex h-10 items-center gap-1.5 rounded-lg border px-3.5 font-display text-xs font-bold tracking-wider transition-colors touch-none ${
                sprintLocked || hud.isSprinting
                  ? 'border-amber-400 bg-amber-500 text-slate-950'
                  : 'border-white/20 bg-[#0b0f16]/78 text-slate-200'
              }`}
            >
              <Zap className="h-3.5 w-3.5" />
              CORRER
            </button>

            <div className="pointer-events-auto">
              <VirtualJoystick onChange={onJoystickMove} size={118} />
            </div>
          </div>

          {/* Bottom-Center: Weapon Switcher + Active Weapon & Ammo Counter */}
          <div className="pointer-events-none mb-0.5 flex flex-col items-center gap-1.5">
            <div className="pointer-events-auto flex items-center gap-1 rounded-lg border border-white/12 bg-[#0b0f16]/84 p-1">
              {hud.weaponSlots.map((slot, index) => {
                const isActive = slot.id === hud.weaponId;
                return (
                  <button
                    key={slot.id}
                    type="button"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onSwitchWeapon(slot.id);
                    }}
                    className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 font-display text-[11px] font-bold tracking-wider transition-colors touch-none whitespace-nowrap ${
                      isActive
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-300 hover:bg-slate-800/80'
                    }`}
                    aria-label={`Selecionar ${slot.shortLabel}`}
                  >
                    <span className="opacity-70">{index + 1}</span>
                    <span>{slot.shortLabel}</span>
                  </button>
                );
              })}
            </div>

            <div className="pointer-events-none flex items-center gap-3 rounded-lg border border-white/12 bg-[#0b0f16]/86 px-4 py-1.5">
              <span className="font-display text-xs font-bold tracking-wider text-amber-400">
                {hud.weaponName}
              </span>
              <span className="text-slate-600">|</span>
              <div className="flex items-baseline gap-1">
                <span
                  className={`font-mono-hud text-xl font-bold leading-none ${
                    hud.ammo === 0
                      ? 'text-red-400'
                      : isLowAmmo
                        ? 'text-amber-400'
                        : 'text-white'
                  }`}
                >
                  {String(hud.ammo).padStart(2, '0')}
                </span>
                <span className="font-mono-hud text-xs text-slate-400">
                  / {hud.unlimitedAmmo ? '∞' : hud.reserveAmmo}
                </span>
              </div>
            </div>
          </div>

          {/* Bottom-Right: Special Ability, Jump, Aim, Reload, Fire */}
          <div className="pointer-events-none relative flex items-end gap-2.5 sm:gap-3">
            <div className="pointer-events-none flex flex-col items-center gap-1">
              <button
                type="button"
                disabled={!isAbilityReady}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  if (isAbilityReady) onActivateAbility();
                }}
                style={{
                  borderColor:
                    isAbilityReady || isAbilityActive
                      ? opMeta.accentColor
                      : 'rgba(148, 163, 184, 0.22)',
                  backgroundColor: isAbilityActive
                    ? opMeta.accentColor
                    : isAbilityReady
                      ? 'rgba(11, 15, 22, 0.88)'
                      : 'rgba(11, 15, 22, 0.65)',
                }}
                className={`pointer-events-auto relative flex h-14 w-14 flex-col items-center justify-center overflow-hidden rounded-xl border-2 touch-none transition-transform active:scale-95 ${
                  isAbilityActive
                    ? 'text-slate-950'
                    : isAbilityReady
                      ? 'text-white'
                      : 'cursor-not-allowed text-slate-400'
                }`}
                aria-label={`Habilidade ${hud.abilityName}`}
              >
                {!isAbilityActive && (
                  <div
                    style={{
                      height: `${abilityProgressPct}%`,
                      backgroundColor: isAbilityReady
                        ? `${opMeta.accentColor}26`
                        : 'rgba(148, 163, 184, 0.14)',
                    }}
                    className="pointer-events-none absolute inset-x-0 bottom-0"
                  />
                )}
                <AbilityIcon className="relative h-4 w-4" />
                <span className="relative mt-0.5 font-mono-hud text-[10px] font-bold leading-none">
                  {isAbilityReady ? 'PRONTO' : `${hud.abilityTimeRemaining.toFixed(1)}s`}
                </span>
              </button>
              <span className="pointer-events-none rounded bg-[#0b0f16]/80 px-1.5 py-0.5 font-display text-[9px] font-bold tracking-wider text-slate-300">
                {opMeta.abilityShortLabel}
              </span>
            </div>

            <div className="pointer-events-none flex flex-col items-end gap-2.5">
              <button
                type="button"
                onPointerDown={handleAimDown}
                onPointerUp={handleAimUp}
                onPointerCancel={handleAimUp}
                className={`pointer-events-auto flex h-13 w-13 flex-col items-center justify-center rounded-full border touch-none transition-colors active:scale-95 ${
                  hud.isAiming
                    ? 'border-amber-400 bg-amber-500 text-slate-950'
                    : 'border-white/25 bg-[#0b0f16]/78 text-slate-100'
                }`}
                aria-label="Mirar"
              >
                <Crosshair className="h-5 w-5" />
                <span className="text-[9px] font-bold tracking-wider">MIRAR</span>
              </button>

              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  if (canReload) onReload();
                }}
                className={`pointer-events-auto relative flex h-13 w-13 flex-col items-center justify-center overflow-hidden rounded-full border touch-none transition-colors active:scale-95 ${
                  canReload
                    ? 'border-white/30 bg-[#0b0f16]/82 text-slate-100'
                    : 'border-white/10 bg-[#0b0f16]/50 text-slate-500'
                }`}
                aria-label="Recarregar"
              >
                {hud.isReloading && (
                  <div
                    style={{ height: `${Math.round(hud.reloadProgress * 100)}%` }}
                    className="pointer-events-none absolute inset-x-0 bottom-0 bg-amber-500/35"
                  />
                )}
                <RotateCcw className={`relative h-4 w-4 ${canReload ? 'text-amber-400' : 'text-slate-500'}`} />
                <span className="relative mt-0.5 text-[9px] font-bold tracking-wider">REC</span>
              </button>
            </div>

            <div className="pointer-events-none flex flex-col items-center gap-2.5">
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onJump();
                }}
                className="pointer-events-auto flex h-12 w-12 flex-col items-center justify-center rounded-full border border-white/25 bg-[#0b0f16]/78 text-slate-100 touch-none transition-colors active:scale-95"
                aria-label="Pular"
              >
                <ArrowUp className="h-4 w-4" />
                <span className="text-[9px] font-bold">PULAR</span>
              </button>

              <button
                type="button"
                onPointerDown={handleFireDown}
                onPointerMove={handleFireMove}
                onPointerUp={handleFireUp}
                onPointerCancel={handleFireUp}
                onLostPointerCapture={handleFireUp}
                className={`pointer-events-auto flex h-20 w-20 flex-col items-center justify-center rounded-full border-2 shadow-xl touch-none transition-transform ${
                  firePressed
                    ? 'scale-95 border-amber-200 bg-red-600 text-white'
                    : hud.ammo === 0
                      ? 'border-slate-600 bg-slate-800/90 text-slate-400'
                      : 'border-amber-400/80 bg-amber-500/90 text-slate-950'
                }`}
                aria-label="Atirar"
              >
                <Crosshair className="h-7 w-7" />
                <span className="font-display text-[11px] font-bold tracking-wider">ATIRAR</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pause Overlay */}
      {screen === 'paused' && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-[#070a10]/82 p-4 overflow-y-auto">
          <div className="w-full max-w-sm rounded-xl border border-slate-700 bg-[#101620] p-6 text-center shadow-2xl">
            <span className="font-display text-[11px] font-bold tracking-widest text-amber-400">
              {hud.modeName}
            </span>
            <h2 className="mt-0.5 font-display text-2xl font-bold tracking-wider text-white">
              PARTIDA PAUSADA
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              {hud.operatorName} · {hud.mapName} · {hud.playerKills} abates · {accuracy}% precisão
            </p>

            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={onResume}
                className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg bg-amber-500 px-5 py-2 font-display text-sm font-bold tracking-wider text-slate-950 hover:bg-amber-400"
              >
                <Play className="h-4 w-4 fill-current" />
                CONTINUAR
              </button>
              {hud.modeId === 'training' && (
                <button
                  type="button"
                  onClick={onFinishTraining}
                  className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg border border-emerald-500/50 bg-emerald-500/15 px-5 py-2 font-display text-sm font-bold tracking-wider text-emerald-300 hover:bg-emerald-500/25"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  CONCLUIR TREINAMENTO
                </button>
              )}
              <button
                type="button"
                onClick={onRestart}
                className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-800/80 px-5 py-2 font-display text-xs font-semibold tracking-wider text-slate-100 hover:bg-slate-700"
              >
                <RotateCcw className="h-4 w-4" />
                REINICIAR PARTIDA
              </button>
              <button
                type="button"
                onClick={onOpenModeSelect}
                className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-800/80 px-5 py-2 font-display text-xs font-semibold tracking-wider text-slate-100 hover:bg-slate-700"
              >
                <SlidersHorizontal className="h-4 w-4 text-amber-400" />
                TROCAR MODO
              </button>
              <button
                type="button"
                onClick={onOpenOperatorSelect}
                className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-800/80 px-5 py-2 font-display text-xs font-semibold tracking-wider text-slate-100 hover:bg-slate-700"
              >
                <UserCheck className="h-4 w-4 text-amber-400" />
                TROCAR OPERADOR
              </button>
              <button
                type="button"
                onClick={onOpenMapSelect}
                className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-800/80 px-5 py-2 font-display text-xs font-semibold tracking-wider text-slate-100 hover:bg-slate-700"
              >
                <Map className="h-4 w-4 text-amber-400" />
                TROCAR MAPA
              </button>
              <button
                type="button"
                onClick={onOpenSettings}
                className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-800/80 px-5 py-2 font-display text-xs font-semibold tracking-wider text-slate-100 hover:bg-slate-700"
              >
                <Settings className="h-4 w-4 text-amber-400" />
                CONFIGURAÇÕES
              </button>
              <button
                type="button"
                onClick={onExitToMenu}
                className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg border border-slate-800 px-5 py-2 font-display text-xs font-medium tracking-wider text-slate-300 hover:bg-slate-800/70"
              >
                <Home className="h-4 w-4" />
                MENU INICIAL
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
