# Szczeliny między lakierem a resztą auta (2026-12-13, user: „na białym tle auto wygląda dziwnie”): REST i MASK mają
# wygładzone krawędzie, które się uzupełniają (αr + αm ≈ 1), ale nałożone dają 1 − (1−αr)(1−αm) < 1 → na styku prześwituje
# tło (na czarnym niewidoczne, na białym jasne linie wokół maski, grilla, szyb). Tu alfa REST = min(1, αr + αm), a tam,
# gdzie REST był pusty (pod lakierem), ciemny podkład — lakier i tak go przykrywa. Uruchamiać po każdym renderze REST/MASK.
# `python3 seamfill.py ../../assets/car/*-rest.webp` (MASK = ten sam plik z -mask zamiast -rest).
import sys
import numpy as np
from PIL import Image

UNDER = np.array([22, 24, 28], np.float32)
for f in sys.argv[1:]:
    r = np.array(Image.open(f).convert('RGBA')).astype(np.float32)
    mi = Image.open(f.replace('-day-', '-').replace('-rest.webp', '-mask.webp')).convert('RGBA')  # dzienny REST → wspólna MASK
    m = np.array(mi).astype(np.float32)
    am = m[:, :, 3] if m[:, :, 3].min() < 255 else m[:, :, :3].mean(2)
    ar = r[:, :, 3]
    na = np.minimum(255, ar + am)
    w = (ar / np.maximum(na, 1))[:, :, None]  # udział oryginalnego koloru REST
    r[:, :, :3] = r[:, :, :3] * w + UNDER * (1 - w)
    r[:, :, 3] = na
    Image.fromarray(np.clip(r, 0, 255).astype(np.uint8)).save(f, 'WEBP', quality=82, alpha_quality=80, method=6)
