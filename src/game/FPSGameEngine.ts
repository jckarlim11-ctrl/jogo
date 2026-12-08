import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import type {
  AABBCollider,
  BombStatus,
  GameModeId,
  GameSettings,
  GraphicsQuality,
  HitboxUserData,
  HUDState,
  MapBuildResult,
  MapId,
  MatchConfig,
  MatchResultSummary,
  OperatorId,
  ScoreboardEntry,
  TeamSide,
  WeaponId,
} from '../types/game';
import { BotManager } from './bots';
import {
  FirstPersonCharacterRig,
  MIXAMO_DEFAULT_FOLDER_LAYOUT,
  MixamoFBXLoader,
  checkMixamoFilesAvailable,
  createDefaultMixamoAssetsSpec,
  getDriveSessionCache,
  type CharacterAnimState,
  type MixamoCharacterAssetsSpec,
  type MixamoImportReport,
  type PlayerAnimationInput,
  type PlayerModelStatus,
} from './character';
import { buildMapById } from './maps';
import { BombObjectiveManager } from './modes/BombObjectiveManager';
import { getMapObjectivesSpec } from './modes/mapObjectives';
import { createDefaultMatchConfig, getModeMetadata } from './modes/modeCatalog';
import { TrainingTargetsManager } from './modes/TrainingTargetsManager';
import { OperatorAbilitySystem } from './operators/AbilitySystem';
import { getOperatorMetadata } from './operators/operatorCatalog';
import { EffectsManager } from './particles';
import { soundEngine } from './sound';
import { createProceduralTextures, type ProceduralTextureSet } from './textures';
import { WeaponViewmodelManager } from './weaponModel';
import { WEAPON_CONFIGS, WEAPON_ORDER } from './weapons';

const PLAYER_RADIUS = 0.42;
const EYE_HEIGHT = 1.72;
const GRAVITY = 19.5;
const JUMP_SPEED = 6.9;
const WALK_SPEED = 5.4;
const SPRINT_SPEED = 8.4;
const ADS_SPEED = 3.4;
const PLAYER_RESPAWN_DELAY = 3.0;

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export interface EngineCallbacks {
  onHudUpdate: (hud: HUDState) => void;
  onMatchEnd: (summary: MatchResultSummary) => void;
  onPauseRequested: () => void;
  onContextLost: (lost: boolean) => void;
}

interface WeaponRuntimeAmmo {
  ammo: number;
  reserve: number;
}

export class FPSGameEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private settings: GameSettings;

  private isSoftwareGl: boolean;
  private useShadows: boolean;
  private usePostProcessing = false;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private envRT: THREE.WebGLRenderTarget;

  private textures: ProceduralTextureSet;
  private map: MapBuildResult;
  private weaponView: WeaponViewmodelManager;
  private mixamoLoader: MixamoFBXLoader;
  private playerCharacterRig: FirstPersonCharacterRig;
  private playerModelMode: 'mixamo' | 'fallback' = 'fallback';
  private playerFallbackReason: string | null = 'Aguardando modelo IDLE.fbx do Mixamo';
  private useMixamoPreferred = true;
  private abilities: OperatorAbilitySystem;
  private bots: BotManager;
  private trainingTargets: TrainingTargetsManager;
  private bombObjective: BombObjectiveManager;
  private effects: EffectsManager;

  // Match Mode Config & Lifecycle State
  private matchConfig: MatchConfig;
  private matchEnded = false;
  private matchElapsed = 0;
  private matchTimeRemaining = 0;
  private playerTeam: TeamSide = 'ffa';
  private playerAlive = true;
  private playerRespawnTimer = 0;
  private playerKills = 0;
  private playerDeaths = 0;
  private trainingTargetsHit = 0;
  private bombInteractHeld = false;
  private bombStatus: BombStatus = 'idle';
  private bombSiteLabel: 'A' | 'B' | null = null;
  private bombTimerRemaining = 0;
  private bombActionProgress = 0;
  private canInteractBomb = false;
  private bombInteractAction: 'plant' | 'defuse' | null = null;
  private nearSiteLabel: 'A' | 'B' | null = null;

  // Player state
  private playerPos = new THREE.Vector3(0, EYE_HEIGHT, 25);
  private velocityY = 0;
  private isGrounded = true;
  private yaw = 0;
  private pitch = 0;
  private recoilPitchOffset = 0;
  private cameraShake = 0;
  private footstepTimer = 0;
  private healCarry = 0;
  private assaultBoostActive = false;

  // Combat & Weapon state
  private hp = 100;
  private maxHp = 100;
  private activeWeaponId: WeaponId = 'rifle';
  private weaponAmmo: Record<WeaponId, WeaponRuntimeAmmo> = {
    rifle: { ammo: WEAPON_CONFIGS.rifle.magSize, reserve: WEAPON_CONFIGS.rifle.initialReserve },
    pistol: { ammo: WEAPON_CONFIGS.pistol.magSize, reserve: WEAPON_CONFIGS.pistol.initialReserve },
    sniper: { ammo: WEAPON_CONFIGS.sniper.magSize, reserve: WEAPON_CONFIGS.sniper.initialReserve },
  };
  private isReloading = false;
  private reloadTimer = 0;
  private fireCooldown = 0;
  private emptyClickCooldown = 0;
  private semiAutoConsumed = false;
  private hitMarker: 'none' | 'body' | 'head' = 'none';
  private hitMarkerTimer = 0;
  private damageFlash = 0;
  private score = 0;
  private targetsEliminated = 0;
  private wave = 1;
  private shotsFired = 0;
  private shotsHit = 0;

  // Input state (merged touch + keyboard)
  private touchMoveX = 0;
  private touchMoveY = 0;
  private touchSprint = false;
  private touchFiring = false;
  private touchAiming = false;
  private keys: Record<string, boolean> = {};
  private mouseFiring = false;
  private mouseAiming = false;
  private isPointerLocked = false;

  private isPaused = true;
  private isRenderSuspended = false;
  private isDisposed = false;
  private clock = new THREE.Clock();
  private frameId = 0;
  private hudEmitTimer = 0;

  // Reusable math objects
  private readonly _raycaster = new THREE.Raycaster();
  private readonly _shootDir = new THREE.Vector3();
  private readonly _shootOrigin = new THREE.Vector3();
  private readonly _muzzlePos = new THREE.Vector3();
  private readonly _forward = new THREE.Vector3();
  private readonly _right = new THREE.Vector3();
  private readonly _moveVec = new THREE.Vector3();
  private readonly _hitNormal = new THREE.Vector3();
  private readonly _farEnd = new THREE.Vector3();
  private shotAnimPulseTimer = 0;
  private readonly _playerAnimInput: PlayerAnimationInput = {
    moveX: 0,
    moveY: 0,
    isSprinting: false,
    isAiming: false,
    isShooting: false,
    isReloading: false,
    isAlive: true,
    isGrounded: true,
  };

  constructor(container: HTMLElement, settings: GameSettings, callbacks: EngineCallbacks) {
    this.container = container;
    this.settings = { ...settings };
    this.matchConfig = {
      ...(settings.matchConfig ?? createDefaultMatchConfig(settings.selectedModeId)),
    };
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();

    const quality = settings.graphicsQuality;
    const useShadows = !this.isSoftwareGl && quality !== 'low';
    this.useShadows = useShadows;
    const maxPixelRatio = this.getTargetPixelRatio(quality);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && quality !== 'low',
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(maxPixelRatio);
    const initW = container.clientWidth || window.innerWidth;
    const initH = Math.max(1, container.clientHeight || window.innerHeight);
    this.renderer.setSize(initW, initH);
    this.renderer.shadowMap.enabled = useShadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = this.getEnvIntensity(quality);
    pmremGenerator.dispose();

    const aspect = initW / initH;
    this.camera = new THREE.PerspectiveCamera(settings.fov, aspect, 0.06, 350);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    this.textures = createProceduralTextures(this.renderer, quality);
    this.map = buildMapById(settings.selectedMapId, this.textures, useShadows);
    this.tuneMapShadowResolution(quality);
    this.scene.add(this.map.group);
    this.scene.fog = this.map.fog;

    this.weaponView = new WeaponViewmodelManager();
    this.weaponView.setOperatorAppearance(settings.selectedOperatorId);
    this.camera.add(this.weaponView.root);

    this.mixamoLoader = new MixamoFBXLoader();
    this.playerCharacterRig = new FirstPersonCharacterRig();
    this.scene.add(this.playerCharacterRig.anchor);
    this.syncPlayerCharacterPresentation();

    this.abilities = new OperatorAbilitySystem(this.scene, this.camera);
    this.abilities.setOperator(settings.selectedOperatorId);

    this.bots = new BotManager(this.scene, this.map, settings.difficulty, useShadows);
    this.trainingTargets = new TrainingTargetsManager(this.scene);
    this.bombObjective = new BombObjectiveManager(this.scene);
    this.effects = new EffectsManager(this.scene, quality);

    this.syncPostProcessing(quality, initW, initH);

    this.resetMatch();
    this.bootstrapPlayerCharacterModel();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.clock.start();
    this.loop();
  }

  private getTargetPixelRatio(quality: GraphicsQuality): number {
    if (this.isSoftwareGl) return 1;
    const dpr = window.devicePixelRatio || 1;
    if (quality === 'high') return Math.min(dpr, 2);
    if (quality === 'medium') return Math.min(dpr, 1.35);
    return 1;
  }

  private getEnvIntensity(quality: GraphicsQuality): number {
    if (quality === 'high') return 1.08;
    if (quality === 'medium') return 0.8;
    return 0.45;
  }

  private tuneMapShadowResolution(quality: GraphicsQuality): void {
    const size = quality === 'high' ? 2048 : 1024;
    this.map.group.traverse((obj) => {
      if ((obj as THREE.DirectionalLight).isDirectionalLight) {
        const dl = obj as THREE.DirectionalLight;
        if (dl.castShadow && dl.shadow.mapSize.width !== size) {
          dl.shadow.mapSize.set(size, size);
          dl.shadow.map?.dispose();
          dl.shadow.map = null;
        }
      }
    });
  }

  private syncPostProcessing(quality: GraphicsQuality, width: number, height: number): void {
    const wantsComposer = !this.isSoftwareGl && quality === 'high';
    this.usePostProcessing = wantsComposer;

    if (!wantsComposer) {
      if (this.composer) {
        this.composer.dispose();
        this.composer = null;
        this.bloomPass = null;
      }
      return;
    }

    if (!this.composer) {
      const composer = new EffectComposer(this.renderer);
      composer.setPixelRatio(this.getTargetPixelRatio(quality));
      composer.setSize(width, height);
      const renderPass = new RenderPass(this.scene, this.camera);
      const bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.24, 0.35, 0.92);
      const outputPass = new OutputPass();
      composer.addPass(renderPass);
      composer.addPass(bloomPass);
      composer.addPass(outputPass);
      this.composer = composer;
      this.bloomPass = bloomPass;
    } else {
      this.composer.setPixelRatio(this.getTargetPixelRatio(quality));
      this.composer.setSize(width, height);
    }
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('wheel', this.onWheel, { passive: true });
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    document.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('contextmenu', this.onContextMenu);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestored);
  }

  private unbindEvents(): void {
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('wheel', this.onWheel);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    document.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('contextmenu', this.onContextMenu);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestored);
  }

  private onContextMenu = (e: Event): void => {
    if (!this.isPaused) e.preventDefault();
  };

  private onContextLost = (e: Event): void => {
    e.preventDefault();
    this.callbacks.onContextLost(true);
  };

  private onContextRestored = (): void => {
    this.callbacks.onContextLost(false);
  };

  private onResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setPixelRatio(this.getTargetPixelRatio(this.settings.graphicsQuality));
      this.composer.setSize(w, h);
    }
  };

  private onPointerLockChange = (): void => {
    this.isPointerLocked = document.pointerLockElement === this.renderer.domElement;
    if (!this.isPointerLocked) {
      this.mouseFiring = false;
      this.mouseAiming = false;
    }
    this.emitHud();
  };

  public requestDesktopPointerLock(): void {
    if (this.isPaused || this.isPointerLocked) return;
    try {
      this.renderer.domElement.requestPointerLock?.();
    } catch {
      // Ignore on unsupported mobile webviews
    }
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (this.isPaused || !this.playerAlive) return;
    soundEngine.unlock();
    if (
      e.pointerType !== 'touch' &&
      !this.isPointerLocked &&
      e.button === 0 &&
      e.target === this.renderer.domElement
    ) {
      this.requestDesktopPointerLock();
    }
    if (this.isPointerLocked && e.pointerType !== 'touch') {
      if (e.button === 0) {
        this.mouseFiring = true;
        this.semiAutoConsumed = false;
      }
      if (e.button === 2) {
        if (this.settings.aimToggle) {
          this.mouseAiming = !this.mouseAiming;
        } else {
          this.mouseAiming = true;
        }
      }
    }
  };

  private onMouseUp = (e: MouseEvent): void => {
    if (e.button === 0) {
      this.mouseFiring = false;
      this.semiAutoConsumed = false;
    }
    if (e.button === 2 && !this.settings.aimToggle) this.mouseAiming = false;
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (this.isPaused || !this.isPointerLocked || !this.playerAlive) return;
    this.addLookDelta(e.movementX, e.movementY, 0.0022);
  };

  private onWheel = (e: WheelEvent): void => {
    if (this.isPaused || !this.isPointerLocked || !this.playerAlive) return;
    const idx = WEAPON_ORDER.indexOf(this.activeWeaponId);
    const nextIdx = (idx + (e.deltaY > 0 ? 1 : -1) + WEAPON_ORDER.length) % WEAPON_ORDER.length;
    this.switchWeapon(WEAPON_ORDER[nextIdx]);
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    this.keys[e.code] = true;
    if (this.isPaused) return;
    if (e.code === 'Space') {
      this.requestJump();
    } else if (e.code === 'KeyR') {
      this.requestReload();
    } else if (e.code === 'Digit1') {
      this.switchWeapon('rifle');
    } else if (e.code === 'Digit2') {
      this.switchWeapon('pistol');
    } else if (e.code === 'Digit3') {
      this.switchWeapon('sniper');
    } else if (e.code === 'KeyQ' || e.code === 'KeyE') {
      this.activateAbility();
    } else if (e.code === 'KeyF') {
      this.bombInteractHeld = true;
    } else if (e.code === 'Escape') {
      this.callbacks.onPauseRequested();
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys[e.code] = false;
    if (e.code === 'KeyF') {
      this.bombInteractHeld = false;
    }
  };

  public updateSettings(next: GameSettings): void {
    const prevQuality = this.settings.graphicsQuality;
    const qualityChanged = next.graphicsQuality !== prevQuality;
    this.settings = { ...next };
    this.matchConfig = { ...next.matchConfig };
    soundEngine.setEnabled(next.soundEnabled);
    this.bots.setDifficulty(next.difficulty);

    if (qualityChanged) {
      const q = next.graphicsQuality;
      this.effects.setQuality(q);
      this.scene.environmentIntensity = this.getEnvIntensity(q);
      const nextShadows = !this.isSoftwareGl && q !== 'low';
      this.playerCharacterRig.applyMobileOptimization(q, nextShadows);

      if (!this.isSoftwareGl) {
        const w = this.container.clientWidth || window.innerWidth;
        const h = Math.max(1, this.container.clientHeight || window.innerHeight);
        this.renderer.setPixelRatio(this.getTargetPixelRatio(q));
        const resTierChanged = (prevQuality === 'low') !== (q === 'low');

        this.useShadows = nextShadows;
        this.renderer.shadowMap.enabled = nextShadows;
        this.renderer.shadowMap.needsUpdate = true;
        this.syncPostProcessing(q, w, h);

        if (resTierChanged || prevQuality !== q) {
          const oldTextures = this.textures;
          this.textures = createProceduralTextures(this.renderer, q);
          this.scene.remove(this.map.group);
          this.map.dispose();
          oldTextures.dispose();

          this.map = buildMapById(this.settings.selectedMapId, this.textures, nextShadows);
          this.tuneMapShadowResolution(q);
          this.scene.add(this.map.group);
          this.scene.fog = this.map.fog;
          this.bots.setMapContext(this.map);
          this.renderer.compile(this.scene, this.camera);
        }
      }
    }
    this.emitHud();
  }

  public loadMap(mapId: MapId): void {
    this.settings.selectedMapId = mapId;
    if (this.map.id === mapId) {
      this.resetMatch();
      return;
    }

    this.scene.remove(this.map.group);
    this.map.dispose();

    this.map = buildMapById(mapId, this.textures, this.useShadows);
    this.tuneMapShadowResolution(this.settings.graphicsQuality);
    this.scene.add(this.map.group);
    this.scene.fog = this.map.fog;
    this.bots.setMapContext(this.map);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.resetMatch();
  }

  public setMatchConfig(config: MatchConfig): void {
    this.matchConfig = { ...config };
    this.settings.selectedModeId = config.modeId;
    this.settings.matchConfig = { ...config };
    this.resetMatch();
  }

  public setPaused(paused: boolean): void {
    this.isPaused = paused;
    if (paused) {
      this.touchFiring = false;
      this.mouseFiring = false;
      this.semiAutoConsumed = false;
      this.bombInteractHeld = false;
      this.keys = {};
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock?.();
      }
    } else {
      this.clock.getDelta();
      soundEngine.unlock();
    }
    this.emitHud();
  }

  public resetMatch(): void {
    const cfg = this.matchConfig;
    const modeId: GameModeId = cfg.modeId;
    const objSpec = getMapObjectivesSpec(this.map.id);

    this.matchEnded = false;
    this.matchElapsed = 0;
    this.matchTimeRemaining = cfg.timeLimitSec;
    this.playerAlive = true;
    this.playerRespawnTimer = 0;
    this.playerKills = 0;
    this.playerDeaths = 0;
    this.trainingTargetsHit = 0;
    this.bombInteractHeld = false;

    const isTeamMode = modeId === 'team_elimination' || modeId === 'search_destroy';
    this.playerTeam = isTeamMode ? 'blue' : 'ffa';

    // Determine player spawn position & facing yaw
    if (modeId === 'search_destroy' && cfg.searchPlayerRole === 'defense') {
      const defSpawn = objSpec.northTeamSpawns[0] ?? new THREE.Vector3(0, 0, -26);
      this.playerPos.set(defSpawn.x, EYE_HEIGHT, defSpawn.z);
      this.yaw = Math.PI; // Face south toward mid/attackers
    } else if (isTeamMode) {
      const southSpawn = objSpec.southTeamSpawns[0] ?? this.map.playerSpawn.position;
      this.playerPos.set(southSpawn.x, EYE_HEIGHT, southSpawn.z);
      this.yaw = 0;
    } else {
      this.playerPos.copy(this.map.playerSpawn.position);
      this.yaw = this.map.playerSpawn.yaw;
    }

    this.pitch = 0;
    this.recoilPitchOffset = 0;
    this.cameraShake = 0;
    this.velocityY = 0;
    this.isGrounded = true;

    this.hp = this.maxHp;
    this.activeWeaponId = 'rifle';
    this.weaponView.setWeapon('rifle');
    this.weaponView.root.visible = true;
    this.weaponAmmo = {
      rifle: { ammo: WEAPON_CONFIGS.rifle.magSize, reserve: WEAPON_CONFIGS.rifle.initialReserve },
      pistol: { ammo: WEAPON_CONFIGS.pistol.magSize, reserve: WEAPON_CONFIGS.pistol.initialReserve },
      sniper: { ammo: WEAPON_CONFIGS.sniper.magSize, reserve: WEAPON_CONFIGS.sniper.initialReserve },
    };
    this.isReloading = false;
    this.reloadTimer = 0;
    this.fireCooldown = 0;
    this.semiAutoConsumed = false;
    this.hitMarker = 'none';
    this.hitMarkerTimer = 0;
    this.damageFlash = 0;
    this.score = 0;
    this.targetsEliminated = 0;
    this.wave = 1;
    this.shotsFired = 0;
    this.shotsHit = 0;

    this.touchMoveX = 0;
    this.touchMoveY = 0;
    this.touchSprint = false;
    this.touchFiring = false;
    this.touchAiming = false;

    this.effects.reset();
    this.abilities.reset();
    this.playerCharacterRig.triggerRespawn();
    this.playerCharacterRig.setCloakAlpha(1.0);
    this.shotAnimPulseTimer = 0;
    this.weaponView.setCloakAlpha(1.0);
    this.healCarry = 0;
    this.assaultBoostActive = false;

    // Configure Mode-Specific Subsystems
    this.trainingTargets.configure(this.map.id, modeId === 'training');
    this.bombObjective.configure(this.map.id, modeId === 'search_destroy');
    this.bombStatus = 'idle';
    this.bombSiteLabel = null;
    this.bombTimerRemaining = 0;
    this.bombActionProgress = 0;
    this.canInteractBomb = false;
    this.bombInteractAction = null;
    this.nearSiteLabel = null;

    // Configure Bot Pool & Teams
    let activeBots = 5;
    let blueBots = 0;
    let redBots = 0;
    let respawnBots = true;

    if (modeId === 'deathmatch') {
      activeBots = Math.min(9, Math.max(1, cfg.combatantCount - 1));
      respawnBots = true;
    } else if (modeId === 'team_elimination') {
      const clampedTotal = Math.min(10, Math.max(2, cfg.combatantCount));
      const perTeam = Math.max(1, Math.floor(clampedTotal / 2));
      blueBots = Math.max(0, perTeam - 1);
      redBots = perTeam;
      activeBots = blueBots + redBots;
      respawnBots = true;
    } else if (modeId === 'search_destroy') {
      const clampedTotal = Math.min(10, Math.max(2, cfg.combatantCount));
      const perTeam = Math.max(1, Math.floor(clampedTotal / 2));
      blueBots = Math.max(0, perTeam - 1);
      redBots = perTeam;
      activeBots = blueBots + redBots;
      respawnBots = false;
    } else {
      // training
      activeBots = Math.min(8, Math.max(0, cfg.combatantCount));
      respawnBots = true;
    }

    const blueSpawns =
      modeId === 'search_destroy' && cfg.searchPlayerRole === 'defense'
        ? objSpec.northTeamSpawns
        : objSpec.southTeamSpawns;
    const redSpawns =
      modeId === 'search_destroy' && cfg.searchPlayerRole === 'defense'
        ? objSpec.southTeamSpawns
        : objSpec.northTeamSpawns;

    this.bots.configureMatch(
      {
        modeId,
        activeBotCount: activeBots,
        blueBotCount: blueBots,
        redBotCount: redBots,
        respawnEnabled: respawnBots,
        playerTeam: this.playerTeam,
        searchPlayerRole: cfg.searchPlayerRole,
        blueSpawns,
        redSpawns,
        bombSites: objSpec.bombSites,
      },
      this.playerPos
    );

    this.syncCameraTransform();
    this.emitHud();
  }

  public setOperator(operatorId: OperatorId): void {
    this.settings.selectedOperatorId = operatorId;
    this.weaponView.setOperatorAppearance(operatorId);
    this.weaponView.setCloakAlpha(1.0);
    this.abilities.setOperator(operatorId);
    this.healCarry = 0;
    this.assaultBoostActive = false;
    this.emitHud();
  }

  public activateAbility(): void {
    if (this.isPaused || !this.playerAlive) return;
    soundEngine.unlock();
    const res = this.abilities.activate({
      playerPos: this.playerPos,
      playerYaw: this.yaw,
      colliders: this.map.colliders,
      bounds: this.map.bounds,
      floorHeightAt: (x, z, feetY) => this.getSupportingFloorHeight(x, z, feetY),
      currentHp: this.hp,
      maxHp: this.maxHp,
    });
    if (res.activated) {
      if (res.instantHeal > 0) {
        this.hp = Math.min(this.maxHp, this.hp + res.instantHeal);
      }
      this.emitHud();
    }
  }

  public restartMatch(): void {
    this.resetMatch();
    this.setPaused(false);
  }

  public restartTraining(): void {
    this.restartMatch();
  }

  public finishMatchManually(): void {
    if (this.matchEnded) return;
    this.concludeMatch({
      outcome: 'completed',
      title: 'TREINAMENTO CONCLUÍDO',
      reason: `${this.playerKills} bots eliminados e ${this.trainingTargetsHit} alvos móveis atingidos.`,
    });
  }

  public setBombInteract(active: boolean): void {
    soundEngine.unlock();
    this.bombInteractHeld = active;
  }

  // --- Mobile Touch & Weapon Control API ---
  public switchWeapon(weaponId: WeaponId): void {
    if (this.isPaused || !this.playerAlive || this.activeWeaponId === weaponId) return;
    this.activeWeaponId = weaponId;
    this.isReloading = false;
    this.reloadTimer = 0;
    this.fireCooldown = 0.22;
    this.semiAutoConsumed = false;
    this.touchAiming = false;
    this.mouseAiming = false;
    this.weaponView.setWeapon(weaponId);
    soundEngine.playWeaponSwitch();
    this.emitHud();
  }

  private syncPlayerCharacterPresentation(): void {
    const mixamoActive = this.useMixamoPreferred && this.playerCharacterRig.isMounted();
    if (mixamoActive) {
      this.playerModelMode = 'mixamo';
      this.playerFallbackReason = null;
      this.weaponView.setProvisionalArmsVisible(false);
    } else {
      this.playerModelMode = 'fallback';
      this.weaponView.setProvisionalArmsVisible(true);
    }
  }

  private bootstrapPlayerCharacterModel(): void {
    if (!this.useMixamoPreferred) return;
    const cached = getDriveSessionCache();
    if (cached.downloadedIdleBuffer) {
      void this.syncMixamoFromSessionCacheAsync();
      return;
    }
    void this.tryLoadAvailableMixamoFBX().catch(() => {
      // Keep provisional character silently active when project folder has no FBX yet
    });
  }

  public syncMixamoFromSessionCache(): boolean {
    if (!this.useMixamoPreferred) return false;
    const cached = getDriveSessionCache();
    if (!cached.downloadedIdleBuffer) return false;
    const fileName = cached.downloadedSlotNames?.IDLE ?? cached.downloadedIdleName ?? undefined;
    try {
      const report = this.loadPlayerMixamoFBXFromBuffers(
        cached.downloadedIdleBuffer,
        cached.downloadedAnimBuffers,
        { fileName }
      );
      return report.mounted;
    } catch {
      return false;
    }
  }

  public async syncMixamoFromSessionCacheAsync(): Promise<boolean> {
    if (!this.useMixamoPreferred) return false;
    const cached = getDriveSessionCache();
    if (!cached.downloadedIdleBuffer) return false;
    const fileName = cached.downloadedSlotNames?.IDLE ?? cached.downloadedIdleName ?? undefined;
    const report = await this.loadPlayerCharacterFromBuffersAsync(
      cached.downloadedIdleBuffer,
      cached.downloadedAnimBuffers,
      { fileName }
    );
    return report.mounted;
  }

  public activateProvisionalFallback(
    reason = 'Personagem provisório selecionado como fallback.'
  ): void {
    this.useMixamoPreferred = false;
    this.playerCharacterRig.unmount();
    this.playerFallbackReason = reason;
    this.syncPlayerCharacterPresentation();
  }

  public getPlayerModelStatus(): PlayerModelStatus {
    const report = this.playerCharacterRig.getImportReport();
    return {
      mode: this.playerModelMode,
      fallbackReason: this.playerFallbackReason,
      importedStates: report.importedStates,
      boneCount: report.targetBoneCount,
      hasSkinnedMesh: report.hasSkinnedMesh,
      qualityTier: this.settings.graphicsQuality,
    };
  }

  public async loadPlayerMixamoFBX(
    spec: MixamoCharacterAssetsSpec = createDefaultMixamoAssetsSpec()
  ): Promise<MixamoImportReport> {
    try {
      const loaded = await this.mixamoLoader.loadCharacterWithAnimations(spec);
      if (this.isDisposed) {
        return this.playerCharacterRig.getImportReport();
      }
      this.useMixamoPreferred = true;
      this.playerCharacterRig.mountCharacter(
        loaded,
        {
          hideBodyFromMainCamera: false,
          hideHeadMeshes: true,
          collapseHeadBones: true,
          bodyOffsetBack: -0.2,
        },
        {
          quality: this.settings.graphicsQuality,
          shadows: this.useShadows,
        }
      );
      this.syncPlayerCharacterPresentation();
      return this.playerCharacterRig.getImportReport();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Erro ao carregar modelo Mixamo. Fallback ativado.';
      this.playerCharacterRig.unmount();
      this.playerFallbackReason = msg;
      this.syncPlayerCharacterPresentation();
      return this.playerCharacterRig.getImportReport();
    }
  }

  /**
   * Probes public/assets/characters/mixamo/ first and only loads IDLE.fbx (With Skin)
   * and available Without Skin animation FBXs that actually exist on disk/server.
   */
  public async tryLoadAvailableMixamoFBX(): Promise<MixamoImportReport | null> {
    try {
      const spec = createDefaultMixamoAssetsSpec();
      const availability = await checkMixamoFilesAvailable(spec);
      if (!availability.mainModelAvailable) {
        this.playerFallbackReason =
          'IDLE.fbx não encontrado na pasta do projeto; usando personagem provisório.';
        this.syncPlayerCharacterPresentation();
        return null;
      }

      const availableAnims: Partial<Record<CharacterAnimState, string>> = {};
      if (spec.animationUrls) {
        const states = Object.keys(spec.animationUrls) as CharacterAnimState[];
        for (let i = 0; i < states.length; i++) {
          const state = states[i];
          const resolvedUrl = availability.resolvedAnimationUrls[state];
          if (resolvedUrl && availability.animationsAvailable[state]) {
            availableAnims[state] = resolvedUrl;
          }
        }
      }

      return await this.loadPlayerMixamoFBX({
        ...spec,
        animationUrls: availableAnims,
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Falha ao carregar arquivos Mixamo do projeto. Fallback ativado.';
      this.playerCharacterRig.unmount();
      this.playerFallbackReason = msg;
      this.syncPlayerCharacterPresentation();
      return null;
    }
  }

  public loadPlayerMixamoFBXFromBuffers(
    modelBuffer: ArrayBuffer,
    animationBuffers: Partial<Record<CharacterAnimState, ArrayBuffer>> = {},
    options?: { scale?: number; facingYawOffset?: number; fileName?: string }
  ): MixamoImportReport {
    try {
      const loaded = this.mixamoLoader.parseCharacterWithAnimationBuffers(
        modelBuffer,
        animationBuffers,
        {
          ...options,
          quality: this.settings.graphicsQuality,
          shadows: this.useShadows,
        }
      );
      if (this.isDisposed) {
        return this.playerCharacterRig.getImportReport();
      }
      this.useMixamoPreferred = true;
      this.playerCharacterRig.mountCharacter(
        loaded,
        {
          hideBodyFromMainCamera: false,
          hideHeadMeshes: true,
          collapseHeadBones: true,
          bodyOffsetBack: -0.2,
        },
        {
          quality: this.settings.graphicsQuality,
          shadows: this.useShadows,
        }
      );
      this.syncPlayerCharacterPresentation();
      return this.playerCharacterRig.getImportReport();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Falha ao montar modelo 3D. Personagem provisório mantido como fallback.';
      this.playerCharacterRig.unmount();
      this.playerFallbackReason = msg;
      this.syncPlayerCharacterPresentation();
      return this.playerCharacterRig.getImportReport();
    }
  }

  public async loadPlayerCharacterFromBuffersAsync(
    modelBuffer: ArrayBuffer,
    animationBuffers: Partial<Record<CharacterAnimState, ArrayBuffer>> = {},
    options?: {
      scale?: number;
      facingYawOffset?: number;
      fileName?: string;
      companionFileUrls?: ReadonlyMap<string, string>;
    }
  ): Promise<MixamoImportReport> {
    try {
      const loaded = await this.mixamoLoader.parseCharacterWithAnimationBuffersAsync(
        modelBuffer,
        animationBuffers,
        {
          ...options,
          quality: this.settings.graphicsQuality,
          shadows: this.useShadows,
        }
      );
      if (this.isDisposed) {
        return this.playerCharacterRig.getImportReport();
      }
      this.useMixamoPreferred = true;
      this.playerCharacterRig.mountCharacter(
        loaded,
        {
          hideBodyFromMainCamera: false,
          hideHeadMeshes: true,
          collapseHeadBones: true,
          bodyOffsetBack: -0.2,
        },
        {
          quality: this.settings.graphicsQuality,
          shadows: this.useShadows,
        }
      );
      this.syncPlayerCharacterPresentation();
      return this.playerCharacterRig.getImportReport();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Falha ao montar modelo 3D. Personagem provisório mantido como fallback.';
      this.playerCharacterRig.unmount();
      this.playerFallbackReason = msg;
      this.syncPlayerCharacterPresentation();
      return this.playerCharacterRig.getImportReport();
    }
  }

  public unloadPlayerMixamoFBX(): void {
    this.activateProvisionalFallback('Modelo Mixamo descarregado; fallback provisório ativo.');
  }

  public getPlayerAnimationState(): CharacterAnimState {
    return this.playerCharacterRig.getCurrentState();
  }

  public getMixamoImportReport(): MixamoImportReport {
    return this.playerCharacterRig.getImportReport();
  }

  public getMixamoCharacterGuide(): typeof MIXAMO_DEFAULT_FOLDER_LAYOUT {
    return MIXAMO_DEFAULT_FOLDER_LAYOUT;
  }

  public setJoystickVector(x: number, y: number): void {
    this.touchMoveX = THREE.MathUtils.clamp(x, -1, 1);
    this.touchMoveY = THREE.MathUtils.clamp(y, -1, 1);
  }

  public setSprint(sprinting: boolean): void {
    this.touchSprint = sprinting;
    if (sprinting) {
      this.touchAiming = false;
    }
    this.emitHud();
  }

  public setFiring(firing: boolean): void {
    soundEngine.unlock();
    this.touchFiring = firing;
    if (!firing) {
      this.semiAutoConsumed = false;
    }
  }

  public setAiming(aiming: boolean): void {
    this.touchAiming = aiming;
    if (aiming) {
      this.touchSprint = false;
    }
    this.emitHud();
  }

  public toggleAiming(): void {
    this.touchAiming = !this.touchAiming;
    if (this.touchAiming) {
      this.touchSprint = false;
    }
    this.emitHud();
  }

  public requestJump(): void {
    if (this.isPaused || !this.playerAlive || !this.isGrounded) return;
    this.velocityY = JUMP_SPEED;
    this.isGrounded = false;
    soundEngine.playJump();
  }

  public requestReload(): void {
    if (this.isPaused || !this.playerAlive || this.isReloading) return;
    const cfg = WEAPON_CONFIGS[this.activeWeaponId];
    const ammoState = this.weaponAmmo[this.activeWeaponId];
    const isUnlimited = this.isUnlimitedAmmo();
    if (ammoState.ammo >= cfg.magSize || (!isUnlimited && ammoState.reserve <= 0)) return;
    this.isReloading = true;
    this.reloadTimer = 0;
    this.playerCharacterRig.triggerReload(cfg.reloadDuration);
    soundEngine.playReloadStart();
    this.emitHud();
  }

  private isUnlimitedAmmo(): boolean {
    return this.matchConfig.modeId === 'training' && this.matchConfig.ammoMode === 'unlimited';
  }

  public addLookDelta(dx: number, dy: number, baseScale = 0.0042): void {
    if (this.isPaused || !this.playerAlive) return;
    const isAiming = this.isCurrentlyAiming();
    const adsScale = isAiming ? (this.activeWeaponId === 'sniper' ? 0.28 : 0.58) : 1.0;
    const sens = this.settings.sensitivity * baseScale * adsScale;
    const ySign = this.settings.invertY ? -1 : 1;

    this.yaw -= dx * sens;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * sens * ySign, -1.38, 1.38);
    this.weaponView.addLookImpulse(dx * this.settings.sensitivity, dy * this.settings.sensitivity * ySign);
  }

  private isCurrentlyAiming(): boolean {
    return (this.touchAiming || this.mouseAiming) && !this.isReloading && this.playerAlive;
  }

  private isCurrentlySprinting(moveMag: number, moveForward: number): boolean {
    const wantsSprint =
      this.touchSprint || Boolean(this.keys['ShiftLeft'] || this.keys['ShiftRight']);
    return (
      wantsSprint &&
      moveMag > 0.25 &&
      moveForward > 0.1 &&
      !this.isCurrentlyAiming() &&
      !this.touchFiring &&
      !this.mouseFiring &&
      this.playerAlive
    );
  }

  private syncCameraTransform(): void {
    const shakeX = this.cameraShake > 0.0005 ? (Math.random() - 0.5) * this.cameraShake : 0;
    const shakeY = this.cameraShake > 0.0005 ? (Math.random() - 0.5) * this.cameraShake : 0;

    this.camera.position.set(
      this.playerPos.x + shakeX * 0.4,
      this.playerPos.y + shakeY * 0.4,
      this.playerPos.z
    );
    this.camera.rotation.y = this.yaw + shakeX * 0.6;
    this.camera.rotation.x = THREE.MathUtils.clamp(
      this.pitch + this.recoilPitchOffset + shakeY * 0.6,
      -1.42,
      1.42
    );
  }

  public setRenderSuspended(suspended: boolean): void {
    if (this.isDisposed || this.isRenderSuspended === suspended) return;
    this.isRenderSuspended = suspended;
    if (suspended) {
      cancelAnimationFrame(this.frameId);
      clearTimeout(this.frameId);
    } else {
      this.clock.start();
      this.loop();
    }
  }

  private loop = (): void => {
    if (this.isDisposed || this.isRenderSuspended) return;

    const rawDelta = this.clock.getDelta();
    const delta = Math.min(rawDelta, 0.05);

    if (!this.isPaused && !this.matchEnded) {
      this.updateSimulation(delta);
    }

    try {
      if (this.usePostProcessing && this.composer) {
        this.composer.render();
      } else {
        this.renderer.render(this.scene, this.camera);
      }
    } catch (err) {
      if (this.playerModelMode === 'mixamo' || this.playerCharacterRig.isMounted()) {
        const msg = err instanceof Error ? err.message : 'erro de shader/geometria 3D';
        this.activateProvisionalFallback(
          `Modelo 3D causou erro de renderização (${msg}). Fallback provisório restaurado.`
        );
      }
    }

    if (this.isRenderSuspended || this.isDisposed) return;

    if (this.isSoftwareGl) {
      this.afterDraw(this.loop);
    } else {
      this.frameId = requestAnimationFrame(this.loop);
    }
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.isDisposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private respawnPlayer(): void {
    const objSpec = getMapObjectivesSpec(this.map.id);
    if (this.playerTeam === 'blue' && objSpec.southTeamSpawns.length > 0) {
      const idx = Math.floor(Math.random() * objSpec.southTeamSpawns.length);
      const sp = objSpec.southTeamSpawns[idx];
      this.playerPos.set(sp.x, EYE_HEIGHT, sp.z);
      this.yaw = 0;
    } else if (this.matchConfig.modeId === 'deathmatch' && this.map.spawnPoints.length > 0) {
      const candidates = [this.map.playerSpawn.position, ...this.map.spawnPoints];
      const sp = candidates[Math.floor(Math.random() * candidates.length)];
      this.playerPos.set(sp.x, EYE_HEIGHT, sp.z);
      this.yaw = Math.random() * Math.PI * 2;
    } else {
      this.playerPos.copy(this.map.playerSpawn.position);
      this.yaw = this.map.playerSpawn.yaw;
    }

    this.pitch = 0;
    this.velocityY = 0;
    this.isGrounded = true;
    this.hp = this.maxHp;
    this.playerAlive = true;
    this.playerRespawnTimer = 0;
    this.damageFlash = 0;
    this.isReloading = false;
    this.reloadTimer = 0;
    this.weaponView.root.visible = true;
    this.abilities.reset();
    this.playerCharacterRig.triggerRespawn();
    this.playerCharacterRig.setCloakAlpha(1.0);
    this.shotAnimPulseTimer = 0;
    this.weaponView.setCloakAlpha(1.0);
    this.weaponAmmo[this.activeWeaponId].ammo = WEAPON_CONFIGS[this.activeWeaponId].magSize;
    this.syncCameraTransform();
  }

  private updateSimulation(delta: number): void {
    this.matchElapsed += delta;
    if (this.matchConfig.timeLimitSec > 0) {
      // In Search & Destroy, once bomb is planted, explosion timer governs remaining time
      if (
        !(
          this.matchConfig.modeId === 'search_destroy' &&
          (this.bombStatus === 'planted' || this.bombStatus === 'defusing')
        )
      ) {
        this.matchTimeRemaining = Math.max(0, this.matchTimeRemaining - delta);
      }
    }

    // Handle player respawn timer if dead in respawn-enabled modes
    if (!this.playerAlive) {
      if (this.matchConfig.modeId !== 'search_destroy') {
        this.playerRespawnTimer -= delta;
        if (this.playerRespawnTimer <= 0) {
          this.respawnPlayer();
        }
      }
    }

    const cfg = WEAPON_CONFIGS[this.activeWeaponId];
    const ammoState = this.weaponAmmo[this.activeWeaponId];

    // 0. Operator Special Ability Tick
    const abilityRes = this.abilities.update(
      delta,
      this.playerPos,
      this.yaw,
      this.map.worldMeshes,
      this.bots,
      this.effects,
      this.weaponView
    );
    this.assaultBoostActive = abilityRes.speedMultiplier > 1.05;

    if (this.playerAlive && abilityRes.healDelta > 0 && this.hp < this.maxHp) {
      this.healCarry += abilityRes.healDelta;
      const whole = Math.floor(this.healCarry);
      if (whole >= 1) {
        this.hp = Math.min(this.maxHp, this.hp + whole);
        this.healCarry -= whole;
      }
    }
    if (abilityRes.turretPoints > 0) {
      this.score += abilityRes.turretPoints;
    }
    if (abilityRes.turretEliminations > 0) {
      this.targetsEliminated += abilityRes.turretEliminations;
      this.playerKills += abilityRes.turretEliminations;
    }
    if (abilityRes.turretHitMarker) {
      this.hitMarker = 'body';
      this.hitMarkerTimer = 0.14;
    }

    let isAiming = false;
    let isMoving = false;
    let isSprinting = false;
    let moveInputX = 0;
    let moveInputY = 0;
    if (this.shotAnimPulseTimer > 0) {
      this.shotAnimPulseTimer = Math.max(0, this.shotAnimPulseTimer - delta);
    }

    if (this.playerAlive) {
      // 1. Movement Input
      let inputX = this.touchMoveX;
      let inputY = this.touchMoveY;
      if (this.keys['KeyW'] || this.keys['ArrowUp']) inputY += 1;
      if (this.keys['KeyS'] || this.keys['ArrowDown']) inputY -= 1;
      if (this.keys['KeyD'] || this.keys['ArrowRight']) inputX += 1;
      if (this.keys['KeyA'] || this.keys['ArrowLeft']) inputX -= 1;

      const len = Math.hypot(inputX, inputY);
      if (len > 1) {
        inputX /= len;
        inputY /= len;
      }
      moveInputX = inputX;
      moveInputY = inputY;

      isMoving = len > 0.08;
      isAiming = this.isCurrentlyAiming();
      isSprinting = this.isCurrentlySprinting(len, inputY);

      const baseSpeed = isAiming ? ADS_SPEED : isSprinting ? SPRINT_SPEED : WALK_SPEED;
      const speed = baseSpeed * cfg.moveSpeedMultiplier * abilityRes.speedMultiplier;

      this._forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      this._right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
      this._moveVec
        .set(0, 0, 0)
        .addScaledVector(this._forward, inputY)
        .addScaledVector(this._right, inputX);

      if (this._moveVec.lengthSq() > 0.0001) {
        this._moveVec.multiplyScalar(speed * delta);
        this.moveWithCollision(this._moveVec.x, this._moveVec.z);
      }

      // 2. Vertical Jump / Gravity + Support Top Collision
      const wasGrounded = this.isGrounded;
      const preImpactVelY = this.velocityY;
      this.velocityY -= GRAVITY * delta;
      this.playerPos.y += this.velocityY * delta;
      const floorHeight = this.getSupportingFloorHeight(
        this.playerPos.x,
        this.playerPos.z,
        this.playerPos.y - EYE_HEIGHT
      );
      if (this.playerPos.y <= floorHeight + EYE_HEIGHT) {
        this.playerPos.y = floorHeight + EYE_HEIGHT;
        this.velocityY = 0;
        this.isGrounded = true;
        if (!wasGrounded && preImpactVelY < -2.2) {
          this.weaponView.triggerLandingImpulse(Math.abs(preImpactVelY));
        }
      } else {
        this.isGrounded = false;
      }

      if (isMoving && this.isGrounded) {
        this.footstepTimer -= delta;
        if (this.footstepTimer <= 0) {
          soundEngine.playFootstep(isSprinting || this.assaultBoostActive);
          this.footstepTimer = isSprinting || this.assaultBoostActive ? 0.29 : 0.46;
        }
      } else {
        this.footstepTimer = 0.08;
      }

      // 3. Reload Progress
      if (this.isReloading) {
        this.reloadTimer += delta;
        if (this.reloadTimer >= cfg.reloadDuration) {
          if (this.isUnlimitedAmmo()) {
            ammoState.ammo = cfg.magSize;
            ammoState.reserve = cfg.maxReserve;
          } else {
            const needed = cfg.magSize - ammoState.ammo;
            const load = Math.min(needed, ammoState.reserve);
            ammoState.ammo += load;
            ammoState.reserve -= load;
          }
          this.isReloading = false;
          this.reloadTimer = 0;
          soundEngine.playReloadInsert();
        }
      }

      // 4. Weapon Firing & Semi-Auto / Auto Logic
      if (this.fireCooldown > 0) this.fireCooldown -= delta;
      if (this.emptyClickCooldown > 0) this.emptyClickCooldown -= delta;

      const wantsFire = this.touchFiring || this.mouseFiring;
      if (wantsFire && !this.isReloading) {
        const canPullTrigger = cfg.automatic || !this.semiAutoConsumed;
        if (ammoState.ammo > 0 && this.fireCooldown <= 0 && canPullTrigger) {
          this.fireShot(isAiming, isMoving, isSprinting);
          if (!cfg.automatic) {
            this.semiAutoConsumed = true;
          }
        } else if (ammoState.ammo <= 0 && this.emptyClickCooldown <= 0 && canPullTrigger) {
          soundEngine.playEmptyClick();
          this.emptyClickCooldown = 0.35;
          if (!cfg.automatic) this.semiAutoConsumed = true;
          if (ammoState.reserve > 0 || this.isUnlimitedAmmo()) {
            this.requestReload();
          }
        }
      }

      // Smooth recoil, camera shake & FOV transitions
      this.recoilPitchOffset = THREE.MathUtils.damp(this.recoilPitchOffset, 0, 11, delta);
      this.cameraShake = THREE.MathUtils.damp(this.cameraShake, 0, 18, delta);

      const targetFov = isAiming
        ? Math.max(26, this.settings.fov - cfg.adsFovDelta)
        : isSprinting || this.assaultBoostActive
          ? Math.min(104, this.settings.fov + (this.assaultBoostActive ? 7 : 5))
          : this.settings.fov;
      if (Math.abs(this.camera.fov - targetFov) > 0.05) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 14, delta);
        this.camera.updateProjectionMatrix();
      }

      this.syncCameraTransform();

      // 5. Weapon Viewmodel Animation
      this.weaponView.update(delta, {
        isAiming,
        isMoving,
        isSprinting,
        isReloading: this.isReloading,
        reloadProgress: this.isReloading ? this.reloadTimer / cfg.reloadDuration : 0,
        isGrounded: this.isGrounded,
      });
    }

    // 5b. Mixamo Character Animation Controller Sync (desktop + mobile joystick)
    this.playerCharacterRig.setCloakAlpha(abilityRes.stealthFactor < 0.99 ? 0.32 : 1.0);
    this._playerAnimInput.moveX = moveInputX;
    this._playerAnimInput.moveY = moveInputY;
    this._playerAnimInput.isSprinting = isSprinting;
    this._playerAnimInput.isAiming = isAiming;
    this._playerAnimInput.isShooting = this.shotAnimPulseTimer > 0;
    this._playerAnimInput.isReloading = this.isReloading;
    this._playerAnimInput.isAlive = this.playerAlive;
    this._playerAnimInput.isGrounded = this.isGrounded;
    this.playerCharacterRig.update(delta, this.playerPos, this.yaw, this._playerAnimInput);

    // 6. Training Moving Targets Update
    this.trainingTargets.update(delta);

    // 7. AI Soldier Bots Update & Return Fire
    const botRes = this.bots.update(delta, this.playerPos, this.map.worldMeshes, {
      stealthFactor: abilityRes.stealthFactor,
      reconActive: abilityRes.reconActive,
      reconRange: abilityRes.reconRange,
      playerAlive: this.playerAlive,
      bombStatus: this.bombStatus,
      plantedBombPos: this.bombObjective.getPlantedPosition(),
    });

    for (let i = 0; i < botRes.shots.length; i++) {
      const shot = botRes.shots[i];
      this.effects.spawnBulletTracer(
        shot.origin,
        shot.target,
        shot.tracerTeam === 'blue' ? 'player' : 'enemy'
      );
      if (shot.hitPlayer && this.playerAlive) {
        const defense = this.abilities.absorbIncomingDamage(shot.damage);
        this.hp = Math.max(0, this.hp - defense.hpDamage);
        this.damageFlash = defense.absorbedByShield ? 0.35 : 0.85;
        this.cameraShake = Math.max(
          this.cameraShake,
          defense.absorbedByShield ? 0.01 : 0.025
        );
        if (!defense.absorbedByShield) {
          soundEngine.playPlayerDamage();
        }
        if (this.hp <= 0) {
          this.handlePlayerKilled();
        }
      }
    }

    // 8. Search & Destroy Bomb Objective Update
    if (this.matchConfig.modeId === 'search_destroy') {
      const bombSummary = this.bombObjective.update({
        delta,
        playerPos: this.playerPos,
        playerAlive: this.playerAlive,
        playerRole: this.matchConfig.searchPlayerRole,
        playerInteracting: this.bombInteractHeld,
        aiPlantSite: botRes.aiPlantSite,
        aiDefusing: botRes.aiDefusing,
      });
      this.bombStatus = bombSummary.status;
      this.bombSiteLabel = bombSummary.plantedSiteId;
      this.bombTimerRemaining = bombSummary.bombTimerRemaining;
      this.bombActionProgress = bombSummary.actionProgress;
      this.canInteractBomb = bombSummary.canInteract;
      this.bombInteractAction = bombSummary.interactAction;
      this.nearSiteLabel = bombSummary.nearSiteId;
    }

    // 9. Effects & HUD Timers
    this.effects.update(delta);
    if (this.hitMarkerTimer > 0) {
      this.hitMarkerTimer -= delta;
      if (this.hitMarkerTimer <= 0) this.hitMarker = 'none';
    }
    if (this.damageFlash > 0) {
      this.damageFlash = Math.max(0, this.damageFlash - delta * 2.2);
    }

    // 10. Check Mode-Specific Win / End Conditions
    if (this.evaluateMatchVictoryConditions()) {
      return;
    }

    this.hudEmitTimer += delta;
    if (this.hudEmitTimer >= 0.04) {
      this.hudEmitTimer = 0;
      this.emitHud(isAiming, isSprinting, isMoving);
    }
  }

  private handlePlayerKilled(): void {
    this.playerAlive = false;
    this.playerDeaths += 1;
    this.touchFiring = false;
    this.mouseFiring = false;
    this.touchAiming = false;
    this.mouseAiming = false;
    this.bombInteractHeld = false;
    this.weaponView.root.visible = false;
    this.playerCharacterRig.triggerDeath();
    this.bots.recordPlayerDeathCredit();

    if (this.matchConfig.modeId !== 'search_destroy') {
      this.playerRespawnTimer = PLAYER_RESPAWN_DELAY;
    }
  }

  private evaluateMatchVictoryConditions(): boolean {
    if (this.matchEnded) return true;
    const modeId = this.matchConfig.modeId;

    if (modeId === 'deathmatch') {
      const scoreboard = this.buildCurrentScoreboard();
      const leader = scoreboard[0];
      const limit = this.matchConfig.killLimit || 30;

      if (leader && leader.kills >= limit) {
        const playerWon = leader.isPlayer;
        this.concludeMatch({
          outcome: playerWon ? 'victory' : 'defeat',
          title: playerWon ? 'VITÓRIA NO MATA-MATA' : 'DERROTA NO MATA-MATA',
          reason: `${leader.name} atingiu o limite de ${limit} eliminações.`,
          scoreboard,
        });
        return true;
      }

      if (this.matchConfig.timeLimitSec > 0 && this.matchTimeRemaining <= 0) {
        const playerWon = leader?.isPlayer ?? false;
        this.concludeMatch({
          outcome: playerWon ? 'victory' : 'defeat',
          title: playerWon ? 'VITÓRIA POR TEMPO' : 'FIM DE PARTIDA',
          reason: `Tempo esgotado · Líder: ${leader?.name ?? 'VOCÊ'} (${leader?.kills ?? 0} abates).`,
          scoreboard,
        });
        return true;
      }
    } else if (modeId === 'team_elimination') {
      const { blueKills, redKills } = this.bots.getTeamKillScores();
      const limit = this.matchConfig.killLimit || 50;

      if (blueKills >= limit || redKills >= limit) {
        const blueWon = blueKills >= limit;
        this.concludeMatch({
          outcome: blueWon ? 'victory' : 'defeat',
          title: blueWon ? 'VITÓRIA DA EQUIPE AZUL' : 'VITÓRIA DA EQUIPE VERMELHA',
          reason: `Meta de ${limit} eliminações alcançada (${blueKills} x ${redKills}).`,
          winnerTeam: blueWon ? 'blue' : 'red',
        });
        return true;
      }

      if (this.matchConfig.timeLimitSec > 0 && this.matchTimeRemaining <= 0) {
        const outcome =
          blueKills > redKills ? 'victory' : blueKills < redKills ? 'defeat' : 'draw';
        this.concludeMatch({
          outcome,
          title:
            outcome === 'victory'
              ? 'VITÓRIA DA EQUIPE AZUL'
              : outcome === 'defeat'
                ? 'VITÓRIA DA EQUIPE VERMELHA'
                : 'EMPATE TÁTICO',
          reason: `Tempo encerrado · Placar coletivo: AZUL ${blueKills} x ${redKills} VERMELHO.`,
          winnerTeam: outcome === 'victory' ? 'blue' : outcome === 'defeat' ? 'red' : undefined,
        });
        return true;
      }
    } else if (modeId === 'search_destroy') {
      const role = this.matchConfig.searchPlayerRole;
      const aliveCounts = this.bots.getTeamAliveCounts();
      const blueAlive = aliveCounts.blueBots + (this.playerAlive ? 1 : 0);
      const redAlive = aliveCounts.redBots;

      const attackAlive = role === 'attack' ? blueAlive : redAlive;
      const defenseAlive = role === 'defense' ? blueAlive : redAlive;
      const bombPlanted = this.bombStatus === 'planted' || this.bombStatus === 'defusing';

      if (this.bombStatus === 'exploded') {
        const playerWon = role === 'attack';
        this.concludeMatch({
          outcome: playerWon ? 'victory' : 'defeat',
          title: playerWon ? 'BOMBA DETONADA · VITÓRIA' : 'BOMBA DETONADA · DERROTA',
          reason: `A carga C4 explodiu no Ponto ${this.bombSiteLabel ?? 'A'}.`,
          winnerTeam: playerWon ? 'blue' : 'red',
        });
        return true;
      }

      if (this.bombStatus === 'defused') {
        const playerWon = role === 'defense';
        this.concludeMatch({
          outcome: playerWon ? 'victory' : 'defeat',
          title: playerWon ? 'BOMBA DESARMADA · VITÓRIA' : 'BOMBA DESARMADA · DERROTA',
          reason: `A equipe defensora desarmou o explosivo no Ponto ${this.bombSiteLabel ?? 'A'}.`,
          winnerTeam: playerWon ? 'blue' : 'red',
        });
        return true;
      }

      if (!bombPlanted && this.matchConfig.timeLimitSec > 0 && this.matchTimeRemaining <= 0) {
        const playerWon = role === 'defense';
        this.concludeMatch({
          outcome: playerWon ? 'victory' : 'defeat',
          title: playerWon ? 'TEMPO ESGOTADO · VITÓRIA' : 'TEMPO ESGOTADO · DERROTA',
          reason: 'Os atacantes não conseguiram plantar a bomba dentro do tempo.',
          winnerTeam: playerWon ? 'blue' : 'red',
        });
        return true;
      }

      if (defenseAlive <= 0) {
        const playerWon = role === 'attack';
        this.concludeMatch({
          outcome: playerWon ? 'victory' : 'defeat',
          title: playerWon ? 'DEFENSORES ELIMINADOS · VITÓRIA' : 'EQUIPE ELIMINADA · DERROTA',
          reason: 'Todos os defensores foram eliminados em combate.',
          winnerTeam: playerWon ? 'blue' : 'red',
        });
        return true;
      }

      if (attackAlive <= 0 && !bombPlanted) {
        const playerWon = role === 'defense';
        this.concludeMatch({
          outcome: playerWon ? 'victory' : 'defeat',
          title: playerWon ? 'ATACANTES ELIMINADOS · VITÓRIA' : 'EQUIPE ELIMINADA · DERROTA',
          reason: 'Todos os atacantes foram eliminados antes do plantio da bomba.',
          winnerTeam: playerWon ? 'blue' : 'red',
        });
        return true;
      }
    }

    return false;
  }

  private concludeMatch(opts: {
    outcome: MatchResultSummary['outcome'];
    title: string;
    reason: string;
    winnerTeam?: TeamSide;
    scoreboard?: ScoreboardEntry[];
  }): void {
    this.matchEnded = true;
    this.setPaused(true);
    soundEngine.playMatchResult(opts.outcome === 'victory' || opts.outcome === 'completed');

    const opMeta = getOperatorMetadata(this.abilities.getOperatorId());
    const modeMeta = getModeMetadata(this.matchConfig.modeId);
    const { blueKills, redKills } = this.bots.getTeamKillScores();
    const scoreboard = opts.scoreboard ?? this.buildCurrentScoreboard();
    const accuracy =
      this.shotsFired > 0 ? Math.round((this.shotsHit / this.shotsFired) * 100) : 0;

    this.callbacks.onMatchEnd({
      outcome: opts.outcome,
      title: opts.title,
      reason: opts.reason,
      modeId: this.matchConfig.modeId,
      modeName: modeMeta.name,
      mapName: this.map.name,
      operatorName: opMeta.name,
      durationSec: Math.round(this.matchElapsed),
      playerKills: this.playerKills,
      playerDeaths: this.playerDeaths,
      playerScore: this.score,
      shotsFired: this.shotsFired,
      shotsHit: this.shotsHit,
      accuracy,
      trainingTargetsHit: this.trainingTargetsHit,
      blueScore: blueKills,
      redScore: redKills,
      winnerTeam: opts.winnerTeam,
      scoreboard,
    });
  }

  private buildCurrentScoreboard(): ScoreboardEntry[] {
    const opMeta = getOperatorMetadata(this.abilities.getOperatorId());
    return this.bots.getScoreboard({
      name: `VOCÊ (${opMeta.name})`,
      team: this.playerTeam,
      alive: this.playerAlive,
      kills: this.playerKills,
      deaths: this.playerDeaths,
      score: this.score,
    });
  }

  private fireShot(isAiming: boolean, isMoving: boolean, isSprinting: boolean): void {
    const cfg = WEAPON_CONFIGS[this.activeWeaponId];
    const ammoState = this.weaponAmmo[this.activeWeaponId];

    ammoState.ammo -= 1;
    if (this.isUnlimitedAmmo()) {
      ammoState.reserve = cfg.maxReserve;
    }
    this.shotsFired += 1;
    this.fireCooldown = cfg.fireInterval;

    if (this.activeWeaponId === 'pistol') {
      soundEngine.playPistolShot();
    } else if (this.activeWeaponId === 'sniper') {
      soundEngine.playSniperShot();
    } else {
      soundEngine.playRifleShot();
    }

    this.weaponView.triggerShot(isAiming);
    this.shotAnimPulseTimer = 0.14;
    this.playerCharacterRig.triggerShoot();

    this.recoilPitchOffset = Math.min(
      0.24,
      this.recoilPitchOffset + (isAiming ? cfg.recoilPitchAds : cfg.recoilPitchHip)
    );
    this.yaw += (Math.random() - 0.5) * cfg.recoilYawJitter;
    this.cameraShake = Math.max(this.cameraShake, cfg.cameraShake);

    let spread = isAiming ? cfg.adsSpread : cfg.hipSpread;
    if (isMoving) spread += isAiming ? cfg.moveSpreadBonus * 0.45 : cfg.moveSpreadBonus;
    if (isSprinting || !this.isGrounded) spread += 0.028;

    this.camera.getWorldPosition(this._shootOrigin);
    this.camera.getWorldDirection(this._shootDir);
    if (spread > 0) {
      this._shootDir.x += (Math.random() - 0.5) * spread;
      this._shootDir.y += (Math.random() - 0.5) * spread;
      this._shootDir.z += (Math.random() - 0.5) * spread;
      this._shootDir.normalize();
    }

    this.bots.notifyPlayerGunshot(this.playerPos, this.activeWeaponId === 'pistol' ? 24 : 38);

    this._raycaster.set(this._shootOrigin, this._shootDir);
    this._raycaster.far = cfg.range;

    const worldHits = this._raycaster.intersectObjects(this.map.worldMeshes, true);
    const botHits = this._raycaster.intersectObjects(this.bots.getRaycastObjects(), false);
    const rangeHits =
      this.matchConfig.modeId === 'training'
        ? this._raycaster.intersectObjects(this.trainingTargets.getRaycastObjects(), false)
        : [];

    const nearestWorldDist = worldHits.length > 0 ? worldHits[0].distance : Infinity;
    const nearestBotHit = botHits.length > 0 ? botHits[0] : null;
    const nearestRangeHit = rangeHits.length > 0 ? rangeHits[0] : null;

    const botDist = nearestBotHit ? nearestBotHit.distance : Infinity;
    const rangeDist = nearestRangeHit ? nearestRangeHit.distance : Infinity;

    this.weaponView.getMuzzleWorldPosition(this._muzzlePos);
    const tracerKind = this.activeWeaponId === 'sniper' ? 'sniper' : 'player';
    this.effects.spawnMuzzleSmoke(this._muzzlePos, this._shootDir);
    this._right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    this.effects.spawnShellCasing(this._shootOrigin, this._right, this._shootDir);

    if (nearestBotHit && botDist < nearestWorldDist && botDist <= rangeDist) {
      const data = nearestBotHit.object.userData as HitboxUserData;
      const res = this.bots.applyHit(
        data.targetId,
        data.zone,
        cfg.bodyDamage,
        cfg.headDamage,
        this.playerPos,
        'player'
      );

      this.effects.spawnBulletTracer(this._muzzlePos, nearestBotHit.point, tracerKind);
      if (nearestBotHit.face) {
        this._hitNormal
          .copy(nearestBotHit.face.normal)
          .transformDirection(nearestBotHit.object.matrixWorld);
      } else {
        this._hitNormal.copy(this._shootDir).negate();
      }
      this.effects.spawnImpactSparks(nearestBotHit.point, this._hitNormal, res.hit);

      if (res.hit) {
        this.shotsHit += 1;
        this.score += res.points;
        this.hitMarker = res.zone;
        this.hitMarkerTimer = 0.18;
        soundEngine.playHitMarker(res.zone === 'head');
        if (res.eliminated) {
          this.targetsEliminated += 1;
          this.playerKills += 1;
          this.effects.spawnEliminationBurst(res.worldCenter.setY(1.15));
          soundEngine.playTargetDown();
          if (this.matchConfig.modeId !== 'search_destroy') {
            this.hp = Math.min(this.maxHp, this.hp + 8);
          }
          this.weaponAmmo.rifle.reserve = Math.min(
            WEAPON_CONFIGS.rifle.maxReserve,
            this.weaponAmmo.rifle.reserve + 15
          );
          this.weaponAmmo.pistol.reserve = Math.min(
            WEAPON_CONFIGS.pistol.maxReserve,
            this.weaponAmmo.pistol.reserve + 6
          );
          this.weaponAmmo.sniper.reserve = Math.min(
            WEAPON_CONFIGS.sniper.maxReserve,
            this.weaponAmmo.sniper.reserve + 2
          );
        }
      }
    } else if (nearestRangeHit && rangeDist < nearestWorldDist) {
      const data = nearestRangeHit.object.userData as HitboxUserData;
      const res = this.trainingTargets.applyHit(
        data.targetId,
        data.zone,
        cfg.bodyDamage,
        cfg.headDamage
      );
      this.effects.spawnBulletTracer(this._muzzlePos, nearestRangeHit.point, tracerKind);
      this._hitNormal.copy(this._shootDir).negate();
      this.effects.spawnImpactSparks(nearestRangeHit.point, this._hitNormal, res.hit);

      if (res.hit) {
        this.shotsHit += 1;
        this.score += res.points;
        this.hitMarker = res.zone;
        this.hitMarkerTimer = 0.18;
        soundEngine.playHitMarker(res.zone === 'head');
        if (res.eliminated) {
          this.trainingTargetsHit += 1;
          this.effects.spawnEliminationBurst(res.worldCenter);
          soundEngine.playTargetDown();
        }
      }
    } else if (worldHits.length > 0) {
      const hit = worldHits[0];
      this.effects.spawnBulletTracer(this._muzzlePos, hit.point, tracerKind);
      if (hit.face) {
        this._hitNormal.copy(hit.face.normal).transformDirection(hit.object.matrixWorld);
      } else {
        this._hitNormal.copy(this._shootDir).negate();
      }
      this.effects.spawnImpactSparks(hit.point, this._hitNormal, false);
    } else {
      this._farEnd.copy(this._shootOrigin).addScaledVector(this._shootDir, 85);
      this.effects.spawnBulletTracer(this._muzzlePos, this._farEnd, tracerKind);
    }

    this.emitHud(isAiming, isSprinting, isMoving);
  }

  private moveWithCollision(dx: number, dz: number): void {
    const feetY = this.playerPos.y - EYE_HEIGHT;
    const headY = this.playerPos.y + 0.15;
    const MAX_STEP_UP = 0.36;

    const nextX = THREE.MathUtils.clamp(
      this.playerPos.x + dx,
      this.map.bounds.minX,
      this.map.bounds.maxX
    );
    if (!this.collidesAt(nextX, this.playerPos.z, feetY, headY)) {
      this.playerPos.x = nextX;
    } else if (
      this.isGrounded &&
      !this.collidesAt(nextX, this.playerPos.z, feetY + MAX_STEP_UP, headY + MAX_STEP_UP)
    ) {
      const stepFloor = this.getSupportingFloorHeight(nextX, this.playerPos.z, feetY + MAX_STEP_UP);
      if (stepFloor > feetY && stepFloor <= feetY + MAX_STEP_UP) {
        this.playerPos.x = nextX;
        this.playerPos.y = stepFloor + EYE_HEIGHT;
      }
    }

    const updatedFeetY = this.playerPos.y - EYE_HEIGHT;
    const updatedHeadY = this.playerPos.y + 0.15;
    const nextZ = THREE.MathUtils.clamp(
      this.playerPos.z + dz,
      this.map.bounds.minZ,
      this.map.bounds.maxZ
    );
    if (!this.collidesAt(this.playerPos.x, nextZ, updatedFeetY, updatedHeadY)) {
      this.playerPos.z = nextZ;
    } else if (
      this.isGrounded &&
      !this.collidesAt(
        this.playerPos.x,
        nextZ,
        updatedFeetY + MAX_STEP_UP,
        updatedHeadY + MAX_STEP_UP
      )
    ) {
      const stepFloor = this.getSupportingFloorHeight(
        this.playerPos.x,
        nextZ,
        updatedFeetY + MAX_STEP_UP
      );
      if (stepFloor > updatedFeetY && stepFloor <= updatedFeetY + MAX_STEP_UP) {
        this.playerPos.z = nextZ;
        this.playerPos.y = stepFloor + EYE_HEIGHT;
      }
    }
  }

  private collidesAt(x: number, z: number, feetY: number, headY: number): boolean {
    const colliders: AABBCollider[] = this.map.colliders;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (feetY >= c.maxY - 0.18 || headY <= c.minY) continue;
      if (
        x + PLAYER_RADIUS > c.minX &&
        x - PLAYER_RADIUS < c.maxX &&
        z + PLAYER_RADIUS > c.minZ &&
        z - PLAYER_RADIUS < c.maxZ
      ) {
        return true;
      }
    }
    return false;
  }

  private getSupportingFloorHeight(x: number, z: number, currentFeetY: number): number {
    let highest = 0;
    const colliders = this.map.colliders;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (
        x + PLAYER_RADIUS * 0.7 > c.minX &&
        x - PLAYER_RADIUS * 0.7 < c.maxX &&
        z + PLAYER_RADIUS * 0.7 > c.minZ &&
        z - PLAYER_RADIUS * 0.7 < c.maxZ
      ) {
        if (currentFeetY >= c.maxY - 0.35 && c.maxY > highest) {
          highest = c.maxY;
        }
      }
    }
    return highest;
  }

  private buildHudState(
    isAiming = this.isCurrentlyAiming(),
    isSprinting = false,
    isMoving = false
  ): HUDState {
    const cfg = WEAPON_CONFIGS[this.activeWeaponId];
    const ammoState = this.weaponAmmo[this.activeWeaponId];

    let spread = isAiming
      ? this.activeWeaponId === 'sniper'
        ? 2
        : 4
      : Math.round(cfg.hipSpread * 780);
    if (isMoving) spread += isAiming ? 3 : 8;
    if (isSprinting || !this.isGrounded) spread += 12;
    spread += Math.round(this.recoilPitchOffset * 90);

    const opMeta = getOperatorMetadata(this.abilities.getOperatorId());
    const modeMeta = getModeMetadata(this.matchConfig.modeId);
    const { blueKills, redKills } = this.bots.getTeamKillScores();
    const aliveCounts = this.bots.getTeamAliveCounts();

    return {
      hp: this.hp,
      maxHp: this.maxHp,
      weaponId: this.activeWeaponId,
      weaponName: cfg.name,
      ammo: ammoState.ammo,
      magSize: cfg.magSize,
      reserveAmmo: ammoState.reserve,
      unlimitedAmmo: this.isUnlimitedAmmo(),
      weaponSlots: WEAPON_ORDER.map((id) => ({
        id,
        shortLabel: WEAPON_CONFIGS[id].shortLabel,
        ammo: this.weaponAmmo[id].ammo,
        reserve: this.weaponAmmo[id].reserve,
      })),
      isReloading: this.isReloading,
      reloadProgress: this.isReloading ? Math.min(1, this.reloadTimer / cfg.reloadDuration) : 0,
      isAiming,
      isSprinting,
      isMoving,
      isGrounded: this.isGrounded,
      crosshairSpread: spread,
      hitMarker: this.hitMarker,
      damageFlash: this.damageFlash,
      targetsEliminated: this.targetsEliminated,
      activeTargets: this.bots.getAliveCount(true),
      totalTargets: this.bots.getTotalCount(true),
      difficulty: this.settings.difficulty,
      mapId: this.map.id,
      mapName: this.map.name,
      operatorId: opMeta.id,
      operatorName: opMeta.name,
      abilityName: opMeta.abilityName,
      abilityPhase: this.abilities.getPhase(),
      abilityTimeRemaining: this.abilities.getTimeRemaining(),
      abilityDurationTotal: opMeta.durationSec,
      abilityCooldownTotal: opMeta.cooldownSec,
      shieldHp: this.abilities.getShieldHp(),
      shieldMaxHp: this.abilities.getShieldMaxHp(),
      reconBlips: this.abilities.buildReconBlips(this.playerPos, this.yaw, this.bots),
      score: this.score,
      wave: this.wave,
      shotsFired: this.shotsFired,
      shotsHit: this.shotsHit,
      isPointerLocked: this.isPointerLocked,

      modeId: this.matchConfig.modeId,
      modeName: modeMeta.name,
      playerTeam: this.playerTeam,
      searchPlayerRole: this.matchConfig.searchPlayerRole,
      matchTimeRemaining: this.matchTimeRemaining,
      matchElapsed: this.matchElapsed,
      killLimit: this.matchConfig.killLimit,
      blueScore: blueKills,
      redScore: redKills,
      blueAlive: aliveCounts.blueBots + (this.playerAlive ? 1 : 0),
      redAlive: aliveCounts.redBots,
      playerKills: this.playerKills,
      playerDeaths: this.playerDeaths,
      playerRespawnTimer: Math.max(0, this.playerRespawnTimer),
      trainingTargetsHit: this.trainingTargetsHit,
      bombStatus: this.bombStatus,
      bombSiteLabel: this.bombSiteLabel,
      bombTimerRemaining: this.bombTimerRemaining,
      bombActionProgress: this.bombActionProgress,
      canInteractBomb: this.canInteractBomb,
      bombInteractAction: this.bombInteractAction,
      nearSiteLabel: this.nearSiteLabel,
      scoreboard: this.buildCurrentScoreboard(),
    };
  }

  private emitHud(isAiming?: boolean, isSprinting?: boolean, isMoving?: boolean): void {
    this.callbacks.onHudUpdate(this.buildHudState(isAiming, isSprinting, isMoving));
  }

  public dispose(): void {
    this.isDisposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.unbindEvents();
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock?.();
    }
    this.effects.dispose();
    this.trainingTargets.dispose();
    this.bombObjective.dispose();
    this.abilities.dispose();
    this.bots.dispose();
    this.playerCharacterRig.dispose();
    this.weaponView.dispose();
    this.scene.remove(this.map.group);
    this.map.dispose();
    this.textures.dispose();
    this.composer?.dispose();
    this.envRT.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
