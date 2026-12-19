# AGENTS.md — REAL or AI? (smarter-than-ai)

Fake-coin betting game: look at a photo, bet 2/5/10 coins, call REAL or AI. Level 1-100, titles per 10 levels.
Live on Vercel (static Vite build). Owner: Mayank (solo dev, student). Keep everything free-tier friendly.

## Stack and commands
- Vite 6 + React 19 + Tailwind 4 + vite-plugin-pwa. No backend. Data is static: `public/dataset.json` + `public/images/`.
- `npm run dev` | `npm run build` | `npm test` (Vitest, add if missing) | `python scripts/normalize_images.py`
- Pure game rules live in `src/utils/gameLogic.js`. UI in `src/App.jsx` + `src/components/`. Text in `src/data/i18n.js` (hinglish, english, hindi).

## Invariants (never break; add a test when you touch them)
1. Coins < smallest bet (2) = bankrupt immediately. A "playing" state must always have an affordable bet.
2. Deck is a plain shuffle: never show a real/AI pair of the same subject back to back (free win). Duel mode shows a pair on purpose, see PLAN.
3. Real and AI images must be indistinguishable by file: same size, same format (JPEG), no EXIF, opaque filenames, no `generator`/source fields in served JSON.
4. Fake coins only. No real money, purchases, loot boxes, fake countdown pressure, or guilt-trip copy. Daily bonus is fine.
5. Every dataset image needs a licence that allows reuse; keep credit fields; show attribution in the UI. Current set is CC BY-NC-SA (non-commercial only).
6. First paint must be playable: no setup wall, no blocking name form. Analytics showed 87% bounce when there was one.

## Performance budget
- Main JS bundle <= 250 KB gzip before 3D. 3D/WebGL code is lazy-loaded (`React.lazy`) and must never block the first round.
- Fallback to the 2D CSS mascot when: no WebGL, `prefers-reduced-motion`, low-end device (`navigator.hardwareConcurrency <= 4`), or Save-Data.
- Images <= 60 KB each at 512px. Cap `devicePixelRatio` at 1.5 in WebGL. Pause rendering when the tab is hidden.

## How to work (token discipline)
- One phase per session. Start a fresh session (`/new`) per phase; this file carries the rules, so do not re-explain them.
- Read only the files you need; never paste whole files back. Use targeted edits, not rewrites. No long explanations in replies: end each phase with 5 lines max (done / tests / size / risks).
- After each phase: `npm test` and `npm run build` must pass, then one commit `phase N: <summary>`. Do not push; the owner pushes.
- If something needs an API key, image, or decision you cannot get, stop and ask one precise question. Never fabricate image URLs, licences or benchmark numbers.
- Ask before adding a dependency over 50 KB gzip.

## Style
- Dark neo-arcade look (see PLAN, "Visual direction"). Mobile first (360px wide), thumb-reachable buttons, 44px tap targets.
- Respect `prefers-reduced-motion`. Sound defaults on but muteable. Color is never the only signal (REAL/AI also have icons and labels).
