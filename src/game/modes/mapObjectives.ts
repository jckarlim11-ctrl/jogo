import * as THREE from 'three';
import type { BombSiteDef, MapId } from '../../types/game';

export interface MovingTargetLane {
  center: THREE.Vector3;
  axis: 'x' | 'z';
  span: number;
  speed: number;
  facingYaw: number;
}

export interface MapObjectivesSpec {
  bombSites: BombSiteDef[];
  northTeamSpawns: THREE.Vector3[];
  southTeamSpawns: THREE.Vector3[];
  trainingLanes: MovingTargetLane[];
}

export function getMapObjectivesSpec(mapId: MapId): MapObjectivesSpec {
  switch (mapId) {
    case 'military_base':
      return {
        bombSites: [
          {
            id: 'A',
            label: 'PONTO A · HANGAR OESTE',
            position: new THREE.Vector3(-20.5, 0, -16.5),
            radius: 3.4,
          },
          {
            id: 'B',
            label: 'PONTO B · HANGAR LESTE',
            position: new THREE.Vector3(20.5, 0, -16.5),
            radius: 3.4,
          },
        ],
        northTeamSpawns: [
          new THREE.Vector3(-21, 0, -23),
          new THREE.Vector3(21, 0, -23),
          new THREE.Vector3(0, 0, -26),
          new THREE.Vector3(-8, 0, -24),
          new THREE.Vector3(8, 0, -24),
        ],
        southTeamSpawns: [
          new THREE.Vector3(0, 0, 27),
          new THREE.Vector3(-6, 0, 26),
          new THREE.Vector3(6, 0, 26),
          new THREE.Vector3(-12, 0, 25),
          new THREE.Vector3(12, 0, 25),
        ],
        trainingLanes: [
          { center: new THREE.Vector3(0, 0, 10), axis: 'x', span: 4.5, speed: 1.5, facingYaw: 0 },
          { center: new THREE.Vector3(-14, 0, 2), axis: 'z', span: 3.6, speed: 1.8, facingYaw: Math.PI * 0.2 },
          { center: new THREE.Vector3(16, 0, -2), axis: 'z', span: 3.8, speed: 2.0, facingYaw: -Math.PI * 0.2 },
          { center: new THREE.Vector3(0, 0, -18), axis: 'x', span: 5.5, speed: 2.2, facingYaw: 0 },
        ],
      };

    case 'industrial_zone':
      return {
        bombSites: [
          {
            id: 'A',
            label: 'PONTO A · GALPÃO OESTE',
            position: new THREE.Vector3(-18.5, 0, -14.0),
            radius: 3.4,
          },
          {
            id: 'B',
            label: 'PONTO B · GALPÃO LESTE',
            position: new THREE.Vector3(18.5, 0, -14.0),
            radius: 3.4,
          },
        ],
        northTeamSpawns: [
          new THREE.Vector3(0, 0, -26),
          new THREE.Vector3(-6, 0, -26),
          new THREE.Vector3(6, 0, -26),
          new THREE.Vector3(-21, 0, -16),
          new THREE.Vector3(21, 0, -16),
        ],
        southTeamSpawns: [
          new THREE.Vector3(0, 0, 27),
          new THREE.Vector3(-5, 0, 26),
          new THREE.Vector3(5, 0, 26),
          new THREE.Vector3(-12, 0, 24),
          new THREE.Vector3(12, 0, 24),
        ],
        trainingLanes: [
          { center: new THREE.Vector3(0, 0, 18.5), axis: 'x', span: 4.5, speed: 1.5, facingYaw: 0 },
          { center: new THREE.Vector3(-13, 0, 6), axis: 'z', span: 3.2, speed: 1.8, facingYaw: Math.PI * 0.15 },
          { center: new THREE.Vector3(13, 0, -8), axis: 'x', span: 3.5, speed: 2.0, facingYaw: -Math.PI * 0.15 },
          { center: new THREE.Vector3(0, 0, -18), axis: 'x', span: 5.0, speed: 2.3, facingYaw: 0 },
        ],
      };

    case 'desert_outpost':
      return {
        bombSites: [
          {
            id: 'A',
            label: 'PONTO A · BUNKER OESTE',
            position: new THREE.Vector3(-16.5, 0, -12.5),
            radius: 3.4,
          },
          {
            id: 'B',
            label: 'PONTO B · BUNKER LESTE',
            position: new THREE.Vector3(16.5, 0, -12.5),
            radius: 3.4,
          },
        ],
        northTeamSpawns: [
          new THREE.Vector3(0, 0, -25),
          new THREE.Vector3(-6, 0, -29),
          new THREE.Vector3(6, 0, -29),
          new THREE.Vector3(-16.5, 0, -16),
          new THREE.Vector3(16.5, 0, -16),
        ],
        southTeamSpawns: [
          new THREE.Vector3(0, 0, 27),
          new THREE.Vector3(-7, 0, 26),
          new THREE.Vector3(7, 0, 26),
          new THREE.Vector3(-13, 0, 25),
          new THREE.Vector3(13, 0, 25),
        ],
        trainingLanes: [
          { center: new THREE.Vector3(0, 0, 15.5), axis: 'x', span: 4.5, speed: 1.5, facingYaw: 0 },
          { center: new THREE.Vector3(-15, 0, 3), axis: 'z', span: 3.6, speed: 1.8, facingYaw: Math.PI * 0.15 },
          { center: new THREE.Vector3(15, 0, 3), axis: 'z', span: 3.6, speed: 2.0, facingYaw: -Math.PI * 0.15 },
          { center: new THREE.Vector3(0, 0, -14), axis: 'x', span: 5.5, speed: 2.3, facingYaw: 0 },
        ],
      };

    case 'urban_strike':
    default:
      return {
        bombSites: [
          {
            id: 'A',
            label: 'PONTO A · BECO NOROESTE',
            position: new THREE.Vector3(-11.5, 0, -20.5),
            radius: 3.4,
          },
          {
            id: 'B',
            label: 'PONTO B · PRAÇA LESTE',
            position: new THREE.Vector3(11.5, 0, -18.5),
            radius: 3.4,
          },
        ],
        northTeamSpawns: [
          new THREE.Vector3(0, 0, -27),
          new THREE.Vector3(-8, 0, -27),
          new THREE.Vector3(8, 0, -27),
          new THREE.Vector3(-14, 0, -24),
          new THREE.Vector3(14, 0, -24),
        ],
        southTeamSpawns: [
          new THREE.Vector3(0, 0, 26),
          new THREE.Vector3(-6, 0, 26),
          new THREE.Vector3(6, 0, 26),
          new THREE.Vector3(-11, 0, 23),
          new THREE.Vector3(11, 0, 23),
        ],
        trainingLanes: [
          { center: new THREE.Vector3(0, 0, 13.5), axis: 'x', span: 2.6, speed: 1.5, facingYaw: 0 },
          { center: new THREE.Vector3(-12.5, 0, -6), axis: 'z', span: 3.0, speed: 1.8, facingYaw: Math.PI * 0.15 },
          { center: new THREE.Vector3(11.5, 0, 2.5), axis: 'z', span: 3.0, speed: 2.0, facingYaw: -Math.PI * 0.15 },
          { center: new THREE.Vector3(0, 0, -16), axis: 'x', span: 3.4, speed: 2.2, facingYaw: 0 },
        ],
      };
  }
}
