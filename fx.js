// Hornbill Express · © 2026 Kiu Kwan Tai. All rights reserved.
// The finish: water, sky, clouds, mountain ridges, edge light, and the glow and colour pass.
import * as THREE from './vendor/three.module.min.js';
import { rng } from './game.js';
const C = (c) => new THREE.Color(c);
// colours shared by every shader; view.js moves them with the time of day
export const U = {
  top: { value: C('#3f9fd8') }, hor: { value: C('#dff3f2') }, sunC: { value: C('#fff2d6') }, sunD: { value: new THREE.Vector3(0, 1, 0) }, rim: { value: 0.5 }, night: { value: 0 },
  mt: { value: C('#86b7b0') }, cl: { value: C('#ffffff') }, clS: { value: C('#b9cfe0') }, s: { value: 0 }, t: { value: 0 }, wake: { value: new THREE.Vector3() }, deep: { value: C('#12777c') }, near: { value: C('#4fd0c4') }, close: { value: 0 }, foam: { value: 1 }, start: { value: 0 },
};
const NOISE = 'float h21(vec2 p){p=fract(p*vec2(.1234,.4562));p+=dot(p,p+45.32);return fract(p.x*p.y*95.43);}float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}';

// light catching the edges of shapes, in the colour of the sky
export function edgeLight(mat) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uHor: U.hor, uRim: U.rim, uSunC: U.sunC });
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uHor;uniform vec3 uSunC;uniform float uRim;')
      .replace('#include <opaque_fragment>', '{ vec3 vd=normalize(vViewPosition); float e=pow(1.-clamp(dot(normal,vd),0.,1.),3.); outgoingLight+=mix(uHor,uSunC,.4)*e*uRim*(.35+.65*clamp(normal.y*.5+.5,0.,1.))*(.35+diffuseColor.rgb); }\n#include <opaque_fragment>');
  }; return mat;
}

export function waterMaterial() {
  const m = new THREE.MeshLambertMaterial({ color: '#ffffff' });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTop: U.top, uHor: U.hor, uSunC: U.sunC, uSunD: U.sunD, uS: U.s, uT: U.t, uWake: U.wake, uDeep: U.deep, uNear: U.near, uFoam: U.foam, uNight: U.night, uStart: U.start });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wP;').replace('#include <project_vertex>', '#include <project_vertex>\nwP=(modelMatrix*vec4(transformed,1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 wP;uniform vec3 uTop,uHor,uSunC,uSunD,uWake,uDeep,uNear;uniform float uS,uT,uFoam,uNight,uStart;vec3 wN;float foamA;${NOISE}`)
      .replace('#include <color_fragment>', `
  float along=mod(uS-wP.z,3000.); vec2 q=vec2(wP.x,along); float far=exp(-length(wP.xz)*.012);
  vec2 a=q*vec2(.55,.32)+vec2(uT*.25,uT*.5), b=q*vec2(1.3,.8)-vec2(uT*.4,uT*-.35); float e=.16;
  float n0=vn(a)+.5*vn(b), nx=vn(a+vec2(e,0.))+.5*vn(b+vec2(e,0.)), nz=vn(a+vec2(0.,e))+.5*vn(b+vec2(0.,e));
  wN=normalize(vec3((n0-nx)*1.25*far,1.,(nz-n0)*1.25*far));
  float banks=(along<722.||(along>1438.&&along<2362.)||(uStart>.5&&along>2500.))?1.:0.; float side=11.-abs(wP.x);
  float shore=banks*smoothstep(7.,0.,side); vec3 wc=mix(uDeep,uNear,clamp(shore*.75+(n0-.75)*.55,0.,1.));
  float line=vn(q*vec2(.35,1.1)+vec2(uT*.3,uT*.8)); float lace=smoothstep(.05,.0,abs(vn(b*1.15+3.)+.35*vn(b*2.9)-.68))*far*smoothstep(.45,.9,n0);
  foamA=lace*.13; foamA+=banks*uFoam*smoothstep(.55+line*.75,.2+line*.5,side)*.85;
  float wz=wP.z-.6, wx=abs(wP.x-uWake.x); foamA+=uWake.z*step(0.,wz)*exp(-wz*.16)*(.55*smoothstep(.3,.0,abs(wx-wz*.3-.3+.18*vn(q*2.5)))+.35*smoothstep(.9,.0,wx)*vn(q*4.));
  diffuseColor.rgb=mix(wc,vec3(1.),clamp(foamA,0.,1.)*(1.-.45*uNight));`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=normalize((viewMatrix*vec4(wN,0.)).xyz);')
      .replace('#include <opaque_fragment>', `{ vec3 v=normalize(cameraPosition-wP); float f=.05+.95*pow(1.-clamp(dot(wN,v),0.,1.),4.); vec3 r=reflect(-v,wN); vec3 sky=mix(uHor,uTop,smoothstep(.02,.6,r.y));
  outgoingLight=mix(outgoingLight,sky,clamp(f,0.,1.)*.72*(1.-foamA*.6)); float g=pow(max(dot(r,uSunD),0.),160.); outgoingLight+=uSunC*g*1.7*(1.-uNight*.5); }
#include <opaque_fragment>`);
  }; return m;
}

export function buildSky() {
  return new THREE.Mesh(new THREE.SphereGeometry(420, 32, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { a: U.top, b: U.hor, c: U.sunC, d: U.sunD, n: U.night }, vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform vec3 a,b,c,d;uniform float n;varying vec3 p;void main(){vec3 v=normalize(p);vec3 k=mix(b,a,smoothstep(-.02,.55,pow(max(v.y,0.),.8)));float s=max(dot(v,d),0.);k+=c*(pow(s,6.)*.16+pow(s,60.)*.3)*(1.-n*.6);k=mix(k,c*1.5,smoothstep(.9988,.9992,s)*step(.0,v.y));gl_FragColor=vec4(k,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }));
}

// three hand-drawn ridges, paler with distance
export function buildRidges() {
  const g = new THREE.Group(), rnd = rng(12), ph = Array.from({ length: 12 }, () => rnd() * 6.28);
  const bump = (x, c, w, h) => h * Math.exp(-(((x - c) / w) ** 2)), wob = (x, k, i) => Math.sin(x * k + ph[i]) + 0.5 * Math.sin(x * k * 2.3 + ph[i + 1]) + 0.28 * Math.sin(x * k * 5.1 + ph[i + 2]);
  const prof = [(x) => 20 + wob(x, 0.02, 0) * 6 + bump(x, 120, 70, 16) + bump(x, -170, 60, 20), (x) => 7 + wob(x, 0.03, 3) * 3 + bump(x, -150, 50, 14) + bump(x, 150, 44, 11), (x) => 5 + wob(x, 0.05, 6) * 2.4 + bump(x, -95, 40, 13) + bump(x, 105, 46, 15)];
  prof.forEach((f, i) => {
    const N = 260, W = 640, pos = [], uv = [], idx = []; for (let k = 0; k <= N; k++) { const x = (k / N - 0.5) * W, h = Math.max(2, f(x)); pos.push(x, -14, 0, x, h, 0); uv.push(x, 0, h, 1); if (k < N) { const j = k * 2; idx.push(j, j + 2, j + 1, j + 1, j + 2, j + 3); } }
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); q.setIndex(idx);
    const m = new THREE.Mesh(q, new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: { b: U.hor, m: U.mt, c: U.sunC, d: U.sunD, z: { value: [0.62, 0.22, 0.1][i] } }, vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `uniform vec3 b,m,c,d;uniform float z;varying vec3 p;${NOISE}void main(){float n=vn(p.xy*vec2(.16,.07)+vec2(p.y*.05,0.))+.5*vn(p.xy*vec2(.45,.22));float l=smoothstep(.45,1.05,n+d.x*.12);vec3 k=mix(m*.72,m*1.18+c*.06,l);k=mix(k,b,z);k=mix(b,k,smoothstep(-4.,26.,p.y)*.92);gl_FragColor=vec4(k,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` }));
    m.position.z = [-300, -275, -250][i]; m.renderOrder = -8 + i; m.userData.k = [0.5, 0.35, 0.2][i]; g.add(m);
  }); return g;
}

// soft painted clouds: light on top, cool shade below
function cloudTexture(seed) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d'), r = rng(seed), blobs = [];
  for (let i = 0; i < 46; i++) { const u = r() * 2 - 1, w = (1 - u * u) * (0.55 + 0.45 * Math.sin(u * 5 + seed)); blobs.push([256 + u * 180, 190 - r() * 95 * w, 30 + r() * 46 * (0.25 + w)]); }
  const paint = (dx, dy, k, col, al) => { for (const [a, b, s] of blobs) { const R = s * k, g = x.createRadialGradient(a + dx, b + dy, 0, a + dx, b + dy, R); g.addColorStop(0, `rgba(${col},${al})`); g.addColorStop(0.55, `rgba(${col},${al * 0.75})`); g.addColorStop(1, `rgba(${col},0)`); x.fillStyle = g; x.fillRect(a + dx - R, b + dy - R, R * 2, R * 2); } };
  paint(0, 4, 1, '60,60,60', 0.55); x.globalCompositeOperation = 'source-atop'; paint(-3, -9, 1.02, '255,255,255', 0.3); // red channel carries the light
  x.globalCompositeOperation = 'destination-out'; const g = x.createLinearGradient(0, 188, 0, 236); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,1)'); x.fillStyle = g; x.fillRect(0, 180, 512, 76);
  const t = new THREE.CanvasTexture(c); t.premultiplyAlpha = false; return t;
}
export function buildClouds() {
  const g = new THREE.Group(), r = rng(21); g.userData.items = [];
  for (let i = 0; i < 2; i++) { const geo = new THREE.PlaneGeometry(1, 0.5), mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { m: { value: cloudTexture(5 + i * 9) }, a: U.cl, b: U.clS, h: U.hor }, vertexShader: 'varying vec2 u;varying float f;void main(){u=uv;vec4 w=modelMatrix*vec4(position,1.);f=smoothstep(24.,64.,w.y);gl_Position=projectionMatrix*viewMatrix*w;}', fragmentShader: 'uniform sampler2D m;uniform vec3 a,b,h;varying vec2 u;varying float f;void main(){vec4 t=texture2D(m,u);vec3 k=mix(b,a,smoothstep(.1,.85,t.r));k=mix(mix(k,h,.5),k,f);gl_FragColor=vec4(k,t.a*.96);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
    for (let k = 0; k < 7; k++) { const m = new THREE.Mesh(geo, mat), w = 50 + r() * r() * 150; m.scale.set(w * (r() < 0.5 ? -1 : 1), w, 1); m.material.side = THREE.DoubleSide; m.position.set(((k + r() * 0.8) / 7 - 0.5) * 560, 58 + r() * 78, -330 + i * 8); m.renderOrder = -12 + i; g.add(m); } }
  return g;
}

// Mount Santubong: a steep forested massif with a long shoulder, worn into ridges and gullies
export function buildSantubong(clouds) {
  const r = rng(77), T = Array.from({ length: 4096 }, () => r()), at = (i, j) => T[((i & 63) + (j & 63) * 64)], sm = (t) => t * t * (3 - 2 * t);
  const n2 = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = sm(x - i), v = sm(y - j); return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v; }, ridge = (x, y) => 1 - Math.abs(2 * n2(x, y) - 1);
  const K = [[-150, 0], [-118, 7], [-92, 16], [-68, 25], [-50, 31], [-36, 42], [-22, 50], [-10, 58], [2, 71], [10, 74], [18, 68], [27, 52], [38, 41], [52, 35], [68, 24], [88, 14], [116, 6], [150, 0]];
  const top = (x) => { let i = 0; while (i < K.length - 2 && K[i + 1][0] < x) i++; return K[i][1] + (K[i + 1][1] - K[i][1]) * sm(Math.max(0, Math.min(1, (x - K[i][0]) / (K[i + 1][0] - K[i][0])))); };
  const NX = 190, NZ = 70, P = [], I = [], W = 300, D = 130; for (let i = 0; i <= NX; i++) for (let j = 0; j <= NZ; j++) {
    const x = (i / NX - 0.5) * W, z = (j / NZ - 0.5) * D, m = top(x), w = 15 + m * 0.42, d = Math.abs(z + 6 * Math.sin(x * 0.05)) / w, spur = ridge(x * 0.075 + z * 0.02, z * 0.028 + 5), fine = ridge(x * 0.19 + 9, z * 0.11), body = Math.exp(-(d ** 1.45));
    let h = m * body * (1 - 0.42 * (1 - spur) * Math.min(1, d * 1.7) - 0.17 * (1 - fine) * Math.min(1, d * 2.4)) + (n2(x * 0.45, z * 0.45) - 0.5) * 2.2 * Math.min(1, m / 20); h += 5 * Math.exp(-(((z - 44) / 14) ** 2)) * Math.min(1, m / 12) * n2(x * 0.07 + 3, 2); P.push(x, h - 5, z); if (i < NX && j < NZ) { const a = i * (NZ + 1) + j, b = a + NZ + 1; I.push(a, a + 1, b, b, a + 1, b + 1); } }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setIndex(I); geo.computeVertexNormals();
  const mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { b: U.hor, m: U.mt, c: U.sunC, d: U.sunD, a: U.top, k: U.close, n: U.night }, vertexShader: 'varying vec3 p,nn;void main(){p=position;nn=mat3(modelMatrix)*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform vec3 a,b,c,d,m;uniform float k,n;varying vec3 p,nn;${NOISE}void main(){vec3 N=normalize(nn);float cr=vn(p.xz*1.7+p.y*.9),big=vn(p.xz*.16+p.y*.05),sm=vn(vec2(p.x*3.1+p.z,p.y*3.4));float up=N.y;
  vec3 g=mix(vec3(.05,.16,.07),vec3(.16,.33,.10),cr*.75+big*.35);g=mix(g,vec3(.30,.42,.13),smoothstep(.72,.95,big)*.5);
  float band=vn(vec2(p.x*.35,p.y*1.5));float cliff=smoothstep(.42,.24,up+(big-.5)*.24)*smoothstep(10.,24.,p.y);vec3 rock=mix(vec3(.33,.29,.25),vec3(.58,.52,.45),band*.7+sm*.3);g=mix(g,rock,cliff*.85);
  N=normalize(N+vec3(cr-.5,0.,sm-.5)*.65*(1.-cliff*.5));float l=max(dot(N,normalize(d+vec3(0.,.12,.55))),0.);vec3 q=g*(c*l*1.75+mix(b,a,.45)*(.42+.4*up));q*=mix(1.,.42,n);q=mix(q,m*(.45+.75*l)*mix(1.,.8,n),clamp(.3*(1.-k*.55)+.45*n,0.,.8));
  float far=mix(.3,.1,k),foot=mix(.9,.62,k)*pow(clamp(1.-(p.y+3.)/mix(34.,17.,k),0.,1.),1.4);q=mix(q,b,clamp(far+foot,0.,1.));gl_FragColor=vec4(q,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
  const g = new THREE.Group(), body = new THREE.Mesh(geo, mat); body.renderOrder = -15; g.add(body); g.userData.mist = []; // a few soft clouds resting on the slopes
  const src = clouds.children; for (const [x, y, z, w, i] of [[52, 40, 34, 52, 0], [-44, 36, 40, 60, 9], [38, 55, 24, 34, 3], [66, 27, 44, 58, 11], [-78, 20, 46, 64, 5]]) { const m = new THREE.Mesh(src[i].geometry, src[i].material); m.position.set(x, y, z); m.scale.set(w, w * 0.62, 1); m.renderOrder = -5; m.userData.x = x; g.userData.mist.push(m); g.add(m); }
  return g;
}

// glow and colour: the picture is drawn off screen, bright parts are blurred and added back
export class Finish {
  constructor(r) {
    this.r = r; const gl = r.getContext(); this.ok = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')); if (!this.ok) return;
    const o = { type: THREE.HalfFloatType, depthBuffer: false }; this.main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); this.b = [0, 1, 2, 3].map(() => new THREE.WebGLRenderTarget(4, 4, o));
    this.scene = new THREE.Scene(); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene.add(this.quad);
    const vs = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', mk = (un, fs) => new THREE.ShaderMaterial({ uniforms: un, vertexShader: vs, fragmentShader: fs, depthTest: false, depthWrite: false });
    this.pick = mk({ m: { value: null }, p: { value: new THREE.Vector2() } }, 'uniform sampler2D m;uniform vec2 p;varying vec2 u;void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++){vec2 o=vec2(float(i&1)*2.-1.,float(i>>1)*2.-1.)*p;c+=min(texture2D(m,u+o).rgb,vec3(4.));}c*=.25;float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(.82,1.35,l),1.);}'); this.pick.toneMapped = false;
    this.blur = mk({ m: { value: null }, p: { value: new THREE.Vector2() } }, 'uniform sampler2D m;uniform vec2 p;varying vec2 u;void main(){vec3 c=texture2D(m,u).rgb*.227;c+=(texture2D(m,u+p*1.385).rgb+texture2D(m,u-p*1.385).rgb)*.316;c+=(texture2D(m,u+p*3.23).rgb+texture2D(m,u-p*3.23).rgb)*.0703;gl_FragColor=vec4(c,1.);}'); this.blur.toneMapped = false;
    this.out = mk({ m: { value: null }, b1: { value: null }, b2: { value: null }, k: { value: 0.6 }, warm: U.sunC, asp: { value: 1 } }, 'uniform sampler2D m,b1,b2;uniform float k,asp;uniform vec3 warm;varying vec2 u;void main(){vec3 c=texture2D(m,u).rgb+(texture2D(b1,u).rgb+texture2D(b2,u).rgb*1.2)*k;float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,1.1);c*=mix(vec3(.95,.97,1.05),mix(vec3(1.),warm,.12),smoothstep(0.,.8,l));vec2 d=u-.5;c*=1.-.42*smoothstep(.16,.62,dot(d,d)*1.25);gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}');
  }
  size() { const v = this.r.getDrawingBufferSize(new THREE.Vector2()); this.main.setSize(v.x, v.y); this.b.forEach((t, i) => t.setSize(Math.max(2, v.x >> (i < 2 ? 2 : 4)), Math.max(2, v.y >> (i < 2 ? 2 : 4)))); }
  pass(m, src, to, x, y) { if (m.uniforms.m) m.uniforms.m.value = src.texture; if (m.uniforms.p) m.uniforms.p.value.set(x / src.width, y / src.height); this.quad.material = m; this.r.setRenderTarget(to); this.r.render(this.scene, this.cam); }
  render(scene, cam) {
    const r = this.r, [a, b, c, d] = this.b; r.setRenderTarget(this.main); r.render(scene, cam); this.info = { calls: r.info.render.calls, tris: r.info.render.triangles }; const sh = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
    this.pass(this.pick, this.main, a, 1, 1); this.pass(this.blur, a, b, 1, 0); this.pass(this.blur, b, a, 0, 1); this.pass(this.blur, a, c, 1, 0); this.pass(this.blur, c, d, 0, 1); this.pass(this.blur, d, c, 1.6, 0); this.pass(this.blur, c, d, 0, 1.6);
    this.out.uniforms.b1.value = a.texture; this.out.uniforms.b2.value = d.texture; this.pass(this.out, this.main, null, 0, 0); r.shadowMap.autoUpdate = sh;
  }
}
