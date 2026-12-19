import { useState } from 'react';
// Press-and-hold magnifier over a square image. Works with mouse and touch (pointer events).
export default function Loupe({ src, children, size = 120, zoom = 2.5, disabled }) {
  const [pos, setPos] = useState(null);
  const move = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    setPos({ x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height });
  };
  return (
    <div className="absolute inset-0 touch-none"
      onPointerDown={(e) => { if (!disabled) { e.currentTarget.setPointerCapture(e.pointerId); move(e); } }}
      onPointerMove={(e) => pos && move(e)}
      onPointerUp={() => setPos(null)} onPointerCancel={() => setPos(null)}>
      {children}
      {pos && !disabled && (
        <div className="pointer-events-none absolute rounded-full border-2 border-white/80 shadow-[0_0_20px_rgba(0,0,0,.8)]"
          style={{
            width: size, height: size, left: pos.x - size / 2, top: Math.max(-size / 2, pos.y - size - 24),
            backgroundImage: `url(${src})`, backgroundRepeat: 'no-repeat',
            backgroundSize: `${pos.w * zoom}px ${pos.h * zoom}px`,
            backgroundPosition: `${size / 2 - pos.x * zoom}px ${size / 2 - pos.y * zoom}px`,
          }} />
      )}
    </div>
  );
}
