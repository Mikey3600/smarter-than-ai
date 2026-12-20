import { useEffect, useMemo, useRef, useState } from 'react';
import { dailySet, dayKeyOf, loadDaily, saveDaily } from '../utils/gameLogic';
import { sfx, haptic } from '../utils/sfx';

const SECS = 10;
// 10 fixed rounds per local date, same for everyone, no coins. Result is saved so it can't be replayed for a better score.
export default function DailyChallenge({ t, images, muted, onClose }) {
  const day = dayKeyOf();
  const set = useMemo(() => dailySet(images, day), [images, day]);
  const [saved, setSaved] = useState(() => loadDaily(day));
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState([]);
  const [started, setStarted] = useState(false);
  const [ready, setReady] = useState(false);
  const [flash, setFlash] = useState(null);
  const [left, setLeft] = useState(SECS);
  const ansRef = useRef(null);

  const finished = saved || answers.length === set.length;
  const res = saved?.answers || answers;
  const score = res.filter(Boolean).length;

  const answer = (guess) => {
    if (flash !== null || finished) return;
    const ok = guess !== null && guess === set[i].is_ai;
    sfx(ok ? 'right' : 'wrong', muted); haptic(ok ? 'right' : 'wrong');
    setFlash(ok);
    setTimeout(() => {
      const next = [...answers, ok];
      setAnswers(next); setFlash(null); setReady(false); setLeft(SECS);
      if (next.length === set.length) { const d = { day, answers: next }; saveDaily(d); setSaved(d); } else setI(i + 1);
    }, 700);
  };
  ansRef.current = answer;

  useEffect(() => {
    if (!started || !ready || flash !== null || finished) return;
    const end = Date.now() + SECS * 1000;
    const id = setInterval(() => { const l = Math.max(0, (end - Date.now()) / 1000); setLeft(l); if (l <= 0) { clearInterval(id); ansRef.current(null); } }, 100);
    return () => clearInterval(id);
  }, [started, ready, flash, finished, i]);

  const grid = res.map((r) => (r ? '🟩' : '🟥')).join('');
  const text = `${t.dailyShare(score, day)}\n${grid}`;
  const share = async () => { try { if (navigator.share) await navigator.share({ text }); else await navigator.clipboard.writeText(text); } catch { /* cancelled */ } };

  return (
    <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-md rounded-xl border border-[#262626] bg-neutral-950 p-5 space-y-4 font-mono">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold">{t.dailyTitle} · {day}</h2>
          <button type="button" onClick={onClose} className="text-neutral-400 hover:text-white cursor-pointer" aria-label={t.close}>✕</button>
        </div>
        {finished ? (
          <div className="text-center space-y-3">
            <div className="text-5xl font-black">{t.dailyScore(score, set.length)}</div>
            <div className="text-2xl tracking-widest">{grid}</div>
            <p className="text-xs text-neutral-400">{t.dailyDone}</p>
            <button type="button" onClick={share} className="w-full py-3 rounded-lg bg-white text-black text-xs font-bold cursor-pointer">{t.share}</button>
          </div>
        ) : !started ? (
          <div className="text-center space-y-4">
            <p className="text-sm text-neutral-300">{t.dailyIntro}</p>
            <button type="button" onClick={() => setStarted(true)} className="w-full py-3 rounded-lg bg-white text-black text-xs font-bold cursor-pointer">{t.start}</button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex justify-between text-xs text-neutral-400"><span>{i + 1}/{set.length}</span><span>{t.dailyScore(answers.filter(Boolean).length, answers.length)}</span></div>
            <div className={`relative aspect-square rounded-xl border overflow-hidden ${flash === null ? 'border-[#262626]' : flash ? 'border-emerald-500' : 'border-rose-500'}`}>
              <img key={set[i].id} src={set[i].src.replace(/^\.\//, '/')} alt="" draggable={false} onLoad={() => setReady(true)}
                className={`absolute inset-0 w-full h-full object-cover select-none transition-opacity ${ready ? 'opacity-100' : 'opacity-0'}`} />
              {ready && flash === null && <div className="absolute top-0 left-0 h-1.5 w-full origin-left bg-white" style={{ transform: `scaleX(${left / SECS})` }} />}
              {flash !== null && <span className="absolute bottom-3 left-3 text-xs font-bold px-2.5 py-1 rounded bg-black/70 border border-white/30">{set[i].is_ai ? t.wasAI : t.wasReal}</span>}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <button type="button" disabled={!ready || flash !== null} onClick={() => answer(false)} className="py-4 rounded-xl border border-emerald-500/40 hover:bg-emerald-400 hover:text-black text-sm font-bold disabled:opacity-40 cursor-pointer">📷 {t.real}</button>
              <button type="button" disabled={!ready || flash !== null} onClick={() => answer(true)} className="py-4 rounded-xl border border-rose-500/40 hover:bg-rose-400 hover:text-black text-sm font-bold disabled:opacity-40 cursor-pointer">🤖 {t.ai}</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
