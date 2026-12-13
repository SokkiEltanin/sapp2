# Warianty kolorów felg (2026-12-12): z jednego renderu <typ>-wheel.webp robi <typ>-wheel-{silver,graphite,black}.webp
# (jasność znormalizowana do 95. percentyla, alfa bez zmian), surowy plik usuwa. `python3 wheels.py assets/car/*-wheel.webp`.
import sys, os
import numpy as np
from PIL import Image
V = {'silver': (0.22, 0.50), 'graphite': (0.11, 0.27), 'black': (0.035, 0.11)}  # 2026-12-13: przyciemnione (user: „białe felgi brzydkie”)
for f in sys.argv[1:]:
    a = np.asarray(Image.open(f).convert('RGBA')).astype(np.float32) / 255
    L = a[..., :3] @ np.array([0.299, 0.587, 0.114], np.float32)
    m = a[..., 3] > 0.05
    p = np.percentile(L[m], 95) if m.any() else 1
    L = np.clip(L / max(p, 1e-3), 0, 1)
    for n, (b, k) in V.items():
        v = b + k * L
        rgb = np.stack([v * 0.98, v, v * 1.02], -1) if n == 'silver' else np.stack([v, v, v * 1.03], -1)
        out = np.dstack([np.clip(rgb, 0, 1), a[..., 3]])
        Image.fromarray((out * 255).astype(np.uint8)).save(f.replace('-wheel.webp', f'-wheel-{n}.webp'), 'WEBP', quality=82, alpha_quality=80, method=6)
    os.remove(f)
