// Marcador en carrera, minimapa, avisos y controles táctiles.
import { fmt, CAMS } from './race.js';
const $ = (r, s) => r.querySelector(s);
const ARR = '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M27 6 11 20l16 14z"/></svg>';
export class Hud {
  constructor(root, R, input, opt) {
    this.R = R; this.o = opt; const el = this.el = document.createElement('div'), car = R.o.mode === 'carrera'; el.className = 'hud m-' + opt.touch; el.innerHTML = `
      <div class="caja h-pos">${car ? '<b data-h="pos"></b>' : ''}<small data-h="lap"></small></div>
      ${car ? '<div class="caja h-tab" data-h="tab"></div>' : ''}
      <div class="caja h-tie"><b data-h="t"></b><span>Última <i data-h="last" style="font-style:normal"></i></span><span>Mejor <i data-h="best" style="font-style:normal"></i></span>${car ? '' : '<span data-h="dl">Fantasma <i data-h="dv" style="font-style:normal"></i></span>'}</div>
      <div class="caja h-map"><canvas width="300" height="300"></canvas></div>
      <div class="rad l"></div><div class="rad r"></div>
      <div class="caja h-vel"><div class="rpm"><s></s></div><span class="mar" data-h="g"></span><div class="ayu"><i data-a="abs">ABS</i><i data-a="tc">Tracción</i><i data-a="esc">Estabilidad</i><i data-a="ab">Freno auto</i></div><span class="kmh" data-h="k"></span><div class="ped"><span><s data-p="b"></s></span><span><s data-p="t"></s></span></div></div>
      <div class="caja h-msg" role="status"></div><div class="luz" hidden>${'<i></i>'.repeat(5)}</div>
      <div class="caja h-ini"></div>
      <div class="tac"><div id="volante"><svg viewBox="0 0 130 130"><circle cx="65" cy="65" r="56"/><path d="M12 62h34m38 0h34M65 84v34"/><circle cx="65" cy="65" r="17"/></svg></div>
        <div class="iz" data-t="l" aria-label="Girar a la izquierda">${ARR}</div><div class="de" data-t="r" aria-label="Girar a la derecha">${ARR.replace('<svg', '<svg style="transform:scaleX(-1)"')}</div>
        <div class="gas" data-t="thr">Gas</div><div class="fre" data-t="brk">Freno</div><div class="man" data-t="hand">Freno de mano</div>
        <div class="up" data-t="e" data-e="up">+</div><div class="dn" data-t="e" data-e="down">−</div><div class="cam" data-t="e" data-e="cam">Cámara</div><div class="res" data-t="e" data-e="reset">A la pista</div></div>
      <button class="h-pau" data-a="pausa">Pausa</button>`;
    root.replaceChildren(el); this.c = {}; el.querySelectorAll('[data-h]').forEach(e => this.c[e.dataset.h] = e); this.ai = {}; el.querySelectorAll('.ayu [data-a]').forEach(e => this.ai[e.dataset.a] = e); this.pd = { b: $(el, '[data-p=b]'), t: $(el, '[data-p=t]') }; this.rpm = $(el, '.rpm s'); this.msg = $(el, '.h-msg'); this.luz = $(el, '.luz'); this.ini = $(el, '.h-ini'); this.rl = $(el, '.rad.l'); this.rr = $(el, '.rad.r'); this.v = new Map(); input.bindTouch(el); this.map(); this.device(input.last); this.n = 0; if (opt.autoThr) $(el, '.gas').hidden = true;
    const A = R.me.v.assist; this.ai.abs.hidden = !A.abs; this.ai.tc.hidden = !A.tcs; this.ai.esc.hidden = !A.esc; this.ai.ab.hidden = !A.brake; el.classList.toggle('manual', !A.auto);
  }
  device(d) { this.el.classList.toggle('tocar', d === 'touch'); const a = this.o.touch, t = d === 'touch' ? [[a === 'inclinar' ? 'Inclina el equipo' : a === 'volante' ? 'Desliza el volante' : 'Flechas', 'girar'], this.o.autoThr ? ['Automático', 'acelerar'] : ['Gas', 'acelerar'], ['Freno', 'frenar y marcha atrás']] : d === 'pad' ? [['Palanca', 'girar'], ['R2', 'acelerar'], ['L2', 'frenar'], ['△ o Y', 'cámara'], ['□ o X', 'volver a la pista']] : [['← →', 'girar'], ['↑', 'acelerar'], ['↓', 'frenar'], ['C', 'cámara'], ['R', 'volver a la pista']]; if (!this.R.me.v.assist.auto) t.splice(3, 0, d === 'touch' ? ['+ y −', 'cambiar marcha'] : d === 'pad' ? ['R1 y L1', 'cambiar marcha'] : ['E y Q', 'cambiar marcha']); this.ini.innerHTML = t.map(([k, v]) => `<span><b>${k}</b> ${v}</span>`).join(''); }
  set(k, v) { if (this.v.get(k) === v) return; this.v.set(k, v); this.c[k].textContent = v; }
  map() { const T = this.R.T, c = this.cv = $(this.el, '.h-map canvas'), x0 = Math.min(...T.x), x1 = Math.max(...T.x), z0 = Math.min(...T.z), z1 = Math.max(...T.z), k = 268 / Math.max(x1 - x0, z1 - z0); this.mp = (x, z) => [150 + (x - (x0 + x1) / 2) * k, 150 + (z - (z0 + z1) / 2) * k]; const b = this.bg = document.createElement('canvas'); b.width = b.height = 300; const g = b.getContext('2d'); g.lineJoin = 'round'; for (const [w, s] of [[11, 'rgba(255,255,255,.95)'], [6, '#4a5870']]) { g.beginPath(); for (let i = 0; i < T.n; i += 2) g.lineTo(...this.mp(T.x[i], T.z[i])); g.closePath(); g.lineWidth = w; g.strokeStyle = s; g.stroke(); } g.beginPath(); const [a, d] = this.mp(T.x[0], T.z[0]); g.fillStyle = '#fff'; g.fillRect(a - 7, d - 7, 14, 14); this.g = c.getContext('2d'); }
  update() {
    const R = this.R, me = R.me, v = me.v, o = R.o, car = o.mode === 'carrera', run = R.state === 'race' || R.state === 'finish'; this.n++;
    this.el.classList.toggle('intro', R.state === 'intro'); this.el.classList.toggle('fin', R.state === 'finish'); this.el.classList.toggle('cabina', R.camI === 3 && R.state !== 'finish');
    this.set('k', String(Math.round(v.kmh))); this.set('g', v.gear < 0 ? 'R' : run ? String(v.gear) : 'N'); this.rpm.style.transform = `scaleX(${Math.min(1, v.rpm / v.p.redline).toFixed(3)})`; this.pd.b.style.transform = `scaleX(${v.brk.toFixed(2)})`; this.pd.t.style.transform = `scaleX(${v.thr.toFixed(2)})`;
    this.ai.abs.classList.toggle('on', v.brk > .1 && Math.min(...v.abs) < .9); this.ai.tc.classList.toggle('on', !!v.tcOn); this.ai.esc.classList.toggle('on', !!v.escOn); this.ai.ab.classList.toggle('on', !!R.ab);
    if (this.mt !== R.msg?.text) { this.mt = R.msg?.text; if (this.mt) this.msg.textContent = this.mt; this.msg.classList.toggle('on', !!this.mt); }
    const L = R.state === 'lights'; if (L !== !this.luz.hidden) this.luz.hidden = !L; if (L && this.ln !== R.lampN) { this.ln = R.lampN;[...this.luz.children].forEach((e, i) => e.classList.toggle('on', i < R.lampN)); }
    if (this.n % 4) return; this.set('t', fmt(me.fin && car ? me.last : me.lap > 0 ? me.lapT : 0)); this.set('last', fmt(me.last)); this.set('best', fmt(me.best));
    if (car) { this.set('pos', `${me.pos}/${R.cars.length}`); this.set('lap', `Vuelta ${Math.max(1, Math.min(me.lap, o.laps))} de ${o.laps}${me.pen ? ` +${me.pen.toFixed(1).replace('.', ',')} s` : ''}`); } else { this.set('lap', me.lap < 1 ? 'Vuelta lanzada' : `Vuelta ${me.lap}${me.cut ? ', no cuenta' : ''}`); this.delta(); }
    let l = 0, r = 0; const sy = Math.sin(v.yaw), cy = Math.cos(v.yaw); for (const c of R.cars) { if (c === me) continue; const dx = c.v.x - v.x, dz = c.v.z - v.z, f = dx * sy + dz * cy, t = dx * cy - dz * sy; if (Math.abs(f) < 5.5 && Math.abs(t) < 5) t > 0 ? l = 1 : r = 1; } this.rl.classList.toggle('on', !!l && run); this.rr.classList.toggle('on', !!r && run);
    const g = this.g; g.clearRect(0, 0, 300, 300); g.drawImage(this.bg, 0, 0); for (const c of [...R.cars].reverse()) { const [x, y] = this.mp(c.v.x, c.v.z), m = c === me; g.beginPath(); g.arc(x, y, m ? 11 : 8, 0, 7); g.fillStyle = m ? '#3f93ff' : '#f7c33a'; g.fill(); g.lineWidth = 3; g.strokeStyle = m ? '#fff' : '#12213a'; g.stroke(); }
    if (car && this.n % 20 === 0) { const K = R.rank, i = K.indexOf(me), a = Math.max(0, Math.min(K.length - 6, i - 3)), T = R.T.length; this.c.tab.innerHTML = K.slice(a, a + 6).map(c => { const d = (c.prog - me.prog) * T / Math.max(15, me.v.u); return `<div class="${c === me ? 'yo' : ''}"><span>${c.pos}</span><span>${c.name}</span><span>${c === me ? '' : c.fin ? 'Meta' : (d > 0 ? '−' : '+') + Math.min(99, Math.abs(d)).toFixed(1)}</span></div>`; }).join(''); }
  }
  delta() { const R = this.R, g = R.ghost, me = R.me; if (!g || me.lap < 1) { this.set('dv', '--'); return; } const r = g.r; let i = Math.min(this.gi || 0, r.length - 2); if (me.lapT < .5) i = 0; while (i < r.length - 2 && r[i + 1][4] < me.v.s) i++; while (i > 0 && r[i][4] > me.v.s) i--; this.gi = i; const a = r[i], b = r[i + 1], f = Math.max(0, Math.min(1, (me.v.s - a[4]) / Math.max(.1, b[4] - a[4]))), d = me.lapT - (i + f + 1) * .1; this.set('dv', (d > 0 ? '+' : '−') + Math.abs(d).toFixed(2)); this.c.dl.className = d > 0 ? 'mas' : 'menos'; }
}
export { CAMS };
