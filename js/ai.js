// Pilotos rivales: siguen la trazada con la misma física que el jugador, adelantan, se defienden y cometen errores.
const LA = .6, BK = .75; // anticipación de la dirección y confianza en los frenos
const cl = (v, a, b) => v < a ? a : v > b ? b : v;
export const DRIVERS = [['Lucía Ferrán', 'ESP'], ['Mateo Arrieta', 'ARG'], ['Ingrid Solvang', 'NOR'], ['Kenji Morita', 'JPN'], ['Aline Duarte', 'BRA'], ['Tomás Quiroga', 'COL'], ['Petra Novakova', 'CZE'], ['Idris Bello', 'NGA'], ['Camille Rouvier', 'FRA'], ['Diego Villaseca', 'MEX'], ['Oskar Lindqvist', 'SWE'], ['Renata Salcedo', 'PER']];
export const LEVELS = [{ name: 'Tranquilo', grip: .74, err: 1.4, bk: .68 }, { name: 'Parejo', grip: .85, err: 1, bk: .74 }, { name: 'Rápido', grip: .94, err: .6, bk: .78 }, { name: 'Implacable', grip: 1.01, err: .3, bk: .82 }];
export class Driver {
  constructor(car, level, seed = Math.random()) { this.c = car; this.lv = LEVELS[level]; this.sk = (seed - .5) * .035; this.off = 0; this.tgtOff = 0; this.errT = 8 + seed * 30; this.err = 0; this.aggr = .4 + seed * .6; this.stuck = 0; this.seed = seed; this.prep(); Object.assign(car.assist, { abs: true, tcs: 2, esc: true, auto: true, steer: 1 }); }
  prep() { this.vp = this.c.t.speedProfile(this.c.p, this.lv.grip + this.sk, this.lv.bk ?? BK); }
  update(dt, others, rubber = 0) {
    const c = this.c, t = c.t, n = t.n, v = Math.max(c.u, 0), I = c.inp; this.errT -= dt; if (this.errT < 0) { this.errT = (14 + Math.random() * 40) / this.lv.err; this.err = .6 + Math.random() * .8; } this.err = Math.max(0, this.err - dt);
    // tráfico: busca hueco a un lado u otro
    const look = 8 + v * .9, LN = t.length, w = t.at(t.w, c.s + v * .5 / t.ds), base = t.at(t.line, c.s + v * .45 / t.ds); let near = null, nd = 0, best = 1e9, side = 0, cap = 1e9;
    const kl = Math.abs(t.at(t.lk, c.s + v * .4 / t.ds)) * v * v / (c.p.mu * 9.81), dec = 6.5 * Math.sqrt(Math.max(.12, 1 - Math.min(1, kl) ** 2)); let rush = 0;
    for (const o of others) {
      if (o === c) continue; let ds = (o.s - c.s) * t.ds; if (ds > LN / 2) ds -= LN; if (ds < -LN / 2) ds += LN; if (Math.abs(ds) < 5.2) { const dd = o.d - c.d; if (Math.abs(dd) < 2.9) side += dd > 0 ? -1 : 1; }
      const ou = Math.max(0, o.u);
      // bandera amarilla: auto casi parado en un tramo rápido, todos levantan y se apartan con tiempo
      if (ds > 0 && ds < 260 && ou < 9 && t.at(this.vp, o.s) > 20) { cap = Math.min(cap, Math.sqrt(19 ** 2 + 2 * dec * .6 * Math.max(0, ds - 22))); if (ds < 110) rush = 1; }
      if (ds <= 0 || ds > look + Math.max(0, v * v - ou * ou) / 11) continue; const dv = v - ou, gap = ds - 4.8, lat = Math.abs(o.d - c.d), ttc = ds / Math.max(.6, dv); if (ttc < best) { best = ttc; near = o; nd = ds; }
      // si no da tiempo a apartarse, frena para no llegar más rápido de lo que va el de delante
      if (lat < 2.05) { if (ds < look) cap = Math.min(cap, ou + Math.max(-4, gap * .55)); if (gap < (2.25 - lat) / 2 * Math.max(0, dv) + 6) cap = Math.min(cap, Math.sqrt(ou * ou + 2 * dec * Math.max(0, gap - 1.5))); }
    }
    if (near) { const dv = v - near.u, far = 14 + v * .5 + Math.max(0, dv) * (near.u < 9 ? 3.6 : 2.2); if (dv > -1.5 && nd < far) { const sR = w - 1.1 - near.d, sL = near.d + w - 1.1, pick = this.pass ?? (sR > sL ? 1 : -1); this.pass = pick; if ((pick > 0 ? sR : sL) > 1.9) this.tgtOff = near.d + pick * 2.35 - base; else this.pass = pick > 0 ? -1 : 1; } } else { this.pass = null; this.tgtOff *= Math.exp(-dt * .8); }
    if (side) this.tgtOff += cl(side, -1, 1) * dt * 3.5; this.tgtOff = cl(this.tgtOff, -w * 2, w * 2); const lr = rush ? 4.2 : 2.6; this.off += cl(this.tgtOff - this.off, -dt * lr, dt * lr);
    // dirección: curvatura deseada → fuerza lateral → ángulo de deriva (modelo de neumático invertido)
    const La = Math.max(9, v * LA), s1 = c.s + v * .1 / t.ds, W = t.at(t.w, s1) - 1.15, tgt = cl(t.at(t.line, c.s) + this.off, -W, W), slope = (t.at(t.line, c.s + 1.5) - t.at(t.line, c.s - 1.5)) / (3 * t.ds), beta = Math.atan2(c.v, Math.max(v, 3));
    const eh = cl(-(c.rel + beta) - Math.atan(slope), -.6, .6), ed = cl(c.d - tgt, -4, 4); this.ed = ed; let kap = -t.at(t.lk, s1) + 1.7 * eh / La + ed / (La * La);
    if (v > 6) { const f = cl(kap * v * v / (c.p.mu * 9.81 + .6 * (c.p.clF + c.p.clR) * v * v / c.p.mass), -.97, .97), al = .135 * 2 * Math.sin(Math.asin(f) / 3), bf = Math.atan2(c.v + c.r * c.a, v); I.delta = bf + al + cl(v * kap - c.r, -.6, .6) * .09; } else I.delta = Math.atan(c.L * cl(kap, -.25, .25));
    if (Math.abs(c.rel) > .8) I.delta = -Math.sign(c.rel) * .5 * (c.u < 0 ? -1 : 1); I.steer = cl(I.delta / .3, -1, 1);
    // velocidad: perfil de la trazada un poco por delante
    const sa = c.s + v * .12 / t.ds; let vt = t.at(this.vp, sa) * (1 + rubber) * (1 + this.err * .05 * 0); if (this.err > 0) vt *= 1.035; const dev = Math.abs(c.d - t.at(t.line, c.s)); if (dev > 2) vt *= 1 - Math.min(.1, (dev - 2) * .02); vt = Math.min(vt, near && near.u < 3 && nd > 5.4 ? Math.max(cap, 4.5) : cap);
    const e = vt - v; I.thr = e > 0 ? cl(.25 + e * .6, 0, 1) : 0; I.brk = e < -.6 ? cl(-e * .28, 0, 1) : 0; I.hand = 0; if (c.p.drive !== 'RWD' && v > 6) { const use = Math.abs(kap) * v * v / (c.p.mu * 9.81 + .6 * (c.p.clF + c.p.clR) * v * v / c.p.mass), wide = Math.max(0, this.ed * Math.sign(kap)); I.thr *= cl(1.35 - use * .75 - wide * .35, .1, 1); } if (Math.abs(c.rel) > .5 && v > 5) { I.thr *= .4; }
    // atascado: marcha atrás breve y, si no, recolocación
    if (!c.holdB && Math.abs(c.u) < 1.2) this.stuck += dt; else this.stuck = Math.max(0, this.stuck - dt * 2); if (Math.abs(c.rel) > 1.9 && !c.holdB) this.stuck += dt; if (this.stuck > 3.2) { this.stuck = 0; c.place(c.s, t.at(t.line, c.s), 8); }
  }
}
