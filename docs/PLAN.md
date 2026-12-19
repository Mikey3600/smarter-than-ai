# PLAN — make REAL or AI? addictive, beautiful, hard to cheat

Read `AGENTS.md` first (rules, budget, token discipline). Work phase by phase; each phase = one fresh session, one commit.
Kickoff line for each phase (paste into OpenCode): `Read AGENTS.md and docs/PLAN.md. Execute Phase N only.`

## North star
A 20-second loop people replay for an hour: see photo -> inspect -> bet -> reveal -> robot reacts -> instantly next round.
Hook = skill + near-misses + visible progress + a mascot with personality. Not money, not guilt.

## Visual direction (use consistently)
- Palette: near-black `#07080c`, glass panels `rgba(255,255,255,.04)` with 1px `rgba(255,255,255,.08)` border, accents cyan `#22d3ee` (REAL), magenta `#f43f5e`/`#e879f9` (AI), amber `#fbbf24` (coins/rank). Subtle film grain + vignette overlay (CSS, 3% opacity).
- Type: Space Grotesk (UI) + JetBrains Mono (numbers, labels), tabular numerals for coins/level.
- Motion: spring easing, 150-400 ms, one hero motion per event. Photo card flips in 3D on reveal. Numbers count up/down. Screen shake on big loss, light sweep on win.
- Keep Tailwind; define design tokens as CSS variables in `index.css`.

## Phase 0 — Audit and safety net (use the read-only plan agent first)
- Audit repo against the invariants in AGENTS.md; list real bugs only.
- Add Vitest. Tests for `gameLogic.js`: economy (win +bet/+bonus, loss -bet, level clamp 1..100), bankrupt below min bet, deck never repeats back to back and covers all images per pass, timer `timeFor`, daily bonus once per day.
- Add `scripts/check_dataset.py`: validates counts, files exist, all images same size/format, no EXIF, no leaky fields, unique ids.
- Accept: tests green, dataset check green, build green.

## Phase 1 — Better pictures: matched pairs of the same subject
Goal: 80+ pairs (one real photo, one AI image, same subject/framing/light), 512x512, so rounds feel fair and hard.
- Create `scripts/subjects.json`: 80-120 everyday subjects across ~12 categories (street food, portraits of hands/objects, rooms, animals, cars, cafe, sports, nature, shops, crowds, kitchens, tech desks). Each: id, category, short real-search query, realistic AI prompt in "unedited phone photo, natural light, slight grain, imperfect framing, no text, no logos" style. Avoid celebrities and identifiable private people.
- Create `scripts/make_pairs.py` with two modes:
  1. API mode: real photos from the Pexels API (`PEXELS_API_KEY`), AI images from a provider chosen by env `AI_PROVIDER` (adapters for `gemini`, `openai`, `fal`; keys via env). Save credit (photographer, url, licence) per real photo.
  2. Manual mode (default if no keys): read `data/manual/<subject-id>_real.*` and `data/manual/<subject-id>_ai.*` that the owner dropped in. Never invent files.
- Pipeline for every image: center-crop square, resize 512, JPEG q85, strip metadata, opaque hashed filename, write `public/dataset.json` with: `id`, `pair_id`, `is_ai`, `src`, `category`, `credit`. Keep old `scripts/normalize_images.py` logic as the shared function.
- Generate `scripts/review.html`: contact sheet of all pairs side by side with a "reject" checklist (text artifacts, bad hands, warped geometry, too-obvious style). Rejected ids go to `data/rejected.json` and are skipped on rebuild.
- Licences: Pexels/Unsplash allow commercial use; the old GenImage/ImageNet set does not. Keep the old set only if it is marked non-commercial in the footer; prefer replacing it.
- Accept: `check_dataset.py` green, 40+ pairs shipped even if only manual mode is available, total images <= 6 MB.

## Phase 2 — UI system and the "feel" layer (no 3D yet)
- Rebuild the round screen: big square photo card, HUD (rank title + level bar, coins, streak flame), bet chips, REAL / AI buttons at thumb height. Photo card 3D-flips to reveal; verdict stamp slams in; coin delta floats up; coins count up/down.
- Loupe tool: press-and-hold (or two-finger) on the photo magnifies 2.5x under the finger. The timer keeps running, so inspecting costs time = skill.
- Combo meter: streak builds a glow ring around the photo; at 3/5/10 streak add a distinct sound + light sweep. Streak break = glass-crack animation.
- Sound design: small synth set (WebAudio, no files): tick for last 3 seconds, ding, buzz, rank-up arpeggio, coin cascade. Mute persists.
- Haptics via `navigator.vibrate` (short win, double loss).
- Rank-up cinematic (1.2 s) and rank-down "demoted" shake. Title shown big above the HUD.
- Accept: 60 fps on a mid phone profile in devtools, no layout shift, works at 360px, reduced-motion path works.

## Phase 3 — 3D robot mascot and living background (lazy WebGL)
- Add `three`, `@react-three/fiber`, `@react-three/drei`, optionally `@react-three/postprocessing`. Load via `React.lazy` + `Suspense` after first round is visible. Show the existing 2D mascot as fallback and until loaded.
- Robot "CUBE-9", built from primitives only (RoundedBox body/head, capsule limbs, glowing visor, antenna, no external model files). Visor is a canvas texture that draws expressions (idle, thinking, smug, shocked, laughing, static).
- Mood map: idle = bob + blink + eyes follow pointer/gyro; waiting = leans toward the photo, antenna twitches faster as timer drops; right = fist pump/spin; wrong = smug point-and-laugh; big bet = sweat drop sprite; streak>=5 = flames (instanced particles); rank-up = confetti burst + backflip; rank-down = visor flicker, sparks; bankrupt = visor static, smoke, collapses into pieces; level 100 = crown + fireworks.
- Background: full-screen fragment-shader plane (slow aurora/noise), intensity and hue tied to streak and timer; falling coin particles via one `InstancedMesh` on wins.
- Light postprocessing only (bloom + vignette), disabled on low-end devices.
- Pause render loop when tab hidden or reduced-motion; `dpr` capped at 1.5; dispose geometries/textures on unmount.
- Accept: lazy chunk < 450 KB gzip, first round unaffected (compare Lighthouse before/after), fallback verified by forcing no-WebGL.

## Phase 4 — Modes and hooks
1. Classic (current): single photo, bet, level climb.
2. Duel: show a matched pair side by side; tap the AI one. Same subject on purpose, so it is a skill test, not an exploit. Higher payout (x1.5) because it is harder.
3. Boss round every 10th level: one pair, forced bet of 10, faster timer; win = rank-up cinematic, lose = drop to the start of that tier.
4. Daily Challenge: 10 rounds from a date-seeded shuffle (same for everyone), one attempt per day, result card to share. Keeps people coming back.
5. Share card: render a 1080x1350 PNG from canvas (rank title, level, peak coins, robot snapshot, accuracy) and use `navigator.share` with a files array, falling back to download/copy.
6. Personal stats screen: accuracy by category, best streak, hardest category (computed locally). Gives "I want to fix my weakness" motivation.
- Taunts: expand mascot lines per language, varied by context (big bet, streak, timeout, near-win). Ragebait = funny and teasing, never insulting the player's identity.
- Accept: each mode reachable from the home screen in one tap, tests for Duel payout, boss rules, daily seed determinism.

## Phase 5 — Data-driven difficulty and polish
- Log each round with `track('round', { id, correct, bet, mode })` from `@vercel/analytics` (already installed). No personal data.
- Add `scripts/analyze_rounds.md` explaining how to export per-image accuracy from Vercel and mark images >85% correct as too easy (drop) or <25% as likely mislabeled (review).
- Add difficulty tiers: early levels pull from easier images, late levels from harder ones (use the `difficulty` field once stats exist; default 1-3 by category until then).
- Accessibility: reduced motion, labels, focus order, colorblind-safe REAL/AI (icons + text), captions for sound cues.
- i18n: all new strings in hinglish, english, hindi. Add one more language only if a native check is possible.
- PWA: images not precached; cache-first runtime cache for `/images/` with a size limit; update prompt works.

## Phase 6 — Release checklist
- Lighthouse mobile: Performance >= 85, Accessibility >= 95. First round playable < 2 s on fast 3G profile (3D deferred).
- Attribution footer for every licence used; README with how to rebuild the dataset and the licence notes.
- Regression pass on invariants 1-6 in AGENTS.md. Then open a PR (do not merge).

## Things the owner must supply (agent cannot)
- `PEXELS_API_KEY` and one AI image key (Gemini, OpenAI, or fal) in a local `.env` (git-ignored), or drop manual images into `data/manual/`.
- Final eyeball review of `scripts/review.html`; the agent cannot judge image realism reliably.
- Decision: keep non-commercial dataset (no ads/monetization) or replace with Pexels/Unsplash-licensed photos.
