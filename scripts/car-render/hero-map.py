# Generuje src/components/vehicles/carHero.ts z plików assets/car/*-hero-*.webp (2026-12-13).
# Uruchom po renderze HERO: `python3 scripts/car-render/hero-map.py` (z katalogu repo).
import glob, os, re
files = sorted(os.path.basename(f) for f in glob.glob('assets/car/*-hero-*.webp'))
bodies = {}
for f in files:
    m = re.match(r'([a-z]+)-hero-(.+)\.webp$', f)
    if not m: continue
    b, layer = m.groups()
    bodies.setdefault(b, {})[layer] = f
R = lambda f: f"require('../../../assets/car/{f}')"
out = ["// WYGENEROWANE przez scripts/car-render/hero-map.py — nie edytuj ręcznie.",
       "// Klatka spoczynkowa 45° (CAR_HERO_FRAME) w 960×480: ostrzejsza niż arkusz 720×360, a jako jeden mały obraz",
       "// tańsza w pamięci — CarSpin pokazuje ją, gdy auto stoi; CarThumb (wybór nadwozia) tylko ją.",
       "import type { CarBody } from '@/types/vehicles';",
       "export type HeroSet = { rest: number; mask: number; shade: number; spec: number; wheel?: Record<string, number>; front?: number; rear?: number; left?: number; right?: number; beamLow?: number; beamHigh?: number; dayRest?: number; dayShade?: number };",
       "export const HERO: Partial<Record<CarBody, HeroSet>> = {"]
for b, L in bodies.items():
    if not all(k in L for k in ('rest', 'mask', 'shade', 'spec')): continue
    parts = [f"rest: {R(L['rest'])}", f"mask: {R(L['mask'])}", f"shade: {R(L['shade'])}", f"spec: {R(L['spec'])}"]
    wheels = {k[len('wheel-'):]: v for k, v in L.items() if k.startswith('wheel-')}
    if wheels: parts.append('wheel: { ' + ', '.join(f"'{k}': {R(v)}" for k, v in sorted(wheels.items())) + ' }')
    for k in ('front', 'rear', 'left', 'right'):
        if f'light-{k}' in L: parts.append(f"{k}: {R(L[f'light-{k}'])}")
    for k, n in (('beamLow', 'beam-low'), ('beamHigh', 'beam-high'), ('dayRest', 'day-rest'), ('dayShade', 'day-shade')):
        if n in L: parts.append(f"{k}: {R(L[n])}")
    out.append(f"  {b}: {{\n    " + ',\n    '.join(parts) + ",\n  },")
out.append("};\n")
open('src/components/vehicles/carHero.ts', 'w').write('\n'.join(out))
print(len(bodies), 'bodies')
