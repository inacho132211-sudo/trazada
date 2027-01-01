// Crea las 5 carrocerías (2 niveles de detalle) deformando "Car Concept" (CC BY 4.0, DGG / Eric Chadwick / Unity Fan). Se eliminan logos y matrícula.
// Uso: node build_cars.mjs <car.glb> <salida> [auto]   (ejecutar donde estén instalados @gltf-transform/* y meshoptimizer)
import { NodeIO, Document } from '@gltf-transform/core'; import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer'; import { quantize, reorder, weld } from '@gltf-transform/functions'; import path from 'node:path';
const ss = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
export const SHAPES = {
  lince:   { cab: -.2, roof: 1.5, tail: .2, nose: .13, fo: .5, ro: .5, mid: -.42, wx: .89, hy: 1.03, flare: .0, hatch: .2, belt: .03 },
  aurea:   { cab: -.62, roof: 1.3, tail: -.07, nose: .03, fo: 1.0, ro: .8, mid: .06, wx: .93, hy: .98, flare: .02, hatch: -.03, belt: -.02 },
  brontes: { cab: -.5, roof: 1.34, tail: .1, nose: .2, fo: .8, ro: 1.2, mid: .2, wx: .98, hy: 1.04, flare: .025, hatch: -.04, belt: .06 },
  vanta:   { cab: 0, roof: 1, tail: 0, nose: 0, fo: 1, ro: 1, mid: 0, wx: 1, hy: 1, flare: 0 },
  ciclon:  { cab: .06, roof: .92, tail: -.05, nose: -.05, fo: 1.3, ro: 1.55, mid: .14, wx: 1.03, hy: .94, flare: .07 },
};
export function deform(x, y, z, c, inside) {
  const side = ss(.55, .8, Math.abs(x)) * Math.exp(-(((z - 1.486) / .75) ** 4)), lo = .64 + .18 * side;
  const g = inside ? 1 : ss(lo, lo + .24 - .08 * side, y) * ss(2.25, 1.5, z) * ss(-2.1, -1.5, z);
  const y0 = y, z0 = z;
  if (y > .84) y = .84 + (y - .84) * c.roof;
  y += c.tail * ss(-.25, -1.45, z0) * ss(.62, .98, y0) + c.nose * ss(.5, 2.0, z0) * ss(.5, .8, y0) * (1 - .55 * side);
  if (c.hatch) y += c.hatch * ss(.84, 1.12, y0) * ss(.15, -1.0, z0); // techo que llega hasta atrás (positivo) o cae antes (negativo)
  if (c.belt) y += c.belt * ss(.6, .84, y0) * ss(1.5, .4, z0);
  z += g * c.cab * (.35 + .65 * ss(-1.7, .3, z0));
  if (z0 > 1.95) z = z + (1.95 - z0) * (1 - c.fo); if (z0 < -1.78) z = z + (-1.78 - z0) * (1 - c.ro);
  z += c.mid * .5 * (ss(-.85, .95, z0) * 2 - 1);
  const ax = Math.abs(x), b = Math.exp(-(((z0 - 1.486) / .5) ** 2)) + Math.exp(-(((z0 + 1.314) / .55) ** 2));
  x = x * c.wx + Math.sign(x) * c.flare * b * ss(.8, 1.05, ax) * ss(.15, .45, y0);
  return [x, y * c.hy, z];
}
const slot = (node, mat) => { if (/Wipers$/.test(node)) return 'wipers';
  if (/License|Emblem|WheelFront|WheelRear|Axles|^Engine$|Floormats|Pedal/.test(node) || /Tire|Rim|Brake$|Disc/.test(mat)) return null;
  if (/SteeringWheel|SteeringCylinder|SteeringHandle/.test(node)) return /Interior 3/.test(mat) ? 'steerAccent' : 'steer';
  if (/Paint 1/.test(mat)) return 'paint'; if (/Paint 2/.test(mat)) return 'paint2'; if (mat === 'Glass') return 'glass'; if (mat === 'Mirror') return 'mirror';
  if (mat === 'Headlight') return 'headlight'; if (mat === 'Brakelight') return 'brakelight'; if (mat === 'Signallight') return 'signal';
  if (/Interior 3/.test(mat)) return 'accent'; if (mat === 'Dashboard') return 'dash'; if (mat === 'Hardware') return 'metal';
  if (/^Interior/.test(node) && !/RearHatch/.test(node) || /Interior/.test(mat)) return 'interior'; if (mat === 'Mechanical') return 'mech'; return 'trim';
};
const CABIN = /Seats|Dash|Steering|Cage|InteriorPillar/; // solo esto se mueve con la cabina; el resto sigue a la chapa
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS); await MeshoptSimplifier.ready; await MeshoptEncoder.ready;
const src = await io.read(process.argv[2]), out = process.argv[3], only = process.argv[4], parts = {};
const pivot = [-.0, .551, 1.163];
for (const n of src.getRoot().listNodes()) { const m = n.getMesh(); if (!m) continue; const M = n.getWorldMatrix(), det = M[0] * (M[5] * M[10] - M[6] * M[9]) - M[4] * (M[1] * M[10] - M[2] * M[9]) + M[8] * (M[1] * M[6] - M[2] * M[5]);
  for (const pr of m.listPrimitives()) { const s = slot(n.getName(), pr.getMaterial()?.getName() || ''); if (!s) continue;
    const P = pr.getAttribute('POSITION'), N = pr.getAttribute('NORMAL'), I = pr.getIndices(), o = parts[s] ??= { p: [], n: [], i: [], c: [] }, b = o.p.length / 3, v = [0, 0, 0];
    const wiper = /Wipers$/.test(n.getName());
    const tp = [], tn = []; for (let k = 0; k < P.getCount(); k++) { P.getElement(k, v); tp.push(M[0] * v[0] + M[4] * v[1] + M[8] * v[2] + M[12], M[1] * v[0] + M[5] * v[1] + M[9] * v[2] + M[13], M[2] * v[0] + M[6] * v[1] + M[10] * v[2] + M[14]);
      N.getElement(k, v); tn.push(M[0] * v[0] + M[4] * v[1] + M[8] * v[2], M[1] * v[0] + M[5] * v[1] + M[9] * v[2], M[2] * v[0] + M[6] * v[1] + M[10] * v[2]); }
    let idx = Array.from({ length: I.getCount() }, (_, k) => I.getScalar(k)); if (det < 0) for (let k = 0; k < idx.length; k += 3) [idx[k], idx[k + 1]] = [idx[k + 1], idx[k]];
    if (wiper) { const [r] = MeshoptSimplifier.simplify(new Uint32Array(idx), new Float32Array(tp), 3, 2400, .05); idx = [...r]; }
    o.p.push(...[].concat(tp)); const cab = CABIN.test(n.getName()); for (let k = 0; k < tp.length; k += 3) o.c.push(cab); for (const q of tn) o.n.push(q); for (const q of idx) o.i.push(q + b); } }
function compact(p, n, i) { const m = new Map(), P = [], N = [], I = new Uint32Array(i.length); i.forEach((v, k) => { let q = m.get(v); if (q === undefined) { q = P.length / 3; m.set(v, q); P.push(p[v * 3], p[v * 3 + 1], p[v * 3 + 2]); N.push(n[v * 3], n[v * 3 + 1], n[v * 3 + 2]); } I[k] = q; }); return { p: new Float32Array(P), n: new Float32Array(N), i: I }; }
for (const [id, c] of Object.entries(SHAPES)) { if (only && only !== id) continue;
  for (const lod of [0, 1]) {
    const doc = new Document(), buf = doc.createBuffer(), scene = doc.createScene(); let tris = 0;
    const piv = deform(...pivot, c, true); scene.setExtras({ pivot: piv, front: deform(1, .384, 1.486, c)[2], rear: deform(1, .384, -1.314, c)[2] });
    const use = {}; for (const [s, o] of Object.entries(parts)) { let t = s; if (lod) { if (['accent', 'steer', 'steerAccent', 'dash', 'metal', 'mech', 'mirror'].includes(s)) continue; if (s === 'interior' || s === 'wipers') t = 'trim'; }
      const q = use[t] ??= { p: [], n: [], i: [] }, b = q.p.length / 3; 
      for (let k = 0; k < o.p.length; k += 3) { const [x, y, z] = [o.p[k], o.p[k + 1], o.p[k + 2]], ins = o.c[k / 3];
        if (s.startsWith('steer')) { q.p.push(x - pivot[0] + piv[0], y - pivot[1] + piv[1], z - pivot[2] + piv[2]); q.n.push(o.n[k], o.n[k + 1], o.n[k + 2]); continue; }
        const P = deform(x, y, z, c, ins); q.p.push(...P); const e = 2e-3, dx = deform(x + e, y, z, c, ins), dy = deform(x, y + e, z, c, ins), dz = deform(x, y, z + e, c, ins);
        const a = dx.map((v, i) => (v - P[i]) / e), d = dy.map((v, i) => (v - P[i]) / e), f = dz.map((v, i) => (v - P[i]) / e), X = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        const A = X(d, f), B = X(f, a), C = X(a, d), N = [0, 1, 2].map(i => A[i] * o.n[k] + B[i] * o.n[k + 1] + C[i] * o.n[k + 2]), l = Math.hypot(...N) || 1; q.n.push(N[0] / l, N[1] / l, N[2] / l); }
      for (let k = 0; k < o.i.length; k += 3) { const T = [o.i[k], o.i[k + 1], o.i[k + 2]]; if (s === 'interior' && T.every(v => Math.abs(o.p[v * 3]) < .34) && T.some(v => o.p[v * 3 + 2] < -1.7)) continue; for (const v of T) q.i.push(v + b); } } // sin el hueco de matrícula original
    for (const [s, q] of Object.entries(use)) { let I = new Uint32Array(q.i); const P = new Float32Array(q.p), N = new Float32Array(q.n);
      const ratio = lod ? { paint: .2, paint2: .16, glass: .14, trim: .09 }[s] ?? .3 : { paint: .75, paint2: .6, interior: .6, trim: .6, accent: .8, mech: .5, wipers: .8 }[s] ?? 1;
      if (ratio < 1) [I] = MeshoptSimplifier.simplifyWithAttributes(I, P, 3, N, 3, [.5, .5, .5], null, Math.floor(I.length * ratio / 3) * 3, lod ? .02 : .002, []);
      const g = compact(P, N, I); tris += g.i.length / 3;
      const prim = doc.createPrimitive().setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(g.p).setBuffer(buf)).setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(g.n).setBuffer(buf)).setIndices(doc.createAccessor().setType('SCALAR').setArray(g.i).setBuffer(buf));
      scene.addChild(doc.createNode(s).setMesh(doc.createMesh(s).addPrimitive(prim))); }
    await doc.transform(weld(), reorder({ encoder: MeshoptEncoder }), quantize({ quantizePosition: 14, quantizeNormal: 10 }));
    doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
    const f = path.join(out, `${id}_${lod}.glb`); await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder }).write(f, doc); console.log(id, lod, 'tris', tris | 0);
  } }
