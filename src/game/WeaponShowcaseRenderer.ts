import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { WeaponId } from '../types/game';
import { roundtripAsGLB } from './gltfPipeline';
import { createWeaponMicroTextures } from './textures';
import {
  buildDetailedWeaponAssembly,
  type BuiltWeaponAssembly,
  type WeaponMaterials,
} from './weaponModel';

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

const WEAPON_DISPLAY_META: Record<
  WeaponId,
  { scale: number; centerOffsetZ: number; camDistance: number; accent: string }
> = {
  rifle: { scale: 1.55, centerOffsetZ: 0.14, camDistance: 1.55, accent: '#f59e0b' },
  pistol: { scale: 2.35, centerOffsetZ: 0.04, camDistance: 1.25, accent: '#38bdf8' },
  sniper: { scale: 1.25, centerOffsetZ: 0.18, camDistance: 1.72, accent: '#10b981' },
};

export class WeaponShowcaseRenderer {
  private container: HTMLElement;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private envRT: THREE.WebGLRenderTarget;

  private pedestalGroup = new THREE.Group();
  private weaponPivot = new THREE.Group();
  private ringMat: THREE.MeshStandardMaterial;
  private rimLight: THREE.SpotLight;
  private muzzleLight: THREE.PointLight;
  private sharedMats: WeaponMaterials;

  private activeWeapon: WeaponId = 'rifle';
  private activeAssembly: BuiltWeaponAssembly | null = null;
  private weaponDisposables: Array<{ dispose: () => void }> = [];
  private sharedDisposables: Array<{ dispose: () => void }> = [];

  private targetYaw = 0.68;
  private currentYaw = 0.68;
  private targetPitch = 0.08;
  private currentPitch = 0.08;
  private targetDist = 1.55;
  private currentDist = 1.55;
  private isDragging = false;
  private autoRotate = true;

  private recoilZ = 0;
  private recoilRotX = 0;
  private slideBlowback = 0;
  private muzzleTimer = 0;
  private reloadTimer = 0;
  private isReloading = false;
  private floatTime = 0;

  private clock = new THREE.Clock();
  private frameId = 0;
  private isDisposed = false;
  private glbStatsCallback?: (info: { weaponId: WeaponId; byteLength: number; usedGLB: boolean }) => void;

  constructor(
    container: HTMLElement,
    initialWeapon: WeaponId,
    onGlbVerified?: (info: { weaponId: WeaponId; byteLength: number; usedGLB: boolean }) => void
  ) {
    this.container = container;
    this.glbStatsCallback = onGlbVerified;
    this.isSoftwareGl = detectSoftwareWebGL();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.16;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(
      container.clientWidth || 560,
      Math.max(1, container.clientHeight || 380)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#090d15');
    this.scene.fog = new THREE.FogExp2('#090d15', 0.07);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 1.1;
    pmrem.dispose();

    const w = container.clientWidth || 560;
    const h = Math.max(1, container.clientHeight || 380);
    this.camera = new THREE.PerspectiveCamera(36, w / h, 0.05, 30);
    this.camera.position.set(0, 0.42, 1.55);
    this.camera.lookAt(0, 0.2, 0);

    // 3-point studio lighting
    const hemi = new THREE.HemisphereLight('#c5dbf7', '#1a202b', 0.85);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#fff2dc', 2.45);
    keyLight.position.set(2.4, 3.8, 2.8);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.4;
    keyLight.shadow.camera.far = 12;
    keyLight.shadow.camera.left = -1.6;
    keyLight.shadow.camera.right = 1.6;
    keyLight.shadow.camera.top = 1.6;
    keyLight.shadow.camera.bottom = -1.6;
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.normalBias = 0.02;
    this.scene.add(keyLight);

    this.rimLight = new THREE.SpotLight('#f59e0b', 5.0, 10, Math.PI / 4, 0.5, 1.2);
    this.rimLight.position.set(-2.0, 2.2, -2.0);
    this.rimLight.target.position.set(0, 0.25, 0);
    this.scene.add(this.rimLight, this.rimLight.target);

    this.muzzleLight = new THREE.PointLight('#ffaa33', 0, 8, 2);
    this.muzzleLight.position.set(0, 0.35, -0.8);
    this.weaponPivot.add(this.muzzleLight);

    // Turntable pedestal
    const baseGeo = new THREE.CylinderGeometry(0.68, 0.78, 0.1, 36);
    const baseMat = new THREE.MeshStandardMaterial({
      color: '#151b26',
      roughness: 0.38,
      metalness: 0.76,
    });
    const baseMesh = new THREE.Mesh(baseGeo, baseMat);
    baseMesh.position.y = -0.05;
    baseMesh.receiveShadow = !this.isSoftwareGl;

    const ringGeo = new THREE.RingGeometry(0.64, 0.69, 48);
    this.ringMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      emissive: '#f59e0b',
      emissiveIntensity: 0.65,
      roughness: 0.3,
      metalness: 0.5,
      side: THREE.DoubleSide,
    });
    const ringMesh = new THREE.Mesh(ringGeo, this.ringMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = 0.002;

    const floorGeo = new THREE.PlaneGeometry(18, 18);
    const floorMat = new THREE.MeshStandardMaterial({
      color: '#0a0f18',
      roughness: 0.86,
      metalness: 0.12,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = -0.1;
    floorMesh.receiveShadow = !this.isSoftwareGl;

    this.sharedDisposables.push(baseGeo, baseMat, ringGeo, this.ringMat, floorGeo, floorMat);
    this.pedestalGroup.add(baseMesh, ringMesh, this.weaponPivot);
    this.scene.add(floorMesh, this.pedestalGroup);

    const micro = createWeaponMicroTextures();
    this.sharedDisposables.push(micro);

    const trackSharedMat = <T extends THREE.Material>(m: T): T => {
      this.sharedDisposables.push(m);
      return m;
    };

    this.sharedMats = {
      receiverMat: trackSharedMat(
        new THREE.MeshStandardMaterial({
          color: '#20262e',
          normalMap: micro.metalNormal,
          normalScale: new THREE.Vector2(0.38, 0.38),
          roughnessMap: micro.metalRoughness,
          roughness: 0.4,
          metalness: 0.86,
        })
      ),
      polymerMat: trackSharedMat(
        new THREE.MeshStandardMaterial({
          color: '#2b3036',
          normalMap: micro.polymerNormal,
          normalScale: new THREE.Vector2(0.55, 0.55),
          roughnessMap: micro.polymerRoughness,
          roughness: 0.78,
          metalness: 0.12,
        })
      ),
      tanMat: trackSharedMat(
        new THREE.MeshStandardMaterial({
          color: '#73644c',
          normalMap: micro.polymerNormal,
          normalScale: new THREE.Vector2(0.4, 0.4),
          roughness: 0.62,
          metalness: 0.16,
        })
      ),
      oliveMat: trackSharedMat(
        new THREE.MeshStandardMaterial({
          color: '#3f4b3b',
          normalMap: micro.polymerNormal,
          normalScale: new THREE.Vector2(0.4, 0.4),
          roughness: 0.64,
          metalness: 0.18,
        })
      ),
      steelMat: trackSharedMat(
        new THREE.MeshStandardMaterial({
          color: '#15181c',
          normalMap: micro.metalNormal,
          normalScale: new THREE.Vector2(0.32, 0.32),
          roughnessMap: micro.metalRoughness,
          roughness: 0.28,
          metalness: 0.94,
        })
      ),
      chromeMat: trackSharedMat(
        new THREE.MeshStandardMaterial({ color: '#78828f', roughness: 0.2, metalness: 0.96 })
      ),
      glassMat: trackSharedMat(
        new THREE.MeshStandardMaterial({
          color: '#38bdf8',
          transparent: true,
          opacity: 0.32,
          roughness: 0.08,
          metalness: 0.92,
        })
      ),
      redReticleMat: trackSharedMat(new THREE.MeshBasicMaterial({ color: '#ff4d2e' })),
      tritiumMat: trackSharedMat(new THREE.MeshBasicMaterial({ color: '#4ade80' })),
      flashMat: trackSharedMat(
        new THREE.MeshBasicMaterial({
          color: '#ffcf6b',
          transparent: true,
          opacity: 0.94,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      ),
    };

    this.setWeapon(initialWeapon);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    window.addEventListener('resize', this.onResize);
    this.clock.start();
    this.tick();
  }

  public setWeapon(weaponId: WeaponId): void {
    if (this.activeAssembly && this.activeWeapon === weaponId) return;

    if (this.activeAssembly) {
      this.weaponPivot.remove(this.activeAssembly.group);
      for (const d of this.weaponDisposables) d.dispose();
      this.weaponDisposables = [];
      this.activeAssembly = null;
    }

    this.activeWeapon = weaponId;
    this.isReloading = false;
    this.reloadTimer = 0;
    this.recoilZ = 0;
    this.recoilRotX = 0;
    this.slideBlowback = 0;
    this.muzzleTimer = 0;
    this.muzzleLight.intensity = 0;

    const meta = WEAPON_DISPLAY_META[weaponId];
    this.ringMat.color.set(meta.accent);
    this.ringMat.emissive.set(meta.accent);
    this.rimLight.color.set(meta.accent);
    this.targetDist = meta.camDistance;

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      this.weaponDisposables.push(g);
      return g;
    };

    const built = buildDetailedWeaponAssembly(
      weaponId,
      this.sharedMats,
      trackGeo,
      !this.isSoftwareGl
    );
    built.group.scale.setScalar(meta.scale);
    built.group.position.set(0, 0.25, meta.centerOffsetZ);
    built.group.rotation.y = Math.PI / 2; // Sideways profile facing viewer nicely
    this.weaponPivot.add(built.group);
    this.activeAssembly = built;

    // Validate binary GLB pipeline asynchronously for inspection telemetry
    const snapshotId = weaponId;
    void roundtripAsGLB(built.group, !this.isSoftwareGl).then((res) => {
      if (this.isDisposed || this.activeWeapon !== snapshotId) return;
      this.glbStatsCallback?.({
        weaponId: snapshotId,
        byteLength: res.byteLength,
        usedGLB: res.usedGLB,
      });
    });
  }

  public triggerShot(): void {
    if (!this.activeAssembly) return;
    const isSniper = this.activeWeapon === 'sniper';
    const isPistol = this.activeWeapon === 'pistol';
    this.recoilZ = isSniper ? 0.085 : isPistol ? 0.045 : 0.055;
    this.recoilRotX = isSniper ? 0.14 : isPistol ? 0.09 : 0.07;
    this.slideBlowback = isPistol ? 0.055 : isSniper ? 0.068 : 0;
    this.muzzleTimer = isSniper ? 0.085 : 0.055;

    const flash = this.activeAssembly.muzzleFlash;
    flash.visible = true;
    flash.rotation.z = Math.random() * Math.PI * 2;
    const s = 0.9 + Math.random() * 0.35;
    flash.scale.set(s, s, s);
    this.muzzleLight.intensity = isSniper ? 7.0 : 4.5;
  }

  public triggerReload(): void {
    if (!this.activeAssembly || this.isReloading) return;
    this.isReloading = true;
    this.reloadTimer = 0;
  }

  public setDragging(dragging: boolean): void {
    this.isDragging = dragging;
    if (dragging) this.autoRotate = false;
  }

  public rotateByDelta(dx: number, dy = 0): void {
    this.targetYaw += dx * 0.012;
    this.targetPitch = THREE.MathUtils.clamp(this.targetPitch + dy * 0.006, -0.35, 0.45);
  }

  public adjustZoom(delta: number): void {
    this.targetDist = THREE.MathUtils.clamp(this.targetDist + delta * 0.0014, 0.95, 2.35);
  }

  public resumeAutoRotate(): void {
    this.autoRotate = true;
    this.targetPitch = 0.08;
  }

  private onResize = (): void => {
    const w = this.container.clientWidth || 560;
    const h = Math.max(1, this.container.clientHeight || 380);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private tick = (): void => {
    if (this.isDisposed) return;

    const delta = Math.min(this.clock.getDelta(), 0.05);
    this.floatTime += delta;

    if (this.autoRotate && !this.isDragging) {
      this.targetYaw += delta * 0.42;
    }

    this.currentYaw = THREE.MathUtils.damp(this.currentYaw, this.targetYaw, 10, delta);
    this.currentPitch = THREE.MathUtils.damp(this.currentPitch, this.targetPitch, 10, delta);
    this.currentDist = THREE.MathUtils.damp(this.currentDist, this.targetDist, 10, delta);

    this.pedestalGroup.rotation.y = this.currentYaw;
    this.weaponPivot.rotation.x = this.currentPitch;

    this.camera.position.set(0, 0.36 + this.currentPitch * 0.45, this.currentDist);
    this.camera.lookAt(0, 0.24, 0);

    if (this.activeAssembly) {
      const meta = WEAPON_DISPLAY_META[this.activeWeapon];
      this.recoilZ = THREE.MathUtils.damp(this.recoilZ, 0, 15, delta);
      this.recoilRotX = THREE.MathUtils.damp(this.recoilRotX, 0, 14, delta);
      this.slideBlowback = THREE.MathUtils.damp(this.slideBlowback, 0, 20, delta);

      let reloadTiltZ = 0;
      let reloadMagY = 0;
      if (this.isReloading) {
        const dur = this.activeWeapon === 'pistol' ? 1.15 : this.activeWeapon === 'sniper' ? 1.9 : 1.5;
        this.reloadTimer += delta;
        const p = Math.min(1, this.reloadTimer / dur);
        reloadTiltZ = Math.sin(p * Math.PI) * 0.35;
        if (p > 0.15 && p < 0.78) {
          reloadMagY = -Math.sin(((p - 0.15) / 0.63) * Math.PI) * 0.17;
        }
        if (this.reloadTimer >= dur) {
          this.isReloading = false;
          this.reloadTimer = 0;
        }
      }

      const hoverY = Math.sin(this.floatTime * 1.9) * 0.012;
      this.activeAssembly.group.position.set(
        this.recoilZ,
        0.25 + hoverY,
        meta.centerOffsetZ
      );
      this.activeAssembly.group.rotation.z = this.recoilRotX + reloadTiltZ * 0.5;
      this.activeAssembly.group.rotation.x = reloadTiltZ;
      this.activeAssembly.magazine.position.y = reloadMagY;
      if (this.activeAssembly.slideOrBolt) {
        this.activeAssembly.slideOrBolt.position.z = this.slideBlowback;
      }

      if (this.muzzleTimer > 0) {
        this.muzzleTimer -= delta;
        if (this.muzzleTimer <= 0) {
          this.activeAssembly.muzzleFlash.visible = false;
          this.muzzleLight.intensity = 0;
        }
      }
    }

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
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

  public dispose(): void {
    this.isDisposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.onResize);

    if (this.activeAssembly) {
      this.weaponPivot.remove(this.activeAssembly.group);
      this.activeAssembly = null;
    }
    for (const d of this.weaponDisposables) d.dispose();
    for (const d of this.sharedDisposables) d.dispose();
    this.weaponDisposables = [];
    this.sharedDisposables = [];

    this.envRT.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
