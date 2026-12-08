import * as THREE from 'three';
import { AnimationController } from './AnimationController';
import { disposeFBXObject, optimizeMixamoForMobile } from './fbxLoader';
import {
  MIXAMO_BODY_MESH_PATTERN,
  MIXAMO_HEAD_BONE_PATTERN,
  MIXAMO_HEAD_MESH_PATTERN,
} from './mixamoRegistry';
import { rebindClipToTargetSkeleton } from './skeletonCompatibility';
import {
  CHARACTER_ANIM_STATES,
  type CharacterAnimState,
  type FirstPersonBodyMaskOptions,
  type LoadedFBXResult,
  type MixamoImportReport,
  type PlayerAnimationInput,
  type SkeletonCompatibilityReport,
  type SkeletonProfile,
} from './types';

export const EYE_HEIGHT_OFFSET = 1.72;
const TARGET_CHARACTER_HEIGHT = 1.74;
const DEFAULT_FPS_BODY_OFFSET_BACK = -0.2;

/**
 * Prevents the loaded Mixamo character's head, neck, and face accessories
 * from obstructing the main first-person camera while keeping lower body/torso
 * animation visible and aligned.
 */
export function applyFirstPersonVisibilityMask(
  root: THREE.Object3D,
  options: FirstPersonBodyMaskOptions = {}
): void {
  const hideBodyFromMainCamera = options.hideBodyFromMainCamera ?? false;
  const hideHeadMeshes = options.hideHeadMeshes ?? true;
  const collapseHeadBones = options.collapseHeadBones ?? true;
  const hiddenLayer = options.firstPersonHiddenLayer;

  root.traverse((obj) => {
    if (obj instanceof THREE.Bone && collapseHeadBones) {
      if (MIXAMO_HEAD_BONE_PATTERN.test(obj.name)) {
        obj.scale.setScalar(0.0001);
      }
    }

    if (obj instanceof THREE.Mesh) {
      const isHeadPart = MIXAMO_HEAD_MESH_PATTERN.test(obj.name);
      const isBodyPart = MIXAMO_BODY_MESH_PATTERN.test(obj.name);
      const shouldHide =
        (hideHeadMeshes && isHeadPart) ||
        (hideBodyFromMainCamera && (isBodyPart || !isHeadPart));

      if (shouldHide) {
        if (hiddenLayer !== undefined) {
          obj.layers.set(hiddenLayer);
        } else {
          obj.visible = false;
        }
      } else {
        obj.visible = true;
      }
    }
  });
}

function normalizeCharacterTransform(root: THREE.Object3D, bodyOffsetBack: number): void {
  root.position.set(0, 0, 0);
  root.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(root);
  if (!box.isEmpty()) {
    const size = new THREE.Vector3();
    box.getSize(size);
    if (size.y > 0.05 && (size.y < 1.35 || size.y > 2.15)) {
      const factor = TARGET_CHARACTER_HEIGHT / size.y;
      root.scale.multiplyScalar(factor);
      root.updateMatrixWorld(true);
      box.setFromObject(root);
    }
    const center = new THREE.Vector3();
    box.getCenter(center);
    root.position.set(-center.x, -box.min.y, -center.z + bodyOffsetBack);
  } else {
    root.position.set(0, 0, bodyOffsetBack);
  }
  root.updateMatrixWorld(true);
}

export class FirstPersonCharacterRig {
  public readonly anchor: THREE.Group;
  private loaded: LoadedFBXResult | null = null;
  private controller: AnimationController | null = null;
  private maskOptions: FirstPersonBodyMaskOptions = {
    hideBodyFromMainCamera: false,
    hideHeadMeshes: true,
    collapseHeadBones: true,
    bodyOffsetBack: DEFAULT_FPS_BODY_OFFSET_BACK,
  };
  private lastKnownState: CharacterAnimState = 'IDLE';
  private facingYawOffset = 0;
  private currentCloakAlpha = 1.0;

  constructor() {
    this.anchor = new THREE.Group();
    this.anchor.name = 'PlayerMixamoCharacterRig';
    this.anchor.visible = false;
  }

  public isMounted(): boolean {
    return this.loaded !== null && this.controller !== null;
  }

  public getCurrentState(): CharacterAnimState {
    return this.controller ? this.controller.getCurrentState() : this.lastKnownState;
  }

  public getController(): AnimationController | null {
    return this.controller;
  }

  public getSkeletonProfile(): SkeletonProfile | null {
    return this.loaded ? this.loaded.skeletonProfile : null;
  }

  public getImportReport(): MixamoImportReport {
    if (!this.loaded || !this.controller) {
      return {
        mounted: false,
        targetBoneCount: 0,
        hasSkinnedMesh: false,
        importedStates: [],
        missingStates: [...CHARACTER_ANIM_STATES],
        compatibilityReports: {},
      };
    }

    const importedStates = this.controller.getRegisteredStates();
    const importedSet = new Set<CharacterAnimState>(importedStates);
    const missingStates = CHARACTER_ANIM_STATES.filter((s) => !importedSet.has(s));

    return {
      mounted: true,
      targetBoneCount: this.loaded.skeletonProfile.boneCount,
      hasSkinnedMesh: this.loaded.skeletonProfile.hasSkinnedMesh,
      importedStates,
      missingStates,
      compatibilityReports: { ...this.loaded.compatibilityReports },
    };
  }

  public mountCharacter(
    loaded: LoadedFBXResult,
    maskOptions: FirstPersonBodyMaskOptions = {},
    optimizationOptions: { quality?: 'low' | 'medium' | 'high'; shadows?: boolean } = {}
  ): AnimationController {
    if (!loaded.skeletonProfile.hasSkinnedMesh || loaded.skeletonProfile.boneCount === 0) {
      throw new Error(
        'O modelo Mixamo precisa conter malha SkinnedMesh e esqueleto válido para substituir o jogador.'
      );
    }

    this.unmount();

    const bodyOffsetBack = maskOptions.bodyOffsetBack ?? DEFAULT_FPS_BODY_OFFSET_BACK;
    this.maskOptions = {
      hideBodyFromMainCamera: maskOptions.hideBodyFromMainCamera ?? false,
      hideHeadMeshes: maskOptions.hideHeadMeshes ?? true,
      collapseHeadBones: maskOptions.collapseHeadBones ?? true,
      bodyOffsetBack,
      firstPersonHiddenLayer: maskOptions.firstPersonHiddenLayer,
    };

    this.facingYawOffset = loaded.root.rotation.y || 0;
    this.loaded = loaded;
    normalizeCharacterTransform(loaded.root, bodyOffsetBack);
    optimizeMixamoForMobile(loaded.root, optimizationOptions);
    applyFirstPersonVisibilityMask(loaded.root, this.maskOptions);

    this.anchor.add(loaded.root);
    this.anchor.visible = true;
    this.currentCloakAlpha = 1.0;

    this.controller = new AnimationController(loaded.root, loaded.clips, {
      initialState: 'IDLE',
      defaultFadeDuration: 0.18,
    });
    this.lastKnownState = this.controller.getCurrentState();
    return this.controller;
  }

  public applyMobileOptimization(
    quality: 'low' | 'medium' | 'high',
    shadows: boolean
  ): void {
    if (!this.loaded) return;
    optimizeMixamoForMobile(this.loaded.root, { quality, shadows });
  }

  public setCloakAlpha(alpha: number): void {
    if (!this.loaded) return;
    const clamped = THREE.MathUtils.clamp(alpha, 0.15, 1.0);
    if (Math.abs(clamped - this.currentCloakAlpha) < 0.02) return;
    this.currentCloakAlpha = clamped;
    const isCloaked = clamped < 0.99;

    this.loaded.root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (let i = 0; i < mats.length; i++) {
        const m = mats[i];
        if (!m) continue;
        m.transparent = isCloaked;
        m.opacity = clamped;
        m.depthWrite = !isCloaked;
        m.needsUpdate = true;
      }
    });
  }

  /**
   * Verifies skeleton compatibility BEFORE importing and binding an AnimationClip
   * onto the main character's skeleton.
   */
  public importAnimationClip(
    state: CharacterAnimState,
    clip: THREE.AnimationClip,
    animRoot: THREE.Object3D | null = null
  ): SkeletonCompatibilityReport {
    if (!this.loaded || !this.controller) {
      return {
        state,
        compatible: false,
        targetBoneCount: 0,
        sourceBoneCount: 0,
        matchedBoneCount: 0,
        matchedTrackCount: 0,
        totalTrackCount: clip.tracks.length,
        remappedTrackCount: 0,
        matchRatio: 0,
        missingEssentialBones: [],
        unmatchedTrackBones: [],
        reason: 'Nenhum personagem principal (IDLE.fbx com Skin) montado ainda.',
      };
    }

    const { clip: reboundClip, report } = rebindClipToTargetSkeleton(
      this.loaded.skeletonProfile,
      clip,
      state,
      animRoot
    );
    this.loaded.compatibilityReports[state] = report;

    if (reboundClip && report.compatible) {
      this.loaded.clips[state] = reboundClip;
      this.controller.registerClip(state, reboundClip);
    }

    return report;
  }

  public triggerShoot(): void {
    this.lastKnownState = 'SHOOT';
    this.controller?.triggerShoot();
  }

  public triggerReload(reloadDurationSec?: number): void {
    this.lastKnownState = 'RELOAD';
    this.controller?.triggerReload(reloadDurationSec);
  }

  public triggerDeath(): void {
    this.lastKnownState = 'DEATH';
    this.controller?.triggerDeath();
  }

  public triggerRespawn(): void {
    this.lastKnownState = 'IDLE';
    this.controller?.triggerRespawn();
  }

  public update(
    delta: number,
    playerEyePosition: THREE.Vector3,
    playerYaw: number,
    input: PlayerAnimationInput
  ): void {
    // Keep anchor synced at feet position (Mixamo origin is at feet) and yaw aligned with camera
    this.anchor.position.set(
      playerEyePosition.x,
      playerEyePosition.y - EYE_HEIGHT_OFFSET,
      playerEyePosition.z
    );
    this.anchor.rotation.y = playerYaw + Math.PI + this.facingYawOffset;

    if (this.controller) {
      this.lastKnownState = this.controller.syncFromPlayerInput(input);
      this.controller.update(delta);
    } else {
      this.lastKnownState = deriveAnimationStateFromInput(input, this.lastKnownState);
    }
  }

  public unmount(): void {
    if (this.controller) {
      this.controller.dispose();
      this.controller = null;
    }
    if (this.loaded) {
      this.anchor.remove(this.loaded.root);
      disposeFBXObject(this.loaded.root);
      this.loaded = null;
    }
    this.anchor.visible = false;
    this.currentCloakAlpha = 1.0;
    this.facingYawOffset = 0;
    this.lastKnownState = 'IDLE';
  }

  public dispose(): void {
    this.unmount();
  }
}

export function deriveAnimationStateFromInput(
  input: PlayerAnimationInput,
  _previousState: CharacterAnimState = 'IDLE'
): CharacterAnimState {
  if (!input.isAlive) return 'DEATH';
  if (input.isReloading) return 'RELOAD';
  if (input.isShooting) return 'SHOOT';
  if (input.isAiming) return 'AIM';

  const moveMag = Math.hypot(input.moveX, input.moveY);
  if (moveMag > 0.08) {
    return input.isSprinting ? 'RUN' : 'WALK';
  }
  return 'IDLE';
}
