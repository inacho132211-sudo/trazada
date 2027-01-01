// Modelo visual del auto: carrocería, pintura, ruedas y piezas de tuning.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CARS } from './cars.js';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const cache = new Map();

function toFloat(mesh) { // los GLB vienen cuantizados: se pasan a metros para poder pintar por posición
  const g = new THREE.BufferGeometry(), s = mesh.geometry, n = s.attributes.position.count;
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(s.attributes.position, i).applyMatrix4(mesh.matrixWorld).toArray(P, i * 3);
    v.fromBufferAttribute(s.attributes.normal, i).applyMatrix3(nm).normalize().toArray(N, i * 3);
  }
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  g.setIndex(s.index.clone()); return g;
}
export function loadBody(id, lod) {
  const k = id + lod;
  if (!cache.has(k)) cache.set(k, loader.loadAsync(`assets/cars/${id}_${lod}.glb`).then(g => {
    g.scene.updateMatrixWorld(true); const parts = {};
    g.scene.traverse(o => { if (o.isMesh) parts[o.parent?.name && !o.name ? o.parent.name : o.name.replace(/_\d+$/, '')] = toFloat(o); });
    return { parts, info: g.scene.userData };
  }));
  return cache.get(k);
}

const FACE_LIB = /* glsl */`
float box(vec2 p, vec2 b, float r){ vec2 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
float seg(vec2 p, vec2 a, vec2 b){ vec2 q=p-a,d=b-a; return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.)); }
float m(float d){ float w=fwidth(d)*.75+1e-5; return 1.-smoothstep(-w,w,d); }
float h3(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
`;
export const paintUniforms = () => ({ uC2: { value: new THREE.Color(0x0c0d10) }, uStripe: { value: 0 }, uFlake: { value: 1 }, uBrake: { value: 0 }, uLight: { value: 1 }, uNum: { value: null }, uHasNum: { value: 0 }, uDirt: { value: 0 }, uC3: { value: new THREE.Color(0x0c0d10) }, uRoof: { value: 0 } });

function paintMaterial(car, u, lod, part = 0) {
  const mat = new THREE.MeshPhysicalMaterial({ color: 0xaa1111, metalness: .55, roughness: .38, clearcoat: 1, clearcoatRoughness: .018, envMapIntensity: 1.08 });
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, u); s.uniforms.uPart = { value: part };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO; varying vec3 vON;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position; vON=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vO; varying vec3 vON; uniform vec3 uC2; uniform float uStripe,uFlake,uBrake,uLight,uHasNum,uDirt,uPart,uRoof; uniform vec3 uC3; uniform sampler2D uNum;
      ${FACE_LIB}
      float gDark=0.,gGloss=0.; vec3 gEmit=vec3(0.);
      void face(vec3 p, vec3 n, inout vec3 col){
        float ax=abs(p.x); vec2 f=vec2(ax,p.y); float front=smoothstep(.12,.25,n.z), rear=smoothstep(.12,.25,-n.z), up=smoothstep(.3,.5,n.y), side=smoothstep(.55,.7,abs(n.x));
        ${car.face || ''}
      }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 p=vO, n=normalize(vON); float st=0.;
        if(uStripe>.5&&uStripe<1.5) st=m(abs(abs(p.x)-.17)-.11)*step(.35,n.y+abs(n.z)*.6);
        else if(uStripe<2.5&&uStripe>1.5) st=m(.5-p.y+ .03*sin(p.z*.8))*0.+m(p.y-.47-.06*p.z);
        else if(uStripe>2.5&&uStripe<3.5) st=max(m(abs(p.y-.56-.03*p.z)-.028),m(abs(p.y-.49-.03*p.z)-.01))*step(.45,abs(n.x));
        else if(uStripe>3.5) st=m(-(p.z*.75+p.y*1.1-.35-.12*abs(p.x)));
        diffuseColor.rgb=mix(diffuseColor.rgb,uC2,st);
        if(uHasNum>.5){ vec2 q=vec2(p.z*-sign(p.x)+${(car.numZ ?? .05).toFixed(2)}*sign(p.x),p.y-.55)/.44+.5; if(abs(n.x)>.55&&q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.){ vec4 t=texture2D(uNum,q); diffuseColor.rgb=mix(diffuseColor.rgb,t.rgb,t.a); } }
        if(uPart>.5) diffuseColor.rgb=mix(diffuseColor.rgb,uC3,max(1.-step(.6,p.y),uRoof)*mix(1.,1.,uRoof));
        face(p,n,diffuseColor.rgb);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.21,.17,.12),uDirt*.55*smoothstep(.75,.15,p.y));
      }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,mix(.75,.12,gGloss),gDark);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor*=1.-gDark;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float d=length(vViewPosition), a=uFlake*metalnessFactor*(1.-smoothstep(3.,11.,d)); if(a>.01){ vec3 c=floor(vO*520.); vec3 r=vec3(h3(c),h3(c+7.1),h3(c+13.7))-.5; normal=normalize(normal+r*.17*a); }
          // profundidad: el color se oscurece y se satura donde la chapa se aleja de la vista
          float nv=abs(dot(normalize(vViewPosition),normal)), k=(1.-gDark)*(.35+.65*metalnessFactor); diffuseColor.rgb=mix(diffuseColor.rgb,pow(diffuseColor.rgb,vec3(1.22))*mix(.5,1.08,smoothstep(.05,.8,nv)),k); }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=gEmit;')
      .replace('#include <clearcoat_normal_fragment_begin>', '#include <clearcoat_normal_fragment_begin>');
  };
  mat.customProgramCacheKey = () => 'paint' + car.id + lod + part; return mat;
}

const M = {}; // materiales compartidos
function shared() {
  if (M.glass) return M; const S = (c, r, m, o) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...o });
  M.glass = new THREE.MeshPhysicalMaterial({ color: 0x0b1013, roughness: .03, metalness: 0, transparent: true, opacity: .62, clearcoat: 1, clearcoatRoughness: .02, specularIntensity: 1, side: THREE.DoubleSide });
  M.glassFar = new THREE.MeshPhysicalMaterial({ color: 0x07090b, roughness: .05, metalness: 0, clearcoat: 1, clearcoatRoughness: .03 });
  M.trim = S(0x0a0b0c, .62, 0, { side: THREE.DoubleSide }); M.interior = S(0x141517, .8, 0, { side: THREE.DoubleSide }); M.mech = S(0x16171a, .55, .6, { side: THREE.DoubleSide });
  M.metal = S(0x8d9094, .35, 1); M.mirror = S(0xe8eef2, .03, 1); M.dash = S(0x05070a, .25, 0); M.tyre = S(0x121213, .86, 0); M.carbon = S(0x101214, .32, .25); M.disc = S(0x777a7d, .34, 1); M.signal = S(0x6a3206, .35, 0);
  M.tyre.onBeforeCompile = s => { // dibujo del neumático y textura del flanco sin imágenes
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vT;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvT=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vT;').replace('#include <color_fragment>', `#include <color_fragment>
      { float a=atan(vT.y,vT.z), r=length(vT.yz), x=vT.x; float tread=smoothstep(.975,.99,r); float g=smoothstep(.006,.004,abs(abs(x)-.035))+smoothstep(.006,.004,abs(abs(x)-.085));
        float l=smoothstep(.06,.03,abs(fract(a*12.-abs(x)*9.)-.5)); diffuseColor.rgb*=mix(1.,1.-.75*clamp(g+l*step(.035,abs(x)),0.,1.),tread);
        float ring=smoothstep(.012,.004,abs(r-.8))*.9; diffuseColor.rgb*=1.+ring*(1.-tread); }`); };
  return M;
}

// --- Llantas: cinco diseños propios -----------------------------------------------------------
export const RIMS = ['Cinco radios', 'Doble radio', 'Malla', 'Turbina', 'Aerodisco'];
const rimCache = new Map();
function spoke(w0, w1, r0, r1, depth, ang, tw = 0, x0 = .05, x1 = .09) {
  const sh = new THREE.BufferGeometry(), P = [], I = [], seg = 6;
  for (let i = 0; i <= seg; i++) { const t = i / seg, r = r0 + (r1 - r0) * t, w = (w0 + (w1 - w0) * t) / 2, a = tw * t, xc = x0 + (x1 - x0) * Math.sin(t * Math.PI * .5), c = Math.cos(a), s = Math.sin(a);
    for (const [u, d] of [[-w, 0], [-w * .55, .016], [w * .55, .016], [w, 0], [w * .8, -depth], [-w * .8, -depth]]) { const y = r * c - u * s, z = r * s + u * c; P.push(xc + d, y, z); } }
  for (let i = 0; i < seg; i++) for (let k = 0; k < 6; k++) { const a = i * 6 + k, b = i * 6 + (k + 1) % 6; I.push(a, a + 6, b, b, a + 6, b + 6); }
  sh.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); sh.setIndex(I); const g = sh.toNonIndexed(); g.computeVertexNormals(); g.rotateX(ang); return g;
}
function lathe(pts, n) { const g = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), n); g.rotateZ(-Math.PI / 2); return g; } // eje X, radio = 1ª coord.
function rimGeo(style, lod) {
  const k = style + '-' + lod; if (rimCache.has(k)) return rimCache.get(k); const n = lod ? 20 : 56, L = [];
  const clean = g => { const h = g.index ? g.toNonIndexed() : g; h.deleteAttribute('uv'); return h; };
  L.push(clean(lathe([[.66, -.13], [.735, -.125], [.72, -.1], [.66, -.07], [.64, .03], [.665, .085], [.715, .105], [.75, .118], [.755, .128], [.7, .125], [.655, .1]], n)));
  L.push(clean(lathe([[.001, .088], [.05, .088], [.075, .08], [.15, .07], [.165, .05], [.165, -.02]], lod ? 10 : 24)));
  const T = Math.PI * 2;
  if (style === 0) for (let i = 0; i < 5; i++) L.push(spoke(.2, .13, .12, .7, .05, T * i / 5));
  if (style === 1) for (let i = 0; i < 5; i++) for (const s of [-1, 1]) L.push(spoke(.075, .06, .12, .705, .04, T * i / 5 + s * .13, s * .1));
  if (style === 2) for (let i = 0; i < 10; i++) { L.push(spoke(.05, .035, .13, .7, .03, T * i / 10, .3)); L.push(spoke(.05, .035, .13, .7, .03, T * i / 10, -.3)); }
  if (style === 3) for (let i = 0; i < 12; i++) L.push(spoke(.085, .1, .12, .7, .035, T * i / 12, .34));
  if (style === 4) { L.push(clean(lathe([[.15, .07], [.3, .1], [.5, .112], [.56, .11], [.56, .09], [.3, .08]], n))); for (let i = 0; i < 9; i++) L.push(spoke(.16, .12, .5, .7, .03, T * i / 9, .1, .1, .1)); }
  if (!lod) for (let i = 0; i < 5; i++) { const b = new THREE.CylinderGeometry(.016, .016, .02, 8); b.rotateZ(Math.PI / 2); b.translate(.085, Math.cos(T * i / 5) * .1, Math.sin(T * i / 5) * .1); L.push(clean(b)); }
  const g = mergeGeometries(L); rimCache.set(k, g); return g;
}
let tyreG = [];
const tyreGeo = lod => tyreG[lod] ??= lathe([[.735, -.118], [.78, -.145], [.88, -.158], [.95, -.15], [.985, -.13], [1, -.09], [1, .09], [.985, .13], [.95, .15], [.88, .158], [.78, .145], [.735, .118]], lod ? 24 : 64);

// --- Piezas aerodinámicas (superficies lofteadas simples) ---------------------------------------
function wingBlade(span, chord, thick, curve = .25) { const P = [], I = [], n = 16, mSeg = 12; for (let i = 0; i <= n; i++) { const u = i / n * 2 - 1, x = u * span / 2, dip = -.035 * (1 - u * u) * 0; for (let k = 0; k < mSeg; k++) { const a = k / mSeg * Math.PI * 2, cz = Math.cos(a) * chord / 2, cy = Math.sin(a) * thick * (.6 + .4 * Math.cos(a)) - curve * (cz * cz) / chord + cz * -.18; P.push(x, cy + dip, cz); } }
  for (let i = 0; i < n; i++) for (let k = 0; k < mSeg; k++) { const a = i * mSeg + k, b = i * mSeg + (k + 1) % mSeg; I.push(a, b, a + mSeg, b, b + mSeg, a + mSeg); } const c0 = P.length / 3; for (const s of [0, n]) { P.push(s ? span / 2 : -span / 2, 0, 0); for (let k = 0; k < mSeg; k++) { const a = s * mSeg + k, b = s * mSeg + (k + 1) % mSeg; s ? I.push(c0 + 1, a, b) : I.push(c0, b, a); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g; }
const slab = (w, h, d, x, y, z, rx = 0, rz = 0) => { const g = new THREE.BoxGeometry(w, h, d); g.rotateX(rx); g.rotateZ(rz); g.translate(x, y, z); g.deleteAttribute('uv'); return g; };
export const AERO = { wing: ['Sin alerón', 'Labio', 'Alerón de pista', 'Cuello de cisne'], splitter: ['De serie', 'Splitter', 'Splitter de competición'] };
function aeroGeo(car, b, setup) {
  const L = [], rz = b.rearZ, fz = b.frontZ, dy = b.deckY, push = g => { g.deleteAttribute('uv'); L.push(g.index ? g.toNonIndexed() : g); };
  if (setup.wing === 1) { const g = wingBlade(1.25 * b.hw, .2, .014, .5); g.rotateX(.3); g.translate(0, dy + .045, rz + .2); push(g); }
  if (setup.wing >= 2) { const H = setup.wing === 3 ? .34 : .25, a = -.04 - (setup.aeroR ?? .5) * .26, z = rz + (setup.wing === 3 ? .0 : .1); let g = wingBlade(1.72 * b.hw, .3, .02, .6); g.rotateX(-a); g.translate(0, dy + H, z); push(g);
    for (const s of [-1, 1]) { push(slab(.014, .2, .36, s * .865 * b.hw, dy + H - .03, z)); if (setup.wing === 3) { push(slab(.016, .07, .3, s * .34, dy + H + .05, z + .08)); push(slab(.016, H + .1, .07, s * .34, dy + H / 2 + .03, z + .2, .22)); } else push(slab(.016, H, .13, s * .42, dy + H / 2 - .02, z + .03, .12)); } }
  if (setup.splitter >= 1) { const d = setup.splitter === 2 ? .17 : .09, sh = new THREE.Shape(), w = .93 * b.hw; sh.moveTo(-w, -.5); sh.quadraticCurveTo(-w * .98, d * .35, -w * .5, d); sh.lineTo(w * .5, d); sh.quadraticCurveTo(w * .98, d * .35, w, -.5); const g = new THREE.ExtrudeGeometry(sh, { depth: .016, bevelEnabled: false }); g.rotateX(Math.PI / 2); g.translate(0, .125, fz - .02); push(g);
    if (setup.splitter === 2) for (const s of [-1, 1]) { const c = slab(.3, .012, .16, s * .9 * b.hw, .42, fz - .36, .25, s * -.12); push(c); push(slab(.012, .1, .18, s * (.9 * b.hw + .15), .45, fz - .36, .25)); } }
  if (setup.skirts) for (const s of [-1, 1]) push(slab(.07, .03, 1.75, s * 1.04 * b.hw, .135, (b.front + b.rear) / 2));
  if (setup.diffuser) push(slab(1.16, .014, .44, 0, .24, rz + .2, -.2)); if (setup.diffuser) for (let i = -3; i <= 3; i++) push(slab(.012, .13, .42, i * .17, .17, rz + .2, -.2));
  return L.length ? (() => { const g = mergeGeometries(L.map(q => { q.computeVertexNormals(); return q; })); return g; })() : null;
}
let numCache = new Map();
function numberTex(n) { if (numCache.has(n)) return numCache.get(n); const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#f4f5f3'; x.beginPath(); x.roundRect(14, 34, 228, 188, 34); x.fill(); x.fillStyle = '#12161d'; x.font = '800 190px "Sofia XC", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(n, 128, 138); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; numCache.set(n, t); return t; }
let shTex; function contactTex() { if (shTex) return shTex; const c = document.createElement('canvas'); c.width = 128; c.height = 256; const x = c.getContext('2d'), d = x.createImageData(128, 256); for (let j = 0; j < 256; j++) for (let i = 0; i < 128; i++) { const u = Math.abs(i / 127 * 2 - 1), v = Math.abs(j / 255 * 2 - 1), f = (a, b, t) => { t = Math.min(1, Math.max(0, (t - a) / (b - a))); return 1 - t * t * (3 - 2 * t); }; d.data[(j * 128 + i) * 4 + 3] = 235 * f(.55, 1, u) * f(.68, 1, v); } x.putImageData(d, 0, 0); return shTex = new THREE.CanvasTexture(c); }

const SHG = new THREE.CircleGeometry(.85, 20).rotateY(Math.PI / 2), SHM = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide });
const PLATES = { lince: 'LNC 016', aurea: 'AUR 600', brontes: 'BRT V08', vanta: 'VNT 010' }, labC = new Map();
function labelTex(t, plate) { const k = t + !!plate; if (labC.has(k)) return labC.get(k); const c = document.createElement('canvas'); c.width = 512; c.height = plate ? 128 : 64; const x = c.getContext('2d'); if (plate) { x.fillStyle = '#eceff1'; x.beginPath(); x.roundRect(2, 2, 508, 124, 16); x.fill(); x.fillStyle = '#1c3f8f'; x.fillRect(8, 14, 34, 100); } x.fillStyle = plate ? '#14181f' : '#dfe4e8'; x.font = `800 ${plate ? 104 : 54}px "Sofia XC"`; x.textAlign = 'center'; x.textBaseline = 'middle'; if (!plate && 'letterSpacing' in x) x.letterSpacing = '12px'; x.fillText(t, plate ? 276 : 256, c.height / 2 + 5); const q = new THREE.CanvasTexture(c); q.colorSpace = THREE.SRGBColorSpace; q.anisotropy = 8; labC.set(k, q); return q; }
export class CarModel extends THREE.Group {
  constructor(id, lod = 0) { super(); this.cid = id; this.lod = lod; this.car = CARS[id]; this.u = paintUniforms(); this.wheels = []; this.body = new THREE.Group(); this.add(this.body); }
  async init(setup) {
    const S = shared(), { parts, info } = await loadBody(this.cid, this.lod), lod = this.lod; this.info = info;
    this.paint = paintMaterial(this.car, this.u, lod);
    const bb = new THREE.Box3().setFromBufferAttribute(parts.paint.attributes.position), pa = parts.paint.attributes.position; let deck = 0; for (let i = 0; i < pa.count; i++) if (pa.getZ(i) < bb.min.z + .25 && Math.abs(pa.getX(i)) < .5) deck = Math.max(deck, pa.getY(i));
    this.b = { frontZ: Math.max(bb.max.z, parts.paint2 ? new THREE.Box3().setFromBufferAttribute(parts.paint2.attributes.position).max.z : 0), rearZ: bb.min.z, deckY: deck, hw: bb.max.x, top: bb.max.y, front: info.front, rear: info.rear };
    this.accent = new THREE.MeshStandardMaterial({ color: 0x8c1414, roughness: .6, side: THREE.DoubleSide }); this.brakeMat = new THREE.MeshStandardMaterial({ color: 0x300404, emissive: 0xff1408, emissiveIntensity: .5, roughness: .3 }); this.headMat = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xeaf3ff, emissiveIntensity: 3 });
    const mats = { paint: this.paint, paint2: this.paint2 = paintMaterial(this.car, this.u, lod, 1), glass: lod ? S.glassFar : S.glass, trim: S.trim, interior: S.interior, mech: S.mech, metal: S.metal, mirror: S.mirror, dash: S.dash, signal: S.signal, accent: this.accent, headlight: this.headMat, brakelight: this.brakeMat };
    this.steer = new THREE.Group(); const pv = new THREE.Vector3(...(info.pivot || [0, 0, 0])), ax = new THREE.Vector3(.096, .357 * 0 + .36, -.93).normalize(); this.steerAxis = new THREE.Vector3(0, .36, -.933); 
    for (const [k, g] of Object.entries(parts)) {
      if (k.startsWith('steer')) { if (!this.steerDone) { } const sg = g.clone().translate(-pv.x, -pv.y, -pv.z), me = new THREE.Mesh(sg, k === 'steer' ? S.interior : this.accent); this.steer.add(me); continue; }
      const me = new THREE.Mesh(g, mats[k] || S.trim); me.name = k; me.castShadow = k === 'paint' || k === 'glass' || k === 'paint2'; me.receiveShadow = true; if (k === 'glass' && !lod) me.renderOrder = 5; this.body.add(me);
    }
    this.steer.position.copy(pv); this.body.add(this.steer);
    const cs = new THREE.Mesh(new THREE.PlaneGeometry(this.b.hw * 2.45, (this.b.frontZ - this.b.rearZ) * 1.12), new THREE.MeshBasicMaterial({ map: contactTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, toneMapped: false })); cs.rotation.x = -Math.PI / 2; cs.position.set(0, .035, (this.b.frontZ + this.b.rearZ) / 2); cs.renderOrder = 2; this.contact = cs; this.add(cs);
    this.details(parts); this.compact();
    this.rimMat = new THREE.MeshStandardMaterial({ color: 0xb9bec4, roughness: .25, metalness: 1, side: THREE.DoubleSide }); this.caliper = new THREE.MeshStandardMaterial({ color: 0xc02016, roughness: .4 });
    for (let i = 0; i < 4; i++) { const w = new THREE.Group(), spin = new THREE.Group(), side = i % 2 ? -1 : 1; w.userData.side = side; // 0 DI, 1 DD, 2 TI, 3 TD
      const tyre = new THREE.Mesh(tyreGeo(lod), S.tyre), rim = new THREE.Mesh(rimGeo(0, lod), this.rimMat); tyre.castShadow = true; spin.add(tyre, rim); w.add(spin); const sh = new THREE.Mesh(SHG, SHM); sh.castShadow = true; spin.add(sh); this.discs = [...this.discs || [], sh]; w.spin = spin; w.rim = rim;
      if (!lod) { const d = new THREE.Mesh(lathe([[.2, .0], [.5, .0], [.5, .02], [.2, .02]], 40), this.discMat ??= Object.assign(S.disc.clone(), { emissive: new THREE.Color(1, .16, .02), emissiveIntensity: 0 })); spin.add(d); const c = new THREE.Mesh(new THREE.BoxGeometry(.1, .34, .16), this.caliper); w.caliper = c; w.add(c); }
      this.add(w); this.wheels.push(w); }
    this.apply(setup || this.car.setup); return this;
  }
  // une las piezas sueltas y fijas que comparten material: menos órdenes de dibujo, misma forma
  compact() {
    const by = new Map(); for (const o of this.body.children) if (o.isMesh && !o.name && o.material !== this.paint) { const k = o.material.uuid + o.castShadow + !!o.geometry.attributes.uv; (by.get(k) || by.set(k, []).get(k)).push(o); }
    for (const L of by.values()) if (L.length > 1) { const G = L.map(o => { o.updateMatrix(); const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrix); for (const k in g.attributes) if (!/^(position|normal|uv)$/.test(k)) g.deleteAttribute(k); return g; }), g = mergeGeometries(G); if (!g) continue; const m = new THREE.Mesh(g, L[0].material); m.castShadow = L[0].castShadow; m.receiveShadow = L[0].receiveShadow; for (const o of L) { this.body.remove(o); o.geometry.dispose(); } this.body.add(m); }
    this.tiny = this.body.children.filter(o => o.isMesh && (!o.name || o.name === 'signal')); // demasiado pequeño para verse en el reflejo de otro auto
  }
  // piezas propias de cada modelo apoyadas sobre la chapa: matrícula, escapes, insignia, tomas de aire
  details(parts) {
    const K = this.car.kit, S = shared(), rc = new THREE.Raycaster(), tg = [parts.paint, parts.paint2].filter(Boolean).map(g => new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))), B = this.b;
    const back = (x, y) => { rc.set(new THREE.Vector3(x, y, B.rearZ - 1), new THREE.Vector3(0, 0, 1)); const h = rc.intersectObjects(tg, false)[0]; return h && h.distance < 1.9 ? h : null; }, top = (x, z) => { rc.set(new THREE.Vector3(x, 3, z), new THREE.Vector3(0, -1, 0)); return rc.intersectObjects(tg, false)[0]?.point.y ?? .8; };
    const sticker = (tex, w, h, y, lit) => { const a = back(0, y + h * .45), b = back(0, y - h * .45); if (!a || !b) return; const me = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: .4, metalness: lit ? .6 : 0, alphaTest: .05 })); me.rotation.order = 'YXZ'; me.rotation.y = Math.PI; me.rotation.x = Math.atan2(a.point.z - b.point.z, a.point.y - b.point.y) * -1; me.position.set(0, y, Math.min(back(0, y)?.point.z ?? 0, (a.point.z + b.point.z) / 2, back(w * .5, y)?.point.z ?? 9) - .012); this.body.add(me); };
    if (K.plate) sticker(labelTex(PLATES[this.cid] || 'TRZ 001', 1), .4, .1, K.plate); if (K.badge) sticker(labelTex(K.badge), .44, .055, K.by, 1);
    const chrome = S.metal; for (const [x, y, r] of K.tips || []) for (const sd of x < .01 ? [1] : [-1, 1]) { const z = (back(x * sd, y)?.point.z ?? B.rearZ + .1) - .035, g = new THREE.CylinderGeometry(r, r * .94, .16, 24, 1, true).rotateX(Math.PI / 2), t = new THREE.Mesh(g, this.tipMat ??= Object.assign(chrome.clone(), { side: THREE.DoubleSide })); t.position.set(x * sd, y, z + .05); const e = new THREE.Mesh(new THREE.CircleGeometry(r * .97, 24).rotateY(Math.PI), this.holeMat ??= new THREE.MeshBasicMaterial({ color: 0x030303 })); e.position.set(x * sd, y, z + .012); const ring = new THREE.Mesh(new THREE.TorusGeometry(r, r * .17, 10, 28), this.tipMat); ring.position.set(x * sd, y, z - .01); this.body.add(t, e, ring); }
    if (K.scoop) { const [z, w, h, l, dark] = K.scoop, y = top(0, z), pos = new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), p = pos.attributes.position; for (let i = 0; i < p.count; i++) { let [X, Y, Z] = [p.getX(i), p.getY(i), p.getZ(i)]; X = Math.sign(X) * Math.abs(X) ** .6; Z = Math.sign(Z) * Math.abs(Z) ** .8; if (Z > .55) { Z = .55; } p.setXYZ(i, X * w, y - .03 + Math.abs(Y) ** .6 * (h + .03), z + Z * l); } pos.computeVertexNormals(); const me = new THREE.Mesh(pos, this.paint); me.castShadow = true; this.body.add(me); const mouth = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.5, h * .62), S.trim); mouth.position.set(0, y + h * .48, z + .55 * l + .004); this.body.add(mouth); void dark; }
    if (K.fin) { const z0 = B.rearZ + .5, z1 = z0 + .95, y0 = top(0, z0), y1 = top(0, z1), sh = new THREE.Shape(); sh.moveTo(z1, y1 - .02); sh.quadraticCurveTo(z0 + .5, y1 + .1, z0, y1 + .09); sh.lineTo(z0 - .04, y0 - .02); const g = new THREE.ExtrudeGeometry(sh, { depth: .014, bevelEnabled: false }).rotateY(-Math.PI / 2); g.translate(.007, 0, 0); const me = new THREE.Mesh(g, S.carbon); me.castShadow = true; this.body.add(me); }
    if (K.tail) { const z = B.rearZ + .1, n = 24, P = [], I = []; for (let i = 0; i <= n; i++) { const u = i / n * 2 - 1, x = u * B.hw * .8, zc = z + .16 * u * u, y = top(x, zc + .1), h = .055 * (1 - u ** 6); P.push(x, y - .01, zc + .2, x, y + h, zc - .02, x, y - .035, zc + .0); } for (let i = 0; i < n; i++) { const a = i * 3, b = a + 3; I.push(a, b, a + 1, b, b + 1, a + 1, a + 1, b + 1, a + 2, b + 1, b + 2, a + 2); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); const q = g.toNonIndexed(); q.computeVertexNormals(); const me = new THREE.Mesh(q, this.paint); me.castShadow = true; this.body.add(me); }
  }
  apply(s) {
    this.setup = s; for (const m of [this.paint, this.paint2]) m.color.set(s.color); const P = { metal: [.6, .34, 1, 1], solido: [0, .42, 1, 0], mate: [.35, .55, 0, .2], perla: [.35, .28, 1, 1.4], cromo: [1, .08, 1, 0] }[s.finish] || [.5, .35, 1, 1];
    for (const m of [this.paint, this.paint2]) { m.metalness = P[0]; m.roughness = P[1]; m.clearcoat = P[2]; } this.u.uFlake.value = P[3]; this.u.uC2.value.set(s.color2); this.u.uC3.value.set(s.color3 || this.car.kit.sill || s.color); this.u.uRoof.value = s.roof ? 1 : 0; this.u.uStripe.value = s.stripe || 0; this.accent.color.set(s.accent || '#7c1414');
    this.u.uHasNum.value = s.number ? 1 : 0; this.u.uNum.value = s.number ? numberTex(String(s.number)) : null;
    this.rimMat.color.set(s.rimColor || '#b9bec4'); this.rimMat.roughness = s.rimColor === '#16181b' ? .42 : .24; this.caliper.color.set(s.caliper || '#c02016');
    M.glass.opacity = .62; if (this.aero) { this.body.remove(this.aero); this.aero.geometry.dispose(); }
    const g = aeroGeo(this.car, this.b, s); if (g) { this.aero = new THREE.Mesh(g, shared().carbon); this.aero.castShadow = true; this.body.add(this.aero); } else this.aero = null;
    const R = this.car.phys.tyreR, rh = (s.ride ?? 0); this.rideY = -rh * .035 - .015; const tw = this.car.phys.track / 2 + .03 + (s.stance || 0) * .02;
    this.wheels.forEach((w, i) => { w.rim.geometry = rimGeo(s.rim ?? 0, this.lod); const wd = i < 2 ? this.car.tyreW[0] : this.car.tyreW[1]; w.position.set(w.userData.side * tw, R, i < 2 ? this.b.front : this.b.rear); w.spin.scale.set(w.userData.side * R * wd * 2.7, R, R); if (w.caliper) { w.caliper.scale.set(R * 1.5, R, R); w.caliper.position.set(0, 0, (i < 2 ? -.47 : .47) * R); } w.baseY = R; w.rotation.order = 'YXZ'; w.camber = -w.userData.side * (s.camber ?? 1.5) * Math.PI / 180; });
    this.body.position.y = this.rideY;
  }
  setWheel(i, steer, ang, dy = 0) { const w = this.wheels[i]; w.spin.rotation.x = ang; w.rotation.set(0, steer, -w.camber); w.position.y = w.baseY + dy; }
  // piloto con casco, mono y brazos al volante; solo en carrera y solo en el modelo detallado
  driver(suit = '#1d2430', helmet = '#f2f3f1') {
    if (this.lod || this.pil) return; const [px, py, pz] = this.info.pivot || [0, .55, 1], L = [], V = (x, y, z) => new THREE.Vector3(x, y, z), put = (g, c) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); const k = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) k.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); L.push(g); };
    const hy = Math.min(py + .45, this.b.top - .2), z = pz - .66, limb = (a, b, r, c) => { const d = b.clone().sub(a), g = new THREE.CapsuleGeometry(r, d.length(), 3, 8); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())); g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); put(g, c); };
    const t = new THREE.CapsuleGeometry(.15, .3, 4, 12); t.scale(1.25, 1, .85); t.rotateX(-.28); t.translate(px, hy - .4, z + .02); put(t, suit); const h = new THREE.SphereGeometry(.132, 22, 16); h.scale(.95, 1.04, 1.12); h.translate(px, hy, z); put(h, helmet); const s = new THREE.TorusGeometry(.126, .012, 6, 28, Math.PI * .95); s.scale(1, 1, 1.6); s.rotateY(-Math.PI / 2); s.scale(1, 1.04, 1.12); s.translate(px, hy, z); put(s, suit); const vi = new THREE.SphereGeometry(.136, 18, 8, Math.PI * .12 , Math.PI * .76, 1.22, .46); vi.scale(.95, 1.04, 1.12); vi.translate(px, hy + .004, z + .002); put(vi, '#07090c');
    for (const e of [-1, 1]) { const A = V(px + e * .19, hy - .24, z + .04), B = V(px + e * .25, hy - .42, z + .3), C = V(px + e * .16, py + .04, pz - .05); limb(A, B, .05, suit); limb(B, C, .042, suit); limb(C, C.clone().add(V(0, .03, .01)), .048, '#101317'); }
    this.pil = new THREE.Mesh(mergeGeometries(L), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .45 })); this.pil.name = 'piloto'; this.pil.receiveShadow = true; this.body.add(this.pil);
  }
  // los discos se calientan al frenar fuerte y se enfrían solos (solo aspecto)
  heat(power, dt) { if (!this.discMat) return; const h = this.hot = Math.min(1, Math.max(0, (this.hot || 0) + (power * .42 - (this.hot || 0) * .33) * dt)); this.discMat.emissiveIntensity = h * h * 5; }
  setSteer(a) { this.steer.quaternion.setFromAxisAngle(this.steerAxis, a); }
  setLights(brake, on = 1) { this.u.uBrake.value = brake; this.u.uLight.value = on; this.brakeMat.emissiveIntensity = this.car.kit.dimTop ? .03 + brake * 2.2 : .4 + brake * 7; }
}
