import type { WeaponId } from '../types/game';

export interface WeaponConfig {
  id: WeaponId;
  name: string;
  shortLabel: string;
  caliberLabel: string;
  automatic: boolean;
  fireInterval: number; // seconds between shots
  magSize: number;
  initialReserve: number;
  maxReserve: number;
  waveAmmoBonus: number;
  reloadDuration: number; // seconds
  bodyDamage: number;
  headDamage: number;
  recoilPitchHip: number;
  recoilPitchAds: number;
  recoilYawJitter: number;
  cameraShake: number;
  hipSpread: number;
  adsSpread: number;
  moveSpreadBonus: number;
  adsFovDelta: number;
  moveSpeedMultiplier: number;
  range: number;
}

export const WEAPON_ORDER: WeaponId[] = ['rifle', 'pistol', 'sniper'];

export const WEAPON_CONFIGS: Record<WeaponId, WeaponConfig> = {
  rifle: {
    id: 'rifle',
    name: 'M4 TÁTICO',
    shortLabel: 'RIFLE',
    caliberLabel: '5.56MM',
    automatic: true,
    fireInterval: 0.105,
    magSize: 30,
    initialReserve: 150,
    maxReserve: 240,
    waveAmmoBonus: 60,
    reloadDuration: 1.75,
    bodyDamage: 34,
    headDamage: 95,
    recoilPitchHip: 0.02,
    recoilPitchAds: 0.011,
    recoilYawJitter: 0.009,
    cameraShake: 0.012,
    hipSpread: 0.016,
    adsSpread: 0.0022,
    moveSpreadBonus: 0.013,
    adsFovDelta: 18,
    moveSpeedMultiplier: 1.0,
    range: 140,
  },
  pistol: {
    id: 'pistol',
    name: 'K9 TÁTICA',
    shortLabel: 'PISTOLA',
    caliberLabel: '9MM',
    automatic: false,
    fireInterval: 0.2,
    magSize: 15,
    initialReserve: 75,
    maxReserve: 120,
    waveAmmoBonus: 30,
    reloadDuration: 1.2,
    bodyDamage: 28,
    headDamage: 78,
    recoilPitchHip: 0.016,
    recoilPitchAds: 0.009,
    recoilYawJitter: 0.005,
    cameraShake: 0.008,
    hipSpread: 0.011,
    adsSpread: 0.0018,
    moveSpreadBonus: 0.007,
    adsFovDelta: 10,
    moveSpeedMultiplier: 1.08,
    range: 95,
  },
  sniper: {
    id: 'sniper',
    name: 'KR-700 PRECISION',
    shortLabel: 'SNIPER',
    caliberLabel: '.338 MAG',
    automatic: false,
    fireInterval: 1.05,
    magSize: 5,
    initialReserve: 25,
    maxReserve: 45,
    waveAmmoBonus: 10,
    reloadDuration: 2.35,
    bodyDamage: 125,
    headDamage: 250,
    recoilPitchHip: 0.055,
    recoilPitchAds: 0.036,
    recoilYawJitter: 0.006,
    cameraShake: 0.032,
    hipSpread: 0.042,
    adsSpread: 0.0003,
    moveSpreadBonus: 0.026,
    adsFovDelta: 42,
    moveSpeedMultiplier: 0.92,
    range: 220,
  },
};
