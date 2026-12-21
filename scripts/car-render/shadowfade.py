# Cień pod autem bez uciętej krawędzi (2026-12-13, user: „w jasnym trybie cień pod autem wygląda, jakby go ucinało”):
# w widokach od przodu/tyłu miękki cień wychodzi poza dół klatki i kończy się prostą linią — na ciemnym tle niewidoczną,
# na jasnym razi. Tu w dolnym pasie każdej klatki półprzezroczyste piksele (cień; auto jest nieprzezroczyste) wygaszamy
# do zera przy krawędzi. `python3 shadowfade.py ../../assets/car/*-rest.webp` (arkusz 6×4 albo klatka HERO).
import sys
import numpy as np
from PIL import Image

for f in sys.argv[1:]:
    im = Image.open(f).convert('RGBA')
    hero = '-hero-' in f
    # arkusz 6×4 klatek (stary, 480×240) albo 4×6 (od 2026-12-21, 720×360 — szerokość ≤ 4096 px dla telefonu)
    cols, rows = (1, 1) if hero else ((6, 4) if im.width == 3 * im.height else (4, 6))
    fw, fh = im.width // cols, im.height // rows
    a = np.array(im).astype(np.float32)
    band = int(fh * 0.16)
    ramp = (1 - np.arange(band) / band) ** 1.5                   # od góry pasa (1) do krawędzi (0)
    for r in range(rows):
        y1 = (r + 1) * fh
        sl = a[y1 - band:y1, :, 3]
        soft = sl < 250
        sl[soft] = (sl * ramp[:, None])[soft]
    Image.fromarray(a.astype(np.uint8)).save(f, 'WEBP', quality=82, alpha_quality=80, method=6)
    print(f)
