import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import {
  createDefaultMixamoAssetsSpec,
  resolveAnimStateFromClipName,
} from './mixamoRegistry';
import {
  inspectCharacterSkeleton,
  rebindClipToTargetSkeleton,
} from './skeletonCompatibility';
import {
  CHARACTER_ANIM_STATES,
  type CharacterAnimState,
  type LoadedFBXResult,
  type MixamoCharacterAssetsSpec,
  type SkeletonCompatibilityReport,
  type SkeletonProfile,
} from './types';

export type CharacterModelFormat = 'fbx' | 'glb' | 'gltf';

export interface FBXLoadOptions {
  /** Scale multiplier applied to the model root (FBX defaults to 0.01 cm->m; GLB/GLTF defaults to 1.0). */
  scale?: number;
  /** Optional yaw offset (radians) if character forward differs from -Z. */
  facingYawOffset?: number;
  /** Optional resource path for texture loading. */
  resourcePath?: string;
  /** Optional filename hint to distinguish .fbx / .glb / .gltf. */
  fileName?: string;
  /** Enable shadow casting/receiving on loaded meshes. Defaults to true. */
  shadows?: boolean;
  /** Treats rawClips[0] as the IDLE animation if no explicit state name matches (default true for IDLE.fbx With Skin). */
  treatPrimaryClipAsIdle?: boolean;
  /** If true, returns static/unrigged meshes in diagnostics instead of throwing before preview. Defaults to false. */
  allowUnriggedForDiagnostic?: boolean;
  /** Optional target graphics quality for mobile texture/material optimization. */
  quality?: 'low' | 'medium' | 'high';
  /** Optional map of lowercase companion filenames -> blob URLs (for .gltf external .bin or textures). */
  companionFileUrls?: ReadonlyMap<string, string>;
}

export interface LoadedAnimationClipResult {
  clip: THREE.AnimationClip | null;
  report: SkeletonCompatibilityReport | null;
}

// 1x1 neutral opaque pixel PNG used as safe placeholder if an external FBX/GLTF texture path is missing
const SAFE_1X1_FALLBACK_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

const DEFAULT_MIXAMO_SCALE = 0.01;

export function detectCharacterModelFormat(
  buffer: ArrayBuffer,
  fileName?: string
): CharacterModelFormat {
  if (!buffer || buffer.byteLength < 16) {
    throw new Error(
      'Arquivo 3D inválido ou vazio (menos de 16 bytes). Verifique se o download/arquivo está íntegro.'
    );
  }

  const bytes = new Uint8Array(buffer, 0, Math.min(256, buffer.byteLength));
  // Binary GLB magic: "glTF" (0x67, 0x6C, 0x54, 0x46)
  if (bytes[0] === 0x67 && bytes[1] === 0x6c && bytes[2] === 0x54 && bytes[3] === 0x46) {
    return 'glb';
  }

  const headText = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  const trimmedHead = headText.trimStart();

  if (trimmedHead.startsWith('<') || trimmedHead.toLowerCase().includes('<!doctype html')) {
    throw new Error(
      'O arquivo recebido é uma página HTML em vez de um modelo 3D binário (.fbx / .glb).'
    );
  }

  if (headText.startsWith('Kaydara FBX Binary') || /^;\s*FBX/i.test(trimmedHead)) {
    return 'fbx';
  }

  if (trimmedHead.startsWith('{')) {
    return 'gltf';
  }

  const lower = (fileName ?? '').toLowerCase();
  if (lower.endsWith('.glb')) return 'glb';
  if (lower.endsWith('.gltf')) return 'gltf';
  if (lower.endsWith('.fbx')) return 'fbx';

  throw new Error(
    `Formato de arquivo não reconhecido (${fileName || 'sem nome'}). Use arquivos .fbx (Mixamo), .glb ou .gltf.`
  );
}

function sanitizeNodeNamesForAnimation(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Bone && obj.name) {
      const sanitized = THREE.PropertyBinding.sanitizeNodeName(obj.name);
      if (sanitized && sanitized !== obj.name) {
        obj.name = sanitized;
      }
    }
  });
}

function repairGeometryAndSkinnedMesh(
  mesh: THREE.Mesh,
  warnings: string[]
): void {
  const geo = mesh.geometry;
  if (!geo) return;

  const pos = geo.getAttribute('position');
  if (pos && pos.array) {
    let hadNaN = false;
    const arr = pos.array as Float32Array;
    for (let i = 0; i < arr.length; i++) {
      if (!Number.isFinite(arr[i])) {
        arr[i] = 0;
        hadNaN = true;
      }
    }
    if (hadNaN) {
      pos.needsUpdate = true;
      warnings.push(`Coordenadas inválidas (NaN) corrigidas na malha "${mesh.name || 'mesh'}".`);
    }
  }

  const uv = geo.getAttribute('uv');
  if (uv && uv.array) {
    const uvArr = uv.array as Float32Array;
    let fixedUv = false;
    for (let i = 0; i < uvArr.length; i++) {
      if (!Number.isFinite(uvArr[i])) {
        uvArr[i] = 0;
        fixedUv = true;
      }
    }
    if (fixedUv) uv.needsUpdate = true;
  }

  if (pos && pos.count > 0 && !geo.getAttribute('normal')) {
    try {
      geo.computeVertexNormals();
    } catch {
      // Ignore non-indexed failure
    }
  }

  if (mesh instanceof THREE.SkinnedMesh) {
    mesh.frustumCulled = false;

    const skinWeight = geo.getAttribute('skinWeight');
    if (skinWeight && skinWeight.array) {
      const sw = skinWeight.array as Float32Array;
      const itemSize = skinWeight.itemSize || 4;
      let repairedWeights = false;
      for (let i = 0; i < skinWeight.count; i++) {
        const base = i * itemSize;
        let sum = 0;
        for (let k = 0; k < itemSize; k++) {
          const v = sw[base + k];
          if (!Number.isFinite(v) || v < 0) {
            sw[base + k] = 0;
            repairedWeights = true;
          } else {
            sum += v;
          }
        }
        if (sum <= 0.00001) {
          sw[base] = 1;
          repairedWeights = true;
        } else if (Math.abs(sum - 1) > 0.01) {
          for (let k = 0; k < itemSize; k++) {
            sw[base + k] /= sum;
          }
          repairedWeights = true;
        }
      }
      if (repairedWeights) {
        skinWeight.needsUpdate = true;
      }
    }

    if (mesh.skeleton) {
      const validBones = mesh.skeleton.bones.filter(Boolean);
      if (validBones.length === 0) {
        warnings.push(
          `SkinnedMesh "${mesh.name || 'mesh'}" possui esqueleto vazio (0 bones).`
        );
      } else if (mesh.skeleton.boneInverses.length !== mesh.skeleton.bones.length) {
        mesh.skeleton.calculateInverses();
      }
    }
  }
}

function isTextureImageValid(tex: THREE.Texture): boolean {
  const img = tex.image as
    | {
        width?: number;
        height?: number;
        naturalWidth?: number;
        naturalHeight?: number;
        complete?: boolean;
      }
    | undefined;
  if (!img) return false;
  if ('complete' in img && img.complete === false) return true; // async decode still pending
  const w = img.naturalWidth || img.width || 0;
  const h = img.naturalHeight || img.height || 0;
  return w > 0 && h > 0;
}

function sanitizeMeshMaterials(mesh: THREE.Mesh, warnings: string[]): void {
  const hasUv = Boolean(mesh.geometry?.getAttribute('uv'));
  const hasVertexColor = Boolean(mesh.geometry?.getAttribute('color'));
  const rawMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  const fallbackMat = () =>
    new THREE.MeshStandardMaterial({
      color: '#94a3b8',
      roughness: 0.68,
      metalness: 0.14,
    });

  const cleanedMats: THREE.Material[] = [];

  for (let i = 0; i < rawMats.length; i++) {
    const mat = rawMats[i];
    if (!mat) {
      cleanedMats.push(fallbackMat());
      continue;
    }

    if (mat.vertexColors && !hasVertexColor) {
      mat.vertexColors = false;
    }
    if (!Number.isFinite(mat.opacity)) {
      mat.opacity = 1;
    }
    mat.opacity = THREE.MathUtils.clamp(mat.opacity, 0.05, 1);

    const matRec = mat as unknown as Record<string, unknown>;
    const texKeys = [
      'map',
      'normalMap',
      'roughnessMap',
      'metalnessMap',
      'aoMap',
      'emissiveMap',
      'alphaMap',
      'bumpMap',
      'specularMap',
    ] as const;

    for (let k = 0; k < texKeys.length; k++) {
      const key = texKeys[k];
      const tex = matRec[key];
      if (!(tex instanceof THREE.Texture)) continue;

      if ((key === 'normalMap' || key === 'bumpMap') && !hasUv) {
        matRec[key] = null;
        warnings.push(`Mapa ${key} removido em "${mesh.name || 'mesh'}" (malha sem UVs).`);
        continue;
      }

      if (!isTextureImageValid(tex)) {
        matRec[key] = null;
        warnings.push(
          `Textura inválida/ausente (${key}) ignorada em "${mesh.name || 'mesh'}".`
        );
        continue;
      }

      if (key === 'map' || key === 'emissiveMap') {
        tex.colorSpace = THREE.SRGBColorSpace;
      } else {
        tex.colorSpace = THREE.NoColorSpace;
      }
      tex.needsUpdate = true;
    }

    if (mat instanceof THREE.MeshPhongMaterial) {
      if (!Number.isFinite(mat.shininess) || mat.shininess <= 0) {
        mat.shininess = 24;
      }
    }

    if (mat instanceof THREE.MeshStandardMaterial) {
      if (!Number.isFinite(mat.roughness)) mat.roughness = 0.65;
      if (!Number.isFinite(mat.metalness)) mat.metalness = 0.15;
      if (!Number.isFinite(mat.envMapIntensity)) mat.envMapIntensity = 0.85;
    }

    // Common FBX artifact: opaque materials exported with transparent=true and no alphaMap
    if (mat.transparent && mat.opacity >= 0.99 && !matRec.alphaMap) {
      mat.transparent = false;
      mat.depthWrite = true;
    }

    mat.needsUpdate = true;
    cleanedMats.push(mat);
  }

  mesh.material = Array.isArray(mesh.material)
    ? cleanedMats
    : cleanedMats[0] ?? fallbackMat();
}

function configureLoadedFBXGroup(
  root: THREE.Group,
  options: FBXLoadOptions = {},
  format: CharacterModelFormat = 'fbx'
): { meshes: THREE.Object3D[]; bones: THREE.Bone[]; warnings: string[] } {
  const defaultScale = format === 'fbx' ? DEFAULT_MIXAMO_SCALE : 1.0;
  const scale = options.scale ?? defaultScale;
  root.scale.setScalar(scale);
  if (options.facingYawOffset) {
    root.rotation.y = options.facingYawOffset;
  }

  sanitizeNodeNamesForAnimation(root);

  const meshes: THREE.Object3D[] = [];
  const bones: THREE.Bone[] = [];
  const warnings: string[] = [];
  const castShadows = options.shadows ?? true;

  root.traverse((obj) => {
    if (obj instanceof THREE.Bone) {
      bones.push(obj);
    }

    if (obj instanceof THREE.Mesh) {
      meshes.push(obj);
      obj.castShadow = castShadows;
      obj.receiveShadow = castShadows;
      repairGeometryAndSkinnedMesh(obj, warnings);
      sanitizeMeshMaterials(obj, warnings);
    }
  });

  optimizeMixamoForMobile(root, {
    quality: options.quality ?? 'medium',
    shadows: castShadows,
  });

  root.updateMatrixWorld(true);
  return { meshes, bones, warnings };
}

function mapBaseModelClips(
  rawClips: THREE.AnimationClip[],
  skeletonProfile: SkeletonProfile,
  root: THREE.Object3D,
  treatPrimaryClipAsIdle: boolean
): {
  clips: Partial<Record<CharacterAnimState, THREE.AnimationClip>>;
  compatibilityReports: Partial<Record<CharacterAnimState, SkeletonCompatibilityReport>>;
} {
  const clips: Partial<Record<CharacterAnimState, THREE.AnimationClip>> = {};
  const compatibilityReports: Partial<Record<CharacterAnimState, SkeletonCompatibilityReport>> = {};

  for (let i = 0; i < rawClips.length; i++) {
    const rawClip = rawClips[i];
    const resolved = resolveAnimStateFromClipName(rawClip.name);
    if (resolved && !clips[resolved]) {
      const { clip, report } = rebindClipToTargetSkeleton(
        skeletonProfile,
        rawClip,
        resolved,
        root
      );
      compatibilityReports[resolved] = report;
      if (clip && report.compatible) {
        clips[resolved] = clip;
      }
    }
  }

  // Mixamo often names the embedded clip in IDLE.fbx as "mixamo.com" or "Take 001".
  // When IDLE.fbx (With Skin) is the primary character file, bind rawClips[0] as IDLE.
  if (treatPrimaryClipAsIdle && !clips.IDLE && rawClips.length > 0) {
    const { clip, report } = rebindClipToTargetSkeleton(
      skeletonProfile,
      rawClips[0],
      'IDLE',
      root
    );
    compatibilityReports.IDLE = report;
    if (clip && report.compatible) {
      clips.IDLE = clip;
    }
  }

  return { clips, compatibilityReports };
}

const OPTIMIZED_TEXTURE_KEYS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'aoMap',
  'emissiveMap',
  'alphaMap',
  'bumpMap',
  'specularMap',
] as const;

function downscaleTextureIfNeeded(tex: THREE.Texture, maxSize: number): void {
  if (typeof document === 'undefined') return;
  const img = tex.image as
    | { width?: number; height?: number; naturalWidth?: number; naturalHeight?: number }
    | undefined;
  if (!img) return;
  const w = img.naturalWidth || img.width || 0;
  const h = img.naturalHeight || img.height || 0;
  if (w <= 0 || h <= 0 || (w <= maxSize && h <= maxSize)) return;

  try {
    const scale = maxSize / Math.max(w, h);
    const targetW = Math.max(64, Math.round(w * scale));
    const targetH = Math.max(64, Math.round(h * scale));
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(img as CanvasImageSource, 0, 0, targetW, targetH);
    tex.image = canvas;
    tex.needsUpdate = true;
  } catch {
    // Ignore taint or non-drawable image source
  }
}

/**
 * Optimizes loaded Mixamo meshes, materials, and embedded textures for mobile GPUs.
 */
export function optimizeMixamoForMobile(
  root: THREE.Object3D,
  options: {
    quality?: 'low' | 'medium' | 'high';
    shadows?: boolean;
  } = {}
): { optimizedMeshes: number; downscaledTextures: number; maxTextureSize: number } {
  const quality = options.quality ?? 'medium';
  const allowShadows = (options.shadows ?? quality !== 'low') && quality !== 'low';
  const maxTextureSize = quality === 'low' ? 512 : quality === 'medium' ? 1024 : 2048;
  const targetAnisotropy = quality === 'high' ? 4 : 1;

  let optimizedMeshes = 0;
  let downscaledTextures = 0;
  const seenMats = new Set<THREE.Material>();
  const seenTex = new Set<THREE.Texture>();

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      optimizedMeshes += 1;
      obj.castShadow = allowShadows;
      obj.receiveShadow = allowShadows;
      if (obj instanceof THREE.SkinnedMesh) {
        // Keep SkinnedMesh stable across extreme FPS camera angles without culling pops
        obj.frustumCulled = false;
      }

      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (let i = 0; i < mats.length; i++) {
        const mat = mats[i];
        if (!mat || seenMats.has(mat)) continue;
        seenMats.add(mat);

        // Avoid double-sided overdraw on opaque clothing/armor meshes on mobile
        if (!mat.transparent && mat.side === THREE.DoubleSide) {
          mat.side = THREE.FrontSide;
        }

        if (
          mat instanceof THREE.MeshStandardMaterial ||
          mat instanceof THREE.MeshPhongMaterial ||
          mat instanceof THREE.MeshLambertMaterial
        ) {
          if (quality === 'low') {
            if ('shininess' in mat) {
              mat.shininess = Math.min(mat.shininess, 18);
            }
            if ('envMapIntensity' in mat) {
              mat.envMapIntensity = 0.45;
            }
          } else if (quality === 'medium' && 'envMapIntensity' in mat) {
            mat.envMapIntensity = 0.75;
          }
        }

        const texRecord = mat as unknown as Record<string, unknown>;
        for (let k = 0; k < OPTIMIZED_TEXTURE_KEYS.length; k++) {
          const tex = texRecord[OPTIMIZED_TEXTURE_KEYS[k]];
          if (tex instanceof THREE.Texture && !seenTex.has(tex)) {
            seenTex.add(tex);
            tex.anisotropy = Math.min(tex.anisotropy || 1, targetAnisotropy);
            const prevImg = tex.image;
            downscaleTextureIfNeeded(tex, maxTextureSize);
            if (tex.image !== prevImg) {
              downscaledTextures += 1;
            }
          }
        }
        mat.needsUpdate = true;
      }
    }
  });

  return { optimizedMeshes, downscaledTextures, maxTextureSize };
}

export function disposeFBXObject(root: THREE.Object3D): void {
  const disposedGeos = new Set<THREE.BufferGeometry>();
  const disposedMats = new Set<THREE.Material>();
  const disposedTex = new Set<THREE.Texture>();

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      if (obj.geometry && !disposedGeos.has(obj.geometry)) {
        disposedGeos.add(obj.geometry);
        obj.geometry.dispose();
      }
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (let i = 0; i < mats.length; i++) {
        const mat = mats[i];
        if (!mat || disposedMats.has(mat)) continue;
        disposedMats.add(mat);

        const texRecord = mat as unknown as Record<string, unknown>;
        for (let k = 0; k < OPTIMIZED_TEXTURE_KEYS.length; k++) {
          const tex = texRecord[OPTIMIZED_TEXTURE_KEYS[k]];
          if (tex instanceof THREE.Texture && !disposedTex.has(tex)) {
            disposedTex.add(tex);
            tex.dispose();
          }
        }
        mat.dispose();
      }
    }
  });
}

/**
 * Checks whether the expected Mixamo FBX files actually exist at their public URLs.
 * Probes both `public/assets/characters/mixamo/animations/<STATE>.fbx` and root `<STATE>.fbx`.
 */
export async function checkMixamoFilesAvailable(
  spec: MixamoCharacterAssetsSpec = createDefaultMixamoAssetsSpec()
): Promise<{
  mainModelAvailable: boolean;
  animationsAvailable: Partial<Record<CharacterAnimState, boolean>>;
  resolvedAnimationUrls: Partial<Record<CharacterAnimState, string>>;
}> {
  const checkUrl = async (url: string): Promise<boolean> => {
    try {
      const res = await fetch(url, { method: 'HEAD' });
      const contentType = res.headers.get('content-type') ?? '';
      // Guard against SPA fallback returning text/html 200 for missing static files
      if (!res.ok || contentType.includes('text/html')) {
        return false;
      }
      return true;
    } catch {
      return false;
    }
  };

  const mainModelAvailable = await checkUrl(spec.modelUrl);
  const animationsAvailable: Partial<Record<CharacterAnimState, boolean>> = {
    IDLE: mainModelAvailable,
  };
  const resolvedAnimationUrls: Partial<Record<CharacterAnimState, string>> = {};

  if (spec.animationUrls) {
    const entries = Object.entries(spec.animationUrls) as Array<
      [CharacterAnimState, string | undefined]
    >;
    await Promise.all(
      entries.map(async ([state, url]) => {
        if (!url) return;
        if (await checkUrl(url)) {
          animationsAvailable[state] = true;
          resolvedAnimationUrls[state] = url;
          return;
        }
        const rootAlt = `/assets/characters/mixamo/${state}.fbx`;
        if (rootAlt !== url && (await checkUrl(rootAlt))) {
          animationsAvailable[state] = true;
          resolvedAnimationUrls[state] = rootAlt;
          return;
        }
        animationsAvailable[state] = false;
      })
    );
  }

  return { mainModelAvailable, animationsAvailable, resolvedAnimationUrls };
}

function createSafeLoadingManager(
  resourcePath: string,
  missingResources: string[],
  companionFileUrls?: ReadonlyMap<string, string>
): THREE.LoadingManager {
  const manager = new THREE.LoadingManager();
  manager.setURLModifier((url) => {
    if (!url) return url;
    if (url.startsWith('data:') || url.startsWith('blob:')) {
      return url;
    }

    const cleanName = url.split(/[\\/]/).pop()?.split('?')[0]?.toLowerCase() ?? '';
    if (companionFileUrls && cleanName && companionFileUrls.has(cleanName)) {
      return companionFileUrls.get(cleanName)!;
    }

    // When parsing an in-memory local/Drive file (resourcePath === ''), prevent broken relative
    // or Windows desktop paths (e.g. C:\Users\...\diffuse.png) from fetching Vite's index.html
    if (!resourcePath) {
      const isImage = /\.(png|jpe?g|webp|tga|bmp|gif|tiff?)$/i.test(cleanName || url);
      if (isImage) {
        if (cleanName && !missingResources.includes(cleanName)) {
          missingResources.push(cleanName);
        }
        return SAFE_1X1_FALLBACK_DATA_URL;
      }
    }

    return url;
  });

  manager.onError = (url) => {
    const cleanName = url.split(/[\\/]/).pop()?.split('?')[0] ?? url;
    if (cleanName && !missingResources.includes(cleanName)) {
      missingResources.push(cleanName);
    }
  };

  return manager;
}

export class MixamoFBXLoader {
  private readonly manager: THREE.LoadingManager;
  private readonly loader: FBXLoader;

  constructor(manager?: THREE.LoadingManager) {
    this.manager = manager ?? new THREE.LoadingManager();
    this.loader = new FBXLoader(this.manager);
  }

  public getLoadingManager(): THREE.LoadingManager {
    return this.manager;
  }

  private createGltfLoader(manager: THREE.LoadingManager): GLTFLoader {
    const gltfLoader = new GLTFLoader(manager);
    gltfLoader.setMeshoptDecoder(MeshoptDecoder);
    return gltfLoader;
  }

  private async parseRawGroupAsync(
    buffer: ArrayBuffer,
    options: FBXLoadOptions = {}
  ): Promise<{
    root: THREE.Group;
    format: CharacterModelFormat;
    missingResources: string[];
  }> {
    const format = detectCharacterModelFormat(buffer, options.fileName);
    const resourcePath = options.resourcePath ?? '';
    const missingResources: string[] = [];
    const scopedManager = createSafeLoadingManager(
      resourcePath,
      missingResources,
      options.companionFileUrls
    );

    if (format === 'fbx') {
      const fbxLoader = new FBXLoader(scopedManager);
      if (resourcePath) fbxLoader.setResourcePath(resourcePath);
      const root = fbxLoader.parse(buffer, resourcePath);
      return { root, format, missingResources };
    }

    if (format === 'gltf' && !resourcePath) {
      try {
        const jsonText = new TextDecoder('utf-8', { fatal: false }).decode(buffer);
        const parsedJson = JSON.parse(jsonText) as {
          buffers?: Array<{ uri?: string }>;
        };
        const missingBins = (parsedJson.buffers ?? [])
          .map((b) => b.uri)
          .filter((uri): uri is string => {
            if (!uri || uri.startsWith('data:') || uri.startsWith('blob:')) return false;
            const base = uri.split(/[\\/]/).pop()?.split('?')[0]?.toLowerCase() ?? '';
            return !options.companionFileUrls?.has(base);
          });
        if (missingBins.length > 0) {
          throw new Error(
            `Este arquivo .gltf depende do arquivo binário externo (${missingBins[0]}) que não foi selecionado. Exporte como .glb único (Binary glTF) ou selecione o .gltf junto com o .bin e texturas.`
          );
        }
      } catch (err) {
        if (err instanceof Error && err.message.includes('.glb')) {
          throw err;
        }
      }
    }

    const gltfLoader = this.createGltfLoader(scopedManager);
    if (resourcePath) gltfLoader.setResourcePath(resourcePath);

    return new Promise((resolve, reject) => {
      try {
        gltfLoader.parse(
          buffer,
          resourcePath,
          (gltf) => {
            const root = gltf.scene || new THREE.Group();
            root.animations = Array.isArray(gltf.animations) ? [...gltf.animations] : [];
            resolve({ root, format, missingResources });
          },
          (err) => {
            const detail = err instanceof Error ? err.message : String(err);
            if (format === 'gltf' && /bin|buffer|404|failed to fetch|network/i.test(detail)) {
              reject(
                new Error(
                  'Arquivo .gltf referencia buffers/texturas externos não encontrados. Exporte como .glb único (Binary glTF) ou selecione o .gltf junto com o .bin e texturas.'
                )
              );
              return;
            }
            reject(
              new Error(
                `Falha ao carregar modelo ${format.toUpperCase()}: ${detail || 'arquivo corrompido ou incompatível.'}`
              )
            );
          }
        );
      } catch (err) {
        reject(
          err instanceof Error
            ? err
            : new Error(`Erro inesperado ao interpretar arquivo ${format.toUpperCase()}.`)
        );
      }
    });
  }

  /**
   * Loads the primary rigged character (FBX, GLB or GLTF) from a URL.
   * Extracts its SkeletonProfile and binds its IDLE AnimationClip.
   */
  public async loadCharacterFBX(
    url: string,
    options: FBXLoadOptions = {}
  ): Promise<LoadedFBXResult> {
    if (!url || !url.trim()) {
      throw new Error('URL do modelo principal 3D inválida ou vazia.');
    }

    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`Falha ao baixar modelo 3D (${res.status} ${res.statusText}).`);
    }
    const buffer = await res.arrayBuffer();
    const lastSlash = url.lastIndexOf('/');
    const resourcePath = options.resourcePath ?? (lastSlash >= 0 ? url.slice(0, lastSlash + 1) : '');
    return this.parseCharacterBufferAsync(buffer, {
      ...options,
      resourcePath,
      fileName: options.fileName ?? url,
    });
  }

  /**
   * Loads a Mixamo animation-only FBX/GLB/GLTF ("Without Skin") from a URL.
   */
  public async loadAnimationFBX(
    url: string,
    state: CharacterAnimState,
    targetSkeleton?: SkeletonProfile
  ): Promise<LoadedAnimationClipResult> {
    if (!url || !url.trim()) {
      throw new Error(`URL da animação 3D (${state}) inválida ou vazia.`);
    }

    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`Falha ao baixar animação ${state} (${res.status}).`);
    }
    const buffer = await res.arrayBuffer();
    const lastSlash = url.lastIndexOf('/');
    const resourcePath = lastSlash >= 0 ? url.slice(0, lastSlash + 1) : '';
    return this.parseAnimationBufferAsync(buffer, state, { resourcePath, fileName: url }, targetSkeleton);
  }

  /**
   * Loads the primary rigged model (IDLE.fbx With Skin / GLB) and imports all configured
   * Without Skin animation files onto the exact same skeleton after compatibility checks.
   */
  public async loadCharacterWithAnimations(
    spec: MixamoCharacterAssetsSpec
  ): Promise<LoadedFBXResult> {
    const baseResult = await this.loadCharacterFBX(spec.modelUrl, {
      scale: spec.scale,
      facingYawOffset: spec.facingYawOffset,
      resourcePath: spec.resourcePath,
      treatPrimaryClipAsIdle: true,
    });

    if (spec.animationUrls) {
      const entries = Object.entries(spec.animationUrls) as Array<
        [CharacterAnimState, string | undefined]
      >;
      const results = await Promise.all(
        entries.map(async ([state, url]) => {
          if (!url) return [state, { clip: null, report: null }] as const;
          const loadedAnim = await this.loadAnimationFBX(
            url,
            state,
            baseResult.skeletonProfile
          );
          return [state, loadedAnim] as const;
        })
      );

      for (let i = 0; i < results.length; i++) {
        const [state, { clip, report }] = results[i];
        if (report) {
          baseResult.compatibilityReports[state] = report;
        }
        if (clip && (!report || report.compatible)) {
          baseResult.clips[state] = clip;
          baseResult.rawClips.push(clip);
        }
      }
    }

    return baseResult;
  }

  /**
   * Parses an in-memory primary FBX ArrayBuffer synchronously (legacy FBX path).
   */
  public parseCharacterFBXBuffer(
    buffer: ArrayBuffer,
    resourcePath = '',
    options: FBXLoadOptions = {}
  ): LoadedFBXResult {
    const missingResources: string[] = [];
    const scopedManager = createSafeLoadingManager(
      resourcePath,
      missingResources,
      options.companionFileUrls
    );
    const fbxLoader = new FBXLoader(scopedManager);
    if (resourcePath) fbxLoader.setResourcePath(resourcePath);
    const root = fbxLoader.parse(buffer, resourcePath);
    return this.finalizeLoadedCharacterGroup(root, options, 'fbx', missingResources);
  }

  /**
   * Parses an in-memory animation FBX ArrayBuffer synchronously.
   */
  public parseAnimationFBXBuffer(
    buffer: ArrayBuffer,
    state: CharacterAnimState,
    resourcePath = '',
    targetSkeleton?: SkeletonProfile
  ): LoadedAnimationClipResult {
    const missingResources: string[] = [];
    const scopedManager = createSafeLoadingManager(resourcePath, missingResources);
    const fbxLoader = new FBXLoader(scopedManager);
    const animGroup = fbxLoader.parse(buffer, resourcePath);
    sanitizeNodeNamesForAnimation(animGroup);
    return this.extractAndVerifyAnimation(animGroup, state, targetSkeleton);
  }

  /**
   * Unified async parser supporting FBX, GLB, and GLTF ArrayBuffers.
   */
  public async parseCharacterBufferAsync(
    buffer: ArrayBuffer,
    options: FBXLoadOptions = {}
  ): Promise<LoadedFBXResult> {
    const { root, format, missingResources } = await this.parseRawGroupAsync(buffer, options);
    return this.finalizeLoadedCharacterGroup(root, options, format, missingResources);
  }

  /**
   * Unified async animation parser supporting FBX, GLB, and GLTF ArrayBuffers.
   */
  public async parseAnimationBufferAsync(
    buffer: ArrayBuffer,
    state: CharacterAnimState,
    options: { resourcePath?: string; fileName?: string } = {},
    targetSkeleton?: SkeletonProfile
  ): Promise<LoadedAnimationClipResult> {
    const { root } = await this.parseRawGroupAsync(buffer, {
      resourcePath: options.resourcePath ?? '',
      fileName: options.fileName,
    });
    sanitizeNodeNamesForAnimation(root);
    return this.extractAndVerifyAnimation(root, state, targetSkeleton);
  }

  /**
   * Parses the main rigged character buffer (FBX/GLB/GLTF) plus external animation buffers asynchronously.
   */
  public async parseCharacterWithAnimationBuffersAsync(
    modelBuffer: ArrayBuffer,
    animationBuffers: Partial<Record<CharacterAnimState, ArrayBuffer>> = {},
    options: FBXLoadOptions = {}
  ): Promise<LoadedFBXResult> {
    const result = await this.parseCharacterBufferAsync(modelBuffer, {
      ...options,
      treatPrimaryClipAsIdle: options.treatPrimaryClipAsIdle ?? true,
    });

    for (let i = 0; i < CHARACTER_ANIM_STATES.length; i++) {
      const state = CHARACTER_ANIM_STATES[i];
      const buf = animationBuffers[state];
      if (!buf) continue;
      try {
        const { clip, report } = await this.parseAnimationBufferAsync(
          buf,
          state,
          { resourcePath: options.resourcePath ?? '' },
          result.skeletonProfile
        );
        if (report) {
          result.compatibilityReports[state] = report;
        }
        if (clip && (!report || report.compatible)) {
          result.clips[state] = clip;
          result.rawClips.push(clip);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : `Falha ao ler animação ${state}.`;
        result.compatibilityReports[state] = {
          state,
          compatible: false,
          targetBoneCount: result.skeletonProfile.boneCount,
          sourceBoneCount: 0,
          matchedBoneCount: 0,
          matchedTrackCount: 0,
          totalTrackCount: 0,
          remappedTrackCount: 0,
          matchRatio: 0,
          missingEssentialBones: [],
          unmatchedTrackBones: [],
          reason: msg,
        };
      }
    }

    return result;
  }

  /**
   * Parses the main rigged FBX buffer (IDLE.fbx With Skin) plus Without Skin animation FBX buffers synchronously.
   */
  public parseCharacterWithAnimationBuffers(
    modelBuffer: ArrayBuffer,
    animationBuffers: Partial<Record<CharacterAnimState, ArrayBuffer>> = {},
    options: FBXLoadOptions = {}
  ): LoadedFBXResult {
    const result = this.parseCharacterFBXBuffer(
      modelBuffer,
      options.resourcePath ?? '',
      { ...options, treatPrimaryClipAsIdle: options.treatPrimaryClipAsIdle ?? true }
    );

    for (let i = 0; i < CHARACTER_ANIM_STATES.length; i++) {
      const state = CHARACTER_ANIM_STATES[i];
      const buf = animationBuffers[state];
      if (!buf) continue;
      const { clip, report } = this.parseAnimationFBXBuffer(
        buf,
        state,
        options.resourcePath ?? '',
        result.skeletonProfile
      );
      if (report) {
        result.compatibilityReports[state] = report;
      }
      if (clip && (!report || report.compatible)) {
        result.clips[state] = clip;
        result.rawClips.push(clip);
      }
    }
    return result;
  }

  private finalizeLoadedCharacterGroup(
    root: THREE.Group,
    options: FBXLoadOptions,
    format: CharacterModelFormat = 'fbx',
    missingResources: string[] = []
  ): LoadedFBXResult {
    const { meshes, bones, warnings } = configureLoadedFBXGroup(root, options, format);
    const skeletonProfile = inspectCharacterSkeleton(root);

    if (meshes.length === 0) {
      disposeFBXObject(root);
      throw new Error(
        `O arquivo ${format.toUpperCase()} foi lido, mas não contém nenhuma malha 3D (Mesh/SkinnedMesh) visível.`
      );
    }

    if (skeletonProfile.boneCount === 0 && !options.allowUnriggedForDiagnostic) {
      disposeFBXObject(root);
      throw new Error(
        `O modelo (${format.toUpperCase()}) não contém ossos (Skeleton/Bones) válidos para animações de personagem.`
      );
    }

    if (missingResources.length > 0) {
      warnings.push(
        `Texturas externas não encontradas (usando material neutro seguro): ${missingResources.slice(0, 4).join(', ')}`
      );
    }

    if (skeletonProfile.boneCount === 0) {
      warnings.push(
        'Nenhum bone/esqueleto encontrado neste modelo. Ele pode ser exibido como estático no teste, mas não é compatível com animações na partida.'
      );
    }

    const rawClips = Array.isArray(root.animations) ? [...root.animations] : [];
    const treatPrimaryClipAsIdle = options.treatPrimaryClipAsIdle ?? true;
    const { clips, compatibilityReports } = mapBaseModelClips(
      rawClips,
      skeletonProfile,
      root,
      treatPrimaryClipAsIdle
    );

    return {
      root,
      clips,
      rawClips,
      meshes,
      bones,
      skeletonProfile,
      compatibilityReports,
      sourceFormat: format,
      diagnosticsWarnings: warnings,
    };
  }

  private extractAndVerifyAnimation(
    animGroup: THREE.Group,
    state: CharacterAnimState,
    targetSkeleton?: SkeletonProfile
  ): LoadedAnimationClipResult {
    const rawClip =
      animGroup.animations?.find((c) => c.tracks.length > 0) ??
      animGroup.animations?.[0] ??
      null;

    if (!rawClip) {
      disposeFBXObject(animGroup);
      return {
        clip: null,
        report: targetSkeleton
          ? {
              state,
              compatible: false,
              targetBoneCount: targetSkeleton.boneCount,
              sourceBoneCount: 0,
              matchedBoneCount: 0,
              matchedTrackCount: 0,
              totalTrackCount: 0,
              remappedTrackCount: 0,
              matchRatio: 0,
              missingEssentialBones: [],
              unmatchedTrackBones: [],
              reason: `Nenhuma animação encontrada no arquivo FBX (${state}).`,
            }
          : null,
      };
    }

    if (targetSkeleton) {
      const { clip, report } = rebindClipToTargetSkeleton(
        targetSkeleton,
        rawClip,
        state,
        animGroup
      );
      disposeFBXObject(animGroup);
      return { clip, report };
    }

    disposeFBXObject(animGroup);
    const clip = rawClip.clone();
    clip.name = state;
    return { clip, report: null };
  }
}
