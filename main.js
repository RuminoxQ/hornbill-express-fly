// Hornbill Express · © 2026 Kiu Kwan Tai. All rights reserved.
// Screens, controls (touch, mouse, keyboard, controller), sound and booth behaviour for the flying game.
import { Flight, DISTRICTS, POWER, CEIL, STAMPS, clamp } from './game.js';
import { View, webglOK } from './view.js';
import { BIRDS } from './models.js';
import * as store from './store.js';
import { Audio } from './audio.js';
import { cleanName, isRude, MAX_NAME } from './names.js';
import * as C from './controls.js';
import { BUILD, sig } from './config.js';

const $ = (id) => document.getElementById(id), S = () => store.db.settings, now = () => performance.now();
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])), metres = (n) => Math.floor(n).toLocaleString('en-US') + ' m';
const nth = (n) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
const coarse = matchMedia('(pointer: coarse)').matches, A = new Audio();
let view, flight = null, demo, mode = 'loading', device = coarse ? 'touch' : 'keys', last = null, lastName = '', settingsFrom = 'title', goldNext = false, cut = true, isPractice = false;
const AREAS = ['waterfront', 'bazaar', 'kampung', 'santubong'], preview = AREAS.indexOf(new URLSearchParams(location.search).get('area')); // ?area=bazaar starts there; those flights are not scored
const timers = {}; const stop = (k) => { clearInterval(timers[k]); delete timers[k]; };

// ------------------------------------------------------------ screens
const SCREENS = ['title', 'over', 'name', 'settings', 'keys', 'couriers', 'passport', 'board', 'pin', 'staff', 'loading'];
function show(id) { SCREENS.forEach((s) => $('s-' + s).classList.toggle('hidden', s !== id)); $('hud').classList.toggle('hidden', mode !== 'play'); if (id && device !== 'touch') { const b = $('s-' + id).querySelector('button:not([disabled]):not(.hidden)'); if (b) b.focus({ preventScroll: true }); } }
function useDevice(d) { if (device === d) return; device = d; document.body.classList.toggle('keysin', d === 'keys' || d === 'pad'); $('padKeys').classList.toggle('hidden', d !== 'pad'); labels(); stickOn(); hintKey = ''; }
// keys and buttons in use. In kiosk mode a player's own changes last until the next return to the start screen
let guest = null; const keyMap = () => (guest && guest.k) || C.clean(S().keyMap, C.KEYS), padMap = () => (guest && guest.p) || C.clean(S().padMap, C.PAD);
function labels() {
  const k = keyMap(), p = padMap(), n = C.keyName, st = p.stick ? 'Right stick' : 'Left stick', K = $('keys').querySelectorAll('kbd'); (device === 'pad' ? [st, C.padShort(p.drop), C.padShort(p.dive), C.padShort(p.pause)] : [C.steerNames(k), n(k.drop), n(k.dive), n(k.pause)]).forEach((t, i) => { K[i].textContent = t; });
  $('cKeys').textContent = `${C.steerNames(k)} steer, ${n(k.drop)} drops, ${n(k.dive)} dives, ${n(k.pause)} pauses`; $('cPad').textContent = `${st} steers, ${C.padName(p.drop)} drops, ${C.padName(p.dive)} dives (squeeze harder to go faster), ${C.padName(p.pause)} pauses`; hintKey = '';
}
const stickOn = () => { const on = S().steering === 'stick' && device === 'touch'; $('stick').classList.toggle('hidden', !on); document.body.classList.toggle('stick', on); };
function apply() {
  const s = S(); A.set({ music: s.music / 100, sfx: s.sfx / 100, master: s.master / 100 }); document.body.classList.toggle('calm', s.reduceMotion); document.body.classList.toggle('kiosk', s.kiosk); stickOn();
  $('flyBtn').textContent = s.kiosk ? (coarse ? 'Tap to fly' : 'Press any button to fly') : 'Fly'; $('eventLine').classList.toggle('hidden', !(s.showEvent && s.eventName)); $('eventLine').textContent = s.eventName; $('prizeLine').classList.toggle('hidden', !(s.showPrize && s.prizeText)); $('prizeLine').textContent = s.prizeText;
  $('attractList').innerHTML = rows(5); { const b = store.top(1)[0]; $('bestLine').classList.toggle('hidden', !b || s.kiosk); if (b) $('bestLine').textContent = `${s.dailyReset ? 'Best today' : 'Best'}: ${b.name}, ${metres(b.dist)}`; } document.querySelectorAll('[data-out]').forEach((o) => { o.textContent = s[o.dataset.out] + '%'; }); if (flight) flight.set = { ...flight.set, aimHelp: s.aimHelp, diveSpeed: s.diveSpeed };
}
const rows = (n) => store.top(n).map((r, i) => `<li><b>${i + 1}</b><span>${esc(r.name)}</span><i>${metres(r.dist)}</i></li>`).join('') || '<li><span>No flights yet. Be the first!</span></li>';
function toast(t, sub = '', cls = '') { const e = document.createElement('div'); e.className = 'toast ' + cls; e.innerHTML = `<b>${esc(t)}</b>${esc(sub)}`; $('toasts').append(e); setTimeout(() => e.remove(), 1700); while ($('toasts').children.length > 2) $('toasts').firstChild.remove(); }
function fullscreen() { try { if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {}); } catch (e) { /* not supported */ } }
let wake = null; async function stayAwake() { try { if (!wake && navigator.wakeLock) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); } } catch (e) { /* not supported */ } }

function newDemo() { demo = new Flight({ seed: 3, settings: { difficulty: 'easy' } }); demo.demo = true; demo.ents = []; demo.nextAt = 1e12; demo.s = 130; demo.y = 3.6; cut = true; veil(); }
function veil() { const v = $('veil'); v.classList.add('on'); requestAnimationFrame(() => requestAnimationFrame(() => v.classList.remove('on'))); }
let intro = 1; const INTRO = 1.9; // seconds the camera takes to sweep in behind the bird
function banner(t, sub = '') { const b = $('banner'); b.classList.add('hidden'); b.children[0].textContent = t; b.children[1].textContent = sub; void b.offsetWidth; b.classList.remove('hidden'); clearTimeout(banner.t); banner.t = setTimeout(() => b.classList.add('hidden'), 2250); }
function pop(t, sub = '', plain) { const e = document.createElement('b'); e.className = plain ? 'plain' : ''; e.innerHTML = `${esc(t)}${sub ? `<small>${esc(sub)}</small>` : ''}`; $('pop').replaceChildren(e); setTimeout(() => e.remove(), 1100); }
function countUp(el, n, fmt) { const t0 = now(), go = () => { const u = S().reduceMotion ? 1 : clamp((now() - t0) / 900, 0, 1); el.textContent = fmt(Math.round(n * (1 - (1 - u) ** 3))); if (u < 1 && mode === 'over') requestAnimationFrame(go); else el.textContent = fmt(n); }; go(); }
function goTitle() { guest = null; wait = null; Object.keys(timers).forEach(stop); mode = 'title'; flight = null; A.stopMusic(); A.rain(0); view.setBird(store.db.courier); newDemo(); apply(); show('title'); }
function start(again) {
  Object.keys(timers).forEach(stop); A.unlock(); if (S().lockFull) fullscreen(); if (S().kiosk) stayAwake();
  isPractice = !again && preview < 0 && S().practice && (S().kiosk || !store.db.practised); const gold = goldNext; goldNext = false; view.setBird(gold ? 'gold' : store.db.courier);
  flight = new Flight({ settings: { ...S() }, practice: isPractice }); if (preview >= 0) { flight.s = DISTRICTS.slice(0, preview).reduce((a, d) => a + d.len, 0) + 8; flight.nextAt = flight.s + 46; flight.ents = []; flight.spawn(); } mode = 'play'; cut = true; hud = {}; hintKey = ''; $('toasts').innerHTML = ''; resetInput(); show(null); A.startMusic(now()); intro = S().reduceMotion ? 1 : 0; $('hud').classList.toggle('intro', intro < 1); $('pop').replaceChildren(); $('banner').classList.add('hidden'); veil();
}
function pause() { if (mode !== 'play' || flight.dead) return; mode = 'paused'; A.stopMusic(); A.rain(0); openSettings('play'); }
function resume() { mode = 'play'; resetInput(); show(null); A.startMusic(now()); }
function openSettings(from) { settingsFrom = from; const p = from === 'play'; if (!p) mode = 'page'; $('setTitle').textContent = p ? 'Paused' : 'Settings'; $('resume').classList.toggle('hidden', !p); $('pauseRow').classList.toggle('hidden', !p); $('setBack').classList.toggle('hidden', p); fillForms(); show('settings'); }
let keysFrom = 'settings', wait = null; // wait: the action whose new key or button we are listening for
function openKeys(from) { keysFrom = from; wait = null; keyTable(); $('kNote').textContent = S().kiosk && from !== 'staff' ? 'Your changes last until the game goes back to the start.' : 'Choose one, then press the key or button you want.'; show('keys'); }
function keyTable(focus) {
  const k = keyMap(), p = padMap(); $('kStick').value = p.stick; $('kTable').innerHTML = '<b>Action</b><b>Keyboard</b><b>Controller</b>' + C.ACTIONS.map(([a, t]) => `<span>${t}</span>` + ['k', 'p'].map((w) => (w === 'p' && !(a in C.PAD) ? '<i>Stick</i>' : `<button type="button" data-a="${a}" data-w="${w}" class="${wait && wait.a === a && wait.w === w ? 'wait' : ''}" aria-label="${t}, ${w === 'k' ? 'keyboard' : 'controller'}">${wait && wait.a === a && wait.w === w ? (w === 'k' ? 'Press a key' : 'Press a button') : esc(w === 'k' ? C.keyName(k[a]) : C.padName(p[a]))}</button>`)).join('')).join('');
  if (focus) { const e = $('kTable').querySelector(`[data-a="${focus.a}"][data-w="${focus.w}"]`); if (e) e.focus({ preventScroll: true }); }
}
function saveMaps(k, p) { if (S().kiosk && keysFrom !== 'staff') guest = { k, p }; else { guest = null; store.db.settings.keyMap = k; store.db.settings.padMap = p; store.save(); } labels(); }
function listen(a, w) { wait = { a, w, clear: false, until: now() + 8000 }; if (w === 'p' && !findPad()) { wait = null; keyTable({ a, w }); $('kNote').textContent = 'No controller yet. Plug it in or pair it, then press any button on it.'; return; } keyTable({ a, w }); $('kNote').textContent = 'Press Esc to keep it as it was.'; }
function got(v) { const { a, w } = wait; wait = null; if (v !== null) { const k = keyMap(), p = padMap(); if (w === 'k') saveMaps(C.assign(k, a, v), p); else saveMaps(k, C.assign(p, a, v)); A.click(); $('kNote').textContent = 'Saved. If another action used it, the two have swapped.'; } else $('kNote').textContent = 'Nothing changed.'; keyTable({ a, w }); }
$('kTable').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { A.unlock(); listen(b.dataset.a, b.dataset.w); } }); $('kStick').addEventListener('change', (e) => saveMaps(keyMap(), { ...padMap(), stick: +e.target.value }));
$('kReset').addEventListener('click', () => { saveMaps({ ...C.KEYS }, { ...C.PAD }); keyTable(); $('kNote').textContent = 'Back to the original keys and buttons.'; }); $('kDone').addEventListener('click', closeKeys); $('changeKeys').addEventListener('click', () => openKeys('settings')); $('staffKeys').addEventListener('click', () => openKeys('staff'));
function closeKeys() { wait = null; if (keysFrom === 'staff') staff(); else openSettings(settingsFrom); }
const keysOpen = () => !$('s-keys').classList.contains('hidden');
function findPad() { try { return [...navigator.getGamepads()].find((g) => g && g.connected && g.buttons.length > 3) || null; } catch (e) { return null; } }
function padState() { let g = null; try { g = [...navigator.getGamepads()].find((p) => p && p.connected); } catch (e) { /* blocked */ } $('padState').textContent = g ? 'Controller connected' : 'No controller yet. Plug it in or pair it, then press any button on it.'; $('padState').classList.toggle('on', !!g); }
addEventListener('gamepadconnected', () => { padState(); if (mode === 'play') toast('Controller connected', `${padMap().stick ? 'Right' : 'Left'} stick to steer, ${C.padShort(padMap().drop)} to drop`); }); addEventListener('gamepaddisconnected', () => { padState(); if (mode === 'play') { pause(); } });
function fillForms() { padState(); labels(); document.querySelectorAll('[data-set]').forEach((e) => { const v = S()[e.dataset.set]; if (e.type === 'checkbox') e.checked = !!v; else e.value = v; }); }
document.querySelectorAll('[data-set]').forEach((e) => e.addEventListener(e.type === 'range' || e.type === 'text' ? 'input' : 'change', () => { let v = e.type === 'checkbox' ? e.checked : e.type === 'range' || 'num' in e.dataset ? +e.value : e.value; if (e.dataset.set === 'pin' && !/^\d{4,8}$/.test(v)) return; store.set(e.dataset.set, v); apply(); if (e.dataset.set === 'lockFull' && v) fullscreen(); }));

const ENDS = { kite: 'Tangled in a kite string', mast: 'Bumped a boat mast', log: 'Hit a drift log', rock: 'Flew into the rocks', lights: 'Caught in the lights', bridge: 'Hit the footbridge', water: 'The river got you', street: 'Landed in the street', time: 'Time is up' };
function finish() {
  const r = flight.result(), entry = preview >= 0 ? {} : store.addScore(r); if (preview < 0) { store.db.practised = true; store.save(); } last = { r, entry }; mode = 'over'; A.stopMusic(); A.rain(0);
  const k = store.rank(r.dist); $('oTitle').textContent = ENDS[r.cause] || 'Good flight'; countUp($('oDist'), r.dist, metres); $('oRank').textContent = nth(k) + ' today'; $('oKuih').textContent = r.kuih; $('oBull').textContent = r.bulls; $('oTips').textContent = r.tips;
  const got = r.landmarks.filter((l) => !store.passport(lastName).includes(l)); $('oStamp').textContent = got.length ? `New stamp${got.length > 1 ? 's' : ''}: ${got.join(', ')}` : ''; $('saveName').classList.toggle('hidden', preview >= 0); show('over'); if (preview >= 0) { $('oRank').textContent = 'Preview'; return; }
  if (S().kiosk) { if (k <= 10) timers.over = setTimeout(openName, 3500); else countdown($('oAuto'), S().attractAfter, goTitle); }
}
function countdown(el, n, done) { stop('count'); const say = () => { el.textContent = `Back to start in ${n} seconds`; }; say(); timers.count = setInterval(() => { n--; say(); if (n <= 0) { stop('count'); done(); } }, 1000); }

// ------------------------------------------------------------ name entry
let nm = ''; const KB = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'];
$('kb').innerHTML = KB.map((k) => `<button type="button" data-k="${k}">${k}</button>`).join('') + '<button type="button" class="w2" data-k=" ">Space</button><button type="button" data-k="del" class="w2">Del</button>';
$('kb').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) type(b.dataset.k); });
function openName() { if (!last) return; Object.keys(timers).forEach(stop); mode = 'name'; nm = ''; const k = store.rank(last.r.dist); $('nRank').textContent = (k === 1 ? 'Best' : nth(k) + ' best') + ' flight today'; $('nDist').textContent = metres(last.r.dist); slots(); show('name'); if (device !== 'touch') $('kb').firstChild.focus(); let n = 25; const say = () => { $('nAuto').textContent = `Saves by itself in ${n} seconds`; }; say(); timers.name = setInterval(() => { n--; if (nmErr > now()) return; say(); if (n <= 0) saveName(true); }, 1000); }
function slots() { $('slots').innerHTML = Array.from({ length: MAX_NAME }, (_, i) => `<span class="${i < nm.length ? 'on' : i === nm.length ? 'cur' : ''}">${esc(nm[i] || '')}</span>`).join(''); $('slots').setAttribute('aria-label', 'Name so far: ' + (nm || 'empty')); }
function type(k) { if (k === 'del') nm = nm.slice(0, -1); else if (nm.length < MAX_NAME && !(k === ' ' && (!nm || nm.endsWith(' ')))) nm += k; A.click(); slots(); }
let nmErr = 0; const nameErr = (t) => { nmErr = now() + 2500; $('nAuto').textContent = t; };
function saveName(auto) {
  const n = cleanName(nm); if (!n && !auto) return nameErr('Type at least one letter or number'); if (n && S().blockRude && isRude(n)) { nm = ''; slots(); if (!auto) return nameErr('Please choose a different name'); }
  if (n && nm) { last.entry.name = n; const e = store.db.scores.find((s) => s.ts === last.entry.ts); if (e) e.name = n; lastName = n; store.stamp(n, last.r.landmarks); store.save(); A.gong(); }
  stop('name'); if (S().kiosk) return goTitle(); mode = 'over'; $('saveName').classList.add('hidden'); $('oRank').textContent = nth(store.rank(last.r.dist)) + ' today'; show('over');
}

// ------------------------------------------------------------ menu pages
const PAGES = {
  board() { $('boardTitle').textContent = S().dailyReset ? 'Best flights today' : 'Best flights'; $('boardList').innerHTML = rows(10); },
  settings() { openSettings('title'); },
  passport() { $('ppName').value = lastName; stamps(); },
  couriers() {
    const all = Object.values(store.db.passports).some((p) => p.s.length >= STAMPS.length); $('birds').innerHTML = '';
    for (const [id, b] of Object.entries(BIRDS)) { if (!b.name) continue; const e = document.createElement('button'); e.type = 'button'; e.className = store.db.courier === id ? 'sel' : ''; e.disabled = !!b.locked && !all; e.innerHTML = `<canvas width="260" height="192" aria-hidden="true"></canvas><b>${b.name}</b><span>${b.locked && all ? 'Unlocked' : b.desc}</span>`; e.addEventListener('click', () => { store.db.courier = id; store.save(); view.setBird(id); A.click(); $('birds').querySelectorAll('button').forEach((x) => x.classList.toggle('sel', x === e)); }); $('birds').append(e); view.picture(e.querySelector('canvas'), id); }
  },
};
function stamps() { const n = cleanName($('ppName').value), got = store.passport(n); $('stamps').innerHTML = STAMPS.map((s, i) => `<div class="${got.includes(s) ? 'got' : ''}"><img src="img/d${i + 1}.webp" alt=""><span>${s}</span></div>`).join(''); $('ppNote').textContent = n ? `${got.length} of ${STAMPS.length} stamps. Fly past a landmark, then save your flight as ${n}.` : 'Type the name you save your flights with.'; }
$('ppName').addEventListener('input', stamps);
document.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => { A.unlock(); A.click(); mode = 'page'; PAGES[b.dataset.go](); show(b.dataset.go); }));
document.querySelectorAll('.back').forEach((b) => b.addEventListener('click', goTitle));

// ------------------------------------------------------------ staff
let pin = '';
$('pinPad').innerHTML = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', 'Del'].map((k) => `<button type="button" data-k="${k}">${k}</button>`).join('');
function openPin() { if (mode === 'pin' || mode === 'staff') return; Object.keys(timers).forEach(stop); A.stopMusic(); A.rain(0); if (!demo) newDemo(); flight = null; mode = 'pin'; pin = ''; pinKey('C'); show('pin'); }
function pinKey(k) { if (k === 'C') pin = ''; else if (k === 'Del') pin = pin.slice(0, -1); else pin += k; const want = String(S().pin); $('pinDots').textContent = '•'.repeat(pin.length); if (pin === want) staff(); else if (pin.length >= want.length) { pin = ''; $('pinDots').textContent = 'Wrong'; } }
$('pinPad').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) pinKey(b.dataset.k); });
function staff() { mode = 'staff'; const s = store.stats(); $('stF').textContent = s.flights; $('stK').textContent = s.kuih; $('stB').textContent = s.bulls; $('stD').textContent = s.best.toLocaleString('en-US'); $('perf').textContent = `Picture quality ${5 - view.level} of 5${view.fps ? `, about ${view.fps} frames a second` : ''}.`; fillForms(); show('staff'); }
$('export').addEventListener('click', () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + store.csv()], { type: 'text/csv' })); a.download = 'hornbill-flights.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); });
$('clear').addEventListener('click', (e) => { const b = e.currentTarget; if (b.dataset.sure) { delete b.dataset.sure; store.clearScores(); b.textContent = 'Cleared'; staff(); } else { b.dataset.sure = 1; b.textContent = 'Tap again to clear'; } setTimeout(() => { delete b.dataset.sure; b.textContent = 'Clear scores'; }, 3000); });
let hold; $('corner').addEventListener('pointerdown', () => { hold = setTimeout(openPin, 5000); }); ['pointerup', 'pointerleave', 'pointercancel'].forEach((t) => $('corner').addEventListener(t, () => clearTimeout(hold)));

$('flyBtn').addEventListener('click', () => start()); $('again').addEventListener('click', () => start(true)); $('home').addEventListener('click', goTitle); $('saveName').addEventListener('click', openName); $('nSave').addEventListener('click', () => saveName());
$('pauseBtn').addEventListener('click', pause); $('resume').addEventListener('click', resume); $('restart').addEventListener('click', () => start(true)); $('quit').addEventListener('click', goTitle); $('setBack').addEventListener('click', goTitle);
$('s-title').addEventListener('pointerdown', (e) => { if (S().kiosk && mode === 'title' && !e.target.closest('#logo, #flyBtn')) start(); });

// ------------------------------------------------------------ controls
const keys = new Set(), inp = { ix: 0, iy: 0, tx: null, ty: null, dive: false }, fingers = new Map(); let drag = null, stick = null;
function resetInput() { keys.clear(); fingers.clear(); drag = stick = null; padWas = padWas || {}; $('stick').firstElementChild.style.transform = ''; }
const drop = () => { if (mode === 'play' && flight.drop()) { A.unlock(); } };
const HELD = ['up', 'down', 'left', 'right', 'dive'];
addEventListener('keydown', (e) => { // choosing a new key: catch it before anything else does
  if (!wait) return; e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat) return; const c = C.codeOf(e); if (c === 'Escape') return got(null); if (wait.w === 'k') { if (C.keyAllowed(c)) got(c); else $('kNote').textContent = 'That key is reserved. Try another one.'; }
}, true);
addEventListener('keydown', (e) => {
  if (e.ctrlKey && e.shiftKey && e.code === 'KeyO') { e.preventDefault(); return openPin(); }
  if (e.ctrlKey || e.metaKey || e.altKey) return; if (e.target.matches && e.target.matches('input[type=text], select, input[type=range]')) return; egg(e.key);
  if (mode !== 'name' || e.key.startsWith('Arrow')) useDevice('keys');
  if (mode === 'play') { const c = C.codeOf(e), a = C.keyAction(keyMap(), c); if (a) e.preventDefault(); if (HELD.includes(a)) keys.add(c); else if (a === 'drop') { if (!e.repeat) drop(); } else if (a === 'pause' || c === 'Escape') { if (!e.repeat) pause(); } else if (e.code === 'KeyM') toast(A.toggleMute() ? 'Sound off' : 'Sound on'); return; }
  if (mode === 'name') { if (e.key === 'Backspace') { e.preventDefault(); type('del'); } else if (e.key === 'Enter') { e.preventDefault(); if (document.activeElement.dataset.k && nm === '') document.activeElement.click(); else saveName(); } else if (/^[a-z0-9 ]$/i.test(e.key)) { e.preventDefault(); type(e.key.toUpperCase()); } else if (e.key.startsWith('Arrow')) { e.preventDefault(); move(e.key.slice(5).toLowerCase()); } return; }
  if (mode === 'pin' && /^\d$/.test(e.key)) return pinKey(e.key);
  if (keysOpen() && e.code === 'Escape') return closeKeys();
  if (mode === 'paused' && !keysOpen() && !e.repeat && (C.keyAction(keyMap(), C.codeOf(e)) === 'pause' || e.code === 'Escape')) { e.preventDefault(); return resume(); }
  if (e.code === 'Escape' && mode !== 'title' && mode !== 'loading') return goTitle();
  if (mode === 'title' && S().kiosk && e.key !== 'Tab' && e.key !== 'Shift') { e.preventDefault(); return start(); }
  if (e.key.startsWith('Arrow')) { e.preventDefault(); move(e.key.slice(5).toLowerCase()); }
});
addEventListener('keyup', (e) => { keys.delete(C.codeOf(e)); });
const holding = (a) => { for (const c of keys) if (C.keyAction(keyMap(), c) === a) return true; return false; };
addEventListener('blur', () => { keys.clear(); if (mode === 'play') pause(); }); document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'play') pause(); else if (!document.hidden && S().kiosk) stayAwake(); });

const T = $('touch'); const scale = () => 15 / Math.min(innerWidth, 620); // metres for each pixel dragged
T.addEventListener('pointerdown', (e) => { A.unlock(); if (e.pointerType !== 'mouse') useDevice('touch'); if (mode !== 'play') return; try { T.setPointerCapture(e.pointerId); } catch (x) { /* gone */ } fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, t: now(), m: 0 }); if (fingers.size === 1 && (e.pointerType === 'mouse' ? S().mouse === 'mouse' : S().steering !== 'stick')) drag = { id: e.pointerId, x: e.clientX, y: e.clientY, bx: flight.x, by: flight.y }; });
T.addEventListener('pointermove', (e) => {
  const f = fingers.get(e.pointerId); if (!f || mode !== 'play') return; f.m = Math.max(f.m, Math.hypot(e.clientX - f.x, e.clientY - f.y)); if (!drag || drag.id !== e.pointerId) return; const k = scale(), inv = S().invert ? 1 : -1; let tx = drag.bx + (e.clientX - drag.x) * k, ty = drag.by + inv * (e.clientY - drag.y) * k * 0.85;
  const hw = flight.half(), cx = clamp(tx, -hw, hw), cy = clamp(ty, flight.floor() + 0.2, CEIL); drag.bx += cx - tx; drag.by += cy - ty; inp.tx = cx; inp.ty = cy; });
const lift = (e) => { const f = fingers.get(e.pointerId); if (!f) return; fingers.delete(e.pointerId); if (drag && drag.id === e.pointerId) { drag = null; inp.tx = inp.ty = null; } if (e.type === 'pointerup' && now() - f.t < 260 && f.m < 14) drop(); };
T.addEventListener('pointerup', lift); T.addEventListener('pointercancel', lift);
$('dropBtn').addEventListener('pointerdown', (e) => { e.preventDefault(); if (e.pointerType !== 'mouse') useDevice('touch'); drop(); });
const st = $('stick'), stMove = (e) => { if (stick !== e.pointerId) return; const r = st.getBoundingClientRect(); let x = (e.clientX - r.left - r.width / 2) / 46, y = (e.clientY - r.top - r.height / 2) / 46; const l = Math.max(1, Math.hypot(x, y)); x /= l; y /= l; stickV = [x, -y]; st.firstElementChild.style.transform = `translate(${x * 34}px,${y * 34}px)`; }; let stickV = [0, 0];
st.addEventListener('pointerdown', (e) => { stick = e.pointerId; st.setPointerCapture(e.pointerId); stMove(e); }); st.addEventListener('pointermove', stMove); ['pointerup', 'pointercancel'].forEach((t) => st.addEventListener(t, () => { stick = null; stickV = [0, 0]; st.firstElementChild.style.transform = ''; }));
document.addEventListener('contextmenu', (e) => e.preventDefault());

// controller: works in flight and in every menu
let padWas = {}, padMoveT = 0;
function pads() {
  let p = null; try { p = [...(navigator.getGamepads ? navigator.getGamepads() : [])].find((g) => g && g.connected && g.buttons.length > 3); } catch (e) { /* blocked */ } if (!p) return null;
  const b = (i) => !!(p.buttons[i] && (p.buttons[i].pressed || p.buttons[i].value > 0.4)), dz = (v) => (Math.abs(v || 0) < 0.18 ? 0 : v), map = padMap(), fly = mode === 'play', ax = fly && map.stick ? 2 : 0, used = (i) => fly && [map.drop, map.dive, map.pause].includes(i), dp = (i) => b(i) && !used(i), x = dz(p.axes[ax]) || (dp(15) - dp(14)), y = dz(p.axes[ax + 1]) || (dp(13) - dp(12)), any_ = (a) => C.padButtons(map, a).some(b), is = { a: b(0), b: b(1), drop: any_('drop'), pause: any_('pause'), dive: C.padButtons(map, 'dive').reduce((m, i) => { const q = p.buttons[i]; if (!q) return m; const v = q.value > 0 ? q.value : q.pressed ? 1 : 0; return Math.max(m, v > 0.08 ? 0.35 + 0.65 * Math.min(1, v / 0.95) : 0); }, 0), start: b(9), any: p.buttons.some((q) => q.pressed) }, hit = (k) => is[k] && !padWas[k], out = { x, y: -y, dive: is.dive, p };
  if (is.any || x || y) useDevice('pad');
  if (wait) { // choosing a new button: wait until everything is let go, then take the next press
    if (wait.w === 'p') { const i = p.buttons.findIndex((q) => q.pressed || q.value > 0.5); if (i < 0) wait.clear = true; else if (wait.clear) got(i); }
    padWas = is; return out;
  }
  if (mode === 'play') { if (hit('drop')) drop(); if (hit('pause')) pause(); }
  else if (mode === 'title' && S().kiosk) { if (hit('any')) start(); }
  else if (mode !== 'loading') {
    const t = now(); if (Math.hypot(x, y) > 0.5) { if (t > padMoveT) { padMoveT = t + (padMoveT ? 170 : 330); move(Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : y > 0 ? 'down' : 'up'); } } else padMoveT = 0;
    if (hit('a')) { A.unlock(); const e = document.activeElement; if (e && e !== document.body) { if (e.type === 'range') return; e.click(); } }
    if (hit('b')) { if (keysOpen()) closeKeys(); else if (mode === 'name') type('del'); else if (mode === 'paused') resume(); else if (mode !== 'title') goTitle(); } if (hit('start') && !keysOpen()) { if (mode === 'name') saveName(); else if (mode === 'paused') resume(); else if (mode === 'title') start(); else if (mode === 'over') start(true); }
  }
  padWas = is; return out;
}
function move(dir) { // send focus to the nearest control in that direction
  const scr = document.querySelector('.screen:not(.hidden)'); if (!scr) return; const cur = document.activeElement, H = dir === 'left' || dir === 'right', sg = dir === 'left' || dir === 'up' ? -1 : 1;
  if (H && cur && cur.type === 'range') { cur.value = +cur.value + sg * 10; cur.dispatchEvent(new Event('input')); return; } if (H && cur && cur.tagName === 'SELECT') { cur.selectedIndex = clamp(cur.selectedIndex + sg, 0, cur.options.length - 1); cur.dispatchEvent(new Event('change')); return; }
  const all = [...scr.querySelectorAll('button, select, input, a')].filter((e) => !e.disabled && e.offsetParent); if (!all.includes(cur)) { if (all[0]) all[0].focus(); return; } const c = cur.getBoundingClientRect(), mx = (c.left + c.right) / 2, my = (c.top + c.bottom) / 2; let best = null, bv = 1e9;
  for (const e of all) { if (e === cur) continue; const r = e.getBoundingClientRect(), dx = (r.left + r.right) / 2 - mx, dy = (r.top + r.bottom) / 2 - my, on = (H ? dx : dy) * sg, off = Math.abs(H ? dy : dx); if (on < 6 || (H && off > Math.max(c.height, r.height) / 2)) continue; const v = on + off * (H ? 2 : 0.6); if (v < bv) { bv = v; best = e; } } if (best) { best.focus(); best.scrollIntoView({ block: 'nearest' }); }
}
function buzz(ms, k) { if (!S().vibrate) return; try { const p = [...navigator.getGamepads()].find((g) => g && g.connected); if (p && p.vibrationActuator) p.vibrationActuator.playEffect('dual-rumble', { duration: ms, strongMagnitude: k, weakMagnitude: k * 0.7 }); } catch (e) { /* none */ } try { if (device === 'touch' && navigator.vibrate) navigator.vibrate(ms / 2); } catch (e) { /* none */ } }

// ------------------------------------------------------------ in flight: texts and sounds
let hud = {}, hintKey = '', thunderT = 0; const txt = (id, t) => { if (hud[id] !== t) { hud[id] = t; $(id).textContent = t; } }, css = (id, k, v) => { const q = id + k; if (hud[q] !== v) { hud[q] = v; $(id).style[k] = v; } }, cls = (id, c, on) => { const q = id + '.' + c; if (hud[q] !== on) { hud[q] = on; $(id).classList.toggle(c, on); } };
function drawHud() {
  const f = flight; txt('hDist', S().timeLimit ? `${metres(f.s)} · ${Math.max(0, Math.ceil(S().timeLimit - f.time))} s` : metres(f.s)); txt('hTips', String(f.tips));
  const t = f.nextTarget(), a = f.aim(); if (t) { const d = t.d - f.s; txt('hWho', t.who); txt('hAhead', a.q ? 'Drop now!' : Math.abs(a.x - t.x) > 2 && d < 60 ? (t.x > a.x ? 'Steer right' : 'Steer left') : `${Math.max(0, Math.round(d / 10) * 10)} m ahead`); } else { txt('hWho', 'Next delivery'); txt('hAhead', 'Keep flying'); } cls('order', 'now', a.q > 0); cls('dropBtn', 'go', a.q > 0); css('hBar', 'transform', `scaleX(${t ? clamp(1 - (t.d - f.s) / 120, 0, 1).toFixed(2) : 0})`); if (a.q && !hud.q && A.ctx) A.tone(880, 0.09, 'triangle', 0.14); hud.q = a.q;
  if (hud.l !== f.lives) { hud.l = f.lives; [...$('lives').children].forEach((e, i) => e.classList.toggle('off', i >= f.lives)); $('lives').setAttribute('aria-label', f.lives + ' feathers left'); }
  const pc = (v) => (clamp(v / CEIL, 0, 1) * 100).toFixed(1) + '%', fl = f.floor(); css('tWater', 'height', pc(f.water)); css('tBand', 'bottom', pc(fl)); css('tBird', 'bottom', `calc(${pc(f.y - 0.3)})`); cls('tape', 'storm', f.water > 2.5);
  const P = Object.entries(f.power).map(([k, v]) => [k, Math.ceil(v) + ' s']); if (f.helmet) P.push(['helmet', 'On']); if (f.double) P.push(['double', 'Next ×2']); const h = P.map(([k, v]) => `<div><img src="img/${k === 'double' ? 'parcel' : k}.webp" alt="${POWER[k].name}">${v}</div>`).join(''); if (hud.p !== h) { hud.p = h; $('powers').innerHTML = h; }
  const w = f.water > 3.2 && !f.power.payung; cls('warn', 'hidden', !(w && f.time % 9 < 3.2));
  const hk = !isPractice || f.s > 300 ? '' : f.delivered < 1 && t && t.d - f.s < 45 ? 'drop' : !f.steps.steer || f.s < 45 ? 'steer' : f.delivered < 1 ? 'drop' : 'go'; if (hintKey !== hk + device) { hintKey = hk + device; $('hint').classList.toggle('hidden', !hk); const H = { steer: ['Practice: steer', { touch: S().steering === 'stick' ? 'Use the round stick to go up, down and sideways.' : 'Drag anywhere to go up, down and sideways.', keys: `Use ${C.steerNames(keyMap()).replace('Arrows', 'the arrow keys').replace('or arrows', 'or the arrow keys')} to go up, down and sideways.`, pad: `Use the ${padMap().stick ? 'right' : 'left'} stick to go up, down and sideways.` }[device]], drop: ['Drop on the ring', { touch: 'Line up the white circle with the glowing ring, then tap Drop.', keys: 'Line up the white circle with the glowing ring, then press ' + C.keyName(keyMap().drop) + '.', pad: 'Line up the white circle with the glowing ring, then press ' + C.padShort(padMap().drop) + '.' }[device]], go: ['You are off!', 'Each delivery pushes the river down. Flying low doubles your tips.'] }[hk]; if (H) { $('hintT').textContent = H[0]; $('hintP').textContent = H[1]; } }
}
function events() {
  for (const e of flight.events) {
    view.event(e, flight, S().reduceMotion);
    if (e.type === 'tip') { A.tip(); const c = $('score').querySelector('img'); c.classList.remove('hit'); void c.offsetWidth; c.classList.add('hit'); } else if (e.type === 'drop') { if (A.ctx) A.tone(700, 0.35, 'sine', 0.12, 0, null, 220); }
    else if (e.type === 'deliver') { A.kuih(); if (e.bull) A.gong(); pop(e.bull ? 'Bullseye!' : 'Delivered!', `+${e.add} tips, river down ${e.down} m`); }
    else if (e.type === 'splash') { A.splash(); pop('Missed', 'Another box is ready', true); } else if (e.type === 'missed') toast('Flew past it', 'Next one is coming up');
    else if (e.type === 'power') { A.power(); toast(POWER[e.id].name, POWER[e.id].desc); } else if (e.type === 'stamp') { A.stamp(); toast('Stamp', e.name, 'good'); } else if (e.type === 'district') { A.check(); banner(e.name, e.lap ? `Lap ${e.lap + 1}, faster now` : { waterfront: isPractice ? 'Practice: nothing can hurt you yet' : 'Drop kuih on the glowing rings', bazaar: 'Mind the light strings', kampung: 'Monsoon! The river rises fast', sea: 'Watch out for rocks' }[e.id]); }
    else if (e.type === 'crash') { if (e.cause === 'water') A.splash(); else A.bump(); buzz(260, 0.9); if (e.free) toast('Careful!', 'Crashes are free in practice', 'bad'); else { toast(e.cause === 'water' ? 'Splash!' : 'Ouch!', e.lives === 1 ? 'Last feather' : e.lives ? `${e.lives} feathers left` : '', 'bad'); $('lives').classList.add('hurt'); if (!S().reduceMotion) $('edge').classList.add('on'); setTimeout(() => { $('lives').classList.remove('hurt'); $('edge').classList.remove('on'); }, 480); } }
    else if (e.type === 'helmet') { A.bump(); buzz(160, 0.5); toast('Helmet took it', ''); } else if (e.type === 'dead') A.fall();
  }
  flight.events.length = 0; const r = view.pal ? view.pal.rain : 0; A.rain(r); if (r > 0.7 && now() > thunderT) { if (thunderT) A.thunder(); thunderT = now() + 9000 + Math.random() * 9000; }
}

// ------------------------------------------------------------ hidden card
let tapsAt = [], typed = '';
function egg(k) { if (mode !== 'title') return; typed = (typed + String(k).toLowerCase()).slice(-3); if (typed === String.fromCharCode(107, 105, 117)) { typed = ''; card(); } }
$('logo').addEventListener('click', () => { const t = now(); tapsAt = tapsAt.filter((x) => t - x < 3500); tapsAt.push(t); if (tapsAt.length >= 7) { tapsAt = []; card(); } });
function card() {
  const d = document.createElement('div'); d.className = 'screen end dim'; d.innerHTML = `<h1>Golden Kenyalang</h1><div class="sheet"><canvas width="400" height="260" style="width:100%"></canvas><p class="mute">Designed and developed by</p><h2 style="font-size:26px"></h2><p class="mute">© 2026 · ${BUILD.id}</p><div class="two"><button class="btn" type="button">Fly gold</button><button class="btn line" type="button">Close</button></div></div>`; d.querySelector('h2').textContent = sig(); $('ui').append(d); view.picture(d.querySelector('canvas'), 'gold'); A.unlock(); A.gong();
  const [g, c] = d.querySelectorAll('button'); mode = 'page'; $('s-title').classList.add('hidden'); g.onclick = () => { d.remove(); goldNext = true; start(); }; c.onclick = () => { d.remove(); goTitle(); };
}

// ------------------------------------------------------------ loop
let prev = now();
export function step(dt) {
  if (wait && now() > wait.until) got(null); const pad = pads(), s = S();
  if (mode === 'play' && flight) {
    const inv = s.invert ? -1 : 1; let ix = holding('right') - holding('left') + stickV[0], iy = holding('up') - holding('down') + stickV[1]; if (pad) { ix += pad.x; iy += pad.y; } if (ix || iy) inp.tx = inp.ty = null; inp.ix = clamp(ix, -1, 1); inp.iy = clamp(iy, -1, 1) * inv; inp.dive = holding('dive') || fingers.size > 1 ? 1 : pad ? pad.dive : 0; if (!drag) inp.tx = inp.ty = null;
    if (intro < 1) { intro = Math.min(1, intro + dt / INTRO); if (intro > 0.62) $('hud').classList.remove('intro'); } flight.update(dt, inp); events(); drawHud(); if (flight.dead && flight.deadT > 1.5) finish();
  } else if (!flight && demo) { demo.inv = 9; demo.water = 0; demo.update(dt * 0.8, { tx: Math.sin(demo.time * 0.5) * 1.8 - 1, ty: 3.5 + Math.sin(demo.time * 0.8) * 0.7 }); demo.events.length = 0; if (demo.s > 690) newDemo(); }
  const f = flight || demo; if (!f) return; const menu = f === demo;
  if (mode !== 'staff' && mode !== 'name') view.draw(f, mode === 'paused' ? 0 : dt, { cut, calm: s.reduceMotion || menu, colorBlind: s.colorBlind, aim: s.aimHelp && !menu, dayNight: s.dayNight, tod: menu ? 'gold' : undefined, intro: menu ? 0 : intro, behind: menu ? 5 : intro < 1 ? 4 : 0, noAdapt: mode === 'paused' }); cut = false;
}
function loop(t) { const dt = Math.min(0.05, (t - prev) / 1000); prev = t; if (!window.__still) step(dt); requestAnimationFrame(loop); }
addEventListener('resize', () => view && view.resize());

async function boot() {
  if (!webglOK()) { $('loadMsg').textContent = 'This browser cannot draw 3D graphics. Try an up-to-date Chrome, Edge, Safari or Firefox.'; return; }
  await new Promise((r) => setTimeout(r, 30)); const lv = store.db.quality; view = new View($('world'), { level: lv === null ? (coarse ? 1 : 0) : lv }); view.onLevel = (l) => { store.db.quality = l; store.save(); };
  let n = 0; while (view.warm()) { n++; $('bar').firstChild.style.width = Math.min(100, n * 8) + '%'; await new Promise((r) => setTimeout(r)); } document.body.classList.toggle('keysin', device === 'keys'); document.body.classList.toggle('nopc', coarse); document.body.classList.toggle('nofingers', !navigator.maxTouchPoints); store.onChange(apply); goTitle(); requestAnimationFrame((t) => { prev = t; loop(t); });
}
window.__fly = { get mode() { return mode; }, get flight() { return flight; }, get view() { return view; }, step, start, store, openPin };
boot();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
