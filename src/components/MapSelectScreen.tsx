import { ArrowLeft, Check, Compass, Crosshair, Play } from 'lucide-react';
import { useState } from 'react';
import desertOutpostThumb from '../assets/images/map_desert_outpost_1796001688039.jpg';
import industrialZoneThumb from '../assets/images/map_industrial_zone_1796001687623.jpg';
import militaryBaseThumb from '../assets/images/map_military_base_1796001687553.jpg';
import urbanStrikeThumb from '../assets/images/map_urban_strike_1796001687384.jpg';
import { MAP_CATALOG } from '../game/maps/mapCatalog';
import type { MapId } from '../types/game';

const MAP_THUMBNAILS: Record<MapId, string> = {
  urban_strike: urbanStrikeThumb,
  military_base: militaryBaseThumb,
  industrial_zone: industrialZoneThumb,
  desert_outpost: desertOutpostThumb,
};

interface MapSelectScreenProps {
  selectedMapId: MapId;
  onSelectMap: (mapId: MapId) => void;
  onPlay: (mapId: MapId) => void;
  onBackToMenu: () => void;
}

export function MapSelectScreen({
  selectedMapId,
  onSelectMap,
  onPlay,
  onBackToMenu,
}: MapSelectScreenProps) {
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const selectedMeta = MAP_CATALOG.find((m) => m.id === selectedMapId) ?? MAP_CATALOG[0];

  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-[#080c13]/92 text-slate-100">
      {/* Top Bar */}
      <header className="flex shrink-0 items-center justify-between border-b border-white/10 bg-[#0b1019]/95 px-4 py-2.5 sm:px-6 sm:py-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackToMenu}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-700 bg-[#121a27] px-3.5 py-2 font-display text-xs font-bold tracking-wider text-slate-200 transition-colors hover:border-slate-500 hover:bg-slate-800 active:scale-95"
          >
            <ArrowLeft className="h-4 w-4 text-amber-400" />
            VOLTAR AO MENU
          </button>

          <div>
            <h2 className="font-display text-lg font-bold tracking-wider text-white sm:text-xl">
              SELEÇÃO DE MAPAS
            </h2>
            <p className="hidden text-xs text-slate-400 sm:block">
              Escolha a zona de combate tático contra bots de IA
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onPlay(selectedMapId)}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-amber-500 px-6 py-2.5 font-display text-sm font-bold tracking-wider text-slate-950 shadow-lg transition-transform hover:bg-amber-400 active:scale-95"
        >
          <Play className="h-4 w-4 fill-current" />
          JOGAR
        </button>
      </header>

      {/* Scrollable 4-Map Grid optimized for mobile landscape & desktop */}
      <div className="flex-1 overflow-y-auto px-4 py-3 sm:px-6 sm:py-4">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {MAP_CATALOG.map((map, idx) => {
            const isSelected = map.id === selectedMapId;
            const thumbSrc = MAP_THUMBNAILS[map.id];
            const imgFailed = failedImages[map.id];

            return (
              <button
                key={map.id}
                type="button"
                onClick={() => onSelectMap(map.id)}
                className={`group flex flex-col overflow-hidden rounded-xl border text-left transition-all ${
                  isSelected
                    ? 'border-amber-400 bg-[#121a28] ring-1 ring-amber-400/50'
                    : 'border-white/12 bg-[#0d131d]/92 hover:border-white/30 hover:bg-[#111926]'
                }`}
              >
                {/* Map Thumbnail */}
                <div className="relative aspect-video w-full overflow-hidden bg-slate-900">
                  {!imgFailed ? (
                    <img
                      src={thumbSrc}
                      alt={`Miniatura do mapa ${map.name}`}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedImages((prev) => ({ ...prev, [map.id]: true }))
                      }
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <div
                      style={{
                        background: `linear-gradient(135deg, #0f172a 0%, ${map.accentColor}33 100%)`,
                      }}
                      className="flex h-full w-full flex-col items-center justify-center gap-1 p-3 text-center"
                    >
                      <Compass className="h-7 w-7 text-amber-400" />
                      <span className="font-display text-xs font-bold tracking-wider text-white">
                        {map.name}
                      </span>
                    </div>
                  )}

                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0d131d] via-transparent to-black/35" />

                  <div className="absolute top-2 left-2 flex items-center gap-1.5 rounded bg-black/70 px-2 py-0.5 font-mono-hud text-[11px] font-bold text-slate-200">
                    <span>0{idx + 1}</span>
                  </div>

                  {isSelected && (
                    <div className="absolute top-2 right-2 flex items-center gap-1 rounded bg-amber-500 px-2 py-0.5 font-display text-[10px] font-bold tracking-wider text-slate-950">
                      <Check className="h-3 w-3 stroke-[3]" />
                      ATIVO
                    </div>
                  )}
                </div>

                {/* Card Content */}
                <div className="flex flex-1 flex-col justify-between p-3.5">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display text-base font-bold tracking-wide text-white">
                        {map.name}
                      </h3>
                    </div>
                    <p className="text-[11px] font-semibold tracking-wider text-amber-400">
                      {map.subtitle.toUpperCase()}
                    </p>
                    <p className="mt-2 text-xs leading-relaxed text-slate-300">
                      {map.description}
                    </p>
                  </div>

                  <div className="mt-3 flex items-center gap-1.5 border-t border-white/10 pt-2.5 text-[11px] text-slate-400">
                    <Crosshair className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                    <span className="truncate">
                      {map.combatProfile} · {map.environment}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom Selected Summary Bar */}
      <footer className="flex shrink-0 items-center justify-between border-t border-white/10 bg-[#0b1019]/95 px-4 py-2 text-xs text-slate-300 sm:px-6">
        <div className="truncate pr-3">
          <span className="text-slate-400">Mapa selecionado: </span>
          <strong className="font-display tracking-wider text-amber-400">
            {selectedMeta.name}
          </strong>
          <span className="hidden text-slate-400 md:inline">
            {' '}
            — {selectedMeta.combatProfile} · 5 Bots de IA · Todos os armamentos liberados
          </span>
        </div>
        <span className="shrink-0 font-mono-hud text-[11px] text-slate-400">
          KARLIM TACTICAL v0.4
        </span>
      </footer>
    </div>
  );
}
