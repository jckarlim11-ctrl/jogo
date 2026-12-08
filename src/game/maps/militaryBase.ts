import * as THREE from 'three';
import type { MapBuildResult } from '../../types/game';
import type { ProceduralTextureSet } from '../textures';
import { MapBuilderContext } from './sharedBuilder';

export function buildMilitaryBaseMap(
  textures: ProceduralTextureSet,
  enableShadows: boolean
): MapBuildResult {
  const ctx = new MapBuilderContext(
    'military_base',
    'MILITARY BASE',
    { minX: -34.0, maxX: 34.0, minZ: -35.0, maxZ: 35.0 },
    textures,
    enableShadows
  );

  ctx.setupSkyAndLighting({
    sunDir: new THREE.Vector3(0.42, 0.78, -0.45),
    sunColor: '#fff6e3',
    sunIntensity: 1.95,
    hemiSky: '#8cc4f0',
    hemiGround: '#545b4a',
    hemiIntensity: 0.72,
    rimColor: '#b3d9f7',
    rimIntensity: 0.42,
    zenithColor: '#1f538d',
    midSkyColor: '#639dd1',
    horizonColor: '#c9ddec',
    fogColor: '#c0d2e0',
    fogDensity: 0.0072,
  });

  const grassEarthMat = ctx.trackMat(
    new THREE.MeshStandardMaterial({
      color: '#5a624a',
      map: textures.earthGround,
      normalMap: textures.earthNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.94,
      metalness: 0,
    })
  );
  const baseConcreteMat = ctx.trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.concreteTile,
      normalMap: textures.concreteTileNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.82,
      metalness: 0.06,
    })
  );
  const tarmacMat = ctx.trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.asphalt,
      normalMap: textures.asphaltNormal,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: textures.asphaltRoughness,
      roughness: 0.9,
      metalness: 0.05,
    })
  );
  const paintLineMat = ctx.trackMat(
    new THREE.MeshStandardMaterial({
      color: '#facc15',
      roughness: 0.7,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );

  ctx.addGroundPlanes(grassEarthMat, baseConcreteMat, 74, 78);

  // Central Tarmac Runway / Training Courtyard Lane
  const runway = new THREE.Mesh(ctx.trackGeo(new THREE.PlaneGeometry(16, 72)), tarmacMat);
  runway.rotation.x = -Math.PI / 2;
  runway.position.set(0, 0.015, 0);
  runway.receiveShadow = true;
  ctx.addStaticMesh(runway);

  // Helipad / Tactical Training Yard Markings
  const ring = new THREE.Mesh(ctx.trackGeo(new THREE.RingGeometry(4.4, 4.9, 28)), paintLineMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(0, 0.025, 2);
  ctx.group.add(ring);

  // Two Large Navigable Military Hangars (open bays facing south toward yard)
  ctx.addHangar(-21, -20, 13, 6.2, 16, 0);
  ctx.addHangar(21, -20, 13, 6.2, 16, 0);

  // Interior Hangar Tactical Crates
  ctx.addMilitaryCrate(-23.5, 0, -23.0, 1.4, 0);
  ctx.addMilitaryCrate(23.5, 0, -23.0, 1.4, 0);

  // 3 Guard Watchtowers
  ctx.addWatchtower(-14.5, 19.5, 6.0, false);
  ctx.addWatchtower(14.5, 19.5, 6.0, false);
  ctx.addWatchtower(-11.0, -31.0, 6.4, false);

  // Security Checkpoint Gate on North Road
  ctx.addSecurityGate(0, -32.5);

  // Military Containers (Olive & Slate tactical stacks)
  ctx.addContainer(-10.0, 8.0, Math.PI / 2, 0);
  ctx.addContainer(-10.0, 8.0, Math.PI / 2, 2, 2.65);
  ctx.addContainer(10.0, -6.5, Math.PI / 2, 2);
  ctx.addContainer(-25.0, 6.0, 0, 0);
  ctx.addContainer(25.0, 8.0, 0, 1);

  // Military Armored Supply Trucks
  ctx.addMilitaryTruck(-11.5, -5.0, 0, false);
  ctx.addMilitaryTruck(12.5, 7.0, Math.PI / 2, false);

  // Training Range Cover Barriers & Sandbag Emplacements
  ctx.addConcreteWall(-3.2, -11.5, 3.8, 1.3, 0.7, true);
  ctx.addConcreteWall(3.2, -11.5, 3.8, 1.3, 0.7, true);
  ctx.addSandbagWall(0, -2.5, 4.2, 0);
  ctx.addSandbagWall(-20.0, 16.0, 3.8, Math.PI / 2);
  ctx.addSandbagWall(20.0, 16.0, 3.8, Math.PI / 2);
  ctx.addMilitaryCrate(-2.4, 0, 14.5, 1.3, 0.1);
  ctx.addMilitaryCrate(2.6, 0, 14.5, 1.3, -0.1);

  // Base Perimeter Treeline (InstancedMesh), Floodlights & LOD Fuel Drums
  ctx.addStreetLights([
    { x: -8.6, z: -20, rotY: Math.PI / 2 },
    { x: -8.6, z: -4, rotY: Math.PI / 2 },
    { x: -8.6, z: 12, rotY: Math.PI / 2 },
    { x: 8.6, z: -20, rotY: -Math.PI / 2 },
    { x: 8.6, z: -4, rotY: -Math.PI / 2 },
    { x: 8.6, z: 12, rotY: -Math.PI / 2 },
  ]);
  ctx.addHazardBarrelsLOD(
    [
      { x: -26.4, z: -24.5, color: 'amber' },
      { x: 26.4, z: -24.5, color: 'amber' },
      { x: -13.6, z: 9.6, color: 'red' },
      { x: 13.6, z: -8.0, color: 'slate' },
    ],
    true
  );
  ctx.addInstancedTrees([
    { x: -31.5, z: -28.0, scale: 1.0, collider: true },
    { x: 31.5, z: -28.0, scale: 1.05, collider: true },
    { x: -31.5, z: 28.0, scale: 1.1, collider: true },
    { x: 31.5, z: 28.0, scale: 0.95, collider: true },
    { x: -40, z: -28, scale: 1.3 },
    { x: -41, z: -10, scale: 1.4 },
    { x: -40, z: 12, scale: 1.25 },
    { x: -41, z: 28, scale: 1.35 },
    { x: 40, z: -26, scale: 1.3 },
    { x: 41, z: -6, scale: 1.45 },
    { x: 40, z: 14, scale: 1.3 },
    { x: 41, z: 30, scale: 1.25 },
  ]);

  // Chain-link Perimeter Fences & Reinforced Corner Walls
  ctx.addFenceSegment(-35, -36, -6.8, -36);
  ctx.addFenceSegment(6.8, -36, 35, -36);
  ctx.addFenceSegment(-35, 36, 35, 36);
  ctx.addFenceSegment(-35, -36, -35, 36);
  ctx.addFenceSegment(35, -36, 35, 36);
  ctx.addSkylineRing('#4d5852');

  ctx.spawnPoints.push(
    new THREE.Vector3(-21, 0, -18),
    new THREE.Vector3(21, 0, -18),
    new THREE.Vector3(0, 0, -18),
    new THREE.Vector3(-6.5, 0, -7.5),
    new THREE.Vector3(6.5, 0, -1.5),
    new THREE.Vector3(-17.5, 0, 10.0),
    new THREE.Vector3(17.5, 0, 12.0),
    new THREE.Vector3(0, 0, -26.0)
  );

  ctx.patrolWaypoints.push(
    new THREE.Vector3(-20, 0, -17),
    new THREE.Vector3(-11, 0, -16),
    new THREE.Vector3(0, 0, -17),
    new THREE.Vector3(11, 0, -16),
    new THREE.Vector3(20, 0, -17),
    new THREE.Vector3(-18, 0, 2),
    new THREE.Vector3(0, 0, 2),
    new THREE.Vector3(18, 0, 2),
    new THREE.Vector3(-7, 0, 14),
    new THREE.Vector3(7, 0, 14),
    new THREE.Vector3(0, 0, -26)
  );

  ctx.coverPoints.push(
    new THREE.Vector3(-3.2, 0, -13.2),
    new THREE.Vector3(3.2, 0, -13.2),
    new THREE.Vector3(0, 0, -4.2),
    new THREE.Vector3(-10.0, 0, 5.2),
    new THREE.Vector3(10.0, 0, -9.5),
    new THREE.Vector3(-20.0, 0, -14.0)
  );

  return ctx.finalize(new THREE.Vector3(0, 1.72, 27), 0);
}
