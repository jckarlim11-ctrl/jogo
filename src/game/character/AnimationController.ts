import * as THREE from 'three';
import { CHARACTER_ANIM_STATE_CONFIG } from './mixamoRegistry';
import {
  CHARACTER_ANIM_STATES,
  type AnimationControllerOptions,
  type CharacterAnimState,
  type PlayerAnimationInput,
} from './types';

interface FinishedEventPayload {
  action: THREE.AnimationAction;
  direction: number;
}

export class AnimationController {
  private readonly root: THREE.Object3D;
  private readonly mixer: THREE.AnimationMixer;
  private readonly actions = new Map<CharacterAnimState, THREE.AnimationAction>();
  private readonly clips = new Map<CharacterAnimState, THREE.AnimationClip>();
  private readonly defaultFadeDuration: number;

  private currentState: CharacterAnimState;
  private activeAction: THREE.AnimationAction | null = null;
  private desiredLocomotionState: CharacterAnimState = 'IDLE';
  private activeOneShotState: CharacterAnimState | null = null;
  private locomotionTimeScale = 1.0;

  constructor(
    root: THREE.Object3D,
    initialClips: Partial<Record<CharacterAnimState, THREE.AnimationClip>> = {},
    options: AnimationControllerOptions = {}
  ) {
    this.root = root;
    this.mixer = new THREE.AnimationMixer(root);
    this.defaultFadeDuration = options.defaultFadeDuration ?? 0.18;
    this.currentState = options.initialState ?? 'IDLE';

    this.registerClips(initialClips);
    this.mixer.addEventListener('finished', this.onActionFinished);

    const startAction = this.actions.get(this.currentState) ?? null;
    if (startAction) {
      startAction.reset().setEffectiveWeight(1).play();
      this.activeAction = startAction;
    }
  }

  public getMixer(): THREE.AnimationMixer {
    return this.mixer;
  }

  public getRoot(): THREE.Object3D {
    return this.root;
  }

  public getCurrentState(): CharacterAnimState {
    return this.currentState;
  }

  public getAction(state: CharacterAnimState): THREE.AnimationAction | null {
    return this.actions.get(state) ?? null;
  }

  public hasState(state: CharacterAnimState): boolean {
    return this.actions.has(state);
  }

  public getRegisteredStates(): CharacterAnimState[] {
    return CHARACTER_ANIM_STATES.filter((state) => this.actions.has(state));
  }

  public registerClip(state: CharacterAnimState, clip: THREE.AnimationClip): THREE.AnimationAction {
    const existingAction = this.actions.get(state);
    if (existingAction) {
      if (this.activeAction === existingAction) {
        this.activeAction = null;
      }
      existingAction.stop();
      this.mixer.uncacheAction(existingAction.getClip(), this.root);
    }

    const meta = CHARACTER_ANIM_STATE_CONFIG[state];
    const cloned = clip.clone();
    cloned.name = state;

    const action = this.mixer.clipAction(cloned);
    action.setLoop(meta.loop, meta.oneShot ? 1 : Infinity);
    action.clampWhenFinished = meta.clampWhenFinished;

    this.clips.set(state, cloned);
    this.actions.set(state, action);

    if (state === this.currentState && !action.isRunning()) {
      action.reset().setEffectiveWeight(1).play();
      this.activeAction = action;
    }

    return action;
  }

  public registerClips(
    clipsMap: Partial<Record<CharacterAnimState, THREE.AnimationClip>>
  ): void {
    for (let i = 0; i < CHARACTER_ANIM_STATES.length; i++) {
      const state = CHARACTER_ANIM_STATES[i];
      const clip = clipsMap[state];
      if (clip) {
        this.registerClip(state, clip);
      }
    }
  }

  /**
   * Smoothly transitions from the active AnimationAction to `nextState` using `crossFadeTo`.
   */
  public transitionTo(
    nextState: CharacterAnimState,
    fadeDuration?: number,
    options: { forceRestart?: boolean; timeScale?: number; warp?: boolean } = {}
  ): boolean {
    const forceRestart = options.forceRestart ?? false;
    const targetAction = this.actions.get(nextState) ?? null;
    const prevState = this.currentState;

    if (prevState === nextState && !forceRestart) {
      if (targetAction && options.timeScale !== undefined) {
        targetAction.setEffectiveTimeScale(options.timeScale);
      }
      return false;
    }

    this.currentState = nextState;

    const meta = CHARACTER_ANIM_STATE_CONFIG[nextState];
    if (meta.oneShot && targetAction) {
      this.activeOneShotState = nextState;
    } else if (!meta.oneShot) {
      this.activeOneShotState = null;
    }

    if (!targetAction) {
      return false;
    }

    const duration =
      fadeDuration ?? meta.defaultFadeSec ?? this.defaultFadeDuration;
    const timeScale = options.timeScale ?? 1.0;
    const warp = options.warp ?? !meta.oneShot;
    const fromAction = this.activeAction;

    if (fromAction && fromAction !== targetAction && fromAction.isRunning()) {
      targetAction.reset();
      targetAction.enabled = true;
      targetAction.setEffectiveTimeScale(timeScale);
      targetAction.setEffectiveWeight(1);
      targetAction.play();
      fromAction.crossFadeTo(targetAction, duration, warp);
    } else if (fromAction === targetAction && forceRestart) {
      targetAction.reset();
      targetAction.enabled = true;
      targetAction.setEffectiveTimeScale(timeScale);
      targetAction.setEffectiveWeight(1);
      targetAction.play();
    } else if (fromAction !== targetAction) {
      targetAction.reset();
      targetAction.enabled = true;
      targetAction.setEffectiveTimeScale(timeScale);
      targetAction.setEffectiveWeight(1);
      targetAction.fadeIn(duration);
      targetAction.play();
    }

    this.activeAction = targetAction;
    return true;
  }

  /**
   * Triggers a one-shot SHOOT animation, cross-fading smoothly and returning to
   * locomotion/aiming on completion.
   */
  public triggerShoot(fadeDuration = CHARACTER_ANIM_STATE_CONFIG.SHOOT.defaultFadeSec): void {
    if (this.currentState === 'DEATH') return;
    this.transitionTo('SHOOT', fadeDuration, { forceRestart: true, warp: false });
  }

  /**
   * Triggers a one-shot RELOAD animation. Optional targetDuration scales playback speed
   * to match the weapon's reload timer.
   */
  public triggerReload(
    targetDurationSec?: number,
    fadeDuration = CHARACTER_ANIM_STATE_CONFIG.RELOAD.defaultFadeSec
  ): void {
    if (this.currentState === 'DEATH') return;
    let timeScale = 1.0;
    const clip = this.clips.get('RELOAD');
    if (clip && targetDurationSec && targetDurationSec > 0.05 && clip.duration > 0.05) {
      timeScale = clip.duration / targetDurationSec;
    }
    this.transitionTo('RELOAD', fadeDuration, {
      forceRestart: true,
      timeScale,
      warp: false,
    });
  }

  public triggerDeath(fadeDuration = CHARACTER_ANIM_STATE_CONFIG.DEATH.defaultFadeSec): void {
    this.transitionTo('DEATH', fadeDuration, { forceRestart: true, warp: false });
  }

  public triggerRespawn(fadeDuration = 0.15): void {
    this.activeOneShotState = null;
    this.desiredLocomotionState = 'IDLE';
    this.transitionTo('IDLE', fadeDuration, { forceRestart: true, warp: false });
  }

  private resolveAvailableLocomotionState(
    wanted: CharacterAnimState,
    isMoving: boolean
  ): CharacterAnimState {
    if (this.hasState(wanted)) return wanted;
    if (wanted === 'RUN') {
      if (this.hasState('WALK')) return 'WALK';
      return 'IDLE';
    }
    if (wanted === 'AIM') {
      if (isMoving && this.hasState('WALK')) return 'WALK';
      return 'IDLE';
    }
    if (wanted === 'WALK') {
      return 'IDLE';
    }
    return 'IDLE';
  }

  /**
   * Derives the appropriate animation state from unified keyboard + mobile joystick inputs
   * and smoothly transitions via `crossFadeTo`.
   */
  public syncFromPlayerInput(input: PlayerAnimationInput): CharacterAnimState {
    if (!input.isAlive) {
      if (this.currentState !== 'DEATH' && this.hasState('DEATH')) {
        this.triggerDeath();
      }
      return this.currentState;
    }

    const moveMag = Math.min(1, Math.hypot(input.moveX, input.moveY));
    const isMoving = moveMag > 0.08;

    let wantedLocomotion: CharacterAnimState = 'IDLE';
    if (input.isAiming) {
      wantedLocomotion = isMoving && !this.hasState('AIM') ? 'WALK' : 'AIM';
    } else if (isMoving && input.isSprinting) {
      wantedLocomotion = 'RUN';
    } else if (isMoving) {
      wantedLocomotion = 'WALK';
    }

    const baseState = this.resolveAvailableLocomotionState(wantedLocomotion, isMoving);
    this.desiredLocomotionState = baseState;
    this.locomotionTimeScale =
      baseState === 'WALK'
        ? THREE.MathUtils.clamp(0.65 + moveMag * 0.5, 0.65, 1.15)
        : baseState === 'RUN'
          ? THREE.MathUtils.clamp(0.85 + moveMag * 0.25, 0.85, 1.1)
          : 1.0;

    if (input.isReloading && this.hasState('RELOAD')) {
      if (this.currentState !== 'RELOAD') {
        this.triggerReload();
      }
      return this.currentState;
    }

    if (input.isShooting && this.hasState('SHOOT') && this.activeOneShotState !== 'SHOOT') {
      this.triggerShoot();
      return this.currentState;
    }

    // Do not interrupt active one-shot SHOOT/RELOAD until finished (unless dead)
    if (this.activeOneShotState === 'SHOOT' || this.activeOneShotState === 'RELOAD') {
      return this.currentState;
    }

    if (this.currentState !== baseState) {
      this.transitionTo(baseState, undefined, { timeScale: this.locomotionTimeScale });
    } else {
      const currentAction = this.actions.get(this.currentState);
      if (currentAction && (baseState === 'WALK' || baseState === 'RUN')) {
        currentAction.setEffectiveTimeScale(this.locomotionTimeScale);
      }
    }

    return this.currentState;
  }

  public update(delta: number): void {
    if (delta <= 0) return;
    this.mixer.update(delta);
  }

  private onActionFinished = (event: FinishedEventPayload): void => {
    const finishedAction = event.action;
    if (this.activeOneShotState === 'DEATH') {
      return;
    }

    const shootAction = this.actions.get('SHOOT');
    const reloadAction = this.actions.get('RELOAD');

    if (finishedAction === shootAction || finishedAction === reloadAction) {
      this.activeOneShotState = null;
      this.transitionTo(this.desiredLocomotionState, 0.14, {
        timeScale: this.locomotionTimeScale,
      });
    }
  };

  public dispose(): void {
    this.mixer.removeEventListener('finished', this.onActionFinished);
    this.mixer.stopAllAction();
    this.actions.forEach((action) => {
      this.mixer.uncacheAction(action.getClip(), this.root);
    });
    this.mixer.uncacheRoot(this.root);
    this.activeAction = null;
    this.actions.clear();
    this.clips.clear();
  }
}
