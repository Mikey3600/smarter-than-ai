#!/usr/bin/env python3
"""Resumable batch pipeline: matched real/AI pairs -> public/images (WebP 800x600) + dataset.json.

  python3 scripts/auto_pipeline.py --pairs 25                      # one batch (needs .env keys, see below)
  python3 scripts/auto_pipeline.py --pairs 3 --mock --public /tmp/x  # offline self-test, synthetic images, NEVER for the real dataset
  python3 scripts/auto_pipeline.py --apply-rejected                # mark pairs listed in data/rejected.json as rejected
  python3 scripts/auto_pipeline.py --report                        # counts + verification only

.env (names only): REAL_SOURCE=wikimedia|pexels  PEXELS_API_KEY  AI_PROVIDER=pollinations|gemini|fal|hf
  POLLINATIONS_API_KEY | GEMINI_API_KEY (image models have no free tier) | FAL_KEY | HF_TOKEN
Real photos: Wikimedia Commons (CC0/PD/CC-BY only, uploaded before 2022) or Pexels. Credits are stored per image.
AI prompts are heuristic (subject text + measured light/colour of the real photo); no vision model is used.
Adapters other than --mock are UNTESTED here (network blocked in the build sandbox). State: data/pipeline_state.json."""
import argparse, base64, datetime, hashlib, io, json, os, re, sys, time, urllib.parse, urllib.request
from PIL import Image, ImageFilter, ImageStat, ImageChops

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
UA = 'RealOrAIGameBot/1.0 (https://github.com/Mikey3600/smarter-than-ai)'
W, H, MAX_BYTES = 800, 600, 120_000

class RateLimited(Exception): pass

def load_env():
    p = os.path.join(ROOT, '.env')
    if os.path.exists(p):
        for line in open(p, encoding='utf-8'):
            if '=' in line and not line.lstrip().startswith('#'):
                k, v = line.strip().split('=', 1); os.environ.setdefault(k, v.strip().strip('"\''))

def http(url, data=None, headers=None, timeout=60):
    h = {'User-Agent': UA, **(headers or {})}
    for attempt in range(3):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, data=data, headers=h), timeout=timeout).read()
        except urllib.error.HTTPError as e:
            if e.code == 429: raise RateLimited(url)
            if e.code >= 500 and attempt < 2: time.sleep(2 ** (attempt + 1)); continue
            raise
        except (urllib.error.URLError, TimeoutError):
            if attempt < 2: time.sleep(2 ** (attempt + 1)); continue
            raise

# ---------- real photo sources ----------
OK_LIC = re.compile(r'^(cc0|public domain|pd|cc[- ]by( \d\.\d)?)$', re.I)
def real_wikimedia(q, used):
    u = ('https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=25'
         '&gsrsearch=' + urllib.parse.quote(q + ' filetype:bitmap') + '&prop=imageinfo&iiprop=url|size|mime|timestamp|extmetadata&iiurlwidth=1280')
    pages = (json.loads(http(u)).get('query') or {}).get('pages', {})
    for pg in pages.values():
        ii = pg['imageinfo'][0]; m = ii.get('extmetadata', {})
        lic = m.get('LicenseShortName', {}).get('value', '').replace('-', ' ').strip()
        if ii['mime'] != 'image/jpeg' or ii['width'] < 1024 or ii['width'] / ii['height'] < 1.2: continue
        if not OK_LIC.match(lic) or ii['timestamp'][:4] >= '2022' or ii['descriptionurl'] in used: continue
        if re.search(r'watermark|logo|studio', json.dumps(m).lower()): continue
        author = re.sub('<[^>]+>', '', m.get('Artist', {}).get('value', 'unknown'))
        desc = re.sub('<[^>]+>', '', m.get('ImageDescription', {}).get('value', q))[:140]
        return dict(bytes=http(ii.get('thumburl') or ii['url']), author=author, source_url=ii['descriptionurl'], license=lic, desc=desc)
    return None

def real_pexels(q, used):
    key = os.environ.get('PEXELS_API_KEY') or sys.exit('PEXELS_API_KEY missing')
    r = json.loads(http('https://api.pexels.com/v1/search?per_page=15&orientation=landscape&query=' + urllib.parse.quote(q), headers={'Authorization': key}))
    for p in r.get('photos', []):
        if p['width'] < 1024 or p['url'] in used: continue
        return dict(bytes=http(p['src']['large2x']), author=p['photographer'], source_url=p['url'], license='Pexels License', desc=p.get('alt') or q)
    return None

# ---------- AI providers (each returns image bytes) ----------
def ai_pollinations(prompt, seed):
    key = os.environ.get('POLLINATIONS_API_KEY')
    q = f'width=1024&height=768&model=flux&seed={seed}'
    if key: return http(f'https://gen.pollinations.ai/image/{urllib.parse.quote(prompt)}?{q}', headers={'Authorization': f'Bearer {key}'}, timeout=120)
    return http(f'https://image.pollinations.ai/prompt/{urllib.parse.quote(prompt)}?{q}&nologo=true', timeout=120)  # legacy, may be refused

def ai_gemini(prompt, seed):
    key = os.environ.get('GEMINI_API_KEY') or sys.exit('GEMINI_API_KEY missing')
    body = json.dumps({'contents': [{'parts': [{'text': prompt}]}]}).encode()
    r = json.loads(http('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent', body, {'x-goog-api-key': key, 'Content-Type': 'application/json'}, 120))
    for part in r['candidates'][0]['content']['parts']:
        if 'inlineData' in part: return base64.b64decode(part['inlineData']['data'])
    raise RuntimeError('no image in Gemini response')

def ai_fal(prompt, seed):
    key = os.environ.get('FAL_KEY') or sys.exit('FAL_KEY missing')
    body = json.dumps({'prompt': prompt, 'seed': seed, 'image_size': 'landscape_4_3'}).encode()
    r = json.loads(http('https://fal.run/fal-ai/flux/schnell', body, {'Authorization': f'Key {key}', 'Content-Type': 'application/json'}, 120))
    return http(r['images'][0]['url'])

def ai_hf(prompt, seed):
    key = os.environ.get('HF_TOKEN') or sys.exit('HF_TOKEN missing')
    body = json.dumps({'inputs': prompt, 'parameters': {'seed': seed}}).encode()
    return http('https://router.huggingface.co/hf-inference/models/black-forest-labs/FLUX.1-schnell', body, {'Authorization': f'Bearer {key}', 'Content-Type': 'application/json'}, 180)

PROVIDERS = {'pollinations': (ai_pollinations, 16), 'gemini': (ai_gemini, 8), 'fal': (ai_fal, 2), 'hf': (ai_hf, 4)}  # (fn, polite delay seconds)

# ---------- mock (offline self-test only) ----------
def _scene(w, h, seed):
    import random; r = random.Random(seed); from PIL import ImageDraw
    im = Image.new('RGB', (w, h), (r.randint(60, 200),) * 3); g = ImageDraw.Draw(im)
    for _ in range(25):
        x, y = r.randint(0, w), r.randint(0, h); g.ellipse((x, y, x + r.randint(30, 300), y + r.randint(30, 300)), fill=tuple(r.randint(0, 255) for _ in range(3)))
    return Image.blend(im, Image.effect_noise((w, h), 30).convert('RGB'), 0.2)
def mock_real(q, used):
    b = io.BytesIO(); _scene(1280, 960, hash(q) % 9999).save(b, 'JPEG'); return dict(bytes=b.getvalue(), author='mock', source_url=f'mock://{q}', license='CC0', desc=q)
def mock_ai(prompt, seed):
    b = io.BytesIO(); _scene(1024, 768, hash(prompt) % 9999 + seed).save(b, 'PNG'); return b.getvalue()

# ---------- image analysis ----------
def sharp(im): return ImageStat.Stat(im.convert('L').filter(ImageFilter.FIND_EDGES)).var[0]
def symmetry(im):
    g = im.convert('L').resize((128, 96)); return ImageStat.Stat(ImageChops.difference(g, g.transpose(Image.FLIP_LEFT_RIGHT))).mean[0]
def dhash(im):
    g = im.convert('L').resize((9, 8), Image.LANCZOS); px = list(g.getdata())
    return sum(1 << i for i, (a, b) in enumerate(zip([px[r * 9 + c] for r in range(8) for c in range(8)], [px[r * 9 + c + 1] for r in range(8) for c in range(8)])) if a > b)
def ham(a, b): return bin(a ^ b).count('1')
def light_words(im):
    s = ImageStat.Stat(im.resize((64, 48))); r, g, b = s.mean[:3]; lum = (r + g + b) / 3
    tone = 'dim indoor or night lighting' if lum < 70 else 'soft overcast daylight' if lum < 130 else 'bright daylight'
    warm = 'warm tones' if r > b + 12 else 'cool tones' if b > r + 12 else 'neutral colours'
    return f'{tone}, {warm}'
def crop_resize(im):
    im = im.convert('RGB'); w, h = im.size; tw = min(w, int(h * W / H)); th = int(tw * H / W)
    l, t = (w - tw) // 2, (h - th) // 2
    return im.crop((l, t, l + tw, t + th)).resize((W, H), Image.LANCZOS)
def encode(im):
    for q in range(84, 34, -6):
        b = io.BytesIO(); im.save(b, 'WEBP', quality=q, method=6)  # fresh save: no EXIF/ICC
        if b.tell() <= MAX_BYTES: return b.getvalue()
    return b.getvalue()

def verify(public):
    d = json.load(open(os.path.join(public, 'dataset.json'), encoding='utf-8')); im = d['images']; bad = []
    ai = sum(1 for i in im if i['is_ai'])
    if ai != len(im) - ai: bad.append(f'unbalanced real={len(im) - ai} ai={ai}')
    bad += [f"missing {i['src']}" for i in im if not os.path.isfile(os.path.join(public, i['src'].lstrip('./')))]
    print(f"verify: {len(im)} images, real={len(im) - ai} ai={ai}, version={d.get('version')}", 'OK' if not bad else bad); return not bad

def apply_rejected(public):
    rej = set(json.load(open(os.path.join(ROOT, 'data', 'rejected.json'), encoding='utf-8')))
    p = os.path.join(public, 'dataset.json'); d = json.load(open(p, encoding='utf-8')); n = 0
    for i in d['images']:
        if i.get('context_id') in rej and not i.get('rejected'): i['rejected'] = True; n += 1
    d['version'] = d.get('version', 1) + (1 if n else 0); json.dump(d, open(p, 'w', encoding='utf-8'), indent=2); print('marked rejected:', n)

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--pairs', type=int, default=0); ap.add_argument('--mock', action='store_true')
    ap.add_argument('--public', default=os.path.join(ROOT, 'public')); ap.add_argument('--apply-rejected', action='store_true'); ap.add_argument('--report', action='store_true')
    a = ap.parse_args(); load_env(); pub = a.public
    if a.apply_rejected: return apply_rejected(pub)
    if a.report or not a.pairs: return sys.exit(0 if verify(pub) else 1)
    os.makedirs(os.path.join(pub, 'images'), exist_ok=True)
    dpath = os.path.join(pub, 'dataset.json'); d = json.load(open(dpath, encoding='utf-8')) if os.path.exists(dpath) else {'total': 0, 'real_count': 0, 'ai_count': 0, 'version': 0, 'images': []}
    spath = os.path.join(ROOT, 'data', 'pipeline_state.json' if not a.mock else 'pipeline_state.mock.json')
    st = json.load(open(spath, encoding='utf-8')) if os.path.exists(spath) else {'done': [], 'fail': {}}
    subjects = json.load(open(os.path.join(ROOT, 'scripts', 'subjects.json'), encoding='utf-8'))
    src_fn = mock_real if a.mock else {'wikimedia': real_wikimedia, 'pexels': real_pexels}[os.environ.get('REAL_SOURCE', 'wikimedia')]
    prov = os.environ.get('AI_PROVIDER', 'pollinations'); ai_fn, delay = (mock_ai, 0) if a.mock else PROVIDERS[prov]
    used = {i.get('source_url') for i in d['images'] if i.get('source_url')}
    hashes = []
    for i in d['images']:
        p = os.path.join(pub, i['src'].lstrip('./'))
        if os.path.isfile(p): hashes.append(dhash(Image.open(p)))
    today = datetime.date.today().isoformat(); made = 0; nid = max([i['id'] for i in d['images']] + [0]) + 1
    for s in subjects:
        if made >= a.pairs: break
        if s['id'] in st['done'] or st['fail'].get(s['id'], 0) >= 3: continue
        try:
            real = src_fn(s['real_query'], used)
            if not real: raise RuntimeError('no suitable real photo (licence/size/date filters)')
            rim = Image.open(io.BytesIO(real['bytes'])); rim.load()
            if min(rim.size) < 512: raise RuntimeError('real photo under 512px')
            prompt = f"{real['desc']}. {s['ai_prompt']}, {light_words(rim)}, photographed from a similar angle"
            cands = []
            for seed in (11, 22):
                im = Image.open(io.BytesIO(ai_fn(prompt, seed))); im.load(); time.sleep(delay)
                if min(im.size) >= 512 and symmetry(im) > 6: cands.append(im)  # reject near-perfectly mirrored images
            if not cands: raise RuntimeError('no AI variant passed checks')
            rc = crop_resize(rim); rs = sharp(rc)
            best = min(cands, key=lambda x: abs(sharp(crop_resize(x)) - rs)); ac = crop_resize(best)
            hs = [dhash(rc), dhash(ac)]
            if any(ham(h, o) <= 5 for h in hs for o in hashes): raise RuntimeError('near-duplicate of an existing image')
            gap = abs(sharp(ac) - rs) / max(rs, 1)  # heuristic difficulty: closer sharpness profile = harder to tell
            diff = 3 if gap < 0.15 else 2 if gap < 0.4 else 1
            for kind, img, h in (('real', rc, hs[0]), ('ai_generated', ac, hs[1])):
                data = encode(img); name = f"p_{hashlib.sha1(data).hexdigest()[:10]}.webp"
                open(os.path.join(pub, 'images', name), 'wb').write(data); hashes.append(h)
                e = {'id': nid, 'game_index': nid, 'src': f'./images/{name}', 'label': kind, 'is_ai': kind != 'real', 'context_id': s['id'], 'context': s['real_query'],
                     'difficulty': diff, 'added_on': today}
                if kind == 'real': e.update(author=real['author'], source_url=real['source_url'], license=real['license'])
                else: e.update(license='AI-generated (' + ('mock' if a.mock else prov) + ')')
                d['images'].append(e); nid += 1
            used.add(real['source_url']); st['done'].append(s['id']); made += 1
            print(f"[{made}/{a.pairs}] {s['id']} difficulty={diff}")
        except RateLimited as e:
            print('RATE LIMITED, stopping cleanly:', e); break
        except Exception as e:  # keep going, retry in a later run
            st['fail'][s['id']] = st['fail'].get(s['id'], 0) + 1; print('fail', s['id'], '-', e)
    d['total'] = len(d['images']); d['ai_count'] = sum(1 for i in d['images'] if i['is_ai']); d['real_count'] = d['total'] - d['ai_count']
    if made: d['version'] = d.get('version', 0) + 1
    json.dump(d, open(dpath, 'w', encoding='utf-8'), indent=2); json.dump(st, open(spath, 'w', encoding='utf-8'), indent=1)
    with open(os.path.join(pub, 'credits.txt'), 'w', encoding='utf-8') as f:
        f.write(f"Base set: {d.get('source', 'n/a')} ({d.get('source_license', '')}) {d.get('source_url', '')}\n\nAdded real photos\n\n")
        for i in d['images']:
            if i.get('author'): f.write(f"{i['context']}: {i['author']} - {i['license']} - {i['source_url']}\n")
    print(f'made {made} pairs'); sys.exit(0 if verify(pub) else 1)

if __name__ == '__main__': main()
