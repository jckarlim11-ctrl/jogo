import * as THREE from 'three';
import type { GraphicsQuality } from '../types/game';

interface PooledTracer {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  life: number;
  maxLife: number;
  active: boolean;
}

interface PooledSpark {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  life: number;
  maxLife: number;
  gravity: number;
  baseScale: number;
  active: boolean;
}

interface PooledSmoke {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  velocity: THREE.Vector3;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
  startOpacity: number;
  active: boolean;
}

interface PooledCasing {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  angVel: THREE.Vector3;
  life: number;
  maxLife: number;
  active: boolean;
}

const TRACER_POOL_SIZE = 24;
const SPARK_POOL_SIZE = 64;
const SMOKE_POOL_SIZE = 32;
const CASING_POOL_SIZE = 20;

export class EffectsManager {
  private scene: THREE.Scene;
  private quality: GraphicsQuality = 'medium';

  private tracerPool: PooledTracer[] = [];
  private sparkPool: PooledSpark[] = [];
  private smokePool: PooledSmoke[] = [];
  private casingPool: PooledCasing[] = [];

  private tracerGeo: THREE.CylinderGeometry;
  private playerTracerMat: THREE.MeshBasicMaterial;
  private sniperTracerMat: THREE.MeshBasicMaterial;
  private enemyTracerMat: THREE.MeshBasicMaterial;

  private sparkGeo: THREE.BoxGeometry;
  private sparkMat: THREE.MeshBasicMaterial;
  private hitSparkMat: THREE.MeshBasicMaterial;
  private elimSparkMat: THREE.MeshBasicMaterial;

  private smokeGeo: THREE.IcosahedronGeometry;
  private casingGeo: THREE.CylinderGeometry;
  private casingMat: THREE.MeshStandardMaterial;

  private readonly _dir = new THREE.Vector3();
  private readonly _up = new THREE.Vector3(0, 1, 0);

  constructor(scene: THREE.Scene, quality: GraphicsQuality = 'medium') {
    this.scene = scene;
    this.quality = quality;

    this.tracerGeo = new THREE.CylinderGeometry(0.015, 0.015, 1.4, 6);
    this.playerTracerMat = new THREE.MeshBasicMaterial({
      color: 0xffd166,
      transparent: true,
      opacity: 0.9,
    });
    this.sniperTracerMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.96,
    });
    this.enemyTracerMat = new THREE.MeshBasicMaterial({
      color: 0xff4d4f,
      transparent: true,
      opacity: 0.95,
    });

    this.sparkGeo = new THREE.BoxGeometry(0.055, 0.055, 0.055);
    this.sparkMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
    this.hitSparkMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    this.elimSparkMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });

    this.smokeGeo = new THREE.IcosahedronGeometry(0.14, 1);
    this.casingGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.026, 6);
    this.casingMat = new THREE.MeshStandardMaterial({
      color: 0xd9a441,
      roughness: 0.32,
      metalness: 0.88,
    });

    for (let i = 0; i < TRACER_POOL_SIZE; i++) {
      const mesh = new THREE.Mesh(this.tracerGeo, this.playerTracerMat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.tracerPool.push({
        mesh,
        velocity: new THREE.Vector3(),
        life: 0,
        maxLife: 0,
        active: false,
      });
    }

    for (let i = 0; i < SPARK_POOL_SIZE; i++) {
      const mesh = new THREE.Mesh(this.sparkGeo, this.sparkMat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.sparkPool.push({
        mesh,
        velocity: new THREE.Vector3(),
        life: 0,
        maxLife: 0,
        gravity: 12,
        baseScale: 1,
        active: false,
      });
    }

    for (let i = 0; i < SMOKE_POOL_SIZE; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xcbd5e1,
        transparent: true,
        opacity: 0.3,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.smokeGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.smokePool.push({
        mesh,
        mat,
        velocity: new THREE.Vector3(),
        life: 0,
        maxLife: 0,
        startScale: 0.6,
        endScale: 2.2,
        startOpacity: 0.32,
        active: false,
      });
    }

    for (let i = 0; i < CASING_POOL_SIZE; i++) {
      const mesh = new THREE.Mesh(this.casingGeo, this.casingMat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.casingPool.push({
        mesh,
        velocity: new THREE.Vector3(),
        angVel: new THREE.Vector3(),
        life: 0,
        maxLife: 0,
        active: false,
      });
    }
  }

  public setQuality(quality: GraphicsQuality): void {
    this.quality = quality;
  }

  private acquireTracer(): PooledTracer | null {
    for (let i = 0; i < this.tracerPool.length; i++) {
      if (!this.tracerPool[i].active) return this.tracerPool[i];
    }
    return this.tracerPool[0] ?? null;
  }

  private acquireSpark(): PooledSpark | null {
    for (let i = 0; i < this.sparkPool.length; i++) {
      if (!this.sparkPool[i].active) return this.sparkPool[i];
    }
    return null;
  }

  private acquireSmoke(): PooledSmoke | null {
    for (let i = 0; i < this.smokePool.length; i++) {
      if (!this.smokePool[i].active) return this.smokePool[i];
    }
    return this.smokePool[0] ?? null;
  }

  private acquireCasing(): PooledCasing | null {
    for (let i = 0; i < this.casingPool.length; i++) {
      if (!this.casingPool[i].active) return this.casingPool[i];
    }
    return this.casingPool[0] ?? null;
  }

  public spawnBulletTracer(
    start: THREE.Vector3,
    end: THREE.Vector3,
    kind: 'player' | 'sniper' | 'enemy' = 'player'
  ): void {
    this._dir.subVectors(end, start);
    const dist = this._dir.length();
    if (dist < 0.2) return;
    this._dir.normalize();

    const slot = this.acquireTracer();
    if (!slot) return;

    slot.mesh.material =
      kind === 'enemy'
        ? this.enemyTracerMat
        : kind === 'sniper'
          ? this.sniperTracerMat
          : this.playerTracerMat;
    slot.mesh.scale.set(
      kind === 'sniper' ? 1.5 : 1,
      kind === 'sniper' ? 1.8 : 1,
      kind === 'sniper' ? 1.5 : 1
    );
    slot.mesh.position.copy(start).addScaledVector(this._dir, 0.8);
    slot.mesh.quaternion.setFromUnitVectors(this._up, this._dir);
    slot.mesh.visible = true;

    const speed = kind === 'enemy' ? 48 : kind === 'sniper' ? 210 : 145;
    slot.velocity.copy(this._dir).multiplyScalar(speed);
    slot.life = 0;
    slot.maxLife = Math.min(dist / speed, 0.35);
    slot.active = true;
  }

  public spawnMuzzleSmoke(muzzlePos: THREE.Vector3, shootDir: THREE.Vector3): void {
    if (this.quality === 'low') return;
    const count = this.quality === 'high' ? 2 : 1;
    for (let i = 0; i < count; i++) {
      const slot = this.acquireSmoke();
      if (!slot) break;
      slot.mat.color.setHex(0xd4dae2);
      slot.startOpacity = this.quality === 'high' ? 0.24 : 0.18;
      slot.mat.opacity = slot.startOpacity;
      slot.startScale = 0.45;
      slot.endScale = 1.65 + i * 0.45;
      slot.mesh.position.copy(muzzlePos);
      slot.mesh.scale.setScalar(slot.startScale);
      slot.mesh.visible = true;
      slot.velocity.set(
        shootDir.x * (1.2 + i * 0.6) + (Math.random() - 0.5) * 0.4,
        shootDir.y * 0.8 + 0.65 + Math.random() * 0.4,
        shootDir.z * (1.2 + i * 0.6) + (Math.random() - 0.5) * 0.4
      );
      slot.life = 0;
      slot.maxLife = 0.28 + Math.random() * 0.14;
      slot.active = true;
    }
  }

  public spawnShellCasing(
    origin: THREE.Vector3,
    rightDir: THREE.Vector3,
    forwardDir: THREE.Vector3
  ): void {
    if (this.quality === 'low') return;
    const slot = this.acquireCasing();
    if (!slot) return;
    slot.mesh.position
      .copy(origin)
      .addScaledVector(rightDir, 0.22)
      .addScaledVector(forwardDir, 0.28)
      .add(new THREE.Vector3(0, -0.16, 0));
    slot.mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
    slot.mesh.visible = true;
    slot.velocity
      .copy(rightDir)
      .multiplyScalar(1.8 + Math.random() * 0.9)
      .addScaledVector(forwardDir, -0.35 + Math.random() * 0.5);
    slot.velocity.y = 1.55 + Math.random() * 0.7;
    slot.angVel.set(16 + Math.random() * 14, 12 + Math.random() * 14, 18 + Math.random() * 14);
    slot.life = 0;
    slot.maxLife = 0.85;
    slot.active = true;
  }

  public spawnImpactSparks(point: THREE.Vector3, normal: THREE.Vector3, isTargetHit: boolean): void {
    const count =
      this.quality === 'low' ? (isTargetHit ? 3 : 2) : isTargetHit ? 7 : 5;
    const mat = isTargetHit ? this.hitSparkMat : this.sparkMat;
    for (let i = 0; i < count; i++) {
      const slot = this.acquireSpark();
      if (!slot) break;
      slot.mesh.material = mat;
      slot.mesh.position.copy(point).addScaledVector(normal, 0.04);
      slot.mesh.visible = true;
      slot.baseScale = 0.85;
      slot.mesh.scale.setScalar(slot.baseScale);
      slot.velocity.set(
        normal.x * 2.5 + (Math.random() - 0.5) * 4.5,
        normal.y * 2.5 + Math.random() * 3.5,
        normal.z * 2.5 + (Math.random() - 0.5) * 4.5
      );
      slot.life = 0;
      slot.maxLife = 0.2 + Math.random() * 0.14;
      slot.gravity = 12;
      slot.active = true;
    }

    if (this.quality !== 'low') {
      const dustCount = this.quality === 'high' ? 2 : 1;
      for (let i = 0; i < dustCount; i++) {
        const puff = this.acquireSmoke();
        if (!puff) break;
        puff.mat.color.setHex(isTargetHit ? 0x991b1b : 0xb5a795);
        puff.startOpacity = isTargetHit ? 0.34 : 0.28;
        puff.mat.opacity = puff.startOpacity;
        puff.startScale = 0.5;
        puff.endScale = isTargetHit ? 1.8 : 2.3;
        puff.mesh.position.copy(point).addScaledVector(normal, 0.08);
        puff.mesh.scale.setScalar(puff.startScale);
        puff.mesh.visible = true;
        puff.velocity.set(
          normal.x * 1.1 + (Math.random() - 0.5) * 0.9,
          normal.y * 1.1 + 0.5 + Math.random() * 0.6,
          normal.z * 1.1 + (Math.random() - 0.5) * 0.9
        );
        puff.life = 0;
        puff.maxLife = 0.34 + Math.random() * 0.15;
        puff.active = true;
      }
    }
  }

  public spawnEliminationBurst(worldCenter: THREE.Vector3): void {
    const count = this.quality === 'low' ? 8 : 14;
    for (let i = 0; i < count; i++) {
      const slot = this.acquireSpark();
      if (!slot) break;
      slot.mesh.material = i % 2 === 0 ? this.elimSparkMat : this.hitSparkMat;
      slot.mesh.position.set(
        worldCenter.x + (Math.random() - 0.5) * 0.4,
        worldCenter.y + 1.1 + (Math.random() - 0.5) * 0.6,
        worldCenter.z + (Math.random() - 0.5) * 0.4
      );
      slot.mesh.visible = true;
      slot.baseScale = 1.45;
      slot.mesh.scale.setScalar(slot.baseScale);
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.3;
      const spd = 2.6 + Math.random() * 3.4;
      slot.velocity.set(Math.cos(angle) * spd, 2.4 + Math.random() * 3.6, Math.sin(angle) * spd);
      slot.life = 0;
      slot.maxLife = 0.38 + Math.random() * 0.2;
      slot.gravity = 10;
      slot.active = true;
    }

    if (this.quality !== 'low') {
      const smokeCount = this.quality === 'high' ? 4 : 2;
      for (let i = 0; i < smokeCount; i++) {
        const puff = this.acquireSmoke();
        if (!puff) break;
        puff.mat.color.setHex(0x64748b);
        puff.startOpacity = 0.38;
        puff.mat.opacity = puff.startOpacity;
        puff.startScale = 1.1;
        puff.endScale = 4.2;
        puff.mesh.position.set(
          worldCenter.x + (Math.random() - 0.5) * 0.5,
          worldCenter.y + 0.9 + Math.random() * 0.5,
          worldCenter.z + (Math.random() - 0.5) * 0.5
        );
        puff.mesh.scale.setScalar(puff.startScale);
        puff.mesh.visible = true;
        puff.velocity.set(
          (Math.random() - 0.5) * 1.4,
          1.1 + Math.random() * 1.0,
          (Math.random() - 0.5) * 1.4
        );
        puff.life = 0;
        puff.maxLife = 0.55 + Math.random() * 0.2;
        puff.active = true;
      }
    }
  }

  public reset(): void {
    for (let i = 0; i < this.tracerPool.length; i++) {
      this.tracerPool[i].active = false;
      this.tracerPool[i].mesh.visible = false;
    }
    for (let i = 0; i < this.sparkPool.length; i++) {
      this.sparkPool[i].active = false;
      this.sparkPool[i].mesh.visible = false;
    }
    for (let i = 0; i < this.smokePool.length; i++) {
      this.smokePool[i].active = false;
      this.smokePool[i].mesh.visible = false;
    }
    for (let i = 0; i < this.casingPool.length; i++) {
      this.casingPool[i].active = false;
      this.casingPool[i].mesh.visible = false;
    }
  }

  public update(delta: number): void {
    for (let i = 0; i < this.tracerPool.length; i++) {
      const t = this.tracerPool[i];
      if (!t.active) continue;
      t.life += delta;
      t.mesh.position.addScaledVector(t.velocity, delta);
      if (t.life >= t.maxLife) {
        t.active = false;
        t.mesh.visible = false;
      }
    }

    for (let i = 0; i < this.sparkPool.length; i++) {
      const s = this.sparkPool[i];
      if (!s.active) continue;
      s.life += delta;
      s.velocity.y -= s.gravity * delta;
      s.mesh.position.addScaledVector(s.velocity, delta);
      const scale = Math.max(0.05, s.baseScale * (1 - s.life / s.maxLife));
      s.mesh.scale.setScalar(scale);
      if (s.life >= s.maxLife) {
        s.active = false;
        s.mesh.visible = false;
      }
    }

    for (let i = 0; i < this.smokePool.length; i++) {
      const p = this.smokePool[i];
      if (!p.active) continue;
      p.life += delta;
      const t = Math.min(1, p.life / p.maxLife);
      p.velocity.multiplyScalar(Math.max(0, 1 - delta * 2.2));
      p.mesh.position.addScaledVector(p.velocity, delta);
      p.mesh.scale.setScalar(THREE.MathUtils.lerp(p.startScale, p.endScale, t));
      p.mat.opacity = p.startOpacity * (1 - t);
      if (p.life >= p.maxLife) {
        p.active = false;
        p.mesh.visible = false;
      }
    }

    for (let i = 0; i < this.casingPool.length; i++) {
      const c = this.casingPool[i];
      if (!c.active) continue;
      c.life += delta;
      c.velocity.y -= 14.5 * delta;
      c.mesh.position.addScaledVector(c.velocity, delta);
      if (c.mesh.position.y < 0.03) {
        c.mesh.position.y = 0.03;
        c.velocity.y = Math.abs(c.velocity.y) * 0.35;
        c.velocity.x *= 0.65;
        c.velocity.z *= 0.65;
        c.angVel.multiplyScalar(0.5);
      }
      c.mesh.rotation.x += c.angVel.x * delta;
      c.mesh.rotation.y += c.angVel.y * delta;
      c.mesh.rotation.z += c.angVel.z * delta;
      if (c.life >= c.maxLife) {
        c.active = false;
        c.mesh.visible = false;
      }
    }
  }

  public dispose(): void {
    for (const t of this.tracerPool) this.scene.remove(t.mesh);
    for (const s of this.sparkPool) this.scene.remove(s.mesh);
    for (const p of this.smokePool) {
      this.scene.remove(p.mesh);
      p.mat.dispose();
    }
    for (const c of this.casingPool) this.scene.remove(c.mesh);
    this.tracerPool = [];
    this.sparkPool = [];
    this.smokePool = [];
    this.casingPool = [];

    this.tracerGeo.dispose();
    this.playerTracerMat.dispose();
    this.sniperTracerMat.dispose();
    this.enemyTracerMat.dispose();
    this.sparkGeo.dispose();
    this.sparkMat.dispose();
    this.hitSparkMat.dispose();
    this.elimSparkMat.dispose();
    this.smokeGeo.dispose();
    this.casingGeo.dispose();
    this.casingMat.dispose();
  }
}
