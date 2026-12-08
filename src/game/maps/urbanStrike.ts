import * as THREE from 'three';
import type { MapBuildResult } from '../../types/game';
import type { ProceduralTextureSet } from '../textures';
import { MapBuilderContext } from './sharedBuilder';

export function buildUrbanStrikeMap(
  textures: ProceduralTextureSet,
  enableShadows: boolean
): MapBuildResult {
  const ctx = new MapBuilderContext(
    'urban_strike',
    'URBAN STRIKE',
    { minX: -34.0, maxX: 34.0, minZ: -35.0, maxZ: 35.0 },
    textures,
    enableShadows
  );

  ctx.setupSkyAndLighting({
    sunDir: new THREE.Vector3(0.55, 0.68, -0.48),
    sunColor: '#fff1d0',
    sunIntensity: 1.85,
    hemiSky: '#a8d0f0',
    hemiGround: '#4a453b',
    hemiIntensity: 0.74,
    rimColor: '#9ec5e8',
    rimIntensity: 0.45,
    zenithColor: '#2d5a88',
    midSkyColor: '#7aa3c7',
    horizonColor: '#c8d4dc',
    fogColor: '#bfc9d1',
    fogDensity: 0.0085,
  });

  const earthMat = ctx.trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.earthGround,
      normalMap: textures.earthNormal,
      normalScale: new THREE.Vector2(0.8, 0.8),
      roughness: 0.96,
      metalness: 0,
    })
  );
  const asphaltMat = ctx.trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.asphalt,
      normalMap: textures.asphaltNormal,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: textures.asphaltRoughness,
      roughness: 0.92,
      metalness: 0.04,
    })
  );
  const sidewalkMat = ctx.trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.concreteTile,
      normalMap: textures.concreteTileNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.82,
      metalness: 0.05,
    })
  );
  const buildingMat = ctx.trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.buildingFacade,
      normalMap: textures.buildingFacadeNormal,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughnessMap: textures.buildingFacadeRoughness,
      roughness: 0.75,
      metalness: 0.25,
    })
  );
  const roadLineMat = ctx.trackMat(
    new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.75,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );

  ctx.addGroundPlanes(earthMat, asphaltMat, 74, 78);

  // Raised Concrete Sidewalks & Alleys
  const addSidewalk = (x: number, z: number, w: number, d: number) => {
    const sw = new THREE.Mesh(ctx.trackGeo(new THREE.BoxGeometry(w, 0.06, d)), sidewalkMat);
    sw.position.set(x, 0.03, z);
    sw.receiveShadow = true;
    ctx.addStaticMesh(sw);
  };
  addSidewalk(-18, 0, 18, 68);
  addSidewalk(18, 0, 18, 68);
  addSidewalk(0, -29, 18, 12);
  addSidewalk(0, 29, 18, 12);

  // Road markings
  const dashGeo = ctx.trackGeo(new THREE.PlaneGeometry(0.28, 2.4));
  for (let z = -22; z <= 22; z += 5) {
    const dash = new THREE.Mesh(dashGeo, roadLineMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(0, 0.012, z);
    dash.receiveShadow = true;
    ctx.group.add(dash);
  }

  // Varying Height Urban Buildings forming streets & side alleys
  ctx.addBuilding(-25, -22, 12, 16, 14, buildingMat, 'building-nw');
  ctx.addBuilding(25, -22, 12, 20, 14, buildingMat, 'building-ne');
  ctx.addBuilding(-26, 2, 10, 11, 12, buildingMat, 'building-w');
  ctx.addBuilding(26, 2, 10, 14, 12, buildingMat, 'building-e');
  ctx.addBuilding(-24, 24, 13, 18, 12, buildingMat, 'building-sw');
  ctx.addBuilding(24, 24, 13, 12, 12, buildingMat, 'building-se');

  // Abandoned Cars along street & alleyways (axis-aligned 0 or PI/2 for tight AABBs)
  ctx.addAbandonedCar(-4.2, 9.0, 0, '#6b3328', false);
  ctx.addAbandonedCar(5.2, -1.5, Math.PI / 2, '#3a4b5c', false);
  ctx.addAbandonedCar(-11.5, -13.5, 0, '#2d2f33', true);
  ctx.addAbandonedCar(11.5, 11.5, Math.PI / 2, '#5a5038', false);

  // Destroyed Concrete Walls & Alley Breaches
  ctx.addRuinedWall(-7.5, -3.0, 5.4, Math.PI / 2);
  ctx.addRuinedWall(7.5, 5.0, 5.4, Math.PI / 2);
  ctx.addRuinedWall(0, -21.5, 7.2, 0);

  // Tactical Crates, Containers & Jersey Barricades
  ctx.addConcreteWall(-1.8, 2.0, 3.2, 1.25, 0.65, true);
  ctx.addConcreteWall(2.6, -9.5, 3.6, 1.25, 0.65, true);
  ctx.addContainer(-13.5, 1.5, 0, 0);
  ctx.addContainer(13.5, -7.5, 0, 1);

  ctx.addMilitaryCrate(-3.6, 0, 16.5, 1.35, 0.15);
  ctx.addMilitaryCrate(-2.1, 0, 16.8, 1.15, -0.1);
  ctx.addMilitaryCrate(-4.8, 0, -14.5, 1.45, 0.1);
  ctx.addMilitaryCrate(5.2, 0, -15.5, 1.35, -0.15);
  ctx.addMilitaryCrate(14.5, 0, -16.5, 1.3, 0.05);
  ctx.addMilitaryCrate(-15.0, 0, 14.0, 1.4, -0.12);

  // Urban Streetlights (InstancedMesh), LOD Hazard Barrels & Perimeter 3D Trees
  ctx.addStreetLights([
    { x: -9.1, z: -16, rotY: Math.PI / 2 },
    { x: -9.1, z: -2, rotY: Math.PI / 2 },
    { x: -9.1, z: 12, rotY: Math.PI / 2 },
    { x: 9.1, z: -16, rotY: -Math.PI / 2 },
    { x: 9.1, z: -2, rotY: -Math.PI / 2 },
    { x: 9.1, z: 12, rotY: -Math.PI / 2 },
  ]);
  ctx.addHazardBarrelsLOD(
    [
      { x: -16.2, z: 14.2, color: 'red' },
      { x: -16.4, z: 15.2, color: 'amber' },
      { x: 16.1, z: -16.3, color: 'red' },
      { x: -6.3, z: -14.8, color: 'slate' },
    ],
    true
  );
  ctx.addInstancedTrees([
    { x: -32.2, z: -10.5, scale: 1.05, collider: true },
    { x: 32.2, z: -10.5, scale: 1.1, collider: true },
    { x: -32.2, z: 12.5, scale: 0.95, collider: true },
    { x: 32.2, z: 12.5, scale: 1.0, collider: true },
    { x: -41, z: -32, scale: 1.3 },
    { x: 42, z: -34, scale: 1.4 },
    { x: -43, z: 22, scale: 1.25 },
    { x: 43, z: 26, scale: 1.35 },
  ]);

  // Compound Outer Concrete Perimeter Walls + Skyline Silhouettes
  ctx.addConcreteWall(0, -37.5, 73, 4.2, 1.0, false);
  ctx.addConcreteWall(0, 37.5, 73, 4.2, 1.0, false);
  ctx.addConcreteWall(-36, 0, 1.0, 4.2, 74, false);
  ctx.addConcreteWall(36, 0, 1.0, 4.2, 74, false);
  ctx.addSkylineRing('#525b66');

  ctx.spawnPoints.push(
    new THREE.Vector3(0, 0, -16),
    new THREE.Vector3(-12, 0, -19),
    new THREE.Vector3(12, 0, -13),
    new THREE.Vector3(-4.5, 0, -6.5),
    new THREE.Vector3(13, 0, 2),
    new THREE.Vector3(-15, 0, -6),
    new THREE.Vector3(4, 0, -27),
    new THREE.Vector3(-11, 0, -27)
  );

  ctx.patrolWaypoints.push(
    new THREE.Vector3(-14, 0, -19),
    new THREE.Vector3(0, 0, -17),
    new THREE.Vector3(14, 0, -13),
    new THREE.Vector3(-17, 0, 0),
    new THREE.Vector3(0, 0, -4.5),
    new THREE.Vector3(15, 0, 2),
    new THREE.Vector3(-13, 0, 10),
    new THREE.Vector3(11, 0, 16),
    new THREE.Vector3(-5, 0, -27),
    new THREE.Vector3(6, 0, -27)
  );

  ctx.coverPoints.push(
    new THREE.Vector3(-1.8, 0, 0.2),
    new THREE.Vector3(2.6, 0, -11.2),
    new THREE.Vector3(-4.8, 0, -16.4),
    new THREE.Vector3(5.2, 0, -17.3),
    new THREE.Vector3(-9.2, 0, -3.0),
    new THREE.Vector3(9.2, 0, 5.0)
  );

  return ctx.finalize(new THREE.Vector3(0, 1.72, 26), 0);
}
