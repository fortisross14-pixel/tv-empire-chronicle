// Everything around the buildings: the floating island, the hills with the station's name on
// them, the road, painted paths, the big screen, and the film sets that fill empty ground.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Kit, bake, blobGeo, letters, type Climate } from './lotKit';
import { surface } from './lotTextures';
import { carMesh, treeMesh } from './lotModels';

export const BORDER = 0.5; // grass around the buildable tiles
export const FRONT = 2; // pavement and road in front of the lot
export const BACK = 2.7; // the hills behind it

export interface Rect { x: number; y: number; w: number; h: number }
export interface OnAir { title: string; icon: string; color: string }

const hash = (a: number, b = 0) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };

export const GRASS: Record<Climate, { a: string; b: string; tuft: string; edge: string; flowers: string[] }> = {
  spring: { a: '#8fd873', b: '#84d06a', tuft: '#5fb254', edge: '#74c25f', flowers: ['#ffffff', '#ffd23f', '#ff9ad0', '#c9a6ff'] },
  summer: { a: '#84cf68', b: '#79c75f', tuft: '#4f9f49', edge: '#66b556', flowers: ['#ffffff', '#ffd23f', '#ff8fa3'] },
  fall: { a: '#a6cd69', b: '#9bc55f', tuft: '#7f9c42', edge: '#93b956', flowers: ['#e2762e', '#f0a02f', '#d0502f'] },
  winter: { a: '#e6eefc', b: '#dbe6f8', tuft: '#a9c3cf', edge: '#d9e4f3', flowers: ['#ffffff'] },
};

// ---------- the lawn, painted on one canvas ----------
const PX = 64;
/** Grass with mowing stripes, worn paths from the gate to each door, and a car park. */
export function lawnTexture(w: number, h: number, climate: Climate, paths: [number, number][][], parking: Rect | null): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w * PX; canvas.height = h * PX;
  const c = canvas.getContext('2d')!;
  const G = GRASS[climate];
  for (let x = 0; x < w; x++) { c.fillStyle = x % 2 ? G.a : G.b; c.fillRect(x * PX, 0, PX, canvas.height); }
  // Uneven patches, then blades.
  for (let i = 0; i < w * h; i++) {
    const X = hash(i, 1) * canvas.width, Y = hash(i, 2) * canvas.height, R = 30 + hash(i, 3) * 70;
    const g = c.createRadialGradient(X, Y, 0, X, Y, R), dark = hash(i, 4) < 0.5;
    const col = climate === 'winter' ? (dark ? '120,150,200' : '255,255,255') : dark ? '40,110,40' : '225,245,130';
    g.addColorStop(0, `rgba(${col},0.13)`); g.addColorStop(1, `rgba(${col},0)`);
    c.fillStyle = g; c.fillRect(X - R, Y - R, R * 2, R * 2);
  }
  c.lineWidth = 1.6;
  for (let i = 0; i < w * h * 26; i++) {
    const X = hash(i, 5) * canvas.width, Y = hash(i, 6) * canvas.height;
    c.strokeStyle = climate === 'winter' ? `rgba(130,160,205,${0.1 + hash(i, 7) * 0.14})` : hash(i, 8) < 0.6 ? 'rgba(38,105,42,0.2)' : 'rgba(235,250,150,0.24)';
    c.beginPath(); c.moveTo(X, Y); c.lineTo(X + hash(i, 9) * 5 - 2.5, Y - 4 - hash(i, 10) * 5); c.stroke();
  }
  if (climate === 'fall') for (let i = 0; i < w * h * 3; i++) { c.fillStyle = G.flowers[i % 3]; c.beginPath(); c.ellipse(hash(i, 11) * canvas.width, hash(i, 12) * canvas.height, 3.4, 2, hash(i, 13) * 6, 0, 7); c.fill(); }
  // Paths: a soft worn edge, a kerb, then slabs.
  const trace = () => { c.beginPath(); for (const p of paths) p.forEach(([x, y], i) => (i ? c.lineTo(x * PX, y * PX) : c.moveTo(x * PX, y * PX))); };
  c.lineJoin = c.lineCap = 'round';
  const slab = c.createPattern(surface('paving').map.image as HTMLCanvasElement, 'repeat')!;
  slab.setTransform(new DOMMatrix().scale(0.22));
  if (paths.length) {
    trace(); c.strokeStyle = climate === 'winter' ? 'rgba(120,140,180,0.25)' : 'rgba(60,90,40,0.25)'; c.lineWidth = PX * 0.72; c.stroke();
    trace(); c.strokeStyle = '#bfae8e'; c.lineWidth = PX * 0.62; c.stroke();
    trace(); c.strokeStyle = climate === 'winter' ? '#e4e2e6' : '#ecdfc4'; c.lineWidth = PX * 0.53; c.stroke();
    c.globalCompositeOperation = 'multiply'; trace(); c.strokeStyle = slab; c.stroke(); c.globalCompositeOperation = 'source-over';
  }
  if (parking) {
    const { x, y, w: pw, h: ph } = parking;
    c.fillStyle = '#7b7596'; c.beginPath(); c.roundRect(x * PX, y * PX, pw * PX, ph * PX, 12); c.fill();
    c.save(); c.clip(); c.globalCompositeOperation = 'multiply'; c.globalAlpha = 0.6; c.fillStyle = c.createPattern(surface('asphalt').map.image as HTMLCanvasElement, 'repeat')!; c.fillRect(x * PX, y * PX, pw * PX, ph * PX); c.restore();
    c.strokeStyle = '#fff'; c.lineWidth = 4;
    for (let i = 0; i <= pw; i++) { c.beginPath(); c.moveTo((x + 0.06 + i * ((pw - 0.12) / pw)) * PX, (y + 0.1) * PX); c.lineTo((x + 0.06 + i * ((pw - 0.12) / pw)) * PX, (y + 1.25) * PX); c.stroke(); }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  return tex;
}

// ---------- the island ----------
export interface Island { group: THREE.Group; roadZ: number; screen: BigScreen; barrier: THREE.Object3D | null; night: { glows: THREE.SpriteMaterial[]; pools: THREE.MeshBasicMaterial[] } }

export function islandMesh(w: number, h: number, name: string, climate: Climate, gate: THREE.Object3D, lamps: THREE.Object3D[]): Island {
  const group = new THREE.Group();
  const G = GRASS[climate];
  const x0 = -w / 2 - BORDER - BACK, x1 = w / 2 + BORDER, z0 = -h / 2 - BORDER - BACK, z1 = h / 2 + BORDER + FRONT;
  const zFront = h / 2 + BORDER, roadZ = zFront + 0.63 + (FRONT - 0.63) / 2;
  const inX = -w / 2 - BORDER, inZ = -h / 2 - BORDER;
  /** How high the hills are here: nothing on the lawn, rising behind it. */
  const height = (x: number, z: number) => {
    const d = Math.max(inX - x, inZ - z, 0);
    if (d <= 0) return 0;
    const k = Math.min(1, d / (BACK * 0.72));
    const fade = Math.min(1, Math.max(0, (zFront + 0.2 - z) / 2.4)) * Math.min(1, Math.max(0, (x1 - x + 0.35) / 2.2));
    return k * k * (3 - 2 * k) * (0.92 + 0.42 * Math.sin(x * 0.72 + 1) * Math.cos(z * 0.58) + 0.2 * Math.sin(x * 1.9 + z * 1.4)) * fade;
  };
  const k = new Kit();
  // Lawn border, pavement, kerb and road.
  const W = x1 - x0, cx = (x0 + x1) / 2;
  k.box(G.edge, w + 2 * BORDER, 0.12, h + 2 * BORDER, 0, -0.126, 0, { shadow: false });
  k.box('#e6dcef', W, 0.12, 0.55, cx, -0.115, zFront + 0.275, { tex: 'paving', shadow: false, r: 0.01 });
  k.box('#b9aed0', W, 0.13, 0.08, cx, -0.118, zFront + 0.55, { shadow: false, r: 0.01 });
  k.box('#665f86', W, 0.12, FRONT - 0.59, cx, -0.15, zFront + 0.59 + (FRONT - 0.59) / 2, { tex: 'asphalt', shadow: false, r: 0.01 });
  const gx = -w / 4;
  for (let x = x0 + 0.5; x < x1 - 0.3; x += 1.1) if (Math.abs(x - gx) > 1) k.box('#ffe9b0', 0.5, 0.012, 0.06, x, -0.032, roadZ, { shadow: false });
  for (let i = 0; i < 7; i++) k.box('#ffffff', 0.13, 0.012, FRONT - 0.85, gx - 0.75 + i * 0.25, -0.032, roadZ, { shadow: false }); // zebra crossing
  // Hills.
  const step = 0.45, pos: number[] = [];
  const nx = Math.round(W / step), nz = Math.round((zFront - z0) / step);
  const gridX = (i: number) => x0 + (W * i) / nx, gridZ = (j: number) => z0 + ((zFront - z0) * j) / nz;
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const a = gridX(i), b = gridX(i + 1), c = gridZ(j), d = gridZ(j + 1);
    if (a >= inX && c >= inZ) continue;
    const q = (x: number, z: number) => [x, height(x, z) - 0.015, z];
    pos.push(...q(a, c), ...q(a, d), ...q(b, c), ...q(b, c), ...q(a, d), ...q(b, d));
  }
  const hills = new THREE.BufferGeometry();
  hills.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  hills.computeVertexNormals();
  // Smooth the shading across cells: the slope is known exactly.
  const hp = hills.getAttribute('position'), hn = hills.getAttribute('normal'), v = new THREE.Vector3();
  for (let i = 0; i < hp.count; i++) { const x = hp.getX(i), z = hp.getZ(i), e = 0.2; v.set(height(x - e, z) - height(x + e, z), 2 * e, height(x, z - e) - height(x, z + e)).normalize(); hn.setXYZ(i, v.x, v.y, v.z); }
  const hill = k.shape(hills, G.edge, 0, 0, 0, { tex: 'leaf' });
  hill.castShadow = true;
  // The rock underneath: rings that step inward and break up as they go down.
  k.shape(rockGeo(x0, x1, z0, z1, height), '#ffffff', 0, 0, 0, { tex: 'rock', shadow: false }).userData.tint = tintRock;
  // A clipped hedge between lawn and hills, with topiary balls.
  const leafy = climate === 'fall' ? ['#7f9a3f', '#d88f35'] : climate === 'winter' ? ['#4c8a6b', '#5a9b7a'] : ['#3b9350', '#4aa85e'];
  k.box(leafy[0], w + 2 * BORDER - 0.1, 0.34, 0.26, 0, 0, -h / 2 - 0.29, { tex: 'leaf', r: 0.07 });
  k.box(leafy[0], 0.26, 0.34, h + 2 * BORDER - 0.1, -w / 2 - 0.29, 0, 0, { tex: 'leaf', r: 0.07 });
  for (let i = 0; i < Math.floor(w / 3); i++) k.blob(leafy[1], 0.24, -w / 2 + 1.5 + i * 3, 0.42, -h / 2 - 0.29, i);
  for (let i = 0; i < Math.floor(h / 3); i++) k.blob(leafy[1], 0.24, -w / 2 - 0.29, 0.42, -h / 2 + 1.5 + i * 3, i + 9);
  // The station's name in giant letters, like the sign over Hollywood.
  const text = name.toUpperCase().slice(0, 12), size = 1.05, gap = 0.88;
  const from = Math.max(-w / 2 + 2.6, -text.length * gap * 0.5 + 0.8);
  const sign = hillLetters(text, size, climate === 'winter' ? '#ff6f86' : '#ffffff', (i) => { const x = from + i * gap, z = inZ - 1.25 + Math.sin(i * 1.3) * 0.07; return new THREE.Vector3(x, height(x, z) + size / 2 - 0.04, z); });
  for (let i = 0; i < text.length; i++) if (text[i] !== ' ') { const x = from + i * gap, z = inZ - 1.35, y = height(x, z); for (const d of [-0.16, 0.16]) { const X = x + d * 0.8 - 0.1, Z = z - 0.05 - d * 0.6; k.rod('#8f86ad', [X - 0.18, y - 0.05, Z - 0.26], [X, y + size * 0.66, Z], 0.016); } }
  // The water tower every old studio has.
  const tx = w / 2 - 1.2, tz = inZ - 1.15;
  waterTower(k, tx, height(tx, tz) - 0.1, tz);
  // The big screen, on the other hillside.
  const screen = new BigScreen();
  const sz = Math.min(h / 2 - 3, 1.2), sx = inX - 0.75, sy = height(sx, sz);
  for (const d of [-1.05, 1.05]) { k.rod('#4b4470', [sx, sy - 0.2, sz + d], [sx, sy + 1.5, sz + d], 0.045); k.rod('#4b4470', [sx - 0.6, sy, sz + d], [sx, sy + 1.2, sz + d], 0.028); }
  k.box('#3a3158', 0.12, 1.5, 2.56, sx, sy + 0.5, sz, { r: 0.04 }); k.box('#ffc94a', 0.15, 0.05, 2.6, sx, sy + 1.99, sz);
  screen.mesh.rotation.y = Math.PI / 2; screen.mesh.position.set(sx + 0.066, sy + 1.25, sz);
  // Woods and rocks on the slopes, out of the way of the letters.
  const n = Math.round((w + h) * 1.5);
  const woods = new THREE.Group();
  for (let i = 0; i < n; i++) {
    const side = hash(i, 21) < w / (w + h);
    const x = side ? x0 + 0.5 + hash(i, 22) * (W - 1) : x0 + 0.3 + hash(i, 22) * (BACK - 0.7);
    const z = side ? z0 + 0.3 + hash(i, 23) * (BACK - 0.7) : z0 + 0.5 + hash(i, 23) * (zFront - z0 - 1.6);
    if (z < inZ && x > from - 0.6 && x < from + text.length * gap && z > inZ - 2.1) continue;
    if (Math.hypot(x - tx, z - tz) < 0.9 || (x < inX && Math.abs(z - sz) < 1.9 && x > sx - 0.8)) continue;
    if (hash(i, 24) < 0.18) { k.shape(blobGeo(0.2 + hash(i, 25) * 0.16, i, 1, 0.25), '#a79cb8', x, height(x, z) + 0.03, z, { tex: 'rock' }); continue; }
    const t = treeMesh(i * 7 + 3, climate, hash(i, 26) < 0.62 ? 'pine' : 'round');
    t.position.set(x, height(x, z) - 0.04, z); t.scale.multiplyScalar(0.95);
    woods.add(t);
  }
  bake(k.g, climate);
  group.add(k.g, sign, screen.mesh, flatten(woods));
  // Palms and lamps along the pavement, and the gate.
  const palms = new THREE.Group();
  for (let x = -w / 2 + 1.2; x < w / 2; x += 3.1) if (x < gx - 1.6 || x > gx + 2.4) { const p = treeMesh(Math.round(x * 10), climate, 'palm'); p.position.set(x, 0, zFront + 0.02); palms.add(p); }
  group.add(flatten(palms));
  gate.position.set(gx, 0, zFront - 0.22);
  group.add(gate);
  const night: Island['night'] = { glows: [], pools: [] };
  lamps.forEach((lamp, i) => {
    lamp.position.set(-w / 2 + 0.2 + (i * (w - 0.4)) / (lamps.length - 1), 0, zFront + 0.44);
    lamp.traverse((o) => { if (o.name === 'lampGlow') night.glows.push((o as THREE.Sprite).material); if (o.name === 'lampPool') night.pools.push((o as THREE.Mesh).material as THREE.MeshBasicMaterial); });
    group.add(lamp);
  });
  let barrier: THREE.Object3D | null = null;
  gate.traverse((o) => { if (o.userData.fx === 'barrier') barrier = o; });
  return { group, roadZ, screen, barrier, night };
}

/** Melt a group of finished models into one mesh per material. */
function flatten(g: THREE.Group): THREE.Group {
  g.updateMatrixWorld(true);
  const by = new Map<THREE.Material, { geos: THREE.BufferGeometry[]; cast: boolean }>();
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || m.name === 'shade') return;
    const e = by.get(m.material as THREE.Material) ?? { geos: [], cast: false };
    e.geos.push(m.geometry.applyMatrix4(m.matrixWorld)); e.cast ||= m.castShadow;
    by.set(m.material as THREE.Material, e);
  });
  const out = new THREE.Group();
  for (const [mat, e] of by) { const geo = mergeGeometries(e.geos); for (const q of e.geos) q.dispose(); if (!geo) continue; const m = new THREE.Mesh(geo, mat); m.castShadow = e.cast; m.receiveShadow = true; out.add(m); }
  g.traverse((o) => { if (o.name === 'shade') { (o as THREE.Mesh).geometry.dispose(); ((o as THREE.Mesh).material as THREE.Material).dispose(); } });
  return out;
}

function rockGeo(x0: number, x1: number, z0: number, z1: number, height: (x: number, z: number) => number): THREE.BufferGeometry {
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, hw = (x1 - x0) / 2, hd = (z1 - z0) / 2;
  const pts: [number, number][] = [];
  const nx = Math.round((x1 - x0) / 0.9), nz = Math.round((z1 - z0) / 0.9);
  for (let i = 0; i < nx; i++) pts.push([x0 + ((x1 - x0) * i) / nx, z0]);
  for (let i = 0; i < nz; i++) pts.push([x1, z0 + ((z1 - z0) * i) / nz]);
  for (let i = 0; i < nx; i++) pts.push([x1 - ((x1 - x0) * i) / nx, z1]);
  for (let i = 0; i < nz; i++) pts.push([x0, z1 - ((z1 - z0) * i) / nz]);
  const rings: { y: number; inset: number; rough: number }[] = [
    { y: 99, inset: 0, rough: 0 }, { y: -0.32, inset: 0.02, rough: 0 }, { y: -0.62, inset: 0.16, rough: 0.12 }, { y: -0.95, inset: 0.24, rough: 0.2 },
    { y: -1.5, inset: 0.9, rough: 0.42 }, { y: -2.1, inset: 1.5, rough: 0.5 }, { y: -2.9, inset: 3, rough: 0.8 }, { y: -3.8, inset: 5, rough: 0.9 },
  ];
  const at = (r: number, i: number): THREE.Vector3 => {
    const n = pts.length, q = ((i % n) + n) % n, [px, pz] = pts[q], R = rings[r];
    const inset = R.inset + (hash(q, r) - 0.5) * R.rough * 2;
    const x = cx + (px - cx) * Math.max(0.1, 1 - inset / hw), z = cz + (pz - cz) * Math.max(0.1, 1 - inset / hd);
    return new THREE.Vector3(x, R.y === 99 ? height(px, pz) - 0.03 : R.y - hash(q, r + 9) * R.rough * 0.7, z);
  };
  const pos: number[] = [];
  const push = (...v: THREE.Vector3[]) => { for (const p of v) pos.push(p.x, p.y, p.z); };
  for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < pts.length; i++) {
    const a = at(r, i), b = at(r, i + 1), c = at(r + 1, i), d = at(r + 1, i + 1);
    push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
/** Soil on top, then warm rock, then violet in the shade below. */
function tintRock(y: number, out: THREE.Color): THREE.Color {
  const stops: [number, string][] = [[-0.1, '#a8744c'], [-0.6, '#8d5f4a'], [-0.7, '#a98a86'], [-1.6, '#8a7390'], [-4, '#4c3a78']];
  if (y >= stops[0][0]) return out.set(stops[0][1]);
  for (let i = 1; i < stops.length; i++) if (y >= stops[i][0]) { const [ya, ca] = stops[i - 1], [yb, cb] = stops[i]; return out.set(ca).lerp(new THREE.Color(cb), (ya - y) / (ya - yb)); }
  return out.set(stops[stops.length - 1][1]);
}

function hillLetters(text: string, size: number, color: string, at: (i: number) => THREE.Vector3): THREE.Group {
  const cell = 128;
  const canvas = document.createElement('canvas');
  canvas.width = cell * text.length; canvas.height = cell;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '900 150px Figtree, system-ui, sans-serif';
  [...text].forEach((ch, i) => { c.save(); c.beginPath(); c.rect(i * cell, 0, cell, cell); c.clip(); c.fillText(ch, (i + 0.5) * cell, cell / 2 + 10, cell - 14); c.restore(); });
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const layer = (dz: number) => mergeGeometries([...text].flatMap((ch, i) => {
    if (ch === ' ') return [];
    const g = new THREE.PlaneGeometry(size, size), uv = g.getAttribute('uv');
    for (let j = 0; j < uv.count; j++) uv.setX(j, (i + uv.getX(j)) / text.length);
    g.rotateZ((hash(i, 40) - 0.5) * 0.1); g.translate(0, 0, dz); g.rotateY(0.62); // turned towards the lot
    const p = at(i); g.translate(p.x, p.y, p.z);
    return [g];
  }));
  const out = new THREE.Group();
  const front = new THREE.Mesh(layer(0) ?? new THREE.BufferGeometry(), new THREE.MeshLambertMaterial({ map, alphaTest: 0.5, color, emissive: color, emissiveMap: map, emissiveIntensity: 0.42, side: THREE.DoubleSide }));
  front.castShadow = true; out.add(front); front.name = 'hillLetters';
  const side = new THREE.MeshLambertMaterial({ map, alphaTest: 0.5, color: '#9b8cc4', side: THREE.DoubleSide });
  for (const d of [-0.025, -0.05, -0.075]) out.add(new THREE.Mesh(layer(d) ?? new THREE.BufferGeometry(), side));
  return out;
}

function waterTower(k: Kit, x: number, y: number, z: number) {
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.rod('#6d6291', [x + a * 0.42, y - 0.2, z + b * 0.42], [x + a * 0.27, y + 1.35, z + b * 0.27], 0.03);
  for (const t of [0.45, 0.95]) { const s = 0.42 - 0.15 * (t / 1.35); for (const [a, b, c, d] of [[-1, 1, 1, 1], [1, -1, 1, 1], [-1, -1, 1, -1], [-1, -1, -1, 1]]) k.rod('#6d6291', [x + a * s, y + t, z + b * s], [x + c * s, y + t, z + d * s], 0.016); }
  k.cyl('#6d6291', 0.5, 0.5, 0.05, 20, x, y + 1.33, z);
  k.cyl('#fdf6e6', 0.44, 0.44, 0.66, 22, x, y + 1.38, z, { tex: 'metal' });
  k.cyl('#ef5a6f', 0.448, 0.448, 0.09, 22, x, y + 1.44, z, { shadow: false }); k.cyl('#ef5a6f', 0.448, 0.448, 0.05, 22, x, y + 1.9, z, { shadow: false });
  k.cyl('#ef5a6f', 0.03, 0.5, 0.32, 22, x, y + 2.04, z); k.ball('#ffc94a', 0.06, x, y + 2.4, z);
  k.cyl('#8f86ad', 0.045, 0.045, 1.35, 8, x, y, z);
  const t = k.add(letters('TV', 0.42, 0.3, { color: '#5d4aa8', font: 118 })); t.position.set(x + 0.315, y + 1.7, z + 0.315); t.rotation.y = Math.PI / 4;
}

/** The outdoor screen: shows what is on the air right now, one programme after another. */
export class BigScreen {
  mesh: THREE.Mesh;
  private canvas = document.createElement('canvas');
  private tex: THREE.CanvasTexture;
  private list: OnAir[] = [];
  private i = 0;
  private next = 0;
  private from = 0;
  constructor() {
    this.canvas.width = 512; this.canvas.height = 288;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.35), new THREE.MeshBasicMaterial({ map: this.tex, toneMapped: false }));
    this.draw(1);
  }
  show(list: OnAir[]) {
    const key = (l: OnAir[]) => l.map((x) => x.title).join('|');
    if (key(list) === key(this.list) && list.length) return;
    this.list = list; this.i = 0; this.next = 0; this.draw(1);
  }
  /** Every few seconds the next programme slides in. Returns true while it is sliding. */
  tick(now: number): boolean {
    if (this.list.length < 2) return false;
    if (!this.next) this.next = now + 4200;
    if (now > this.next) { this.i = (this.i + 1) % this.list.length; this.from = now; this.next = now + 4200; }
    if (this.from) { const t = Math.min(1, (now - this.from) / 450); this.draw(1 - Math.pow(1 - t, 3)); if (t >= 1) this.from = 0; return true; }
    return false;
  }
  private draw(k: number) {
    const c = this.canvas.getContext('2d')!;
    const n = this.list.length;
    if (k < 1 && n) this.slide(c, this.list[(this.i - 1 + n) % n], -512 * k);
    this.slide(c, n ? this.list[this.i] : null, 512 * (1 - k));
    this.tex.needsUpdate = true;
  }
  private slide(c: CanvasRenderingContext2D, s: OnAir | null, dx: number) {
    c.save(); c.translate(dx, 0); c.beginPath(); c.rect(0, 0, 512, 288); c.clip();
    c.fillStyle = s ? s.color : '#241344'; c.fillRect(0, 0, 512, 288);
    if (!s) { // a test card while nothing is on
      ['#f4f1fa', '#ffd23f', '#5ce1ff', '#5be3a1', '#ff7ad9', '#ff6b81', '#7c5bd0'].forEach((q, i) => { c.fillStyle = q; c.fillRect((i * 512) / 7, 0, 74, 200); });
      c.fillStyle = '#241344'; c.fillRect(0, 200, 512, 88); c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = '900 44px Figtree, system-ui, sans-serif'; c.fillText('PLEASE STAND BY', 256, 260);
      c.restore(); return;
    }
    c.save(); c.translate(130, 150); // rays behind the icon
    for (let i = 0; i < 12; i++) { c.rotate(Math.PI / 6); c.fillStyle = 'rgba(255,255,255,0.14)'; c.beginPath(); c.moveTo(0, 0); c.lineTo(600, -70); c.lineTo(600, 70); c.fill(); }
    c.restore();
    const g = c.createLinearGradient(0, 0, 0, 288); g.addColorStop(0, 'rgba(36,19,68,0)'); g.addColorStop(1, 'rgba(36,19,68,0.75)'); c.fillStyle = g; c.fillRect(0, 0, 512, 288);
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '130px system-ui, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif'; c.fillText(s.icon, 128, 150);
    c.textAlign = 'left'; c.fillStyle = '#e23b55'; c.beginPath(); c.roundRect(238, 34, 122, 42, 10); c.fill();
    c.fillStyle = '#fff'; c.font = '900 26px Figtree, system-ui, sans-serif'; c.fillText('ON AIR', 254, 56);
    c.font = '900 46px Figtree, system-ui, sans-serif';
    const lines: string[] = [];
    for (const word of s.title.split(' ')) { const last = lines[lines.length - 1]; if (last && c.measureText(`${last} ${word}`).width < 256) lines[lines.length - 1] = `${last} ${word}`; else lines.push(word); }
    lines.slice(0, 3).forEach((l, i) => c.fillText(l, 238, 122 + i * 50, 262));
    c.restore();
  }
}

// ---------- empty ground ----------
/** Which film sets stand on free ground, biggest lots first. They make way for buildings. */
export function planDressing(w: number, h: number, blocked: Set<number>): { parking: Rect | null; western: Rect | null; space: Rect | null } {
  const used = new Set(blocked);
  const free = (r: Rect) => { for (let x = r.x; x < r.x + r.w; x++) for (let y = r.y; y < r.y + r.h; y++) if (x < 0 || y < 0 || x >= w || y >= h || used.has(y * w + x)) return false; return true; };
  const take = (rw: number, rh: number, tx: number, ty: number): Rect | null => {
    let best: Rect | null = null, d = 4.5;
    for (let x = 0; x <= w - rw; x++) for (let y = 0; y <= h - rh; y++) { const q = Math.hypot(x - tx, y - ty), r = { x, y, w: rw, h: rh }; if (q < d && free(r)) { best = r; d = q; } }
    if (best) for (let x = best.x; x < best.x + rw; x++) for (let y = best.y; y < best.y + rh; y++) used.add(y * w + x);
    return best;
  };
  return { parking: take(4, 2, w - 5, h - 3), western: w >= 18 ? take(5, 2, w - 6, Math.round(h * 0.4)) : null, space: w >= 22 ? take(4, 3, w - 5, 1) : null };
}

export function dressingMesh(w: number, h: number, plan: ReturnType<typeof planDressing>, climate: Climate, busy: (x: number, y: number) => boolean): THREE.Group {
  const out = new THREE.Group();
  const at = (r: Rect) => new THREE.Vector3(r.x - w / 2, 0, r.y - h / 2);
  if (plan.parking) {
    const o = at(plan.parking);
    [0, 2, 3].forEach((i, n) => { const c = carMesh(i * 2 + n, n === 1 ? 'taxi' : 'car'); c.rotation.y = Math.PI / 2 + (hash(i, 50) - 0.5) * 0.08; c.position.set(o.x + 0.5 + i, 0.005, o.z + 0.68); out.add(c); });
  }
  const sets = new Kit();
  if (plan.western) {
    // A cowboy street that is only as deep as its paint: planks in front, props behind.
    const o = at(plan.western), fronts: [string, string, number, number][] = [['#d98f5b', 'SALOON', 1.35, 1.25], ['#8fb7c9', 'BANK', 0.95, 1.05], ['#c96a54', 'SHERIFF', 1.15, 1.15], ['#d9b45b', 'HOTEL', 1.05, 1.3]];
    sets.box('#d9b98a', 4.9, 0.02, 1.85, o.x + 2.5, 0, o.z + 1, { shadow: false, tex: 'plaster' });
    let x = o.x + 0.12;
    for (const [color, word, fw, fh] of fronts) {
      const m = x + fw / 2, z = o.z + 0.55;
      sets.box(color, fw, fh, 0.07, m, 0, z, { tex: 'wood' }); sets.box('#fffaf0', fw + 0.06, 0.07, 0.12, m, fh, z);
      sets.box('#6b4630', 0.26, 0.5, 0.03, m, 0, z + 0.04, { shadow: false }); for (const d of [-0.36, 0.36]) if (fw > 1) sets.box('#4a3b52', 0.2, 0.22, 0.03, m + d, 0.24, z + 0.04, { shadow: false });
      sets.box('#a9764f', fw, 0.04, 0.32, m, 0.62, z + 0.18, { tex: 'wood' }); for (const d of [-fw / 2 + 0.05, fw / 2 - 0.05]) sets.rod('#8a5a3a', [m + d, 0, z + 0.32], [m + d, 0.62, z + 0.32], 0.02);
      const t = sets.add(letters(word, fw * 0.8, 0.2, { back: '#fff1c4', color: '#5a2f1d', font: 80 })); t.position.set(m, fh - 0.2, z + 0.045);
      for (const d of [-fw / 3, fw / 3]) sets.rod('#c99961', [m + d, fh * 0.8, z - 0.04], [m + d, 0, z - 0.45], 0.018);
      x += fw + 0.05;
    }
    for (const [cx, cz] of [[0.4, 1.6], [4.6, 1.5]]) { const X = o.x + cx, Z = o.z + cz; sets.cyl('#4f9b58', 0.07, 0.08, 0.6, 9, X, 0, Z); sets.ball('#4f9b58', 0.07, X, 0.6, Z); sets.rod('#4f9b58', [X, 0.28, Z], [X + 0.16, 0.3, Z], 0.045); sets.rod('#4f9b58', [X + 0.16, 0.28, Z], [X + 0.16, 0.48, Z], 0.045); }
    sets.cyl('#a9764f', 0.1, 0.1, 0.22, 12, o.x + 3.6, 0, o.z + 1.45, { tex: 'wood' }); sets.cyl('#a9764f', 0.1, 0.1, 0.22, 12, o.x + 3.85, 0, o.z + 1.5, { tex: 'wood' });
  }
  if (plan.space) {
    // A moon with a rocket, a painted night sky behind it and a green screen at the side.
    const o = at(plan.space), X = o.x + 1.9, Z = o.z + 1.6;
    sets.cyl('#c9c4d8', 1.3, 1.42, 0.08, 26, X, 0, Z, { tex: 'rock' });
    for (const [a, b, r] of [[-0.7, 0.4, 0.2], [0.75, 0.5, 0.15], [0.2, 0.85, 0.12]]) { const c = sets.shape(new THREE.TorusGeometry(r, 0.045, 6, 18).rotateX(Math.PI / 2), '#b3adc6', X + a, 0.09, Z + b, { tex: 'rock' }); c.castShadow = false; }
    sets.box('#241a4d', 3.2, 1.7, 0.08, X, 0.05, Z - 1.35); sets.box('#fffaf0', 3.28, 0.05, 0.12, X, 1.74, Z - 1.35);
    for (let i = 0; i < 26; i++) sets.box('#fff3c4', 0.03, 0.03, 0.01, X - 1.5 + hash(i, 60) * 3, 0.3 + hash(i, 61) * 1.35, Z - 1.305, { shadow: false });
    const ringed = sets.cyl('#ff9a6b', 0.24, 0.24, 0.03, 24, 0, 0, 0, { shadow: false }); ringed.rotation.x = Math.PI / 2; ringed.position.set(X - 0.95, 1.25, Z - 1.3);
    sets.cyl('#f7f7fc', 0.17, 0.2, 0.8, 18, X, 0.3, Z); sets.cyl('#ef5a6f', 0.01, 0.17, 0.36, 18, X, 1.1, Z); sets.cyl('#ef5a6f', 0.203, 0.203, 0.08, 18, X, 0.42, Z, { shadow: false }); sets.cyl('#565073', 0.1, 0.16, 0.12, 14, X, 0.18, Z);
    for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; const f = sets.box('#ef5a6f', 0.24, 0.32, 0.035, X + Math.cos(a) * 0.26, 0.1, Z + Math.sin(a) * 0.26); f.rotation.y = -a; }
    const win = sets.cyl('#4a6fb5', 0.065, 0.065, 0.03, 16, 0, 0, 0, { shadow: false }); win.rotation.set(Math.PI / 2, 0, -Math.PI / 4, 'YXZ'); win.rotation.y = Math.PI / 4; win.position.set(X + 0.13, 0.82, Z + 0.13); win.userData.win = true;
    sets.box('#3fe07f', 0.05, 1.1, 1.2, o.x + 0.2, 0.05, Z + 0.3); sets.rod('#3a3158', [o.x + 0.2, 0, Z - 0.35], [o.x + 0.2, 1.3, Z - 0.35], 0.025); sets.rod('#3a3158', [o.x + 0.2, 0, Z + 0.95], [o.x + 0.2, 1.3, Z + 0.95], 0.025);
  }
  bake(sets.g, climate);
  out.add(sets.g);
  // Tufts and flowers wherever nothing else is.
  const G = GRASS[climate];
  const spots: [number, number, number][] = [];
  for (let i = 0; i < w * h * 2.4; i++) { const x = hash(i, 70) * w, y = hash(i, 71) * h; if (!busy(x, y)) spots.push([x - w / 2, y - h / 2, i]); }
  const blade = mergeGeometries([0, 1, 2, 3].map((i) => new THREE.ConeGeometry(0.018, 0.13, 3, 1).translate(0, 0.06, 0).rotateX(0.35).rotateY(i * 1.7).translate(Math.sin(i * 1.7) * 0.02, 0, Math.cos(i * 1.7) * 0.02)))!;
  const grass = new THREE.InstancedMesh(blade, new THREE.MeshLambertMaterial({ color: G.tuft }), spots.length);
  const M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), s = new THREE.Vector3();
  spots.forEach(([x, z, i], n) => grass.setMatrixAt(n, M4.compose(new THREE.Vector3(x, 0, z), q.setFromAxisAngle(up, i), s.setScalar(0.7 + hash(i, 72) * 0.8))));
  grass.receiveShadow = true; out.add(grass);
  if (climate !== 'winter') {
    const fl = spots.filter(([x, z]) => Math.sin(x * 1.3 + 2) * Math.cos(z * 1.1) > 0.25); // they grow in drifts
    const heads = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.036, 0), new THREE.MeshLambertMaterial({ color: '#ffffff' }), fl.length * 2);
    const col = new THREE.Color();
    fl.forEach(([x, z, i], n) => { for (const j of [0, 1]) { heads.setMatrixAt(n * 2 + j, M4.compose(new THREE.Vector3(x + (hash(i, 73 + j) - 0.5) * 0.3, 0.09, z + (hash(i, 75 + j) - 0.5) * 0.3), q, s.set(1, 0.7, 1))); heads.setColorAt(n * 2 + j, col.set(G.flowers[(i + j) % G.flowers.length])); } });
    out.add(heads);
  }
  return out;
}

// ---------- sky ----------
export function cloudMesh(seed: number): THREE.Group {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) { const g = blobGeo(0.55 + hash(seed, i) * 0.6, seed + i, 3, 0.05); g.scale(1.25, 0.6, 1); g.translate((i - 2) * 0.85, hash(seed, i + 9) * 0.3, (hash(seed, i + 5) - 0.5) * 0.8); parts.push(g); }
  const m = new THREE.Mesh(mergeGeometries(parts)!, new THREE.MeshLambertMaterial({ color: '#f3dcf6', emissive: '#8a62c8', emissiveIntensity: 0.4, transparent: true, opacity: 0.86 }));
  for (const p of parts) p.dispose();
  const g = new THREE.Group(); g.add(m); g.rotation.y = Math.PI / 4;
  return g;
}

/** A small bird: two wings that flap. */
export function birdMesh(): THREE.Group {
  const g = new THREE.Group();
  for (const s of [-1, 1]) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.05, 0, 0, -0.05, s * 0.2, 0, -0.03], 3));
    const wing = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide }));
    wing.name = s < 0 ? 'wingL' : 'wingR'; g.add(wing);
  }
  return g;
}
