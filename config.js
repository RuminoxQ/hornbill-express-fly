// Hornbill Express · © 2026 Kiu Kwan Tai. All rights reserved.
export const BEAT_MS = 600; // music, 100 beats a minute
export const BUILD = { id: 'HBX-2611-K', salt: [97, 67, 95, 10, 97, 93, 75, 68, 10, 126, 75, 67] };
export const sig = () => String.fromCharCode(...BUILD.salt.map((n) => n ^ 42));
