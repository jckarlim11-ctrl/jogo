import * as THREE from 'three';
import type {
  CharacterAnimState,
  SkeletonCompatibilityReport,
  SkeletonProfile,
} from './types';

const ESSENTIAL_HUMANOID_KEYS = [
  'hips',
  'spine',
  'head',
  'leftarm',
  'rightarm',
  'leftupleg',
  'rightupleg',
] as const;

const MIN_COMPATIBLE_TRACK_RATIO = 0.6;

/**
 * Normalizes Mixamo bone names (e.g. `mixamorig:LeftArm`, `mixamorigLeftArm`, `mixamorig1:LeftArm`,
 * `LeftArm`) into a consistent comparison key (`leftarm`).
 */
export function normalizeMixamoBoneName(name: string): string {
  return name
    .trim()
    .replace(/^mixamorig\d*[:_]?/i, '')
    .replace(/[^a-z0-9]/gi, '')
    .toLowerCase();
}

function parseTrackNodeAndProperty(trackName: string): {
  nodeName: string;
  propertyPath: string;
} | null {
  const dotIdx = trackName.indexOf('.');
  if (dotIdx <= 0) return null;
  return {
    nodeName: trackName.slice(0, dotIdx),
    propertyPath: trackName.slice(dotIdx),
  };
}

export function inspectCharacterSkeleton(root: THREE.Object3D): SkeletonProfile {
  const exactBoneNames = new Set<string>();
  const normalizedToExactBone = new Map<string, string>();
  const boneParentMap = new Map<string, string | null>();
  let skinnedMeshCount = 0;
  let rootBoneName: string | null = null;

  const registerBone = (bone: THREE.Bone) => {
    if (!bone.name) return;
    exactBoneNames.add(bone.name);
    const norm = normalizeMixamoBoneName(bone.name);
    if (norm && !normalizedToExactBone.has(norm)) {
      normalizedToExactBone.set(norm, bone.name);
    }
    const parentBone = bone.parent instanceof THREE.Bone ? bone.parent.name : null;
    boneParentMap.set(bone.name, parentBone);
    if (parentBone === null && rootBoneName === null) {
      rootBoneName = bone.name;
    }
  };

  root.traverse((obj) => {
    if (obj instanceof THREE.Bone) {
      registerBone(obj);
    }
    if (obj instanceof THREE.SkinnedMesh) {
      skinnedMeshCount += 1;
      if (obj.skeleton?.bones) {
        for (let i = 0; i < obj.skeleton.bones.length; i++) {
          registerBone(obj.skeleton.bones[i]);
        }
      }
    }
  });

  if (!rootBoneName && exactBoneNames.size > 0) {
    rootBoneName = exactBoneNames.values().next().value ?? null;
  }

  let essentialMatches = 0;
  for (let i = 0; i < ESSENTIAL_HUMANOID_KEYS.length; i++) {
    if (normalizedToExactBone.has(ESSENTIAL_HUMANOID_KEYS[i])) {
      essentialMatches += 1;
    }
  }

  return {
    boneCount: exactBoneNames.size,
    skinnedMeshCount,
    hasSkinnedMesh: skinnedMeshCount > 0,
    isHumanoidRig: essentialMatches >= 4,
    rootBoneName,
    exactBoneNames,
    normalizedToExactBone,
    boneParentMap,
  };
}

function resolveTargetBoneName(
  targetProfile: SkeletonProfile,
  sourceNodeName: string
): { targetBoneName: string; remapped: boolean } | null {
  if (targetProfile.exactBoneNames.has(sourceNodeName)) {
    return { targetBoneName: sourceNodeName, remapped: false };
  }
  const normalized = normalizeMixamoBoneName(sourceNodeName);
  if (!normalized) return null;
  const mapped = targetProfile.normalizedToExactBone.get(normalized);
  if (mapped) {
    return { targetBoneName: mapped, remapped: mapped !== sourceNodeName };
  }
  return null;
}

/**
 * Verifies whether an animation FBX (root bones + AnimationClip tracks) is structurally
 * compatible with the main character skeleton before registering or playing it.
 */
export function verifyAnimationSkeletonCompatibility(
  targetProfile: SkeletonProfile,
  animRoot: THREE.Object3D | null,
  clip: THREE.AnimationClip | null,
  state: CharacterAnimState
): SkeletonCompatibilityReport {
  if (targetProfile.boneCount === 0) {
    return {
      state,
      compatible: false,
      targetBoneCount: 0,
      sourceBoneCount: 0,
      matchedBoneCount: 0,
      matchedTrackCount: 0,
      totalTrackCount: clip?.tracks.length ?? 0,
      remappedTrackCount: 0,
      matchRatio: 0,
      missingEssentialBones: [...ESSENTIAL_HUMANOID_KEYS],
      unmatchedTrackBones: [],
      reason: 'O modelo principal não possui ossos (Skeleton) válidos.',
    };
  }

  if (!clip || clip.tracks.length === 0) {
    return {
      state,
      compatible: false,
      targetBoneCount: targetProfile.boneCount,
      sourceBoneCount: 0,
      matchedBoneCount: 0,
      matchedTrackCount: 0,
      totalTrackCount: 0,
      remappedTrackCount: 0,
      matchRatio: 0,
      missingEssentialBones: [],
      unmatchedTrackBones: [],
      reason: `O arquivo de animação (${state}) não contém AnimationClip com tracks válidos.`,
    };
  }

  let sourceBoneCount = 0;
  let matchedBoneCount = 0;
  const sourceNormalizedBones = new Set<string>();

  if (animRoot) {
    animRoot.traverse((obj) => {
      if (obj instanceof THREE.Bone && obj.name) {
        sourceBoneCount += 1;
        const norm = normalizeMixamoBoneName(obj.name);
        if (norm) sourceNormalizedBones.add(norm);
        if (resolveTargetBoneName(targetProfile, obj.name)) {
          matchedBoneCount += 1;
        }
      }
    });
  }

  const missingEssentialBones: string[] = [];
  if (targetProfile.isHumanoidRig && sourceBoneCount > 0) {
    for (let i = 0; i < ESSENTIAL_HUMANOID_KEYS.length; i++) {
      const key = ESSENTIAL_HUMANOID_KEYS[i];
      if (
        targetProfile.normalizedToExactBone.has(key) &&
        !sourceNormalizedBones.has(key)
      ) {
        missingEssentialBones.push(key);
      }
    }
  }

  let matchedTrackCount = 0;
  let remappedTrackCount = 0;
  const unmatchedTrackBonesSet = new Set<string>();
  const matchedTrackNormSet = new Set<string>();

  for (let i = 0; i < clip.tracks.length; i++) {
    const parsed = parseTrackNodeAndProperty(clip.tracks[i].name);
    if (!parsed) continue;
    const resolved = resolveTargetBoneName(targetProfile, parsed.nodeName);
    if (resolved) {
      matchedTrackCount += 1;
      if (resolved.remapped) remappedTrackCount += 1;
      const norm = normalizeMixamoBoneName(resolved.targetBoneName);
      if (norm) matchedTrackNormSet.add(norm);
    } else {
      unmatchedTrackBonesSet.add(parsed.nodeName);
    }
  }

  const totalTrackCount = clip.tracks.length;
  const matchRatio = totalTrackCount > 0 ? matchedTrackCount / totalTrackCount : 0;

  // Reject if no tracks match or ratio is too low, or if a humanoid rig lacks hips entirely
  const lacksHips =
    targetProfile.isHumanoidRig &&
    targetProfile.normalizedToExactBone.has('hips') &&
    sourceBoneCount > 0 &&
    !sourceNormalizedBones.has('hips') &&
    !matchedTrackNormSet.has('hips');

  const compatible =
    matchedTrackCount > 0 &&
    matchRatio >= MIN_COMPATIBLE_TRACK_RATIO &&
    !lacksHips;

  let reason = 'Esqueleto compatível.';
  if (!compatible) {
    if (matchedTrackCount === 0) {
      reason = `Nenhum osso da animação (${state}) corresponde ao esqueleto principal.`;
    } else if (lacksHips) {
      reason = `Animação (${state}) incompatível: osso raiz Hips ausente no esqueleto de origem.`;
    } else {
      reason = `Compatibilidade insuficiente (${Math.round(matchRatio * 100)}% dos tracks correspondem ao esqueleto principal).`;
    }
  } else if (remappedTrackCount > 0) {
    reason = `Esqueleto compatível (${remappedTrackCount} tracks remapeados para o esqueleto principal).`;
  }

  return {
    state,
    compatible,
    targetBoneCount: targetProfile.boneCount,
    sourceBoneCount,
    matchedBoneCount,
    matchedTrackCount,
    totalTrackCount,
    remappedTrackCount,
    matchRatio,
    missingEssentialBones,
    unmatchedTrackBones: Array.from(unmatchedTrackBonesSet),
    reason,
  };
}

/**
 * Verifies skeleton compatibility first and, if compatible, rebinds all KeyframeTracks
 * onto the exact bone names of the main character skeleton.
 */
export function rebindClipToTargetSkeleton(
  targetProfile: SkeletonProfile,
  clip: THREE.AnimationClip,
  state: CharacterAnimState,
  animRoot: THREE.Object3D | null = null
): { clip: THREE.AnimationClip | null; report: SkeletonCompatibilityReport } {
  const report = verifyAnimationSkeletonCompatibility(
    targetProfile,
    animRoot,
    clip,
    state
  );

  if (!report.compatible) {
    return { clip: null, report };
  }

  const reboundTracks: THREE.KeyframeTrack[] = [];
  for (let i = 0; i < clip.tracks.length; i++) {
    const srcTrack = clip.tracks[i];
    const parsed = parseTrackNodeAndProperty(srcTrack.name);
    if (!parsed) continue;
    const resolved = resolveTargetBoneName(targetProfile, parsed.nodeName);
    if (!resolved) continue;

    const clonedTrack = srcTrack.clone();
    const safeBoneName = THREE.PropertyBinding.sanitizeNodeName(resolved.targetBoneName);
    clonedTrack.name = `${safeBoneName}${parsed.propertyPath}`;
    reboundTracks.push(clonedTrack);
  }

  if (reboundTracks.length === 0) {
    return {
      clip: null,
      report: {
        ...report,
        compatible: false,
        reason: `Nenhum track válido pôde ser vinculado ao esqueleto principal (${state}).`,
      },
    };
  }

  const reboundClip = new THREE.AnimationClip(state, clip.duration, reboundTracks, clip.blendMode);
  return { clip: reboundClip, report };
}
