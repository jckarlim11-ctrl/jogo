import * as THREE from 'three';

export type HumanAnimState = 'idle' | 'walk' | 'run' | 'aim' | 'fire' | 'reload' | 'dead';

export interface HumanBones {
  hips: THREE.Bone;
  spine: THREE.Bone;
  chest: THREE.Bone;
  neck: THREE.Bone;
  head: THREE.Bone;
  shoulderL: THREE.Bone;
  upperArmL: THREE.Bone;
  foreArmL: THREE.Bone;
  handL: THREE.Bone;
  shoulderR: THREE.Bone;
  upperArmR: THREE.Bone;
  foreArmR: THREE.Bone;
  handR: THREE.Bone;
  thighL: THREE.Bone;
  shinL: THREE.Bone;
  footL: THREE.Bone;
  thighR: THREE.Bone;
  shinR: THREE.Bone;
  footR: THREE.Bone;
}

export interface HumanAnimationController {
  mixer: THREE.AnimationMixer;
  skeleton: THREE.Skeleton;
  bones: HumanBones;
  actions: Record<HumanAnimState, THREE.AnimationAction>;
  currentState: HumanAnimState;
  setState: (state: HumanAnimState, fadeSec?: number) => void;
  update: (delta: number, speedFactor?: number) => void;
  dispose: () => void;
}

function eulerQuatArray(x: number, y: number, z: number): number[] {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'XYZ'));
  return [q.x, q.y, q.z, q.w];
}

function buildTrack(
  boneName: string,
  times: number[],
  poses: Array<[number, number, number]>
): THREE.QuaternionKeyframeTrack {
  const values: number[] = [];
  for (let i = 0; i < poses.length; i++) {
    const q = eulerQuatArray(poses[i][0], poses[i][1], poses[i][2]);
    values.push(q[0], q[1], q[2], q[3]);
  }
  return new THREE.QuaternionKeyframeTrack(`${boneName}.quaternion`, times, values);
}

/**
 * Creates a full 19-bone human tactical skeleton hierarchy rooted at `hips`.
 */
export function createHumanSkeleton(): {
  rootBone: THREE.Bone;
  bones: HumanBones;
  skeleton: THREE.Skeleton;
} {
  const makeBone = (name: string, x: number, y: number, z: number, parent?: THREE.Bone) => {
    const b = new THREE.Bone();
    b.name = name;
    b.position.set(x, y, z);
    if (parent) parent.add(b);
    return b;
  };

  const hips = makeBone('hips', 0, 0.92, 0);
  const spine = makeBone('spine', 0, 0.12, 0, hips);
  const chest = makeBone('chest', 0, 0.24, 0, spine);
  const neck = makeBone('neck', 0, 0.23, 0, chest);
  const head = makeBone('head', 0, 0.11, 0, neck);

  // Arms (facing +Z: +X is Left, -X is Right)
  const shoulderL = makeBone('shoulderL', 0.19, 0.17, 0, chest);
  const upperArmL = makeBone('upperArmL', 0.05, -0.02, 0, shoulderL);
  const foreArmL = makeBone('foreArmL', 0, -0.26, 0, upperArmL);
  const handL = makeBone('handL', 0, -0.24, 0, foreArmL);

  const shoulderR = makeBone('shoulderR', -0.19, 0.17, 0, chest);
  const upperArmR = makeBone('upperArmR', -0.05, -0.02, 0, shoulderR);
  const foreArmR = makeBone('foreArmR', 0, -0.26, 0, upperArmR);
  const handR = makeBone('handR', 0, -0.24, 0, foreArmR);

  // Legs (hips at 0.92m -> thigh 0.43m -> shin 0.40m -> foot/boot 0.07m = 0.02m clearance)
  const thighL = makeBone('thighL', 0.105, -0.02, 0, hips);
  const shinL = makeBone('shinL', 0, -0.43, 0, thighL);
  const footL = makeBone('footL', 0, -0.40, 0, shinL);

  const thighR = makeBone('thighR', -0.105, -0.02, 0, hips);
  const shinR = makeBone('shinR', 0, -0.43, 0, thighR);
  const footR = makeBone('footR', 0, -0.40, 0, shinR);

  const bones: HumanBones = {
    hips,
    spine,
    chest,
    neck,
    head,
    shoulderL,
    upperArmL,
    foreArmL,
    handL,
    shoulderR,
    upperArmR,
    foreArmR,
    handR,
    thighL,
    shinL,
    footL,
    thighR,
    shinR,
    footR,
  };

  const skeleton = new THREE.Skeleton(Object.values(bones));
  return { rootBone: hips, bones, skeleton };
}

/**
 * Builds keyframed THREE.AnimationClip sequences for all 7 FPS human states
 * and binds them to a THREE.AnimationMixer on the character's root group.
 */
export function createHumanAnimationController(
  root: THREE.Group,
  bones: HumanBones,
  skeleton: THREE.Skeleton
): HumanAnimationController {
  const mixer = new THREE.AnimationMixer(root);

  // 1. IDLE (tactical ready stance with subtle breathing & scan)
  const idleClip = new THREE.AnimationClip('idle', 2.4, [
    new THREE.VectorKeyframeTrack('hips.position', [0, 1.2, 2.4], [0, 0.915, 0, 0, 0.925, 0, 0, 0.915, 0]),
    buildTrack('hips', [0, 1.2, 2.4], [[0, -0.08, 0], [0, -0.06, 0], [0, -0.08, 0]]),
    buildTrack('chest', [0, 1.2, 2.4], [[0.03, 0.08, 0], [0.0, 0.06, 0], [0.03, 0.08, 0]]),
    buildTrack('head', [0, 0.8, 1.6, 2.4], [[0.02, 0.05, 0], [0, -0.1, 0], [0.02, 0.1, 0], [0.02, 0.05, 0]]),
    buildTrack('thighL', [0, 2.4], [[-0.08, 0, 0.03], [-0.08, 0, 0.03]]),
    buildTrack('shinL', [0, 2.4], [[0.14, 0, 0], [0.14, 0, 0]]),
    buildTrack('thighR', [0, 2.4], [[0.08, 0, -0.03], [0.08, 0, -0.03]]),
    buildTrack('shinR', [0, 2.4], [[0.1, 0, 0], [0.1, 0, 0]]),
    buildTrack('upperArmR', [0, 1.2, 2.4], [[-0.64, -0.1, -0.08], [-0.61, -0.1, -0.08], [-0.64, -0.1, -0.08]]),
    buildTrack('foreArmR', [0, 1.2, 2.4], [[-1.08, 0.12, 0.18], [-1.04, 0.12, 0.18], [-1.08, 0.12, 0.18]]),
    buildTrack('upperArmL', [0, 1.2, 2.4], [[-0.78, 0.25, -0.18], [-0.75, 0.25, -0.18], [-0.78, 0.25, -0.18]]),
    buildTrack('foreArmL', [0, 1.2, 2.4], [[-0.95, -0.2, -0.34], [-0.91, -0.2, -0.34], [-0.95, -0.2, -0.34]]),
  ]);

  // 2. WALK (0.8s cycle, articulated knee & ankle stride + counter-torque)
  const walkClip = new THREE.AnimationClip('walk', 0.8, [
    new THREE.VectorKeyframeTrack(
      'hips.position',
      [0, 0.2, 0.4, 0.6, 0.8],
      [0, 0.90, 0, 0, 0.935, 0, 0, 0.90, 0, 0, 0.935, 0, 0, 0.90, 0]
    ),
    buildTrack('hips', [0, 0.2, 0.4, 0.6, 0.8], [
      [0, 0.08, 0], [0, 0, 0], [0, -0.08, 0], [0, 0, 0], [0, 0.08, 0],
    ]),
    buildTrack('chest', [0, 0.2, 0.4, 0.6, 0.8], [
      [0.06, -0.07, 0], [0.05, 0, 0], [0.06, 0.07, 0], [0.05, 0, 0], [0.06, -0.07, 0],
    ]),
    buildTrack('thighL', [0, 0.2, 0.4, 0.6, 0.8], [
      [-0.45, 0, 0], [-0.05, 0, 0], [0.38, 0, 0], [0.05, 0, 0], [-0.45, 0, 0],
    ]),
    buildTrack('shinL', [0, 0.2, 0.4, 0.6, 0.8], [
      [0.18, 0, 0], [0.22, 0, 0], [0.16, 0, 0], [0.68, 0, 0], [0.18, 0, 0],
    ]),
    buildTrack('footL', [0, 0.2, 0.4, 0.6, 0.8], [
      [-0.12, 0, 0], [0, 0, 0], [0.22, 0, 0], [-0.15, 0, 0], [-0.12, 0, 0],
    ]),
    buildTrack('thighR', [0, 0.2, 0.4, 0.6, 0.8], [
      [0.38, 0, 0], [0.05, 0, 0], [-0.45, 0, 0], [-0.05, 0, 0], [0.38, 0, 0],
    ]),
    buildTrack('shinR', [0, 0.2, 0.4, 0.6, 0.8], [
      [0.16, 0, 0], [0.68, 0, 0], [0.18, 0, 0], [0.22, 0, 0], [0.16, 0, 0],
    ]),
    buildTrack('footR', [0, 0.2, 0.4, 0.6, 0.8], [
      [0.22, 0, 0], [-0.15, 0, 0], [-0.12, 0, 0], [0, 0, 0], [0.22, 0, 0],
    ]),
    buildTrack('upperArmR', [0, 0.4, 0.8], [
      [-0.6, -0.08, -0.08], [-0.68, -0.1, -0.08], [-0.6, -0.08, -0.08],
    ]),
    buildTrack('foreArmR', [0, 0.4, 0.8], [
      [-1.08, 0.1, 0.18], [-1.02, 0.12, 0.18], [-1.08, 0.1, 0.18],
    ]),
    buildTrack('upperArmL', [0, 0.4, 0.8], [
      [-0.82, 0.25, -0.18], [-0.74, 0.25, -0.18], [-0.82, 0.25, -0.18],
    ]),
    buildTrack('foreArmL', [0, 0.4, 0.8], [
      [-0.92, -0.2, -0.34], [-0.98, -0.2, -0.34], [-0.92, -0.2, -0.34],
    ]),
  ]);

  // 3. RUN (0.52s sprint cycle, torso lean, aggressive knee drive, low-ready rifle cradle)
  const runClip = new THREE.AnimationClip('run', 0.52, [
    new THREE.VectorKeyframeTrack(
      'hips.position',
      [0, 0.13, 0.26, 0.39, 0.52],
      [0, 0.87, 0, 0, 0.935, 0, 0, 0.87, 0, 0, 0.935, 0, 0, 0.87, 0]
    ),
    buildTrack('spine', [0, 0.52], [[0.14, 0, 0], [0.14, 0, 0]]),
    buildTrack('chest', [0, 0.13, 0.26, 0.39, 0.52], [
      [0.14, -0.12, 0], [0.12, 0, 0], [0.14, 0.12, 0], [0.12, 0, 0], [0.14, -0.12, 0],
    ]),
    buildTrack('thighL', [0, 0.13, 0.26, 0.39, 0.52], [
      [-0.75, 0, 0], [-0.08, 0, 0], [0.62, 0, 0], [-0.15, 0, 0], [-0.75, 0, 0],
    ]),
    buildTrack('shinL', [0, 0.13, 0.26, 0.39, 0.52], [
      [0.35, 0, 0], [0.28, 0, 0], [0.22, 0, 0], [1.15, 0, 0], [0.35, 0, 0],
    ]),
    buildTrack('thighR', [0, 0.13, 0.26, 0.39, 0.52], [
      [0.62, 0, 0], [-0.15, 0, 0], [-0.75, 0, 0], [-0.08, 0, 0], [0.62, 0, 0],
    ]),
    buildTrack('shinR', [0, 0.13, 0.26, 0.39, 0.52], [
      [0.22, 0, 0], [1.15, 0, 0], [0.35, 0, 0], [0.28, 0, 0], [0.22, 0, 0],
    ]),
    buildTrack('upperArmR', [0, 0.26, 0.52], [
      [-0.45, 0.22, -0.15], [-0.52, 0.28, -0.15], [-0.45, 0.22, -0.15],
    ]),
    buildTrack('foreArmR', [0, 0.26, 0.52], [
      [-1.32, 0.25, 0.45], [-1.25, 0.25, 0.45], [-1.32, 0.25, 0.45],
    ]),
    buildTrack('upperArmL', [0, 0.26, 0.52], [
      [-0.62, 0.35, -0.1], [-0.55, 0.3, -0.1], [-0.62, 0.35, -0.1],
    ]),
    buildTrack('foreArmL', [0, 0.26, 0.52], [
      [-1.25, -0.2, -0.45], [-1.3, -0.2, -0.45], [-1.25, -0.2, -0.45],
    ]),
  ]);

  // 4. AIM (shoulder squared, cheek weld, weapon raised to eye line)
  const aimClip = new THREE.AnimationClip('aim', 1.4, [
    new THREE.VectorKeyframeTrack('hips.position', [0, 1.4], [0, 0.905, 0, 0, 0.905, 0]),
    buildTrack('chest', [0, 0.7, 1.4], [[0.06, -0.14, 0], [0.07, -0.14, 0], [0.06, -0.14, 0]]),
    buildTrack('head', [0, 1.4], [[0.08, 0.12, -0.05], [0.08, 0.12, -0.05]]),
    buildTrack('thighL', [0, 1.4], [[-0.14, 0, 0.04], [-0.14, 0, 0.04]]),
    buildTrack('shinL', [0, 1.4], [[0.22, 0, 0], [0.22, 0, 0]]),
    buildTrack('thighR', [0, 1.4], [[0.14, 0, -0.04], [0.14, 0, -0.04]]),
    buildTrack('shinR', [0, 1.4], [[0.18, 0, 0], [0.18, 0, 0]]),
    buildTrack('upperArmR', [0, 1.4], [[-0.95, -0.06, -0.15], [-0.95, -0.06, -0.15]]),
    buildTrack('foreArmR', [0, 1.4], [[-0.85, 0.16, 0.22], [-0.85, 0.16, 0.22]]),
    buildTrack('upperArmL', [0, 1.4], [[-1.02, 0.34, -0.12], [-1.02, 0.34, -0.12]]),
    buildTrack('foreArmL', [0, 1.4], [[-0.78, -0.2, -0.35], [-0.78, -0.2, -0.35]]),
  ]);

  // 5. FIRE (sharp recoil kick & shoulder impulse)
  const fireClip = new THREE.AnimationClip('fire', 0.24, [
    buildTrack('chest', [0, 0.06, 0.24], [[0.04, -0.12, 0], [-0.08, -0.12, 0], [0.05, -0.12, 0]]),
    buildTrack('upperArmR', [0, 0.06, 0.24], [[-0.95, -0.06, -0.15], [-1.18, -0.06, -0.15], [-0.95, -0.06, -0.15]]),
    buildTrack('foreArmR', [0, 0.06, 0.24], [[-0.85, 0.16, 0.22], [-0.72, 0.16, 0.22], [-0.85, 0.16, 0.22]]),
    buildTrack('upperArmL', [0, 0.06, 0.24], [[-1.02, 0.34, -0.12], [-1.22, 0.34, -0.12], [-1.02, 0.34, -0.12]]),
  ]);

  // 6. RELOAD (1.4s magazine drop, reach to vest pouch, insert & rack)
  const reloadClip = new THREE.AnimationClip('reload', 1.4, [
    buildTrack('chest', [0, 0.35, 0.9, 1.4], [
      [0.05, 0.08, 0], [0.12, 0.18, -0.06], [0.1, 0.12, -0.04], [0.05, 0.08, 0],
    ]),
    buildTrack('head', [0, 0.35, 1.0, 1.4], [
      [0.02, 0, 0], [0.22, -0.1, 0], [0.18, -0.08, 0], [0.02, 0, 0],
    ]),
    buildTrack('upperArmR', [0, 0.4, 1.0, 1.4], [
      [-0.64, -0.1, -0.08], [-0.55, 0.15, -0.25], [-0.62, 0.1, -0.2], [-0.64, -0.1, -0.08],
    ]),
    buildTrack('foreArmR', [0, 0.4, 1.0, 1.4], [
      [-1.08, 0.12, 0.18], [-1.22, 0.2, 0.4], [-1.15, 0.15, 0.3], [-1.08, 0.12, 0.18],
    ]),
    buildTrack('upperArmL', [0, 0.35, 0.7, 1.05, 1.4], [
      [-0.78, 0.25, -0.18], [-0.32, 0.08, 0.12], [-0.72, 0.32, -0.22], [-0.88, 0.28, -0.15], [-0.78, 0.25, -0.18],
    ]),
    buildTrack('foreArmL', [0, 0.35, 0.7, 1.05, 1.4], [
      [-0.95, -0.2, -0.34], [-1.35, 0.1, 0.1], [-1.1, -0.2, -0.3], [-0.95, -0.2, -0.34], [-0.95, -0.2, -0.34],
    ]),
  ]);

  // 7. DEAD (0.55s skeletal collapse onto ground)
  const deadClip = new THREE.AnimationClip('dead', 0.55, [
    new THREE.VectorKeyframeTrack('hips.position', [0, 0.25, 0.55], [0, 0.92, 0, 0, 0.52, -0.18, 0, 0.18, -0.45]),
    buildTrack('hips', [0, 0.25, 0.55], [[0, 0, 0], [-0.65, 0.1, 0.08], [-1.48, 0.15, 0.12]]),
    buildTrack('spine', [0, 0.55], [[0, 0, 0], [-0.18, 0.05, 0]]),
    buildTrack('head', [0, 0.55], [[0, 0, 0], [0.35, 0.18, 0.1]]),
    buildTrack('thighL', [0, 0.25, 0.55], [[0, 0, 0], [-0.55, 0, 0.12], [0.15, 0, 0.18]]),
    buildTrack('shinL', [0, 0.25, 0.55], [[0, 0, 0], [1.05, 0, 0], [0.28, 0, 0]]),
    buildTrack('thighR', [0, 0.25, 0.55], [[0, 0, 0], [-0.45, 0, -0.12], [-0.1, 0, -0.16]]),
    buildTrack('shinR', [0, 0.25, 0.55], [[0, 0, 0], [0.95, 0, 0], [0.38, 0, 0]]),
    buildTrack('upperArmL', [0, 0.55], [[-0.78, 0.25, -0.18], [-0.25, 0.1, 0.58]]),
    buildTrack('upperArmR', [0, 0.55], [[-0.64, -0.1, -0.08], [-0.15, -0.1, -0.62]]),
  ]);

  const clips: Record<HumanAnimState, THREE.AnimationClip> = {
    idle: idleClip,
    walk: walkClip,
    run: runClip,
    aim: aimClip,
    fire: fireClip,
    reload: reloadClip,
    dead: deadClip,
  };

  const actions = {} as Record<HumanAnimState, THREE.AnimationAction>;
  (Object.keys(clips) as HumanAnimState[]).forEach((key) => {
    const action = mixer.clipAction(clips[key]);
    if (key === 'dead') {
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
    } else if (key === 'fire') {
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = false;
    }
    actions[key] = action;
  });

  let currentState: HumanAnimState = 'idle';
  actions.idle.play();

  const controller: HumanAnimationController = {
    mixer,
    skeleton,
    bones,
    actions,
    currentState,
    setState: (nextState: HumanAnimState, fadeSec = 0.16) => {
      if (nextState === 'fire') {
        const fireAct = actions.fire;
        fireAct.reset();
        fireAct.setEffectiveWeight(1);
        fireAct.play();
        return;
      }
      if (controller.currentState === nextState) return;
      const prev = actions[controller.currentState];
      const next = actions[nextState];
      next.reset();
      next.enabled = true;
      next.setEffectiveTimeScale(1);
      next.setEffectiveWeight(1);
      if (nextState === 'dead') {
        prev.fadeOut(0.12);
        next.play();
      } else {
        next.crossFadeFrom(prev, fadeSec, true).play();
      }
      controller.currentState = nextState;
    },
    update: (delta: number, speedFactor = 1) => {
      const active = actions[controller.currentState];
      if (controller.currentState === 'walk' || controller.currentState === 'run') {
        active.setEffectiveTimeScale(THREE.MathUtils.clamp(speedFactor, 0.65, 1.55));
      } else {
        active.setEffectiveTimeScale(1);
      }
      mixer.update(delta);
    },
    dispose: () => {
      mixer.stopAllAction();
      mixer.uncacheRoot(root);
    },
  };

  return controller;
}

/**
 * Generates paired procedural ripstop camo albedo + normal canvas textures for character uniforms.
 */
export function createUniformTextures(
  baseHex: string,
  patternHexA: string,
  patternHexB: string
): { map: THREE.CanvasTexture | null; normalMap: THREE.CanvasTexture | null } {
  if (typeof document === 'undefined') return { map: null, normalMap: null };

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { map: null, normalMap: null };

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  // Ripstop micro-weave
  ctx.strokeStyle = 'rgba(255,255,255,0.045)';
  ctx.lineWidth = 1;
  for (let i = 0; i < size; i += 8) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  let seed = (baseHex.charCodeAt(1) * 37 + patternHexA.charCodeAt(1) * 13) >>> 0;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < 42; i++) {
    ctx.fillStyle = i % 2 === 0 ? patternHexA : patternHexB;
    ctx.globalAlpha = 0.28 + rand() * 0.24;
    const x = rand() * (size - 24);
    const y = rand() * (size - 24);
    const w = 14 + rand() * 38;
    const h = 10 + rand() * 28;
    ctx.fillRect(x, y, w, h);
  }
  ctx.globalAlpha = 1;

  // Fabric weave normal heightfield
  const nCanvas = document.createElement('canvas');
  nCanvas.width = size;
  nCanvas.height = size;
  const nCtx = nCanvas.getContext('2d')!;
  const img = nCtx.createImageData(size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const nx = Math.sin(x * 0.78) * 18;
      const ny = Math.sin(y * 0.78) * 18;
      d[idx] = 128 + nx;
      d[idx + 1] = 128 + ny;
      d[idx + 2] = 248;
      d[idx + 3] = 255;
    }
  }
  nCtx.putImageData(img, 0, 0);

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);

  const normalMap = new THREE.CanvasTexture(nCanvas);
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.set(4, 4);

  return { map, normalMap };
}
