
# REAL or AI? — betting game

Spot the AI-generated photo. 100 fake coins, bets of 2/5/10, level 1–100, ranks, boss rounds every 10 levels, Duel (pick the real one of two), and a seeded Daily Challenge. Fake coins only — no real money, ever.

## Develop
```
npm i
npm run dev      # game
npm test         # vitest: economy, deck, modes, UI smoke
python3 scripts/check_dataset.py   # validate public/dataset.json + images
```
`?no3d` in the URL disables the three.js robot/background (also auto-off for reduced motion, no WebGL, or ≤4 CPU cores for the background).

## Data
- Classic/Duel use `public/dataset.json` (source and licence in the file; currently GenImage subset, **CC-BY-NC-SA-4.0 — non-commercial only**, credited in the footer).
- Better matched pairs: see `scripts/make_pairs.py` (`prompts` → generate AI images → `build`) and `scripts/review.html`.
- Difficulty from play data: `scripts/analyze_rounds.md`.

See `AGENTS.md` for project invariants and `docs/PLAN.md` for the roadmap.
