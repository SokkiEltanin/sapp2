# Warianty kolorów felg (2026-12-12): z jednego renderu <typ>-wheel.webp robi <typ>-wheel-{silver,graphite,black}.webp
# (jasność znormalizowana do 95. percentyla, alfa bez zmian), surowy plik usuwa. `python3 wheels.py assets/car/*-wheel.webp`.
import sys, os
import numpy as np
from PIL import Image, ImageFilter
def tone(L, b, k):
    # 2026-12-13 (user: „opony białe — zrób realistycznie”): ciemne części koła (opona) zostają prawie czarne,
    # kolor felgi tylko na jaśniejszych (metal); wcześniej podstawa `b` rozjaśniała też oponę.
    t = np.clip((L - 0.12) / 0.2, 0, 1); t = t * t * (3 - 2 * t)
    return (b + k * L) * t + (0.03 + 0.08 * L) * (1 - t)


V = {'silver': (0.22, 0.50), 'graphite': (0.11, 0.27), 'black': (0.035, 0.11)}  # 2026-12-13: przyciemnione (user: „białe felgi brzydkie”)
REDO = '--redo' in sys.argv
for f in [x for x in sys.argv[1:] if x != '--redo']:
    a = np.asarray(Image.open(f).convert('RGBA')).astype(np.float32) / 255
    if REDO:
        L = np.clip((a[..., 1] - V['silver'][0]) / V['silver'][1], 0, 1)
        f = f.replace('-wheel-silver.webp', '-wheel.webp')
    else:
        L = a[..., :3] @ np.array([0.299, 0.587, 0.114], np.float32)
        m = a[..., 3] > 0.05
        p = np.percentile(L[m], 95) if m.any() else 1
        L = np.clip(L / max(p, 1e-3), 0, 1)
    fw = a.shape[1] // (1 if '-hero-' in f else 6 if a.shape[1] == 3 * a.shape[0] else 4)
    e = max(2, round(4.5 * fw / 480))
    al = Image.fromarray((a[..., 3] * 255).astype(np.uint8))
    inner = al.point(lambda v: 255 if v > 128 else 0).filter(ImageFilter.MinFilter(2 * e + 1)).filter(ImageFilter.GaussianBlur(e * 0.35))
    ring = np.clip(1 - np.asarray(inner, np.float32) / 255, 0, 1)
    for n, (b, k) in V.items():
        v = tone(L, b, k)
        rgb = np.stack([v * 0.98, v, v * 1.02], -1) if n == 'silver' else np.stack([v, v, v * 1.03], -1)
        # opona = zewnętrzny pierścień koła (2026-12-13): w części modeli opona i felga to jeden materiał, a po
        # normalizacji jasności opona wychodziła biała — tu z kształtu: alfa koła minus alfa zwężona o ~boczną ściankę.
        tire = ring[..., None]
        rub = (0.045 + 0.06 * L)[..., None] * np.array([1, 1, 1.04], np.float32)
        rgb = rgb * (1 - tire) + rub * tire
        out = np.dstack([np.clip(rgb, 0, 1), a[..., 3]])
        Image.fromarray((out * 255).astype(np.uint8)).save(f.replace('-wheel.webp', f'-wheel-{n}.webp'), 'WEBP', quality=82, alpha_quality=80, method=6)
    if not REDO:
        os.remove(f)


# Ponowne przeliczenie z gotowych wariantów (surowy plik usunięty): `python3 wheels.py --redo assets/car/*-wheel-silver.webp`
# — jasność L odtwarzana z wariantu srebrnego (v = b + k·L).
