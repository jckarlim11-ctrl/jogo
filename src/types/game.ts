import type * as THREE from 'three';

export type MapId =
  | 'urban_strike'
  | 'military_base'
  | 'industrial_zone'
  | 'desert_outpost';

export type OperatorId =
  | 'assault'
  | 'sentinel'
  | 'recon'
  | 'medic'
  | 'engineer'
  | 'ghost';

export type AbilityPhase = 'ready' | 'active' | 'cooldown';

export type GameModeId =
  | 'deathmatch'
  | 'team_elimination'
  | 'training'
  | 'search_destroy';

export type TeamSide = 'blue' | 'red' | 'ffa';

export type SearchRole = 'attack' | 'defense';

export type AmmoMode = 'normal' | 'unlimited';

export type BombStatus =
  | 'idle'
  | 'planting'
  | 'planted'
  | 'defusing'
  | 'exploded'
  | 'defused';

export type GameScreen =
  | 'menu'
  | 'modeSelect'
  | 'mapSelect'
  | 'operatorSelect'
  | 'matchIntro'
  | 'playing'
  | 'paused'
  | 'results'
  | 'gameover';

export type GraphicsQuality = 'low' | 'medium' | 'high';

export type DifficultyLevel = 'easy' | 'normal' | 'hard';

export type BotState =
  | 'IDLE'
  | 'PATROL'
  | 'ALERT'
  | 'CHASE'
  | 'ATTACK'
  | 'COVER'
  | 'DEAD';

export interface MatchConfig {
  modeId: GameModeId;
  combatantCount: number; // Mata-Mata: 4..10; Team/S&D: 4..10 (2v2..5v5); Training: 0..8 bots
  timeLimitSec: number; // Match clock limit (e.g. 180, 240, 300; Training uses 0 = free)
  killLimit: number; // 30 for deathmatch, 50 for team_elimination, 0 otherwise
  ammoMode: AmmoMode; // Used in training
  searchPlayerRole: SearchRole; // Used in search_destroy ('attack' | 'defense')
}

export interface GameSettings {
  sensitivity: number; // 0.3 to 2.5
  soundEnabled: boolean;
  graphicsQuality: GraphicsQuality;
  invertY: boolean;
  aimToggle: boolean;
  fov: number; // 65 to 95
  difficulty: DifficultyLevel;
  selectedMapId: MapId;
  selectedOperatorId: OperatorId;
  selectedModeId: GameModeId;
  matchConfig: MatchConfig;
}

export const DEFAULT_MATCH_CONFIG: MatchConfig = {
  modeId: 'deathmatch',
  combatantCount: 10,
  timeLimitSec: 240,
  killLimit: 30,
  ammoMode: 'unlimited',
  searchPlayerRole: 'attack',
};

export const DEFAULT_SETTINGS: GameSettings = {
  sensitivity: 1.0,
  soundEnabled: true,
  graphicsQuality: 'medium',
  invertY: false,
  aimToggle: true,
  fov: 75,
  difficulty: 'normal',
  selectedMapId: 'urban_strike',
  selectedOperatorId: 'assault',
  selectedModeId: 'deathmatch',
  matchConfig: DEFAULT_MATCH_CONFIG,
};

export type WeaponId = 'rifle' | 'pistol' | 'sniper';

export interface WeaponSlotSummary {
  id: WeaponId;
  shortLabel: string;
  ammo: number;
  reserve: number;
}

export interface ReconBlip {
  id: string;
  distance: number;
  bearingDeg: number; // -180..180 relative to player yaw
}

export interface ScoreboardEntry {
  id: string;
  name: string;
  team: TeamSide;
  isPlayer: boolean;
  alive: boolean;
  kills: number;
  deaths: number;
  score: number;
}

export interface MatchResultSummary {
  outcome: 'victory' | 'defeat' | 'draw' | 'completed';
  title: string;
  reason: string;
  modeId: GameModeId;
  modeName: string;
  mapName: string;
  operatorName: string;
  durationSec: number;
  playerKills: number;
  playerDeaths: number;
  playerScore: number;
  shotsFired: number;
  shotsHit: number;
  accuracy: number;
  trainingTargetsHit: number;
  blueScore: number;
  redScore: number;
  winnerTeam?: TeamSide;
  scoreboard: ScoreboardEntry[];
}

export interface HUDState {
  hp: number;
  maxHp: number;
  weaponId: WeaponId;
  weaponName: string;
  ammo: number;
  magSize: number;
  reserveAmmo: number;
  unlimitedAmmo: boolean;
  weaponSlots: WeaponSlotSummary[];
  isReloading: boolean;
  reloadProgress: number; // 0..1
  isAiming: boolean;
  isSprinting: boolean;
  isMoving: boolean;
  isGrounded: boolean;
  crosshairSpread: number; // px
  hitMarker: 'none' | 'body' | 'head';
  damageFlash: number; // 0..1
  targetsEliminated: number;
  activeTargets: number;
  totalTargets: number;
  difficulty: DifficultyLevel;
  mapId: MapId;
  mapName: string;
  operatorId: OperatorId;
  operatorName: string;
  abilityName: string;
  abilityPhase: AbilityPhase;
  abilityTimeRemaining: number;
  abilityDurationTotal: number;
  abilityCooldownTotal: number;
  shieldHp: number;
  shieldMaxHp: number;
  reconBlips: ReconBlip[];
  score: number;
  wave: number;
  shotsFired: number;
  shotsHit: number;
  isPointerLocked: boolean;

  // v0.6 Mode & Match Lifecycle HUD fields
  modeId: GameModeId;
  modeName: string;
  playerTeam: TeamSide;
  searchPlayerRole: SearchRole;
  matchTimeRemaining: number; // seconds remaining (0 in free training)
  matchElapsed: number;
  killLimit: number;
  blueScore: number;
  redScore: number;
  blueAlive: number;
  redAlive: number;
  playerKills: number;
  playerDeaths: number;
  playerRespawnTimer: number; // > 0 when waiting to respawn
  trainingTargetsHit: number;
  bombStatus: BombStatus;
  bombSiteLabel: 'A' | 'B' | null;
  bombTimerRemaining: number; // explosion countdown when planted
  bombActionProgress: number; // 0..1 when planting or defusing
  canInteractBomb: boolean;
  bombInteractAction: 'plant' | 'defuse' | null;
  nearSiteLabel: 'A' | 'B' | null;
  scoreboard: ScoreboardEntry[];
}

export interface AABBCollider {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  tag?: string;
}

export interface MapBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface InputState {
  moveX: number; // -1..1 (strafe left/right)
  moveY: number; // -1..1 (forward +1, backward -1)
  sprint: boolean;
  firing: boolean;
  aiming: boolean;
  jumpRequested: boolean;
  reloadRequested: boolean;
}

export interface HitboxUserData {
  targetId: string;
  zone: 'head' | 'body';
}

export interface BombSiteDef {
  id: 'A' | 'B';
  label: string;
  position: THREE.Vector3;
  radius: number;
}

export interface MapBuildResult {
  id: MapId;
  name: string;
  group: THREE.Group;
  colliders: AABBCollider[];
  worldMeshes: THREE.Object3D[];
  spawnPoints: THREE.Vector3[];
  patrolWaypoints: THREE.Vector3[];
  coverPoints: THREE.Vector3[];
  bounds: MapBounds;
  fog: THREE.FogExp2 | THREE.Fog;
  playerSpawn: { position: THREE.Vector3; yaw: number };
  dispose: () => void;
}

