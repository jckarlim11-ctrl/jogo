import * as THREE from 'three';
import type {
  AnimationStateMetadata,
  CharacterAnimState,
  MixamoCharacterAssetsSpec,
} from './types';

export type AnimationSourceState = Exclude<CharacterAnimState, 'IDLE'>;

/**
 * Declarative folder and filename guide for Mixamo FBX uploads.
 * IDLE.fbx (With Skin) serves as the primary rigged character model & IDLE pose.
 * The remaining 6 animations are exported Without Skin and mapped onto the same skeleton.
 * Nothing in this registry triggers network fetches automatically on startup.
 */
export const MIXAMO_DEFAULT_FOLDER_LAYOUT = {
  publicBaseDir: 'public/assets/characters/mixamo',
  publicAnimationsDir: 'public/assets/characters/mixamo/animations',
  webBasePath: '/assets/characters/mixamo',
  mainModelWithSkin: {
    fileName: 'IDLE.fbx',
    projectPath: 'public/assets/characters/mixamo/IDLE.fbx',
    publicUrl: '/assets/characters/mixamo/IDLE.fbx',
    exportMode: 'With Skin',
  },
  animationsWithoutSkin: {
    WALK: {
      fileName: 'WALK.fbx',
      projectPath: 'public/assets/characters/mixamo/animations/WALK.fbx',
      publicUrl: '/assets/characters/mixamo/animations/WALK.fbx',
      exportMode: 'Without Skin',
    },
    RUN: {
      fileName: 'RUN.fbx',
      projectPath: 'public/assets/characters/mixamo/animations/RUN.fbx',
      publicUrl: '/assets/characters/mixamo/animations/RUN.fbx',
      exportMode: 'Without Skin',
    },
    AIM: {
      fileName: 'AIM.fbx',
      projectPath: 'public/assets/characters/mixamo/animations/AIM.fbx',
      publicUrl: '/assets/characters/mixamo/animations/AIM.fbx',
      exportMode: 'Without Skin',
    },
    SHOOT: {
      fileName: 'SHOOT.fbx',
      projectPath: 'public/assets/characters/mixamo/animations/SHOOT.fbx',
      publicUrl: '/assets/characters/mixamo/animations/SHOOT.fbx',
      exportMode: 'Without Skin',
    },
    RELOAD: {
      fileName: 'RELOAD.fbx',
      projectPath: 'public/assets/characters/mixamo/animations/RELOAD.fbx',
      publicUrl: '/assets/characters/mixamo/animations/RELOAD.fbx',
      exportMode: 'Without Skin',
    },
    DEATH: {
      fileName: 'DEATH.fbx',
      projectPath: 'public/assets/characters/mixamo/animations/DEATH.fbx',
      publicUrl: '/assets/characters/mixamo/animations/DEATH.fbx',
      exportMode: 'Without Skin',
    },
  } satisfies Record<
    AnimationSourceState,
    {
      fileName: string;
      projectPath: string;
      publicUrl: string;
      exportMode: 'Without Skin';
    }
  >,
} as const;

export function createDefaultMixamoAssetsSpec(
  overrides: Partial<MixamoCharacterAssetsSpec> = {}
): MixamoCharacterAssetsSpec {
  const anims = MIXAMO_DEFAULT_FOLDER_LAYOUT.animationsWithoutSkin;
  return {
    modelUrl: overrides.modelUrl ?? MIXAMO_DEFAULT_FOLDER_LAYOUT.mainModelWithSkin.publicUrl,
    animationUrls: {
      WALK: anims.WALK.publicUrl,
      RUN: anims.RUN.publicUrl,
      AIM: anims.AIM.publicUrl,
      SHOOT: anims.SHOOT.publicUrl,
      RELOAD: anims.RELOAD.publicUrl,
      DEATH: anims.DEATH.publicUrl,
      ...overrides.animationUrls,
    },
    scale: overrides.scale ?? 0.01,
    facingYawOffset: overrides.facingYawOffset,
    resourcePath: overrides.resourcePath,
  };
}

export const CHARACTER_ANIM_STATE_CONFIG: Record<CharacterAnimState, AnimationStateMetadata> = {
  IDLE: {
    state: 'IDLE',
    loop: THREE.LoopRepeat,
    oneShot: false,
    clampWhenFinished: false,
    defaultFadeSec: 0.2,
    mixamoClipAliases: ['idle', 'rifle idle', 'pistol idle', 'breathing idle', 'standing idle'],
    recommendedFileName: 'IDLE.fbx',
  },
  WALK: {
    state: 'WALK',
    loop: THREE.LoopRepeat,
    oneShot: false,
    clampWhenFinished: false,
    defaultFadeSec: 0.18,
    mixamoClipAliases: ['walk', 'walking', 'rifle walk', 'rifle walk forward', 'tactical walk'],
    recommendedFileName: 'WALK.fbx',
  },
  RUN: {
    state: 'RUN',
    loop: THREE.LoopRepeat,
    oneShot: false,
    clampWhenFinished: false,
    defaultFadeSec: 0.16,
    mixamoClipAliases: ['run', 'running', 'rifle run', 'sprint', 'sprinting'],
    recommendedFileName: 'RUN.fbx',
  },
  AIM: {
    state: 'AIM',
    loop: THREE.LoopRepeat,
    oneShot: false,
    clampWhenFinished: false,
    defaultFadeSec: 0.14,
    mixamoClipAliases: ['aim', 'aiming', 'rifle aiming idle', 'pistol aiming idle', 'ads'],
    recommendedFileName: 'AIM.fbx',
  },
  SHOOT: {
    state: 'SHOOT',
    loop: THREE.LoopOnce,
    oneShot: true,
    clampWhenFinished: false,
    defaultFadeSec: 0.06,
    mixamoClipAliases: ['shoot', 'fire', 'firing', 'firing rifle', 'gunplay', 'shooting'],
    recommendedFileName: 'SHOOT.fbx',
  },
  RELOAD: {
    state: 'RELOAD',
    loop: THREE.LoopOnce,
    oneShot: true,
    clampWhenFinished: false,
    defaultFadeSec: 0.15,
    mixamoClipAliases: ['reload', 'reloading', 'rifle reload'],
    recommendedFileName: 'RELOAD.fbx',
  },
  DEATH: {
    state: 'DEATH',
    loop: THREE.LoopOnce,
    oneShot: true,
    clampWhenFinished: true,
    defaultFadeSec: 0.14,
    mixamoClipAliases: ['death', 'dying', 'dead', 'falling back death', 'rifle death'],
    recommendedFileName: 'DEATH.fbx',
  },
};

export const MIXAMO_HEAD_BONE_PATTERN =
  /^(mixamorig[:_]?)?(head|headtop_end|neck|jaw|eye|lefteye|righteye)/i;

export const MIXAMO_HEAD_MESH_PATTERN =
  /(head|face|hair|eyelash|eyebrow|teeth|tongue|beards?|helmet|hat|glasses|goggles|mask|neck)/i;

export const MIXAMO_BODY_MESH_PATTERN =
  /(body|torso|chest|jacket|vest|shirt|pants|trousers|legs|boots|shoes|belt|backpack|rig|ch\d+)/i;

export function resolveAnimStateFromClipName(clipName: string): CharacterAnimState | null {
  const normalized = clipName.trim().toLowerCase().replace(/[_-]+/g, ' ');
  if (!normalized) return null;

  const states = Object.keys(CHARACTER_ANIM_STATE_CONFIG) as CharacterAnimState[];
  for (let i = 0; i < states.length; i++) {
    const state = states[i];
    if (normalized === state.toLowerCase()) return state;
    const aliases = CHARACTER_ANIM_STATE_CONFIG[state].mixamoClipAliases;
    for (let j = 0; j < aliases.length; j++) {
      if (normalized === aliases[j] || normalized.includes(aliases[j])) {
        return state;
      }
    }
  }
  return null;
}
