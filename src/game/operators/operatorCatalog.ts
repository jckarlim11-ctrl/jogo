import type { OperatorId } from '../../types/game';

export interface OperatorMetadata {
  id: OperatorId;
  name: string;
  callsign: string;
  specialty: string;
  roleSummary: string;
  abilityName: string;
  abilityShortLabel: string;
  abilityDescription: string;
  durationSec: number;
  cooldownSec: number;
  accentColor: string;
  sleeveColor: string;
  gloveColor: string;
  armorColor: string;
}

export const OPERATOR_CATALOG: OperatorMetadata[] = [
  {
    id: 'assault',
    name: 'ASSAULT',
    callsign: 'Vanguard-01',
    specialty: 'Especialista em combate direto',
    roleSummary: 'Linha de frente com alta mobilidade para avanços rápidos e flanqueamento.',
    abilityName: 'Impulso Tático',
    abilityShortLabel: 'IMPULSO',
    abilityDescription:
      'Aumenta a velocidade de movimentação e corrida em 45% por 5.5s para romper linhas inimigas.',
    durationSec: 5.5,
    cooldownSec: 14,
    accentColor: '#f59e0b',
    sleeveColor: '#364133',
    gloveColor: '#1b1f26',
    armorColor: '#2a3029',
  },
  {
    id: 'sentinel',
    name: 'SENTINEL',
    callsign: 'Bastion-02',
    specialty: 'Especialista em defesa',
    roleSummary: 'Operador blindado projetado para segurar ângulos e absorver fogo pesado.',
    abilityName: 'Escudo Balístico',
    abilityShortLabel: 'ESCUDO',
    abilityDescription:
      'Ativa um escudo energético frontal por 6s que absorve 70% do dano recebido (máx. 65 HP).',
    durationSec: 6.0,
    cooldownSec: 16,
    accentColor: '#38bdf8',
    sleeveColor: '#253142',
    gloveColor: '#171d26',
    armorColor: '#1f2836',
  },
  {
    id: 'recon',
    name: 'RECON',
    callsign: 'Spectre-03',
    specialty: 'Especialista em reconhecimento',
    roleSummary: 'Batedor tático equipado com sensores de varredura para localizar ameaças ocultas.',
    abilityName: 'Pulso Sensorial',
    abilityShortLabel: 'PULSO',
    abilityDescription:
      'Emite uma onda de sonar que revela inimigos em até 48m através de obstáculos por 6s.',
    durationSec: 6.0,
    cooldownSec: 15,
    accentColor: '#22d3ee',
    sleeveColor: '#484235',
    gloveColor: '#1e1c18',
    armorColor: '#3a362c',
  },
  {
    id: 'medic',
    name: 'MEDIC',
    callsign: 'Lifeline-04',
    specialty: 'Especialista em suporte',
    roleSummary: 'Médico de combate focado em sustentação prolongada durante trocas de tiro.',
    abilityName: 'Injeção Tática',
    abilityShortLabel: 'CURA',
    abilityDescription:
      'Recupera imediatamente 20 HP e regenera mais 20 HP ao longo de 3s (máximo 100 HP).',
    durationSec: 3.0,
    cooldownSec: 18,
    accentColor: '#10b981',
    sleeveColor: '#373d44',
    gloveColor: '#1c2026',
    armorColor: '#2a2f36',
  },
  {
    id: 'engineer',
    name: 'ENGINEER',
    callsign: 'Forge-05',
    specialty: 'Especialista em tecnologia',
    roleSummary: 'Engenheiro de campo que controla corredores com armamentos autônomos.',
    abilityName: 'Torreta Automática',
    abilityShortLabel: 'ARMADILHA',
    abilityDescription:
      'Instala uma armadilha automática com mira a laser que dispara contra bots próximos por 10s.',
    durationSec: 10.0,
    cooldownSec: 20,
    accentColor: '#fb923c',
    sleeveColor: '#4b3f30',
    gloveColor: '#1e1b18',
    armorColor: '#352f29',
  },
  {
    id: 'ghost',
    name: 'GHOST',
    callsign: 'Wraith-06',
    specialty: 'Especialista em furtividade',
    roleSummary: 'Infiltrador furtivo que reduz a detecção inimiga para emboscadas letais.',
    abilityName: 'Camuflagem Óptica',
    abilityShortLabel: 'FURTIVO',
    abilityDescription:
      'Fica parcialmente invisível por 5.5s, reduzindo drasticamente o alcance de visão e precisão dos bots.',
    durationSec: 5.5,
    cooldownSec: 17,
    accentColor: '#a78bfa',
    sleeveColor: '#1a1d24',
    gloveColor: '#111318',
    armorColor: '#161920',
  },
];

export function getOperatorMetadata(operatorId: OperatorId): OperatorMetadata {
  return OPERATOR_CATALOG.find((op) => op.id === operatorId) ?? OPERATOR_CATALOG[0];
}
