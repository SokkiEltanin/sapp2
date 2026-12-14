# Wyraźniejsze migacze (2026-12-13, user: „migaczy prawie nie widać”): na warstwę migacza (po lights.py) kładziemy
# mocną bursztynową poświatę i jaśniejszy środek — widać je nawet, gdy klosz migacza w modelu jest mały.
# `python3 blinkboost.py ../../assets/car/*-light-{left,right}.webp` — raz na świeżą warstwę.
import os
import sys
import numpy as np
from PIL import Image, ImageFilter

AMBER = np.array([255, 150, 22], np.float32)
for f in sys.argv[1:]:
    im = Image.open(f).convert('RGBA')
    hero = '-hero-' in f
    cols, rows = (1, 1) if hero else (6, 4)
    fw = im.width // cols
    s = fw / 480
    a = im.getchannel('A')
    # bez świecenia na kołach (np. SUV: część materiału lamp leży przy feldze) — alfa koła wycina migacz
    wf = f.replace('-light-left.webp', '-wheel-graphite.webp').replace('-light-right.webp', '-wheel-graphite.webp')
    if os.path.exists(wf):
        wa = Image.open(wf).getchannel('A').filter(ImageFilter.MaxFilter(5))
        a = Image.fromarray((np.asarray(a, np.float32) * (1 - np.asarray(wa, np.float32) / 255)).astype(np.uint8))
    wide = np.asarray(a.filter(ImageFilter.GaussianBlur(9 * s)), np.float32) / 255
    near = np.asarray(a.filter(ImageFilter.GaussianBlur(2.5 * s)), np.float32) / 255
    core = np.asarray(a, np.float32) / 255
    glow = np.clip(wide * 3.2 + near * 1.6, 0, 1)
    al = np.clip(np.maximum(glow * 0.85, core), 0, 1)
    hot = np.clip(near * 1.8 - 0.4, 0, 1)[..., None]  # środek jaśniejszy (prawie biało-żółty)
    rgb = AMBER * (1 - hot * 0.6) + np.array([255, 236, 190], np.float32) * hot * 0.6
    rgb = np.broadcast_to(rgb, (*al.shape, 3)) if rgb.ndim == 1 else rgb
    out = np.dstack([rgb, al * 255]).astype(np.uint8)
    Image.fromarray(out).save(f, 'WEBP', quality=86, alpha_quality=88, method=6)
