import * as THREE from 'three';
import type { HitboxUserData, MapId } from '../../types/game';
import { getMapObjectivesSpec } from './mapObjectives';

export interface TrainingTargetHitResult {
  hit: boolean;
  zone: 'head' | 'body';
  eliminated: boolean;
  points: number;
  worldCenter: THREE.Vector3;
}

interface MovingTargetUnit {
  id: string;
  root: THREE.Group;
  standPivot: THREE.Group;
  center: THREE.Vector3;
  axis: 'x' | 'z';
  span: number;
  speed: number;
  phase: number;
  hp: number;
  maxHp: number;
  downTimer: number;
  flashTimer: number;
  plateMat: THREE.MeshStandardMaterial;
  headMat: THREE.MeshStandardMaterial;
}

export class TrainingTargetsManager {
  private scene: THREE.Scene;
  private group = new THREE.Group();
  private targets: MovingTargetUnit[] = [];
  private hitMeshes: THREE.Object3D[] = [];
  private disposables: Array<{ dispose: () => void }> = [];
  private enabled = false;

  // Shared geometries
  private railGeo: THREE.BoxGeometry;
  private postGeo: THREE.BoxGeometry;
  private bodyGeo: THREE.BoxGeometry;
  private headGeo: THREE.BoxGeometry;
  private bullseyeGeo: THREE.CircleGeometry;
  private railMat: THREE.MeshStandardMaterial;
  private postMat: THREE.MeshStandardMaterial;
  private bullseyeMat: THREE.MeshBasicMaterial;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.group.visible = false;
    this.scene.add(this.group);

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      this.disposables.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      this.disposables.push(m);
      return m;
    };

    this.railGeo = trackGeo(new THREE.BoxGeometry(1, 0.08, 0.14));
    this.postGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.72, 0.14));
    this.bodyGeo = trackGeo(new THREE.BoxGeometry(0.62, 0.84, 0.1));
    this.headGeo = trackGeo(new THREE.BoxGeometry(0.3, 0.3, 0.1));
    this.bullseyeGeo = trackGeo(new THREE.CircleGeometry(0.14, 16));

    this.railMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.5, metalness: 0.7 })
    );
    this.postMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.6, metalness: 0.5 })
    );
    this.bullseyeMat = trackMat(
      new THREE.MeshBasicMaterial({ color: '#f59e0b', side: THREE.DoubleSide })
    );
  }

  public configure(mapId: MapId, enabled: boolean): void {
    this.clearTargets();
    this.enabled = enabled;
    this.group.visible = enabled;
    if (!enabled) return;

    const spec = getMapObjectivesSpec(mapId);
    for (let i = 0; i < spec.trainingLanes.length; i++) {
      const lane = spec.trainingLanes[i];
      const id = `range-target-${i}`;

      // Rail track on floor
      const rail = new THREE.Mesh(this.railGeo, this.railMat);
      rail.position.copy(lane.center);
      rail.position.y = 0.04;
      rail.scale.x = lane.span * 2 + 0.8;
      if (lane.axis === 'z') {
        rail.rotation.y = Math.PI / 2;
      }
      this.group.add(rail);

      const root = new THREE.Group();
      root.position.copy(lane.center);
      root.rotation.y = lane.facingYaw;

      const standPivot = new THREE.Group();
      root.add(standPivot);

      const plateMat = new THREE.MeshStandardMaterial({
        color: '#0ea5e9',
        roughness: 0.45,
        metalness: 0.35,
      });
      const headMat = new THREE.MeshStandardMaterial({
        color: '#ef4444',
        roughness: 0.4,
        metalness: 0.3,
      });
      this.disposables.push(plateMat, headMat);

      const post = new THREE.Mesh(this.postGeo, this.postMat);
      post.position.y = 0.4;

      const body = new THREE.Mesh(this.bodyGeo, plateMat);
      body.position.y = 1.12;
      body.userData = { targetId: id, zone: 'body' } satisfies HitboxUserData;

      const ringFront = new THREE.Mesh(this.bullseyeGeo, this.bullseyeMat);
      ringFront.position.set(0, 1.12, 0.056);

      const ringBack = new THREE.Mesh(this.bullseyeGeo, this.bullseyeMat);
      ringBack.position.set(0, 1.12, -0.056);
      ringBack.rotation.y = Math.PI;

      const head = new THREE.Mesh(this.headGeo, headMat);
      head.position.y = 1.72;
      head.userData = { targetId: id, zone: 'head' } satisfies HitboxUserData;

      standPivot.add(post, body, ringFront, ringBack, head);
      this.group.add(root);

      this.hitMeshes.push(body, head);
      this.targets.push({
        id,
        root,
        standPivot,
        center: lane.center.clone(),
        axis: lane.axis,
        span: lane.span,
        speed: lane.speed,
        phase: i * 1.4,
        hp: 100,
        maxHp: 100,
        downTimer: 0,
        flashTimer: 0,
        plateMat,
        headMat,
      });
    }
  }

  private clearTargets(): void {
    while (this.group.children.length > 0) {
      this.group.remove(this.group.children[0]);
    }
    for (let i = 0; i < this.targets.length; i++) {
      this.targets[i].plateMat.dispose();
      this.targets[i].headMat.dispose();
    }
    this.targets = [];
    this.hitMeshes = [];
  }

  public getRaycastObjects(): THREE.Object3D[] {
    return this.enabled ? this.hitMeshes : [];
  }

  public applyHit(
    targetId: string,
    zone: 'head' | 'body',
    bodyDamage: number,
    headDamage: number
  ): TrainingTargetHitResult {
    const unit = this.targets.find((t) => t.id === targetId);
    if (!unit || !this.enabled || unit.downTimer > 0) {
      return {
        hit: false,
        zone,
        eliminated: false,
        points: 0,
        worldCenter: new THREE.Vector3(),
      };
    }

    const damage = zone === 'head' ? headDamage : bodyDamage;
    unit.hp = Math.max(0, unit.hp - damage);
    unit.flashTimer = 0.14;
    unit.plateMat.emissive.set('#ffffff');
    unit.plateMat.emissiveIntensity = 0.85;
    unit.headMat.emissive.set('#ffffff');
    unit.headMat.emissiveIntensity = 0.85;

    const eliminated = unit.hp <= 0;
    if (eliminated) {
      unit.downTimer = 2.0;
    }

    return {
      hit: true,
      zone,
      eliminated,
      points: eliminated ? (zone === 'head' ? 120 : 80) : zone === 'head' ? 35 : 15,
      worldCenter: unit.root.position.clone().setY(1.2),
    };
  }

  public update(delta: number): void {
    if (!this.enabled) return;

    for (let i = 0; i < this.targets.length; i++) {
      const t = this.targets[i];

      if (t.flashTimer > 0) {
        t.flashTimer -= delta;
        if (t.flashTimer <= 0) {
          t.plateMat.emissiveIntensity = 0;
          t.headMat.emissiveIntensity = 0;
        }
      }

      if (t.downTimer > 0) {
        t.downTimer -= delta;
        t.standPivot.rotation.x = THREE.MathUtils.damp(t.standPivot.rotation.x, -Math.PI / 2, 12, delta);
        if (t.downTimer <= 0) {
          t.hp = t.maxHp;
        }
      } else {
        t.standPivot.rotation.x = THREE.MathUtils.damp(t.standPivot.rotation.x, 0, 12, delta);
        t.phase += delta * t.speed;
        const offset = Math.sin(t.phase) * t.span;
        if (t.axis === 'x') {
          t.root.position.set(t.center.x + offset, t.center.y, t.center.z);
        } else {
          t.root.position.set(t.center.x, t.center.y, t.center.z + offset);
        }
      }
    }
  }

  public dispose(): void {
    this.clearTargets();
    this.scene.remove(this.group);
    for (let i = 0; i < this.disposables.length; i++) {
      this.disposables[i].dispose();
    }
    this.disposables = [];
  }
}
