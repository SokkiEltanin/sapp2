# Obróbka warstw świateł (2026-12-13, user: „światła kijowo wyglądają” — płaska elipsa z poświatą jak naklejka).
# body-sheet.js / sheet.js zapisują SAM rdzeń lamp (bez poświaty); tu dla każdej klatki osobno: rdzeń półprzezroczysty
# (widać klosz z warstwy REST pod spodem), gorący biały środek i dwustopniowa poświata. Przód mocniej niż tył/migacze.
# `python3 lights.py ../../assets/car/*-light-*.webp` (arkusz 6×4 albo klatka HERO 960×480 — skala z szerokości klatki).
import sys
from PIL import Image, ImageFilter

# Lampa (2026-12-13, user: „bardziej realistyczne żarówki w środku i mniej poświaty”): klosz z przygaszonym brzegiem,
# mały bardzo jasny rdzeń (żarówka) w środku, delikatna dwustopniowa poświata.
def lampfx(core, s, front=True):
    a = core.getchannel('A')
    out = Image.new('RGBA', core.size, (0, 0, 0, 0))
    # delikatna poświata (mniej niż dawniej)
    for r, k in ([(9, 0.32), (3, 0.5)] if front else [(6, 0.3), (2.5, 0.5)]):
        g = core.filter(ImageFilter.GaussianBlur(r * s)); g.putalpha(g.getchannel('A').point(lambda v, k=k: int(min(255, v * k * 1.6)))); out.alpha_composite(g)
    # klosz: przygaszony brzeg (pierścień), jaśniejszy środek
    lens = core.copy()
    inner = a.filter(ImageFilter.MinFilter(max(3, int(3 * s) | 1))).filter(ImageFilter.GaussianBlur(1.5 * s))
    dark = Image.eval(lens.convert('RGB'), lambda v: int(v * 0.72))
    rgb = Image.composite(lens.convert('RGB'), dark, inner)
    out.alpha_composite(Image.merge('RGBA', (*rgb.split(), a)))
    # żarówka: mały, bardzo jasny rdzeń w głębi lampy
    bulb = a.filter(ImageFilter.MinFilter(max(5, int(9 * s) | 1))).filter(ImageFilter.GaussianBlur(2.5 * s))
    out.alpha_composite(Image.merge('RGBA', (Image.new('L', core.size, 255),) * 3 + (bulb.point(lambda v: int(v * 0.9)),)))
    return out

for f in sys.argv[1:]:
    im = Image.open(f).convert('RGBA')
    hero = '-hero-' in f
    # arkusz 6×4 klatek (stary, 480×240) albo 4×6 (od 2026-12-21, 720×360 — szerokość ≤ 4096 px dla telefonu)
    cols, rows = (1, 1) if hero else ((6, 4) if im.width == 3 * im.height else (4, 6))
    fw, fh = im.width // cols, im.height // rows
    s = fw / 480
    strong = f.endswith('-light-front.webp')
    out = Image.new('RGBA', im.size, (0, 0, 0, 0))
    for r in range(rows):
        for c in range(cols):
            box = (c * fw, r * fh, (c + 1) * fw, (r + 1) * fh)
            out.paste(lampfx(im.crop(box), s, strong), box[:2])
    out.save(f, 'WEBP', quality=88, alpha_quality=85, method=6)
