import * as THREE from 'three';
import type {
  AABBCollider,
  BombSiteDef,
  BombStatus,
  BotState,
  DifficultyLevel,
  GameModeId,
  HitboxUserData,
  MapBounds,
  MapBuildResult,
  ScoreboardEntry,
  SearchRole,
  TeamSide,
} from '../types/game';
import {
  createHumanAnimationController,
  createHumanSkeleton,
  createUniformTextures,
  type HumanAnimationController,
} from './operators/humanSkeleton';
import { soundEngine } from './sound';

export interface BotHitResult {
  hit: boolean;
  zone: 'head' | 'body';
  eliminated: boolean;
  damage: number;
  points: number;
  worldCenter: THREE.Vector3;
}

export interface BotShotEvent {
  origin: THREE.Vector3;
  target: THREE.Vector3;
  hitPlayer: boolean;
  damage: number;
  tracerTeam: TeamSide;
}

export interface BotUpdateResult {
  shots: BotShotEvent[];
  aiPlantSite: BombSiteDef | null;
  aiDefusing: boolean;
}

interface DifficultyProfile {
  accuracy: number;
  reactionTime: number;
  fireInterval: number;
  visionRange: number;
  fovCos: number;
  damage: number;
  speedMult: number;
}

const DIFFICULTY_PROFILES: Record<DifficultyLevel, DifficultyProfile> = {
  easy: {
    accuracy: 0.34,
    reactionTime: 0.85,
    fireInterval: 0.56,
    visionRange: 30,
    fovCos: 0.35,
    damage: 6,
    speedMult: 0.86,
  },
  normal: {
    accuracy: 0.54,
    reactionTime: 0.45,
    fireInterval: 0.36,
    visionRange: 38,
    fovCos: 0.2,
    damage: 9,
    speedMult: 1.0,
  },
  hard: {
    accuracy: 0.76,
    reactionTime: 0.22,
    fireInterval: 0.24,
    visionRange: 46,
    fovCos: 0.0,
    damage: 13,
    speedMult: 1.12,
  },
};

const MAX_BOT_POOL = 9;
const BOT_RADIUS = 0.46;
const BOT_MAX_HP = 100;
const BOT_MAG_SIZE = 24;
const BOT_RELOAD_TIME = 1.85;
const BOT_RESPAWN_DELAY = 3.6;
const WALK_SPEED = 2.6;
const RUN_SPEED = 4.7;

const DEFAULT_WAYPOINTS: THREE.Vector3[] = [
  new THREE.Vector3(-14, 0, -18),
  new THREE.Vector3(0, 0, -17),
  new THREE.Vector3(14, 0, -14),
  new THREE.Vector3(-15, 0, 0),
  new THREE.Vector3(0, 0, -4),
  new THREE.Vector3(15, 0, 1),
  new THREE.Vector3(-14, 0, 16),
  new THREE.Vector3(12, 0, 16),
  new THREE.Vector3(-5, 0, -26),
  new THREE.Vector3(6, 0, -26),
];

const BLUE_NAMES = ['ALPHA-1', 'ALPHA-2', 'ALPHA-3', 'ALPHA-4'];
const RED_NAMES = ['OMEGA-1', 'OMEGA-2', 'OMEGA-3', 'OMEGA-4', 'OMEGA-5'];
const FFA_NAMES = [
  'SPECTRE',
  'VIPER',
  'NOMAD',
  'RAVEN',
  'KESTREL',
  'FALCON',
  'VECTOR',
  'COBRA',
  'HUNTER',
];

export interface BotTargetSnapshot {
  id: string;
  team: TeamSide;
  position: THREE.Vector3;
  chestPos: THREE.Vector3;
  distance: number;
}

export interface BotUpdateOptions {
  stealthFactor?: number;
  reconActive?: boolean;
  reconRange?: number;
  playerAlive?: boolean;
  bombStatus?: BombStatus;
  plantedBombPos?: THREE.Vector3 | null;
}

export interface BotMatchSetup {
  modeId: GameModeId;
  activeBotCount: number;
  blueBotCount: number;
  redBotCount: number;
  respawnEnabled: boolean;
  playerTeam: TeamSide;
  searchPlayerRole: SearchRole;
  blueSpawns?: THREE.Vector3[];
  redSpawns?: THREE.Vector3[];
  bombSites?: BombSiteDef[];
}

interface SoldierBot {
  id: string;
  slotIndex: number;
  displayName: string;
  active: boolean;
  team: TeamSide;
  kills: number;
  deaths: number;
  score: number;
  assignedSiteIndex: number;

  root: THREE.Group;
  bodyPivot: THREE.Group;
  torsoMesh: THREE.Mesh;
  vestMesh: THREE.Mesh;
  headMesh: THREE.Mesh;
  helmetMesh: THREE.Mesh;
  visorMesh: THREE.Mesh;
  anim: HumanAnimationController;
  muzzleFlash: THREE.Group;
  muzzlePoint: THREE.Object3D;
  hpBarGroup: THREE.Group;
  hpBarFill: THREE.Mesh;
  hpFillMat: THREE.MeshBasicMaterial;
  reconBeacon: THREE.Mesh;
  uniformMat: THREE.MeshStandardMaterial;
  vestMat: THREE.MeshStandardMaterial;
  helmetMat: THREE.MeshStandardMaterial;
  visorMat: THREE.MeshStandardMaterial;

  state: BotState;
  hp: number;
  ammo: number;
  reloadTimer: number;
  stateTimer: number;
  perceptionTimer: number;
  reactionTimer: number;
  fireCooldown: number;
  muzzleTimer: number;
  respawnTimer: number;
  hitFlashTimer: number;
  attackRecoil: number;

  yaw: number;
  walkPhase: number;
  crouchAmount: number;
  deathFall: number;

  targetPos: THREE.Vector3;
  lastKnownTargetPos: THREE.Vector3;
  hasLastKnown: boolean;
  engagedTargetId: 'player' | string | null;
  waypointIndex: number;

  lastCheckPos: THREE.Vector3;
  stuckCheckTimer: number;
  detourTimer: number;
  detourDir: number;
}

export class BotManager {
  private scene: THREE.Scene;
  private colliders: AABBCollider[];
  private spawnPoints: THREE.Vector3[] = DEFAULT_WAYPOINTS;
  private patrolWaypoints: THREE.Vector3[] = DEFAULT_WAYPOINTS;
  private coverPoints: THREE.Vector3[] = [];
  private bounds: MapBounds = { minX: -34.2, maxX: 34.2, minZ: -35.2, maxZ: 35.2 };
  private bots: SoldierBot[] = [];
  private hitMeshes: THREE.Object3D[] = [];
  private disposables: Array<{ dispose: () => void }> = [];
  private difficulty: DifficultyLevel = 'normal';
  private enableShadows: boolean;

  // v0.6 Match Mode state
  private modeId: GameModeId = 'training';
  private respawnEnabled = true;
  private playerTeam: TeamSide = 'ffa';
  private searchPlayerRole: SearchRole = 'attack';
  private blueSpawns: THREE.Vector3[] = [];
  private redSpawns: THREE.Vector3[] = [];
  private bombSites: BombSiteDef[] = [];
  private blueTeamKills = 0;
  private redTeamKills = 0;

  // Shared materials
  private bootMat: THREE.MeshStandardMaterial;
  private skinMat: THREE.MeshStandardMaterial;
  private gunSteelMat: THREE.MeshStandardMaterial;
  private gunPolymerMat: THREE.MeshStandardMaterial;
  private flashMat: THREE.MeshBasicMaterial;
  private hpBgMat: THREE.MeshBasicMaterial;
  private reconBeaconMat: THREE.MeshBasicMaterial;

  // Reusable zero-GC math helpers
  private readonly _raycaster = new THREE.Raycaster();
  private readonly _toTarget = new THREE.Vector3();
  private readonly _botForward = new THREE.Vector3();
  private readonly _eyeOrigin = new THREE.Vector3();
  private readonly _targetEye = new THREE.Vector3();
  private readonly _moveDir = new THREE.Vector3();
  private readonly _muzzleWorld = new THREE.Vector3();
  private readonly _coverCandidate = new THREE.Vector3();
  private readonly _awayFromThreat = new THREE.Vector3();

  constructor(
    scene: THREE.Scene,
    map: Pick<MapBuildResult, 'colliders' | 'spawnPoints' | 'patrolWaypoints' | 'coverPoints' | 'bounds'>,
    difficulty: DifficultyLevel,
    enableShadows: boolean
  ) {
    this.scene = scene;
    this.colliders = map.colliders;
    this.setMapContext(map);
    this.difficulty = difficulty;
    this.enableShadows = enableShadows;

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      this.disposables.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      this.disposables.push(m);
      return m;
    };

    this.bootMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#181a1e', roughness: 0.78, metalness: 0.1 })
    );
    this.skinMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#27292e', roughness: 0.82, metalness: 0.05 })
    );
    this.gunSteelMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#14171c', roughness: 0.3, metalness: 0.88 })
    );
    this.gunPolymerMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#262b33', roughness: 0.72, metalness: 0.12 })
    );
    this.flashMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: '#ffcf6b',
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.hpBgMat = trackMat(new THREE.MeshBasicMaterial({ color: '#0f172a' }));
    this.reconBeaconMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: '#22d3ee',
        transparent: true,
        opacity: 0.9,
        depthTest: false,
      })
    );

    const { map: botUniformMap, normalMap: botFabricNormal } = createUniformTextures(
      '#ffffff',
      '#e2e8f0',
      '#cbd5e1'
    );
    if (botUniformMap) this.disposables.push(botUniformMap);
    if (botFabricNormal) this.disposables.push(botFabricNormal);

    const thighGeo = trackGeo(new THREE.CylinderGeometry(0.095, 0.072, 0.42, 10));
    const shinGeo = trackGeo(new THREE.CylinderGeometry(0.068, 0.052, 0.37, 10));
    const kneeCapGeo = trackGeo(
      new THREE.SphereGeometry(0.066, 8, 6, 0, Math.PI, 0, Math.PI * 0.75)
    );
    const bootCollarGeo = trackGeo(new THREE.CylinderGeometry(0.062, 0.065, 0.12, 8));
    const bootVampGeo = trackGeo(new THREE.BoxGeometry(0.118, 0.075, 0.21));
    const bootToeGeo = trackGeo(new THREE.SphereGeometry(0.058, 8, 6));
    const bootSoleGeo = trackGeo(new THREE.BoxGeometry(0.126, 0.032, 0.26));

    const pelvisGeo = trackGeo(new THREE.CylinderGeometry(0.165, 0.185, 0.16, 12));
    const beltGeo = trackGeo(new THREE.CylinderGeometry(0.182, 0.182, 0.06, 12));
    const abdomenGeo = trackGeo(new THREE.CylinderGeometry(0.185, 0.16, 0.24, 12));
    const chestProfile = [
      new THREE.Vector2(0.01, -0.05),
      new THREE.Vector2(0.16, -0.02),
      new THREE.Vector2(0.195, 0.08),
      new THREE.Vector2(0.215, 0.18),
      new THREE.Vector2(0.175, 0.25),
      new THREE.Vector2(0.08, 0.27),
    ];
    const chestGeo = trackGeo(new THREE.LatheGeometry(chestProfile, 14));
    const vestPlateGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.36, 0.32));
    const packGeo = trackGeo(new THREE.BoxGeometry(0.26, 0.32, 0.13));
    const pouchGeo = trackGeo(new THREE.BoxGeometry(0.078, 0.115, 0.05));

    const neckGeo = trackGeo(new THREE.CylinderGeometry(0.058, 0.068, 0.11, 10));
    const headGeo = trackGeo(new THREE.SphereGeometry(0.108, 14, 12));
    const jawGeo = trackGeo(new THREE.CylinderGeometry(0.088, 0.062, 0.095, 10));
    const helmetGeo = trackGeo(
      new THREE.SphereGeometry(0.124, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58)
    );
    const gogglesGeo = trackGeo(new THREE.BoxGeometry(0.172, 0.05, 0.05));

    const shoulderPadGeo = trackGeo(
      new THREE.SphereGeometry(0.072, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.65)
    );
    const armUpperGeo = trackGeo(new THREE.CylinderGeometry(0.062, 0.052, 0.25, 8));
    const armForeGeo = trackGeo(new THREE.CylinderGeometry(0.052, 0.04, 0.23, 8));
    const gloveGeo = trackGeo(new THREE.BoxGeometry(0.058, 0.085, 0.072));
    const gunBodyGeo = trackGeo(new THREE.BoxGeometry(0.056, 0.095, 0.38));
    const gunHandguardGeo = trackGeo(new THREE.BoxGeometry(0.048, 0.068, 0.22));
    const gunBarrelGeo = trackGeo(new THREE.CylinderGeometry(0.014, 0.016, 0.3, 8));
    const gunMagGeo = trackGeo(new THREE.BoxGeometry(0.034, 0.13, 0.062));
    const gunStockGeo = trackGeo(new THREE.BoxGeometry(0.044, 0.1, 0.18));
    const flashPlaneGeo = trackGeo(new THREE.PlaneGeometry(0.22, 0.22));

    const hpBgGeo = trackGeo(new THREE.PlaneGeometry(0.76, 0.095));
    const hpFillGeo = trackGeo(new THREE.PlaneGeometry(0.72, 0.06));
    const reconBeaconGeo = trackGeo(new THREE.OctahedronGeometry(0.19, 0));

    for (let i = 0; i < MAX_BOT_POOL; i++) {
      const id = `bot-${i}`;
      const root = new THREE.Group();
      const bodyPivot = new THREE.Group();
      root.add(bodyPivot);

      const { rootBone, bones, skeleton } = createHumanSkeleton();
      bodyPivot.add(rootBone);

      const uniformMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: '#3b4638',
          map: botUniformMap ?? undefined,
          normalMap: botFabricNormal ?? undefined,
          normalScale: new THREE.Vector2(0.45, 0.45),
          roughness: 0.84,
          metalness: 0.06,
        })
      );
      const vestMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: '#222730',
          normalMap: botFabricNormal ?? undefined,
          normalScale: new THREE.Vector2(0.3, 0.3),
          roughness: 0.56,
          metalness: 0.26,
        })
      );
      const helmetMat = trackMat(
        new THREE.MeshStandardMaterial({ color: '#2c332b', roughness: 0.46, metalness: 0.35 })
      );
      const visorMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: '#f59e0b',
          emissive: '#92400e',
          emissiveIntensity: 0.45,
          roughness: 0.18,
          metalness: 0.85,
        })
      );
      const hpFillMat = trackMat(new THREE.MeshBasicMaterial({ color: '#22c55e' }));

      const attachLeg = (
        side: -1 | 1,
        thighBone: THREE.Bone,
        shinBone: THREE.Bone,
        footBone: THREE.Bone
      ) => {
        const thigh = new THREE.Mesh(thighGeo, uniformMat);
        thigh.position.y = -0.21;
        thigh.scale.set(1, 1, 1.08);
        thigh.castShadow = this.enableShadows;
        thighBone.add(thigh);

        const holster = new THREE.Mesh(pouchGeo, vestMat);
        holster.position.set(side * 0.088, -0.2, 0.01);
        thighBone.add(holster);

        const knee = new THREE.Mesh(kneeCapGeo, vestMat);
        knee.rotation.y = Math.PI / 2;
        knee.position.set(0, -0.01, 0.024);
        shinBone.add(knee);

        const shin = new THREE.Mesh(shinGeo, uniformMat);
        shin.position.y = -0.2;
        shin.castShadow = this.enableShadows;
        shinBone.add(shin);

        const collar = new THREE.Mesh(bootCollarGeo, this.bootMat);
        collar.position.set(0, 0.02, 0);
        const vamp = new THREE.Mesh(bootVampGeo, this.bootMat);
        vamp.position.set(0, -0.035, 0.045);
        const toe = new THREE.Mesh(bootToeGeo, this.bootMat);
        toe.scale.set(1, 0.68, 1.15);
        toe.position.set(0, -0.042, 0.13);
        const sole = new THREE.Mesh(bootSoleGeo, this.gunPolymerMat);
        sole.position.set(0, -0.072, 0.055);
        footBone.add(collar, vamp, toe, sole);
      };

      attachLeg(1, bones.thighL, bones.shinL, bones.footL);
      attachLeg(-1, bones.thighR, bones.shinR, bones.footR);

      const pelvis = new THREE.Mesh(pelvisGeo, uniformMat);
      pelvis.scale.set(1.22, 1, 0.78);
      pelvis.position.y = 0.02;
      pelvis.castShadow = this.enableShadows;
      const belt = new THREE.Mesh(beltGeo, this.bootMat);
      belt.scale.set(1.24, 1, 0.82);
      belt.position.y = 0.08;
      bones.hips.add(pelvis, belt);

      const abdomen = new THREE.Mesh(abdomenGeo, uniformMat);
      abdomen.scale.set(1.22, 1, 0.78);
      abdomen.position.y = 0.11;
      bones.spine.add(abdomen);

      const torsoMesh = new THREE.Mesh(chestGeo, uniformMat);
      torsoMesh.scale.set(1.16, 1, 0.72);
      torsoMesh.castShadow = this.enableShadows;
      torsoMesh.receiveShadow = true;
      torsoMesh.userData = { targetId: id, zone: 'body' } satisfies HitboxUserData;
      bones.chest.add(torsoMesh);

      const vestMesh = new THREE.Mesh(vestPlateGeo, vestMat);
      vestMesh.position.set(0, 0.08, 0);
      vestMesh.castShadow = this.enableShadows;
      vestMesh.userData = { targetId: id, zone: 'body' } satisfies HitboxUserData;
      bones.chest.add(vestMesh);

      const pack = new THREE.Mesh(packGeo, vestMat);
      pack.position.set(0, 0.06, -0.2);
      pack.castShadow = this.enableShadows;
      bones.chest.add(pack);

      for (const px of [-0.095, 0, 0.095]) {
        const pouch = new THREE.Mesh(pouchGeo, helmetMat);
        pouch.position.set(px, -0.02, 0.175);
        bones.chest.add(pouch);
      }

      const neck = new THREE.Mesh(neckGeo, this.skinMat);
      neck.position.y = -0.03;
      bones.neck.add(neck);

      const headMesh = new THREE.Mesh(headGeo, this.skinMat);
      headMesh.scale.set(0.92, 1.08, 1.02);
      headMesh.position.y = 0.08;
      headMesh.castShadow = this.enableShadows;
      headMesh.userData = { targetId: id, zone: 'head' } satisfies HitboxUserData;
      bones.head.add(headMesh);

      const jaw = new THREE.Mesh(jawGeo, this.skinMat);
      jaw.scale.set(0.95, 1, 1.06);
      jaw.position.set(0, 0.015, 0.014);
      bones.head.add(jaw);

      const helmetMesh = new THREE.Mesh(helmetGeo, helmetMat);
      helmetMesh.position.set(0, 0.095, -0.005);
      helmetMesh.castShadow = this.enableShadows;
      helmetMesh.userData = { targetId: id, zone: 'head' } satisfies HitboxUserData;
      bones.head.add(helmetMesh);

      const visorMesh = new THREE.Mesh(gogglesGeo, visorMat);
      visorMesh.position.set(0, 0.086, 0.098);
      visorMesh.userData = { targetId: id, zone: 'head' } satisfies HitboxUserData;
      bones.head.add(visorMesh);

      const attachArm = (
        side: -1 | 1,
        shoulderBone: THREE.Bone,
        upperBone: THREE.Bone,
        foreBone: THREE.Bone,
        handBone: THREE.Bone
      ) => {
        const pad = new THREE.Mesh(shoulderPadGeo, vestMat);
        pad.rotation.z = side * -0.45;
        pad.position.set(side * 0.03, 0.01, 0);
        shoulderBone.add(pad);

        const upper = new THREE.Mesh(armUpperGeo, uniformMat);
        upper.position.y = -0.125;
        upper.castShadow = this.enableShadows;
        upperBone.add(upper);

        const fore = new THREE.Mesh(armForeGeo, uniformMat);
        fore.position.y = -0.115;
        fore.castShadow = this.enableShadows;
        foreBone.add(fore);

        const glove = new THREE.Mesh(gloveGeo, this.bootMat);
        glove.position.set(0, -0.04, 0.01);
        handBone.add(glove);
      };

      attachArm(1, bones.shoulderL, bones.upperArmL, bones.foreArmL, bones.handL);
      attachArm(-1, bones.shoulderR, bones.upperArmR, bones.foreArmR, bones.handR);

      const gunGroup = new THREE.Group();
      gunGroup.position.set(0.01, -0.045, 0.06);
      gunGroup.rotation.set(Math.PI * 0.45, 0.22, 0.06);
      const gunBody = new THREE.Mesh(gunBodyGeo, this.gunPolymerMat);
      const gunHandguard = new THREE.Mesh(gunHandguardGeo, this.gunSteelMat);
      gunHandguard.position.set(0, 0.008, 0.26);
      const gunBarrel = new THREE.Mesh(gunBarrelGeo, this.gunSteelMat);
      gunBarrel.rotation.x = Math.PI / 2;
      gunBarrel.position.set(0, 0.016, 0.4);
      const gunMag = new THREE.Mesh(gunMagGeo, this.gunSteelMat);
      gunMag.position.set(0, -0.095, 0.09);
      gunMag.rotation.x = 0.18;
      const gunStock = new THREE.Mesh(gunStockGeo, helmetMat);
      gunStock.position.set(0, -0.01, -0.22);
      gunGroup.add(gunBody, gunHandguard, gunBarrel, gunMag, gunStock);

      const muzzlePoint = new THREE.Object3D();
      muzzlePoint.position.set(0, 0.016, 0.57);
      gunGroup.add(muzzlePoint);

      const muzzleFlash = new THREE.Group();
      const fp1 = new THREE.Mesh(flashPlaneGeo, this.flashMat);
      const fp2 = new THREE.Mesh(flashPlaneGeo, this.flashMat);
      fp2.rotation.z = Math.PI / 4;
      muzzleFlash.add(fp1, fp2);
      muzzleFlash.position.copy(muzzlePoint.position);
      muzzleFlash.visible = false;
      gunGroup.add(muzzleFlash);

      bones.handR.add(gunGroup);

      const anim = createHumanAnimationController(bodyPivot, bones, skeleton);

      const hpBarGroup = new THREE.Group();
      hpBarGroup.position.set(0, 2.15, 0);
      const hpBg = new THREE.Mesh(hpBgGeo, this.hpBgMat);
      const hpBarFill = new THREE.Mesh(hpFillGeo, hpFillMat);
      hpBarFill.position.z = 0.005;
      hpBarGroup.add(hpBg, hpBarFill);
      root.add(hpBarGroup);

      const reconBeacon = new THREE.Mesh(reconBeaconGeo, this.reconBeaconMat);
      reconBeacon.position.set(0, 2.42, 0);
      reconBeacon.renderOrder = 999;
      reconBeacon.visible = false;
      root.add(reconBeacon);

      this.scene.add(root);

      this.bots.push({
        id,
        slotIndex: i,
        displayName: FFA_NAMES[i % FFA_NAMES.length],
        active: i < 5,
        team: 'ffa',
        kills: 0,
        deaths: 0,
        score: 0,
        assignedSiteIndex: i % 2,
        root,
        bodyPivot,
        torsoMesh,
        vestMesh,
        headMesh,
        helmetMesh,
        visorMesh,
        anim,
        muzzleFlash,
        muzzlePoint,
        hpBarGroup,
        hpBarFill,
        hpFillMat,
        reconBeacon,
        uniformMat,
        vestMat,
        helmetMat,
        visorMat,
        state: 'PATROL',
        hp: BOT_MAX_HP,
        ammo: BOT_MAG_SIZE,
        reloadTimer: 0,
        stateTimer: 0,
        perceptionTimer: Math.random() * 0.12,
        reactionTimer: 0,
        fireCooldown: 0.4,
        muzzleTimer: 0,
        respawnTimer: 0,
        hitFlashTimer: 0,
        attackRecoil: 0,
        yaw: 0,
        walkPhase: Math.random() * Math.PI * 2,
        crouchAmount: 0,
        deathFall: 0,
        targetPos: new THREE.Vector3(),
        lastKnownTargetPos: new THREE.Vector3(),
        hasLastKnown: false,
        engagedTargetId: null,
        waypointIndex: i * 2,
        lastCheckPos: new THREE.Vector3(),
        stuckCheckTimer: 0,
        detourTimer: 0,
        detourDir: 1,
      });
    }
  }

  public setMapContext(
    map: Pick<MapBuildResult, 'colliders' | 'spawnPoints' | 'patrolWaypoints' | 'coverPoints' | 'bounds'>
  ): void {
    this.colliders = map.colliders;
    this.spawnPoints = map.spawnPoints.length > 0 ? map.spawnPoints : DEFAULT_WAYPOINTS;
    this.patrolWaypoints =
      map.patrolWaypoints.length > 0 ? map.patrolWaypoints : this.spawnPoints;
    this.coverPoints = map.coverPoints;
    this.bounds = map.bounds;
  }

  public setDifficulty(difficulty: DifficultyLevel): void {
    this.difficulty = difficulty;
  }

  public configureMatch(setup: BotMatchSetup, playerPos: THREE.Vector3): void {
    this.modeId = setup.modeId;
    this.respawnEnabled = setup.respawnEnabled;
    this.playerTeam = setup.playerTeam;
    this.searchPlayerRole = setup.searchPlayerRole;
    this.blueSpawns = setup.blueSpawns ?? [];
    this.redSpawns = setup.redSpawns ?? [];
    this.bombSites = setup.bombSites ?? [];
    this.blueTeamKills = 0;
    this.redTeamKills = 0;

    let blueAssigned = 0;
    let redAssigned = 0;
    const totalActive = Math.min(MAX_BOT_POOL, Math.max(0, setup.activeBotCount));

    for (let i = 0; i < this.bots.length; i++) {
      const bot = this.bots[i];
      bot.kills = 0;
      bot.deaths = 0;
      bot.score = 0;
      bot.engagedTargetId = null;

      if (i >= totalActive) {
        bot.active = false;
        bot.state = 'DEAD';
        bot.root.visible = false;
        bot.hpBarGroup.visible = false;
        bot.reconBeacon.visible = false;
        bot.muzzleFlash.visible = false;
        continue;
      }

      bot.active = true;
      if (setup.modeId === 'team_elimination' || setup.modeId === 'search_destroy') {
        if (blueAssigned < setup.blueBotCount) {
          bot.team = 'blue';
          bot.displayName = BLUE_NAMES[blueAssigned % BLUE_NAMES.length];
          bot.assignedSiteIndex = blueAssigned % 2;
          blueAssigned++;
        } else {
          bot.team = 'red';
          bot.displayName = RED_NAMES[redAssigned % RED_NAMES.length];
          bot.assignedSiteIndex = redAssigned % 2;
          redAssigned++;
        }
      } else {
        bot.team = 'ffa';
        bot.displayName = FFA_NAMES[i % FFA_NAMES.length];
        bot.assignedSiteIndex = i % 2;
      }

      this.applyTeamAppearance(bot);
      this.spawnBot(bot, i, playerPos);
    }

    this.rebuildHitMeshes();
  }

  private applyTeamAppearance(bot: SoldierBot): void {
    if (bot.team === 'blue') {
      bot.uniformMat.color.set('#1e3a5f');
      bot.vestMat.color.set('#16263d');
      bot.helmetMat.color.set('#1d4ed8');
      bot.visorMat.color.set('#38bdf8');
      bot.visorMat.emissive.set('#0284c7');
      bot.hpFillMat.color.set('#38bdf8');
    } else if (bot.team === 'red') {
      bot.uniformMat.color.set('#4c1d24');
      bot.vestMat.color.set('#1f181c');
      bot.helmetMat.color.set('#7f1d1d');
      bot.visorMat.color.set('#fb7185');
      bot.visorMat.emissive.set('#dc2626');
      bot.hpFillMat.color.set('#ef4444');
    } else {
      bot.uniformMat.color.set('#3b4638');
      bot.vestMat.color.set('#222730');
      bot.helmetMat.color.set('#2c332b');
      bot.visorMat.color.set('#f59e0b');
      bot.visorMat.emissive.set('#92400e');
      bot.hpFillMat.color.set('#22c55e');
    }
  }

  private rebuildHitMeshes(): void {
    this.hitMeshes = [];
    for (let i = 0; i < this.bots.length; i++) {
      const b = this.bots[i];
      if (!b.active || b.state === 'DEAD') continue;
      // Player never damages allied blue bots
      if (b.team !== 'ffa' && b.team === this.playerTeam) continue;
      this.hitMeshes.push(b.torsoMesh, b.vestMesh, b.headMesh, b.helmetMesh, b.visorMesh);
    }
  }

  public resetTraining(playerPos: THREE.Vector3): void {
    this.configureMatch(
      {
        modeId: 'training',
        activeBotCount: 5,
        blueBotCount: 0,
        redBotCount: 0,
        respawnEnabled: true,
        playerTeam: 'ffa',
        searchPlayerRole: 'attack',
      },
      playerPos
    );
  }

  private spawnBot(bot: SoldierBot, slotIndex: number, playerPos: THREE.Vector3): void {
    const teamSpawns =
      bot.team === 'blue' && this.blueSpawns.length > 0
        ? this.blueSpawns
        : bot.team === 'red' && this.redSpawns.length > 0
          ? this.redSpawns
          : this.spawnPoints;

    const spawns = teamSpawns.length > 0 ? teamSpawns : DEFAULT_WAYPOINTS;
    const waypoints = this.patrolWaypoints;

    let chosenIdx = slotIndex % spawns.length;
    let bestScore = -Infinity;

    for (let w = 0; w < spawns.length; w++) {
      const candidate = spawns[w];
      if (this.collidesAt(candidate.x, candidate.z)) continue;
      const distPlayer = candidate.distanceTo(playerPos);
      let minBotDist = 99;
      for (let j = 0; j < this.bots.length; j++) {
        const other = this.bots[j];
        if (other === bot || !other.active || other.state === 'DEAD') continue;
        minBotDist = Math.min(minBotDist, other.root.position.distanceTo(candidate));
      }

      if (bot.team === 'blue' && this.blueSpawns.length > 0) {
        const score = Math.min(minBotDist, 10) * 1.6 + Math.random() * 2;
        if (score > bestScore) {
          bestScore = score;
          chosenIdx = w;
        }
      } else {
        const score = Math.min(distPlayer, 35) + Math.min(minBotDist, 14) * 1.4 + Math.random() * 4;
        if ((distPlayer > 10 || spawns.length <= 2) && score > bestScore) {
          bestScore = score;
          chosenIdx = w;
        }
      }
    }

    const spawn = spawns[chosenIdx];
    bot.root.position.copy(spawn);
    bot.root.visible = true;
    bot.bodyPivot.position.set(0, 0, 0);
    bot.bodyPivot.rotation.set(0, 0, 0);
    bot.anim.setState('idle', 0.01);
    bot.anim.update(0.016);
    bot.muzzleFlash.visible = false;

    bot.state = 'PATROL';
    bot.hp = BOT_MAX_HP;
    bot.ammo = BOT_MAG_SIZE;
    bot.reloadTimer = 0;
    bot.stateTimer = 0;
    bot.perceptionTimer = (slotIndex % 3) * 0.05;
    bot.reactionTimer = 0;
    bot.fireCooldown = 0.45;
    bot.muzzleTimer = 0;
    bot.respawnTimer = 0;
    bot.hitFlashTimer = 0;
    bot.attackRecoil = 0;
    bot.crouchAmount = 0;
    bot.deathFall = 0;
    bot.hasLastKnown = false;
    bot.engagedTargetId = null;
    bot.waypointIndex = (chosenIdx + slotIndex + 1) % waypoints.length;
    bot.targetPos.copy(waypoints[bot.waypointIndex]);
    bot.lastCheckPos.copy(spawn);
    bot.stuckCheckTimer = 0;
    bot.detourTimer = 0;
    bot.yaw = Math.atan2(bot.targetPos.x - spawn.x, bot.targetPos.z - spawn.z);
    bot.root.rotation.y = bot.yaw;

    bot.uniformMat.emissiveIntensity = 0;
    bot.vestMat.emissiveIntensity = 0;
    bot.helmetMat.emissiveIntensity = 0;

    bot.hpBarGroup.visible = true;
    bot.hpBarFill.scale.x = 1;
    bot.hpBarFill.position.x = 0;
    bot.hpFillMat.color.set(
      bot.team === 'blue' ? '#38bdf8' : bot.team === 'red' ? '#ef4444' : '#22c55e'
    );
  }

  public getRaycastObjects(): THREE.Object3D[] {
    return this.hitMeshes;
  }

  public getAliveBotSnapshots(origin: THREE.Vector3, hostileOnly = true): BotTargetSnapshot[] {
    const out: BotTargetSnapshot[] = [];
    for (let i = 0; i < this.bots.length; i++) {
      const b = this.bots[i];
      if (!b.active || b.state === 'DEAD') continue;
      if (hostileOnly && b.team !== 'ffa' && b.team === this.playerTeam) continue;
      out.push({
        id: b.id,
        team: b.team,
        position: b.root.position.clone(),
        chestPos: new THREE.Vector3(b.root.position.x, b.root.position.y + 1.25, b.root.position.z),
        distance: b.root.position.distanceTo(origin),
      });
    }
    return out;
  }

  public getAliveCount(hostileOnly = false): number {
    let n = 0;
    for (let i = 0; i < this.bots.length; i++) {
      const b = this.bots[i];
      if (!b.active || b.state === 'DEAD') continue;
      if (hostileOnly && b.team !== 'ffa' && b.team === this.playerTeam) continue;
      n++;
    }
    return n;
  }

  public getTeamAliveCounts(): { blueBots: number; redBots: number } {
    let blueBots = 0;
    let redBots = 0;
    for (let i = 0; i < this.bots.length; i++) {
      const b = this.bots[i];
      if (!b.active || b.state === 'DEAD') continue;
      if (b.team === 'blue') blueBots++;
      else if (b.team === 'red') redBots++;
    }
    return { blueBots, redBots };
  }

  public getTeamKillScores(): { blueKills: number; redKills: number } {
    return { blueKills: this.blueTeamKills, redKills: this.redTeamKills };
  }

  public getTotalCount(hostileOnly = false): number {
    let n = 0;
    for (let i = 0; i < this.bots.length; i++) {
      const b = this.bots[i];
      if (!b.active) continue;
      if (hostileOnly && b.team !== 'ffa' && b.team === this.playerTeam) continue;
      n++;
    }
    return n;
  }

  public getScoreboard(playerStats: {
    name: string;
    team: TeamSide;
    alive: boolean;
    kills: number;
    deaths: number;
    score: number;
  }): ScoreboardEntry[] {
    const entries: ScoreboardEntry[] = [
      {
        id: 'player',
        name: playerStats.name,
        team: playerStats.team,
        isPlayer: true,
        alive: playerStats.alive,
        kills: playerStats.kills,
        deaths: playerStats.deaths,
        score: playerStats.score,
      },
    ];

    for (let i = 0; i < this.bots.length; i++) {
      const b = this.bots[i];
      if (!b.active) continue;
      entries.push({
        id: b.id,
        name: b.displayName,
        team: b.team,
        isPlayer: false,
        alive: b.state !== 'DEAD',
        kills: b.kills,
        deaths: b.deaths,
        score: b.score,
      });
    }

    entries.sort((a, b) => b.kills - a.kills || b.score - a.score || a.deaths - b.deaths);
    return entries;
  }

  public recordPlayerDeathCredit(attackerBotId?: string): void {
    if (this.playerTeam === 'blue') {
      this.redTeamKills += 1;
    } else if (this.playerTeam === 'red') {
      this.blueTeamKills += 1;
    }
    if (attackerBotId) {
      const bot = this.bots.find((b) => b.id === attackerBotId);
      if (bot) {
        bot.kills += 1;
        bot.score += 100;
      }
    }
  }

  public notifyPlayerGunshot(playerPos: THREE.Vector3, hearingRange = 36): void {
    for (let i = 0; i < this.bots.length; i++) {
      const bot = this.bots[i];
      if (!bot.active || bot.state === 'DEAD' || bot.state === 'ATTACK' || bot.state === 'COVER') continue;
      if (bot.team !== 'ffa' && bot.team === this.playerTeam) continue;
      const dist = bot.root.position.distanceTo(playerPos);
      if (dist <= hearingRange) {
        bot.lastKnownTargetPos.copy(playerPos);
        bot.hasLastKnown = true;
        bot.engagedTargetId = 'player';
        if (bot.state === 'IDLE' || bot.state === 'PATROL') {
          bot.state = 'ALERT';
          bot.stateTimer = 4.2;
          bot.targetPos.copy(playerPos);
        }
      }
    }
  }

  public applyHit(
    botId: string,
    zone: 'head' | 'body',
    bodyDamage: number,
    headDamage: number,
    attackerPos: THREE.Vector3,
    attackerId: 'player' | string = 'player'
  ): BotHitResult {
    const bot = this.bots.find((b) => b.id === botId);
    if (!bot || !bot.active || bot.state === 'DEAD') {
      return {
        hit: false,
        zone,
        eliminated: false,
        damage: 0,
        points: 0,
        worldCenter: new THREE.Vector3(),
      };
    }

    const damage = zone === 'head' ? headDamage : bodyDamage;
    bot.hp = Math.max(0, bot.hp - damage);
    bot.hitFlashTimer = 0.13;
    bot.uniformMat.emissive.set('#ffffff');
    bot.uniformMat.emissiveIntensity = 0.65;
    bot.vestMat.emissive.set('#ffffff');
    bot.vestMat.emissiveIntensity = 0.65;

    const ratio = Math.max(0.001, bot.hp / BOT_MAX_HP);
    bot.hpBarFill.scale.x = ratio;
    bot.hpBarFill.position.x = -(1 - ratio) * 0.36;
    if (bot.team === 'blue') {
      bot.hpFillMat.color.set('#38bdf8');
    } else if (bot.team === 'red') {
      bot.hpFillMat.color.set('#ef4444');
    } else {
      bot.hpFillMat.color.set(
        bot.hp > 60 ? '#22c55e' : bot.hp > 35 ? '#f59e0b' : '#ef4444'
      );
    }

    bot.lastKnownTargetPos.copy(attackerPos);
    bot.hasLastKnown = true;
    bot.engagedTargetId = attackerId;

    let eliminated = false;
    let points = zone === 'head' ? 50 : 20;

    if (bot.hp <= 0) {
      bot.state = 'DEAD';
      bot.deaths += 1;
      bot.respawnTimer = this.respawnEnabled ? BOT_RESPAWN_DELAY : 9999;
      bot.hpBarGroup.visible = false;
      bot.muzzleFlash.visible = false;
      eliminated = true;
      points += zone === 'head' ? 150 : 100;

      if (attackerId === 'player') {
        if (this.playerTeam === 'blue') this.blueTeamKills += 1;
        else if (this.playerTeam === 'red') this.redTeamKills += 1;
      } else {
        const killer = this.bots.find((b) => b.id === attackerId);
        if (killer) {
          killer.kills += 1;
          killer.score += points;
          if (killer.team === 'blue') this.blueTeamKills += 1;
          else if (killer.team === 'red') this.redTeamKills += 1;
        }
      }

      this.rebuildHitMeshes();
    } else if (bot.hp <= 35 && bot.state !== 'COVER') {
      bot.state = 'COVER';
      bot.stateTimer = 4.0;
      this.assignCoverTarget(bot, attackerPos);
    } else if (bot.state === 'IDLE' || bot.state === 'PATROL') {
      bot.state = 'ALERT';
      bot.stateTimer = 4.0;
      bot.targetPos.copy(attackerPos);
    }

    return {
      hit: true,
      zone,
      eliminated,
      damage,
      points,
      worldCenter: bot.root.position.clone(),
    };
  }

  public update(
    delta: number,
    playerPos: THREE.Vector3,
    worldMeshes: THREE.Object3D[],
    options?: BotUpdateOptions
  ): BotUpdateResult {
    const shots: BotShotEvent[] = [];
    const diff = DIFFICULTY_PROFILES[this.difficulty];
    const stealthFactor = options?.stealthFactor ?? 1.0;
    const reconActive = Boolean(options?.reconActive);
    const reconRange = options?.reconRange ?? 48;
    const playerAlive = options?.playerAlive ?? true;
    const bombStatus = options?.bombStatus ?? 'idle';
    const plantedBombPos = options?.plantedBombPos ?? null;

    let aiPlantSite: BombSiteDef | null = null;
    let aiDefusing = false;

    for (let i = 0; i < this.bots.length; i++) {
      const bot = this.bots[i];
      if (!bot.active) continue;

      if (bot.hitFlashTimer > 0) {
        bot.hitFlashTimer -= delta;
        if (bot.hitFlashTimer <= 0) {
          bot.uniformMat.emissiveIntensity = 0;
          bot.vestMat.emissiveIntensity = 0;
        }
      }

      if (bot.muzzleTimer > 0) {
        bot.muzzleTimer -= delta;
        if (bot.muzzleTimer <= 0) {
          bot.muzzleFlash.visible = false;
        }
      }

      if (bot.state === 'DEAD') {
        bot.reconBeacon.visible = false;
        bot.anim.setState('dead', 0.1);
        bot.anim.update(delta);

        if (this.respawnEnabled) {
          bot.respawnTimer -= delta;
          if (bot.respawnTimer <= 0) {
            this.spawnBot(bot, i, playerPos);
            this.rebuildHitMeshes();
          }
        }
        continue;
      }

      bot.hpBarGroup.lookAt(playerPos.x, bot.root.position.y + 2.15, playerPos.z);

      const distToPlayer = bot.root.position.distanceTo(playerPos);
      const isHostileToPlayer = bot.team === 'ffa' || bot.team !== this.playerTeam;
      bot.reconBeacon.visible = reconActive && isHostileToPlayer && distToPlayer <= reconRange;
      if (bot.reconBeacon.visible) {
        bot.reconBeacon.rotation.y += delta * 2.8;
      }

      // Evaluate perception against valid opponents (player and/or opposing bots)
      bot.perceptionTimer -= delta;
      if (bot.perceptionTimer <= 0) {
        bot.perceptionTimer =
          distToPlayer < 22 ? 0.09 : distToPlayer < 38 ? 0.18 : 0.34;
        this.evaluatePerception(
          bot,
          playerPos,
          playerAlive,
          diff,
          worldMeshes,
          stealthFactor
        );
      }

      if (bot.reloadTimer > 0) {
        bot.reloadTimer -= delta;
        if (bot.reloadTimer <= 0) {
          bot.ammo = BOT_MAG_SIZE;
        }
      }

      // Resolve current live target world position if engaged
      const liveTarget = this.resolveTargetPosition(bot, playerPos, playerAlive);
      const targetAimPos = liveTarget ? liveTarget.pos : bot.lastKnownTargetPos;
      const distToTarget = bot.root.position.distanceTo(targetAimPos);

      // Search & Destroy tactical objective steering when patrolling/idle
      if (this.modeId === 'search_destroy' && (bot.state === 'PATROL' || bot.state === 'IDLE')) {
        const botRole = this.getBotSearchRole(bot);
        if (botRole === 'attack') {
          if ((bombStatus === 'idle' || bombStatus === 'planting') && this.bombSites.length > 0) {
            const site = this.bombSites[bot.assignedSiteIndex % this.bombSites.length];
            bot.state = 'PATROL';
            bot.targetPos.copy(site.position);
            if (bot.root.position.distanceTo(site.position) <= site.radius - 0.5) {
              aiPlantSite = site;
            }
          } else if (plantedBombPos) {
            bot.state = 'PATROL';
            bot.targetPos.set(
              plantedBombPos.x + Math.cos(bot.slotIndex * 1.9) * 3.5,
              0,
              plantedBombPos.z + Math.sin(bot.slotIndex * 1.9) * 3.5
            );
          }
        } else {
          // Defense role
          if ((bombStatus === 'planted' || bombStatus === 'defusing') && plantedBombPos) {
            bot.state = 'PATROL';
            bot.targetPos.copy(plantedBombPos);
            if (bot.root.position.distanceTo(plantedBombPos) <= 3.0) {
              aiDefusing = true;
            }
          } else if (this.bombSites.length > 0) {
            const site = this.bombSites[bot.assignedSiteIndex % this.bombSites.length];
            bot.state = 'PATROL';
            bot.targetPos.set(
              site.position.x + Math.cos(bot.slotIndex * 1.7) * 3.2,
              0,
              site.position.z + Math.sin(bot.slotIndex * 1.7) * 3.2
            );
          }
        }
      }

      let moveSpeed = 0;
      let desiredYaw = bot.yaw;

      switch (bot.state) {
        case 'IDLE': {
          bot.stateTimer -= delta;
          desiredYaw = bot.yaw + Math.sin(bot.walkPhase * 0.4) * 0.012;
          if (bot.stateTimer <= 0) {
            bot.state = 'PATROL';
            bot.waypointIndex = (bot.waypointIndex + 1) % this.patrolWaypoints.length;
            bot.targetPos.copy(this.patrolWaypoints[bot.waypointIndex]);
          }
          break;
        }

        case 'PATROL': {
          const isUrgentDefuse =
            this.modeId === 'search_destroy' &&
            this.getBotSearchRole(bot) === 'defense' &&
            (bombStatus === 'planted' || bombStatus === 'defusing');
          moveSpeed = (isUrgentDefuse ? RUN_SPEED : WALK_SPEED) * diff.speedMult;
          const distWp = Math.hypot(
            bot.targetPos.x - bot.root.position.x,
            bot.targetPos.z - bot.root.position.z
          );
          if (distWp < 1.35) {
            if (this.modeId === 'search_destroy') {
              moveSpeed = 0;
              desiredYaw = bot.yaw + Math.sin(this.pulseYawPhase(bot, delta)) * 0.6 * delta;
            } else {
              bot.state = 'IDLE';
              bot.stateTimer = 0.8 + Math.random() * 1.2;
            }
          } else {
            desiredYaw = Math.atan2(
              bot.targetPos.x - bot.root.position.x,
              bot.targetPos.z - bot.root.position.z
            );
          }
          break;
        }

        case 'ALERT': {
          bot.stateTimer -= delta;
          moveSpeed = WALK_SPEED * 1.15 * diff.speedMult;
          const distAlert = Math.hypot(
            bot.targetPos.x - bot.root.position.x,
            bot.targetPos.z - bot.root.position.z
          );
          desiredYaw = Math.atan2(
            bot.targetPos.x - bot.root.position.x,
            bot.targetPos.z - bot.root.position.z
          );
          if (distAlert < 1.8) {
            moveSpeed = 0;
          }
          if (bot.stateTimer <= 0) {
            bot.state = 'PATROL';
            bot.targetPos.copy(this.patrolWaypoints[bot.waypointIndex % this.patrolWaypoints.length]);
          }
          break;
        }

        case 'CHASE': {
          moveSpeed = RUN_SPEED * diff.speedMult;
          const target = bot.hasLastKnown ? bot.lastKnownTargetPos : targetAimPos;
          desiredYaw = Math.atan2(
            target.x - bot.root.position.x,
            target.z - bot.root.position.z
          );
          bot.targetPos.copy(target);
          break;
        }

        case 'ATTACK': {
          if (!liveTarget) {
            bot.state = 'CHASE';
            break;
          }
          desiredYaw = Math.atan2(
            targetAimPos.x - bot.root.position.x,
            targetAimPos.z - bot.root.position.z
          );

          if (distToTarget > 10 && distToTarget < 24 && bot.reloadTimer <= 0) {
            moveSpeed = WALK_SPEED * 0.55;
            const strafeSign = (i % 2 === 0 ? 1 : -1) * Math.sin(bot.stateTimer * 0.9);
            bot.targetPos.set(
              bot.root.position.x + Math.cos(desiredYaw) * strafeSign * 3,
              0,
              bot.root.position.z - Math.sin(desiredYaw) * strafeSign * 3
            );
          }
          bot.stateTimer += delta;

          if (bot.reactionTimer > 0) {
            bot.reactionTimer -= delta;
          } else if (bot.reloadTimer <= 0) {
            bot.fireCooldown -= delta;
            if (bot.fireCooldown <= 0) {
              if (bot.ammo > 0) {
                bot.ammo -= 1;
                bot.fireCooldown = diff.fireInterval * (0.85 + Math.random() * 0.35);
                bot.attackRecoil = 0.24;
                bot.anim.setState('fire');
                bot.muzzleTimer = 0.055;
                bot.muzzleFlash.visible = true;
                bot.muzzleFlash.rotation.z = Math.random() * Math.PI * 2;

                bot.muzzlePoint.getWorldPosition(this._muzzleWorld);
                const distFactor = Math.max(0.22, 1 - distToTarget / 55);
                const targetStealth = liveTarget.isPlayer && stealthFactor < 0.8 ? 0.48 : 1.0;
                const hitChance = diff.accuracy * distFactor * targetStealth;
                let hitSuccess = Math.random() < hitChance;

                const aimEnd = targetAimPos.clone();
                if (!hitSuccess) {
                  aimEnd.x += (Math.random() > 0.5 ? 1 : -1) * (0.85 + Math.random() * 0.9);
                  aimEnd.y += (Math.random() - 0.35) * 0.65;
                } else {
                  aimEnd.y = liveTarget.isPlayer ? playerPos.y - 0.22 : 1.25;
                }

                this._moveDir.subVectors(aimEnd, this._muzzleWorld);
                const shotDist = this._moveDir.length();
                if (shotDist > 0.2) {
                  this._moveDir.divideScalar(shotDist);
                  this._raycaster.set(this._muzzleWorld, this._moveDir);
                  this._raycaster.far = shotDist;
                  const blockHits = this._raycaster.intersectObjects(worldMeshes, true);
                  if (blockHits.length > 0) {
                    aimEnd.copy(blockHits[0].point);
                    hitSuccess = false;
                  }
                }

                if (distToPlayer < 45) {
                  soundEngine.playBotShot(distToPlayer);
                }

                if (hitSuccess && !liveTarget.isPlayer && liveTarget.bot) {
                  // Bot-vs-Bot real damage resolution
                  const dmg = Math.round(diff.damage * 1.45);
                  this.applyHit(
                    liveTarget.bot.id,
                    Math.random() < 0.16 ? 'head' : 'body',
                    dmg,
                    Math.round(dmg * 1.6),
                    bot.root.position,
                    bot.id
                  );
                }

                shots.push({
                  origin: this._muzzleWorld.clone(),
                  target: aimEnd,
                  hitPlayer: hitSuccess && liveTarget.isPlayer,
                  damage: diff.damage,
                  tracerTeam: bot.team,
                });
              } else {
                bot.reloadTimer = BOT_RELOAD_TIME;
                bot.state = 'COVER';
                bot.stateTimer = 2.4;
                this.assignCoverTarget(bot, targetAimPos);
              }
            }
          }
          break;
        }

        case 'COVER': {
          bot.stateTimer -= delta;
          const distCover = Math.hypot(
            bot.targetPos.x - bot.root.position.x,
            bot.targetPos.z - bot.root.position.z
          );
          if (distCover > 0.75) {
            moveSpeed = RUN_SPEED * diff.speedMult;
            desiredYaw = Math.atan2(
              bot.targetPos.x - bot.root.position.x,
              bot.targetPos.z - bot.root.position.z
            );
          } else {
            moveSpeed = 0;
            desiredYaw = Math.atan2(
              targetAimPos.x - bot.root.position.x,
              targetAimPos.z - bot.root.position.z
            );
          }
          if (bot.stateTimer <= 0 && bot.reloadTimer <= 0) {
            bot.state = 'ALERT';
            bot.stateTimer = 3.0;
            bot.targetPos.copy(bot.lastKnownTargetPos);
          }
          break;
        }
      }

      const angleDiff = Math.atan2(Math.sin(desiredYaw - bot.yaw), Math.cos(desiredYaw - bot.yaw));
      bot.yaw += angleDiff * Math.min(1, delta * 9);
      bot.root.rotation.y = bot.yaw;

      let actualSpeed = 0;
      if (moveSpeed > 0.05) {
        actualSpeed = this.advanceBot(bot, moveSpeed, delta);
      } else {
        bot.stuckCheckTimer = 0;
      }

      this.animateSoldier(bot, delta, actualSpeed);
    }

    return { shots, aiPlantSite, aiDefusing };
  }

  private pulseYawPhase(bot: SoldierBot, delta: number): number {
    bot.walkPhase += delta * 1.4;
    return bot.walkPhase;
  }

  private getBotSearchRole(bot: SoldierBot): SearchRole {
    if (bot.team === this.playerTeam) return this.searchPlayerRole;
    return this.searchPlayerRole === 'attack' ? 'defense' : 'attack';
  }

  private isOpponentBot(a: SoldierBot, b: SoldierBot): boolean {
    if (a === b || !b.active || b.state === 'DEAD') return false;
    if (this.modeId === 'deathmatch') return true;
    if (this.modeId === 'team_elimination' || this.modeId === 'search_destroy') {
      return a.team !== b.team;
    }
    return false;
  }

  private resolveTargetPosition(
    bot: SoldierBot,
    playerPos: THREE.Vector3,
    playerAlive: boolean
  ): { isPlayer: boolean; pos: THREE.Vector3; bot?: SoldierBot } | null {
    if (bot.engagedTargetId === 'player') {
      const hostileToPlayer = bot.team === 'ffa' || bot.team !== this.playerTeam;
      if (playerAlive && hostileToPlayer) {
        return { isPlayer: true, pos: playerPos };
      }
      return null;
    }
    if (bot.engagedTargetId) {
      const other = this.bots.find((b) => b.id === bot.engagedTargetId);
      if (other && this.isOpponentBot(bot, other)) {
        return { isPlayer: false, pos: other.root.position, bot: other };
      }
    }
    return null;
  }

  private evaluatePerception(
    bot: SoldierBot,
    playerPos: THREE.Vector3,
    playerAlive: boolean,
    diff: DifficultyProfile,
    worldMeshes: THREE.Object3D[],
    stealthFactor: number
  ): void {
    if (!bot.active || bot.state === 'DEAD') return;

    this._eyeOrigin.set(bot.root.position.x, 1.65, bot.root.position.z);
    this._botForward.set(Math.sin(bot.yaw), 0, Math.cos(bot.yaw));

    let bestTargetId: 'player' | string | null = null;
    let bestTargetPos: THREE.Vector3 | null = null;
    let bestDist = Infinity;

    // 1. Check Player candidate if hostile and alive
    const hostileToPlayer = bot.team === 'ffa' || bot.team !== this.playerTeam;
    if (playerAlive && hostileToPlayer) {
      const dist = bot.root.position.distanceTo(playerPos);
      const effectiveRange = diff.visionRange * stealthFactor;
      const proximityRadius = 6.5 * stealthFactor;
      const isAlreadyEngaged =
        bot.state === 'ATTACK' || bot.state === 'CHASE' || bot.state === 'ALERT';
      this._toTarget.subVectors(playerPos, this._eyeOrigin);
      this._toTarget.y -= 0.12;
      this._toTarget.normalize();
      const fovDot = this._botForward.dot(this._toTarget);

      if (
        dist <= effectiveRange &&
        (fovDot >= diff.fovCos || (isAlreadyEngaged && stealthFactor > 0.7) || dist < proximityRadius)
      ) {
        this._raycaster.set(this._eyeOrigin, this._toTarget);
        this._raycaster.far = Math.max(0.5, dist - 0.35);
        if (this._raycaster.intersectObjects(worldMeshes, true).length === 0) {
          bestTargetId = 'player';
          bestTargetPos = playerPos;
          bestDist = dist;
        }
      }
    }

    // 2. Check Opposing Bots (for Mata-Mata, Team Elimination & Search & Destroy)
    if (
      this.modeId === 'deathmatch' ||
      this.modeId === 'team_elimination' ||
      this.modeId === 'search_destroy'
    ) {
      for (let j = 0; j < this.bots.length; j++) {
        const other = this.bots[j];
        if (!this.isOpponentBot(bot, other)) continue;
        const dist = bot.root.position.distanceTo(other.root.position);
        if (dist >= bestDist || dist > diff.visionRange) continue;

        this._targetEye.set(other.root.position.x, 1.4, other.root.position.z);
        this._toTarget.subVectors(this._targetEye, this._eyeOrigin).normalize();
        const fovDot = this._botForward.dot(this._toTarget);
        const isAlreadyEngaged =
          bot.state === 'ATTACK' || bot.state === 'CHASE' || bot.state === 'ALERT';
        if (fovDot < diff.fovCos && !isAlreadyEngaged && dist >= 7.5) continue;

        this._raycaster.set(this._eyeOrigin, this._toTarget);
        this._raycaster.far = Math.max(0.5, dist - 0.45);
        if (this._raycaster.intersectObjects(worldMeshes, true).length === 0) {
          bestTargetId = other.id;
          bestTargetPos = other.root.position;
          bestDist = dist;
        }
      }
    }

    if (bestTargetId && bestTargetPos) {
      bot.engagedTargetId = bestTargetId;
      bot.lastKnownTargetPos.copy(bestTargetPos);
      bot.hasLastKnown = true;

      if (bot.state === 'COVER') return;

      if (bestDist <= 24 || (bot.state === 'ATTACK' && bestDist <= 32)) {
        if (bot.state !== 'ATTACK') {
          bot.state = 'ATTACK';
          bot.reactionTimer = diff.reactionTime;
          bot.stateTimer = 0;
        }
      } else {
        bot.state = 'CHASE';
      }
    } else if (bot.state === 'ATTACK') {
      if (bot.hasLastKnown) {
        bot.state = 'CHASE';
        bot.targetPos.copy(bot.lastKnownTargetPos);
      } else {
        bot.state = 'ALERT';
        bot.stateTimer = 3.5;
      }
    } else if (bot.state === 'CHASE') {
      const distLast = bot.root.position.distanceTo(bot.lastKnownTargetPos);
      if (distLast < 2.2) {
        bot.state = 'ALERT';
        bot.stateTimer = 3.2;
      }
    }
  }

  private assignCoverTarget(bot: SoldierBot, threatPos: THREE.Vector3): void {
    let bestScore = Infinity;
    let found = false;

    for (let i = 0; i < this.coverPoints.length; i++) {
      const cp = this.coverPoints[i];
      if (this.collidesAt(cp.x, cp.z)) continue;
      const botDist = bot.root.position.distanceTo(cp);
      const threatDist = cp.distanceTo(threatPos);
      if (botDist < 22 && threatDist > 6.5 && botDist < bestScore) {
        bestScore = botDist;
        bot.targetPos.copy(cp);
        found = true;
      }
    }

    for (let i = 0; i < this.colliders.length; i++) {
      const c = this.colliders[i];
      const w = c.maxX - c.minX;
      const d = c.maxZ - c.minZ;
      if (w > 20 || d > 20 || c.maxY < 1.0) continue;

      const cx = (c.minX + c.maxX) * 0.5;
      const cz = (c.minZ + c.maxZ) * 0.5;
      this._awayFromThreat.set(cx - threatPos.x, 0, cz - threatPos.z);
      const pDist = this._awayFromThreat.length();
      if (pDist < 1) continue;
      this._awayFromThreat.divideScalar(pDist);

      const offsetDist = Math.max(w, d) * 0.5 + 1.05;
      this._coverCandidate.set(
        cx + this._awayFromThreat.x * offsetDist,
        0,
        cz + this._awayFromThreat.z * offsetDist
      );

      if (
        this._coverCandidate.x < this.bounds.minX + 0.5 ||
        this._coverCandidate.x > this.bounds.maxX - 0.5 ||
        this._coverCandidate.z < this.bounds.minZ + 0.5 ||
        this._coverCandidate.z > this.bounds.maxZ - 0.5 ||
        this.collidesAt(this._coverCandidate.x, this._coverCandidate.z)
      ) {
        continue;
      }

      const botDist = bot.root.position.distanceTo(this._coverCandidate);
      if (botDist < 22 && botDist < bestScore) {
        bestScore = botDist;
        bot.targetPos.copy(this._coverCandidate);
        found = true;
      }
    }

    if (!found) {
      this._awayFromThreat.subVectors(bot.root.position, threatPos).setY(0).normalize();
      bot.targetPos.set(
        THREE.MathUtils.clamp(
          bot.root.position.x + this._awayFromThreat.x * 8,
          this.bounds.minX + 1.5,
          this.bounds.maxX - 1.5
        ),
        0,
        THREE.MathUtils.clamp(
          bot.root.position.z + this._awayFromThreat.z * 8,
          this.bounds.minZ + 1.5,
          this.bounds.maxZ - 1.5
        )
      );
    }
  }

  private advanceBot(bot: SoldierBot, speed: number, delta: number): number {
    this._moveDir.set(
      bot.targetPos.x - bot.root.position.x,
      0,
      bot.targetPos.z - bot.root.position.z
    );
    const dist = this._moveDir.length();
    if (dist < 0.05) return 0;
    this._moveDir.divideScalar(dist);

    if (bot.detourTimer > 0) {
      bot.detourTimer -= delta;
      const tx = -this._moveDir.z * bot.detourDir;
      const tz = this._moveDir.x * bot.detourDir;
      this._moveDir
        .set(tx * 0.85 + this._moveDir.x * 0.15, 0, tz * 0.85 + this._moveDir.z * 0.15)
        .normalize();
    }

    for (let j = 0; j < this.bots.length; j++) {
      const other = this.bots[j];
      if (other === bot || !other.active || other.state === 'DEAD') continue;
      const sx = bot.root.position.x - other.root.position.x;
      const sz = bot.root.position.z - other.root.position.z;
      const sDistSq = sx * sx + sz * sz;
      if (sDistSq > 0.0001 && sDistSq < 1.44) {
        const sDist = Math.sqrt(sDistSq);
        const push = (1.2 - sDist) * 0.9;
        this._moveDir.x += (sx / sDist) * push;
        this._moveDir.z += (sz / sDist) * push;
      }
    }
    this._moveDir.normalize();

    const stepX = this._moveDir.x * speed * delta;
    const stepZ = this._moveDir.z * speed * delta;
    const prevX = bot.root.position.x;
    const prevZ = bot.root.position.z;

    const nextX = THREE.MathUtils.clamp(prevX + stepX, this.bounds.minX, this.bounds.maxX);
    if (!this.collidesAt(nextX, bot.root.position.z)) {
      bot.root.position.x = nextX;
    }

    const nextZ = THREE.MathUtils.clamp(prevZ + stepZ, this.bounds.minZ, this.bounds.maxZ);
    if (!this.collidesAt(bot.root.position.x, nextZ)) {
      bot.root.position.z = nextZ;
    }

    const moved = Math.hypot(bot.root.position.x - prevX, bot.root.position.z - prevZ);

    bot.stuckCheckTimer += delta;
    if (bot.stuckCheckTimer >= 0.4) {
      const netMoved = bot.root.position.distanceTo(bot.lastCheckPos);
      bot.lastCheckPos.copy(bot.root.position);
      bot.stuckCheckTimer = 0;
      if (netMoved < 0.18) {
        bot.detourDir = Math.random() > 0.5 ? 1 : -1;
        bot.detourTimer = 0.75;
        if (bot.state === 'PATROL' && this.modeId !== 'search_destroy') {
          bot.waypointIndex = (bot.waypointIndex + 1) % this.patrolWaypoints.length;
          bot.targetPos.copy(this.patrolWaypoints[bot.waypointIndex]);
        }
      }
    }

    return moved / Math.max(0.0001, delta);
  }

  private collidesAt(x: number, z: number): boolean {
    for (let i = 0; i < this.colliders.length; i++) {
      const c = this.colliders[i];
      if (c.minY > 1.7 || c.maxY < 0.1) continue;
      if (
        x + BOT_RADIUS > c.minX &&
        x - BOT_RADIUS < c.maxX &&
        z + BOT_RADIUS > c.minZ &&
        z - BOT_RADIUS < c.maxZ
      ) {
        return true;
      }
    }
    return false;
  }

  private animateSoldier(bot: SoldierBot, delta: number, actualSpeed: number): void {
    const targetCrouch = bot.state === 'COVER' ? -0.22 : 0;
    bot.crouchAmount = THREE.MathUtils.damp(bot.crouchAmount, targetCrouch, 10, delta);
    bot.bodyPivot.position.y = bot.crouchAmount;

    let animState: 'idle' | 'walk' | 'run' | 'aim' | 'reload' = 'idle';
    let speedScale = 1.0;

    if (bot.reloadTimer > 0) {
      animState = 'reload';
    } else if (actualSpeed > 3.4) {
      animState = 'run';
      speedScale = actualSpeed / 4.7;
    } else if (actualSpeed > 0.35) {
      animState = 'walk';
      speedScale = actualSpeed / 2.6;
    } else if (bot.state === 'ATTACK' || bot.state === 'CHASE' || bot.state === 'ALERT') {
      animState = 'aim';
    }

    bot.anim.setState(animState, 0.15);
    bot.anim.update(delta, speedScale);
  }

  public dispose(): void {
    for (let i = 0; i < this.bots.length; i++) {
      this.bots[i].anim.dispose();
      this.scene.remove(this.bots[i].root);
    }
    this.bots = [];
    this.hitMeshes = [];
    for (let i = 0; i < this.disposables.length; i++) {
      this.disposables[i].dispose();
    }
    this.disposables = [];
  }
}
