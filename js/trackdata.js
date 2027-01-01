// Geometría del circuito sin gráficos: proyección, altura, superficies y perfil de velocidad.
import { balance } from './physics.js';
export const SURF = { ROAD: 0, KERB: 1, GRASS: 2, GRAVEL: 3, RUNOFF: 4 };
export const GRIP = [1, .95, .45, .42, .93], DRAG = [.012, .016, .13, .24, .016];
// los muelles y la altura cambian el agarre según lo bacheado que esté el suelo: liso, piano, hierba, grava, borde
const ROUGH = [.1, 1, 1, 1, .5];
// en asfalto cada circuito tiene su punto ideal (liso: algo firme y bajo; bacheado: más blando): pasarse de ahí quita agarre
const IDEAL = { liso: [.45, .5], seco: [.1, .2], calle: [-.45, -.3] };
export const mech = (p, sf, kind) => { const r = ROUGH[sf]; if (sf === 0) { const [a, b] = IDEAL[kind] || IDEAL.liso, s = p.stiff || 0, l = p.low || 0; return 1 + .014 * (a * a - (s - a) ** 2) + .009 * (b * b - (l - b) ** 2); } return 1 + .026 * (p.stiff || 0) * (1 - 2.5 * r) + .012 * (p.low || 0) * (1 - 2.8 * r); };
const USABLE = .87; // parte del agarre teórico aprovechable en curva
const cl = (v, a, b) => v < a ? a : v > b ? b : v;
const torque = (c, r) => { for (let i = 1; i < c.length; i++) if (r <= c[i][0]) { const [a, x] = c[i - 1], [b, y] = c[i]; return x + (y - x) * Math.max(0, (r - a) / (b - a)); } return c.at(-1)[1]; };
export class TrackData {
  constructor(d, theme) {
    Object.assign(this, d); const n = this.n; this.ds = d.length / n; this.street = theme === 'city'; this.kind = this.street ? 'calle' : theme === 'dry' ? 'seco' : 'liso';
    this.tx = new Float64Array(n); this.tz = new Float64Array(n); this.pitch = new Float64Array(n); this.vk = new Float64Array(n);
    for (let i = 0; i < n; i++) { const a = (i - 1 + n) % n, b = (i + 1) % n, x = this.x[b] - this.x[a], z = this.z[b] - this.z[a], l = Math.hypot(x, z); this.tx[i] = x / l; this.tz[i] = z / l; this.pitch[i] = (this.y[b] - this.y[a]) / l; }
    for (let i = 0; i < n; i++) this.vk[i] = (this.pitch[(i + 2) % n] - this.pitch[(i - 2 + n) % n]) / (4 * this.ds);
    // pianos y escapatorias a partir de la curvatura: [izquierda, derecha]
    this.kerb = [new Uint8Array(n), new Uint8Array(n)]; this.gravel = [new Float32Array(n), new Float32Array(n)];
    const turn = i => this.lk[((i % n) + n) % n];
    for (let i = 0; i < n; i++) { const k = turn(i); if (Math.abs(k) > .0045) { const ins = k > 0 ? 1 : 0; for (let j = -2; j <= 2; j++) this.kerb[ins][(i + j + n) % n] = 1;
        let ex = true; for (let j = 1; j < 6; j++) if (Math.abs(turn(i + j)) > .0045) ex = false; if (ex) for (let j = 0; j < 16; j++) this.kerb[1 - ins][(i + j) % n] = 1;
        if (!this.street && Math.abs(k) > .006) for (let j = -14; j < 14; j++) this.gravel[1 - ins][(i + j + n) % n] = 1; } }
    for (const s of [0, 1]) { const g = this.gravel[s]; for (let p = 0; p < 2; p++) { const c = g.slice(); for (let i = 0; i < n; i++) g[i] = (c[(i - 3 + n) % n] + c[(i - 1 + n) % n] + c[i] + c[(i + 1) % n] + c[(i + 3) % n]) / 5; } }
    this.kerbW = this.street ? .7 : 1.15;
  }
  // devuelve {s (índice real), d (desplazamiento, + derecha)}
  project(x, z, hint, out = {}) {
    const n = this.n; let bi = 0, b = 1e18; const t = i => { const e = (this.x[i] - x) ** 2 + (this.z[i] - z) ** 2; if (e < b) { b = e; bi = i; } };
    if (hint == null) for (let i = 0; i < n; i++) t(i); else { const h = Math.round(hint); for (let j = -7; j <= 7; j++) t(((h + j) % n + n) % n); }
    const u = ((x - this.x[bi]) * this.tx[bi] + (z - this.z[bi]) * this.tz[bi]) / this.ds; out.s = (bi + cl(u, -1, 1) + n) % n;
    const i0 = Math.floor(out.s) % n, i1 = (i0 + 1) % n, f = out.s - Math.floor(out.s), cx = this.x[i0] + (this.x[i1] - this.x[i0]) * f, cz = this.z[i0] + (this.z[i1] - this.z[i0]) * f, tx = this.tx[i0] + (this.tx[i1] - this.tx[i0]) * f, tz = this.tz[i0] + (this.tz[i1] - this.tz[i0]) * f;
    out.d = (x - cx) * -tz + (z - cz) * tx; out.tx = tx; out.tz = tz; return out;
  }
  at(a, s) { const n = this.n; s = ((s % n) + n) % n; const i = Math.floor(s), f = s - i; return a[i] + (a[(i + 1) % n] - a[i]) * f; }
  pos(s, d, out = {}) { const tx = this.at(this.tx, s), tz = this.at(this.tz, s); out.x = this.at(this.x, s) - tz * d; out.z = this.at(this.z, s) + tx * d; out.y = this.height(s, d); out.yaw = Math.atan2(tx, tz); return out; }
  height(s, d) { const w = this.at(this.w, s), a = Math.abs(d), e = a - w; let y = this.at(this.y, s) - cl(d, -w, w) * this.at(this.bank, s);
    if (e > 0) { const i = Math.floor(((s % this.n) + this.n) % this.n); if (this.kerb[d > 0 ? 1 : 0][i] && e < this.kerbW) y += .055 * Math.sin(Math.min(1, e / .5) * Math.PI / 2); else y -= this.street ? 0 : Math.min(.35, (e) * .025); } return y; }
  surface(s, d) { const i = Math.floor(((s % this.n) + this.n) % this.n), e = Math.abs(d) - this.at(this.w, s), R = d > 0 ? 1 : 0; if (e < 0) return 0; if (this.kerb[R][i] && e < this.kerbW) return 1; if (this.street) return 4; if (this.gravel[R][i] > .5 && e > 3) return 3; return e < .6 ? 4 : 2; }
  wall(s, side) { return this.at(side > 0 ? this.wr : this.wl, s); }
  // vuelta ideal: perfil con aceleración limitada por motor y agarre, y su tiempo
  // empuje por velocidad con la mejor marcha de la caja
  drive(p) { const F = [], G = []; for (let u = 0; u <= 120; u++) { let b = 0, bg = 1; p.gears.forEach((r, g) => { const k = r * p.final, rpm = Math.max(u / p.tyreR * k * 9.549, p.redline * .45); if (rpm > p.redline) return; const f = torque(p.torque, rpm) * k * .9 / p.tyreR; if (f > b) { b = f; bg = g + 1; } }); F.push(b); G.push(bg); } return { F, G }; }
  lap(p, grip = .93, brk = .85) { const D = this.drive(p); let gear = 0; const n = this.n, c = this.speedProfile(p, grip, brk), v = Float64Array.from(c), dr = p.drive === 'AWD' ? .9 : p.drive === 'RWD' ? .62 : .54; for (let q = 0; q < 2; q++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = Math.min(p.mu * 9.81 * dr, D.F[Math.min(120, Math.round(v[i]))] / p.mass) - .6 * p.cd * v[i] ** 2 / p.mass - 9.81 * this.pitch[i]; const g = D.G[Math.min(120, Math.round(v[i]))], up = g > gear && a > 0; if (up) gear = g; const w = Math.sqrt(Math.max(9, v[i] ** 2 + 2 * a * this.ds)) - (up ? Math.max(0, a) * p.shift : 0); if (w > c[j]) gear = Math.min(gear, D.G[Math.min(120, Math.round(c[j]))]); v[j] = Math.min(c[j], w); } let t = 0; for (let i = 0; i < n; i++) t += this.ds / v[i]; return { v, t }; }
  // velocidad máxima por punto de la trazada según agarre y frenos del auto
  speedProfile(p, grip = 1, brk = 1) {
    const n = this.n, v = new Float64Array(n), g = 9.81, rho = .6 * (p.clF + p.clR) / p.mass, mu = p.mu * grip * USABLE * (p.camberGain || 1) * mech(p, 0, this.kind) * (1 - Math.min(.05, .00045 * (balance(p) - 13) ** 2)), fr = Math.min(.95, p.w + .9 * (p.cgH || .45) / 2.8), be = Math.min(1, fr / p.bias, (1 - fr) / (1 - p.bias)), bmax = p.brake * 1.25 / p.tyreR / p.mass * .97, top = (p.vmax || 300) / 3.6;
    for (let i = 0; i < n; i++) { const k = Math.abs(this.lk[i]) + 1e-5, vert = this.vk[i], bk = Math.sign(this.lk[i]) * this.bank[i]; let den = k - mu * rho - mu * vert; const a = mu * g + g * bk; v[i] = den > 1e-5 ? Math.min(top, Math.sqrt(a / den)) : top; }
    for (let q = 0; q < 2; q++) for (let i = n - 1; i >= 0; i--) { const j = (i + 1) % n, k = Math.abs(this.lk[i]), G = mu * (g + rho * v[j] ** 2 + this.vk[i] * v[j] ** 2), lat = k * v[j] ** 2; const dec = Math.min(bmax, Math.sqrt(Math.max(.05 * G * G, G * G - lat * lat)) * .92 * (.72 + .28 * be)) * brk + .6 * p.cd * v[j] ** 2 / p.mass + g * this.pitch[i]; v[i] = Math.min(v[i], Math.sqrt(v[j] ** 2 + 2 * Math.max(1.5, dec) * this.ds)); }
    return v;
  }
}
