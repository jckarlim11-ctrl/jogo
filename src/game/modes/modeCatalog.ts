import type { GameModeId, MatchConfig } from '../../types/game';

export interface GameModeMetadata {
  id: GameModeId;
  name: string;
  shortLabel: string;
  tagline: string;
  description: string;
  objectiveSummary: string;
  badge: string;
  accentColor: string;
  defaultCombatants: number;
  minCombatants: number;
  maxCombatants: number;
  combatantStep: number;
  defaultTimeLimitSec: number;
  defaultKillLimit: number;
  rules: string[];
}

export const MODE_CATALOG: GameModeMetadata[] = [
  {
    id: 'deathmatch',
    name: 'MATA-MATA',
    shortLabel: 'MATA-MATA',
    tagline: 'Todos contra todos · Limite de 30 eliminações',
    description:
      'Combate individual frenético contra até 9 bots adversários em arena aberta. Cada eliminação soma pontos e quem atingir 30 abates primeiro — ou liderar ao fim do tempo — vence.',
    objectiveSummary: 'Atinja 30 eliminações ou lidere o placar individual até o cronômetro zerar.',
    badge: 'FFA · ATÉ 10 COMBATENTES',
    accentColor: '#f59e0b',
    defaultCombatants: 10,
    minCombatants: 4,
    maxCombatants: 10,
    combatantStep: 2,
    defaultTimeLimitSec: 240,
    defaultKillLimit: 30,
    rules: [
      'Até 10 combatentes simultâneos (Você + até 9 bots)',
      'Bots também combatem entre si pelo placar',
      'Limite de 30 eliminações ou maior pontuação ao fim do tempo',
    ],
  },
  {
    id: 'team_elimination',
    name: 'ELIMINAÇÃO POR EQUIPES',
    shortLabel: 'EQUIPES',
    tagline: 'Azul vs Vermelho · 5v5 · Limite de 50 eliminações',
    description:
      'Esquadrão Azul contra Esquadrão Vermelho com distribuição automática de bots aliados e inimigos. Coordene fogo com sua equipe para alcançar 50 eliminações coletivas.',
    objectiveSummary: 'Sua equipe (AZUL) deve atingir 50 eliminações antes da equipe VERMELHA.',
    badge: '5v5 · PLACAR COLETIVO',
    accentColor: '#38bdf8',
    defaultCombatants: 10,
    minCombatants: 4,
    maxCombatants: 10,
    combatantStep: 2,
    defaultTimeLimitSec: 300,
    defaultKillLimit: 50,
    rules: [
      'Até 5 combatentes por equipe (Azul vs Vermelho)',
      'Identificação visual por uniforme e barra tática',
      'Placar individual e coletivo · Meta de 50 eliminações',
    ],
  },
  {
    id: 'training',
    name: 'TREINAMENTO',
    shortLabel: 'TREINO',
    tagline: 'Alvos móveis · Bots e munição configuráveis',
    description:
      'Área tática livre para aquecimento e precisão. Treine em alvos móveis 3D, ajuste dificuldade e quantidade de bots, alterne munição infinita e acompanhe sua precisão em tempo real.',
    objectiveSummary: 'Aprimore sua mira em alvos móveis e bots enquanto monitora precisão e abates.',
    badge: 'ALVOS MÓVEIS · LIVRE',
    accentColor: '#10b981',
    defaultCombatants: 5,
    minCombatants: 0,
    maxCombatants: 8,
    combatantStep: 1,
    defaultTimeLimitSec: 0,
    defaultKillLimit: 0,
    rules: [
      'Alvos táticos móveis em trilhos com dano por zona',
      'Quantidade de bots, dificuldade e munição configuráveis',
      'Estatísticas ao vivo de precisão, abates e tempo',
    ],
  },
  {
    id: 'search_destroy',
    name: 'BUSCAR E DESARMAR',
    shortLabel: 'BOMBA',
    tagline: 'Ataque vs Defesa · Plantar e desarmar bomba',
    description:
      'Modo tático decisivo sem renascimento na rodada. Atacantes devem plantar a carga nos Pontos A ou B e protegê-la até a detonação; defensores devem impedir ou desarmar a tempo.',
    objectiveSummary:
      'Ataque: plante a bomba no Ponto A ou B e proteja até detonar. Defesa: impeça ou desarme.',
    badge: 'OBJETIVO TÁTICO · SEM RESPAWN',
    accentColor: '#ef4444',
    defaultCombatants: 10,
    minCombatants: 4,
    maxCombatants: 10,
    combatantStep: 2,
    defaultTimeLimitSec: 120,
    defaultKillLimit: 0,
    rules: [
      'Sem renascimento durante a rodada · Eliminação total também decide',
      'Pontos de bomba A e B demarcados em cada mapa',
      'Plante em 3s · Detonação em 30s · Desarme em 4.5s',
    ],
  },
];

export function getModeMetadata(modeId: GameModeId): GameModeMetadata {
  return MODE_CATALOG.find((m) => m.id === modeId) ?? MODE_CATALOG[0];
}

export function createDefaultMatchConfig(modeId: GameModeId): MatchConfig {
  const meta = getModeMetadata(modeId);
  return {
    modeId,
    combatantCount: meta.defaultCombatants,
    timeLimitSec: meta.defaultTimeLimitSec,
    killLimit: meta.defaultKillLimit,
    ammoMode: modeId === 'training' ? 'unlimited' : 'normal',
    searchPlayerRole: 'attack',
  };
}
