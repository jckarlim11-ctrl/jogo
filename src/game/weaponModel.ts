import * as THREE from 'three';
import type { OperatorId, WeaponId } from '../types/game';
import { getOperatorMetadata } from './operators/operatorCatalog';
import { createWeaponMicroTextures } from './textures';

export interface WeaponMaterials {
  receiverMat: THREE.MeshStandardMaterial;
  polymerMat: THREE.MeshStandardMaterial;
  tanMat: THREE.MeshStandardMaterial;
  oliveMat: THREE.MeshStandardMaterial;
  steelMat: THREE.MeshStandardMaterial;
  chromeMat: THREE.MeshStandardMaterial;
  glassMat: THREE.MeshStandardMaterial;
  redReticleMat: THREE.MeshBasicMaterial;
  tritiumMat: THREE.MeshBasicMaterial;
  flashMat: THREE.MeshBasicMaterial;
}

export interface BuiltWeaponAssembly {
  group: THREE.Group;
  magazine: THREE.Group;
  slideOrBolt: THREE.Object3D | null;
  muzzleFlash: THREE.Group;
}

export function buildDetailedWeaponAssembly(
  weaponId: WeaponId,
  mats: WeaponMaterials,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  enableShadows = false
): BuiltWeaponAssembly {
  const setShadow = <T extends THREE.Mesh>(m: T): T => {
    m.castShadow = enableShadows;
    m.receiveShadow = enableShadows;
    return m;
  };

  const buildMuzzleFlash = (scale: number, zPos: number, yPos: number): THREE.Group => {
    const g = new THREE.Group();
    const p1 = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(0.19 * scale, 0.19 * scale)),
      mats.flashMat
    );
    const p2 = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(0.19 * scale, 0.19 * scale)),
      mats.flashMat
    );
    p2.rotation.z = Math.PI / 4;
    const cone = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(0.055 * scale, 0.24 * scale, 8)),
      mats.flashMat
    );
    cone.rotation.x = -Math.PI / 2;
    cone.position.z = -0.095 * scale;
    g.add(p1, p2, cone);
    g.position.set(0, yPos, zPos);
    g.visible = false;
    return g;
  };

  if (weaponId === 'rifle') {
    const rifleGroup = new THREE.Group();
    const rUpper = setShadow(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.054, 0.064, 0.28)), mats.receiverMat)
    );
    rUpper.position.set(0, 0.015, 0);

    // Brass deflector & ejection dust cover
    const deflector = setShadow(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.014, 0.024, 0.032)), mats.receiverMat)
    );
    deflector.position.set(0.032, 0.024, 0.025);
    const dustCover = setShadow(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.006, 0.024, 0.088)), mats.steelMat)
    );
    dustCover.position.set(0.029, 0.018, -0.035);

    const rLower = setShadow(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.05, 0.048, 0.195)), mats.tanMat)
    );
    rLower.position.set(0, -0.028, 0.035);

    // Top Picatinny Rail with individual rail notches
    const rRail = setShadow(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.028, 0.012, 0.42)), mats.steelMat)
    );
    rRail.position.set(0, 0.053, -0.08);
    const notchGeo = trackGeo(new THREE.BoxGeometry(0.03, 0.006, 0.01));
    for (let rz = -0.26; rz <= 0.11; rz += 0.026) {
      const notch = new THREE.Mesh(notchGeo, mats.receiverMat);
      notch.position.set(0, 0.059, rz);
      rifleGroup.add(notch);
    }

    // Holographic Optic + Coated Glass + Reticle + Flip-up Front Sight
    const rSightBase = setShadow(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.038, 0.016, 0.082)), mats.steelMat)
    );
    rSightBase.position.set(0, 0.071, 0.01);
    const rHoodL = setShadow(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.006, 0.038, 0.058)), mats.receiverMat)
    );
    rHoodL.position.set(-0.02, 0.098, 0.01);
    const rHoodR = setShadow(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.006, 0.038, 0.058)), mats.receiverMat)
    );
    rHoodR.position.set(0.02, 0.098, 0.01);
    const rHoodT = setShadow(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.046, 0.007, 0.058)), mats.receiverMat)
    );
    rHoodT.position.set(0, 0.118, 0.01);
    const rLens = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.034, 0.034)), mats.glassMat);
    rLens.position.set(0, 0.098, 0.01);
    const rDot = new THREE.Mesh(
      trackGeo(new THREE.RingGeometry(0.0014, 0.0028, 12)),
      mats.redReticleMat
    );
    rDot.position.set(0, 0.098, 0.011);
    const frontFlipSight = setShadow(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.018, 0.024, 0.022)), mats.steelMat)
    );
    frontFlipSight.position.set(0, 0.068, -0.35);

    // M-LOK Ventilated Handguard + Gas Block
    const rHandguard = setShadow(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.052, 0.056, 0.27)), mats.receiverMat)
    );
    rHandguard.position.set(0, 0.015, -0.265);
    const sideRailL = setShadow(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.008, 0.018, 0.18)), mats.tanMat)
    );
    sideRailL.position.set(-0.028, 0.015, -0.27);
    const sideRailR = sideRailL.clone();
    sideRailR.position.x = 0.028;

    const rBarrel = setShadow(
      new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.011, 0.013, 0.25, 14)), mats.steelMat)
    );
    rBarrel.rotation.x = Math.PI / 2;
    rBarrel.position.set(0, 0.018, -0.47);
    const rBrake = setShadow(
      new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.0155, 0.0145, 0.058, 12)), mats.chromeMat)
    );
    rBrake.rotation.x = Math.PI / 2;
    rBrake.position.set(0, 0.018, -0.6);

    // Charging handle + Buffer tube + Adjustable Tactical Stock
    const chargeHandle = setShadow(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.044, 0.012, 0.024)), mats.chromeMat)
    );
    chargeHandle.position.set(0, 0.042, 0.145);
    const rTube = setShadow(
      new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.016, 0.016, 0.19, 12)), mats.steelMat)
    );
    rTube.rotation.x = Math.PI / 2;
    rTube.position.set(0, 0.012, 0.215);
    const rStock = setShadow(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.04, 0.115, 0.15)), mats.polymerMat)
    );
    rStock.position.set(0, -0.015, 0.28);
    const rButtPad = setShadow(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.044, 0.122, 0.022)), mats.receiverMat)
    );
    rButtPad.position.set(0, -0.018, 0.36);

    // Ergonomic Pistol Grip + Trigger Guard + Trigger + Vertical Foregrip
    const rGrip = setShadow(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.036, 0.115, 0.044)), mats.polymerMat)
    );
    rGrip.position.set(0, -0.085, 0.1);
    rGrip.rotation.x = -0.34;
    const rTriggerGuard = setShadow(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.014, 0.026, 0.052)), mats.tanMat)
    );
    rTriggerGuard.position.set(0, -0.054, 0.048);
    const rTrigger = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.006, 0.02, 0.008)),
      mats.chromeMat
    );
    rTrigger.position.set(0, -0.046, 0.055);
    rTrigger.rotation.x = 0.25;
    const rForegrip = setShadow(
      new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.016, 0.019, 0.078, 10)), mats.polymerMat)
    );
    rForegrip.position.set(0, -0.048, -0.25);

    // Curved Two-Piece PMAG Magazine
    const rMagGroup = new THREE.Group();
    const rMagTop = setShadow(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.032, 0.11, 0.064)), mats.tanMat)
    );
    rMagTop.position.set(0, -0.09, -0.035);
    rMagTop.rotation.x = 0.14;
    const rMagBot = setShadow(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.032, 0.082, 0.062)), mats.polymerMat)
    );
    rMagBot.position.set(0, -0.165, -0.055);
    rMagBot.rotation.x = 0.28;
    const rMagPlate = setShadow(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.036, 0.012, 0.066)), mats.steelMat)
    );
    rMagPlate.position.set(0, -0.205, -0.068);
    rMagPlate.rotation.x = 0.28;
    rMagGroup.add(rMagTop, rMagBot, rMagPlate);

    const rFlash = buildMuzzleFlash(1.0, -0.65, 0.018);
    rifleGroup.add(
      rUpper,
      deflector,
      dustCover,
      rLower,
      rRail,
      rSightBase,
      rHoodL,
      rHoodR,
      rHoodT,
      rLens,
      rDot,
      frontFlipSight,
      rHandguard,
      sideRailL,
      sideRailR,
      rBarrel,
      rBrake,
      chargeHandle,
      rTube,
      rStock,
      rButtPad,
      rGrip,
      rTriggerGuard,
      rTrigger,
      rForegrip,
      rMagGroup,
      rFlash
    );
    return { group: rifleGroup, magazine: rMagGroup, slideOrBolt: null, muzzleFlash: rFlash };
  }

  if (weaponId === 'pistol') {
    const pistolGroup = new THREE.Group();
    const pFrame = setShadow(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.034, 0.03, 0.21)), mats.polymerMat)
    );
    pFrame.position.set(0, -0.006, -0.03);
    const pGrip = setShadow(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.033, 0.118, 0.046)), mats.polymerMat)
    );
    pGrip.position.set(0, -0.072, 0.052);
    pGrip.rotation.x = -0.26;
    const pGuard = setShadow(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.012, 0.028, 0.05)), mats.polymerMat)
    );
    pGuard.position.set(0, -0.034, -0.008);
    const pTrigger = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.006, 0.02, 0.01)),
      mats.chromeMat
    );
    pTrigger.position.set(0, -0.028, -0.002);
    pTrigger.rotation.x = 0.28;

    // Underbarrel tactical weapon light
    const tacLightBody = setShadow(
      new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.012, 0.012, 0.068, 10)), mats.steelMat)
    );
    tacLightBody.rotation.x = Math.PI / 2;
    tacLightBody.position.set(0, -0.032, -0.092);
    const tacLens = new THREE.Mesh(
      trackGeo(new THREE.CircleGeometry(0.01, 10)),
      mats.glassMat
    );
    tacLens.rotation.y = Math.PI;
    tacLens.position.set(0, -0.032, -0.127);

    const pBarrel = setShadow(
      new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.009, 0.009, 0.22, 12)), mats.chromeMat)
    );
    pBarrel.rotation.x = Math.PI / 2;
    pBarrel.position.set(0, 0.022, -0.048);

    const pSlideGroup = new THREE.Group();
    const pSlide = setShadow(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.037, 0.036, 0.228)), mats.receiverMat)
    );
    pSlide.position.set(0, 0.026, -0.032);
    // Slide serrations
    const serrGeo = trackGeo(new THREE.BoxGeometry(0.039, 0.024, 0.004));
    for (let sz = 0.025; sz <= 0.068; sz += 0.008) {
      const ser = new THREE.Mesh(serrGeo, mats.steelMat);
      ser.position.set(0, 0.026, sz);
      pSlideGroup.add(ser);
    }
    const pFrontPost = setShadow(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.006, 0.012, 0.012)), mats.steelMat)
    );
    pFrontPost.position.set(0, 0.049, -0.13);
    const pFrontDot = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.004, 0.004, 0.003)),
      mats.tritiumMat
    );
    pFrontDot.position.set(0, 0.051, -0.123);
    const pRearL = setShadow(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.008, 0.012, 0.012)), mats.steelMat)
    );
    pRearL.position.set(-0.009, 0.049, 0.068);
    const pRearR = pRearL.clone();
    pRearR.position.x = 0.009;
    const pRearDotL = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.003, 0.003, 0.003)),
      mats.tritiumMat
    );
    pRearDotL.position.set(-0.009, 0.051, 0.075);
    const pRearDotR = pRearDotL.clone();
    pRearDotR.position.x = 0.009;
    pSlideGroup.add(pSlide, pFrontPost, pFrontDot, pRearL, pRearR, pRearDotL, pRearDotR);

    const pMagGroup = new THREE.Group();
    const pMag = setShadow(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.025, 0.115, 0.036)), mats.steelMat)
    );
    pMag.position.set(0, -0.082, 0.055);
    pMag.rotation.x = -0.26;
    const pMagBase = setShadow(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.03, 0.014, 0.042)), mats.polymerMat)
    );
    pMagBase.position.set(0, -0.138, 0.07);
    pMagBase.rotation.x = -0.26;
    pMagGroup.add(pMag, pMagBase);

    const pFlash = buildMuzzleFlash(0.7, -0.185, 0.024);
    pistolGroup.add(
      pFrame,
      pGrip,
      pGuard,
      pTrigger,
      tacLightBody,
      tacLens,
      pBarrel,
      pSlideGroup,
      pMagGroup,
      pFlash
    );
    return { group: pistolGroup, magazine: pMagGroup, slideOrBolt: pSlideGroup, muzzleFlash: pFlash };
  }

  // SNIPER (KR-700 PRECISION)
  const sniperGroup = new THREE.Group();
  const sChassis = setShadow(
    new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.054, 0.062, 0.46)), mats.oliveMat)
  );
  sChassis.position.set(0, -0.004, -0.06);
  const sReceiver = setShadow(
    new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.024, 0.024, 0.25, 14)), mats.steelMat)
  );
  sReceiver.rotation.x = Math.PI / 2;
  sReceiver.position.set(0, 0.032, -0.02);
  const sBarrel = setShadow(
    new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.014, 0.018, 0.56, 14)), mats.steelMat)
  );
  sBarrel.rotation.x = Math.PI / 2;
  sBarrel.position.set(0, 0.032, -0.42);
  const sBrake = setShadow(
    new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.04, 0.034, 0.09)), mats.receiverMat)
  );
  sBrake.position.set(0, 0.032, -0.71);

  const sStock = setShadow(
    new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.044, 0.098, 0.25)), mats.oliveMat)
  );
  sStock.position.set(0, -0.018, 0.245);
  const sCheekRest = setShadow(
    new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.048, 0.028, 0.13)), mats.polymerMat)
  );
  sCheekRest.position.set(0, 0.038, 0.24);
  const sButtPad = setShadow(
    new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.046, 0.11, 0.022)), mats.receiverMat)
  );
  sButtPad.position.set(0, -0.02, 0.375);

  const sGrip = setShadow(
    new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.036, 0.108, 0.044)), mats.polymerMat)
  );
  sGrip.position.set(0, -0.078, 0.1);
  sGrip.rotation.x = -0.28;

  // Folding Front Bipod
  const sBipodMount = setShadow(
    new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.042, 0.022, 0.04)), mats.steelMat)
  );
  sBipodMount.position.set(0, -0.04, -0.28);
  const sBipodL = setShadow(
    new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.0085, 0.0085, 0.21, 8)), mats.receiverMat)
  );
  sBipodL.rotation.x = Math.PI / 2;
  sBipodL.position.set(-0.032, -0.036, -0.37);
  const sBipodR = sBipodL.clone();
  sBipodR.position.x = 0.032;

  // Precision Variable Optic + Parallax/Elevation Turrets + Coated Lens
  const sScopeMount1 = setShadow(
    new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.028, 0.034, 0.026)), mats.receiverMat)
  );
  sScopeMount1.position.set(0, 0.068, -0.08);
  const sScopeMount2 = sScopeMount1.clone();
  sScopeMount2.position.z = 0.04;
  const sScopeTube = setShadow(
    new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.021, 0.021, 0.29, 16)), mats.steelMat)
  );
  sScopeTube.rotation.x = Math.PI / 2;
  sScopeTube.position.set(0, 0.095, -0.02);
  const sScopeBell = setShadow(
    new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.03, 0.022, 0.09, 16)), mats.steelMat)
  );
  sScopeBell.rotation.x = Math.PI / 2;
  sScopeBell.position.set(0, 0.095, -0.19);
  const sScopeOcular = setShadow(
    new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.024, 0.024, 0.065, 16)), mats.receiverMat)
  );
  sScopeOcular.rotation.x = Math.PI / 2;
  sScopeOcular.position.set(0, 0.095, 0.135);
  const sScopeLens = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.022, 16)), mats.glassMat);
  sScopeLens.position.set(0, 0.095, 0.168);
  const sFrontLens = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.027, 16)), mats.glassMat);
  sFrontLens.rotation.y = Math.PI;
  sFrontLens.position.set(0, 0.095, -0.236);
  const sTurretTop = setShadow(
    new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.012, 0.012, 0.026, 12)), mats.chromeMat)
  );
  sTurretTop.position.set(0, 0.123, -0.02);
  const sTurretSide = setShadow(
    new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.011, 0.011, 0.024, 12)), mats.chromeMat)
  );
  sTurretSide.rotation.z = Math.PI / 2;
  sTurretSide.position.set(-0.028, 0.095, -0.02);

  const sBoltGroup = new THREE.Group();
  const sBoltStem = setShadow(
    new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.006, 0.006, 0.056, 8)), mats.chromeMat)
  );
  sBoltStem.rotation.z = Math.PI / 2;
  sBoltStem.position.set(0.034, 0.032, 0.04);
  const sBoltKnob = setShadow(
    new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.013, 10, 10)), mats.receiverMat)
  );
  sBoltKnob.position.set(0.062, 0.022, 0.04);
  sBoltGroup.add(sBoltStem, sBoltKnob);

  const sMagGroup = new THREE.Group();
  const sMag = setShadow(
    new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.034, 0.088, 0.084)), mats.steelMat)
  );
  sMag.position.set(0, -0.068, -0.04);
  sMagGroup.add(sMag);

  const sFlash = buildMuzzleFlash(1.35, -0.77, 0.032);
  sniperGroup.add(
    sChassis,
    sReceiver,
    sBarrel,
    sBrake,
    sStock,
    sCheekRest,
    sButtPad,
    sGrip,
    sBipodMount,
    sBipodL,
    sBipodR,
    sScopeMount1,
    sScopeMount2,
    sScopeTube,
    sScopeBell,
    sScopeOcular,
    sScopeLens,
    sFrontLens,
    sTurretTop,
    sTurretSide,
    sBoltGroup,
    sMagGroup,
    sFlash
  );
  return { group: sniperGroup, magazine: sMagGroup, slideOrBolt: sBoltGroup, muzzleFlash: sFlash };
}

interface WeaponModelRig extends BuiltWeaponAssembly {
  hipPos: THREE.Vector3;
  adsPos: THREE.Vector3;
  rightHandPos: THREE.Vector3;
  rightHandRot: THREE.Euler;
  leftHandPos: THREE.Vector3;
  leftHandRot: THREE.Euler;
}

export class WeaponViewmodelManager {
  public readonly root = new THREE.Group();
  private readonly holderGroup = new THREE.Group();
  private readonly armsGroup = new THREE.Group();
  private readonly rightArmGroup = new THREE.Group();
  private readonly leftArmGroup = new THREE.Group();
  private readonly muzzleLight: THREE.PointLight;
  private readonly rigs: Record<WeaponId, WeaponModelRig>;
  private readonly disposables: Array<{ dispose: () => void }> = [];
  private readonly sleeveMat: THREE.MeshStandardMaterial;
  private readonly gloveMat: THREE.MeshStandardMaterial;
  private readonly watchAccentMat: THREE.MeshStandardMaterial;
  private readonly cloakMaterials: THREE.MeshStandardMaterial[] = [];

  private activeWeapon: WeaponId = 'rifle';
  private provisionalArmsVisible = true;
  private recoilZ = 0;
  private recoilRotX = 0;
  private slideBlowback = 0;
  private muzzleTimer = 0;
  private bobTime = 0;
  private adsAlpha = 0;
  private switchOffsetY = 0;
  private swayX = 0;
  private swayY = 0;
  private landingDip = 0;

  constructor() {
    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      this.disposables.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      this.disposables.push(m);
      return m;
    };

    const microTex = createWeaponMicroTextures();
    this.disposables.push(microTex);

    const receiverMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#20262e',
        normalMap: microTex.metalNormal,
        normalScale: new THREE.Vector2(0.35, 0.35),
        roughnessMap: microTex.metalRoughness,
        roughness: 0.42,
        metalness: 0.84,
      })
    );
    const polymerMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#2b3036',
        normalMap: microTex.polymerNormal,
        normalScale: new THREE.Vector2(0.55, 0.55),
        roughnessMap: microTex.polymerRoughness,
        roughness: 0.8,
        metalness: 0.1,
      })
    );
    const tanMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#73644c',
        normalMap: microTex.polymerNormal,
        normalScale: new THREE.Vector2(0.4, 0.4),
        roughness: 0.62,
        metalness: 0.16,
      })
    );
    const oliveMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#3f4b3b',
        normalMap: microTex.polymerNormal,
        normalScale: new THREE.Vector2(0.4, 0.4),
        roughness: 0.64,
        metalness: 0.18,
      })
    );
    const steelMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#15181c',
        normalMap: microTex.metalNormal,
        normalScale: new THREE.Vector2(0.3, 0.3),
        roughnessMap: microTex.metalRoughness,
        roughness: 0.3,
        metalness: 0.92,
      })
    );
    const chromeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#6b7280',
        roughness: 0.22,
        metalness: 0.96,
      })
    );
    const glassMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0.28,
        roughness: 0.08,
        metalness: 0.92,
      })
    );
    const sleeveMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#2f3730',
        normalMap: microTex.polymerNormal,
        normalScale: new THREE.Vector2(0.35, 0.35),
        roughness: 0.86,
        metalness: 0.04,
      })
    );
    const gloveMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#1a1e24', roughness: 0.65, metalness: 0.14 })
    );
    const knuckleMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#343b45', roughness: 0.38, metalness: 0.42 })
    );
    const watchAccentMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#d97706',
        emissive: '#d97706',
        emissiveIntensity: 0.4,
        roughness: 0.3,
        metalness: 0.75,
      })
    );

    this.sleeveMat = sleeveMat;
    this.gloveMat = gloveMat;
    this.watchAccentMat = watchAccentMat;
    this.cloakMaterials.push(
      receiverMat,
      polymerMat,
      tanMat,
      oliveMat,
      steelMat,
      chromeMat,
      sleeveMat,
      gloveMat,
      knuckleMat,
      watchAccentMat
    );

    const redReticleMat = trackMat(new THREE.MeshBasicMaterial({ color: '#ff4d2e' }));
    const tritiumMat = trackMat(new THREE.MeshBasicMaterial({ color: '#4ade80' }));
    const flashMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: '#ffcf6b',
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );

    // --- FIRST-PERSON OPERATOR ARMS & GLOVED HANDS ---
    const rPalm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.056, 0.068, 0.088)), gloveMat);
    rPalm.position.set(0, -0.01, 0.01);
    const rKnuckle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.058, 0.022, 0.044)), knuckleMat);
    rKnuckle.position.set(0.004, 0.018, -0.015);
    const rThumb = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.022, 0.022, 0.056)), gloveMat);
    rThumb.position.set(-0.028, 0.018, -0.018);
    rThumb.rotation.y = 0.28;
    const rFingers = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.046, 0.058, 0.036)), gloveMat);
    rFingers.position.set(-0.006, -0.016, -0.042);
    const rTriggerFinger = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.016, 0.016, 0.052)),
      gloveMat
    );
    rTriggerFinger.position.set(0.022, 0.015, -0.046);
    const rWrist = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.032, 0.036, 0.07, 12)),
      gloveMat
    );
    rWrist.rotation.x = Math.PI / 2;
    rWrist.position.set(0.01, -0.016, 0.08);
    const rSleeve = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.042, 0.056, 0.36, 14)),
      sleeveMat
    );
    rSleeve.rotation.x = Math.PI / 2 - 0.14;
    rSleeve.rotation.z = -0.22;
    rSleeve.position.set(0.06, -0.052, 0.27);
    this.rightArmGroup.add(rPalm, rKnuckle, rThumb, rFingers, rTriggerFinger, rWrist, rSleeve);

    const lPalm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.062, 0.05, 0.088)), gloveMat);
    lPalm.position.set(0, -0.005, 0);
    const lKnuckle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.064, 0.02, 0.042)), knuckleMat);
    lKnuckle.position.set(-0.01, 0.015, -0.01);
    const lThumb = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.022, 0.022, 0.058)), gloveMat);
    lThumb.position.set(-0.024, 0.022, -0.022);
    lThumb.rotation.y = -0.22;
    const lWrapFingers = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.042, 0.048, 0.054)),
      gloveMat
    );
    lWrapFingers.position.set(0.024, 0.014, -0.014);
    const lWrist = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.032, 0.036, 0.07, 12)),
      gloveMat
    );
    lWrist.rotation.x = Math.PI / 2;
    lWrist.rotation.z = 0.28;
    lWrist.position.set(-0.024, -0.024, 0.072);
    const lWatchBand = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.038, 0.038, 0.026, 12)),
      steelMat
    );
    lWatchBand.rotation.x = Math.PI / 2;
    lWatchBand.rotation.z = 0.28;
    lWatchBand.position.set(-0.028, -0.026, 0.082);
    const lWatchFace = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.024, 0.012, 0.026)),
      watchAccentMat
    );
    lWatchFace.position.set(-0.046, -0.002, 0.082);
    const lSleeve = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.042, 0.058, 0.38, 14)),
      sleeveMat
    );
    lSleeve.rotation.x = Math.PI / 2 - 0.18;
    lSleeve.rotation.z = 0.42;
    lSleeve.position.set(-0.12, -0.085, 0.24);
    this.leftArmGroup.add(
      lPalm,
      lKnuckle,
      lThumb,
      lWrapFingers,
      lWrist,
      lWatchBand,
      lWatchFace,
      lSleeve
    );
    this.armsGroup.add(this.rightArmGroup, this.leftArmGroup);

    const sharedMats: WeaponMaterials = {
      receiverMat,
      polymerMat,
      tanMat,
      oliveMat,
      steelMat,
      chromeMat,
      glassMat,
      redReticleMat,
      tritiumMat,
      flashMat,
    };

    const rifleBuilt = buildDetailedWeaponAssembly('rifle', sharedMats, trackGeo);
    const pistolBuilt = buildDetailedWeaponAssembly('pistol', sharedMats, trackGeo);
    pistolBuilt.group.visible = false;
    const sniperBuilt = buildDetailedWeaponAssembly('sniper', sharedMats, trackGeo);
    sniperBuilt.group.visible = false;

    this.rigs = {
      rifle: {
        ...rifleBuilt,
        hipPos: new THREE.Vector3(0.24, -0.23, -0.44),
        adsPos: new THREE.Vector3(0.0, -0.146, -0.31),
        rightHandPos: new THREE.Vector3(0.008, -0.062, 0.105),
        rightHandRot: new THREE.Euler(0.18, 0, 0),
        leftHandPos: new THREE.Vector3(-0.022, -0.052, -0.245),
        leftHandRot: new THREE.Euler(0.05, 0.14, 0.12),
      },
      pistol: {
        ...pistolBuilt,
        hipPos: new THREE.Vector3(0.22, -0.21, -0.42),
        adsPos: new THREE.Vector3(0.0, -0.102, -0.34),
        rightHandPos: new THREE.Vector3(0.006, -0.055, 0.058),
        rightHandRot: new THREE.Euler(0.16, 0, 0),
        leftHandPos: new THREE.Vector3(-0.022, -0.072, 0.068),
        leftHandRot: new THREE.Euler(0.14, 0.32, 0.25),
      },
      sniper: {
        ...sniperBuilt,
        hipPos: new THREE.Vector3(0.25, -0.24, -0.46),
        adsPos: new THREE.Vector3(0.0, -0.135, -0.25),
        rightHandPos: new THREE.Vector3(0.008, -0.058, 0.105),
        rightHandRot: new THREE.Euler(0.16, 0, 0),
        leftHandPos: new THREE.Vector3(-0.022, -0.036, -0.22),
        leftHandRot: new THREE.Euler(0.04, 0.12, 0.12),
      },
    };

    this.holderGroup.add(rifleBuilt.group, pistolBuilt.group, sniperBuilt.group, this.armsGroup);
    this.syncArmAttachment('rifle');

    this.muzzleLight = new THREE.PointLight('#ffaa33', 0, 12, 2);
    this.muzzleLight.position.set(0, 0.04, -0.75);
    this.holderGroup.add(this.muzzleLight);

    this.root.add(this.holderGroup);
    this.root.position.copy(this.rigs.rifle.hipPos);
  }

  private syncArmAttachment(weaponId: WeaponId): void {
    const rig = this.rigs[weaponId];
    this.rightArmGroup.position.copy(rig.rightHandPos);
    this.rightArmGroup.rotation.copy(rig.rightHandRot);
    this.leftArmGroup.position.copy(rig.leftHandPos);
    this.leftArmGroup.rotation.copy(rig.leftHandRot);
  }

  public setOperatorAppearance(operatorId: OperatorId): void {
    const meta = getOperatorMetadata(operatorId);
    this.sleeveMat.color.set(meta.sleeveColor);
    this.gloveMat.color.set(meta.gloveColor);
    this.watchAccentMat.color.set(meta.accentColor);
    this.watchAccentMat.emissive.set(meta.accentColor);
  }

  public setCloakAlpha(alpha: number): void {
    const isCloaked = alpha < 0.99;
    for (let i = 0; i < this.cloakMaterials.length; i++) {
      const m = this.cloakMaterials[i];
      if (m.transparent !== isCloaked || Math.abs(m.opacity - alpha) > 0.01) {
        m.transparent = isCloaked;
        m.opacity = alpha;
        m.depthWrite = !isCloaked;
        m.needsUpdate = true;
      }
    }
  }

  public setProvisionalArmsVisible(visible: boolean): void {
    this.provisionalArmsVisible = visible;
    const isSniperScoped = this.activeWeapon === 'sniper' && this.adsAlpha > 0.72;
    this.armsGroup.visible = visible && !isSniperScoped;
  }

  public isProvisionalArmsVisible(): boolean {
    return this.provisionalArmsVisible;
  }

  public setWeapon(weaponId: WeaponId): void {
    if (this.activeWeapon === weaponId) return;
    this.rigs[this.activeWeapon].muzzleFlash.visible = false;
    this.rigs[this.activeWeapon].group.visible = false;
    this.activeWeapon = weaponId;
    this.rigs[weaponId].group.visible = true;
    this.rigs[weaponId].muzzleFlash.visible = false;
    this.armsGroup.visible = this.provisionalArmsVisible;
    this.syncArmAttachment(weaponId);
    this.muzzleLight.intensity = 0;
    this.adsAlpha = 0;
    this.switchOffsetY = -0.22;
    this.recoilZ = 0;
    this.recoilRotX = 0;
    this.slideBlowback = 0;
  }

  public addLookImpulse(dx: number, dy: number): void {
    const weight = this.activeWeapon === 'sniper' ? 1.25 : this.activeWeapon === 'pistol' ? 0.65 : 0.95;
    this.swayX = THREE.MathUtils.clamp(this.swayX - dx * 0.00028 * weight, -0.025, 0.025);
    this.swayY = THREE.MathUtils.clamp(this.swayY + dy * 0.00024 * weight, -0.022, 0.022);
  }

  public triggerLandingImpulse(impactSpeed: number): void {
    this.landingDip = THREE.MathUtils.clamp(impactSpeed * 0.0055, 0.012, 0.045);
  }

  public triggerShot(isAiming: boolean): void {
    const isSniper = this.activeWeapon === 'sniper';
    const isPistol = this.activeWeapon === 'pistol';
    this.recoilZ = isSniper ? 0.098 : isAiming ? 0.032 : isPistol ? 0.044 : 0.058;
    this.recoilRotX = isSniper ? 0.145 : isAiming ? 0.038 : isPistol ? 0.092 : 0.068;
    this.slideBlowback = isPistol ? 0.056 : isSniper ? 0.068 : 0;

    this.muzzleTimer = isSniper ? 0.08 : 0.052;
    const flash = this.rigs[this.activeWeapon].muzzleFlash;
    flash.visible = true;
    flash.rotation.z = Math.random() * Math.PI * 2;
    const s = 0.88 + Math.random() * 0.42;
    flash.scale.set(s, s, s);
    this.muzzleLight.intensity = isSniper ? 7.5 : 4.8;
  }

  public getMuzzleWorldPosition(target: THREE.Vector3): THREE.Vector3 {
    this.rigs[this.activeWeapon].muzzleFlash.getWorldPosition(target);
    return target;
  }

  public update(
    delta: number,
    params: {
      isAiming: boolean;
      isMoving: boolean;
      isSprinting: boolean;
      isReloading: boolean;
      reloadProgress: number;
      isGrounded: boolean;
    }
  ): void {
    const rig = this.rigs[this.activeWeapon];
    const { isAiming, isMoving, isSprinting, isReloading, reloadProgress, isGrounded } = params;

    const targetAds = isAiming && !isReloading && !isSprinting ? 1 : 0;
    this.adsAlpha = THREE.MathUtils.damp(this.adsAlpha, targetAds, 14, delta);

    const visibleModel = !(this.activeWeapon === 'sniper' && this.adsAlpha > 0.72);
    rig.group.visible = visibleModel;
    this.armsGroup.visible = visibleModel && this.provisionalArmsVisible;

    this.switchOffsetY = THREE.MathUtils.damp(this.switchOffsetY, 0, 14, delta);
    this.swayX = THREE.MathUtils.damp(this.swayX, 0, 10, delta);
    this.swayY = THREE.MathUtils.damp(this.swayY, 0, 10, delta);
    this.landingDip = THREE.MathUtils.damp(this.landingDip, 0, 12, delta);

    const baseX = THREE.MathUtils.lerp(rig.hipPos.x, rig.adsPos.x, this.adsAlpha);
    const baseY = THREE.MathUtils.lerp(rig.hipPos.y, rig.adsPos.y, this.adsAlpha);
    const baseZ = THREE.MathUtils.lerp(rig.hipPos.z, rig.adsPos.z, this.adsAlpha);

    let bobX = 0;
    let bobY = 0;
    let sprintTiltY = 0;
    let sprintTiltX = 0;
    if (isMoving && isGrounded) {
      const freq = isSprinting ? 13.5 : 8.5;
      this.bobTime += delta * freq;
      const amp = (isSprinting ? 0.019 : 0.0095) * (1 - this.adsAlpha * 0.85);
      bobX = Math.cos(this.bobTime * 0.5) * amp;
      bobY = Math.abs(Math.sin(this.bobTime)) * -amp * 1.15;
    } else {
      this.bobTime += delta * 1.8;
      bobY = Math.sin(this.bobTime) * 0.0018 * (1 - this.adsAlpha * 0.7);
    }

    if (isSprinting && !isReloading) {
      sprintTiltY = 0.44;
      sprintTiltX = -0.15;
    }

    let reloadTiltZ = 0;
    let reloadTiltX = 0;
    let magOffsetY = 0;
    if (isReloading) {
      const p = reloadProgress;
      const envelope = Math.sin(Math.min(1, p) * Math.PI);
      reloadTiltZ = envelope * 0.56;
      reloadTiltX = envelope * 0.3;
      if (p > 0.15 && p < 0.75) {
        const magPhase = Math.sin(((p - 0.15) / 0.6) * Math.PI);
        magOffsetY = -magPhase * 0.18;
      }
    }

    this.recoilZ = THREE.MathUtils.damp(this.recoilZ, 0, 16, delta);
    this.recoilRotX = THREE.MathUtils.damp(this.recoilRotX, 0, 14, delta);
    this.slideBlowback = THREE.MathUtils.damp(this.slideBlowback, 0, 20, delta);

    if (rig.slideOrBolt) {
      rig.slideOrBolt.position.z = this.slideBlowback;
    }

    if (this.muzzleTimer > 0) {
      this.muzzleTimer -= delta;
      if (this.muzzleTimer <= 0) {
        rig.muzzleFlash.visible = false;
        this.muzzleLight.intensity = 0;
      }
    }

    const swayFactor = 1 - this.adsAlpha * 0.7;
    this.root.position.set(
      baseX + bobX + this.swayX * swayFactor,
      baseY + bobY + this.switchOffsetY - this.landingDip + this.swayY * swayFactor,
      baseZ + this.recoilZ
    );

    this.holderGroup.rotation.x = THREE.MathUtils.damp(
      this.holderGroup.rotation.x,
      this.recoilRotX + sprintTiltX + reloadTiltX - this.swayY * 1.2 * swayFactor,
      18,
      delta
    );
    this.holderGroup.rotation.y = THREE.MathUtils.damp(
      this.holderGroup.rotation.y,
      sprintTiltY + this.swayX * 1.5 * swayFactor,
      12,
      delta
    );
    this.holderGroup.rotation.z = THREE.MathUtils.damp(
      this.holderGroup.rotation.z,
      reloadTiltZ - this.swayX * 0.9 * swayFactor,
      12,
      delta
    );

    rig.magazine.position.y = magOffsetY;
    this.leftArmGroup.position.y = rig.leftHandPos.y + magOffsetY * 0.85;
    this.leftArmGroup.position.z =
      rig.leftHandPos.z + (isReloading ? Math.abs(magOffsetY) * 0.45 : 0);
  }

  public dispose(): void {
    for (const d of this.disposables) {
      d.dispose();
    }
  }
}
