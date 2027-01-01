// Renderizado: cielo HDR, sol, sombras que siguen al auto, reflejos en vivo y posproceso.
import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
// Atmósfera común a todos los materiales: bruma que se enciende hacia el sol y sombras de nubes que se mueven.
// uSky = [cantidad de nubes, tiempo, brillo de la bruma hacia el sol, libre]; es un único arreglo compartido.
const SKYU = new Float32Array(4), K = THREE.ShaderChunk;
for (const m of ['standard', 'physical']) THREE.ShaderLib[m].uniforms.uSky = { value: SKYU };
K.lights_pars_begin += `
#if defined(STANDARD) && defined(USE_FOG) && defined(FOG_EXP2)
  #define ATMOS
  uniform float uSky[4];
  float ch(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
  float cn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(ch(i),ch(i+vec2(1,0)),f.x),mix(ch(i+vec2(0,1)),ch(i+vec2(1,1)),f.x),f.y); }
  float cloudShade(vec3 w){ vec2 p=w.xz/210.+uSky[1]*vec2(.021,.009); float n=cn(p)*.66+cn(p*2.3+5.)*.34; return 1.-uSky[0]*smoothstep(.54,.7,n); }
#endif`;
K.lights_fragment_begin = K.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', `getDirectionalLightInfo( directionalLight, directLight );
  #ifdef ATMOS
    if(uSky[0]>.01) directLight.color*=cloudShade(cameraPosition-vViewPosition*mat3(viewMatrix));
  #endif`);
K.fog_fragment = K.fog_fragment.replace('gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );', `vec3 fogC=fogColor;
  #if defined(ATMOS) && NUM_DIR_LIGHTS > 0
    float sunA=max(dot(normalize(-vViewPosition),directionalLights[0].direction),0.), s4=sunA*sunA; s4*=s4; float s32=s4*s4; s32*=s32; s32*=s32; fogC=fogColor*.94+directionalLights[0].color*uSky[2]*(s4*sunA*.35+s32*.5);
  #endif
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogC, fogFactor );`);
export const QUALITY = { max: { label: 'Máxima', pr: 2, floor: 1, msaa: 4, shadow: 4096, bloom: true, refl: 256, every: 1 }, mid: { label: 'Equilibrada', pr: 1.25, msaa: 4, shadow: 2048, bloom: true, refl: 128, every: 2 }, low: { label: 'Fluida', pr: 1, msaa: 0, shadow: 1024, bloom: false, refl: 0, every: 0 } };
export const SKIES = {
  dia: { label: 'Nubes y sol', sun: 4.7, color: 0xfff1de, env: .98, bg: 1, fog: 0xa9bfd4, dens: .00054, exp: .98, cloud: .45, haze: .1, glare: 1 },
  claro: { label: 'Despejado', sun: 4.3, color: 0xfff0d8, env: .74, bg: 1, fog: 0xb3c8da, dens: .00046, exp: .93, cloud: 0, haze: .11, glare: 1.1 },
  atardecer: { label: 'Atardecer', sun: 3.8, color: 0xffb877, env: .88, bg: 1, fog: 0xcfa084, dens: .00066, exp: 1.04, cloud: .3, haze: .17, glare: 1.3 },
  nublado: { label: 'Nublado', sun: 1.5, color: 0xf3f4f6, env: 1.1, bg: 1, fog: 0xadb8c2, dens: .00078, exp: 1.02, cloud: .35, haze: .05, glare: .25 },
};
// Resplandor sin volver a escribir sobre la imagen suavizada: se suma en el paso final y así esta se resuelve una sola vez
class Bloom extends UnrealBloomPass {
  render(r, w, read) {
    const q = this._fsQuad, auto = r.autoClear, pass = (m, t) => { q.material = m; r.setRenderTarget(t); r.clear(); q.render(r); }; r.getClearColor(this._oldClearColor); this._oldClearAlpha = r.getClearAlpha(); r.autoClear = false; r.setClearColor(this.clearColor, 0);
    this.highPassUniforms.tDiffuse.value = read.texture; this.highPassUniforms.luminosityThreshold.value = this.threshold; pass(this.materialHighPassFilter, this.renderTargetBright); let src = this.renderTargetBright;
    for (let i = 0; i < this.nMips; i++) { const m = this.separableBlurMaterials[i], u = m.uniforms; u.colorTexture.value = src.texture; u.direction.value = UnrealBloomPass.BlurDirectionX; pass(m, this.renderTargetsHorizontal[i]); u.colorTexture.value = this.renderTargetsHorizontal[i].texture; u.direction.value = UnrealBloomPass.BlurDirectionY; pass(m, src = this.renderTargetsVertical[i]); }
    const c = this.compositeMaterial.uniforms; c.bloomStrength.value = this.strength; c.bloomRadius.value = this.radius; c.bloomTintColors.value = this.bloomTintColors; pass(this.compositeMaterial, this.renderTargetsHorizontal[0]); r.setClearColor(this._oldClearColor, this._oldClearAlpha); r.autoClear = auto;
  }
}
const Final = { uniforms: { tDiffuse: { value: null }, tBloom: { value: null }, uBloom: { value: 0 }, uExp: { value: 1 }, uBlur: { value: 0 }, uC: { value: new THREE.Vector2(.5, .5) }, uSat: { value: 1.08 }, uFade: { value: 0 }, uT: { value: 0 }, uPx: { value: new THREE.Vector2(1, 1) }, uSun: { value: new THREE.Vector3() }, uSunC: { value: new THREE.Color(1, .9, .75) }, uAsp: { value: 1 }, uSharp: { value: .4 } },
  // el resplandor del sol se apaga si algo lo tapa: se mira el brillo alrededor de su posición
  vertexShader: `varying vec2 vUv; varying float vGl; uniform sampler2D tDiffuse; uniform vec3 uSun; uniform float uAsp; float q(vec2 o){ return smoothstep(.45,.9,dot(texture2D(tDiffuse,clamp(uSun.xy+o*vec2(.012/uAsp,.012),.002,.998)).rgb,vec3(.3,.5,.2))); }
  void main(){ vUv=uv; vGl=uSun.z>.001?uSun.z*(q(vec2(0.))+q(vec2(1.,0.))+q(vec2(-1.,0.))+q(vec2(0.,1.))+q(vec2(0.,-1.)))*.2:0.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `varying vec2 vUv; varying float vGl; uniform vec3 uSun,uSunC; uniform vec2 uPx; uniform float uAsp,uSharp; uniform sampler2D tDiffuse,tBloom; uniform float uBloom,uExp,uBlur,uSat,uFade,uT; uniform vec2 uC;
  vec3 aces(vec3 c){ mat3 a=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777), b=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602); c=a*c; c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081); return clamp(b*c,0.,1.); }
  float n(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233))+uT)*43758.5453); }
  void main(){ vec2 d=vUv-uC; float r=length(d*vec2(1.,.75)); vec3 c=texture2D(tDiffuse,vUv).rgb; if(uSharp>0.){ vec3 a=texture2D(tDiffuse,vUv+vec2(uPx.x,0.)).rgb,b=texture2D(tDiffuse,vUv-vec2(uPx.x,0.)).rgb,e=texture2D(tDiffuse,vUv+vec2(0.,uPx.y)).rgb,f=texture2D(tDiffuse,vUv-vec2(0.,uPx.y)).rgb; vec3 h=c*4.-a-b-e-f; c=max(c+clamp(h*uSharp*.25,-.16*c,.16*c),0.); } float k=uBlur*smoothstep(.18,.75,r);
    if(k>.001){ float j=n(vUv)*.5; for(int i=1;i<7;i++) c+=min(texture2D(tDiffuse,vUv-d*k*(float(i)-j)/6.).rgb,vec3(12.)); c/=7.; }
    if(uBloom>.5) c+=texture2D(tBloom,vUv).rgb;
    if(vGl>.001){ float g=length((vUv-uSun.xy)*vec2(uAsp,1.)); c+=uSunC*vGl*(exp(-g*g*900.)*5.+exp(-g*9.)*.42+exp(-g*2.6)*.09); }
    c=aces(c*uExp/.72); c=mix(c,c*c*(3.-2.*c),.16); c=mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,uSat); c=mix(c*12.92,1.055*pow(max(c,vec3(.0031308)),vec3(1./2.4))-.055,step(.0031308,c));
    c*=1.-.2*smoothstep(.45,1.05,length(d)); c+=(n(vUv*1.7)-.5)*.012; gl_FragColor=vec4(c*(1.-uFade),1.); }` };
const hdr = new HDRLoader(), skyCache = new Map();
async function loadSky(id) { if (skyCache.has(id)) return skyCache.get(id); const p = (async () => { const [h, j] = await Promise.all([hdr.loadAsync(`assets/sky/${id}.hdr`), new THREE.TextureLoader().loadAsync(`assets/sky/${id}.jpg`)]), { data: D, width: w, height: hh } = h.image; let b = -1, bi = 0; const H = D instanceof Uint16Array ? THREE.DataUtils.fromHalfFloat : v => v; for (let y = 0; y < hh / 2; y++) for (let x = 0; x < w; x++) { const q = (y * w + x) * 4, v = H(D[q]) + H(D[q + 1]); if (v > b) { b = v; bi = y * w + x; } }
    const lim = 9, L = THREE.DataUtils.toHalfFloat(lim); for (let q = 0; q < D.length; q++) if (q % 4 < 3 && H(D[q]) > lim) D[q] = D instanceof Uint16Array ? L : lim; h.needsUpdate = true; h.mapping = j.mapping = THREE.EquirectangularReflectionMapping; j.colorSpace = THREE.SRGBColorSpace; j.minFilter = THREE.LinearFilter; j.generateMipmaps = false;
    const u = (bi % w + .5) / w, v = 1 - (Math.floor(bi / w) + .5) / hh, ph = (u - .5) * Math.PI * 2, th = (v - .5) * Math.PI, dir = new THREE.Vector3(Math.cos(th) * Math.cos(ph), Math.max(.16, Math.sin(th)), Math.cos(th) * Math.sin(ph)).normalize(); return { h, j, dir }; })(); skyCache.set(id, p); return p; }
export class Engine {
  constructor(canvas, quality = 'max') {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: false, depth: false, powerPreference: 'high-performance', stencil: false }); const r = this.r; r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.info.autoReset = false;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(60, 1, .12, 6000); this.sun = new THREE.DirectionalLight(0xffffff, 3); this.sun.castShadow = true; this.scene.add(this.sun, this.sun.target); this.fill = new THREE.HemisphereLight(0xbfd4ea, 0x6b6252, .22); this.scene.add(this.fill); this.pm = new THREE.PMREMGenerator(r); this.final = new ShaderPass(Final); this.frame = 0; this.dir = new THREE.Vector3(.4, .8, .3); this.setQuality(quality); addEventListener('resize', () => this.resize());
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost?.(); });
  }
  setQuality(q) { this.scale = 1; this.cap = this.useless = this.hold = 0; this.try0 = null; this.q = QUALITY[q] || QUALITY.max; const s = this.sun.shadow; s.mapSize.set(this.q.shadow, this.q.shadow); s.map?.dispose(); s.map = null; s.bias = -.00025; s.normalBias = .035; this.ext = this.q.shadow >= 4096 ? 62 : 48; const c = s.camera; c.left = c.bottom = -this.ext; c.right = c.top = this.ext; c.near = 1; c.far = 420; c.updateProjectionMatrix(); this.comp?.dispose(); this.comp = null; this.cube?.dispose(); this.cube = null; this.resize(); }
  resize() { const c = this.r.domElement, w = c.clientWidth || innerWidth, h = c.clientHeight || innerHeight; if (!w || !h) return; const pr = this.pr = Math.max(this.q.floor || .8, Math.min(devicePixelRatio || 1, this.q.pr) * (this.auto === false ? 1 : this.scale || 1)); this.r.setPixelRatio(pr); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
    if (!this.comp) { const t = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: this.q.msaa }); t.resolveDepthBuffer = false; t.storeMultisampledDepthBuffer = false; this.comp = new EffectComposer(this.r, t); this.rp = new RenderPass(this.scene, this.cam); this.comp.addPass(this.rp); this.bloom = new Bloom(new THREE.Vector2(w / 2, h / 2), .16, .55, 1.6); this.bloom.enabled = this.q.bloom; const bs = this.bloom.setSize.bind(this.bloom); this.bloom.setSize = (x, y) => bs(x / 2, y / 2); this.comp.addPass(this.bloom); this.comp.addPass(this.final); } this.comp.setPixelRatio(pr); this.comp.setSize(w, h); }
  // piezas que solo existen para dar sombra: se ocultan al componer la imagen y vuelven justo antes del mapa de sombras
  shadowOnly(list) { const s = this.sun.shadow, up = this.upM ??= s.updateMatrices.bind(s); this.scene.onBeforeRender = () => { for (const o of list) o.visible = false; }; s.updateMatrices = l => { for (const o of list) o.visible = true; up(l); }; }
  setScene(sc, cam) { this.scene = sc; this.cam = cam; sc.add(this.sun, this.sun.target, this.fill); this.rp.scene = sc; this.rp.camera = cam; const c = this.r.domElement; cam.aspect = (c.clientWidth || innerWidth) / (c.clientHeight || innerHeight); cam.updateProjectionMatrix(); }
  clearReflect() { this.face = 0; this.pmT?.dispose(); this.pmT = null; this.cube?.dispose(); this.cube = null; }
  async sky(id) { const s = SKIES[id], { h, j, dir } = await loadSky(id); this.skyId = id; this.scene.background = j; this.scene.backgroundIntensity = s.bg * 1.15; this.envRT?.dispose(); this.envRT = this.pm.fromEquirectangular(h); this.env = this.envRT.texture; this.scene.environment = this.env; this.scene.environmentIntensity = s.env; this.sun.color.set(s.color); this.sun.intensity = s.sun; this.dir.copy(dir); this.scene.fog = new THREE.FogExp2(s.fog, s.dens); this.final.uniforms.uExp.value = s.exp; SKYU[0] = s.cloud; SKYU[2] = s.haze; this.glare = s.glare; this.final.uniforms.uSunC.value.set(s.color); }
  follow(p, ahead) { // sombra estable: el centro se ajusta a la rejilla del mapa de sombras
    const t = this.sun.target.position, tx = 2 * this.ext / this.q.shadow * 4; t.copy(p); if (ahead) t.addScaledVector(ahead, this.ext * .55); t.x = Math.round(t.x / tx) * tx; t.y = Math.round(t.y / tx) * tx; t.z = Math.round(t.z / tx) * tx; this.sun.position.copy(t).addScaledVector(this.dir, 200); this.sun.target.updateMatrixWorld(); }
  // retrovisor interior: vista hacia atrás a media cadencia
  mirror(cam, model) { if (this.q.label === 'Fluida') return null; const r = this.r; this.mrt ??= new THREE.WebGLRenderTarget(448, 104, { type: THREE.HalfFloatType, samples: 4 }); if (this.frame % 2) return this.mrt.texture; const v = model.visible, sh = r.shadowMap.autoUpdate, rt = r.getRenderTarget(); model.visible = false; r.shadowMap.autoUpdate = false; r.setRenderTarget(this.mrt); r.clear(); r.render(this.scene, cam); r.setRenderTarget(rt); r.shadowMap.autoUpdate = sh; model.visible = v; return this.mrt.texture; }
  reflect(model, tiny = []) { // reflejos del entorno real sobre el auto del jugador, una cara por fotograma
    if (!this.q.refl || !model) return; if (!this.cube) { const t = new THREE.WebGLCubeRenderTarget(this.q.refl, { type: THREE.HalfFloatType, generateMipmaps: false }); this.cube = t; this.cc = new THREE.CubeCamera(.6, 900, t); this.face = 0; this.pmT = null; }
    const cc = this.cc, r = this.r; if (this.frame % this.q.every) return; if (this.face === 0) { model.getWorldPosition(cc.position); cc.position.y += 1.15; if (cc.coordinateSystem !== r.coordinateSystem) { cc.coordinateSystem = r.coordinateSystem; cc.updateCoordinateSystem(); } cc.updateMatrixWorld(true); }
    if (this.face < 6) { const v = model.visible, sh = r.shadowMap.autoUpdate, rt = r.getRenderTarget(), sc = this.scene, mu = sc.matrixWorldAutoUpdate; if (this.warm === sc) sc.matrixWorldAutoUpdate = false; this.warm = sc; for (const o of tiny) o.visible = false; model.visible = false; r.shadowMap.autoUpdate = false; r.setRenderTarget(this.cube, this.face); r.render(this.scene, cc.children[this.face]); r.setRenderTarget(rt); r.shadowMap.autoUpdate = sh; model.visible = v; sc.matrixWorldAutoUpdate = mu; for (const o of tiny) o.visible = true; this.face++; }
    else { this.pmT = this.pm.fromCubemap(this.cube.texture, this.pmT); model.traverse(o => { if (o.isMesh && o.material.isMeshStandardMaterial && o.material.envMap !== this.pmT.texture) { if (o.material.userData.sharedEnv !== false) { o.material.envMap = this.pmT.texture; o.material.envMapIntensity = .95; } } }); this.face = 0; } }
  // mantiene la fluidez bajando solo la nitidez: los efectos no cambian
  pace(dt) { if (this.auto === false || dt > .2) return; this.ft = (this.ft || dt) * .94 + dt * .06; this.pt = (this.pt || 0) + dt; const s = this.scale || 1, top = Math.min(devicePixelRatio || 1, this.q.pr), low = (this.q.floor || .8) / top, to = v => { this.scale = v; this.pt = 0; this.resize(); };
    if (this.hold) { if (this.pt > this.hold) this.hold = 0; return; }
    if (this.try0 && this.pt > 1.2) { if (this.ft > this.try0.ft * .93) { const v = this.try0.s; if (++this.useless > 1 || s <= low + .01) { this.useless = 0; this.try0 = null; this.hold = 45; to(this.top0 || v); return; } } else this.useless = 0; this.try0 = null; } // si bajar la nitidez no acelera, el límite es de la pantalla
    if (this.ft > .0215 && this.pt > 1.2 && s > low + .01) { if (!this.useless) this.top0 = s; this.try0 = { s, ft: this.ft }; this.cap = s; to(Math.max(low, s * (this.ft > .03 ? .74 : .86))); } else if (this.ft < .0178 && this.pt > 9 && s < .99 && s * 1.1 < (this.cap || 2)) to(Math.min(1, s * 1.1)); }
  render(dt = .016) { this.frame++; this.r.info.reset(); this.final.uniforms.uT.value = (this.frame % 61) * .17; this.rp.camera = this.cam; const u = this.final.uniforms, c = this.cam, S = u.uSun.value; SKYU[1] += Math.min(dt, .1); u.uPx.value.set(1 / this.r.domElement.width, 1 / this.r.domElement.height); u.uAsp.value = c.aspect; u.uSharp.value = this.q.msaa ? .4 : .25; S.set(0, 0, 0);
    if (this.glare && this.scene.fog?.isFogExp2) { const p = this.sp ??= new THREE.Vector3(), f = this.sf ??= new THREE.Vector3(); c.getWorldDirection(f); if (f.dot(this.dir) > .2) { p.copy(c.position).addScaledVector(this.dir, 500).project(c); const e = Math.max(Math.abs(p.x), Math.abs(p.y)); if (e < 1) S.set(p.x * .5 + .5, p.y * .5 + .5, this.glare * Math.min(1, (1 - e) * 8)); } }
    u.uBloom.value = this.bloom.enabled ? 1 : 0; u.tBloom.value = this.bloom.renderTargetsHorizontal[0].texture; this.comp.render(dt); }
}
