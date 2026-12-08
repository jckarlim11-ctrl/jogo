import * as THREE from 'three';
import type { HitboxUserData } from '../types/game';
import type { ProceduralTextureSet } from './textures';

export interface TargetHitResult {
  hit: boolean;
  zone: 'head' | 'body';
  eliminated: boolean;
  damage: number;
  points: number;
  worldCenter: THREE.Vector3;
}

export interface EnemyShotEvent {
  origin: THREE.Vector3;
  target: THREE.Vector3;
  hitPlayer: boolean;
  damage: number;
}

interface TrainingTarget {
  id: string;
  group: THREE.Group;
  pivotGroup: THREE.Group;
  bodyMesh: THREE.Mesh;
  headMesh: THREE.Mesh;
  bodyMat: THREE.MeshStandardMaterial;
  headMat: THREE.MeshStandardMaterial;
  statusLightMat: THREE.MeshBasicMaterial;
  hpBarGroup: THREE.Group;
  hpBarFill: THREE.Mesh;
  basePos: THREE.Vector3;
  patrolAxis: 'x' | 'z' | 'none';
  patrolRange: number;
  patrolSpeed: number;
  patrolPhase: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  hitFlashTimer: number;
  hitJolt: number;
  fallAngle: number;
  canShoot: boolean;
  fireCooldown: number;
}

const MAX_POOLED_TARGETS = 8;

export class TargetManager {
  private scene: THREE.Scene;
  private pool: TrainingTarget[] = [];
  private activeTargets: TrainingTarget[] = [];
  private hitMeshes: THREE.Object3D[] = [];
  private disposables: Array<{ dispose: () => void }> = [];

  private baseMat: THREE.MeshStandardMaterial;
  private armorMat: THREE.MeshStandardMaterial;
  private hpBgMat: THREE.MeshBasicMaterial;
  private hpFillMat: THREE.MeshBasicMaterial;

  private readonly _raycaster = new THREE.Raycaster();
  private readonly _toPlayer = new THREE.Vector3();
  private readonly _eyeOrigin = new THREE.Vector3();

  constructor(scene: THREE.Scene, textures: ProceduralTextureSet, enableShadows: boolean) {
    this.scene = scene;

    this.baseMat = new THREE.MeshStandardMaterial({
      color: '#252a30',
      roughness: 0.45,
      metalness: 0.8,
    });
    this.armorMat = new THREE.MeshStandardMaterial({
      color: '#343c47',
      roughness: 0.55,
      metalness: 0.6,
    });
    this.hpBgMat = new THREE.MeshBasicMaterial({ color: '#0f172a' });
    this.hpFillMat = new THREE.MeshBasicMaterial({ color: '#ef4444' });

    const pedestalGeo = new THREE.CylinderGeometry(0.42, 0.52, 0.14, 14);
    const postGeo = new THREE.CylinderGeometry(0.07, 0.08, 0.8, 8);
    const torsoBackingGeo = new THREE.BoxGeometry(0.68, 0.86, 0.14);
    const torsoFaceGeo = new THREE.BoxGeometry(0.56, 0.72, 0.04);
    const headGeo = new THREE.BoxGeometry(0.28, 0.3, 0.16);
    const visorGeo = new THREE.BoxGeometry(0.22, 0.08, 0.04);
    const hpBgGeo = new THREE.PlaneGeometry(0.72, 0.09);
    const hpFillGeo = new THREE.PlaneGeometry(0.68, 0.055);

    this.disposables.push(
      this.baseMat,
      this.armorMat,
      this.hpBgMat,
      this.hpFillMat,
      pedestalGeo,
      postGeo,
      torsoBackingGeo,
      torsoFaceGeo,
      headGeo,
      visorGeo,
      hpBgGeo,
      hpFillGeo
    );

    // Pre-allocate target pool once to prevent runtime allocations or material leaks across waves
    for (let i = 0; i < MAX_POOLED_TARGETS; i++) {
      const id = `target-${i}`;
      const group = new THREE.Group();
      group.visible = false;

      const pedestal = new THREE.Mesh(pedestalGeo, this.baseMat);
      pedestal.position.y = 0.07;
      pedestal.castShadow = enableShadows;
      pedestal.receiveShadow = true;
      group.add(pedestal);

      const pivotGroup = new THREE.Group();
      pivotGroup.position.y = 0.14;
      group.add(pivotGroup);

      const post = new THREE.Mesh(postGeo, this.baseMat);
      post.position.y = 0.4;
      post.castShadow = enableShadows;
      pivotGroup.add(post);

      const torsoBacking = new THREE.Mesh(torsoBackingGeo, this.armorMat);
      torsoBacking.position.y = 1.15;
      torsoBacking.castShadow = enableShadows;
      torsoBacking.receiveShadow = true;
      pivotGroup.add(torsoBacking);

      const bodyMat = new THREE.MeshStandardMaterial({
        map: textures.targetFace,
        roughness: 0.65,
        metalness: 0.15,
      });
      const headMat = new THREE.MeshStandardMaterial({
        color: '#dc2626',
        roughness: 0.5,
        metalness: 0.25,
      });
      const statusLightMat = new THREE.MeshBasicMaterial({ color: '#f59e0b' });
      this.disposables.push(bodyMat, headMat, statusLightMat);

      const bodyMesh = new THREE.Mesh(torsoFaceGeo, bodyMat);
      bodyMesh.position.set(0, 1.15, 0.08);
      bodyMesh.userData = { targetId: id, zone: 'body' } satisfies HitboxUserData;
      pivotGroup.add(bodyMesh);

      const headMesh = new THREE.Mesh(headGeo, headMat);
      headMesh.position.set(0, 1.78, 0);
      headMesh.castShadow = enableShadows;
      headMesh.userData = { targetId: id, zone: 'head' } satisfies HitboxUserData;
      pivotGroup.add(headMesh);

      const visor = new THREE.Mesh(visorGeo, statusLightMat);
      visor.position.set(0, 1.8, 0.085);
      visor.userData = { targetId: id, zone: 'head' } satisfies HitboxUserData;
      pivotGroup.add(visor);

      // Overhead 3D HP bar
      const hpBarGroup = new THREE.Group();
      hpBarGroup.position.set(0, 2.18, 0);
      const hpBg = new THREE.Mesh(hpBgGeo, this.hpBgMat);
      const hpBarFill = new THREE.Mesh(hpFillGeo, this.hpFillMat);
      hpBarFill.position.z = 0.005;
      hpBarGroup.add(hpBg, hpBarFill);
      group.add(hpBarGroup);

      this.scene.add(group);
      this.pool.push({
        id,
        group,
        pivotGroup,
        bodyMesh,
        headMesh,
        bodyMat,
        headMat,
        statusLightMat,
        hpBarGroup,
        hpBarFill,
        basePos: new THREE.Vector3(),
        patrolAxis: 'none',
        patrolRange: 0,
        patrolSpeed: 1,
        patrolPhase: 0,
        hp: 100,
        maxHp: 100,
        alive: false,
        hitFlashTimer: 0,
        hitJolt: 0,
        fallAngle: 0,
        canShoot: false,
        fireCooldown: 2.5,
      });
    }
  }

  public spawnWave(wave: number, spawnPoints: THREE.Vector3[]): void {
    this.activeTargets = [];
    this.hitMeshes = [];

    const count = Math.min(MAX_POOLED_TARGETS, spawnPoints.length, 5 + Math.min(wave - 1, 3));
    for (let i = 0; i < this.pool.length; i++) {
      const t = this.pool[i];
      if (i >= count) {
        t.alive = false;
        t.group.visible = false;
        continue;
      }

      const pos = spawnPoints[i];
      const maxHp = 100 + (wave - 1) * 15;
      const canShoot = i % 2 === 1 || wave >= 2;
      const patrolAxis: 'x' | 'z' | 'none' =
        i === 0 ? 'x' : i === 4 ? 'z' : wave >= 2 && i % 3 === 0 ? 'x' : 'none';

      t.group.position.copy(pos);
      t.group.visible = true;
      t.pivotGroup.rotation.set(0, 0, 0);
      t.basePos.copy(pos);
      t.patrolAxis = patrolAxis;
      t.patrolRange = patrolAxis === 'none' ? 0 : 2.2;
      t.patrolSpeed = 1.2 + Math.min(wave * 0.15, 0.8);
      t.patrolPhase = i * 1.3;
      t.hp = maxHp;
      t.maxHp = maxHp;
      t.alive = true;
      t.hitFlashTimer = 0;
      t.hitJolt = 0;
      t.fallAngle = 0;
      t.canShoot = canShoot;
      t.fireCooldown = 2.2 + Math.random() * 2.0;

      t.bodyMat.emissiveIntensity = 0;
      t.headMat.emissiveIntensity = 0;
      t.statusLightMat.color.set(canShoot ? '#f59e0b' : '#38bdf8');
      t.hpBarGroup.visible = true;
      t.hpBarFill.scale.x = 1;
      t.hpBarFill.position.x = 0;

      this.activeTargets.push(t);
      this.hitMeshes.push(t.bodyMesh, t.headMesh);
    }
  }

  public getRaycastObjects(): THREE.Object3D[] {
    return this.hitMeshes;
  }

  public getActiveCount(): number {
    let count = 0;
    for (let i = 0; i < this.activeTargets.length; i++) {
      if (this.activeTargets[i].alive) count++;
    }
    return count;
  }

  public getTotalCount(): number {
    return this.activeTargets.length;
  }

  public applyHit(
    targetId: string,
    zone: 'head' | 'body',
    bodyDamage: number,
    headDamage: number
  ): TargetHitResult {
    const t = this.activeTargets.find((item) => item.id === targetId);
    if (!t || !t.alive) {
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
    t.hp = Math.max(0, t.hp - damage);
    t.hitFlashTimer = 0.14;
    t.hitJolt = zone === 'head' ? -0.22 : -0.13;

    // Update 3D health bar width
    const ratio = Math.max(0.001, t.hp / t.maxHp);
    t.hpBarFill.scale.x = ratio;
    t.hpBarFill.position.x = -(1 - ratio) * 0.34;

    // Bright emissive hit flash
    t.bodyMat.emissive.set('#ffffff');
    t.bodyMat.emissiveIntensity = 0.65;
    t.headMat.emissive.set('#ffffff');
    t.headMat.emissiveIntensity = 0.65;

    let eliminated = false;
    let points = zone === 'head' ? 50 : 20;
    if (t.hp <= 0) {
      t.alive = false;
      eliminated = true;
      t.hpBarGroup.visible = false;
      t.statusLightMat.color.set('#334155');
      points += zone === 'head' ? 150 : 100;
    }

    return {
      hit: true,
      zone,
      eliminated,
      damage,
      points,
      worldCenter: t.group.position.clone(),
    };
  }

  public update(
    delta: number,
    elapsedTime: number,
    playerPos: THREE.Vector3,
    worldMeshes: THREE.Object3D[]
  ): EnemyShotEvent[] {
    const shotEvents: EnemyShotEvent[] = [];

    for (let i = 0; i < this.activeTargets.length; i++) {
      const t = this.activeTargets[i];

      if (t.hitFlashTimer > 0) {
        t.hitFlashTimer -= delta;
        if (t.hitFlashTimer <= 0) {
          t.bodyMat.emissiveIntensity = 0;
          t.headMat.emissiveIntensity = 0;
        }
      }

      if (!t.alive) {
        t.fallAngle = THREE.MathUtils.damp(t.fallAngle, -Math.PI / 2, 12, delta);
        t.pivotGroup.rotation.x = t.fallAngle;
        continue;
      }

      // Hit stagger recovery
      t.hitJolt = THREE.MathUtils.damp(t.hitJolt, 0, 14, delta);
      t.pivotGroup.rotation.x = t.hitJolt;

      // Patrol motion
      if (t.patrolAxis === 'x') {
        t.group.position.x =
          t.basePos.x + Math.sin(elapsedTime * t.patrolSpeed + t.patrolPhase) * t.patrolRange;
      } else if (t.patrolAxis === 'z') {
        t.group.position.z =
          t.basePos.z + Math.sin(elapsedTime * t.patrolSpeed + t.patrolPhase) * t.patrolRange;
      }

      // Face toward player horizontally
      const dx = playerPos.x - t.group.position.x;
      const dz = playerPos.z - t.group.position.z;
      t.group.rotation.y = Math.atan2(dx, dz);

      if (t.canShoot) {
        this._eyeOrigin.set(t.group.position.x, 1.75, t.group.position.z);
        this._toPlayer.subVectors(playerPos, this._eyeOrigin);
        const dist = this._toPlayer.length();

        if (dist < 42 && dist > 1.5) {
          this._toPlayer.normalize();
          this._raycaster.set(this._eyeOrigin, this._toPlayer);
          this._raycaster.far = dist - 0.35;
          const blocked = this._raycaster.intersectObjects(worldMeshes, true).length > 0;

          if (!blocked) {
            t.fireCooldown -= delta;
            if (t.fireCooldown <= 0.45 && t.fireCooldown > 0) {
              t.statusLightMat.color.set('#ef4444');
            }
            if (t.fireCooldown <= 0) {
              t.fireCooldown = 2.1 + Math.random() * 1.4;
              t.statusLightMat.color.set('#f59e0b');
              const accuracyChance = Math.max(0.28, 0.72 - dist * 0.012);
              const hitPlayer = Math.random() < accuracyChance;
              const aimPoint = playerPos.clone();
              if (!hitPlayer) {
                aimPoint.x += (Math.random() > 0.5 ? 1 : -1) * (0.9 + Math.random() * 0.8);
                aimPoint.y += (Math.random() - 0.3) * 0.6;
              } else {
                aimPoint.y -= 0.25;
              }
              shotEvents.push({
                origin: this._eyeOrigin.clone(),
                target: aimPoint,
                hitPlayer,
                damage: 8,
              });
            }
          } else {
            t.statusLightMat.color.set('#f59e0b');
          }
        }
      }
    }

    return shotEvents;
  }

  public dispose(): void {
    for (const t of this.pool) {
      this.scene.remove(t.group);
    }
    this.pool = [];
    this.activeTargets = [];
    this.hitMeshes = [];
    for (const d of this.disposables) {
      d.dispose();
    }
  }
}
