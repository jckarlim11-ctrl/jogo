import * as THREE from 'three';
import type {
  AbilityPhase,
  AABBCollider,
  MapBounds,
  OperatorId,
  ReconBlip,
} from '../../types/game';
import type { BotManager } from '../bots';
import type { EffectsManager } from '../particles';
import { soundEngine } from '../sound';
import type { WeaponViewmodelManager } from '../weaponModel';
import { getOperatorMetadata } from './operatorCatalog';

const SENTINEL_SHIELD_MAX_HP = 65;
const MEDIC_INSTANT_HEAL = 20;
const MEDIC_REGEN_TOTAL = 20;
const TURRET_RANGE = 16.5;
const TURRET_FIRE_INTERVAL = 0.62;
const TURRET_DAMAGE = 14;
const RECON_RANGE = 48;

export interface AbilityUpdateResult {
  healDelta: number;
  speedMultiplier: number;
  stealthFactor: number;
  reconActive: boolean;
  reconRange: number;
  turretEliminations: number;
  turretPoints: number;
  turretHitMarker: boolean;
}

export class OperatorAbilitySystem {
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private disposables: Array<{ dispose: () => void }> = [];

  private operatorId: OperatorId = 'assault';
  private phase: AbilityPhase = 'ready';
  private activeTimer = 0;
  private cooldownTimer = 0;

  // Sentinel Shield State & Visual
  private shieldHp = 0;
  private shieldHitFlash = 0;
  private shieldGroup = new THREE.Group();
  private shieldMat: THREE.MeshBasicMaterial;
  private shieldFrameMat: THREE.MeshBasicMaterial;

  // Recon Sonar Ring Visual
  private sonarRing: THREE.Mesh;
  private sonarMat: THREE.MeshBasicMaterial;
  private sonarTimer = 0;

  // Medic Regen State
  private medicRegenRemaining = 0;

  // Engineer Automated Turret / Trap 3D Rig
  private turretGroup = new THREE.Group();
  private turretHead = new THREE.Group();
  private turretMuzzle = new THREE.Object3D();
  private turretFlash: THREE.Mesh;
  private turretActive = false;
  private turretFireCooldown = 0;
  private turretFlashTimer = 0;
  private turretYaw = 0;

  // Reusable math
  private readonly _raycaster = new THREE.Raycaster();
  private readonly _dir = new THREE.Vector3();
  private readonly _muzzleWorld = new THREE.Vector3();
  private readonly _forward = new THREE.Vector3();
  private readonly _turretPos = new THREE.Vector3();

  constructor(scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    this.scene = scene;
    this.camera = camera;

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      this.disposables.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      this.disposables.push(m);
      return m;
    };

    // 1. Sentinel Camera-Mounted Ballistic Energy Shield
    this.shieldMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.shieldFrameMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: '#7dd3fc',
        transparent: true,
        opacity: 0.55,
        wireframe: true,
      })
    );
    const shieldGeo = trackGeo(
      new THREE.CylinderGeometry(0.46, 0.46, 0.58, 6, 1, true, -Math.PI * 0.34, Math.PI * 0.68)
    );
    const shieldPane = new THREE.Mesh(shieldGeo, this.shieldMat);
    const shieldWire = new THREE.Mesh(shieldGeo, this.shieldFrameMat);
    this.shieldGroup.add(shieldPane, shieldWire);
    this.shieldGroup.position.set(0, -0.1, -0.58);
    this.shieldGroup.visible = false;
    this.camera.add(this.shieldGroup);

    // 2. Recon Expanding Sonar Ring
    this.sonarMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: '#22d3ee',
        transparent: true,
        opacity: 0.7,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.sonarRing = new THREE.Mesh(
      trackGeo(new THREE.RingGeometry(0.7, 1.0, 48)),
      this.sonarMat
    );
    this.sonarRing.rotation.x = -Math.PI / 2;
    this.sonarRing.visible = false;
    this.scene.add(this.sonarRing);

    // 3. Engineer Automated Trap / Sentry Turret 3D Model
    const turretDarkMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#262b33', roughness: 0.45, metalness: 0.68 })
    );
    const turretAccentMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#fb923c',
        emissive: '#ea580c',
        emissiveIntensity: 0.4,
        roughness: 0.35,
        metalness: 0.45,
      })
    );
    const laserMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: '#ef4444',
        transparent: true,
        opacity: 0.85,
      })
    );
    const flashMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: '#ffcf6b',
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );

    const baseHub = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.22, 0.28, 0.14, 12)),
      turretDarkMat
    );
    baseHub.position.y = 0.28;
    const collar = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.14, 0.16, 0.18, 10)),
      turretAccentMat
    );
    collar.position.y = 0.42;
    this.turretGroup.add(baseHub, collar);

    // 3 Tripod Legs
    const legGeo = trackGeo(new THREE.BoxGeometry(0.06, 0.38, 0.07));
    for (let i = 0; i < 3; i++) {
      const ang = (i / 3) * Math.PI * 2;
      const leg = new THREE.Mesh(legGeo, turretDarkMat);
      leg.position.set(Math.sin(ang) * 0.22, 0.15, Math.cos(ang) * 0.22);
      leg.rotation.y = ang;
      leg.rotation.x = 0.42;
      this.turretGroup.add(leg);
    }

    // Rotating Turret Head + Twin Barrels + Sensor
    this.turretHead.position.y = 0.56;
    const housing = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.26, 0.18, 0.34)),
      turretDarkMat
    );
    const topTrim = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.22, 0.04, 0.26)),
      turretAccentMat
    );
    topTrim.position.y = 0.1;

    const barrelGeo = trackGeo(new THREE.CylinderGeometry(0.02, 0.022, 0.34, 8));
    const barrelL = new THREE.Mesh(barrelGeo, turretDarkMat);
    barrelL.rotation.x = Math.PI / 2;
    barrelL.position.set(-0.055, 0, 0.28);
    const barrelR = new THREE.Mesh(barrelGeo, turretDarkMat);
    barrelR.rotation.x = Math.PI / 2;
    barrelR.position.set(0.055, 0, 0.28);

    const sensorEye = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.04, 10, 10)),
      laserMat
    );
    sensorEye.position.set(0, 0.03, 0.18);

    const laserBeam = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.004, 0.004, 2.2, 6)),
      laserMat
    );
    laserBeam.rotation.x = Math.PI / 2;
    laserBeam.position.set(0, 0.03, 1.3);

    this.turretMuzzle.position.set(0, 0, 0.46);
    this.turretFlash = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(0.22, 0.22)),
      flashMat
    );
    this.turretFlash.position.copy(this.turretMuzzle.position);
    this.turretFlash.visible = false;

    this.turretHead.add(
      housing,
      topTrim,
      barrelL,
      barrelR,
      sensorEye,
      laserBeam,
      this.turretMuzzle,
      this.turretFlash
    );
    this.turretGroup.add(this.turretHead);
    this.turretGroup.visible = false;
    this.scene.add(this.turretGroup);
  }

  public setOperator(operatorId: OperatorId): void {
    this.operatorId = operatorId;
    this.reset();
  }

  public getOperatorId(): OperatorId {
    return this.operatorId;
  }

  public getPhase(): AbilityPhase {
    return this.phase;
  }

  public getTimeRemaining(): number {
    if (this.phase === 'active') return this.activeTimer;
    if (this.phase === 'cooldown') return this.cooldownTimer;
    return 0;
  }

  public getShieldHp(): number {
    return this.phase === 'active' && this.operatorId === 'sentinel' ? Math.ceil(this.shieldHp) : 0;
  }

  public getShieldMaxHp(): number {
    return SENTINEL_SHIELD_MAX_HP;
  }

  public reset(): void {
    this.phase = 'ready';
    this.activeTimer = 0;
    this.cooldownTimer = 0;
    this.shieldHp = 0;
    this.shieldHitFlash = 0;
    this.shieldGroup.visible = false;
    this.sonarRing.visible = false;
    this.sonarTimer = 0;
    this.medicRegenRemaining = 0;
    this.turretActive = false;
    this.turretGroup.visible = false;
    this.turretFlash.visible = false;
    this.turretFireCooldown = 0;
    this.turretFlashTimer = 0;
  }

  public activate(params: {
    playerPos: THREE.Vector3;
    playerYaw: number;
    colliders: AABBCollider[];
    bounds: MapBounds;
    floorHeightAt: (x: number, z: number, feetY: number) => number;
    currentHp: number;
    maxHp: number;
  }): { activated: boolean; instantHeal: number } {
    if (this.phase !== 'ready') {
      return { activated: false, instantHeal: 0 };
    }

    const meta = getOperatorMetadata(this.operatorId);
    this.phase = 'active';
    this.activeTimer = meta.durationSec;
    this.cooldownTimer = 0;

    let instantHeal = 0;

    switch (this.operatorId) {
      case 'assault': {
        soundEngine.playAbilityAssault();
        break;
      }
      case 'sentinel': {
        this.shieldHp = SENTINEL_SHIELD_MAX_HP;
        this.shieldHitFlash = 0;
        this.shieldGroup.visible = true;
        soundEngine.playAbilityShield();
        break;
      }
      case 'recon': {
        this.sonarTimer = 1.1;
        this.sonarRing.position.set(params.playerPos.x, params.playerPos.y - 1.55, params.playerPos.z);
        this.sonarRing.scale.setScalar(0.5);
        this.sonarRing.visible = true;
        soundEngine.playAbilityRecon();
        break;
      }
      case 'medic': {
        instantHeal = Math.min(MEDIC_INSTANT_HEAL, Math.max(0, params.maxHp - params.currentHp));
        this.medicRegenRemaining = MEDIC_REGEN_TOTAL;
        soundEngine.playAbilityMedic();
        break;
      }
      case 'engineer': {
        this.deployTurret(
          params.playerPos,
          params.playerYaw,
          params.colliders,
          params.bounds,
          params.floorHeightAt
        );
        soundEngine.playAbilityTurretDeploy();
        break;
      }
      case 'ghost': {
        soundEngine.playAbilityGhost();
        break;
      }
    }

    return { activated: true, instantHeal };
  }

  private deployTurret(
    playerPos: THREE.Vector3,
    playerYaw: number,
    colliders: AABBCollider[],
    bounds: MapBounds,
    floorHeightAt: (x: number, z: number, feetY: number) => number
  ): void {
    this._forward.set(-Math.sin(playerYaw), 0, -Math.cos(playerYaw));
    let placeX = playerPos.x + this._forward.x * 1.6;
    let placeZ = playerPos.z + this._forward.z * 1.6;
    placeX = THREE.MathUtils.clamp(placeX, bounds.minX + 0.6, bounds.maxX - 0.6);
    placeZ = THREE.MathUtils.clamp(placeZ, bounds.minZ + 0.6, bounds.maxZ - 0.6);

    const feetY = playerPos.y - 1.72;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (feetY >= c.maxY - 0.1 || feetY + 0.9 <= c.minY) continue;
      if (
        placeX + 0.4 > c.minX &&
        placeX - 0.4 < c.maxX &&
        placeZ + 0.4 > c.minZ &&
        placeZ - 0.4 < c.maxZ
      ) {
        placeX = playerPos.x + this._forward.x * 0.7;
        placeZ = playerPos.z + this._forward.z * 0.7;
        break;
      }
    }

    const groundY = floorHeightAt(placeX, placeZ, feetY + 0.35);
    this._turretPos.set(placeX, groundY, placeZ);
    this.turretGroup.position.copy(this._turretPos);
    this.turretYaw = playerYaw + Math.PI;
    this.turretHead.rotation.y = this.turretYaw;
    this.turretActive = true;
    this.turretFireCooldown = 0.35;
    this.turretGroup.visible = true;
  }

  public absorbIncomingDamage(rawDamage: number): {
    hpDamage: number;
    absorbedByShield: boolean;
  } {
    if (this.phase === 'active' && this.operatorId === 'sentinel' && this.shieldHp > 0) {
      const absorbTarget = rawDamage * 0.7;
      const absorbed = Math.min(this.shieldHp, absorbTarget);
      this.shieldHp = Math.max(0, this.shieldHp - absorbed);
      this.shieldHitFlash = 1.0;
      soundEngine.playAbilityShieldHit();

      if (this.shieldHp <= 0) {
        // Shield broke early -> enter cooldown
        this.shieldGroup.visible = false;
        this.phase = 'cooldown';
        this.activeTimer = 0;
        this.cooldownTimer = getOperatorMetadata('sentinel').cooldownSec;
      }
      return {
        hpDamage: Math.max(1, Math.round(rawDamage - absorbed)),
        absorbedByShield: absorbed > 0,
      };
    }

    return { hpDamage: rawDamage, absorbedByShield: false };
  }

  public update(
    delta: number,
    playerPos: THREE.Vector3,
    playerYaw: number,
    worldMeshes: THREE.Object3D[],
    bots: BotManager,
    effects: EffectsManager,
    weaponView: WeaponViewmodelManager
  ): AbilityUpdateResult {
    const meta = getOperatorMetadata(this.operatorId);
    const out: AbilityUpdateResult = {
      healDelta: 0,
      speedMultiplier: 1.0,
      stealthFactor: 1.0,
      reconActive: false,
      reconRange: RECON_RANGE,
      turretEliminations: 0,
      turretPoints: 0,
      turretHitMarker: false,
    };

    // Recon expanding sonar ring animation
    if (this.sonarTimer > 0) {
      this.sonarTimer -= delta;
      const prog = 1 - Math.max(0, this.sonarTimer) / 1.1;
      const s = 1 + prog * 36;
      this.sonarRing.scale.setScalar(s);
      this.sonarMat.opacity = (1 - prog) * 0.72;
      if (this.sonarTimer <= 0) {
        this.sonarRing.visible = false;
      }
    }

    if (this.phase === 'active') {
      this.activeTimer -= delta;

      if (this.operatorId === 'assault') {
        out.speedMultiplier = 1.45;
      } else if (this.operatorId === 'sentinel') {
        this.shieldHitFlash = Math.max(0, this.shieldHitFlash - delta * 4.5);
        this.shieldMat.opacity = 0.14 + this.shieldHitFlash * 0.28;
        this.shieldFrameMat.opacity = 0.5 + this.shieldHitFlash * 0.45;
      } else if (this.operatorId === 'recon') {
        out.reconActive = true;
      } else if (this.operatorId === 'medic' && this.medicRegenRemaining > 0) {
        const rate = MEDIC_REGEN_TOTAL / meta.durationSec;
        const healStep = Math.min(this.medicRegenRemaining, rate * delta);
        this.medicRegenRemaining -= healStep;
        out.healDelta = healStep;
      } else if (this.operatorId === 'engineer' && this.turretActive) {
        this.updateTurret(delta, worldMeshes, bots, effects, out);
      } else if (this.operatorId === 'ghost') {
        out.stealthFactor = 0.34;
        weaponView.setCloakAlpha(0.32);
      }

      if (this.activeTimer <= 0) {
        this.finishActivePhase(weaponView);
      }
    } else if (this.phase === 'cooldown') {
      weaponView.setCloakAlpha(1.0);
      this.cooldownTimer -= delta;
      if (this.cooldownTimer <= 0) {
        this.cooldownTimer = 0;
        this.phase = 'ready';
      }
    } else {
      weaponView.setCloakAlpha(1.0);
    }

    // Smoothly turn turret muzzle flash off even right at end
    if (this.turretFlashTimer > 0) {
      this.turretFlashTimer -= delta;
      if (this.turretFlashTimer <= 0) {
        this.turretFlash.visible = false;
      }
    }

    // Touch parameter unused warning guard
    void playerYaw;
    void playerPos;

    return out;
  }

  private finishActivePhase(weaponView: WeaponViewmodelManager): void {
    const meta = getOperatorMetadata(this.operatorId);
    this.phase = 'cooldown';
    this.activeTimer = 0;
    this.cooldownTimer = meta.cooldownSec;
    this.shieldGroup.visible = false;
    this.shieldHp = 0;
    this.medicRegenRemaining = 0;
    this.turretActive = false;
    this.turretGroup.visible = false;
    this.turretFlash.visible = false;
    weaponView.setCloakAlpha(1.0);
  }

  private updateTurret(
    delta: number,
    worldMeshes: THREE.Object3D[],
    bots: BotManager,
    effects: EffectsManager,
    out: AbilityUpdateResult
  ): void {
    const snapshots = bots.getAliveBotSnapshots(this._turretPos);
    let chosen: { id: string; chestPos: THREE.Vector3; distance: number } | null = null;
    let bestDist = TURRET_RANGE;

    this.turretHead.getWorldPosition(this._muzzleWorld);
    for (let i = 0; i < snapshots.length; i++) {
      const s = snapshots[i];
      if (s.distance > bestDist) continue;
      this._dir.subVectors(s.chestPos, this._muzzleWorld);
      const len = this._dir.length();
      if (len < 0.2) continue;
      this._dir.divideScalar(len);
      this._raycaster.set(this._muzzleWorld, this._dir);
      this._raycaster.far = Math.max(0.2, len - 0.35);
      if (this._raycaster.intersectObjects(worldMeshes, true).length === 0) {
        bestDist = s.distance;
        chosen = s;
      }
    }

    if (chosen) {
      const desiredYaw = Math.atan2(
        chosen.chestPos.x - this._turretPos.x,
        chosen.chestPos.z - this._turretPos.z
      );
      const diff = Math.atan2(
        Math.sin(desiredYaw - this.turretYaw),
        Math.cos(desiredYaw - this.turretYaw)
      );
      this.turretYaw += diff * Math.min(1, delta * 12);
      this.turretHead.rotation.y = this.turretYaw;

      this.turretFireCooldown -= delta;
      if (this.turretFireCooldown <= 0) {
        this.turretFireCooldown = TURRET_FIRE_INTERVAL;
        this.turretMuzzle.getWorldPosition(this._muzzleWorld);
        effects.spawnBulletTracer(this._muzzleWorld, chosen.chestPos, 'player');
        this.turretFlash.visible = true;
        this.turretFlash.rotation.z = Math.random() * Math.PI * 2;
        this.turretFlashTimer = 0.06;
        soundEngine.playAbilityTurretShot();

        const res = bots.applyHit(
          chosen.id,
          'body',
          TURRET_DAMAGE,
          TURRET_DAMAGE,
          this._turretPos
        );
        if (res.hit) {
          out.turretHitMarker = true;
          out.turretPoints += res.points;
          if (res.eliminated) {
            out.turretEliminations += 1;
            effects.spawnEliminationBurst(res.worldCenter.setY(1.15));
            soundEngine.playTargetDown();
          }
        }
      }
    } else {
      // Idle radar sweep
      this.turretYaw += delta * 1.1;
      this.turretHead.rotation.y = this.turretYaw;
    }
  }

  public buildReconBlips(
    playerPos: THREE.Vector3,
    playerYaw: number,
    bots: BotManager
  ): ReconBlip[] {
    if (this.phase !== 'active' || this.operatorId !== 'recon') return [];
    const snaps = bots.getAliveBotSnapshots(playerPos);
    const blips: ReconBlip[] = [];
    for (let i = 0; i < snaps.length; i++) {
      const s = snaps[i];
      if (s.distance > RECON_RANGE) continue;
      // Compute world angle matching FPS forward (-sin(yaw), -cos(yaw))
      const dx = s.position.x - playerPos.x;
      const dz = s.position.z - playerPos.z;
      const worldYawToTarget = Math.atan2(-dx, -dz);
      let rel = playerYaw - worldYawToTarget;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      blips.push({
        id: s.id,
        distance: Math.round(s.distance),
        bearingDeg: Math.round(THREE.MathUtils.radToDeg(rel)),
      });
    }
    blips.sort((a, b) => a.distance - b.distance);
    return blips;
  }

  public dispose(): void {
    this.camera.remove(this.shieldGroup);
    this.scene.remove(this.sonarRing);
    this.scene.remove(this.turretGroup);
    for (const d of this.disposables) d.dispose();
    this.disposables = [];
  }
}
