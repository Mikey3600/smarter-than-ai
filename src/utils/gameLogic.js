const STORAGE_KEY = 'smarter_than_ai_v1';

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw);
    return { ...defaultState(), ...parsed };
  } catch {
    return defaultState();
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

export function defaultState() {
  return {
    playerName: '',
    correctCount: 0,
    streak: 0,
    bestStreak: 0,
    trolledCount: 0,
    seenIds: [],
    lastCategory: null,
    scoreboard: [],
  };
}

export function upsertScoreboard(scoreboard, entry) {
  const name = (entry.playerName || 'Player').trim();
  const next = [...scoreboard];
  const idx = next.findIndex((item) => item.playerName.toLowerCase() === name.toLowerCase());
  const record = {
    playerName: name,
    correctCount: entry.correctCount,
    bestStreak: entry.bestStreak,
    trolledCount: entry.trolledCount,
    updatedAt: Date.now(),
  };
  if (idx >= 0) {
    next[idx] = {
      ...record,
      correctCount: Math.max(next[idx].correctCount, record.correctCount),
      bestStreak: Math.max(next[idx].bestStreak, record.bestStreak),
      trolledCount: Math.max(next[idx].trolledCount, record.trolledCount),
    };
  } else {
    next.push(record);
  }
  return next.sort((a, b) => b.correctCount - a.correctCount || b.bestStreak - a.bestStreak).slice(0, 15);
}

export function isTwistLevel(lvl) {
  return lvl.twist === 'both_ai' || lvl.twist === 'both_human';
}

export function pickNextLevel(levels, seenIds, correctCount, lastCategory) {
  const unseen = levels.filter((lvl) => !seenIds.includes(lvl.id));
  if (unseen.length === 0) return null;

  // Avoid repeating the same category twice in a row if other categories exist
  const diffCat = unseen.filter((lvl) => lvl.category !== lastCategory);
  const poolBase = diffCat.length > 0 ? diffCat : unseen;

  let preferred;
  if (correctCount <= 20) {
    const twistPool = poolBase.filter((lvl) => isTwistLevel(lvl) && lvl.difficulty <= 2);
    if (twistPool.length > 0 && Math.random() < 0.15) {
      preferred = twistPool;
    } else {
      preferred = poolBase.filter((lvl) => !isTwistLevel(lvl) && lvl.difficulty <= 2);
    }
  } else {
    const twistPool = poolBase.filter((lvl) => isTwistLevel(lvl) && lvl.difficulty >= 2);
    if (twistPool.length > 0 && Math.random() < 0.3) {
      preferred = twistPool;
    } else {
      preferred = poolBase.filter((lvl) => !isTwistLevel(lvl) && lvl.difficulty >= 2);
    }
  }

  const finalPool = preferred && preferred.length > 0 ? preferred : poolBase;
  return finalPool[Math.floor(Math.random() * finalPool.length)];
}

export function evaluateAnswer(level, choice) {
  const ans = (level.correctAnswer || '').toLowerCase();
  if (level.twist === 'both_ai' || ans === 'both_ai') {
    const isCorrect = choice === 'BOTH_AI';
    return { isCorrect, isTroll: isCorrect ? null : 'both_ai' };
  }
  if (level.twist === 'both_human' || ans === 'both_human') {
    const isCorrect = choice === 'BOTH_HUMAN';
    return { isCorrect, isTroll: isCorrect ? null : 'both_human' };
  }
  const isCorrect = level.correctAnswer === choice;
  return { isCorrect, isTroll: null };
}
