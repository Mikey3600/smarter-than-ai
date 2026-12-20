import { useState, useEffect, useCallback, useRef } from 'react';
import { track } from '@vercel/analytics';
import { T } from './data/i18n';
import {
  BETS, MAX_LEVEL, ROUND_SECONDS, newState, resolveRound, titleIndex, levelsToNextTitle,
  accuracy, makeClassicDeck, duelSequence, seenStore, seenMessageShown, markSeenMessage, loadGame, saveGame, loadRuns, addRun, timeFor, applyDaily,
  isBossLevel, BOSS, DUEL, bossTime, buildPairs,
} from './utils/gameLogic';
import TopBar from './components/TopBar';
import CuboidMascot from './components/CuboidMascot';
import OnboardingCard from './components/OnboardingCard';
import ScoreboardModal from './components/ScoreboardModal';
import { RobotSlot, BackgroundSlot, useDeferred3D } from './components/Scene3D';
import DailyChallenge from './components/DailyChallenge';
import StatsModal from './components/StatsModal';
import { drawShareCard, shareBlob } from './utils/shareCard';
import { usePageVisible } from './utils/useVisible';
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
  const shownAt = useRef(Date.now());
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
  usePageVisible(); // keeps html[data-hidden] in sync so CSS loops pause in background tabs
  const [cine, setCine] = useState(null);
  const [mode, setMode] = useState('classic'); // classic | duel
  const [hasPairs, setHasPairs] = useState(false);
  const [showDaily, setShowDaily] = useState(false);
  const [showStats, setShowStats] = useState(false);
  const pairDeckRef = useRef(null);
  const loaded = useRef(0);
  const on3D = useDeferred3D(Array.isArray(images) && !!current);
  const deckRef = useRef(null);
  const nextRef = useRef([]); // look-ahead queue: the next 2 images are preloaded
  const [retry, setRetry] = useState(0);
  const [slow, setSlow] = useState(false);
  const answerRef = useRef(null);

  useEffect(() => saveGame(game), [game]);

  // load dataset once
  useEffect(() => {
    let dead = false;
    fetch('/dataset.json', { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => {
        if (dead) return;
        const list = (d.images || []).map((x) => ({ ...x, src: srcOf(x.src) }));
        if (!list.length) return setImages('missing');
        const live = list.filter((x) => !x.rejected);
        deckRef.current = makeClassicDeck(live, {
          seen: seenStore,
          onExhausted: () => {
            if (seenMessageShown()) return;
            markSeenMessage();
            setToast(T[lsGet(LANG_KEY, 'hinglish')]?.seenAll || T.hinglish.seenAll); setTimeout(() => setToast(''), 5000);
          },
        });
        const first = deckRef.current(1); nextRef.current = [first, deckRef.current(1, [first])];
        nextRef.current.forEach((x) => preload(x.src));
        const pairs = buildPairs(live);
        if (pairs.length >= 5) {
          const seed = new URLSearchParams(window.location.search).get('duel') || Math.random().toString(36).slice(2);
          pairDeckRef.current = duelSequence(pairs, seed); setHasPairs(true);
        }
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
    let img;
    if (mode === 'duel' && pairDeckRef.current) {
      const { pair: p, order } = pairDeckRef.current();
      img = { id: `d${p.id}`, duel: order, src: order[0].src, is_ai: false };
      order.forEach((o) => preload(o.src));
    } else {
      img = nextRef.current.shift() || deckRef.current(game.level);
      seenStore.add(img.id); // history is per device, Classic only (Duel/Daily ignore it)
      nextRef.current.push(deckRef.current(game.level, [img, ...nextRef.current]));
      nextRef.current.forEach((x) => preload(x.src));
    }
    loaded.current = 0;
    setRetry(0);
    setCurrent(img);
    setImgReady(false);
    setResult(null);
    setTimeLeft(isBossLevel(game.level) ? bossTime(game.level) : timeFor(game.level));
    say('waiting', 'waiting');
  }, [say, game.level, mode]);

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

  const boss = isBossLevel(game.level);
  const opts = boss ? BOSS : mode === 'duel' ? DUEL : {};
  const answer = useCallback((guessIsAI, actualOverride) => {
    if (!current || result || game.status !== 'playing') return;
    const res = resolveRound(game, activeBet, guessIsAI, actualOverride ?? current.is_ai, opts);
    setResult(res);
    setGame(res.state);
    try { track('round', { id: String(current.id), imageId: String(current.id), guess: guessIsAI === null ? 'timeout' : (current.duel ? 'pick' : guessIsAI ? 'ai' : 'real'), correct: res.correct ? 1 : 0, bet: activeBet, timeMs: Math.round(Date.now() - shownAt.current), mode: current.duel ? 'duel' : boss ? 'boss' : 'classic', level: game.level }); } catch { /* analytics optional */ }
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
  }, [current, result, game, activeBet, say, muted, opts.winMult, opts.jumpMult]);
  // Duel: guess 'real' about the picked image -> correct only if the picked one is real
  const pickDuel = (side) => answerRef.current(false, current.duel[side].is_ai);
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

  useEffect(() => { if (imgReady) shownAt.current = Date.now(); }, [imgReady]);
  // after 4s without the image, show a small non-blocking hint
  useEffect(() => {
    setSlow(false);
    if (!current || imgReady) return undefined;
    const id = setTimeout(() => setSlow(true), 4000);
    return () => clearTimeout(id);
  }, [current, imgReady]);

  const roundTime = boss ? bossTime(game.level) : timeFor(game.level);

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
      } else if (current.duel) {
        if (k === 'arrowleft') { e.preventDefault(); pickDuel(0); } else if (k === 'arrowright') { e.preventDefault(); pickDuel(1); }
      } else if (k === 'r' || k === 'arrowleft') { e.preventDefault(); answer(false); }
      else if (k === 'a' || k === 'arrowright') { e.preventDefault(); answer(true); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [started, showScoreboard, showRules, result, current, imgReady, game.status, game.coins, answer, handleNext]);

  const share = async () => {
    const text = t.shareText(t.titles[titleIndex(game.peakLevel)], game.peakLevel, game.peakCoins);
    try {
      const blob = await drawShareCard({
        name: game.playerName, title: t.titles[titleIndex(game.peakLevel)], level: game.peakLevel, coins: game.peakCoins,
        acc: accuracy(game), best: game.bestStreak,
        label: { level: t.levelLabel, coins: t.coinsLabel, acc: t.statsAcc, best: t.statsBest, cta: t.title },
      });
      if ((await shareBlob(blob, text)) === 'downloaded') { setCopied(true); setTimeout(() => setCopied(false), 1500); }
    } catch {
      try { if (navigator.share) await navigator.share({ text }); else await navigator.clipboard.writeText(text); } catch { /* cancelled */ }
    }
  };

  const title = t.titles[titleIndex(game.level)];
  const nextTitle = t.titles[titleIndex(game.level) + 1];
  const showEnd = started && game.status !== 'playing' && !result;
  const lowTime = timeLeft <= 3;

  return (
    <div className="isolate relative h-[100dvh] bg-black text-neutral-100 flex flex-col overflow-hidden overscroll-none select-none pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">
      {on3D && <BackgroundSlot mood={mood} streak={game.streak} />}
      <TopBar lang={lang} setLang={setLang} t={t}
        onOpenScoreboard={() => setShowScoreboard(true)} onOpenRules={() => setShowRules(true)} />

      <main className="flex-1 min-h-0 w-full max-w-[540px] mx-auto px-3 py-2 sm:px-4 sm:py-4 flex flex-col items-center gap-2 sm:gap-3 overflow-y-auto overscroll-none">
        <CuboidMascot mood={mood} line={line} compact
          art={on3D ? <RobotSlot mood={mood} streak={game.streak} /> : null} />

        {toast && (
          <div className="fixed inset-x-3 top-[calc(env(safe-area-inset-top)+56px)] z-30 mx-auto max-w-[500px] rounded-lg border border-amber-500/40 bg-black/90 px-3 py-2 text-center font-mono text-xs text-amber-200 break-words">{toast}</div>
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
          <div className="w-full flex-1 min-h-0 flex flex-col gap-2 sm:gap-3">
            {/* Title + level */}
            <div className="space-y-1 shrink-0">
              <div className="flex items-end justify-between gap-3">
                <h1 className="font-mono text-lg sm:text-2xl font-bold text-white truncate min-w-0">{title}</h1>
                <span className="font-mono text-xs text-neutral-400 shrink-0 flex items-center gap-2">
                  <button type="button" onClick={renamePlayer} className="hover:text-white cursor-pointer truncate max-w-[90px]">@{game.playerName || 'Player'}</button>
                  <button type="button" onClick={toggleMute} aria-label="sound" className="cursor-pointer">{muted ? '🔇' : '🔊'}</button>
                  {t.levelLabel} <strong className="text-white">{game.level}</strong>/{MAX_LEVEL}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-neutral-900 overflow-hidden">
                <div className="h-full w-full bg-white origin-left transition-transform duration-500" style={{ transform: `scaleX(${game.level / 100})` }} />
              </div>
              <p className="font-mono text-[10px] sm:text-[11px] text-neutral-500 truncate">
                {nextTitle ? t.toNext(nextTitle, levelsToNextTitle(game.level)) : t.maxLevelLine}
              </p>
            </div>

            <div className="flex items-center gap-2 font-mono text-[11px] shrink-0 overflow-x-auto whitespace-nowrap">
              {['classic', ...(hasPairs ? ['duel'] : [])].map((m) => (
                <button key={m} type="button" onClick={() => { if (m !== mode) { setMode(m); setCurrent(null); setResult(null); } }}
                  className={`px-3 min-h-[44px] rounded-md border cursor-pointer ${mode === m ? 'bg-white text-black border-white font-bold' : 'border-[#262626] text-neutral-400 hover:text-white'}`}>
                  {m === 'classic' ? t.modeClassic : t.modeDuel}
                </button>
              ))}
              <button type="button" onClick={() => setShowDaily(true)} className="px-3 min-h-[44px] rounded-md border border-amber-500/40 text-amber-300 hover:bg-amber-500/10 cursor-pointer">📅 {t.modeDaily}</button>
              <button type="button" onClick={() => setShowStats(true)} aria-label={t.statsTitle} className="ml-auto px-3 min-h-[44px] rounded-md border border-[#262626] text-neutral-400 hover:text-white cursor-pointer">📊</button>
            </div>
            {/* Coins + streak */}
            <div className="grid grid-cols-2 gap-2 font-mono shrink-0">
              <div className="rounded-xl border border-[#262626] bg-neutral-950 px-3 h-12 flex items-center justify-between gap-2 min-w-0">
                <div className="text-[11px] text-neutral-500 truncate">{t.coinsLabel}</div>
                <div key={game.coins} className="pop text-lg font-bold text-amber-300">🪙 {game.coins}</div>
              </div>
              <div className="rounded-xl border border-[#262626] bg-neutral-950 px-3 h-12 flex items-center justify-between gap-2 min-w-0">
                <div className="text-[11px] text-neutral-500 truncate">{t.streakLabel}</div>
                <div key={game.streak} className="pop text-lg font-bold text-emerald-400">🔥 {game.streak}</div>
              </div>
            </div>

            {/* Image (fixed square area; banners are overlays so nothing shifts) */}
            <div className="relative flex-1 min-h-[160px] w-full flex items-center justify-center [container-type:size]">
            {boss && !result && (
              <div className="absolute top-1 inset-x-1 z-10 pointer-events-none rounded-lg border border-rose-500/60 bg-black/80 px-2 py-1 text-center font-mono text-[11px] font-bold text-rose-300 break-words">👹 {t.boss}</div>
            )}
            {result?.rank && (
              <div className={`absolute top-1 inset-x-1 z-10 pointer-events-none rounded-lg border bg-black/85 px-2 py-1 text-center font-mono text-xs font-bold break-words ${result.rank === 'up' ? 'border-amber-400/60 text-amber-200' : 'border-rose-500/50 text-rose-300'}`}>
                {result.rank === 'up' ? t.rankUp(result.rankTitle) : t.rankDown(result.rankTitle)}
              </div>
            )}
            {current.duel ? (
              <div className="w-full max-w-[460px] mx-auto space-y-2">
                <p className="text-center font-mono text-xs text-neutral-300">{t.duelPrompt}</p>
                <div className="relative grid grid-cols-2 gap-2">
                  {current.duel.map((im, side) => (
                    <button key={im.id} type="button" disabled={!imgReady || !!result} onClick={() => pickDuel(side)}
                      className={`relative aspect-square rounded-xl border overflow-hidden cursor-pointer card-in ${result ? (im.is_ai ? 'border-rose-500/70' : 'border-emerald-500/70') : 'border-[#262626] hover:border-white'}`}>
                      <img src={im.src} alt="" draggable={false}
                        onLoad={() => { errCount.current = 0; if (++loaded.current >= 2) setImgReady(true); }}
                        onError={() => { if (++errCount.current > 5) setImages('missing'); else advance(); }}
                        className={`absolute inset-0 w-full h-full object-cover select-none transition-opacity duration-200 ${imgReady ? 'opacity-100' : 'opacity-0'}`} />
                      {result && (
                        <span className={`card-flip absolute bottom-2 left-2 font-mono text-[10px] font-bold px-2 py-0.5 rounded border backdrop-blur ${im.is_ai ? 'bg-rose-500/20 text-rose-200 border-rose-500/50' : 'bg-emerald-500/20 text-emerald-200 border-emerald-500/50'}`}>
                          {im.is_ai ? t.wasAI : t.wasReal}
                        </span>
                      )}
                    </button>
                  ))}
                  {!result && imgReady && (
                    <div className="absolute -top-1 left-0 right-0 h-1.5 bg-black/50 rounded">
                      <div className={`h-full w-full rounded origin-left transition-transform duration-100 ease-linear ${lowTime ? 'bg-rose-500' : 'bg-white'}`} style={{ transform: `scaleX(${timeLeft / roundTime})` }} />
                    </div>
                  )}
                </div>
              </div>
            ) : (
            <div className={`relative w-[min(100cqw,100cqh)] h-[min(100cqw,100cqh)] rounded-xl border border-[#262626] bg-neutral-950 overflow-hidden ${result ? (result.correct ? 'cuboid-right' : 'cuboid-wrong') : 'card-in'} ${game.streak >= 3 ? 'combo' : ''}`}
              style={game.streak >= 3 ? { '--g': `${Math.min(game.streak, 10) * 3}px` } : undefined}>
              <Loupe src={current.src} disabled={!imgReady || !!result}>
              <img
                key={current.id}
                src={retry ? `${current.src}?r=${retry}` : current.src}
                alt=""
                draggable={false}
                onLoad={() => { errCount.current = 0; setImgReady(true); }}
                onError={() => { if (retry < 1) setRetry(1); else if (++errCount.current > 5) setImages('missing'); else advance(); }}
                className={`absolute inset-0 w-full h-full object-cover select-none transition-opacity duration-200 ${imgReady ? 'opacity-100' : 'opacity-0'}`}
              />
              </Loupe>
              {!result && imgReady && (
                <div className="absolute top-0 left-0 right-0 h-1.5 bg-black/50">
                  <div className={`h-full w-full origin-left transition-transform duration-100 ease-linear ${lowTime ? 'bg-rose-500' : 'bg-white'}`}
                    style={{ transform: `scaleX(${timeLeft / roundTime})` }} />
                </div>
              )}
              {!imgReady && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 px-4 text-center font-mono text-xs text-neutral-500">
                  <span>{t.loading}</span>
                  {slow && <span className="text-amber-300/80">{t.slowNet}</span>}
                </div>
              )}
              {result && (
                <span className={`card-flip absolute bottom-3 left-3 font-mono text-xs font-bold px-2.5 py-1 rounded border backdrop-blur ${current.is_ai
                  ? 'bg-rose-500/20 text-rose-200 border-rose-500/50' : 'bg-emerald-500/20 text-emerald-200 border-emerald-500/50'}`}>
                  {current.is_ai ? t.wasAI : t.wasReal}
                </span>
              )}
            </div>
            )}
            </div>

            {/* Action area */}
            {!result ? (
              <div className="space-y-2 shrink-0 min-h-[124px]">
                <div className="flex items-center justify-center gap-2 font-mono">
                  <span className="text-[11px] text-neutral-500 mr-1">{t.betLabel}</span>
                  {BETS.map((b, i) => (
                    <button key={b} type="button" disabled={b > game.coins} onClick={() => setBet(b)}
                      className={`px-4 min-h-[44px] min-w-[56px] rounded-lg border text-sm font-bold transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${activeBet === b
                        ? 'bg-white text-black border-white' : 'border-[#262626] bg-neutral-950 hover:border-neutral-500'}`}>
                      {b}<span className="hidden sm:inline text-[10px] opacity-50 ml-1">{i + 1}</span>
                    </button>
                  ))}
                </div>
                {!current.duel && (
                <div className="grid grid-cols-2 gap-3">
                  <button type="button" disabled={!imgReady} onClick={() => answer(false)}
                    className="min-h-[56px] rounded-xl border border-emerald-500/40 bg-neutral-950 hover:bg-emerald-400 hover:text-black font-mono text-sm font-bold transition-colors disabled:opacity-40 cursor-pointer">
                    📷 {t.real}
                  </button>
                  <button type="button" disabled={!imgReady} onClick={() => answer(true)}
                    className="min-h-[56px] rounded-xl border border-rose-500/40 bg-neutral-950 hover:bg-rose-400 hover:text-black font-mono text-sm font-bold transition-colors disabled:opacity-40 cursor-pointer">
                    🤖 {t.ai}
                  </button>
                </div>
                )}
                <p className="hidden sm:block text-center font-mono text-[11px] text-neutral-600">{t.shortcutsHint}</p>
              </div>
            ) : (
              <div className="space-y-2 shrink-0 min-h-[124px]" role="status" aria-live="polite">
                <div className={`rounded-xl border px-4 py-2 bg-neutral-950 flex items-center justify-between gap-2 font-mono ${result.correct ? 'border-emerald-500/50' : 'border-rose-500/50'}`}>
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
                  className="w-full min-h-[56px] rounded-xl bg-white text-black hover:bg-neutral-200 font-mono text-sm font-bold transition-colors cursor-pointer">
                  {game.status === 'playing' ? t.nextBtn : t.continueBtn}
                </button>
              </div>
            )}
          </div>
        ) : null}
        {meta && (
          <footer className="w-full shrink-0 truncate text-center font-mono text-[10px] leading-4 text-neutral-600">
            Photos: <a className="underline" href={meta.source_url} target="_blank" rel="noreferrer">{meta.source}</a> ·{' '}
            <a className="underline" href={meta.license_url} target="_blank" rel="noreferrer">{meta.license}</a> · non-commercial use ·{' '}
            <a className="underline" href="/credits.txt" target="_blank" rel="noreferrer">credits</a>
          </footer>
        )}
      </main>

      {cine && <RankCinematic kind={cine.kind} title={cine.title} label={cine.kind === 'up' ? 'RANK UP' : 'RANK DOWN'} onDone={() => setCine(null)} />}
      {showDaily && Array.isArray(images) && <DailyChallenge t={t} images={images} muted={muted} onClose={() => setShowDaily(false)} />}
      {showStats && <StatsModal t={t} game={game} onClose={() => setShowStats(false)} onCard={share} />}
      {showScoreboard && <ScoreboardModal t={t} scoreboard={runs} onClose={() => setShowScoreboard(false)} />}
      {showRules && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4">
          <OnboardingCard t={t} isModal onClose={() => setShowRules(false)} />
        </div>
      )}
    </div>
  );
}
