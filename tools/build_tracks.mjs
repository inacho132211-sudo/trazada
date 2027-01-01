// Genera assets/tracks/*.json a partir de geometría abierta (bacinger/f1-circuits MIT, OpenStreetMap ODbL)
// y elevación de OpenTopoData (EU-DEM, NED, SRTM). Uso: node tools/build_tracks.mjs <carpeta-de-datos>
import fs from 'node:fs'; import path from 'node:path';
const DATA = process.argv[2], OUT = new URL('../assets/tracks/', import.meta.url).pathname.replaceAll('%20', ' ');
const DS = 4, sleep = ms => new Promise(r => setTimeout(r, ms));
const TR = {
  monaco:  { start: 2350, gj: 'mc-1929', dem: 'eudem25m', w: 5.2, wall: 2.2, zs: 9, bank: .02 },
  nurburgring: { gj: 'de-1927', dem: 'eudem25m', w: 6.5, wall: 26, zs: 9, bank: .05 },
  laguna:  { start: 616, osm: [10464852,1315957502,1315957503,1315957504,1315957505,1315957506,1315957507,1315957508], dem: 'ned10m', w: 6.2, wall: 22, zs: 5, bank: .07 },
  monza:   { gj: 'it-1922', dem: 'eudem25m', w: 5.8, wall: 20, zs: 14, bank: .05 },
  suzuka:  { gj: 'jp-1962', dem: 'srtm30m', w: 6.0, wall: 18, zs: 12, bank: .06, cross: true },
};
const M = 111320;
async function dem(set, pts, key) {
  const f = path.join(DATA, `dem_${key}.json`);
  if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f));
  const out = [];
  for (let i = 0; i < pts.length; i += 100) {
    const body = { locations: pts.slice(i, i + 100).map(p => p.map(v => v.toFixed(6)).join(',')).join('|'), interpolation: 'cubic' };
    for (let t = 0; ; t++) {
      const r = await fetch(`https://api.opentopodata.org/v1/${set}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (r.ok) { out.push(...(await r.json()).results.map(q => q.elevation ?? 0)); break; }
      if (t > 4) throw new Error(key + ' ' + r.status); await sleep(3000);
    }
    await sleep(1150);
  }
  fs.writeFileSync(f, JSON.stringify(out)); return out;
}
const W = (a, i) => a[((i % a.length) + a.length) % a.length];
function gauss(a, s) { const R = Math.ceil(s * 3), k = []; let t = 0; for (let i = -R; i <= R; i++) { const v = Math.exp(-i * i / 2 / s / s); k.push(v); t += v; }
  return a.map((_, i) => { let v = 0; for (let j = -R; j <= R; j++) v += W(a, i + j) * k[j + R]; return v / t; }); }
function resample(p, n0) { // Catmull-Rom centrípeta cerrada
  const f = [], n = p.length;
  for (let i = 0; i < n; i++) { const a = W(p, i - 1), b = p[i], c = W(p, i + 1), d = W(p, i + 2);
    const t = (u, v) => Math.sqrt(Math.hypot(u[0] - v[0], u[1] - v[1])) || 1e-3, t1 = t(a, b), t2 = t1 + t(b, c), t3 = t2 + t(c, d);
    for (let k = 0; k < 24; k++) { const q = t1 + (t2 - t1) * k / 24, L = (u, v, x, y) => [0, 1].map(j => (u[j] * (y - q) + v[j] * (q - x)) / (y - x));
      const A1 = L(a, b, 0, t1), A2 = L(b, c, t1, t2), A3 = L(c, d, t2, t3), B1 = L(A1, A2, 0, t2), B2 = L(A2, A3, t1, t3); f.push(L(B1, B2, t1, t2)); } }
  const cum = [0]; for (let i = 0; i < f.length; i++) cum.push(cum[i] + Math.hypot(W(f, i + 1)[0] - f[i][0], W(f, i + 1)[1] - f[i][1]));
  const Lg = cum.at(-1), N = n0 || Math.round(Lg / DS), o = []; let j = 0;
  for (let i = 0; i < N; i++) { const s = Lg * i / N; while (cum[j + 1] < s) j++; const u = (s - cum[j]) / (cum[j + 1] - cum[j]), a = f[j], b = W(f, j + 1); o.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]); }
  return { p: o, L: Lg };
}
function frame(p) { const n = p.length, T = [], K = [];
  for (let i = 0; i < n; i++) { const a = W(p, i - 1), b = W(p, i + 1), l = Math.hypot(b[0] - a[0], b[1] - a[1]); T.push([(b[0] - a[0]) / l, (b[1] - a[1]) / l]); }
  for (let i = 0; i < n; i++) { const a = W(T, i - 1), b = W(T, i + 1), A = W(p, i - 1), B = W(p, i + 1); K.push(Math.asin(Math.max(-1, Math.min(1, a[0] * b[1] - a[1] * b[0]))) / Math.hypot(B[0] - A[0], B[1] - A[1])); }
  return { T, K }; }
const ONLY = process.argv[3]; // procesa una sola pista para poder lanzarlas en paralelo
for (const [id, c] of Object.entries(TR)) {
  if (ONLY && ONLY !== id) continue;
  let ll;
  if (c.gj) { ll = JSON.parse(fs.readFileSync(path.join(DATA, 'f1.geojson'))).features.find(f => f.properties.id === c.gj).geometry.coordinates.map(q => [q[1], q[0]]); }
  else { const E = JSON.parse(fs.readFileSync(path.join(DATA, 'laguna.json'))).elements.filter(e => c.osm.includes(e.id)).map(e => e.geometry.map(g => [g.lat, g.lon]));
    const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]); ll = E.shift();
    while (E.length) { let b = 0; E.forEach((e, i) => { if (d(e[0], ll.at(-1)) < d(E[b][0], ll.at(-1))) b = i; }); const e = E.splice(b, 1)[0]; if (d(e[0], ll.at(-1)) > 3e-4) console.log('hueco', id, d(e[0], ll.at(-1)) * M); ll.push(...e); } }
  ll = ll.filter((q, i) => i === 0 || Math.hypot(q[0] - ll[i - 1][0], q[1] - ll[i - 1][1]) > 2e-6);
  if (Math.hypot(ll[0][0] - ll.at(-1)[0], ll[0][1] - ll.at(-1)[1]) < 3e-5) ll.pop();
  const la0 = ll.reduce((s, q) => s + q[0], 0) / ll.length, lo0 = ll.reduce((s, q) => s + q[1], 0) / ll.length, cx = Math.cos(la0 * Math.PI / 180);
  const toLL = (x, z) => [la0 - z / M, lo0 + x / M / cx];
  let { p } = resample(ll.map(q => [(q[1] - lo0) * M * cx, -(q[0] - la0) * M]));
  for (let k = 0; k < 2; k++) { const x = gauss(p.map(q => q[0]), 1.5), z = gauss(p.map(q => q[1]), 1.5); p = resample(x.map((v, i) => [v, z[i]])).p; }
  const n = p.length, { T, K: K0 } = frame(p), K = gauss(K0, 1.2);
  // altura
  const step = 6, hs = await dem(c.dem, p.filter((_, i) => i % step === 0).map(q => toLL(...q)), id + '_line');
  let y = p.map((_, i) => { const a = Math.floor(i / step), u = i / step - a, h0 = hs[a], h1 = hs[(a + 1) % hs.length]; return h0 + (h1 - h0) * u; });
  y = gauss(y, c.zs); if (id === 'monaco') { // el modelo satelital incluye edificios: se reescala al desnivel real (42 m) y se limita la pendiente
    const m = Math.min(...y), M1 = Math.max(...y); y = y.map(v => (v - m) / (M1 - m) * 42 + 2.2);
    for (let k = 0; k < 4000; k++) { let ch = false; for (let i = 0; i < n; i++) { const j = (i + 1) % n, d = y[j] - y[i], mx = .115 * DS; if (Math.abs(d) > mx) { const e = (Math.abs(d) - mx) / 2 * Math.sign(d); y[i] += e; y[j] -= e; ch = true; } } if (!ch) break; } y = gauss(y, 4); }
  let bridge = null;
  if (c.cross) { let best = 1e9, A, B; for (let i = 0; i < n; i++) for (let j = i + 100; j < n; j++) { if (n - j + i < 100) continue; const d = Math.hypot(p[i][0] - p[j][0], p[i][1] - p[j][1]); if (d < best) { best = d; A = i; B = j; } }
    const mid = (y[A] + y[B]) / 2, up = B, lo = A, R = 75; // el tramo final pasa por encima
    y = y.map((v, i) => { const f = (c, t) => { let d = Math.abs(i - c); d = Math.min(d, n - d); return d < R ? (t - y[c]) * (0.5 + 0.5 * Math.cos(Math.PI * d / R)) : 0; }; return v + f(up, mid + 3.6) + f(lo, mid - 3.2); });
    y = gauss(y, 4); bridge = { up, lo }; console.log('cruce', best.toFixed(1), 'm; índices', lo, up, 'separación', (y[up] - y[lo]).toFixed(1)); }
  const bank = gauss(K.map(k => Math.max(-c.bank, Math.min(c.bank, k * 3.2))), 5);
  const wid = gauss(p.map((_, i) => c.w + (Math.min(i, n - i) < 60 ? 1.2 : 0)), 8);
  // distancia libre hasta la barrera a cada lado (+ = derecha)
  const near = (x, z) => { let b = 1e9, bi = 0; for (let i = 0; i < n; i += 2) { const d = (p[i][0] - x) ** 2 + (p[i][1] - z) ** 2; if (d < b) { b = d; bi = i; } } return [Math.sqrt(b), bi]; };
  const wall = [-1, 1].map(s => { const a = p.map((q, i) => { let m = wid[i] + c.wall; const str = Math.abs(K[i]) < .0015; if (str && c.wall > 5) m = wid[i] + c.wall * .45;
      for (let d = wid[i] + 1; d <= m; d += 1) { const x = q[0] - T[i][1] * d * s, z = q[1] + T[i][0] * d * s, [e, j] = near(x, z); let g = Math.abs(j - i); g = Math.min(g, n - g);
        if (e < d - 2.2 || (g > 14 && e < d + wid[i] + 2)) { const cross = bridge && Math.abs(i - bridge.up) < 30 || bridge && Math.abs(i - bridge.lo) < 30; if (!cross) return Math.max(wid[i] + 1.2, d - 2); } }
      if (bridge && (Math.abs(i - bridge.up) < 14 || Math.abs(i - bridge.lo) < 14)) m = wid[i] + 1.6; return m; });
    const e = a.map((_, i) => { let m = 1e9; for (let j = -4; j <= 4; j++) m = Math.min(m, W(a, i + j)); return m; }); return gauss(e, 2.5).map((v, i) => Math.max(wid[i] + 1, v)); });
  // trazada: minimiza la curvatura dentro de la pista
  const off = new Float64Array(n), lim = wid.map(w => w - 1.35), Nx = T.map(t => [-t[1], t[0]]);
  { const px = p.map(q => q[0]), pz = p.map(q => q[1]), nx = Nx.map(q => q[0]), nz = Nx.map(q => q[1]);
    for (const [R, its] of [[8, 2500], [4, 2500], [2, 4000], [1, 9000]]) for (let it = 0; it < its; it++) for (let i = 0; i < n; i++) {
      const a = (i - 2 * R + n) % n, b = (i - R + n) % n, d = (i + R) % n, e = (i + 2 * R) % n;
      const tx = (4 * (px[b] + nx[b] * off[b] + px[d] + nx[d] * off[d]) - px[a] - nx[a] * off[a] - px[e] - nx[e] * off[e]) / 6;
      const tz = (4 * (pz[b] + nz[b] * off[b] + pz[d] + nz[d] * off[d]) - pz[a] - nz[a] * off[a] - pz[e] - nz[e] * off[e]) / 6;
      let o = off[i] + 1.3 * ((tx - px[i]) * nx[i] + (tz - pz[i]) * nz[i] - off[i]); off[i] = o > lim[i] ? lim[i] : o < -lim[i] ? -lim[i] : o; } }
  const offS = gauss([...off], 2).map((v, i) => Math.max(-lim[i], Math.min(lim[i], v)));
  const rl = p.map((q, i) => [q[0] + Nx[i][0] * offS[i], q[1] + Nx[i][1] * offS[i]]), rk = gauss(frame(rl).K, 2);
  // terreno
  const xs = p.map(q => q[0]), zs = p.map(q => q[1]), mg = 700, x0 = Math.min(...xs) - mg, x1 = Math.max(...xs) + mg, z0 = Math.min(...zs) - mg, z1 = Math.max(...zs) + mg, G = 30, g = [];
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) g.push(toLL(x0 + (x1 - x0) * i / (G - 1), z0 + (z1 - z0) * j / (G - 1)));
  const gh = await dem(c.dem, g, id + '_grid'), r = (a, d) => a.map(v => +v.toFixed(d)), L = p.reduce((s, q, i) => s + Math.hypot(W(p, i + 1)[0] - q[0], W(p, i + 1)[1] - q[1]), 0);
  const out = { id, length: Math.round(L), n, x: r(xs, 2), z: r(zs, 2), y: r(y, 2), w: r(wid, 2), wl: r(wall[0], 1), wr: r(wall[1], 1), k: r(K, 5), bank: r(bank, 4), line: r(offS, 2), lk: r(rk, 5), bridge, terrain: { x0, x1, z0, z1, g: G, h: r(gh, 1) } };
  if (c.start) { const o = Math.round(c.start / (L / n)); for (const k in out) if (Array.isArray(out[k]) && out[k].length === n) out[k] = [...out[k].slice(o), ...out[k].slice(0, o)]; } // meta en la recta principal
  fs.writeFileSync(path.join(OUT, id + '.json'), JSON.stringify(out));
  console.log(id, 'L', Math.round(L), 'n', n, 'y', Math.min(...y).toFixed(1), Math.max(...y).toFixed(1), 'Rmin', (1 / Math.max(...K.map(Math.abs))).toFixed(1), 'Rlinea', (1 / Math.max(...rk.map(Math.abs))).toFixed(1), 'pendiente máx', Math.max(...y.map((v, i) => Math.abs(W(y, i + 1) - v) / DS)).toFixed(3));
}
