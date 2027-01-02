#!/usr/bin/env python3
"""Tła motywów „cute” (src/theme/skins.ts): gradient i pikselowe motywy, wszystko rysowane tutaj.
Użycie: python3 scripts/cute/cute.py assets/cute"""
import sys
import numpy as np
from PIL import Image

W, H, P = 1080, 2400, 9  # P = piksel obrazka (3 dp, jak w monetach i pogodzie)
GW, GH = W // P, H // P + 1

HEART = ['.XX.XX.', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...']
BIG_HEART = ['.XXX..XXX.', 'XHXXXXXXXX', 'XHXXXXXXXX', 'XXXXXXXXXX', '.XXXXXXXX.', '..XXXXXX..', '...XXXX...', '....XX....']
PAW = ['..XX..XX..', '..XX..XX..', 'X........X', 'XX.XXXX.XX', 'X.XXXXXX.X', '..XXXXXX..', '..XXXXXX..', '...X..X...']
FISH = ['...XXXX..X', '.XXXXXXXXX', 'XHXXXXXXX.', '.XXXXXXXXX', '...XXXX..X']
STAR = ['..X..', '..X..', 'XXXXX', '..X..', '..X..']
DOT = ['X']
FLOWER = ['..XX..', '.XXXX.', 'XXHHXX', 'XXHHXX', '.XXXX.', '..XX..']
CLOUD = ['........XXXXXX..........', '......XXXXXXXXXX..XXX...', '....XXXXXXXXXXXXXXXXXX..', '..XXXXXXXXXXXXXXXXXXXXX.', '.XXXXXXXXXXXXXXXXXXXXXXX', 'XXXXXXXXXXXXXXXXXXXXXXXX', 'HHHHHHHHHHHHHHHHHHHHHHHH', '.HHHHHHHHHHHHHHHHHHHHHH.']
MOON = ['...XXXX...', '.XXXX.....', '.XXX......', 'XXXX......', 'XXXX......', 'XXXX.....X', 'XXXXX...XX', '.XXXXXXXX.', '..XXXXXX..', '...XXXX...']


def rgb(h):
    return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float)


def sky(stops):
    y = np.linspace(0, 1, H)
    col = np.stack([np.interp(y, [s[0] for s in stops], [rgb(s[1])[k] for s in stops]) for k in range(3)], 1)
    return np.repeat(col[:, None, :], W, 1)


def put(im, sprite, gx, gy, color, hi=None, a=1.0, scale=1):
    for r, row in enumerate(sprite):
        for c, ch in enumerate(row):
            if ch == '.':
                continue
            col = rgb(hi if ch == 'H' and hi else color)
            y, x = (gy + r * scale) * P, (gx + c * scale) * P
            y2, x2 = y + P * scale, x + P * scale
            if y2 <= 0 or x2 <= 0 or y >= H or x >= W:
                continue
            s = (slice(max(0, y), y2), slice(max(0, x), x2))
            im[s] = im[s] * (1 - a) + col * a


def scatter(rng, n, gap):
    """Miejsca w miarę równo rozrzucone (odrzuca za bliskie)."""
    out = []
    for _ in range(4000):
        p = (int(rng.integers(0, GW - 6)), int(rng.integers(0, GH - 6)))
        if all((p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 > gap ** 2 for q in out):
            out.append(p)
        if len(out) == n:
            break
    return out


def candy():
    im, rng = sky([(0, '#FFD9E8'), (0.45, '#FFE8EC'), (1, '#FFE3D3')]), np.random.default_rng(7)
    for x, y, s in [(-6, 20, 2), (88, 62, 2), (-14, 150, 2), (70, 205, 3)]:
        put(im, CLOUD, x, y, '#FFFFFF', '#FFF3F7', .75, s)
    for i, (x, y) in enumerate(scatter(rng, 46, 21)):
        sp, col, hi = [(HEART, '#FFB3CF', None), (FLOWER, '#FFC9DC', '#FFE9A8'), (DOT, '#FF9EC4', None), (BIG_HEART, '#FFBAD3', '#FFFFFF'), (STAR, '#FFFFFF', None)][i % 5]
        put(im, sp, x, y, col, hi, .5)
    return im


def kitty():
    im, rng = sky([(0, '#FBEBD3'), (0.5, '#FCF2E2'), (1, '#F8E2C6')]), np.random.default_rng(3)
    for i, (x, y) in enumerate(scatter(rng, 52, 20)):
        sp, col, hi = [(PAW, '#EFD3A8', None), (DOT, '#E3BD88', None), (FISH, '#F2CFA6', '#FFFFFF'), (PAW, '#F1D9B5', None), (HEART, '#F5C9B0', None)][i % 5]
        put(im, sp, x, y, col, hi, .6)
    return im


def clouds():
    im, rng = sky([(0, '#171233'), (0.55, '#2A2050'), (1, '#4A3068')]), np.random.default_rng(11)
    for i, (x, y) in enumerate(scatter(rng, 90, 13)):
        put(im, STAR if i % 7 == 0 else DOT, x, y, ['#FFF1C2', '#CDBFFF', '#FFC9E6'][i % 3], None, .28 if i % 7 == 0 else .5)
    put(im, MOON, 80, 5, '#FFE9A8', None, .7)
    for x, y, s, a in [(-12, 58, 2, .16), (74, 96, 3, .13), (-20, 150, 3, .14), (50, 196, 3, .18), (-26, 222, 4, .15), (64, 236, 4, .15)]:
        put(im, CLOUD, x, y, '#A48BE0', '#8A70C9', a, s)
    return im


def candy_dark():
    im, rng = sky([(0, '#1F0D19'), (0.5, '#2C1323'), (1, '#4A2234')]), np.random.default_rng(7)
    for x, y, s in [(-6, 20, 2), (88, 62, 2), (-14, 150, 2), (70, 205, 3)]:
        put(im, CLOUD, x, y, '#8A4468', '#7A3A5B', .22, s)
    for i, (x, y) in enumerate(scatter(rng, 46, 21)):
        sp, col, hi = [(HEART, '#FF8FBA', None), (FLOWER, '#E58FB4', '#FFE9A8'), (DOT, '#FFC4DA', None), (BIG_HEART, '#D9698F', '#FFD3E2'), (STAR, '#FFE3EE', None)][i % 5]
        put(im, sp, x, y, col, hi, .2 if sp is not DOT else .45)
    return im


def kitty_dark():
    im, rng = sky([(0, '#170E07'), (0.5, '#22160C'), (1, '#3D2715')]), np.random.default_rng(3)
    put(im, MOON, 82, 5, '#FFDFA0', None, .6)
    for i, (x, y) in enumerate(scatter(rng, 52, 20)):
        sp, col, hi = [(PAW, '#C98F50', None), (DOT, '#FFDFA8', None), (FISH, '#C98A55', '#FFE9CC'), (PAW, '#B67E45', None), (HEART, '#C97A5B', None)][i % 5]
        put(im, sp, x, y, col, hi, .17 if sp is not DOT else .45)
    return im


def clouds_light():
    im, rng = sky([(0, '#DAD3FF'), (0.55, '#ECE6FF'), (1, '#FFE6F2')]), np.random.default_rng(11)
    for x, y, s, a in [(-12, 30, 2, .75), (74, 72, 3, .7), (-20, 130, 3, .7), (62, 176, 2, .75), (-26, 218, 4, .65), (64, 238, 4, .65)]:
        put(im, CLOUD, x, y, '#FFFFFF', '#F3EEFF', a, s)
    for i, (x, y) in enumerate(scatter(rng, 40, 20)):
        put(im, [STAR, DOT, HEART, DOT][i % 4], x, y, ['#FFFFFF', '#C3B2FF', '#FFC4DF', '#FFFFFF'][i % 4], None, .5)
    return im


out = sys.argv[1]
for name, f in [('candy', candy), ('kitty', kitty), ('clouds', clouds), ('candy-dark', candy_dark), ('kitty-dark', kitty_dark), ('clouds-light', clouds_light)]:
    Image.fromarray(np.clip(f(), 0, 255).astype('uint8')).save(f'{out}/{name}.webp', quality=88, method=6)
