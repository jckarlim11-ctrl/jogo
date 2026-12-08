import { RotateCw, Maximize2 } from 'lucide-react';
import { useEffect, useState } from 'react';

interface OrientationGuardProps {
  active: boolean;
}

export async function requestLandscapeFullscreen(): Promise<void> {
  try {
    const docEl = document.documentElement;
    if (!document.fullscreenElement && docEl.requestFullscreen) {
      await docEl.requestFullscreen();
    }
  } catch {
    // Fullscreen may be blocked outside direct user gesture or iOS Safari
  }
  try {
    const orientation = screen.orientation as ScreenOrientation & {
      lock?: (orientation: string) => Promise<void>;
    };
    if (orientation && typeof orientation.lock === 'function') {
      await orientation.lock('landscape');
    }
  } catch {
    // Orientation lock only works in fullscreen / installed PWA on supported Android browsers
  }
}

export function OrientationGuard({ active }: OrientationGuardProps) {
  const [isPortrait, setIsPortrait] = useState(false);

  useEffect(() => {
    const check = () => {
      setIsPortrait(window.innerHeight > window.innerWidth);
    };
    check();
    window.addEventListener('resize', check);
    window.addEventListener('orientationchange', check);
    return () => {
      window.removeEventListener('resize', check);
      window.removeEventListener('orientationchange', check);
    };
  }, []);

  if (!active || !isPortrait) return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0b0f16] px-6 text-center">
      <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-400">
        <RotateCw className="h-8 w-8" />
      </div>
      <h2 className="font-display text-2xl font-bold tracking-wide text-slate-100">
        Modo Horizontal Obrigatório
      </h2>
      <p className="mt-2 max-w-sm text-sm leading-relaxed text-slate-400">
        Gire seu dispositivo Android para a posição horizontal (paisagem) para utilizar o joystick e os controles de combate tático.
      </p>
      <button
        type="button"
        onClick={() => void requestLandscapeFullscreen()}
        className="mt-6 inline-flex items-center gap-2 rounded-lg bg-amber-500 px-5 py-3 font-display text-sm font-bold tracking-wider text-slate-950 transition-transform active:scale-95"
      >
        <Maximize2 className="h-4 w-4" />
        FORÇAR TELA CHEIA HORIZONTAL
      </button>
    </div>
  );
}
