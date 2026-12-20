import { cloneElement, isValidElement, useCallback, useMemo, useRef, useState } from 'react';

const FACES = {
  idle: { eyes: '--', mouth: 'w', border: 'border-neutral-700', glow: 'shadow-[0_0_24px_rgba(255,255,255,0.06)]' },
  idleAlt: { eyes: '--', mouth: 'u', border: 'border-neutral-700', glow: 'shadow-[0_0_24px_rgba(255,255,255,0.06)]' },
  waiting: { eyes: '"  "', mouth: 'o', border: 'border-neutral-600', glow: 'shadow-[0_0_24px_rgba(255,255,255,0.08)]' },
  right: { eyes: '> <', mouth: 'w', border: 'border-emerald-500/70', glow: 'shadow-[0_0_28px_rgba(16,185,129,0.2)]' },
  wrong: { eyes: '> <', mouth: 'u', border: 'border-rose-500/70', glow: 'shadow-[0_0_28px_rgba(244,63,94,0.2)]' },
  troll: { eyes: '--', mouth: '0', border: 'border-amber-400/80', glow: 'shadow-[0_0_28px_rgba(251,191,36,0.22)]' },
};

const ANIM_CLASS = {
  idle: 'cuboid-idle',
  waiting: 'cuboid-waiting',
  right: 'cuboid-right',
  wrong: 'cuboid-wrong',
  troll: 'cuboid-troll',
};

function MascotFace({ face, anim, onPoke }) {
  return (
    <button
      type="button"
      onClick={onPoke}
      aria-label="Cuboid Mascot"
      className="group relative focus:outline-none cursor-pointer"
      style={{ perspective: '600px' }}
    >
      <div className="mx-auto h-2 w-20 bg-neutral-900 border-t border-x border-[#262626] rounded-t-sm transform skew-x-12 translate-x-1 transition-colors" />
      <div
        className={`relative w-24 h-20 bg-neutral-950 border ${face.border} ${face.glow} ${anim} rounded-lg flex flex-col items-center justify-center transition-all duration-200 group-hover:border-neutral-400`}
      >
        <span className="font-mono text-base font-bold tracking-[0.22em] text-neutral-100 leading-none">
          {face.eyes}
        </span>
        <span className="font-mono text-sm font-bold text-neutral-300 mt-1.5 leading-none">
          {face.mouth}
        </span>
      </div>
    </button>
  );
}

export default function CuboidMascot({ mood = 'idle', line = '', compact = false, art = null }) {
  const [pokeCount, setPokeCount] = useState(0);
  const [artReady, setArtReady] = useState(false);

  const faceKey = mood === 'idle' && pokeCount % 2 === 1 ? 'idleAlt' : mood;
  const face = FACES[faceKey] || FACES.idle;
  const anim = ANIM_CLASS[mood] || ANIM_CLASS.idle;
  const hasArt = Boolean(art);
  const previousHasArt = useRef(hasArt);
  const handlePoke = useCallback(() => setPokeCount((count) => count + 1), []);
  const handleArtReady = useCallback(() => setArtReady(true), []);
  const handleArtError = useCallback(() => setArtReady(false), []);

  if (previousHasArt.current !== hasArt) {
    previousHasArt.current = hasArt;
    setArtReady(false);
  }

  const artFallback = useMemo(() => (
    <div className="w-20 h-20 shrink-0 flex items-center justify-center" aria-hidden="true">
      <div className="scale-[0.8]">
        <MascotFace face={face} anim={anim} onPoke={handlePoke} />
      </div>
    </div>
  ), [face, anim, handlePoke]);
  const renderedArt = isValidElement(art)
    ? cloneElement(art, {
        fallback: artFallback,
        onReady: handleArtReady,
        onError: handleArtError,
      })
    : art;

  return (
    <div className={compact ? 'flex items-center gap-2 select-none w-full' : 'flex flex-col items-center gap-3 select-none'}>
      <div className={`relative ${compact || hasArt ? 'w-20 h-20 shrink-0' : ''}`}>
        {(!hasArt || !artReady) && (
          <div className={hasArt ? 'absolute inset-0 flex items-center justify-center' : compact ? 'w-full h-full flex items-center justify-center' : ''}>
            <div className={compact || hasArt ? 'scale-[0.8]' : ''}>
              <MascotFace face={face} anim={anim} onPoke={handlePoke} />
            </div>
          </div>
        )}
        {renderedArt && <div className="absolute inset-0">{renderedArt}</div>}
      </div>

      {line && (
        <div className={`px-3 py-2 rounded-lg bg-neutral-950 border border-[#262626] ${compact ? 'flex-1 min-w-0 h-16 flex items-center overflow-hidden text-left' : 'max-w-xl px-4 text-center'}`}>
          <p className={`${compact ? 'text-xs line-clamp-3 break-words' : 'text-sm'} text-neutral-200 font-medium leading-snug`}>"{line}"</p>
        </div>
      )}
    </div>
  );
}
