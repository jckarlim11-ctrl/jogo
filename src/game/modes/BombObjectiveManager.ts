import * as THREE from 'three';
import type { BombSiteDef, BombStatus, MapId, SearchRole } from '../../types/game';
import { soundEngine } from '../sound';
import { getMapObjectivesSpec } from './mapObjectives';

export const BOMB_PLANT_DURATION = 3.0;
export const BOMB_EXPLOSION_DURATION = 30.0;
export const BOMB_DEFUSE_DURATION = 4.5;

export interface BombInteractionSummary {
  status: BombStatus;
  plantedSiteId: 'A' | 'B' | null;
  nearSiteId: 'A' | 'B' | null;
  bombTimerRemaining: number;
  actionProgress: number;
  canInteract: boolean;
  interactAction: 'plant' | 'defuse' | null;
  plantedPosition: THREE.Vector3 | null;
  outcome: 'none' | 'exploded' | 'defused';
}

export class BombObjectiveManager {
  private scene: THREE.Scene;
  private group = new THREE.Group();
  private sites: BombSiteDef[] = [];
  private enabled = false;
  private disposables: Array<{ dispose: () => void }> = [];

  private status: BombStatus = 'idle';
  private plantedSite: BombSiteDef | null = null;
  private plantProgress = 0;
  private defuseProgress = 0;
  private explosionTimer = BOMB_EXPLOSION_DURATION;
  private beepTimer = 0;
  private plantBeepTimer = 0;

  // Visual 3D objects
  private siteRings: THREE.Mesh[] = [];
  private sitePillars: THREE.Mesh[] = [];
  private bombPropGroup = new THREE.Group();
  private bombLedMat: THREE.MeshBasicMaterial;
  private bombLedMesh: THREE.Mesh;
  private pulseClock = 0;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.group.visible = false;
    this.scene.add(this.group);

    // 3D C4 Tactical Bomb Prop
    const caseMat = new THREE.MeshStandardMaterial({
      color: '#1f2937',
      roughness: 0.45,
      metalness: 0.6,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: '#d97706',
      roughness: 0.4,
      metalness: 0.5,
    });
    const screenMat = new THREE.MeshBasicMaterial({ color: '#ef4444' });
    this.bombLedMat = new THREE.MeshBasicMaterial({ color: '#ff3b30' });
    this.disposables.push(caseMat, trimMat, screenMat, this.bombLedMat);

    const caseGeo = new THREE.BoxGeometry(0.42, 0.14, 0.3);
    const screenGeo = new THREE.BoxGeometry(0.22, 0.02, 0.12);
    const strapGeo = new THREE.BoxGeometry(0.44, 0.15, 0.05);
    const ledGeo = new THREE.SphereGeometry(0.045, 10, 10);
    this.disposables.push(caseGeo, screenGeo, strapGeo, ledGeo);

    const base = new THREE.Mesh(caseGeo, caseMat);
    base.position.y = 0.07;
    const strap1 = new THREE.Mesh(strapGeo, trimMat);
    strap1.position.set(0, 0.075, -0.07);
    const strap2 = new THREE.Mesh(strapGeo, trimMat);
    strap2.position.set(0, 0.075, 0.07);
    const screen = new THREE.Mesh(screenGeo, screenMat);
    screen.position.set(-0.04, 0.145, 0);

    this.bombLedMesh = new THREE.Mesh(ledGeo, this.bombLedMat);
    this.bombLedMesh.position.set(0.12, 0.17, 0);

    this.bombPropGroup.add(base, strap1, strap2, screen, this.bombLedMesh);
    this.bombPropGroup.visible = false;
    this.group.add(this.bombPropGroup);
  }

  public configure(mapId: MapId, enabled: boolean): void {
    this.clearSites();
    this.enabled = enabled;
    this.group.visible = enabled;
    this.resetRoundState();

    if (!enabled) return;

    const spec = getMapObjectivesSpec(mapId);
    this.sites = spec.bombSites.map((s) => ({
      ...s,
      position: s.position.clone(),
    }));

    for (let i = 0; i < this.sites.length; i++) {
      const site = this.sites[i];
      const color = site.id === 'A' ? '#f59e0b' : '#38bdf8';

      const ringGeo = new THREE.RingGeometry(site.radius - 0.18, site.radius, 40);
      const ringMat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(site.position.x, 0.04, site.position.z);

      const innerDiskGeo = new THREE.CircleGeometry(site.radius - 0.25, 32);
      const innerDiskMat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.12,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const innerDisk = new THREE.Mesh(innerDiskGeo, innerDiskMat);
      innerDisk.rotation.x = -Math.PI / 2;
      innerDisk.position.set(site.position.x, 0.03, site.position.z);

      const pillarGeo = new THREE.CylinderGeometry(0.12, 0.24, 3.6, 12, 1, true);
      const pillarMat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.26,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const pillar = new THREE.Mesh(pillarGeo, pillarMat);
      pillar.position.set(site.position.x, 1.8, site.position.z);

      // Tactical Crate Marker beside center of site
      const crateGeo = new THREE.BoxGeometry(0.95, 0.75, 0.95);
      const crateMat = new THREE.MeshStandardMaterial({
        color: site.id === 'A' ? '#78350f' : '#1e3a8a',
        roughness: 0.7,
        metalness: 0.2,
      });
      const crate = new THREE.Mesh(crateGeo, crateMat);
      crate.position.set(site.position.x, 0.375, site.position.z);

      this.disposables.push(ringGeo, ringMat, innerDiskGeo, innerDiskMat, pillarGeo, pillarMat, crateGeo, crateMat);
      this.group.add(ring, innerDisk, pillar, crate);
      this.siteRings.push(ring);
      this.sitePillars.push(pillar);
    }
  }

  private clearSites(): void {
    for (let i = 0; i < this.group.children.length; i++) {
      const child = this.group.children[i];
      if (child !== this.bombPropGroup) {
        this.group.remove(child);
        i--;
      }
    }
    this.siteRings = [];
    this.sitePillars = [];
    this.sites = [];
  }

  public resetRoundState(): void {
    this.status = 'idle';
    this.plantedSite = null;
    this.plantProgress = 0;
    this.defuseProgress = 0;
    this.explosionTimer = BOMB_EXPLOSION_DURATION;
    this.beepTimer = 0;
    this.plantBeepTimer = 0;
    this.bombPropGroup.visible = false;
  }

  public getSites(): BombSiteDef[] {
    return this.sites;
  }

  public getStatus(): BombStatus {
    return this.status;
  }

  public getPlantedPosition(): THREE.Vector3 | null {
    return this.plantedSite ? this.plantedSite.position.clone() : null;
  }

  public getSiteNear(pos: THREE.Vector3): BombSiteDef | null {
    for (let i = 0; i < this.sites.length; i++) {
      const s = this.sites[i];
      const dx = pos.x - s.position.x;
      const dz = pos.z - s.position.z;
      if (dx * dx + dz * dz <= s.radius * s.radius) {
        return s;
      }
    }
    return null;
  }

  public update(params: {
    delta: number;
    playerPos: THREE.Vector3;
    playerAlive: boolean;
    playerRole: SearchRole;
    playerInteracting: boolean;
    aiPlantSite: BombSiteDef | null;
    aiDefusing: boolean;
  }): BombInteractionSummary {
    if (!this.enabled) {
      return {
        status: 'idle',
        plantedSiteId: null,
        nearSiteId: null,
        bombTimerRemaining: 0,
        actionProgress: 0,
        canInteract: false,
        interactAction: null,
        plantedPosition: null,
        outcome: 'none',
      };
    }

    const { delta, playerPos, playerAlive, playerRole, playerInteracting, aiPlantSite, aiDefusing } =
      params;

    this.pulseClock += delta;
    for (let i = 0; i < this.sitePillars.length; i++) {
      this.sitePillars[i].rotation.y += delta * 1.4;
      const pulse = 0.22 + Math.sin(this.pulseClock * 3 + i) * 0.08;
      (this.sitePillars[i].material as THREE.MeshBasicMaterial).opacity = pulse;
    }

    const nearSite = playerAlive ? this.getSiteNear(playerPos) : null;
    let canInteract = false;
    let interactAction: 'plant' | 'defuse' | null = null;
    let outcome: 'none' | 'exploded' | 'defused' = 'none';

    if (this.status === 'idle' || this.status === 'planting') {
      const playerCanPlant = playerAlive && playerRole === 'attack' && nearSite !== null;
      if (playerCanPlant) {
        canInteract = true;
        interactAction = 'plant';
      }

      const activePlantSite =
        playerCanPlant && playerInteracting
          ? nearSite
          : aiPlantSite;

      if (activePlantSite) {
        this.status = 'planting';
        this.plantProgress += delta / BOMB_PLANT_DURATION;
        this.plantBeepTimer -= delta;
        if (this.plantBeepTimer <= 0) {
          this.plantBeepTimer = 0.55;
          soundEngine.playBombBeep(false);
        }
        if (this.plantProgress >= 1) {
          this.plantProgress = 1;
          this.status = 'planted';
          this.plantedSite = activePlantSite;
          this.explosionTimer = BOMB_EXPLOSION_DURATION;
          this.beepTimer = 0.8;
          this.bombPropGroup.position.set(
            activePlantSite.position.x + 0.55,
            0.76,
            activePlantSite.position.z
          );
          this.bombPropGroup.visible = true;
          soundEngine.playBombPlanted();
        }
      } else {
        this.status = 'idle';
        this.plantProgress = Math.max(0, this.plantProgress - delta * 1.5);
      }
    } else if (this.status === 'planted' || this.status === 'defusing') {
      this.explosionTimer -= delta;

      // Countdown beep accelerates as explosion nears
      this.beepTimer -= delta;
      if (this.beepTimer <= 0) {
        const urgent = this.explosionTimer <= 8;
        this.beepTimer = urgent ? 0.28 : this.explosionTimer <= 15 ? 0.55 : 0.95;
        this.bombLedMesh.visible = !this.bombLedMesh.visible;
        soundEngine.playBombBeep(urgent);
      }

      if (this.explosionTimer <= 0) {
        this.explosionTimer = 0;
        this.status = 'exploded';
        outcome = 'exploded';
        soundEngine.playBombExplosion();
      } else {
        const nearPlantedBomb =
          this.plantedSite !== null &&
          Math.hypot(
            playerPos.x - this.plantedSite.position.x,
            playerPos.z - this.plantedSite.position.z
          ) <= this.plantedSite.radius + 0.4;

        const playerCanDefuse = playerAlive && playerRole === 'defense' && nearPlantedBomb;
        if (playerCanDefuse) {
          canInteract = true;
          interactAction = 'defuse';
        }

        const isActivelyDefusing = (playerCanDefuse && playerInteracting) || aiDefusing;
        if (isActivelyDefusing) {
          this.status = 'defusing';
          this.defuseProgress += delta / BOMB_DEFUSE_DURATION;
          if (this.defuseProgress >= 1) {
            this.defuseProgress = 1;
            this.status = 'defused';
            outcome = 'defused';
            this.bombLedMat.color.set('#22c55e');
            this.bombLedMesh.visible = true;
            soundEngine.playBombDefused();
          }
        } else {
          this.status = 'planted';
          this.defuseProgress = Math.max(0, this.defuseProgress - delta * 1.2);
        }
      }
    }

    const actionProgress =
      this.status === 'planting'
        ? this.plantProgress
        : this.status === 'defusing'
          ? this.defuseProgress
          : 0;

    return {
      status: this.status,
      plantedSiteId: this.plantedSite?.id ?? null,
      nearSiteId: nearSite?.id ?? null,
      bombTimerRemaining: Math.max(0, this.explosionTimer),
      actionProgress: THREE.MathUtils.clamp(actionProgress, 0, 1),
      canInteract,
      interactAction,
      plantedPosition: this.plantedSite ? this.plantedSite.position.clone() : null,
      outcome,
    };
  }

  public dispose(): void {
    this.clearSites();
    this.scene.remove(this.group);
    for (let i = 0; i < this.disposables.length; i++) {
      this.disposables[i].dispose();
    }
    this.disposables = [];
  }
}
