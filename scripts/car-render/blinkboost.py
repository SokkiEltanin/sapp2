# Wyraźniejsze migacze (2026-12-13, user: „migaczy prawie nie widać”): na warstwę migacza (po lights.py) kładziemy
# pełny bursztyn w kształcie lampy i wąską otoczkę (bez szerokiej poświaty).
# `python3 blinkboost.py ../../assets/car/*-light-{left,right}.webp` — raz na świeżą warstwę.
import os
import sys
import numpy as np
from PIL import Image, ImageFilter

AMBER = np.array([255, 150, 22], np.float32)
for f in sys.argv[1:]:
    im = Image.open(f).convert('RGBA')
    hero = '-hero-' in f
    # arkusz 6×4 klatek (stary, 480×240) albo 4×6 (od 2026-12-21, 720×360 — szerokość ≤ 4096 px dla telefonu)
    cols, rows = (1, 1) if hero else ((6, 4) if im.width == 3 * im.height else (4, 6))
    fw = im.width // cols
    s = fw / 480
    a = im.getchannel('A')
    # bez świecenia na kołach (np. SUV: część materiału lamp leży przy feldze) — alfa koła wycina migacz
    wf = f.replace('-light-left.webp', '-wheel-graphite.webp').replace('-light-right.webp', '-wheel-graphite.webp')
    if os.path.exists(wf):
        wa = Image.open(wf).getchannel('A').filter(ImageFilter.MaxFilter(5))
        a = Image.fromarray((np.asarray(a, np.float32) * (1 - np.asarray(wa, np.float32) / 255)).astype(np.uint8))
    # 2026-12-14 (user: „przesadziłeś — ma wyglądać naturalnie, zbite paski LED”): sam kształt lampy w pełnym bursztynie
    # + wąska otoczka; bez szerokiej poświaty.
    near = np.asarray(a.filter(ImageFilter.GaussianBlur(1.6 * s)), np.float32) / 255
    core = np.clip(np.asarray(a, np.float32) / 255 * 1.6, 0, 1)
    al = np.clip(np.maximum(near * 0.55, core), 0, 1)
    hot = np.clip(core - 0.85, 0, 1)[..., None] * 3  # środek odrobinę jaśniejszy
    rgb = AMBER * (1 - hot * 0.35) + np.array([255, 214, 120], np.float32) * hot * 0.35
    rgb = np.broadcast_to(rgb, (*al.shape, 3)) if rgb.ndim == 1 else rgb
    out = np.dstack([rgb, al * 255]).astype(np.uint8)
    Image.fromarray(out).save(f, 'WEBP', quality=86, alpha_quality=88, method=6)
