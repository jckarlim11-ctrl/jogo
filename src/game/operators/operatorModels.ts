import * as THREE from 'three';
import type { OperatorId } from '../../types/game';
import {
  createHumanAnimationController,
  createHumanSkeleton,
  createUniformTextures,
  type HumanAnimState,
  type HumanAnimationController,
} from './humanSkeleton';
import { getOperatorMetadata } from './operatorCatalog';

export interface OperatorModelRig {
  operatorId: OperatorId;
  root: THREE.Group;
  bodyPivot: THREE.Group;
  headGroup: THREE.Group;
  weaponGroup: THREE.Group;
  accentMesh: THREE.Object3D | null;
  anim: HumanAnimationController;
  dispose: () => void;
}

export function buildOperatorModel(
  operatorId: OperatorId,
  enableShadows = true
): OperatorModelRig {
  const meta = getOperatorMetadata(operatorId);
  const disposables: Array<{ dispose: () => void }> = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };
  const trackTex = (t: THREE.Texture | null): THREE.Texture | null => {
    if (t) disposables.push(t);
    return t;
  };

  const paletteMap: Record<
    OperatorId,
    {
      clothA: string;
      clothB: string;
      armor: string;
      helmet: string;
      visor: string;
      skin: string;
      accent: string;
      hasVisibleFace: boolean;
    }
  > = {
    assault: {
      clothA: '#2a3427',
      clothB: '#1b221a',
      armor: '#242924',
      helmet: '#2a3128',
      visor: '#f59e0b',
      skin: '#c49674',
      accent: '#f59e0b',
      hasVisibleFace: true,
    },
    sentinel: {
      clothA: '#1d2735',
      clothB: '#131b26',
      armor: '#1b2432',
      helmet: '#1f2838',
      visor: '#38bdf8',
      skin: '#b18566',
      accent: '#38bdf8',
      hasVisibleFace: false,
    },
    recon: {
      clothA: '#4a4333',
      clothB: '#332e23',
      armor: '#363127',
      helmet: '#413a2d',
      visor: '#22d3ee',
      skin: '#c19372',
      accent: '#22d3ee',
      hasVisibleFace: true,
    },
    medic: {
      clothA: '#3b4249',
      clothB: '#282e34',
      armor: '#272d34',
      helmet: '#2f3740',
      visor: '#10b981',
      skin: '#c99b7b',
      accent: '#ef4444',
      hasVisibleFace: true,
    },
    engineer: {
      clothA: '#4b3f30',
      clothB: '#342b20',
      armor: '#312a24',
      helmet: '#3b332b',
      visor: '#fb923c',
      skin: '#b28465',
      accent: '#fb923c',
      hasVisibleFace: true,
    },
    ghost: {
      clothA: '#171a22',
      clothB: '#0f1218',
      armor: '#161920',
      helmet: '#13161d',
      visor: '#a78bfa',
      skin: '#24272f',
      accent: '#a78bfa',
      hasVisibleFace: false,
    },
  };

  const pal = paletteMap[operatorId];
  const { map: camoTex, normalMap: fabricNormal } = createUniformTextures(
    meta.sleeveColor,
    pal.clothA,
    pal.clothB
  );
  trackTex(camoTex);
  trackTex(fabricNormal);

  const clothMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: camoTex ? '#ffffff' : meta.sleeveColor,
      map: camoTex ?? undefined,
      normalMap: fabricNormal ?? undefined,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.86,
      metalness: 0.05,
    })
  );
  const armorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: pal.armor,
      normalMap: fabricNormal ?? undefined,
      normalScale: new THREE.Vector2(0.35, 0.35),
      roughness: 0.5,
      metalness: 0.32,
    })
  );
  const helmetMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: pal.helmet,
      roughness: 0.42,
      metalness: 0.36,
    })
  );
  const bootMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#14171c',
      roughness: 0.68,
      metalness: 0.14,
    })
  );
  const gloveMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: meta.gloveColor,
      roughness: 0.58,
      metalness: 0.18,
    })
  );
  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: pal.skin,
      roughness: 0.72,
      metalness: 0.02,
    })
  );
  const eyeWhiteMat = trackMat(new THREE.MeshStandardMaterial({ color: '#eef2f6', roughness: 0.3 }));
  const eyeIrisMat = trackMat(new THREE.MeshStandardMaterial({ color: '#1b2028', roughness: 0.2 }));
  const gunSteelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#171b22',
      roughness: 0.24,
      metalness: 0.9,
    })
  );
  const gunPolymerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#2a3038',
      roughness: 0.7,
      metalness: 0.14,
    })
  );
  const visorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: pal.visor,
      emissive: pal.visor,
      emissiveIntensity: 0.68,
      roughness: 0.14,
      metalness: 0.88,
    })
  );
  const accentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: pal.accent,
      emissive: pal.accent,
      emissiveIntensity: 0.35,
      roughness: 0.32,
      metalness: 0.5,
    })
  );
  const whiteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.48,
      metalness: 0.1,
    })
  );

  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const { rootBone, bones, skeleton } = createHumanSkeleton();
  bodyPivot.add(rootBone);

  const setShadow = <T extends THREE.Object3D>(obj: T): T => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = enableShadows;
      obj.receiveShadow = enableShadows;
    }
    return obj;
  };

  // --- 1. ANATOMICAL LEGS & LUGGED TACTICAL BOOTS (bound to Thigh/Shin/Foot bones) ---
  const buildLeg = (side: -1 | 1, thighBone: THREE.Bone, shinBone: THREE.Bone, footBone: THREE.Bone) => {
    // Thigh (muscular taper from hip to knee)
    const thigh = setShadow(
      new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.095, 0.072, 0.42, 12)), clothMat)
    );
    thigh.position.y = -0.21;
    thigh.scale.set(1.0, 1, 1.08);
    thighBone.add(thigh);

    // Thigh tactical holster (right) or dump/mag pouch (left)
    const thighRig = setShadow(
      new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.055, 0.16, 0.11)),
        side === -1 ? gunPolymerMat : armorMat
      )
    );
    thighRig.position.set(side * 0.088, -0.2, 0.015);
    thighBone.add(thighRig);

    const strap = setShadow(
      new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.089, 0.087, 0.032, 12)), bootMat)
    );
    strap.position.y = -0.2;
    thighBone.add(strap);

    // Sculpted articulated knee pad
    const kneeJoint = setShadow(
      new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.068, 10, 10)), clothMat)
    );
    kneeJoint.position.set(0, -0.43, 0);
    thighBone.add(kneeJoint);

    const kneeCap = setShadow(
      new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.068, 10, 8, 0, Math.PI, 0, Math.PI * 0.75)),
        armorMat
      )
    );
    kneeCap.rotation.y = Math.PI / 2;
    kneeCap.position.set(0, -0.01, 0.025);
    shinBone.add(kneeCap);

    // Calf / Shin
    const shin = setShadow(
      new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.069, 0.052, 0.37, 12)), clothMat)
    );
    shin.position.y = -0.20;
    shinBone.add(shin);

    // Lugged Tactical Boot attached to Foot bone
    const bootCollar = setShadow(
      new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.062, 0.065, 0.12, 10)), bootMat)
    );
    bootCollar.position.set(0, 0.02, 0);
    const bootVamp = setShadow(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.118, 0.075, 0.21)), bootMat)
    );
    bootVamp.position.set(0, -0.035, 0.045);
    const bootToe = setShadow(
      new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.058, 10, 8)), bootMat)
    );
    bootToe.scale.set(1.0, 0.68, 1.15);
    bootToe.position.set(0, -0.042, 0.13);
    const bootSole = setShadow(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.128, 0.032, 0.265)), gunPolymerMat)
    );
    bootSole.position.set(0, -0.072, 0.055);
    footBone.add(bootCollar, bootVamp, bootToe, bootSole);
  };

  buildLeg(1, bones.thighL, bones.shinL, bones.footL);
  buildLeg(-1, bones.thighR, bones.shinR, bones.footR);

  // --- 2. PELVIS, UTILITY BELT & CONTOURED TORSO + PLATE CARRIER ---
  const pelvisMesh = setShadow(
    new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.165, 0.185, 0.16, 14)), clothMat)
  );
  pelvisMesh.scale.set(1.22, 1, 0.78);
  pelvisMesh.position.y = 0.02;
  bones.hips.add(pelvisMesh);

  const beltMesh = setShadow(
    new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.182, 0.182, 0.062, 14)), bootMat)
  );
  beltMesh.scale.set(1.24, 1, 0.82);
  beltMesh.position.y = 0.08;
  bones.hips.add(beltMesh);

  const beltBuckle = setShadow(
    new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.075, 0.052, 0.03)), gunSteelMat)
  );
  beltBuckle.position.set(0, 0.08, 0.148);
  bones.hips.add(beltBuckle);

  // Waist / Lower Abdomen on Spine
  const abdomen = setShadow(
    new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.185, 0.16, 0.24, 14)), clothMat)
  );
  abdomen.scale.set(1.22, 1, 0.78);
  abdomen.position.y = 0.11;
  bones.spine.add(abdomen);

  // Sculpted Upper Ribcage / Shoulders via LatheGeometry on Chest bone
  const torsoProfile = [
    new THREE.Vector2(0.01, -0.05),
    new THREE.Vector2(0.16, -0.02),
    new THREE.Vector2(0.195, 0.08),
    new THREE.Vector2(0.215, 0.18),
    new THREE.Vector2(0.175, 0.25),
    new THREE.Vector2(0.08, 0.27),
  ];
  const chestCore = setShadow(
    new THREE.Mesh(trackGeo(new THREE.LatheGeometry(torsoProfile, 16)), clothMat)
  );
  chestCore.scale.set(1.16, 1.0, 0.72);
  bones.chest.add(chestCore);

  // Contoured Ballistic Plate Carrier (Front + Back SAPI Plates + Cummerbund)
  const vestScale = operatorId === 'sentinel' ? 1.12 : operatorId === 'ghost' ? 0.94 : 1.02;
  const frontPlate = setShadow(
    new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28 * vestScale, 0.31, 0.06)), armorMat)
  );
  frontPlate.position.set(0, 0.08, 0.138);
  const backPlate = setShadow(
    new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.29 * vestScale, 0.33, 0.06)), armorMat)
  );
  backPlate.position.set(0, 0.08, -0.135);
  const cummerbund = setShadow(
    new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.205 * vestScale, 0.195 * vestScale, 0.17, 14)), armorMat)
  );
  cummerbund.scale.set(1.14, 1, 0.78);
  cummerbund.position.set(0, -0.01, 0);
  bones.chest.add(frontPlate, backPlate, cummerbund);

  // Shoulder plate straps & MOLLE mag pouches
  for (const sx of [-0.11, 0.11]) {
    const strap = setShadow(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.065, 0.055, 0.27)), armorMat)
    );
    strap.position.set(sx, 0.23, 0);
    bones.chest.add(strap);
  }
  for (const px of [-0.095, 0, 0.095]) {
    const pouch = setShadow(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.075, 0.115, 0.048)), helmetMat)
    );
    pouch.position.set(px, -0.02, 0.175);
    const magTop = setShadow(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.055, 0.04, 0.032)), gunSteelMat)
    );
    magTop.position.set(px, 0.045, 0.175);
    bones.chest.add(pouch, magTop);
  }

  // Chest ID Strip + Radio PTT on left shoulder
  const chestStrip = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.13, 0.024, 0.014)),
    accentMat
  );
  chestStrip.position.set(0, 0.16, 0.174);
  const pttRadio = setShadow(
    new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.045, 0.085, 0.032)), gunPolymerMat)
  );
  pttRadio.position.set(0.125, 0.14, 0.165);
  bones.chest.add(chestStrip, pttRadio);

  // --- 3. SCULPTED HEAD, FACE & OPERATOR HEADGEAR / BACKPACK ---
  const headGroup = new THREE.Group();
  bones.head.add(headGroup);

  const neckMesh = setShadow(
    new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.058, 0.068, 0.11, 12)), skinMat)
  );
  neckMesh.position.y = -0.03;
  bones.neck.add(neckMesh);

  // Sculpted Cranium + Jawline + Nose + Ears + Eyes
  const cranium = setShadow(
    new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.105, 16, 14)), skinMat)
  );
  cranium.scale.set(0.92, 1.08, 1.02);
  cranium.position.y = 0.08;

  const jaw = setShadow(
    new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.088, 0.062, 0.095, 10)), skinMat)
  );
  jaw.scale.set(0.95, 1, 1.06);
  jaw.position.set(0, 0.015, 0.014);

  const earGeo = trackGeo(new THREE.SphereGeometry(0.024, 8, 8));
  const earL = setShadow(new THREE.Mesh(earGeo, skinMat));
  earL.scale.set(0.45, 1.15, 0.75);
  earL.position.set(0.096, 0.065, -0.005);
  const earR = earL.clone();
  earR.position.x = -0.096;

  headGroup.add(cranium, jaw, earL, earR);

  if (pal.hasVisibleFace) {
    const nose = setShadow(
      new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.016, 0.044, 6)), skinMat)
    );
    nose.rotation.x = Math.PI * 0.35;
    nose.position.set(0, 0.065, 0.106);

    const brow = setShadow(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.115, 0.016, 0.026)), skinMat)
    );
    brow.position.set(0, 0.098, 0.09);

    const scleraGeo = trackGeo(new THREE.SphereGeometry(0.013, 8, 8));
    const irisGeo = trackGeo(new THREE.SphereGeometry(0.007, 8, 8));
    for (const ex of [-0.034, 0.034]) {
      const sclera = new THREE.Mesh(scleraGeo, eyeWhiteMat);
      sclera.position.set(ex, 0.08, 0.092);
      const iris = new THREE.Mesh(irisGeo, eyeIrisMat);
      iris.position.set(ex, 0.08, 0.102);
      headGroup.add(sclera, iris);
    }
    headGroup.add(nose, brow);
  }

  let accentMesh: THREE.Object3D | null = null;

  if (operatorId === 'assault') {
    const helmetShell = setShadow(
      new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.122, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58)),
        helmetMat
      )
    );
    helmetShell.position.set(0, 0.095, -0.005);
    const nvgShroud = setShadow(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.044, 0.05, 0.025)), gunSteelMat)
    );
    nvgShroud.position.set(0, 0.135, 0.115);
    const goggles = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.165, 0.048, 0.048)),
      visorMat
    );
    goggles.position.set(0, 0.086, 0.095);
    const lowerMask = setShadow(
      new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.095, 0.074, 0.075, 10)), armorMat)
    );
    lowerMask.position.set(0, 0.012, 0.03);
    headGroup.add(helmetShell, nvgShroud, goggles, lowerMask);

    // Radio Backpack + Dual Whip Antennas
    const pack = setShadow(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 0.34, 0.13)), armorMat)
    );
    pack.position.set(0, 0.06, -0.21);
    const antenna = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.006, 0.009, 0.34, 6)),
      gunSteelMat
    );
    antenna.position.set(-0.1, 0.36, -0.23);
    bones.chest.add(pack, antenna);
    accentMesh = antenna;
  } else if (operatorId === 'sentinel') {
    const collar = setShadow(
      new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.145, 0.185, 0.09, 14)), armorMat)
    );
    collar.position.set(0, 0.24, 0);
    const heavyHelmet = setShadow(
      new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.135, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.65)),
        helmetMat
      )
    );
    heavyHelmet.position.set(0, 0.09, 0);
    const blastMask = setShadow(
      new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.128, 0.118, 0.12, 12)), helmetMat)
    );
    blastMask.position.set(0, 0.03, 0.01);
    const shieldVisor = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.19, 0.056, 0.04)),
      visorMat
    );
    shieldVisor.position.set(0, 0.088, 0.115);
    headGroup.add(heavyHelmet, blastMask, shieldVisor);

    const powerPack = setShadow(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.36, 0.16)), armorMat)
    );
    powerPack.position.set(0, 0.07, -0.23);
    const coreGlow = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.052, 0.052, 0.04, 12)),
      visorMat
    );
    coreGlow.rotation.x = Math.PI / 2;
    coreGlow.position.set(0, 0.1, -0.315);
    bones.chest.add(collar, powerPack, coreGlow);
    accentMesh = coreGlow;
  } else if (operatorId === 'recon') {
    const cap = setShadow(
      new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.115, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52)),
        helmetMat
      )
    );
    cap.position.set(0, 0.105, 0);
    const brim = setShadow(
      new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.12, 0.12, 0.015, 12, 1, false, -0.9, 1.8)), helmetMat)
    );
    brim.position.set(0, 0.11, 0.04);
    const nvgMount = setShadow(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.11, 0.036, 0.048)), gunSteelMat)
    );
    nvgMount.position.set(0, 0.12, 0.112);
    const nvgL = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.08, 10)),
      visorMat
    );
    nvgL.rotation.x = Math.PI / 2;
    nvgL.position.set(-0.036, 0.095, 0.135);
    const nvgR = nvgL.clone();
    nvgR.position.x = 0.036;
    headGroup.add(cap, brim, nvgMount, nvgL, nvgR);

    const radarPack = setShadow(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.25, 0.31, 0.12)), armorMat)
    );
    radarPack.position.set(0, 0.06, -0.2);
    const dish = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.085, 0.028, 0.045, 14)),
      accentMat
    );
    dish.rotation.x = -Math.PI / 4;
    dish.position.set(0.09, 0.32, -0.22);
    bones.chest.add(radarPack, dish);
    accentMesh = dish;
  } else if (operatorId === 'medic') {
    const helmet = setShadow(
      new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.118, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.56)),
        helmetMat
      )
    );
    helmet.position.set(0, 0.095, -0.005);
    const glasses = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.165, 0.04, 0.036)),
      visorMat
    );
    glasses.position.set(0, 0.084, 0.095);
    const earMuffL = setShadow(
      new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.038, 0.038, 0.032, 10)), gunSteelMat)
    );
    earMuffL.rotation.z = Math.PI / 2;
    earMuffL.position.set(0.112, 0.068, 0);
    const earMuffR = earMuffL.clone();
    earMuffR.position.x = -0.112;
    headGroup.add(helmet, glasses, earMuffL, earMuffR);

    // 3D Chest & Backpack Medical Cross
    const crossBg = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.1, 0.1, 0.018)), whiteMat);
    crossBg.position.set(0, 0.13, 0.172);
    const crossH = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.072, 0.024, 0.024)), accentMat);
    crossH.position.set(0, 0.13, 0.176);
    const crossV = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.024, 0.072, 0.024)), accentMat);
    crossV.position.set(0, 0.13, 0.176);

    const medPack = setShadow(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.3, 0.34, 0.14)), whiteMat)
    );
    medPack.position.set(0, 0.06, -0.21);
    const pCrossH = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.11, 0.036, 0.018)), accentMat);
    pCrossH.position.set(0, 0.08, -0.285);
    const pCrossV = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.036, 0.11, 0.018)), accentMat);
    pCrossV.position.set(0, 0.08, -0.285);
    bones.chest.add(crossBg, crossH, crossV, medPack, pCrossH, pCrossV);
    accentMesh = crossH;
  } else if (operatorId === 'engineer') {
    const helmet = setShadow(
      new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.122, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.58)),
        helmetMat
      )
    );
    helmet.position.set(0, 0.095, 0);
    const hudVisor = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.18, 0.05, 0.044)),
      visorMat
    );
    hudVisor.position.set(0, 0.088, 0.1);
    const respirator = setShadow(
      new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.085, 0.065, 0.075, 10)), gunPolymerMat)
    );
    respirator.position.set(0, 0.015, 0.055);
    headGroup.add(helmet, hudVisor, respirator);

    const techPack = setShadow(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.31, 0.34, 0.15)), armorMat)
    );
    techPack.position.set(0, 0.07, -0.22);
    const foldedPod = setShadow(
      new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.055, 0.055, 0.22, 10)), gunSteelMat)
    );
    foldedPod.position.set(0.09, 0.28, -0.23);
    const podGlow = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.15, 0.036, 0.025)), accentMat);
    podGlow.position.set(0, 0.13, -0.3);
    bones.chest.add(techPack, foldedPod, podGlow);
    accentMesh = foldedPod;
  } else {
    // GHOST: Sculpted tactical hood/cowl + stealth half-mask + dual glowing optics
    const hood = setShadow(
      new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.128, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.68)),
        clothMat
      )
    );
    hood.position.set(0, 0.085, -0.01);
    const mask = setShadow(
      new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.094, 0.074, 0.082, 10)), gunPolymerMat)
    );
    mask.position.set(0, 0.016, 0.03);
    const opticL = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.019, 0.019, 0.03, 10)),
      visorMat
    );
    opticL.rotation.x = Math.PI / 2;
    opticL.position.set(-0.038, 0.084, 0.102);
    const opticR = opticL.clone();
    opticR.position.x = 0.038;
    headGroup.add(hood, mask, opticL, opticR);

    const cowl = setShadow(
      new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.175, 0.085, 12)), clothMat)
    );
    cowl.position.set(0, 0.23, -0.01);
    const stealthRig = setShadow(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.3, 0.1)), armorMat)
    );
    stealthRig.position.set(0, 0.06, -0.19);
    bones.chest.add(cowl, stealthRig);
    accentMesh = opticL;
  }

  // --- 4. ARTICULATED ARMS, GLOVES & HELD 3D WEAPON ---
  const buildArm = (
    side: -1 | 1,
    shoulderBone: THREE.Bone,
    upperBone: THREE.Bone,
    foreBone: THREE.Bone,
    handBone: THREE.Bone
  ) => {
    const padSize = operatorId === 'sentinel' ? 1.25 : 1.0;
    const shoulderPad = setShadow(
      new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.072 * padSize, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.65)),
        armorMat
      )
    );
    shoulderPad.rotation.z = side * -0.45;
    shoulderPad.position.set(side * 0.03, 0.01, 0);
    shoulderBone.add(shoulderPad);

    const upperArm = setShadow(
      new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.062, 0.052, 0.25, 10)), clothMat)
    );
    upperArm.position.y = -0.125;
    upperBone.add(upperArm);

    const elbowPad = setShadow(
      new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.054, 8, 8)), armorMat)
    );
    elbowPad.position.set(0, -0.25, -0.01);
    upperBone.add(elbowPad);

    const foreArm = setShadow(
      new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.052, 0.04, 0.23, 10)), clothMat)
    );
    foreArm.position.y = -0.115;
    foreBone.add(foreArm);

    // Sculpted Tactical Glove
    const palm = setShadow(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.058, 0.085, 0.072)), gloveMat)
    );
    palm.position.set(0, -0.04, 0.01);
    const knuckle = setShadow(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.062, 0.025, 0.042)), armorMat)
    );
    knuckle.position.set(0, -0.055, 0.035);
    handBone.add(palm, knuckle);

    // Sentinel forearm shield module on left arm
    if (side === 1 && operatorId === 'sentinel') {
      const wristShield = setShadow(
        new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.032, 0.24, 0.18)), armorMat)
      );
      wristShield.position.set(0.065, -0.12, 0.02);
      const viewport = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.036, 0.05, 0.12)),
        visorMat
      );
      viewport.position.set(0.066, -0.05, 0.02);
      foreBone.add(wristShield, viewport);
    }
  };

  buildArm(1, bones.shoulderL, bones.upperArmL, bones.foreArmL, bones.handL);
  buildArm(-1, bones.shoulderR, bones.upperArmR, bones.foreArmR, bones.handR);

  // Held 3D Weapon mounted cleanly to Right Hand bone
  const weaponGroup = new THREE.Group();
  weaponGroup.position.set(0.01, -0.045, 0.06);
  weaponGroup.rotation.set(Math.PI * 0.45, 0.22, 0.06);

  const isMarksman = operatorId === 'recon';
  const isSuppressed = operatorId === 'ghost';

  const gunReceiver = setShadow(
    new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.056, 0.095, isMarksman ? 0.48 : 0.38)),
      gunPolymerMat
    )
  );
  const gunHandguard = setShadow(
    new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.048, 0.068, 0.24)), gunSteelMat)
  );
  gunHandguard.position.set(0, 0.008, 0.26);
  const gunBarrel = setShadow(
    new THREE.Mesh(
      trackGeo(
        new THREE.CylinderGeometry(
          isSuppressed ? 0.02 : 0.013,
          isSuppressed ? 0.02 : 0.015,
          isMarksman ? 0.42 : isSuppressed ? 0.34 : 0.26,
          10
        )
      ),
      gunSteelMat
    )
  );
  gunBarrel.rotation.x = Math.PI / 2;
  gunBarrel.position.set(0, 0.016, isMarksman ? 0.45 : 0.38);

  const gunMag = setShadow(
    new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.034, 0.135, 0.062)), gunSteelMat)
  );
  gunMag.position.set(0, -0.095, 0.09);
  gunMag.rotation.x = 0.18;

  const gunGrip = setShadow(
    new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.034, 0.1, 0.042)), gunPolymerMat)
  );
  gunGrip.position.set(0, -0.07, -0.05);
  gunGrip.rotation.x = -0.25;

  const gunStock = setShadow(
    new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.044, 0.105, 0.18)), helmetMat)
  );
  gunStock.position.set(0, -0.01, -0.22);

  const optic = setShadow(
    new THREE.Mesh(
      trackGeo(
        isMarksman
          ? new THREE.CylinderGeometry(0.021, 0.021, 0.22, 10)
          : new THREE.BoxGeometry(0.036, 0.04, 0.08)
      ),
      gunSteelMat
    )
  );
  if (isMarksman) optic.rotation.x = Math.PI / 2;
  optic.position.set(0, 0.068, 0.02);

  weaponGroup.add(gunReceiver, gunHandguard, gunBarrel, gunMag, gunGrip, gunStock, optic);
  bones.handR.add(weaponGroup);

  const anim = createHumanAnimationController(bodyPivot, bones, skeleton);

  return {
    operatorId,
    root,
    bodyPivot,
    headGroup,
    weaponGroup,
    accentMesh,
    anim,
    dispose: () => {
      anim.dispose();
      for (const d of disposables) d.dispose();
    },
  };
}

export function animateOperatorModel(
  rig: OperatorModelRig,
  delta: number,
  mode: HumanAnimState = 'idle'
): void {
  rig.anim.setState(mode);
  rig.anim.update(delta);
}
