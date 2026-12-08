import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { OperatorId } from '../../types/game';
import { getOperatorMetadata } from './operatorCatalog';
import type { HumanAnimState } from './humanSkeleton';
import {
  animateOperatorModel,
  buildOperatorModel,
  type OperatorModelRig,
} from './operatorModels';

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

export class OperatorShowcaseRenderer {
  private container: HTMLElement;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private envRT: THREE.WebGLRenderTarget;

  private pedestalGroup: THREE.Group;
  private ringMat: THREE.MeshStandardMaterial;
  private rimLight: THREE.SpotLight;
  private currentRig: OperatorModelRig | null = null;
  private disposables: Array<{ dispose: () => void }> = [];

  private targetYaw = 0.35;
  private currentYaw = 0.35;
  private previewState: HumanAnimState = 'idle';
  private isDragging = false;
  private autoRotate = true;
  private clock = new THREE.Clock();
  private frameId = 0;
  private isDisposed = false;

  constructor(container: HTMLElement, initialOperator: OperatorId) {
    this.container = container;
    this.isSoftwareGl = detectSoftwareWebGL();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(
      container.clientWidth || 500,
      Math.max(1, container.clientHeight || 400)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0a0f18');
    this.scene.fog = new THREE.FogExp2('#0a0f18', 0.085);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    pmrem.dispose();

    const w = container.clientWidth || 500;
    const h = Math.max(1, container.clientHeight || 400);
    this.camera = new THREE.PerspectiveCamera(38, w / h, 0.1, 40);
    this.camera.position.set(0, 1.24, 3.05);
    this.camera.lookAt(0, 0.96, 0);

    // 3-Point Studio Lighting Rig
    const hemi = new THREE.HemisphereLight('#b6d0f2', '#1b222c', 0.85);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#fff2df', 2.4);
    keyLight.position.set(2.8, 4.4, 3.2);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 14;
    keyLight.shadow.camera.left = -2;
    keyLight.shadow.camera.right = 2;
    keyLight.shadow.camera.top = 2.5;
    keyLight.shadow.camera.bottom = -1.5;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    this.scene.add(keyLight);

    this.rimLight = new THREE.SpotLight('#f59e0b', 4.5, 12, Math.PI / 4, 0.5, 1.2);
    this.rimLight.position.set(-2.2, 2.8, -2.4);
    this.rimLight.target.position.set(0, 1.0, 0);
    this.scene.add(this.rimLight, this.rimLight.target);

    // Tactical Turntable Pedestal + Contact Grounding
    this.pedestalGroup = new THREE.Group();
    const baseGeo = new THREE.CylinderGeometry(0.76, 0.88, 0.12, 32);
    const baseMat = new THREE.MeshStandardMaterial({
      color: '#171d28',
      roughness: 0.42,
      metalness: 0.72,
    });
    const baseMesh = new THREE.Mesh(baseGeo, baseMat);
    baseMesh.position.y = -0.06;
    baseMesh.receiveShadow = !this.isSoftwareGl;

    const ringGeo = new THREE.RingGeometry(0.72, 0.77, 48);
    this.ringMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      emissive: '#f59e0b',
      emissiveIntensity: 0.6,
      roughness: 0.3,
      metalness: 0.5,
      side: THREE.DoubleSide,
    });
    const ringMesh = new THREE.Mesh(ringGeo, this.ringMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = 0.002;

    const floorGeo = new THREE.PlaneGeometry(24, 24);
    const floorMat = new THREE.MeshStandardMaterial({
      color: '#0b1019',
      roughness: 0.88,
      metalness: 0.12,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = -0.12;
    floorMesh.receiveShadow = !this.isSoftwareGl;

    this.disposables.push(baseGeo, baseMat, ringGeo, this.ringMat, floorGeo, floorMat);
    this.pedestalGroup.add(baseMesh, ringMesh);
    this.scene.add(floorMesh, this.pedestalGroup);

    this.setOperator(initialOperator);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    window.addEventListener('resize', this.onResize);
    this.clock.start();
    this.tick();
  }

  public setOperator(operatorId: OperatorId): void {
    if (this.currentRig?.operatorId === operatorId) return;
    if (this.currentRig) {
      this.pedestalGroup.remove(this.currentRig.root);
      this.currentRig.dispose();
    }

    const meta = getOperatorMetadata(operatorId);
    this.ringMat.color.set(meta.accentColor);
    this.ringMat.emissive.set(meta.accentColor);
    this.rimLight.color.set(meta.accentColor);

    this.currentRig = buildOperatorModel(operatorId, !this.isSoftwareGl);
    this.currentRig.anim.setState(this.previewState, 0.01);
    this.pedestalGroup.add(this.currentRig.root);
  }

  public setPreviewState(state: HumanAnimState): void {
    if (state === 'fire') {
      this.currentRig?.anim.setState('fire');
      return;
    }
    this.previewState = state;
    this.currentRig?.anim.setState(state, 0.16);
  }

  public setDragging(dragging: boolean): void {
    this.isDragging = dragging;
    if (dragging) this.autoRotate = false;
  }

  public rotateByDelta(dx: number): void {
    this.targetYaw += dx * 0.012;
  }

  public resumeAutoRotate(): void {
    this.autoRotate = true;
  }

  private onResize = (): void => {
    const w = this.container.clientWidth || 500;
    const h = Math.max(1, this.container.clientHeight || 400);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private tick = (): void => {
    if (this.isDisposed) return;

    const delta = Math.min(this.clock.getDelta(), 0.05);

    if (this.autoRotate && !this.isDragging) {
      this.targetYaw += delta * 0.34;
    }
    this.currentYaw = THREE.MathUtils.damp(this.currentYaw, this.targetYaw, 10, delta);
    this.pedestalGroup.rotation.y = this.currentYaw;

    if (this.currentRig) {
      animateOperatorModel(this.currentRig, delta, this.previewState);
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
    if (this.currentRig) {
      this.pedestalGroup.remove(this.currentRig.root);
      this.currentRig.dispose();
      this.currentRig = null;
    }
    for (const d of this.disposables) d.dispose();
    this.disposables = [];
    this.envRT.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
