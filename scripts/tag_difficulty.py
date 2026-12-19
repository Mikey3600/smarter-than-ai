#!/usr/bin/env python3
"""Tag public/dataset.json images with difficulty 1-3 from real play data.

Input CSV (export of the Vercel 'round' custom events): columns id,correct  (correct = 1/0, Classic/Boss rounds only).
Needs >= MIN rounds per image; others stay untagged. catch rate >0.70 -> 1 (easy), 0.45-0.70 -> 2, <0.45 -> 3 (hard).
Usage: python3 scripts/tag_difficulty.py rounds.csv [--min 20]"""
import csv, json, os, sys
from collections import defaultdict
MIN = int(sys.argv[sys.argv.index('--min') + 1]) if '--min' in sys.argv else 20
path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'dataset.json')
stat = defaultdict(lambda: [0, 0])
for r in csv.DictReader(open(sys.argv[1])):
    stat[str(r['id'])][0] += int(r['correct']); stat[str(r['id'])][1] += 1
d = json.load(open(path)); n = 0
for im in d['images']:
    c, t = stat.get(str(im['id']), (0, 0))
    if t >= MIN:
        rate = c / t; im['difficulty'] = 1 if rate > 0.70 else 2 if rate >= 0.45 else 3; n += 1
json.dump(d, open(path, 'w'), indent=2)
print(f'tagged {n}/{len(d["images"])} images')
