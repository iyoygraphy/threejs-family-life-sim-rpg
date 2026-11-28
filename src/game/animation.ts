import * as THREE from 'three';
import type { CatRig, HumanoidRig } from './builders/charactersAndVehicles';
import type { CatRoutineState } from './types';

export interface ActorAnimState {
  phase: number;
  speed: number;
  basePelvisY: number;
  lastYaw?: number;
  turnRate?: number;
  blinkTimer?: number;
}

export type HumanoidPoseMode =
  | 'idle'
  | 'walk'
  | 'sit_tv'
  | 'eat_tv'
  | 'sleep'
  | 'cook'
  | 'pray'
  | 'drive'
  | 'slide'
  | 'swing'
  | 'wave';

/**
 * Shortest-arc exponential angle damping so headings never snap or flip across ±PI.
 */
export function dampAngle(current: number, target: number, lambda: number, dt: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const factor = 1 - Math.exp(-lambda * dt);
  return current + diff * factor;
}

export interface HumanoidPoseOptions {
  dt: number;
  elapsed: number;
  rawSpeed: number;
  maxSpeed: number;
  mode: HumanoidPoseMode;
  carryingCat?: boolean;
  holdingHandSide?: 'left' | 'right' | null;
  isToddler?: boolean;
  seedOffset?: number;
  headingYaw?: number;
  swingAngle?: number;
}

/**
 * Natural Rockstar/Euphoria-inspired procedural full-body locomotion animator:
 * - Momentum-damped speed & banking lean into turns (head anticipates turn before hips)
 * - Double-peak realistic knee curve (swing lift + soft heel-strike weight absorption)
 * - Heel-strike -> flat-foot -> toe-off ankle roll (zero skating/floating feet!)
 * - Asymmetric idle weight-shifting, natural chest breathing, periodic eye blinks
 * - Dynamic steering wheel turn when driving, realistic dining/cooking/praying gestures
 */
export function updateHumanoidPose(
  rig: HumanoidRig,
  state: ActorAnimState,
  opts: HumanoidPoseOptions,
): void {
  const {
    dt,
    elapsed,
    rawSpeed,
    maxSpeed,
    mode,
    carryingCat = false,
    holdingHandSide = null,
    isToddler = false,
    seedOffset = 0,
    headingYaw,
    swingAngle = 0,
  } = opts;

  const t = elapsed + seedOffset;

  // Track angular turn velocity for natural GTA-style banking lean & head look-ahead
  const currentYaw = headingYaw ?? rig.root.rotation.y;
  if (state.lastYaw === undefined) {
    state.lastYaw = currentYaw;
    state.turnRate = 0;
  }
  let yawDelta = currentYaw - state.lastYaw;
  while (yawDelta > Math.PI) yawDelta -= Math.PI * 2;
  while (yawDelta < -Math.PI) yawDelta += Math.PI * 2;
  state.lastYaw = currentYaw;
  const rawTurnRate = dt > 0.001 ? THREE.MathUtils.clamp(yawDelta / dt, -5, 5) : 0;
  state.turnRate = THREE.MathUtils.damp(state.turnRate ?? 0, rawTurnRate, 7.5, dt);
  const turnRate = state.turnRate;

  // Smooth acceleration / deceleration so footsteps start and settle with real body mass
  state.speed = THREE.MathUtils.damp(state.speed, rawSpeed, 8.2, dt);
  const gait = THREE.MathUtils.clamp(state.speed / Math.max(0.1, maxSpeed), 0, 1);

  if (state.speed > 0.03) {
    // Realistic stride cadence scaling softly with speed
    const strideFreq = isToddler ? 4.4 : 3.55;
    state.phase += state.speed * strideFreq * dt;
  }

  // Target joint angles
  let pelvisY = state.basePelvisY;
  let pelvisX = 0;
  let pelvisRoll = 0;
  let pelvisYaw = 0;
  let bodyPitch = 0;
  let bodyRoll = 0;
  let torsoPitch = 0;
  let torsoYaw = 0;
  let torsoRoll = 0;
  let headPitch = 0;
  let headYaw = 0;
  let headRoll = 0;

  let lLegX = 0;
  let rLegX = 0;
  let lKneeX = 0;
  let rKneeX = 0;
  let lAnkleX = 0;
  let rAnkleX = 0;

  let lArmX = 0;
  let rArmX = 0;
  let lArmZ = -0.075;
  let rArmZ = 0.075;
  let lElbowX = -0.14;
  let rElbowX = -0.14;
  let rElbowZ = 0;

  if (mode === 'sleep') {
    bodyPitch = -Math.PI / 2;
    // Gentle forward head pitch so back of skull rests cleanly ON TOP of the raised pillow
    headPitch = 0.14;
    headRoll = 0.09;
    // Relaxed arms resting naturally FLAT beside hips on top of the mattress (never sticking up to the ceiling!)
    lArmX = 0.03;
    rArmX = 0.03;
    lArmZ = -0.11;
    rArmZ = 0.11;
    lElbowX = -0.06;
    rElbowX = -0.06;
    torsoPitch = Math.sin(t * 1.15) * 0.01;
  } else if (mode === 'slide') {
    bodyPitch = -0.24;
    lLegX = -0.88;
    rLegX = -0.88;
    lKneeX = 0.34;
    rKneeX = 0.34;
    lAnkleX = 0.25;
    rAnkleX = 0.25;
    lArmX = -2.1;
    rArmX = -2.1;
    lArmZ = -0.36;
    rArmZ = 0.36;
    lElbowX = -0.28;
    rElbowX = -0.28;
  } else if (mode === 'drive') {
    pelvisY = state.basePelvisY - (isToddler ? 0.08 : 0.2);
    lLegX = -1.12;
    rLegX = -1.12;
    lKneeX = 0.88;
    rKneeX = 0.88;
    const steer = THREE.MathUtils.clamp(turnRate * 0.16, -0.35, 0.35);
    lArmX = -0.92 + steer * 0.4;
    rArmX = -0.92 - steer * 0.4;
    lElbowX = -0.36;
    rElbowX = -0.36;
    bodyRoll = -steer * 0.22;
    headYaw = THREE.MathUtils.clamp(turnRate * 0.24, -0.38, 0.38) + Math.sin(t * 1.2) * 0.06;
  } else if (mode === 'swing') {
    // Sit flush on the swing seat (pelvis right at seat top!) and tilt body parallel to the ropes
    pelvisY = 0.05;
    bodyPitch = swingAngle;
    // Negative swingAngle swings FORWARD (+Z): extend legs forward & raise knees joyfully!
    const forwardKick = -swingAngle;
    lLegX = -1.22 - forwardKick * 0.42;
    rLegX = -1.22 - forwardKick * 0.42;
    lKneeX = THREE.MathUtils.clamp(0.76 - forwardKick * 0.72, 0.14, 1.35);
    rKneeX = THREE.MathUtils.clamp(0.76 - forwardKick * 0.72, 0.14, 1.35);
    lAnkleX = 0.2;
    rAnkleX = 0.2;
    // Both arms reach forward and outward to grip the two swing ropes cleanly
    lArmX = -1.08;
    rArmX = -1.08;
    lArmZ = -0.28;
    rArmZ = 0.28;
    lElbowX = -0.78;
    rElbowX = -0.78;
    headPitch = THREE.MathUtils.clamp(-swingAngle * 0.35, -0.22, 0.22);
    headYaw = Math.sin(t * 1.4) * 0.08;
  } else if (mode === 'sit_tv' || mode === 'eat_tv') {
    pelvisY = state.basePelvisY - (isToddler ? 0.14 : 0.34);
    lLegX = -1.28;
    rLegX = -1.28;
    lKneeX = 1.14;
    rKneeX = 1.14;
    lAnkleX = 0.18;
    rAnkleX = 0.18;
    torsoPitch = mode === 'eat_tv' ? 0.14 + Math.sin(t * 2.1) * 0.035 : 0.04 + Math.sin(t * 1.5) * 0.012;
    headYaw = Math.sin(t * 0.85) * 0.14;
    headPitch = mode === 'eat_tv' ? 0.07 + Math.sin(t * 2.5) * 0.065 : Math.sin(t * 1.1) * 0.035;
    if (mode === 'eat_tv') {
      const scoop = Math.pow(Math.max(0, Math.sin(t * 2.4)), 1.3);
      rArmX = -0.56 - scoop * 0.46;
      rArmZ = 0.13 - scoop * 0.22;
      rElbowX = -0.54 - scoop * 0.96;
      lArmX = -0.4;
      lElbowX = -0.52;
    } else {
      lArmX = -0.3;
      rArmX = -0.32;
      lElbowX = -0.58;
      rElbowX = -0.55;
    }
  } else if (mode === 'cook') {
    torsoPitch = 0.1 + Math.sin(t * 2.2) * 0.02;
    lArmX = -0.68;
    lElbowX = -0.65;
    rArmX = -0.78 + Math.sin(t * 5.8) * 0.17;
    rArmZ = 0.11 + Math.cos(t * 5.8) * 0.09;
    rElbowX = -0.75 + Math.sin(t * 5.8 + 0.6) * 0.19;
    headPitch = 0.16 + Math.sin(t * 1.8) * 0.03;
  } else if (mode === 'pray') {
    const cycle = Math.sin(t * 0.65);
    const bow = cycle > 0.25 ? (cycle - 0.25) / 0.75 : 0;
    torsoPitch = bow * 0.68;
    lArmX = -0.45 - bow * 0.35;
    rArmX = -0.45 - bow * 0.35;
    lElbowX = -0.95 + bow * 0.55;
    rElbowX = -0.95 + bow * 0.55;
    headPitch = 0.15 + bow * 0.15;
  } else if (mode === 'wave') {
    pelvisY = state.basePelvisY + Math.sin(t * 2.4) * 0.01;
    pelvisX = Math.sin(t * 1.1) * 0.012;
    rArmZ = 2.42;
    rArmX = -0.2;
    rElbowZ = Math.sin(t * 5.8) * 0.32;
    rElbowX = -0.26;
    lArmZ = -0.12;
    lElbowX = -0.18;
    headRoll = Math.sin(t * 1.9) * 0.06;
    headYaw = Math.sin(t * 1.1) * 0.08;
  } else {
    // === GTA-STYLE NATURAL HUMAN LOCOMOTION + ASYMMETRIC IDLE WEIGHT SHIFT ===
    const sinP = Math.sin(state.phase);
    const cosP = Math.cos(state.phase);
    // Double-frequency vertical center-of-mass arc (peaks on mid-stance, dips on heel-strike impact)
    const verticalArc = Math.abs(sinP);

    // Subtle asymmetric idle weight shift & calm diaphragm breathing
    const idleWeight = 1 - gait;
    const weightShift = Math.sin(t * 0.62) * 0.018 * idleWeight;
    const breath = Math.sin(t * 1.85) * 0.008 * idleWeight;

    pelvisX = weightShift + cosP * (isToddler ? 0.016 : 0.022) * gait;
    // Never let pelvis dip below basePelvisY while standing/walking so shoes NEVER sink into the floor!
    const bounceLift = Math.max(0, (isToddler ? 0.022 : 0.032) * verticalArc * gait) + Math.max(0, breath);
    pelvisY = state.basePelvisY + bounceLift;
    pelvisRoll = cosP * (isToddler ? 0.048 : 0.038) * gait - weightShift * 1.8;
    pelvisYaw = sinP * (isToddler ? 0.075 : 0.085) * gait;

    // Natural banking lean into turns (just like Rockstar Euphoria locomotion)
    bodyRoll = THREE.MathUtils.clamp(-turnRate * 0.075 * gait, -0.16, 0.16);

    // Counter-rotating shoulders/chest against pelvis + slight athletic forward lean
    torsoPitch = (isToddler ? 0.075 : 0.068) * gait + Math.sin(t * 1.85) * 0.014 * idleWeight;
    torsoYaw = -sinP * (isToddler ? 0.11 : 0.125) * gait + THREE.MathUtils.clamp(turnRate * 0.08, -0.18, 0.18);
    torsoRoll = -pelvisRoll * 0.65;

    // Realistic leg stride with swing-phase knee tuck AND subtle stance-phase impact cushion
    const legAmp = isToddler ? 0.58 : 0.52;
    lLegX = sinP * legAmp * gait - weightShift * 1.2;
    rLegX = -sinP * legAmp * gait + weightShift * 1.2;

    const lSwingKnee = Math.max(0, -cosP) * 0.84;
    const lPlantCushion = Math.max(0, sinP) * 0.14;
    const rSwingKnee = Math.max(0, cosP) * 0.84;
    const rPlantCushion = Math.max(0, -sinP) * 0.14;
    lKneeX = (lSwingKnee + lPlantCushion + 0.04) * gait + Math.max(0, weightShift * 2.8);
    rKneeX = (rSwingKnee + rPlantCushion + 0.04) * gait + Math.max(0, -weightShift * 2.8);

    // Realistic heel-strike -> push-off toe flex on ankles
    lAnkleX = (-sinP * 0.24 - Math.max(0, -cosP) * 0.22) * gait;
    rAnkleX = (sinP * 0.24 - Math.max(0, cosP) * 0.22) * gait;

    // Natural counter-swinging arms with relaxed elbow carry (slightly asymmetric idle)
    const armAmp = isToddler ? 0.54 : 0.46;
    lArmX = -sinP * armAmp * gait + Math.sin(t * 0.8) * 0.025 * idleWeight;
    rArmX = sinP * armAmp * gait - Math.sin(t * 0.72) * 0.025 * idleWeight;
    lArmZ = -0.065 - 0.035 * gait;
    rArmZ = 0.065 + 0.035 * gait;
    lElbowX = -0.13 - (0.12 + Math.max(0, sinP) * 0.42) * gait;
    rElbowX = -0.15 - (0.12 + Math.max(0, -sinP) * 0.42) * gait;

    // Head anticipates turns first (natural human gaze leading) + subtle curious idle look-around
    const turnLookAhead = THREE.MathUtils.clamp(turnRate * 0.18, -0.34, 0.34);
    headYaw =
      -torsoYaw * 0.48 +
      turnLookAhead +
      (Math.sin(t * 0.55) * 0.11 + Math.sin(t * 1.17) * 0.04) * idleWeight;
    headRoll = -pelvisRoll * 0.35 + Math.sin(t * 0.92) * 0.032 * idleWeight;
    headPitch = Math.sin(t * 1.3) * 0.024 - 0.02 * gait;
  }

  // Carrying cat overlay (warm protective cradle)
  if (carryingCat && mode !== 'sleep' && mode !== 'slide') {
    lArmX = -0.78;
    rArmX = -0.78;
    lArmZ = 0.14;
    rArmZ = -0.14;
    lElbowX = -0.68;
    rElbowX = -0.68;
  }

  // Holding parent/child hand overlay
  if (holdingHandSide === 'left' && !carryingCat) {
    lArmX = -0.58;
    lArmZ = -0.22;
    lElbowX = -0.28;
  } else if (holdingHandSide === 'right' && !carryingCat) {
    rArmX = -0.58;
    rArmZ = 0.22;
    rElbowX = -0.28;
  }

  // Natural periodic eye blink (smooth quick blink every ~3.8s, closed while sleeping)
  if (rig.eyelids && rig.eyelids.length > 0) {
    let lidScaleY = 0.05;
    if (mode === 'sleep') {
      lidScaleY = 1.05;
    } else {
      const blinkCycle = (t * 0.27) % 1;
      if (blinkCycle > 0.955) {
        const b = Math.sin(((blinkCycle - 0.955) / 0.045) * Math.PI);
        lidScaleY = 0.05 + b * 1.0;
      }
    }
    for (const lid of rig.eyelids) {
      lid.scale.y = THREE.MathUtils.damp(lid.scale.y, lidScaleY, 26, dt);
      lid.visible = lid.scale.y > 0.09;
    }
  }

  // Hide ground contact shadow while elevated on a bed mattress or playground swing seat
  if (rig.contactShadow) {
    rig.contactShadow.visible = mode !== 'sleep' && mode !== 'swing';
  }

  // Apply silky exponential damping across all articulated joints (tight lock during swing & sleep)
  const k = mode === 'swing' ? 28 : mode === 'sleep' ? 24 : 11.5;
  rig.bodyGroup.rotation.x =
    mode === 'swing' || mode === 'sleep'
      ? bodyPitch
      : THREE.MathUtils.damp(rig.bodyGroup.rotation.x, bodyPitch, k, dt);
  rig.bodyGroup.rotation.z = THREE.MathUtils.damp(rig.bodyGroup.rotation.z, bodyRoll, k, dt);

  rig.pelvis.position.x = THREE.MathUtils.damp(rig.pelvis.position.x, pelvisX, k, dt);
  rig.pelvis.position.y =
    mode === 'swing' ? pelvisY : THREE.MathUtils.damp(rig.pelvis.position.y, pelvisY, k, dt);
  rig.pelvis.rotation.z = THREE.MathUtils.damp(rig.pelvis.rotation.z, pelvisRoll, k, dt);
  rig.pelvis.rotation.y = THREE.MathUtils.damp(rig.pelvis.rotation.y, pelvisYaw, k, dt);

  rig.torso.rotation.x = THREE.MathUtils.damp(rig.torso.rotation.x, torsoPitch, k, dt);
  rig.torso.rotation.y = THREE.MathUtils.damp(rig.torso.rotation.y, torsoYaw, k, dt);
  rig.torso.rotation.z = THREE.MathUtils.damp(rig.torso.rotation.z, torsoRoll, k, dt);

  rig.head.rotation.x = THREE.MathUtils.damp(rig.head.rotation.x, headPitch, k, dt);
  rig.head.rotation.y = THREE.MathUtils.damp(rig.head.rotation.y, headYaw, k, dt);
  rig.head.rotation.z = THREE.MathUtils.damp(rig.head.rotation.z, headRoll, k, dt);

  rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, lLegX, k, dt);
  rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, rLegX, k, dt);
  rig.leftKnee.rotation.x = THREE.MathUtils.damp(rig.leftKnee.rotation.x, lKneeX, k, dt);
  rig.rightKnee.rotation.x = THREE.MathUtils.damp(rig.rightKnee.rotation.x, rKneeX, k, dt);
  if (rig.leftAnkle) {
    rig.leftAnkle.rotation.x = THREE.MathUtils.damp(rig.leftAnkle.rotation.x, lAnkleX, k, dt);
  }
  if (rig.rightAnkle) {
    rig.rightAnkle.rotation.x = THREE.MathUtils.damp(rig.rightAnkle.rotation.x, rAnkleX, k, dt);
  }

  rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, lArmX, k, dt);
  rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, lArmZ, k, dt);
  rig.leftElbow.rotation.x = THREE.MathUtils.damp(rig.leftElbow.rotation.x, lElbowX, k, dt);

  rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, rArmX, k, dt);
  rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, rArmZ, k, dt);
  rig.rightElbow.rotation.x = THREE.MathUtils.damp(rig.rightElbow.rotation.x, rElbowX, k, dt);
  rig.rightElbow.rotation.z = THREE.MathUtils.damp(rig.rightElbow.rotation.z, rElbowZ, k, dt);
}

/**
 * Smooth realistic feline quadruped gait + S-wave tail + breathing animator for both cats.
 */
export function updateCatPose(
  rig: CatRig,
  state: { phase: number; speed: number },
  opts: {
    dt: number;
    elapsed: number;
    rawSpeed: number;
    activity: CatRoutineState['activity'];
    isCarried: boolean;
    seedOffset: number;
  },
): void {
  const { dt, elapsed, rawSpeed, activity, isCarried, seedOffset } = opts;
  const t = elapsed + seedOffset;

  state.speed = THREE.MathUtils.damp(state.speed, rawSpeed, 9.5, dt);
  const gait = THREE.MathUtils.clamp(state.speed / 1.5, 0, 1);
  if (state.speed > 0.04) {
    state.phase += state.speed * 7.4 * dt;
  }

  const isSleeping =
    !isCarried &&
    gait < 0.08 &&
    (activity === 'sleeping_tree' || activity === 'sleeping_indoor' || activity === 'sleeping_cat_house');
  const isPetted = !isCarried && gait < 0.08 && activity === 'petted';

  let bodyY = 0;
  let bodyPitch = 0;
  let scaleY = 1;
  let scaleXZ = 1;
  let headPitch = 0;
  let headYaw = Math.sin(t * 0.95) * 0.16;

  if (isCarried) {
    bodyY = 0;
    headPitch = -0.08;
    headYaw = Math.sin(t * 1.9) * 0.22;
  } else if (isSleeping) {
    // Curl neatly ABOVE ground (tucked legs stay above y=0, zero floor sinking!)
    bodyY = 0.0;
    scaleY = 0.82 + Math.sin(t * 1.6) * 0.02;
    scaleXZ = 1.06;
    headPitch = 0.22;
    headYaw = 0.34;
  } else if (isPetted) {
    bodyY = Math.abs(Math.sin(t * 7.2)) * 0.045;
    bodyPitch = -0.05;
    headPitch = -0.18;
  } else if (gait > 0.04) {
    bodyY = Math.abs(Math.sin(state.phase)) * 0.028 * gait;
    bodyPitch = Math.cos(state.phase) * 0.06 * gait;
    headPitch = -0.05 * gait;
    headYaw = Math.sin(state.phase * 0.5) * 0.08 * gait;
  } else {
    scaleY = 1 + Math.sin(t * 2.1) * 0.012;
  }

  // Smooth diagonal quadruped leg trot (FL + BR paired, FR + BL paired)
  const stride = Math.sin(state.phase) * 0.54 * gait;
  const legTargets = isSleeping
    ? [-1.15, -1.15, 1.15, 1.15]
    : isCarried
      ? [0.22, 0.22, -0.18, -0.18]
      : [stride, -stride, -stride, stride];

  const k = 12;
  for (let i = 0; i < rig.legPivots.length; i++) {
    rig.legPivots[i].rotation.x = THREE.MathUtils.damp(rig.legPivots[i].rotation.x, legTargets[i], k, dt);
  }

  rig.bodyGroup.position.y = THREE.MathUtils.damp(rig.bodyGroup.position.y, bodyY, 9, dt);
  rig.bodyGroup.rotation.x = THREE.MathUtils.damp(rig.bodyGroup.rotation.x, bodyPitch, 9, dt);
  rig.bodyGroup.scale.x = THREE.MathUtils.damp(rig.bodyGroup.scale.x, scaleXZ, 8, dt);
  rig.bodyGroup.scale.y = THREE.MathUtils.damp(rig.bodyGroup.scale.y, scaleY, 8, dt);
  rig.bodyGroup.scale.z = THREE.MathUtils.damp(rig.bodyGroup.scale.z, scaleXZ, 8, dt);

  rig.head.rotation.x = THREE.MathUtils.damp(rig.head.rotation.x, headPitch, 9, dt);
  rig.head.rotation.y = THREE.MathUtils.damp(rig.head.rotation.y, headYaw, 9, dt);

  // Silky 2-segment S-wave feline tail
  const tailFreq = gait > 0.1 ? 6.4 : isPetted ? 7.5 : 2.1;
  const tailAmp = isSleeping ? 0.07 : gait > 0.1 ? 0.32 : 0.24;
  rig.tail.rotation.z = THREE.MathUtils.damp(rig.tail.rotation.z, Math.sin(t * tailFreq) * tailAmp, 10, dt);
  rig.tailTip.rotation.z = THREE.MathUtils.damp(
    rig.tailTip.rotation.z,
    Math.sin(t * tailFreq - 0.95) * tailAmp * 1.18,
    10,
    dt,
  );
}
