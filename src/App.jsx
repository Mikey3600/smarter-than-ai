import { useState, useEffect, useCallback, useRef } from 'react';
import { T } from './data/i18n';
import {
  BETS, MAX_LEVEL, ROUND_SECONDS, newState, resolveRound, titleIndex, levelsToNextTitle,
  accuracy, makeDeck, loadGame, saveGame, loadRuns, addRun, timeFor, applyDaily,
} from './utils/gameLogic';
import TopBar from './components/TopBar';
import CuboidMascot from './components/CuboidMascot';
import OnboardingCard from './components/OnboardingCard';
import ScoreboardModal from './components/ScoreboardModal';
import { RobotSlot, BackgroundSlot, useDeferred3D } from './components/Scene3D';
import Loupe from './components/Loupe';
import RankCinematic from './components/RankCinematic';
import { sfx, haptic } from './utils/sfx';

const pick = (arr) => (arr && arr.length ? arr[Math.floor(Math.random() * arr.length)] : '');
const srcOf = (s) => s.replace(/^\.\//, '/');
const preload = (src) => { const i = new Image(); i.src = srcOf(src); };
const LANG_KEY = 'real_or_ai_lang';
const MUTE_KEY = 'real_or_ai_muted';
const lsGet = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } };

export default function App() {
  const [lang, setLangState] = useState(() => (T[lsGet(LANG_KEY, 'hinglish')] ? lsGet(LANG_KEY, 'hinglish') : 'hinglish'));
  const setLang = (l) => { setLangState(l); lsSet(LANG_KEY, l); };
  const [muted, setMuted] = useState(() => lsGet(MUTE_KEY, '0') === '1');
  const [toast, setToast] = useState('');
  const [meta, setMeta] = useState(null);
  const errCount = useRef(0);
  const lastTick = useRef(99);
  const [game, setGame] = useState(() => loadGame());
  const [runs, setRuns] = useState(() => loadRuns());
  const started = true; // instant play: no setup screen between the visitor and the first round
  const [images, setImages] = useState(null); // null = loading, 'missing', or array
  const [current, setCurrent] = useState(null);
  const [imgReady, setImgReady] = useState(false);
  const [bet, setBet] = useState(BETS[0]);
  const [result, setResult] = useState(null);
  const [timeLeft, setTimeLeft] = useState(ROUND_SECONDS);
  const [mood, setMood] = useState('idle');
  const [line, setLine] = useState(() => pick(T[lsGet(LANG_KEY, 'hinglish')]?.dialogue.intro || T.hinglish.dialogue.intro));
  const [showScoreboard, setShowScoreboard] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [copied, setCopied] = useState(false);

  const t = T[lang];
  const play = (kind) => { sfx(kind, muted); haptic(kind); };
  const [cine, setCine] = useState(null);
  const on3D = useDeferred3D(Array.isArray(images) && !!current);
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
        setMeta({ source: d.source, source_url: d.source_url, license: d.source_license, license_url: d.source_license_url });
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
    setTimeLeft(timeFor(game.level));
    say('waiting', 'waiting');
  }, [say, game.level]);

  // first round starts as soon as the photos are ready (no name form, no rules wall)
  useEffect(() => {
    if (Array.isArray(images) && !current && game.status === 'playing') advance();
  }, [images, current, game.status, advance]);

  // daily return bonus
  useEffect(() => {
    const d = applyDaily(game);
    if (d.state !== game) setGame(d.state);
    if (d.bonus) { setToast(T[lang].dailyBonus(d.bonus, d.dayStreak)); setTimeout(() => setToast(''), 4000); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const renamePlayer = () => {
    const n = window.prompt(t.namePrompt, game.playerName || '');
    if (n && n.trim()) setGame((g) => ({ ...g, playerName: n.trim().slice(0, 24) }));
  };
  const toggleMute = () => { const m = !muted; setMuted(m); lsSet(MUTE_KEY, m ? '1' : '0'); };

  const affordable = BETS.filter((b) => b <= game.coins);
  const activeBet = affordable.includes(bet) ? bet : affordable[affordable.length - 1] ?? BETS[0];

  const answer = useCallback((guessIsAI) => {
    if (!current || result || game.status !== 'playing') return;
    const res = resolveRound(game, activeBet, guessIsAI, current.is_ai);
    setResult(res);
    setGame(res.state);
    if (res.state.status !== 'playing') setRuns((r) => addRun(r, res.state));
    const was = titleIndex(game.level); const now = titleIndex(res.state.level);
    res.rank = now > was ? 'up' : now < was ? 'down' : null;
    res.rankTitle = t.titles[now];
    if (res.timeout) say('timeout', 'troll');
    else if (res.correct && activeBet === 10) say('bigWin', 'right');
    else if (res.correct && res.state.streak >= 3) say('streak', 'right');
    else if (!res.correct && activeBet === 10) say('bigLoss', 'wrong');
    else say(res.correct ? 'right' : 'wrong', res.correct ? 'right' : 'wrong');
    play(res.state.status === 'bankrupt' ? 'bust' : res.rank === 'up' ? 'rank' : res.rank === 'down' ? 'rankdown'
      : res.timeout ? 'timeout' : res.correct && res.state.streak >= 3 ? 'streak' : res.correct ? 'right' : 'wrong');
    if (res.rank) setCine({ kind: res.rank, title: res.rankTitle });
  }, [current, result, game, activeBet, say, muted]);
  answerRef.current = answer;

  const handleNext = useCallback(() => {
    if (!result) return;
    if (game.status === 'playing') advance();
    else setResult(null); // reveals the end screen
  }, [result, game.status, advance]);

  const restart = () => {
    setGame({ ...newState(game.playerName), lastDay: game.lastDay, dayStreak: game.dayStreak });
    setBet(BETS[0]);
    advance();
  };

  // auto-advance keeps the loop tight; tap Next / press Enter to skip the wait
  useEffect(() => {
    if (!result || game.status !== 'playing' || showScoreboard || showRules) return;
    const id = setTimeout(() => handleNext(), result.correct ? 1500 : 2200);
    return () => clearTimeout(id);
  }, [result, game.status, showScoreboard, showRules, handleNext]);

  const roundTime = timeFor(game.level);

  // countdown starts only once the image is visible
  useEffect(() => {
    if (!started || !current || !imgReady || result || game.status !== 'playing') return;
    const endAt = Date.now() + roundTime * 1000;
    const id = setInterval(() => {
      const left = Math.max(0, (endAt - Date.now()) / 1000);
      setTimeLeft(left);
      if (left > 0 && left <= 3 && Math.ceil(left) !== Math.ceil(lastTick.current)) sfx('tick', muted);
      lastTick.current = left;
      if (left <= 0) { clearInterval(id); answerRef.current(null); }
    }, 100);
    return () => clearInterval(id);
  }, [started, current, imgReady, result, game.status, roundTime]);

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
    <div className="isolate relative min-h-screen bg-black text-neutral-100 flex flex-col overflow-x-hidden">
      {on3D && <BackgroundSlot mood={mood} streak={game.streak} />}
      <TopBar lang={lang} setLang={setLang} t={t}
        onOpenScoreboard={() => setShowScoreboard(true)} onOpenRules={() => setShowRules(true)} />

      <main className="flex-1 w-full max-w-xl mx-auto px-4 py-5 flex flex-col items-center gap-5">
        <CuboidMascot mood={mood} line={line} compact
          art={on3D ? <RobotSlot mood={mood} streak={game.streak} fallback={<div className="w-24 h-20 shrink-0" />} /> : null} />

        {toast && (
          <div className="w-full rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-center font-mono text-xs text-amber-200">{toast}</div>
        )}
        {images === null ? (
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
                <span className="font-mono text-xs text-neutral-400 shrink-0 flex items-center gap-2">
                  <button type="button" onClick={renamePlayer} className="hover:text-white cursor-pointer truncate max-w-[90px]">@{game.playerName || 'Player'}</button>
                  <button type="button" onClick={toggleMute} aria-label="sound" className="cursor-pointer">{muted ? '🔇' : '🔊'}</button>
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
                <div key={game.coins} className="pop text-lg font-bold text-amber-300">🪙 {game.coins}</div>
              </div>
              <div className="rounded-xl border border-[#262626] bg-neutral-950 px-4 py-2.5">
                <div className="text-[11px] text-neutral-500">{t.streakLabel}</div>
                <div key={game.streak} className="pop text-lg font-bold text-emerald-400">🔥 {game.streak}</div>
              </div>
            </div>

            {/* Image */}
            <div className={`relative w-full max-w-[420px] mx-auto aspect-square rounded-xl border border-[#262626] bg-neutral-950 overflow-hidden ${result ? (result.correct ? 'cuboid-right' : 'cuboid-wrong') : 'card-in'} ${game.streak >= 3 ? 'combo' : ''}`}
              style={game.streak >= 3 ? { '--g': `${Math.min(game.streak, 10) * 3}px` } : undefined}>
              <Loupe src={current.src} disabled={!imgReady || !!result}>
              <img
                key={current.id}
                src={current.src}
                alt=""
                draggable={false}
                onLoad={() => { errCount.current = 0; setImgReady(true); }}
                onError={() => { if (++errCount.current > 5) setImages('missing'); else advance(); }}
                className={`absolute inset-0 w-full h-full object-cover select-none transition-opacity duration-200 ${imgReady ? 'opacity-100' : 'opacity-0'}`}
              />
              </Loupe>
              {!result && imgReady && (
                <div className="absolute top-0 left-0 right-0 h-1.5 bg-black/50">
                  <div className={`h-full transition-[width] duration-100 ease-linear ${lowTime ? 'bg-rose-500' : 'bg-white'}`}
                    style={{ width: `${(timeLeft / roundTime) * 100}%` }} />
                </div>
              )}
              {!imgReady && (
                <div className="absolute inset-0 flex items-center justify-center font-mono text-xs text-neutral-500">{t.loading}</div>
              )}
              {result && (
                <span className={`card-flip absolute bottom-3 left-3 font-mono text-xs font-bold px-2.5 py-1 rounded border backdrop-blur ${current.is_ai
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
                {result.rank && (
                  <div className={`rounded-lg border px-3 py-2 text-center font-mono text-sm font-bold ${result.rank === 'up' ? 'border-amber-400/60 bg-amber-400/10 text-amber-200' : 'border-rose-500/50 bg-rose-500/10 text-rose-300'}`}>
                    {result.rank === 'up' ? t.rankUp(result.rankTitle) : t.rankDown(result.rankTitle)}
                  </div>
                )}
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
        {meta && (
          <footer className="w-full pt-2 text-center font-mono text-[10px] leading-relaxed text-neutral-600">
            Photos: <a className="underline" href={meta.source_url} target="_blank" rel="noreferrer">{meta.source}</a> ·{' '}
            <a className="underline" href={meta.license_url} target="_blank" rel="noreferrer">{meta.license}</a> · non-commercial use
          </footer>
        )}
      </main>

      {cine && <RankCinematic kind={cine.kind} title={cine.title} label={cine.kind === 'up' ? 'RANK UP' : 'RANK DOWN'} onDone={() => setCine(null)} />}
      {showScoreboard && <ScoreboardModal t={t} scoreboard={runs} onClose={() => setShowScoreboard(false)} />}
      {showRules && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4">
          <OnboardingCard t={t} isModal onClose={() => setShowRules(false)} />
        </div>
      )}
    </div>
  );
}
