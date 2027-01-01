// Autos ficticios: datos de ingeniería, carácter visual y cálculo de mejoras.
// torque: [rpm, Nm]. w = reparto de peso delantero. cl en m² (sustentación negativa a cada eje).
// trasera: junta del portón, hueco de matrícula y rejilla inferior. y = alturas en metros
const REAR = (seam, plate, low, w = .6) => `{ float k=rear*(1.-up); float l=m(abs(f.y-${seam}-.03*f.x*f.x)-.0045)*step(f.x,${w + .12}); l=max(l,m(abs(f.x-${w + .12})-.004)*step(f.y,${seam}+.02)*step(${plate},f.y)); gDark=max(gDark,l*k); col*=1.-.93*l*k; float a=smoothstep(.05,0.,f.y-${seam})*step(f.y,${seam}+.001)*.18*k; col*=1.-a;
      float d=box(f-vec2(0.,${plate}),vec2(.3,.085),.03); col*=1.-.5*m(d)*k; d=abs(d); col*=1.-.5*smoothstep(.012,0.,d)*k;
      d=box(f-vec2(0.,${low}),vec2(${w},.05),.035); float q=m(d)*k; gDark=max(gDark,q); vec2 h=abs(fract(vec2(f.x+f.y,f.x-f.y)*22.1)-.5); col=mix(col,vec3(.006)+.045*smoothstep(.34,.46,max(h.x,h.y)),q);
      d=box(f-vec2(.78,${low}+.02),vec2(.075,.014),.008); q=m(d)*k; gDark=max(gDark,q);gGloss=max(gGloss,q); col=mix(col,vec3(.35,.01,.01),q); }`;
// salida de aire lateral tras la rueda delantera
const VENT = (z, y, w, h) => `{ vec2 q=vec2(p.z-${z}+.25*(p.y-${y}),p.y-${y}); float d=box(q,vec2(${w},${h}),.02), k=m(d)*side; gDark=max(gDark,k); col=mix(col,vec3(.008)+.05*step(.6,fract(q.x*28.)),k); }`;
const LOUVER = (x, z, w, l) => `{ vec2 q=vec2(ax-${x},p.z-${z}); float d=box(q,vec2(${w},${l}),.02), k=m(d)*up; gDark=max(gDark,k); col=mix(col,vec3(.006)+.05*smoothstep(.5,.9,fract(q.y*22.)),k); }`;
const LED = (d, e = '.9,.95,1.') => `{ float d=${d}; float k=m(d)*front; gDark=max(gDark,k); gGloss=max(gGloss,k); col=mix(col,vec3(.012),k); gEmit+=vec3(${e})*uLight*front`;
export const CARS = {
  lince: {
    id: 'lince', name: 'Lince 1.6T', maker: 'Talavera', kind: 'Compacto deportivo', note: 'Tracción delantera, corto y ágil. Perdona errores y vuela en lo lento.',
    drive: 'FWD', tyreW: [.225, .225], cyl: 4, sound: { pitch: 1, rough: .35, turbo: .8 },
    phys: { mass: 1210, w: .62, cgH: .5, track: 1.66, tyreR: .36, izz: 1750, mu: 1.02, cd: .68, clF: .04, clR: .1, redline: 7000, idle: 950, final: 5.05, gears: [3.3, 2.05, 1.45, 1.12, .9, .75], torque: [[1000, 170], [2000, 285], [3000, 320], [4500, 318], [5800, 290], [7000, 225]], brake: 3900, bias: .66, diff: .25, spring: [1.9, 1.95], arb: .5, inertia: .17 },
    setup: { color: '#f2b705', color2: '#14171c', finish: 'solido', stripe: 0, roof: 1, accent: '#3a3320', rim: 1, rimColor: '#16181b', caliper: '#e8e8e8', wing: 1, splitter: 0 },
    face: `vec2 c=f-vec2(.6,.72); ${LED('box(c-vec2(0.,-.03*c.x),vec2(.185,.085),.06)')}*(m(abs(length(c-vec2(.06,0.))-.055)-.007)*5.+m(box(c-vec2(-.1,-.03),vec2(.045,.006),.005))*3.); }
      { float d=box(f-vec2(0.,.47),vec2(.56,.085),.05); float k=m(d)*front; gDark=max(gDark,k); col=mix(col,vec3(.008)+.03*step(.5,fract(f.y*34.)),k); d=box(f-vec2(0.,.655),vec2(.38,.018),.015); k=m(d)*front; gDark=max(gDark,k); col=mix(col,vec3(.008),k); }
      { float d=box(f-vec2(.66,.83),vec2(.14,.075),.04); float k=m(d)*rear; gDark=max(gDark,k);gGloss=max(gGloss,k); col=mix(col,vec3(.16,.005,.005),k); gEmit+=vec3(1.,.03,.01)*rear*m(abs(box(f-vec2(.66,.83),vec2(.1,.04),.02))-.008)*(1.2+uBrake*9.); } ${REAR('.93', '.63', '.36', .5)}`, kit: { plate: .63, tips: [[.5, .3, .045]], badge: 'TALAVERA', by: .8, dimTop: 1, sill: '#1b1d20' },
  },
  aurea: {
    id: 'aurea', name: 'Áurea GT', maker: 'Talavera', kind: 'Deportivo clásico', note: 'Motor delantero y tracción trasera con pesos parejos. El más equilibrado para aprender a fondo.',
    drive: 'RWD', tyreW: [.245, .275], cyl: 6, sound: { pitch: 1.05, rough: .2, turbo: .15 },
    phys: { mass: 1420, w: .51, cgH: .47, track: 1.74, tyreR: .375, izz: 2250, mu: 1.08, cd: .66, clF: .12, clR: .2, redline: 7800, idle: 900, final: 4.4, gears: [3.6, 2.3, 1.65, 1.27, 1, .82], torque: [[1000, 290], [2500, 400], [4000, 455], [5500, 470], [6800, 435], [7800, 360]], brake: 4900, bias: .6, diff: .4, spring: [2.1, 2.1], arb: .55, inertia: .2 },
    setup: { color: '#0d4a42', color2: '#e6dfcf', finish: 'metal', stripe: 0, accent: '#9a5b2c', rim: 0, rimColor: '#c9a45a', caliper: '#c9a45a', wing: 0, splitter: 0 },
    face: `vec2 c=f-vec2(.63,.685); ${LED('box(vec2(c.x,c.y-.16*c.x),vec2(.2,.048),.04)')}*(m(abs(box(vec2(c.x,c.y-.16*c.x),vec2(.17,.026),.02))-.005)*5.); }
      { float d=box(f-vec2(0.,.45),vec2(.46,.1),.09); float k=m(d)*front; gDark=max(gDark,k); col=mix(col,vec3(.008)+.06*smoothstep(.3,.5,abs(fract(f.x*26.)-.5)),k); }
      { float d=seg(vec2(ax,p.y),vec2(.3,.79),vec2(.8,.81))-.022; float k=m(d-.018)*rear; gDark=max(gDark,k);gGloss=max(gGloss,k); col=mix(col,vec3(.1,.003,.003),k); gEmit+=vec3(1.,.03,.01)*rear*m(d)*(1.2+uBrake*9.); } ${REAR('.88', '.6', '.35', .55)} ${VENT('.62', '.6', '.05', '.07')}`, kit: { plate: .6, tips: [[.52, .3, .04], [.42, .3, .04]], badge: 'ÁUREA', by: .71, dimTop: 1, sill: 0, tail: 1 },
  },
  brontes: {
    id: 'brontes', name: 'Brontes V8', maker: 'Calder', kind: 'Muscle', note: 'Muchísimo par y cola nerviosa. Salir suave de la curva es todo.',
    drive: 'RWD', tyreW: [.255, .305], cyl: 8, sound: { pitch: .82, rough: .7, turbo: 0 },
    phys: { mass: 1690, w: .55, cgH: .53, track: 1.8, tyreR: .392, izz: 2950, mu: 1.05, cd: .78, clF: .08, clR: .16, redline: 6800, idle: 750, final: 4.65, gears: [3.2, 2.1, 1.5, 1.15, .92, .72], torque: [[1000, 470], [2200, 590], [3600, 650], [4800, 640], [6000, 560], [6800, 450]], brake: 5600, bias: .62, diff: .45, spring: [1.85, 1.8], arb: .58, inertia: .28 },
    setup: { color: '#1c3f8f', color2: '#f1f2ef', finish: 'metal', stripe: 1, accent: '#1d2b52', rim: 0, rimColor: '#3a3d42', caliper: '#c02016', wing: 1, splitter: 1 },
    face: `vec2 c=f-vec2(0.,.66); { float d=box(c,vec2(.86,.1),.05); float k=m(d)*front; gDark=max(gDark,k); col=mix(col,vec3(.006)+.035*step(.62,fract(f.y*30.)),k); gEmit+=vec3(1.,.96,.88)*uLight*front*(m(abs(length(f-vec2(.68,.66))-.062)-.007)*5.+m(length(f-vec2(.5,.66))-.03)*2.); }
      { float d=box(f-vec2(0.,.4),vec2(.6,.055),.04); float k=m(d)*front; gDark=max(gDark,k); col=mix(col,vec3(.008),k); }
      { vec2 q=f-vec2(.6,.84); float d=box(q,vec2(.3,.06),.03); float k=m(d)*rear; gDark=max(gDark,k);gGloss=max(gGloss,k); col=mix(col,vec3(.02),k); float b=m(box(vec2(mod(q.x+.3,.2)-.1,q.y),vec2(.07,.038),.015))*step(abs(q.x),.3); gEmit+=vec3(1.,.03,.01)*rear*b*(.9+uBrake*9.); } ${REAR('.95', '.64', '.37', .62)} ${VENT('.66', '.66', '.07', '.05')} ${LOUVER('.36', '1.2', '.1', '.16')}`, kit: { plate: .64, tips: [[.58, .3, .055], [.45, .3, .055]], badge: 'BRONTES', by: .745, dimTop: 1, sill: 0, scoop: [1.15, .25, .075, .42] },
  },
  vanta: {
    id: 'vanta', name: 'Vanta S', maker: 'Orsini', kind: 'Superdeportivo', note: 'Motor central y tracción total. Frena tardísimo y sale disparado.',
    drive: 'AWD', tyreW: [.255, .325], cyl: 10, sound: { pitch: 1.18, rough: .28, turbo: 0 },
    phys: { mass: 1480, w: .43, cgH: .43, track: 1.95, tyreR: .388, izz: 2150, mu: 1.17, cd: .72, clF: .45, clR: .75, redline: 8600, idle: 1000, final: 5.15, gears: [3.1, 2.15, 1.62, 1.28, 1.04, .86, .72], torque: [[1000, 330], [3000, 490], [5000, 570], [6500, 600], [7800, 560], [8600, 480]], brake: 6400, bias: .57, diff: .5, spring: [2.5, 2.55], arb: .52, inertia: .16, rearSplit: .68 },
    setup: { color: '#a50f16', color2: '#0c0d10', finish: 'perla', stripe: 0, accent: '#a31a18', roof: 1, rim: 3, rimColor: '#16181b', caliper: '#f2b705', wing: 0, splitter: 0 },
    face: `{ float y=.79-.05*f.x; float d=box(vec2(f.x,f.y-y),vec2(.84,.016),.012); float k=m(d-.016)*rear; gDark=max(gDark,k);gGloss=max(gGloss,k); col=mix(col,vec3(.05,.002,.002),k); gEmit+=vec3(1.,.03,.01)*rear*m(d+.004)*(1.1+uBrake*9.); d=box(f-vec2(.74,.6),vec2(.06,.13),.03); k=m(d)*rear; gDark=max(gDark,k); col=mix(col,vec3(.007)+.05*step(.6,fract(f.y*30.)),k); } ${REAR('.9', '.58', '.36', .5)} ${LOUVER('.42', '1.28', '.12', '.1')}`,
    kit: { plate: .58, tips: [[.09, .46, .05]], badge: 'ORSINI', by: .7, sill: '#0c0d10' },
  },
  ciclon: {
    id: 'ciclon', name: 'Ciclón C1', maker: 'Orsini', kind: 'Carreras GT', note: 'Nacido para la pista: neumáticos lisos y mucha carga. Cuanto más rápido, más agarra.',
    drive: 'RWD', tyreW: [.3, .325], cyl: 8, sound: { pitch: 1.05, rough: .55, turbo: .25 }, race: true,
    phys: { mass: 1265, w: .46, cgH: .39, track: 1.99, tyreR: .385, izz: 1850, mu: 1.36, cd: .98, clF: 1.15, clR: 1.75, redline: 8000, idle: 1300, final: 4.45, gears: [2.75, 2.05, 1.62, 1.32, 1.1, .94], torque: [[1000, 330], [3000, 500], [4500, 580], [6000, 575], [7200, 520], [8000, 430]], brake: 7200, bias: .58, diff: .6, spring: [3.4, 3.4], arb: .5, inertia: .12 },
    setup: { color: '#e9ebea', color2: '#e0431b', finish: 'solido', stripe: 4, accent: '#22252b', rim: 4, rimColor: '#e9ebea', caliper: '#16181b', wing: 3, splitter: 2, skirts: 1, diffuser: 1, number: 27 },
    face: `{ float d=box(vec2(f.x-.66,f.y-.63-.1*(f.x-.66)),vec2(.17,.045),.03); float k=m(d)*front; gDark=max(gDark,k);gGloss=max(gGloss,k); col=mix(col,vec3(.01),k); for(int i=0;i<3;i++) gEmit+=vec3(1.,.9,.5)*uLight*front*m(box(f-vec2(.55+float(i)*.1,.62+float(i)*.01),vec2(.032,.022),.01))*5.; }
      { float d=box(f-vec2(0.,.36),vec2(.7,.075),.04); float k=m(d)*front; gDark=max(gDark,k); col=mix(col,vec3(.006)+.03*step(.5,fract(f.x*30.)),k); }
      { float d=seg(f,vec2(.78,.52),vec2(.86,.76))-.014, e=seg(f,vec2(.68,.52),vec2(.76,.76))-.014; d=min(d,e); float k=m(d-.02)*rear; gDark=max(gDark,k);gGloss=max(gGloss,k); col=mix(col,vec3(.06,.002,.002),k); gEmit+=vec3(1.,.03,.01)*rear*m(d)*(1.2+uBrake*9.); d=box(f-vec2(0.,.62),vec2(.52,.13),.05); k=m(d)*rear; gDark=max(gDark,k); vec2 h=abs(fract(vec2(f.x+f.y,f.x-f.y)*18.7)-.5); col=mix(col,vec3(.006)+.05*smoothstep(.34,.46,max(h.x,h.y)),k); }
      ${REAR('.84', '.4', '.33', .55)} ${VENT('.6', '.6', '.09', '.1')} ${LOUVER('.4', '1.25', '.17', '.17')}`,
    kit: { tips: [[.3, .5, .06]], badge: 'ORSINI C1', by: .8, dimTop: 1, sill: '#101214', scoop: [-.15, .17, .09, .5, 1], fin: 1 },
  },
};
export const CAR_IDS = Object.keys(CARS);

// Mejoras mecánicas. Todas disponibles: elegir es el juego, no desbloquear.
export const PARTS = {
  engine: { label: 'Motor', opts: ['De serie', 'Admisión y escape', 'Árbol de levas', 'Motor de competición'], k: [1, 1.09, 1.19, 1.32] },
  turbo: { label: 'Turbo', opts: ['Sin cambios', 'Turbo pequeño', 'Turbo grande'], k: [1, 1.1, 1.24] },
  weight: { label: 'Peso', opts: ['De serie', 'Aligerado', 'Fibra de carbono', 'Vaciado completo'], k: [1, .955, .91, .86] },
  tyre: { label: 'Neumáticos', opts: ['Calle', 'Deportivos', 'Semilisos', 'Lisos de carrera'], k: [1, 1.07, 1.15, 1.25] },
  brakes: { label: 'Frenos', opts: ['De serie', 'Deportivos', 'Carbocerámicos'], k: [1, 1.15, 1.32] },
  box: { label: 'Caja de cambios', opts: ['De serie', 'Deportiva', 'Secuencial de carreras'], k: [.24, .14, .06] },
};
// el auto de carreras ya trae caja secuencial y lisos: ahí se elige el compuesto
export const partsOf = id => { const P = { ...PARTS }; if (CARS[id].race) { delete P.box; P.tyre = { ...P.tyre, label: 'Compuesto de los lisos', opts: ['Duro', 'Medio', 'Blando', 'Clasificación'] }; } return P; };
export const TUNE = { // ajustes finos: [mín, máx, paso, valor neutro, unidad]
  ride: { label: 'Altura', r: [-1, 1, .1, 0], ends: ['Alta', 'Baja'] }, spring: { label: 'Dureza de muelles', r: [-1, 1, .1, 0], ends: ['Blanda', 'Dura'] },
  arb: { label: 'Equilibrio de estabilizadoras', r: [-1, 1, .1, 0], ends: ['Más trasera', 'Más delantera'] }, camber: { label: 'Caída', r: [0, 4, .1, 1.5], ends: ['0°', '4°'] },
  bias: { label: 'Reparto de frenada', r: [-1, 1, .1, 0], ends: ['Atrás', 'Delante'] }, diff: { label: 'Bloqueo del diferencial', r: [-1, 1, .1, 0], ends: ['Abierto', 'Cerrado'] },
  final: { label: 'Relación final', r: [-1, 1, .05, 0], ends: ['Larga', 'Corta'] }, aeroF: { label: 'Carga delantera', r: [0, 1, .05, .5], ends: ['Poca', 'Mucha'] }, aeroR: { label: 'Carga trasera', r: [0, 1, .05, .5], ends: ['Poca', 'Mucha'] },
};
export function defaultSetup(id) { const t = {}; for (const k in TUNE) t[k] = TUNE[k].r[3]; for (const k in PARTS) t[k] = 0; return { ...t, skirts: 0, diffuser: 0, number: 0, ...CARS[id].setup }; }

const at = (c, r) => { if (r <= c[0][0]) return c[0][1]; for (let i = 1; i < c.length; i++) if (r <= c[i][0]) { const u = (r - c[i - 1][0]) / (c[i][0] - c[i - 1][0]); return c[i - 1][1] + (c[i][1] - c[i - 1][1]) * u; } return c.at(-1)[1]; };
export function buildSpec(id, s) { // auto + piezas + ajustes => parámetros para la física
  const c = CARS[id], p = { ...c.phys }, K = (k) => PARTS[k].k[s[k] || 0]; s = { ...defaultSetup(id), ...s };
  const big = s.turbo === 2; p.torque = c.phys.torque.map(([r, t]) => [r, t * K('engine') * (s.turbo ? 1 + (K('turbo') - 1) * (big ? Math.min(1.15, r / 4200) : Math.min(1.05, r / 2400)) : 1)]);
  p.mass = c.phys.mass * K('weight'); p.izz = c.phys.izz * K('weight'); p.mu = c.phys.mu * (c.race ? 1 + (K('tyre') - 1) * .35 : K('tyre')); p.brake = c.phys.brake * K('brakes'); p.shift = c.race ? .06 : K('box');
  const sp = 1 + s.spring * .35; p.spring = p.spring.map(v => v * sp); p.stiff = s.spring; p.low = s.ride; p.cgH = c.phys.cgH - s.ride * .035; p.arb = c.phys.arb + s.arb * .14; p.bias = c.phys.bias + s.bias * .07; p.diff = Math.max(0, Math.min(1, c.phys.diff + s.diff * .35)); p.final = c.phys.final * (1 + s.final * .18);
  const wing = [0, .1, .42, .62][s.wing] || 0, spl = [0, .14, .34][s.splitter] || 0, base = c.race ? .6 : 1;
  p.clF = c.phys.clF + spl * base * (.55 + s.aeroF * .9) + s.skirts * .05; p.clF *= 1 + .1 * s.ride; p.clR = c.phys.clR + wing * base * (.5 + s.aeroR) + s.diffuser * .12 + .04 * s.ride; p.cd = c.phys.cd + wing * .17 * (.5 + s.aeroR) + spl * .08;
  p.camberGain = 1 - ((s.camber - 2.3) / 2.3) ** 2 * .035; p.rearMu = 1.045 + .12 * (c.tyreW[1] / c.tyreW[0] - 1) + (c.drive === 'FWD' ? -.015 : .02); p.id = id; p.drive = c.drive; p.sound = c.sound; p.cyl = c.cyl;
  p.power = 0; for (let r = 1000; r <= p.redline; r += 100) p.power = Math.max(p.power, at(p.torque, r) * r / 7021.5); p.maxTorque = Math.max(...p.torque.map(t => t[1]));
  const pw = p.power / p.mass * 1000, v = 45; p.pi = Math.round(Math.min(999, 120 + 1.05 * pw + 300 * (p.mu - .9) + 45 * (p.clF + p.clR) + 12 * (p.brake / c.phys.brake - 1) * 4 - p.cd * 10));
  p.vmax = Math.min(Math.cbrt(p.power * 735.5 * .88 / (.5 * 1.2 * p.cd)), p.redline / 60 * 2 * Math.PI * p.tyreR / p.final / p.gears.at(-1)) * 3.6; return p;
}
export const torqueAt = at;
export const PAINTS = ['#a50f16', '#e0431b', '#f2b705', '#0d4a42', '#2f7d4f', '#12a3b5', '#1c3f8f', '#0f1b3d', '#5b2a86', '#c86a8c', '#e9ebea', '#9aa1a8', '#4a4f55', '#101214', '#7a5a3a', '#c9a45a'];
export const FINISHES = { solido: 'Sólido', metal: 'Metalizado', perla: 'Perlado', mate: 'Mate', cromo: 'Cromado' };
export const STRIPES = ['Ninguna', 'Doble franja', 'Techo bicolor', 'Línea lateral', 'Corte frontal'];
export const RIM_COLORS = ['#b9bec4', '#16181b', '#3a3d42', '#c9a45a', '#e9ebea', '#a50f16'];
