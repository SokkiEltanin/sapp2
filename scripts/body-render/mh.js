// Ciało MakeHuman (CC0, fetch.sh → mh/): siatka bazowa hm08 + kształt kobiety/mężczyzny z oficjalnych „targetów”,
// wagi skóry z domyślnego szkieletu MakeHuman przepięte na kości o nazwach Mixamo — render.html działa na nich tak
// samo jak na manekinie (odcinki kości → obszary, obrót ramion do pozy A).
import * as THREE from 'three';

const txt = (u) => fetch(u).then((r) => { if (!r.ok) throw new Error(u); return r.text(); });

function parseObj(src) {
  const V = [], G = {}; let g = '';
  for (const l of src.split('\n')) {
    if (l.startsWith('v ')) { const a = l.split(/\s+/); V.push(+a[1], +a[2], +a[3]); }
    else if (l.startsWith('g ')) g = l.slice(2).trim();
    else if (l.startsWith('f ')) (G[g] ||= []).push(l.slice(2).trim().split(/\s+/).map((s) => +s.split('/')[0] - 1));
  }
  return { V, G };
}
function applyTarget(V, src, w) {
  for (const l of src.split('\n')) {
    if (!l || l[0] === '#') continue;
    const a = l.trim().split(/\s+/), i = +a[0];
    V[i * 3] += w * +a[1]; V[i * 3 + 1] += w * +a[2]; V[i * 3 + 2] += w * +a[3];
  }
}

// kość MakeHuman → kość Mixamo (strona dopisywana niżej)
function mixamoOf(mh) {
  const side = mh.endsWith('.L') ? 'Left' : mh.endsWith('.R') ? 'Right' : '';
  const b = mh.replace(/\.(L|R)$/, '');
  if (/^(root|spine05)$/.test(b)) return 'Hips';
  if (/^spine0[34]$/.test(b)) return 'Spine';
  if (b === 'spine02') return 'Spine1';
  if (/^(spine01|breast|special05)$/.test(b)) return 'Spine2';
  if (/^neck0/.test(b)) return 'Neck';
  if (/^(clavicle|shoulder01)$/.test(b)) return `${side}Shoulder`;
  if (/^upperarm/.test(b)) return `${side}Arm`;
  if (/^lowerarm/.test(b)) return `${side}ForeArm`;
  if (/^(wrist|metacarpal\d)$/.test(b)) return `${side}Hand`;
  let m = b.match(/^finger(\d)-(\d)$/);
  if (m) return `${side}Hand${['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'][+m[1] - 1]}${m[2]}`;
  if (/^(pelvis|upperleg0\d)$/.test(b)) return `${side}UpLeg`;
  if (/^lowerleg/.test(b)) return `${side}Leg`;
  if (b === 'foot') return `${side}Foot`;
  if (/^toe/.test(b)) return `${side}ToeBase`;
  return 'Head'; // głowa, szczęka, oczy, mięśnie twarzy, język
}

export async function loadMH(sex) {
  const { V, G } = parseObj(await txt('/mh/base.obj'));
  applyTarget(V, await txt(`/mh/caucasian-${sex === 'm' ? 'male' : 'female'}-young.target`), 1);
  const nipSrc = await txt('/mh/nipple-size-decr.target');
  const nipPt = await txt('/mh/nipple-point-decr.target');
  applyTarget(V, nipSrc, 1); applyTarget(V, nipPt, 1);
  if (sex !== 'm') applyTarget(V, await txt('/mh/female-young-averagemuscle-averageweight-maxcup-averagefirmness.target'), 0.35);
  const idsOf = (src) => src.split('\n').filter((l) => l && l[0] !== '#').map((l) => +l.trim().split(/\s+/)[0]);
  const nipTip = idsOf(nipPt);
  // środki stawów = średnia z grup „joint-*” siatki bazowej (już po kształcie)
  const J = {};
  for (const k in G) if (k.startsWith('joint-')) {
    const s = new Set(G[k].flat()), c = new THREE.Vector3();
    for (const i of s) c.add(new THREE.Vector3(V[i * 3], V[i * 3 + 1], V[i * 3 + 2]));
    J[k.slice(6)] = c.divideScalar(s.size);
  }
  // tylko skóra (bez pomocniczych brył: włosy, zęby, rajstopy…) — przenumerowane wierzchołki
  const used = new Map(), pos = [], idx = [];
  const vi = (i) => { if (!used.has(i)) { used.set(i, used.size); pos.push(V[i * 3], V[i * 3 + 1], V[i * 3 + 2]); } return used.get(i); };
  for (const f of G.body) { const a = f.map(vi); idx.push(a[0], a[1], a[2]); if (a.length > 3) idx.push(a[0], a[2], a[3]); }
  const nV = used.size;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx);

  // bez brodawek i krocza (sylwetka do wskazywania bólu, nie akt — user 2026-12-21): wygładzanie Laplace'a w strefie
  const nb = Array.from({ length: nV }, () => new Set());
  for (let i = 0; i < idx.length; i += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { nb[idx[i + a]].add(idx[i + b]); nb[idx[i + b]].add(idx[i + a]); }
  const P = geo.attributes.position, pv = (i) => new THREE.Vector3().fromBufferAttribute(P, i);
  let minY = 1e9, maxY = -1e9; for (let i = 0; i < nV; i++) { minY = Math.min(minY, P.getY(i)); maxY = Math.max(maxY, P.getY(i)); }
  const HH = maxY - minY, mid = 0.004 * HH;
  let crotch = 1e9; for (let i = 0; i < nV; i++) if (Math.abs(P.getX(i)) < mid && P.getY(i) < J.pelvis.y) crotch = Math.min(crotch, P.getY(i));
  const smooth = (c, R, iters, front) => {
    const zone = []; for (let i = 0; i < nV; i++) { const d = c.distanceTo(pv(i)); if (d < R && (!front || P.getZ(i) > c.z - R * 0.7)) zone.push([i, Math.min(1, 1.4 * (1 - d / R))]); }
    for (let it = 0; it < iters; it++) {
      const nxt = zone.map(([i, w]) => { const m = new THREE.Vector3(); for (const j of nb[i]) m.add(pv(j)); m.divideScalar(nb[i].size); return [i, pv(i).lerp(m, w * 0.7)]; });
      for (const [i, p] of nxt) P.setXYZ(i, p.x, p.y, p.z);
    }
  };
  const shX = J['l-shoulder'].x, tips = [];
  for (const sgn of [1, -1]) {
    // czubek brodawki = środek wierzchołków, które rusza target „nipple-point-decr”
    const tv = nipTip.map((k) => used.get(k)).filter((k) => k !== undefined && P.getX(k) * sgn > 0);
    const tc = tv.reduce((a, k) => a.add(pv(k)), new THREE.Vector3()).divideScalar(tv.length);
    tips.push(tc);
    // kobieta: same targety „decr” dają gładką pierś (wygładzanie robiło pierścień/guzek);
    // mężczyzna: na płaskiej klatce zostaje ślad sutka → wygładzenie wokół czubka
    if (sex === 'm') smooth(tc, 0.32 * shX, 200, true);
  }
  // krocze: przód linii środkowej tuż nad rozwidleniem nóg
  let gc = null; for (let i = 0; i < nV; i++) if (Math.abs(P.getX(i)) < mid * 2 && P.getY(i) > crotch && P.getY(i) < crotch + 0.04 * HH && (!gc || P.getZ(i) > gc.z)) gc = pv(i);
  smooth(new THREE.Vector3(0, crotch + 0.005 * HH, gc.z - 0.015 * HH), 0.055 * HH, 150, false);
  geo.computeVertexNormals();

  // punkty orientacyjne do granic obszarów tułowia w render.html (pępek liczony tam z proporcji)
  const land = { minY, HH, crotch, nipple: tips[0].y, crotchH: (crotch - minY) / HH, nippleH: (tips[0].y - minY) / HH };

  // szkielet o nazwach Mixamo, pozycje ze stawów MakeHuman
  const pick = (k) => J[k].clone();
  const neckBase = pick('neck').lerp(pick('spine-1'), 0.35), headBase = pick('neck').lerp(pick('head'), 0.62);
  const BP = {
    Hips: pick('pelvis'), Spine: pick('spine-3'), Spine1: pick('spine-2'), Spine2: pick('spine-1'), Neck: neckBase, Head: headBase, HeadTop_End: pick('head-2'),
  };
  for (const [S, s] of [['Left', 'l'], ['Right', 'r']]) {
    Object.assign(BP, {
      [`${S}Shoulder`]: pick(`${s}-clavicle`), [`${S}Arm`]: pick(`${s}-shoulder`), [`${S}ForeArm`]: pick(`${s}-elbow`), [`${S}Hand`]: pick(`${s}-hand`),
      [`${S}UpLeg`]: pick(`${s}-upper-leg`), [`${S}Leg`]: pick(`${s}-knee`), [`${S}Foot`]: pick(`${s}-ankle`), [`${S}ToeBase`]: pick(`${s}-foot-1`), [`${S}Toe_End`]: pick(`${s}-foot-2`),
    });
    ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'].forEach((f, n) => { for (let k = 1; k <= 4; k++) BP[`${S}Hand${f}${k}`] = pick(`${s}-finger-${n + 1}-${k}`); });
  }
  const PARENT = { Spine: 'Hips', Spine1: 'Spine', Spine2: 'Spine1', Neck: 'Spine2', Head: 'Neck', HeadTop_End: 'Head' };
  for (const S of ['Left', 'Right']) {
    Object.assign(PARENT, { [`${S}Shoulder`]: 'Spine2', [`${S}Arm`]: `${S}Shoulder`, [`${S}ForeArm`]: `${S}Arm`, [`${S}Hand`]: `${S}ForeArm`,
      [`${S}UpLeg`]: 'Hips', [`${S}Leg`]: `${S}UpLeg`, [`${S}Foot`]: `${S}Leg`, [`${S}ToeBase`]: `${S}Foot`, [`${S}Toe_End`]: `${S}ToeBase` });
    for (const f of ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky']) for (let k = 1; k <= 4; k++) PARENT[`${S}Hand${f}${k}`] = k === 1 ? `${S}Hand` : `${S}Hand${f}${k - 1}`;
  }
  const names = Object.keys(BP), bones = {}, list = [];
  for (const n of names) { const b = new THREE.Bone(); b.name = `mixamorig${n}`; bones[n] = b; list.push(b); }
  for (const n of names) { const par = PARENT[n]; const p = BP[n].clone(); if (par) { bones[par].add(bones[n]); p.sub(BP[par]); } bones[n].position.copy(p); }

  // wagi: MakeHuman → Mixamo, po 4 najsilniejsze na wierzchołek
  const W = JSON.parse(await txt('/mh/default_weights.mhw')).weights;
  const acc = Array.from({ length: nV }, () => new Map());
  for (const [mb, arr] of Object.entries(W)) {
    const bi = names.indexOf(mixamoOf(mb));
    for (const [i, w] of arr) { const j = used.get(i); if (j === undefined) continue; acc[j].set(bi, (acc[j].get(bi) || 0) + w); }
  }
  const si = new Uint16Array(nV * 4), sw = new Float32Array(nV * 4);
  for (let j = 0; j < nV; j++) {
    const top = [...acc[j]].sort((a, b) => b[1] - a[1]).slice(0, 4); const tot = top.reduce((a, [, w]) => a + w, 0) || 1;
    if (!top.length) top.push([names.indexOf('Hips'), 1]);
    top.forEach(([b, w], k) => { si[j * 4 + k] = b; sw[j * 4 + k] = w / tot; });
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  const mesh = new THREE.SkinnedMesh(geo, new THREE.MeshStandardMaterial({ color: 0xb4b4b9 }));
  const root = new THREE.Group(); root.add(bones.Hips); root.add(mesh);
  root.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(list));
  // kąt ramienia w pozie spoczynkowej (od poziomu) — render.html dobiera obrót do pozy A
  const a = BP.LeftForeArm.clone().sub(BP.LeftArm);
  // oczy (2026-12-22, user: „popraw oczy”): siatka skóry ma w oczodołach dziury — środek i promień gałki z brył
  // pomocniczych helper-l/r-eye (po kształcie), render.html stawia w nich kule z tęczówką
  const eyes = ['l', 'r'].map((s) => {
    const ids = new Set(G[`helper-${s}-eye`].flat()), b = new THREE.Box3();
    for (const i of ids) b.expandByPoint(new THREE.Vector3(V[i * 3], V[i * 3 + 1], V[i * 3 + 2]));
    const sz = b.getSize(new THREE.Vector3());
    return { side: s, center: b.getCenter(new THREE.Vector3()), r: Math.max(sz.x, sz.y, sz.z) / 2 };
  });
  return { scene: root, armDown: Math.atan2(-a.y, a.x), joints: J, land, eyes };
}
