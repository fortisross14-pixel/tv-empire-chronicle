// Surface textures for the lot, drawn in code so the game stays small and works offline.
// Each is a light grey tile that multiplies the paint colour underneath, so one brick
// texture serves a red wall and a cream one. `size` is how many tiles of the lot it covers.
import * as THREE from 'three';

export type Tex = 'plain' | 'brick' | 'siding' | 'shingle' | 'corrugated' | 'plaster' | 'paving' | 'asphalt' | 'wood' | 'leaf' | 'rock' | 'metal';

const PX = 256;
const rnd = (seed: number) => { let s = seed; return () => { s = (s * 16807 + 11) % 2147483647; return s / 2147483647; }; };
const grey = (v: number, a = 1) => { const g = Math.round(255 * Math.max(0, Math.min(1, v))); return `rgba(${g},${g},${g},${a})`; };

type Draw = (c: CanvasRenderingContext2D, r: () => number) => void;

/** Fine grain over everything, so no surface is perfectly flat. */
const grain = (c: CanvasRenderingContext2D, r: () => number, n: number, a: number, s = 2) => {
  for (let i = 0; i < n; i++) { c.fillStyle = r() < 0.5 ? grey(0.55, a) : grey(1, a); c.fillRect(r() * PX, r() * PX, s, s); }
};
const fill = (c: CanvasRenderingContext2D, v: number) => { c.fillStyle = grey(v); c.fillRect(0, 0, PX, PX); };
/** Rows of blocks with a joint between them, every other row shifted by half. */
const blocks = (c: CanvasRenderingContext2D, r: () => number, rows: number, cols: number, joint: number, lo: number, hi: number, shift = true) => {
  const h = PX / rows, w = PX / cols;
  for (let y = 0; y < rows; y++) for (let x = -1; x <= cols; x++) {
    const o = shift && y % 2 ? w / 2 : 0;
    // The block that wraps around the edge has to look the same on both sides.
    const seed = rnd(1 + ((x + cols) % cols) * 97 + y * 389); seed(); seed();
    c.fillStyle = grey(lo + (hi - lo) * seed());
    c.fillRect(x * w + o + joint / 2, y * h + joint / 2, w - joint, h - joint);
    c.fillStyle = grey(1, 0.35); c.fillRect(x * w + o + joint / 2, y * h + joint / 2, w - joint, 2);
    c.fillStyle = grey(0.3, 0.2); c.fillRect(x * w + o + joint / 2, y * h + h - joint / 2 - 2, w - joint, 2);
  }
  void r;
};

const DRAW: Record<Exclude<Tex, 'plain'>, { size: number; bump: number; draw: Draw }> = {
  brick: { size: 0.95, bump: 1.6, draw: (c, r) => { fill(c, 0.98); blocks(c, r, 12, 5, 4, 0.74, 0.92); grain(c, r, 900, 0.12); } },
  siding: { size: 0.8, bump: 2, draw: (c, r) => {
    fill(c, 0.95);
    for (let i = 0; i < 8; i++) {
      const y = i * 32;
      const g = c.createLinearGradient(0, y, 0, y + 32);
      g.addColorStop(0, grey(1)); g.addColorStop(0.8, grey(0.9)); g.addColorStop(0.9, grey(0.62)); g.addColorStop(1, grey(0.8));
      c.fillStyle = g; c.fillRect(0, y, PX, 32);
      c.fillStyle = grey(0.6, 0.45); c.fillRect((i * 97) % PX, y, 2, 28);
    }
    grain(c, r, 500, 0.08);
  } },
  shingle: { size: 0.9, bump: 2.4, draw: (c, r) => {
    fill(c, 0.6);
    for (let y = 0; y < 8; y++) for (let x = -1; x <= 8; x++) {
      const s = rnd(5 + ((x + 8) % 8) * 31 + y * 211); s(); s();
      const v = 0.78 + s() * 0.24, X = x * 32 + (y % 2 ? 16 : 0), Y = y * 32;
      const g = c.createLinearGradient(0, Y, 0, Y + 32);
      g.addColorStop(0, grey(v * 0.72)); g.addColorStop(0.35, grey(v)); g.addColorStop(1, grey(v * 1.02));
      c.fillStyle = g;
      c.beginPath(); c.moveTo(X + 1, Y); c.lineTo(X + 31, Y); c.lineTo(X + 31, Y + 22); c.arc(X + 16, Y + 18, 15, 0.25, Math.PI - 0.25); c.closePath(); c.fill();
    }
    grain(c, r, 600, 0.1);
  } },
  corrugated: { size: 0.7, bump: 3, draw: (c, r) => {
    for (let x = 0; x < PX; x++) { c.fillStyle = grey(0.86 + 0.14 * Math.sin((x / PX) * Math.PI * 2 * 8)); c.fillRect(x, 0, 1, PX); }
    c.fillStyle = grey(0.55, 0.4); c.fillRect(0, 126, PX, 2);
    for (let x = 16; x < PX; x += 64) { c.fillStyle = grey(0.5, 0.6); c.beginPath(); c.arc(x, 120, 2.5, 0, 7); c.fill(); }
    grain(c, r, 400, 0.08);
  } },
  plaster: { size: 1.3, bump: 0.7, draw: (c, r) => {
    fill(c, 0.96);
    for (let i = 0; i < 60; i++) { c.fillStyle = grey(r() < 0.5 ? 0.86 : 1, 0.1); c.beginPath(); c.ellipse(r() * PX, r() * PX, 8 + r() * 30, 5 + r() * 14, r() * 3, 0, 7); c.fill(); }
    grain(c, r, 1600, 0.1);
  } },
  paving: { size: 1, bump: 1.2, draw: (c, r) => { fill(c, 0.72); blocks(c, r, 4, 4, 4, 0.88, 1); grain(c, r, 900, 0.1); } },
  asphalt: { size: 1.6, bump: 0.8, draw: (c, r) => {
    fill(c, 0.92); grain(c, r, 5200, 0.2);
    c.strokeStyle = grey(0.6, 0.5); c.lineWidth = 1.5;
    for (let i = 0; i < 3; i++) { let x = 40 + r() * 170, y = 40 + r() * 170; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 5; k++) { x += r() * 26 - 13; y += r() * 18; c.lineTo(x, y); } c.stroke(); }
  } },
  wood: { size: 0.8, bump: 1.4, draw: (c, r) => {
    fill(c, 0.9);
    for (let i = 0; i < 6; i++) {
      const x = i * (PX / 6);
      c.fillStyle = grey(0.8 + r() * 0.18); c.fillRect(x + 1, 0, PX / 6 - 3, PX);
      c.strokeStyle = grey(0.55, 0.25); c.lineWidth = 1;
      for (let k = 0; k < 4; k++) { const X = x + 6 + r() * 30; c.beginPath(); c.moveTo(X, 0); c.bezierCurveTo(X + 6, 80, X - 6, 170, X, PX); c.stroke(); }
    }
  } },
  leaf: { size: 0.55, bump: 2.6, draw: (c, r) => {
    fill(c, 0.8);
    for (let i = 0; i < 420; i++) {
      const x = r() * PX, y = r() * PX, a = r() * 6.3, v = 0.68 + r() * 0.36;
      for (const [dx, dy] of [[0, 0], [PX, 0], [-PX, 0], [0, PX], [0, -PX]]) { c.fillStyle = grey(v); c.beginPath(); c.ellipse(x + dx, y + dy, 9, 5, a, 0, 7); c.fill(); }
    }
  } },
  rock: { size: 1.7, bump: 2.4, draw: (c, r) => {
    fill(c, 0.88);
    for (let i = 0; i < 26; i++) { c.fillStyle = grey(0.6 + r() * 0.4, 0.28); c.fillRect(0, r() * PX, PX, 2 + r() * 12); }
    for (let i = 0; i < 50; i++) { c.fillStyle = grey(0.6 + r() * 0.4, 0.4); c.beginPath(); c.ellipse(r() * PX, r() * PX, 3 + r() * 9, 2 + r() * 5, 0, 0, 7); c.fill(); }
    grain(c, r, 1600, 0.14);
  } },
  metal: { size: 1, bump: 0.8, draw: (c, r) => {
    fill(c, 0.95);
    c.strokeStyle = grey(0.62, 0.7); c.lineWidth = 2; c.strokeRect(0, 0, PX, PX); c.strokeRect(0, 0, PX / 2, PX);
    for (let i = 8; i < PX; i += 40) for (const x of [8, 120, 136, 248]) { c.fillStyle = grey(0.6, 0.7); c.beginPath(); c.arc(x, i, 2, 0, 7); c.fill(); }
    grain(c, r, 500, 0.08);
  } },
};

const cache = new Map<Tex, THREE.CanvasTexture>();
/** Drawing on a surface darkens it; `gain` gives the paint its brightness back. */
const GAIN: Partial<Record<Tex, number>> = { shingle: 1.75, corrugated: 1.45, leaf: 1.6, brick: 1.4, siding: 1.25, wood: 1.35, rock: 1.35, asphalt: 1.2, paving: 1.12 };
export function surface(t: Exclude<Tex, 'plain'>): { map: THREE.CanvasTexture; bump: number; gain: number } {
  let map = cache.get(t);
  if (!map) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = PX;
    DRAW[t].draw(canvas.getContext('2d')!, rnd(t.length * 7919 + 13));
    map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.anisotropy = 4;
    cache.set(t, map);
  }
  return { map, bump: DRAW[t].bump, gain: GAIN[t] ?? 1.05 };
}
export const texSize = (t: Tex) => (t === 'plain' ? 1 : DRAW[t].size);
export function forgetTextures() { for (const t of cache.values()) t.dispose(); cache.clear(); }
