// Hornbill Express · © 2026 Kiu Kwan Tai. All rights reserved.
// Which key or button does what in flight. Players can change these; menus always use arrows/stick, Enter/A and Esc/B.
export const ACTIONS = [['up', 'Fly up'], ['down', 'Fly down'], ['left', 'Steer left'], ['right', 'Steer right'], ['drop', 'Drop kuih'], ['dive', 'Dive'], ['pause', 'Pause']];
export const KEYS = { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', drop: 'Space', dive: 'Shift', pause: 'KeyP' };
export const PAD = { stick: 0, drop: 0, dive: 7, pause: 9 }; // stick: 0 left, 1 right; the others are button numbers
const SPARE_KEYS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }, SPARE_PAD = { 6: 'dive' }; // also work, unless given another job
export const codeOf = (e) => (e.code || '').replace(/^(Shift|Control|Alt|Meta)(Left|Right)$/, '$1');
const BLOCKED = /^(Escape|Tab|F\d+|Meta|Control|Alt|CapsLock|ContextMenu|PrintScreen|Unidentified|)$/;
export const keyAllowed = (code) => !BLOCKED.test(code);
const NAMES = { ArrowUp: 'Up arrow', ArrowDown: 'Down arrow', ArrowLeft: 'Left arrow', ArrowRight: 'Right arrow', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\', BracketLeft: '[', BracketRight: ']', Minus: '-', Equal: '=', Backquote: '`' };
export const keyName = (c) => NAMES[c] || c.replace(/^Key|^Digit/, '').replace(/^Numpad(.+)/, 'Num $1');
const SHORT = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'L3', 'R3', 'D-pad up', 'D-pad down', 'D-pad left', 'D-pad right', 'Home'], SONY = { 0: 'Cross', 1: 'Circle', 2: 'Square', 3: 'Triangle', 4: 'L1', 5: 'R1', 6: 'L2', 7: 'R2', 8: 'Share', 9: 'Options' };
export const padShort = (i) => SHORT[i] || 'Button ' + (i + 1);
export const padName = (i) => padShort(i) + (SONY[i] ? ' / ' + SONY[i] : '');

// what a pressed key does in flight
export function keyAction(map, code) { for (const a in KEYS) if (map[a] === code) return a; return SPARE_KEYS[code] || null; }
// give an action a new key or button; if another action had it, the two swap
export function assign(map, action, value) { const out = { ...map }; for (const a in out) if (a !== action && a !== 'stick' && out[a] === value) out[a] = map[action]; out[action] = value; return out; }
export const padButtons = (map, action) => [map[action], ...Object.keys(SPARE_PAD).map(Number).filter((i) => SPARE_PAD[i] === action && !['drop', 'dive', 'pause'].some((a) => map[a] === i))];
export function steerNames(map) { const k = ['up', 'left', 'down', 'right'].map((a) => keyName(map[a])), one = k.every((c) => c.length === 1) ? k.join('') : null; return one ? `${one} or arrows` : 'Arrows'; }
export function clean(saved, base) { const o = { ...base }; for (const k in base) if (saved && typeof saved[k] === typeof base[k]) o[k] = saved[k]; return o; }
