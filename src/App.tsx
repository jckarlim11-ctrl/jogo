import { Component, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { GameHUD } from './components/GameHUD';
import { MainMenu } from './components/MainMenu';
import { MapSelectScreen } from './components/MapSelectScreen';
import { MatchIntroOverlay } from './components/MatchIntroOverlay';
import { MatchResultsScreen } from './components/MatchResultsScreen';
import { MixamoPreviewModal } from './components/MixamoPreviewModal';
import { ModeSelectScreen } from './components/ModeSelectScreen';
import { OperatorSelectScreen } from './components/OperatorSelectScreen';
import { OrientationGuard, requestLandscapeFullscreen } from './components/OrientationGuard';
import { SettingsModal } from './components/SettingsModal';
import { WeaponShowcaseModal } from './components/WeaponShowcaseModal';
import { getDriveSessionCache } from './game/character';
import { FPSGameEngine } from './game/FPSGameEngine';
import { getMapMetadata, MAP_CATALOG } from './game/maps/mapCatalog';
import { createDefaultMatchConfig, getModeMetadata, MODE_CATALOG } from './game/modes/modeCatalog';
import { getOperatorMetadata, OPERATOR_CATALOG } from './game/operators/operatorCatalog';
import {
  DEFAULT_MATCH_CONFIG,
  DEFAULT_SETTINGS,
  type GameModeId,
  type GameScreen,
  type GameSettings,
  type HUDState,
  type MapId,
  type MatchConfig,
  type MatchResultSummary,
  type OperatorId,
} from './types/game';

const SETTINGS_STORAGE_KEY = 'karlim_tactical_settings_v3';

const initialMapMeta = getMapMetadata(DEFAULT_SETTINGS.selectedMapId);
const initialOpMeta = getOperatorMetadata(DEFAULT_SETTINGS.selectedOperatorId);
const initialModeMeta = getModeMetadata(DEFAULT_SETTINGS.selectedModeId);

const INITIAL_HUD: HUDState = {
  hp: 100,
  maxHp: 100,
  mapId: initialMapMeta.id,
  mapName: initialMapMeta.name,
  operatorId: initialOpMeta.id,
  operatorName: initialOpMeta.name,
  abilityName: initialOpMeta.abilityName,
  abilityPhase: 'ready',
  abilityTimeRemaining: 0,
  abilityDurationTotal: initialOpMeta.durationSec,
  abilityCooldownTotal: initialOpMeta.cooldownSec,
  shieldHp: 0,
  shieldMaxHp: 65,
  reconBlips: [],
  weaponId: 'rifle',
  weaponName: 'M4 TÁTICO',
  ammo: 30,
  magSize: 30,
  reserveAmmo: 150,
  unlimitedAmmo: false,
  weaponSlots: [
    { id: 'rifle', shortLabel: 'RIFLE', ammo: 30, reserve: 150 },
    { id: 'pistol', shortLabel: 'PISTOLA', ammo: 15, reserve: 75 },
    { id: 'sniper', shortLabel: 'SNIPER', ammo: 5, reserve: 25 },
  ],
  isReloading: false,
  reloadProgress: 0,
  isAiming: false,
  isSprinting: false,
  isMoving: false,
  isGrounded: true,
  crosshairSpread: 12,
  hitMarker: 'none',
  damageFlash: 0,
  targetsEliminated: 0,
  activeTargets: 9,
  totalTargets: 9,
  difficulty: DEFAULT_SETTINGS.difficulty,
  score: 0,
  wave: 1,
  shotsFired: 0,
  shotsHit: 0,
  isPointerLocked: false,

  modeId: initialModeMeta.id,
  modeName: initialModeMeta.name,
  playerTeam: 'ffa',
  searchPlayerRole: 'attack',
  matchTimeRemaining: DEFAULT_MATCH_CONFIG.timeLimitSec,
  matchElapsed: 0,
  killLimit: DEFAULT_MATCH_CONFIG.killLimit,
  blueScore: 0,
  redScore: 0,
  blueAlive: 1,
  redAlive: 0,
  playerKills: 0,
  playerDeaths: 0,
  playerRespawnTimer: 0,
  trainingTargetsHit: 0,
  bombStatus: 'idle',
  bombSiteLabel: null,
  bombTimerRemaining: 0,
  bombActionProgress: 0,
  canInteractBomb: false,
  bombInteractAction: null,
  nearSiteLabel: null,
  scoreboard: [],
};

function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } as GameSettings;
    if (!MAP_CATALOG.some((m) => m.id === parsed.selectedMapId)) {
      parsed.selectedMapId = DEFAULT_SETTINGS.selectedMapId;
    }
    if (!OPERATOR_CATALOG.some((op) => op.id === parsed.selectedOperatorId)) {
      parsed.selectedOperatorId = DEFAULT_SETTINGS.selectedOperatorId;
    }
    if (!MODE_CATALOG.some((md) => md.id === parsed.selectedModeId)) {
      parsed.selectedModeId = DEFAULT_SETTINGS.selectedModeId;
    }
    const rawQuality = (parsed as { graphicsQuality?: string }).graphicsQuality;
    if (rawQuality === 'mobile') {
      parsed.graphicsQuality = 'medium';
    } else if (rawQuality !== 'low' && rawQuality !== 'medium' && rawQuality !== 'high') {
      parsed.graphicsQuality = DEFAULT_SETTINGS.graphicsQuality;
    }
    parsed.matchConfig = {
      ...createDefaultMatchConfig(parsed.selectedModeId),
      ...(parsed.matchConfig ?? {}),
      modeId: parsed.selectedModeId,
    };
    return parsed;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

interface ModelPreviewErrorBoundaryProps {
  onClose: () => void;
  children: ReactNode;
}

interface ModelPreviewErrorBoundaryState {
  errorMessage: string | null;
}

class ModelPreviewErrorBoundary extends Component<
  ModelPreviewErrorBoundaryProps,
  ModelPreviewErrorBoundaryState
> {
  state: ModelPreviewErrorBoundaryState = { errorMessage: null };

  static getDerivedStateFromError(error: Error): ModelPreviewErrorBoundaryState {
    return {
      errorMessage: error?.message || 'Erro inesperado ao inicializar a pré-visualização 3D.',
    };
  }

  render() {
    if (this.state.errorMessage) {
      return (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#070b12]/96 p-6 text-center">
          <div className="max-w-md rounded-xl border border-rose-500/45 bg-[#101622] p-6 shadow-2xl">
            <h2 className="font-display text-lg font-bold text-rose-300">
              Falha no Ambiente de Teste 3D
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              {this.state.errorMessage}
            </p>
            <p className="mt-2 text-[11px] text-slate-400">
              O jogo principal e os sistemas de combate permanecem preservados.
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ errorMessage: null });
                this.props.onClose();
              }}
              className="mt-4 rounded-lg bg-amber-500 px-4 py-2 font-display text-xs font-bold tracking-wider text-slate-950 hover:bg-amber-400"
            >
              FECHAR E VOLTAR AO JOGO
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const canvasContainerRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<FPSGameEngine | null>(null);

  const [screen, setScreen] = useState<GameScreen>('menu');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [weaponShowcaseOpen, setWeaponShowcaseOpen] = useState(false);
  const [mixamoPreviewOpen, setMixamoPreviewOpen] = useState(false);
  const [settings, setSettings] = useState<GameSettings>(loadSettings);
  const [hud, setHud] = useState<HUDState>(INITIAL_HUD);
  const [matchResult, setMatchResult] = useState<MatchResultSummary | null>(null);
  const [contextLost, setContextLost] = useState(false);

  // Initialize Three.js WebGL Engine once in dedicated isolated ref container
  useEffect(() => {
    const container = canvasContainerRef.current;
    if (!container) return;

    const engine = new FPSGameEngine(container, settings, {
      onHudUpdate: (nextHud) => setHud(nextHud),
      onMatchEnd: (summary) => {
        setMatchResult(summary);
        setScreen('results');
      },
      onPauseRequested: () => {
        engine.setPaused(true);
        setScreen('paused');
      },
      onContextLost: (lost) => setContextLost(lost),
    });

    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Suspend background game WebGL loop while 3D preview or arsenal showcase uses its own WebGL context
  useEffect(() => {
    engineRef.current?.setRenderSuspended(mixamoPreviewOpen || weaponShowcaseOpen);
  }, [mixamoPreviewOpen, weaponShowcaseOpen]);

  const persistSettings = useCallback((next: GameSettings) => {
    setSettings(next);
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const handleSettingsChange = useCallback(
    (next: GameSettings) => {
      persistSettings(next);
      engineRef.current?.updateSettings(next);
    },
    [persistSettings]
  );

  const handleSelectMode = useCallback(
    (modeId: GameModeId) => {
      const nextConfig = createDefaultMatchConfig(modeId);
      const next: GameSettings = {
        ...settings,
        selectedModeId: modeId,
        matchConfig: nextConfig,
      };
      persistSettings(next);
      engineRef.current?.setMatchConfig(nextConfig);
    },
    [settings, persistSettings]
  );

  const handleUpdateMatchConfig = useCallback(
    (matchConfig: MatchConfig) => {
      const next: GameSettings = {
        ...settings,
        selectedModeId: matchConfig.modeId,
        matchConfig,
      };
      persistSettings(next);
      engineRef.current?.setMatchConfig(matchConfig);
    },
    [settings, persistSettings]
  );

  const handleSelectMap = useCallback(
    (mapId: MapId) => {
      const next: GameSettings = { ...settings, selectedMapId: mapId };
      handleSettingsChange(next);
      engineRef.current?.loadMap(mapId);
    },
    [settings, handleSettingsChange]
  );

  const handleSelectOperator = useCallback(
    (operatorId: OperatorId) => {
      const next: GameSettings = { ...settings, selectedOperatorId: operatorId };
      handleSettingsChange(next);
      engineRef.current?.setOperator(operatorId);
    },
    [settings, handleSettingsChange]
  );

  const prepareAndOpenIntroOrPlay = useCallback(
    (opts?: { mapId?: MapId; operatorId?: OperatorId; skipIntro?: boolean }) => {
      void requestLandscapeFullscreen();
      let nextSettings = settings;
      let changed = false;

      if (opts?.operatorId && opts.operatorId !== settings.selectedOperatorId) {
        nextSettings = { ...nextSettings, selectedOperatorId: opts.operatorId };
        engineRef.current?.setOperator(opts.operatorId);
        changed = true;
      }

      if (opts?.mapId && opts.mapId !== settings.selectedMapId) {
        nextSettings = { ...nextSettings, selectedMapId: opts.mapId };
        engineRef.current?.loadMap(opts.mapId);
        changed = true;
      } else {
        engineRef.current?.resetMatch();
      }

      if (changed) {
        persistSettings(nextSettings);
        engineRef.current?.updateSettings(nextSettings);
      }

      if (engineRef.current && !engineRef.current.getMixamoImportReport().mounted) {
        void engineRef.current.syncMixamoFromSessionCacheAsync();
      }

      setMatchResult(null);
      if (opts?.skipIntro) {
        engineRef.current?.setPaused(false);
        setScreen('playing');
      } else {
        engineRef.current?.setPaused(true);
        setScreen('matchIntro');
      }
    },
    [settings, persistSettings]
  );

  const handleStartFromIntro = useCallback(() => {
    void requestLandscapeFullscreen();
    if (engineRef.current && !engineRef.current.getMixamoImportReport().mounted) {
      void engineRef.current.syncMixamoFromSessionCacheAsync();
    }
    engineRef.current?.resetMatch();
    engineRef.current?.setPaused(false);
    setScreen('playing');
  }, []);

  const handlePause = useCallback(() => {
    engineRef.current?.setPaused(true);
    setScreen('paused');
  }, []);

  const handleResume = useCallback(() => {
    void requestLandscapeFullscreen();
    engineRef.current?.setPaused(false);
    setScreen('playing');
  }, []);

  const handleRestart = useCallback(() => {
    void requestLandscapeFullscreen();
    setMatchResult(null);
    engineRef.current?.restartMatch();
    setScreen('playing');
  }, []);

  const handleOpenModeSelect = useCallback(() => {
    engineRef.current?.setPaused(true);
    setScreen('modeSelect');
  }, []);

  const handleOpenMapSelect = useCallback(() => {
    engineRef.current?.setPaused(true);
    setScreen('mapSelect');
  }, []);

  const handleOpenOperatorSelect = useCallback(() => {
    engineRef.current?.setPaused(true);
    setScreen('operatorSelect');
  }, []);

  const handleExitToMenu = useCallback(() => {
    engineRef.current?.setPaused(true);
    engineRef.current?.resetMatch();
    setMatchResult(null);
    setScreen('menu');
  }, []);

  const showHud = screen === 'playing' || screen === 'paused';

  return (
    <main className="relative h-full w-full overflow-hidden bg-[#0b0f16]">
      {/* Dedicated Three.js WebGL Viewport */}
      <div
        ref={canvasContainerRef}
        className="absolute inset-0 h-full w-full"
        aria-label="Campo de batalha 3D KARLIM TACTICAL"
      />

      {/* WebGL Context Loss Safety Overlay */}
      {contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b0f16]/95 p-6 text-center">
          <div className="max-w-sm rounded-xl border border-slate-700 bg-[#101620] p-6">
            <h2 className="font-display text-lg font-bold text-white">
              Contexto Gráfico Suspenso
            </h2>
            <p className="mt-2 text-xs text-slate-400">
              O renderizador WebGL está sendo restaurado pelo dispositivo.
            </p>
          </div>
        </div>
      )}

      {/* Main Menu */}
      {screen === 'menu' && (
        <MainMenu
          difficulty={settings.difficulty}
          selectedModeId={settings.selectedModeId}
          selectedMapId={settings.selectedMapId}
          selectedOperatorId={settings.selectedOperatorId}
          onSelectDifficulty={(difficulty) =>
            handleSettingsChange({ ...settings, difficulty })
          }
          onPlay={() => prepareAndOpenIntroOrPlay()}
          onOpenModeSelect={handleOpenModeSelect}
          onOpenOperatorSelect={handleOpenOperatorSelect}
          onOpenMapSelect={handleOpenMapSelect}
          onOpenWeaponShowcase={() => setWeaponShowcaseOpen(true)}
          onOpenMixamoPreview={() => setMixamoPreviewOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      )}

      {/* Mode Selection & Match Configuration Hub */}
      {screen === 'modeSelect' && (
        <ModeSelectScreen
          selectedModeId={settings.selectedModeId}
          matchConfig={settings.matchConfig}
          difficulty={settings.difficulty}
          selectedMapId={settings.selectedMapId}
          selectedOperatorId={settings.selectedOperatorId}
          onSelectMode={handleSelectMode}
          onUpdateMatchConfig={handleUpdateMatchConfig}
          onSelectDifficulty={(difficulty) =>
            handleSettingsChange({ ...settings, difficulty })
          }
          onOpenMapSelect={handleOpenMapSelect}
          onOpenOperatorSelect={handleOpenOperatorSelect}
          onStartMatch={() => prepareAndOpenIntroOrPlay({ skipIntro: true })}
          onBackToMenu={handleExitToMenu}
        />
      )}

      {/* Operator Selection Screen (Live 3D Models) */}
      {screen === 'operatorSelect' && (
        <OperatorSelectScreen
          selectedOperatorId={settings.selectedOperatorId}
          onSelectOperator={handleSelectOperator}
          onConfirmAndPlay={(operatorId) =>
            prepareAndOpenIntroOrPlay({ operatorId, skipIntro: true })
          }
          onConfirmAndMapSelect={(operatorId) => {
            handleSelectOperator(operatorId);
            setScreen('mapSelect');
          }}
          onBackToMenu={handleExitToMenu}
        />
      )}

      {/* Map Selection Screen */}
      {screen === 'mapSelect' && (
        <MapSelectScreen
          selectedMapId={settings.selectedMapId}
          onSelectMap={handleSelectMap}
          onPlay={(mapId) => prepareAndOpenIntroOrPlay({ mapId, skipIntro: true })}
          onBackToMenu={handleExitToMenu}
        />
      )}

      {/* Pre-Match Briefing Overlay */}
      {screen === 'matchIntro' && (
        <MatchIntroOverlay
          matchConfig={settings.matchConfig}
          difficulty={settings.difficulty}
          selectedMapId={settings.selectedMapId}
          selectedOperatorId={settings.selectedOperatorId}
          onStartNow={handleStartFromIntro}
          onOpenModeSelect={handleOpenModeSelect}
          onBackToMenu={handleExitToMenu}
        />
      )}

      {/* Active Gameplay HUD & Pause Overlays */}
      {showHud && (
        <GameHUD
          screen={screen}
          hud={hud}
          settings={settings}
          onJoystickMove={(x, y) => engineRef.current?.setJoystickVector(x, y)}
          onLookDelta={(dx, dy) => engineRef.current?.addLookDelta(dx, dy)}
          onFireChange={(f) => engineRef.current?.setFiring(f)}
          onAimChange={(a) => engineRef.current?.setAiming(a)}
          onAimToggle={() => engineRef.current?.toggleAiming()}
          onSprintChange={(s) => engineRef.current?.setSprint(s)}
          onJump={() => engineRef.current?.requestJump()}
          onReload={() => engineRef.current?.requestReload()}
          onSwitchWeapon={(w) => engineRef.current?.switchWeapon(w)}
          onActivateAbility={() => engineRef.current?.activateAbility()}
          onBombInteractChange={(active) => engineRef.current?.setBombInteract(active)}
          onFinishTraining={() => engineRef.current?.finishMatchManually()}
          onPause={handlePause}
          onResume={handleResume}
          onRestart={handleRestart}
          onOpenModeSelect={handleOpenModeSelect}
          onOpenMapSelect={handleOpenMapSelect}
          onOpenOperatorSelect={handleOpenOperatorSelect}
          onOpenSettings={() => setSettingsOpen(true)}
          onExitToMenu={handleExitToMenu}
        />
      )}

      {/* Post-Match Results Screen */}
      {screen === 'results' && matchResult && (
        <MatchResultsScreen
          summary={matchResult}
          onPlayAgain={handleRestart}
          onOpenModeSelect={handleOpenModeSelect}
          onExitToMenu={handleExitToMenu}
        />
      )}

      {/* Settings Modal */}
      {settingsOpen && (
        <SettingsModal
          settings={settings}
          onChange={handleSettingsChange}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {/* 3D Weapon Arsenal Showcase Modal */}
      {weaponShowcaseOpen && (
        <WeaponShowcaseModal onClose={() => setWeaponShowcaseOpen(false)} />
      )}

      {/* Out-of-match Mixamo FBX / GLB / GLTF & Google Drive 3D Preview & Validation Modal */}
      {mixamoPreviewOpen && (
        <ModelPreviewErrorBoundary onClose={() => setMixamoPreviewOpen(false)}>
          <MixamoPreviewModal
            onClose={() => {
              setMixamoPreviewOpen(false);
              const cached = getDriveSessionCache();
              if (cached.appliedToMatch && cached.downloadedIdleBuffer) {
                void engineRef.current?.syncMixamoFromSessionCacheAsync();
              }
            }}
            onApplyToGame={async (idleBuf, animBufs, fileName) => {
              if (!engineRef.current) return false;
              const report = await engineRef.current.loadPlayerCharacterFromBuffersAsync(
                idleBuf,
                animBufs,
                { fileName }
              );
              return Boolean(report?.mounted);
            }}
            onFallbackToProvisional={() => {
              engineRef.current?.activateProvisionalFallback(
                'Fallback manual selecionado pelo jogador.'
              );
            }}
          />
        </ModelPreviewErrorBoundary>
      )}

      {/* Mandatory Horizontal Orientation Guard during gameplay */}
      <OrientationGuard active={screen === 'playing'} />
    </main>
  );
}
