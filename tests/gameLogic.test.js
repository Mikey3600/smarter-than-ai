import { describe, it, expect, beforeEach } from 'vitest';
import {
  BETS, MAX_LEVEL, newState, resolveRound, makeDeck, timeFor, applyDaily, streakBonus,
  loadGame, saveGame, titleIndex, isBossLevel, BOSS, DUEL, bossTime, dailySet, buildPairs, mulberry32, tierFor, makeTieredDeck,
} from '../src/utils/gameLogic';

const rng = (seed = 1) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

describe('economy', () => {
  it('win pays bet, loss costs bet, level jumps by tier', () => {
    const s = { ...newState(), level: 50 };
    const w = resolveRound(s, 10, true, true);
    expect(w.state.coins).toBe(110); expect(w.state.level).toBe(53);
    const l = resolveRound(s, 5, true, false);
    expect(l.state.coins).toBe(95); expect(l.state.level).toBe(48);
  });
  it('clamps level to 1..100 and wins at 100', () => {
    expect(resolveRound(newState(), 10, true, false).state.level).toBe(1);
    const r = resolveRound({ ...newState(), level: 99 }, 2, true, true);
    expect(r.state.level).toBe(MAX_LEVEL); expect(r.state.status).toBe('won');
  });
  it('timeout counts as loss', () => {
    const r = resolveRound(newState(), 5, null, true);
    expect(r.correct).toBe(false); expect(r.state.coins).toBe(95);
  });
  it('bankrupt below the smallest bet, never soft-locks', () => {
    expect(resolveRound({ ...newState(), coins: 3 }, 2, true, false).state.status).toBe('bankrupt'); // 1 coin left
    for (let seed = 1; seed < 300; seed++) {
      const r = rng(seed); let s = newState();
      for (let i = 0; i < 400 && s.status === 'playing'; i++) {
        const afford = BETS.filter((b) => b <= s.coins);
        expect(afford.length).toBeGreaterThan(0);
        s = resolveRound(s, afford[Math.floor(r() * afford.length)], r() < 0.5, r() < 0.5).state;
      }
    }
  });
  it('rejects invalid or unaffordable bets', () => {
    expect(() => resolveRound(newState(), 7, true, true)).toThrow();
    expect(() => resolveRound({ ...newState(), coins: 4 }, 5, true, true)).toThrow();
  });
  it('streak bonus is capped', () => {
    expect(streakBonus(2, 10)).toBe(0); expect(streakBonus(3, 10)).toBe(1); expect(streakBonus(30, 10)).toBe(5);
  });
});

describe('deck, timer, titles', () => {
  const imgs = Array.from({ length: 10 }, (_, i) => ({ id: i }));
  it('covers every image per cycle, no back-to-back repeats', () => {
    const d = makeDeck(imgs, rng(7)); let prev = null;
    for (let c = 0; c < 20; c++) {
      const seen = new Set();
      for (let i = 0; i < 10; i++) { const x = d(); expect(x).not.toBe(prev); prev = x; seen.add(x.id); }
      expect(seen.size).toBe(10);
    }
  });
  it('timeFor shrinks to 5s', () => {
    expect([1, 19, 20, 60, 100].map(timeFor)).toEqual([10, 10, 9, 7, 5]);
  });
  it('titleIndex maps 100 to the last title', () => { expect(titleIndex(100)).toBe(10); expect(titleIndex(9)).toBe(0); });
});

describe('daily + persistence', () => {
  beforeEach(() => localStorage.clear());
  it('daily bonus once per day, streak on consecutive days', () => {
    const base = { ...newState(), lastDay: '2026-12-18', dayStreak: 2 };
    const a = applyDaily(base, new Date(2026, 11, 19));
    expect(a.bonus).toBe(10); expect(a.dayStreak).toBe(3);
    expect(applyDaily(a.state, new Date(2026, 11, 19)).bonus).toBe(0);
    expect(applyDaily({ ...base, lastDay: '2026-12-10' }, new Date(2026, 11, 19)).dayStreak).toBe(1);
  });
  it('first ever visit gets no bonus', () => { expect(applyDaily(newState(), new Date()).bonus).toBe(0); });
  it('does not resume a dead run', () => {
    saveGame({ ...newState('Z'), coins: 1 });
    const g = loadGame(); expect(g.coins).toBe(100); expect(g.playerName).toBe('Z');
  });
  it('resumes a live run', () => { saveGame({ ...newState(), coins: 55, level: 12 }); expect(loadGame().coins).toBe(55); });
});

describe('modes', () => {
  it('boss win pays 2x and doubles level jump; loss still costs the bet', () => {
    const s = { ...newState(), level: 20 };
    const w = resolveRound(s, 10, true, true, BOSS);
    expect(w.state.coins).toBe(120); expect(w.state.level).toBe(26); expect(w.state.bossWins).toBe(1);
    const l = resolveRound(s, 10, true, false, BOSS);
    expect(l.state.coins).toBe(90); expect(l.state.level).toBe(17);
  });
  it('duel pays 1.5x rounded down', () => {
    expect(resolveRound(newState(), 5, false, false, DUEL).state.coins).toBe(107);
  });
  it('boss levels are 10..90 and timer shrinks but stays >= 4s', () => {
    expect([9, 10, 50, 90, 100].map(isBossLevel)).toEqual([false, true, true, true, false]);
    expect(bossTime(1)).toBe(8); expect(bossTime(100)).toBe(4);
  });
  it('tracks AI/real catch stats', () => {
    let s = resolveRound(newState(), 2, true, true).state;
    s = resolveRound(s, 2, true, false).state;
    expect([s.aiSeen, s.aiCaught, s.realSeen, s.realCaught]).toEqual([1, 1, 1, 0]);
  });
  it('daily set is deterministic per date and differs across dates', () => {
    const imgs = Array.from({ length: 50 }, (_, i) => ({ id: i }));
    const a = dailySet(imgs, '2026-12-19').map((x) => x.id);
    expect(a).toEqual(dailySet(imgs, '2026-12-19').map((x) => x.id));
    expect(a).not.toEqual(dailySet(imgs, '2026-12-20').map((x) => x.id));
    expect(new Set(a).size).toBe(10);
  });
  it('buildPairs matches real+ai by context', () => {
    const p = buildPairs([{ context_id: 'a', is_ai: true }, { context_id: 'a', is_ai: false }, { context_id: 'b', is_ai: true }]);
    expect(p).toHaveLength(1); expect(p[0].id).toBe('a');
  });
  it('mulberry32 is stable', () => { const r = mulberry32(1); expect(r()).toBe(mulberry32(1)()); });
});

describe('difficulty tiers', () => {
  it('maps level to tier', () => { expect([1, 29, 30, 69, 70, 100].map(tierFor)).toEqual([1, 1, 2, 2, 3, 3]); });
  it('serves harder images at higher levels and falls back when untagged', () => {
    const imgs = Array.from({ length: 30 }, (_, i) => ({ id: i, difficulty: (i % 3) + 1 }));
    const d = makeTieredDeck(imgs);
    for (let i = 0; i < 20; i++) { expect(d(5).difficulty).toBe(1); expect(d(90).difficulty).toBe(3); }
    const plain = makeTieredDeck([{ id: 1 }, { id: 2 }, { id: 3 }]);
    expect(plain(50)).toBeTruthy();
  });
});

import { makeClassicDeck, duelSequence, tierWeights } from '../src/utils/gameLogic';
describe('phase 3 modes', () => {
  const mk = (n, f = (i) => ({})) => Array.from({ length: n }, (_, i) => ({ id: i + 1, ...f(i) }));
  it('daily: same for same date, locked against images added that day', () => {
    const base = mk(40, (i) => ({ difficulty: (i % 3) + 1 }));
    const a = dailySet(base, '2026-12-20').map((x) => x.id);
    expect(a).toEqual(dailySet(base, '2026-12-20').map((x) => x.id));
    const withNew = [...base, ...Array.from({ length: 20 }, (_, i) => ({ id: 100 + i, difficulty: 1, added_on: '2026-12-20' }))];
    expect(dailySet(withNew, '2026-12-20').map((x) => x.id)).toEqual(a); // today's list unchanged
    expect(dailySet(withNew, '2026-12-21').length).toBe(10); // new images are allowed from the next day
  });
  it('daily: 3 easy / 4 medium / 3 hard and skips rejected', () => {
    const imgs = mk(60, (i) => ({ difficulty: (i % 3) + 1, rejected: i === 0 }));
    const d = dailySet(imgs, '2026-12-20');
    expect(d).toHaveLength(10); expect(d.some((x) => x.rejected)).toBe(false);
    const c = [1, 2, 3].map((k) => d.filter((x) => x.difficulty === k).length);
    expect(c).toEqual([3, 4, 3]);
  });
  it('duel: same seed -> same sequence and sides; different seed differs; ignores seen history', () => {
    const pairs = mk(12, (i) => ({ real: { id: `r${i}` }, ai: { id: `a${i}` } }));
    const run = (seed) => { const d = duelSequence(pairs, seed); return Array.from({ length: 15 }, () => { const x = d(); return `${x.pair.id}:${x.order[0].id}`; }); };
    expect(run('abc')).toEqual(run('abc')); expect(run('abc')).not.toEqual(run('xyz'));
    localStorage.setItem('real_or_ai_seen_v1', JSON.stringify(['1', '2', '3']));
    expect(run('abc')).toEqual(run('abc'));
  });
  it('classic: no repeats until all seen, then exhausted callback once per cycle', () => {
    localStorage.clear();
    let ex = 0; const store = { get: () => JSON.parse(localStorage.getItem('s') || '[]'), add: (id) => localStorage.setItem('s', JSON.stringify([...store.get(), String(id)])), reset: () => localStorage.setItem('s', '[]') };
    const deck = makeClassicDeck(mk(6), { seen: store, onExhausted: () => ex++ });
    const got = []; for (let i = 0; i < 6; i++) { const x = deck(1); store.add(x.id); got.push(x.id); }
    expect(new Set(got).size).toBe(6); expect(ex).toBe(0);
    deck(1); expect(ex).toBe(1);
  });
  it('classic: low levels draw easier images than high levels; skips rejected', () => {
    const imgs = mk(90, (i) => ({ difficulty: (i % 3) + 1, rejected: i === 5 }));
    const avg = (lvl) => { const d = makeClassicDeck(imgs, { rng: mulberry32(lvl) }); let s = 0; for (let i = 0; i < 400; i++) { const x = d(lvl); expect(x.rejected).toBeFalsy(); s += x.difficulty; } return s / 400; };
    expect(avg(2)).toBeLessThan(avg(95) - 0.5);
    expect(tierWeights(1)[1]).toBeGreaterThan(tierWeights(1)[3]);
  });
});
