# BodyParts3D (© DBCLS, CC BY-SA 2.1 JP) → bp3d/organs.bin + organs.json dla render.html (widok „Narządy”).
# Wejście (fetch.sh): bp3d/bp3d.zip + listy części; wyjście zostaje poza repo (bp3d/ w .gitignore).
# Osie BP3D: x = lewa strona ciała, y = do tyłu (przód ujemny), z = do góry, mm → three.js: (x, z, -y).
import json, os, zipfile, collections
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'bp3d')
ORGANS = ['heart', 'lungL', 'lungR', 'liver', 'gallbladder', 'stomach', 'spleen', 'pancreas', 'kidneyL', 'kidneyR',
          'smallIntestine', 'colon', 'appendix', 'bladder', 'esophagus', 'trachea']
# nazwa w drzewie „part of” (albo „is a”, gdy tam jej brak) → pliki elementów; '_' = punkty odniesienia, nie rysowane
NAMES = {'heart': 'heart', 'lungL': 'left lung', 'lungR': 'right lung', 'liver': 'liver', 'gallbladder': 'gallbladder',
         'stomach': 'stomach', 'spleen': 'spleen', 'pancreas': 'pancreas', 'kidneyL': 'left kidney', 'kidneyR': 'right kidney',
         'smallIntestine': 'small intestine', 'colon': 'large intestine', 'appendix': 'appendix', 'bladder': 'urinary bladder',
         'esophagus': 'esophagus', 'trachea': 'trachea', '_skin': 'skin', '_femurL': 'left femur', '_femurR': 'right femur',
         '_humL': 'left humerus', '_humR': 'right humerus'}
tree = {}
for fn in ('isa_element_parts.txt', 'partof_element_parts.txt'):  # partof nadpisuje
    t = collections.defaultdict(set)
    for l in open(os.path.join(D, fn), encoding='utf-8').read().splitlines()[1:]:
        a = l.split('\t'); t[a[1].lower()].add(a[2])
    tree[fn] = t
P = {k: sorted(tree['partof_element_parts.txt'].get(n) or tree['isa_element_parts.txt'].get(n) or []) for k, n in NAMES.items()}
Z = zipfile.ZipFile(os.path.join(D, 'bp3d.zip')); ZN = {os.path.basename(n)[:-4]: n for n in Z.namelist() if n.endswith('.obj')}

def load(f):
    if f not in ZN: return [], []
    V, F = [], []
    for l in Z.read(ZN[f]).decode('utf-8', 'replace').splitlines():
        if l.startswith('v '):
            x, y, z = map(float, l.split()[1:4]); V.append((x, z, -y))
        elif l.startswith('f '):
            ix = [int(t.split('/')[0]) - 1 for t in l.split()[1:]]
            for k in range(1, len(ix) - 1): F.append((ix[0], ix[k], ix[k + 1]))
    return V, F

def merged(k):
    V, F = [], []
    for f in P[k]:
        v, fa = load(f); o = len(V); V += v; F += [(a + o, b + o, c + o) for a, b, c in fa]
    return V, F

def sphere_top(V, r):
    # środek główki kości: punkty w promieniu r od najwyższego wierzchołka, środek dopasowanej sfery (LSQ)
    import numpy as np
    A = np.array(V); top = A[A[:, 1].argmax()]
    S = A[np.linalg.norm(A - top, axis=1) < r]
    M = np.c_[2 * S, np.ones(len(S))]; b = (S ** 2).sum(1)
    c = np.linalg.lstsq(M, b, rcond=None)[0][:3]
    return [round(float(t), 2) for t in c]

# Płuca: BP3D ma tylko drzewo oskrzeli i naczyń, bez powierzchni płata — obrys budujemy sami: woksele wokół
# drzewa, domknięcie, minus serce i narządy pod przeponą, wygładzenie i marching cubes.
def lung_shell(k):
    import numpy as np
    from scipy import ndimage as nd
    from skimage import measure
    V, F = merged(k); A = np.array(V); T = A[np.array(F)].mean(1)
    pts = np.vstack([A, T]); vox = 3.0
    lo = pts.min(0) - 30; shape = np.ceil((pts.max(0) + 30 - lo) / vox).astype(int) + 1
    def grid(P):
        g = np.zeros(shape, bool); ij = np.round((np.asarray(P) - lo) / vox).astype(int)
        ok = np.all((ij >= 0) & (ij < shape), 1); g[tuple(ij[ok].T)] = True; return g
    ball = lambda r: (lambda a: (a ** 2).sum(0) <= r * r)(np.mgrid[-r:r + 1, -r:r + 1, -r:r + 1])
    g = nd.binary_dilation(grid(pts), ball(6))
    g = nd.binary_fill_holes(nd.binary_closing(g, ball(4)))
    g = nd.binary_erosion(g, ball(2))
    for o, r in (('heart', 3), ('liver', 2), ('stomach', 2), ('spleen', 2)):
        ov, of = merged(o); oa = np.array(ov); ot = oa[np.array(of)].mean(1)
        solid = nd.binary_fill_holes(nd.binary_closing(grid(np.vstack([oa, ot])), ball(2)))
        g &= ~nd.binary_dilation(solid, ball(r))
    lab, n = nd.label(g); g = lab == (np.bincount(lab.ravel())[1:].argmax() + 1)
    sm = nd.gaussian_filter(g.astype(np.float32), 1.6)
    verts, faces, _, _ = measure.marching_cubes(sm, 0.5)
    verts = verts * vox + lo
    return [tuple(map(float, v)) for v in verts], [tuple(int(i) for i in f[::-1]) for f in faces]

SHELL = {'lungL': lung_shell('lungL'), 'lungR': lung_shell('lungR')}

import struct
pos, idx, meta = bytearray(), bytearray(), {}
nv = ni = 0
for k in ORGANS:
    V, F = SHELL[k] if k in SHELL else merged(k)
    meta[k] = {'v': nv, 'nv': len(V), 'i': ni, 'ni': len(F) * 3}
    pos += struct.pack('<%df' % (len(V) * 3), *[c for v in V for c in v])
    idx += struct.pack('<%dI' % (len(F) * 3), *[c for f in F for c in f])
    nv += len(V); ni += len(F) * 3
open(os.path.join(D, 'organs.bin'), 'wb').write(bytes(pos) + bytes(idx))
land = {'hipL': sphere_top(merged('_femurL')[0], 40), 'hipR': sphere_top(merged('_femurR')[0], 40),
        'shL': sphere_top(merged('_humL')[0], 35), 'shR': sphere_top(merged('_humR')[0], 35)}
# profil skóry tułowia: przód/tył (z) na wysokościach od bioder do barków, tylko środek (|x| < 70 mm, bez rąk)
skin = merged('_skin')[0]
y0 = (land['hipL'][1] + land['hipR'][1]) / 2; y1 = (land['shL'][1] + land['shR'][1]) / 2
prof = []
for t in [i / 10 for i in range(11)]:
    y = y0 + (y1 - y0) * t
    zs = [v[2] for v in skin if abs(v[1] - y) < 6 and abs(v[0]) < 70]
    if zs: prof.append([round(y, 1), round(max(zs), 1), round(min(zs), 1)])
json.dump({'organs': meta, 'nv': nv, 'land': land, 'prof': prof}, open(os.path.join(D, 'organs.json'), 'w'))
print(nv, ni // 3, land, prof[:3])
