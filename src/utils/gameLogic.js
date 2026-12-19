// Pure game logic for "Real or AI?" — fake coins only, no real money.
export const START_COINS = 100;
export const MIN_LEVEL = 1;
export const MAX_LEVEL = 100;
export const BETS = [2, 5, 10];
export const ROUND_SECONDS = 10;
const JUMP = { 2: 1, 5: 2, 10: 3 }; // bigger bet = bigger level jump (up and down)
const GAME_KEY = 'real_or_ai_game_v2';
const RUNS_KEY = 'real_or_ai_runs_v2';

// Round timer shrinks as you climb: 10s (lvl 1-19) down to 5s (lvl 100)
export const timeFor = (level) => Math.max(5, ROUND_SECONDS - Math.floor(level / 20));
export const jumpFor = (bet) => JUMP[bet] ?? 1;
// 11 titles: levels 1-9 -> 0, 10-19 -> 1, ... 100 -> 10
export const titleIndex = (level) => Math.floor(level / 10);
export const levelsToNextTitle = (level) => (titleIndex(level) + 1) * 10 - level;

export const newState = (playerName = '') => ({
  playerName, lastDay: null, dayStreak: 0, coins: START_COINS, level: MIN_LEVEL, streak: 0, bestStreak: 0,
  peakLevel: MIN_LEVEL, peakCoins: START_COINS, wins: 0, losses: 0, status: 'playing', // playing | bankrupt | won
});

export const accuracy = (s) => {
  const n = s.wins + s.losses;
  return n ? Math.round((s.wins / n) * 100) : 0;
};

export const streakBonus = (streak, bet) =>
  streak >= 3 ? Math.floor(bet * Math.min(0.5, (streak - 2) * 0.1)) : 0;

// guessIsAI === null means timeout (counts as a loss)
export function resolveRound(s, bet, guessIsAI, actualIsAI) {
  if (s.status !== 'playing' || !BETS.includes(bet) || bet > s.coins) throw new Error('invalid bet');
  const timeout = guessIsAI === null;
  const correct = !timeout && guessIsAI === actualIsAI;
  const n = { ...s };
  let delta, bonus = 0;
  if (correct) {
    n.streak = s.streak + 1;
    bonus = streakBonus(n.streak, bet);
    delta = bet + bonus;
    n.level = Math.min(MAX_LEVEL, s.level + jumpFor(bet));
    n.wins++;
  } else {
    delta = -bet;
    n.streak = 0;
    n.level = Math.max(MIN_LEVEL, s.level - jumpFor(bet));
    n.losses++;
  }
  n.coins = s.coins + delta;
  n.bestStreak = Math.max(s.bestStreak, n.streak);
  n.peakLevel = Math.max(s.peakLevel, n.level);
  n.peakCoins = Math.max(s.peakCoins, n.coins);
  if (n.level >= MAX_LEVEL) n.status = 'won';
  else if (n.coins < BETS[0]) { n.coins = Math.max(0, n.coins); n.status = 'bankrupt'; } // can't afford the smallest bet
  return { state: n, correct, timeout, delta, bonus, levelDelta: n.level - s.level };
}

// Shuffle-without-repeat deck (Fisher–Yates); reshuffles when exhausted, never repeats back-to-back.
export function makeDeck(images, rng = Math.random) {
  let queue = [];
  let last = null;
  return () => {
    if (!queue.length) {
      queue = images.slice();
      for (let i = queue.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [queue[i], queue[j]] = [queue[j], queue[i]];
      }
      if (queue.length > 1 && queue[queue.length - 1] === last) [queue[0], queue[queue.length - 1]] = [queue[queue.length - 1], queue[0]];
    }
    last = queue.pop();
    return last;
  };
}

export const DAILY_BONUS = 10;
const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
// First visit of a new day while mid-run: +10 coins and a day streak. Returns { state, bonus, dayStreak }.
export function applyDaily(s, now = new Date()) {
  const today = dayKey(now);
  if (s.lastDay === today) return { state: s, bonus: 0, dayStreak: s.dayStreak };
  const y = new Date(now); y.setDate(y.getDate() - 1);
  const dayStreak = s.lastDay === dayKey(y) ? (s.dayStreak || 0) + 1 : 1;
  const give = s.status === 'playing' && s.lastDay !== null;
  const next = { ...s, lastDay: today, dayStreak, coins: s.coins + (give ? DAILY_BONUS : 0) };
  next.peakCoins = Math.max(s.peakCoins, next.coins);
  return { state: next, bonus: give ? DAILY_BONUS : 0, dayStreak };
}

const safeGet = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const safeSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } };

export function loadGame() {
  const g = safeGet(GAME_KEY);
  const base = newState();
  if (!g || typeof g !== 'object') return base;
  const s = { ...base, ...g };
  // never resume into a finished run
  return s.status === 'playing' && s.coins >= BETS[0] && s.level < MAX_LEVEL ? s : newState(s.playerName || '');
}
export const saveGame = (s) => safeSet(GAME_KEY, s);

export const loadRuns = () => (Array.isArray(safeGet(RUNS_KEY)) ? safeGet(RUNS_KEY) : []);
export function addRun(runs, s) {
  const run = {
    playerName: s.playerName || 'Player', peakLevel: s.peakLevel, peakCoins: s.peakCoins,
    rounds: s.wins + s.losses, bestStreak: s.bestStreak, won: s.status === 'won',
  };
  const next = [...runs, run]
    .sort((a, b) => b.peakLevel - a.peakLevel || b.peakCoins - a.peakCoins)
    .slice(0, 10);
  safeSet(RUNS_KEY, next);
  return next;
}
