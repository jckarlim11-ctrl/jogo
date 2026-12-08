import * as THREE from 'three';
import type { GraphicsQuality } from '../types/game';

export interface ProceduralTextureSet {
  asphalt: THREE.CanvasTexture;
  asphaltNormal: THREE.CanvasTexture;
  asphaltRoughness: THREE.CanvasTexture;

  concrete: THREE.CanvasTexture;
  concreteNormal: THREE.CanvasTexture;
  concreteRoughness: THREE.CanvasTexture;
  concreteAo: THREE.CanvasTexture;

  concreteTile: THREE.CanvasTexture;
  concreteTileNormal: THREE.CanvasTexture;

  containerOlive: THREE.CanvasTexture;
  containerRust: THREE.CanvasTexture;
  containerSlate: THREE.CanvasTexture;
  containerNormal: THREE.CanvasTexture;
  containerRoughness: THREE.CanvasTexture;

  crate: THREE.CanvasTexture;
  crateNormal: THREE.CanvasTexture;

  buildingFacade: THREE.CanvasTexture;
  buildingFacadeNormal: THREE.CanvasTexture;
  buildingFacadeRoughness: THREE.CanvasTexture;

  targetFace: THREE.CanvasTexture;

  earthGround: THREE.CanvasTexture;
  earthNormal: THREE.CanvasTexture;

  sandGround: THREE.CanvasTexture;
  sandNormal: THREE.CanvasTexture;

  desertConcrete: THREE.CanvasTexture;
  desertConcreteNormal: THREE.CanvasTexture;

  industrialFloor: THREE.CanvasTexture;
  industrialFloorNormal: THREE.CanvasTexture;
  industrialFloorRoughness: THREE.CanvasTexture;

  corrugatedMetal: THREE.CanvasTexture;
  corrugatedNormal: THREE.CanvasTexture;

  rustSteel: THREE.CanvasTexture;
  rustSteelNormal: THREE.CanvasTexture;
  rustSteelRoughness: THREE.CanvasTexture;

  hazardStripe: THREE.CanvasTexture;

  treeBark: THREE.CanvasTexture;
  treeBarkNormal: THREE.CanvasTexture;

  dispose: () => void;
}

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
  isColor = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  } else {
    tex.colorSpace = THREE.NoColorSpace;
  }
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createPrng(seedInit: number): () => number {
  let seed = seedInit >>> 0;
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function addNoiseGrain(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  alpha: number,
  step = 2,
  seed = 1337
): void {
  const rand = createPrng(seed);
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const v = Math.floor(rand() * 255);
      ctx.fillStyle = `rgba(${v},${v},${v},${alpha})`;
      ctx.fillRect(x, y, step, step);
    }
  }
}

/**
 * Generates a Sobel tangent-space Normal Map directly from an input canvas luminance heightfield.
 */
function buildNormalCanvas(source: HTMLCanvasElement, strength = 2.4): HTMLCanvasElement {
  const w = source.width;
  const h = source.height;
  const srcCtx = source.getContext('2d')!;
  const srcData = srcCtx.getImageData(0, 0, w, h).data;
  const [outCanvas, outCtx] = makeCanvas(w, h);
  const outImg = outCtx.createImageData(w, h);
  const out = outImg.data;

  const sampleLuma = (x: number, y: number): number => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    const idx = (wy * w + wx) * 4;
    return (srcData[idx] * 0.299 + srcData[idx + 1] * 0.587 + srcData[idx + 2] * 0.114) / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sampleLuma(x - 1, y - 1);
      const t = sampleLuma(x, y - 1);
      const tr = sampleLuma(x + 1, y - 1);
      const l = sampleLuma(x - 1, y);
      const r = sampleLuma(x + 1, y);
      const bl = sampleLuma(x - 1, y + 1);
      const b = sampleLuma(x, y + 1);
      const br = sampleLuma(x + 1, y + 1);

      const dX = tr + 2 * r + br - (tl + 2 * l + bl);
      const dY = bl + 2 * b + br - (tl + 2 * t + tr);

      let nx = -dX * strength;
      let ny = -dY * strength;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len;
      ny /= len;
      nz /= len;

      const idx = (y * w + x) * 4;
      out[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      out[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      out[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      out[idx + 3] = 255;
    }
  }
  outCtx.putImageData(outImg, 0, 0);
  return outCanvas;
}

/**
 * Generates a linear Roughness or AO grayscale map derived from luminance contrast.
 */
function buildScalarCanvas(
  source: HTMLCanvasElement,
  minVal: number,
  maxVal: number,
  invert = false
): HTMLCanvasElement {
  const w = source.width;
  const h = source.height;
  const srcData = source.getContext('2d')!.getImageData(0, 0, w, h).data;
  const [outCanvas, outCtx] = makeCanvas(w, h);
  const outImg = outCtx.createImageData(w, h);
  const out = outImg.data;

  for (let i = 0; i < srcData.length; i += 4) {
    let luma = (srcData[i] * 0.299 + srcData[i + 1] * 0.587 + srcData[i + 2] * 0.114) / 255;
    if (invert) luma = 1 - luma;
    const v = Math.round((minVal + luma * (maxVal - minVal)) * 255);
    out[i] = v;
    out[i + 1] = v;
    out[i + 2] = v;
    out[i + 3] = 255;
  }
  outCtx.putImageData(outImg, 0, 0);
  return outCanvas;
}

/**
 * Shared compact weapon PBR micro-normal & roughness maps (used in FPS viewmodels & showcases).
 */
export function createWeaponMicroTextures(): {
  metalNormal: THREE.CanvasTexture;
  metalRoughness: THREE.CanvasTexture;
  polymerNormal: THREE.CanvasTexture;
  polymerRoughness: THREE.CanvasTexture;
  dispose: () => void;
} {
  const [mCanvas, mCtx] = makeCanvas(128, 128);
  mCtx.fillStyle = '#808080';
  mCtx.fillRect(0, 0, 128, 128);
  const randM = createPrng(771);
  for (let y = 0; y < 128; y++) {
    const tone = Math.floor(110 + randM() * 35);
    mCtx.fillStyle = `rgb(${tone},${tone},${tone})`;
    mCtx.fillRect(0, y, 128, 1);
  }
  addNoiseGrain(mCtx, 128, 128, 0.08, 1, 772);
  const metalNormal = finalizeTexture(buildNormalCanvas(mCanvas, 1.3), 2, 2, 2, false);
  const metalRoughness = finalizeTexture(buildScalarCanvas(mCanvas, 0.24, 0.44, true), 2, 2, 2, false);

  const [pCanvas, pCtx] = makeCanvas(128, 128);
  pCtx.fillStyle = '#7a7a7a';
  pCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 4) {
    for (let x = 0; x < 128; x += 4) {
      pCtx.fillStyle = (x + y) % 8 === 0 ? '#969696' : '#585858';
      pCtx.fillRect(x, y, 2, 2);
    }
  }
  addNoiseGrain(pCtx, 128, 128, 0.09, 1, 881);
  const polymerNormal = finalizeTexture(buildNormalCanvas(pCanvas, 2.1), 2, 4, 4, false);
  const polymerRoughness = finalizeTexture(buildScalarCanvas(pCanvas, 0.62, 0.86, true), 2, 4, 4, false);

  return {
    metalNormal,
    metalRoughness,
    polymerNormal,
    polymerRoughness,
    dispose: () => {
      metalNormal.dispose();
      metalRoughness.dispose();
      polymerNormal.dispose();
      polymerRoughness.dispose();
    },
  };
}

export function createProceduralTextures(
  renderer: THREE.WebGLRenderer,
  quality: GraphicsQuality = 'medium'
): ProceduralTextureSet {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const anisotropy =
    quality === 'low' ? 1 : quality === 'medium' ? Math.min(maxAniso, 4) : Math.min(maxAniso, 8);
  const res = quality === 'low' ? 256 : 512;
  const smallRes = quality === 'low' ? 128 : 256;
  const s = res / 512;
  const ss = smallRes / 256;
  const allTextures: THREE.CanvasTexture[] = [];

  const register = (
    canvas: HTMLCanvasElement,
    repeatX: number,
    repeatY: number,
    isColor = true
  ): THREE.CanvasTexture => {
    const tex = finalizeTexture(canvas, anisotropy, repeatX, repeatY, isColor);
    allTextures.push(tex);
    return tex;
  };

  // 1. Asphalt Urban Road (with aggregate + tar cracks + roughness + normal)
  const [asphCanvas, asphCtx] = makeCanvas(res, res);
  asphCtx.fillStyle = '#292d34';
  asphCtx.fillRect(0, 0, res, res);
  addNoiseGrain(asphCtx, res, res, 0.09, 2, 101);
  const randA = createPrng(102);
  for (let i = 0; i < Math.round(2200 * s); i++) {
    const x = randA() * res;
    const y = randA() * res;
    asphCtx.fillStyle = randA() > 0.5 ? 'rgba(205,210,220,0.11)' : 'rgba(12,14,18,0.2)';
    asphCtx.fillRect(x, y, 2 * s, 2 * s);
  }
  asphCtx.strokeStyle = 'rgba(12, 14, 18, 0.58)';
  asphCtx.lineWidth = Math.max(1, 2 * s);
  asphCtx.beginPath();
  asphCtx.moveTo(0, res * 0.5);
  asphCtx.lineTo(res * 0.35, res * 0.52);
  asphCtx.lineTo(res * 0.65, res * 0.48);
  asphCtx.lineTo(res, res * 0.51);
  asphCtx.stroke();
  const asphalt = register(asphCanvas, 14, 14, true);
  const asphaltNormal = register(buildNormalCanvas(asphCanvas, 2.0), 14, 14, false);
  const asphaltRoughness = register(buildScalarCanvas(asphCanvas, 0.7, 0.96, true), 14, 14, false);

  // 2. Precast Concrete Wall (panels, tie holes, moisture weathering, AO & normal)
  const [concCanvas, concCtx] = makeCanvas(res, res);
  concCtx.fillStyle = '#8b9094';
  concCtx.fillRect(0, 0, res, res);
  addNoiseGrain(concCtx, res, res, 0.065, 2, 201);
  concCtx.strokeStyle = 'rgba(34, 38, 42, 0.55)';
  concCtx.lineWidth = Math.max(1.5, 3 * s);
  for (let i = 0; i <= res; i += res / 2) {
    concCtx.beginPath();
    concCtx.moveTo(i, 0);
    concCtx.lineTo(i, res);
    concCtx.stroke();
    concCtx.beginPath();
    concCtx.moveTo(0, i);
    concCtx.lineTo(res, i);
    concCtx.stroke();
  }
  concCtx.fillStyle = 'rgba(30, 33, 38, 0.72)';
  for (const py of [0.125, 0.375, 0.625, 0.875]) {
    for (const px of [0.125, 0.375, 0.625, 0.875]) {
      concCtx.beginPath();
      concCtx.arc(px * res, py * res, Math.max(2, 4 * s), 0, Math.PI * 2);
      concCtx.fill();
    }
  }
  const grime = concCtx.createLinearGradient(0, res * 0.7, 0, res);
  grime.addColorStop(0, 'rgba(35, 34, 30, 0)');
  grime.addColorStop(1, 'rgba(32, 31, 27, 0.28)');
  concCtx.fillStyle = grime;
  concCtx.fillRect(0, res * 0.7, res, res * 0.3);
  const concrete = register(concCanvas, 2, 1, true);
  const concreteNormal = register(buildNormalCanvas(concCanvas, 2.3), 2, 1, false);
  const concreteRoughness = register(buildScalarCanvas(concCanvas, 0.74, 0.95, true), 2, 1, false);
  const concreteAo = register(buildScalarCanvas(concCanvas, 0.62, 1.0, false), 2, 1, false);

  // 3. Concrete Sidewalk / Plaza Tiles
  const [tileCanvas, tileCtx] = makeCanvas(res, res);
  tileCtx.fillStyle = '#7c8185';
  tileCtx.fillRect(0, 0, res, res);
  addNoiseGrain(tileCtx, res, res, 0.06, 2, 301);
  tileCtx.strokeStyle = 'rgba(40, 43, 48, 0.56)';
  tileCtx.lineWidth = Math.max(1.5, 3 * s);
  for (let i = 0; i <= res; i += res / 4) {
    tileCtx.beginPath();
    tileCtx.moveTo(i, 0);
    tileCtx.lineTo(i, res);
    tileCtx.stroke();
    tileCtx.beginPath();
    tileCtx.moveTo(0, i);
    tileCtx.lineTo(res, i);
    tileCtx.stroke();
  }
  const concreteTile = register(tileCanvas, 4, 4, true);
  const concreteTileNormal = register(buildNormalCanvas(tileCanvas, 2.2), 4, 4, false);

  // 4. Corrugated Shipping Containers + Shared Corrugation Height Normal/Roughness
  const [cHeightCanvas, cHeightCtx] = makeCanvas(res, smallRes);
  cHeightCtx.fillStyle = '#808080';
  cHeightCtx.fillRect(0, 0, res, smallRes);
  for (let x = 0; x < res; x += Math.max(4, Math.round(16 * s))) {
    cHeightCtx.fillStyle = '#383838';
    cHeightCtx.fillRect(x, 0, Math.max(2, 6 * s), smallRes);
    cHeightCtx.fillStyle = '#d4d4d4';
    cHeightCtx.fillRect(x + Math.max(2, 6 * s), 0, Math.max(2, 5 * s), smallRes);
  }
  cHeightCtx.fillStyle = '#2c2c2c';
  cHeightCtx.fillRect(0, 0, res, Math.round(18 * ss));
  cHeightCtx.fillRect(0, smallRes - Math.round(18 * ss), res, Math.round(18 * ss));
  const containerNormal = register(buildNormalCanvas(cHeightCanvas, 3.0), 1, 1, false);
  const containerRoughness = register(
    buildScalarCanvas(cHeightCanvas, 0.42, 0.72, true),
    1,
    1,
    false
  );

  const buildContainerTex = (baseHex: string, stripeHex: string, code: string, seed: number) => {
    const [c, ctx] = makeCanvas(res, smallRes);
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, res, smallRes);
    const step = Math.max(4, Math.round(16 * s));
    for (let x = 0; x < res; x += step) {
      ctx.fillStyle = 'rgba(0,0,0,0.24)';
      ctx.fillRect(x, 0, Math.max(2, 5 * s), smallRes);
      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      ctx.fillRect(x + Math.max(2, 6 * s), 0, Math.max(2, 4 * s), smallRes);
    }
    ctx.fillStyle = 'rgba(18, 22, 26, 0.5)';
    ctx.fillRect(0, 0, res, Math.round(18 * ss));
    ctx.fillRect(0, smallRes - Math.round(18 * ss), res, Math.round(18 * ss));
    ctx.fillStyle = stripeHex;
    ctx.fillRect(28 * s, 42 * ss, 114 * s, 28 * ss);
    ctx.fillStyle = '#f8fafc';
    ctx.font = `bold ${Math.round(18 * s)}px monospace`;
    ctx.fillText(code, 38 * s, 62 * ss);
    addNoiseGrain(ctx, res, smallRes, 0.045, 2, seed);
    return register(c, 1, 1, true);
  };

  const containerOlive = buildContainerTex('#4a5542', '#d97706', 'KRL-04', 401);
  const containerRust = buildContainerTex('#7c3a2d', '#e2e8f0', 'SEC-11', 402);
  const containerSlate = buildContainerTex('#364454', '#f59e0b', 'TAC-08', 403);

  // 5. Military Supply Crate
  const [crateCanvas, crateCtx] = makeCanvas(smallRes, smallRes);
  crateCtx.fillStyle = '#6b5b43';
  crateCtx.fillRect(0, 0, smallRes, smallRes);
  for (let y = 0; y < smallRes; y += Math.max(8, Math.round(42 * ss))) {
    crateCtx.fillStyle = 'rgba(28, 22, 14, 0.42)';
    crateCtx.fillRect(0, y, smallRes, Math.max(2, 3 * ss));
  }
  addNoiseGrain(crateCtx, smallRes, smallRes, 0.065, 2, 501);
  crateCtx.strokeStyle = '#3d3324';
  crateCtx.lineWidth = Math.max(6, 22 * ss);
  crateCtx.strokeRect(11 * ss, 11 * ss, smallRes - 22 * ss, smallRes - 22 * ss);
  crateCtx.beginPath();
  crateCtx.moveTo(20 * ss, 20 * ss);
  crateCtx.lineTo(smallRes - 20 * ss, smallRes - 20 * ss);
  crateCtx.lineWidth = Math.max(4, 14 * ss);
  crateCtx.stroke();
  crateCtx.fillStyle = 'rgba(245, 158, 11, 0.85)';
  crateCtx.font = `bold ${Math.round(20 * ss)}px monospace`;
  crateCtx.fillText('AMMO // 5.56', 54 * ss, 134 * ss);
  const crate = register(crateCanvas, 1, 1, true);
  const crateNormal = register(buildNormalCanvas(crateCanvas, 2.4), 1, 1, false);

  // 6. Urban Building Facade (windows, frames, concrete courses + normal/roughness)
  const [bldCanvas, bldCtx] = makeCanvas(res, res);
  bldCtx.fillStyle = '#5c626b';
  bldCtx.fillRect(0, 0, res, res);
  addNoiseGrain(bldCtx, res, res, 0.055, 2, 601);
  for (let row = 0; row < 4; row++) {
    const y0 = row * (res / 4);
    bldCtx.fillStyle = '#474c54';
    bldCtx.fillRect(0, y0, res, 18 * s);
    for (let col = 0; col < 4; col++) {
      const x0 = col * (res / 4) + 20 * s;
      const wy = y0 + 32 * s;
      bldCtx.fillStyle = '#22272e';
      bldCtx.fillRect(x0 - 4 * s, wy - 4 * s, 96 * s, 80 * s);
      const glassGrad = bldCtx.createLinearGradient(x0, wy, x0 + 88 * s, wy + 72 * s);
      glassGrad.addColorStop(0, '#1e2c3a');
      glassGrad.addColorStop(0.55, '#2b3e52');
      glassGrad.addColorStop(1, '#16202b');
      bldCtx.fillStyle = glassGrad;
      bldCtx.fillRect(x0, wy, 88 * s, 72 * s);
      bldCtx.fillStyle = '#1b1f25';
      bldCtx.fillRect(x0 + 42 * s, wy, 4 * s, 72 * s);
    }
  }
  const buildingFacade = register(bldCanvas, 2, 2, true);
  const buildingFacadeNormal = register(buildNormalCanvas(bldCanvas, 2.2), 2, 2, false);
  const buildingFacadeRoughness = register(
    buildScalarCanvas(bldCanvas, 0.25, 0.88, false),
    2,
    2,
    false
  );

  // 7. Tactical Range Target Silhouette
  const [tgtCanvas, tgtCtx] = makeCanvas(smallRes, smallRes);
  tgtCtx.fillStyle = '#1e242c';
  tgtCtx.fillRect(0, 0, smallRes, smallRes);
  tgtCtx.strokeStyle = '#64748b';
  tgtCtx.lineWidth = Math.max(2, 4 * ss);
  tgtCtx.beginPath();
  tgtCtx.arc(128 * ss, 128 * ss, 96 * ss, 0, Math.PI * 2);
  tgtCtx.stroke();
  tgtCtx.beginPath();
  tgtCtx.arc(128 * ss, 128 * ss, 62 * ss, 0, Math.PI * 2);
  tgtCtx.stroke();
  tgtCtx.fillStyle = '#ef4444';
  tgtCtx.beginPath();
  tgtCtx.arc(128 * ss, 128 * ss, 28 * ss, 0, Math.PI * 2);
  tgtCtx.fill();
  tgtCtx.fillStyle = '#fef3c7';
  tgtCtx.beginPath();
  tgtCtx.arc(128 * ss, 128 * ss, 10 * ss, 0, Math.PI * 2);
  tgtCtx.fill();
  const targetFace = register(tgtCanvas, 1, 1, true);

  // 8. Perimeter Earth / Gravel Ground
  const [earthCanvas, earthCtx] = makeCanvas(res, res);
  earthCtx.fillStyle = '#4e4b42';
  earthCtx.fillRect(0, 0, res, res);
  addNoiseGrain(earthCtx, res, res, 0.09, 2, 701);
  const randE = createPrng(702);
  for (let i = 0; i < Math.round(700 * s); i++) {
    earthCtx.fillStyle =
      randE() > 0.5 ? 'rgba(110, 104, 88, 0.3)' : 'rgba(42, 40, 34, 0.3)';
    earthCtx.fillRect(randE() * res, randE() * res, 4 * s, 3 * s);
  }
  const earthGround = register(earthCanvas, 24, 24, true);
  const earthNormal = register(buildNormalCanvas(earthCanvas, 2.2), 24, 24, false);

  // 9. Rippled Desert Sand Ground
  const [sandCanvas, sandCtx] = makeCanvas(res, res);
  sandCtx.fillStyle = '#c89e68';
  sandCtx.fillRect(0, 0, res, res);
  const rStep = Math.max(4, Math.round(16 * s));
  for (let y = 0; y < res; y += rStep) {
    const ripple = sandCtx.createLinearGradient(0, y, 0, y + rStep);
    ripple.addColorStop(0, 'rgba(255, 232, 194, 0.18)');
    ripple.addColorStop(0.5, 'rgba(130, 88, 42, 0.16)');
    ripple.addColorStop(1, 'rgba(255, 232, 194, 0.1)');
    sandCtx.fillStyle = ripple;
    sandCtx.fillRect(0, y, res, rStep);
  }
  addNoiseGrain(sandCtx, res, res, 0.075, 2, 801);
  const randS = createPrng(802);
  for (let i = 0; i < Math.round(900 * s); i++) {
    sandCtx.fillStyle =
      randS() > 0.5 ? 'rgba(142, 98, 52, 0.25)' : 'rgba(235, 200, 148, 0.22)';
    sandCtx.fillRect(randS() * res, randS() * res, 3 * s, 2 * s);
  }
  const sandGround = register(sandCanvas, 16, 16, true);
  const sandNormal = register(buildNormalCanvas(sandCanvas, 2.5), 16, 16, false);

  // 10. Tan Desert Military Concrete
  const [dConcCanvas, dConcCtx] = makeCanvas(res, res);
  dConcCtx.fillStyle = '#b79d79';
  dConcCtx.fillRect(0, 0, res, res);
  addNoiseGrain(dConcCtx, res, res, 0.065, 2, 901);
  dConcCtx.strokeStyle = 'rgba(92, 74, 48, 0.42)';
  dConcCtx.lineWidth = Math.max(1.5, 3 * s);
  for (let i = 0; i <= res; i += res / 2) {
    dConcCtx.beginPath();
    dConcCtx.moveTo(i, 0);
    dConcCtx.lineTo(i, res);
    dConcCtx.stroke();
    dConcCtx.beginPath();
    dConcCtx.moveTo(0, i);
    dConcCtx.lineTo(res, i);
    dConcCtx.stroke();
  }
  const dGrime = dConcCtx.createLinearGradient(0, res * 0.74, 0, res);
  dGrime.addColorStop(0, 'rgba(110, 82, 48, 0)');
  dGrime.addColorStop(1, 'rgba(110, 82, 48, 0.3)');
  dConcCtx.fillStyle = dGrime;
  dConcCtx.fillRect(0, res * 0.74, res, res * 0.26);
  const desertConcrete = register(dConcCanvas, 2, 1, true);
  const desertConcreteNormal = register(buildNormalCanvas(dConcCanvas, 2.1), 2, 1, false);

  // 11. Industrial Factory Concrete Slab (oil stains + expansion seams + specular variation)
  const [indCanvas, indCtx] = makeCanvas(res, res);
  indCtx.fillStyle = '#4c525a';
  indCtx.fillRect(0, 0, res, res);
  addNoiseGrain(indCtx, res, res, 0.075, 2, 1001);
  indCtx.strokeStyle = 'rgba(22, 26, 32, 0.65)';
  indCtx.lineWidth = Math.max(1.5, 4 * s);
  for (let i = 0; i <= res; i += res / 4) {
    indCtx.beginPath();
    indCtx.moveTo(i, 0);
    indCtx.lineTo(i, res);
    indCtx.stroke();
    indCtx.beginPath();
    indCtx.moveTo(0, i);
    indCtx.lineTo(res, i);
    indCtx.stroke();
  }
  const randI = createPrng(1002);
  for (let i = 0; i < 18; i++) {
    indCtx.fillStyle = 'rgba(16, 18, 22, 0.28)';
    indCtx.beginPath();
    indCtx.arc(randI() * res, randI() * res, (12 + randI() * 24) * s, 0, Math.PI * 2);
    indCtx.fill();
  }
  const industrialFloor = register(indCanvas, 10, 10, true);
  const industrialFloorNormal = register(buildNormalCanvas(indCanvas, 2.0), 10, 10, false);
  const industrialFloorRoughness = register(
    buildScalarCanvas(indCanvas, 0.32, 0.88, false),
    10,
    10,
    false
  );

  // 12. Corrugated Hangar & Factory Cladding
  const [corrCanvas, corrCtx] = makeCanvas(smallRes, smallRes);
  corrCtx.fillStyle = '#626b75';
  corrCtx.fillRect(0, 0, smallRes, smallRes);
  const corrStep = Math.max(4, Math.round(12 * ss));
  for (let x = 0; x < smallRes; x += corrStep) {
    corrCtx.fillStyle = 'rgba(0,0,0,0.24)';
    corrCtx.fillRect(x, 0, Math.max(2, 4 * ss), smallRes);
    corrCtx.fillStyle = 'rgba(255,255,255,0.13)';
    corrCtx.fillRect(x + Math.max(2, 5 * ss), 0, Math.max(1, 3 * ss), smallRes);
  }
  corrCtx.fillStyle = 'rgba(28, 32, 38, 0.4)';
  corrCtx.fillRect(0, smallRes * 0.48, smallRes, Math.max(3, 6 * ss));
  addNoiseGrain(corrCtx, smallRes, smallRes, 0.045, 2, 1101);
  const corrugatedMetal = register(corrCanvas, 4, 2, true);
  const corrugatedNormal = register(buildNormalCanvas(corrCanvas, 2.8), 4, 2, false);

  // 13. Weathered Industrial Rust Steel
  const [rustCanvas, rustCtx] = makeCanvas(smallRes, smallRes);
  rustCtx.fillStyle = '#53453d';
  rustCtx.fillRect(0, 0, smallRes, smallRes);
  addNoiseGrain(rustCtx, smallRes, smallRes, 0.09, 2, 1201);
  const randR = createPrng(1202);
  for (let i = 0; i < 36; i++) {
    rustCtx.fillStyle =
      randR() > 0.45 ? 'rgba(138, 66, 38, 0.34)' : 'rgba(62, 68, 74, 0.36)';
    rustCtx.fillRect(randR() * (smallRes - 16), randR() * (smallRes - 16), 24 * ss, 18 * ss);
  }
  rustCtx.strokeStyle = 'rgba(30, 26, 24, 0.55)';
  rustCtx.lineWidth = Math.max(1.5, 3 * ss);
  rustCtx.strokeRect(2, 2, smallRes - 4, smallRes - 4);
  const rustSteel = register(rustCanvas, 2, 2, true);
  const rustSteelNormal = register(buildNormalCanvas(rustCanvas, 2.2), 2, 2, false);
  const rustSteelRoughness = register(
    buildScalarCanvas(rustCanvas, 0.45, 0.9, true),
    2,
    2,
    false
  );

  // 14. Industrial Hazard Warning Stripes
  const [hazCanvas, hazCtx] = makeCanvas(256, 64);
  hazCtx.fillStyle = '#eab308';
  hazCtx.fillRect(0, 0, 256, 64);
  hazCtx.fillStyle = '#18181b';
  for (let x = -64; x < 320; x += 32) {
    hazCtx.beginPath();
    hazCtx.moveTo(x, 64);
    hazCtx.lineTo(x + 16, 64);
    hazCtx.lineTo(x + 48, 0);
    hazCtx.lineTo(x + 32, 0);
    hazCtx.closePath();
    hazCtx.fill();
  }
  const hazardStripe = register(hazCanvas, 3, 1, true);

  // 15. Natural Tree Bark (for 3D foliage props)
  const [barkCanvas, barkCtx] = makeCanvas(smallRes, smallRes);
  barkCtx.fillStyle = '#4e3b2b';
  barkCtx.fillRect(0, 0, smallRes, smallRes);
  const randB = createPrng(1401);
  for (let x = 0; x < smallRes; x += Math.max(2, Math.round(5 * ss))) {
    barkCtx.fillStyle = randB() > 0.5 ? 'rgba(32, 22, 14, 0.45)' : 'rgba(98, 76, 56, 0.3)';
    barkCtx.fillRect(x, 0, Math.max(2, 4 * ss), smallRes);
  }
  addNoiseGrain(barkCtx, smallRes, smallRes, 0.08, 2, 1402);
  const treeBark = register(barkCanvas, 1, 3, true);
  const treeBarkNormal = register(buildNormalCanvas(barkCanvas, 2.4), 1, 3, false);

  return {
    asphalt,
    asphaltNormal,
    asphaltRoughness,
    concrete,
    concreteNormal,
    concreteRoughness,
    concreteAo,
    concreteTile,
    concreteTileNormal,
    containerOlive,
    containerRust,
    containerSlate,
    containerNormal,
    containerRoughness,
    crate,
    crateNormal,
    buildingFacade,
    buildingFacadeNormal,
    buildingFacadeRoughness,
    targetFace,
    earthGround,
    earthNormal,
    sandGround,
    sandNormal,
    desertConcrete,
    desertConcreteNormal,
    industrialFloor,
    industrialFloorNormal,
    industrialFloorRoughness,
    corrugatedMetal,
    corrugatedNormal,
    rustSteel,
    rustSteelNormal,
    rustSteelRoughness,
    hazardStripe,
    treeBark,
    treeBarkNormal,
    dispose: () => {
      for (let i = 0; i < allTextures.length; i++) {
        allTextures[i].dispose();
      }
    },
  };
}
