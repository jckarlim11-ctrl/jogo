import type { MapBuildResult, MapId } from '../../types/game';
import type { ProceduralTextureSet } from '../textures';
import { buildDesertOutpostMap } from './desertOutpost';
import { buildIndustrialZoneMap } from './industrialZone';
import { buildMilitaryBaseMap } from './militaryBase';
import { buildUrbanStrikeMap } from './urbanStrike';

export { MAP_CATALOG, getMapMetadata, type MapMetadata } from './mapCatalog';

export function buildMapById(
  mapId: MapId,
  textures: ProceduralTextureSet,
  enableShadows: boolean
): MapBuildResult {
  switch (mapId) {
    case 'military_base':
      return buildMilitaryBaseMap(textures, enableShadows);
    case 'industrial_zone':
      return buildIndustrialZoneMap(textures, enableShadows);
    case 'desert_outpost':
      return buildDesertOutpostMap(textures, enableShadows);
    case 'urban_strike':
    default:
      return buildUrbanStrikeMap(textures, enableShadows);
  }
}
