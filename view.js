// Hornbill Express · © 2026 Kiu Kwan Tai. All rights reserved.
// Draws a Flight: chase camera behind the bird, 40 m scenery blocks, light by time of day.
import { THREE, BAKED, buildBird, buildChunk, buildMountains, buildClouds, copy, shared, CHUNK } from './models.js';
import { districtAt, DISTRICTS, LAP, STREET, BRIDGE_AT, clamp } from './game.js';

const TOD = {
  day: { top: '#3f9fd8', hor: '#dff3f2', sun: '#fff2d6', si: 3.0, hs: '#cfeaff', hg: '#8a9a6a', hi: 1.7, pos: [-22, 34, 16], water: '#2f9c9a', far: 215, cl: '#ffffff', mt: '#86b7b0', n: 0, rain: 0 },
  morning: { top: '#5aa9dc', hor: '#ffeecb', sun: '#fff0cc', si: 3.0, hs: '#dcecff', hg: '#9a9a72', hi: 1.7, pos: [24, 26, 12], water: '#35a5a4', far: 215, cl: '#fffaf0', mt: '#7fae96', n: 0, rain: 0 },
  gold: { top: '#ee7f55', hor: '#ffd98e', sun: '#ffc27a', si: 3.1, hs: '#ffd9b8', hg: '#8a6a7a', hi: 1.75, pos: [-24, 20, 14], water: '#c9796a', far: 205, cl: '#fff0d8', mt: '#c98078', n: 0.35, rain: 0 },
  night: { top: '#0d1440', hor: '#4a3a86', sun: '#a9b8ff', si: 1.5, hs: '#9aa4f0', hg: '#6a4a5a', hi: 2.1, pos: [18, 30, 10], water: '#1b2c66', far: 190, cl: '#3b3a7a', mt: '#37387a', n: 1, rain: 0 },
  storm: { top: '#2d4753', hor: '#8fa8a5', sun: '#d8e6e6', si: 1.4, hs: '#a9c2c4', hg: '#5c6a5a', hi: 1.8, pos: [-12, 34, 10], water: '#a08760', far: 135, cl: '#6b838c', mt: '#6d8786', n: 0.8, rain: 1 },
};
const PLAN = [['day', 'gold', 'storm', 'morning'], ['gold', 'night', 'storm', 'day'], ['night', 'morning', 'storm', 'gold']];
const LEVELS = [{ pr: 2, sh: 2048, n: 6 }, { pr: 1.5, sh: 1024, n: 6 }, { pr: 1.25, sh: 0, n: 5 }, { pr: 1, sh: 0, n: 5 }, { pr: 0.7, sh: 0, n: 4 }];
const V = (x, y, z) => new THREE.Vector3(x, y, z);

export function webglOK() { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2')); } catch (e) { return false; } }

export class View {
  constructor(canvas, { level = 1 } = {}) {
    this.canvas = canvas; const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.toneMapping = THREE.NeutralToneMapping; r.shadowMap.type = THREE.PCFShadowMap; this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(62, 1, 0.3, 700);
    this.scene.fog = new THREE.Fog('#ffffff', 60, 215); this.hemi = new THREE.HemisphereLight('#fff', '#888', 1.6); this.sun = new THREE.DirectionalLight('#fff', 3); this.scene.add(this.hemi, this.sun, this.sun.target);
    Object.assign(this.sun.shadow.camera, { left: -30, right: 30, top: 34, bottom: -24, near: 1, far: 130 }); this.sun.shadow.bias = -0.0008; this.sun.shadow.normalBias = 0.05;
    const basic = (o) => new THREE.MeshBasicMaterial(o);
    this.skyU = { a: { value: new THREE.Color() }, b: { value: new THREE.Color() } };
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(420, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: this.skyU, vertexShader: 'varying float h;void main(){h=normalize(position).y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform vec3 a;uniform vec3 b;varying float h;void main(){gl_FragColor=vec4(mix(b,a,smoothstep(0.0,0.5,h)),1.);\n#include <colorspace_fragment>\n}' }));
    this.mt = new THREE.Mesh(buildMountains(), new THREE.MeshLambertMaterial({ fog: false })); this.mt.position.set(0, 0, -260); this.mt.scale.set(1.5, 1.3, 1);
    this.clouds = new THREE.Mesh(buildClouds(), new THREE.MeshLambertMaterial({ fog: false })); this.clouds.position.z = -230;
    this.stars = this.points(150, () => V(Math.random() * 520 - 260, 25 + Math.random() * 190, -290), 2.2); this.stars.material.sizeAttenuation = false;
    this.haze = new THREE.Mesh(new THREE.PlaneGeometry(900, 40).translate(0, 20, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { b: this.skyU.b }, vertexShader: 'varying float h;void main(){h=uv.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform vec3 b;varying float h;void main(){gl_FragColor=vec4(b,0.92*pow(1.-h,1.7));\n#include <colorspace_fragment>\n}' })); this.haze.position.set(0, -8, -222); this.haze.renderOrder = -1; this.scene.add(this.haze);
    this.water = new THREE.Mesh(new THREE.PlaneGeometry(520, 520), new THREE.MeshLambertMaterial()); this.water.rotation.x = -Math.PI / 2; this.water.position.z = -190; this.water.receiveShadow = true;
    this.streaks = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), basic({ color: '#ffffff', transparent: true, opacity: 0.28, depthWrite: false }), 90); this.streaks.frustumCulled = false;
    this.streakData = Array.from({ length: 90 }, () => [Math.random() * 26 - 13, Math.random() * 130, 1.2 + Math.random() * 3, 0.08 + Math.random() * 0.13]);
    this.blob = new THREE.Mesh(new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2), basic({ color: '#0c1420', transparent: true, opacity: 0.3, depthWrite: false }));
    this.scene.add(this.sky, this.mt, this.clouds, this.stars, this.water, this.streaks, this.blob);
    // delivery ring, light beam and landing marker
    const glow = (c, o) => basic({ color: c, transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide, fog: false });
    this.ring = new THREE.Group(); this.ringA = new THREE.Mesh(new THREE.RingGeometry(1.75, 2.3, 40).rotateX(-Math.PI / 2), glow('#ffc21a', 0.95)); this.ringB = new THREE.Mesh(new THREE.CircleGeometry(0.95, 30).rotateX(-Math.PI / 2), glow('#ffffff', 0.85));
    const bg = new THREE.CylinderGeometry(2.1, 2.1, 16, 28, 1, true); bg.translate(0, 8, 0); this.beam = new THREE.Mesh(bg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color('#ffd34d') } }, vertexShader: 'varying float h;void main(){h=position.y/16.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform vec3 c;varying float h;void main(){gl_FragColor=vec4(c,0.42*pow(1.-h,1.6));\n#include <colorspace_fragment>\n}' }));
    this.ring.add(this.ringA, this.ringB, this.beam); this.ring.visible = false;
    this.mark = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.85, 28).rotateX(-Math.PI / 2), glow('#ffffff', 0.9)); this.mark.visible = false; this.mark.renderOrder = 4; this.mark.material.depthTest = false; this.scene.add(this.ring, this.mark);
    // coins and particles are instanced
    this.coins = BAKED.coin().children.map((m) => { const i = new THREE.InstancedMesh(m.geometry, m.material, 90); i.frustumCulled = false; this.scene.add(i); return i; });
    this.parts = []; this.partMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial(), 120); this.partMesh.frustumCulled = false; for (let i = 0; i < 120; i++) this.partMesh.setColorAt(i, new THREE.Color('#fff')); this.scene.add(this.partMesh);
    this.rainPos = new Float32Array(260 * 6); this.rainD = Array.from({ length: 260 }, () => [Math.random() * 34 - 17, Math.random() * 20, Math.random() * 34]); const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(this.rainPos, 3));
    this.rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: '#e6f2f2', transparent: true, opacity: 0.45 })); this.rain.frustumCulled = false; this.scene.add(this.rain);
    this.chunks = new Map(); this.baked = {}; this.objs = new Map(); this.pool = {}; this.boxes = new Map(); this.m4 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler();
    this.pal = null; this.shake = 0; this.t = 0; this.camP = V(0, 9, 9); this.roll = 0; this.setLevel(level); this.setBird('rhino'); this.resize();
  }
  points(n, f, size) { const a = new Float32Array(n * 3); for (let i = 0; i < n; i++) f().toArray(a, i * 3); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3)); return new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffffff', size, transparent: true, opacity: 0, fog: false, depthWrite: false })); }
  setLevel(i) {
    this.level = clamp(i, 0, LEVELS.length - 1); const L = LEVELS[this.level]; this.r.setPixelRatio(Math.min(window.devicePixelRatio || 1, L.pr) * (L.pr < 1 ? L.pr : 1));
    const on = L.sh > 0; if (on && this.sun.shadow.mapSize.x !== L.sh) { this.sun.shadow.mapSize.set(L.sh, L.sh); if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; } }
    this.sun.castShadow = on; this.r.shadowMap.enabled = on; this.resize();
  }
  resize() { const w = window.innerWidth || 1, h = window.innerHeight || 1; this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.fov = w < h ? 74 : 62; this.cam.updateProjectionMatrix(); this.portrait = w < h; }
  setBird(id) { if (this.birdId === id) return; if (this.bird) this.scene.remove(this.bird); this.birdId = id; this.bird = buildBird(id); this.scene.add(this.bird); }

  chunkMesh(k) { // k = block number along the route
    const L = LAP / CHUNK, j = ((k % L) + L) % L, D = districtAt(j * CHUNK + 1), n = Math.floor(D.d / CHUNK), id = D.info.id;
    const sp = (id === 'waterfront' && n === Math.floor(BRIDGE_AT / CHUNK)) || (id === 'kampung' && n === Math.floor(D.info.stampAt / CHUNK)), key = sp ? id + 'S' : id + (n % (id === 'sea' ? 2 : 3));
    if (!this.baked[key]) this.baked[key] = buildChunk(id, n % 3, sp); return copy(this.baked[key]);
  }
  // build one missing scenery block per call, so nothing stutters mid-flight
  warm() { for (let k = 0; k < LAP / CHUNK; k++) { const c = Object.keys(this.baked).length; this.chunkMesh(k); if (Object.keys(this.baked).length > c) return true; } return false; }

  palette(f, dt, opts) {
    const D = districtAt(f.s), name = opts.dayNight === false ? (D.info.id === 'kampung' ? 'storm' : 'day') : opts.tod || PLAN[D.lap % PLAN.length][D.i], T = TOD[name];
    const C = (c) => new THREE.Color(c); if (!this.pal || opts.cut) { const p = this.pal = {}; for (const k of ['top', 'hor', 'sun', 'hs', 'hg', 'water', 'cl', 'mt']) p[k] = C(T[k]); for (const k of ['si', 'hi', 'far', 'n', 'rain']) p[k] = T[k]; p.pos = V(...T.pos); }
    const p = this.pal, a = Math.min(1, dt * 0.7); for (const k of ['top', 'hor', 'sun', 'hs', 'hg', 'water', 'cl', 'mt']) p[k].lerp(C(T[k]), a); for (const k of ['si', 'hi', 'far', 'n', 'rain']) p[k] += (T[k] - p[k]) * a; p.pos.lerp(V(...T.pos), a);
    this.skyU.a.value.copy(p.top); this.skyU.b.value.copy(p.hor); this.scene.fog.color.copy(p.hor); this.scene.fog.near = p.far * 0.3; const max = (LEVELS[this.level].n - 1) * CHUNK; this.scene.fog.far = Math.min(p.far, max);
    this.sun.color.copy(p.sun); this.sun.intensity = p.si; this.hemi.color.copy(p.hs); this.hemi.groundColor.copy(p.hg); this.hemi.intensity = p.hi; this.water.material.color.copy(p.water); this.clouds.material.color.copy(p.cl); this.mt.material.color.copy(p.mt);
    this.stars.material.opacity = clamp((p.n - 0.75) * 4, 0, 1) * (1 - p.rain); shared.window.opacity = clamp(p.n * 1.15, 0, 1); shared.window.visible = p.n > 0.04; this.rain.visible = p.rain > 0.1; this.rain.material.opacity = 0.42 * p.rain;
    this.streaks.material.opacity = 0.3 - p.n * 0.17; this.sun.position.set(p.pos.x * 1.6, p.pos.y * 1.6, p.pos.z * 1.6 - 14); this.sun.target.position.set(0, 0, -14);
  }
  obj(e, f) {
    if (e.t === 'coin') return null; const key = e.t === 'target' ? (e.street ? 'stall' : 'boat0') : e.t === 'power' ? 'p' + e.id2 : e.t === 'lights' ? 'l' + e.w : e.t + (e.c ?? '');
    const make = () => ({ target: () => (e.street ? BAKED.stall() : BAKED.boat(1)), kite: () => BAKED.kite(e.c), mast: () => BAKED.mast(e.c), log: BAKED.log, rock: BAKED.rock, smoke: BAKED.smoke, lights: () => BAKED.lights(e.w, e.sag), power: () => BAKED.power(e.id2) })[e.t]();
    let g = (this.pool[key] || (this.pool[key] = [])).pop();
    if (!g) { g = copy(make()); if (e.t === 'kite') { const s = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(30), 3)), new THREE.LineBasicMaterial({ color: '#fbf7ee' })); s.frustumCulled = false; g.userData.str = s; } g.userData.key = key; }
    g.visible = true; this.scene.add(g); if (g.userData.str) this.scene.add(g.userData.str); return g;
  }
  free(g) { this.scene.remove(g); if (g.userData.str) this.scene.remove(g.userData.str); this.pool[g.userData.key].push(g); }
  burst(n, x, y, z, colors, sp = 6, up = 5, size = 0.18) { for (let i = 0; i < n; i++) { if (this.parts.length >= 120) this.parts.shift(); this.parts.push({ x, y, z, vx: (Math.random() - 0.5) * sp, vy: Math.random() * up + 1, vz: (Math.random() - 0.5) * sp, t: 0, life: 0.6 + Math.random() * 0.6, s: size * (0.6 + Math.random() * 0.8), c: new THREE.Color(colors[i % colors.length]) }); } }
  event(e, f, calm) {
    const z = e.d !== undefined ? -(e.d - f.s) : 0;
    if (e.type === 'deliver') this.burst(e.bull ? 34 : 18, e.x, e.y + 0.4, z, ['#ffc21a', '#ee4a7a', '#38b27c', '#fff3d6'], 9, 9, 0.2);
    if (e.type === 'splash') this.burst(14, e.x, e.y + 0.1, z, ['#ffffff', '#bfe9e6'], 5, 6, 0.14);
    if (e.type === 'crash') { this.burst(16, f.x, f.y, 0, e.cause === 'water' ? ['#ffffff', '#bfe9e6'] : ['#fbf7ee', '#24202c', '#ffc21a'], 8, 6, 0.17); if (!calm) this.shake = 0.5; }
    if (e.type === 'helmet') { this.burst(14, f.x, f.y + 0.4, 0, ['#c98d3f', '#e8b768'], 8, 6, 0.17); if (!calm) this.shake = 0.3; }
    if (e.type === 'power') this.burst(12, f.x, f.y, -1, ['#ffffff', '#ffc21a'], 6, 5, 0.12);
  }

  draw(f, dt, opts = {}) {
    if (this.flight !== f) { this.flight = f; for (const g of this.objs.values()) this.free(g); this.objs.clear(); for (const g of this.boxes.values()) this.scene.remove(g); this.boxes.clear(); this.parts = []; }
    this.t += dt; const s = f.s, t = this.t, calm = opts.calm, wl = f.water; this.palette(f, dt, opts);
    // scenery blocks
    const k0 = Math.floor((s - 14) / CHUNK), n = LEVELS[this.level].n; for (const [k, g] of this.chunks) if (k < k0 || k > k0 + n) { this.scene.remove(g); this.chunks.delete(k); }
    for (let k = k0; k <= k0 + n; k++) { if (!this.chunks.has(k)) { const g = this.chunkMesh(k); this.chunks.set(k, g); this.scene.add(g); } const g = this.chunks.get(k); g.position.z = s - k * CHUNK; g.visible = k >= 0 || !opts.start; }
    this.water.position.y = wl; for (let i = 0; i < 90; i++) { const a = this.streakData[i], z = ((a[1] + s * 1.0 - t * 2.4) % 130 + 130) % 130 - 120; this.m4.makeScale(a[2], 1, a[3]); this.m4.setPosition(a[0], wl + 0.02, z); this.streaks.setMatrixAt(i, this.m4); } this.streaks.instanceMatrix.needsUpdate = true;
    // things on the route
    const seen = new Set(); let nc = 0; const tg = f.nextTarget();
    for (const e of f.ents) {
      const z = -(e.d - s), y = f.absY(e);
      if (e.t === 'coin') { if (nc < 90 && !e.gone) { this.e.set(0, t * 3 + e.d * 0.3, 0); this.m4.makeRotationFromEuler(this.e); this.m4.setPosition(e.x, y, z); for (const c of this.coins) c.setMatrixAt(nc, this.m4); nc++; } continue; }
      if (e.gone) continue; seen.add(e.id); let g = this.objs.get(e.id); if (!g) { g = this.obj(e, f); this.objs.set(e.id, g); }
      const bob = e.rel && !(districtAt(e.d).info.id === 'bazaar' && wl < STREET) ? Math.sin(t * 1.6 + e.id) * 0.08 : 0; g.position.set(f.ex(e), y + bob, z); g.rotation.set(0, e.ry || 0, 0);
      if (e.t === 'target') g.position.y -= e.street ? 1.7 : 2.25;
      if (e.t === 'power') { g.rotation.y = Math.sin(t * 1.4) * 0.6; g.position.y += Math.sin(t * 2.5 + e.id) * 0.15; }
      if (e.t === 'rock') g.scale.set(e.r, e.h, e.r);
      if (e.t === 'kite') { g.rotation.z = Math.cos(t * e.w + e.ph) * 0.3; const p = g.userData.str.geometry.attributes.position, x1 = e.x + 3; for (let i = 0; i < 10; i++) { const u = i / 9; p.setXYZ(i, x1 + (f.ex(e) - x1) * u, wl + (y - 1.8 - wl) * u ** 1.15, z); } p.needsUpdate = true; }
    }
    for (const [id, g] of this.objs) if (!seen.has(id)) { this.free(g); this.objs.delete(id); }
    for (const c of this.coins) { c.count = nc; c.instanceMatrix.needsUpdate = true; }
    // delivery ring and landing marker
    const cb = opts.colorBlind; this.ring.visible = !!tg && !f.demo && tg.d - s < 170;
    if (tg) { const a = f.aim(), pul = calm ? 1 : 1 + Math.sin(t * 5) * 0.06; this.ring.position.set(tg.x, f.absY(tg) + 0.12, -(tg.d - s)); this.ring.scale.set(pul, 1, pul); const good = a.q > 0; this.ringA.material.color.set(good ? (cb ? '#ffffff' : '#7dff9a') : cb ? '#56b4e9' : '#ffc21a'); this.beam.material.uniforms.c.value.set(cb ? '#8fd0ff' : '#ffd34d'); this.beam.visible = tg.d - s > 9;
      this.mark.visible = opts.aim !== false && !f.dead && tg.d - s < 55 && tg.d - s > -1; this.mark.position.set(a.x, f.absY(tg) + 0.2, -(Math.max(a.d, s) - s)); this.mark.material.color.set(good ? (cb ? '#ffe14d' : '#7dff9a') : '#ffffff'); } else this.mark.visible = false;
    // falling boxes
    const live = new Set(); for (const p of f.parcels) { live.add(p.id); let g = this.boxes.get(p.id); if (!g) { g = copy(BAKED.parcel()); this.boxes.set(p.id, g); this.scene.add(g); } g.position.set(p.x, p.y, -(p.d - s)); g.rotation.set(p.k * 2, p.k * 3, 0); } for (const [id, g] of this.boxes) if (!live.has(id)) { this.scene.remove(g); this.boxes.delete(id); }
    // bird
    const b = this.bird, up = clamp(f.vy / 14, -1, 1), sp = f.vy < -6 ? 3 : 7 + up * 4; this.flap = (this.flap || 0) + dt * sp; const a = f.dead ? 0.9 : f.vy < -6 ? 0.55 : Math.sin(this.flap) * 0.5 + 0.14; b.userData.wings.forEach((w, i) => { w.rotation.z = i ? a : -a; w.rotation.y = (i ? -1 : 1) * (f.vy < -6 ? 0.55 : 0.08); });
    this.roll += (clamp(-f.vx / 14, -1, 1) * 0.75 - this.roll) * Math.min(1, dt * 8); b.position.set(f.x, f.y + (f.dead ? 0 : Math.cos(this.flap) * 0.06), 0); b.rotation.set(up * 0.55, clamp(-f.vx / 60, -0.3, 0.3), this.roll + (f.dead ? f.deadT * 5 : 0), 'YXZ'); b.visible = !(f.inv > 0 && !f.dead && (calm ? false : Math.floor(t * 12) % 2)); b.userData.box.visible = f.cool < 0.45; b.userData.helmet.visible = f.helmet;
    const h = Math.max(0, f.y - f.floor()); this.blob.position.set(f.x, f.floor() + 0.05, 0); const bs = 0.75 + h * 0.02; this.blob.scale.set(bs * 1.7, 1, bs); this.blob.material.opacity = (this.sun.castShadow ? 0.26 : 0.42) * (1 - clamp(h / 14, 0, 0.6));
    // particles and rain
    this.parts = this.parts.filter((p) => (p.t += dt) < p.life); this.parts.forEach((p, i) => { p.vy -= 15 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += (p.vz + f.speed * 0.8) * dt; const q = p.s * (1 - p.t / p.life); this.m4.makeScale(q, q, q); this.m4.setPosition(p.x, p.y, p.z); this.partMesh.setMatrixAt(i, this.m4); this.partMesh.setColorAt(i, p.c); }); this.partMesh.count = this.parts.length; this.partMesh.instanceMatrix.needsUpdate = true; this.partMesh.instanceColor.needsUpdate = true;
    if (this.rain.visible) { const cy = this.camP.y; for (let i = 0; i < 260; i++) { const d = this.rainD[i], y = cy + 10 - ((d[1] + t * 26) % 20), z = 6 - ((d[2] - t * 14 % 34 + 34) % 34), o = i * 6, P = this.rainPos; P[o] = P[o + 3] = d[0] + this.camP.x; P[o + 1] = y; P[o + 4] = y + 0.7; P[o + 2] = z; P[o + 5] = z - 0.35; } this.rain.geometry.attributes.position.needsUpdate = true; }
    // camera
    const c = this.cam, back = this.portrait ? 12.5 : 9.2, lift = this.portrait ? 5.4 : 4.1; if (opts.orbit) { const o = opts.orbit; this.camP.set(f.x + o[0], f.y + o[1], o[2]); c.position.copy(this.camP); c.up.set(0, 1, 0); c.lookAt(f.x + (o[3] || 0), f.y + (o[4] || 0), o[5] ?? -4); }
    else { const q = Math.min(1, dt * 7), ty = Math.max(f.y + lift, f.floor() + 2.6); this.camP.x += (f.x * 0.8 - this.camP.x) * q; this.camP.y += (ty - this.camP.y) * q; if (opts.cut) this.camP.set(f.x * 0.8, ty, back); this.camP.z = back; this.shake = Math.max(0, this.shake - dt); const k = this.shake * 0.7; c.position.set(this.camP.x + Math.sin(t * 71) * k, this.camP.y + Math.sin(t * 57) * k, back); c.up.set(calm ? 0 : -this.roll * 0.12, 1, 0); c.lookAt(this.camP.x * 0.9 + f.x * 0.1, this.camP.y - (this.portrait ? 6.6 : 5.2), -16); }
    this.sky.position.copy(c.position); this.mt.position.x = c.position.x * 0.9; this.mt.position.y = -4; const ms = districtAt(s).info.id === 'sea' ? 1.5 : 1.12; this.mt.scale.y += (ms * 1.25 - this.mt.scale.y) * Math.min(1, dt); this.mt.visible = this.pal.far > 0; this.clouds.position.x = c.position.x - (t * 0.6 % 60);
    this.r.render(this.scene, c); if (!opts.noAdapt) this.adapt(dt);
  }
  // Lower the picture quality when frames are slow, but only keep the change if it really helped.
  // Some screens and browsers simply cap the rate (battery saver, background panes); then quality goes back up.
  adapt(dt) {
    if (this.settled || document.hidden) return; this.fc = (this.fc || 0) + 1; this.ft = (this.ft || 0) + dt; if (this.ft < 1.6) return;
    const avg = this.ft / this.fc; this.fps = Math.round(1 / avg); this.fc = this.ft = 0; if (this.skip) { this.skip = false; return; }
    if (this.trial) { const { from, was } = this.trial; if (avg < was * 0.88) { this.trial = null; if (this.onLevel) this.onLevel(this.level); } else if (this.level < LEVELS.length - 1) { this.skip = true; this.setLevel(this.level + 1); return; } else { this.trial = null; this.settled = true; this.setLevel(from); return; } }
    this.bad = avg > 0.0225 ? (this.bad || 0) + 1 : 0;
    if (this.bad >= 2 && this.level < LEVELS.length - 1) { this.bad = 0; this.trial = { from: this.level, was: avg }; this.skip = true; this.setLevel(this.level + 1); }
  }
  // a small picture of a courier, drawn with the same renderer
  picture(cv, id) {
    if (!this.ps) { this.ps = new THREE.Scene(); this.ps.add(new THREE.HemisphereLight('#ffffff', '#b8a890', 2.2)); const l = new THREE.DirectionalLight('#fff2d6', 2.6); l.position.set(-4, 6, -5); this.ps.add(l); this.pc = new THREE.PerspectiveCamera(32, 1, 0.1, 50); this.pc.position.set(-6.6, 1.9, -6.2); this.pc.lookAt(0, -0.05, -0.15); this.pb = {}; }
    const b = this.pb[id] || (this.pb[id] = buildBird(id)); b.userData.wings.forEach((w, i) => { w.rotation.z = i ? 0.75 : -0.75; }); this.ps.add(b); const r = this.r, pr = r.getPixelRatio(), sh = r.shadowMap.enabled; r.shadowMap.enabled = false; r.setPixelRatio(1); r.setSize(cv.width, cv.height, false); r.setClearColor(0, 0); r.setClearAlpha(0); r.render(this.ps, this.pc);
    const x = cv.getContext('2d'); x.clearRect(0, 0, cv.width, cv.height); x.drawImage(r.domElement, 0, 0); this.ps.remove(b); r.shadowMap.enabled = sh; r.setPixelRatio(pr); this.resize();
  }
}
