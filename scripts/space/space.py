#!/usr/bin/env python3
"""Tło motywu „Galaktyka” (src/theme/skins.ts): droga mleczna liczona od zera, bez cudzych zdjęć.
Użycie: python3 scripts/space/space.py assets/space/milky-way.webp"""
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, zoom

W, H = 1080, 2400
rng = np.random.default_rng(20270102)


def fbm(base, octaves, gain=0.55):
    out, amp, tot = np.zeros((H, W)), 1.0, 0.0
    for o in range(octaves):
        n = base * 2 ** o
        g = rng.random((int(n * H / W) + 4, n + 4))
        z = zoom(g, (H / (g.shape[0] - 3), W / (g.shape[1] - 3)), order=3)[:H, :W]
        out += amp * z
        tot += amp
        amp *= gain
    out /= tot
    return (out - out.min()) / (out.max() - out.min())


yy, xx = np.mgrid[0:H, 0:W].astype(float)
# Pas drogi mlecznej: z lewego dołu do prawej góry, lekko falujący.
ang = np.deg2rad(64)
cx, cy = W * 0.5, H * 0.52
along = (xx - cx) * np.cos(ang) - (yy - cy) * np.sin(ang)
across = (xx - cx) * np.sin(ang) + (yy - cy) * np.cos(ang) + (fbm(2, 3) - 0.5) * 210
core = np.exp(-(((along + 620) / 620) ** 2))            # zgrubienie w stronę środka galaktyki
width = 190 + 150 * core
band = np.exp(-np.abs(across / width) ** 1.7)
glow = band * (0.42 + 0.58 * core) * (0.35 + 0.9 * fbm(4, 6))

# Pył: postrzępione pasma wzdłuż osi, wycinają światło i je ocieplają.
ridge = 1 - np.abs(2 * fbm(5, 6, 0.6) - 1)
fila = 1 - np.abs(2 * fbm(11, 5, 0.6) - 1)
dust = np.clip(ridge * 0.75 + fila * 0.4 - 0.6, 0, None) * np.exp(-((across - 18) / (width * 0.6)) ** 2) * 5.2
r, g, b = np.exp(-dust * 0.75), np.exp(-dust * 1.0), np.exp(-dust * 1.28)

warm, cool = np.array([1.0, 0.83, 0.66]), np.array([0.72, 0.82, 1.0])
mix = np.clip(core * 1.1 * band, 0, 1)[..., None]
img = glow[..., None] * (warm * mix + cool * (1 - mix)) * np.stack([r, g, b], -1) * 92

# Najjaśniejsze miejsca łagodnie ścięte: leżą pod szarymi podpisami i muszą zostawić im kontrast.
CAP = 40
img = CAP * np.tanh(img / CAP)

# Kilka małych obłoków wodoru przy pasie.
for _ in range(9):
    t = rng.uniform(-1000, 1000)
    px, py = cx + t * np.cos(ang) + rng.normal(0, 70), cy - t * np.sin(ang) + rng.normal(0, 70)
    s = rng.uniform(9, 26)
    img += (np.exp(-((xx - px) ** 2 + (yy - py) ** 2) / (2 * s * s)) * rng.uniform(10, 24))[..., None] * np.array([1.0, 0.36, 0.5])

# Gwiazdy: jasność wg rozkładu potęgowego (dużo słabych, mało jasnych), barwa od temperatury.
TEMPS = np.array([[0.66, 0.77, 1.0], [0.82, 0.89, 1.0], [1.0, 0.98, 0.95], [1.0, 0.88, 0.7], [1.0, 0.74, 0.5]])
light = np.zeros((H, W, 3))


def stars(n, lo, hi, power, where=None, sigma=0.0):
    global light
    if where is None:
        ys, xs = rng.integers(0, H, n), rng.integers(0, W, n)
    else:
        p = where.ravel() / where.sum()
        i = rng.choice(H * W, n, p=p)
        ys, xs = np.divmod(i, W)
    f = lo + (hi - lo) * rng.random(n) ** power
    col = TEMPS[rng.choice(5, n, p=[0.16, 0.26, 0.28, 0.2, 0.1])]
    layer = np.zeros((H, W, 3))
    np.add.at(layer, (ys, xs), f[:, None] * col)
    light += gaussian_filter(layer, (sigma, sigma, 0)) * (2 * np.pi * sigma ** 2 if sigma > 0.4 else 1)


clear = glow * np.exp(-dust * 1.1)
stars(52000, 4, 62, 5, where=clear ** 1.35, sigma=0.5)   # zlewają się w pas
stars(5200, 8, 105, 5, sigma=0.55)
stars(620, 90, 210, 2.5, sigma=0.8)
stars(70, 210, 330, 1.6, sigma=1.25)
img += light
img += gaussian_filter(light, (7, 7, 0)) * 0.5            # delikatna poświata najjaśniejszych
img += np.array([2.2, 2.4, 5.0])
img += rng.normal(0, 0.8, (H, W, 1))                      # ziarno zamiast schodków w ciemnych przejściach
img = (img @ np.array([0.30, 0.59, 0.11]))[..., None].repeat(3, 2)  # czarno-białe, jak motyw
out = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8))
out.save(sys.argv[1], quality=82, method=6)
