#!/usr/bin/env python3
"""Generator ikon pixel-art do ciekawostek (2026-11-25, user: "pixelarty tematyczne — mózg, sen
z księżycem czy łóżkiem — i żeby były wygenerowane").

Każdy motyw to kilka prostych kształtów (koło, elipsa, prostokąt, wielokąt, gruba linia) na
siatce 16×16. Generator sam dokłada cieniowanie (jaśniej u góry/z lewej, ciemniej u dołu/z
prawej każdej warstwy), więc wszystkie ikony mają jeden styl. Wynik: src/data/factArt.json
(wiersze + paleta), czytany przez src/utils/factArt.ts i components/daily/FactIcon.tsx.

Użycie:  python3 scripts/gen-fact-art.py [podgląd.png]
Nowa ciekawostka: dopisz motyw tutaj (albo użyj istniejącego) + id → motyw w src/utils/factArt.ts.
"""
import json, math, os, sys

N = 16
CELLS = [(x, y) for y in range(N) for x in range(N)]

# ── paleta (stonowana, jak reszta appki) ──
WHITE, GRAY, DGRAY = '#E7E5E4', '#A8A29E', '#5F5853'
RED, PINK, ORANGE = '#E58A8A', '#E7A3B5', '#E8A06A'
YELLOW, GOLD, BROWN, DBROWN = '#EBCB76', '#D9B45A', '#A07E5E', '#7A5A3E'
GREEN, MINT, CYAN, ICE = '#7DBF8E', '#8FD3B6', '#83C3CF', '#CDEBF0'
BLUE, NAVY, PURPLE, SAND = '#7FB3E0', '#4F6A9A', '#B9A6E8', '#D9B37A'


# ── kształty: zbiory komórek (x, y); środek komórki = (x+.5, y+.5) ──
def rect(x, y, w, h):
    return {(i, j) for i in range(x, x + w) for j in range(y, y + h) if 0 <= i < N and 0 <= j < N}

def ellipse(cx, cy, rx, ry):
    return {(x, y) for x, y in CELLS if ((x + .5 - cx) / rx) ** 2 + ((y + .5 - cy) / ry) ** 2 <= 1}

def disc(cx, cy, r):
    return ellipse(cx, cy, r, r)

def ring(cx, cy, r, th=1.0):
    return disc(cx, cy, r) - disc(cx, cy, r - th)

def seg(x0, y0, x1, y1, w=1.0):
    out = set()
    dx, dy = x1 - x0, y1 - y0
    L2 = dx * dx + dy * dy or 1e-9
    for x, y in CELLS:
        px, py = x + .5, y + .5
        t = max(0, min(1, ((px - x0) * dx + (py - y0) * dy) / L2))
        if math.hypot(px - (x0 + t * dx), py - (y0 + t * dy)) <= w / 2:
            out.add((x, y))
    return out

def poly(pts):
    out = set()
    for x, y in CELLS:
        px, py, inside = x + .5, y + .5, False
        for i in range(len(pts)):
            (ax, ay), (bx, by) = pts[i], pts[(i + 1) % len(pts)]
            if (ay > py) != (by > py) and px < ax + (py - ay) * (bx - ax) / (by - ay):
                inside = not inside
        if inside:
            out.add((x, y))
    return out

def bmp(x0, y0, rows):
    return {(x0 + i, y0 + j) for j, r in enumerate(rows) for i, ch in enumerate(r) if ch == '#'}

def U(*shapes):
    s = set()
    for sh in shapes:
        s |= sh
    return s

def where(shape, f):
    return {(x, y) for x, y in shape if f(x + .5, y + .5)}


# ── kolory pochodne ──
def mix(hexc, to, k):
    a = [int(hexc[i:i + 2], 16) for i in (1, 3, 5)]
    b = [int(to[i:i + 2], 16) for i in (1, 3, 5)]
    return '#' + ''.join(f'{round(a[i] + (b[i] - a[i]) * k):02X}' for i in range(3))

light = lambda c: mix(c, '#FFFFFF', .38)
dark = lambda c: mix(c, '#000000', .32)


class Art:
    def __init__(self):
        self.layers = []  # (komórki, kolor, cieniowanie)

    def add(self, color, shape, shade=True):
        self.layers.append((set(shape), color, shade))
        return self

    def cut(self, shape):
        for cells, _, _ in self.layers:
            cells -= shape
        return self

    def render(self):
        owner = {}
        for i, (cells, _, _) in enumerate(self.layers):
            for c in cells:
                owner[c] = i
        grid = {}
        for (x, y), i in owner.items():
            _, color, shade = self.layers[i]
            if shade:
                # 'edge' = cień tylko na obrysie (buźka: cień wokół oczu wyglądał jak z horroru, 2026-12-30)
                same = (lambda dx, dy: (x + dx, y + dy) in owner) if shade == 'edge' else (lambda dx, dy: owner.get((x + dx, y + dy)) == i)
                if not same(0, -1) or not same(-1, 0):
                    color = light(color)
                elif not same(0, 1) or not same(1, 0):
                    color = dark(color)
            grid[(x, y)] = color
        letters, pal, rows = {}, {}, []
        alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'
        for y in range(N):
            r = ''
            for x in range(N):
                c = grid.get((x, y))
                if not c:
                    r += '.'
                    continue
                if c not in letters:
                    letters[c] = alphabet[len(letters)]
                    pal[letters[c]] = c
                r += letters[c]
            rows.append(r)
        return {'rows': rows, 'pal': pal}


M = {}
def motif(fn):
    M[fn.__name__] = fn
    return fn


# ───────────────────────── motywy ─────────────────────────
@motif
def sleep(a):  # księżyc + Z
    a.add(YELLOW, disc(7, 9, 5.6) - disc(9.6, 7, 4.6))
    a.add(WHITE, bmp(10, 1, ['####', '..#.', '.#..', '####']), False)
    a.add(GRAY, bmp(13, 6, ['###', '.#.', '###']), False)

@motif
def bed(a):
    a.add(BROWN, U(rect(1, 4, 2, 10), rect(14, 9, 1, 5), rect(3, 12, 12, 1)))
    a.add(WHITE, rect(3, 9, 12, 3))
    a.add(BLUE, rect(7, 8, 8, 4))
    a.add(WHITE, ellipse(5.2, 8.6, 2, 1.3))
    a.add(YELLOW, disc(12, 3, 2) - disc(13, 2.3, 1.7))

@motif
def brain(a):
    a.add(PINK, U(disc(5, 6.5, 3), disc(8.5, 5.2, 3), disc(11.3, 7, 3), disc(5, 10, 3), disc(8.8, 10.6, 3), disc(11.6, 9.8, 2.6)))
    a.add(dark(PINK), U(seg(8.5, 3.5, 8.5, 13), seg(5, 7, 6.5, 8.5), seg(10.5, 7, 12, 8.5), seg(4.5, 11.5, 6, 10), seg(10, 11.5, 11.5, 12.5)), False)
    a.add(PINK, rect(9, 13, 2, 3))

@motif
def chair(a):
    a.add(BROWN, U(rect(4, 1, 2, 9), rect(4, 9, 8, 2), rect(4, 11, 1, 4), rect(11, 11, 1, 4)))
    a.add(BLUE, rect(6, 8, 6, 1))

@motif
def sun(a):
    a.add(YELLOW, disc(8, 8, 3.8))
    rays = set()
    for k in range(8):
        ang = k * math.pi / 4
        rays |= seg(8 + 5.2 * math.cos(ang), 8 + 5.2 * math.sin(ang), 8 + 7 * math.cos(ang), 8 + 7 * math.sin(ang), 1.3)
    a.add(ORANGE, rays, False)

@motif
def coffee(a):
    a.add(WHITE, ring(12, 9.5, 2.6, 1.1) - rect(0, 0, 11, 16))
    a.add(WHITE, U(rect(3, 6, 8, 6), ellipse(7, 11.5, 4, 2)))
    a.add(DBROWN, rect(4, 6, 6, 1), False)
    a.add(GRAY, rect(2, 14, 11, 1))
    a.add(GRAY, bmp(5, 1, ['#..#', '.#..#', '#..#', '.#..#']), False)

@motif
def dumbbell(a):
    a.add(GRAY, rect(4, 7, 8, 2))
    a.add(DGRAY, U(rect(2, 4, 2, 8), rect(12, 4, 2, 8)))
    a.add(DGRAY, U(rect(1, 5, 1, 6), rect(14, 5, 1, 6)))

@motif
def lungs(a):
    a.add(PINK, ellipse(4.8, 9.5, 3.3, 4.8))
    a.add(PINK, ellipse(11.2, 9.5, 3.3, 4.8))
    a.add(WHITE, U(rect(7, 1, 2, 7), seg(8, 7.5, 5.5, 10, 1.3), seg(8, 7.5, 10.5, 10, 1.3)))

@motif
def bottle(a):
    a.add(RED, U(rect(5, 6, 6, 9), rect(7, 2, 2, 4), poly([(5, 6.5), (7, 3.5), (9, 3.5), (11, 6.5)])))
    a.add(WHITE, rect(5, 9, 6, 3))
    a.add(GRAY, rect(7, 1, 2, 1))

@motif
def virus(a):
    sp = set()
    for k in range(8):
        ang = k * math.pi / 4 + math.pi / 8
        sp |= seg(8 + 4 * math.cos(ang), 8 + 4 * math.sin(ang), 8 + 6.2 * math.cos(ang), 8 + 6.2 * math.sin(ang), 1)
        sp |= disc(8 + 6.4 * math.cos(ang), 8 + 6.4 * math.sin(ang), 1.1)
    a.add(dark(GREEN), sp, False)
    a.add(GREEN, disc(8, 8, 4.6))
    a.add(dark(GREEN), U(disc(6.5, 7, .8), disc(9.5, 9.5, .9)), False)

@motif
def syringe(a):
    a.add(DGRAY, U(seg(2.5, 13.5, 4.5, 11.5, 1.3), seg(1, 11.5, 4.5, 15, 1.3)))
    a.add(WHITE, seg(4.5, 11.5, 10.5, 5.5, 3.4))
    a.add(BLUE, seg(5.5, 10.5, 8.5, 7.5, 1.3), False)
    a.add(GRAY, seg(11, 5, 14.5, 1.5, 1))

@motif
def dna(a):
    A, B, R = set(), set(), set()
    for y in range(N):
        s = math.sin((y + .5) * math.pi / 6)
        x1, x2 = 8 + 4.2 * s, 8 - 4.2 * s
        A.add((int(x1), y)); B.add((int(x2), y))
        if y % 2 == 0 and abs(x1 - x2) > 2.5:
            R |= seg(min(x1, x2) + 1, y + .5, max(x1, x2) - .2, y + .5, 1)
    a.add(GRAY, R, False)
    a.add(BLUE, A, False)
    a.add(PINK, B, False)

@motif
def pill(a):
    a.add(WHITE, seg(4.5, 11.5, 8, 8, 5))
    a.add(RED, seg(8, 8, 11.5, 4.5, 5))

@motif
def bacteria(a):
    a.add(MINT, U(seg(12.5, 5.5, 14.5, 3.5, 1), seg(14.5, 3.5, 15.5, 4, 1), seg(3, 10.5, 1.5, 12.5, 1), seg(1.5, 12.5, 1, 14.5, 1)), False)
    a.add(GREEN, seg(4, 10, 12, 5.5, 4.6))
    a.add(dark(GREEN), U(disc(6, 9, .8), disc(9, 7.5, .8), disc(10.8, 6.5, .7)), False)
    a.add(MINT, seg(9, 13, 13, 13, 2.6))

@motif
def bone(a):
    a.add(WHITE, U(seg(4.5, 11.5, 11.5, 4.5, 2.6), disc(3, 11.5, 1.7), disc(4.5, 13, 1.7), disc(11.5, 3, 1.7), disc(13, 4.5, 1.7)))

@motif
def heart(a):
    a.add(RED, U(disc(4.9, 5.6, 3.3), disc(11.1, 5.6, 3.3), poly([(1.7, 6.6), (14.3, 6.6), (8, 14.6)])))

@motif
def bricks(a):
    a.add('#C98B6B', rect(1, 3, 14, 11))
    mortar = U(rect(1, 6, 14, 1), rect(1, 9, 14, 1), rect(1, 12, 14, 1),
               rect(5, 3, 1, 3), rect(10, 3, 1, 3), rect(3, 7, 1, 2), rect(8, 7, 1, 2), rect(13, 7, 1, 2),
               rect(5, 10, 1, 2), rect(10, 10, 1, 2), rect(3, 13, 1, 1), rect(8, 13, 1, 1), rect(13, 13, 1, 1))
    a.add(GRAY, mortar, False)

def cloud_shape(dy=0):
    return U(disc(5, 10 + dy, 3), disc(8.5, 8 + dy, 4), disc(12, 10 + dy, 2.8), rect(5, 10 + dy, 7, 3))

@motif
def cloud(a):
    a.add('#CFD8E3', cloud_shape())

@motif
def raincloud(a):
    a.add('#B8C0CC', cloud_shape(-3))
    a.add(BLUE, U(seg(5, 12, 4, 14, 1), seg(8.5, 12, 7.5, 14, 1), seg(12, 12, 11, 14, 1)), False)

@motif
def phone(a):
    a.add(DGRAY, rect(4, 1, 8, 14))
    a.add('#5B7FA8', rect(5, 3, 6, 9))
    a.add(GRAY, rect(7, 13, 2, 1), False)

@motif
def web(a):
    s = set()
    for k in range(8):
        ang = k * math.pi / 4
        s |= seg(8, 8, 8 + 7.5 * math.cos(ang), 8 + 7.5 * math.sin(ang), 1)
    s |= ring(8, 8, 3, 1) | ring(8, 8, 5.8, 1)
    a.add(WHITE, s, False)
    a.add(DGRAY, disc(11.5, 4.5, 1.3))

@motif
def spring(a):
    pts = [(4.5 if i % 2 == 0 else 11.5, 2 + i * 2) for i in range(7)]
    s = set()
    for p, q in zip(pts, pts[1:]):
        s |= seg(p[0], p[1], q[0], q[1], 1.6)
    a.add(GRAY, s)

@motif
def chip(a):
    pins = set()
    for i in (5, 7, 9, 11):
        pins |= rect(i, 2, 1, 2) | rect(i, 12, 1, 2) | rect(2, i, 2, 1) | rect(12, i, 2, 1)
    a.add(GRAY, pins, False)
    a.add(DGRAY, rect(4, 4, 8, 8))
    a.add(MINT, rect(6, 6, 4, 4))

@motif
def diamond(a):
    a.add(CYAN, poly([(3.5, 6), (6, 3), (10, 3), (12.5, 6), (8, 13.5)]))
    a.add(ICE, U(rect(4, 6, 8, 1), seg(6.5, 3.5, 7.5, 6, 1), seg(9.5, 3.5, 8.5, 6, 1)), False)

@motif
def satellite(a):
    a.add(BLUE, U(rect(1, 7, 4, 3), rect(11, 7, 4, 3)))
    a.add(NAVY, U(rect(3, 7, 1, 3), rect(13, 7, 1, 3)), False)
    a.add(GOLD, rect(6, 6, 4, 5))
    a.add(GRAY, seg(8, 6, 8, 3.5, 1), False)
    a.add(WHITE, ellipse(8, 2.6, 2.4, 1.2))

def star_pts(cx, cy, r1, r2):
    return [(cx + (r1 if k % 2 == 0 else r2) * math.sin(k * math.pi / 5), cy - (r1 if k % 2 == 0 else r2) * math.cos(k * math.pi / 5)) for k in range(10)]

@motif
def star(a):
    a.add(YELLOW, poly(star_pts(8, 8.8, 7.4, 3.1)))

@motif
def planet_red(a):
    a.add('#D98A6A', disc(8, 8, 6.3))
    a.add(dark('#D98A6A'), U(disc(6, 6, 1.2), disc(10.5, 10, 1.6), disc(10, 5, .8), disc(5.5, 11, .9)), False)

@motif
def planet_gray(a):
    a.add('#B5AFA8', disc(8, 8, 6.3))
    a.add(ORANGE, where(disc(8, 8, 6.3), lambda x, y: x < 5.2), False)
    a.add(ICE, where(disc(8, 8, 6.3), lambda x, y: x > 11.2), False)
    a.add(dark('#B5AFA8'), U(disc(7.5, 6, 1.1), disc(9.5, 10.5, 1.3)), False)

@motif
def hexmirror(a):
    def hexa(cx, cy, r):
        return poly([(cx + r * math.cos(k * math.pi / 3 + math.pi / 6), cy + r * math.sin(k * math.pi / 3 + math.pi / 6)) for k in range(6)])
    for cx, cy in [(8, 8), (8, 3.6), (8, 12.4), (4.2, 5.8), (11.8, 5.8), (4.2, 10.2), (11.8, 10.2)]:
        a.add(GOLD, hexa(cx, cy, 2.45))

@motif
def moon(a):
    a.add('#D6D3D1', disc(8, 8, 6.3))
    a.add(GRAY, U(disc(6, 6, 1.5), disc(10.5, 10, 2), disc(10.5, 4.8, 1), disc(5, 11, .9)))

@motif
def wave(a):  # spokojna woda + bąbelki tlenu
    water = {(x, y) for x, y in CELLS if y + .5 >= 9 + 1.1 * math.sin((x + .5) * math.pi / 4)}
    a.add(BLUE, water)
    a.add(NAVY, {(x, y) for x, y in water if y + .5 >= 12.5 + .9 * math.sin((x + 2.5) * math.pi / 4)})
    a.add(WHITE, {(x, y) for x, y in water if (x, y - 1) not in water}, False)
    a.add(ICE, U(ring(5, 5, 1.8, 1), ring(10.5, 3, 1.4, 1), disc(8, 6.5, .7), disc(12.5, 6.5, .6)), False)

@motif
def tree(a):
    a.add(BROWN, rect(7, 9, 2, 6))
    a.add(GREEN, U(disc(8, 5.5, 4.5), disc(4.8, 8, 3), disc(11.2, 8, 3)))
    a.add(DGRAY, rect(3, 15, 10, 1))

@motif
def mushroom(a):
    a.add(WHITE, U(rect(6, 8, 4, 6), ellipse(8, 13.5, 2.6, 1.2)))
    a.add(RED, ellipse(8, 8.5, 6.5, 6) - rect(0, 9, 16, 7))
    a.add(WHITE, U(disc(5.5, 5.5, .9), disc(9.5, 4.2, 1), disc(11.5, 7, .8)), False)

@motif
def desert(a):
    a.add(YELLOW, disc(11.5, 4, 2.4))
    a.add(SAND, ellipse(4, 16, 8.5, 6))
    a.add(dark(SAND), ellipse(14, 17, 7, 4.5))

@motif
def ant(a):
    c = '#8A6A50'
    a.add(c, U(seg(6.5, 9.5, 4.5, 13.5, 1), seg(8, 9.5, 8, 13.5, 1), seg(9.5, 9.5, 11.5, 13.5, 1),
               seg(12.5, 6.5, 13.5, 3, 1), seg(11.5, 6.5, 10.5, 3, 1)), False)
    a.add(c, U(disc(3.8, 9.2, 2.2), disc(7.9, 8.8, 1.7), disc(12, 8.2, 2.3)))

@motif
def clock(a):
    a.add(WHITE, disc(8, 8, 6.5))
    a.add(DGRAY, U(ring(8, 8, 6.5, 1.1), seg(8, 8, 8, 3.8, 1.2), seg(8, 8, 11, 9.5, 1.2)), False)

@motif
def alarmclock(a):
    a.add(GRAY, U(disc(3.6, 3.6, 2), disc(12.4, 3.6, 2), seg(4.5, 13.5, 3, 15.5, 1.2), seg(11.5, 13.5, 13, 15.5, 1.2)))
    a.add(WHITE, disc(8, 9, 5.6))
    a.add(DGRAY, U(ring(8, 9, 5.6, 1), seg(8, 9, 8, 5.5, 1.1), seg(8, 9, 10.5, 10.5, 1.1)), False)

@motif
def hourglass(a):
    a.add(ICE, U(poly([(4, 2), (12, 2), (8.6, 8), (7.4, 8)]), poly([(7.4, 8), (8.6, 8), (12, 14), (4, 14)])))
    a.add(YELLOW, U(poly([(5.6, 13.6), (10.4, 13.6), (8, 10.4)]), rect(6, 4, 4, 1), seg(8, 7, 8, 12, 1)), False)
    a.add(BROWN, U(rect(3, 1, 10, 1), rect(3, 14, 10, 1)))

@motif
def icecube(a):
    a.add(ICE, poly([(8, 1.5), (14.5, 5), (8, 8.5), (1.5, 5)]), False)
    a.add(CYAN, poly([(1.5, 5), (8, 8.5), (8, 14.8), (1.5, 11.3)]), False)
    a.add(dark(CYAN), poly([(8, 8.5), (14.5, 5), (14.5, 11.3), (8, 14.8)]), False)

@motif
def battery(a):
    a.add(GRAY, U(rect(1, 5, 12, 7), rect(13, 7, 2, 3)))
    a.cut(rect(2, 6, 10, 5))
    a.add(GREEN, rect(3, 7, 6, 3))

@motif
def onion(a):
    c = '#C9A0C9'
    a.add(BROWN, U(seg(6.5, 13.5, 6, 15.5, 1), seg(8, 13.5, 8, 15.5, 1), seg(9.5, 13.5, 10, 15.5, 1)), False)
    a.add(c, U(disc(8, 9.4, 5), poly([(5.6, 6), (10.4, 6), (8, 1)])))
    a.add(light(c), U(seg(6, 7, 5.5, 12, 1), seg(10, 7, 10.5, 12, 1)), False)

@motif
def pin(a):
    a.add(RED, U(disc(8, 6, 4.6), poly([(4.3, 8), (11.7, 8), (8, 15.2)])))
    a.add(WHITE, disc(8, 6, 1.8))

@motif
def bubble(a):
    a.add(BLUE, U(ellipse(8, 7, 7.2, 5.2), poly([(3.5, 10), (7, 11.5), (2.5, 14.5)])))
    a.add(WHITE, U(rect(4, 6, 2, 2), rect(7, 6, 2, 2), rect(10, 6, 2, 2)), False)

@motif
def wifi(a):
    cone = lambda x, y: y < 13 and abs(x - 8) <= (13 - y) * 1.15
    a.add(BLUE, where(U(ring(8, 13.5, 11.5, 1.8), ring(8, 13.5, 7.8, 1.8), ring(8, 13.5, 4.2, 1.8)), cone))
    a.add(BLUE, disc(8, 13.3, 1.5))

@motif
def globe(a):
    g = disc(8, 8, 6.5)
    a.add(BLUE, g)
    a.add(GREEN, g & U(disc(5.5, 5.5, 2.3), disc(10.5, 10.5, 2.5), disc(11.5, 4.5, 1.3), disc(4.5, 11.5, 1.4)))

@motif
def qr(a):
    a.add(WHITE, rect(1, 1, 14, 14), False)
    a.add(DGRAY, bmp(2, 2, [
        '####.##.####',
        '#..#.#..#..#',
        '#..#..#.#..#',
        '####.#..####',
        '.....##.....',
        '#.##.#.##.#.',
        '.#..###..##.',
        '#.#.#..#.#.#',
        '####..#.#.#.',
        '#..#.##..#..',
        '#..#..#.##.#',
        '####.#.#..##',
    ]), False)

@motif
def server(a):
    for y in (2, 6, 10):
        a.add(DGRAY, rect(3, y, 10, 3))
    a.add(MINT, U(rect(5, 3, 1, 1), rect(5, 7, 1, 1), rect(5, 11, 1, 1)), False)
    a.add(GRAY, U(rect(8, 3, 3, 1), rect(8, 7, 3, 1), rect(8, 11, 3, 1)), False)

@motif
def sneaker(a):
    a.add(BLUE, poly([(1.5, 7.5), (6.5, 7.5), (9, 10), (14.5, 11), (14.5, 13), (1.5, 13)]))
    a.add(WHITE, rect(1, 13, 14, 2))
    a.add(WHITE, U(rect(5, 9, 1, 1), rect(7, 10, 1, 1)), False)

@motif
def smile(a):
    a.add(YELLOW, disc(8, 8, 7), 'edge')
    a.add(PINK, U(rect(2, 8, 2, 2), rect(12, 8, 2, 2)), False)
    a.add('#4A3B2E', U(rect(5, 5, 1, 3), rect(10, 5, 1, 3)), False)
    a.add('#4A3B2E', U({(5, 10), (10, 10)}, rect(6, 11, 4, 1)), False)

# gorszy rok w „Twój rok” (2026-12-31): ta sama buźka, bez rumieńców
@motif
def neutralface(a):
    a.add(YELLOW, disc(8, 8, 7), 'edge')
    a.add('#4A3B2E', U(rect(5, 5, 1, 3), rect(10, 5, 1, 3), rect(5, 11, 6, 1)), False)

@motif
def sadface(a):
    a.add(BLUE, disc(8, 8, 7), 'edge')
    a.add('#34455F', U(rect(5, 6, 1, 2), rect(10, 6, 1, 2), {(6, 5), (9, 5)}), False)
    a.add('#34455F', U(rect(6, 10, 4, 1), {(5, 11), (10, 11)}), False)
    a.add(ICE, rect(11, 9, 1, 2), False)

@motif
def people(a):
    a.add(BLUE, where(ellipse(5, 13, 3.6, 4), lambda x, y: y < 15.5))
    a.add(PINK, where(ellipse(11, 13, 3.6, 4), lambda x, y: y < 15.5))
    a.add(BLUE, disc(5, 5.5, 2.4))
    a.add(PINK, disc(11, 5.5, 2.4))

@motif
def acorn(a):
    a.add(BROWN, ellipse(8, 10, 4.2, 4.6))
    a.add(DBROWN, U(where(ellipse(8, 7, 5.4, 3), lambda x, y: y < 8.2), rect(8, 2, 1, 3)))

@motif
def flask(a):
    shape = poly([(6.4, 1), (9.6, 1), (9.6, 6), (13.8, 14.5), (2.2, 14.5), (6.4, 6)])
    a.add(ICE, shape)
    a.add(GREEN, where(shape, lambda x, y: y > 9))
    a.add(GRAY, rect(6, 1, 4, 1), False)

@motif
def soap(a):
    a.add(PINK, U(rect(2, 9, 11, 5), rect(3, 8, 9, 1)))
    a.add(WHITE, U(ring(11, 4.5, 2.4, 1), ring(5.5, 4, 1.6, 1), disc(14, 8, .8)), False)

@motif
def ear(a):
    skin = '#E3B09A'
    a.add(skin, ellipse(8.5, 8, 4.8, 6.8))
    a.add(dark(skin), ellipse(9.2, 8, 2.6, 4.4), False)
    a.add(skin, ellipse(10, 8.8, 1.4, 3), False)

@motif
def window(a):
    a.add(BROWN, rect(1, 1, 14, 14))
    for x, y in [(2, 2), (9, 2), (2, 9), (9, 9)]:
        a.add(ICE, rect(x, y, 5, 5))
    a.add(WHITE, U(seg(3, 6, 5.5, 3.5, 1), seg(10, 13, 12.5, 10.5, 1)), False)

@motif
def pan(a):
    a.add(BROWN, seg(11, 6, 15, 2, 1.8))
    a.add(DGRAY, disc(7, 9, 5.2))
    a.add('#3F3A36', disc(7, 9, 3.8), False)

@motif
def burr(a):
    sp = set()
    for k in range(12):
        ang = k * math.pi / 6
        sp |= seg(8 + 3.5 * math.cos(ang), 8 + 3.5 * math.sin(ang), 8 + 7 * math.cos(ang), 8 + 7 * math.sin(ang), 1)
    a.add(dark(GREEN), sp, False)
    a.add(GREEN, disc(8, 8, 4.3))

@motif
def spoon(a):
    a.add(GRAY, U(ellipse(5, 5, 3, 3.6), seg(6.5, 7.5, 13.5, 14, 1.7)))

@motif
def solar(a):
    a.add(YELLOW, disc(13, 2.5, 2))
    p = poly([(4, 4.5), (14, 4.5), (12, 12), (2, 12)])
    a.add(NAVY, p)
    grid = set()
    for y in (7, 9):
        grid |= {(x, yy) for x, yy in p if yy == y}
    for t in (0.33, 0.66):
        grid |= seg(4 + 10 * t, 4.5, 2 + 10 * t, 12, 1) & p
    a.add(BLUE, grid, False)
    a.add(GRAY, rect(7, 12, 2, 3))

@motif
def tire(a):
    a.add('#4E4845', disc(8, 8, 6.6))
    a.add(GRAY, disc(8, 8, 3.2))
    a.add('#4E4845', disc(8, 8, 1.1), False)

@motif
def blackhole(a):
    disk = ellipse(8, 8, 7.6, 2.9) - ellipse(8, 8, 4.4, 1.3)
    a.add(ORANGE, disk)
    a.add('#0C0A09', disc(8, 8, 3.3), False)
    a.add(YELLOW, ring(8, 8, 3.9, .8), False)
    a.add(ORANGE, where(disk, lambda x, y: y > 8.6))

@motif
def volcano(a):
    c = '#B9785A'
    a.add(c, poly([(0.5, 14.5), (6, 5), (10, 5), (15.5, 14.5)]))
    a.add(dark(c), rect(6, 5, 4, 1), False)
    a.add(GRAY, U(disc(5.5, 2.5, 1.3), disc(8, 2, 1.6), disc(10.5, 2.8, 1.2)))

@motif
def rocket(a):
    a.add(ORANGE, poly([(6.4, 11), (9.6, 11), (8, 15.5)]))
    a.add(RED, U(poly([(5.5, 8), (2.8, 12.5), (5.5, 11.5)]), poly([(10.5, 8), (13.2, 12.5), (10.5, 11.5)])))
    a.add(WHITE, poly([(8, 0.5), (10.6, 4), (10.6, 11.5), (5.4, 11.5), (5.4, 4)]))
    a.add(BLUE, disc(8, 6, 1.4))

@motif
def whale(a):
    c = '#5E86B8'
    a.add(WHITE, U(seg(4, 5, 4, 3, 1), seg(4, 3, 3, 1.5, 1), seg(4, 3, 5, 1.5, 1)), False)
    a.add(c, U(ellipse(7, 9.5, 6.2, 3.6), poly([(11.5, 9), (15.5, 5.5), (14, 9.5), (15.5, 13)])))
    a.add(light(c), ellipse(6, 11.6, 4.4, 1.3) & ellipse(7, 9.5, 6.2, 3.6), False)
    a.add(WHITE, rect(3, 9, 1, 1), False)

@motif
def octopus(a):
    t = U(seg(5, 9, 2.5, 14.5, 1.6), seg(7, 9, 6, 15.5, 1.6), seg(9, 9, 10, 15.5, 1.6), seg(11, 9, 13.5, 14.5, 1.6))
    a.add(PURPLE, t)
    a.add(PURPLE, ellipse(8, 6, 4.8, 4.8))
    a.add(WHITE, U(rect(6, 6, 1, 1), rect(9, 6, 1, 1)), False)

@motif
def bug(a):
    c = '#C9B79C'
    a.add(dark(c), U(rect(4, 12, 1, 2), rect(7, 12, 1, 2), rect(10, 12, 1, 2), rect(13, 11, 1, 2)), False)
    a.add(c, U(ellipse(8.8, 9, 6, 3.5), disc(2.6, 9, 2)))
    a.add(dark(c), U(rect(6, 6, 1, 6), rect(9, 6, 1, 6), rect(12, 6, 1, 5)), False)
    a.add(DGRAY, rect(1, 8, 1, 1), False)

@motif
def fish(a):
    c = '#6F7FA0'
    a.add(GRAY, seg(5, 6, 4, 2.5, 1), False)
    a.add(YELLOW, disc(4, 1.6, 1.2))
    a.add(c, U(ellipse(8, 9, 5.4, 4), poly([(12, 9), (15.5, 5.5), (15.5, 12.5)])))
    a.add(WHITE, U(rect(5, 7, 1, 1), rect(3, 10, 1, 1), rect(4, 11, 1, 1)), False)

@motif
def amber(a):
    c = '#D9944A'
    a.add(c, U(disc(8, 10, 4.6), poly([(4.4, 8.6), (11.6, 8.6), (8, 1.5)])))
    a.add('#7A4A1E', U(rect(7, 10, 2, 1), rect(6, 9, 1, 1), rect(9, 11, 1, 1)), False)

@motif
def snowflake(a):
    c = '#DDEBF5'
    s = seg(8, 1.2, 8, 14.8, 1.2)
    for ang in (math.pi / 6, -math.pi / 6):
        s |= seg(8 - 6.8 * math.cos(ang), 8 - 6.8 * math.sin(ang), 8 + 6.8 * math.cos(ang), 8 + 6.8 * math.sin(ang), 1.2)
    for k in range(6):
        ang = k * math.pi / 3 + math.pi / 2
        bx, by = 8 + 4.6 * math.cos(ang), 8 + 4.6 * math.sin(ang)
        for d in (-1, 1):
            s |= seg(bx, by, bx + 2 * math.cos(ang + d * .9), by + 2 * math.sin(ang + d * .9), 1)
    a.add(c, s, False)

@motif
def signpost(a):
    a.add(BROWN, rect(7, 2, 2, 13))
    a.add(YELLOW, poly([(9, 3), (13, 3), (15.3, 5), (13, 7), (9, 7)]))
    a.add(WHITE, poly([(7, 8), (3, 8), (0.7, 10), (3, 12), (7, 12)]))

@motif
def bulb(a):
    a.add(YELLOW, U(disc(8, 6.4, 4.8), rect(6, 9, 4, 2)))
    a.add(GRAY, rect(6, 11, 4, 3))
    a.add(DGRAY, U(rect(6, 12, 4, 1), rect(7, 14, 2, 1)), False)
    a.add(WHITE, U(rect(5, 4, 1, 2), rect(6, 3, 1, 1)), False)

@motif
def calendar(a):
    a.add(WHITE, rect(2, 3, 12, 11))
    a.add(RED, rect(2, 3, 12, 3))
    a.add(DGRAY, U(rect(5, 2, 1, 2), rect(10, 2, 1, 2)), False)
    a.add(GRAY, U(*[rect(x, y, 2, 2) for x in (4, 7, 10) for y in (7, 10)]), False)
    a.add(RED, rect(10, 10, 2, 2), False)

@motif
def fridge(a):
    a.add(WHITE, rect(4, 1, 8, 14))
    a.add(GRAY, U(rect(4, 6, 8, 1), rect(10, 3, 1, 2), rect(10, 8, 1, 3)), False)

@motif
def washer(a):
    a.add(WHITE, rect(2, 1, 12, 14))
    a.add(GRAY, U(rect(3, 2, 4, 1), disc(11.5, 2.6, 1)), False)
    a.add(GRAY, ring(8, 9, 4.4, 1.1), False)
    a.add(BLUE, disc(8, 9, 3.3))

@motif
def monitor(a):
    a.add(DGRAY, rect(1, 2, 14, 10))
    a.add(WHITE, rect(2, 3, 12, 8), False)
    a.add(BLUE, U(rect(3, 5, 8, 1), rect(3, 7, 6, 1), rect(3, 9, 9, 1)), False)
    a.add(GRAY, U(rect(7, 12, 2, 2), rect(5, 14, 6, 1)))

@motif
def at(a):
    outer = ring(8, 8, 6.4, 1.6) - where(rect(0, 0, 16, 16), lambda x, y: x > 10 and 8.2 < y < 10.6)
    a.add(BLUE, U(outer, ring(8, 8, 2.8, 1.6), seg(10.6, 5.5, 10.6, 10, 1.5), seg(10.6, 10, 13, 10.4, 1.4)), False)

@motif
def floppy(a):
    a.add(NAVY, rect(2, 2, 12, 12) - rect(13, 2, 1, 1))
    a.add(GRAY, rect(5, 2, 6, 4))
    a.add(DGRAY, rect(9, 3, 1, 2), False)
    a.add(WHITE, rect(4, 8, 8, 5))

@motif
def key(a):
    a.add(GOLD, U(ring(4.5, 8, 3.3, 1.6), seg(7.5, 8, 14.5, 8, 1.6), rect(12, 9, 1, 2), rect(10, 9, 1, 2)))

@motif
def barcode(a):
    a.add(WHITE, rect(1, 3, 14, 10), False)
    a.add(DGRAY, U(*[rect(x, 4, w, 8) for x, w in [(2, 1), (4, 2), (7, 1), (9, 1), (11, 2), (14, 1)]]), False)


# ── paczka 7 (2026-12-30) ──
@motif
def stairs(a):
    a.add(GRAY, U(rect(1, 12, 14, 3), rect(5, 9, 10, 3), rect(8, 6, 7, 3), rect(11, 3, 4, 3)))
    a.add(GREEN, U(seg(2, 9, 7, 3, 1.3), seg(7.5, 2.5, 4.5, 2.5, 1.2), seg(7.5, 2.5, 7.5, 5.5, 1.2)), False)

@motif
def bread(a):
    a.add(SAND, U(ellipse(8, 5.8, 6.4, 3.8), rect(3, 6, 10, 8)))
    a.add('#F0DDB4', U(ellipse(8, 6.2, 4.8, 2.6), rect(4, 7, 8, 6)), False)
    a.add(BROWN, {(6, 7), (9, 9), (7, 11), (10, 6), (5, 9)}, False)

@motif
def salt(a):
    a.add(GRAY, ellipse(8, 4, 3.4, 2.6) - rect(0, 5, 16, 11))
    a.add(DGRAY, {(6, 3), (8, 2), (9, 3)}, False)
    a.add(ICE, poly([(4.6, 5), (11.4, 5), (13, 15), (3, 15)]))
    a.add(WHITE, poly([(4.2, 9), (11.8, 9), (12.6, 14.6), (3.4, 14.6)]), False)

@motif
def checklist(a):
    a.add(BROWN, rect(2, 2, 12, 14))
    a.add(WHITE, rect(3, 4, 10, 11))
    a.add(GRAY, rect(6, 1, 4, 3))
    a.add(GREEN, U(*[{(4, y + 1), (5, y + 2), (6, y)} for y in (4, 8, 11)]), False)
    a.add(GRAY, U(rect(8, 6, 4, 1), rect(8, 9, 4, 1), rect(8, 12, 4, 1)), False)

@motif
def handle(a):  # mosiężna klamka
    a.add(GOLD, rect(2, 2, 4, 12))
    a.add(YELLOW, U(rect(4, 5, 10, 3), rect(13, 5, 2, 4)))
    a.add(DBROWN, {(3, 11), (4, 11), (3, 12)}, False)

@motif
def jacket(a):
    a.add(BLUE, U(poly([(4, 3), (12, 3), (13, 15), (3, 15)]), seg(4, 5, 1.8, 11, 2.6), seg(12, 5, 14.2, 11, 2.6)))
    a.add(NAVY, U(ellipse(8, 3, 3, 2), rect(8, 4, 1, 11)), False)
    a.add(ICE, {(5, 7), (11, 8), (6, 11), (10, 12)}, False)

@motif
def dagger(a):
    a.add(GRAY, U(seg(6.5, 9.5, 13.5, 2.5, 2.4), {(14, 1)}))
    a.add(GOLD, seg(3.8, 7.8, 8.2, 12.2, 1.5))
    a.add(GOLD, U(seg(5, 11, 2.5, 13.5, 2), disc(2.2, 13.8, 1.3)))
    a.add(RED, {(4, 11), (3, 12)}, False)

@motif
def spray(a):
    a.add(BLUE, rect(6, 6, 7, 9))
    a.add(YELLOW, rect(6, 9, 7, 3), False)
    a.add(GRAY, rect(7, 4, 5, 2))
    a.add(RED, rect(8, 2, 3, 2))
    a.add(ICE, {(5, 2), (3, 1), (3, 3), (1, 0), (1, 2), (1, 4)}, False)

@motif
def asteroid(a):
    a.add(GRAY, U(ellipse(7, 9.5, 5.6, 4.8), disc(5, 7, 3)))
    a.add(DGRAY, U(disc(5, 9, 1.3), disc(8.5, 12, 1.1), {(7, 6)}), False)
    a.add(ORANGE, U({(11, 5), (12, 6), (13, 7), (11, 3), (14, 5)}, disc(11.3, 6.4, 1.2)), False)
    a.add(WHITE, seg(15, 1, 13, 3, 1.3), False)

@motif
def helicopter(a):
    a.add(GRAY, U(rect(1, 3, 14, 1), rect(3, 5, 10, 1)))
    a.add(DGRAY, rect(7, 2, 2, 6))
    a.add(SAND, rect(5, 7, 6, 4))
    a.add(DGRAY, U(seg(5.5, 11, 2.5, 14.5, 1.1), seg(10.5, 11, 13.5, 14.5, 1.1)), False)
    a.add(ORANGE, rect(1, 15, 14, 1), False)

@motif
def goldring(a):
    a.add(GOLD, ring(8, 9.8, 5.6, 1.9))
    a.add(ICE, poly([(5.4, 2.6), (6.8, 1), (9.2, 1), (10.6, 2.6), (8, 5.6)]))
    a.add(WHITE, {(13, 3), (2, 4)}, False)

@motif
def bird(a):
    a.add(WHITE, U(ellipse(8, 9, 4.6, 2), seg(8, 8, 2, 2.5, 2), seg(8.6, 8, 13.6, 2.5, 2), seg(4, 9.5, 0.8, 12, 1), seg(4, 10, 2, 14, 1)))
    a.add(DGRAY, U(ellipse(12.2, 8, 1.7, 1.2)), False)
    a.add(RED, {(14, 8), (15, 8)}, False)

@motif
def shark(a):
    a.add(NAVY, U(ellipse(8.4, 9, 6.6, 2.9), poly([(7, 7), (9.6, 2.4), (10.8, 7)]), poly([(3.4, 9), (0, 4.6), (0, 13.4)]), poly([(8, 11), (6.4, 15), (10.4, 11)])))
    a.add(WHITE, U(rect(8, 11, 5, 1), {(12, 8)}), False)

@motif
def notebook(a):
    a.add(WHITE, rect(2, 2, 10, 13))
    a.add(RED, rect(2, 2, 2, 13))
    a.add(GRAY, U(rect(5, 5, 6, 1), rect(5, 7, 5, 1), rect(5, 9, 4, 1)), False)
    a.add(YELLOW, seg(14, 5, 9, 12.5, 2))
    a.add(DGRAY, {(8, 13)}, False)

@motif
def plate(a):
    a.add(WHITE, disc(8, 9, 6.2))
    a.add(GRAY, ring(8, 9, 4, 1), False)
    a.add(BLUE, U(disc(12.8, 3.2, 2), disc(3, 3, 1.4), {(9, 1)}))

@motif
def microwave(a):
    a.add(GRAY, rect(1, 3, 14, 10))
    a.add(DGRAY, rect(2, 4, 9, 8), False)
    a.add(YELLOW, rect(3, 5, 7, 6), False)
    a.add(BROWN, rect(4, 8, 5, 2), False)
    a.add(GREEN, rect(12, 5, 2, 1), False)
    a.add(WHITE, U({(12, 7), (13, 7), (12, 9), (13, 9)}), False)
    a.add(DGRAY, U(rect(2, 13, 2, 1), rect(12, 13, 2, 1)), False)

@motif
def lavalamp(a):
    a.add(PURPLE, poly([(6.4, 2), (9.6, 2), (11.6, 11), (4.4, 11)]))
    a.add(ORANGE, U(disc(8, 8.8, 1.7), disc(7.4, 5.2, 1.1), {(8, 3)}), False)
    a.add(GRAY, U(rect(6, 1, 4, 1), poly([(4.4, 11), (11.6, 11), (10, 13), (6, 13)]), poly([(6, 13), (10, 13), (12, 16), (4, 16)])))


# ── „Twój rok” (2026-12-30): strony podsumowania biorą też motywy z ciekawostek ──
@motif
def fireworks(a):
    a.add(YELLOW, U(*[seg(5 + 1.6 * math.cos(t * math.pi / 4), 5 + 1.6 * math.sin(t * math.pi / 4), 5 + 4.6 * math.cos(t * math.pi / 4), 5 + 4.6 * math.sin(t * math.pi / 4), 1) for t in range(8)]), False)
    a.add(RED, U(*[seg(12 + 1 * math.cos(t * math.pi / 3), 9.5 + 1 * math.sin(t * math.pi / 3), 12 + 3.4 * math.cos(t * math.pi / 3), 9.5 + 3.4 * math.sin(t * math.pi / 3), 1) for t in range(6)]), False)
    a.add(CYAN, U({(5, 13), (4, 14), (6, 14), (5, 15), (12, 2), (11, 1), (13, 1), (12, 0)}), False)

@motif
def wallet(a):
    a.add(GREEN, rect(3, 2, 9, 5))
    a.add(BROWN, U(rect(1, 5, 14, 9), rect(2, 4, 12, 1)))
    a.add(DBROWN, rect(10, 8, 6, 3), False)
    a.add(GOLD, rect(11, 9, 1, 1), False)

@motif
def cart(a):
    a.add(GREEN, disc(8, 3.6, 2.2))
    a.add(ORANGE, disc(11.4, 4, 1.8))
    a.add(GRAY, U(poly([(4, 5), (15, 5), (13.4, 11), (5.4, 11)]), rect(1, 3, 3, 1), seg(3.5, 3.5, 5.4, 11.5, 1)))
    a.add(DGRAY, U(rect(6, 7, 7, 1), rect(6, 9, 7, 1)), False)
    a.add(DGRAY, U(rect(5, 13, 2, 2), rect(11, 13, 2, 2)), False)

@motif
def pump(a):
    a.add(RED, rect(2, 2, 8, 12))
    a.add(WHITE, rect(4, 4, 4, 3), False)
    a.add(DGRAY, U(rect(1, 14, 10, 1), rect(10, 8, 2, 1), rect(12, 5, 1, 7), rect(13, 11, 2, 1), rect(14, 4, 1, 8), rect(12, 3, 2, 1)), False)
    a.add(YELLOW, U(disc(6, 10.6, 1.4), {(5, 8)}), False)

@motif
def candy(a):
    a.add(PINK, U(poly([(0, 4), (4, 7), (0, 12)]), poly([(16, 4), (12, 7), (16, 12)])))
    a.add(RED, disc(8, 8, 4.4))
    a.add(WHITE, U(seg(6, 11, 10, 5, 1.2)), False)

@motif
def house(a):
    a.add(SAND, rect(3, 7, 10, 8))
    a.add(RED, poly([(8, 0.6), (15.6, 8), (0.4, 8)]))
    a.add(DGRAY, rect(12, 2, 2, 3), False)
    a.add(DBROWN, rect(7, 10, 3, 5), False)
    a.add(ICE, rect(4, 10, 2, 2), False)

@motif
def briefcase(a):
    a.add(DGRAY, U(rect(5, 2, 6, 1), rect(5, 3, 1, 2), rect(10, 3, 1, 2)), False)
    a.add(BROWN, rect(1, 5, 14, 9))
    a.add(DBROWN, rect(1, 9, 14, 1), False)
    a.add(GOLD, rect(7, 8, 2, 3), False)

@motif
def trophy(a):
    a.add(GOLD, U(ring(4, 4.6, 2.8, 1), ring(12, 4.6, 2.8, 1)), False)
    a.add(YELLOW, U(rect(4, 1, 8, 4), ellipse(8, 5, 4, 4.4) - rect(0, 0, 16, 2)))
    a.add(GOLD, rect(7, 9, 2, 3), False)
    a.add(BROWN, U(rect(5, 12, 6, 1), rect(4, 13, 8, 2)))

@motif
def shopbag(a):
    a.add(DGRAY, ring(8, 4.6, 3.2, 1) - rect(0, 6, 16, 10), False)
    a.add(BLUE, poly([(3, 5), (13, 5), (14.4, 15), (1.6, 15)]))
    a.add(WHITE, U(rect(5, 6, 1, 1), rect(10, 6, 1, 1), seg(6, 10, 7.6, 11.6, 1), seg(7.6, 11.6, 10.6, 8.6, 1)), False)


@motif
def leg(a):
    a.add(NAVY, U(rect(6, 1, 5, 8), rect(6, 9, 4, 2)))
    a.add(SAND, rect(6, 11, 3, 2))
    a.add(RED, U(rect(5, 13, 7, 2), rect(5, 12, 1, 1)))

@motif
def burger(a):
    a.add(SAND, U(rect(4, 2, 8, 1), rect(2, 3, 12, 3)))
    a.add(WHITE, U(rect(5, 3, 1, 1), rect(8, 4, 1, 1), rect(11, 3, 1, 1)), False)
    a.add(GREEN, U(rect(1, 6, 14, 1), {(3, 7), (7, 7), (11, 7)}), False)
    a.add(DBROWN, rect(2, 8, 12, 2))
    a.add(YELLOW, U(rect(2, 7, 1, 1), rect(4, 7, 3, 1), rect(8, 7, 3, 1), rect(12, 7, 2, 1), {(5, 8), (9, 8)}), False)
    a.add(SAND, U(rect(2, 10, 12, 2), rect(3, 12, 10, 1)))

@motif
def lemon(a):
    a.add(YELLOW, U(ellipse(8, 9, 5.6, 4.6), rect(1, 8, 2, 2), rect(13, 8, 2, 2)))
    a.add(GREEN, U(rect(8, 2, 1, 3), poly([(9, 3), (13, 1), (12, 4), (9, 5)])))
    a.add('#F6E7B5', U(rect(5, 7, 2, 1), rect(4, 8, 1, 1)), False)

@motif
def glove(a):
    a.add(CYAN, U(rect(4, 3, 2, 6), rect(6, 1, 2, 8), rect(8, 1, 2, 8), rect(10, 3, 2, 6), rect(4, 7, 8, 5), rect(12, 7, 2, 3), rect(5, 12, 6, 1)))
    a.add(NAVY, U({(5, y) for y in range(4, 7)}, {(7, y) for y in range(2, 7)}, {(9, y) for y in range(2, 7)}), False)
    a.add(ICE, rect(4, 13, 8, 2))

@motif
def pencil(a):
    a.add(YELLOW, seg(5, 11, 12, 4, 3.6))
    a.add(PINK, seg(12.4, 3.6, 13.2, 2.8, 3.6))
    a.add(SAND, poly([(1.5, 14.5), (3.2, 9.6), (6.4, 12.8)]))
    a.add(DGRAY, rect(1, 13, 2, 2), False)

@motif
def billiard(a):
    a.add(DGRAY, disc(8, 8, 7), 'edge')
    a.add(WHITE, disc(8, 7.5, 3.6), False)
    a.add('#2B2725', bmp(6, 5, ['####', '#..#', '####', '#..#', '####']), False)

@motif
def geyser(a):
    a.add(ICE, where(disc(8, 15, 7.4), lambda x, y: y > 9))
    a.add(BLUE, U(seg(8, 10, 8, 2, 1.6), seg(7, 10, 4, 3, 1), seg(9, 10, 12, 3, 1), {(3, 1), (12, 1), (8, 0), (6, 2), (10, 1)}), False)
    a.add(CYAN, U(rect(4, 12, 3, 1), rect(9, 13, 3, 1)), False)

@motif
def comet(a):
    a.add(CYAN, poly([(15.5, .5), (3.2, 7.2), (8.8, 12.8)]), False)
    a.add(ICE, poly([(13, 3), (4.4, 8.4), (7.6, 11.6)]), False)
    a.add(GRAY, disc(5, 11, 3.6))
    a.add(DGRAY, U(rect(4, 10, 1, 1), rect(5, 12, 2, 1)), False)
    a.add(WHITE, U({(2, 3), (13, 12), (11, 14)}), False)

@motif
def elephant(a):
    a.add(GRAY, U(ellipse(10, 7.5, 5, 4), rect(6, 10, 2, 5), rect(12, 10, 2, 5), disc(5, 6, 3.4), rect(1, 6, 2, 7), rect(2, 12, 2, 1), {(15, 8), (15, 9)}), 'edge')
    a.add('#8E8782', U(rect(6, 4, 3, 4), rect(7, 8, 1, 1)), False)
    a.add(WHITE, U(rect(3, 9, 1, 2)), False)
    a.add('#2B2725', {(3, 5)}, False)

@motif
def drill(a):
    a.add(ORANGE, U(seg(8, .5, 4, 9, 1), seg(8, .5, 12, 9, 1), rect(6, 4, 4, 1), rect(5, 7, 6, 1)), False)
    a.add(GREEN, rect(1, 9, 14, 1), False)
    a.add(BROWN, rect(1, 10, 14, 3), False)
    a.add(DBROWN, rect(1, 13, 14, 3), False)
    a.add(GRAY, rect(7, 2, 2, 12))
    a.add(WHITE, rect(7, 14, 2, 1), False)

@motif
def bison(a):
    a.add(BROWN, U(ellipse(6, 6.5, 5, 4), ellipse(11, 8, 4, 3.4), rect(4, 10, 2, 5), rect(12, 10, 2, 5), {(15, 8), (15, 9)}), 'edge')
    a.add(DBROWN, U(ellipse(3.6, 8.5, 3, 3.4), rect(2, 11, 3, 2)), 'edge')
    a.add(WHITE, U({(1, 4), (5, 4)}, rect(1, 5, 1, 1), rect(5, 5, 1, 1)), False)
    a.add('#2B2725', {(2, 8), (4, 8)}, False)

@motif
def headphones(a):
    a.add(PURPLE, where(ring(8, 8, 6.6, 1.6), lambda x, y: y < 9), False)
    a.add(DGRAY, U(rect(1, 8, 3, 6), rect(12, 8, 3, 6)))
    a.add(PURPLE, U(rect(4, 9, 1, 4), rect(11, 9, 1, 4)), False)

@motif
def pizza(a):
    a.add(BROWN, poly([(1, 2), (15, 2), (15, 5), (1, 5)]))
    a.add(YELLOW, poly([(2, 5), (14, 5), (8, 15.5)]))
    a.add(RED, U(disc(5.6, 7, 1.3), disc(10, 6.8, 1.3), disc(8, 10.6, 1.3)), False)
    a.add(GREEN, U({(7, 8), (9, 9), (8, 5)}), False)


@motif
def bubblewrap(a):
    a.add(BLUE, rect(1, 1, 13, 13), False)
    for y in range(3):
        for x in range(3):
            a.add(ICE, rect(2 + x * 4, 2 + y * 4, 3, 3), False)
            a.add(WHITE, rect(2 + x * 4, 2 + y * 4, 1, 1), False)
    a.cut(U(rect(12, 12, 2, 2), {(11, 13), (13, 11)}))


# działy „Przypadki medyczne” i „Łatwo przeoczyć” (2026-12-31)
@motif
def skull(a):
    a.add(WHITE, U(disc(8, 6.5, 5.6), rect(5, 11, 6, 3)), 'edge')
    a.add('#2B2725', U(rect(4, 6, 3, 3), rect(9, 6, 3, 3), rect(7, 10, 2, 1), rect(6, 13, 1, 1), rect(9, 13, 1, 1)), False)

@motif
def eye(a):
    a.add(WHITE, ellipse(8, 8, 7.2, 4.4), 'edge')
    a.add(BLUE, disc(8, 8, 3.2), 'edge')
    a.add('#2B2725', rect(7, 7, 2, 2), False)
    a.add(WHITE, {(9, 6)}, False)

@motif
def scalpel(a):
    a.add(GRAY, seg(8, 8, 13, 3, 2.6))
    a.add(ICE, poly([(1, 15), (8.4, 5.6), (10.4, 7.6), (5, 13)]))

@motif
def bat(a):
    a.add(PURPLE, U(poly([(8, 6), (0, 3), (1, 10), (4, 8.5), (8, 12)]), poly([(8, 6), (16, 3), (15, 10), (12, 8.5), (8, 12)])))
    a.add('#6B5B95', U(rect(6, 5, 4, 7), {(6, 4), (9, 4)}), False)
    a.add(WHITE, {(6, 6), (9, 6)}, False)

@motif
def plane(a):
    a.add(WHITE, seg(3, 13, 13, 3, 3))
    a.add(BLUE, U(poly([(6, 7), (1, 3), (4, 2.4), (10, 5)]), poly([(9, 10), (13, 15), (13.6, 12), (11, 6)]), poly([(3, 13), (1, 10), (3, 10), (5, 12)])))

@motif
def atom(a):
    a.add(CYAN, U(where(ellipse(8, 8, 7.4, 3.2), lambda x, y: ((x - 8) / 6.2) ** 2 + ((y - 8) / 2.1) ** 2 > 1), where(ellipse(8, 8, 3.2, 7.4), lambda x, y: ((x - 8) / 2.1) ** 2 + ((y - 8) / 6.2) ** 2 > 1)), False)
    a.add(RED, rect(7, 7, 2, 2), False)
    a.add(YELLOW, U({(1, 7), (14, 8), (8, 1)}), False)

@motif
def kidneys(a):
    a.add(RED, U(ellipse(4.6, 7, 3, 4.6), ellipse(11.4, 7, 3, 4.6)) - U(rect(6, 6, 2, 2), rect(8, 6, 2, 2)))
    a.add(PINK, U(rect(6, 7, 1, 4), rect(9, 7, 1, 4), rect(6, 11, 1, 3), rect(9, 11, 1, 3)), False)

@motif
def tooth(a):
    a.add(WHITE, U(rect(3, 2, 10, 7), rect(4, 1, 3, 1), rect(9, 1, 3, 1), rect(4, 9, 3, 5), rect(9, 9, 3, 5)), 'edge')
    a.add(ICE, rect(5, 3, 2, 2), False)

@motif
def thermo(a):
    a.add(WHITE, U(rect(6, 1, 4, 10), disc(8, 12, 3.2)), 'edge')
    a.add(RED, U(rect(7, 5, 2, 7), disc(8, 12, 2)), False)
    a.add(GRAY, U({(11, 3), (11, 5), (11, 7)}), False)

@motif
def blood(a):
    a.add(RED, U(disc(8, 10, 4.8), poly([(8, 0.5), (12.2, 8), (3.8, 8)])), 'edge')
    a.add(WHITE, U({(6, 9), (5, 10), (5, 11)}), False)

@motif
def bolt(a):
    a.add(YELLOW, poly([(9.5, 0), (3, 9), (7.4, 9), (5.5, 16), (13, 6), (8.6, 6), (11.5, 0)]))

@motif
def detector(a):
    a.add(WHITE, disc(8, 7, 5.8), 'edge')
    a.add(GRAY, U(rect(6, 4, 4, 1), rect(5, 6, 6, 1), rect(6, 8, 4, 1)), False)
    a.add(RED, rect(7, 10, 2, 1), False)
    a.add(ORANGE, U(seg(2, 15, 4, 13.6, 1), seg(14, 15, 12, 13.6, 1), rect(7, 14, 2, 1)), False)

@motif
def grapefruit(a):
    a.add(ORANGE, disc(8, 8, 7), 'edge')
    a.add('#F6E7D5', disc(8, 8, 5.6), False)
    a.add(RED, where(disc(8, 8, 4.8), lambda x, y: abs(x - 8) > .8 and abs(y - 8) > .8), False)

@motif
def car(a):
    a.add(RED, U(rect(1, 8, 14, 4), poly([(3, 8), (5, 4), (11, 4), (13, 8)])), 'edge')
    a.add(ICE, U(rect(5, 5, 2, 3), rect(8, 5, 3, 3)), False)
    a.add(DGRAY, U(disc(4.5, 12.5, 1.9), disc(11.5, 12.5, 1.9)), False)
    a.add(YELLOW, rect(14, 9, 1, 1), False)

@motif
def stomach(a):
    a.add(PINK, U(rect(8, 0, 2, 5), ellipse(9, 8.4, 4.4, 4.6), ellipse(5.4, 11.4, 3.4, 2.8), rect(1, 10, 2, 5)), 'edge')
    a.add(RED, U(rect(8, 6, 1, 4), rect(10, 6, 1, 4)), False)

@motif
def lifebuoy(a):
    a.add(WHITE, disc(8, 8, 7) - disc(8, 8, 3), 'edge')
    a.add(RED, where(disc(8, 8, 7) - disc(8, 8, 3), lambda x, y: abs(abs(x - 8) - abs(y - 8)) < 1.8), False)

@motif
def tick(a):
    a.add(DBROWN, U(ellipse(8, 9.5, 4, 4.6), rect(7, 3, 2, 2)), 'edge')
    a.add(DGRAY, U(seg(4.5, 7, 1, 4, 1), seg(4, 10, .5, 10, 1), seg(4.6, 12, 2, 15, 1), seg(11.5, 7, 15, 4, 1), seg(12, 10, 15.5, 10, 1), seg(11.4, 12, 14, 15, 1), {(6, 2), (9, 2)}), False)
    a.add(BROWN, rect(6, 6, 4, 2), False)

@motif
def baby(a):
    a.add('#F2D3B0', disc(8, 7.5, 5.8), 'edge')
    a.add(BROWN, U({(8, 1), (9, 2), (7, 2)}), False)
    a.add('#4A3B2E', U({(5, 7), (10, 7)}, rect(7, 10, 2, 1)), False)
    a.add(PINK, U({(4, 9), (11, 9)}), False)
    a.add(BLUE, rect(4, 13, 8, 3))

@motif
def dog(a):
    a.add(SAND, U(rect(4, 4, 8, 8), rect(5, 12, 6, 2)), 'edge')
    a.add(BROWN, U(rect(2, 3, 2, 6), rect(12, 3, 2, 6)))
    a.add('#2B2725', U({(6, 7), (9, 7)}, rect(7, 9, 2, 1)), False)
    a.add(PINK, rect(7, 11, 2, 2), False)

@motif
def nose(a):
    a.add('#F2D3B0', U(poly([(8, 1), (11, 9), (13, 12), (3, 12), (5, 9)]), rect(3, 11, 10, 2)), 'edge')
    a.add(DBROWN, U(rect(5, 12, 2, 1), rect(9, 12, 2, 1)), False)
    a.add(CYAN, U({(12, 14), (4, 14)}), False)

@motif
def liver(a):
    a.add('#B5654A', U(ellipse(6.5, 7.5, 6, 4.6), poly([(8, 3.4), (15.4, 4.4), (9, 11)])), 'edge')
    a.add(GREEN, ellipse(6.4, 12.4, 1.4, 2), False)

@motif
def bee(a):
    a.add(ICE, U(ellipse(6, 4.4, 2, 3), ellipse(10, 4.4, 2, 3)), False)
    a.add(YELLOW, ellipse(8, 9.4, 6, 3.8), 'edge')
    a.add('#2B2725', U(rect(5, 6, 1, 7), rect(8, 6, 1, 7), rect(11, 7, 1, 5), {(3, 8), (14, 9)}), False)

@motif
def mirror(a):
    a.add(BROWN, U(ellipse(8, 6, 5.6, 6), rect(7, 11, 2, 5)))
    a.add(ICE, ellipse(8, 6, 4.2, 4.6), False)
    a.add(WHITE, U(seg(6, 7, 9, 4, 1), seg(8, 8, 10, 6, 1)), False)


# zapas na paczki 11+ (2026-12-31)
@motif
def frog(a):
    a.add(GREEN, U(ellipse(8, 10, 6.6, 4.4), disc(4.4, 5.4, 2.2), disc(11.6, 5.4, 2.2)), 'edge')
    a.add(WHITE, U(rect(4, 5, 2, 2), rect(10, 5, 2, 2)), False)
    a.add('#2B2725', U({(5, 6), (10, 6)}, rect(5, 10, 6, 1), {(4, 9), (11, 9)}), False)

@motif
def feather(a):
    a.add(CYAN, poly([(14, 1), (13, 8), (6, 13), (4, 11), (7, 4)]), 'edge')
    a.add(WHITE, seg(2, 15, 12, 4, 1), False)

@motif
def lego(a):
    a.add(RED, rect(1, 6, 14, 8), 'edge')
    a.add(RED, U(rect(2, 3, 3, 3), rect(7, 3, 3, 3), rect(12, 3, 3, 3)) - rect(15, 0, 1, 16), 'edge')

@motif
def match(a):
    a.add(SAND, seg(8, 7, 8, 16, 2))
    a.add(ORANGE, U(ellipse(8, 5, 3, 4.6), poly([(8, 0), (10, 4), (6, 4)])), 'edge')
    a.add(YELLOW, ellipse(8, 6.4, 1.5, 2.4), False)

@motif
def cigarette(a):
    a.add(WHITE, rect(4, 9, 10, 3))
    a.add(ORANGE, rect(0, 9, 4, 3))
    a.add(RED, rect(14, 9, 2, 3), False)
    a.add(GRAY, U({(14, 7), (13, 6), (13, 5), (14, 4), (14, 3), (13, 2)}), False)

@motif
def wine(a):
    a.add(ICE, U(rect(3, 1, 10, 6), rect(4, 7, 8, 1), rect(6, 8, 4, 1)), 'edge')
    a.add(RED, U(rect(4, 4, 8, 3), rect(5, 7, 6, 1)), False)
    a.add(ICE, U(rect(7, 9, 2, 5), rect(4, 14, 8, 1)), False)

@motif
def ship(a):
    a.add(BROWN, poly([(0, 10), (16, 10), (13, 15), (3, 15)]), 'edge')
    a.add(WHITE, U(poly([(7, 1), (7, 9), (1, 9)]), poly([(9, 2), (14, 9), (9, 9)])), 'edge')
    a.add(DBROWN, rect(7, 1, 1, 9), False)

@motif
def cat(a):
    a.add(ORANGE, U(ellipse(8, 9.4, 6.2, 5.4), poly([(2, 1), (7, 5), (2, 9)]), poly([(14, 1), (9, 5), (14, 9)])), 'edge')
    a.add('#2B2725', U({(5, 8), (10, 8)}, rect(7, 11, 2, 1)), False)
    a.add(WHITE, U(rect(0, 10, 3, 1), rect(13, 10, 3, 1), rect(6, 12, 4, 2)), False)

@motif
def magnet(a):
    a.add(RED, U(ring(8, 9, 6.6, 2.6)) - rect(0, 9, 16, 8), 'edge')
    a.add(RED, U(rect(1, 9, 5, 3), rect(10, 9, 5, 3)), 'edge')
    a.add(WHITE, U(rect(1, 12, 5, 3), rect(10, 12, 5, 3)), 'edge')

@motif
def candle(a):
    a.add(WHITE, rect(5, 7, 6, 9), 'edge')
    a.add(DBROWN, rect(8, 5, 1, 2), False)
    a.add(ORANGE, ellipse(8.4, 3, 2, 3), 'edge')
    a.add(YELLOW, rect(8, 3, 1, 2), False)

@motif
def egg(a):
    a.add('#F6E7D5', U(ellipse(8, 9, 5, 6.4)), 'edge')
    a.add(WHITE, {(6, 5), (5, 6), (5, 7)}, False)

@motif
def banana(a):
    a.add(YELLOW, disc(6, 5, 9.4) - disc(4.4, 1.4, 9), 'edge')
    a.add(DBROWN, U({(14, 1), (14, 2)}, rect(1, 12, 1, 2)), False)

@motif
def snake(a):
    a.add(GREEN, U(rect(2, 12, 12, 3), rect(11, 8, 3, 4), rect(3, 8, 9, 3), rect(3, 4, 3, 5), rect(3, 2, 7, 3)), 'edge')
    a.add('#2B2725', {(8, 3)}, False)
    a.add(RED, rect(10, 4, 3, 1), False)

@motif
def book(a):
    a.add(BLUE, rect(2, 1, 12, 14), 'edge')
    a.add(WHITE, U(rect(3, 13, 11, 1), rect(5, 4, 6, 1), rect(5, 6, 4, 1)), False)

@motif
def tv(a):
    a.add(BROWN, rect(1, 4, 14, 10), 'edge')
    a.add(ICE, rect(3, 6, 8, 6), False)
    a.add(YELLOW, U({(13, 7), (13, 9)}), False)
    a.add(GRAY, U(seg(8, 3.6, 4.6, .6, 1), seg(8, 3.6, 11.4, .6, 1), rect(3, 14, 2, 1), rect(11, 14, 2, 1)), False)

@motif
def camera(a):
    a.add(GRAY, U(rect(1, 4, 14, 10), rect(5, 2, 6, 2)), 'edge')
    a.add(ICE, disc(8, 9, 3.4), 'edge')
    a.add('#2B2725', disc(8, 9, 1.6), False)
    a.add(RED, {(13, 6)}, False)

@motif
def crown(a):
    a.add(YELLOW, U(rect(2, 10, 12, 4), poly([(2, 10), (1, 3), (6, 10)]), poly([(4, 10), (8, 1.4), (12, 10)]), poly([(14, 10), (15, 3), (10, 10)])), 'edge')
    a.add(RED, U({(4, 12), (11, 12)}, rect(7, 11, 2, 2)), False)

@motif
def radio(a):
    a.add(BROWN, rect(1, 5, 14, 9), 'edge')
    a.add(ICE, disc(5, 9.6, 2.8), False)
    a.add(YELLOW, U(rect(10, 7, 4, 1), {(10, 11), (13, 11)}), False)
    a.add(GRAY, seg(3, 4.6, 12, .6, 1), False)

@motif
def leaf(a):
    a.add(GREEN, poly([(2, 13), (2, 7), (6, 3), (14, 1), (13, 9), (8, 13.4)]), 'edge')
    a.add(MINT, seg(3, 13, 11.6, 4, 1), False)
    a.add(BROWN, {(1, 14), (2, 13)}, False)

@motif
def cow(a):
    a.add(WHITE, U(ellipse(8, 7, 4.6, 5.4), rect(1, 4, 3, 2), rect(12, 4, 3, 2)), 'edge')
    a.add(DGRAY, U(ellipse(5.4, 4.6, 2, 2.6), {(10, 6), (6, 7), (1, 4), (14, 4)}), False)
    a.add(PINK, ellipse(8, 12, 4, 2.8), 'edge')
    a.add(DGRAY, {(6, 12), (9, 12)}, False)
    a.add(SAND, {(4, 1), (4, 2), (11, 1), (11, 2)}, False)

@motif
def tap(a):
    a.add(GRAY, U(rect(1, 5, 10, 3), rect(9, 5, 4, 6), rect(5, 2, 2, 3), rect(3, 1, 6, 1)), 'edge')
    a.add(BLUE, U(rect(10, 12, 2, 1), rect(10, 14, 2, 2)), False)

@motif
def ringplanet(a):
    a.add(CYAN, disc(8, 8, 4.6), 'edge')
    a.add(ICE, U(seg(6, 1, 10, 15, 1)) - disc(7.4, 7, 3), False)

@motif
def galaxy(a):
    a.add(PURPLE, U(ellipse(8, 8, 7.4, 3.6), seg(2, 4, 8, 7, 2), seg(14, 12, 8, 9, 2)), 'edge')
    a.add(BLUE, ellipse(8, 8, 4.4, 2.2), False)
    a.add(YELLOW, disc(8, 8, 1.6), False)
    a.add(WHITE, {(2, 11), (13, 3), (6, 2), (11, 14)}, False)

@motif
def dish(a):
    a.add(GRAY, poly([(2, 2), (4, 10), (12, 12)]), 'edge')
    a.add(WHITE, seg(6, 7, 12, 3, 1), False)
    a.add(RED, {(12, 2), (12, 3), (13, 2)}, False)
    a.add(DGRAY, U(seg(7, 10, 7, 14, 2), rect(4, 14, 7, 1)), False)

@motif
def astronaut(a):
    a.add(WHITE, U(disc(8, 6, 5), rect(3, 10, 10, 5)), 'edge')
    a.add(NAVY, ellipse(8, 6.4, 3.4, 2.8), False)
    a.add(ICE, {(6, 5), (6, 6), (7, 5)}, False)
    a.add(RED, {(5, 13)}, False)
    a.add(BLUE, rect(8, 12, 3, 2), False)

@motif
def shrimp(a):
    a.add(ORANGE, ring(8, 8, 6, 3) - rect(2, 9, 5, 7), 'edge')
    a.add(RED, U(rect(9, 12, 2, 3), {(12, 14), (11, 15)}, seg(3, 7, .6, 12, 1), seg(5, 6, 1, 1.6, 1)), False)
    a.add('#2B2725', {(4, 5)}, False)

@motif
def turtle(a):
    a.add(MINT, U(disc(13, 8, 2), rect(3, 11, 2, 3), rect(9, 11, 2, 3)), 'edge')
    a.add(GREEN, ellipse(7, 11, 6, 7.4) - rect(0, 12, 16, 4), 'edge')
    a.add(MINT, U({(5, 7), (8, 7), (4, 10), (7, 10), (10, 10)}), False)
    a.add('#2B2725', {(13, 7)}, False)

@motif
def penguin(a):
    a.add(NAVY, U(ellipse(8, 9, 5, 6), disc(8, 4, 3.4)), 'edge')
    a.add(WHITE, U(ellipse(8, 10.4, 3, 4), {(6, 3), (9, 3)}), False)
    a.add(ORANGE, U(rect(7, 5, 2, 1), rect(5, 15, 2, 1), rect(9, 15, 2, 1)), False)

@motif
def cactus(a):
    a.add(GREEN, U(rect(6, 1, 4, 13), rect(2, 5, 2, 5), rect(2, 8, 5, 2), rect(12, 3, 2, 6), rect(9, 7, 5, 2)), 'edge')
    a.add(MINT, {(7, 3), (8, 6), (7, 9), (8, 12), (2, 6), (13, 5)}, False)
    a.add(SAND, rect(1, 14, 14, 2), 'edge')

@motif
def bamboo(a):
    a.add(GREEN, U(rect(3, 1, 3, 15), rect(9, 0, 3, 16)), 'edge')
    a.add('#4E8A60', U(rect(3, 5, 3, 1), rect(3, 10, 3, 1), rect(9, 3, 3, 1), rect(9, 8, 3, 1), rect(9, 13, 3, 1)), False)
    a.add(MINT, U(seg(12, 6, 15, 4, 1), seg(6, 8, 8, 6, 1), seg(0, 5, 3, 7, 1)), False)

@motif
def sword(a):
    a.add(ICE, seg(5.4, 10.6, 14.4, 1.6, 2), 'edge')
    a.add(GOLD, seg(2.6, 8, 8, 13.4, 1.6), False)
    a.add(BROWN, seg(4.6, 11.4, 1.6, 14.4, 2), False)

@motif
def cup(a):
    a.add(WHITE, U(poly([(2, 4), (12, 4), (11, 12), (3, 12)]), ring(12, 7.4, 3, 1.2) - rect(0, 0, 11, 16), rect(1, 13, 12, 1)), 'edge')
    a.add(BLUE, U({(4, 7), (6, 7), (8, 7), (5, 8), (7, 8), (9, 8), (4, 9), (6, 9), (8, 9)}), False)

@motif
def stocking(a):
    a.add(PINK, U(rect(6, 1, 5, 10), ellipse(6.6, 12, 5, 2.8)), 'edge')
    a.add(RED, U(rect(6, 1, 5, 2), ellipse(3, 12.4, 1.8, 1.8)), False)

@motif
def bridge(a):
    a.add(RED, U(rect(3, 2, 2, 12), rect(11, 2, 2, 12), rect(0, 9, 16, 2)), 'edge')
    a.add(GRAY, U(seg(4, 2.5, 8, 7.5, 1), seg(12, 2.5, 8, 7.5, 1), seg(4, 2.5, 0, 7, 1), seg(12, 2.5, 16, 7, 1)), False)
    a.add(BLUE, rect(0, 14, 16, 2), False)

@motif
def gamepad(a):
    a.add(GRAY, U(rect(3, 4, 10, 6), disc(3.6, 9, 3.4), disc(12.4, 9, 3.4)), 'edge')
    a.add('#2B2725', U(rect(3, 7, 3, 1), rect(4, 6, 1, 3)), False)
    a.add(RED, {(11, 8)}, False)
    a.add(YELLOW, {(12, 6)}, False)

@motif
def keyboard(a):
    a.add(GRAY, rect(0, 4, 16, 9), 'edge')
    a.add('#2B2725', U({(x, 6) for x in range(2, 14, 2)}, {(x, 8) for x in range(3, 14, 2)}, rect(4, 10, 8, 1)), False)

@motif
def gear(a):
    a.add(GRAY, U(disc(8, 8, 5.2), rect(7, 0, 2, 16), rect(0, 7, 16, 2), seg(3, 3, 13, 13, 2), seg(13, 3, 3, 13, 2)), 'edge')
    a.add('#2B2725', disc(8, 8, 2), False)

@motif
def balloon(a):
    a.add(RED, ellipse(8, 6, 5, 6), 'edge')
    a.add(WHITE, {(5, 4), (6, 3)}, False)
    a.add(GRAY, U({(8, 12), (7, 13), (8, 14), (7, 15)}), False)

@motif
def tornado(a):
    a.add(GRAY, U(rect(1, 1, 14, 2), rect(3, 4, 11, 2), rect(4, 7, 8, 2), rect(6, 10, 5, 2), rect(6, 13, 2, 2)), 'edge')
    a.add(ICE, U(rect(2, 1, 5, 1), rect(4, 4, 3, 1), rect(5, 7, 2, 1)), False)

@motif
def horse(a):
    a.add(BROWN, U(poly([(7, 1), (12, 3), (15, 8), (13, 10), (10, 8), (10, 15), (3, 15), (4, 7)])), 'edge')
    a.add(DBROWN, U(seg(6, 2, 3, 9, 2)), False)
    a.add('#2B2725', {(10, 4)}, False)

@motif
def potato(a):
    a.add(SAND, ellipse(8, 8.4, 6.8, 5.4), 'edge')
    a.add(BROWN, {(5, 7), (9, 6), (11, 9), (7, 11), (4, 10)}, False)

@motif
def flag(a):
    a.add(WHITE, rect(4, 2, 10, 4), 'edge')
    a.add(RED, rect(4, 6, 10, 4), 'edge')
    a.add(BROWN, rect(2, 1, 2, 15), False)

@motif
def lizard(a):
    a.add(PINK, U(ellipse(5, 6, 4, 3.4), poly([(6, 4), (11, 6), (15, 12), (14, 14), (9, 10), (5, 9)]), rect(4, 9, 2, 3), rect(8, 10, 2, 3)), 'edge')
    a.add(RED, U(seg(1, 3, 0, 1, 1), seg(8, 3, 9.6, .6, 1), {(0, 4), (10, 4)}), False)
    a.add('#2B2725', {(3, 5), (6, 5)}, False)

@motif
def tower(a):
    a.add(BROWN, U(poly([(7, 1), (9, 1), (10, 8), (14, 15), (10.6, 15), (8, 11.4), (5.4, 15), (2, 15), (6, 8)]), rect(5, 7, 6, 1), rect(7, 0, 2, 2)), 'edge')
    a.add(SAND, rect(4, 11, 8, 1), False)

@motif
def spade(a):
    a.add(BROWN, U(seg(12, 2, 7, 8, 1.6), seg(10.4, 1, 14, 4.4, 1.6)), 'edge')
    a.add(GRAY, poly([(8.6, 5.4), (11, 9), (6, 14), (1.4, 14.8), (2, 10)]), 'edge')

@motif
def coin(a):
    a.add(GOLD, disc(8, 8, 6), 'edge')
    a.add(YELLOW, disc(8, 8, 4.2))
    a.add(BROWN, seg(8, 6, 8, 10, 1.4))

@motif
def corn(a):
    a.add(YELLOW, U(disc(8, 5, 3), disc(8, 8, 3.2), disc(8, 10.5, 2.8)), 'edge')
    a.add(GOLD, {(7, 4), (9, 4), (6, 6), (8, 6), (10, 6), (7, 8), (9, 8), (8, 10)}, False)
    a.add(GREEN, U(poly([(2.6, 6), (7.4, 14.6), (4.4, 14)]), poly([(13.4, 6), (8.6, 14.6), (11.6, 14)])), 'edge')

@motif
def jelly(a):
    a.add(ICE, U(seg(5, 8, 4, 14, 1), seg(8, 8, 8.4, 14.6, 1), seg(11, 8, 12, 14, 1)))
    a.add(PINK, {p for p in disc(8, 7, 6) if p[1] <= 8}, 'edge')
    a.add(WHITE, {(5, 4), (6, 3)}, False)

@motif
def mole(a):
    a.add(PINK, U(disc(6, 9.5, 4.4), disc(10.6, 8.6, 3.4), seg(1, 11, 3, 11, 1), seg(4, 13, 4, 14.4, 1.4), seg(9, 12, 9, 14.4, 1.4)), 'edge')
    a.add(WHITE, seg(13.6, 10, 14.4, 11.6, 1.2))
    a.add(DBROWN, {(12, 7)}, False)


def build():
    out = {}
    for name, fn in M.items():
        a = Art()
        fn(a)
        out[name] = a.render()
    return out


def preview(art, path):
    from PIL import Image, ImageDraw
    S, cols = 8, 10
    names = list(art)
    rows = (len(names) + cols - 1) // cols
    cw, ch = N * S + 24, N * S + 40
    img = Image.new('RGB', (cols * cw, rows * ch), '#171717')
    d = ImageDraw.Draw(img)
    for i, n in enumerate(names):
        ox, oy = (i % cols) * cw + 12, (i // cols) * ch + 8
        a = art[n]
        for y, r in enumerate(a['rows']):
            for x, c in enumerate(r):
                if c != '.':
                    d.rectangle([ox + x * S, oy + y * S, ox + (x + 1) * S - 1, oy + (y + 1) * S - 1], fill=a['pal'][c])
        d.text((ox, oy + N * S + 6), n, fill='#A8A29E')
    img.save(path)


if __name__ == '__main__':
    art = build()
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    with open(os.path.join(root, 'src', 'data', 'factArt.json'), 'w', encoding='utf-8') as f:
        json.dump(art, f, ensure_ascii=False, separators=(',', ':'))
    if len(sys.argv) > 1:
        preview(art, sys.argv[1])
    print(f'{len(art)} motywów')
