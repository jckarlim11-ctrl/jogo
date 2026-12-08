import type { MapId } from '../../types/game';

export interface MapMetadata {
  id: MapId;
  name: string;
  subtitle: string;
  description: string;
  combatProfile: string;
  environment: string;
  accentColor: string;
}

export const MAP_CATALOG: MapMetadata[] = [
  {
    id: 'urban_strike',
    name: 'URBAN STRIKE',
    subtitle: 'Cidade Abandonada',
    description:
      'Ruas e becos estreitos cercados por prédios de diferentes alturas, carros abandonados, muros destruídos e barricadas para tiroteios rápidos.',
    combatProfile: 'Curta e média distância',
    environment: 'Urbano nublado',
    accentColor: '#f59e0b',
  },
  {
    id: 'military_base',
    name: 'MILITARY BASE',
    subtitle: 'Base Militar Moderna',
    description:
      'Complexo militar fortificado com hangares abertos, torres de vigilância, containers táticos, cercas perimetrais, portões e pátio de treinamento.',
    combatProfile: 'Média distância e flanqueamento',
    environment: 'Dia limpo',
    accentColor: '#22c55e',
  },
  {
    id: 'industrial_zone',
    name: 'INDUSTRIAL ZONE',
    subtitle: 'Complexo Fabril',
    description:
      'Fábricas, galpões, tubulações pesadas, silos de aço e passarelas elevadas com plataformas acessíveis para controle vertical do combate.',
    combatProfile: 'Vertical e corredores',
    environment: 'Entardecer industrial',
    accentColor: '#38bdf8',
  },
  {
    id: 'desert_outpost',
    name: 'DESERT OUTPOST',
    subtitle: 'Posto Avançado no Deserto',
    description:
      'Base militar árida cercada por montanhas ao fundo, bunkers de concreto, sacos de areia, torres de vigia e veículos militares abandonados.',
    combatProfile: 'Média e longa distância',
    environment: 'Deserto dourado',
    accentColor: '#fb923c',
  },
];

export function getMapMetadata(mapId: MapId): MapMetadata {
  return MAP_CATALOG.find((m) => m.id === mapId) ?? MAP_CATALOG[0];
}
