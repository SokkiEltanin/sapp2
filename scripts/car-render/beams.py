# Snop świateł mijania / drogowych (2026-12-13, user: „mijania i drogowe fatalnie — jakby prawdziwe światła, smugi”).
# body.html tryb 7 daje jasność (snop w powietrzu + plama na ziemi, auto zasłania); tu z każdej klatki: rozmycie, ciepły
# kolor, alfa = jasność. Drogowe dodatkowo: poziome smugi (jak z obiektywu) i szeroka poświata z rdzeni przednich lamp
# (<typ>-light-front.webp po lights.py — uruchamiać PO lights.py).
# `python3 beams.py ../../assets/car/*-beam-*.webp` (arkusz 6×4 albo klatka HERO 960×480).
import os
import numpy as np
import sys
from PIL import Image, ImageFilter, ImageChops

WARM = (255, 243, 224)


def streak(core, s):
    """Cienka pozioma smuga (jak z obiektywu) + mała poświata z gorącego środka każdej lampy."""
    a = core.getchannel('A').point(lambda v: 255 if v > 200 else 0).filter(ImageFilter.MinFilter(max(3, int(5 * s) | 1)))
    m = np.array(a) > 0
    w, h = a.size
    out = np.zeros((h, w), np.float32)
    ys, xs = np.nonzero(m)
    if len(xs) == 0:
        return Image.fromarray(out.astype(np.uint8))
    # skupiska (lewa / prawa lampa): podział w największej przerwie po x
    order = np.argsort(xs); xs_s, ys_s = xs[order], ys[order]
    gaps = np.diff(xs_s)
    groups = [(xs_s, ys_s)]
    if len(gaps) and gaps.max() > 12 * s:
        k = int(gaps.argmax()) + 1
        groups = [(xs_s[:k], ys_s[:k]), (xs_s[k:], ys_s[k:])]
    X = np.arange(w)[None, :]; Y = np.arange(h)[:, None]
    for gx, gy in groups:
        if len(gx) < 3:
            continue
        cx, cy = gx.mean(), gy.mean()
        line = np.exp(-np.abs(X - cx) / (w * 0.045)) * np.exp(-((Y - cy) ** 2) / (2 * (1.1 * s) ** 2))
        glow = np.exp(-((X - cx) ** 2 + (Y - cy) ** 2) / (2 * (9 * s) ** 2))
        out += line * 200 + glow * 120
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))


WIDE = 2  # kadr snopa 2× szerszy niż auto (body-sheet.js `wide`, CarSpin BEAM_WIDE)


def beamfx(lum, s, front=None):
    L = lum.convert('L').filter(ImageFilter.GaussianBlur(5 * s / WIDE))
    if front is not None:
        # rdzenie lamp z klatki auta → pomniejszone do skali szerokiego kadru, na środek
        w, h = front.size
        small = front.resize((w // WIDE, h // WIDE), Image.LANCZOS)
        fr = Image.new('RGBA', (w, h), (0, 0, 0, 0)); fr.paste(small, ((w - w // WIDE) // 2, (h - h // WIDE) // 2))
        L = ImageChops.add(L, streak(fr, s / WIDE))
    # brzegi kadru wygaszone — bez prostej krawędzi, gdy kafel jest większy
    w, h = L.size
    X = np.minimum(np.arange(w), np.arange(w)[::-1]) / (w * 0.12); Y = np.minimum(np.arange(h), np.arange(h)[::-1]) / (h * 0.12)
    v = np.clip(np.minimum(X[None, :], Y[:, None]), 0, 1)
    L = Image.fromarray((np.asarray(L, np.float32) * (v * v * (3 - 2 * v))).astype(np.uint8))
    out = Image.new('RGBA', L.size, WARM + (0,))
    out.putalpha(L.point(lambda v: min(255, int(v * 1.1))))
    return out


for f in sys.argv[1:]:
    im = Image.open(f).convert('RGBA')
    hero = '-hero-' in f
    # arkusz 6×4 klatek (stary, 480×240) albo 4×6 (od 2026-12-21, 720×360 — szerokość ≤ 4096 px dla telefonu)
    cols, rows = (1, 1) if hero else ((6, 4) if im.width == 3 * im.height else (4, 6))
    fw, fh = im.width // cols, im.height // rows
    s = fw / 480
    high = f.endswith('-beam-high.webp')
    lf = f.replace('-beam-high.webp', '-light-front.webp')
    front = Image.open(lf).convert('RGBA') if high and os.path.exists(lf) else None
    out = Image.new('RGBA', im.size, (0, 0, 0, 0))
    for r in range(rows):
        for c in range(cols):
            box = (c * fw, r * fh, (c + 1) * fw, (r + 1) * fh)
            out.paste(beamfx(im.crop(box), s, front.crop(box) if front else None), box[:2])
    out.save(f, 'WEBP', quality=80, alpha_quality=92, method=6)
