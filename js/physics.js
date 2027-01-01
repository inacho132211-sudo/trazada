// Dinámica del vehículo: 4 ruedas con deslizamiento combinado, transferencia de carga, aerodinámica, motor, caja, diferencial y ayudas.
import { torqueAt } from './cars.js'; import { GRIP, DRAG, mech } from './trackdata.js';
const G = 9.81, cl = (v, a, b) => v < a ? a : v > b ? b : v, KP = .1, AP = .135, APR = .112; // deslizamiento y deriva de agarre máximo
const mf = r => r < 1 ? r * (1.5 - .5 * r * r) : .8 + .2 / (1 + .9 * (r - 1) * (r - 1));
export const ASSISTS = { abs: true, tcs: 2, esc: true, auto: true, steer: 2, brake: false, line: 2 };
export class Vehicle {
  constructor(spec, geo, track) {
    this.p = spec; this.t = track; this.a = geo.front; this.bR = -geo.rear; const L = this.a + this.bR, s = spec.w * L; this.L = L; this.b = L - s === 0 ? .5 : L * spec.w; this.a = L - this.b; // a: CG→eje delantero, b: CG→eje trasero
    this.cz = geo.front - this.a; this.half = { l: (geo.len || 4.5) / 2, w: geo.hw || .98, c: geo.mid || 0 }; // cz: posición del CG en el modelo
    this.om = [0, 0, 0, 0]; this.ang = [0, 0, 0, 0]; this.Fz = [0, 0, 0, 0]; this.slip = [0, 0, 0, 0]; this.surf = [0, 0, 0, 0]; this.abs = [1, 1, 1, 1]; this.comp = [0, 0, 0, 0];
    this.x = this.z = this.y = this.yaw = this.u = this.v = this.r = this.ax = this.ay = 0; this.gear = 1; this.rpm = spec.idle; this.shiftT = 0; this.delta = 0; this.thr = 0; this.brk = 0; this.tc = 1; this.pitch = this.roll = this.vp = this.vr = 0; this.pr = {}; this.s = 0; this.d = 0; this.hit = 0; this.scrape = 0; this.draft = 0; this.slide = this.kerbs = this.rel = this.slopeL = 0;
    this.assist = { ...ASSISTS }; this.inp = { steer: 0, thr: 0, brk: 0, hand: 0 }; this.slopeP = this.slopeR = 0; this.as = {};
  }
  place(s, d, v = 0) { const q = this.t.pos(s, d); this.x = q.x; this.z = q.z; this.y = q.y; this.yaw = q.yaw; this.u = v; this.v = this.r = this.ax = this.ay = 0; this.s = s; this.d = d; this.gear = 1; this.delta = 0; for (let i = 0; i < 4; i++) this.om[i] = v / this.p.tyreR; if (v > 5) while (this.gear < this.p.gears.length && this.rpmAt(this.gear) > this.p.redline * .8) this.gear++; this.sense(); }
  rpmAt(g) { const o = this.p.drive === 'FWD' ? (this.om[0] + this.om[1]) / 2 : this.p.drive === 'RWD' ? (this.om[2] + this.om[3]) / 2 : (this.om[0] + this.om[1] + this.om[2] + this.om[3]) / 4; return Math.abs(o) * this.p.gears[Math.max(0, g - 1)] * this.p.final * 9.549; }
  get kmh() { return Math.abs(this.u) * 3.6; }
  shift(d) { const g = this.gear + d; if (g < -1 || g > this.p.gears.length || this.shiftT > 0) return false; if (g === 0) { if (this.u > 2 && d < 0) return false; this.gear = d < 0 ? -1 : 1; } else { if (d < 0 && g > 0 && this.rpmAt(g) > this.p.redline * 1.03) return false; if (g === -1 && this.u > 2) return false; this.gear = g; } this.shiftT = this.p.shift; this.shifted = d; return true; }
  sense() { const t = this.t; t.project(this.x, this.z, this.s, this.pr); this.s = this.pr.s; this.d = this.pr.d; this.y = t.height(this.s, this.d); const h = Math.atan2(this.pr.tx, this.pr.tz); this.rel = Math.atan2(Math.sin(this.yaw - h), Math.cos(this.yaw - h)); const cp = Math.cos(this.rel), sp = Math.sin(this.rel), P = t.at(t.pitch, this.s), w = t.at(t.w, this.s), B = Math.abs(this.d) < w ? t.at(t.bank, this.s) : 0; // B baja hacia la derecha
    this.slopeP = P * cp + B * sp; this.slopeL = -P * sp + B * cp; } // subida hacia delante y hacia la izquierda
  step(dt) {
    const p = this.p, A = this.assist, I = this.inp, t = this.t, R = p.tyreR, m = p.mass, L = this.L; this.sense();
    const sp = Math.hypot(this.u, this.v), fwd = Math.max(Math.abs(this.u), .5), vertK = t.at(t.vk, this.s);
    // --- dirección -------------------------------------------------------------------------
    const beta = Math.atan2(this.v, fwd), bf = Math.atan2(this.v + this.r * this.a, fwd), sgn = this.u >= -.5 ? 1 : -1; let dt_;
    const mu0 = p.mu * (p.camberGain || 1);
    if (I.delta != null) dt_ = cl(I.delta, bf - AP * 1.35, bf + AP * 1.35);
    else { const geoLim = Math.min(.55, Math.atan(L * mu0 * G / Math.max(25, sp * sp)) + AP * .95); dt_ = I.steer * geoLim; if (A.steer && sp > 6 && sgn > 0) { const k = A.steer > 1 ? 1 : .55; dt_ += cl(beta, -.5, .5) * k * cl((Math.abs(beta) - .03) * 9, 0, 1); const lim = AP * (A.steer > 1 ? 1.06 : 1.3); dt_ = cl(dt_, bf - lim, bf + lim); } }
    dt_ = cl(dt_, -.6, .6); const rate = (I.delta != null ? 5 : I.analog ? 6 : 3.2) * dt; this.delta += cl(dt_ - this.delta, -rate, rate);
    // --- pedales y ayudas ------------------------------------------------------------------
    let thr = I.thr, brk = I.brk; const rev = this.gear === -1;
    if (A.auto) { if (!rev && brk > .3 && this.u < .8 && thr < .1) { this.gear = -1; this.shiftT = .15; } else if (rev && thr > .2 && this.u > -1) { this.gear = 1; this.shiftT = .15; } if (this.gear === -1) { const q = thr; thr = brk; brk = q; } }
    if (this.holdB) { brk = 1; thr = Math.min(thr, 1); }
    this.thr += cl(thr - this.thr, -12 * dt, 7 * dt); this.brk += cl(brk - this.brk, -14 * dt, 9 * dt);
    const drv = p.drive === 'FWD' ? [1, 1, 0, 0] : p.drive === 'RWD' ? [0, 0, 1, 1] : [1, 1, 1, 1]; let sl = 0; for (let i = 0; i < 4; i++) if (drv[i]) sl = Math.max(sl, (this.om[i] * R - Math.abs(this.u)) / Math.max(Math.abs(this.u), 4));
    let tgt = 1; if (A.tcs && this.gear > 0) { const lim = (A.tcs > 1 ? .075 : .15); tgt = cl(1 - (sl - lim) * (A.tcs > 1 ? 14 : 7), .04, 1); if (A.tcs > 1 && sp > 8) tgt = Math.min(tgt, cl(1.25 - Math.abs(beta) * 3, .2, 1)); } this.tc += (tgt - this.tc) * Math.min(1, dt * 40); this.tcOn = this.tc < .9 && this.thr > .1;
    // --- motor y caja ----------------------------------------------------------------------
    this.shiftT = Math.max(0, this.shiftT - dt); const g = this.gear, ratio = (g > 0 ? p.gears[g - 1] : -p.gears[0] * .95) * p.final, wr = this.rpmAt(Math.abs(g)); let er = wr;
    const launch = p.idle + (p.redline * .5 - p.idle) * this.thr; if (er < launch && Math.abs(g) === 1) er = this.rpm + (launch - this.rpm) * Math.min(1, dt * 9); er = Math.max(er, p.idle * .9);
    if (this.holdB) er = this.rpm + ((p.idle + (p.redline * .62 - p.idle) * this.thr) - this.rpm) * Math.min(1, dt * 7); if (this.shiftT > 0) er = this.rpm + (wr - this.rpm) * Math.min(1, dt * 16); this.rpm = cl(er, p.idle * .85, p.redline * 1.04);
    if (A.auto && g > 0 && this.shiftT <= 0 && !this.holdB) { this.shD = (this.shD || 0) - dt; const spin = sl > .25, road = Math.abs(this.u) / R * ratio * 9.549; if ((road > p.redline * (.9 + .06 * this.thr) || wr > p.redline * 1.02 && road > p.redline * .86) && g < p.gears.length && !spin) { this.shift(1); this.shD = .5; } else if (g > 1 && this.shD <= 0) { const dn = this.rpmAt(g - 1); if (dn < p.redline * (this.brk > .2 ? .88 : .35 + .42 * this.thr)) { this.shift(-1); this.shD = this.brk > .2 ? .16 : .45; } } }
    let Te = 0; const cut = this.rpm >= p.redline * 1.035; if (this.shiftT <= 0 && !this.holdB) { Te = this.thr * this.tc * (cut ? 0 : torqueAt(p.torque, this.rpm)); if (this.thr < .1 && wr > p.idle * 1.1) Te -= p.maxTorque * .11 * (this.rpm / p.redline) * (1 - this.thr * 10); }
    const Tw = Te * ratio * .9; this.load = this.thr;
    // --- cargas verticales -----------------------------------------------------------------
    const q = .6 * sp * sp, dr = 1 - this.draft * .38, N = m * G * Math.max(.1, 1 + vertK * this.u * this.u / G), LF = q * p.clF * (1 - this.draft * .18), LR = q * p.clR, k = Math.min(1, dt * 14 * (1 + .35 * (p.stiff || 0)));
    this.fax = (this.fax || 0) + (this.ax - (this.fax || 0)) * k; this.fay = (this.fay || 0) + (this.ay - (this.fay || 0)) * k;
    const lt = m * this.fax * p.cgH / L, ty = m * this.fay * p.cgH / p.track, zf = N * this.b / L - lt + LF, zr = N * this.a / L + lt + LR, tf = ty * p.arb, tr = ty * (1 - p.arb);
    const F = this.Fz; F[0] = zf / 2 - tf; F[1] = zf / 2 + tf; F[2] = zr / 2 - tr; F[3] = zr / 2 + tr; // 0/2 izquierda: se descarga al girar a la izquierda (ay>0)
    for (const [i, j] of [[0, 1], [2, 3]]) { if (F[i] < 0) { F[j] += F[i]; F[i] = 0; } if (F[j] < 0) { F[i] += F[j]; F[j] = 0; } F[i] = Math.max(0, F[i]); F[j] = Math.max(0, F[j]); }
    // --- ruedas ----------------------------------------------------------------------------
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), F0 = m * G / 4; let fx = 0, fy = 0, mz = 0, slide = 0, sc = 0;
    let esc = [0, 0, 0, 0]; if (A.esc && this.u > 8) { const rr = cl(this.u * this.delta / (L + .0025 * L * this.u * this.u), -mu0 * G / this.u, mu0 * G / this.u), e = this.r - rr; if (Math.abs(e) > .12 && Math.abs(beta) > .05) { const f = cl((Math.abs(e) - .12) * 1.6, 0, .55); this.escOn = 1; esc[e > 0 ? 1 : 0] = f; this.tc = Math.min(this.tc, 1 - f); } else this.escOn = 0; }
    const wOm = [(this.om[0] + this.om[1]) / 2, (this.om[2] + this.om[3]) / 2], dShare = p.drive === 'AWD' ? [1 - p.rearSplit, p.rearSplit] : p.drive === 'FWD' ? [1, 0] : [0, 1];
    for (let i = 0; i < 4; i++) {
      const fr = i < 2, lx = fr ? this.a : -this.b, ly = (i % 2 ? -1 : 1) * p.track / 2, uw = this.u - this.r * ly, vw = this.v + this.r * lx, de = fr ? this.delta : 0, c = Math.cos(de), s = Math.sin(de), ul = uw * c + vw * s, vl = vw * c - uw * s;
      const wx = this.x + sy * lx + cy * ly, wz = this.z + cy * lx - sy * ly, rel = this.rel, dd = this.d + (-ly * Math.cos(rel)) - lx * Math.sin(rel), ss = this.s + (lx * Math.cos(rel) - ly * Math.sin(rel)) / t.ds, sf = t.surface(ss, dd); this.surf[i] = sf; void wx; void wz;
      const Fz = F[i], den = Math.max(Math.abs(ul), 3), mu = mu0 * GRIP[sf] * mech(p, sf, t.kind) * (1 - .07 * (Fz / F0 - 1)) * (fr ? .985 : p.rearMu) * (this.gripK || 1), sx = (this.om[i] * R - ul) / den, syy = -vl / den, nx = sx / KP, ny = syy / (fr ? AP : APR), rho = Math.hypot(nx, ny), f = mu * Fz * mf(rho) / Math.max(rho, 1e-4), Fx = f * nx, Fy = f * ny;
      // pares en la rueda
      const ax = fr ? 0 : 1; let T = drv[i] ? Tw * dShare[ax] / 2 : 0; if (drv[i]) T -= (this.om[i] - wOm[ax]) * (40 + 420 * p.diff); if (p.drive === 'AWD') T -= (wOm[ax] - (wOm[0] + wOm[1]) / 2) * 60;
      let B = (this.brk * p.brake * 1.25 * (fr ? p.bias : 1 - p.bias) / 2 + esc[i] * p.brake * .4); if (A.abs && Math.abs(this.u) > 2) { const e = -sx * Math.sign(ul); this.abs[i] = cl(this.abs[i] + (e > .1 ? -28 : 16) * dt, .12, 1); B *= this.abs[i]; } else this.abs[i] = 1; if (!fr && I.hand) B += 2600 * I.hand;
      B += DRAG[sf] * Fz * R * .6; const Iw = 1.25 + (drv[i] ? p.inertia * ratio * ratio / (p.drive === 'AWD' ? 4 : 2) * (this.shiftT > 0 ? .1 : 1) : 0), kk = f / KP * R / den; let o = this.om[i] + dt * (T - Fx * R) / Iw / (1 + dt * kk * R / Iw); const db = dt * B / Iw / (1 + dt * kk * R / Iw); o = Math.abs(o) <= db ? 0 : o - Math.sign(o) * db; this.om[i] = o; this.ang[i] = (this.ang[i] + o * dt) % 6.2831853;
      const X = Fx * c - Fy * s - Math.sign(uw) * DRAG[sf] * Fz * (Math.abs(uw) > .2 ? .7 : 0) * (sf === 2 || sf === 3 ? 1 + Math.abs(uw) / 13 : 1), Y = Fx * s + Fy * c; fx += X; fy += Y; mz += lx * Y - ly * X; this.slip[i] = rho * cl(sp / 4 + Math.abs(sx) * 2, 0, 1); slide = Math.max(slide, this.slip[i]); if (sf === 1) sc++;
    }
    this.kerbs = sc; this.slide = slide;
    // --- resistencia, pendiente, integración -----------------------------------------------
    fx -= .6 * p.cd * dr * this.u * Math.abs(this.u) + m * G * this.slopeP; fy -= m * G * this.slopeL + .6 * 1.6 * this.v * Math.abs(this.v);
    const ax = fx / m, ay = fy / m; this.ax = ax; this.ay = ay; this.u += (ax + this.v * this.r) * dt; this.v += (ay - this.u * this.r) * dt; this.r += mz / p.izz * dt; if (sp < 2.5) { const d = Math.exp(-dt * 6); this.v *= d; this.r *= d; }
    if ((this.brk > .1 || this.holdB) && sp < .35 && this.thr < .05 || this.holdB) { this.u = this.v = this.r = 0; for (let i = 0; i < 4; i++) this.om[i] = 0; }
    this.yaw += this.r * dt; this.x += (sy * this.u + cy * this.v) * dt; this.z += (cy * this.u - sy * this.v) * dt; this.walls(dt);
    // --- balanceo y cabeceo visibles -------------------------------------------------------
    const tp = cl(-this.fax * .0032 / p.spring[0] * 2, -.05, .05), trr = cl(this.fay * .0045 / p.spring[0] * 2, -.08, .08); this.vp += ((tp - this.pitch) * 130 - this.vp * 15) * dt; this.pitch += this.vp * dt; this.vr += ((trr - this.roll) * 130 - this.vr * 15) * dt; this.roll += this.vr * dt;
  }
  walls(dt) {
    const t = this.t, h = this.half, c = Math.cos(this.rel), s = Math.sin(this.rel); this.scrape = Math.max(0, this.scrape - dt * 4);
    for (const lx of [h.l + h.c - this.cz, -h.l + h.c - this.cz]) for (const ly of [h.w, -h.w]) {
      const d = this.d - ly * c - lx * s, ss = this.s + (lx * c - ly * s) / t.ds, sd = d > 0 ? 1 : -1, over = Math.abs(d) - t.wall(ss, sd); if (over <= 0) continue;
      const nx = this.pr.tz * sd, nz = -this.pr.tx * sd; this.x += nx * over * .6; this.z += nz * over * .6; // normal hacia dentro
      const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), nu = nx * sy + nz * cy, nl = nx * cy - nz * sy, pu = this.u - this.r * ly, pv = this.v + this.r * lx, vn = pu * nu + pv * nl; if (vn >= 0) continue;
      const rn = lx * nl - ly * nu, im = 1 / this.p.mass + rn * rn / this.p.izz, j = -1.18 * vn / im, tu = -nl, tl = nu, vt = pu * tu + pv * tl, jt = -Math.sign(vt) * Math.min(.22 * j, Math.abs(vt) * this.p.mass * .5), rt = lx * tl - ly * tu;
      this.u += (nu * j + tu * jt) / this.p.mass; this.v += (nl * j + tl * jt) / this.p.mass; this.r += cl((rn * j + rt * jt) / this.p.izz, -1.2, 1.2); this.hit = Math.max(this.hit, -vn); this.scrape = 1; this.hitSide = sd;
    }
  }
}
// Recta llana para medir un auto con la misma física de la pista: 0-100, 0-200 y frenada 100-0.
const FLAT = { n: 4000, ds: 4, length: 16000, tx: 0, pitch: 0, bank: 0, w: 1, vk: 0, at(a) { return a === this.w ? 50 : 0; }, project(x, z, h, o) { o.s = z / 4; o.d = -x; o.tx = 0; o.tz = 1; return o; }, pos: (s, d) => ({ x: -d, z: s * 4, y: 0, yaw: 0 }), height: () => 0, surface: () => 0, wall: () => 60 };
export function measure(spec) {
  const v = new Vehicle(spec, { front: 1.45, rear: -1.35 }, FLAT); v.holdB = true; v.inp.thr = 1; let t = 0, a100 = 0, a200 = 0, d0 = 0, stop = 0; const h = 1 / 240; for (let i = 0; i < 120; i++) v.step(h); v.holdB = false;
  while (t < 26 && !a200) { v.step(h); t += h; if (!a100 && v.kmh >= 100) a100 = t; if (v.kmh >= 200) a200 = t; }
  v.place(0, 0, 100 / 3.6); v.inp.thr = 0; v.inp.brk = 1; v.brk = 1; v.assist.auto = false; d0 = v.z; for (t = 0; t < 8 && v.u > .5; t += h) v.step(h); stop = v.z - d0;
  return { a100, a200, stop };
}
// Equilibrio en curva rápida: >0 pierde antes el tren delantero (subvira), <0 el trasero (sobrevira). En %.
export function balance(p, geo = [1.45, 1.35], V = 40) {
  const L = geo[0] + geo[1], b = L * p.w, a = L - b, q = .6 * V * V, N = p.mass * G, F0 = N / 4, ay = p.mu * .9 * (1 + q * (p.clF + p.clR) / N), ty = p.mass * ay * G * p.cgH / p.track, zf = N * b / L + q * p.clF, zr = N * a / L + q * p.clR, cap = (z, t, k) => [z / 2 - t, z / 2 + t].reduce((s, f) => s + Math.max(0, f) * (1 - .07 * (Math.max(0, f) / F0 - 1)) * k, 0);
  return ((cap(zr, ty * (1 - p.arb), p.rearMu) / (a / L)) / (cap(zf, ty * p.arb, .985) / (b / L)) - 1) * 100;
}
// Choque entre autos: cajas orientadas (SAT) con impulso en el punto de contacto.
export function collide(A, B) {
  const dx = B.x - A.x, dz = B.z - A.z; if (dx * dx + dz * dz > 30 || Math.abs(A.y - B.y) > 2.5) return 0;
  const ax = [[Math.sin(A.yaw), Math.cos(A.yaw), 0], [Math.cos(A.yaw), -Math.sin(A.yaw), 1], [Math.sin(B.yaw), Math.cos(B.yaw), 2], [Math.cos(B.yaw), -Math.sin(B.yaw), 3]], ce = V => { const o = V.half.c - V.cz; return [V.x + Math.sin(V.yaw) * o, V.z + Math.cos(V.yaw) * o]; }, ca = ce(A), cb = ce(B), ddx = cb[0] - ca[0], ddz = cb[1] - ca[1];
  let best = 1e9, n; const ext = (V, x, z) => V.half.l * Math.abs(Math.sin(V.yaw) * x + Math.cos(V.yaw) * z) + V.half.w * Math.abs(Math.cos(V.yaw) * x - Math.sin(V.yaw) * z);
  for (const [x, z] of ax) { const D = ddx * x + ddz * z, o = ext(A, x, z) + ext(B, x, z) - Math.abs(D); if (o <= 0) return 0; if (o < best) { best = o; n = D > 0 ? [x, z] : [-x, -z]; } }
  const sup = (V, c, x, z) => { const f = Math.sin(V.yaw) * x + Math.cos(V.yaw) * z, l = Math.cos(V.yaw) * x - Math.sin(V.yaw) * z, a = cl(f * 6, -1, 1) * V.half.l, b = cl(l * 6, -1, 1) * V.half.w; return [c[0] + Math.sin(V.yaw) * a + Math.cos(V.yaw) * b, c[1] + Math.cos(V.yaw) * a - Math.sin(V.yaw) * b]; };
  const pa = sup(A, ca, n[0], n[1]), pb = sup(B, cb, -n[0], -n[1]), al = -n[1], bl = n[0], mid = Math.abs(n[0] * Math.sin(A.yaw) + n[1] * Math.cos(A.yaw)) > .7 ? .5 : .5, pt = [pa[0] * mid + pb[0] * (1 - mid), pa[1] * mid + pb[1] * (1 - mid)]; void al; void bl;
  const M = A.p.mass + B.p.mass, pA = best * B.p.mass / M, pB = best * A.p.mass / M; A.x -= n[0] * pA * .7; A.z -= n[1] * pA * .7; B.x += n[0] * pB * .7; B.z += n[1] * pB * .7;
  const W = V => [Math.sin(V.yaw) * V.u + Math.cos(V.yaw) * V.v, Math.cos(V.yaw) * V.u - Math.sin(V.yaw) * V.v], va = W(A), vb = W(B), ra = [pt[0] - A.x, pt[1] - A.z], rb = [pt[0] - B.x, pt[1] - B.z]; // giro +Y: v = r × ω → (ω z, -ω x)
  const rv = [(vb[0] + B.r * rb[1]) - (va[0] + A.r * ra[1]), (vb[1] - B.r * rb[0]) - (va[1] - A.r * ra[0])], vn = rv[0] * n[0] + rv[1] * n[1]; if (vn > 0) return 0;
  const ca_ = ra[1] * n[0] - ra[0] * n[1], cb_ = rb[1] * n[0] - rb[0] * n[1], j = -1.15 * vn / (1 / A.p.mass + 1 / B.p.mass + ca_ * ca_ / A.p.izz + cb_ * cb_ / B.p.izz);
  const ap = (V, v, s, c) => { v[0] += n[0] * j * s / V.p.mass; v[1] += n[1] * j * s / V.p.mass; V.r += cl(c * j * s / V.p.izz, -.8, .8); V.u = Math.sin(V.yaw) * v[0] + Math.cos(V.yaw) * v[1]; V.v = Math.cos(V.yaw) * v[0] - Math.sin(V.yaw) * v[1]; }; ap(A, va, -1, ca_); ap(B, vb, 1, cb_); return -vn;
}
