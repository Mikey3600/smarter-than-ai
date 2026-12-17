import { useState, useEffect, useCallback } from 'react';
import levelsData from './data/levels.json';
import { T } from './data/i18n';
import {
  loadState,
  saveState,
  upsertScoreboard,
  pickNextLevel,
  evaluateAnswer,
} from './utils/gameLogic';
import TopBar from './components/TopBar';
import CuboidMascot from './components/CuboidMascot';
import OnboardingCard from './components/OnboardingCard';
import ScoreboardModal from './components/ScoreboardModal';

function pickLine(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function getCardBadge(side, level, t) {
  if (!level) return null;
  if (level.twist === 'both_ai' || level.correctAnswer === 'both_ai') {
    return { label: t.aiTag, tone: 'bg-amber-500/15 text-amber-300 border-amber-500/40' };
  }
  if (level.twist === 'both_human' || level.correctAnswer === 'both_human') {
    return { label: t.humanTag, tone: 'bg-sky-500/15 text-sky-300 border-sky-500/40' };
  }
  const isAI = level.correctAnswer === side;
  return isAI
    ? { label: t.aiTag, tone: 'bg-rose-500/15 text-rose-300 border-rose-500/40' }
    : { label: t.humanTag, tone: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40' };
}

export default function App() {
  const [lang, setLang] = useState('hinglish');
  const [gameState, setGameState] = useState(() => loadState());
  const [started, setStarted] = useState(false);
  const [currentLevel, setCurrentLevel] = useState(null);
  const [selectedChoice, setSelectedChoice] = useState(null);
  const [result, setResult] = useState(null);
  const [mood, setMood] = useState('idle');
  const [mascotLine, setMascotLine] = useState(() => pickLine(T.hinglish.dialogue.intro));
  const [showScoreboard, setShowScoreboard] = useState(false);
  const [showRules, setShowRules] = useState(false);

  const t = T[lang];

  useEffect(() => {
    saveState(gameState);
  }, [gameState]);

  const loadRound = useCallback(
    (stateSnapshot, activeLang) => {
      const tr = T[activeLang];
      const next = pickNextLevel(
        levelsData,
        stateSnapshot.seenIds,
        stateSnapshot.correctCount,
        stateSnapshot.lastCategory
      );
      setCurrentLevel(next);
      setSelectedChoice(null);
      setResult(null);
      setMood(next ? 'waiting' : 'idle');
      setMascotLine(next ? pickLine(tr.dialogue.waiting) : pickLine(tr.dialogue.intro));
    },
    []
  );

  const handleStart = (name) => {
    const updated = { ...gameState, playerName: name };
    setGameState(updated);
    setStarted(true);
    loadRound(updated, lang);
  };

  const handleChoice = useCallback(
    (choice) => {
      if (!currentLevel || selectedChoice !== null) return;
      setSelectedChoice(choice);

      const evalRes = evaluateAnswer(currentLevel, choice);
      setResult(evalRes);

      const nextCorrect = evalRes.isCorrect ? gameState.correctCount + 1 : gameState.correctCount;
      const nextStreak = evalRes.isCorrect ? gameState.streak + 1 : 0;
      const nextBestStreak = Math.max(gameState.bestStreak, nextStreak);
      const nextTrolled = evalRes.isTroll ? gameState.trolledCount + 1 : gameState.trolledCount;
      const nextSeen = gameState.seenIds.includes(currentLevel.id)
        ? gameState.seenIds
        : [...gameState.seenIds, currentLevel.id];

      const updated = {
        ...gameState,
        correctCount: nextCorrect,
        streak: nextStreak,
        bestStreak: nextBestStreak,
        trolledCount: nextTrolled,
        seenIds: nextSeen,
        lastCategory: currentLevel.category,
        scoreboard: upsertScoreboard(gameState.scoreboard, {
          playerName: gameState.playerName,
          correctCount: nextCorrect,
          bestStreak: nextBestStreak,
          trolledCount: nextTrolled,
        }),
      };
      setGameState(updated);

      if (evalRes.isTroll === 'both_ai') {
        setMood('troll');
        setMascotLine(pickLine(t.dialogue.both_ai));
      } else if (evalRes.isTroll === 'both_human') {
        setMood('troll');
        setMascotLine(pickLine(t.dialogue.both_human));
      } else if (evalRes.isCorrect) {
        setMood('right');
        setMascotLine(pickLine(t.dialogue.right));
      } else {
        setMood('wrong');
        setMascotLine(pickLine(t.dialogue.wrong));
      }
    },
    [currentLevel, selectedChoice, gameState, t]
  );

  const handleNext = useCallback(() => {
    if (!result) return;
    loadRound(gameState, lang);
  }, [result, gameState, lang, loadRound]);

  const handleResetProgress = () => {
    const reset = {
      ...gameState,
      correctCount: 0,
      streak: 0,
      trolledCount: 0,
      seenIds: [],
      lastCategory: null,
    };
    setGameState(reset);
    loadRound(reset, lang);
  };

  useEffect(() => {
    const onKeyDown = (e) => {
      if (!started || showScoreboard || showRules) return;
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (!result && currentLevel) {
        if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft' || e.key === '1') {
          e.preventDefault();
          handleChoice('A');
        } else if (e.key === 'b' || e.key === 'B' || e.key === 'ArrowRight' || e.key === '2') {
          e.preventDefault();
          handleChoice('B');
        } else if (e.key === '3') {
          e.preventDefault();
          handleChoice('BOTH_AI');
        } else if (e.key === '4') {
          e.preventDefault();
          handleChoice('BOTH_HUMAN');
        }
      } else if (result && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        handleNext();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [started, showScoreboard, showRules, result, currentLevel, handleChoice, handleNext]);

  const badgeA = result ? getCardBadge('A', currentLevel, t) : null;
  const badgeB = result ? getCardBadge('B', currentLevel, t) : null;

  return (
    <div className="min-h-screen bg-black text-neutral-100 flex flex-col overflow-x-hidden">
      <TopBar
        lang={lang}
        setLang={setLang}
        t={t}
        onOpenScoreboard={() => setShowScoreboard(true)}
        onOpenRules={() => setShowRules(true)}
      />

      <main className="flex-1 w-full max-w-4xl mx-auto px-4 py-6 sm:py-8 flex flex-col items-center gap-6">
        <CuboidMascot mood={mood} line={mascotLine} />

        {!started ? (
          <OnboardingCard
            t={t}
            initialName={gameState.playerName}
            onStart={handleStart}
          />
        ) : levelsData.length === 0 ? (
          <div className="w-full max-w-lg rounded-xl border border-[#262626] bg-neutral-950 p-6 text-center space-y-2">
            <h2 className="font-mono text-sm font-bold text-white">{t.emptyTitle}</h2>
            <p className="text-sm text-neutral-400">{t.emptyDesc}</p>
          </div>
        ) : !currentLevel ? (
          <div className="w-full max-w-lg rounded-xl border border-[#262626] bg-neutral-950 p-6 text-center space-y-4">
            <h2 className="font-mono text-base font-bold text-white">{t.allDoneTitle}</h2>
            <p className="text-sm text-neutral-400">{t.allDoneDesc}</p>
            <button
              type="button"
              onClick={handleResetProgress}
              className="px-5 py-2.5 rounded-lg bg-white text-black font-mono text-xs font-bold hover:bg-neutral-200 cursor-pointer"
            >
              {t.resetBtn}
            </button>
          </div>
        ) : (
          <div className="w-full space-y-5">
            {/* Compact live stats */}
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 px-1 font-mono text-xs text-neutral-400">
              <span className="truncate max-w-[140px]">@{gameState.playerName || 'Player'}</span>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span>
                  {t.statsCorrect}: <strong className="text-white">{gameState.correctCount}</strong>
                </span>
                <span>
                  {t.statsStreak}: <strong className="text-emerald-400">{gameState.streak}</strong>
                </span>
                <span>
                  {t.statsTrolled}: <strong className="text-amber-400">{gameState.trolledCount}</strong>
                </span>
                <span>
                  {t.statsLeft}:{' '}
                  <strong className="text-neutral-200">
                    {Math.max(0, levelsData.length - gameState.seenIds.length)}
                  </strong>
                </span>
              </div>
            </div>

            {/* Text A & Text B cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[
                { key: 'A', label: t.textA, text: currentLevel.textA, badge: badgeA },
                { key: 'B', label: t.textB, text: currentLevel.textB, badge: badgeB },
              ].map((card) => {
                const isPicked = selectedChoice === card.key;
                return (
                  <div
                    key={card.key}
                    className={`rounded-xl border p-4 sm:p-5 bg-neutral-950 flex flex-col justify-start gap-3 transition-colors ${isPicked ? 'border-white' : 'border-[#262626]'
                      }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold tracking-wider text-neutral-400">
                        {card.label}
                      </span>
                      {card.badge && (
                        <span
                          className={`font-mono text-[11px] font-bold px-2 py-0.5 rounded border ${card.badge.tone}`}
                        >
                          {card.badge.label}
                        </span>
                      )}
                    </div>
                    <p className="text-sm sm:text-[15px] leading-relaxed text-neutral-100 whitespace-pre-wrap break-words">
                      {card.text}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Mandatory Valid Reveal */}
            {result && (
              <div
                className={`rounded-xl border p-4 sm:p-5 space-y-3 bg-neutral-950 ${result.isTroll
                  ? 'border-amber-500/50'
                  : result.isCorrect
                    ? 'border-emerald-500/50'
                    : 'border-rose-500/50'
                  }`}
              >
                <div className="font-mono text-xs font-bold tracking-wider">
                  {result.isTroll === 'both_ai' && (
                    <span className="text-amber-400">{t.verdictTrollAI}</span>
                  )}
                  {result.isTroll === 'both_human' && (
                    <span className="text-amber-400">{t.verdictTrollHuman}</span>
                  )}
                  {!result.isTroll && result.isCorrect && (
                    <span className="text-emerald-400">{t.verdictRight}</span>
                  )}
                  {!result.isTroll && !result.isCorrect && (
                    <span className="text-rose-400">{t.verdictWrong}</span>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs sm:text-sm text-neutral-300">
                  {currentLevel.twist === 'both_ai' ? (
                    <>
                      <div className="p-3 rounded-lg bg-black border border-[#262626]">
                        <span className="block font-mono text-[11px] text-amber-400 font-semibold mb-1">
                          {t.reasonBothAILabel}
                        </span>
                        {currentLevel.reasonAI}
                      </div>
                      <div className="p-3 rounded-lg bg-black border border-[#262626]">
                        <span className="block font-mono text-[11px] text-neutral-400 font-semibold mb-1">
                          {t.reasonTwistCatchLabel}
                        </span>
                        {currentLevel.reasonHuman}
                      </div>
                    </>
                  ) : currentLevel.twist === 'both_human' ? (
                    <>
                      <div className="p-3 rounded-lg bg-black border border-[#262626]">
                        <span className="block font-mono text-[11px] text-sky-400 font-semibold mb-1">
                          {t.reasonBothHumanLabel}
                        </span>
                        {currentLevel.reasonHuman}
                      </div>
                      <div className="p-3 rounded-lg bg-black border border-[#262626]">
                        <span className="block font-mono text-[11px] text-neutral-400 font-semibold mb-1">
                          {t.reasonTwistCatchLabel}
                        </span>
                        {currentLevel.reasonAI}
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="p-3 rounded-lg bg-black border border-[#262626]">
                        <span className="block font-mono text-[11px] text-rose-400 font-semibold mb-1">
                          {t.reasonAILabel}
                        </span>
                        {currentLevel.reasonAI}
                      </div>
                      <div className="p-3 rounded-lg bg-black border border-[#262626]">
                        <span className="block font-mono text-[11px] text-emerald-400 font-semibold mb-1">
                          {t.reasonHumanLabel}
                        </span>
                        {currentLevel.reasonHuman}
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}

            {/* Bottom action area */}
            <div className="pt-1 space-y-2">
              {!result ? (
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    disabled={selectedChoice !== null}
                    onClick={() => handleChoice('A')}
                    className="py-3.5 px-4 rounded-xl border border-[#262626] bg-neutral-950 hover:bg-white hover:text-black font-mono text-xs sm:text-sm font-bold transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {t.btnA}
                  </button>
                  <button
                    type="button"
                    disabled={selectedChoice !== null}
                    onClick={() => handleChoice('B')}
                    className="py-3.5 px-4 rounded-xl border border-[#262626] bg-neutral-950 hover:bg-white hover:text-black font-mono text-xs sm:text-sm font-bold transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {t.btnB}
                  </button>
                  <button
                    type="button"
                    disabled={selectedChoice !== null}
                    onClick={() => handleChoice('BOTH_AI')}
                    className="py-3 px-4 rounded-xl border border-[#262626] bg-neutral-950 hover:bg-amber-400 hover:text-black font-mono text-xs sm:text-sm font-bold transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {t.btnBothAI}
                  </button>
                  <button
                    type="button"
                    disabled={selectedChoice !== null}
                    onClick={() => handleChoice('BOTH_HUMAN')}
                    className="py-3 px-4 rounded-xl border border-[#262626] bg-neutral-950 hover:bg-sky-400 hover:text-black font-mono text-xs sm:text-sm font-bold transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {t.btnBothHuman}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleNext}
                  className="w-full py-3.5 px-4 rounded-xl bg-white text-black hover:bg-neutral-200 font-mono text-sm font-bold transition-colors cursor-pointer"
                >
                  {t.nextBtn}
                </button>
              )}

              <p className="hidden sm:block text-center font-mono text-[11px] text-neutral-600">
                {t.shortcutsHint}
              </p>
            </div>
          </div>
        )}
      </main>

      {showScoreboard && (
        <ScoreboardModal
          t={t}
          scoreboard={gameState.scoreboard}
          onClose={() => setShowScoreboard(false)}
        />
      )}

      {showRules && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4">
          <OnboardingCard t={t} isModal onClose={() => setShowRules(false)} />
        </div>
      )}
    </div>
  );
}
