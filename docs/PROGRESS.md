# PROGRESS (updated every step)
Base: main @ 6f672b5 | Active branch: phase3-images (stacked on phase2-ui)
## Environment: shell=yes build=yes tests=yes (vitest) push=yes (gh api for PRs; GraphQL blocked) | headless Chrome+playwright available
## Baseline: 4 test files, 28 tests pass; build OK (main chunk ~89 KB gzip)
## Findings (short)
- Remote branches harder-hooky-game / game-v2 no longer exist on origin; their work is already in main (PR #2). Nothing to ask.
- main REMOVED the PWA service worker (27b1fef): vite-plugin-pwa no longer in vite.config.js, main.jsx unregisters SWs and clears caches. So P1.2/P1.3 (PWA config / SW update checks) are N/A; freshness is solved with HTTP headers + no-cache dataset fetch instead.
- No vercel.json, no favicon/manifest/icons in public/ -> the 404s.
- Dataset: public/dataset.json, 100 entries (50 real/50 AI), 256x256 hashed JPEGs, no `version` field, no per-image difficulty. 100 legacy images (ai_generated_*, real_*) unused in public/images; 46 are >150 KB (report only). public/ = 18 MB.
- Classic: makeTieredDeck(list)(level) in gameLogic (plain shuffle; difficulty tiers only if images have `difficulty`). Duel: buildPairs by context_id + makeDeck, Math.random order (not seeded). Daily: dailySet(images, dateKey) seeded by date only (no dataset version, no difficulty mix).
- `data/rejected.json` exists but the game code does NOT read it (P3 must wire it).
- localStorage keys: real_or_ai_game_v2, real_or_ai_runs_v2, real_or_ai_daily_v1, real_or_ai_lang, real_or_ai_muted.
- 3D: Scene3D.canUse3D (reduced motion / ?no3d / no WebGL), deferred 1.2s; background skipped when hardwareConcurrency<=4. Fallback to 2D mascot exists (6f672b5).
- Analytics: track('round', {id, correct, bet, mode, level}) in App.answer.
## Checklist
- [x] P0 orientation
- [x] P1.1 vercel.json headers
- [x] P1.2/P1.3 SKIPPED by design (no service worker on main; main.jsx unregisters old ones)
- [x] P1.4 dataset `version`: 1 added, fetch uses cache:'no-cache' (loader does not branch on version: always fresh)
- [x] P1.5 preload 2 / retry once (?r=1) then skip / slow hint after 4s (i18n slowNet x3). Duel images: skip on error, no retry. 46 legacy images >150 KB (unused, report only)
- [x] P1.6 favicon.svg, icon-192/512.png (generated 'R/AI' mark), manifest.webmanifest + links. Only remaining 404 locally is /_vercel/insights/script.js (exists on Vercel)
- [x] P1.7 verify: 28 tests pass, build ok, headless Chrome: no page errors
## Untested / needs me
- Real-device checks; Vercel preview behaviour.
## IDEAS (not built)

## Phase 2 (branch phase2-ui)
- [x] P2.1 100dvh flex column, safe-area insets, image area flex-1 min-h-[160px] via container query (square = min(cqw,cqh)), compact TopBar, chips one scrollable row, max-w 540. Headless Chrome 360x640/390x844/768x1024/1366x768/1920x1080: no h-scroll, REAL/AI buttons on screen (img 158/354/480/224/506 px). Hinglish + Hindi checked at 360.
- [x] P2.2 banners (boss, rank up/down, daily toast) are overlays; action area has fixed min-h 124px; mascot bubble fixed h-16 (line-clamp-3). CLS not measured (UNTESTED).
- [x] P2.3 timer/level/daily bars use transform scaleX; combo glow via opacity on ::after; loops paused when tab hidden (html[data-hidden]); 3D canvases frameloop 'never' when hidden; DPR already capped (<=1.25); new rAF fps guard drops 3D to 2D after ~2s of slow frames (UNTESTED on a real slow phone).
- [x] P2.4 already in main (artReady flag, 2D fallback, context-loss handling); slot now fills a fixed w-20 h-20 box.
- [x] P2.5 timer was already deadline-based (Date.now); verified, unchanged.
- [x] P2.6 44px targets (chips, bet, header), touch-action manipulation, user-select none on game root, overscroll none.
- [x] P2.7 truncate/break-words/min-w-0 added; Hindi checked at 360.
- [x] P2.8 28 tests pass, build ok. Modals (Daily/Stats/Scoreboard/Onboarding) at small width: NOT screenshotted (UNTESTED).
- Note: image is only ~158px on a 360x640 phone (bigger on taller phones); trade-off of fitting everything without scroll.

## Phase 3 (branch phase3-images)
P3.A mode selection (before): Classic = makeTieredDeck (random shuffle, tiers only if tagged); Duel = buildPairs(context_id)+makeDeck, Math.random sides; Daily = dailySet(date seed only).
P3.A (after): Classic = makeClassicDeck (difficulty weights by level, seen-id history in localStorage `real_or_ai_seen_v1`, one-time message key `real_or_ai_seen_msg_v1`, skips `rejected`); Duel = duelSequence(pairs, seed) (seed = ?duel=SEED or random; ignores seen history); Daily = dailySet with 3/4/3 difficulty mix when tagged, skips rejected, and images with `added_on >= today` are excluded so mid-day additions never change today's set.
- DEVIATION: Daily lock uses per-image `added_on` (deterministic for everyone) instead of seeding with the dataset version (a version bump would change today's set on every deploy).
- Duel has no 2-player feature in code; "shared seed" = deterministic sequence for a given seed (URL ?duel=SEED). No UI added.
- [x] P3.A + P3.C game side (tests: 33 pass), analytics event now has imageId, guess, correct, bet, timeMs, level (+ id, mode).
- [x] i18n seenAll x3
- [x] P3.B pipeline: scripts/auto_pipeline.py (resumable state data/pipeline_state.json, retries, stops cleanly on 429, never repeats a subject, subjects.json now 155 entries, Wikimedia [CC0/PD/CC-BY, <2022, >=1024px, landscape] + Pexels sources, adapters pollinations/gemini/fal/hf, 2 AI variants -> pick closest sharpness to the real photo and reject mirror-symmetric ones, WebP 800x600 <120KB, no metadata, dHash dedupe, hashed names, version bump, 50/50 verify, per-image credits + public/credits.txt linked in footer, heuristic difficulty 1-3, added_on stamp).
- Provider docs checked (web search, Dec 2026): Pollinations generation now needs a key from enter.pollinations.ai (legacy anonymous endpoint is rate-limited/unreliable); Gemini image models are NOT on the free tier (limit 0). fal.ai / Hugging Face need keys/credits. Limits not guessed.
- [x] P3.B.8 offline MOCK test of 3 pairs (+ resume for 3 more) passed with synthetic images into /tmp only. LIVE test with real providers: BLOCKED (sandbox cannot reach Wikimedia/Pexels/AI hosts). Adapters and Wikimedia parsing are UNTESTED against live APIs.
- [x] review.html now reviews dataset.json by context_id; `--apply-rejected` marks rejected pairs; game + daily + duel + classic skip `rejected:true` (verified by tests). Existing data/rejected.json (pair_ids from old pairs flow) is []. 
- [x] check_dataset.py: pair-level format/size parity, webp ok, >150KB warning, optional path arg.
- [ ] Detector-based difficulty: NEEDS YOU (ask: download a detector < 500 MB? default: heuristic sharpness gap is used).
- [ ] P3.D: no images generated/committed. public/ = ~18 MB now (100 legacy unused images ~16 MB could be removed). Ask before committing any generated images (limit ~60 MB).
- [x] P3.E taunt lines: right/wrong/waiting extended + timeout/bigWin/bigLoss/streak added (keys the app already requested) in hinglish/english/hindi.
- [x] Removed 100 unused legacy images (public/ 19 MB -> 2.3 MB). Still in git history.
## Untested / needs me (final)
- Pollinations key: user asked me to add it, but creating one needs an account sign-up at enter.pollinations.ai which I cannot do; user must create it and put POLLINATIONS_API_KEY in .env.
- Live pipeline run (needs .env: REAL_SOURCE, PEXELS_API_KEY, AI_PROVIDER + POLLINATIONS_API_KEY | GEMINI_API_KEY (paid) | FAL_KEY | HF_TOKEN); real-device checks; CLS; modals at small width; Vercel previews.
## IDEAS (not built)
- Unsplash source; per-image credit UI; two-player Duel with shared seed UI; remove 100 unused legacy images; replace 256px legacy set once new pairs exist.
