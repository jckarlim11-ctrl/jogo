import { RotateCcw, Volume2, VolumeX, X } from 'lucide-react';
import { DEFAULT_SETTINGS, type DifficultyLevel, type GameSettings } from '../types/game';

interface SettingsModalProps {
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onClose: () => void;
}

const DIFFICULTY_OPTIONS: Array<{ value: DifficultyLevel; label: string }> = [
  { value: 'easy', label: 'Fácil' },
  { value: 'normal', label: 'Normal' },
  { value: 'hard', label: 'Difícil' },
];

export function SettingsModal({ settings, onChange, onClose }: SettingsModalProps) {
  const update = <K extends keyof GameSettings>(key: K, value: GameSettings[K]) => {
    onChange({ ...settings, [key]: value });
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#070a10]/85 p-4">
      <div className="w-full max-w-lg rounded-xl border border-slate-700/80 bg-[#101620] text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <h2 className="font-display text-lg font-bold tracking-wider text-slate-100">
            CONFIGURAÇÕES TÁTICAS
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 bg-slate-800/70 text-slate-300 transition-colors hover:bg-slate-700 hover:text-white"
            aria-label="Fechar configurações"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Controls Grid */}
        <div className="max-h-[65vh] space-y-4 overflow-y-auto px-5 py-4">
          {/* Bot Difficulty */}
          <div className="flex items-center justify-between gap-4 border-b border-slate-800/80 pb-3">
            <div>
              <p className="text-sm font-medium text-slate-200">Dificuldade dos Bots</p>
              <p className="text-xs text-slate-400">
                Define reação, precisão e dano da IA inimiga
              </p>
            </div>
            <div className="flex shrink-0 rounded-lg border border-slate-700 bg-slate-900 p-1">
              {DIFFICULTY_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => update('difficulty', opt.value)}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    settings.difficulty === opt.value
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Camera Sensitivity */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium text-slate-200">Sensibilidade da Câmera</span>
              <span className="font-mono-hud text-xs font-bold text-amber-400">
                {settings.sensitivity.toFixed(2)}x
              </span>
            </div>
            <input
              type="range"
              min={0.3}
              max={2.5}
              step={0.05}
              value={settings.sensitivity}
              onChange={(e) => update('sensitivity', parseFloat(e.target.value))}
              className="tactical-range w-full"
            />
          </div>

          {/* FOV */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium text-slate-200">Campo de Visão (FOV)</span>
              <span className="font-mono-hud text-xs font-bold text-amber-400">
                {settings.fov}°
              </span>
            </div>
            <input
              type="range"
              min={65}
              max={95}
              step={1}
              value={settings.fov}
              onChange={(e) => update('fov', parseInt(e.target.value, 10))}
              className="tactical-range w-full"
            />
          </div>

          {/* Graphics Quality */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 pt-3">
            <div>
              <p className="text-sm font-medium text-slate-200">Qualidade Gráfica</p>
              <p className="text-xs text-slate-400">
                Baixa: máx. FPS · Média: 60 FPS Android · Alta: PBR + Sombras + Bloom
              </p>
            </div>
            <div className="flex shrink-0 rounded-lg border border-slate-700 bg-slate-900 p-1">
              {(
                [
                  { id: 'low', label: 'Baixa' },
                  { id: 'medium', label: 'Média' },
                  { id: 'high', label: 'Alta' },
                ] as const
              ).map((tier) => (
                <button
                  key={tier.id}
                  type="button"
                  onClick={() => update('graphicsQuality', tier.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    settings.graphicsQuality === tier.id
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {tier.label}
                </button>
              ))}
            </div>
          </div>

          {/* Aim Mode */}
          <div className="flex items-center justify-between gap-4 border-t border-slate-800/80 pt-3">
            <div>
              <p className="text-sm font-medium text-slate-200">Modo de Mira (ADS)</p>
              <p className="text-xs text-slate-400">Alternar facilita mirar com um toque</p>
            </div>
            <div className="flex shrink-0 rounded-lg border border-slate-700 bg-slate-900 p-1">
              <button
                type="button"
                onClick={() => update('aimToggle', false)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  !settings.aimToggle
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Segurar
              </button>
              <button
                type="button"
                onClick={() => update('aimToggle', true)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  settings.aimToggle
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Alternar
              </button>
            </div>
          </div>

          {/* Sound & Invert Y */}
          <div className="grid grid-cols-2 gap-3 border-t border-slate-800/80 pt-3">
            <button
              type="button"
              onClick={() => update('soundEnabled', !settings.soundEnabled)}
              className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-xs font-semibold transition-colors ${
                settings.soundEnabled
                  ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                  : 'border-slate-700 bg-slate-900 text-slate-400'
              }`}
            >
              {settings.soundEnabled ? (
                <Volume2 className="h-4 w-4" />
              ) : (
                <VolumeX className="h-4 w-4" />
              )}
              {settings.soundEnabled ? 'Áudio: Ligado' : 'Áudio: Desligado'}
            </button>

            <button
              type="button"
              onClick={() => update('invertY', !settings.invertY)}
              className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-xs font-semibold transition-colors ${
                settings.invertY
                  ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                  : 'border-slate-700 bg-slate-900 text-slate-300'
              }`}
            >
              Eixo Y: {settings.invertY ? 'Invertido' : 'Normal'}
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-800 px-5 py-3.5">
          <button
            type="button"
            onClick={() => onChange(DEFAULT_SETTINGS)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Restaurar Padrão
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-amber-500 px-5 py-2 font-display text-xs font-bold tracking-wider text-slate-950 transition-colors hover:bg-amber-400"
          >
            SALVAR E FECHAR
          </button>
        </div>
      </div>
    </div>
  );
}
