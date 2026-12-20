#!/usr/bin/env python3
"""Validate public/dataset.json + public/images. Exit 1 on any failure. Run from repo root."""
import json, os, re, sys
from collections import Counter
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
PUB = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.join(ROOT, 'public')
errs, warns = [], []
d = json.load(open(os.path.join(PUB, 'dataset.json')))
imgs = d['images']
c = Counter(i['is_ai'] for i in imgs)
if len(imgs) != d.get('total'): errs.append(f"total {d.get('total')} != {len(imgs)}")
if c[True] != c[False]: errs.append(f"unbalanced: real={c[False]} ai={c[True]}")
ids = [i['id'] for i in imgs]
if len(set(ids)) != len(ids): errs.append('duplicate ids')
fmts, sizes, bytes_ = set(), set(), {True: [], False: []}
for i in imgs:
    for bad in ('generator', 'source_image_path'):
        if bad in i: errs.append(f"id {i['id']}: leaky field {bad}")
    if (i['label'] == 'ai_generated') != i['is_ai']: errs.append(f"id {i['id']}: label/is_ai mismatch")
    p = os.path.join(PUB, i['src'].lstrip('./'))
    if not os.path.isfile(p): errs.append(f"missing {i['src']}"); continue
    if not re.fullmatch(r'p_[0-9a-f]{10}\.(jpg|webp)', os.path.basename(p)): errs.append(f"non-opaque name {i['src']}")
    im = Image.open(p); fmts.add(im.format); sizes.add(im.size)
    if im.getexif(): errs.append(f"EXIF in {i['src']}")
    bytes_[i['is_ai']].append(os.path.getsize(p))
# real and AI image of the same scene must be identical in format and size (otherwise the file itself is a tell)
by = {}
for i in imgs:
    p = os.path.join(PUB, i['src'].lstrip('./'))
    if os.path.isfile(p): im = Image.open(p); by.setdefault(i['context_id'], set()).add((im.format, im.size))
for cid, v in by.items():
    if len(v) > 1: errs.append(f"pair {cid}: real/AI differ in format or size {v}")
if len(fmts) > 1 or len(sizes) > 1: warns.append(f"mixed pools (ok if pairs match): {sorted(fmts)} {sorted(sizes)}")
for k in sorted({i['is_ai'] for i in imgs}): pass
for k, v in bytes_.items():
    if v and sum(v) / len(v) > 60_000: warns.append(f"avg {'AI' if k else 'real'} size {sum(v)//len(v)} B > 60 KB budget")
if bytes_[True] and bytes_[False]:
    a, r = sum(bytes_[True]) / len(bytes_[True]), sum(bytes_[False]) / len(bytes_[False])
    if max(a, r) / min(a, r) > 1.5: errs.append(f"file-size tell: avg AI {a:.0f} B vs real {r:.0f} B")
used = {os.path.basename(i['src']) for i in imgs}
legacy = [f for f in os.listdir(os.path.join(PUB, 'images')) if f not in used]
over = [f for f in os.listdir(os.path.join(PUB, 'images')) if os.path.getsize(os.path.join(PUB, 'images', f)) > 150_000]
if over: warns.append(f'{len(over)} files in public/images over 150 KB')
if legacy: warns.append(f"{len(legacy)} unused files in public/images (shipped to CDN if deployed)")
for w in warns: print('WARN', w)
for e in errs: print('FAIL', e)
print('OK' if not errs else f'{len(errs)} failure(s)', f'- {len(imgs)} images, {sorted(fmts)}, {sorted(sizes)}')
sys.exit(1 if errs else 0)
