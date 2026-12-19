import { useEffect } from 'react';
// Full-screen rank change moment (~1.6s, tap to dismiss). Pure CSS, no assets.
export default function RankCinematic({ kind, title, label, onDone }) {
  useEffect(() => { const id = setTimeout(onDone, 1700); return () => clearTimeout(id); }, [onDone]);
  const up = kind === 'up';
  return (
    <div onClick={onDone} role="status" aria-live="polite"
      className="rank-cine fixed inset-0 z-40 flex flex-col items-center justify-center bg-black/80 backdrop-blur-sm cursor-pointer">
      {up && Array.from({ length: 18 }).map((_, i) => (
        <span key={i} className="confetti" style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 6) * 0.08}s`, background: ['#fbbf24', '#34d399', '#60a5fa', '#f472b6'][i % 4] }} />
      ))}
      <div className={`font-mono text-xs tracking-[0.3em] ${up ? 'text-amber-300' : 'text-rose-400'}`}>{label}</div>
      <div className={`rank-title font-mono text-3xl sm:text-5xl font-black mt-3 px-4 text-center ${up ? 'text-white' : 'text-rose-300'}`}>{title}</div>
    </div>
  );
}
