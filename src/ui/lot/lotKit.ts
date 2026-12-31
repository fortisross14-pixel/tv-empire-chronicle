// The building kit for the studio lot: soft-edged shapes, painted and textured materials,
// and `bake`, which melts a finished model into a few meshes so phones draw it quickly.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { forgetTextures, surface, texSize, type Tex } from './lotTextures';

export type { Tex };
/** The time of year on the lot: it paints the leaves, the grass and the snow. */
export type Climate = 'winter' | 'spring' | 'summer' | 'fall';

// ---------- shared materials (never disposed one by one) ----------
const shared = new Set<THREE.Material>();
const lambert = new Map<string, THREE.MeshLambertMaterial>();
const basic = new Map<string, THREE.MeshBasicMaterial>();
const painted = new Map<string, THREE.Material>();

/** A plain matte material; one per colour. For parts that move or change. */
export function M(color: string): THREE.MeshLambertMaterial {
  let m = lambert.get(color);
  if (!m) { m = new THREE.MeshLambertMaterial({ color }); lambert.set(color, m); shared.add(m); }
  return m;
}
/** A material that ignores the light: lamps, lit windows, beacons. */
export function GLOW(color: string): THREE.MeshBasicMaterial {
  let m = basic.get(color);
  if (!m) { m = new THREE.MeshBasicMaterial({ color, toneMapped: false }); basic.set(color, m); shared.add(m); }
  return m;
}
/** The baked materials: one per surface; the colour comes from the vertices. */
function paint(tex: Tex): THREE.Material {
  let m = painted.get(tex);
  if (!m) {
    if (tex === 'plain') m = new THREE.MeshLambertMaterial({ vertexColors: true });
    else { const s = surface(tex); m = new THREE.MeshLambertMaterial({ vertexColors: true, map: s.map, bumpMap: s.map, bumpScale: s.bump, color: new THREE.Color(s.gain, s.gain, s.gain) }); }
    painted.set(tex, m); shared.add(m);
  }
  return m;
}
let env: THREE.Texture | null = null;
/** What the glass reflects (set once by the scene). */
export function setEnvironment(t: THREE.Texture) { env = t; }
/** Window glass by day: dark blue, with the sky in it. */
export function WIN_OFF(): THREE.Material {
  let m = painted.get('glass');
  if (!m) { m = new THREE.MeshStandardMaterial({ color: '#4d7fc4', metalness: 0.55, roughness: 0.16, envMap: env, envMapIntensity: 1.25 }); painted.set('glass', m); shared.add(m); }
  return m;
}
/** Window glass with people working behind it. */
export function WIN_ON(): THREE.Material {
  let m = painted.get('lit');
  if (!m) { m = new THREE.MeshBasicMaterial({ color: '#ffd98a', toneMapped: false }); painted.set('lit', m); shared.add(m); }
  return m;
}
export const BULB_OFF = () => M('#b8872a');
export const BULB_ON = () => GLOW('#fff3b0');
export const isShared = (m: THREE.Material) => shared.has(m);
export function forgetShared() {
  for (const m of shared) m.dispose();
  shared.clear(); lambert.clear(); basic.clear(); painted.clear();
  glowTex?.dispose(); glowTex = null; shadeTex?.dispose(); shadeTex = null; leafTex?.dispose(); leafTex = null; env = null;
  forgetTextures();
}

let glowTex: THREE.CanvasTexture | null = null;
let shadeTex: THREE.CanvasTexture | null = null;
let leafTex: THREE.CanvasTexture | null = null;
export const isSharedMap = (t: THREE.Texture) => t === glowTex || t === shadeTex || t === leafTex;
/** One small leaf or petal, for the ones on the wind. */
export function leafTexture(): THREE.CanvasTexture {
  if (leafTex) return leafTex;
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const x = c.getContext('2d')!;
  x.fillStyle = '#fff'; x.beginPath(); x.moveTo(4, 27); x.quadraticCurveTo(3, 6, 27, 4); x.quadraticCurveTo(28, 25, 4, 27); x.fill();
  leafTex = new THREE.CanvasTexture(c);
  return leafTex;
}
/** A soft round glow, for sprites around lamps and pools of light on the ground. */
export function glowTexture(): THREE.CanvasTexture {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.45)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  glowTex = new THREE.CanvasTexture(c);
  return glowTex;
}
export function glowSprite(color: string, size: number): THREE.Sprite {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }));
  s.scale.setScalar(size);
  return s;
}
/** The soft dark patch where something meets the ground. */
export function groundShade(w: number, d: number, opacity = 0.42): THREE.Mesh {
  if (!shadeTex) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d')!;
    x.filter = 'blur(10px)';
    x.fillStyle = '#fff'; x.fillRect(26, 26, 76, 76);
    shadeTex = new THREE.CanvasTexture(c);
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.62, d * 1.62).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#1d2a3a', map: shadeTex, transparent: true, opacity, depthWrite: false }));
  m.position.y = 0.014;
  m.renderOrder = -1;
  m.name = 'shade';
  m.raycast = () => {}; // a tap goes through to the ground
  return m;
}

/** Lettering painted on a wall or a sign. */
export function letters(text: string, w: number, h: number, o: { color?: string; back?: string | null; font?: number; lit?: boolean; edge?: string } = {}): THREE.Mesh {
  const H = 128, W = Math.max(32, Math.round((w / h) * H));
  const canvas = document.createElement('canvas');
  canvas.width = Math.min(1024, W); canvas.height = H;
  const c = canvas.getContext('2d')!;
  if (o.back) { c.fillStyle = o.back; c.fillRect(0, 0, canvas.width, H); }
  if (o.edge) { c.strokeStyle = o.edge; c.lineWidth = 8; c.strokeRect(6, 6, canvas.width - 12, H - 12); }
  c.fillStyle = o.color ?? '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = `900 ${o.font ?? 84}px Figtree, system-ui, sans-serif`;
  c.fillText(text, canvas.width / 2, H / 2 + 5, canvas.width - 30);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const material = o.lit ? new THREE.MeshBasicMaterial({ map, transparent: !o.back }) : new THREE.MeshLambertMaterial({ map, transparent: !o.back });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
  m.userData.keep = true;
  return m;
}

// ---------- shapes ----------
/** A box with softly rounded edges: 44 triangles, shaded as if the edges were round. */
export function softBox(w: number, h: number, d: number, r = 0.03): THREE.BufferGeometry {
  const half = [w / 2, h / 2, d / 2];
  const k = Math.min(r, half[0] * 0.8, half[1] * 0.8, half[2] * 0.8);
  if (k < 0.006) return new THREE.BoxGeometry(w, h, d);
  const pos: number[] = [], nor: number[] = [];
  /** The corner of face `a` (pointing `s`) towards the signs of the other two axes. */
  const v = (a: number, sg: number[]) => {
    const p = [0, 1, 2].map((i) => sg[i] * (i === a ? half[i] : half[i] - k));
    const n = [0, 0, 0]; n[a] = sg[a];
    return { p, n };
  };
  const tri = (x: ReturnType<typeof v>, y: ReturnType<typeof v>, z: ReturnType<typeof v>) => {
    const e1 = y.p.map((q, i) => q - x.p[i]), e2 = z.p.map((q, i) => q - x.p[i]);
    const c = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const out = c[0] * x.p[0] + c[1] * x.p[1] + c[2] * x.p[2];
    for (const q of out >= 0 ? [x, y, z] : [x, z, y]) { pos.push(...q.p); nor.push(...q.n); }
  };
  const S = [-1, 1];
  for (let a = 0; a < 3; a++) for (const s of S) {
    const b = (a + 1) % 3, c = (a + 2) % 3;
    const at = (sb: number, sc: number) => { const g = [0, 0, 0]; g[a] = s; g[b] = sb; g[c] = sc; return v(a, g); };
    tri(at(-1, -1), at(1, -1), at(1, 1)); tri(at(-1, -1), at(1, 1), at(-1, 1));
    // The edge shared with the next axis.
    for (const sb of S) {
      const e = (face: number, sc: number) => { const g = [0, 0, 0]; g[a] = s; g[b] = sb; g[c] = sc; return v(face, g); };
      tri(e(a, -1), e(b, -1), e(b, 1)); tri(e(a, -1), e(b, 1), e(a, 1));
    }
  }
  for (const x of S) for (const y of S) for (const z of S) tri(v(0, [x, y, z]), v(1, [x, y, z]), v(2, [x, y, z]));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}

/** A triangular prism (a pitched roof) with its ridge along z. */
export function prism(width: number, height: number, length: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-width / 2, 0); s.lineTo(width / 2, 0); s.lineTo(0, height); s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: length, bevelEnabled: false });
  geo.translate(0, 0, -length / 2);
  return geo;
}

/** A lumpy ball of leaves (or cloud, or rock), shaded smoothly. */
export function blobGeo(r: number, seed = 0, detail = 2, lump = 0.14): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  const n = g.getAttribute('normal') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = r * (1 + lump * (Math.sin(x * 4.1 + seed) * Math.sin(y * 4.7 + seed * 1.7) + Math.sin(z * 5.3 + seed * 2.3) * 0.7));
    n.setXYZ(i, x, y, z);
    p.setXYZ(i, x * k, y * k, z * k);
  }
  return g;
}

export interface Look { tex?: Tex; shadow?: boolean; r?: number }

/** Shapes placed by hand; call `done()` to bake them into one model. */
export class Kit {
  g = new THREE.Group();
  private put(geo: THREE.BufferGeometry, color: string, x: number, y: number, z: number, o: Look): THREE.Mesh {
    const m = new THREE.Mesh(geo, M(color));
    m.position.set(x, y, z);
    m.castShadow = o.shadow ?? true; m.receiveShadow = true;
    m.userData.tex = o.tex ?? 'plain';
    this.g.add(m);
    return m;
  }
  /** A box whose bottom sits at `y`. */
  box(color: string, sx: number, sy: number, sz: number, x = 0, y = 0, z = 0, o: Look = {}): THREE.Mesh {
    const geo = Math.min(sx, sy, sz) < 0.045 ? new THREE.BoxGeometry(sx, sy, sz) : softBox(sx, sy, sz, o.r);
    return this.put(geo, color, x, y + sy / 2, z, o);
  }
  /** An upright cylinder (or cone) whose bottom sits at `y`. */
  cyl(color: string, rTop: number, rBottom: number, h: number, seg: number, x = 0, y = 0, z = 0, o: Look = {}): THREE.Mesh {
    return this.put(new THREE.CylinderGeometry(rTop, rBottom, h, seg), color, x, y + h / 2, z, o);
  }
  ball(color: string, r: number, x: number, y: number, z: number, o: Look = {}): THREE.Mesh {
    return this.put(new THREE.IcosahedronGeometry(r, 1), color, x, y, z, o);
  }
  blob(color: string, r: number, x: number, y: number, z: number, seed = 0, o: Look = {}): THREE.Mesh {
    return this.put(blobGeo(r, seed), color, x, y, z, { tex: 'leaf', ...o });
  }
  shape(geo: THREE.BufferGeometry, color: string, x = 0, y = 0, z = 0, o: Look = {}): THREE.Mesh { return this.put(geo, color, x, y, z, o); }
  /** A straight rod between two points. */
  rod(color: string, a: [number, number, number], b: [number, number, number], r = 0.015, o: Look = {}): THREE.Mesh {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
    const m = this.put(new THREE.CylinderGeometry(r, r, A.distanceTo(B), 5, 1, true), color, 0, 0, 0, o);
    m.position.copy(A).lerp(B, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize());
    return m;
  }
  /** A window on the +z face ('z') or the +x face ('x'): frame, sill, bars, and glass that lights up. */
  win(face: 'z' | 'x', along: number, y: number, depth: number, w: number, h: number, o: { frame?: string; bars?: number; sill?: boolean; cross?: boolean } = {}) {
    const f = o.frame ?? '#fffaf0', t = 0.05;
    const at = (color: string, a: number, b: number, sw: number, sh: number, out: number, sd = t) => (face === 'z'
      ? this.box(color, sw, sh, sd, along + a, y + b, depth + out, { shadow: false })
      : this.box(color, sd, sh, sw, depth + out, y + b, along + a, { shadow: false }));
    // Four frame pieces around a pane that sits a little deeper.
    at(f, 0, h, w + 0.08, 0.04, 0.02); at(f, 0, -0.04, w + 0.08, 0.04, 0.02);
    at(f, -w / 2 - 0.02, 0, 0.04, h, 0.02); at(f, w / 2 + 0.02, 0, 0.04, h, 0.02);
    const glass = at('#4a6fb5', 0, 0, w, h, -0.005);
    glass.userData.win = true;
    const bars = o.bars ?? 1;
    for (let i = 1; i <= bars; i++) at(f, -w / 2 + (w * i) / (bars + 1), 0, 0.022, h, 0.015, 0.04);
    if (o.cross) at(f, 0, h / 2 - 0.01, w, 0.022, 0.015, 0.04);
    if (o.sill ?? true) at(f, 0, -0.065, w + 0.14, 0.035, 0.05, 0.1);
  }
  /** The paved slab a building stands on, with a kerb. */
  apron(w: number, d: number, color = '#e9dcc6') {
    this.g.add(groundShade(w, d));
    this.box('#c8b797', w - 0.03, 0.045, d - 0.03, 0, 0, 0, { shadow: false, r: 0.02 });
    this.box(color, w - 0.13, 0.065, d - 0.13, 0, 0, 0, { shadow: false, tex: 'paving', r: 0.015 });
  }
  add<T extends THREE.Object3D>(o: T): T { this.g.add(o); return o; }
  done(top: number, climate: Climate = 'summer'): THREE.Group {
    bake(this.g, climate);
    this.g.userData.top = top;
    return this.g;
  }
}

// ---------- baking ----------
/** Paint that depends on height, such as the layers of rock under the island. */
export type Tint = (y: number, out: THREE.Color) => THREE.Color;
const SNOW = new THREE.Color('#f3f8ff');

/**
 * Merge a model's still parts into one mesh per surface. Paint goes into the vertices, along
 * with a darker foot (light rarely reaches it) and, in winter, snow on whatever faces up.
 * Parts that move (`userData.fx`), windows and lettering stay separate.
 */
export function bake(root: THREE.Object3D, climate: Climate = 'summer', shade = true) {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert();
  const buckets = new Map<string, THREE.BufferGeometry[]>();
  const gone: THREE.Mesh[] = [];
  const visit = (o: THREE.Object3D) => {
    if (o !== root && o.userData.fx) { if (!(o as THREE.Mesh).isMesh && o.children.length) bake(o, climate, false); return; }
    const m = o as THREE.Mesh;
    if (m.isMesh && !m.userData.keep && (m.userData.win || m.userData.tex)) {
      const local = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld);
      const win = !!m.userData.win;
      const tex = (m.userData.tex ?? 'plain') as Tex;
      const key = win ? 'win' : `${tex}|${m.castShadow ? 1 : 0}`;
      const color = (m.material as THREE.MeshLambertMaterial).color;
      const list = buckets.get(key) ?? [];
      list.push(prepare(m.geometry, local, color, tex, win, climate, shade, m.userData.tint as Tint | undefined));
      buckets.set(key, list);
      gone.push(m);
    }
    for (const c of o.children) visit(c);
  };
  visit(root);
  for (const m of gone) { m.parent?.remove(m); m.geometry.dispose(); }
  for (const [key, list] of buckets) {
    const geo = mergeGeometries(list, false);
    for (const g of list) g.dispose();
    if (!geo) continue;
    const win = key === 'win';
    const [tex, cast] = key.split('|');
    const mesh = new THREE.Mesh(geo, win ? WIN_OFF() : paint(tex as Tex));
    mesh.castShadow = cast === '1'; mesh.receiveShadow = !win;
    if (win) mesh.userData.win = true;
    root.add(mesh);
  }
}

function prepare(source: THREE.BufferGeometry, m: THREE.Matrix4, color: THREE.Color, tex: Tex, win: boolean, climate: Climate, shade: boolean, tint?: Tint): THREE.BufferGeometry {
  const g = source.index ? source.toNonIndexed() : source.clone();
  for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
  g.applyMatrix4(m);
  g.morphAttributes = {};
  if (win) return g;
  const p = g.getAttribute('position'), n = g.getAttribute('normal');
  const col = new Float32Array(p.count * 3), uv = new Float32Array(p.count * 2);
  const c = new THREE.Color(), a = new THREE.Vector3(), b = new THREE.Vector3(), e = new THREE.Vector3(), f = new THREE.Vector3(), t = new THREE.Vector3(), v = new THREE.Vector3();
  const size = texSize(tex);
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), ny = n.getY(i);
    if (tint) tint(y, c); else c.copy(color);
    if (climate === 'winter' && ny > 0.55 && y > 0.12) c.lerp(SNOW, Math.min(0.94, (ny - 0.5) * 2.4));
    let k = 1;
    if (shade && y > -0.1) { const s = Math.min(1, Math.max(0, y / 0.75)); k = 0.72 + 0.28 * s * (2 - s); if (ny > 0.8 && y < 0.12) k = 1; }
    if (ny < -0.5) k *= 0.7;
    if (tex === 'leaf') k *= 0.84 + 0.26 * ny; // leaves catch the light on top
    col[i * 3] = c.r * k; col[i * 3 + 1] = c.g * k; col[i * 3 + 2] = c.b * k;
  }
  // Textures lie flat on every face at the same scale, whatever its size or slope.
  if (tex !== 'plain') for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); e.fromBufferAttribute(p, i + 2);
    f.copy(b).sub(a).cross(v.copy(e).sub(a)).normalize();
    if (Math.abs(f.y) > 0.95) { t.set(1, 0, 0); v.set(0, 0, 1); } else { t.set(f.z, 0, -f.x).normalize(); v.copy(f).cross(t).normalize(); }
    [a, b, e].forEach((q, j) => { uv[(i + j) * 2] = q.dot(t) / size; uv[(i + j) * 2 + 1] = q.dot(v) / size; });
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}
