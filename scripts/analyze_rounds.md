# Using round analytics

The game sends `track('round', { id, correct, bet, mode, level })` to Vercel Analytics (custom events need a Pro plan; on Hobby they are not recorded).
1. Export events to CSV with columns `id,correct`.
2. `python3 scripts/tag_difficulty.py rounds.csv --min 20` writes `difficulty` (1 easy .. 3 hard) into `public/dataset.json`.
3. The deck then serves easy images below level 30 and hard ones from level 70. Untagged sets behave as before.
4. Images with catch rate far above 0.9 are probably tells (retire them); far below 0.3 may be mislabeled.
