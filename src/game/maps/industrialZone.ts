import * as THREE from 'three';
import type { MapBuildResult } from '../../types/game';
import type { ProceduralTextureSet } from '../textures';
import { MapBuilderContext } from './sharedBuilder';

export function buildIndustrialZoneMap(
  textures: ProceduralTextureSet,
  enableShadows: boolean
): MapBuildResult {
  const ctx = new MapBuilderContext(
    'industrial_zone',
    'INDUSTRIAL ZONE',
    { minX: -34.0, maxX: 34.0, minZ: -35.0, maxZ: 35.0 },
    textures,
    enableShadows
  );

  ctx.setupSkyAndLighting({
    sunDir: new THREE.Vector3(-0.62, 0.52, -0.58),
    sunColor: '#ffdcb4',
    sunIntensity: 1.8,
    hemiSky: '#98adc4',
    hemiGround: '#3d3733',
    hemiIntensity: 0.72,
    rimColor: '#9ab9d9',
    rimIntensity: 0.48,
    zenithColor: '#2d3f59',
    midSkyColor: '#727f91',
    horizonColor: '#c9b8a8',
    fogColor: '#b8aea6',
    fogDensity: 0.0088,
  });

  const gravelMat = ctx.trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.earthGround,
      normalMap: textures.earthNormal,
      normalScale: new THREE.Vector2(0.8, 0.8),
      roughness: 0.96,
      metalness: 0.02,
    })
  );
  const floorMat = ctx.trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.industrialFloor,
      normalMap: textures.industrialFloorNormal,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: textures.industrialFloorRoughness,
      roughness: 0.84,
      metalness: 0.14,
    })
  );
  const factoryWallMat = ctx.trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.rustSteel,
      normalMap: textures.rustSteelNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: textures.rustSteelRoughness,
      roughness: 0.76,
      metalness: 0.48,
    })
  );

  ctx.addGroundPlanes(gravelMat, floorMat, 74, 78);

  // Flanking Factory Warehouses & Sheds (open bays facing central corridor)
  ctx.addHangar(-25.0, -14.0, 16, 7.2, 12, Math.PI / 2);
  ctx.addHangar(25.0, -14.0, 16, 7.2, 12, -Math.PI / 2);
  ctx.addBuilding(-26.0, 16.0, 12, 12, 14, factoryWallMat, 'factory-sw');
  ctx.addBuilding(26.0, 16.0, 12, 14, 14, factoryWallMat, 'factory-se');

  // Industrial Silos & Storage Tanks
  ctx.addIndustrialSilo(-16.0, -28.0, 2.2, 7.5);
  ctx.addIndustrialSilo(-10.5, -28.0, 1.9, 6.2);
  ctx.addIndustrialSilo(15.5, -28.0, 2.3, 8.0);
  ctx.addIndustrialSilo(16.5, 22.0, 2.0, 6.5);

  // Overhead Pipelines (walkable underneath) & Low Pipelines (tactical cover)
  ctx.addPipelineRun(0, -15.5, 28, 3.8, true);
  ctx.addPipelineRun(0, 10.5, 26, 3.8, true);
  ctx.addPipelineRun(-14.0, 0, 14, 0.85, false);
  ctx.addPipelineRun(14.5, -2.0, 14, 0.85, false);

  // Walkable Elevated Steel Platforms & Stairs (vertical gameplay!)
  ctx.addElevatedPlatformWithStairs(-5.5, -3.5, 5.4, 5.4, 2.1, 'south');
  ctx.addElevatedPlatformWithStairs(6.5, 3.5, 5.4, 5.4, 2.1, 'north');

  // Industrial Corridors with Shipping Containers & Crates
  ctx.addContainer(-5.5, -21.0, Math.PI / 2, 1);
  ctx.addContainer(6.5, -21.0, Math.PI / 2, 2);
  ctx.addContainer(-12.5, 16.0, 0, 0);
  ctx.addContainer(11.5, 14.5, 0, 1);

  ctx.addMilitaryCrate(-1.5, 0, 14.5, 1.4, 0);
  ctx.addMilitaryCrate(1.2, 0, 14.8, 1.2, 0.15);
  ctx.addMilitaryCrate(0, 0, -9.5, 1.4, 0);
  ctx.addConcreteWall(0, -29.5, 8.5, 1.4, 0.7, true);

  // Industrial Lighting, Hazard Barrels (LOD) & Exterior Foliage/Rocks
  ctx.addStreetLights([
    { x: -8.9, z: -20, rotY: Math.PI / 2 },
    { x: -8.9, z: 14, rotY: Math.PI / 2 },
    { x: 8.9, z: -20, rotY: -Math.PI / 2 },
    { x: 8.9, z: 14, rotY: -Math.PI / 2 },
  ]);
  ctx.addHazardBarrelsLOD(
    [
      { x: -18.8, z: -28.0, color: 'red' },
      { x: -19.2, z: -27.1, color: 'amber' },
      { x: 18.6, z: -28.0, color: 'red' },
      { x: 19.3, z: 22.0, color: 'slate' },
      { x: -14.4, z: 16.5, color: 'amber' },
    ],
    true
  );
  ctx.addRockBouldersLOD(
    [
      { x: -42, z: -24, radius: 1.8 },
      { x: 43, z: -22, radius: 2.0 },
      { x: -42, z: 28, radius: 1.7 },
      { x: 42, z: 26, radius: 1.9 },
    ],
    false
  );
  ctx.addInstancedTrees([
    { x: -41, z: -12, scale: 1.2 },
    { x: 41, z: -8, scale: 1.3 },
    { x: -42, z: 10, scale: 1.15 },
    { x: 42, z: 12, scale: 1.25 },
  ]);

  // Perimeter Industrial Walls + Distant Smokestack Skyline
  ctx.addConcreteWall(0, -37.5, 73, 4.4, 1.0, false, factoryWallMat);
  ctx.addConcreteWall(0, 37.5, 73, 4.4, 1.0, false, factoryWallMat);
  ctx.addConcreteWall(-36, 0, 1.0, 4.4, 74, false, factoryWallMat);
  ctx.addConcreteWall(36, 0, 1.0, 4.4, 74, false, factoryWallMat);
  ctx.addSkylineRing('#3e454d');

  ctx.spawnPoints.push(
    new THREE.Vector3(0, 0, -18),
    new THREE.Vector3(-22, 0, -14),
    new THREE.Vector3(22, 0, -14),
    new THREE.Vector3(-10, 0, -11),
    new THREE.Vector3(10, 0, -10),
    new THREE.Vector3(0, 0, 4),
    new THREE.Vector3(-4, 0, -26),
    new THREE.Vector3(5, 0, -26)
  );

  ctx.patrolWaypoints.push(
    new THREE.Vector3(-21, 0, -14),
    new THREE.Vector3(-11, 0, -14),
    new THREE.Vector3(0, 0, -18),
    new THREE.Vector3(11, 0, -14),
    new THREE.Vector3(21, 0, -14),
    new THREE.Vector3(-10.5, 0, 0),
    new THREE.Vector3(0.5, 0, 1),
    new THREE.Vector3(11, 0, 1),
    new THREE.Vector3(-6, 0, 12),
    new THREE.Vector3(6, 0, 12),
    new THREE.Vector3(0, 0, -26)
  );

  ctx.coverPoints.push(
    new THREE.Vector3(0, 0, -11.4),
    new THREE.Vector3(-5.5, 0, -23.6),
    new THREE.Vector3(6.5, 0, -23.6),
    new THREE.Vector3(-16.0, 0, 0),
    new THREE.Vector3(16.5, 0, -2.0),
    new THREE.Vector3(0, 0, -31.2)
  );

  return ctx.finalize(new THREE.Vector3(0, 1.72, 27), 0);
}
