import { useState, useEffect, useCallback, useRef } from 'react';
import { T } from './data/i18n';
import {
  BETS, MAX_LEVEL, ROUND_SECONDS, newState, resolveRound, titleIndex, levelsToNextTitle,
  accuracy, makeDeck, loadGame, saveGame, loadRuns, addRun,
} from './utils/gameLogic';
import TopBar from './components/TopBar';
import CuboidMascot from './components/CuboidMascot';
import OnboardingCard from './components/OnboardingCard';
import ScoreboardModal from './components/ScoreboardModal';

const pick = (arr) => (arr && arr.length ? arr[Math.floor(Math.random() * arr.length)] : '');
const srcOf = (s) => s.replace(/^\.\//, '/');
const preload = (src) => { const i = new Image(); i.src = srcOf(src); };

export default function App() {
  const [lang, setLang] = useState('hinglish');
  const [game, setGame] = useState(() => loadGame());
  const [runs, setRuns] = useState(() => loadRuns());
  const [started, setStarted] = useState(false);
  const [images, setImages] = useState(null); // null = loading, 'missing', or array
  const [current, setCurrent] = useState(null);
  const [imgReady, setImgReady] = useState(false);
  const [bet, setBet] = useState(BETS[0]);
  const [result, setResult] = useState(null);
  const [timeLeft, setTimeLeft] = useState(ROUND_SECONDS);
  const [mood, setMood] = useState('idle');
  const [line, setLine] = useState(() => pick(T.hinglish.dialogue.intro));
  const [showScoreboard, setShowScoreboard] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [copied, setCopied] = useState(false);

  const t = T[lang];
  const deckRef = useRef(null);
  const nextRef = useRef(null);
  const answerRef = useRef(null);

  useEffect(() => saveGame(game), [game]);

  // load dataset once
  useEffect(() => {
    let dead = false;
    fetch('/dataset.json')
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => {
        if (dead) return;
        const list = (d.images || []).map((x) => ({ ...x, src: srcOf(x.src) }));
        if (!list.length) return setImages('missing');
        deckRef.current = makeDeck(list);
        nextRef.current = deckRef.current();
        preload(nextRef.current.src);
        setImages(list);
      })
      .catch(() => !dead && setImages('missing'));
    return () => { dead = true; };
  }, []);

  const say = useCallback((key, m, tr = t) => {
    setMood(m);
    setLine(pick(tr.dialogue?.[key]) || pick(tr.dialogue?.waiting) || '');
  }, [t]);

  const advance = useCallback(() => {
    if (!deckRef.current) return;
    const img = nextRef.current || deckRef.current();
    nextRef.current = deckRef.current();
    preload(nextRef.current.src);
    setCurrent(img);
    setImgReady(false);
    setResult(null);
    setTimeLeft(ROUND_SECONDS);
    say('waiting', 'waiting');
  }, [say]);

  const handleStart = (name) => {
    const g = { ...game, playerName: name };
    setGame(g);
    setStarted(true);
    advance();
  };

  const affordable = BETS.filter((b) => b <= game.coins);
  const activeBet = affordable.includes(bet) ? bet : affordable[affordable.length - 1] ?? BETS[0];

  const answer = useCallback((guessIsAI) => {
    if (!current || result || game.status !== 'playing') return;
    const res = resolveRound(game, activeBet, guessIsAI, current.is_ai);
    setResult(res);
    setGame(res.state);
    if (res.state.status !== 'playing') setRuns((r) => addRun(r, res.state));
    if (res.correct) say('right', 'right');
    else say('wrong', 'wrong');
  }, [current, result, game, activeBet, say]);
  answerRef.current = answer;

  const handleNext = useCallback(() => {
    if (!result) return;
    if (game.status === 'playing') advance();
    else setResult(null); // reveals the end screen
  }, [result, game.status, advance]);

  const restart = () => {
    setGame(newState(game.playerName));
    setBet(BETS[0]);
    advance();
  };

  // countdown starts only once the image is visible
  useEffect(() => {
    if (!started || !current || !imgReady || result || game.status !== 'playing') return;
    const endAt = Date.now() + ROUND_SECONDS * 1000;
    const id = setInterval(() => {
      const left = Math.max(0, (endAt - Date.now()) / 1000);
      setTimeLeft(left);
      if (left <= 0) { clearInterval(id); answerRef.current(null); }
    }, 100);
    return () => clearInterval(id);
  }, [started, current, imgReady, result, game.status]);

  // keyboard: 1/2/3 bet, R/← real, A/→ AI, Enter next
  useEffect(() => {
    const onKey = (e) => {
      if (!started || showScoreboard || showRules) return;
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const k = e.key.toLowerCase();
      if (result) {
        if (k === 'enter' || k === ' ') { e.preventDefault(); handleNext(); }
        return;
      }
      if (!current || !imgReady || game.status !== 'playing') return;
      if (['1', '2', '3'].includes(k)) {
        const b = BETS[Number(k) - 1];
        if (b <= game.coins) setBet(b);
      } else if (k === 'r' || k === 'arrowleft') { e.preventDefault(); answer(false); }
      else if (k === 'a' || k === 'arrowright') { e.preventDefault(); answer(true); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [started, showScoreboard, showRules, result, current, imgReady, game.status, game.coins, answer, handleNext]);

  const share = async () => {
    const text = t.shareText(t.titles[titleIndex(game.peakLevel)], game.peakLevel, game.peakCoins);
    try {
      if (navigator.share) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1500); }
    } catch { /* user cancelled */ }
  };

  const title = t.titles[titleIndex(game.level)];
  const nextTitle = t.titles[titleIndex(game.level) + 1];
  const showEnd = started && game.status !== 'playing' && !result;
  const lowTime = timeLeft <= 3;

  return (
    <div className="min-h-screen bg-black text-neutral-100 flex flex-col overflow-x-hidden">
      <TopBar lang={lang} setLang={setLang} t={t}
        onOpenScoreboard={() => setShowScoreboard(true)} onOpenRules={() => setShowRules(true)} />

      <main className="flex-1 w-full max-w-xl mx-auto px-4 py-5 flex flex-col items-center gap-5">
        <CuboidMascot mood={mood} line={line} />

        {!started ? (
          <OnboardingCard t={t} initialName={game.playerName} onStart={handleStart} />
        ) : images === null ? (
          <p className="font-mono text-sm text-neutral-400">{t.loading}</p>
        ) : images === 'missing' ? (
          <div className="w-full rounded-xl border border-[#262626] bg-neutral-950 p-6 space-y-3 text-center">
            <h2 className="font-mono text-sm font-bold">{t.missingTitle}</h2>
            <p className="text-sm text-neutral-400">{t.missingDesc}</p>
            <code className="block font-mono text-xs bg-black border border-[#262626] rounded p-2">{t.missingCmd}</code>
          </div>
        ) : showEnd ? (
          <div className="w-full rounded-xl border border-[#262626] bg-neutral-950 p-6 text-center space-y-4">
            <h2 className={`font-mono text-lg font-bold ${game.status === 'won' ? 'text-amber-300' : 'text-rose-400'}`}>
              {game.status === 'won' ? t.winTag : t.bankruptTag}
            </h2>
            <p className="text-sm text-neutral-400">
              {game.status === 'won'
                ? t.winDesc(game.wins + game.losses, accuracy(game))
                : t.bankruptDesc(game.peakLevel, game.wins + game.losses, accuracy(game))}
            </p>
            <div className="flex gap-2 justify-center">
              <button type="button" onClick={restart}
                className="px-5 py-2.5 rounded-lg bg-white text-black font-mono text-xs font-bold hover:bg-neutral-200 cursor-pointer">
                {game.status === 'won' ? t.winBtn : t.bankruptBtn}
              </button>
              <button type="button" onClick={share}
                className="px-5 py-2.5 rounded-lg border border-[#262626] font-mono text-xs font-bold hover:bg-neutral-900 cursor-pointer">
                {copied ? t.copied : t.share}
              </button>
            </div>
          </div>
        ) : current ? (
          <div className="w-full space-y-4">
            {/* Title + level */}
            <div className="space-y-2">
              <div className="flex items-end justify-between gap-3">
                <h1 className="font-mono text-xl sm:text-2xl font-bold text-white truncate">{title}</h1>
                <span className="font-mono text-xs text-neutral-400 shrink-0">
                  {t.levelLabel} <strong className="text-white">{game.level}</strong>/{MAX_LEVEL}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-neutral-900 overflow-hidden">
                <div className="h-full bg-white transition-all duration-500" style={{ width: `${game.level}%` }} />
              </div>
              <p className="font-mono text-[11px] text-neutral-500">
                {nextTitle ? t.toNext(nextTitle, levelsToNextTitle(game.level)) : t.maxLevelLine}
              </p>
            </div>

            {/* Coins + streak */}
            <div className="grid grid-cols-2 gap-3 font-mono">
              <div className="rounded-xl border border-[#262626] bg-neutral-950 px-4 py-2.5">
                <div className="text-[11px] text-neutral-500">{t.coinsLabel}</div>
                <div className="text-lg font-bold text-amber-300">🪙 {game.coins}</div>
              </div>
              <div className="rounded-xl border border-[#262626] bg-neutral-950 px-4 py-2.5">
                <div className="text-[11px] text-neutral-500">{t.streakLabel}</div>
                <div className="text-lg font-bold text-emerald-400">🔥 {game.streak}</div>
              </div>
            </div>

            {/* Image */}
            <div className="relative w-full aspect-[4/3] rounded-xl border border-[#262626] bg-neutral-950 overflow-hidden">
              <img
                key={current.id}
                src={current.src}
                alt=""
                draggable={false}
                onLoad={() => setImgReady(true)}
                onError={() => { setLine(t.imgErr); advance(); }}
                className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-200 ${imgReady ? 'opacity-100' : 'opacity-0'}`}
              />
              {!result && imgReady && (
                <div className="absolute top-0 left-0 right-0 h-1.5 bg-black/50">
                  <div className={`h-full transition-[width] duration-100 ease-linear ${lowTime ? 'bg-rose-500' : 'bg-white'}`}
                    style={{ width: `${(timeLeft / ROUND_SECONDS) * 100}%` }} />
                </div>
              )}
              {!imgReady && (
                <div className="absolute inset-0 flex items-center justify-center font-mono text-xs text-neutral-500">{t.loading}</div>
              )}
              {result && (
                <span className={`absolute bottom-3 left-3 font-mono text-xs font-bold px-2.5 py-1 rounded border backdrop-blur ${current.is_ai
                  ? 'bg-rose-500/20 text-rose-200 border-rose-500/50' : 'bg-emerald-500/20 text-emerald-200 border-emerald-500/50'}`}>
                  {current.is_ai ? t.wasAI : t.wasReal}
                </span>
              )}
            </div>

            {/* Action area */}
            {!result ? (
              <div className="space-y-3">
                <div className="flex items-center justify-center gap-2 font-mono">
                  <span className="text-[11px] text-neutral-500 mr-1">{t.betLabel}</span>
                  {BETS.map((b, i) => (
                    <button key={b} type="button" disabled={b > game.coins} onClick={() => setBet(b)}
                      className={`px-4 py-2 rounded-lg border text-sm font-bold transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${activeBet === b
                        ? 'bg-white text-black border-white' : 'border-[#262626] bg-neutral-950 hover:border-neutral-500'}`}>
                      {b}<span className="hidden sm:inline text-[10px] opacity-50 ml-1">{i + 1}</span>
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <button type="button" disabled={!imgReady} onClick={() => answer(false)}
                    className="py-4 rounded-xl border border-emerald-500/40 bg-neutral-950 hover:bg-emerald-400 hover:text-black font-mono text-sm font-bold transition-colors disabled:opacity-40 cursor-pointer">
                    📷 {t.real}
                  </button>
                  <button type="button" disabled={!imgReady} onClick={() => answer(true)}
                    className="py-4 rounded-xl border border-rose-500/40 bg-neutral-950 hover:bg-rose-400 hover:text-black font-mono text-sm font-bold transition-colors disabled:opacity-40 cursor-pointer">
                    🤖 {t.ai}
                  </button>
                </div>
                <p className="hidden sm:block text-center font-mono text-[11px] text-neutral-600">{t.shortcutsHint}</p>
              </div>
            ) : (
              <div className="space-y-3">
                <div className={`rounded-xl border p-4 bg-neutral-950 flex items-center justify-between font-mono ${result.correct ? 'border-emerald-500/50' : 'border-rose-500/50'}`}>
                  <div>
                    <div className={`text-sm font-bold ${result.correct ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {result.timeout ? t.verdictTimeout : result.correct ? t.verdictRight : t.verdictWrong}
                    </div>
                    {result.bonus > 0 && (
                      <div className="text-[11px] text-amber-300 mt-0.5">+{result.bonus} {t.bonusWord}</div>
                    )}
                  </div>
                  <div className="text-right text-sm font-bold">
                    <div className={result.delta > 0 ? 'text-emerald-400' : 'text-rose-400'}>
                      {result.delta > 0 ? '+' : '−'}{Math.abs(result.delta)} {t.coinsWord}
                    </div>
                    <div className="text-[11px] text-neutral-400">
                      {result.levelDelta > 0 ? '▲' : result.levelDelta < 0 ? '▼' : '='} {Math.abs(result.levelDelta)} {t.levelWord}
                    </div>
                  </div>
                </div>
                <button type="button" onClick={handleNext}
                  className="w-full py-4 rounded-xl bg-white text-black hover:bg-neutral-200 font-mono text-sm font-bold transition-colors cursor-pointer">
                  {game.status === 'playing' ? t.nextBtn : t.continueBtn}
                </button>
              </div>
            )}
          </div>
        ) : null}
      </main>

      {showScoreboard && <ScoreboardModal t={t} scoreboard={runs} onClose={() => setShowScoreboard(false)} />}
      {showRules && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4">
          <OnboardingCard t={t} isModal onClose={() => setShowRules(false)} />
        </div>
      )}
    </div>
  );
}
