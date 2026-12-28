(function () {
'use strict';
const $ = id => document.getElementById(id);
if (!window.THREE || !THREE.GLTFLoader) { $('lmsg').textContent = "No s'ha pogut carregar el motor 3D. Comprova la connexió a internet i torna-ho a provar."; return; }

// =====================================================================  BASE
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const C = h => new THREE.Color(h).convertSRGBToLinear();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const sm = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const ease = t => { t = clamp(t, 0, 1); return t < .5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2; };
const damp = (k, dt) => 1 - Math.exp(-k * dt);
const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
function rng(seed) { let s = seed >>> 0; return () => { s += 0x6D2B79F5; let t = s; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function h3(x, y, z) { const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return n - Math.floor(n); }
function vn3(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), fx = x - ix, fy = y - iy, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy), uz = fz * fz * (3 - 2 * fz);
  const a = lerp(lerp(h3(ix, iy, iz), h3(ix + 1, iy, iz), ux), lerp(h3(ix, iy + 1, iz), h3(ix + 1, iy + 1, iz), ux), uy);
  const b = lerp(lerp(h3(ix, iy, iz + 1), h3(ix + 1, iy, iz + 1), ux), lerp(h3(ix, iy + 1, iz + 1), h3(ix + 1, iy + 1, iz + 1), ux), uy);
  return lerp(a, b, uz);
}
function fbm3(x, y, z, o = 4) { let a = 0, amp = .5, f = 1, t = 0; for (let i = 0; i < o; i++) { a += amp * vn3(x * f, y * f, z * f); t += amp; amp *= .5; f *= 2.03; } return a / t; }
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
{ const ce = console.error.bind(console); console.error = (...a) => { ce(...a); try { const d = $('err'); d.classList.remove('hide'); d.textContent = 'Error: ' + a.map(x => (x && x.message) || String(x)).join(' ').slice(0, 400); } catch (e) { } }; }

const canvas = $('gl');
const R = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
R.setPixelRatio(Math.min(devicePixelRatio || 1, 1.6));
R.setSize(innerWidth, innerHeight, false);
R.outputEncoding = THREE.sRGBEncoding;
R.toneMapping = THREE.ACESFilmicToneMapping;
R.toneMappingExposure = 1.0;
R.shadowMap.enabled = true;
R.shadowMap.type = THREE.PCFSoftShadowMap;
const cam = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, .2, 9000);
addEventListener('resize', () => { R.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); });
const pmrem = new THREE.PMREMGenerator(R);
const ANISO = Math.min(8, R.capabilities.getMaxAnisotropy());

function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.encoding = THREE.sRGBEncoding; t.anisotropy = ANISO; return t;
}
function label(text, o = {}) {
  const s = o.size || 64, pad = 22;
  const t = canvasTex(10, 10, () => {});
  const c = t.image, x = c.getContext('2d');
  x.font = `${s}px Bangers, Impact, sans-serif`;
  const w = Math.ceil(x.measureText(text).width) + pad * 2; c.width = w; c.height = s + 28;
  x.font = `${s}px Bangers, Impact, sans-serif`;
  x.fillStyle = o.bg || '#ffd23f'; x.strokeStyle = '#14161f'; x.lineWidth = 6;
  x.beginPath(); if (x.roundRect) x.roundRect(3, 3, w - 6, s + 22, 14); else x.rect(3, 3, w - 6, s + 22); x.fill(); x.stroke();
  x.fillStyle = o.fg || '#14161f'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, w / 2, (s + 28) / 2 + 3);
  t.needsUpdate = true;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: o.depth !== false, transparent: true, toneMapped: false, fog: false }));
  const k = o.scale || 1; sp.scale.set(k * w / (s + 28), k, 1); sp.renderOrder = 5; return sp;
}
function glowTex() {
  return canvasTex(128, 128, (x, w, h) => { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.25, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); }, false);
}
const GLOW = glowTex();
function glow(color, size, op = 1) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  s.scale.set(size, size, 1); return s;
}
const std = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: C(c), roughness: .7, metalness: 0 }, o));
function mesh(g, m, cast = true, recv = true) { const x = new THREE.Mesh(g, m); x.castShadow = cast; x.receiveShadow = recv; return x; }
function shadowAll(o, cast = true) { o.traverse(m => { if (m.isMesh) { m.castShadow = cast; m.receiveShadow = true; } }); return o; }

// =====================================================================  CÀRREGA
const ASSETS = { rover: 'rover.data.js', astro: 'astro.data.js', ship: 'ship.data.js', bin: 'bin.data.js', interior: 'interior.data.js', floatastro: 'floatastro.data.js', crystal: 'crystal.data.js', door: 'door.data.js' };
const SIZE = { rover: 8749844, astro: 1462392, ship: 3069666, bin: 393300, interior: 5338294, floatastro: 2247878, crystal: 964472, door: 1153546 };
const TEX = { tcol: 'terrain_col.jpg', tnrm: 'terrain_nrm.jpg', tdet: 'detail.jpg', globe: 'mars_globe.jpg' };
const prog = {}; const W8 = { crystal: .7, rover: 6.4, astro: 1.1, ship: 2.3, tcol: .7, tnrm: .4, tdet: .06, globe: .2, bin: .3 };
function setProg(k, f) {
  if (!$('lbar')) { if (SH.loading && (k === 'interior' || k === 'floatastro')) { SH.pr = SH.pr || {}; SH.pr[k] = f; const v = ((SH.pr.interior || 0) * 5.3 + (SH.pr.floatastro || 0) * 2.2) / 7.5; $('fadet').textContent = 'Carregant la nau… ' + Math.round(v * 100) + '%'; } return; }
  prog[k] = f; let s = 0, t = 0; for (const key in W8) { t += W8[key]; s += W8[key] * (prog[key] || 0); }
  $('lbar').firstElementChild.style.width = (100 * s / t).toFixed(1) + '%';
  $('lmsg').textContent = 'Carregant Mart… ' + Math.round(100 * s / t) + '%';
}
try { window.createImageBitmap = undefined; } catch (e) { }   // força el TextureLoader dins del GLTFLoader (imatges blob:)
const gl = new THREE.GLTFLoader(), tl = new THREE.TextureLoader();
const loads = [];
const A = {};
function getData(k) {
  return fetch(ASSETS[k]).then(r => {
    if (!r.ok) throw new Error(ASSETS[k] + ' ' + r.status);
    const rd = r.body && r.body.getReader ? r.body.getReader() : null;
    if (!rd) return r.text();
    const parts = []; let got = 0;
    const pump = () => rd.read().then(({ done, value }) => {
      if (done) { const u = new Uint8Array(got); let o = 0; for (const p of parts) { u.set(p, o); o += p.length; } return new TextDecoder().decode(u); }
      parts.push(value); got += value.length; setProg(k, Math.min(.97, got / SIZE[k])); return pump();
    });
    return pump();
  }).then(txt => {
    const b = atob(txt.slice(txt.indexOf('"') + 1, txt.lastIndexOf('"'))), u = new Uint8Array(b.length);
    for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
    return u.buffer;
  });
}
for (const k of ['rover', 'astro', 'ship', 'crystal']) loads.push(getData(k).then(buf => new Promise((res, rej) => gl.parse(buf, '', g => { A[k] = g; setProg(k, 1); res(); }, rej))));
for (const k in TEX) loads.push(new Promise((res, rej) => tl.load(TEX[k], t => { A[k] = t; setProg(k, 1); res(); }, undefined, rej)));
loads.push(getData('bin').then(b => { A.bin = b; setProg('bin', 1); }));
setProg('none', 0);
Promise.all(loads).then(() => {
  const go = () => { try { init(); } catch (e) { const d = $('err'); d.classList.remove('hide'); d.textContent = 'Error: ' + e.message; console.error(e); } };
  if (document.fonts && document.fonts.load) Promise.race([document.fonts.load('40px Bangers'), new Promise(r => setTimeout(r, 1500))]).then(go, go); else go();
}).catch(e => { $('lmsg').textContent = "No s'han pogut carregar els fitxers del joc (" + (e && e.message || e) + ')'; });

// =====================================================================  TERRENY (dades)
const M = 384, CELL = 1.2, W = 1023 * CELL;
let HD = null;
const gx = c => (c - 511.5) * CELL, gz = r => (r - 511.5) * CELL;
function mirror(t, n) { t = Math.abs(t); const p = 2 * n; t %= p; return t > n ? p - t : t; }
function heightAt(x, z) {
  let u = mirror((x / W + .5) * (M - 1), M - 1), v = mirror((z / W + .5) * (M - 1), M - 1);
  const i = Math.min(Math.floor(u), M - 2), j = Math.min(Math.floor(v), M - 2), fu = u - i, fv = v - j;
  const a = HD[j * M + i], b = HD[j * M + i + 1], c = HD[(j + 1) * M + i], d = HD[(j + 1) * M + i + 1];
  return lerp(lerp(a, b, fu), lerp(c, d, fu), fv);
}
const G = (r, c) => V(gx(c), 0, gz(r));
const P = {
  base: G(800, 220), crater: G(640, 345), ford: G(395, 598), cave: G(312, 694), apron: G(320.6, 683),
  route: [[800, 220], [730, 250], [670, 282], [610, 300], [540, 350], [480, 440], [440, 530], [395, 598], [360, 640], [320.6, 683]].map(([r, c]) => G(r, c)),
  canyon: [[230, 470], [330, 560], [420, 610], [520, 660], [640, 700]].map(([r, c]) => G(r, c))
};
const CAVE_DIR = V(-0.7866, 0, 0.6175).normalize();   // direcció cap a fora de la cova
P.mouth = P.apron.clone().addScaledVector(CAVE_DIR, -7);

// =====================================================================  ESCENES
let marsScene, labScene, caveScene, spaceScene, scene;
const SKY = { hor: C(0xdcb994), zen: C(0x9c6f51), sunDir: V(-0.62, 0.36, 0.7).normalize() };
let sun, hemi, sky, skyMat, rover, wheels = [], roverBottles, roverLights = [], ship, shipFlame, shipLight, crew = [], beacon, dust, trail;
let rockGrid = new Map();
const L = {};      // objectes del laboratori
const CV = {};     // objectes de la cova
const SP = {};     // objectes de l'espai

function skyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { hor: { value: SKY.hor }, zen: { value: SKY.zen }, sunDir: { value: SKY.sunDir }, night: { value: 0 } },
    vertexShader: 'varying vec3 vP;void main(){vP=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform vec3 hor,zen,sunDir;uniform float night;varying vec3 vP;
      void main(){vec3 d=normalize(vP);float h=d.y;
        vec3 c=mix(hor,zen,pow(clamp(h,0.,1.),.55));
        c=mix(c,hor*.8,clamp(-h*6.,0.,1.));
        float s=max(dot(d,sunDir),0.);
        c=mix(c,vec3(.55,.68,.85),pow(s,24.)*.45);
        c+=vec3(1.,.93,.8)*(pow(s,900.)*14.+pow(s,60.)*.25);
        c=mix(c,vec3(.004,.004,.01),night);
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <encodings_fragment>
      }`
  });
}

function buildMars() {
  marsScene = new THREE.Scene();
  marsScene.fog = new THREE.FogExp2(SKY.hor.clone(), 0.0019);
  skyMat = skyMaterial();
  sky = new THREE.Mesh(new THREE.SphereGeometry(5000, 40, 20), skyMat); sky.frustumCulled = false; marsScene.add(sky);
  // entorn (reflexos)
  const env = new THREE.Scene(); env.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), skyMaterial()));
  const gnd = new THREE.Mesh(new THREE.CircleGeometry(49, 32), new THREE.MeshBasicMaterial({ color: C(0x8a5236) })); gnd.rotation.x = -Math.PI / 2; gnd.position.y = -2; env.add(gnd);
  marsScene.environment = pmrem.fromScene(env, 0.02, 0.1, 100).texture;
  // llums
  hemi = new THREE.HemisphereLight(C(0xf0d2b0), C(0x7a4330), .85); marsScene.add(hemi);
  sun = new THREE.DirectionalLight(C(0xffe4c8), 3.1); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -38, right: 38, top: 38, bottom: -38, near: 1, far: 400 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04; marsScene.add(sun, sun.target);
  // terreny
  A.tcol.encoding = THREE.sRGBEncoding;
  for (const t of [A.tcol, A.tnrm]) { t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; t.anisotropy = ANISO; t.needsUpdate = true; }
  A.tdet.wrapS = A.tdet.wrapT = THREE.RepeatWrapping; A.tdet.anisotropy = ANISO;
  const tmat = new THREE.MeshStandardMaterial({ map: A.tcol, normalMap: A.tnrm, roughness: 1, metalness: 0, envMapIntensity: .35 });
  tmat.onBeforeCompile = sh => {
    sh.uniforms.tDetail = { value: A.tdet };
    sh.fragmentShader = 'uniform sampler2D tDetail;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      float fdA=clamp(length(vViewPosition)/60.0,0.0,1.0);
      float fdB=clamp(length(vViewPosition)/260.0,0.0,1.0);
      vec3 d1=texture2D(tDetail,vUv*430.0).rgb*2.0;
      vec3 d2=texture2D(tDetail,vUv*61.0).rgb*2.0;
      diffuseColor.rgb*=mix(d1,vec3(1.0),fdA)*mix(d2,vec3(1.0),fdB*.6+.4);`);
  };
  // malla interior
  const pos = new Float32Array(M * M * 3), uv = new Float32Array(M * M * 2);
  for (let i = 0; i < M; i++) for (let j = 0; j < M; j++) {
    const k = i * M + j; pos[k * 3] = (j / (M - 1) - .5) * W; pos[k * 3 + 1] = HD[k]; pos[k * 3 + 2] = (i / (M - 1) - .5) * W;
    uv[k * 2] = j / (M - 1); uv[k * 2 + 1] = 1 - i / (M - 1);
  }
  const idx = new Uint32Array((M - 1) * (M - 1) * 6); let n = 0;
  for (let i = 0; i < M - 1; i++) for (let j = 0; j < M - 1; j++) {
    const a = i * M + j, b = a + 1, c = a + M, d = c + 1; idx[n++] = a; idx[n++] = c; idx[n++] = b; idx[n++] = b; idx[n++] = c; idx[n++] = d;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeVertexNormals();
  const terr = mesh(g, tmat, false, true); marsScene.add(terr);
  // anell exterior (mirall del terreny, fins a l'horitzó)
  const NO = 144, S3 = 3 * W, pO = [], uO = [], iO = [];
  for (let i = 0; i <= NO; i++) for (let j = 0; j <= NO; j++) {
    const x = (j / NO - .5) * S3, z = (i / NO - .5) * S3; pO.push(x, heightAt(x, z) - .6, z); uO.push(x / W + .5, 1 - (z / W + .5));
  }
  for (let i = 0; i < NO; i++) for (let j = 0; j < NO; j++) {
    if (i >= 48 && i < 96 && j >= 48 && j < 96) continue;
    const a = i * (NO + 1) + j, b = a + 1, c = a + NO + 1, d = c + 1; iO.push(a, c, b, b, c, d);
  }
  const go = new THREE.BufferGeometry(); go.setAttribute('position', new THREE.Float32BufferAttribute(pO, 3)); go.setAttribute('uv', new THREE.Float32BufferAttribute(uO, 2)); go.setIndex(iO); go.computeVertexNormals();
  marsScene.add(mesh(go, tmat, false, false));
  buildRocks();
  buildBase();
  buildCaveMouth();
  buildTracks();
  buildBeacon();
  buildDust();
}

// ---------------------------------------------------------------  roques
function rockGeo(seed, det) {
  const g = new THREE.IcosahedronGeometry(1, det), p = g.attributes.position, v = V();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const r = .72 + fbm3(v.x * 1.6 + seed, v.y * 1.6 + seed * 2, v.z * 1.6, 3) * .62;
    p.setXYZ(i, v.x * r, v.y * r * (v.y < 0 ? .45 : .8), v.z * r);
  }
  g.computeVertexNormals(); return g;
}
function nearRoute(x, z) {
  let best = 1e9; const rt = P.route;
  for (let i = 0; i < rt.length - 1; i++) {
    const a = rt[i], b = rt[i + 1], abx = b.x - a.x, abz = b.z - a.z, t = clamp(((x - a.x) * abx + (z - a.z) * abz) / (abx * abx + abz * abz), 0, 1);
    best = Math.min(best, Math.hypot(x - a.x - t * abx, z - a.z - t * abz));
  }
  return best;
}
function buildRocks() {
  const geos = [rockGeo(1.3, 1), rockGeo(7.1, 1), rockGeo(4.4, 1)], peb = rockGeo(9.9, 0);
  const rmat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .93, metalness: 0, envMapIntensity: .4 });
  const tones = [0x6e4430, 0x5a3626, 0x7f5038, 0x4c2f22, 0x8a5c40].map(C);
  const r = rng(77), CH = 4, cs = W / CH, buckets = [];
  for (let i = 0; i < CH * CH * 4; i++) buckets.push([]);
  const M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = V(), ps = V();
  const add = (x, z, s, kind) => {
    const cx = clamp(Math.floor((x / W + .5) * CH), 0, CH - 1), cz = clamp(Math.floor((z / W + .5) * CH), 0, CH - 1);
    buckets[(cz * CH + cx) * 4 + kind].push([x, z, s]);
  };
  const clear = (x, z, s) => Math.hypot(x - P.base.x, z - P.base.z) > 52 && Math.hypot(x - P.apron.x, z - P.apron.z) > 16 && Math.hypot(x - P.mouth.x, z - P.mouth.z) > 14 && nearRoute(x, z) > 3 + s * 2;
  let k = 0;
  while (k < 3200) {
    const near = r() < .55, x = near ? 0 : (r() - .5) * W * .96, z = near ? 0 : (r() - .5) * W * .96;
    let X = x, Z = z;
    if (near) { const a = P.route[Math.floor(r() * (P.route.length - 1))], b = P.route[P.route.indexOf(a) + 1], t = r(); X = lerp(a.x, b.x, t) + (r() - .5) * 120; Z = lerp(a.z, b.z, t) + (r() - .5) * 120; }
    const s = .14 + 1.6 * r() ** 3.2;
    if (!clear(X, Z, s)) continue;
    add(X, Z, s, Math.floor(r() * 3)); k++;
    if (s > .75) { const key = Math.floor(X / 20) + ',' + Math.floor(Z / 20); if (!rockGrid.has(key)) rockGrid.set(key, []); rockGrid.get(key).push({ x: X, z: Z, r: s * .9 }); }
  }
  k = 0;
  while (k < 7000) {
    const a = P.route[Math.floor(r() * (P.route.length - 1))], b = P.route[P.route.indexOf(a) + 1], t = r();
    const X = lerp(a.x, b.x, t) + (r() - .5) * 90, Z = lerp(a.z, b.z, t) + (r() - .5) * 90, s = .04 + .12 * r() ** 2;
    if (Math.hypot(X - P.base.x, Z - P.base.z) < 40) continue;
    add(X, Z, s, 3); k++;
  }
  buckets.forEach((list, bi) => {
    if (!list.length) return;
    const kind = bi % 4, g0 = kind < 3 ? geos[kind] : peb, g = g0.clone();
    const im = new THREE.InstancedMesh(g, rmat, list.length);
    let mnx = 1e9, mxx = -1e9, mnz = 1e9, mxz = -1e9, mny = 1e9, mxy = -1e9;
    list.forEach(([x, z, s], i) => {
      const y = heightAt(x, z); e.set(r() * .5, r() * 6.3, r() * .5); q.setFromEuler(e);
      sc.set(s * (.8 + r() * .5), s * (.55 + r() * .5), s * (.8 + r() * .5)); ps.set(x, y - sc.y * .18, z);
      M4.compose(ps, q, sc); im.setMatrixAt(i, M4); im.setColorAt(i, tones[Math.floor(r() * tones.length)]);
      mnx = Math.min(mnx, x); mxx = Math.max(mxx, x); mnz = Math.min(mnz, z); mxz = Math.max(mxz, z); mny = Math.min(mny, y); mxy = Math.max(mxy, y);
    });
    g.boundingSphere = new THREE.Sphere(V((mnx + mxx) / 2, (mny + mxy) / 2, (mnz + mxz) / 2), Math.hypot(mxx - mnx, mxy - mny + 4, mxz - mnz) / 2 + 3);
    im.castShadow = kind < 3; im.receiveShadow = true; marsScene.add(im);
  });
}
function rockHit(x, z) {
  const kx = Math.floor(x / 20), kz = Math.floor(z / 20);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const l = rockGrid.get((kx + i) + ',' + (kz + j)); if (!l) continue;
    for (const o of l) { const d = Math.hypot(x - o.x, z - o.z); if (d < o.r + 1.5) return { o, d }; }
  }
  return null;
}

// ---------------------------------------------------------------  base Ares
const MAT = {};
function mats() {
  MAT.hull = std(0xe9e5dc, { roughness: .5, metalness: .05 });
  MAT.hullD = std(0xcdb29c, { roughness: .75 });
  MAT.metal = std(0x9aa0a8, { roughness: .35, metalness: .85 });
  MAT.dark = std(0x2a2c31, { roughness: .55, metalness: .4 });
  MAT.gold = std(0xd8a64a, { roughness: .3, metalness: 1 });
  MAT.orange = std(0xe06a2c, { roughness: .55 });
  MAT.panel = std(0x6a4a3a, { roughness: .6, metalness: .3 });
  MAT.glass = new THREE.MeshStandardMaterial({ color: C(0x9fc8e8), roughness: .05, metalness: .2, transparent: true, opacity: .55 });
}
function onGround(o, x, z, dy = 0) { o.position.set(x, heightAt(x, z) + dy, z); return o; }
function buildBase() {
  const B = P.base, g = new THREE.Group(); marsScene.add(g);
  const at = (dx, dz) => [B.x + dx, B.z + dz];
  // cúpules
  [[0, 0, 8], [-17, 7, 5.5], [-6, 17, 4.5]].forEach(([dx, dz, r]) => {
    const [x, z] = at(dx, dz), y = heightAt(x, z);
    const d = mesh(new THREE.SphereGeometry(r, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), MAT.hull); d.position.set(x, y - .2, z); g.add(d);
    for (let k = 0; k < 8; k++) { const rib = mesh(new THREE.TorusGeometry(r + .02, .06, 6, 40, Math.PI), MAT.metal); rib.position.set(x, y - .2, z); rib.rotation.y = k * Math.PI / 8; g.add(rib); }
    const ring = mesh(new THREE.CylinderGeometry(r + .3, r + .5, .8, 48), MAT.hullD); ring.position.set(x, y + .2, z); g.add(ring);
    const w = mesh(new THREE.CylinderGeometry(r * .22, r * .22, .2, 24), MAT.glass); w.position.set(x, y + r * .97 - .2, z); g.add(w);
  });
  // túnels
  const tube = (a, b) => {
    const [x1, z1] = at(...a), [x2, z2] = at(...b), len = Math.hypot(x2 - x1, z2 - z1);
    const t = mesh(new THREE.CylinderGeometry(1.6, 1.6, len, 24), MAT.hull); t.rotation.z = Math.PI / 2; t.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
    t.position.set((x1 + x2) / 2, heightAt((x1 + x2) / 2, (z1 + z2) / 2) + 1.5, (z1 + z2) / 2); g.add(t);
  };
  tube([0, 0], [-17, 7]); tube([0, 0], [-6, 17]);
  // mòdul laboratori (horitzontal) amb finestra
  { const [x, z] = at(13, -6), y = heightAt(x, z);
    const lab = mesh(new THREE.CylinderGeometry(2.8, 2.8, 12, 32), MAT.hull); lab.rotation.x = Math.PI / 2; lab.position.set(x, y + 2.6, z); lab.rotation.y = .4; g.add(lab);
    const cap = mesh(new THREE.SphereGeometry(2.8, 32, 16), MAT.hull); cap.scale.set(1, 1, .4); cap.position.copy(lab.position).add(V(Math.sin(.4) * 6, 0, Math.cos(.4) * 6)); cap.rotation.y = .4; g.add(cap);
    for (let k = -1; k <= 1; k++) { const w = mesh(new THREE.CylinderGeometry(.6, .6, .3, 24), MAT.glass); w.rotation.z = Math.PI / 2; w.rotation.y = .4; w.position.copy(lab.position).add(V(Math.cos(.4) * 2.75, .6, -Math.sin(.4) * 2.75)).add(V(Math.sin(.4) * k * 3, 0, Math.cos(.4) * k * 3)); g.add(w); }
    for (const s of [-4, 4]) { const leg = mesh(new THREE.BoxGeometry(5, .4, .5), MAT.metal); leg.position.copy(lab.position).add(V(Math.sin(.4) * s, -2.5, Math.cos(.4) * s)); leg.rotation.y = .4 + Math.PI / 2; g.add(leg); }
    const lb = label('LABORATORI', { scale: 1.3 }); lb.position.copy(lab.position).add(V(0, 3.6, 0)); g.add(lb);
  }
  // panells solars (coberts de pols)
  for (let i = 0; i < 12; i++) {
    const [x, z] = at(-30 + (i % 4) * 6.5, -18 - Math.floor(i / 4) * 5.5), y = heightAt(x, z), pg = new THREE.Group(); pg.position.set(x, y, z);
    const pole = mesh(new THREE.CylinderGeometry(.08, .1, 1.6), MAT.metal); pole.position.y = .8;
    const pn = mesh(new THREE.BoxGeometry(5.6, .08, 3.4), MAT.panel); pn.position.y = 1.7; pn.rotation.x = -.35;
    const fr = mesh(new THREE.BoxGeometry(5.8, .05, 3.6), MAT.metal); fr.position.y = 1.66; fr.rotation.x = -.35;
    pg.add(pole, pn, fr); g.add(pg);
  }
  // antena
  { const [x, z] = at(16, 14), y = heightAt(x, z);
    const m = mesh(new THREE.CylinderGeometry(.12, .2, 11, 12), MAT.metal); m.position.set(x, y + 5.5, z); g.add(m);
    const dsh = mesh(new THREE.SphereGeometry(2, 32, 12, 0, Math.PI * 2, 0, Math.PI / 3.2), MAT.hull); dsh.position.set(x, y + 10.5, z); dsh.rotation.set(-2.1, .8, 0); g.add(dsh);
    const bl = glow(C(0xff3020), 1.2); bl.position.set(x, y + 11.2, z); g.add(bl); }
  // caixes
  const r = rng(5);
  for (let i = 0; i < 9; i++) { const [x, z] = at(-6 + r() * 14, -16 - r() * 6), s = .8 + r() * .7; const b = mesh(new THREE.BoxGeometry(s * 1.4, s, s), i % 3 ? MAT.hullD : MAT.orange); onGround(b, x, z, s / 2 - .05); b.rotation.y = r() * 3; g.add(b); }
  const bl = label('BASE ARES-7', { scale: 3 }); bl.position.set(B.x, heightAt(B.x, B.z) + 13, B.z); g.add(bl);
  shadowAll(g);
  // pista i nau
  const PAD = V(B.x - 40, 0, B.z + 26); PAD.y = heightAt(PAD.x, PAD.z);
  const pad = mesh(new THREE.CylinderGeometry(24, 25, .5, 64), std(0x5a5550, { roughness: .9 }), false, true); pad.position.copy(PAD).add(V(0, .05, 0)); marsScene.add(pad);
  const pl = mesh(new THREE.TorusGeometry(19, .25, 6, 64), std(0xffd23f, { emissive: C(0x6b5200), roughness: .6 }), false, true); pl.rotation.x = Math.PI / 2; pl.position.copy(PAD).add(V(0, .32, 0)); marsScene.add(pl);
  ship = new THREE.Group(); ship.position.copy(PAD).add(V(0, .3, 0)); ship.userData.pad = PAD.clone();
  const sm0 = A.ship.scene; sm0.scale.setScalar(.33); sm0.position.z = .5 * .33 * 10; ship.add(shadowAll(sm0));
  shipFlame = glow(C(0xff9a40), 30, 0); shipFlame.position.set(0, 2, 0); ship.add(shipFlame);
  shipLight = new THREE.PointLight(C(0xffa050), 0, 160, 1.6); shipLight.position.set(0, 3, 0); ship.add(shipLight);
  ship.rotation.order = 'YXZ'; ship.rotation.y = .6;
  marsScene.add(ship);
}

// ---------------------------------------------------------------  boca de la cova
function buildCaveMouth() {
  const g = new THREE.Group(), cp = P.mouth; g.position.set(cp.x, heightAt(cp.x, cp.z) - .3, cp.z);
  g.rotation.y = Math.atan2(CAVE_DIR.x, CAVE_DIR.z);           // +z local mira cap a fora
  const rockM = new THREE.MeshStandardMaterial({ color: C(0x6a3d2a), roughness: .95, flatShading: true });
  const r = rng(31);
  for (let i = 0; i < 34; i++) {
    const a = Math.PI * (i / 33), rad = 6.2 + r() * 1.5, s = 1.6 + r() * 2.6;
    const m = mesh(rockGeo(r() * 9, 1), rockM); m.scale.set(s, s * (.7 + r() * .4), s * (.9 + r() * .5));
    m.position.set(Math.cos(a) * rad, Math.sin(a) * rad * 1.05 - .6, -1 - r() * 4); m.rotation.set(r() * 3, r() * 3, r() * 3); g.add(m);
  }
  for (let i = 0; i < 14; i++) { const s = 2 + r() * 4, m = mesh(rockGeo(r() * 9, 1), rockM); m.scale.set(s, s * .8, s); m.position.set((r() - .5) * 26, 5 + r() * 6, -5 - r() * 8); g.add(m); }
  const hole = new THREE.Mesh(new THREE.CircleGeometry(6.4, 40, 0, Math.PI), new THREE.MeshBasicMaterial({ color: 0x020305, fog: false })); hole.position.set(0, -.4, -3.2); g.add(hole);
  const ice = new THREE.MeshStandardMaterial({ color: C(0xcdeeff), roughness: .08, metalness: .1, emissive: C(0x2a7fb8), emissiveIntensity: .7 });
  for (let i = 0; i < 18; i++) { const h = .8 + r() * 2.6, c = mesh(new THREE.ConeGeometry(.2 + r() * .4, h, 6), ice); const a = Math.PI * (.12 + .76 * r()); c.position.set(Math.cos(a) * 5.6, Math.sin(a) * 5.6 - h / 2 - .4, -2.4); c.rotation.x = Math.PI; g.add(c); }
  const gl1 = glow(C(0x58b8ff), 9, .55); gl1.position.set(0, 1.6, -2.8); g.add(gl1);
  const lt = new THREE.PointLight(C(0x7fd0ff), 1.2, 26, 2); lt.position.set(0, 2, -1.5); g.add(lt);
  const lb = label('COVA DEL GEL', { scale: 2.4 }); lb.position.set(0, 10, 0); g.add(lb);
  shadowAll(g); marsScene.add(g);
}

// ---------------------------------------------------------------  rastres de rodes
function ribbon(pts, width, mat) {
  const n = pts.length, pos = new Float32Array(n * 6), idx = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, sx = -dz / l * width / 2, sz = dx / l * width / 2;
    const p = pts[i];
    pos.set([p.x + sx, heightAt(p.x + sx, p.z + sz) + .04, p.z + sz, p.x - sx, heightAt(p.x - sx, p.z - sz) + .04, p.z - sz], i * 6);
    if (i < n - 1) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true; return m;
}
const trackMat = () => new THREE.MeshStandardMaterial({ color: C(0x3d2116), roughness: 1, transparent: true, opacity: .42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
function buildTracks() {
  // rastre antic de l'equip: del punt 3 fins a la cova
  const pts = [], rt = P.route, r = rng(9);
  for (let i = 7; i < rt.length - 1; i++) for (let t = 0; t < 1; t += .02) { const p = rt[i].clone().lerp(rt[i + 1], t); p.x += Math.sin(i * 3 + t * 9) * 1.6; pts.push(p); }
  pts.push(rt[rt.length - 1].clone());
  const side = (s) => pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1; return V(p.x - dz / l * s, 0, p.z + dx / l * s); });
  void r;
  for (const s of [-1.12, 1.12]) marsScene.add(ribbon(side(s), .45, trackMat()));
  // rastre propi (dinàmic)
  trail = { pts: [[], []], mesh: [null, null], mat: trackMat(), last: null };
}
function updTrail() {
  const p = rover.position, f = V(Math.sin(rover.rotation.y), 0, Math.cos(rover.rotation.y));
  if (trail.last && trail.last.distanceTo(p) < .6) return;
  trail.last = p.clone();
  [-1.12, 1.12].forEach((s, k) => {
    const q = V(p.x - f.z * s - f.x * 1.4, 0, p.z + f.x * s - f.z * 1.4);
    trail.pts[k].push(q); if (trail.pts[k].length > 500) trail.pts[k].shift();
    if (trail.pts[k].length < 2) return;
    if (trail.mesh[k]) { marsScene.remove(trail.mesh[k]); trail.mesh[k].geometry.dispose(); }
    trail.mesh[k] = ribbon(trail.pts[k], .42, trail.mat); marsScene.add(trail.mesh[k]);
  });
}

// ---------------------------------------------------------------  balisa i pols
function buildBeacon() {
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    uniforms: { t: { value: 0 }, col: { value: C(0xffd23f) } },
    vertexShader: 'varying vec2 vU;void main(){vU=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform float t;uniform vec3 col;varying vec2 vU;void main(){float a=pow(1.-vU.y,1.6)*(.55+.2*sin(t*3.-vU.y*20.));gl_FragColor=vec4(col*a,a);}'
  });
  beacon = new THREE.Group();
  const c = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 160, 24, 1, true), m); c.position.y = 80; beacon.add(c);
  const ring = new THREE.Mesh(new THREE.RingGeometry(3, 3.6, 48), new THREE.MeshBasicMaterial({ color: C(0xffd23f), transparent: true, opacity: .8, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = .3; beacon.add(ring);
  beacon.userData.mat = m; beacon.userData.ring = ring; beacon.visible = false; marsScene.add(beacon);
}
function pointsMat(color, opacity) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { col: { value: color }, op: { value: opacity }, tex: { value: GLOW } },
    vertexShader: 'attribute float aA;attribute float aS;varying float vA;void main(){vA=aA;vec4 mv=modelViewMatrix*vec4(position,1.);gl_PointSize=aS*(320./-mv.z);gl_Position=projectionMatrix*mv;}',
    fragmentShader: 'uniform vec3 col;uniform float op;uniform sampler2D tex;varying float vA;void main(){float a=texture2D(tex,gl_PointCoord).r*vA*op;if(a<.003)discard;gl_FragColor=vec4(col,a);\n#include <tonemapping_fragment>\n#include <encodings_fragment>\n}'
  });
}
function buildDust() {
  const N = 260, g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
  g.setAttribute('aA', new THREE.BufferAttribute(new Float32Array(N), 1));
  g.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(N), 1));
  dust = new THREE.Points(g, pointsMat(C(0xc8946a), .5)); dust.frustumCulled = false;
  dust.userData = { v: Array.from({ length: N }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, s: 1 })), i: 0 };
  marsScene.add(dust);
}
function emitDust(p, n, spread, up, size) {
  const D = dust.userData;
  for (let k = 0; k < n; k++) {
    const d = D.v[D.i]; D.i = (D.i + 1) % D.v.length;
    Object.assign(d, { x: p.x + (Math.random() - .5) * spread, y: p.y + .2, z: p.z + (Math.random() - .5) * spread, vx: (Math.random() - .5) * 1.4, vy: up * (.4 + Math.random()), vz: (Math.random() - .5) * 1.4, life: 0, max: 1.6 + Math.random() * 1.6, s: size * (.6 + Math.random() * .8) });
  }
}
function updDust(dt) {
  const D = dust.userData, pa = dust.geometry.attributes.position, aa = dust.geometry.attributes.aA, as = dust.geometry.attributes.aS;
  D.v.forEach((d, i) => {
    if (d.life < d.max) { d.life += dt; d.x += (d.vx + .8) * dt; d.y += d.vy * dt; d.z += d.vz * dt; d.vy *= .985; }
    const t = d.life / d.max; pa.setXYZ(i, d.x, d.y, d.z); aa.setX(i, d.life < d.max ? Math.sin(Math.PI * t) * .9 : 0); as.setX(i, d.s * (1 + t * 2.5));
  });
  pa.needsUpdate = aa.needsUpdate = as.needsUpdate = true;
}

// ---------------------------------------------------------------  rover
function buildRover() {
  rover = new THREE.Group();
  const m = A.rover.scene; shadowAll(m);
  m.traverse(o => { if (o.isMesh) o.material.envMapIntensity = .8; });
  rover.add(m);
  wheels = []; m.traverse(o => { if (/^wheel_/.test(o.name)) wheels.push(o); });
  // bombones al rover
  roverBottles = new THREE.Group(); roverBottles.visible = false;
  for (let i = 0; i < 3; i++) {
    const b = mesh(new THREE.CylinderGeometry(.11, .11, .62, 20), std(0xf2f2f0, { roughness: .3, metalness: .3 })); b.rotation.z = Math.PI / 2; b.position.set(0, 0, i * .26);
    const v = mesh(new THREE.CylinderGeometry(.05, .05, .1, 10), std(0x2fa35b)); v.rotation.z = Math.PI / 2; v.position.set(.36, 0, i * .26);
    roverBottles.add(b, v);
  }
  roverBottles.position.set(.2, 1.55, -.9); rover.add(roverBottles);
  // fars
  for (const s of [-.6, .6]) {
    const sl = new THREE.SpotLight(C(0xfff2dd), 0, 55, .55, .45, 1.2); sl.position.set(s, 1.6, 2.2); sl.target.position.set(s * 2, 0, 14);
    rover.add(sl, sl.target); roverLights.push(sl);
    const gw = glow(C(0xfff4e0), .7, 0); gw.position.set(s, 1.6, 2.25); rover.add(gw); sl.userData.g = gw;
  }
}
function lights(on) { roverLights.forEach(l => { l.intensity = on ? 2.6 : 0; l.userData.g.material.opacity = on ? .9 : 0; }); }

// =====================================================================  LABORATORI
let GRAD;
function gradTex() {
  // escala: 0 mL a dalt (Y+.64) fins a 22 mL (Y+.38); 1 mL = 0.011 m -> 26 cm = 23.6 mL
  return canvasTex(128, 1024, (x, w, h) => {
    x.clearRect(0, 0, w, h); x.fillStyle = '#14161f'; x.strokeStyle = '#14161f';
    const top = 0, mlpx = h / 23.6;
    for (let ml = 0; ml <= 22; ml++) {
      const y = top + ml * mlpx + 4, big = ml % 5 === 0;
      x.lineWidth = big ? 7 : 4; x.beginPath(); x.moveTo(w * .5 - (big ? 38 : 20), y); x.lineTo(w * .5 + (big ? 38 : 20), y); x.stroke();
      if (big) { x.font = 'bold 34px sans-serif'; x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillText(String(ml), w * .5 + 44, y); }
    }
  });
}
function buildLab() {
  GRAD = gradTex();
  labScene = new THREE.Scene(); labScene.background = C(0x1d1f25);
  const s = labScene;
  // sala
  const wallT = canvasTex(1024, 256, (x, w, h) => {
    x.fillStyle = '#e6e3dc'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 16; i++) { x.fillStyle = i % 2 ? '#dedad2' : '#e9e6df'; x.fillRect(i * 64 + 2, 10, 60, h - 20); x.strokeStyle = '#b9b4aa'; x.lineWidth = 2; x.strokeRect(i * 64 + 2, 10, 60, h - 20); }
    x.fillStyle = '#ffd23f'; x.fillRect(0, h - 26, w, 8);
  });
  wallT.wrapS = THREE.RepeatWrapping; wallT.repeat.set(2, 1);
  const room = mesh(new THREE.CylinderGeometry(4.2, 4.2, 3.4, 64, 1, true), new THREE.MeshStandardMaterial({ map: wallT, roughness: .6, side: THREE.BackSide }), false); room.position.y = 1.7; s.add(room);
  const flT = canvasTex(256, 256, (x, w, h) => { x.fillStyle = '#3d4047'; x.fillRect(0, 0, w, h); x.strokeStyle = '#2a2c31'; x.lineWidth = 6; for (let i = 0; i <= 8; i++) { x.beginPath(); x.moveTo(i * 32, 0); x.lineTo(i * 32, h); x.stroke(); x.beginPath(); x.moveTo(0, i * 32); x.lineTo(w, i * 32); x.stroke(); } });
  flT.wrapS = flT.wrapT = THREE.RepeatWrapping; flT.repeat.set(10, 10);
  const floor = mesh(new THREE.CircleGeometry(4.2, 64), new THREE.MeshStandardMaterial({ map: flT, roughness: .5, metalness: .6 }), false); floor.rotation.x = -Math.PI / 2; s.add(floor);
  const ceil = mesh(new THREE.CircleGeometry(4.2, 64), std(0xd8d6d0, { side: THREE.DoubleSide }), false); ceil.rotation.x = Math.PI / 2; ceil.position.y = 3.4; s.add(ceil);
  for (const [x, z] of [[-1.2, 0], [1.2, 0], [0, -1.6]]) { const p = new THREE.Mesh(new THREE.BoxGeometry(1.4, .04, .5), new THREE.MeshBasicMaterial({ color: C(0xfff6e6) })); p.position.set(x, 3.38, z); s.add(p); }
  // finestra amb tempesta de pols
  const winT = canvasTex(512, 512, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#b77c55'); g.addColorStop(.55, '#d39a6c'); g.addColorStop(.56, '#8c4a2a'); g.addColorStop(1, '#5e2c18');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.fillStyle = '#7a3c20'; x.beginPath(); x.moveTo(0, 300); x.quadraticCurveTo(160, 240, 300, 280); x.quadraticCurveTo(420, 250, 512, 270); x.lineTo(512, 512); x.lineTo(0, 512); x.fill();
    for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(230,170,120,${Math.random() * .25})`; x.fillRect(Math.random() * w, Math.random() * h, 30 + Math.random() * 80, 2); }
  });
  const win = new THREE.Mesh(new THREE.CircleGeometry(.75, 48), new THREE.MeshBasicMaterial({ map: winT, toneMapped: false })); win.position.set(-1.6, 1.75, -3.86); win.lookAt(0, 1.75, 0); s.add(win);
  const wf = mesh(new THREE.TorusGeometry(.78, .07, 12, 48), std(0x9aa0a8, { metalness: .8, roughness: .3 })); wf.position.copy(win.position); wf.lookAt(0, 1.75, 0); s.add(wf);
  // llums
  s.add(new THREE.HemisphereLight(C(0xf4f1ea), C(0x50463e), .75));
  const key = new THREE.DirectionalLight(C(0xfff4e6), 1.6); key.position.set(1.5, 3.2, 1.8); key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -2.5, right: 2.5, top: 2.5, bottom: -2.5, near: .5, far: 8 }); key.shadow.bias = -.0004; s.add(key);
  const fill = new THREE.PointLight(C(0xd8e6ff), .5, 8); fill.position.set(-2, 2.4, 1.5); s.add(fill);
  // taula
  const tbl = mesh(new THREE.BoxGeometry(3, .06, 1.2), std(0xb9bec5, { roughness: .25, metalness: .7 })); tbl.position.set(.3, .9, 0); s.add(tbl);
  for (const [x, z] of [[-1.1, -.5], [1.7, -.5], [-1.1, .5], [1.7, .5]]) { const l = mesh(new THREE.CylinderGeometry(.03, .03, .9), MAT.dark); l.position.set(x, .45, z); s.add(l); }
  const Y = .93;
  // vas de precipitats
  const glassM = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .04, metalness: 0, clearcoat: 1, transparent: true, opacity: .22, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.5 });
  const bk = mesh(new THREE.CylinderGeometry(.27, .27, .42, 48, 1, true), glassM, false); bk.position.set(0, Y + .21, 0); s.add(bk);
  const bb = mesh(new THREE.CylinderGeometry(.27, .27, .015, 48), glassM, false); bb.position.set(0, Y + .008, 0); s.add(bb);
  L.water = mesh(new THREE.CylinderGeometry(.262, .262, .3, 48), new THREE.MeshPhysicalMaterial({ color: C(0x9fd2f2), roughness: .03, transparent: true, opacity: .42, depthWrite: false, clearcoat: 1, envMapIntensity: 1.3 }), false); L.water.position.set(0, Y + .16, 0); s.add(L.water);
  // tubs invertits A (−, H2) i B (+, O2)
  L.tubes = []; L.gas = [];
  [-.1, .1].forEach((x, i) => {
    const t = mesh(new THREE.CylinderGeometry(.042, .042, .5, 24, 1, true), glassM, false); t.position.set(x, Y + .37, 0); s.add(t);
    const cap = mesh(new THREE.SphereGeometry(.042, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), glassM, false); cap.position.set(x, Y + .62, 0); s.add(cap);
    const gas = mesh(new THREE.CylinderGeometry(.038, .038, 1, 20), new THREE.MeshStandardMaterial({ color: C(i ? 0xfff0ec : 0xf2f6ff), transparent: true, opacity: .55, roughness: .3, depthWrite: false }), false);
    gas.position.set(x, Y + .62, 0); gas.scale.y = .001; s.add(gas); L.gas.push(gas);
    const tw = mesh(new THREE.CylinderGeometry(.038, .038, 1, 20), L.water.material, false); tw.position.set(x, Y + .47, 0); tw.scale.y = .32; s.add(tw); (L.tw = L.tw || []).push(tw);
    const el = mesh(new THREE.CylinderGeometry(.008, .008, .2, 8), MAT.dark); el.position.set(x, Y + .11, 0); s.add(el);
    const gr = new THREE.Mesh(new THREE.CylinderGeometry(.0435, .0435, .26, 16, 1, true, -.75, 1.5), new THREE.MeshBasicMaterial({ map: GRAD, transparent: true, depthWrite: false, toneMapped: false }));
    gr.position.set(x, Y + .51, 0); s.add(gr);
    const lb = label(i ? 'B' : 'A', { scale: .09 }); lb.position.set(x, Y + .72, 0); s.add(lb);
    const nm = label(i ? 'O₂  (+)' : 'H₂  (−)', { scale: .07, bg: i ? '#ffd9d2' : '#dfeaff' }); nm.position.set(x, Y + .82, 0); nm.visible = false; s.add(nm);
    L.tubes.push({ x, nm, top: V(x, Y + .66, 0) });
  });
  // suport dels tubs
  const st = mesh(new THREE.BoxGeometry(.34, .012, .06), MAT.dark); st.position.set(0, Y + .43, 0); s.add(st);
  // bateria del rover
  const bat = new THREE.Group(); bat.position.set(-.85, Y, .1); s.add(bat);
  const bx = mesh(new THREE.BoxGeometry(.42, .24, .28), std(0x3b3f46, { roughness: .45, metalness: .5 })); bx.position.y = .12; bat.add(bx);
  const str = mesh(new THREE.BoxGeometry(.425, .04, .285), std(0xe06a2c)); str.position.y = .19; bat.add(str);
  L.term = [[-.12, 0xe5483b], [.12, 0x222222]].map(([x, c]) => { const t = mesh(new THREE.CylinderGeometry(.022, .022, .04, 12), std(c, { metalness: .6, roughness: .3 })); t.position.set(x, .26, 0); bat.add(t); return t; });
  L.led = mesh(new THREE.SphereGeometry(.014, 12, 8), new THREE.MeshStandardMaterial({ color: 0x333333, emissive: C(0x30ff60), emissiveIntensity: 0 })); L.led.position.set(0, .2, .142); bat.add(L.led);
  const bl = label('BATERIA DEL ROVER', { scale: .06 }); bl.position.set(0, .36, 0); bat.add(bl);
  // cables (s'animen en connectar)
  const wire = (pts, c) => { const cv = new THREE.CatmullRomCurve3(pts); const w = mesh(new THREE.TubeGeometry(cv, 80, .007, 8), std(c, { roughness: .5 }), true); w.geometry.setDrawRange(0, 0); s.add(w); return w; };
  L.wires = [
    wire([V(-.97, Y + .27, .1), V(-.9, Y + .4, .2), V(-.5, Y + .1, .3), V(-.12, Y + .03, .2), V(-.1, Y + .02, 0)], 0x222222),
    wire([V(-.73, Y + .27, .1), V(-.6, Y + .45, .05), V(-.2, Y + .25, -.3), V(.15, Y + .04, -.2), V(.1, Y + .02, 0)], 0xe5483b)
  ];
  L.spark = new THREE.PointLight(C(0x9fd4ff), 0, 1.4); L.spark.position.set(0, Y + .2, .1); s.add(L.spark);
  // pot de bicarbonat
  L.jar = new THREE.Group(); L.jar.position.set(-.45, Y, .35); s.add(L.jar);
  const jg = mesh(new THREE.CylinderGeometry(.06, .06, .14, 24), glassM, false); jg.position.y = .07; L.jar.add(jg);
  const pw = mesh(new THREE.CylinderGeometry(.056, .056, .08, 24), std(0xfbfbf7, { roughness: .95 })); pw.position.y = .045; L.jar.add(pw);
  const lid = mesh(new THREE.CylinderGeometry(.064, .064, .02, 24), std(0x2f6fd6)); lid.position.y = .15; L.jar.add(lid); L.lid = lid;
  const jl = label('BICARBONAT', { scale: .04, bg: '#fff' }); jl.position.set(0, .22, 0); L.jar.add(jl);
  L.jar.userData.home = L.jar.position.clone();
  // bombolles
  const NB = 220; L.bub = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .1, transparent: true, opacity: .75, envMapIntensity: 1.5 }), NB);
  L.bub.frustumCulled = false; s.add(L.bub);
  { const z = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < NB; i++) L.bub.setMatrixAt(i, z); }
  L.bd = Array.from({ length: NB }, (_, i) => ({ side: i % 3 === 0 ? 1 : 0, t: Math.random(), dx: (Math.random() - .5) * .05, dz: (Math.random() - .5) * .05, sp: .6 + Math.random() * .8, r: .002 + Math.random() * .004 }));
  // pols de bicarbonat que cau
  const pg = new THREE.BufferGeometry(); const NP = 120;
  pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NP * 3), 3)); pg.setAttribute('aA', new THREE.BufferAttribute(new Float32Array(NP), 1)); pg.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(NP).fill(.012), 1));
  L.powder = new THREE.Points(pg, pointsMat(C(0xffffff), 1)); L.powder.frustumCulled = false; s.add(L.powder);
  // holograma molècules
  const hb = mesh(new THREE.CylinderGeometry(.2, .22, .05, 40), MAT.dark); hb.position.set(1.15, Y + .025, -.05); s.add(hb);
  const hr = new THREE.Mesh(new THREE.CylinderGeometry(.18, .18, .006, 40), new THREE.MeshBasicMaterial({ color: C(0x40d0ff), toneMapped: false })); hr.position.set(1.15, Y + .053, -.05); s.add(hr);
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(.34, .18, .5, 40, 1, true), new THREE.MeshBasicMaterial({ color: C(0x40c8ff), transparent: true, opacity: .07, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })); cone.position.set(1.15, Y + .3, -.05); s.add(cone);
  L.mol = new THREE.Group(); L.mol.position.set(1.15, Y + .36, -.05); s.add(L.mol);
  const oM = new THREE.MeshPhysicalMaterial({ color: C(0xe5483b), roughness: .25, clearcoat: .8 }), hM = new THREE.MeshPhysicalMaterial({ color: C(0xf4f4f4), roughness: .25, clearcoat: .8 });
  L.atoms = ['O', 'H', 'H', 'O', 'H', 'H'].map(e => { const a = mesh(new THREE.SphereGeometry(e === 'O' ? .045 : .03, 32, 16), e === 'O' ? oM : hM); L.mol.add(a); return a; });
  L.ml1 = label('2 H₂O', { scale: .06 }); L.ml1.position.y = .17; L.mol.add(L.ml1);
  L.ml2 = label('2 H₂ + O₂', { scale: .06, bg: '#cfe9d4' }); L.ml2.position.y = .17; L.mol.add(L.ml2);
  // bombones
  L.bottles = [];
  for (let i = 0; i < 3; i++) {
    const g = new THREE.Group(); g.position.set(.42 + i * .2, Y, -.4); s.add(g);
    const b = mesh(new THREE.CylinderGeometry(.065, .065, .42, 32), new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .08, clearcoat: 1, transparent: true, opacity: .3, depthWrite: false, envMapIntensity: 1.4 }), false); b.position.y = .21;
    const lev = mesh(new THREE.CylinderGeometry(.058, .058, 1, 28), new THREE.MeshStandardMaterial({ color: C(0xbfe8ff), emissive: C(0x3aa0e8), emissiveIntensity: .8, roughness: .3, transparent: true, opacity: .85 }), false);
    lev.position.y = .005; lev.scale.y = .001; g.add(lev);
    const sh = mesh(new THREE.SphereGeometry(.065, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), std(0xf1f1ee, { roughness: .25, metalness: .35 })); sh.position.y = .42;
    const v = mesh(new THREE.CylinderGeometry(.018, .018, .06, 12), std(0x2fa35b, { metalness: .4, roughness: .4 })); v.position.y = .5;
    const band = mesh(new THREE.CylinderGeometry(.066, .066, .03, 32), std(0x2fa35b)); band.position.y = .34;
    const lb = label('O₂', { scale: .045 }); lb.position.set(0, .6, 0); lb.visible = false;
    g.add(b, sh, v, band, lb); L.bottles.push({ g, lb, lev, top: V(g.position.x, Y + .53, g.position.z), f: 0 });
  }
  L.hose = null;
  L.flow = []; for (let i = 0; i < 14; i++) { const f = glow(C(0x9fe0ff), .03, 0); s.add(f); L.flow.push(f); }
  // entorn
  labScene.environment = pmrem.fromScene(labScene, 0.04, .1, 20).texture;
}
function setHose(k) {
  if (L.hose) { labScene.remove(L.hose); L.hose.geometry.dispose(); }
  const a = L.tubes[1].top.clone(), b = L.bottles[k].top.clone();
  const cv = new THREE.CatmullRomCurve3([a, a.clone().add(V(.05, .18, 0)), a.clone().lerp(b, .5).add(V(0, .25, 0)), b.clone().add(V(0, .12, 0)), b]);
  L.hose = mesh(new THREE.TubeGeometry(cv, 60, .01, 8), new THREE.MeshPhysicalMaterial({ color: C(0xd8f0e0), roughness: .15, transparent: true, opacity: .45, depthWrite: false, clearcoat: 1 }), false); labScene.add(L.hose); L.hoseCurve = cv;
}
const BEF = [[-.1, .03, 0], [-.155, -.015, 0], [-.045, -.015, 0], [.1, .03, 0], [.045, -.015, 0], [.155, -.015, 0]].map(a => V(...a));
const AFT = [[.06, .09, 0], [-.15, .06, 0], [-.09, .06, 0], [.14, .09, 0], [-.15, -.04, 0], [-.09, -.04, 0]].map(a => V(...a));
const LS = { on: 0, elec: 0, gas: 0, t: 0, powder: -1 };
const _M = new THREE.Matrix4(), _Q = new THREE.Quaternion(), _S = V(), _P = V();
function updLab(dt) {
  LS.t += dt;
  const Y = .93;
  L.led.material.emissiveIntensity = LS.on ? 2.5 : 0;
  L.spark.intensity = LS.elec ? .6 + Math.sin(LS.t * 40) * .2 : 0;
  // bombolles
  const rate = LS.on ? (LS.elec ? 1 : .05) : 0;
  L.bd.forEach((b, i) => {
    const active = rate > 0 && (rate === 1 || i % 20 === 0);
    if (active) { b.t += dt * .35 * b.sp; if (b.t > 1) b.t -= 1; }
    const x = L.tubes[b.side].x + b.dx * (1 - b.t) * .6, top = .62 - (b.side ? .5 : 1) * .22 * LS.gas, y = Y + .21 + b.t * (top - .21);
    _P.set(x, y, b.dz * .5); _S.setScalar(active ? b.r : 0); _M.compose(_P, _Q, _S); L.bub.setMatrixAt(i, _M);
  });
  L.bub.instanceMatrix.needsUpdate = true;
  if (LS.elec && LS.gas < 1) LS.gas = Math.min(1, LS.gas + dt / 16);
  const mlA = LS.gas * 20, mlB = LS.gas * 10;
  $('gA').style.height = (mlA / 22 * 100) + '%'; $('gB').style.height = (mlB / 22 * 100) + '%';
  $('gAv').textContent = mlA.toFixed(1).replace('.', ',') + ' mL'; $('gBv').textContent = mlB.toFixed(1).replace('.', ',') + ' mL';
  const gH = LS.gas * .22;
  L.gas[0].scale.y = .001 + gH; L.gas[0].position.y = Y + .64 - gH / 2;
  L.gas[1].scale.y = .001 + gH / 2; L.gas[1].position.y = Y + .64 - gH / 4;
  [gH, gH / 2].forEach((g, i) => { const top = Y + .64 - g, bot = Y + .31; L.tw[i].scale.y = Math.max(.001, top - bot); L.tw[i].position.y = (top + bot) / 2; });
  // pols
  const pp = L.powder.geometry.attributes.position, pa = L.powder.geometry.attributes.aA;
  if (LS.powder >= 0) {
    LS.powder += dt;
    for (let i = 0; i < pp.count; i++) {
      const t0 = (i / pp.count) * 1.6, tt = LS.powder - t0, a = tt > 0 && tt < .7;
      const x = -.08 + Math.sin(i * 7.1) * .03, z = .02 + Math.cos(i * 3.3) * .03;
      pp.setXYZ(i, x, Y + .55 - clamp(tt, 0, .7) * .55, z); pa.setX(i, a ? .9 : 0);
    }
    pp.needsUpdate = pa.needsUpdate = true;
  }
  // molècules (cicle de 6 s)
  const c = LS.t % 6, k = c < 1.5 ? 0 : c < 3 ? ease((c - 1.5) / 1.5) : c < 5.3 ? 1 : 1 - ease((c - 5.3) / .7);
  L.mol.visible = !!LS.elec;
  L.atoms.forEach((a, i) => { a.position.copy(BEF[i]).lerp(AFT[i], k); a.position.y += Math.sin(LS.t * 2 + i) * .004; });
  L.mol.rotation.y = Math.sin(LS.t * .5) * .5;
  L.ml1.visible = k < .5; L.ml2.visible = k >= .5;
  // pot de bicarbonat
  const jar = L.jar;
  if (LS.jarAnim !== undefined) {
    LS.jarAnim += dt; const t = LS.jarAnim;
    const up = ease(t / 1), back = ease((t - 2.6) / 1);
    const target = V(-.12, Y + .62, .05);
    jar.position.copy(jar.userData.home).lerp(target, up * (1 - back));
    jar.rotation.z = (ease((t - .9) / .5) * (1 - ease((t - 2.4) / .4))) * -1.9;
    L.lid.visible = t < .9 || t > 2.6;
  }
}

// =====================================================================  COVA
function buildCave() {
  caveScene = new THREE.Scene(); const s = caveScene;
  s.background = C(0x05090d); s.fog = new THREE.FogExp2(C(0x08131c), .028);
  const pts = [V(0, 0, 0), V(1.5, -.3, 14), V(-3, -1, 28), V(-1.5, -1.8, 42), V(3, -2.2, 56), V(2, -2.4, 66)];
  const curve = new THREE.CatmullRomCurve3(pts); CV.curve = curve; CV.len = curve.getLength();
  const SEG = 160, RS = 36, RAD = 6.2;
  const tg = new THREE.TubeGeometry(curve, SEG, RAD, RS, false);
  const p = tg.attributes.position, n = tg.attributes.normal, v = V(), nn = V();
  CV.floor = [];
  for (let i = 0; i <= SEG; i++) CV.floor.push(curve.getPointAt(i / SEG).y - 3);
  for (let i = 0; i <= SEG; i++) for (let j = 0; j <= RS; j++) {
    const k = i * (RS + 1) + j; v.fromBufferAttribute(p, k); nn.fromBufferAttribute(n, k);
    const d = fbm3(v.x * .18, v.y * .18, v.z * .18, 4) * 3.2 + fbm3(v.x * .9, v.y * .9, v.z * .9, 2) * .6 - 1.6;
    v.addScaledVector(nn, d);
    const fl = CV.floor[i]; if (v.y < fl) v.y = fl + fbm3(v.x * .5, 0, v.z * .5, 2) * .25;
    p.setXYZ(k, v.x, v.y, v.z);
  }
  tg.computeVertexNormals();
  const rockT = canvasTex(512, 512, (x, w, h) => {
    x.fillStyle = '#6b4636'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 4000; i++) { const g = 60 + Math.random() * 70; x.fillStyle = `rgba(${g + 30},${g},${g - 15},${Math.random() * .35})`; x.beginPath(); x.arc(Math.random() * w, Math.random() * h, 1 + Math.random() * 9, 0, 7); x.fill(); }
    for (let i = 0; i < 40; i++) { x.strokeStyle = 'rgba(30,18,12,.35)'; x.lineWidth = 1 + Math.random() * 2; x.beginPath(); let px = Math.random() * w, py = Math.random() * h; x.moveTo(px, py); for (let k = 0; k < 6; k++) { px += (Math.random() - .5) * 80; py += Math.random() * 40; x.lineTo(px, py); } x.stroke(); }
  });
  rockT.wrapS = rockT.wrapT = THREE.RepeatWrapping; rockT.repeat.set(14, 3);
  const wall = mesh(tg, new THREE.MeshStandardMaterial({ map: rockT, roughness: .9, side: THREE.BackSide, color: C(0xb5a49a) }), false, true); s.add(wall);
  // cambra final
  const end = curve.getPointAt(1);
  const ch = new THREE.SphereGeometry(11, 48, 32), cp = ch.attributes.position;
  for (let i = 0; i < cp.count; i++) { v.fromBufferAttribute(cp, i); const d = 1 + (fbm3(v.x * .2, v.y * .2, v.z * .2, 4) - .5) * .35; v.multiplyScalar(d); v.y = Math.max(v.y, -3 + (end.y - end.y)); cp.setXYZ(i, v.x, v.y, v.z); }
  ch.computeVertexNormals();
  const cham = mesh(ch, new THREE.MeshStandardMaterial({ map: rockT, roughness: .9, side: THREE.BackSide, color: C(0xb5a49a) }), false, true); cham.position.copy(end).add(V(0, 0, 8)); s.add(cham);
  CV.cham = cham.position.clone(); CV.chamFloor = end.y - 3;
  // llum d'entrada
  const ent = new THREE.Mesh(new THREE.CircleGeometry(7, 40), new THREE.MeshBasicMaterial({ color: C(0xffd8b0), toneMapped: false, side: THREE.DoubleSide })); ent.position.set(0, -.5, -1.5); s.add(ent);
  const entL = new THREE.SpotLight(C(0xffcfa0), 2.2, 40, .7, .8, 1.5); entL.position.set(0, 1, -2); entL.target.position.set(0, -2, 15); s.add(entL, entL.target);
  // gel
  const ice = new THREE.MeshPhysicalMaterial({ color: C(0xc8ecff), roughness: .06, metalness: 0, clearcoat: 1, transparent: true, opacity: .82, emissive: C(0x2a8fd0), emissiveIntensity: .55, envMapIntensity: 1.6 });
  const iceFloor = new THREE.MeshPhysicalMaterial({ color: C(0xa9d8f0), roughness: .03, metalness: .1, clearcoat: 1, envMapIntensity: 1.8 });
  const r = rng(12), up = V(0, 1, 0);
  CV.lights = [];
  for (let i = 0; i < 70; i++) {
    const t = .08 + .9 * r(), c = curve.getPointAt(t), tan = curve.getTangentAt(t), side = V().crossVectors(up, tan).normalize();
    const a = (r() - .5) * 2.4, rad = 4.2 + r() * .8, h = .8 + r() * 2.6;
    const cone = mesh(new THREE.ConeGeometry(.12 + r() * .35, h, 6), ice, true, false);
    if (i % 2) { cone.position.copy(c).addScaledVector(side, Math.sin(a) * rad).add(V(0, Math.cos(a) * rad * .8 - h / 2 + .2, 0)); cone.rotation.x = Math.PI; }
    else { const sd = r() < .5 ? -1 : 1; cone.position.copy(c).addScaledVector(side, sd * (3.4 + r() * 1.2)).add(V(0, CV.floor[Math.round(t * SEG)] - c.y + h / 2 - .1, 0)); cone.rotation.z = sd * (.2 + r() * .4); }
    s.add(cone);
  }
  for (let i = 0; i < 22; i++) {
    const t = .1 + .88 * r(), c = curve.getPointAt(t), tan = curve.getTangentAt(t), side = V().crossVectors(up, tan).normalize(), sd = r() < .5 ? -1 : 1;
    const cl = new THREE.Group(); cl.position.copy(c).addScaledVector(side, sd * (4 + r())).add(V(0, CV.floor[Math.round(t * SEG)] - c.y + .4 + r() * 2, 0));
    for (let k = 0; k < 6; k++) { const hgt = .5 + r() * 1.5, cr = mesh(new THREE.CylinderGeometry(0, .14 + r() * .14, hgt, 6), ice, true, false); cr.position.y = hgt / 2; cr.rotation.set((r() - .5) * 1.3, r() * 3, (r() - .5) * 1.3); cl.add(cr); }
    s.add(cl);
    if (i % 4 === 0) { const pl = new THREE.PointLight(C(0x6cc8ff), 1.3, 16, 2); pl.position.copy(cl.position).add(V(0, 1, 0)); s.add(pl); CV.lights.push(pl); const gw = glow(C(0x58b8ff), 3.5, .35); gw.position.copy(pl.position); s.add(gw); }
  }
  for (let i = 0; i < 9; i++) {
    const t = .15 + .8 * (i / 9) + r() * .05, c = curve.getPointAt(t), f = mesh(new THREE.CircleGeometry(1.4 + r() * 1.6, 24), iceFloor, false, true);
    f.rotation.x = -Math.PI / 2; f.position.set(c.x + (r() - .5) * 4, CV.floor[Math.round(t * SEG)] + .03, c.z); f.scale.set(1, .6 + r() * .6, 1); s.add(f);
  }
  s.add(new THREE.HemisphereLight(C(0x3a6a90), C(0x1a1010), .25));
  // grans cristalls de gel (es il·luminen quan t'hi acostes)
  CV.crys = [];
  const cg = A.crystal.scene.getObjectByName('crystal') || A.crystal.scene.children[0];
  const cPlace = [[.22, 1, 2.3, .3], [.4, -1, 2.7, 1.7], [.62, 1, 2.4, 2.6], [.8, -1, 2.8, .9]];
  cPlace.forEach(([t, sd, sc, ry]) => { const c = curve.getPointAt(t), tan = curve.getTangentAt(t), side = V().crossVectors(up, tan).normalize(); CV.crys.push({ p: c.clone().addScaledVector(side, sd * 4.4).setY(CV.floor[Math.round(t * SEG)] - .1), sc, ry }); });
  CV.crys.forEach(o => o.p.y = o.p.y);
  CV.crysChamber = [[-7.5, 0, 7, 5.5, .4], [7.5, 0, 8.5, 4.8, 2.2], [-6, 0, 15, 4.2, 1.1], [5.5, 0, 16, 5, 3.1]];
  CV.crys.forEach((o, i) => {
    const m = cg.clone(); m.material = new THREE.MeshPhysicalMaterial({ color: C(0xc6ecff), roughness: .05, metalness: 0, clearcoat: 1, transparent: true, opacity: .82, emissive: C(0x2a9be0), emissiveIntensity: .35, flatShading: true, side: THREE.DoubleSide, envMapIntensity: 2 });
    m.position.copy(o.p); m.scale.setScalar(o.sc); m.rotation.y = o.ry; s.add(m); o.m = m;
    o.g = glow(C(0x58c8ff), o.sc * 1.6, .2); o.g.position.copy(o.p).add(V(0, o.sc * .35, 0)); s.add(o.g);
  });
  CV.chamberCrys = [];

  const camp = CV.cham.clone(); camp.y = CV.chamFloor;
  const lamp = new THREE.PointLight(C(0xffc890), 2.2, 22, 2); lamp.position.copy(camp).add(V(1.5, 1, 2)); s.add(lamp);
  const lampM = mesh(new THREE.CylinderGeometry(.12, .15, .4, 16), new THREE.MeshStandardMaterial({ color: 0x222222, emissive: C(0xffc890), emissiveIntensity: 2 })); lampM.position.copy(camp).add(V(1.5, .2, 2)); s.add(lampM);
  const lg = glow(C(0xffc890), 2.5, .6); lg.position.copy(lampM.position).add(V(0, .3, 0)); s.add(lg);
  const old = A.rover.scene.clone(true);
  old.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.color.lerp(C(0xa86a44), .5); o.castShadow = o.receiveShadow = true; } });
  old.position.copy(camp).add(V(-4.5, 0, 3)); old.rotation.y = 2.4; s.add(old);
  const pos = [[0, 3.5], [2.6, 4.6], [-1.2, 5.6]];
  for (let i = 0; i < 3; i++) {
    const a = A.astro.scene.clone(true); a.scale.setScalar(.56); shadowAll(a);
    const g = new THREE.Group(); g.add(a); g.position.copy(camp).add(V(pos[i][0], 0, pos[i][1])); g.userData.home = g.position.clone(); g.rotation.y = Math.PI + (i - 1) * .4;
    s.add(g); crew.push(g);
  }
  CV.camp = camp;
  CV.crysChamber.forEach(([dx, dy, dz, sc, ry]) => {
    const m = cg.clone(); m.material = new THREE.MeshPhysicalMaterial({ color: C(0xc6ecff), roughness: .05, metalness: 0, clearcoat: 1, transparent: true, opacity: .82, emissive: C(0x2a9be0), emissiveIntensity: .35, flatShading: true, side: THREE.DoubleSide, envMapIntensity: 2 });
    const p = CV.cham.clone().add(V(dx, 0, dz - 8)); p.y = CV.chamFloor - .1;
    m.position.copy(p); m.scale.setScalar(sc); m.rotation.y = ry; s.add(m);
    const g = glow(C(0x58c8ff), sc * 1.6, .2); g.position.copy(p).add(V(0, sc * .35, 0)); s.add(g);
    CV.crys.push({ p, sc, m, g });
  });
  // entorn per als reflexos del gel
  const env = new THREE.Scene(); env.background = C(0x10202c);
  const eg = new THREE.Mesh(new THREE.SphereGeometry(10, 16, 8), new THREE.MeshBasicMaterial({ color: C(0x3b78a0), side: THREE.BackSide })); env.add(eg);
  const ew = new THREE.Mesh(new THREE.SphereGeometry(2, 8, 6), new THREE.MeshBasicMaterial({ color: C(0xffffff) })); ew.position.set(0, 6, 4); env.add(ew);
  s.environment = pmrem.fromScene(env, .05, .1, 50).texture;
}
function caveNearest(p) {
  if (!CV.samp) CV.samp = Array.from({ length: 201 }, (_, i) => CV.curve.getPointAt(i / 200));
  let best = 0, bd = 1e9;
  for (let i = 0; i <= 200; i++) { const q = CV.samp[i], d = (q.x - p.x) ** 2 + (q.z - p.z) ** 2; if (d < bd) { bd = d; best = i; } }
  return best / 200;
}
function caveFloorAt(p) {
  const t = caveNearest(p), i = Math.round(t * 160), c = CV.samp[Math.round(t * 200)];
  if (t > .9) { const d = Math.hypot(p.x - CV.cham.x, p.z - CV.cham.z); if (d < 10.5) return { y: CV.chamFloor, cham: true, d, t, c }; }
  return { y: CV.floor[i], t, c };
}

// =====================================================================  ESPAI
function buildSpace() {
  spaceScene = new THREE.Scene(); spaceScene.background = C(0x000000);
  const N = 4000, sp = new Float32Array(N * 3), r = rng(3);
  for (let i = 0; i < N; i++) { const u = r() * 2 - 1, a = r() * 6.283, s = Math.sqrt(1 - u * u); sp.set([s * Math.cos(a) * 3000, u * 3000, s * Math.sin(a) * 3000], i * 3); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  spaceScene.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false })));
  A.globe.encoding = THREE.sRGBEncoding; A.globe.anisotropy = ANISO;
  SP.mars = new THREE.Mesh(new THREE.SphereGeometry(100, 96, 64), new THREE.MeshStandardMaterial({ map: A.globe, roughness: 1, metalness: 0 }));
  spaceScene.add(SP.mars);
  const atm = new THREE.Mesh(new THREE.SphereGeometry(104, 64, 32), new THREE.ShaderMaterial({
    transparent: true, side: THREE.BackSide, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec3 vN;varying vec3 vV;void main(){vN=normalize(normalMatrix*normal);vec4 mv=modelViewMatrix*vec4(position,1.);vV=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;}',
    fragmentShader: 'varying vec3 vN;varying vec3 vV;void main(){float f=pow(1.-abs(dot(vN,vV)),3.);gl_FragColor=vec4(vec3(1.,.55,.35)*f*1.4,f);}'
  }));
  spaceScene.add(atm);
  const sl = new THREE.DirectionalLight(0xffffff, 2.6); sl.position.set(-300, 120, 200); spaceScene.add(sl);
  spaceScene.add(new THREE.AmbientLight(0x221a18, .6));
  const s = glow(C(0xfff4e0), 140, 1); s.position.set(-2400, 900, 1600); spaceScene.add(s);
}

// =====================================================================  HUD
const PH = ['Inici', 'Electròlisi', 'Bombones', 'Viatge', 'Cova del Gel', 'Enlairament', 'Missatge a la Terra'];
$('steps').innerHTML = '<i></i><i></i><i></i><i></i>';
$('menu').onclick = () => goPhase(0);
// ---- parts de la missió i progrés
const PARTS = [
  { t: "Fàbrica d'oxigen", d: "Fes l'electròlisi de l'aigua i omple 3 bombones.", ph: 1 },
  { t: 'Viatge', d: 'Condueix el rover fins a la Cova del Gel.', ph: 3 },
  { t: 'Rescat', d: "Troba l'equip Ares-7 dins la cova.", ph: 4 },
  { t: 'Tornada', d: 'Engega la nau i envia un missatge a la Terra.', ph: 5 }
];
const DONE = [false, false, false, false];
try { const v = JSON.parse(localStorage.getItem('missioMart.done') || '[]'); v.forEach((x, i) => { if (i < 4) DONE[i] = !!x; }); } catch (e) { }
function markDone(i) { DONE[i] = true; try { localStorage.setItem('missioMart.done', JSON.stringify(DONE)); } catch (e) { } }
let introSeen = false;
const LOCK = '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="7" width="10" height="8" rx="1.5" fill="currentColor"/><path d="M5 7V5a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
function drawParts() {
  $('parts').innerHTML = PARTS.map((p, i) => {
    const open = i === 0 || DONE[i - 1], cls = DONE[i] ? 'done' : open ? '' : 'lock';
    const st = DONE[i] ? 'Completada ✓' : open ? p.d : LOCK + ' Completa abans la part ' + i;
    return `<button class="pt ${cls}" type="button" data-i="${i}" ${open ? '' : 'aria-disabled="true"'}><span class="n">${i + 1}</span><span><b>${p.t}</b><span>${st}</span></span></button>`;
  }).join('');
  $('parts').querySelectorAll('.pt').forEach(b => b.onclick = () => { const i = +b.dataset.i; if (i === 0 || DONE[i - 1]) goPhase(PARTS[i].ph); });
}
addEventListener('keydown', e => { if (e.ctrlKey && e.shiftKey && e.code === 'KeyU') { [0, 1, 2, 3].forEach(markDone); if (phase === 0) drawParts(); } });
function show(id, on) { $(id).classList.toggle('hide', !on); }
function setObj(title, text) { $('objt').textContent = title; $('objp').innerHTML = text; }
function msg(title, html, btns = [], extra = '') {
  $('mh').textContent = title; $('mt').innerHTML = html + extra; show('fb', false);
  const mb = $('mb'); mb.innerHTML = '';
  btns.forEach(b => { const e = document.createElement('button'); e.type = 'button'; e.className = 'bt ' + (b.cls || ''); e.innerHTML = b.t; e.onclick = () => b.fn(e); mb.appendChild(e); });
  show('msg', true); const f = mb.querySelector('button'); if (f && !('ontouchstart' in window)) f.focus({ preventScroll: true });
}
function hideMsg() { show('msg', false); }
function fb(ok, html) { const f = $('fb'); f.className = ok ? 'ok' : 'no'; f.innerHTML = html; }
let toastT = 0;
function toast(k, html, sec = 7) { $('toast').innerHTML = `<b class="k">${k}</b>${html}`; show('toast', true); $('toast').style.opacity = 1; toastT = sec; }
function quiz(title, q, opts, okI, okTxt, noTxt, next, onOk) {
  msg(title, q, opts.map((t, i) => ({ t, cls: 'alt', fn: btn => {
    if (i === okI) { btn.classList.add('ok'); if (onOk) onOk(); fb(true, okTxt); $('mb').querySelectorAll('button').forEach(b => { if (b !== btn) b.disabled = true; }); setTimeout(() => { const nb = document.createElement('button'); nb.className = 'bt'; nb.type = 'button'; nb.textContent = 'Continua ▶'; nb.onclick = next; $('mb').appendChild(nb); nb.focus({ preventScroll: true }); }, 200); }
    else { btn.classList.add('no'); fb(false, noTxt); }
  } })));
}
function showInfo(done) {
  const sl = [...document.querySelectorAll('#info .sl')], dots = [...$('idots').children]; let k = 0;
  const draw = () => { sl.forEach((e, i) => e.classList.toggle('hide', i !== k)); dots.forEach((d, i) => d.classList.toggle('on', i === k)); $('ip').disabled = k === 0; $('inx').textContent = k === sl.length - 1 ? 'Anem al laboratori ▶' : 'Següent ▶'; };
  $('ip').onclick = () => { if (k > 0) { k--; draw(); } };
  $('inx').onclick = () => { if (k < sl.length - 1) { k++; draw(); } else { show('info', false); done(); } };
  draw(); show('info', true); $('inx').focus({ preventScroll: true });
}
// ---------------- preguntes dels punts de control
const QZ = [
  { t: "l'àtom i la taula periòdica", q: [
    { q: "Un àtom té <b>20 protons, 20 neutrons i 18 electrons</b>. Què en podem dir?", o: ['No és neutre: té 2 protons més que electrons', 'És un àtom neutre', 'El seu nombre atòmic és 18', 'El seu nombre màssic és 58'], e: "En un àtom neutre hi ha tants electrons com protons. Aquí falten 2 electrons, i Z = 20 (els protons), A = 40." },
    { q: "Dos àtoms tenen <b>6 protons</b> cadascun, però un té 6 neutrons i l'altre en té 8. Són del mateix element?", o: ['Sí, perquè tenen el mateix nombre de protons', 'No, perquè tenen diferent nombre de neutrons', 'No, perquè tenen diferent massa', 'Només si tenen el mateix nombre de neutrons'], e: "L'element el decideix el nombre de protons (Z). Tots dos són carboni, encara que tinguin masses diferents." },
    { q: "Un àtom té <b>Z = 30</b> i <b>A = 65</b>. Quantes partícules hi ha al seu nucli?", o: ['65', '30', '35', '95'], e: "El nombre màssic (A) és la suma de protons i neutrons, que són al nucli: 65." },
    { q: "On hi ha gairebé tota la <b>massa</b> d'un àtom?", o: ['Al nucli, on hi ha els protons i els neutrons', "A l'escorça, on hi ha els electrons", 'Repartida igual per tot l\'àtom', 'Als electrons, que són les partícules més grans'], e: "Protons i neutrons pesen gairebé 2.000 vegades més que un electró." },
    { q: "Quants neutrons té l'àtom d'urani <b>²³⁸₉₂U</b>?", o: ['146', '92', '238', '330'], e: "Neutrons = A − Z = 238 − 92 = 146." },
    { q: "En quin ordre estan col·locats els elements a la taula periòdica?", o: ['Per nombre atòmic (de protons)', 'Per nombre de neutrons', 'Per ordre alfabètic', 'Per data de descobriment'], e: "Cada casella té un protó més que l'anterior." },
    { q: "Un element és gas a temperatura ambient, no condueix el corrent i és a la dreta de la taula. Probablement és…", o: ['Un no metall', 'Un metall', 'Un metal·loide', 'Un compost'], e: "Els no metalls són a la dreta de la taula i no condueixen bé el corrent ni la calor." },
    { q: "El <b>silici</b> condueix el corrent, però menys que els metalls. Per això es fa servir als xips. Què és?", o: ['Un metal·loide', 'Un metall', 'Un no metall', 'Un gas noble'], e: "Els metal·loides tenen propietats entre les dels metalls i les dels no metalls." },
    { q: "Quina partícula de l'àtom té càrrega <b>negativa</b> i és molt més lleugera que les altres?", o: ["L'electró", 'El protó', 'El neutró', 'El nucli'], e: "Els electrons (−) es mouen per l'escorça i gairebé no tenen massa." }
  ] },
  { t: 'les molècules i les fórmules', q: [
    { q: "Quants àtoms hi ha en total a <b>2 CO₂</b>?", o: ['6', '3', '4', '5'], e: "Cada CO₂ té 3 àtoms (1 C + 2 O). Dues molècules: 6 àtoms." },
    { q: "Quants àtoms d'<b>oxigen</b> hi ha a <b>2 HNO₃</b>?", o: ['6', '3', '5', '2'], e: "Cada molècula té 3 oxígens; n'hi ha 2: 2 × 3 = 6." },
    { q: "Una molècula té <b>2 àtoms de nitrogen i 4 d'hidrogen</b>. Quina és la fórmula?", o: ['N₂H₄', '2 N 4 H', 'NH₂', 'N₄H₂'], e: "Cada subíndex va just darrere de l'element que compta." },
    { q: "Quina diferència hi ha entre <b>O₂</b> i <b>2 O</b>?", o: ['O₂ són 2 àtoms units en una molècula; 2 O són 2 àtoms separats', 'Cap: és el mateix', 'O₂ té més àtoms que 2 O', '2 O és una molècula i O₂ no'], e: "El subíndex indica àtoms units; el coeficient, partícules separades." },
    { q: "En un model de boles hi ha <b>1 bola negra (C) unida a 2 boles grises (O)</b>. Quina substància és?", o: ['CO₂', 'CO', 'C₂O', 'C₂O₂'], e: "1 àtom de carboni i 2 d'oxigen: CO₂, el diòxid de carboni." },
    { q: "La fórmula de l'heli és <b>He</b>. Què ens diu?", o: ["Que està format per àtoms d'heli solts", "Que forma molècules He₂", 'Que és un compost', 'Que té dos elements: H i e'], e: "Una sola majúscula sense subíndex: àtoms solts d'un element." },
    { q: "Quants <b>elements diferents</b> hi ha a la fórmula C₆H₁₂O₆?", o: ['3', '24', '6', '12'], e: "Hi ha carboni, hidrogen i oxigen: 3 elements (i 24 àtoms en total)." },
    { q: "Per què l'aigua s'escriu <b>H₂O</b> i no H₂O₂?", o: ['Perquè H₂O₂ és una altra substància (aigua oxigenada)', 'Perquè és el mateix', "Perquè l'oxigen no porta mai subíndex", 'Perquè H₂O₂ no existeix'], e: "Si canvies un subíndex, canvies la substància. H₂O₂ és l'aigua oxigenada." },
    { q: "El metà és <b>CH₄</b>. Quina frase és correcta?", o: ["Cada molècula té 1 àtom de carboni i 4 d'hidrogen", "Té 4 àtoms de carboni", 'És un element', "Té 4 molècules d'hidrogen a dins"], e: "Els subíndexs compten els àtoms de cada element dins d'una molècula." }
  ] },
  { t: 'els elements, els compostos i les mescles', q: [
    { q: "Una caixa té molècules de <b>2 àtoms iguals (●●)</b> i molècules de <b>2 àtoms diferents (●○)</b>. Què hi ha?", o: ["Una mescla d'un element i un compost", 'Un compost', 'Un element', 'Una substància pura'], e: "Hi ha dos tipus de partícules: és una mescla. ●● és un element i ●○, un compost." },
    { q: "Escalfem una substància i es descompon en <b>dues substàncies diferents</b>. Què era la substància inicial?", o: ['Un compost', 'Un element', 'Una mescla homogènia', 'Un gas noble'], e: "Només els compostos es poden descompondre en substàncies més simples." },
    { q: "El <b>llautó</b> és un aliatge de coure i zinc: no es distingeixen els dos metalls. Què és?", o: ['Una mescla homogènia', 'Un compost', 'Un element', 'Una mescla heterogènia'], e: "Els aliatges són mescles homogènies de metalls." },
    { q: "Quina d'aquestes llistes només té <b>compostos</b>?", o: ['H₂O, CO₂, NaCl', 'O₂, H₂O, Fe', 'N₂, He, CO₂', 'Cu, Au, Ag'], e: "Totes tres fórmules tenen més d'un element diferent." },
    { q: "El <b>diamant</b> i el <b>grafit</b> de les mines dels llapis només tenen àtoms de carboni. Què són?", o: ['El mateix element, amb els àtoms ordenats diferent', 'Dos compostos diferents', 'Dues mescles', 'Un element i un compost'], e: "Si només hi ha un tipus d'àtom, és un element, encara que tingui formes diferents." },
    { q: "Aigua amb sorra que es diposita al fons del got. Què és?", o: ['Una mescla heterogènia', 'Una mescla homogènia', 'Un compost', 'Una substància pura'], e: "Es veuen les dues parts: és una mescla heterogènia." },
    { q: "Quina característica té una <b>substància pura</b>?", o: ['Té una composició fixa, sempre igual', 'Es pot separar per filtració', 'Sempre és un element', 'Sempre és líquida'], e: "Una substància pura (element o compost) sempre té la mateixa composició." },
    { q: "Una beguda amb aigua, sucre i CO₂ dissolts, <b>sense bombolles visibles</b>, és…", o: ['Una mescla homogènia', 'Un compost', 'Un element', 'Una mescla heterogènia'], e: "Té diverses substàncies, però no les podem distingir." },
    { q: "Quina diferència hi ha entre una mescla d'<b>H₂ i O₂</b> i el compost <b>H₂O</b>?", o: ["A la mescla les molècules estan barrejades; a l'aigua els àtoms estan units", 'Cap', 'La mescla té més àtoms', "L'aigua és una mescla d'hidrogen i oxigen"], e: "En un compost els àtoms d'elements diferents estan units formant una substància nova." }
  ] },
  { t: 'la separació de mescles', q: [
    { q: "Fonem gel brut amb sorra i volem <b>aprofitar l'aigua</b>. Com traiem la sorra?", o: ['Filtració', 'Separació magnètica', 'Evaporació', 'Tamisatge'], e: "El filtre reté la sorra (sòlid no dissolt) i deixa passar l'aigua." },
    { q: "Tenim <b>sorra, sal i llimadures de ferro</b>. Quin ordre permet separar-ho tot?", o: ['Imant → afegir aigua i filtrar → evaporar', 'Evaporar → imant → filtrar', 'Filtrar sense aigua → imant → evaporar', 'Només filtrar'], e: "L'imant treu el ferro; l'aigua dissol la sal i el filtre reté la sorra; evaporant recuperem la sal." },
    { q: "Per què la filtració <b>no</b> serveix per separar la sal de l'aigua?", o: ['Perquè la sal està dissolta i passa pel filtre', 'Perquè la sal pesa més que l\'aigua', "Perquè l'aigua no passa pel filtre", 'Sí que serveix'], e: "Les partícules dissoltes són tan petites que travessen el paper de filtre." },
    { q: "En una destil·lació, què passa al <b>refrigerant</b>?", o: ['El vapor es refreda i es torna líquid', 'El líquid bull', "La sal s'evapora", 'Es forma gel'], e: "El refrigerant condensa el vapor i el recollim com a líquid pur." },
    { q: "Separem <b>aigua i oli</b> amb un embut de decantació. Quin líquid queda a sota?", o: ["L'aigua, perquè és més densa", "L'oli, perquè és més dens", 'Es barregen', "El que s'hagi posat primer"], e: "L'oli és menys dens que l'aigua i sura." },
    { q: "Per separar dos líquids que <b>sí que es barregen</b>, com l'aigua i l'alcohol, fem servir…", o: ['La destil·lació', 'La decantació', 'La filtració', 'El tamisatge'], e: "Tenen temperatures d'ebullició diferents: un s'evapora abans que l'altre." },
    { q: "Quin mètode separa els components per la <b>mida dels grans</b>?", o: ['El tamisatge', 'La destil·lació', 'La separació magnètica', 'La cristal·lització'], e: "El tamís deixa passar els grans petits i reté els grossos." },
    { q: "Per obtenir <b>cristalls de sal grans</b> i ben formats, com hem d'evaporar l'aigua?", o: ['A poc a poc, deixant-la reposar', 'Bullint-la molt de pressa', 'Congelant-la', 'Filtrant-la'], e: "Si l'evaporació és lenta, els cristalls tenen temps de créixer." },
    { q: "A l'Estació Espacial reciclen l'<b>orina</b> per obtenir aigua per beure. Quin mètode és el principal?", o: ['La destil·lació', 'Només la filtració', 'La decantació', 'La separació magnètica'], e: "Evaporen l'aigua i la condensen: les sals i les altres substàncies es queden enrere." }
  ] }
];
const SCORE = { ok: 0, tot: 0 };
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function runQuiz(head, list, done) {
  let i = 0;
  const ask = () => {
    const it = list[i]; let first = true; const order = shuffle(it.o.map((_, k) => k));
    msg(`${head} · Pregunta ${i + 1} de ${list.length}`, it.q, order.map(k => ({ t: it.o[k], cls: 'alt', fn: btn => {
      if (btn.disabled) return;
      const all = [...$('mb').querySelectorAll('button')];
      if (k === 0) {
        btn.classList.add('ok'); SCORE.tot++; if (first) SCORE.ok++;
        fb(true, '<b>Correcte!</b> ' + it.e); all.forEach(b => b.disabled = true);
        const nb = document.createElement('button'); nb.className = 'bt'; nb.type = 'button'; nb.textContent = i < list.length - 1 ? 'Següent pregunta ▶' : 'Continua ▶';
        nb.onclick = () => { i++; if (i < list.length) ask(); else done(); }; $('mb').appendChild(nb); nb.focus({ preventScroll: true });
      } else { first = false; btn.classList.add('no'); btn.disabled = true; fb(false, 'No és aquesta. Torna-ho a provar!'); }
    } })));
  };
  ask();
}
let O2 = 46, o2Target = null;
function updO2(dt) {
  if (o2Target !== null) O2 = Math.min(100, lerp(O2, o2Target, damp(1.2, dt)) + dt * 6);
  else O2 = Math.max(9, O2 - dt * .045);
  $('o2v').textContent = Math.round(O2) + '%'; const b = $('o2b'); b.style.width = O2 + '%'; b.style.background = O2 > 60 ? '#2fa35b' : O2 > 25 ? '#f0a020' : '#e5483b';
}

// =====================================================================  FASES
let phase = -1, upd = () => {}, busy = false;
function fade(fn) {
  if (busy) return; busy = true; $('fade').style.opacity = 1;
  setTimeout(() => { fn(); busy = false; setTimeout(() => { $('fade').style.opacity = 0; }, 60); }, 650);
}
function goPhase(i) {
  if (i >= 5 && !SH.ready) {
    if (busy) return; busy = true; $('fade').style.opacity = 1; $('fadet').textContent = 'Carregant la nau…';
    loadShip().then(() => { busy = false; $('fadet').textContent = ''; startPhase(i); setTimeout(() => { $('fade').style.opacity = 0; }, 60); },
      e => { busy = false; $('fadet').textContent = "No s'ha pogut carregar la nau: " + (e && e.message || e); setTimeout(() => { $('fade').style.opacity = 0; $('fadet').textContent = ''; }, 6000); });
    return;
  }
  fade(() => startPhase(i));
}
function startPhase(i) {
  phase = i; hideMsg(); show('toast', false); camInit = true; orbit.yaw = orbit.pitch = 0;
  ['drive', 'keys', 'auto', 'hold', 'fill', 'nav', 'mm', 'gasp', 'info', 'act', 'ign', 'term', 'start', 'visor', 'skip'].forEach(id => show(id, false)); show('obj', true); show('side', true);
  if (cam.parent) cam.parent.remove(cam); if (FP.body && FP.body.parent) FP.body.parent.remove(FP.body); cam.fov = 55; cam.updateProjectionMatrix(); TERM.on = false; $('keys').textContent = 'Fletxes o WASD per conduir · arrossega per mirar';
  const part = [0, 0, 0, 1, 2, 3, 3][i];
  [...$('steps').children].forEach((e, k) => e.className = k === part ? 'on' : k < part ? 'done' : '');
  $('objk').textContent = i ? `PART ${part + 1} DE 4 · ${PARTS[part].t.toUpperCase()}` : 'MISSIÓ MART';
  keys.up = keys.down = keys.left = keys.right = false; auto = false; $('auto').textContent = 'Pilot automàtic: NO';
  lights(false); roverBottles.visible = i >= 3;
  if (i < 4) { o2Target = null; if (O2 > 60) O2 = 46; } else if (i >= 5) { O2 = 100; o2Target = 100; }
  SH.seated = false; [phIntro, phLab, phBottle, phDrive, phCave, phBoard, phOrbit][i]();
  snap();
}

// ---------------- 0 · inici
function phIntro() {
  scene = marsScene; marsScene.add(rover); placeRoverAtBase(); setNight(0); resetShip();
  show('obj', false); show('side', false); show('start', true);
  const B = P.base.clone(); B.y = heightAt(B.x, B.z) + 5;
  let t = 0;
  const orbitBase = dt => { t += dt; const a = 2.2 + t * .05; camSet(V(B.x + Math.sin(a) * 62, B.y + 22, B.z + Math.cos(a) * 62), B, dt, 2); sunFollow(B); };
  const menu = () => { show('skip', false); show('start', true); $('s1').classList.add('hide'); $('s2').classList.remove('hide'); drawParts(); upd = orbitBase; const f = $('parts').querySelector('.pt:not(.lock)'); if (f) f.focus({ preventScroll: true }); };
  if (introSeen) { menu(); return; }
  $('s1').classList.remove('hide'); $('s2').classList.add('hide');
  const pad = ship.userData.pad;
  ship.position.set(pad.x, pad.y + 400, pad.z);
  upd = orbitBase;
  const PW = 'MARINER4', okKey = () => { try { return localStorage.getItem('missioMart.key') === PW; } catch (e) { return false; } };
  if (okKey()) { $('pwbox').classList.add('hide'); $('go1').focus({ preventScroll: true }); } else $('pw').focus({ preventScroll: true });
  $('pw').onkeydown = ev => { if (ev.key === 'Enter') $('go1').click(); };
  $('go1').onclick = () => {
    if (!okKey()) {
      const v = String($('pw').value || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (v !== PW) { $('pwerr').textContent = v ? 'Contrasenya incorrecta. Torna-ho a provar.' : 'Primer escriu la contrasenya.'; $('pw').focus(); return; }
      try { localStorage.setItem('missioMart.key', PW); } catch (e) {}
      $('pwbox').classList.add('hide');
    }
    show('start', false); show('skip', true); introSeen = true;
    let lt = 0, done = false;
    const end = () => { if (done) return; done = true; fade(() => { resetShip(); camInit = true; t = 0; menu(); }); };
    $('skip').onclick = end;
    upd = dt => {
      lt += dt; const u = clamp(lt / 11, 0, 1), e = 1 - (1 - u) ** 3;
      const h = 260 * (1 - e), off = 140 * (1 - e) ** 2;
      ship.position.set(pad.x - off * .7, pad.y + .3 + h, pad.z + off * .7);
      ship.rotation.set(.45 * (1 - e) ** 2, .6, 0);
      const fl = lt < 11.3 ? 1 : clamp(1 - (lt - 11.3) * 1.5, 0, 1);
      shipFlame.material.opacity = fl * (.75 + Math.random() * .25); shipFlame.scale.setScalar(22 + Math.random() * 6); shipLight.intensity = fl * 5;
      if (h < 30 && lt < 12) emitDust(V(pad.x + (Math.random() - .5) * 36, pad.y, pad.z + (Math.random() - .5) * 36), 3, 6, 1.4, 4);
      updDust(dt);
      const look = ship.position.clone().add(V(0, 10, 0));
      camSet(V(pad.x + 75 - lt * 1.5, pad.y + 10 + h * .25, pad.z + 55), look, dt, 2.5);
      sunFollow(pad);
      if (lt > 14) end();
    };
  };
}
// ---------------- 1 · electròlisi
function phLab() {
  scene = labScene; Object.assign(LS, { on: 0, elec: 0, gas: 0, powder: -1, jarAnim: undefined });
  L.wires.forEach(w => w.geometry.setDrawRange(0, 0)); L.tubes.forEach(t => t.nm.visible = false);
  L.jar.position.copy(L.jar.userData.home); L.jar.rotation.set(0, 0, 0); L.lid.visible = true;
  L.bottles.forEach(b => { b.f = 0; b.lb.visible = false; }); if (L.hose) { labScene.remove(L.hose); L.hose = null; }
  let view = 0, wireT = -1;
  const VIEWS = [[V(.15, 1.75, 2.1), V(.1, 1.15, 0)], [V(.05, 1.32, .95), V(0, 1.2, 0)], [V(.75, 1.55, 1.25), V(.6, 1.1, -.3)], [V(.6, 1.48, 1.45), V(.52, 1.18, 0)]];
  upd = dt => {
    updLab(dt);
    if (wireT >= 0) { wireT += dt; L.wires.forEach(w => w.geometry.setDrawRange(0, Math.floor(w.geometry.index.count * clamp(wireT / 1.2, 0, 1) / 6) * 6)); }
    const [p, l] = VIEWS[view], sw = reduce ? 0 : Math.sin(LS.t * .3) * .05;
    camSet(p.clone().add(V(sw + orbit.yaw * .8, orbit.pitch * .5, 0)), l, dt, 2.2);
  };
  setObj("Electròlisi de l'aigua", "Llegeix com s'obté oxigen de l'aigua.");
  $('gAn').textContent = 'Tub A'; $('gBn').textContent = 'Tub B';
  showInfo(() => { setObj("Electròlisi de l'aigua", "Descompon l'aigua per obtenir oxigen."); q0(); });
  function q0() { quiz('Abans de començar', "L'aigua (<b>H₂O</b>) és un <b>element</b> o un <b>compost</b>?", ['Element', 'Compost'], 1,
    "<b>Correcte!</b> L'aigua és un compost: està formada per dos elements diferents, l'hidrogen (H) i l'oxigen (O). Per això la podem descompondre.",
    "No ben bé. Mira la fórmula: H₂O té <b>dos tipus d'àtoms</b> diferents.", step1); }
  function step1() {
    setObj("Electròlisi de l'aigua", 'Connecta la bateria del rover a l\'aigua.');
    msg('Necessitem electricitat', "La tempesta de pols ha cobert els panells solars. Farem servir la <b>bateria del rover</b> per fer passar corrent per l'aigua.", [{ t: 'Connecta la bateria', fn: () => { hideMsg(); wireT = 0; setTimeout(() => { LS.on = 1; step2(); }, 1400); } }]);
  }
  function step2() {
    view = 1;
    setTimeout(() => msg('Gairebé no passa res…', "Surten molt poques bombolles. L'aigua pura <b>condueix molt poc</b> l'electricitat. Hi afegirem una mica de <b>bicarbonat de sodi</b>: així l'aigua conduirà millor.",
      [{ t: 'Afegeix bicarbonat', fn: () => { hideMsg(); LS.jarAnim = 0; setTimeout(() => { LS.powder = 0; }, 1300); setTimeout(() => { LS.elec = 1; step3(); }, 2600); } }]), 1500);
  }
  function step3() {
    view = 3; show('gasp', true);
    setObj("Electròlisi de l'aigua", 'Observa els tubs A i B.');
    msg('Ara sí!', "El corrent elèctric <b>trenca les molècules d'aigua</b>. A cada elèctrode surten bombolles d'un gas diferent, que s'acumula a dalt del tub.", [], '<div class="eq">2 H₂O → 2 H₂ + O₂</div>');
    const wait = () => { if (phase !== 1) return; if (LS.gas >= 1) step4(); else setTimeout(wait, 300); }; wait();
  }
  function step4() {
    quiz('Quin gas és quin?', "Fixa't en la quantitat de gas de cada tub. En quin tub hi ha l'<b>oxigen</b>?", ['Tub A', 'Tub B'], 1,
      "<b>Molt bé!</b> Per cada molècula d'O₂ se'n formen dues d'H₂. Per això al tub A (hidrogen) hi ha el <b>doble</b> de gas (20 mL) que al tub B (oxigen, 10 mL).",
      "Al tub A hi ha el <b>doble</b> de gas. Mira l'equació: <b>2 H₂O → 2 H₂ + O₂</b>. Quin gas en surt més?",
      () => goPhase(2), () => { $('gAn').textContent = 'A · hidrogen'; $('gBn').textContent = 'B · oxigen'; L.tubes.forEach(t => t.nm.visible = true); });
    L.tubes.forEach(t => t.nm.visible = false);
  }
}
// ---------------- 2 · bombones
function phBottle() {
  scene = labScene; Object.assign(LS, { on: 1, elec: 1, gas: 1, powder: -1, jarAnim: undefined });
  L.wires.forEach(w => w.geometry.setDrawRange(0, w.geometry.index.count)); L.tubes.forEach(t => t.nm.visible = true);
  L.jar.position.copy(L.jar.userData.home); L.jar.rotation.set(0, 0, 0); L.lid.visible = true;
  L.bottles.forEach(b => { b.f = 0; b.lb.visible = false; });
  let cur = 0, holding = false; setHose(0);
  setObj("Omple les bombones", "Mantén premut el botó per passar l'oxigen del tub B a les bombones.");
  show('fill', true); show('hold', true);
  const hb = $('holdb'); hb.textContent = 'Mantén premut per omplir';
  hb.onpointerdown = e => { e.preventDefault(); holding = true; hb.setPointerCapture && hb.setPointerCapture(e.pointerId); };
  hb.onpointerup = hb.onpointercancel = hb.onpointerleave = () => holding = false;
  hb.onkeydown = e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); holding = true; } };
  hb.onkeyup = () => holding = false;
  msg('Guardem l\'oxigen', "Hem connectat una mànega al <b>tub B</b>, el de l'oxigen. Mantén premut el botó i mira com l'oxigen passa per la mànega i omple cada bombona fins a <b>200 bar</b> de pressió.", [{ t: "D'acord", fn: hideMsg }]);
  const btl = $('fill').querySelectorAll('.btl');
  upd = dt => {
    updLab(dt);
    const flowing = holding && cur < 3;
    if (flowing) {
      const b = L.bottles[cur]; b.f = Math.min(1, b.f + dt / 2.8);
      if (b.f >= 1) { b.lb.visible = true; cur++; holding = false; if (cur < 3) setHose(cur); else done(); }
    }
    L.bottles.forEach((b, i) => {
      b.lev.scale.y = .001 + .41 * b.f; b.lev.position.y = .005 + .205 * b.f;
      const e = btl[i]; if (e) { e.querySelector('i').style.height = (b.f * 100) + '%'; e.querySelector('b').textContent = Math.round(b.f * 200) + ' bar'; e.querySelector('.b').classList.toggle('full', b.f >= 1); }
    });
    L.flow.forEach((f, i) => { const t = (LS.t * .9 + i / L.flow.length) % 1; if (L.hoseCurve) f.position.copy(L.hoseCurve.getPointAt(t)); f.material.opacity = flowing ? .9 : 0; });
    LS.gas = flowing ? Math.max(.55, LS.gas - dt * .05) : Math.min(1, LS.gas + dt * .03);
    const b = L.bottles[Math.min(cur, 2)].g.position;
    camSet(V(b.x + .22 + orbit.yaw * .6, 1.38 + orbit.pitch * .4, .62), V(b.x - .08, 1.13, -.35), dt, 2);
  };
  function done() {
    show('hold', false);
    markDone(0);
    msg('Tenim 3 bombones d\'oxigen!', "Ara les carregarem al rover i anirem a buscar l'equip a la <b>Cova del Gel</b>.", [{ t: 'Puja al rover ▶', fn: () => goPhase(3) }]);
  }
}
// ---------------- 3 · viatge
const WP = [
  { n: 'Cràter Gran', p: P.route[3] },
  { n: 'Gual del Canó Rogenc', p: P.ford, tip: "Creua el canó pel gual: és l'únic lloc poc profund." },
  { n: "Rodes de l'equip", p: P.route[8], tip: "Segueix les marques de les rodes del rover de l'equip!" },
  { n: 'Cova del Gel', p: P.apron }
];
let wpI = 0, quizOpen = false;
function phDrive() {
  scene = marsScene; marsScene.add(rover); placeRoverAtBase(); setNight(0); roverBottles.visible = true;
  resetShip();
  wpI = 0; quizOpen = false; beacon.visible = true; setWP(); SCORE.ok = SCORE.tot = 0;
  show('drive', true); show('keys', true); show('auto', true); show('nav', true); show('mm', true);
  msg('Cap a la Cova del Gel!', "Condueix el rover fins a la cova. Segueix la <b>fletxa</b> i les <b>balises grogues</b>.<br>A cada balisa, el <b>Centre de Control</b> et farà 6 preguntes. Si les respons, t'enviarà les coordenades del punt següent.<br><small>Fletxes o WASD · Botons a la pantalla · Arrossega per mirar al voltant</small>", [{ t: 'Som-hi!', fn: hideMsg }]);
  upd = dt => {
    driveStep(dt); camFollow(dt); sunFollow(rover.position);
    if (wpI < 4 && !quizOpen) {
      const w = WP[wpI], d = Math.hypot(rover.position.x - w.p.x, rover.position.z - w.p.z);
      if (d < 17) checkpoint();
    } else if (wpI === 4 && !quizOpen && Math.hypot(rover.position.x - P.mouth.x, rover.position.z - P.mouth.z) < 7) { if (!busy) markDone(1); goPhase(4); }
    navUpd(); drawMap();
  };
}
function checkpoint() {
  quizOpen = true; auto = false; $('auto').textContent = 'Pilot automàtic: NO'; $('auto').classList.remove('ok');
  const k = wpI, w = WP[k], set = QZ[k], list = shuffle(set.q.slice()).slice(0, 6);
  const intro = k < 3 ? `Per rebre les coordenades del punt següent, respon 6 preguntes sobre <b>${set.t}</b>.`
    : `La cova és plena de <b>gel brut</b>. Abans d'entrar-hi, demostra que saps <b>separar mescles</b>: respon 6 preguntes.`;
  msg(`Punt de control ${k + 1}: ${w.n}`, `<div class="who"><i style="background:#2f6fd6;color:#fff">CC</i><b>Centre de Control</b></div>` + intro, [{ t: 'Comença ▶', fn: () => runQuiz(`Punt ${k + 1}`, list, () => {
    hideMsg(); quizOpen = false; wpI++;
    if (wpI < 4) { toast('Punt superat!', 'Coordenades rebudes. ' + (WP[wpI].tip || 'Segueix la fletxa.'), 6); setWP(); }
    else { toast('Punt superat!', 'Entra a la Cova del Gel amb el rover.', 6); beacon.position.set(P.mouth.x, heightAt(P.mouth.x, P.mouth.z), P.mouth.z); setObj('Entra a la Cova del Gel', "Condueix fins a l'entrada de la cova."); }
  }) }]);
}
function setWP() {
  const w = WP[wpI]; beacon.position.set(w.p.x, heightAt(w.p.x, w.p.z), w.p.z);
  setObj(`Punt ${wpI + 1}: ${w.n}`, 'Condueix fins a la balisa groga.');
}
// ---------------- 4 · cova
function phCave() {
  scene = caveScene; caveScene.add(rover); lights(true); roverBottles.visible = true;
  const p0 = CV.curve.getPointAt(.02); rv.x = p0.x; rv.z = p0.z; rv.yaw = 0; rv.v = 0; rv.y = CV.floor[3];
  crew.forEach(c => { c.position.copy(c.userData.home); });
  setObj('Dins la Cova del Gel', "Avança amb compte i busca l'equip Ares.");
  show('drive', true); show('keys', true); show('auto', true);
  let found = false, ft = 0;
  upd = dt => {
    if (!found) {
      driveStep(dt, true); camFollow(dt, true);
      if (Math.hypot(rover.position.x - CV.camp.x, rover.position.z - (CV.camp.z + 3)) < 12) { found = true; ft = 0; show('drive', false); show('auto', false); show('keys', false); keys.up = keys.down = keys.left = keys.right = false; auto = false; }
    } else {
      ft += dt; rv.v *= .9; driveStep(dt, true);
      crew.forEach((c, i) => {
        const tgt = rover.position.clone().add(V((i - 1) * 2.2, 0, 0)).sub(c.userData.home).setY(0);
        const dist = tgt.length(), k = ease((ft - i * .5) / 4);
        const p = c.userData.home.clone().addScaledVector(tgt.normalize(), Math.max(0, dist - 4.5) * k);
        c.position.copy(p); c.position.y = CV.chamFloor + Math.abs(Math.sin(ft * 5 + i)) * .06 * (k > 0 && k < 1 ? 1 : 0);
        c.rotation.y = Math.atan2(rover.position.x - c.position.x, rover.position.z - c.position.z);
        c.children[0].rotation.z = Math.sin(ft * 2 + i) * .03;
      });
      const mid = crew[1].position.clone().lerp(rover.position, .4);
      camSet(mid.clone().add(V(Math.sin(1.2 + ft * .05) * 9, 4, Math.cos(1.2 + ft * .05) * 9)), mid.clone().add(V(0, 1, 0)), dt, 1.5);
      if (ft > 5 && !found.msg) { found = { msg: 1 }; talk(); }
    }
    for (const l of CV.lights) l.intensity = 1.2 + Math.sin(LS.t * 1.3 + l.position.x) * .15;
    CV.crys.forEach((o, i) => { const d = rover.position.distanceTo(o.p), k = sm((16 - d) / 11); o.glowK = lerp(o.glowK || 0, k, damp(2, dt)); const pul = .5 + .5 * Math.sin(LS.t * 2.2 + i * 1.7); o.m.material.emissiveIntensity = .25 + o.glowK * (1.1 + .5 * pul); o.g.material.opacity = .12 + o.glowK * (.45 + .2 * pul); });
    LS.t += dt;
  };
}
const CREW = { L: ['Laia', 'Comandant Laia Ferrer', '#ffd23f'], P: ['Pau', 'Pau Soler, enginyer', '#bfe8ff'], N: ['Nora', 'Nora Vidal, biòloga', '#d9f2df'] };
function say(w, text, btns) {
  const c = CREW[w];
  msg(c[1], `<div class="who"><i style="background:${c[2]}">${c[0][0]}</i><b>${c[0]}</b></div><div class="say">${text}</div>`, btns.map(b => ({ t: b[0], cls: b[2] || '', fn: b[1] })));
}
function talk() {
  const t2 = r => say('L', r, [['Com heu sobreviscut aquí dins?', t3, 'alt']]);
  const t3 = () => say('P', "Gràcies al gel! Però estava brut, ple de pols i pedretes. Què creus que vam fer per tenir aigua per beure?", [
    ['El vam fondre i el vam filtrar', () => t4(true), 'alt'], ['El vam fondre i hi vam passar un imant', () => t4(false), 'alt'], ['Ens el vam menjar tal com estava', () => t4(false), 'alt']]);
  const t4 = ok => ok ? say('P', "Exacte! El fonem amb la calor de la làmpada i el filtrem amb un mitjó net: la pols es queda al mitjó. Però compte: les sals dissoltes travessen el filtre.", [["I com aneu d'oxigen?", t5]])
    : say('P', "No ben bé… L'imant només atrau el ferro, i la pols no és tota de ferro. Pensa en un mètode per separar un sòlid d'un líquid.", [['El vam fondre i el vam filtrar', () => t4(true), 'alt']]);
  const t5 = () => say('N', "Malament: ens en quedava per a poques hores. Ens n'heu portat?", [["Sí! 3 bombones a 200 bar", t6]]);
  const t6 = () => { o2Target = 100; roverBottles.visible = false; say('N', "Ens heu salvat la vida! Però digues: d'on l'heu tret, aquest oxigen?", [["De l'aigua, amb l'electròlisi", () => t7(true), 'alt'], ["De l'aire de la base, filtrant-lo", () => t7(false), 'alt']]); };
  const t7 = ok => ok ? say('N', "Genial! El corrent separa l'aigua en els seus elements: <b>2 H₂O → 2 H₂ + O₂</b>. I l'hidrogen guardeu-lo bé: és el combustible de la nau!", [['Doncs anem a la nau!', t8]])
    : say('N', "Filtrant no es pot fabricar oxigen: un filtre només separa sòlids d'un líquid. L'heu tret de l'aigua, oi?", [["Sí: de l'aigua, amb l'electròlisi", () => t7(true), 'alt']]);
  const t8 = () => say('L', "Tornem a la base. La nau està carregada, però algú l'ha d'engegar… i ho faràs tu!", [['Anem a la nau ▶', () => { markDone(2); goPhase(5); }]]);
  say('L', "Per fi! Ja pensàvem que ningú no arribaria. Com heu creuat el Canó Rogenc amb el rover?", [
    ['Pel gual, on és poc profund', () => t2("Molt bé! Pels costats el canó és massa costerut i el rover hauria bolcat.")],
    ['Pel lloc més costerut', () => t2("Quina sort que no hàgiu bolcat! Pels costats el canó és massa costerut. El lloc segur és el gual.")]]);
}

// =====================================================================  LA NAU (interior)
const SH = { ready: false, axis: V(0, 0, 2.2) };
function loadShip() {
  if (SH.p) return SH.p;
  SH.loading = true;
  const parse = k => getData(k).then(buf => new Promise((res, rej) => gl.parse(buf, '', g => { A[k] = g; res(); }, e => rej(new Error(k + ': ' + (e && e.message || e))))));
  SH.p = Promise.all([parse('interior'), parse('floatastro'), parse('door'), new Promise((res, rej) => tl.load('mars_view.jpg', t => { A.mview = t; res(); }, undefined, () => rej(new Error('mars_view.jpg'))))])
    .then(() => { buildShip(); SH.ready = true; SH.loading = false; });
  SH.p.catch(e => { SH.p = null; SH.loading = false; console.error('Nau:', e); });
  return SH.p;
}
function panelTex(w, h, base, line, light) {
  return canvasTex(512, 512, (x, W2, H2) => {
    x.fillStyle = base; x.fillRect(0, 0, W2, H2);
    const n = 4; for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) {
      const px = i * W2 / n, py = j * H2 / 2;
      const g = x.createLinearGradient(px, py, px, py + H2 / 2); g.addColorStop(0, light); g.addColorStop(1, base);
      x.fillStyle = g; x.fillRect(px + 6, py + 6, W2 / n - 12, H2 / 2 - 12);
      x.strokeStyle = line; x.lineWidth = 4; x.strokeRect(px + 6, py + 6, W2 / n - 12, H2 / 2 - 12);
      x.fillStyle = line; for (const [a, b] of [[14, 14], [W2 / n - 14, 14], [14, H2 / 2 - 14], [W2 / n - 14, H2 / 2 - 14]]) { x.beginPath(); x.arc(px + a, py + b, 3, 0, 7); x.fill(); }
    }
  });
}
function buildShip() {
  const s = new THREE.Scene(); SH.scene = s; s.background = C(0x05070b);
  const I = A.interior.scene, ax = SH.axis;
  const proto = n => { const o = I.getObjectByName('P_' + n); if (!o) throw new Error('Falta el model ' + n); return o; };
  const bottomCenter = o => { const b = new THREE.Box3().setFromObject(o); const c = V(); b.getCenter(c); return { c, min: b.min, max: b.max }; };
  // col·loca un objecte: centrat en xz, a terra
  const place = (n, x, y, z, ry = 0, keep = false) => {
    const src = proto(n).clone(true), g = new THREE.Group();
    if (!keep) { const bb = bottomCenter(src); src.position.set(-bb.c.x, -bb.min.y, -bb.c.z); }
    g.add(src); g.position.set(x, y, z); g.rotation.y = ry; s.add(g); return g;
  };
  // carcassa
  const wallT = panelTex(512, 512, '#9aa3ad', '#59616b', '#c5ccd4'); wallT.wrapS = wallT.wrapT = THREE.RepeatWrapping;
  const wallM = (rx, ry) => { const t = wallT.clone(); t.needsUpdate = true; t.repeat.set(rx, ry); return new THREE.MeshStandardMaterial({ map: t, roughness: .55, metalness: .35 }); };
  const grate = canvasTex(256, 256, (x, w, h) => { x.fillStyle = '#3a3f46'; x.fillRect(0, 0, w, h); x.strokeStyle = '#23272c'; x.lineWidth = 5; for (let i = 0; i <= 8; i++) { x.beginPath(); x.moveTo(i * 32, 0); x.lineTo(i * 32, h); x.stroke(); x.beginPath(); x.moveTo(0, i * 32); x.lineTo(w, i * 32); x.stroke(); } });
  grate.wrapS = grate.wrapT = THREE.RepeatWrapping; grate.repeat.set(6, 10);
  const RW = 3, RL = 5, RH = 4.4;
  const floor = mesh(new THREE.PlaneGeometry(RW * 2, RL * 2), new THREE.MeshStandardMaterial({ map: grate, roughness: .45, metalness: .6 }), false); floor.rotation.x = -Math.PI / 2; s.add(floor);
  const cs = new THREE.Shape(); cs.moveTo(-RW, -RL); cs.lineTo(RW, -RL); cs.lineTo(RW, RL); cs.lineTo(-RW, RL); cs.lineTo(-RW, -RL);
  const hole = new THREE.Path(); hole.absarc(ax.x, ax.z, .68, 0, Math.PI * 2, true); cs.holes.push(hole);
  const ceil = mesh(new THREE.ShapeGeometry(cs, 32), wallM(.5, .5), false); ceil.rotation.x = Math.PI / 2; ceil.position.y = RH; ceil.material.side = THREE.DoubleSide; s.add(ceil);
  const wall = (w, h, x, y, z, ry, rx = 1, rz = 1) => { const m = mesh(new THREE.PlaneGeometry(w, h), wallM(rx, rz), false); m.position.set(x, y, z); m.rotation.y = ry; s.add(m); return m; };
  wall(RL * 2, RH, -RW, RH / 2, 0, Math.PI / 2, 3, 1); wall(RL * 2, RH, RW, RH / 2, 0, -Math.PI / 2, 3, 1);
  wall(RW * 2, RH, 0, RH / 2, RL, Math.PI, 2, 1);
  // paret davantera amb finestral (1.3 - 3.5 m d'alçada, 4.4 m d'ample)
  wall(RW * 2, 1.3, 0, .65, -RL, 0, 2, .35); wall(RW * 2, RH - 3.5, 0, (3.5 + RH) / 2, -RL, 0, 2, .25);
  wall(.8, 2.2, -2.6, 2.4, -RL, 0, .3, .5); wall(.8, 2.2, 2.6, 2.4, -RL, 0, .3, .5);
  const frameM = std(0x2a2e34, { metalness: .7, roughness: .35 });
  [[0, 1.3, 4.6, .12], [0, 3.5, 4.6, .12]].forEach(([x, y, w, h]) => { const b = mesh(new THREE.BoxGeometry(w, h, .2), frameM, false); b.position.set(x, y, -RL + .05); s.add(b); });
  [-2.25, 2.25, -.75, .75].forEach(x => { const b = mesh(new THREE.BoxGeometry(.1, 2.2, .2), frameM, false); b.position.set(x, 2.4, -RL + .05); s.add(b); });
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 2.2), new THREE.MeshPhysicalMaterial({ color: C(0xbfd8ff), roughness: .05, transparent: true, opacity: .1, clearcoat: 1, depthWrite: false })); glass.position.set(0, 2.4, -RL - .02); s.add(glass);
  // franges de llum
  const lightM = new THREE.MeshBasicMaterial({ color: C(0xeaf4ff), toneMapped: false });
  [-RW + .05, RW - .05].forEach(x => { const st = new THREE.Mesh(new THREE.BoxGeometry(.06, .06, RL * 2 - .4), lightM); st.position.set(x, RH - .15, 0); s.add(st); });
  [[-1.3, -1.5], [1.3, -1.5], [-1.3, 2.5], [1.3, 3.5]].forEach(([x, z]) => { const p = new THREE.Mesh(new THREE.BoxGeometry(1.2, .04, .4), lightM); p.position.set(x, RH - .02, z); s.add(p); });
  // túnel vertical amb escala
  const shaftT = panelTex(512, 512, '#7c858f', '#454b53', '#a3abb4'); shaftT.wrapS = shaftT.wrapT = THREE.RepeatWrapping; shaftT.repeat.set(3, 4);
  const sh = mesh(new THREE.CylinderGeometry(.7, .7, 9.2, 40, 1, true), new THREE.MeshStandardMaterial({ map: shaftT, roughness: .5, metalness: .4, side: THREE.BackSide }), false); sh.position.set(ax.x, RH + 4.6, ax.z); s.add(sh);
  const cap = mesh(new THREE.CircleGeometry(.7, 40), std(0x3a3f46, { metalness: .6, roughness: .4 }), false); cap.rotation.x = Math.PI / 2; cap.position.set(ax.x, RH + 9.2, ax.z); s.add(cap);
  for (let y = RH + 1; y < RH + 9; y += 1.6) { const r = new THREE.Mesh(new THREE.TorusGeometry(.69, .025, 8, 48), new THREE.MeshBasicMaterial({ color: C(0x6fd8ff), toneMapped: false })); r.rotation.x = Math.PI / 2; r.position.set(ax.x, y, ax.z); s.add(r); }
  [0, 4.5, 9].forEach(y => place('ladder', ax.x, y, ax.z, 0, true));
  SH.hatch = new THREE.Group(); SH.hatch.position.set(ax.x + .59, 4.35, ax.z); s.add(SH.hatch);
  { const h = proto('hatch').clone(true); h.position.set(-ax.x - .59, -4.35, -ax.z); const w = new THREE.Group(); w.position.set(ax.x, 0, ax.z); w.add(h); SH.hatch.add(w); }
  [6.5, 10.5].forEach(y => { const l = new THREE.PointLight(C(0xbfefff), .9, 7, 2); l.position.set(ax.x, y, ax.z); s.add(l); });
  // mobles i equips
  SH.comms = place('desk_02', 1.4, 0, -3.9, -Math.PI / 2);
  place('cuve', 2.1, 0, 1.9, Math.PI);
  place('bed_back', -2.15, 0, .6, 0, true); place('bed_front', -2.15, 0, .6, 0, true);
  place('storage_long', 2.7, 0, -1.5, 0);
  place('box_01', -2.3, 0, 3.0, .3); place('box_01', -1.75, 0, 3.4, -.2); place('box_01', -2.05, .53, 3.2, .5);
  buildControl(s, RL);
  // pantalles de la consola de comunicacions
  const scrT = canvasTex(256, 128, (x, w, h) => { x.fillStyle = '#021a0a'; x.fillRect(0, 0, w, h); x.fillStyle = '#39ff6a'; x.font = 'bold 22px monospace'; x.fillText('COMUNICACIONS', 12, 36); x.font = '16px monospace'; for (let i = 0; i < 4; i++) x.fillText('> ' + ['TERRA: EN LÍNIA', 'SENYAL: OK', 'ESPERANT MISSATGE', '_'][i], 12, 62 + i * 18); });
  SH.screen = new THREE.Mesh(new THREE.PlaneGeometry(.9, .45), new THREE.MeshBasicMaterial({ map: scrT, toneMapped: false })); SH.screen.position.set(1.4, 1.45, -4.45); s.add(SH.screen);
  SH.console = V(1.4, 1.3, -3.7);
  SH.cglow = glow(C(0x39ff6a), 1.4, .45); SH.cglow.position.set(1.4, 1.45, -4.4); s.add(SH.cglow);
  SH.clabel = label('COMUNICACIONS', { scale: .26, bg: '#39ff6a' }); SH.clabel.position.set(1.4, 2.0, -4.3); s.add(SH.clabel);
  // finestral: Mart o l'espai
  A.mview.encoding = THREE.sRGBEncoding;
  SH.marsBg = new THREE.Mesh(new THREE.PlaneGeometry(30, 15), new THREE.MeshBasicMaterial({ map: A.mview, toneMapped: false })); SH.marsBg.position.set(0, 3, -16); s.add(SH.marsBg);
  SH.spaceBg = new THREE.Group(); s.add(SH.spaceBg);
  { const N = 1500, a = new Float32Array(N * 3), r = rng(8); for (let i = 0; i < N; i++) { const u = r() * 2 - 1, t = r() * 6.283, q = Math.sqrt(1 - u * u); a.set([q * Math.cos(t) * 400, u * 400, -Math.abs(q * Math.sin(t)) * 400 - 30], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3)); SH.spaceBg.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 1.5, sizeAttenuation: false })));
    const gm = new THREE.Mesh(new THREE.SphereGeometry(40, 64, 48), new THREE.MeshBasicMaterial({ map: A.globe })); gm.position.set(6, -26, -80); gm.rotation.set(.3, 2, 0); SH.spaceBg.add(gm); SH.globe = gm; }
  // llums
  s.add(new THREE.HemisphereLight(C(0xe6eef8), C(0x40454c), .95));
  [[-1.3, 3.9, -1.5], [1.3, 3.9, -1.5], [0, 3.9, 2.5]].forEach(([x, y, z]) => { const l = new THREE.PointLight(C(0xfff6ea), 1.3, 10, 2); l.position.set(x, y, z); s.add(l); });
  // tripulació
  SH.stand = []; SH.float = []; SH.junk = [];
  [[-.6, .2, 2.4], [.5, .9, 3.4], [-.1, -.6, 3.0]].forEach(([x, z, ry]) => { const a = A.astro.scene.clone(true); a.scale.setScalar(.56); a.position.set(x, 0, z); a.rotation.y = ry; s.add(a); SH.stand.push(a); });
  [[-1.1, 2.3, .2, .4], [1.0, 2.7, 1.6, 2.1], [.3, 1.7, -1.9, -1]].forEach(([x, y, z, ry], i) => { const a = A.floatastro.scene.clone(true); a.position.set(x, y, z); a.rotation.set(.3 * i, ry, .4 - i * .3); a.userData.p = a.position.clone(); a.userData.r = a.rotation.clone(); s.add(a); SH.float.push(a); });
  [['bottle', 1.6, 2.4, .6], ['box_01', -.5, 3.2, 1.2], ['bottle', -1.8, 1.4, -1.2], ['box_01', 2.0, 1.2, -1.0]].forEach(([n, x, y, z], i) => { const o = place(n, x, y, z, i); o.userData.p = o.position.clone(); o.visible = false; SH.junk.push(o); });
  shadowAll(s, false);
  // entorn per als reflexos
  const env = new THREE.Scene(); env.add(new THREE.HemisphereLight(0xffffff, 0x404850, 1));
  const es = new THREE.Mesh(new THREE.SphereGeometry(20, 24, 12), new THREE.MeshBasicMaterial({ color: C(0x9aa6b4), side: THREE.BackSide })); env.add(es);
  [[0, 15, 0], [10, 6, -8], [-10, 6, 6]].forEach(p => { const b = new THREE.Mesh(new THREE.BoxGeometry(8, .5, 3), new THREE.MeshBasicMaterial({ color: 0xffffff })); b.position.set(...p); b.lookAt(0, 0, 0); env.add(b); });
  s.environment = pmrem.fromScene(env, .04, .1, 50).texture;
}
// ---- consola de control, tancs de gas i comporta (fets en 3D)
SH.pick = [];
function clickable(o, fn) { o.userData.click = fn; SH.pick.push(o); return o; }
function buildControl(s, RL) {
  const dark = std(0x2b3038, { metalness: .6, roughness: .4 }), mid = std(0x4a525c, { metalness: .5, roughness: .45 }), trim = std(0x9aa3ad, { metalness: .8, roughness: .3 });
  // --- consola principal davant del finestral
  const cg = new THREE.Group(); cg.position.set(-1.0, 0, -4.15); s.add(cg); SH.consoleG = cg;
  const base = mesh(new THREE.BoxGeometry(2.6, .82, .62), dark); base.position.y = .41; cg.add(base);
  const top = mesh(new THREE.BoxGeometry(2.7, .06, .8), mid); top.position.set(0, .86, .05); top.rotation.x = .32; cg.add(top);
  const back = mesh(new THREE.BoxGeometry(2.7, .62, .08), dark); back.position.set(0, 1.25, -.3); back.rotation.x = -.18; cg.add(back);
  const edge = mesh(new THREE.BoxGeometry(2.72, .03, .03), new THREE.MeshBasicMaterial({ color: C(0x5fd4ff), toneMapped: false })); edge.position.set(0, .99, .42); cg.add(edge);
  // pantalles (s'actualitzen)
  SH.scr = [0, 1, 2].map(i => {
    const c = document.createElement('canvas'); c.width = 384; c.height = 220; const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(.78, .45), new THREE.MeshBasicMaterial({ map: t, toneMapped: false }));
    m.position.set((i - 1) * .86, 1.27, -.255); m.rotation.x = -.18; cg.add(m); return { c, t };
  });
  // botons i interruptors
  const r = rng(4), cols = [0x2fa35b, 0xffd23f, 0xe5483b, 0x5fd4ff];
  for (let i = 0; i < 36; i++) {
    const c = cols[Math.floor(r() * 4)], b = mesh(new THREE.BoxGeometry(.05, .02, .04), new THREE.MeshStandardMaterial({ color: C(c), emissive: C(c), emissiveIntensity: .6 + r() * .8 }));
    b.position.set(-1.15 + (i % 12) * .07 + (i % 12 > 5 ? 1.25 : 0), .9 + Math.floor(i / 12) * .045, .02 + Math.floor(i / 12) * .12); b.rotation.x = .32; cg.add(b);
  }
  SH.lever = new THREE.Group(); SH.lvGlow = glow(C(0xff7d4d), .1, 0);
  // botons grans del panell de control
  const panel = new THREE.Group(); panel.position.set(0, .9, .05); panel.rotation.x = .32; cg.add(panel);
  SH.btn = {};
  [['door', 'COMPORTA', 0xffd23f], ['H₂', 'H₂', 0xdfe8f2], ['O₂', 'O₂', 0x9fd8ff], ['CO₂', 'CO₂', 0xbdbdbd], ['N₂', 'N₂', 0xd9c27a], ['He', 'He', 0xe0b0ff], ['ign', 'IGNICIÓ', 0xe5483b]].forEach(([k, txt, col], i) => {
    const big = k === 'ign', g = new THREE.Group(); g.position.set(-1.14 + i * .38, .03, -.12); panel.add(g);
    g.add(mesh(new THREE.BoxGeometry(.34, .03, .3), dark));
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(big ? .11 : .09, big ? .11 : .09, .04, 32), new THREE.MeshStandardMaterial({ color: C(col), emissive: C(col), emissiveIntensity: .08, roughness: .4 }));
    cap.position.y = .03; g.add(cap);
    const lb = label(txt, { scale: .1, bg: '#' + col.toString(16).padStart(6, '0'), depth: false }); lb.position.set(0, .16, -.13); g.add(lb);
    const hit = new THREE.Mesh(new THREE.BoxGeometry(.36, .2, .32), new THREE.MeshBasicMaterial({ visible: false })); hit.position.y = .06; g.add(hit);
    const b = { k, cap, col, on: false, press: 0 }; SH.btn[k] = b;
    clickable(hit, () => SH.onBtn && SH.onBtn(k)); hit.userData.btn = b; if (big) hit.userData.hold = true;
  });
  // --- tancs de gas (paret esquerra)
  const GAS = [['H₂', 0xe5e9ee, 'HIDROGEN'], ['O₂', 0x9fd8ff, 'OXIGEN'], ['CO₂', 0xbdbdbd, 'CO₂'], ['N₂', 0xd9c27a, 'NITROGEN'], ['He', 0xe0b0ff, 'HELI']];
  SH.tanks = GAS.map(([sym, col, nm], i) => {
    const g = new THREE.Group(); g.position.set(-2.6, 0, -3.25 + i * .42); g.rotation.y = Math.PI / 2; s.add(g);
    const body = mesh(new THREE.CylinderGeometry(.16, .16, 1.3, 32), std(0xd8dde3, { metalness: .55, roughness: .3 })); body.position.y = .75; g.add(body);
    const dome = mesh(new THREE.SphereGeometry(.16, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), body.material); dome.position.y = 1.4; g.add(dome);
    const band = mesh(new THREE.CylinderGeometry(.163, .163, .12, 32), std(col, { emissive: C(col), emissiveIntensity: .05 })); band.position.y = 1.15; g.add(band);
    const foot = mesh(new THREE.CylinderGeometry(.18, .2, .1, 32), dark); foot.position.y = .05; g.add(foot);
    const lb = label(sym, { scale: .14, bg: '#fff' }); lb.position.set(0, 1.72, .02); g.add(lb);
    // vàlvula (roda) clicable
    const wheel = new THREE.Group(); wheel.position.set(0, .95, .2); g.add(wheel);
    wheel.add(mesh(new THREE.TorusGeometry(.07, .012, 8, 28), std(0xe5483b, { roughness: .5 })));
    for (let k = 0; k < 3; k++) { const sp = mesh(new THREE.BoxGeometry(.14, .012, .012), std(0xe5483b)); sp.rotation.z = k * Math.PI / 3; wheel.add(sp); }
    const hit = new THREE.Mesh(new THREE.SphereGeometry(.12, 8, 6), new THREE.MeshBasicMaterial({ visible: false })); wheel.add(hit);
    const stem = mesh(new THREE.CylinderGeometry(.015, .015, .06, 8), trim); stem.rotation.x = Math.PI / 2; stem.position.set(0, .95, .17); g.add(stem);
    // manòmetre
    const gc = document.createElement('canvas'); gc.width = 96; gc.height = 96; const gt = new THREE.CanvasTexture(gc);
    const gm = new THREE.Mesh(new THREE.CircleGeometry(.055, 24), new THREE.MeshBasicMaterial({ map: gt, toneMapped: false })); gm.position.set(0, 1.22, .165); g.add(gm);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(.018, 10, 8), new THREE.MeshBasicMaterial({ color: 0x333333, toneMapped: false })); lamp.position.set(.09, 1.22, .15); g.add(lamp);
    // canonada cap a la consola
    const w = V(); g.localToWorld(w.set(0, 1.45, 0));
    const cv = new THREE.CatmullRomCurve3([w.clone(), w.clone().add(V(0, .9, 0)), V(-2.4, 3.6, -3.7), V(-1.0 - .9 + i * .1, 3.6, -4.5), V(-1.9 + i * .1, 1.0, -4.5)]);
    const pt = canvasTex(64, 16, (x, ww, hh) => { x.fillStyle = '#062030'; x.fillRect(0, 0, ww, hh); x.fillStyle = '#7fe8ff'; x.fillRect(0, 0, ww / 2, hh); }, false);
    pt.wrapS = THREE.RepeatWrapping; pt.repeat.set(30, 1);
    const pipe = new THREE.Mesh(new THREE.TubeGeometry(cv, 80, .022, 8), new THREE.MeshBasicMaterial({ color: 0x3a4048, map: null, toneMapped: false })); s.add(pipe);
    const tank = { g, sym, nm, wheel, gt, gc, lamp, band, pipe, pt, open: 0, state: 0, ok: i < 2, spin: 0 };
    clickable(hit, () => SH.onTank && SH.onTank(tank)); hit.userData.tank = tank;
    drawGauge(tank);
    return tank;
  });
  // --- comporta (porta de la nau)
  const dg = new THREE.Group(); dg.position.set(0, 0, RL - .42); dg.rotation.y = Math.PI; dg.scale.setScalar(.78); s.add(dg); SH.doorG = dg;
  const dm = new THREE.MeshStandardMaterial({ color: C(0xaab2bb), metalness: .7, roughness: .38, flatShading: true });
  const dm2 = new THREE.MeshStandardMaterial({ color: C(0x8a929b), metalness: .7, roughness: .35, flatShading: true });
  const D = A.door.scene;
  ['frame', 'leafL', 'leafR'].forEach(n => { const o = D.getObjectByName(n); if (!o) throw new Error('Falta ' + n); const c = o.clone(); c.traverse(m => { if (m.isMesh) m.material = n === 'frame' ? dm : dm2; }); dg.add(c); SH['door_' + n] = c; });
  const starT = canvasTex(1024, 512, (x, w, h) => {
    const g2 = x.createRadialGradient(w * .7, h * .35, 10, w * .7, h * .35, w * .7); g2.addColorStop(0, '#1b2140'); g2.addColorStop(.5, '#0a0d1c'); g2.addColorStop(1, '#020309'); x.fillStyle = g2; x.fillRect(0, 0, w, h);
    const nb = x.createRadialGradient(w * .3, h * .6, 5, w * .3, h * .6, 220); nb.addColorStop(0, 'rgba(120,80,170,.35)'); nb.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = nb; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) { const b = Math.random(), r2 = b > .985 ? 2.2 : b > .9 ? 1.3 : .7; x.fillStyle = `rgba(255,255,${220 + Math.random() * 35},${.4 + Math.random() * .6})`; x.beginPath(); x.arc(Math.random() * w, Math.random() * h, r2, 0, 7); x.fill(); }
  });
  const air = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 2.4), new THREE.MeshBasicMaterial({ map: starT, toneMapped: false }));
  air.position.set(0, 1.2, RL - .05); air.rotation.y = Math.PI; s.add(air);
  SH.doorLight = new THREE.Mesh(new THREE.BoxGeometry(3.6, .06, .06), new THREE.MeshBasicMaterial({ color: C(0xe5483b), toneMapped: false })); SH.doorLight.position.set(0, 2.75, RL - .75); s.add(SH.doorLight);
  // botó de la comporta (a la paret dreta, al costat de la porta)
  const bp = new THREE.Group(); bp.position.set(2.93, 1.35, RL - 1.3); bp.rotation.y = -Math.PI / 2; s.add(bp);
  bp.add(mesh(new THREE.BoxGeometry(.32, .42, .05), dark));
  SH.doorBtn = new THREE.Mesh(new THREE.CylinderGeometry(.08, .08, .05, 24), new THREE.MeshStandardMaterial({ color: C(0x2fa35b), emissive: C(0x2fa35b), emissiveIntensity: 1.2 })); SH.doorBtn.rotation.x = Math.PI / 2; SH.doorBtn.position.set(0, .04, .04); bp.add(SH.doorBtn);
  const bl = label('COMPORTA', { scale: .06, bg: '#ffd23f' }); bl.position.set(0, .3, .05); bp.add(bl);
  SH.doorBtnGlow = glow(C(0x7dff9e), .5, 0); SH.doorBtnGlow.position.set(2.88, 1.39, RL - 1.3); s.add(SH.doorBtnGlow);
  clickable(SH.doorBtn, () => SH.onDoor && SH.onDoor());
  setDoor(1);
}
function setDoor(k) { SH.doorOpen = k; if (SH.door_leafL) { SH.door_leafL.position.x = -2.85 * k; SH.door_leafR.position.x = 2.85 * k; } }
function drawGauge(tk) {
  const x = tk.gc.getContext('2d'); x.fillStyle = '#f4f4f0'; x.beginPath(); x.arc(48, 48, 46, 0, 7); x.fill(); x.strokeStyle = '#222'; x.lineWidth = 4; x.stroke();
  x.strokeStyle = '#2fa35b'; x.lineWidth = 8; x.beginPath(); x.arc(48, 48, 34, Math.PI * .1, Math.PI * .45); x.stroke();
  x.strokeStyle = '#e5483b'; x.beginPath(); x.arc(48, 48, 34, Math.PI * .55, Math.PI * .9); x.stroke();
  const a = Math.PI * (.85 - tk.open * .7); x.strokeStyle = '#111'; x.lineWidth = 4; x.beginPath(); x.moveTo(48, 48); x.lineTo(48 - Math.cos(a) * 30, 48 + Math.sin(a) * 30 * -1); x.stroke();
  x.fillStyle = '#111'; x.font = 'bold 18px sans-serif'; x.textAlign = 'center'; x.fillText(tk.sym.replace('₂', '2'), 48, 80);
  tk.gt.needsUpdate = true;
}
function drawScreens(state) {
  if (!SH.scr) return;
  const [a, b, c] = SH.scr, F = 'bold 22px monospace';
  let x = a.c.getContext('2d'); x.fillStyle = '#031018'; x.fillRect(0, 0, 384, 220); x.fillStyle = '#7fe8ff'; x.font = F; x.fillText('SISTEMES', 16, 32);
  x.font = '18px monospace'; [['COMPORTA', state.door ? 'TANCADA' : 'OBERTA', state.door], ['PRESSIÓ', state.door ? 'OK' : '---', state.door], ['MOTOR', state.ign ? 'ENGEGAT' : 'APAGAT', state.ign]].forEach(([k, v, ok], i) => { x.fillStyle = '#7fe8ff'; x.fillText(k, 16, 72 + i * 42); x.fillStyle = ok ? '#7dff9e' : '#ff7d7d'; x.fillText(v, 200, 72 + i * 42); });
  a.t.needsUpdate = true;
  x = b.c.getContext('2d'); x.fillStyle = '#031018'; x.fillRect(0, 0, 384, 220); x.strokeStyle = '#2b6c86'; x.lineWidth = 2; for (let r = 30; r < 110; r += 26) { x.beginPath(); x.arc(192, 120, r, 0, 7); x.stroke(); }
  x.strokeStyle = '#7fe8ff'; x.beginPath(); x.moveTo(192, 120); x.lineTo(192 + Math.cos(state.t) * 100, 120 + Math.sin(state.t) * 100); x.stroke();
  x.fillStyle = '#7fe8ff'; x.font = F; x.fillText('RUTA: TERRA', 16, 32); b.t.needsUpdate = true;
  x = c.c.getContext('2d'); x.fillStyle = '#031018'; x.fillRect(0, 0, 384, 220); x.fillStyle = '#7fe8ff'; x.font = F; x.fillText('TANCS DE GAS', 16, 32);
  SH.tanks.forEach((tk, i) => { x.fillStyle = '#123'; x.fillRect(20 + i * 70, 60, 44, 130); x.fillStyle = tk.state > 0 ? '#7dff9e' : tk.state < 0 ? '#ff7d7d' : '#2b6c86'; x.fillRect(20 + i * 70, 190 - 130 * Math.max(.15, tk.open), 44, 130 * Math.max(.15, tk.open)); x.fillStyle = '#fff'; x.font = 'bold 18px monospace'; x.fillText(tk.sym.replace('₂', '2'), 24 + i * 70, 212); });
  c.t.needsUpdate = true;
}
// clics sobre objectes 3D
const RAY = new THREE.Raycaster(), MP = new THREE.Vector2();
let downXY = null;
canvas.addEventListener('pointerdown', e => { downXY = [e.clientX, e.clientY]; const o = pickAt(e); if (o && o.userData.hold && SH.onHold) { SH.onHold(true); SH.holding = true; } });
addEventListener('pointerup', () => { if (SH.holding) { SH.holding = false; SH.onHold && SH.onHold(false); } });
function pickAt(e) {
  if (!SH.pick || scene !== SH.scene) return null;
  const r = canvas.getBoundingClientRect(); MP.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
  RAY.setFromCamera(MP, cam); const h = RAY.intersectObjects(SH.pick.filter(o => o.userData.enabled), true)[0];
  if (!h) return null; let o = h.object; while (o && !o.userData.click) o = o.parent; return o;
}
canvas.addEventListener('pointerup', e => { if (!downXY || Math.hypot(e.clientX - downXY[0], e.clientY - downXY[1]) > 8) return; const o = pickAt(e); if (o && !o.userData.hold) o.userData.click(); });
canvas.addEventListener('pointermove', e => { if (phase !== 5) return; canvas.style.cursor = pickAt(e) ? 'pointer' : ''; });
function bridgeMode(orbit) {
  SH.marsBg.visible = !orbit; SH.spaceBg.visible = orbit;
  SH.stand.forEach(a => a.visible = !orbit); SH.float.forEach(a => a.visible = orbit); SH.junk.forEach(a => a.visible = orbit);
  SH.cglow.visible = SH.clabel.visible = orbit; SH.hatch.rotation.z = 0; SH.lever.rotation.x = 0; canvas.style.cursor = '';
}

// ---------------- 5 · enlairament (engegar la nau)
function phIgnite() {
  scene = SH.scene; SH.seated = true; camInit = false;
  setObj('Engega la nau', 'Prem els botons del panell de control.');
  setDoor(1); SH.doorLight.material.color.copy(C(0xe5483b));
  SH.tanks.forEach(tk => { tk.open = 0; tk.state = 0; tk.spin = 0; tk.shake = 0; drawGauge(tk); tk.lamp.material.color.setHex(0x333333); tk.band.material.emissiveIntensity = .05; tk.pipe.material.map = null; tk.pipe.material.color.setHex(0x3a4048); tk.pipe.material.needsUpdate = true; });
  SH.pick.forEach(o => o.userData.enabled = false);
  Object.values(SH.btn).forEach(b => { b.on = false; b.bad = 0; b.press = 0; });
  const st = { door: false, ign: false, t: 0 };
  let t = 0, shake = 0, view = 0, doorK = 1, doorT = 1, scrT = 0, hold = false, h = 0, holdOn = false, done = false, active = [];
  const VIEWS = [V(-.95, 1.85, -2.45), V(-1.0, .95, -4.05), V(-.9, 1.65, 2.9), V(.3, 1.4, 4.6), V(-1.0, 1.6, -1.5), V(-2.6, 1.05, -2.4)];
  const enable = keys => { active = keys; SH.pick.forEach(o => { if (o.userData.btn) o.userData.enabled = keys.includes(o.userData.btn.k); }); };
  upd = dt => {
    t += dt; st.t = t;
    const p = VIEWS[view * 2], l = VIEWS[view * 2 + 1];
    camSet(p.clone().add(V(orbit.yaw * .4, orbit.pitch * .25, 0)), l, dt, 1.8);
    if (shake > 0) { cam.position.x += (Math.random() - .5) * shake; cam.position.y += (Math.random() - .5) * shake; }
    SH.marsBg.position.y = 3 - shake * 8;
    doorK += clamp(doorT - doorK, -dt * .6, dt * .6); setDoor(doorK);
    SH.doorBtnGlow.material.opacity = 0;
    Object.values(SH.btn).forEach(b => {
      const avail = active.includes(b.k) && !b.on;
      b.cap.material.emissiveIntensity = b.on ? 1.4 : b.bad > 0 ? (Math.sin(t * 30) > 0 ? 1.5 : .1) : avail ? .35 + Math.sin(t * 4) * .3 : .05;
      if (b.bad > 0) b.bad -= dt;
      b.press = Math.max(0, b.press - dt * 3); b.cap.position.y = .03 - b.press * .015 - (b.on ? .008 : 0);
    });
    SH.tanks.forEach(tk => {
      if (tk.spin > 0) { tk.wheel.rotation.z += dt * 9; tk.spin -= dt; }
      if (tk.shake > 0) { tk.wheel.rotation.z = Math.sin(t * 40) * .15; tk.shake -= dt; }
      const target = tk.state > 0 ? 1 : 0; if (Math.abs(tk.open - target) > .01) { tk.open += clamp(target - tk.open, -dt, dt); drawGauge(tk); }
      if (tk.state > 0) tk.pt.offset.x -= dt * 1.5;
    });
    if (holdOn) {
      h = hold ? h + dt : Math.max(0, h - dt * 2); shake = h * .015;
      if (hold) SH.btn.ign.press = 1;
      if (h > 0 && !done) scr(`> MOTORS: ${Math.ceil(3 - h) > 0 ? Math.ceil(3 - h) + '…' : 'IGNICIÓ!'}`);
      if (h >= 3 && !done) { done = true; st.ign = true; SH.btn.ign.on = true; shake = .05; scr("> MOTORS ENGEGATS. ENLAIRAMENT!"); setTimeout(() => fade(() => { show('ign', false); takeoff(); }), 1400); }
    }
    scrT -= dt; if (scrT <= 0) { scrT = .15; drawScreens(st); }
  };
  const ig = $('ign'); show('ign', true);
  const scr = txt => { const e = ig.querySelector('.scr'); if (e) e.textContent = txt; };
  const frame = (k, body = '') => { ig.innerHTML = `<div class="k">CONSOLA DE LA NAU · PAS ${k} DE 4</div><div class="scr"></div>${body ? `<div class="row">${body}</div>` : ''}`; };
  const press = k => { if (SH.btn[k]) SH.btn[k].press = 1; };
  // pas 1: comporta
  frame(1); scr("> SISTEMES DE LA NAU ARES-7 EN ESPERA.\n> PAS 1: TANCA LA COMPORTA PERQUÈ NO S'ESCAPI L'AIRE.\n  Prem el botó groc COMPORTA del panell de control.");
  enable(['door']);
  let step = 1, ok = 0;
  const why = { 'CO₂': "> EL CO₂ NO CREMA: ÉS EL QUE ES FORMA QUAN CREMEM SUBSTÀNCIES AMB CARBONI.", 'N₂': "> EL NITROGEN GAIREBÉ NO REACCIONA: NO SERVEIX PER AL MOTOR.", 'He': "> L'HELI ÉS UN GAS NOBLE: NO REACCIONA AMB CAP SUBSTÀNCIA." };
  const base2 = "> PAS 2: OBRE ELS DOS TANCS QUE NECESSITA EL MOTOR:\n  UN COMBUSTIBLE I EL GAS QUE EL FA CREMAR. Prem els botons dels tancs.";
  SH.onBtn = k => {
    if (!active.includes(k)) return; press(k);
    if (step === 1 && k === 'door') {
      SH.btn.door.on = true; enable([]); view = 1; doorT = 0; scr("> TANCANT LA COMPORTA…");
      setTimeout(() => { st.door = true; SH.doorLight.material.color.copy(C(0x2fa35b)); scr("> COMPORTA TANCADA. CABINA PRESSURITZADA."); setTimeout(() => { view = 0; step = 2; frame(2); scr(base2); enable(['H₂', 'O₂', 'CO₂', 'N₂', 'He']); }, 1500); }, 2000);
    } else if (step === 2) {
      const tk = SH.tanks.find(x => x.sym === k), b = SH.btn[k];
      if (tk.state > 0) return;
      if (tk.ok) {
        view = 2; clearTimeout(SH.vt); SH.vt = setTimeout(() => { if (step === 2) view = 0; }, 1800);
        tk.state = 1; tk.spin = 1.2; b.on = true; tk.lamp.material.color.copy(C(0x2fa35b)); tk.band.material.emissiveIntensity = .6;
        tk.pipe.material.map = tk.pt; tk.pipe.material.color.setHex(0xffffff); tk.pipe.material.needsUpdate = true;
        ok++; scr(base2 + (k === 'H₂' ? "\n> TANC D'HIDROGEN OBERT: EL COMBUSTIBLE QUE VAM OBTENIR AMB L'ELECTRÒLISI." : "\n> TANC D'OXIGEN OBERT: SENSE OXIGEN, RES NO CREMA."));
        if (ok === 2) { enable([]); step = 3; setTimeout(() => { view = 0; step3(); }, 1900); }
      } else { view = 2; clearTimeout(SH.vt); SH.vt = setTimeout(() => { if (step === 2) view = 0; }, 1800); b.bad = .8; tk.shake = .6; tk.lamp.material.color.copy(C(0xe5483b)); setTimeout(() => tk.lamp.material.color.setHex(0x333333), 1500); scr(base2 + '\n' + why[k]); }
    }
  };
  function step3() {
    const O = [['Aigua (H₂O)', "> CORRECTE: 2 H₂ + O₂ → 2 H₂O. ÉS L'ELECTRÒLISI AL REVÉS!"], ['Diòxid de carboni', "> NO POT SER: ALS REACTIUS NO HI HA CAP ÀTOM DE CARBONI."], ['Heli', "> NO: ELS ÀTOMS NO CANVIEN D'ELEMENT EN UNA REACCIÓ QUÍMICA."], ['Res: desapareixen', "> NO: ELS ÀTOMS NO DESAPAREIXEN, ES TORNEN A COMBINAR."]];
    frame(3, shuffle(O.map((x, i) => i)).map(i => `<button class="sw" type="button" data-i="${i}"><b>${O[i][0].split(' (')[0]}</b>${O[i][0].includes('(') ? 'H₂O' : '&nbsp;'}</button>`).join(''));
    const base = "> PAS 3: AL MOTOR, L'HIDROGEN I L'OXIGEN REACCIONEN.\n  QUINA SUBSTÀNCIA EN SURT?";
    scr(base);
    ig.querySelectorAll('.sw').forEach(b => b.onclick = () => {
      const i = +b.dataset.i; if (b.disabled) return;
      if (i === 0) { b.classList.add('on'); ig.querySelectorAll('.sw').forEach(x => x.disabled = true); scr(base + '\n' + O[0][1]); setTimeout(step4, 1800); }
      else { b.classList.add('bad'); b.disabled = true; scr(base + '\n' + O[i][1]); }
    });
  }
  function step4() {
    step = 4; frame(4); scr("> PAS 4: TOT A PUNT. TRIPULACIÓ, CORDEU-VOS ELS CINTURONS.\n> MANTÉN PREMUT EL BOTÓ VERMELL IGNICIÓ FINS AL FINAL DEL COMPTE ENRERE.");
    enable(['ign']); holdOn = true;
    SH.onHold = v => { if (!done && active.includes('ign')) hold = v; };
  }
  const kd = e => { if (phase !== 5) return; if (e.code === 'Space' && holdOn) { e.preventDefault(); hold = true; } };
  const ku = e => { if (e.code === 'Space') hold = false; };
  addEventListener('keydown', kd); addEventListener('keyup', ku);
}
function takeoff() {
  scene = marsScene; camInit = true; marsScene.add(rover); placeRoverAtBase(); roverBottles.visible = false; beacon.visible = false; resetShip(); setNight(0);
  setObj('Enlairament!', "La nau surt de Mart cap a l'òrbita.");
  let t = 0, done = false; const pad = ship.userData.pad;
  upd = dt => {
    t += dt;
    const k = t - 2, up = k > 0 ? (k * k) * 1.6 + k * 2 : 0;
    ship.position.set(pad.x, pad.y + .3 + up, pad.z);
    if (k > 6) { ship.rotation.x = Math.min(.9, (k - 6) * .15); const nose = V(0, 0, -1).applyEuler(ship.rotation); ship.position.addScaledVector(nose, (k - 6) ** 2 * 3); }
    shipFlame.material.opacity = clamp(k + 1.5, 0, 1) * (.75 + Math.random() * .25); shipFlame.scale.setScalar(26 + Math.random() * 6);
    shipLight.intensity = clamp(k + 1.5, 0, 1) * 5;
    if (k > -1 && k < 5) emitDust(V(pad.x + (Math.random() - .5) * 40, pad.y, pad.z + (Math.random() - .5) * 40), 3, 6, 1.5, 4);
    setNight(clamp((t - 9) / 5, 0, .7));
    camSet(V(pad.x + 70, pad.y + 18 + up * .35, pad.z + 60), ship.position.clone().add(V(0, 12, 0)), dt, k > 0 ? 3 : 1.5);
    sunFollow(pad); updDust(dt);
    if (t > 13 && !done) { done = true; goPhase(6); }
  };
}

// ---------------- 6 · gravetat zero i missatge a la Terra
const ZG = { p: V(), v: V(), yaw: 0, pitch: 0, door: 0 };
// ---- cos de l'astronauta en primera persona
const FP = {};
function buildBody() {
  const fab = canvasTex(256, 256, (x, w, h) => {
    x.fillStyle = '#ecebe6'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) { const g = 200 + Math.random() * 45; x.fillStyle = `rgba(${g},${g},${g - 6},.35)`; x.fillRect(Math.random() * w, Math.random() * h, 2, 1); }
    x.strokeStyle = 'rgba(150,150,145,.55)'; x.lineWidth = 2; for (let y = 0; y < h; y += 64) { x.beginPath(); x.moveTo(0, y + 30); x.lineTo(w, y + 30); x.stroke(); }
  });
  fab.wrapS = fab.wrapT = THREE.RepeatWrapping; fab.repeat.set(2, 2);
  const suit = new THREE.MeshStandardMaterial({ map: fab, roughness: .92, metalness: 0 });
  const ring = std(0x9aa0a8, { metalness: .75, roughness: .3 }), glove = std(0x55595f, { roughness: .75 }), stripe = std(0xe06a2c, { roughness: .7 });
  const cyl = (r1, r2, h, m) => new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, 20), m);
  const arm = side => {
    const sh = new THREE.Group(); sh.position.set(side * .22, -.27, .06);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(.085, 20, 14), suit); sh.add(ball);
    const up = cyl(.078, .068, .32, suit); up.position.y = -.17; sh.add(up);
    const st = cyl(.081, .081, .05, stripe); st.position.y = -.1; sh.add(st);
    const el = new THREE.Group(); el.position.y = -.33; sh.add(el);
    const er = cyl(.072, .072, .05, ring); el.add(er);
    const fo = cyl(.068, .058, .27, suit); fo.position.y = -.15; el.add(fo);
    const wr = cyl(.064, .064, .045, ring); wr.position.y = -.3; el.add(wr);
    const hand = new THREE.Group(); hand.position.y = -.35; el.add(hand);
    const palm = new THREE.Mesh(new THREE.SphereGeometry(.055, 18, 12), glove); palm.scale.set(1.05, 1.15, .62); hand.add(palm);
    for (let k = 0; k < 4; k++) { const f = cyl(.013, .011, .075, glove); f.position.set((k - 1.5) * .024, -.085, -.01); f.rotation.x = .35 + k * .06; hand.add(f); }
    const th = cyl(.014, .012, .06, glove); th.position.set(side * -.055, -.03, -.025); th.rotation.z = side * .9; hand.add(th);
    return { sh, el, hand, side };
  };
  FP.arms = [arm(-1), arm(1)];
  FP.armRoot = new THREE.Group(); FP.arms.forEach(a => FP.armRoot.add(a.sh));
  // tors i cames (orientats segons el gir)
  const b = new THREE.Group(); FP.body = b;
  const chest = cyl(.2, .19, .5, suit); chest.position.y = -.62; b.add(chest);
  const pack = new THREE.Mesh(new THREE.BoxGeometry(.26, .16, .08), std(0xd9d6cf, { roughness: .6 })); pack.position.set(0, -.55, -.2); b.add(pack);
  const scrT = canvasTex(128, 64, (x, w, h) => { x.fillStyle = '#02121a'; x.fillRect(0, 0, w, h); x.fillStyle = '#7fe8ff'; x.font = 'bold 18px monospace'; x.fillText('O2 100%', 10, 26); x.fillText('P 4.3', 10, 50); });
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(.12, .06), new THREE.MeshBasicMaterial({ map: scrT, toneMapped: false })); scr.position.set(-.05, -.51, -.243); scr.rotation.x = -Math.PI / 2 + .25; scr.rotation.y = Math.PI; b.add(scr);
  [[.06, 0xe5483b], [.1, 0x2fa35b]].forEach(([x, c]) => { const k = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, .02, 12), std(c, { emissive: C(c), emissiveIntensity: .6 })); k.rotation.x = Math.PI / 2; k.position.set(x, -.53, -.245); b.add(k); });
  const belt = cyl(.205, .205, .06, ring); belt.position.y = -.9; b.add(belt);
  FP.legs = [-1, 1].map(sd => {
    const hip = new THREE.Group(); hip.position.set(sd * .1, -.93, 0); b.add(hip);
    const th = cyl(.095, .085, .44, suit); th.position.y = -.22; hip.add(th);
    const kn = new THREE.Group(); kn.position.y = -.45; hip.add(kn);
    kn.add(cyl(.087, .087, .05, ring));
    const sn = cyl(.082, .072, .42, suit); sn.position.y = -.22; kn.add(sn);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(.13, .1, .26), std(0x6b6f75, { roughness: .8 })); boot.position.set(0, -.46, -.06); kn.add(boot);
    return { hip, kn, sd };
  });
  [FP.armRoot, b].forEach(o => o.traverse(m => { if (m.isMesh) { m.castShadow = false; m.receiveShadow = false; } }));
}
function updBody(t, thr, reach) {
  if (!FP.body) return;
  FP.body.position.copy(cam.position); FP.body.rotation.set(0, ZG.yaw, 0);
  FP.legs.forEach((l, i) => { l.hip.rotation.x = .25 + Math.sin(t * .7 + i * 2) * .12; l.hip.rotation.z = l.sd * (.06 + Math.sin(t * .5 + i) * .03); l.kn.rotation.x = -.35 - Math.sin(t * .7 + i * 2 + .6) * .15; });
  FP.swim = (FP.swim || 0) + (thr > 0 ? 1 : 0) * .016 * 4.5;
  FP.arms.forEach((a, i) => {
    const idle = Math.sin(t * .8 + i * 1.3);
    let th = 1.3 + idle * .06, el = .3 + Math.sin(t * .9 + i) * .05;
    if (thr > 0) { const c = Math.sin(FP.swim + i * Math.PI); th = 1.25 + c * .3; el = .25 - c * .2; }
    if (reach && a.side > 0) { th = 1.55; el = .02; }
    a.sh.rotation.x = lerp(a.sh.rotation.x, th, .1); a.el.rotation.x = lerp(a.el.rotation.x, el, .1);
    a.sh.rotation.z = a.side * (.12 + idle * .02); a.hand.rotation.set(-.2, 0, a.side * .25);
  });
}
function phBoard() {
  scene = SH.scene; bridgeMode(false); o2Target = 100; setDoor(1); SH.doorLight.material.color.copy(C(0xe5483b));
  SH.stand.forEach(a => a.visible = false); SH.float.forEach(a => a.visible = true); SH.junk.forEach(a => a.visible = true); SH.cglow.visible = SH.clabel.visible = false;
  SH.pick.forEach(o => o.userData.enabled = false);
  const target = V(-1.0, 1.4, -3.3);
  $('act').textContent = 'Seu als controls (E)'; ACT = () => { show('act', false); show('drive', false); show('keys', false); phIgnite(); };
  const ax = SH.axis;
  ZG.p.set(ax.x - .32, 11.6, ax.z + .1); ZG.v.set(0, 0, 0); ZG.yaw = .45; ZG.pitch = -1.2; ZG.door = 0;
  setObj('A bord de la nau', "Baixa pel túnel fins a la sala de control i seu als <b>controls</b>.");
  show('drive', true); show('keys', true); $('keys').textContent = 'Fletxes o WASD per moure\'t · arrossega per mirar';
  msg('Gravetat zero!', "Ja sou a bord. Dins la nau no hi ha gravetat: <b>sures</b>!<br>Baixa pel túnel fins a la sala de control i seu davant del <b>panell de control</b> (la consola amb els botons de colors, davant del finestral).", [{ t: "D'acord", fn: hideMsg }]);
  let t = 0, near = false;
  upd = dt => {
    t += dt;
    const thr = busy || !$('msg').classList.contains('hide') || TERM.on ? 0 : (keys.up ? 1 : 0) - (keys.down ? 1 : 0);
    const turn = TERM.on ? 0 : (keys.left ? 1 : 0) - (keys.right ? 1 : 0);
    ZG.yaw += turn * 1.3 * dt;
    const f = V(-Math.sin(ZG.yaw) * Math.cos(ZG.pitch), Math.sin(ZG.pitch), -Math.cos(ZG.yaw) * Math.cos(ZG.pitch));
    ZG.v.addScaledVector(f, thr * 2.4 * dt); ZG.v.multiplyScalar(Math.exp(-dt * .9));
    if (ZG.v.length() > 2.6) ZG.v.multiplyScalar(2.6 / ZG.v.length());
    const wasShaft = ZG.p.y > 4.2, p = ZG.p.addScaledVector(ZG.v, dt);
    const rx = p.x - ax.x, rz = p.z - ax.z, rr = Math.hypot(rx, rz);
    if (wasShaft) {
      if (rr > .4) { p.x = ax.x + rx / rr * .4; p.z = ax.z + rz / rr * .4; }
      if (p.y > 13) { p.y = 13; ZG.v.y = Math.min(0, ZG.v.y); }
      if (ZG.door < .7 && p.y < 4.9) { p.y = 4.9; ZG.v.y = Math.max(0, ZG.v.y); }
    } else {
      p.x = clamp(p.x, -2.6, 2.6); p.z = clamp(p.z, -4.4, 4.5); if (p.y < .45) p.y = .45;
      if (p.y > 4.0 && rr > .4) { p.y = 4.0; ZG.v.y = Math.min(0, ZG.v.y); }
    }
    if (p.y < 8.5) ZG.door = Math.min(1, ZG.door + dt * .7);
    SH.hatch.rotation.z = -ZG.door * 1.7;
    cam.position.copy(p); cam.position.y += Math.sin(t * 1.3) * .03;
    cam.rotation.set(ZG.pitch, ZG.yaw, reduce ? 0 : Math.sin(t * .45) * .05, 'YXZ');
    SH.float.forEach((a, i) => { a.position.y = a.userData.p.y + Math.sin(t * .6 + i * 2) * .25; a.rotation.y = a.userData.r.y + t * .08 * (i % 2 ? 1 : -1); a.rotation.z = a.userData.r.z + Math.sin(t * .4 + i) * .2; });
    SH.junk.forEach((o, i) => { o.position.y = o.userData.p.y + Math.sin(t * .5 + i) * .3; o.rotation.x = t * (.2 + i * .07); o.rotation.z = t * (.15 - i * .05); });
    SH.globe.rotation.y += dt * .01;
    const d = p.distanceTo(target);
    if ((d < 2.3) !== near && phase === 5 && !SH.seated) { near = d < 2.3; show('act', near); }
  };
}
function phOrbit() {
  scene = SH.scene; bridgeMode(true); o2Target = 100; setDoor(0); SH.doorLight.material.color.copy(C(0x2fa35b));
  setObj('Missatge a la Terra', "Ja sou en camí. Envia un missatge al Centre de Control.");
  $('act').textContent = 'Obre les comunicacions (E)'; ACT = openTerm;
  msg('Camí de la Terra!', "La nau ja s'allunya de Mart amb tota la tripulació a bord. És hora d'avisar la Terra: obre les <b>comunicacions</b> i envia el missatge.", [{ t: 'Obre les comunicacions ▶', fn: () => { hideMsg(); openTerm(); } }]);
  show('act', true);
  let t = 0;
  upd = dt => {
    t += dt;
    camSet(V(.95 + Math.sin(t * .3) * .05, 1.7 + Math.sin(t * .7) * .05, -2.35), V(1.4, 1.35, -4.6), dt, 2);
    SH.float.forEach((a, i) => { a.position.y = a.userData.p.y + Math.sin(t * .6 + i * 2) * .25; a.rotation.y = a.userData.r.y + t * .08 * (i % 2 ? 1 : -1); a.rotation.z = a.userData.r.z + Math.sin(t * .4 + i) * .2; });
    SH.junk.forEach((o, i) => { o.position.y = o.userData.p.y + Math.sin(t * .5 + i) * .3; o.rotation.x = t * (.2 + i * .07); o.rotation.z = t * (.15 - i * .05); });
    SH.globe.rotation.y += dt * .01; SH.globe.position.z -= dt * 1.2;
    SH.cglow.material.opacity = .3 + Math.sin(t * 3) * .2;
    if (TERM.on) { show('act', false); rainStep(dt); } else if (!busy && $('msg').classList.contains('hide')) show('act', true);
  };
}
canvas.addEventListener('pointermove', e => { if (phase === 5 && !SH.seated && orbit.drag) { ZG.yaw -= (e.movementX || 0) * .005; ZG.pitch = clamp(ZG.pitch - (e.movementY || 0) * .005, -1.5, 1.5); } });
let ACT = () => { };
$('act').onclick = () => ACT();
addEventListener('keydown', e => { if (e.code === 'KeyE' && !$('act').classList.contains('hide')) ACT(); });

// ---------------- terminal verd
const TERM = { on: false, cols: [], t: 0 };
const tscr = $('tscr');
function tline(txt, cls = '') { const p = document.createElement('p'); if (cls) p.className = cls; p.textContent = txt; tscr.appendChild(p); tscr.scrollTop = 1e6; return p; }
function typeLines(lines, done, i = 0) {
  if (!TERM.on) return;
  if (i >= lines.length) { done(); return; }
  const p = tline('', 'cur'); let k = 0; const s = lines[i];
  const tick = () => { if (!TERM.on) return; k += 2; p.textContent = s.slice(0, k); if (k < s.length) setTimeout(tick, 18); else { p.className = ''; setTimeout(() => typeLines(lines, done, i + 1), 180); } };
  tick();
}
function rainStep(dt) {
  const c = $('rain'); if (!c) return;
  if (c.width !== innerWidth) { c.width = innerWidth; c.height = innerHeight; TERM.cols = Array.from({ length: Math.ceil(innerWidth / 18) }, () => Math.random() * -50); }
  TERM.t += dt; if (TERM.t < .06) return; TERM.t = 0;
  const x = c.getContext('2d'); x.fillStyle = 'rgba(0,0,0,.12)'; x.fillRect(0, 0, c.width, c.height);
  x.fillStyle = '#39ff6a'; x.font = '18px VT323, monospace';
  const ch = 'H2OCNaClFeHeAr0123456789ABCDEFXYZ';
  TERM.cols.forEach((y, i) => { x.fillText(ch[Math.floor(Math.random() * ch.length)], i * 18, y * 18); TERM.cols[i] = y * 18 > c.height && Math.random() > .975 ? 0 : y + 1; });
}
function openTerm() {
  if (TERM.on) return;
  R.render(scene, cam); try { DRAFT.shot = canvas.toDataURL('image/jpeg', .85); } catch (e) { DRAFT.shot = null; }
  TERM.on = true; show('term', true); show('act', false); show('drive', false); show('keys', false); tscr.innerHTML = '';
  keys.up = keys.down = keys.left = keys.right = false; loadPDF();
  const delay = 3 + Math.floor(Math.random() * 20);
  typeLines(['> ARES-7 · SISTEMA DE COMUNICACIONS', '> CONNECTANT AMB LA TERRA ............ OK', `> RETARD DEL SENYAL: ${delay} MINUTS (LA LLUM TRIGA ENTRE 3 I 22)`, "> ESCRIU EL MISSATGE PER AL CENTRE DE CONTROL"], form);
  function form() {
    const f = document.createElement('div');
    f.innerHTML = `<label for="fn">NOM I COGNOMS:</label><input id="fn" autocomplete="name" value="${esc(DRAFT.n)}">
      <label for="fg">GRUP:</label><input id="fg" value="${esc(DRAFT.g)}">
      <p>&gt; ESCRIU UN MISSATGE PER INFORMAR LA TERRA QUE HEU TROBAT LA TRIPULACIÓ I QUE TORNEU A CASA.</p>
      <label for="ft">MISSATGE:</label><textarea id="ft" spellcheck="false">${esc(DRAFT.t)}</textarea>
      <p>&gt; INFORME DE LA MISSIÓ: A PARTIR DE LES PISTES (LES NOTES DE L'EQUIP), EXPLICA QUÈ LI VA PASSAR A LA TRIPULACIÓ DE L'ARES-7.</p>
      <label for="fx">INFORME:</label><textarea id="fx" spellcheck="false">${esc(DRAFT.x)}</textarea>
      <div><button class="tb" id="tnext" type="button">[ SEGÜENT ▶ ]</button><button class="tb" id="tclose" type="button">[ TANCAR ]</button></div><p id="terr" class="err"></p>`;
    tscr.appendChild(f); $('fn').focus({ preventScroll: true });
    ['fn', 'fg', 'ft', 'fx'].forEach((id, i) => $(id).addEventListener('input', e => { DRAFT['ngtx'[i]] = e.target.value; snap(); }));
    $('tclose').onclick = closeTerm;
    $('tnext').onclick = () => {
      const n = $('fn').value.trim(), t = $('ft').value.trim(), words = t.split(/\s+/).filter(Boolean).length;
      if (!n) { $('terr').textContent = '> ERROR: FALTA EL NOM.'; $('fn').focus(); return; }
      if (words < 8) { $('terr').textContent = `> ERROR: MISSATGE MASSA CURT (${words} PARAULES). MÍNIM 8.`; $('ft').focus(); return; }
      const x = String($('fx').value || '').trim(), wx = x.split(/\s+/).filter(Boolean).length;
      if (wx < 20) { $('terr').textContent = `> ERROR: INFORME MASSA CURT (${wx} PARAULES). MÍNIM 20. EXPLICA QUÈ VA PASSAR, PAS A PAS.`; $('fx').focus(); return; }
      DRAFT.n = n; DRAFT.g = $('fg').value.trim(); DRAFT.t = t; DRAFT.x = x; snap();
      f.remove(); tline('> ' + n.toUpperCase() + (DRAFT.g ? ' · ' + DRAFT.g.toUpperCase() : '')); tline(t); tline('> INFORME:'); tline(x);
      typeLines(['> ABANS D\'ENVIAR: INFORME D\'AUTOAVALUACIÓ DE L\'ASTRONAUTA.', '> TRIA EL TEU RANG EN CADA LÍNIA.'], selfEval);
    };
  }
  function selfEval() {
    const ALL = SKILLS.concat(HABITS);
    const pages = [[0, 4, 'PART 1 · QUÈ HE APRÈS (1/2)', 'CADET = ENCARA EM COSTA · PILOT = HO FAIG AMB AJUDA · COMANDANT = HO SÉ FER I EXPLICAR'],
      [4, 8, 'PART 1 · QUÈ HE APRÈS (2/2)', 'CADET = ENCARA EM COSTA · PILOT = HO FAIG AMB AJUDA · COMANDANT = HO SÉ FER I EXPLICAR'],
      [8, ALL.length, 'PART 2 · COM HE TREBALLAT', 'CADET = GAIREBÉ MAI · PILOT = A VEGADES · COMANDANT = SEMPRE']];
    let pg = 0;
    const show = () => {
      const [a, b, title, legend] = pages[pg], last = pg === pages.length - 1;
      const f = document.createElement('div'); f.className = 'evpage';
      let h = `<p>&gt; ${title}<br>&gt; ${legend}</p>`;
      for (let i = a; i < b; i++) h += `<div class="sk"><p>${String(i + 1).padStart(2, '0')}. ${esc(ALL[i].toUpperCase())}</p><div role="radiogroup" aria-label="${esc(ALL[i])}">${RANKS.map((r, j) => `<button class="tb rk${DRAFT.ev[i] === j ? ' sel' : ''}" type="button" role="radio" aria-checked="${DRAFT.ev[i] === j}" data-i="${i}" data-j="${j}">[ ${r} ]</button>`).join('')}</div></div>`;
      h += `<div>${pg ? '<button class="tb" id="tback" type="button">[ ◀ ENRERE ]</button>' : ''}<button class="tb" id="tsend" type="button">${last ? '[ ENVIAR A LA TERRA ▶ ]' : '[ SEGÜENT ▶ ]'}</button></div><p id="terr" class="err"></p>`;
      f.innerHTML = h; tscr.appendChild(f); tscr.scrollTop = 1e6;
      f.querySelectorAll('.rk').forEach(bt => bt.onclick = () => {
        const i = +bt.dataset.i, j = +bt.dataset.j; DRAFT.ev[i] = j; snap();
        f.querySelectorAll(`.rk[data-i="${i}"]`).forEach(x => { const on = +x.dataset.j === j; x.classList.toggle('sel', on); x.setAttribute('aria-checked', String(on)); });
      });
      if (pg) $('tback').onclick = () => { f.remove(); pg--; show(); };
      $('tsend').onclick = () => {
        for (let i = a; i < b; i++) if (DRAFT.ev[i] === undefined || DRAFT.ev[i] === null) { $('terr').textContent = `> ERROR: FALTA TRIAR EL RANG DE LA LÍNIA ${i + 1}.`; return; }
        f.remove();
        if (!last) { pg++; show(); return; }
        ALL.forEach((k, i) => tline(`> ${String(i + 1).padStart(2, '0')} ${RANKS[DRAFT.ev[i]].padEnd(9, ' ')} · ${k}`));
        tline(`> RANG GLOBAL: ${rankGlobal()}`);
        const bar = tline(''); let pc = 0;
        const iv = setInterval(() => { pc += 4; const fill = Math.round(pc / 100 * 24); bar.textContent = `> TRANSMETENT [${'█'.repeat(fill)}${'░'.repeat(24 - fill)}] ${Math.min(100, pc)}%`; if (pc >= 100) { clearInterval(iv); after(); } }, 110);
      };
    };
    show();
  }
  function after() {
    typeLines(['> MISSATGE REBUT PEL CENTRE DE CONTROL.', `> CENTRE DE CONTROL: «ENHORABONA, ${DRAFT.n.split(' ')[0].toUpperCase()}! L'EQUIP ARES-7 TORNA A CASA GRÀCIES A VOSALTRES.»`], () => {
      const ok = DL && window.jspdf;
      if (!ok) tline("> FES UNA CAPTURA DE PANTALLA PER ENVIAR EL MISSATGE AL TEU PROFESSOR O PROFESSORA.");
      const b = document.createElement('div');
      b.innerHTML = (ok ? '<button class="tb" id="tpdf" type="button">[ DESCARREGAR PDF ]</button>' : '') + '<button class="tb" id="thome" type="button">[ TORNAR A LA TERRA ▶ ]</button>';
      tscr.appendChild(b); tscr.scrollTop = 1e6;
      if (ok) $('tpdf').onclick = () => savePDF();
      $('thome').onclick = () => { closeTerm(); fade(spaceEnding); };
      (ok ? $('tpdf') : $('thome')).focus({ preventScroll: true });
    });
  }
}
const SKILLS = ["Explico com és un àtom: protons, neutrons i electrons", "Trobo un element a la taula periòdica i llegeixo la seva casella", "Calculo protons, electrons i neutrons a partir de A i Z", "Llegeixo una fórmula: quants àtoms de cada element hi ha", "Distingeixo un element d'un compost", "Distingeixo substàncies pures i mescles homogènies i heterogènies", "Trio el mètode adequat per separar una mescla", "Entenc l'electròlisi de l'aigua"];
const HABITS = ["He preguntat els dubtes quan calia", "He aprofitat el temps a classe", "He fet el dossier net i ordenat", "He intentat fer les activitats pel meu compte abans de demanar ajuda"];
const RANKS = ['CADET', 'PILOT', 'COMANDANT'];
function rankGlobal() { const v = DRAFT.ev.slice(0, SKILLS.length), m = v.reduce((a, b) => a + b, 0) / SKILLS.length; return RANKS[m >= 1.5 ? 2 : m >= .75 ? 1 : 0]; }
function closeTerm() { TERM.on = false; show('term', false); if (phase === 6) { show('drive', true); show('keys', true); } }
let DL = null;
try { if (window.claude && window.claude.use) window.claude.use('downloads').then(d => { DL = d; }, () => { }); } catch (e) { }
if (!(window.claude && window.claude.use)) DL = { save: ({ filename, data }) => { const u = URL.createObjectURL(data), a = document.createElement('a'); a.href = u; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); return Promise.resolve(); } };
const DRAFT = { n: '', g: '', t: '', x: '', ev: [] };
const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
function loadPDF() {
  if (window.jspdf || loadPDF.p) return loadPDF.p;
  loadPDF.p = new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js'; sc.onload = res; sc.onerror = rej; document.head.appendChild(sc); });
  loadPDF.p.catch(() => { }); return loadPDF.p;
}
function pdfText(t) {
  return String(t).normalize('NFC').replace(/[\u2080-\u2089]/g, d => String.fromCharCode(d.charCodeAt(0) - 0x2050)).replace(/[\u2070\u00b9\u00b2\u00b3\u2074-\u2079]/g, '').replace(/→/g, '->').replace(/[^\x00-\xFF\u2018\u2019\u201C\u201D\u2013\u2014\u2026\u20AC]/g, '');
}
function savePDF() {
  const { jsPDF } = window.jspdf, d = new jsPDF({ unit: 'mm', format: 'a4' }), Wd = 210;
  const NAVY = [14, 26, 43], GOLD = [196, 154, 58], INK = [24, 28, 36], GREY = [110, 116, 126];
  const now = new Date(), date = now.toLocaleDateString('ca-ES', { day: 'numeric', month: 'long', year: 'numeric' });
  // capçalera
  d.setFillColor(...NAVY); d.rect(0, 0, Wd, 40, 'F'); d.setFillColor(...GOLD); d.rect(0, 40, Wd, 1.2, 'F');
  for (let i = 0; i < 60; i++) { d.setFillColor(255, 255, 255); d.circle(8 + ((i * 37) % 150), 4 + ((i * 53) % 32), (i % 5 === 0) ? .35 : .18, 'F'); }
  d.setTextColor(...GOLD); d.setFont('helvetica', 'bold'); d.setFontSize(8.5); d.setCharSpace(1.5); d.text('MISSIÓ MART  ·  BASE ARES-7  ·  2n ESO', 15, 14); d.setCharSpace(0);
  d.setTextColor(255, 255, 255); d.setFontSize(23); d.text('Certificat de missió complerta', 15, 28);
  // emblema
  const ex = 182, ey = 20;
  d.setFillColor(...NAVY); d.setDrawColor(...GOLD); d.setLineWidth(1.1); d.circle(ex, ey, 14, 'FD');
  d.setFillColor(193, 84, 42); d.circle(ex, ey + 1, 7.5, 'F'); d.setFillColor(150, 60, 28); d.circle(ex + 2.2, ey + 2.5, 2, 'F'); d.circle(ex - 3, ey - 1, 1.2, 'F');
  d.setDrawColor(255, 255, 255); d.setLineWidth(.45); d.ellipse(ex, ey + 1, 11.5, 3.6, 'S');
  d.setFillColor(255, 255, 255); [[-8, -8], [7, -9], [10, 6], [-10, 7]].forEach(([a, b]) => d.circle(ex + a, ey + b, .5, 'F'));
  d.setTextColor(...GOLD); d.setFontSize(5.5); d.text('ARES-7', ex, ey - 9.6, { align: 'center' });
  // atorgament
  let y = 54;
  d.setTextColor(...GREY); d.setFont('times', 'italic'); d.setFontSize(13); d.text('Es certifica que', Wd / 2, y, { align: 'center' }); y += 11;
  d.setTextColor(...INK); d.setFont('helvetica', 'bold'); d.setFontSize(24); d.text(pdfText(DRAFT.n), Wd / 2, y, { align: 'center' });
  d.setDrawColor(...GOLD); d.setLineWidth(.5); d.line(55, y + 3, 155, y + 3); y += 9;
  d.setFont('helvetica', 'normal'); d.setFontSize(10); d.setTextColor(...GREY); d.text(pdfText((DRAFT.g ? 'Grup ' + DRAFT.g + '  ·  ' : '') + date), Wd / 2, y, { align: 'center' }); y += 9;
  d.setTextColor(...INK); d.setFontSize(10.5);
  const txt = "ha completat amb èxit la missió de rescat a Mart: ha fabricat oxigen amb l'electròlisi de l'aigua, ha conduït el rover fins a la Cova del Gel, ha rescatat la tripulació de la base Ares-7 i l'ha portat de tornada a casa. Enhorabona, astronauta!";
  const tl = d.splitTextToSize(txt, 150); d.text(tl, Wd / 2, y, { align: 'center', lineHeightFactor: 1.4 }); y += tl.length * 5.2 + 6;
  // foto + rang
  const ph = 36, pw = Math.min(100, ph * canvas.width / canvas.height);
  if (DRAFT.shot) { d.addImage(DRAFT.shot, 'JPEG', 15, y, pw, ph); d.setDrawColor(...NAVY); d.setLineWidth(.6); d.rect(15, y, pw, ph); }
  const bx = DRAFT.shot ? 15 + pw + 8 : 60, bw = 195 - bx;
  d.setFillColor(246, 242, 232); d.setDrawColor(...GOLD); d.setLineWidth(.8); d.roundedRect(bx, y, bw, ph, 3, 3, 'FD');
  d.setTextColor(...GREY); d.setFont('helvetica', 'bold'); d.setFontSize(8); d.setCharSpace(1.2); d.text('RANG ASSOLIT', bx + bw / 2, y + 7, { align: 'center' }); d.setCharSpace(0);
  d.setTextColor(...NAVY); d.setFontSize(20); d.text(rankGlobal(), bx + bw / 2, y + 16, { align: 'center' });
  d.setDrawColor(...GOLD); d.line(bx + 10, y + 20, bx + bw - 10, y + 20);
  d.setFont('helvetica', 'normal'); d.setFontSize(9); d.setTextColor(...INK);
  d.text(`Punts de control encertats a la primera`, bx + bw / 2, y + 26, { align: 'center' });
  d.setFont('helvetica', 'bold'); d.setFontSize(12); d.text(`${SCORE.ok} de ${SCORE.tot}`, bx + bw / 2, y + 32, { align: 'center' });
  y += ph + 8;
  // transmissió + informe (dues columnes)
  const textBox = (title, body, x0, w, maxH) => {
    d.setTextColor(...NAVY); d.setFont('helvetica', 'bold'); d.setFontSize(9.5); d.setCharSpace(.8); d.text(title, x0, y); d.setCharSpace(0);
    d.setFont('times', 'italic'); let fs = 10, ls;
    do { d.setFontSize(fs); ls = d.splitTextToSize(pdfText(body), w - 8); if (ls.length * fs * .42 + 6 <= maxH || fs <= 7.5) break; fs -= .5; } while (true);
    const lh = fs * .42, maxL = Math.floor((maxH - 6) / lh); if (ls.length > maxL) { ls = ls.slice(0, maxL); ls[maxL - 1] += '…'; }
    d.setFillColor(242, 244, 247); d.rect(x0, y + 2.5, w, maxH, 'F'); d.setFillColor(...GOLD); d.rect(x0, y + 2.5, 1.2, maxH, 'F');
    d.setTextColor(...INK); d.text(ls, x0 + 5, y + 7 + lh * .6);
  };
  textBox('TRANSMISSIÓ A LA TERRA', '«' + DRAFT.t + '»', 15, 87, 32);
  textBox('INFORME: QUÈ LI VA PASSAR A LA TRIPULACIÓ', DRAFT.x || '', 108, 87, 32);
  y += 32 + 9;
  // autoavaluació
  const table = (title, legend, items, off) => {
    d.setFont('helvetica', 'bold'); d.setFontSize(9.5); d.setTextColor(...NAVY); d.setCharSpace(.8); d.text(title, 15, y); d.setCharSpace(0);
    d.setFont('helvetica', 'normal'); d.setFontSize(7.5); d.setTextColor(...GREY); d.text(legend, 195, y, { align: 'right' }); y += 2;
    d.setFillColor(...NAVY); d.rect(15, y, 180, 5, 'F'); d.setTextColor(255, 255, 255); d.setFont('helvetica', 'bold'); d.setFontSize(8);
    ['Cadet', 'Pilot', 'Comandant'].forEach((r, j) => d.text(r, 143 + j * 18, y + 3.5, { align: 'center' })); y += 5;
    d.setFont('helvetica', 'normal'); d.setFontSize(8.5); d.setTextColor(...INK);
    items.forEach((k, i) => { if (i % 2 === 0) { d.setFillColor(246, 247, 249); d.rect(15, y, 180, 4.6, 'F'); } d.text(pdfText(k), 18, y + 3.3);
      [0, 1, 2].forEach(j => { const cx = 143 + j * 18; d.setDrawColor(...NAVY); d.setLineWidth(.3); d.circle(cx, y + 2.3, 1.3); if (DRAFT.ev[off + i] === j) { d.setFillColor(...GOLD); d.circle(cx, y + 2.3, 1.3, 'FD'); } }); y += 4.6; });
    y += 5;
  };
  table('AUTOAVALUACIÓ · QUÈ HE APRÈS', 'Cadet: encara em costa · Pilot: amb ajuda · Comandant: ho sé fer i explicar', SKILLS, 0);
  table('AUTOAVALUACIÓ · COM HE TREBALLAT', 'Cadet: gairebé mai · Pilot: a vegades · Comandant: sempre', HABITS, SKILLS.length);
  // signatures
  y = Math.max(y + 4, 266);
  d.setDrawColor(...INK); d.setLineWidth(.3); d.line(25, y, 90, y); d.line(120, y, 185, y);
  d.setFont('times', 'italic'); d.setFontSize(10); d.setTextColor(...INK); d.text('Laia Ferrer', 57.5, y - 2, { align: 'center' }); d.text('Centre de Control', 152.5, y - 2, { align: 'center' });
  d.setFont('helvetica', 'normal'); d.setFontSize(7.5); d.setTextColor(...GREY); d.text('Comandant de la base Ares-7', 57.5, y + 4, { align: 'center' }); d.text('Missió Mart · Física i Química', 152.5, y + 4, { align: 'center' });
  d.setFillColor(...NAVY); d.rect(0, 291, Wd, 6, 'F');
  const fname = 'Certificat_Missio_Mart_' + (DRAFT.n.normalize('NFD').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'alumne') + '.pdf';
  DL.save({ filename: fname, data: d.output('blob') }).then(() => tline("> PDF DESAT. ENVIA'L AL TEU PROFESSOR O PROFESSORA."), e => {
    if (e && e.code === 'declined') tline("> NO S'HA DESAT. POTS TORNAR-HO A PROVAR.", 'err');
    else tline("> NO S'HA POGUT DESAR EL PDF. FES UNA CAPTURA DE PANTALLA.", 'err');
  });
}
function snap() { try { window.claude && window.claude.hot && window.claude.hot.snapshot(() => ({ phase, draft: { n: DRAFT.n, g: DRAFT.g, t: DRAFT.t, x: DRAFT.x, ev: DRAFT.ev } })); } catch (e) { } }
function spaceEnding() {
  scene = spaceScene; spaceScene.add(ship); camInit = true; ship.rotation.set(0, 0, 0);
  show('visor', false); if (cam.parent) cam.parent.remove(cam); cam.fov = 55; cam.updateProjectionMatrix();
  show('drive', false); show('keys', false); show('act', false);
  let t = 0, ended = false;
  upd = dt => {
    t += dt; SP.mars.rotation.y += dt * .02;
    const vx = 5, vy = 2, vz = 16;
    ship.position.set(-30 + t * vx, 50 + t * vy, 115 + t * vz); ship.rotation.set(-.08, Math.atan2(vx, vz) + Math.PI, 0);
    shipFlame.material.opacity = .9; shipLight.intensity = 2;
    camSet(V(40, 70, 330), V(-5, 25, 150), dt, 2);
    if (t > 5 && !ended) {
      ended = true; markDone(3); setObj('Missió complerta!', "L'equip Ares-7 torna a casa.");
      msg('MISSIÓ COMPLERTA!', `Has fet servir la química per salvar l'equip:<br>• L'aigua és un <b>compost</b>: es pot descompondre.<br>• Amb l'<b>electròlisi</b> vam obtenir els seus elements: <b>2 H₂O → 2 H₂ + O₂</b>.<br>• L'<b>hidrogen</b> i l'<b>oxigen</b> han fet funcionar el motor de la nau.<br><br>Preguntes encertades a la primera: <b>${SCORE.ok} de ${SCORE.tot}</b>`, [{ t: "Torna a l'inici", cls: 'alt', fn: () => { O2 = 46; o2Target = null; goPhase(0); } }]);
    }
  };
}
function resetShip() { marsScene.add(ship); ship.position.copy(ship.userData.pad).add(V(0, .3, 0)); ship.rotation.set(0, .6, 0); shipFlame.material.opacity = 0; shipLight.intensity = 0; }
function setNight(n) { skyMat.uniforms.night.value = n; marsScene.fog.color.copy(SKY.hor).lerp(C(0x0a0a10), n); sun.intensity = 3.1 * (1 - n * .8); hemi.intensity = .85 * (1 - n * .7); }

// =====================================================================  CONDUCCIÓ
const keys = { up: false, down: false, left: false, right: false };
let auto = false;
const KM = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
addEventListener('keydown', e => { if (/INPUT|TEXTAREA/.test((e.target && e.target.tagName) || '')) return; const k = KM[e.code]; if (k && (phase === 3 || phase === 4 || (phase === 5 && !SH.seated)) && !quizOpen && !TERM.on) { keys[k] = true; e.preventDefault(); } });
addEventListener('keyup', e => { const k = KM[e.code]; if (k) keys[k] = false; });
addEventListener('blur', () => { keys.up = keys.down = keys.left = keys.right = false; });
document.querySelectorAll('#drive button').forEach(b => {
  const k = b.dataset.k, on = v => { keys[k] = v; b.classList.toggle('on', v); };
  b.addEventListener('pointerdown', e => { e.preventDefault(); on(true); try { b.setPointerCapture(e.pointerId); } catch (x) { } });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(ev => b.addEventListener(ev, () => on(false)));
  b.addEventListener('contextmenu', e => e.preventDefault());
});
$('auto').onclick = () => { auto = !auto; $('auto').textContent = 'Pilot automàtic: ' + (auto ? 'SÍ' : 'NO'); $('auto').classList.toggle('ok', auto); };
const rv = { x: 0, z: 0, y: 0, yaw: 0, v: 0, pitch: 0, roll: 0 };
function placeRoverAtBase() {
  const s = P.route[0].clone().add(V(14, 0, -20)); rv.x = s.x; rv.z = s.z; rv.v = 0;
  const n = P.route[2]; rv.yaw = Math.atan2(n.x - s.x, n.z - s.z); rv.pitch = rv.roll = 0; rv.y = heightAt(rv.x, rv.z);
  applyRover(); trail.pts = [[], []]; trail.mesh.forEach(m => m && marsScene.remove(m)); trail.mesh = [null, null]; trail.last = null;
}
function autoSteer(cave) {
  let tgt;
  if (cave) { const t = Math.min(1, caveNearest(rover.position) + .06); tgt = CV.curve.getPointAt(t); if (t > .99) tgt = CV.camp; }
  else {
    const rt = P.route; let bi = 0, bd = 1e9;
    for (let i = 0; i < rt.length; i++) { const d = Math.hypot(rt[i].x - rv.x, rt[i].z - rv.z); if (d < bd) { bd = d; bi = i; } }
    const nxt = Math.min(rt.length - 1, bi + 1), a = rt[bi], b = rt[nxt];
    const seg = Math.hypot(b.x - a.x, b.z - a.z) || 1, t = clamp(((rv.x - a.x) * (b.x - a.x) + (rv.z - a.z) * (b.z - a.z)) / (seg * seg), 0, 1);
    tgt = a.clone().lerp(b, Math.min(1, t + 14 / seg));
    if (bi === rt.length - 1 || (nxt === rt.length - 1 && t > .7)) tgt = P.mouth;
  }
  const want = Math.atan2(tgt.x - rv.x, tgt.z - rv.z), d = angDiff(rv.yaw, want);
  return { steer: clamp(d * 2.2, -1, 1), thr: Math.abs(d) > .6 ? .35 : 1 };
}
function driveStep(dt, cave = false) {
  let thr = (keys.up ? 1 : 0) - (keys.down ? 1 : 0), steer = (keys.left ? 1 : 0) - (keys.right ? 1 : 0);
  if (auto && !keys.up && !keys.down && !keys.left && !keys.right) { const a = autoSteer(cave); thr = a.thr; steer = a.steer; }
  if (busy || quizOpen) { thr = steer = 0; rv.v *= Math.exp(-dt * 3); }
  const f = V(Math.sin(rv.yaw), 0, Math.cos(rv.yaw));
  const hAt = cave ? (x, z) => caveFloorAt(V(x, 0, z)).y : heightAt;
  const hF = hAt(rv.x + f.x * 1.5, rv.z + f.z * 1.5), hB = hAt(rv.x - f.x * 1.5, rv.z - f.z * 1.5);
  const grade = (hF - hB) / 3;
  let maxF = (cave ? 5 : 9) * clamp(1 - Math.max(0, grade) * 1.5, .1, 1);
  if (thr > 0) rv.v = Math.min(maxF, rv.v + thr * 3.4 * dt);
  else if (thr < 0) rv.v = Math.max(-3, rv.v + thr * 4 * dt);
  else rv.v *= Math.exp(-dt * 1.6);
  if (rv.v > maxF) rv.v = lerp(rv.v, maxF, damp(3, dt));
  rv.v -= grade * 2.2 * dt * (Math.abs(thr) > 0 ? .3 : 1);
  if (Math.abs(rv.v) < .02 && thr === 0) rv.v = 0;
  rv.yaw += steer * (.55 + Math.min(Math.abs(rv.v), 6) * .07) * dt * (rv.v < -.1 ? -1 : 1);
  let nx = rv.x + Math.sin(rv.yaw) * rv.v * dt, nz = rv.z + Math.cos(rv.yaw) * rv.v * dt;
  if (!cave) {
    nx = clamp(nx, -W / 2 + 40, W / 2 - 40); nz = clamp(nz, -W / 2 + 40, W / 2 - 40);
    const hit = rockHit(nx, nz);
    if (hit) { const dx = nx - hit.o.x, dz = nz - hit.o.z, d = hit.d || 1, push = hit.o.r + 1.5 - d; nx += dx / d * push; nz += dz / d * push; rv.v *= .6; }
  } else {
    const fl = caveFloorAt(V(nx, 0, nz));
    if (fl.cham) { const off = V(nx - CV.cham.x, 0, nz - CV.cham.z), l = off.length(), mx = 7.5; if (l > mx) { off.multiplyScalar(mx / l); nx = CV.cham.x + off.x; nz = CV.cham.z + off.z; rv.v *= .8; } }
    else { const off = V(nx - fl.c.x, 0, nz - fl.c.z), l = off.length(), mx = 2.6; if (l > mx) { off.multiplyScalar(mx / l); nx = fl.c.x + off.x; nz = fl.c.z + off.z; rv.v *= .8; } }
    if (fl.t < .01 && rv.v < 0) { rv.v = 0; }
  }
  rv.x = nx; rv.z = nz;
  const f2 = V(Math.sin(rv.yaw), 0, Math.cos(rv.yaw)), sd = V(f2.z, 0, -f2.x);
  const a1 = hAt(rv.x + f2.x * 1.4, rv.z + f2.z * 1.4), a2 = hAt(rv.x - f2.x * 1.4, rv.z - f2.z * 1.4), a3 = hAt(rv.x + sd.x * 1.15, rv.z + sd.z * 1.15), a4 = hAt(rv.x - sd.x * 1.15, rv.z - sd.z * 1.15);
  const ty = (a1 + a2 + a3 + a4) / 4;
  rv.y = lerp(rv.y, ty, damp(14, dt));
  rv.pitch = lerp(rv.pitch, Math.atan2(a2 - a1, 2.8), damp(8, dt));
  rv.roll = lerp(rv.roll, Math.atan2(a3 - a4, 2.3), damp(8, dt));
  applyRover();
  wheels.forEach(w => { w.rotation.x += rv.v * dt / .25; });
  if (!cave) {
    if (Math.abs(rv.v) > 1.2 && Math.random() < Math.abs(rv.v) * dt * 4) { const back = rover.position.clone().addScaledVector(f2, -1.8); emitDust(back, 1, 2.2, .5, 1.3); }
    updDust(dt); if (Math.abs(rv.v) > .3) updTrail();
  }
}
function applyRover() { rover.position.set(rv.x, rv.y, rv.z); rover.rotation.set(rv.pitch, rv.yaw, rv.roll, 'YXZ'); }

// =====================================================================  CÀMERA
const camP = V(), camL = V(); let camInit = true;
const orbit = { yaw: 0, pitch: 0, dist: 10, drag: false, px: 0, py: 0, idle: 0 };
canvas.addEventListener('pointerdown', e => { orbit.drag = true; orbit.px = e.clientX; orbit.py = e.clientY; try { canvas.setPointerCapture(e.pointerId); } catch (x) { } });
canvas.addEventListener('pointermove', e => { if (!orbit.drag || phase === 6) return; orbit.yaw -= (e.clientX - orbit.px) * .006; orbit.pitch = clamp(orbit.pitch + (e.clientY - orbit.py) * .004, -.35, .8); orbit.px = e.clientX; orbit.py = e.clientY; orbit.idle = 0; });
['pointerup', 'pointercancel'].forEach(ev => canvas.addEventListener(ev, () => { orbit.drag = false; }));
canvas.addEventListener('wheel', e => { orbit.dist = clamp(orbit.dist + e.deltaY * .01, 6, 22); e.preventDefault(); }, { passive: false });
function camSet(p, l, dt, k = 3) {
  if (camInit) { camP.copy(p); camL.copy(l); camInit = false; }
  camP.lerp(p, damp(k, dt)); camL.lerp(l, damp(k * 1.4, dt));
  if (scene === marsScene) camP.y = Math.max(camP.y, heightAt(camP.x, camP.z) + 1.2);
  cam.position.copy(camP); cam.lookAt(camL);
}
function camFollow(dt, cave = false) {
  if (!orbit.drag) { orbit.idle += dt; if (orbit.idle > 2.5) { orbit.yaw *= Math.exp(-dt * 1.5); orbit.pitch *= Math.exp(-dt * 1.5); } }
  const a = rv.yaw + orbit.yaw, d = cave ? Math.min(orbit.dist, 8) : orbit.dist;
  const p = V(rv.x - Math.sin(a) * d * Math.cos(orbit.pitch * .6), rv.y + 3.2 + d * .18 + orbit.pitch * d * .6, rv.z - Math.cos(a) * d * Math.cos(orbit.pitch * .6));
  if (cave) { const fl = caveFloorAt(p); p.y = clamp(p.y, fl.y + 1.2, fl.y + 5); }
  camSet(p, V(rv.x + Math.sin(rv.yaw) * 3, rv.y + 1.4, rv.z + Math.cos(rv.yaw) * 3), dt, cave ? 4 : 3.2);
}
function sunFollow(p) { sun.target.position.copy(p); sun.position.copy(p).addScaledVector(SKY.sunDir, 200); }

// =====================================================================  NAVEGACIÓ I MAPA
const MM = { r0: 270, r1: 850, c0: 170, c1: 750 };
const mmCtx = $('mm').getContext('2d');
let mmImg = null;
function navUpd() {
  const w = WP[Math.min(wpI, 3)], tgt = wpI >= 3 ? P.mouth : w.p, dx = tgt.x - rv.x, dz = tgt.z - rv.z, d = Math.hypot(dx, dz);
  const rel = angDiff(rv.yaw, Math.atan2(dx, dz));
  $('arrow').style.transform = `rotate(${-rel}rad)`;
  $('navt').innerHTML = `<b>${wpI >= 4 ? 'Entrada de la cova' : w.n}</b>${Math.round(d)} m`;
}
function drawMap() {
  const x = mmCtx, S = 400, sx = (S / (MM.c1 - MM.c0)), toPx = p => [(p.x / CELL + 511.5 - MM.c0) * sx, (p.z / CELL + 511.5 - MM.r0) * sx];
  if (!mmImg) {
    mmImg = document.createElement('canvas'); mmImg.width = mmImg.height = S; const c = mmImg.getContext('2d'), im = A.tcol.image, iw = im.width / 1024;
    c.drawImage(im, MM.c0 * iw, MM.r0 * iw, (MM.c1 - MM.c0) * iw, (MM.r1 - MM.r0) * iw, 0, 0, S, S);
    c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 3; c.setLineDash([8, 7]); c.beginPath();
    P.route.forEach((p, i) => { const [a, b] = toPx(p); i ? c.lineTo(a, b) : c.moveTo(a, b); }); c.stroke(); c.setLineDash([]);
    const [bx, by] = toPx(P.base); c.fillStyle = '#fff'; c.fillRect(bx - 9, by - 7, 18, 14); c.strokeStyle = '#14161f'; c.lineWidth = 2; c.strokeRect(bx - 9, by - 7, 18, 14);
    const [cx, cy] = toPx(P.mouth); c.strokeStyle = '#e5483b'; c.lineWidth = 5; c.beginPath(); c.moveTo(cx - 9, cy - 9); c.lineTo(cx + 9, cy + 9); c.moveTo(cx + 9, cy - 9); c.lineTo(cx - 9, cy + 9); c.stroke();
  }
  x.drawImage(mmImg, 0, 0);
  WP.forEach((w, i) => { const [a, b] = toPx(w.p); x.beginPath(); x.arc(a, b, 11, 0, 7); x.fillStyle = i < wpI ? '#2fa35b' : i === wpI ? '#ffd23f' : 'rgba(255,255,255,.7)'; x.fill(); x.strokeStyle = '#14161f'; x.lineWidth = 2.5; x.stroke(); x.fillStyle = '#14161f'; x.font = 'bold 14px Comic Neue, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(i + 1), a, b + 1); });
  const [rx, ry] = toPx(rover.position);
  x.save(); x.translate(rx, ry); x.rotate(Math.PI - rv.yaw); x.beginPath(); x.moveTo(0, -13); x.lineTo(9, 10); x.lineTo(0, 5); x.lineTo(-9, 10); x.closePath(); x.fillStyle = '#ffd23f'; x.fill(); x.strokeStyle = '#14161f'; x.lineWidth = 2.5; x.stroke(); x.restore();
}

// =====================================================================  INIT I BUCLE
let last = performance.now();
function init() {
  HD = new Float32Array(M * M); const raw = new Uint16Array(A.bin); for (let i = 0; i < M * M; i++) HD[i] = raw[i] / 1000;
  mats(); buildRover(); buildMars(); buildLab(); buildCave(); buildSpace();
  $('load').remove(); show('hud', true);
  let start = 0;
  try { const h = window.claude && window.claude.hot; if (h && h.data && typeof h.data.phase === 'number') start = clamp(h.data.phase, 0, 5); if (h && h.data && h.data.draft) Object.assign(DRAFT, h.data.draft); } catch (e) { }
  let prova = ''; try { prova = (new URLSearchParams(location.search).get('prova') || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); } catch (e) { }
  if (prova === 'MARINER4') start = 6;
  if (start >= 5) goPhase(start); else { startPhase(start); $('fade').style.opacity = 0; }
  last = performance.now(); requestAnimationFrame(loop);
}
function loop(now) {
  const dt = Math.min((now - last) / 1000, .05); last = now;
  upd(dt); updO2(dt);
  if (toastT > 0) { toastT -= dt; if (toastT <= 0) show('toast', false); }
  if (scene === marsScene) { beacon.userData.mat.uniforms.t.value += dt; beacon.userData.ring.scale.setScalar(1 + (now / 1000 % 1.5) * .4); }
  if (scene) R.render(scene, cam);
  requestAnimationFrame(loop);
}
})();
