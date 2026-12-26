// Hornbill Express · © 2026 Kiu Kwan Tai. All rights reserved.
// Flying game rules. No drawing in here, so it can be tested on its own.
// Distances are metres: s = how far the bird has flown, x = left/right, y = height.
export const DISTRICTS = [
  { id: 'waterfront', name: 'Waterfront', len: 720, half: 8, stamp: 'Darul Hana Bridge', stampAt: 340 },
  { id: 'bazaar', name: 'Main Bazaar', len: 720, half: 6.2, stamp: 'Main Bazaar', stampAt: 360 },
  { id: 'kampung', name: 'Kampung', len: 920, half: 8, stamp: 'Fort Margherita', stampAt: 460 },
  { id: 'sea', name: 'Santubong', len: 640, half: 8.5, stamp: 'Mount Santubong', stampAt: 320 },
];
export const LAP = DISTRICTS.reduce((a, d) => a + d.len, 0);
export const STAMPS = DISTRICTS.map((d) => d.stamp);
export const CEIL = 12.5, STREET = 0.96, BRIDGE_AT = 340, BRIDGE_Y = 6;
export const POWER = {
  payung: { name: 'Payung', desc: 'The river stops rising', dur: 6 },
  teh: { name: 'Teh tarik', desc: 'Everything slows down', dur: 5 },
  tiffin: { name: 'Tiffin', desc: 'Pulls in tips', dur: 8 },
  helmet: { name: 'Rattan helmet', desc: 'Takes one crash' },
  feather: { name: 'Tail feather', desc: 'One feather back' },
  double: { name: 'Double box', desc: 'Next delivery counts twice' },
};
const PEOPLE = {
  river: ['Mak Siti, tambang', 'Pak Din, longboat', 'Kak Yah, by boat', 'Abang Mus, ferry'],
  street: ['Uncle Lim, noodles', 'Auntie Rose, kuih', 'Ah Seng, kopi', 'Mei, fruit stall'],
};
const DIFF = { easy: { speed: 0.86, rise: 0.7, gap: 1.2 }, normal: { speed: 1, rise: 1, gap: 1 }, hard: { speed: 1.14, rise: 1.35, gap: 0.86 } };
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function districtAt(s) {
  const lap = Math.floor(s / LAP); let d = s - lap * LAP, i = 0;
  while (d >= DISTRICTS[i].len) { d -= DISTRICTS[i].len; i++; }
  return { i, lap, d, info: DISTRICTS[i] };
}
export function rng(seed) { let a = seed >>> 0 || 1; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export class Flight {
  constructor(o = {}) {
    this.set = o.settings || {}; this.diff = DIFF[this.set.difficulty] || DIFF.normal;
    this.rand = rng(o.seed || (Date.now() & 0xffffffff));
    this.practice = !!o.practice; this.golden = !!o.golden;
    this.s = 0; this.x = 0; this.y = 5.5; this.vx = 0; this.vy = 0; this.speed = 13; this.slow = 0;
    this.water = 0; this.lives = 3; this.tips = 0; this.delivered = 0; this.bulls = 0; this.missed = 0; this.crashes = 0;
    this.ents = []; this.parcels = []; this.events = []; this.stamps = []; this.power = {}; this.helmet = false; this.double = false;
    this.time = 0; this.inv = 0; this.cool = 0; this.dead = false; this.deadT = 0; this.cause = '';
    this.nextAt = 46; this.slot = 0; this.nextId = 1; this.district = -1; this.steps = { steer: false, drop: false };
    this.spawn();
  }
  emit(type, d = {}) { this.events.push({ type, ...d }); }
  r(a, b) { return a + this.rand() * (b - a); }
  pick(a) { return a[Math.floor(this.rand() * a.length)]; }
  floor(s = this.s) { return districtAt(s).info.id === 'bazaar' ? Math.max(STREET, this.water) : this.water; }
  half() { const D = districtAt(this.s).info; return D.id === 'bazaar' && this.y < 4 ? 3.9 : D.half; }
  absY(e) { return e.y + (e.rel ? this.floor(e.d) : 0); }
  ex(e) { return e.t === 'kite' ? e.x + Math.sin(this.time * e.w + e.ph) * e.sway : e.x; }

  add(t, d, x, y, more = {}) { const e = { id: this.nextId++, t, d, x, y, ...more }; this.ents.push(e); return e; }
  coins(d, x, y, n, dx = 0, dy = 0, rel = false) { for (let i = 0; i < n; i++) this.add('coin', d + i * 2.6, clamp(x + dx * i, -7, 7), y + dy * i, { rel }); }

  spawn() {
    while (this.nextAt < this.s + 215) {
      const at = this.nextAt, D = districtAt(at), id = D.info.id, hard = Math.min(1, at / 4500), R = this.r.bind(this);
      const half = D.info.half - 1.6, street = id === 'bazaar', lvl = Math.max(this.water, street ? STREET : 0);
      let gap = (27 - 7 * hard) * this.diff.gap;
      const nearBridge = id === 'waterfront' && Math.abs(D.d - BRIDGE_AT) < 30, edge = D.d < 14 || D.info.len - D.d < 14;
      const k = this.slot++;
      if (nearBridge || edge) { if (nearBridge && Math.abs(D.d - BRIDGE_AT) < 14) this.coins(at - 8, 0, 3.2, 6); }
      else if (k % 5 === 2 || (this.practice && at < 230 && k === 1)) {
        const x = R(-half * 0.6, half * 0.6);
        this.add('target', at, x, street ? 1.75 : 2.35, { rel: true, street, who: this.pick(street ? PEOPLE.street : PEOPLE.river), r: 2.3 });
        gap *= 1.15;
      } else if (this.practice && at < 230) this.coins(at - 6, R(-3, 3), 4, 6, R(-0.4, 0.4), 0);
      else {
        const c = this.rand();
        const list = { waterfront: ['kite', 'mast', 'mast', 'lights'], bazaar: ['lights', 'lights', 'smoke', 'kite'], kampung: ['log', 'mast', 'lights', 'log', 'kite'], sea: ['rock', 'kite', 'rock', 'mast'] }[id];
        const h = this.pick(list);
        const n = 1 + (this.rand() < 0.25 + hard * 0.6 ? 1 : 0);
        if (h === 'lights') {
          const y = clamp(lvl + R(4.6, 6.6), 5.6, 9.4), sag = 1.3;
          this.add('lights', at, 0, y, { sag, w: street ? 8 : 10.5 });
          if (c < 0.5) this.coins(at - 8, R(-3, 3), 1.3, 7, 0, 0, true); else this.coins(at - 6, R(-3, 3), y + 1.6, 5);
        } else if (h === 'kite') {
          for (let i = 0; i < n; i++) this.add('kite', at + i * 9, R(-half, half) * 0.8, clamp(lvl + R(4.5, 8), 5, 11), { sway: R(1, 2.4), w: R(0.7, 1.3), ph: R(0, 6), c: Math.floor(R(0, 3)) });
          this.coins(at - 8, R(-4, 4), 1.3, 7, R(-0.35, 0.35), 0, true);
        } else if (h === 'mast' || h === 'log' || h === 'rock') {
          const side = this.rand() < 0.5 ? -1 : 1;
          for (let i = 0; i < n + (h === 'log' ? 1 : 0); i++) {
            const x = clamp(side * (i % 2 ? -1 : 1) * R(1.2, half), -half, half);
            if (h === 'mast') this.add('mast', at + i * 8, x, 0, { rel: true, ry: R(-0.4, 0.4), c: Math.floor(R(0, 3)) });
            if (h === 'log') this.add('log', at + i * 7, x, 0, { rel: true, ry: R(-0.5, 0.5) });
            if (h === 'rock') this.add('rock', at + i * 11, x, 0, { r: R(1.5, 2.2), h: lvl + R(3.5, 7.5) });
          }
          this.coins(at - 8, -side * R(2, 5), 1.3, 8, side * 0.2, 0, true);
        } else if (h === 'smoke') { this.add('smoke', at, R(-2.5, 2.5), 1, { rel: true }); this.coins(at + 1, R(-2, 2), 3.4, 5); }
        if (c > 0.84) this.add('power', at + gap * 0.5, R(-half, half) * 0.8, R(2.4, 5), { rel: true, id2: this.lives < 3 && this.rand() < 0.35 ? 'feather' : this.pick(['payung', 'teh', 'tiffin', 'helmet', 'double']) });
      }
      this.nextAt += gap;
    }
  }

  nextTarget() { let b = null; for (const e of this.ents) if (e.t === 'target' && !e.done && e.d > this.s - 1 && (!b || e.d < b.d)) b = e; return b; }
  // where a box dropped now would land, and how good that is (0 miss, 1 edge, 2 bullseye)
  aim() {
    const t = this.nextTarget(), near = t && t.d - this.s < 60, h = Math.max(0.2, this.y - 0.8 - (near ? this.absY(t) : this.floor()));
    const g = 14, tt = (Math.sqrt(1.44 + 2 * g * h) - 1.2) / g, d = this.s + this.speed * tt, x = this.x + this.vx * tt * 0.3;
    const a = { d, x, y: this.y - 0.8 - h, tt, t: near ? t : null, q: 0 };
    if (near) { const help = this.set.aimHelp !== false, dd = Math.abs(d - t.d), dx = Math.abs(x - t.x); if (dd < (help ? 7 : 4.2) && dx < (help ? 3.3 : 2.3)) a.q = dd < (help ? 3.4 : 2) && dx < (help ? 1.7 : 1.1) ? 2 : 1; }
    return a;
  }
  drop() {
    if (this.dead || this.cool > 0) return false;
    const a = this.aim(); this.cool = 0.75; this.steps.drop = true;
    const p = { id: this.nextId++, d0: this.s, x0: this.x, y0: this.y - 0.8, d: this.s, x: this.x, y: this.y - 0.8, k: 0, tt: Math.max(0.12, a.tt), q: a.q, target: a.q ? a.t : null, d1: a.d, x1: a.x, y1: a.y };
    if (a.q) { const f = a.q === 2 ? 0.12 : 0.45; p.d1 = a.t.d + clamp(a.d - a.t.d, -2, 2) * f; p.x1 = a.t.x + clamp(a.x - a.t.x, -2, 2) * f; a.t.done = true; }
    this.parcels.push(p); this.emit('drop'); return true;
  }

  // input: ix, iy from -1 to 1 (stick or keys), or tx, ty = position to head for (finger); dive = true
  update(dt, inp = {}) {
    if (this.dead) { this.deadT += dt; this.vy -= 22 * dt; this.y = Math.max(this.floor() - 0.6, this.y + this.vy * dt); this.s += this.speed * 0.35 * dt; return; }
    this.time += dt; this.inv = Math.max(0, this.inv - dt); this.cool = Math.max(0, this.cool - dt); this.slow = Math.max(0, this.slow - dt);
    for (const k in this.power) { this.power[k] -= dt; if (this.power[k] <= 0) { delete this.power[k]; this.emit('powerEnd', { id: k }); } }
    const top = (17 + 9 * Math.min(1, this.s / 3600)) * this.diff.speed * (this.power.teh ? 0.62 : 1) * (this.slow > 0 ? 0.7 : 1);
    this.speed += (top - this.speed) * Math.min(1, dt * 1.6);
    // steering
    let wx, wy;
    if (inp.tx !== undefined && inp.tx !== null) { wx = clamp((inp.tx - this.x) * 9, -17, 17); wy = clamp((inp.ty - this.y) * 9, -14, 14); }
    else { wx = (inp.ix || 0) * 12.5; wy = (inp.iy || 0) * 9.5; }
    if (inp.dive) wy = Math.min(wy, -15 * ((this.set.diveSpeed || 100) / 100) * Math.min(1, +inp.dive)); // dive: 0 to 1, how far the trigger is pressed
    if (Math.abs(wx) + Math.abs(wy) > 3) this.steps.steer = true;
    this.vx += (wx - this.vx) * Math.min(1, dt * 9); this.vy += (wy - this.vy) * Math.min(1, dt * 9);
    this.x += this.vx * dt; this.y += this.vy * dt;
    const hw = this.half(); if (Math.abs(this.x) > hw) { const to = Math.sign(this.x) * hw; this.x += (to - this.x) * Math.min(1, dt * 14); }
    if (this.y > CEIL) { this.y = CEIL; this.vy = Math.min(0, this.vy); }
    const s0 = this.s; this.s += this.speed * dt;
    // district
    const D = districtAt(this.s), key = D.lap * 4 + D.i;
    if (key !== this.district) { this.district = key; this.emit('district', { name: D.info.name, lap: D.lap, id: D.info.id }); }
    if (D.d >= D.info.stampAt && !this.stamps.includes(D.info.stamp)) { this.stamps.push(D.info.stamp); this.emit('stamp', { name: D.info.stamp }); }
    // river
    const learning = this.practice && this.s < 260;
    if (!learning && !this.power.payung) this.water = Math.min(7.5, this.water + (D.info.id === 'kampung' ? 0.27 : 0.12) * (1 + D.lap * 0.35) * this.diff.rise * dt);
    this.spawn();
    this.collide(s0, learning); if (this.dead) return;
    const fl = this.floor(); this.low = this.y - fl < 2.3;
    if (this.y < fl + 0.45) { this.y = fl + 0.5; this.hit(this.water >= fl ? 'water' : 'street', learning); this.vy = 9; }
    if (!this.dead) this.moveParcels(dt);
    for (const e of this.ents) if (e.t === 'target' && !e.done && e.d < this.s - 1) { e.done = true; this.missed++; this.emit('missed'); }
    this.ents = this.ents.filter((e) => !e.gone && e.d > this.s - 16);
    if (this.set.timeLimit && this.time >= this.set.timeLimit) this.end('time');
  }
  collide(s0, learning) {
    const x = this.x, y = this.y, s = this.s;
    for (const e of this.ents) {
      if (e.gone || e.d > s + 12) continue;
      const ey = this.absY(e), ex = this.ex(e), zr = e.t === 'rock' ? e.r : 0.7;
      const cross = e.d > s0 - zr && e.d < s + zr, dx = Math.abs(ex - x), dy = ey - y;
      if (e.t === 'coin') {
        if (this.power.tiffin && Math.abs(e.d - s) < 9 && dx < 7) { e.x += (x - e.x) * 0.16; e.y += (y - ey) * 0.16; }
        if (Math.abs(e.d - s) < 1.5 && dx < 1.35 && Math.abs(dy) < 1.35) { e.gone = true; const v = this.y - this.floor() < 2.3 ? 2 : 1; this.tips += v; this.emit('tip', { v }); }
      } else if (e.t === 'power') {
        if (Math.abs(e.d - s) < 1.6 && dx < 1.7 && Math.abs(dy) < 1.7) { e.gone = true; this.take(e.id2); }
      } else if (cross && this.inv <= 0) {
        let h = false;
        if (e.t === 'kite') { const f = clamp(y / ey, 0, 1), sx = e.x + 3 + (ex - e.x - 3) * f; h = (dx < 1.9 && Math.abs(dy) < 1.35) || (y < ey && Math.abs(sx - x) < 0.5); }
        if (e.t === 'lights') h = Math.abs(ey - e.sag * (1 - (x / e.w) ** 2) - 0.15 - y) < 0.62;
        if (e.t === 'mast') h = (dx < 1.35 && y < ey + 2.5) || (dx < 0.62 && y < ey + 4.9);
        if (e.t === 'log') h = dx < 1.75 && y < ey + 1.15;
        if (e.t === 'rock') h = dx < e.r * (1 - 0.55 * clamp(y / e.h, 0, 1)) + 0.35 && y < e.h;
        if (h) this.hit(e.t, learning);
        if (this.dead) return;
      }
    }
    const D = districtAt(s);
    if (D.info.id === 'waterfront' && this.inv <= 0) { const b = s - D.d + BRIDGE_AT; if (b > s0 - 0.6 && b < s + 0.6 && Math.abs(y - BRIDGE_Y) < 0.85) this.hit('bridge', learning); }
  }
  take(id) {
    if (id === 'helmet') this.helmet = true; else if (id === 'double') this.double = true;
    else if (id === 'feather') { if (this.lives < 3) this.lives++; else this.tips += 10; }
    else this.power[id] = POWER[id].dur;
    this.emit('power', { id });
  }
  hit(cause, learning) {
    if (this.inv > 0 || this.dead) return;
    this.inv = 2; this.slow = 0.7; this.speed *= 0.55; this.crashes++;
    if (cause !== 'water' && cause !== 'street') this.vy = cause === 'lights' || cause === 'bridge' ? this.vy * -0.5 : 5;
    if (learning) { this.emit('crash', { cause, free: true }); return; }
    if (this.helmet) { this.helmet = false; this.emit('helmet', { cause }); return; }
    this.lives--; this.emit('crash', { cause, lives: this.lives });
    if (this.lives <= 0) this.end(cause);
  }
  end(cause) { if (this.dead) return; this.dead = true; this.cause = cause; this.deadT = 0; this.vy = 4; this.emit('dead', { cause }); }
  moveParcels(dt) {
    for (const p of this.parcels) {
      p.k = Math.min(1, p.k + dt / p.tt); const k = p.k;
      p.d = p.d0 + (p.d1 - p.d0) * k; p.x = p.x0 + (p.x1 - p.x0) * k; p.y = p.y0 + (p.y1 - p.y0) * k * (0.25 + 0.75 * k);
      if (k < 1) continue;
      p.gone = true;
      if (!p.target) { this.emit('splash', { d: p.d, x: p.x, y: p.y }); continue; }
      const n = this.double ? 2 : 1, bull = p.q === 2, add = (bull ? 20 : 10) * n, down = (bull ? 1 : 0.5) * n;
      this.double = false; this.tips += add; this.delivered += n; if (bull) this.bulls++;
      this.water = Math.max(0, this.water - down); this.emit('deliver', { bull, add, down, d: p.d, x: p.x, y: p.y, who: p.target.who });
    }
    this.parcels = this.parcels.filter((p) => !p.gone);
  }
  result() { return { dist: Math.floor(this.s), kuih: this.delivered, bulls: this.bulls, tips: this.tips, landmarks: this.stamps.slice(), cause: this.cause, secs: Math.round(this.time) }; }
}

// Flies by itself: used behind the start screen and for testing.
export function autopilot(f, skill = 1) {
  const fl = f.floor(), half = f.half() - 0.4, haz = [], want = [];
  for (const e of f.ents) {
    const a = e.d - f.s; if (a < -1 || a > 40) continue;
    if (['kite', 'lights', 'mast', 'log', 'rock'].includes(e.t)) haz.push(e); else if (e.t === 'coin' || e.t === 'power') want.push(e);
  }
  const D = districtAt(f.s), br = D.info.id === 'waterfront' && BRIDGE_AT - D.d > -1 && BRIDGE_AT - D.d < 40;
  const tg = f.nextTarget(); let best = -1e9, bx = 0, by = 5;
  for (let i = 0; i <= 10; i++) for (let j = 0; j <= 10; j++) {
    const x = -half + (2 * half * i) / 10, y = fl + 1.1 + ((CEIL - fl - 1.6) * j) / 10; let v = -Math.abs(x - f.x) * 0.12 - Math.abs(y - f.y) * 0.16 - Math.abs(y - fl - 3) * 0.05;
    for (const e of haz) {
      const w = (1 - (e.d - f.s) / 60) * 14 * skill, ey = f.absY(e), ex = f.ex(e), dx = Math.abs(ex - x); let m = 9;
      if (e.t === 'lights') m = Math.abs(ey - e.sag * (1 - (x / e.w) ** 2) - y) - 0.6;
      if (e.t === 'kite') { const sx = e.x + 3 + (ex - e.x - 3) * clamp(y / ey, 0, 1); m = Math.min(Math.max(dx - 3.4, Math.abs(ey - y) - 1.5), y < ey ? Math.abs(sx - x) - 1.2 : 9); }
      if (e.t === 'mast') m = Math.max(dx - 1.5, y - ey - 5); if (e.t === 'log') m = Math.max(dx - 1.9, y - ey - 1.3); if (e.t === 'rock') m = Math.max(dx - e.r - 0.4, y - e.h);
      if (m < 1.1) v -= w * (1.1 - m);
    }
    if (br) { const m = Math.abs(y - BRIDGE_Y) - 0.9; if (m < 1) v -= 16 * (1 - m); }
    for (const e of want) { const q = Math.hypot(f.ex(e) - x, f.absY(e) - y); if (q < 1.4) v += (e.t === 'power' ? 1.6 : 0.5) * (1 - (e.d - f.s) / 50); }
    if (tg && tg.d - f.s < 45) v -= Math.abs(tg.x - x) * 0.7 + (y < f.absY(tg) + 1.6 ? 2 : 0);
    if (v > best) { best = v; bx = x; by = y; }
  }
  const a = f.aim(); if (a.q === 2) f.drop();
  return { tx: bx, ty: by };
}
