import * as THREE from 'three';
import type { MapBuildResult } from '../../types/game';
import type { ProceduralTextureSet } from '../textures';
import { MapBuilderContext } from './sharedBuilder';

export function buildDesertOutpostMap(
  textures: ProceduralTextureSet,
  enableShadows: boolean
): MapBuildResult {
  const ctx = new MapBuilderContext(
    'desert_outpost',
    'DESERT OUTPOST',
    { minX: -34.0, maxX: 34.0, minZ: -35.0, maxZ: 35.0 },
    textures,
    enableShadows
  );

  ctx.setupSkyAndLighting({
    sunDir: new THREE.Vector3(0.64, 0.56, -0.52),
    sunColor: '#ffe3b3',
    sunIntensity: 2.05,
    hemiSky: '#9fd0f5',
    hemiGround: '#b88c58',
    hemiIntensity: 0.76,
    rimColor: '#f5be7d',
    rimIntensity: 0.45,
    zenithColor: '#2d68a6',
    midSkyColor: '#82b4db',
    horizonColor: '#ebd4b0',
    fogColor: '#dec6a4',
    fogDensity: 0.008,
  });

  const desertSandMat = ctx.trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.sandGround,
      normalMap: textures.sandNormal,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughness: 0.94,
      metalness: 0.01,
    })
  );
  const desertWallMat = ctx.trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.desertConcrete,
      normalMap: textures.desertConcreteNormal,
      normalScale: new THREE.Vector2(0.8, 0.8),
      roughness: 0.88,
      metalness: 0.04,
    })
  );
  const gravelTrailMat = ctx.trackMat(
    new THREE.MeshStandardMaterial({
      color: '#b08b5c',
      map: textures.sandGround,
      normalMap: textures.sandNormal,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughness: 0.96,
      metalness: 0,
    })
  );

  ctx.addGroundPlanes(desertSandMat, gravelTrailMat, 76, 80);

  // Surrounding Sandstone Mountain Range & Mesas
  ctx.addMountainRing(22, 62, 114);

  // Subtle exterior desert sand dunes (outside play zone, low visual relief)
  const duneGeo = ctx.trackGeo(new THREE.SphereGeometry(14, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2));
  for (const [dx, dz, sx, sy] of [
    [-50, -35, 1.5, 0.25],
    [52, -28, 1.7, 0.28],
    [-48, 30, 1.4, 0.22],
    [48, 34, 1.6, 0.26],
  ]) {
    const dune = new THREE.Mesh(duneGeo, desertSandMat);
    dune.position.set(dx, -0.3, dz);
    dune.scale.set(sx, sy, sx);
    dune.receiveShadow = true;
    ctx.group.add(dune);
  }

  // Navigable Desert Military Bunkers
  ctx.addDesertBunker(-16.5, -14.0, 0);
  ctx.addDesertBunker(16.5, -14.0, 0);
  ctx.addDesertBunker(0, -25.0, 0);

  // Desert Guard Watchtowers
  ctx.addWatchtower(-24.5, 10.0, 6.2, true);
  ctx.addWatchtower(24.5, 10.0, 6.2, true);

  // Abandoned Desert Military Trucks & Wrecked Vehicles
  ctx.addMilitaryTruck(-8.5, 4.5, Math.PI / 2, true);
  ctx.addMilitaryTruck(9.5, -3.5, 0, true);
  ctx.addAbandonedCar(-14.5, 17.5, 0, '#856b4c', false);

  // Communications Dish Shelter at North Flank
  ctx.addBuilding(13.5, -28.0, 6.5, 4.4, 5.5, desertWallMat, 'comms-building');
  const dishMast = new THREE.Mesh(
    ctx.trackGeo(new THREE.CylinderGeometry(0.12, 0.16, 3.2, 8)),
    ctx.metalTrimMat
  );
  dishMast.position.set(13.5, 6.0, -28.0);
  const dishBowl = new THREE.Mesh(
    ctx.trackGeo(new THREE.SphereGeometry(1.3, 14, 8, 0, Math.PI * 2, 0, 1.05)),
    ctx.concreteMat
  );
  dishBowl.position.set(13.5, 7.6, -28.0);
  dishBowl.rotation.x = Math.PI * 0.72;
  ctx.group.add(dishMast, dishBowl);

  // Sandbag Defensive Emplacements, Containers & Ruined Walls
  ctx.addSandbagWall(0, 11.5, 4.6, 0);
  ctx.addSandbagWall(-4.2, -5.5, 3.8, 0);
  ctx.addSandbagWall(4.2, -5.5, 3.8, 0);
  ctx.addSandbagWall(13.5, 16.5, 4.0, Math.PI / 2);

  ctx.addContainer(-25.0, -2.0, 0, 0);
  ctx.addContainer(25.0, -2.0, 0, 1);
  ctx.addRuinedWall(0, 1.5, 5.8, 0);

  ctx.addMilitaryCrate(-3.5, 0, 19.5, 1.35, 0.12);
  ctx.addMilitaryCrate(3.5, 0, 19.5, 1.35, -0.15);
  ctx.addMilitaryCrate(-10.5, 0, -24.5, 1.4, 0.08);

  // Desert Scrub/Cacti (InstancedMesh), Sandstone Boulders (LOD) & Fuel Barrels (LOD)
  ctx.addHazardBarrelsLOD(
    [
      { x: -20.2, z: -14.0, color: 'amber' },
      { x: 20.2, z: -14.0, color: 'amber' },
      { x: -5.2, z: 19.6, color: 'red' },
      { x: 5.2, z: 19.6, color: 'slate' },
    ],
    true
  );
  ctx.addRockBouldersLOD(
    [
      { x: -29.5, z: -16.0, radius: 1.35, collider: true },
      { x: 29.5, z: -16.0, radius: 1.4, collider: true },
      { x: -29.5, z: 26.0, radius: 1.3, collider: true },
      { x: 29.5, z: 26.0, radius: 1.45, collider: true },
      { x: -42, z: -18, radius: 2.2 },
      { x: 43, z: -14, radius: 2.4 },
      { x: -44, z: 16, radius: 2.0 },
      { x: 44, z: 20, radius: 2.3 },
      { x: -22, z: -45, radius: 2.1 },
      { x: 24, z: -44, radius: 2.2 },
    ],
    true
  );
  ctx.addInstancedDesertScrub([
    { x: -29.5, z: -29.5, scale: 0.95 },
    { x: 29.5, z: -29.5, scale: 1.05 },
    { x: -29.5, z: 21.0, scale: 0.9 },
    { x: 29.5, z: 21.0, scale: 1.0 },
    { x: -41, z: -30, scale: 1.2 },
    { x: 41, z: -26, scale: 1.3 },
    { x: -42, z: 6, scale: 1.15 },
    { x: 42, z: 4, scale: 1.25 },
    { x: -40, z: 32, scale: 1.1 },
    { x: 40, z: 34, scale: 1.2 },
  ]);

  // Tan Desert Compound Perimeter Walls (with rocky foothills behind)
  ctx.addConcreteWall(0, -37.5, 73, 3.6, 1.0, false, desertWallMat);
  ctx.addConcreteWall(0, 37.5, 73, 3.6, 1.0, false, desertWallMat);
  ctx.addConcreteWall(-36, 0, 1.0, 3.6, 74, false, desertWallMat);
  ctx.addConcreteWall(36, 0, 1.0, 3.6, 74, false, desertWallMat);

  ctx.spawnPoints.push(
    new THREE.Vector3(-16.5, 0, -14.0),
    new THREE.Vector3(16.5, 0, -14.0),
    new THREE.Vector3(0, 0, -25.0),
    new THREE.Vector3(-8.5, 0, -14.5),
    new THREE.Vector3(8.5, 0, -14.5),
    new THREE.Vector3(-17.0, 0, 4.5),
    new THREE.Vector3(17.0, 0, 4.5),
    new THREE.Vector3(-5.0, 0, -30.5)
  );

  ctx.patrolWaypoints.push(
    new THREE.Vector3(-16.5, 0, -9.5),
    new THREE.Vector3(0, 0, -14.0),
    new THREE.Vector3(16.5, 0, -9.5),
    new THREE.Vector3(-17.5, 0, 2.0),
    new THREE.Vector3(0, 0, -2.0),
    new THREE.Vector3(17.5, 0, 2.0),
    new THREE.Vector3(-9.0, 0, 13.5),
    new THREE.Vector3(8.5, 0, 13.5),
    new THREE.Vector3(-4.5, 0, -30.5),
    new THREE.Vector3(5.5, 0, -30.5)
  );

  ctx.coverPoints.push(
    new THREE.Vector3(0, 0, 9.6),
    new THREE.Vector3(-4.2, 0, -7.2),
    new THREE.Vector3(4.2, 0, -7.2),
    new THREE.Vector3(0, 0, -0.4),
    new THREE.Vector3(-16.5, 0, -14.5),
    new THREE.Vector3(16.5, 0, -14.5)
  );

  return ctx.finalize(new THREE.Vector3(0, 1.72, 27), 0);
}
