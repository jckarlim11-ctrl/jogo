import type * as THREE from 'three';

export const CHARACTER_ANIM_STATES = [
  'IDLE',
  'WALK',
  'RUN',
  'AIM',
  'SHOOT',
  'RELOAD',
  'DEATH',
] as const;

export type CharacterAnimState = (typeof CHARACTER_ANIM_STATES)[number];

export interface AnimationStateMetadata {
  state: CharacterAnimState;
  loop: THREE.AnimationActionLoopStyles;
  oneShot: boolean;
  clampWhenFinished: boolean;
  defaultFadeSec: number;
  mixamoClipAliases: readonly string[];
  recommendedFileName: string;
}

export interface MixamoCharacterAssetsSpec {
  /** URL or public path to the main rigged Mixamo character FBX (IDLE.fbx With Skin). */
  modelUrl: string;
  /** Mapping of animation state -> Mixamo animation FBX URL (Without Skin). */
  animationUrls?: Partial<Record<CharacterAnimState, string>>;
  /** Scale multiplier applied to the FBX root (Mixamo uses cm; default 0.01 = meters). */
  scale?: number;
  /** Optional Y rotation offset in radians if forward axis differs. */
  facingYawOffset?: number;
  /** Optional resource base path for external FBX textures. */
  resourcePath?: string;
}

export interface SkeletonProfile {
  boneCount: number;
  skinnedMeshCount: number;
  hasSkinnedMesh: boolean;
  isHumanoidRig: boolean;
  rootBoneName: string | null;
  exactBoneNames: ReadonlySet<string>;
  /** Maps normalized bone key (e.g. "leftarm", "hips") -> exact Bone.name on the main character. */
  normalizedToExactBone: ReadonlyMap<string, string>;
  boneParentMap: ReadonlyMap<string, string | null>;
}

export interface SkeletonCompatibilityReport {
  state: CharacterAnimState;
  compatible: boolean;
  targetBoneCount: number;
  sourceBoneCount: number;
  matchedBoneCount: number;
  matchedTrackCount: number;
  totalTrackCount: number;
  remappedTrackCount: number;
  matchRatio: number;
  missingEssentialBones: string[];
  unmatchedTrackBones: string[];
  reason: string;
}

export interface LoadedFBXResult {
  root: THREE.Group;
  clips: Partial<Record<CharacterAnimState, THREE.AnimationClip>>;
  rawClips: THREE.AnimationClip[];
  meshes: THREE.Object3D[];
  bones: THREE.Bone[];
  skeletonProfile: SkeletonProfile;
  compatibilityReports: Partial<Record<CharacterAnimState, SkeletonCompatibilityReport>>;
  sourceFormat?: 'fbx' | 'glb' | 'gltf';
  diagnosticsWarnings?: string[];
}

export interface MixamoImportReport {
  mounted: boolean;
  targetBoneCount: number;
  hasSkinnedMesh: boolean;
  importedStates: CharacterAnimState[];
  missingStates: CharacterAnimState[];
  compatibilityReports: Partial<Record<CharacterAnimState, SkeletonCompatibilityReport>>;
}

export interface AnimationControllerOptions {
  /** Default crossFadeTo transition duration in seconds. */
  defaultFadeDuration?: number;
  /** Initial state when controller starts. */
  initialState?: CharacterAnimState;
}

export interface FirstPersonBodyMaskOptions {
  /**
   * Hides the entire third-person character body from the main FPS camera
   * so head, neck, torso, and limbs never obstruct the viewmodel. Defaults to false
   * when integrating the visible body behind the camera with head collapsed.
   */
  hideBodyFromMainCamera?: boolean;
  /**
   * Hides dedicated head/hair/face/helmet meshes matching MIXAMO_HEAD_MESH_PATTERN.
   * Defaults to true.
   */
  hideHeadMeshes?: boolean;
  /**
   * Collapses Mixamo head/neck bone scale to near-zero so single-mesh characters never
   * block the first-person camera lens. Defaults to true.
   */
  collapseHeadBones?: boolean;
  /**
   * Backward local-Z offset (meters, negative shifts behind camera eye along -forward)
   * so torso/shoulders stay clear of the near clipping plane. Defaults to -0.20.
   */
  bodyOffsetBack?: number;
  /**
   * Dedicated camera layer used for hidden body meshes when keeping shadow casting active
   * instead of toggling `visible = false`. If omitted, meshes are hidden via `visible = false`.
   */
  firstPersonHiddenLayer?: number;
}

export interface PlayerModelStatus {
  mode: 'mixamo' | 'fallback';
  fallbackReason: string | null;
  importedStates: CharacterAnimState[];
  boneCount: number;
  hasSkinnedMesh: boolean;
  qualityTier: 'low' | 'medium' | 'high';
}

export interface PlayerAnimationInput {
  /** Strafe axis (-1..1), combining keyboard + mobile virtual joystick X. */
  moveX: number;
  /** Forward/backward axis (-1..1), combining keyboard + mobile virtual joystick Y. */
  moveY: number;
  isSprinting: boolean;
  isAiming: boolean;
  isShooting: boolean;
  isReloading: boolean;
  isAlive: boolean;
  isGrounded: boolean;
}
