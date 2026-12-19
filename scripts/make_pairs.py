#!/usr/bin/env python3
"""Build matched real/AI pairs -> public/pairs.json + public/pairs/ (512px JPEG, opaque names).

Modes (run from repo root):
  prompts   write data/manual/PROMPTS.md (AI prompt + Pexels search link per subject)
  fetch     download Pexels candidates for each subject into data/manual/ (needs PEXELS_API_KEY in env)
  build     read data/manual/<id>_real.* and <id>_ai.*, normalize, write pairs.json
  check     validate public/pairs.json
Real photos you supply must be licensed for reuse; fetch mode records photographer + URL for credit.
Never fabricate URLs: credits come only from the Pexels API response."""
import glob, hashlib, io, json, os, sys, urllib.parse, urllib.request
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
MAN = os.path.join(ROOT, 'data', 'manual')
OUT = os.path.join(ROOT, 'public', 'pairs')
SIZE, Q = 512, 85
subjects = json.load(open(os.path.join(os.path.dirname(__file__), 'subjects.json')))
credits_path = os.path.join(MAN, 'credits.json')
rejected_path = os.path.join(ROOT, 'data', 'rejected.json')

def find(sid, kind):
    f = [p for p in glob.glob(os.path.join(MAN, f'{sid}_{kind}.*')) if not p.endswith('.json')]
    return f[0] if f else None

def normalize(path):
    im = Image.open(path); im = im.convert('RGB')
    w, h = im.size; s = min(w, h)
    im = im.crop(((w - s) // 2, (h - s) // 2, (w - s) // 2 + s, (h - s) // 2 + s)).resize((SIZE, SIZE), Image.LANCZOS)
    buf = io.BytesIO(); im.save(buf, 'JPEG', quality=Q, optimize=True)  # fresh save: no EXIF
    return buf.getvalue()

def prompts():
    with open(os.path.join(MAN, 'PROMPTS.md'), 'w') as f:
        f.write('# AI prompts\nSave AI image as data/manual/<id>_ai.png and a real photo as <id>_real.jpg.\n'
                'Generate square-ish, no text/watermarks, avoid the glossy "AI look".\n\n')
        for s in subjects:
            f.write(f"## {s['id']}\n- AI prompt: {s['ai_prompt']}\n- Real: https://www.pexels.com/search/{urllib.parse.quote(s['real_query'])}/\n\n")
    print('wrote data/manual/PROMPTS.md')

def fetch():
    key = os.environ.get('PEXELS_API_KEY')
    if not key: sys.exit('set PEXELS_API_KEY')
    credits = json.load(open(credits_path)) if os.path.exists(credits_path) else {}
    for s in subjects:
        if find(s['id'], 'real'): continue
        url = 'https://api.pexels.com/v1/search?per_page=1&orientation=square&query=' + urllib.parse.quote(s['real_query'])
        r = json.load(urllib.request.urlopen(urllib.request.Request(url, headers={'Authorization': key})))
        if not r.get('photos'): print('no result', s['id']); continue
        p = r['photos'][0]
        data = urllib.request.urlopen(p['src']['large']).read()
        open(os.path.join(MAN, f"{s['id']}_real.jpg"), 'wb').write(data)
        credits[s['id']] = {'photographer': p['photographer'], 'url': p['url']}
        print('fetched', s['id'])
    json.dump(credits, open(credits_path, 'w'), indent=1)

def build():
    os.makedirs(OUT, exist_ok=True)
    credits = json.load(open(credits_path)) if os.path.exists(credits_path) else {}
    rejected = set(json.load(open(rejected_path))) if os.path.exists(rejected_path) else set()
    pairs = []
    for s in subjects:
        if s['id'] in rejected: continue
        r, a = find(s['id'], 'real'), find(s['id'], 'ai')
        if not (r and a): print('skip (need both):', s['id']); continue
        entry = {'pair_id': s['id'], 'scene': s.get('scene', '')}
        for kind, path in (('real', r), ('ai', a)):
            data = normalize(path)
            name = 'p_' + hashlib.sha1(data).hexdigest()[:10] + '.jpg'
            open(os.path.join(OUT, name), 'wb').write(data)
            entry[kind] = {'src': f'./pairs/{name}', 'is_ai': kind == 'ai'}
        if s['id'] in credits: entry['credit'] = credits[s['id']]
        pairs.append(entry)
    json.dump({'total_pairs': len(pairs), 'pairs': pairs}, open(os.path.join(ROOT, 'public', 'pairs.json'), 'w'), indent=1)
    print(f'built {len(pairs)} pairs')

def check():
    d = json.load(open(os.path.join(ROOT, 'public', 'pairs.json'))); bad = 0
    for p in d['pairs']:
        sizes = []
        for k in ('real', 'ai'):
            path = os.path.join(ROOT, 'public', p[k]['src'].lstrip('./'))
            if not os.path.isfile(path): print('missing', path); bad += 1; continue
            im = Image.open(path); sizes.append((im.size, im.format, os.path.getsize(path)))
            if im.getexif(): print('EXIF', path); bad += 1
        if len(sizes) == 2 and sizes[0][:2] != sizes[1][:2]: print('mismatch', p['pair_id']); bad += 1
    print('OK' if not bad else f'{bad} problem(s)', f"- {d['total_pairs']} pairs"); sys.exit(1 if bad else 0)

{'prompts': prompts, 'fetch': fetch, 'build': build, 'check': check}.get(sys.argv[1] if len(sys.argv) > 1 else '', lambda: sys.exit(__doc__))()
