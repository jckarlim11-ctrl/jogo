import type React from 'react';
import { useRef, useState } from 'react';

interface VirtualJoystickProps {
  onChange: (x: number, y: number) => void;
  size?: number;
}

export function VirtualJoystick({ onChange, size = 124 }: VirtualJoystickProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const [isActive, setIsActive] = useState(false);

  const maxRadius = size * 0.36;

  const updateFromPointer = (clientX: number, clientY: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;

    let dx = clientX - centerX;
    let dy = clientY - centerY;
    const dist = Math.hypot(dx, dy);

    if (dist > maxRadius) {
      const scale = maxRadius / dist;
      dx *= scale;
      dy *= scale;
    }

    setKnobOffset({ x: dx, y: dy });

    const normX = dx / maxRadius;
    const normY = -dy / maxRadius; // Up on screen = +1 forward
    const deadzone = 0.12;
    const mag = Math.hypot(normX, normY);

    if (mag < deadzone) {
      onChange(0, 0);
    } else {
      onChange(normX, normY);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (pointerIdRef.current !== null) return;
    pointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsActive(true);
    updateFromPointer(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    updateFromPointer(e.clientX, e.clientY);
  };

  const resetStick = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    pointerIdRef.current = null;
    setIsActive(false);
    setKnobOffset({ x: 0, y: 0 });
    onChange(0, 0);
  };

  return (
    <div
      ref={containerRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={resetStick}
      onPointerCancel={resetStick}
      style={{ width: size, height: size }}
      className={`relative flex items-center justify-center rounded-full border touch-none select-none transition-colors ${
        isActive
          ? 'border-amber-400/70 bg-slate-950/60'
          : 'border-white/20 bg-slate-950/40'
      }`}
      aria-label="Joystick de movimento"
    >
      {/* Inner directional ring */}
      <div className="pointer-events-none absolute inset-4 rounded-full border border-white/10" />
      <div className="pointer-events-none absolute h-2 w-2 rounded-full bg-white/20" />

      {/* Movable Thumb Knob */}
      <div
        style={{
          transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)`,
        }}
        className={`pointer-events-none flex h-12 w-12 items-center justify-center rounded-full border shadow-lg transition-colors ${
          isActive
            ? 'border-amber-300 bg-amber-500/85'
            : 'border-white/35 bg-slate-200/30'
        }`}
      >
        <div className="h-3 w-3 rounded-full bg-white/80" />
      </div>
    </div>
  );
}
