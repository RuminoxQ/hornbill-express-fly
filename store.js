// Hornbill Express · © 2026 Kiu Kwan Tai. All rights reserved.
// Scores, passports and settings for the flying game. Kept on this device only.
const KEY = 'hornbill-fly:v1', DAY = 86400000, KEEP = 7 * DAY;
export const DEFAULTS = {
  music: 70, sfx: 90, master: 80, steering: 'drag', mouse: 'keys', keyMap: null, padMap: null, invert: false, diveSpeed: 100, aimHelp: true, reduceMotion: false, colorBlind: false,
  pin: '1234', timeLimit: 0, difficulty: 'normal', practice: true, dayNight: true, blockRude: true, dailyReset: true, tvTop: 5,
  kiosk: false, lockFull: false, attractAfter: 30, vibrate: true, showEvent: false, eventName: '', showPrize: false, prizeText: '',
};
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
const fill = (d) => Object.assign({ scores: [], passports: {}, courier: 'rhino', practised: false, quality: null }, d, { settings: Object.assign({}, DEFAULTS, d.settings) });
export let db = fill(read());
const subs = new Set(); export const onChange = (f) => subs.add(f);
function prune() { const cut = Date.now() - KEEP; db.scores = db.scores.filter((s) => s.ts > cut); for (const n in db.passports) if (db.passports[n].t < cut) delete db.passports[n]; }
export function save() { prune(); try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { /* private window: play on without saving */ } subs.forEach((f) => f()); }
prune();
try { addEventListener('storage', (e) => { if (e.key === KEY) { db = fill(read()); subs.forEach((f) => f()); } }); } catch (e) { /* none */ }
export const set = (k, v) => { db.settings[k] = v; save(); };

const day = (t) => new Date(t).toDateString();
const board = () => { const cut = Date.now() - KEEP; return db.scores.filter((s) => s.ts > cut && (!db.settings.dailyReset || day(s.ts) === day(Date.now()))); };
export function top(n) { const m = new Map(); for (const s of board()) if (s.name && (!m.has(s.name) || m.get(s.name).dist < s.dist)) m.set(s.name, s); return [...m.values()].sort((a, b) => b.dist - a.dist || a.ts - b.ts).slice(0, n); }
export const rank = (dist) => top(1e6).filter((s) => s.dist > dist).length + 1;
export const latest = () => board().filter((s) => s.name).sort((a, b) => b.ts - a.ts)[0];
export function stats() { const b = board(), sum = (k) => b.reduce((a, s) => a + (s[k] || 0), 0); return { flights: b.length, kuih: sum('kuih'), bulls: sum('bulls'), best: b.reduce((a, s) => Math.max(a, s.dist), 0) }; }
export function addScore(s) { const e = { ts: Date.now(), name: '', ...s }; db.scores.push(e); if (db.scores.length > 4000) db.scores = db.scores.slice(-4000); save(); return e; }
export const passport = (n) => (n && db.passports[n] && db.passports[n].s) || [];
export function stamp(n, list) { if (!n || !list.length) return passport(n); const s = [...new Set([...passport(n), ...list])]; db.passports[n] = { s, t: Date.now() }; save(); return s; }
export function clearScores() { db.scores = []; db.passports = {}; save(); }
export function csv() { const rows = [['date', 'time', 'name', 'distance_m', 'delivered', 'bullseyes', 'tips', 'stamps', 'ended_by']]; for (const s of db.scores) { const d = new Date(s.ts); rows.push([d.toLocaleDateString('en-CA'), d.toTimeString().slice(0, 8), s.name, s.dist, s.kuih, s.bulls, s.tips, (s.landmarks || []).join('; '), s.cause]); } return rows.map((r) => r.map((c) => '"' + String(c ?? '').replace(/"/g, '""') + '"').join(',')).join('\r\n'); }
