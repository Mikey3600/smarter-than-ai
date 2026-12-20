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
  peakLevel: MIN_LEVEL, peakCoins: START_COINS, wins: 0, losses: 0, aiSeen: 0, aiCaught: 0, realSeen: 0, realCaught: 0, bossWins: 0, status: 'playing', // playing | bankrupt | won
});

export const accuracy = (s) => {
  const n = s.wins + s.losses;
  return n ? Math.round((s.wins / n) * 100) : 0;
};

export const streakBonus = (streak, bet) =>
  streak >= 3 ? Math.floor(bet * Math.min(0.5, (streak - 2) * 0.1)) : 0;

// guessIsAI === null means timeout (counts as a loss)
// opts.winMult scales the win payout (Duel 1.5, Boss 2) and the level gain (Boss); losses never cost more than the bet.
export function resolveRound(s, bet, guessIsAI, actualIsAI, opts = {}) {
  const { winMult = 1, jumpMult = 1, boss = false } = opts;
  if (s.status !== 'playing' || !BETS.includes(bet) || bet > s.coins) throw new Error('invalid bet');
  const timeout = guessIsAI === null;
  const correct = !timeout && guessIsAI === actualIsAI;
  const n = { ...s };
  let delta, bonus = 0;
  if (correct) {
    n.streak = s.streak + 1;
    bonus = streakBonus(n.streak, bet);
    delta = Math.floor(bet * winMult) + bonus;
    n.level = Math.min(MAX_LEVEL, s.level + jumpFor(bet) * jumpMult);
    if (boss) n.bossWins = (s.bossWins || 0) + 1;
    n.wins++;
  } else {
    delta = -bet;
    n.streak = 0;
    n.level = Math.max(MIN_LEVEL, s.level - jumpFor(bet));
    n.losses++;
  }
  if (actualIsAI) { n.aiSeen = (s.aiSeen || 0) + 1; if (correct) n.aiCaught = (s.aiCaught || 0) + 1; }
  else { n.realSeen = (s.realSeen || 0) + 1; if (correct) n.realCaught = (s.realCaught || 0) + 1; }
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

// Boss round: every time you stand on a level that is a multiple of 10 (10, 20, ... 90).
export const isBossLevel = (level) => level >= 10 && level < MAX_LEVEL && level % 10 === 0;
export const BOSS = { winMult: 2, jumpMult: 2, boss: true };
export const DUEL = { winMult: 1.5 };
export const bossTime = (level) => Math.max(4, timeFor(level) - 2);

// Deterministic RNG + Daily Challenge: same 10 rounds for everyone on a given local date.
export function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const dayKeyOf = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const hashStr = (str) => { let h = 2166136261; for (const c of String(str)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const seededShuffle = (arr, r) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// Daily: same list for everyone on a date. Images tagged `added_on` (YYYY-MM-DD) only enter from the NEXT day, so adding
// images mid-day never changes today's set. Rejected images are skipped. With difficulty tags: ~3 easy, 4 medium, 3 hard.
export function dailySet(images, day = dayKeyOf(), n = 10) {
  const pool = images.filter((i) => !i.rejected && !(i.added_on && i.added_on >= day));
  const r = mulberry32(hashStr(day));
  if (!pool.some((i) => i.difficulty)) return seededShuffle(pool, r).slice(0, n);
  const tiers = { 1: [], 2: [], 3: [] };
  for (const i of pool) tiers[i.difficulty || 2].push(i);
  const want = { 1: Math.round(n * 0.3), 2: n - 2 * Math.round(n * 0.3), 3: Math.round(n * 0.3) };
  const pick = []; const used = new Set();
  for (const k of [1, 2, 3]) for (const i of seededShuffle(tiers[k], r).slice(0, want[k])) { pick.push(i); used.add(i); }
  if (pick.length < n) for (const i of seededShuffle(pool.filter((x) => !used.has(x)), r)) { if (pick.length >= n) break; pick.push(i); }
  return seededShuffle(pick, r).slice(0, n);
}
// Duel: a seed (shared via ?duel=SEED, otherwise random) fixes both the pair order and which side the real photo is on.
export function duelSequence(pairs, seed) {
  const r = mulberry32(hashStr(seed)); let queue = []; let cycle = 0;
  return () => {
    if (!queue.length) { queue = seededShuffle(pairs, mulberry32(hashStr(`${seed}#${cycle++}`))); }
    const p = queue.shift();
    return { pair: p, order: r() < 0.5 ? [p.real, p.ai] : [p.ai, p.real] };
  };
}
// Pair real+AI images of the same scene (context_id) for Duel mode.
export function buildPairs(images) {
  const by = new Map();
  for (const im of images) { const g = by.get(im.context_id) || {}; g[im.is_ai ? 'ai' : 'real'] = im; by.set(im.context_id, g); }
  return [...by.entries()].filter(([, g]) => g.real && g.ai).map(([id, g]) => ({ id, real: g.real, ai: g.ai }));
}
const DAILY_KEY = 'real_or_ai_daily_v1';
export const loadDaily = (day = dayKeyOf()) => { const d = safeGet(DAILY_KEY); return d && d.day === day ? d : null; };
export const saveDaily = (d) => safeSet(DAILY_KEY, d);

// Difficulty tiers: images may carry difficulty 1 (easy) .. 3 (hard) from scripts/tag_difficulty.py.
export const tierFor = (level) => (level < 30 ? 1 : level < 70 ? 2 : 3);
export function makeTieredDeck(images, rng = Math.random) {
  const tagged = images.some((i) => i.difficulty);
  if (!tagged) return makeDeck(images, rng);
  const decks = { 1: [], 2: [], 3: [] };
  for (const i of images) decks[i.difficulty || 2].push(i);
  const made = {}; for (const k of [1, 2, 3]) if (decks[k].length >= 4) made[k] = makeDeck(decks[k], rng);
  const all = makeDeck(images, rng);
  return (level = 1) => (made[tierFor(level)] || all)();
}

// Classic deck: difficulty weighted by level (easy early, hard late), never repeats an image across sessions until all
// are seen (then calls onExhausted once and starts over). `seen` store: { get(): string[], add(id), reset() }.
export const tierWeights = (level) => {
  const t = Math.min(1, Math.max(0, (level - 1) / 99));
  return { 1: 1 - t + 0.05, 2: 1 - Math.abs(2 * t - 1) + 0.25, 3: t + 0.05 };
};
export function makeClassicDeck(images, { rng = Math.random, seen, onExhausted } = {}) {
  const all = images.filter((i) => !i.rejected);
  let last = null;
  return (level = 1, exclude = []) => {
    const seenSet = new Set(seen ? seen.get() : []);
    const ex = new Set(exclude.map((x) => x.id ?? x));
    let pool = all.filter((i) => !seenSet.has(String(i.id)) && !ex.has(i.id));
    if (!pool.length) { seen?.reset(); onExhausted?.(); pool = all.filter((i) => !ex.has(i.id)); }
    if (pool.length > 1 && last) pool = pool.filter((i) => i.id !== last.id);
    if (pool.some((i) => i.difficulty)) {
      const w = tierWeights(level); const by = { 1: [], 2: [], 3: [] };
      for (const i of pool) by[i.difficulty || 2].push(i);
      const ks = [1, 2, 3].filter((k) => by[k].length); const tot = ks.reduce((a, k) => a + w[k], 0);
      let x = rng() * tot; let k = ks[0]; for (const c of ks) { x -= w[c]; if (x <= 0) { k = c; break; } }
      pool = by[k];
    }
    last = pool[Math.floor(rng() * pool.length)];
    return last;
  };
}
const SEEN_KEY = 'real_or_ai_seen_v1';
const SEEN_MSG_KEY = 'real_or_ai_seen_msg_v1';
export const seenStore = {
  get: () => { const a = safeGet(SEEN_KEY); return Array.isArray(a) ? a : []; },
  add: (id) => { const a = seenStore.get(); const k = String(id); if (!a.includes(k)) { a.push(k); safeSet(SEEN_KEY, a); } },
  reset: () => safeSet(SEEN_KEY, []),
};
export const seenMessageShown = () => safeGet(SEEN_MSG_KEY) === true;
export const markSeenMessage = () => safeSet(SEEN_MSG_KEY, true);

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
