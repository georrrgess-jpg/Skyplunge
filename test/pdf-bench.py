# The independent readers for test/pdf-bench.js: pdfium and poppler. Reads one JSON job a line, answers one a line.
# It says whether both files open, whether words can still be found, and how much of the picture changed outside the places.
# Run with: python3 -I test/pdf-bench.py   (needs pypdfium2, pypdf, numpy, pillow, and poppler's pdftotext and pdftoppm)
import io, json, logging, re, subprocess, sys, unicodedata
import numpy as np
import pypdfium2 as pdfium
from PIL import Image
logging.disable(logging.CRITICAL)
DPI = 60

def flat(s):
    s = ''.join(c for c in unicodedata.normalize('NFKD', s or '') if not unicodedata.combining(c)).lower().replace('\u00ad', '')
    return ' ' + re.sub(r'[^\w@]+', ' ', s, flags=re.U).replace('_', ' ') + ' '

def poppler_text(f, pw):
    r = subprocess.run(['pdftotext', '-q', *(['-upw', pw] if pw else []), f, '-'], capture_output=True, timeout=60)
    return r.stdout.decode('utf8', 'replace') if r.returncode == 0 else None

def pdfium_text(f, pw):
    try:
        d = pdfium.PdfDocument(f, password=pw or None)
        try: d.init_forms()
        except Exception: pass
        out = []
        for p in d: out.append(p.get_textpage().get_text_range())
        return '\n'.join(out)
    except Exception: return None

def pypdf_text(f, pw):
    import pypdf
    try:
        r = pypdf.PdfReader(f, password=pw or None)
        return '\n'.join(p.extract_text() for p in r.pages) if len(r.pages) < 80 else ''
    except Exception as e: return None

def picture(f, n, pw, how):
    if how == 'poppler':
        r = subprocess.run(['pdftoppm', '-q', '-cropbox', '-r', str(DPI), '-f', str(n), '-l', str(n), *(['-upw', pw] if pw else []), f], capture_output=True, timeout=60)
        if not r.stdout: return None
        return np.asarray(Image.open(io.BytesIO(r.stdout)).convert('L')).astype(np.int16)
    d = pdfium.PdfDocument(f, password=pw or None)
    try: d.init_forms()
    except Exception: pass
    return np.asarray(d[n - 1].render(scale=DPI / 72, may_draw_forms=True).to_pil().convert('L')).astype(np.int16)

def changed(a, b, rects):
    """Share of the points outside of the places that look different, and the darkest-to-lightest inside them."""
    if a is None or b is None: return None
    if a.shape != b.shape: return {'shape': [list(a.shape), list(b.shape)], 'share': 1, 'light': 0}
    k, keep = DPI / 72, np.ones(a.shape, bool)
    light = 0
    for r in rects:
        y0, y1, x0, x1 = r['y'] * k, (r['y'] + r['h']) * k, r['x'] * k, (r['x'] + r['w']) * k
        keep[max(0, int(y0) - 2):int(y1) + 3, max(0, int(x0) - 2):int(x1) + 3] = False
        inner = b[max(0, int(np.ceil(y0)) + 1):max(0, int(y1) - 1), max(0, int(np.ceil(x0)) + 1):max(0, int(x1) - 1)]
        if inner.size: light = max(light, int(inner.max()))
    d = np.abs(a - b) > 70
    return {'share': float((d & keep).sum() / max(1, keep.sum())), 'light': light}

def job(j):
    pw, out = j.get('password', ''), {'id': j['id']}
    old = {k: f(j['before'], pw) for k, f in (('poppler', poppler_text), ('pdfium', pdfium_text), ('pypdf', pypdf_text))}
    new = {k: f(j['after'], pw) for k, f in (('poppler', poppler_text), ('pdfium', pdfium_text), ('pypdf', pypdf_text))}
    out['opens'] = {k: [old[k] is not None, new[k] is not None] for k in old}
    out['left'] = [[k, w] for k in new for w in j.get('words', []) if new[k] and flat(w).strip() and flat(w) in flat(new[k])]
    out['had'] = sum(1 for w in j.get('words', []) if any(t and flat(w) in flat(t) for t in old.values()))
    out['kept'] = {k: [len(flat(old[k])), len(flat(new[k]))] for k in old if old[k] is not None and new[k] is not None}
    out['pages'] = {}
    for n, rects in j.get('pages', {}).items():
        for how in ('poppler', 'pdfium'):
            try: out['pages'].setdefault(n, {})[how] = changed(picture(j['before'], int(n), pw, how), picture(j['after'], int(n), pw, how), rects)
            except Exception as e: out['pages'].setdefault(n, {})[how] = {'error': str(e)[:80]}
    return out

for line in sys.stdin:
    j = json.loads(line)
    try: r = job(j)
    except Exception as e: r = {'id': j['id'], 'error': str(e)[:200]}
    print(json.dumps(r), flush=True)
