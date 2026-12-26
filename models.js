// Hornbill Express · © 2026 Kiu Kwan Tai. All rights reserved.
// Every shape in the flying game is built here from code. Static scenery is baked into a few
// vertex-coloured meshes per 40 m of route, so phones only draw a handful of objects.
import * as THREE from './vendor/three.module.min.js';
import { rng } from './game.js';
import { edgeLight } from './fx.js';
export { THREE };
const V = (x, y, z) => new THREE.Vector3(x, y, z), G = () => new THREE.Group(), PI = Math.PI;
let rnd = rng(7); const R = (a, b) => a + rnd() * (b - a), pick = (a) => a[Math.floor(rnd() * a.length)];

// kind: 0 solid, 1 lamp (always bright), 2 window (only at night)
const mats = {}; const M = (c, kind = 0) => mats[c + kind] || (mats[c + kind] = { c: new THREE.Color(c), kind });
const lamp = (c) => M(c, 1), win = (c) => M(c, 2);
export const shared = {
  solid: edgeLight(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })),
  lamp: new THREE.MeshBasicMaterial({ vertexColors: true }),
  smoke: new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.5, depthWrite: false }),
  window: new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0 }),
};
const KIND = [shared.solid, shared.lamp, shared.window, shared.smoke];
function add(p, geo, m, x = 0, y = 0, z = 0, o = {}) {
  const s = new THREE.Mesh(geo, KIND[0]); s.userData.m = typeof m === 'string' ? M(m) : m; s.position.set(x, y, z);
  if (o.r) s.rotation.set(...o.r); if (o.s) s.scale.set(...o.s); p.add(s); return s;
}
const boxes = {};
const flat = new THREE.BoxGeometry(1, 1, 1);
function box(w, h, d, r = 0.12) { // softly rounded box
  const k = [w, h, d, r].map((v) => v.toFixed(2)).join(); if (boxes[k]) return boxes[k];
  if (r <= 0.05 || Math.min(w, h, d) < 0.14) return (boxes[k] = flat.clone().scale(w, h, d));
  r = Math.min(r, w / 2.2, h / 2.2, d / 2.2); const g = new THREE.BoxGeometry(1, 1, 1, 3, 3, 3), p = g.attributes.position, n = g.attributes.normal;
  const f = (v, s) => (Math.abs(v) > 0.4 ? Math.sign(v) * s / 2 : Math.sign(v) * (s / 2 - r)); const q = V(), c = V();
  for (let i = 0; i < p.count; i++) { q.set(f(p.getX(i), w), f(p.getY(i), h), f(p.getZ(i), d)); c.set(THREE.MathUtils.clamp(q.x, -w / 2 + r, w / 2 - r), THREE.MathUtils.clamp(q.y, -h / 2 + r, h / 2 - r), THREE.MathUtils.clamp(q.z, -d / 2 + r, d / 2 - r)); q.sub(c).normalize(); n.setXYZ(i, q.x, q.y, q.z); p.setXYZ(i, c.x + q.x * r, c.y + q.y * r, c.z + q.z * r); }
  return (boxes[k] = g);
}
const sph8 = new THREE.SphereGeometry(1, 10, 7), sph = new THREE.SphereGeometry(1, 22, 15), ball = new THREE.SphereGeometry(1, 8, 6), cyl = (a, b, h, n = 12) => new THREE.CylinderGeometry(a, b, h, n);
const ext = (s, d, bev = 0) => new THREE.ExtrudeGeometry(s, bev ? { depth: d, bevelEnabled: true, bevelSize: bev, bevelThickness: bev, bevelSegments: 2, curveSegments: 8 } : { depth: d, bevelEnabled: false, curveSegments: 8 });
function tube(pts, r, seg, sides, taper) { // tube with a radius that changes along its length
  const c = new THREE.CatmullRomCurve3(pts), g = new THREE.TubeGeometry(c, seg, r, sides);
  if (taper) { const p = g.attributes.position; for (let i = 0; i <= seg; i++) { const m = c.getPointAt(i / seg), f = taper(i / seg), fy = f * (taper.flat || 1); for (let j = 0; j <= sides; j++) { const n = i * (sides + 1) + j; p.setXYZ(n, m.x + (p.getX(n) - m.x) * f, m.y + (p.getY(n) - m.y) * fy, m.z + (p.getZ(n) - m.z) * f); } } g.computeVertexNormals(); }
  return g;
}

// bake all parts of a group into one mesh per kind
// far = true leaves out parts too thin or small to see from 80 m away
const fine = (o) => { const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox(); const e = o.matrixWorld.elements, b = g.boundingBox, d = [0, 1, 2].map((i) => (b.max.getComponent(i) - b.min.getComponent(i)) * Math.hypot(e[i * 4], e[i * 4 + 1], e[i * 4 + 2])).sort((x, y) => x - y); return g === tuft || d[1] < 0.3 || d[2] < 0.75; };
export function bake(src, { cast = true, receive = true, far = false } = {}) {
  src.updateMatrixWorld(true); const by = [[], [], [], []]; src.traverse((o) => { if (o.isMesh && !(far && o.userData.m.kind === 0 && fine(o))) by[o.userData.m.kind].push(o); });
  const out = G(), v = V(), nm = new THREE.Matrix3();
  by.forEach((list, k) => {
    if (!list.length) return; let nv = 0, ni = 0; for (const o of list) { nv += o.geometry.attributes.position.count; ni += o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count; }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), idx = new Uint32Array(ni); let a = 0, b = 0;
    for (const o of list) {
      const P = o.geometry.attributes.position, N = o.geometry.attributes.normal, I = o.geometry.index, c = o.userData.m.c; nm.getNormalMatrix(o.matrixWorld); const flip = o.matrixWorld.determinant() < 0;
      for (let i = 0; i < P.count; i++) { const q = (a + i) * 3; v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); pos[q] = v.x; pos[q + 1] = v.y; pos[q + 2] = v.z; v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nor[q] = v.x; nor[q + 1] = v.y; nor[q + 2] = v.z; col[q] = c.r; col[q + 1] = c.g; col[q + 2] = c.b; }
      if (!k) { // paint soft shading into the colours: darker underneath and towards the foot of each shape
        let lo = 1e9, hi = -1e9; for (let i = 0; i < P.count; i++) { const y = pos[(a + i) * 3 + 1]; if (y < lo) lo = y; if (y > hi) hi = y; } const tall = hi - lo, vary = 0.97 + 0.06 * (((a * 2654435761) >>> 0) / 4294967296);
        for (let i = 0; i < P.count; i++) { const q = (a + i) * 3, f = vary * (0.8 + 0.2 * (nor[q + 1] * 0.5 + 0.5)) * (tall > 0.5 ? 0.8 + 0.3 * ((pos[q + 1] - lo) / tall) : 1.04); col[q] *= f; col[q + 1] *= f * (1.015 - 0.015 * f); col[q + 2] *= f + (1 - f) * 0.16; }
      }
      const n = I ? I.count : P.count; for (let i = 0; i < n; i += 3) { const e = [0, 1, 2].map((j) => a + (I ? I.getX(i + j) : i + j)); idx[b + i] = e[0]; idx[b + i + 1] = e[flip ? 2 : 1]; idx[b + i + 2] = e[flip ? 1 : 2]; }
      a += P.count; b += n;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, KIND[k]); m.castShadow = cast && k === 0; m.receiveShadow = receive && k === 0; out.add(m);
  });
  return out;
}
export const copy = (b) => { const g = G(); for (const m of b.children) { const c = new THREE.Mesh(m.geometry, m.material); c.castShadow = m.castShadow; c.receiveShadow = m.receiveShadow; g.add(c); } return g; };

// ---------------------------------------------------------------- hornbill
const feather = new THREE.SphereGeometry(1, 10, 6), petalGeo = new THREE.SphereGeometry(1, 7, 4);
// a wing in two parts, so it bends at the wrist: rows of long feathers with shorter ones laid on top
function buildWing(k, k2, sheen) {
  const inner = G(), outer = G(), put = (g, c, x, y, z, w, l, a, t = 0.028) => add(g, feather, c, x + Math.cos(a) * l * 0.5, y, z + Math.sin(a) * l * 0.5, { s: [l * 0.52, t, w], r: [0, -a, 0] });
  add(inner, sph, k2, 0.55, 0.02, -0.12, { s: [0.72, 0.12, 0.26] }); for (let i = 0; i < 7; i++) put(inner, i % 2 ? k : k2, 0.05 + i * 0.18, -0.02 - i * 0.003, -0.05, 0.135, 0.98 - i * 0.02, 1.52 - i * 0.03); for (let i = 0; i < 7; i++) put(inner, i % 2 ? sheen : k2, 0.05 + i * 0.18, 0.05, -0.1, 0.12, 0.56, 1.5 - i * 0.03, 0.035);
  add(outer, sph, k2, 0.3, 0.02, -0.08, { s: [0.46, 0.085, 0.17], r: [0, 0.1, 0] }); for (let i = 0; i < 8; i++) { const u = i / 7, a = 1.42 - u * 1.28; put(outer, i % 2 ? k : k2, 0.05 + u * 0.52, -0.01 - i * 0.004, -0.06 - u * 0.04, 0.115, 0.98 + u * 0.42 - (i === 7 ? 0.16 : 0), a); if (i < 7) put(outer, i % 2 ? sheen : k2, 0.05 + u * 0.46, 0.045, -0.08, 0.1, 0.5 + u * 0.1, a, 0.03); }
  const w = G(), o = bake(outer, { receive: false }); w.add(bake(inner, { receive: false }), o); o.position.set(1.18, 0, -0.03); w.userData.outer = o; return w;
}
// Couriers are hornbills found in Sarawak. k body, w tail and belly, y beak, c casque, h head; tall = curled casque.
export const BIRDS = {
  rhino: { name: 'Kenyalang', desc: 'Rhinoceros hornbill', k: '#24202c', w: '#fbf7ee', y: '#ffc21a', c: '#ee4a2b', h: '#24202c', tall: true },
  wreathed: { name: 'Wreathed', desc: 'Tawny head, yellow pouch', k: '#1c2430', w: '#fbf7ee', y: '#f2dfae', c: '#c9965a', h: '#b8652e', pouch: '#ffd21f' },
  pied: { name: 'Pied', desc: 'Small, quick and noisy', k: '#1b2a2c', w: '#ffffff', y: '#ffe3a0', c: '#f0c869', h: '#1b2a2c', bandless: true },
  helmeted: { name: 'Helmeted', desc: 'Collect all 4 stamps', k: '#4a2f2a', w: '#f4ead6', y: '#ffc21a', c: '#d6331f', h: '#6b2f24', pouch: '#d6331f', long: true, locked: true },
  gold: { k: '#e0a010', w: '#fff3c4', y: '#fff0a0', c: '#ee4a2b', h: '#e0a010', tall: true },
};
export function buildBird(id = 'rhino') {
  const B = BIRDS[id] || BIRDS.rhino, lift0 = (c) => '#' + new THREE.Color(c).lerp(new THREE.Color('#8f9bd0'), 0.09).getHexString(), K = B.k, W = B.w, Y = B.y, C = B.c, g = G();
  add(g, sph, K, 0, 0, 0, { s: [0.5, 0.44, 0.92] }); add(g, sph, W, 0, -0.17, 0.42, { s: [0.4, 0.3, 0.55] }); add(g, sph, lift0(K), 0, 0.13, 0.1, { s: [0.4, 0.34, 0.74] });
  add(g, sph, B.h, 0, 0.14, -0.86, { s: [0.27, 0.28, 0.42], r: [0.25, 0, 0] }); add(g, sph, B.h, 0, 0.27, -1.2, { s: [0.31, 0.3, 0.34] });
  add(g, tube([V(0, 0.27, -1.36), V(0, 0.27, -1.75), V(0, 0.14, -2.1), V(0, -0.08, -2.34)], 0.17, 14, 10, (t) => 1 - 0.88 * t ** 1.5), Y);
  if (B.pouch) add(g, ball, B.pouch, 0, 0.02, -1.22, { s: [0.2, 0.17, 0.26] });
  if (!B.tall) add(g, sph, C, 0, 0.47, -1.45, { s: [0.12, 0.15, 0.32], r: [0.1, 0, 0] });
  else { add(g, tube([V(0, 0.45, -1.2), V(0, 0.5, -1.52), V(0, 0.5, -1.86), V(0, 0.66, -2.1)], 0.15, 14, 10, (t) => 1 - 0.55 * t * t), C); add(g, ball, C, 0, 0.45, -1.19, { s: [0.15, 0.15, 0.17] }); add(g, ball, C, 0, 0.665, -2.105, { s: [0.069, 0.069, 0.069] }); }
  for (const s of [-1, 1]) { add(g, sph, '#f2d9b8', s * 0.245, 0.33, -1.32, { s: [0.095, 0.125, 0.13] }); add(g, sph, '#d2341d', s * 0.29, 0.34, -1.355, { s: [0.06, 0.085, 0.085] }); add(g, sph, '#120f16', s * 0.32, 0.345, -1.37, { s: [0.038, 0.055, 0.055] }); add(g, ball, lamp('#ffffff'), s * 0.348, 0.368, -1.392, { s: [0.014, 0.017, 0.017] }); add(g, tube([V(s * 0.12, 0.2, -1.42), V(s * 0.12, 0.17, -1.75), V(s * 0.05, 0.06, -2.1)], 0.018, 8, 5), '#7a4a18'); add(g, cyl(0.04, 0.04, 0.3, 6), Y, s * 0.17, -0.45, 0.15); }
const tail = G(); for (let i = -3; i <= 3; i++) { const t = G(), L = (B.long && !i ? 2.2 : 1.55) - Math.abs(i) * 0.07; t.rotation.y = i * 0.1; t.position.set(i * 0.03, 0.02 - Math.abs(i) * 0.012, 0.72); add(t, feather, W, 0, 0, L * 0.5, { s: [0.145, 0.028, L * 0.52] }); if (!B.bandless || !i) add(t, box(0.25, 0.062, 0.3, 0), K, 0, 0, L * 0.62); tail.add(t); } g.add(tail);
  const bird = G(), body = bake(g, { receive: false }); bird.add(body); bird.userData.wings = [];
  const lift = (c, u) => '#' + new THREE.Color(c).lerp(new THREE.Color('#8f9bd0'), u).getHexString(); for (const s of [-1, 1]) { const w = buildWing(K, lift(K, 0.07), lift(K, 0.16)); w.scale.x = s; w.position.set(s * 0.3, 0.16, -0.05); bird.add(w); bird.userData.wings.push(w); }
  const box1 = copy(BAKED.parcel()); box1.position.set(0, -0.92, 0.12); bird.add(box1); bird.userData.box = box1;
  const h = G(); add(h, new THREE.SphereGeometry(0.37, 14, 8, 0, 6.3, 0, 1.5), '#c98d3f', 0, 0.32, -1.16); const hm = bake(h); hm.visible = false; bird.add(hm); bird.userData.helmet = hm;
  return bird;
}

// ---------------------------------------------------------------- props
function parcel(g) { ['#ee4a7a', '#fff3d6', '#38b27c', '#fff3d6', '#ee4a7a'].forEach((c, i) => add(g, box(0.72, 0.15, 0.72, 0.05), c, 0, -0.3 + i * 0.145, 0)); add(g, box(0.1, 0.8, 0.76, 0), '#ffc21a'); add(g, box(0.76, 0.8, 0.1, 0), '#ffc21a'); }
function boat(p, x, y, z, ry = 0, col = '#1f8a8c') {
  const g = G(), s = new THREE.Shape(); s.moveTo(-0.9, -2.6); s.quadraticCurveTo(-1.05, 1, 0, 3.4); s.quadraticCurveTo(1.05, 1, 0.9, -2.6); s.closePath(); const h = ext(s, 0.6, 0.1); h.rotateX(-PI / 2); add(g, h, '#8a4f2e', 0, -0.15, 0);
  add(g, box(1.5, 0.12, 4.2, 0), '#e2b27a', 0, 0.55, 0.2); for (const a of [-0.75, 0.75]) for (const b of [-0.9, 1.9]) add(g, cyl(0.05, 0.05, 1.5, 6), '#fff6e4', a, 1.2, b);
  add(g, box(2, 0.16, 3.4, 0.07), col, 0, 2, 0.5); for (const b of [-0.4, 1.4]) add(g, box(2.04, 0.1, 0.4, 0), '#fff6e4', 0, 2.08, b);
  add(g, sph, '#c98d3f', 0, 1.1, -1.5, { s: [0.45, 0.12, 0.45] }); add(g, sph, '#e8674a', 0, 0.8, -1.5, { s: [0.3, 0.4, 0.3] }); g.position.set(x, y, z); g.rotation.y = ry; p.add(g);
}
const COL3 = ['#ee4a2b', '#1f8a8c', '#ffc21a'];
const WAU = [['#d8321f', '#ffc21a', '#fff3dc', '#7a1420'], ['#137f86', '#ffc21a', '#fff3dc', '#0b4550'], ['#e0588a', '#ffd34d', '#fff3dc', '#6e1f57']];
function kite(g, n) {
  const [main, gold, cream, dark] = WAU[n], z = (i) => i * 0.045, put = (f, c, k, bev = 0) => { const s = new THREE.Shape(); f(s, k); add(g, ext(s, 0.03, bev), c, 0, 0, z(put.i++)); }; put.i = 0;
  const wing = (s, k) => { const w = 2.15 * k, y = 0.42, h = 0.62 * k; s.moveTo(0, y + h * 0.82); s.bezierCurveTo(w * 0.35, y + h * 1.12, w * 0.8, y + h * 0.75, w, y + 0.34 * k); s.bezierCurveTo(w * 0.86, y - h * 0.15, w * 0.5, y - h * 0.62, 0, y - h * 0.72); s.bezierCurveTo(-w * 0.5, y - h * 0.62, -w * 0.86, y - h * 0.15, -w, y + 0.34 * k); s.bezierCurveTo(-w * 0.8, y + h * 0.75, -w * 0.35, y + h * 1.12, 0, y + h * 0.82); };
  const moon = (s, k) => { const r = 0.98 * k, cy = -1.02; s.absarc(0, cy, r, PI * 0.9, PI * 2.1, false); s.quadraticCurveTo(r * 0.55, cy - r * 0.32, 0, cy - r * 0.34); s.quadraticCurveTo(-r * 0.55, cy - r * 0.32, -r * 0.95, cy + r * 0.31); };
  put(moon, dark, 1.06, 0.02); put(moon, gold, 0.98); put(moon, main, 0.86); put.i = 0; put(wing, dark, 1.04, 0.02); put(wing, gold, 0.98); put(wing, main, 0.9); put(wing, dark, 0.62); put(wing, main, 0.56);
  const petal = (x, y, a, l, w, c, h) => add(g, petalGeo, c, x + Math.cos(a) * l * 0.55, y + Math.sin(a) * l * 0.55, h, { s: [l * 0.5, w, 0.025], r: [0, 0, a] });
  const flower = (x, y, q, c, m, h = z(6.4)) => { for (let i = 0; i < 8; i++) petal(x, y, (i / 8) * PI * 2, q, q * 0.2, i % 2 ? c : cream, h); add(g, ball, m, x, y, h + 0.02, { s: [q * 0.24, q * 0.24, 0.05] }); };
  flower(0, 0.42, 0.4, gold, '#ee4a2b'); for (const s of [-1, 1]) { flower(s * 0.82, 0.5, 0.27, gold, dark); for (let i = 0; i < 4; i++) { const x = s * (1.18 + i * 0.19), y = 0.56 + i * 0.045; petal(x, y, s > 0 ? 0.9 : PI - 0.9, 0.26 - i * 0.035, 0.05, cream, z(5.2)); petal(x, y, s > 0 ? -0.6 : PI + 0.6, 0.26 - i * 0.035, 0.05, gold, z(5.2)); } }
  flower(0, -1.62, 0.26, gold, dark, z(4.2)); for (const s of [-1, 1]) for (let i = 1; i < 5; i++) { const a = -PI / 2 + s * i * 0.36; petal(Math.cos(a) * 0.55, -1.02 + Math.sin(a) * 0.55, a, 0.32, 0.06, i % 2 ? cream : gold, z(3.6)); }
  add(g, cyl(0.045, 0.045, 3.1, 6), '#8a5a32', 0, -0.35, 0.02); add(g, tube([V(-0.8, 1.02, 0.02), V(-0.4, 1.3, 0.02), V(0, 1.38, 0.02), V(0.4, 1.3, 0.02), V(0.8, 1.02, 0.02)], 0.035, 12, 5), '#c98d4a'); add(g, box(1.56, 0.03, 0.03, 0), cream, 0, 1.03, 0.02);
  add(g, ball, gold, 0, -0.24, 0.12, { s: [0.17, 0.2, 0.1] }); const tassel = (x, y, l, c) => { add(g, ball, gold, x, y, 0.04, { s: [0.075, 0.075, 0.075] }); for (let i = -1; i <= 1; i++) add(g, new THREE.ConeGeometry(0.055, l, 5), i ? c : cream, x + i * 0.065, y - l * 0.52, 0.04, { r: [0, 0, i * 0.12] }); };
  for (const s of [-1, 1]) { tassel(s * 2.16, 0.74, 0.62, main); tassel(s * 0.98, -0.72, 0.46, main); } tassel(0, -2.06, 0.62, main);
}
function lights(g, w, sag, yb) {
  const c = new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => { const x = -w + (i * w) / 4; return V(x, -sag * (1 - (x / w) ** 2), 0); })); add(g, new THREE.TubeGeometry(c, 24, 0.07, 5), '#2a2430');
  for (let i = 1; i < 20; i++) { const q = c.getPointAt(i / 20); add(g, ball, lamp(['#ffc21a', '#ff6a4a', '#ffe9b0'][i % 3]), q.x, q.y - 0.24, 0, { s: [0.18, 0.22, 0.18] }); } for (const x of [-w, w]) add(g, cyl(0.12, 0.16, yb, 7), '#51414a', x, -yb / 2, 0);
}
function smoke(g) { add(g, box(2.2, 0.9, 1.1, 0.08), '#c98d5a', 0, 0.45, 0); for (let i = 0; i < 6; i++) { add(g, cyl(0.03, 0.03, 1.2, 5), '#e2b27a', -0.75 + i * 0.3, 0.98, 0.3, { r: [1.57, 0, 0] }); add(g, ball, '#a5542e', -0.75 + i * 0.3, 1, 0, { s: [0.11, 0.09, 0.4] }); } for (let i = 0; i < 9; i++) add(g, sph, M(i % 2 ? '#f1ecee' : '#d8d2d8', 3), Math.sin(i * 1.7) * 0.7, 1.7 + i * 0.5, Math.cos(i * 2) * 0.4, { s: [0.6 + i * 0.13, 0.55 + i * 0.09, 0.7] }); }
const POWERS = {
  payung(g) { add(g, new THREE.SphereGeometry(1.15, 18, 8, 0, 6.283, 0, 1.35), '#ee4a2b', 0, -0.3, 0, { s: [1, 0.72, 1] }); add(g, new THREE.TorusGeometry(1.12, 0.06, 6, 24), '#ffc21a', 0, -0.13, 0, { r: [PI / 2, 0, 0] }); add(g, cyl(0.05, 0.05, 2, 8), '#7a5639', 0, -0.4, 0); },
  teh(g) { add(g, cyl(0.68, 0.52, 1.5, 18), '#c98049', 0, -0.1, 0); add(g, sph, '#fbe6c6', 0, 0.68, 0, { s: [0.68, 0.28, 0.68] }); for (let i = 0; i < 7; i++) add(g, ball, '#fff6e4', Math.cos(i) * 0.4, 0.86, Math.sin(i) * 0.4, { s: [0.2, 0.15, 0.2] }); add(g, new THREE.TorusGeometry(0.4, 0.1, 8, 18), '#d99a63', 0.72, 0, 0); },
  tiffin(g) { ['#1f8a8c', '#ffc21a', '#ee4a2b'].forEach((c, i) => add(g, cyl(0.75, 0.75, 0.5, 20), c, 0, -0.7 + i * 0.55, 0)); add(g, sph, '#fff6e4', 0, 0.68, 0, { s: [0.72, 0.2, 0.72] }); for (const s of [-1, 1]) add(g, box(0.1, 2, 0.2, 0), '#cfd6da', s * 0.84, 0, 0); add(g, box(1.78, 0.12, 0.22, 0), '#cfd6da', 0, 1.03, 0); },
  helmet(g) { add(g, new THREE.SphereGeometry(1.05, 20, 10, 0, 6.283, 0, 1.6), '#c98d3f', 0, -0.4, 0); for (let i = 0; i < 5; i++) add(g, new THREE.TorusGeometry(1.06 * Math.cos(i * 0.28), 0.055, 6, 26), i % 2 ? '#8a5a2b' : '#e8b768', 0, -0.4 + 1.06 * Math.sin(i * 0.28), 0, { r: [PI / 2, 0, 0] }); for (const s of [-0.25, 0.25]) add(g, box(0.16, 1.1, 0.05, 0), '#fbf7ee', s, 0.85, 0, { r: [0, 0, -s] }); },
  feather(g) { const s = new THREE.Shape(); s.moveTo(0, -1.3); s.bezierCurveTo(-0.75, -0.6, -0.62, 0.7, 0, 1.35); s.bezierCurveTo(0.62, 0.7, 0.75, -0.6, 0, -1.3); const o = { r: [0, 0, -0.4] }; add(g, ext(s, 0.08, 0.05), '#fbf7ee', 0, 0, 0, o); add(g, box(0.92, 0.42, 0.24, 0), '#1d1a24', 0.12, 0.3, 0.04, o); add(g, cyl(0.05, 0.05, 2.9, 6), '#ffc21a', -0.02, -0.05, 0.16, o); },
  double(g) { const a = G(), b = G(); parcel(a); parcel(b); a.position.set(-0.35, -0.35, 0); b.position.set(0.35, 0.45, 0.1); b.rotation.y = 0.5; g.add(a, b); },
};
const leafy = (() => { const g = new THREE.IcosahedronGeometry(1, 2), q = g.attributes.position, n = g.attributes.normal, v = V(); for (let i = 0; i < q.count; i++) { v.fromBufferAttribute(q, i); const k = 1 + 0.1 * Math.sin(v.x * 9) * Math.cos(v.y * 8 + v.z * 7); q.setXYZ(i, v.x * k, v.y * k, v.z * k); v.addScalar(0).normalize(); n.setXYZ(i, v.x + Math.sin(v.y * 11) * 0.25, v.y, v.z + Math.cos(v.x * 11) * 0.25); } return g; })();
// leaves: small folded blades set over a ball, shaded as one soft crown
function blades(n, len, wid, minY, seed) {
  const r = rng(seed), pos = [], nor = [], idx = [], d = V(), t = V(), b = V(), c = V(); let m = 0;
  for (let i = 0; i < n; i++) { const y = 1 - ((i + 0.5) / n) * (1 - minY), q = Math.sqrt(1 - y * y), a = i * 2.39996; d.set(Math.cos(a) * q, y, Math.sin(a) * q); t.set(r() - 0.5, r() * 0.3 - 0.75, r() - 0.5).cross(d).normalize(); b.crossVectors(d, t).normalize(); const turn = r() * 6.28, u = t.clone().multiplyScalar(Math.cos(turn)).addScaledVector(b, Math.sin(turn)), v = V().crossVectors(d, u), L = len * (0.75 + r() * 0.5), W = wid * (0.8 + r() * 0.4);
    for (const [k, w, o] of [[-0.5, 0, 0.84], [0, W, 0.95], [0.62, 0, 1.16], [0, -W, 0.95], [0.05, 0, 1.03]]) { c.copy(d).multiplyScalar(o).addScaledVector(u, k * L).addScaledVector(v, w); pos.push(c.x, c.y, c.z); c.copy(d).multiplyScalar(0.8).addScaledVector(v, w * 0.9).addScaledVector(u, k * 0.35).normalize(); nor.push(c.x, c.y, c.z); } idx.push(m, m + 4, m + 1, m + 1, m + 4, m + 2, m + 2, m + 4, m + 3, m + 3, m + 4, m); m += 5; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}
const tuft = blades(64, 0.62, 0.17, -0.85, 3), tuftTop = blades(26, 0.5, 0.14, 0.25, 8);
function leafStrip(pts, normals, tris) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3)); g.setIndex(tris); return g; }
// a coconut frond: an arching rib with hanging leaflets, one unit long
const frond = (() => { const P = [], N = [], T = [], rib = (t) => [t, 0.34 * t - 0.62 * t * t]; let m = 0; const n = 13; for (let i = 0; i < n; i++) { const t = 0.1 + (i / n) * 0.88, [x, y] = rib(t), [x2, y2] = rib(Math.min(1, t + 0.085)), L = 0.36 * Math.sin(Math.min(1, t * 0.95 + 0.12) * 3.05) + 0.05; for (const s of [-1, 1]) { P.push(x, y, 0, x2, y2, 0, x + L * 0.62, y - L * 0.42, s * L); N.push(-0.1, 0.95, s * 0.2, 0, 0.95, s * 0.2, 0.2, 0.6, s * 0.75); T.push(m, m + 1, m + 2); m += 3; } } for (let i = 0; i < 6; i++) { const [x, y] = rib(i / 6), [x2, y2] = rib((i + 1) / 6), w = 0.016 * (1.2 - i / 6); P.push(x, y + 0.012, -w, x, y + 0.012, w, x2, y2 + 0.012, w, x2, y2 + 0.012, -w); for (let k = 0; k < 4; k++) N.push(0, 1, 0); T.push(m, m + 1, m + 2, m, m + 2, m + 3); m += 4; } return leafStrip(P, N, T); })();
// a banana leaf: broad, folded along the middle
const broad = (() => { const P = [], N = [], T = [], n = 7; for (let i = 0; i <= n; i++) { const t = i / n, y = 0.3 * t - 0.75 * t * t, w = 0.2 * Math.sin(Math.min(1, t * 0.98 + 0.03) * 3.1) ** 0.6; P.push(t, y + w * 0.35, -w, t, y, 0, t, y + w * 0.35, w); N.push(0, 0.85, 0.5, 0, 1, 0, 0, 0.85, -0.5); if (i < n) { const a = i * 3; T.push(a, a + 3, a + 1, a + 1, a + 3, a + 4, a + 1, a + 4, a + 2, a + 2, a + 4, a + 5); } } return leafStrip(P, N, T); })();
const crag = (() => { const g = new THREE.IcosahedronGeometry(1, 2), q = g.attributes.position; for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i), z = q.getZ(i), k = 1 + 0.13 * Math.sin(x * 5.3 + y * 3.1) + 0.11 * Math.cos(z * 6.1 - y * 4.7); q.setXYZ(i, x * k, Math.round(y * k * 5) / 5 * 0.4 + y * k * 0.6, z * k); } g.computeVertexNormals(); return g; })();
const ico = new THREE.IcosahedronGeometry(1, 1);
const cache = {}; const once = (k, f, o) => () => cache[k] || (cache[k] = (() => { const g = G(); f(g); return bake(g, o); })());
export const BAKED = {
  parcel: once('parcel', parcel), coin: once('coin', (g) => { add(g, cyl(0.46, 0.46, 0.13, 18), '#ffc21a', 0, 0, 0, { r: [PI / 2, 0, 0] }); for (const s of [-1, 1]) add(g, new THREE.TorusGeometry(0.36, 0.055, 6, 18), lamp('#ffe27a'), 0, 0, s * 0.06); }, { receive: false }),
  boat: (i) => once('boat' + i, (g) => boat(g, 0, 0.1, 0, 0, COL3[i]))(), stall: once('stall', (g) => { add(g, box(2.4, 0.9, 2.4, 0.08), '#c98d5a', 0, 0.45, 0); for (const a of [-1, 1]) for (const b of [-1, 1]) add(g, cyl(0.05, 0.05, 0.8, 5), '#fff6e4', a, 1.2, b); for (let i = 0; i < 6; i++) add(g, box(0.46, 0.1, 2.7, 0), i % 2 ? '#fff6e4' : '#ee4a2b', -1.15 + i * 0.46, 1.6, 0); }),
  mast: (i) => once('mast' + i, (g) => { boat(g, 0, 0.1, 0, 0, COL3[i]); add(g, cyl(0.1, 0.14, 4.9, 8), '#fff6e4', 0, 2.5, -1); add(g, box(1.1, 0.6, 0.06, 0), '#ee4a2b', 0.6, 4.5, -1); add(g, ball, lamp('#ff6a4a'), 0, 5, -1, { s: [0.2, 0.2, 0.2] }); })(),
  log: once('log', (g) => { add(g, cyl(0.55, 0.62, 3.6, 12), '#7a5639', 0, 0.35, 0, { r: [0, 0, 1.53] }); for (const s of [-1, 1]) add(g, cyl(0.42, 0.42, 0.06, 12), '#c99a6b', s * 1.82, 0.35, 0, { r: [0, 0, 1.57] }); add(g, cyl(0.14, 0.18, 1, 7), '#7a5639', 0.5, 0.95, 0, { r: [0, 0, -0.4] }); add(g, ball, '#57b05f', 0.72, 1.45, 0, { s: [0.45, 0.24, 0.32] }); }),
  rock: once('rock', (g) => { for (const [x, y, z, a, h, r] of [[0, 0.36, 0, 0.8, 0.64, 0.3], [-0.45, 0.14, 0.25, 0.6, 0.4, 1.4], [0.5, 0.2, -0.1, 0.52, 0.44, 2.6], [0.15, 0.06, 0.55, 0.5, 0.24, 4]]) add(g, crag, x ? '#8d8078' : '#a1948a', x, y, z, { s: [a, h, a], r: [0, r, 0] }); for (const [x, y, z, q] of [[0.05, 0.9, 0, 0.36], [0.5, 0.58, -0.1, 0.3], [-0.45, 0.48, 0.25, 0.32]]) { add(g, leafy, '#5fa04e', x, y, z, { s: [q, 0.07, q] }); add(g, leafy, '#86c05c', x + 0.06, y + 0.05, z, { s: [q * 0.6, 0.05, q * 0.6] }); } }),
  kite: (i) => once('kite' + i, (g) => kite(g, i))(), smoke: once('smoke', smoke, { cast: false }),
  lights: (w, sag) => once('lights' + w, (g) => lights(g, w, sag, 10))(), power: (id) => once('p' + id, (g) => { POWERS[id](g); g.scale.setScalar(0.62); }, { receive: false })(),
};

// ---------------------------------------------------------------- scenery, 40 m at a time (z from 0 to -40)
const HOUSE = ['#f3b33d', '#e8674a', '#3fa7a0', '#f7efe0', '#5b86c9', '#ef93a6', '#8cbf6a'];
const SKIN = ['#c98d62', '#a86d45', '#e0b088', '#8a5638'], WEAR = ['#ee4a2b', '#1f8a8c', '#ffc21a', '#ef6f92', '#4f6fc0', '#fbf7ee', '#58a35c'];
function person(p, x, y, z) { const a = rnd() * 6.3, s = R(0.9, 1.08), c = pick(WEAR); add(p, cyl(0.17, 0.3, 0.72, 8), pick(['#3c4a6b', '#5a3b2c', '#26606a', c]), x, y + 0.36 * s, z); add(p, sph8, c, x, y + 0.88 * s, z, { s: [0.27, 0.34, 0.2], r: [0, a, 0] }); add(p, sph8, pick(SKIN), x, y + 1.36 * s, z, { s: [0.17, 0.19, 0.17] }); const h = rnd(); if (h < 0.3) add(p, new THREE.ConeGeometry(0.4, 0.24, 10), '#dcae62', x, y + 1.56 * s, z); else add(p, sph8, h < 0.6 ? pick(WEAR) : '#241c22', x, y + 1.42 * s, z, { s: [0.19, 0.17, 0.19] }); }
function planter(p, x, y, z, w = 1.6) { add(p, box(0.6, 0.45, w, 0.06), '#f6ecd8', x, y + 0.22, z); for (let i = 0; i < 5; i++) add(p, sph8, i % 2 ? '#4f9a4e' : '#69b257', x + R(-0.12, 0.12), y + 0.56, z + (i - 2) * w * 0.19, { s: [0.32, 0.26, 0.26] }); for (let i = 0; i < 5; i++) add(p, ball, pick(['#ef4f7f', '#ffc21a', '#fbf7ee', '#ee4a2b']), x + R(-0.25, 0.25), y + 0.78, z + (i - 2) * w * 0.18, { s: [0.09, 0.09, 0.09] }); }
function shophouse(p, x, z, face, h) {
  const g = G(), w = 3.86, d = 6, F = d / 2, c = pick(HOUSE), trim = pick(['#fff6e4', '#fff6e4', '#fbe6bf', '#e8f0ea']), sh = pick(['#2f5d62', '#7a3b2e', '#3d6b4c', '#39507d', '#fff6e4']), up = h * 0.42;
  add(g, box(w, h - up, d, 0.05), c, 0, up + (h - up) / 2, 0); add(g, box(w, up, d - 1.6, 0), '#6b4a40', 0, up / 2, -0.8); // upper floor over a covered walkway
  for (const i of [-1, 1]) { add(g, box(0.42, up, 0.42, 0.05), trim, i * (w / 2 - 0.21), up / 2, F - 0.21); add(g, box(0.54, 0.22, 0.54, 0), trim, i * (w / 2 - 0.26), 0.11, F - 0.24); add(g, box(0.16, h - up, 0.14, 0), trim, i * (w / 2 - 0.1), up + (h - up) / 2, F + 0.04); }
  add(g, box(w, 0.42, 0.34, 0.05), trim, 0, up, F); add(g, box(w + 0.02, 0.16, 0.5, 0), trim, 0, up + 0.3, F + 0.05); add(g, box(w + 0.02, 0.3, 0.6, 0.05), trim, 0, h - 0.1, F + 0.08); add(g, box(w + 0.02, 0.16, 0.42, 0), trim, 0, h - 0.42, F + 0.05);
  add(g, box(w - 0.9, 0.62, 0.12, 0.05), pick(['#c5341a', '#12676a', '#1d3a5f', '#8a2f3c']), 0, up - 0.42, F + 0.12); for (let i = -2; i <= 2; i++) add(g, box(0.3, 0.26, 0.04, 0), '#ffe2a0', i * 0.46, up - 0.42, F + 0.2); // sign
  const wy = up + (h - up) * 0.5, wh = Math.min(1.9, (h - up) * 0.56); for (const i of [-1, 0, 1]) { const q = i * 1.14; add(g, box(0.86, wh + 0.22, 0.1, 0), trim, q, wy, F + 0.02); add(g, box(0.68, wh, 0.1, 0), '#33434e', q, wy, F + 0.05); if (rnd() < 0.72) add(g, box(0.66, wh, 0.02, 0), win('#ffd27a'), q, wy, F + 0.115); for (const s of [-1, 1]) { add(g, box(0.25, wh, 0.06, 0), sh, q + s * 0.29, wy, F + 0.14, { r: [0, s * 0.35, 0] }); } add(g, box(0.92, 0.12, 0.3, 0), trim, q, wy - wh / 2 - 0.12, F + 0.12); add(g, new THREE.CylinderGeometry(0.4, 0.4, 0.14, 12, 1, false, 0, PI), trim, q, wy + wh / 2 + 0.1, F + 0.05, { r: [PI / 2, PI / 2, 0], s: [1, 1, 0.7] }); }
  add(g, box(w - 1, up * 0.72, 0.1, 0), '#3a2c30', 0, up * 0.36, F - 1.55); add(g, box(w - 1.1, up * 0.6, 0.02, 0), win('#f0a040'), 0, up * 0.36, F - 1.48); for (let i = 0; i < 4; i++) add(g, box(0.5, 0.36, 0.36, 0.05), pick(WEAR), -1.05 + i * 0.7, 0.2, F - 1.1);
  const aw = pick(COL3), n = 7; for (let i = 0; i < n; i++) { const q = -w / 2 + (w / n) * (i + 0.5); add(g, box(w / n, 0.07, 1.6, 0), i % 2 ? '#fff6e4' : aw, q, up - 0.92, F + 0.82, { r: [0.36, 0, 0] }); add(g, box(w / n, 0.24, 0.05, 0), i % 2 ? '#fff6e4' : aw, q, up - 1.3, F + 1.56); }
  if (rnd() < 0.55) for (const s of [-1, 1]) { add(g, sph8, '#e0341c', s * 1.35, up - 1.5, F + 0.5, { s: [0.24, 0.26, 0.24] }); add(g, sph8, win('#ff8a50'), s * 1.35, up - 1.5, F + 0.5, { s: [0.25, 0.27, 0.25] }); }
  const style = rnd(); if (style < 0.36) { // curved gable in front of the roof
    const q = new THREE.Shape(); q.moveTo(-w / 2, 0); q.lineTo(-w / 2, 0.5); q.quadraticCurveTo(-w * 0.3, 0.55, -w * 0.26, 0.95); q.quadraticCurveTo(-w * 0.16, 1.55, 0, 1.6); q.quadraticCurveTo(w * 0.16, 1.55, w * 0.26, 0.95); q.quadraticCurveTo(w * 0.3, 0.55, w / 2, 0.5); q.lineTo(w / 2, 0); q.closePath(); add(g, ext(q, 0.22, 0.05), trim, 0, h, F + 0.02); add(g, ext(q, 0.1), c, 0, h + 0.06, F + 0.26, { s: [0.84, 0.82, 1] }); add(g, cyl(0.3, 0.3, 0.08, 16), trim, 0, h + 0.85, F + 0.38, { r: [PI / 2, 0, 0] }); add(g, cyl(0.21, 0.21, 0.1, 16), '#c5341a', 0, h + 0.85, F + 0.39, { r: [PI / 2, 0, 0] }); for (const e of [-1, 1]) add(g, sph8, trim, e * (w / 2 - 0.12), h + 0.7, F + 0.15, { s: [0.15, 0.2, 0.15] });
  } else if (style < 0.68) { // balcony with plants
    add(g, box(w - 0.3, 0.12, 0.85, 0), trim, 0, up + 0.42, F + 0.42); add(g, box(w - 0.3, 0.08, 0.08, 0), sh, 0, up + 1.05, F + 0.8); for (let i = 0; i < 12; i++) add(g, box(0.05, 0.58, 0.05, 0), sh, -w / 2 + 0.24 + i * 0.307, up + 0.76, F + 0.8); for (const e of [-1.2, 0.1, 1.25]) { add(g, box(0.5, 0.2, 0.22, 0), '#c8673e', e, up + 0.6, F + 0.62); add(g, tuft, pick(['#58a04c', '#7dba52', '#e0649a']), e, up + 0.88, F + 0.66, { s: [0.32, 0.26, 0.24] }); }
  } else for (let i = 0; i < 9; i++) add(g, box(0.2, 0.42, 0.14, 0), i % 2 ? trim : c, -w / 2 + 0.24 + i * 0.42, h + 0.2, F + 0.28); // low parapet
  const rf = new THREE.Shape(); rf.moveTo(-F - 0.3, 0); rf.lineTo(0, 1.7); rf.lineTo(F + 0.36, 0); rf.closePath(); const rg = ext(rf, w - 0.04); rg.rotateY(PI / 2); const rc = pick(['#b9472f', '#a53d2b', '#c65a3a', '#9c4a38']); add(g, rg, rc, -w / 2 + 0.02, h + 0.05, 0);
  const sl = Math.hypot(F + 0.36, 1.7), an = Math.atan2(1.7, F + 0.36); for (let i = 0; i < 8; i++) add(g, box(0.15, 0.1, sl, 0), i % 2 ? '#d0694a' : rc, -w / 2 + 0.26 + i * 0.478, h + 0.93, (F + 0.36) / 2, { r: [an, 0, 0] }); add(g, box(w, 0.2, 0.34, 0.05), trim, 0, h + 1.76, 0);
  g.position.set(x, 0.9, z); g.rotation.y = face; p.add(g);
}
const PAINT = [['#6fb9aa', '#5aa597'], ['#efbf58', '#dcaa45'], ['#e2795a', '#cc6649'], ['#93bfe0', '#7fabce'], ['#f1e6cf', '#dfd2b6'], ['#b98552', '#a57344']];
function stilt(p, x, z, ry) {
  const g = G(), [c, c2] = pick(PAINT), trim = '#fff8ea', post = '#5f4431', shut = pick(['#2f6f73', '#9a3b2a', '#3e6b45', '#33507c']), roof = pick([['#a9472f', '#bf5a3c'], ['#7f8f9d', '#93a3b0'], ['#457c83', '#57929a'], ['#8d4a36', '#a35b43']]), W = 4.2, D = 3.2, Y = 2.3, H = 2.1, wing = rnd() < 0.5 ? 1 : -1;
  for (const a of [-1.9, -0.65, 0.65, 1.9]) for (const b of [-1.45, 1.35, 2.5]) { add(g, box(0.2, 2.2, 0.2, 0), post, a, 1.1, b); add(g, box(0.36, 0.22, 0.36, 0), '#b7aca0', a, 0.95, b); }
  add(g, box(W + 0.2, 0.18, D + 1.5, 0), '#8b6243', 0, Y - 0.05, 0.55); for (let i = 0; i < 6; i++) add(g, box(W + 0.24, 0.04, 0.2, 0), i % 2 ? '#a87c57' : '#99704d', 0, Y + 0.055, 1.62 + i * 0.22);
  add(g, box(W - 0.4, H, D - 0.2, 0), c2, 0, Y + H / 2, -0.1); for (let i = 0; i < 9; i++) add(g, box(W - 0.32, 0.17, D - 0.12, 0), c, 0, Y + 0.2 + i * 0.228, -0.1); for (const a of [-1, 1]) add(g, box(0.16, H, 0.16, 0), trim, a * (W / 2 - 0.2), Y + H / 2, D / 2 - 0.2);
  const f = D / 2 - 0.16; // front wall: a door between two shuttered windows
  add(g, box(0.98, 1.72, 0.1, 0), trim, 0, Y + 0.88, f); add(g, box(0.76, 1.6, 0.1, 0), shut, 0, Y + 0.82, f + 0.04); for (const a of [-0.19, 0.19]) for (const b of [0.45, 1.15]) add(g, box(0.27, 0.5, 0.04, 0), '#fff1cf', a, Y + b, f + 0.09); add(g, box(0.78, 0.22, 0.04, 0), win('#ffd27a'), 0, Y + 1.53, f + 0.1);
  const window_ = (q, x0, y0, z0, r) => { const o = G(); add(o, box(0.92, 1.1, 0.08, 0), trim); add(o, box(0.74, 0.92, 0.08, 0), '#33434e', 0, 0, 0.03); add(o, box(0.72, 0.9, 0.02, 0), win('#ffd27a'), 0, 0, 0.08); add(o, box(0.05, 0.92, 0.05, 0), trim, 0, 0, 0.08); for (const a of [-1, 1]) { add(o, box(0.4, 0.98, 0.05, 0), shut, a * 0.6, 0, 0.16, { r: [0, -a * 0.5, 0] }); for (let i = 0; i < 4; i++) add(o, box(0.3, 0.04, 0.03, 0), trim, a * 0.6, -0.33 + i * 0.22, 0.2, { r: [0, -a * 0.5, 0] }); } add(o, box(1.05, 0.08, 0.2, 0), trim, 0, -0.6, 0.06); o.position.set(x0, y0, z0); o.rotation.y = r; q.add(o); };
  for (const a of [-1, 1]) { window_(g, a * 1.25, Y + 1.12, f, 0); window_(g, a * (W / 2 - 0.17), Y + 1.12, -0.2, a * PI / 2); }
  for (const a of [-2.05, -0.7, 0.7, 2.05]) add(g, box(0.13, 2, 0.13, 0), trim, a, Y + 1, 2.72); // veranda with turned rails
  for (const a of [-1, 1]) { add(g, box(1.36, 0.09, 0.1, 0), trim, a * 1.38, Y + 0.72, 2.72); add(g, box(1.36, 0.07, 0.08, 0), trim, a * 1.38, Y + 0.2, 2.72); for (let i = 0; i < 6; i++) add(g, box(0.07, 0.5, 0.05, 0), trim, a * (0.86 + i * 0.21), Y + 0.46, 2.72); add(g, box(0.1, 0.09, 1.15, 0), trim, a * 2.05, Y + 0.72, 2.12); }
  const gable = (w, h, d, x0, y0, z0, r, deco) => { // steep roof with ribs, bargeboards and a carved gable
    const o = G(), hw = w / 2, sl = Math.hypot(hw, h), an = Math.atan2(h, hw); const s = new THREE.Shape(); s.moveTo(-hw + 0.3, 0); s.lineTo(0, h - 0.2); s.lineTo(hw - 0.3, 0); s.closePath(); add(o, ext(s, d - 0.7), c, 0, 0, -d / 2 + 0.35);
    for (const a of [-1, 1]) { add(o, box(sl + 0.16, 0.12, d, 0), roof[0], a * hw / 2, h / 2, 0, { r: [0, 0, -a * an] }); const n = Math.round(d / 0.42); for (let i = 0; i <= n; i++) add(o, box(sl + 0.16, 0.07, 0.1, 0), roof[1], a * hw / 2 + a * Math.sin(an) * 0.08, h / 2 + Math.cos(an) * 0.08, -d / 2 + (i / n) * d, { r: [0, 0, -a * an] }); for (const e of [-1, 1]) add(o, box(sl + 0.2, 0.22, 0.09, 0), trim, a * hw / 2, h / 2 - 0.05, e * (d / 2 + 0.02), { r: [0, 0, -a * an] }); }
    add(o, box(0.26, 0.16, d + 0.1, 0), roof[1], 0, h + 0.08, 0); if (deco) { for (const e of [-1, 1]) add(o, box(0.1, 0.6, 0.09, 0), trim, e * 0.14, h + 0.24, d / 2 + 0.03, { r: [0, 0, -e * 0.5] }); for (let i = -3; i <= 3; i++) add(o, box(0.1, (h - 0.3) * (1 - Math.abs(i) / 4.4), 0.05, 0), i % 2 ? trim : c2, i * 0.26, (h - 0.3) * (1 - Math.abs(i) / 4.4) / 2 + 0.03, d / 2 - 0.3); }
    o.position.set(x0, y0, z0); o.rotation.y = r; g.add(o); };
  gable(D + 1.2, 1.75, W + 0.7, 0, Y + H, -0.1, PI / 2, false); gable(2.5, 1.25, 2.6, 0, Y + H + 0.02, 1.85, 0, true); add(g, box(W + 0.5, 0.1, 1.5, 0), roof[0], 0, Y + H - 0.1, 2.25, { r: [0.2, 0, 0] }); for (let i = 0; i < 11; i++) add(g, box(0.09, 0.06, 1.5, 0), roof[1], -2.3 + i * 0.46, Y + H - 0.03, 2.25, { r: [0.2, 0, 0] });
  for (let i = 0; i < 6; i++) { add(g, box(1.05, 0.12, 0.34, 0), i % 2 ? '#b78b63' : '#a67a54', wing * (2.45 + i * 0.26), Y - 0.3 - i * 0.22, 2.35, { r: [0, PI / 2, 0] }); } for (const e of [-0.5, 0.5]) add(g, box(1.95, 0.1, 0.08, 0), trim, wing * 3.05, Y + 0.05, 2.35 + e, { r: [0, 0, -wing * 0.7] });
  for (const a of [-1.75, 1.6]) { add(g, cyl(0.17, 0.12, 0.26, 8), '#c8673e', a, Y + 0.2, 2.4); add(g, tuft, pick(['#58a04c', '#7dba52']), a, Y + 0.5, 2.4, { s: [0.28, 0.28, 0.28] }); add(g, ball, pick(['#ef5f8f', '#ffd34d']), a + 0.1, Y + 0.7, 2.48, { s: [0.07, 0.07, 0.07] }); }
  if (rnd() < 0.5) { for (let i = 0; i < 5; i++) add(g, box(0.36, R(0.4, 0.62), 0.03, 0), pick(['#ee4a2b', '#fbf7ee', '#4f6fc0', '#ffc21a', '#ef6f92']), -0.95 + i * 0.47, 1.62, 1.95); add(g, box(2.9, 0.025, 0.025, 0), '#efe6d2', 0, 1.9, 1.95); }
  g.position.set(x, 0, z); g.rotation.y = ry; p.add(g);
}
function palm(p, x, y, z, h = R(5, 8)) {
  const g = G(), b = R(-0.9, 0.9), bend = [V(0, 0, 0), V(b * 0.15, h * 0.35, 0), V(b * 0.55, h * 0.72, 0), V(b, h, 0)], cv = new THREE.CatmullRomCurve3(bend); add(g, tube(bend, 0.2, 9, 7, (t) => 1.25 - 0.62 * t), '#a07a55'); add(g, cyl(0.24, 0.38, 0.4, 7), '#8a6646', 0, 0.16, 0);
  for (let i = 1; i < 9; i++) { const q = cv.getPointAt(i / 9.5), r = 0.27 - 0.12 * (i / 9); add(g, cyl(r, r * 0.86, 0.1, 7), i % 2 ? '#86633f' : '#b48c63', q.x, q.y, q.z); }
  const n = 12; for (let i = 0; i < n; i++) { const up = i % 3, L = [2.9, 2.7, 2.1][up] * R(0.92, 1.1); add(g, frond, ['#3f8f49', '#5aa850', '#86c25c'][up], b, h + 0.05, 0, { s: [L, L * 0.95, L], r: [0, i * 2.399 + rnd() * 0.3, [-0.42, -0.02, 0.48][up]] }); }
  for (let i = 0; i < 4; i++) add(g, sph8, i % 2 ? '#7a9a3c' : '#93592a', b + Math.cos(i * 1.7) * 0.26, h - 0.2, Math.sin(i * 1.7) * 0.26, { s: [0.17, 0.21, 0.17] }); g.position.set(x, y, z); g.rotation.y = rnd() * 6; p.add(g);
}
function tree(p, x, y, z, s = R(1, 1.8)) {
  const g = G(), kind = rnd(), clump = (a, b, d, r, c, k = 0.8) => { add(g, ico, c[0], a, b, d, { s: [r * 0.84, r * 0.84 * k, r * 0.84] }); add(g, tuft, c[1], a, b, d, { s: [r, r * k, r], r: [0, a * 7 + d * 3, 0] }); add(g, tuftTop, c[2], a, b + 0.05, d, { s: [r * 1.03, r * k * 1.05, r * 1.03], r: [0, a * 5 + 1, 0] }); }, limb = (a, r) => add(g, tube(a, r, 5, 6, (t) => 1.15 - 0.65 * t), '#76543a');
  if (kind < 0.36) { // rain tree: a wide umbrella
    const c = ['#2f6b3c', '#4b9148', '#8abf55']; limb([V(0, 0, 0), V(0.08, 0.9, 0), V(0, 1.7, 0)], 0.24); for (const [a, d] of [[-1.05, 0.2], [0.95, -0.3], [0.1, 0.95], [-0.1, -0.95]]) limb([V(0, 1.45, 0), V(a * 0.5, 1.95, d * 0.5), V(a, 2.35, d)], 0.12);
    for (const [a, b, d, r] of [[0, 2.85, 0, 1.15], [-1.15, 2.5, 0.25, 0.95], [1.1, 2.55, -0.3, 0.98], [0.15, 2.45, 1.1, 0.88], [-0.15, 2.5, -1.1, 0.9]]) clump(a, b, d, r, c, 0.56);
  } else if (kind < 0.72) { // mango: tall and round
    const c = ['#2c6138', '#3f8a49', '#74b457']; limb([V(0, 0, 0), V(-0.08, 0.7, 0.03), V(0.04, 1.6, 0)], 0.23); limb([V(0, 1, 0), V(0.4, 1.5, 0.1), V(0.7, 1.9, 0.15)], 0.1); for (const [a, b, d, r] of [[0, 2.1, 0, 1.05], [-0.62, 1.95, 0.3, 0.74], [0.68, 2, -0.15, 0.78], [0.05, 2.85, 0.05, 0.82], [-0.2, 2.35, -0.6, 0.7]]) clump(a, b, d, r, c); for (let i = 0; i < 6; i++) add(g, ball, '#ffb52e', Math.cos(i * 1.1) * 0.95, 1.7 + (i % 3) * 0.3, Math.sin(i * 1.1) * 0.95, { s: [0.1, 0.13, 0.1] });
  } else if (kind < 0.88) { // in flower
    const f = pick([['#7a3a5c', '#e0649a', '#ffa3c4'], ['#a34a22', '#f07a35', '#ffb45e'], ['#8a7420', '#f2c230', '#ffe682']]); limb([V(0, 0, 0), V(0.12, 0.7, 0), V(-0.05, 1.5, 0)], 0.18); limb([V(0.05, 0.9, 0), V(0.45, 1.4, 0.1), V(0.75, 1.8, 0.1)], 0.09); for (const [a, b, d, r, k] of [[0, 2, 0, 0.92, 0], [-0.6, 1.8, 0.2, 0.62, 1], [0.68, 1.95, 0, 0.7, 0], [0.05, 2.6, 0, 0.62, 0], [0, 1.75, -0.55, 0.6, 1]]) clump(a, b, d, r, k ? ['#2f6b3c', '#4b9148', '#7db554'] : f);
  } else for (let i = 0; i < 3; i++) { // banana clump
    const a = i * 2.1, X = Math.cos(a) * 0.4, Z = Math.sin(a) * 0.4, H = R(1.1, 1.7); add(g, cyl(0.11, 0.17, H, 7), '#9bb060', X, H / 2, Z); for (let k = 0; k < 6; k++) add(g, broad, k % 2 ? '#62ad4a' : '#8ccb58', X, H - 0.05, Z, { s: [R(1.3, 1.75), 1.4, 1.35], r: [0, k * 1.05 + i, 0.75 - (k % 3) * 0.3] }); }
  g.scale.setScalar(s); g.position.set(x, y, z); g.rotation.y = rnd() * 6; p.add(g);
}
function bridge(p, z) {
  const c = new THREE.CatmullRomCurve3([V(-26, 5, z), V(-9, 5.8, z), V(0, 6, z), V(9, 5.8, z), V(26, 5, z)]), n = 26;
  for (let i = 0; i < n; i++) { const a = c.getPointAt(i / n), b = c.getPointAt((i + 1) / n), m = a.clone().add(b).multiplyScalar(0.5); add(p, box(a.distanceTo(b) + 0.1, 0.4, 2.2, 0), '#fff6e4', m.x, m.y, m.z); add(p, box(a.distanceTo(b) * 0.7, 0.16, 0.14, 0), lamp('#f0b429'), m.x, m.y + 0.3, m.z + 1.1); }
  for (const s of [-1, 1]) { const x = s * 10; for (const o of [-1, 1]) add(p, cyl(0.24, 0.38, 13, 8), '#fffaf0', x, 6.4, z + o * 1.3, { r: [-o * 0.17, 0, 0] }); add(p, new THREE.ConeGeometry(0.9, 2.2, 8), '#f0b429', x, 13.6, z); for (let i = 1; i < 7; i++) for (const q of [-1, 1]) { const e = c.getPointAt(THREE.MathUtils.clamp(0.5 + s * 0.19 + q * i * 0.022, 0, 1)); add(p, tube([V(x, 12.4, z), e], 0.035, 1, 4), '#ffffff'); } }
}
function dun(p, x, z, s) { const g = G(); add(g, cyl(5, 5.4, 2, 9), '#f7efe0', 0, 1, 0); add(g, cyl(4.2, 4.2, 3, 9), '#e9dcc0', 0, 3.4, 0); add(g, cyl(4.25, 4.25, 2.4, 9), win('#ffdf9a'), 0, 3.4, 0); for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283; add(g, box(0.45, 4, 0.45, 0), '#fffaf0', Math.cos(a) * 4.7, 3, Math.sin(a) * 4.7); } const pr = [[0.05, 9.6], [0.3, 8.4], [1.3, 6.9], [3.4, 5.7], [6.1, 5]].map((a) => new THREE.Vector2(...a)); add(g, new THREE.LatheGeometry(new THREE.SplineCurve(pr).getPoints(12), 18), '#f0b429'); add(g, cyl(0.03, 0.09, 1.6, 6), '#f0b429', 0, 10.2, 0); g.position.set(x, 0.8, z); g.scale.setScalar(s); p.add(g); }
function fort(p, x, z) { const g = G(); add(g, box(12, 4, 9, 0.1), '#fbf7ee', 0, 2, 0); add(g, cyl(2.2, 2.4, 9, 8), '#fbf7ee', -3.5, 4.5, 2); add(g, new THREE.ConeGeometry(2.7, 2.4, 8), '#b9472f', -3.5, 10.2, 2); for (let i = 0; i < 9; i++) add(g, box(0.8, 0.8, 0.6, 0), '#fbf7ee', -5.4 + i * 1.35, 4.4, 4.3); for (let i = 0; i < 4; i++) { add(g, box(0.9, 1.5, 0.1, 0), '#4b3a3a', -0.5 + i * 1.7, 2, 4.52); add(g, box(0.9, 1.5, 0.02, 0), win('#ffd27a'), -0.5 + i * 1.7, 2, 4.6); } g.position.set(x, 1.2, z); g.rotation.y = -PI / 2; p.add(g); }
function market(p, s, z) { const g = G(), c = pick(['#ee4a2b', '#ffc21a', '#1f8a8c', '#ef93a6']); add(g, box(2.2, 1, 1.4, 0.1), '#c98d5a', 0, 0.6, 0); for (const a of [-1, 1]) add(g, cyl(0.05, 0.05, 2.4, 5), '#fff6e4', a, 1.2, 0.6); for (let i = 0; i < 6; i++) add(g, box(0.45, 0.1, 2.2, 0), i % 2 ? '#fff6e4' : c, -1.12 + i * 0.45, 2.5, 0, { r: [0.15, 0, 0] }); for (let i = 0; i < 5; i++) add(g, ball, pick(['#ee4a7a', '#8cbf6a', '#ffc21a']), -0.8 + i * 0.4, 1.2, 0, { s: [0.19, 0.17, 0.19] }); add(g, ball, win('#fff0b0'), 0, 2.1, 0, { s: [0.22, 0.22, 0.22] }); g.position.set(s * 6, 0.95, z); g.rotation.y = (-s * PI) / 2; p.add(g); }

export const CHUNK = 40;
export function buildChunk(id, variant, special) {
  rnd = rng(variant * 977 + id.length * 131 + (special ? 55 : 0)); const p = G(), L = CHUNK, mid = -L / 2;
  const bank = (s, c, e, x = 41) => { add(p, flat, c, s * x, -2.1, mid, { s: [60, 6, L] }); if (e) add(p, flat, e, s * (x - 29.4), 1, mid, { s: [1.2, 0.5, L] }); };
  const rail = (x, y) => { for (let z = -1; z > -L; z -= 2) add(p, box(0.12, 0.95, 0.12, 0), '#fbf2de', x, y + 0.47, z); add(p, flat, '#fbf2de', x, y + 0.95, mid, { s: [0.14, 0.1, L] }); add(p, flat, '#fbf2de', x, y + 0.5, mid, { s: [0.07, 0.07, L] }); };
  const meadow = (s, x0, x1, n) => { for (let i = 0; i < n; i++) { const x = s * R(x0, x1), z = -R(1, L - 1); if (i % 3) add(p, sph8, pick(['#6fae52', '#8cc868', '#5fa04e']), x, 0.92, z, { s: [R(0.25, 0.6), R(0.16, 0.34), R(0.25, 0.6)] }); else for (let k = 0; k < 3; k++) add(p, ball, pick(['#ffd34d', '#fbf7ee', '#ef6f92']), x + R(-0.4, 0.4), 1.08, z + R(-0.4, 0.4), { s: [0.1, 0.1, 0.1] }); } };
  if (id === 'waterfront') {
    bank(-1, '#e3b98c', '#fff6e4'); bank(1, '#7fb866', '#c9b08a'); for (let i = 0; i < 10; i++) shophouse(p, -20, -2 - i * 4, PI / 2, R(5.4, 7.6)); rail(-11.5, 0.95); for (let z = -2; z > -L; z -= 4) for (let k = 0; k < 2; k++) add(p, flat, (z / 4 + k) % 2 ? '#edc9a2' : '#d8a97c', -13.6 - k * 1.5, 0.915, z, { s: [1.5, 0.02, 4] }); for (let i = 0; i < 9; i++) person(p, -R(12.4, 16), 0.92, -R(1, L - 1)); for (let z = -8; z > -L; z -= 10) planter(p, -12.3, 0.92, z);
    for (let z = -4; z > -L; z -= 10) { palm(p, -14.4, 0.9, z); add(p, cyl(0.07, 0.09, 3, 6), '#3a3442', -12.6, 2.4, z - 4); add(p, ball, lamp('#ffe2a0'), -12.6, 4.1, z - 4, { s: [0.28, 0.28, 0.28] }); }
    if (special) { bridge(p, -20); dun(p, 30, -26, 1.7); palm(p, 15, 0.9, -5); palm(p, 16, 0.9, -34); } else for (let z = -5; z > -L; z -= 10) { stilt(p, 15 + R(0, 1), z, -PI / 2); tree(p, 21 + R(0, 6), 0.9, z + 3); palm(p, 19 + R(0, 3), 0.9, z - 4); person(p, 13 + R(0, 1), 0.92, z - 2.6); }
    meadow(1, 12.4, 27, 34); add(p, flat, '#d9bd8c', 12.9, 0.915, mid, { s: [1.3, 0.02, L] }); boat(p, 10, 0.05, -12, 0.1, pick(COL3)); boat(p, 9.9, 0.05, -31, -0.15, pick(COL3));
  } else if (id === 'bazaar') {
    bank(-1, '#d9b08c', null, 38); bank(1, '#d9b08c', null, 38); add(p, flat, '#7b6a78', 0, -2.06, mid, { s: [20, 6, L] }); for (let z = -2; z > -L; z -= 4) add(p, flat, '#ffe9b0', 0, 0.96, z, { s: [0.3, 0.04, 1.8] });
    for (let i = 0; i < 10; i++) for (const s of [-1, 1]) shophouse(p, s * 12.2, -2 - i * 4, (-s * PI) / 2, R(6.5, 9.5)); for (let z = -3; z > -L; z -= 5) for (const s of [-1, 1]) if (rnd() > 0.2) market(p, s, z); for (let i = 0; i < 16; i++) person(p, (i % 2 ? 1 : -1) * R(4.3, 8.6), 0.96, -R(1, L - 1)); for (const s of [-1, 1]) add(p, flat, '#c9b3a6', s * 8.2, 0.97, mid, { s: [2.4, 0.06, L] });
  } else if (id === 'kampung') {
    bank(-1, '#7fb866', '#b89468'); bank(1, '#86bd6a', '#b89468'); if (special) { fort(p, 20, -20); for (const z of [-4, -36]) { palm(p, 14, 0.9, z); tree(p, 24, 0.9, z); } }
    for (let z = -4; z > -L; z -= 8) for (const s of [-1, 1]) { if (special && s > 0) continue; stilt(p, s * (14 + R(0, 1.2)), z, (-s * PI) / 2); if (rnd() < 0.6) stilt(p, s * (23 + R(0, 3)), z + 2, (-s * PI) / 2); palm(p, s * (18.6 + R(0, 2)), 0.9, z - 3); if (rnd() < 0.6) tree(p, s * (28 + R(0, 5)), 0.9, z); } for (const s of [-1, 1]) { add(p, box(3, 0.2, 1.3, 0), '#a87a50', s * 11, 0.9, mid + s * 8); meadow(s, 12.4, 28, 26); boat(p, s * 9.9, 0.05, mid + s * 11, s * 0.2, pick(COL3)); for (let i = 0; i < 3; i++) person(p, s * R(12.2, 13.4), 0.92, -R(1, L - 1)); }
  } else for (const [x, z, s] of variant % 2 ? [[-21, -8, 9], [24, -28, 12]] : [[21, -10, 9], [-25, -30, 13]]) { add(p, sph, '#f3d9a0', x, -0.6, z, { s: [s, 1.8, s * 0.8] }); add(p, sph, '#6fb35f', x, -0.2, z, { s: [s * 0.72, 2.6, s * 0.55] }); for (let i = 0; i < 5; i++) palm(p, x + R(-0.5, 0.5) * s, 1.4, z + R(-0.35, 0.35) * s); for (let i = 0; i < 4; i++) add(p, new THREE.IcosahedronGeometry(1, 1), '#9b8f86', x + R(-0.8, 0.8) * s, 0.2, z + R(0.5, 0.75) * s, { s: [1.2, 1.1, 1] }); }
  return { near: bake(p), far: bake(p, { far: true, cast: false }) };
}
