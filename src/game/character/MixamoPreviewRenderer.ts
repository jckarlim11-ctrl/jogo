import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { AnimationController } from './AnimationController';
import {
  MixamoFBXLoader,
  checkMixamoFilesAvailable,
  disposeFBXObject,
  type CharacterModelFormat,
} from './fbxLoader';
import { MIXAMO_DEFAULT_FOLDER_LAYOUT } from './mixamoRegistry';
import {
  CHARACTER_ANIM_STATES,
  type CharacterAnimState,
  type LoadedFBXResult,
  type SkeletonCompatibilityReport,
} from './types';

function isSoftwareWebGLContext(gl: WebGLRenderingContext | WebGL2RenderingContext | null): boolean {
  if (!gl) return true;
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export type LocomotionPreviewState = 'IDLE' | 'WALK' | 'RUN';

export const LOCOMOTION_PREVIEW_STATES: readonly LocomotionPreviewState[] = [
  'IDLE',
  'WALK',
  'RUN',
] as const;

export interface LocomotionSlotDiagnostic {
  state: LocomotionPreviewState;
  status: 'missing' | 'loaded' | 'incompatible' | 'error';
  fileName: string | null;
  clipName: string | null;
  durationSec: number;
  matchedBones: number;
  targetBones: number;
  matchedTracks: number;
  totalTracks: number;
  remappedTracks: number;
  message: string;
}

export interface IdlePreviewValidationReport {
  status: 'idle' | 'checking' | 'missing' | 'loaded' | 'error';
  sourceLabel: string;
  sourceFormat: CharacterModelFormat | null;
  fileFound: boolean;
  hasMesh: boolean;
  meshCount: number;
  skinnedMeshCount: number;
  hasSkeleton: boolean;
  boneCount: number;
  isHumanoidRig: boolean;
  rootBoneName: string | null;
  hasAnimation: boolean;
  rawClipCount: number;
  idleClipName: string | null;
  idleDurationSec: number;
  idleTrackCount: number;
  animationCompatible: boolean;
  validForMainCharacter: boolean;
  importedStates: CharacterAnimState[];
  activePreviewState: CharacterAnimState;
  fadeDurationSec: number;
  compatibilityReports: Partial<Record<CharacterAnimState, SkeletonCompatibilityReport>>;
  locomotionSlots: Record<LocomotionPreviewState, LocomotionSlotDiagnostic>;
  warnings: string[];
  message: string;
}

function createMissingLocomotionSlot(
  state: LocomotionPreviewState
): LocomotionSlotDiagnostic {
  const expectedPath =
    state === 'IDLE'
      ? MIXAMO_DEFAULT_FOLDER_LAYOUT.mainModelWithSkin.projectPath
      : MIXAMO_DEFAULT_FOLDER_LAYOUT.animationsWithoutSkin[state].projectPath;

  return {
    state,
    status: 'missing',
    fileName: null,
    clipName: null,
    durationSec: 0,
    matchedBones: 0,
    targetBones: 0,
    matchedTracks: 0,
    totalTracks: 0,
    remappedTracks: 0,
    message:
      state === 'IDLE'
        ? `Aguardando modelo principal ${expectedPath} (.fbx / .glb / .gltf).`
        : `Arquivo ${state}.fbx/.glb ausente. Importe localmente ou coloque em ${expectedPath}.`,
  };
}

export function createInitialLocomotionSlots(): Record<
  LocomotionPreviewState,
  LocomotionSlotDiagnostic
> {
  return {
    IDLE: createMissingLocomotionSlot('IDLE'),
    WALK: createMissingLocomotionSlot('WALK'),
    RUN: createMissingLocomotionSlot('RUN'),
  };
}

export function createInitialIdlePreviewReport(): IdlePreviewValidationReport {
  return {
    status: 'checking',
    sourceLabel: MIXAMO_DEFAULT_FOLDER_LAYOUT.mainModelWithSkin.projectPath,
    sourceFormat: null,
    fileFound: false,
    hasMesh: false,
    meshCount: 0,
    skinnedMeshCount: 0,
    hasSkeleton: false,
    boneCount: 0,
    isHumanoidRig: false,
    rootBoneName: null,
    hasAnimation: false,
    rawClipCount: 0,
    idleClipName: null,
    idleDurationSec: 0,
    idleTrackCount: 0,
    animationCompatible: false,
    validForMainCharacter: false,
    importedStates: [],
    activePreviewState: 'IDLE',
    fadeDurationSec: 0.22,
    compatibilityReports: {},
    locomotionSlots: createInitialLocomotionSlots(),
    warnings: [],
    message: 'Verificando arquivo public/assets/characters/mixamo/IDLE.fbx...',
  };
}

export class MixamoPreviewRenderer {
  private container: HTMLElement;
  private isSoftwareGl = false;
  private isContextLost = false;
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private envRT: THREE.WebGLRenderTarget | null = null;

  private pedestalGroup = new THREE.Group();
  private characterPivot = new THREE.Group();
  private sharedDisposables: Array<{ dispose: () => void }> = [];

  private fbxLoader = new MixamoFBXLoader();
  private loadedResult: LoadedFBXResult | null = null;
  private animController: AnimationController | null = null;
  private skeletonHelper: THREE.SkeletonHelper | null = null;
  private showSkeletonHelper = false;
  private animationPaused = false;

  private targetYaw = 0.28;
  private currentYaw = 0.28;
  private targetPitch = 0.08;
  private currentPitch = 0.08;
  private targetDist = 3.1;
  private currentDist = 3.1;
  private isDragging = false;
  private autoRotate = true;

  private clock = new THREE.Clock();
  private frameId = 0;
  private isDisposed = false;
  private loadGeneration = 0;
  private fadeDurationSec = 0.22;
  private currentReport: IdlePreviewValidationReport = createInitialIdlePreviewReport();
  private externalSlotFileNames: Partial<Record<CharacterAnimState, string>> = {};
  private onReport: (report: IdlePreviewValidationReport) => void;

  private readonly _box = new THREE.Box3();
  private readonly _size = new THREE.Vector3();
  private readonly _center = new THREE.Vector3();

  constructor(
    container: HTMLElement,
    onReport: (report: IdlePreviewValidationReport) => void
  ) {
    this.container = container;
    this.onReport = onReport;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#090e17');
    this.scene.fog = new THREE.FogExp2('#090e17', 0.055);

    const initW = container.clientWidth || 560;
    const initH = Math.max(1, container.clientHeight || 380);
    this.camera = new THREE.PerspectiveCamera(38, initW / initH, 0.05, 40);
    this.camera.position.set(0, 1.35, 3.1);
    this.camera.lookAt(0, 0.95, 0);

    const isCoarseOrHighDpr =
      typeof window !== 'undefined' &&
      ((window.devicePixelRatio || 1) > 1.75 ||
        Boolean(window.matchMedia?.('(pointer: coarse)').matches));

    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: !isCoarseOrHighDpr,
        powerPreference: 'default',
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Não foi possível inicializar o renderizador WebGL para o teste 3D.';
      this.isDisposed = true;
      this.emitReport({
        ...createInitialIdlePreviewReport(),
        status: 'error',
        message: `Falha ao abrir pré-visualização WebGL: ${msg}`,
      });
      return;
    }

    this.isSoftwareGl = isSoftwareWebGLContext(this.renderer.getContext());

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5)
    );
    this.renderer.setSize(initW, initH);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestored);

    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const roomEnv = new RoomEnvironment();
      this.envRT = pmrem.fromScene(roomEnv, 0.04);
      this.scene.environment = this.envRT.texture;
      this.scene.environmentIntensity = 1.05;
      roomEnv.dispose();
      pmrem.dispose();
    } catch {
      this.envRT = null;
    }

    const hemi = new THREE.HemisphereLight('#d6e8ff', '#1a212e', 1.05);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#fff2df', 2.4);
    keyLight.position.set(2.8, 4.6, 3.2);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 14;
    keyLight.shadow.camera.left = -2;
    keyLight.shadow.camera.right = 2;
    keyLight.shadow.camera.top = 2.8;
    keyLight.shadow.camera.bottom = -0.5;
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.normalBias = 0.02;
    this.scene.add(keyLight);

    // Front-left fill light prevents dark metallic PBR GLB/FBX characters from turning black
    const fillLight = new THREE.DirectionalLight('#dbeafe', 0.95);
    fillLight.position.set(-2.4, 2.2, 2.8);
    this.scene.add(fillLight);

    const rimLight = new THREE.SpotLight('#38bdf8', 4.8, 12, Math.PI / 4, 0.5, 1.2);
    rimLight.position.set(-2.6, 3.0, -2.5);
    rimLight.target.position.set(0, 0.95, 0);
    this.scene.add(rimLight, rimLight.target);

    const baseGeo = new THREE.CylinderGeometry(0.85, 0.96, 0.1, 40);
    const baseMat = new THREE.MeshStandardMaterial({
      color: '#161c28',
      roughness: 0.4,
      metalness: 0.72,
    });
    const baseMesh = new THREE.Mesh(baseGeo, baseMat);
    baseMesh.position.y = -0.05;
    baseMesh.receiveShadow = !this.isSoftwareGl;

    const ringGeo = new THREE.RingGeometry(0.8, 0.85, 48);
    const ringMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      emissive: '#f59e0b',
      emissiveIntensity: 0.55,
      roughness: 0.32,
      metalness: 0.5,
      side: THREE.DoubleSide,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = 0.002;

    const floorGeo = new THREE.PlaneGeometry(20, 20);
    const floorMat = new THREE.MeshStandardMaterial({
      color: '#0a0f18',
      roughness: 0.88,
      metalness: 0.1,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = -0.1;
    floorMesh.receiveShadow = !this.isSoftwareGl;

    const grid = new THREE.GridHelper(10, 20, '#334155', '#1e293b');
    grid.position.y = -0.095;

    this.sharedDisposables.push(baseGeo, baseMat, ringGeo, ringMat, floorGeo, floorMat);
    this.pedestalGroup.add(baseMesh, ringMesh, this.characterPivot);
    this.scene.add(floorMesh, grid, this.pedestalGroup);

    window.addEventListener('resize', this.onResize);
    this.clock.start();
    this.tick();

    void this.loadFromConfiguredIdlePath();
  }

  private onContextLost = (e: Event): void => {
    e.preventDefault();
    this.isContextLost = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.clearLoadedModel();
    this.emitReport({
      ...this.currentReport,
      status: 'error',
      validForMainCharacter: false,
      message:
        'Contexto WebGL perdido (GPU sobrecarregada ou recurso/shader incompatível no dispositivo). Feche o painel ou tente um modelo .FBX/.GLB mais leve.',
    });
  };

  private onContextRestored = (): void => {
    if (this.isDisposed) return;
    this.isContextLost = false;
    this.clock.start();
    this.tick();
  };

  private emitReport(nextReport: IdlePreviewValidationReport): IdlePreviewValidationReport {
    this.currentReport = nextReport;
    this.onReport(nextReport);
    return nextReport;
  }

  private buildLocomotionSlotDiagnostic(
    state: LocomotionPreviewState,
    loaded: LoadedFBXResult | null,
    explicitFileName: string | null,
    explicitError?: string
  ): LocomotionSlotDiagnostic {
    if (!loaded) {
      return createMissingLocomotionSlot(state);
    }

    const clip = loaded.clips[state] ?? null;
    const compat = loaded.compatibilityReports[state];
    const targetBones = loaded.skeletonProfile.boneCount;

    if (explicitError) {
      return {
        state,
        status: 'error',
        fileName: explicitFileName,
        clipName: null,
        durationSec: 0,
        matchedBones: compat?.matchedBoneCount ?? 0,
        targetBones,
        matchedTracks: compat?.matchedTrackCount ?? 0,
        totalTracks: compat?.totalTrackCount ?? 0,
        remappedTracks: compat?.remappedTrackCount ?? 0,
        message: explicitError,
      };
    }

    if (clip && (!compat || compat.compatible)) {
      const matchedBones =
        compat && compat.matchedBoneCount > 0 ? compat.matchedBoneCount : targetBones;
      const matchedTracks = compat?.matchedTrackCount ?? clip.tracks.length;
      const totalTracks = compat?.totalTrackCount ?? clip.tracks.length;
      const remappedTracks = compat?.remappedTrackCount ?? 0;
      return {
        state,
        status: 'loaded',
        fileName: explicitFileName ?? `${state}.fbx`,
        clipName: clip.name,
        durationSec: clip.duration,
        matchedBones,
        targetBones,
        matchedTracks,
        totalTracks,
        remappedTracks,
        message:
          remappedTracks > 0
            ? `Compatível (${matchedBones}/${targetBones} ossos · ${matchedTracks}/${totalTracks} tracks · ${remappedTracks} remapeados · ${clip.duration.toFixed(2)}s).`
            : `Compatível (${matchedBones}/${targetBones} ossos · ${matchedTracks}/${totalTracks} tracks · ${clip.duration.toFixed(2)}s).`,
      };
    }

    if (compat && !compat.compatible) {
      return {
        state,
        status: 'incompatible',
        fileName: explicitFileName ?? `${state}.fbx`,
        clipName: null,
        durationSec: 0,
        matchedBones: compat.matchedBoneCount,
        targetBones: compat.targetBoneCount,
        matchedTracks: compat.matchedTrackCount,
        totalTracks: compat.totalTrackCount,
        remappedTracks: compat.remappedTrackCount,
        message: compat.reason,
      };
    }

    return createMissingLocomotionSlot(state);
  }

  private async checkSinglePublicUrl(url: string): Promise<boolean> {
    try {
      const res = await fetch(url, { method: 'HEAD' });
      const contentType = res.headers.get('content-type') ?? '';
      return res.ok && !contentType.includes('text/html');
    } catch {
      return false;
    }
  }

  public async loadFromConfiguredIdlePath(): Promise<IdlePreviewValidationReport> {
    const gen = ++this.loadGeneration;
    const spec = MIXAMO_DEFAULT_FOLDER_LAYOUT.mainModelWithSkin;
    this.externalSlotFileNames = {};
    this.emitReport({
      ...createInitialIdlePreviewReport(),
      status: 'checking',
      sourceLabel: spec.projectPath,
      fadeDurationSec: this.fadeDurationSec,
      message: `Verificando ${spec.projectPath}...`,
    });

    try {
      const check = await checkMixamoFilesAvailable({ modelUrl: spec.publicUrl });
      if (this.isDisposed || gen !== this.loadGeneration) return this.currentReport;

      if (!check.mainModelAvailable) {
        this.clearLoadedModel();
        return this.emitReport({
          ...createInitialIdlePreviewReport(),
          status: 'missing',
          sourceLabel: spec.projectPath,
          fadeDurationSec: this.fadeDurationSec,
          message: `Arquivo ${spec.projectPath} ainda não encontrado no projeto. Conecte o Google Drive ou envie um arquivo (.fbx, .glb ou .gltf) localmente para testar.`,
        });
      }

      const loaded = await this.fbxLoader.loadCharacterFBX(spec.publicUrl, {
        shadows: !this.isSoftwareGl,
        treatPrimaryClipAsIdle: true,
        allowUnriggedForDiagnostic: true,
        quality: 'medium',
        fileName: spec.fileName,
      });
      if (this.isDisposed || gen !== this.loadGeneration) {
        disposeFBXObject(loaded.root);
        return this.currentReport;
      }

      this.externalSlotFileNames.IDLE = spec.fileName;
      let report = this.mountAndValidate(loaded, spec.projectPath);

      const locStates: Array<'WALK' | 'RUN'> = ['WALK', 'RUN'];
      for (let i = 0; i < locStates.length; i++) {
        const st = locStates[i];
        const animSpec = MIXAMO_DEFAULT_FOLDER_LAYOUT.animationsWithoutSkin[st];
        const candidateUrls = [
          animSpec.publicUrl,
          `${MIXAMO_DEFAULT_FOLDER_LAYOUT.webBasePath}/${animSpec.fileName}`,
        ];
        let foundUrl: string | null = null;
        for (let u = 0; u < candidateUrls.length; u++) {
          if (await this.checkSinglePublicUrl(candidateUrls[u])) {
            foundUrl = candidateUrls[u];
            break;
          }
        }
        if (
          this.isDisposed ||
          gen !== this.loadGeneration ||
          !this.loadedResult ||
          !this.animController
        ) {
          return report;
        }
        if (!foundUrl) continue;

        try {
          const loadedAnim = await this.fbxLoader.loadAnimationFBX(
            foundUrl,
            st,
            this.loadedResult.skeletonProfile
          );
          if (
            this.isDisposed ||
            gen !== this.loadGeneration ||
            !this.loadedResult ||
            !this.animController
          ) {
            return report;
          }
          report = this.applyExternalAnimationResult(
            st,
            loadedAnim.clip,
            loadedAnim.report,
            animSpec.fileName
          );
        } catch (err) {
          const errMsg =
            err instanceof Error
              ? err.message
              : `Erro ao carregar ${animSpec.fileName}.`;
          report = this.applyExternalAnimationError(st, animSpec.fileName, errMsg);
        }
      }

      return report;
    } catch (err) {
      if (this.isDisposed || gen !== this.loadGeneration) return this.currentReport;
      const msg =
        err instanceof Error
          ? err.message
          : 'Falha ao carregar IDLE.fbx com o carregador 3D.';
      this.clearLoadedModel();
      return this.emitReport({
        ...createInitialIdlePreviewReport(),
        status: 'error',
        sourceLabel: spec.projectPath,
        fileFound: true,
        fadeDurationSec: this.fadeDurationSec,
        message: msg,
      });
    }
  }

  public async loadFromLocalFileBuffer(
    buffer: ArrayBuffer,
    fileName: string,
    extraAnimBuffers: Partial<Record<CharacterAnimState, ArrayBuffer>> = {},
    extraFileNames: Partial<Record<CharacterAnimState, string>> = {},
    companionFileUrls?: ReadonlyMap<string, string>
  ): Promise<IdlePreviewValidationReport> {
    const gen = ++this.loadGeneration;
    try {
      this.externalSlotFileNames = {
        IDLE: fileName,
        ...extraFileNames,
      };
      const loaded = await this.fbxLoader.parseCharacterWithAnimationBuffersAsync(
        buffer,
        extraAnimBuffers,
        {
          shadows: !this.isSoftwareGl,
          treatPrimaryClipAsIdle: true,
          allowUnriggedForDiagnostic: true,
          quality: 'medium',
          fileName,
          companionFileUrls,
        }
      );
      if (this.isDisposed || gen !== this.loadGeneration) {
        disposeFBXObject(loaded.root);
        return this.currentReport;
      }
      return this.mountAndValidate(loaded, `Arquivo local: ${fileName}`);
    } catch (err) {
      if (this.isDisposed || gen !== this.loadGeneration) return this.currentReport;
      this.clearLoadedModel();
      const msg =
        err instanceof Error ? err.message : 'Erro ao interpretar arquivo 3D local.';
      return this.emitReport({
        ...createInitialIdlePreviewReport(),
        status: 'error',
        sourceLabel: `Arquivo local: ${fileName}`,
        fileFound: true,
        fadeDurationSec: this.fadeDurationSec,
        message: msg,
      });
    }
  }

  public async loadFullMixamoBuffers(
    modelBuffer: ArrayBuffer,
    animationBuffers: Partial<Record<CharacterAnimState, ArrayBuffer>>,
    sourceLabel: string,
    slotFileNames: Partial<Record<CharacterAnimState, string>> = {},
    companionFileUrls?: ReadonlyMap<string, string>
  ): Promise<IdlePreviewValidationReport> {
    const gen = ++this.loadGeneration;
    try {
      const idleFileName = slotFileNames.IDLE ?? sourceLabel;
      this.externalSlotFileNames = {
        IDLE: idleFileName,
        ...slotFileNames,
      };
      const loaded = await this.fbxLoader.parseCharacterWithAnimationBuffersAsync(
        modelBuffer,
        animationBuffers,
        {
          shadows: !this.isSoftwareGl,
          treatPrimaryClipAsIdle: true,
          allowUnriggedForDiagnostic: true,
          quality: 'medium',
          fileName: idleFileName,
          companionFileUrls,
        }
      );
      if (this.isDisposed || gen !== this.loadGeneration) {
        disposeFBXObject(loaded.root);
        return this.currentReport;
      }
      return this.mountAndValidate(loaded, sourceLabel);
    } catch (err) {
      if (this.isDisposed || gen !== this.loadGeneration) return this.currentReport;
      this.clearLoadedModel();
      const msg =
        err instanceof Error
          ? err.message
          : 'Erro ao importar modelo e animações 3D.';
      return this.emitReport({
        ...createInitialIdlePreviewReport(),
        status: 'error',
        sourceLabel,
        fileFound: true,
        fadeDurationSec: this.fadeDurationSec,
        message: msg,
      });
    }
  }

  /**
   * Imports an external Without Skin animation buffer (e.g. WALK.fbx or RUN.glb)
   * onto the already-mounted model WITHOUT replacing its mesh, materials, or skeleton.
   */
  public async attachExternalAnimationBuffer(
    state: CharacterAnimState,
    buffer: ArrayBuffer,
    fileName: string
  ): Promise<IdlePreviewValidationReport> {
    if (!this.loadedResult || !this.animController) {
      return this.emitReport({
        ...this.currentReport,
        message:
          'Carregue primeiro o modelo principal IDLE (.fbx/.glb) antes de importar animações externas.',
      });
    }

    try {
      const { clip, report } = await this.fbxLoader.parseAnimationBufferAsync(
        buffer,
        state,
        { resourcePath: '', fileName },
        this.loadedResult.skeletonProfile
      );
      if (this.isDisposed || !this.loadedResult || !this.animController) {
        return this.currentReport;
      }
      return this.applyExternalAnimationResult(state, clip, report, fileName);
    } catch (err) {
      const errMsg =
        err instanceof Error
          ? err.message
          : `Erro ao interpretar animação externa ${fileName}.`;
      return this.applyExternalAnimationError(state, fileName, errMsg);
    }
  }

  private applyExternalAnimationResult(
    state: CharacterAnimState,
    clip: THREE.AnimationClip | null,
    compatReport: SkeletonCompatibilityReport | null,
    fileName: string
  ): IdlePreviewValidationReport {
    if (!this.loadedResult || !this.animController) {
      return this.currentReport;
    }

    this.externalSlotFileNames[state] = fileName;
    if (compatReport) {
      this.loadedResult.compatibilityReports[state] = compatReport;
    }

    if (clip && (!compatReport || compatReport.compatible)) {
      this.loadedResult.clips[state] = clip;
      this.loadedResult.rawClips.push(clip);
      this.animController.registerClip(state, clip);
    } else {
      delete this.loadedResult.clips[state];
    }

    return this.rebuildReportFromLoaded(
      clip && (!compatReport || compatReport.compatible)
        ? `${state} (${fileName}) vinculado ao AnimationMixer do personagem com sucesso.`
        : compatReport?.reason ?? `Não foi possível importar ${fileName} para ${state}.`
    );
  }

  private applyExternalAnimationError(
    state: CharacterAnimState,
    fileName: string,
    errMsg: string
  ): IdlePreviewValidationReport {
    if (!this.loadedResult) return this.currentReport;
    this.externalSlotFileNames[state] = fileName;
    delete this.loadedResult.clips[state];

    const report = this.rebuildReportFromLoaded(
      `Falha ao importar ${state} (${fileName}): ${errMsg}`
    );
    if (state === 'IDLE' || state === 'WALK' || state === 'RUN') {
      report.locomotionSlots[state] = this.buildLocomotionSlotDiagnostic(
        state,
        this.loadedResult,
        fileName,
        errMsg
      );
    }
    return this.emitReport(report);
  }

  public setFadeDuration(fadeDurationSec: number): void {
    this.fadeDurationSec = THREE.MathUtils.clamp(fadeDurationSec, 0.05, 0.8);
    if (this.currentReport.status === 'loaded') {
      this.emitReport({
        ...this.currentReport,
        fadeDurationSec: this.fadeDurationSec,
      });
    }
  }

  public playPreviewState(
    state: CharacterAnimState,
    fadeDurationSec?: number
  ): boolean {
    if (!this.animController || !this.animController.hasState(state)) {
      return false;
    }
    this.animationPaused = false;
    const fadeSec = fadeDurationSec ?? this.fadeDurationSec;

    if (state === 'SHOOT') {
      this.animController.triggerShoot();
    } else if (state === 'RELOAD') {
      this.animController.triggerReload();
    } else if (state === 'DEATH') {
      this.animController.triggerDeath();
    } else {
      this.animController.transitionTo(state, fadeSec, {
        forceRestart: false,
        warp: true,
      });
    }

    this.emitReport({
      ...this.currentReport,
      activePreviewState: this.animController.getCurrentState(),
    });
    return true;
  }

  public getCurrentPreviewState(): CharacterAnimState {
    return this.animController?.getCurrentState() ?? 'IDLE';
  }

  private rebuildReportFromLoaded(customMessage?: string): IdlePreviewValidationReport {
    const loaded = this.loadedResult;
    if (!loaded || !this.animController) {
      return this.currentReport;
    }

    const idleClip = loaded.clips.IDLE ?? null;
    const rawFirstClip = loaded.rawClips[0] ?? null;
    const idleReport = loaded.compatibilityReports.IDLE;
    const importedStates = CHARACTER_ANIM_STATES.filter((s) =>
      Boolean(loaded.clips[s])
    );

    const hasMesh = loaded.meshes.length > 0;
    const hasSkeleton = loaded.skeletonProfile.boneCount > 0;
    const hasSkinnedMesh = loaded.skeletonProfile.hasSkinnedMesh;
    const hasAnimation = loaded.rawClips.length > 0 && idleClip !== null;
    const animationCompatible = idleReport ? idleReport.compatible : hasAnimation;
    const validForMainCharacter =
      hasMesh && hasSkinnedMesh && hasSkeleton && hasAnimation && animationCompatible;

    const formatTag = (loaded.sourceFormat ?? 'fbx').toUpperCase();

    const locomotionSlots: Record<LocomotionPreviewState, LocomotionSlotDiagnostic> = {
      IDLE: this.buildLocomotionSlotDiagnostic(
        'IDLE',
        loaded,
        this.externalSlotFileNames.IDLE ?? `IDLE.${loaded.sourceFormat ?? 'fbx'}`
      ),
      WALK: this.buildLocomotionSlotDiagnostic(
        'WALK',
        loaded,
        this.externalSlotFileNames.WALK ?? null
      ),
      RUN: this.buildLocomotionSlotDiagnostic(
        'RUN',
        loaded,
        this.externalSlotFileNames.RUN ?? null
      ),
    };

    const nextReport: IdlePreviewValidationReport = {
      status: 'loaded',
      sourceLabel: this.currentReport.sourceLabel,
      sourceFormat: loaded.sourceFormat ?? 'fbx',
      fileFound: true,
      hasMesh,
      meshCount: loaded.meshes.length,
      skinnedMeshCount: loaded.skeletonProfile.skinnedMeshCount,
      hasSkeleton,
      boneCount: loaded.skeletonProfile.boneCount,
      isHumanoidRig: loaded.skeletonProfile.isHumanoidRig,
      rootBoneName: loaded.skeletonProfile.rootBoneName,
      hasAnimation,
      rawClipCount: loaded.rawClips.length,
      idleClipName: rawFirstClip?.name ?? idleClip?.name ?? null,
      idleDurationSec: idleClip?.duration ?? 0,
      idleTrackCount: idleClip?.tracks.length ?? 0,
      animationCompatible,
      validForMainCharacter,
      importedStates,
      activePreviewState: this.animController.getCurrentState(),
      fadeDurationSec: this.fadeDurationSec,
      compatibilityReports: { ...loaded.compatibilityReports },
      locomotionSlots,
      warnings: [...(loaded.diagnosticsWarnings ?? [])],
      message:
        customMessage ??
        (validForMainCharacter
          ? `Modelo ${formatTag} ativo (${importedStates.length}/7 estado(s) vinculados ao AnimationMixer do esqueleto).`
          : !hasMesh
            ? 'Arquivo carregado, mas nenhuma malha 3D (Mesh/SkinnedMesh) foi encontrada.'
            : !hasSkeleton || !hasSkinnedMesh
              ? `Modelo ${formatTag} incompatível para gameplay: malha carregada sem esqueleto/bones (SkinnedMesh). Exporte no Mixamo com Skin (FBX/GLB).`
              : 'Malha e esqueleto carregados, mas nenhuma animação IDLE válida foi encontrada no arquivo.'),
    };

    return this.emitReport(nextReport);
  }

  private mountAndValidate(
    loaded: LoadedFBXResult,
    sourceLabel: string
  ): IdlePreviewValidationReport {
    this.clearLoadedModel();

    try {
      loaded.root.updateMatrixWorld(true);
      this._box.setFromObject(loaded.root);
      if (!this._box.isEmpty()) {
        this._box.getSize(this._size);
        this._box.getCenter(this._center);
        const finiteBox =
          Number.isFinite(this._size.x) &&
          Number.isFinite(this._size.y) &&
          Number.isFinite(this._size.z) &&
          Number.isFinite(this._center.x) &&
          Number.isFinite(this._center.y) &&
          Number.isFinite(this._center.z);

        if (finiteBox) {
          const height = Math.max(0.001, this._size.y);
          if (height < 0.4 || height > 4.0) {
            const normalizeScale = 1.75 / height;
            loaded.root.scale.multiplyScalar(normalizeScale);
            loaded.root.updateMatrixWorld(true);
            this._box.setFromObject(loaded.root);
            this._box.getCenter(this._center);
          }
          if (Number.isFinite(this._box.min.y) && Number.isFinite(this._center.x)) {
            loaded.root.position.set(
              -this._center.x,
              -this._box.min.y,
              -this._center.z
            );
          }
        }
      }

      this.characterPivot.add(loaded.root);
      this.loadedResult = loaded;

      loaded.root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.visible = true;
        }
      });

      if (loaded.skeletonProfile.boneCount > 0) {
        this.skeletonHelper = new THREE.SkeletonHelper(loaded.root);
        this.skeletonHelper.visible = this.showSkeletonHelper;
        this.scene.add(this.skeletonHelper);
      }

      this.animController = new AnimationController(loaded.root, loaded.clips, {
        initialState: 'IDLE',
        defaultFadeDuration: this.fadeDurationSec,
      });

      this.currentReport = {
        ...this.currentReport,
        sourceLabel,
      };

      return this.rebuildReportFromLoaded();
    } catch (err) {
      this.clearLoadedModel();
      disposeFBXObject(loaded.root);
      const msg =
        err instanceof Error
          ? err.message
          : 'Erro ao montar o modelo 3D na cena de pré-visualização.';
      return this.emitReport({
        ...createInitialIdlePreviewReport(),
        status: 'error',
        sourceLabel,
        fileFound: true,
        fadeDurationSec: this.fadeDurationSec,
        message: msg,
      });
    }
  }

  public setShowSkeletonHelper(show: boolean): void {
    this.showSkeletonHelper = show;
    if (this.skeletonHelper) {
      this.skeletonHelper.visible = show;
    }
  }

  public setAnimationPaused(paused: boolean): void {
    this.animationPaused = paused;
  }

  public setDragging(dragging: boolean): void {
    this.isDragging = dragging;
    if (dragging) this.autoRotate = false;
  }

  public rotateByDelta(dx: number, dy = 0): void {
    this.targetYaw += dx * 0.012;
    this.targetPitch = THREE.MathUtils.clamp(this.targetPitch + dy * 0.006, -0.25, 0.5);
  }

  public adjustZoom(delta: number): void {
    this.targetDist = THREE.MathUtils.clamp(this.targetDist + delta * 0.002, 1.6, 5.2);
  }

  public resumeAutoRotate(): void {
    this.autoRotate = true;
    this.targetPitch = 0.08;
  }

  private clearLoadedModel(): void {
    if (this.animController) {
      this.animController.dispose();
      this.animController = null;
    }
    if (this.skeletonHelper) {
      this.scene.remove(this.skeletonHelper);
      this.skeletonHelper.dispose();
      this.skeletonHelper = null;
    }
    if (this.loadedResult) {
      this.characterPivot.remove(this.loadedResult.root);
      disposeFBXObject(this.loadedResult.root);
      this.loadedResult = null;
    }
  }

  private onResize = (): void => {
    if (!this.renderer || this.isDisposed) return;
    const w = this.container.clientWidth || 560;
    const h = Math.max(1, this.container.clientHeight || 380);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private tick = (): void => {
    if (this.isDisposed || !this.renderer || this.isContextLost) return;

    const delta = Math.min(this.clock.getDelta(), 0.05);

    if (this.autoRotate && !this.isDragging) {
      this.targetYaw += delta * 0.35;
    }

    this.currentYaw = THREE.MathUtils.damp(this.currentYaw, this.targetYaw, 10, delta);
    this.currentPitch = THREE.MathUtils.damp(this.currentPitch, this.targetPitch, 10, delta);
    this.currentDist = THREE.MathUtils.damp(this.currentDist, this.targetDist, 10, delta);

    this.pedestalGroup.rotation.y = this.currentYaw;
    this.camera.position.set(
      0,
      1.05 + this.currentPitch * 1.15,
      this.currentDist
    );
    this.camera.lookAt(0, 0.92, 0);

    try {
      if (this.animController && !this.animationPaused) {
        this.animController.update(delta);
      }

      this.renderer.render(this.scene, this.camera);
    } catch (err) {
      // Remove faulty model immediately so a broken shader/geometry never blanks the app
      this.clearLoadedModel();
      const msg =
        err instanceof Error
          ? err.message
          : 'Erro de renderização WebGL (material, shader ou geometria incompatível).';
      this.emitReport({
        ...this.currentReport,
        status: 'error',
        validForMainCharacter: false,
        message: `Erro ao renderizar modelo 3D: ${msg}`,
      });
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private afterDraw(cb: () => void): void {
    if (!this.renderer) return;
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.isDisposed || this.isContextLost) return;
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
    this.loadGeneration += 1;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.onResize);

    this.clearLoadedModel();
    for (const d of this.sharedDisposables) d.dispose();
    this.sharedDisposables = [];

    this.envRT?.dispose();
    this.envRT = null;

    if (this.renderer) {
      this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
      this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestored);
      this.renderer.dispose();
      if (this.renderer.domElement.parentNode === this.container) {
        this.container.removeChild(this.renderer.domElement);
      }
      this.renderer = null;
    }
  }
}
