// The studio lot's models, built from simple shapes and baked into a few meshes each. Everything
// faces the camera corner (+x and +z), where doors and windows go. Parts that move carry
// `userData.fx`; windows light up when people are working inside.
import * as THREE from 'three';
import type { Building } from '../../engine';
import { buildingDef } from '../../engine';
import { BULB_OFF, GLOW, Kit, M, bake, glowSprite, groundShade, letters, prism, type Climate } from './lotKit';

export { BULB_OFF, BULB_ON, GLOW, M, WIN_OFF, WIN_ON, forgetShared, isShared, type Climate } from './lotKit';

const INK = '#3a3158';
const fxOn = <T extends THREE.Object3D>(o: T, fx: string, more: Record<string, unknown> = {}): T => { Object.assign(o.userData, { fx }, more); return o; };
/** A little bed of flowers or a bush by a wall. */
function planter(k: Kit, x: number, z: number, w: number, along: 'x' | 'z' = 'x') {
  k.box('#a9764f', along === 'x' ? w : 0.14, 0.1, along === 'x' ? 0.14 : w, x, 0.05, z, { tex: 'wood', r: 0.015 });
  const n = Math.max(2, Math.round(w / 0.13));
  for (let i = 0; i < n; i++) {
    const a = -w / 2 + (w * (i + 0.5)) / n;
    const X = x + (along === 'x' ? a : 0), Z = z + (along === 'x' ? 0 : a);
    k.blob('#58b267', 0.075, X, 0.17, Z, i, { shadow: false });
    k.ball(['#ff7fa8', '#ffd35c', '#ffffff'][i % 3], 0.028, X + 0.02, 0.24, Z + 0.02, { shadow: false });
  }
}
/** A dish that turns to follow the signal. */
function dish(r: number): THREE.Group {
  const k = new Kit();
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2.7), new THREE.MeshLambertMaterial({ color: '#f7f7fc', side: THREE.DoubleSide }));
  bowl.rotation.x = Math.PI - 0.9; bowl.position.set(0, r * 0.8, r * 0.35); bowl.castShadow = true;
  k.add(bowl);
  k.rod('#aab0c4', [0, r * 0.15, 0], [0, r * 0.95, r * 0.62], 0.012);
  k.ball('#ff4d6d', r * 0.13, 0, r * 0.98, r * 0.66);
  k.cyl('#8f95ad', 0.03, 0.05, 0.1, 8, 0, -0.04, 0);
  return fxOn(k.g, 'dish');
}
function starGeo(r: number, depth: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.45 : r; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); }
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: r * 0.07, bevelThickness: r * 0.07, bevelSegments: 1 });
  g.translate(0, 0, -depth / 2);
  return g;
}
const wheel = (k: Kit, x: number, y: number, z: number, r: number, w = 0.07) => {
  const side = Math.sign(z) || 1;
  const t = new Kit();
  const tyre = t.cyl('#2a2438', r, r, w, 14, 0, -w / 2, 0); tyre.position.set(0, 0, 0); tyre.rotation.x = Math.PI / 2;
  const hub = t.cyl('#d5d9e6', r * 0.52, r * 0.52, 0.012, 8, 0, 0, 0, { shadow: false }); hub.position.set(0, 0, side * (w / 2 + 0.004)); hub.rotation.x = Math.PI / 2;
  for (let i = 0; i < 2; i++) { const bar = t.box('#8f95ad', r * 0.9, r * 0.14, 0.014, 0, 0, 0, { shadow: false }); bar.position.set(0, 0, side * (w / 2 + 0.008)); bar.rotation.z = (i * Math.PI) / 2; }
  t.g.position.set(x, y, z);
  k.add(fxOn(t.g, 'wheel', { r }));
};

function pencil(): THREE.Group {
  const k = new Kit();
  k.cyl('#ffc629', 0.1, 0.1, 0.86, 6, 0, 0.22, 0);
  k.cyl('#f0c79b', 0.028, 0.1, 0.19, 6, 0, 1.08, 0);
  k.cyl('#332a4d', 0.001, 0.03, 0.08, 6, 0, 1.27, 0);
  k.cyl('#c9ced6', 0.107, 0.107, 0.08, 12, 0, 0.14, 0);
  k.cyl('#a9afbd', 0.11, 0.11, 0.014, 12, 0, 0.17, 0);
  k.cyl('#ff86ac', 0.1, 0.092, 0.14, 12, 0, 0, 0);
  return k.g;
}

/** A brick-and-board house with a gable, flower boxes and a pencil the size of a tree. */
function writers(lv: number, climate: Climate): THREE.Group {
  const k = new Kit();
  const W = 1.5, D = 1.34, F = 0.6, y0 = 0.06;
  k.apron(2, 2);
  k.box('#8fa3b8', W + 0.1, 0.12, D + 0.1, 0, y0, 0, { tex: 'brick' });
  for (let i = 0; i < lv; i++) {
    const y = y0 + 0.08 + i * F;
    k.box(i === 0 ? '#d9795f' : i % 2 ? '#7fcfe8' : '#6cc0de', W, F, D, 0, y, 0, { tex: i === 0 ? 'brick' : 'siding', r: 0.015 });
    if (i > 0) k.box('#fffaf0', W + 0.07, 0.07, D + 0.07, 0, y - 0.035, 0, { shadow: false });
    if (i > 0) for (const x of [-1, 1]) for (const z of [-1, 1]) k.box('#fffaf0', 0.07, F, 0.07, (x * W) / 2, y, (z * D) / 2, { shadow: false });
    for (const a of [-0.42, 0.36]) {
      if (!(i === 0 && a < 0)) { k.win('z', a, y + 0.17, D / 2, 0.28, 0.3, { cross: true }); if (i > 0) flowerBox(k, 'z', a, y + 0.09, D / 2); }
      k.win('x', a * 0.9, y + 0.17, W / 2, 0.28, 0.3, { cross: true });
    }
  }
  // Porch: steps, a green door with a round window, a striped awning.
  k.box('#e6d8bf', 0.5, 0.06, 0.24, -0.4, y0, D / 2 + 0.12, { tex: 'paving' });
  k.box('#fffaf0', 0.38, 0.54, 0.05, -0.4, y0 + 0.05, D / 2 + 0.005, { shadow: false });
  k.box('#2f7f6b', 0.29, 0.49, 0.05, -0.4, y0 + 0.05, D / 2 + 0.02, { shadow: false, tex: 'wood' });
  const pane = k.cyl('#4a6fb5', 0.06, 0.06, 0.02, 14, 0, 0, 0, { shadow: false }); pane.rotation.x = Math.PI / 2; pane.position.set(-0.4, y0 + 0.4, D / 2 + 0.05); pane.userData.win = true;
  k.ball('#ffd23f', 0.022, -0.3, y0 + 0.26, D / 2 + 0.06, { shadow: false });
  awning(k, -0.4, y0 + 0.64, D / 2 + 0.02, 0.56, 0.3, '#ff5f7a');
  // Shingled gable roof with white fascia, a dormer and a brick chimney.
  const top = y0 + 0.08 + lv * F, rh = 0.62;
  const gable = k.shape(prism(D, rh * 0.9, W), lv > 1 ? '#7fcfe8' : '#6cc0de', 0, top, 0, { tex: 'siding' }); gable.rotation.y = Math.PI / 2;
  roofPair(k, D, rh, W + 0.26, top, '#5d4aa8', 0.16);
  k.box('#8b7fd0', W + 0.28, 0.05, 0.09, 0, top + rh + 0.01, 0, { shadow: false });
  const gw = k.cyl('#4a6fb5', 0.11, 0.11, 0.02, 18, 0, 0, 0, { shadow: false }); gw.rotation.z = Math.PI / 2; gw.position.set(W / 2 + 0.02, top + 0.24, 0); gw.userData.win = true;
  const gf = k.shape(new THREE.TorusGeometry(0.12, 0.022, 6, 20), '#fffaf0', W / 2 + 0.03, top + 0.24, 0, { shadow: false }); gf.rotation.y = Math.PI / 2;
  k.box('#c96a54', 0.2, 0.62, 0.2, 0.42, top + 0.22, -0.28, { tex: 'brick', r: 0.01 });
  k.box('#f0e2cb', 0.26, 0.05, 0.26, 0.42, top + 0.82, -0.28);
  k.add(fxOn(new THREE.Object3D(), 'smoke')).position.set(0.42, top + 0.92, -0.28);
  // The landmark: a giant pencil resting on the roof.
  const p = k.add(pencil());
  p.position.set(-0.34, top + 0.05, 0.5); p.rotation.set(0.32, 0.4, -0.26); p.scale.setScalar(1.35);
  planter(k, 0.32, D / 2 + 0.13, 0.62);
  k.blob('#4aa35c', 0.13, W / 2 + 0.14, 0.13, -0.42, 2); k.blob('#5bb56c', 0.11, W / 2 + 0.15, 0.12, -0.2, 5);
  // A writer's table outside, with a stack of drafts.
  k.cyl('#fffaf0', 0.15, 0.15, 0.02, 14, 0.78, 0.3, 0.78); k.cyl('#8f95ad', 0.018, 0.03, 0.24, 6, 0.78, 0.06, 0.78);
  k.box('#ffffff', 0.1, 0.05, 0.13, 0.76, 0.32, 0.78); k.cyl('#ff7fa8', 0.025, 0.02, 0.045, 8, 0.86, 0.32, 0.74);
  return k.done(top + 1.0, climate);
}
function flowerBox(k: Kit, face: 'z' | 'x', along: number, y: number, depth: number) {
  const put = (c: string, a: number, dy: number, w: number, h: number, d: number, out: number, ball = false) => {
    const x = face === 'z' ? along + a : depth + out, z = face === 'z' ? depth + out : along + a;
    if (ball) k.ball(c, w, x, y + dy, z, { shadow: false }); else k.box(c, face === 'z' ? w : d, h, face === 'z' ? d : w, x, y + dy, z, { shadow: false });
  };
  put('#a9764f', 0, -0.05, 0.32, 0.06, 0.09, 0.05);
  for (let i = 0; i < 4; i++) { put('#58b267', -0.12 + i * 0.08, 0.02, 0.036, 0, 0, 0.055, true); put(['#ff7fa8', '#ffd35c'][i % 2], -0.1 + i * 0.08, 0.05, 0.02, 0, 0, 0.075, true); }
}
/** A sloping striped awning over a door or shop window, with its little scallops. */
function awning(k: Kit, x: number, y: number, z: number, w: number, d: number, color: string) {
  const n = Math.max(4, Math.round(w / 0.1)), s = w / n;
  for (let i = 0; i < n; i++) {
    const c = i % 2 ? '#ffffff' : color, X = x - w / 2 + s * (i + 0.5);
    const strip = k.box(c, s, 0.025, d, X, y - 0.05, z + d / 2 - 0.02); strip.rotation.x = 0.42;
    const lip = k.cyl(c, s / 2, s / 2, 0.02, 10, X, 0, 0, { shadow: false }); lip.rotation.x = Math.PI / 2; lip.position.set(X, y - 0.1, z + d - 0.03);
  }
}
/** Two overhanging roof slopes with their ridge along x. */
function roofPair(k: Kit, span: number, rise: number, len: number, y: number, color: string, over: number, x = 0, z = 0) {
  const half = span / 2, ang = Math.atan2(rise, half), L = Math.hypot(rise, half) + over;
  for (const s of [1, -1]) {
    const slope = k.box(color, len, 0.06, L, 0, 0, 0, { tex: 'shingle', r: 0.012 });
    slope.rotation.x = s * ang;
    const mid = (L / 2) * Math.cos(ang), drop = (L / 2) * Math.sin(ang);
    slope.position.set(x, y + rise - drop + 0.03, z + s * mid);
  }
  for (const e of [1, -1]) for (const s of [1, -1]) {
    const f = k.box('#fffaf0', 0.035, 0.085, L, 0, 0, 0, { shadow: false });
    f.rotation.x = s * ang; f.position.set(x + (e * len) / 2, y + rise - (L / 2) * Math.sin(ang) + 0.01, z + s * (L / 2) * Math.cos(ang));
  }
}

/** A sound stage: a big hangar with a numbered door, an ON AIR lamp and film gear outside. */
function stage(lv: number, no: number, climate: Climate): THREE.Group {
  const k = new Kit();
  const L = 2.5, D = 1.58, y0 = 0.06;
  const wall = 0.74 + (lv - 1) * 0.24, rise = 0.46;
  k.apron(3, 2);
  k.box('#c9864a', L + 0.08, 0.16, D + 0.08, 0, y0, 0, { tex: 'brick' });
  k.box('#ffe9bd', L, wall, D, 0, y0, 0, { tex: 'corrugated', r: 0.015 });
  k.box('#ef5a6f', L + 0.02, 0.1, D + 0.02, 0, y0 + wall - 0.2, 0, { shadow: false });
  k.box('#ffffff', L + 0.025, 0.02, D + 0.025, 0, y0 + wall - 0.23, 0, { shadow: false });
  // Barrel roof: smooth sheet with ribs, and round-topped end walls.
  const half = new THREE.Shape();
  half.absellipse(0, 0, D / 2 + 0.06, rise, 0, Math.PI, false, 0); half.closePath();
  const barrel = (len: number, x: number, color: string, scale: number, tex: 'corrugated' | 'plain') => {
    const m = k.shape(barrelGeo(D / 2 + 0.06, rise, len, scale), color, x, y0 + wall, 0, { tex }); return m;
  };
  barrel(L + 0.12, 0, '#f7b52c', 1, 'corrugated');
  for (let i = 0; i < 5; i++) barrel(0.07, -L / 2 - 0.02 + (i * (L + 0.04)) / 4, '#d98a1e', 1.045, 'plain');
  const end = k.shape(new THREE.ShapeGeometry(half, 20), '#ffe9bd', L / 2 + 0.068, y0 + wall, 0, { tex: 'corrugated', shadow: false }); end.rotation.y = Math.PI / 2; end.scale.set(0.93, 0.9, 1);
  for (let i = 0; i <= lv; i++) { // roof vents that spin in the wind
    const x = -L / 2 + 0.45 + i * 0.55;
    k.cyl('#b9bfd0', 0.07, 0.08, 0.1, 10, x, y0 + wall + rise - 0.03, 0);
    k.ball('#dfe3ee', 0.095, x, y0 + wall + rise + 0.12, 0);
  }
  // The elephant door on the end, rolled partly open, with the stage number above.
  const dh = Math.min(wall - 0.12, 0.82), dw = D * 0.62;
  k.box('#2a2342', 0.04, dh, dw, L / 2 + 0.012, y0, 0, { shadow: false });
  k.box('#5b5380', 0.05, dh, dw * 0.62, L / 2 + 0.045, y0, -dw * 0.24, { tex: 'corrugated', shadow: false });
  k.box('#8f95ad', 0.06, 0.05, dw * 1.5, L / 2 + 0.05, y0 + dh, -dw * 0.12);
  for (let i = 0; i < 6; i++) k.box(i % 2 ? '#2a2342' : '#ffd23f', 0.045, dh / 6, 0.06, L / 2 + 0.03, y0 + (i * dh) / 6, dw / 2 + 0.03, { shadow: false });
  const num = k.add(letters(`STAGE ${no}`, 0.86, 0.2, { color: '#3a2a10', font: 92 }));
  num.rotation.y = Math.PI / 2; num.position.set(L / 2 + 0.085, y0 + wall + 0.17, 0);
  // The long side: a stage door, high windows, a star for each level.
  k.box('#fffaf0', 0.34, 0.54, 0.05, -L / 2 + 0.34, y0, D / 2 + 0.005, { shadow: false });
  k.box('#b8433f', 0.27, 0.49, 0.05, -L / 2 + 0.34, y0, D / 2 + 0.02, { shadow: false, tex: 'wood' });
  k.ball('#ffd23f', 0.02, -L / 2 + 0.43, y0 + 0.25, D / 2 + 0.055, { shadow: false });
  const air = k.add(fxOn(new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.1, 0.07), M('#7c2f3d')), 'onair')); air.position.set(-L / 2 + 0.34, y0 + 0.62, D / 2 + 0.05);
  for (let i = 0; i < 4; i++) k.win('z', -0.4 + i * 0.46, y0 + wall - 0.46, D / 2, 0.3, 0.17, { bars: 2, sill: false });
  for (let i = 0; i < lv; i++) k.shape(starGeo(0.085, 0.02), '#ef5a6f', -0.42 + i * 0.24, y0 + 0.27, D / 2 + 0.02, { shadow: false });
  // Searchlights: their beams sweep while something is shooting.
  for (let i = 0; i < (lv >= 3 ? 2 : 1); i++) {
    const z = i === 0 ? D / 2 + 0.02 : -D / 2 + 0.12;
    for (const a of [0, 2.1, 4.2]) k.rod(INK, [L / 2 + 0.18, 0.3, z], [L / 2 + 0.18 + Math.cos(a) * 0.09, 0.05, z + Math.sin(a) * 0.09], 0.013);
    k.add(searchlight(i * 2.1)).position.set(L / 2 + 0.18, 0.34, z);
  }
  // On the forecourt: a camera on its tripod, the director's chair, a softbox and crates.
  k.add(filmCamera()).position.set(0.18, 0.06, D / 2 + 0.17);
  k.add(directorChair()).position.set(0.55, 0.06, D / 2 + 0.16);
  const soft = k.box('#ffffff', 0.22, 0.16, 0.05, 0.98, 0.42, D / 2 + 0.14); soft.rotation.set(0.35, 0.5, 0);
  k.box(INK, 0.24, 0.18, 0.02, 0.965, 0.42, D / 2 + 0.105).rotation.set(0.35, 0.5, 0);
  k.rod(INK, [0.98, 0.06, D / 2 + 0.12], [0.98, 0.46, D / 2 + 0.12], 0.012);
  k.box('#b5834f', 0.22, 0.17, 0.2, -0.32, 0.06, D / 2 + 0.16, { tex: 'wood' }); k.box('#c99961', 0.16, 0.13, 0.16, -0.34, 0.23, D / 2 + 0.16, { tex: 'wood' }).rotation.y = 0.3;
  return k.done(y0 + wall + rise + 0.12, climate);
}
function barrelGeo(rz: number, ry: number, len: number, scale: number): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(1, 1, len, 28, 1, false, 0, Math.PI);
  g.rotateZ(Math.PI / 2); // now it arches over the x axis
  const p = g.getAttribute('position'), n = g.getAttribute('normal');
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    p.setXYZ(i, p.getX(i), p.getY(i) * ry * scale, p.getZ(i) * rz * scale);
    if (Math.abs(n.getX(i)) < 0.5) { v.set(0, n.getY(i) / ry, n.getZ(i) / rz).normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  }
  return g;
}
function searchlight(phase: number): THREE.Group {
  const head = new THREE.Group();
  const k = new Kit();
  k.cyl(INK, 0.1, 0.075, 0.16, 12, 0, -0.03, 0); k.cyl('#8f95ad', 0.108, 0.108, 0.025, 12, 0, 0.12, 0);
  bake(k.g, 'summer', false); head.add(k.g);
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.02, 14), GLOW('#fff3b0'));
  lens.position.y = 0.145; head.add(lens);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.08, 3.4, 20, 1, true), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { power: { value: 0.55 } },
    vertexShader: 'varying float h; void main(){ h = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float power; varying float h; void main(){ gl_FragColor = vec4(1.0, 0.93, 0.7, power * pow(1.0 - h, 1.4)); }',
  }));
  beam.position.y = 1.85; beam.name = 'beamCone'; head.add(beam);
  return fxOn(head, 'beam', { phase });
}
function filmCamera(): THREE.Group {
  const k = new Kit();
  for (const a of [0.5, 2.6, 4.7]) k.rod(INK, [0, 0.26, 0], [Math.cos(a) * 0.1, 0, Math.sin(a) * 0.1], 0.01);
  k.box(INK, 0.16, 0.1, 0.08, 0, 0.26, 0);
  for (const x of [-0.045, 0.045]) { const r = k.cyl('#565073', 0.048, 0.048, 0.035, 12, 0, 0, 0); r.rotation.x = Math.PI / 2; r.position.set(x, 0.405, 0); }
  const lens = k.cyl('#8f95ad', 0.03, 0.022, 0.07, 10, 0, 0, 0); lens.rotation.z = -Math.PI / 2; lens.position.set(0.11, 0.31, 0);
  k.g.rotation.y = 0.5;
  return k.g;
}
function directorChair(): THREE.Group {
  const k = new Kit();
  for (const z of [-0.07, 0.07]) { k.rod('#a9764f', [-0.07, 0, z], [0.07, 0.17, z], 0.01); k.rod('#a9764f', [0.07, 0, z], [-0.07, 0.17, z], 0.01); }
  k.box('#ef5a6f', 0.16, 0.02, 0.15, 0, 0.17, 0); k.box('#ef5a6f', 0.17, 0.09, 0.015, 0, 0.26, -0.08);
  for (const x of [-0.08, 0.08]) k.rod('#a9764f', [x, 0.17, -0.08], [x, 0.36, -0.08], 0.009);
  k.g.rotation.y = -0.4;
  return k.g;
}

/** The edit suite: a glassy modern block wrapped in film, with a reel turning on the roof. */
function post(lv: number, climate: Climate): THREE.Group {
  const k = new Kit();
  const W = 1.46, D = 1.4, F = 0.56, y0 = 0.06;
  k.apron(2, 2, '#ecdfe9');
  k.box('#8d4a86', W + 0.08, 0.1, D + 0.08, 0, y0, 0, { tex: 'paving' });
  for (let i = 0; i < lv; i++) {
    const y = y0 + i * F, inset = i % 2 ? 0.12 : 0;
    k.box(i % 2 ? '#ffb1e3' : '#f58fd2', W - inset, F, D - inset, 0, y, 0, { tex: 'plaster', r: 0.05 });
    k.win('z', i === 0 ? 0.22 : 0, y + 0.17, (D - inset) / 2, i === 0 ? W * 0.5 : W * 0.74, 0.25, { bars: i === 0 ? 2 : 4, sill: false });
    k.win('x', 0, y + 0.17, (W - inset) / 2, D * 0.7, 0.25, { bars: 4, sill: false });
    k.box('#ffffff', W - inset + 0.05, 0.05, D - inset + 0.05, 0, y + F - 0.02, 0, { shadow: false });
  }
  // Entrance: glass doors under a canopy on slim posts.
  k.box('#ffffff', 0.4, 0.46, 0.05, -0.44, y0, D / 2 + 0.005, { shadow: false });
  for (const x of [-0.53, -0.36]) k.box('#4a6fb5', 0.15, 0.41, 0.05, x + 0.005, y0, D / 2 + 0.018, { shadow: false }).userData.win = true;
  k.box('#8d4a86', 0.52, 0.045, 0.28, -0.44, y0 + 0.5, D / 2 + 0.13);
  for (const x of [-0.66, -0.22]) k.rod('#ffffff', [x, y0, D / 2 + 0.24], [x, y0 + 0.5, D / 2 + 0.24], 0.013);
  // A strip of film around the top.
  const top = y0 + lv * F;
  const wIn = (lv - 1) % 2 ? 0.12 : 0;
  const strip = W - wIn + 0.07, stripD = D - wIn + 0.07;
  k.box('#2f2745', strip, 0.2, stripD, 0, top + 0.02, 0, { r: 0.02 });
  for (let i = 0; i < 9; i++) for (const dy of [0.04, 0.165]) {
    const a = -strip / 2 + 0.09 + (i * (strip - 0.18)) / 8, b = -stripD / 2 + 0.09 + (i * (stripD - 0.18)) / 8;
    k.box('#fff5dc', 0.06, 0.03, 0.01, a, top + dy, stripD / 2 + 0.003, { shadow: false }); k.box('#fff5dc', 0.01, 0.03, 0.06, strip / 2 + 0.003, top + dy, b, { shadow: false });
  }
  for (let i = 0; i < 4; i++) {
    const c = ['#7cd4ff', '#ffd35c', '#8ae6a8', '#ff8fa3'][i];
    k.box(c, 0.25, 0.06, 0.012, -strip / 2 + 0.24 + (i * (strip - 0.48)) / 3, top + 0.09, stripD / 2 + 0.002, { shadow: false });
    k.box(c, 0.012, 0.06, 0.25, strip / 2 + 0.002, top + 0.09, -stripD / 2 + 0.24 + (i * (stripD - 0.48)) / 3, { shadow: false });
  }
  k.box('#d7cbe0', strip - 0.12, 0.02, stripD - 0.12, 0, top + 0.21, 0, { shadow: false, tex: 'paving' });
  // Roof: air conditioning, a dish, and the landmark reel on its stand.
  const rt = top + 0.23;
  k.box('#e3e6f0', 0.32, 0.2, 0.26, 0.42, rt, -0.36, { tex: 'metal' });
  const fan = k.cyl('#565073', 0.08, 0.08, 0.012, 14, 0.42, rt + 0.2, -0.36, { shadow: false }); fan.castShadow = false;
  k.add(fxOn(new THREE.Object3D(), 'smoke')).position.set(0.42, rt + 0.3, -0.36);
  k.add(dish(0.25)).position.set(-0.42, rt + 0.06, -0.38);
  for (const x of [-0.12, 0.32]) k.rod(INK, [x, rt, 0.36], [0.1, rt + 0.42, 0.36], 0.022);
  const reel = new Kit();
  const r = 0.36;
  for (const z of [-0.05, 0.05]) {
    const rim = reel.shape(new THREE.TorusGeometry(r, 0.032, 6, 28), '#ffd23f', 0, 0, z); rim.castShadow = true;
    for (let i = 0; i < 5; i++) { const sp = reel.box('#ffd23f', 0.075, r * 0.94, 0.02, 0, 0, z); sp.position.set(Math.sin(i * 1.2566) * r * 0.5, Math.cos(i * 1.2566) * r * 0.5, z); sp.rotation.z = -i * 1.2566; }
  }
  const film = reel.cyl('#2f2745', r * 0.76, r * 0.76, 0.075, 24, 0, 0, 0); film.position.set(0, 0, 0); film.rotation.x = Math.PI / 2;
  const hub = reel.cyl('#ff5f7a', 0.075, 0.075, 0.16, 14, 0, 0, 0); hub.position.set(0, 0, 0); hub.rotation.x = Math.PI / 2;
  k.add(fxOn(reel.g, 'roofreel')).position.set(0.1, rt + 0.42, 0.36);
  planter(k, 0.3, D / 2 + 0.15, 0.66);
  k.blob('#4aa35c', 0.14, W / 2 + 0.15, 0.14, 0.5, 4); k.blob('#5bb56c', 0.11, W / 2 + 0.15, 0.12, 0.26, 8);
  return k.done(rt + 0.62, climate);
}

/** The broadcast tower: a real lattice mast with dishes, platforms and a red light on top. */
function tower(climate: Climate): THREE.Group {
  const k = new Kit();
  k.add(groundShade(0.95, 0.95));
  k.box('#cdc3dc', 0.94, 0.07, 0.94, 0, 0, 0, { tex: 'paving', shadow: false });
  const H = 3.0, N = 8, half = (t: number) => 0.3 * Math.pow(1 - t, 1.25) + 0.045;
  const SQ = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const corner = (i: number, t: number): [number, number, number] => [SQ[i % 4][0] * half(t), 0.07 + t * H, SQ[i % 4][1] * half(t)];
  for (let s = 0; s < N; s++) {
    const a = s / N, b = (s + 1) / N, c = s % 2 ? '#ffffff' : '#ef4b62';
    for (let i = 0; i < 4; i++) {
      k.rod(c, corner(i, a), corner(i, b), 0.026 - 0.01 * a);
      k.rod(c, corner(i, b), corner(i + 1, b), 0.013);
      k.rod(c, corner(i, a), corner(i + 1, b), 0.01);
      k.rod(c, corner(i + 1, a), corner(i, b), 0.01);
    }
  }
  for (const t of [0.5, 0.75]) { const w = half(t) * 2 + 0.16; k.box('#8f86ad', w, 0.03, w, 0, 0.07 + t * H, 0, { tex: 'metal' }); }
  const drum = (x: number, y: number, z: number, ry: number, r: number) => {
    const d = k.cyl('#f7f7fc', r, r * 0.8, 0.08, 18, 0, 0, 0); d.rotation.set(Math.PI / 2, 0, 0); d.rotation.order = 'YXZ'; d.rotation.y = ry; d.position.set(x, y, z);
    const f = k.cyl('#ef4b62', r * 0.4, r * 0.4, 0.09, 14, 0, 0, 0, { shadow: false }); f.rotation.order = 'YXZ'; f.rotation.set(Math.PI / 2, ry, 0); f.position.set(x, y, z);
  };
  drum(0.02, 0.07 + H * 0.5 + 0.17, 0.2, 0, 0.13); drum(0.2, 0.07 + H * 0.5 + 0.2, 0, Math.PI / 2, 0.13); drum(0.0, 0.07 + H * 0.75 + 0.13, 0.13, 0, 0.085); drum(0.13, 0.07 + H * 0.75 + 0.13, 0, Math.PI / 2, 0.085);
  k.rod(INK, [0, 0.07 + H, 0], [0, 0.42 + H, 0], 0.014);
  for (let i = 0; i < 3; i++) k.box('#ffffff', 0.2 - i * 0.04, 0.016, 0.016, 0, 0.14 + H + i * 0.07, 0, { shadow: false });
  // The transmitter hut, its cable and a little fence.
  k.box('#a99fc4', 0.3, 0.24, 0.26, 0.28, 0.07, -0.3, { tex: 'metal' }); k.box('#6d6291', 0.34, 0.03, 0.3, 0.28, 0.31, -0.3);
  k.rod(INK, [0.2, 0.3, -0.2], [0.06, 0.8, -0.05], 0.012);
  for (const s of [-0.43, 0, 0.43]) { k.rod('#8f86ad', [s, 0.07, 0.43], [s, 0.25, 0.43], 0.012); k.rod('#8f86ad', [0.43, 0.07, s], [0.43, 0.25, s], 0.012); }
  for (const y of [0.15, 0.24]) { k.rod('#8f86ad', [-0.43, y, 0.43], [0.43, y, 0.43], 0.008); k.rod('#8f86ad', [0.43, y, -0.43], [0.43, y, 0.43], 0.008); }
  const beacon = k.add(fxOn(new THREE.Mesh(new THREE.IcosahedronGeometry(0.085, 2), GLOW('#ff4d6d')), 'beacon'));
  beacon.position.set(0, 0.46 + H, 0);
  const glow = k.add(fxOn(glowSprite('#ff4d6d', 1.3), 'glow'));
  glow.position.copy(beacon.position);
  return k.done(H + 0.6, climate);
}

/** Head Office: bands of glass, a planted terrace and the station's name over the door. */
function office(name: string, climate: Climate): THREE.Group {
  const k = new Kit();
  const W = 1.56, D = 1.46, y0 = 0.06, F = 0.52;
  k.apron(2, 2, '#e6def2');
  for (let i = 0; i < 4; i++) {
    const inset = i === 3 ? 0.5 : 0, w = W - inset, d = D - inset, y = y0 + i * F, x = -inset / 2 + 0, z = -inset / 2;
    k.box('#a884ea', w, F, d, x, y, z, { tex: 'plaster', r: 0.04 });
    const band = (face: 'z' | 'x') => k.win(face, face === 'z' ? x : z, y + 0.13, face === 'z' ? z + d / 2 : x + w / 2, (face === 'z' ? w : d) - 0.2, 0.33, { bars: inset ? 3 : 5, sill: false, frame: '#efe8fb' });
    if (i > 0) band('z');
    band('x');
    k.box('#ffffff', w + 0.09, 0.055, d + 0.09, x, y + F - 0.03, z, { r: 0.015 });
  }
  // Lobby: glass doors and a gold canopy with the name on it.
  k.win('z', -0.42, y0 + 0.08, D / 2, 0.5, 0.36, { bars: 2, sill: false, frame: '#efe8fb' });
  for (const x of [0.22, 0.42]) k.box('#4a6fb5', 0.18, 0.43, 0.05, x, y0, D / 2 + 0.012, { shadow: false }).userData.win = true;
  k.box('#ffffff', 0.44, 0.03, 0.05, 0.32, y0 + 0.44, D / 2 + 0.012, { shadow: false });
  k.box('#ffc94a', 0.78, 0.16, 0.34, 0.32, y0 + 0.5, D / 2 + 0.14, { r: 0.03 });
  for (const x of [-0.02, 0.66]) k.cyl('#ffffff', 0.022, 0.022, 0.5, 8, x, y0, D / 2 + 0.26);
  const n = k.add(letters(name.toUpperCase().slice(0, 14), 0.72, 0.12, { color: '#3a2163', font: 96 }));
  n.position.set(0.32, y0 + 0.58, D / 2 + 0.318);
  k.box('#c43d5a', 0.42, 0.012, 0.3, 0.32, y0 + 0.012, D / 2 + 0.16, { shadow: false }); // red carpet
  // The terrace garden on the set-back, and a flag.
  const ty = y0 + 3 * F + 0.03;
  for (const [x, z] of [[-0.45, 0.6], [-0.15, 0.6], [0.2, 0.6], [0.55, 0.55], [0.6, 0.2], [0.6, -0.15], [0.6, -0.5]]) k.blob(x > 0.5 ? '#5bb56c' : '#4aa35c', 0.1, x, ty + 0.07, z, x * 9, {});
  k.cyl('#ff7fa8', 0.001, 0.2, 0.1, 10, 0.34, ty + 0.3, 0.36); k.rod('#ffffff', [0.34, ty, 0.36], [0.34, ty + 0.32, 0.36], 0.01);
  const roof = y0 + 4 * F + 0.02;
  k.rod(INK, [-0.55, roof, -0.5], [-0.55, roof + 0.72, -0.5], 0.014); k.ball('#ffd23f', 0.03, -0.55, roof + 0.73, -0.5);
  const flag = k.add(fxOn(new THREE.Mesh(flagGeo(0.4, 0.24), new THREE.MeshLambertMaterial({ color: '#ffc94a', side: THREE.DoubleSide })), 'flag'));
  flag.position.set(-0.54, roof + 0.56, -0.5); flag.castShadow = true;
  k.box('#d7cbe0', 0.3, 0.16, 0.24, -0.1, roof, -0.4, { tex: 'metal' });
  const st = k.shape(starGeo(0.24, 0.06), '#ffc94a', -0.05, roof + 0.3, 0.12); st.rotation.y = Math.PI / 4;
  planter(k, -0.44, D / 2 + 0.14, 0.6);
  return k.done(roof + 0.72, climate);
}
/** A flag with enough folds in it to wave (the scene moves its vertices). */
function flagGeo(w: number, h: number): THREE.BufferGeometry { return new THREE.PlaneGeometry(w, h, 8, 1).translate(w / 2, 0, 0); }

/** The outside-broadcast truck: a cab, a box full of screens, a mast and a dish. */
function truck(climate: Climate): THREE.Group {
  const k = new Kit();
  k.add(groundShade(1.9, 0.9));
  k.box('#cdc3dc', 1.92, 0.035, 0.94, 0, 0, 0, { shadow: false, tex: 'asphalt' });
  for (const z of [-0.42, 0.42]) k.box('#ffffff', 1.8, 0.006, 0.03, 0, 0.034, z, { shadow: false });
  k.box('#2a2438', 1.5, 0.08, 0.5, 0, 0.12, 0);
  k.box('#ffffff', 1.12, 0.6, 0.62, -0.26, 0.18, 0, { r: 0.05, tex: 'metal' });
  k.box('#42cf8d', 1.13, 0.13, 0.63, -0.26, 0.26, 0, { shadow: false, r: 0.02 }); k.box('#2a9d68', 1.13, 0.03, 0.632, -0.26, 0.41, 0, { shadow: false });
  k.box('#ffffff', 0.44, 0.4, 0.58, 0.58, 0.16, 0, { r: 0.1 }); k.box('#42cf8d', 0.45, 0.08, 0.59, 0.58, 0.26, 0, { shadow: false, r: 0.03 });
  const glass = k.box('#4a6fb5', 0.03, 0.17, 0.46, 0.79, 0.36, 0, { shadow: false }); glass.userData.win = true;
  k.box('#4a6fb5', 0.2, 0.15, 0.02, 0.6, 0.36, 0.29, { shadow: false }).userData.win = true;
  for (const z of [-0.2, 0.2]) k.ball('#fff3b0', 0.035, 0.81, 0.24, z, { shadow: false });
  const live = k.add(letters('● LIVE', 0.62, 0.17, { color: '#e23b55', font: 90 })); live.position.set(-0.26, 0.6, 0.318);
  for (const x of [-0.62, -0.4, 0.52]) for (const z of [-0.29, 0.29]) wheel(k, x, 0.13, z, 0.115);
  k.box('#d5d9e6', 0.3, 0.07, 0.3, 0.02, 0.78, 0, { tex: 'metal' });
  k.cyl('#aab0c4', 0.03, 0.04, 0.5, 8, -0.52, 0.78, 0);
  k.add(dish(0.3)).position.set(-0.52, 1.3, 0);
  k.box(INK, 0.2, 0.18, 0.2, 0.84, 0.035, 0.33); k.rod('#e23b55', [0.75, 0.06, 0.35], [0.3, 0.05, 0.36], 0.014);
  return k.done(1.85, climate);
}

/** The licensing office: a small temple of paperwork, with columns and a wax seal. */
function licensing(climate: Climate): THREE.Group {
  const k = new Kit();
  const W = 1.44, D = 1.16, y0 = 0.06;
  k.apron(2, 2, '#efe5cc');
  for (let i = 0; i < 3; i++) k.box('#e3d3b1', W + 0.36 - i * 0.1, 0.06, D + 0.52 - i * 0.14, 0, y0 + i * 0.06, 0.06, { tex: 'paving', r: 0.012 });
  const b = y0 + 0.18, H = 0.86;
  k.box('#fdeecb', W, H, D - 0.1, 0, b, -0.08, { tex: 'plaster', r: 0.015 });
  for (const x of [-0.62, -0.22, 0.22, 0.62]) {
    k.box('#fffaf0', 0.18, 0.05, 0.18, x, b, D / 2 + 0.12); k.cyl('#fffaf0', 0.058, 0.07, H - 0.1, 14, x, b + 0.05, D / 2 + 0.12); k.box('#fffaf0', 0.18, 0.05, 0.18, x, b + H - 0.05, D / 2 + 0.12);
  }
  k.box('#f3dca0', W + 0.2, 0.13, D + 0.36, 0, b + H, 0.04, { r: 0.02 });
  const ped = k.shape(prism(W + 0.16, 0.4, D + 0.3), '#fdeecb', 0, b + H + 0.13, 0.04, { tex: 'plaster' }); ped.castShadow = true;
  // Its ridge runs front to back, so the slopes are built turned.
  const roof = new Kit(); roofPair(roof, W + 0.16, 0.4, D + 0.42, b + H + 0.13, '#dc9a2b', 0.1); roof.g.rotation.y = Math.PI / 2; roof.g.position.z = 0.04; k.add(roof.g);
  k.box('#8a5a3a', 0.34, 0.6, 0.05, 0, b, D / 2 - 0.12, { shadow: false, tex: 'wood' }); k.ball('#ffd23f', 0.022, 0.09, b + 0.3, D / 2 - 0.08, { shadow: false });
  for (const x of [-0.42, 0.42]) k.win('z', x, b + 0.24, D / 2 - 0.13, 0.2, 0.36, { cross: true });
  for (const z of [-0.36, 0.12]) k.win('x', z, b + 0.24, W / 2, 0.24, 0.38, { cross: true });
  const seal = k.cyl('#e23b55', 0.13, 0.13, 0.05, 16, 0, 0, 0); seal.rotation.x = Math.PI / 2; seal.position.set(0, b + H + 0.3, D / 2 + 0.2);
  k.shape(starGeo(0.07, 0.02), '#ffd9a0', 0, b + H + 0.3, D / 2 + 0.235, { shadow: false });
  for (const x of [-0.86, 0.86]) { k.cyl('#d98a5c', 0.09, 0.065, 0.16, 12, x, 0.06, 0.82); k.blob('#4aa35c', 0.13, x, 0.31, 0.82, x * 4); }
  return k.done(b + H + 0.62, climate);
}

const GREENS: Record<Climate, string[]> = {
  spring: ['#6cc46a', '#83d17a', '#ff9fc9', '#ffb9d9'],
  summer: ['#3f9f57', '#4fb166', '#66bf66', '#7cc75e'],
  fall: ['#e2762e', '#f0a02f', '#d0502f', '#e9bd3c'],
  winter: ['#4d8f6a', '#5a9b75', '#4d8f6a', '#5a9b75'],
};
export function treeMesh(seed: number, climate: Climate, kind?: 'round' | 'pine' | 'palm'): THREE.Group {
  const k = new Kit();
  const r = (n: number) => { const v = Math.sin(seed * 12.9898 + n * 78.233) * 43758.5453; return v - Math.floor(v); };
  const what = kind ?? (r(1) < 0.36 ? 'pine' : 'round');
  const tint = GREENS[climate];
  const crown = new Kit();
  k.add(groundShade(what === 'palm' ? 0.4 : 0.62, what === 'palm' ? 0.4 : 0.62, 0.34));
  if (what === 'pine') {
    k.cyl('#7d5236', 0.05, 0.075, 0.26, 7, 0, 0, 0, { tex: 'wood' });
    const c = climate === 'winter' ? ['#3b7f5d', '#458b67'] : ['#2f8656', '#3d9863'];
    for (let i = 0; i < 4; i++) crown.cyl(c[i % 2], 0.02 + (3 - i) * 0.035, 0.36 - i * 0.075, 0.34, 9, 0, 0.18 + i * 0.22, 0, { tex: 'leaf' }).rotation.y = i;
  } else if (what === 'palm') {
    let p: [number, number, number] = [0, 0, 0];
    for (let i = 0; i < 6; i++) { const q: [number, number, number] = [Math.sin((i + 1) * 0.16) * 0.26, (i + 1) * 0.23, 0]; k.rod(i % 2 ? '#a5784f' : '#96693f', p, q, 0.05 - i * 0.004, { tex: 'wood' }); p = q; }
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2, g = new THREE.PlaneGeometry(0.62, 0.16, 5, 2);
      const v = g.getAttribute('position');
      for (let j = 0; j < v.count; j++) { const u = v.getX(j) / 0.62 + 0.5, w = v.getY(j) * Math.sin(Math.PI * Math.min(1, u * 0.9 + 0.12)); v.setXYZ(j, u * 0.6, 0.16 * Math.sin(u * 2.1) - 0.42 * u * u - Math.abs(w) * 0.5, w); }
      const both = new THREE.BufferGeometry().copy(g); both.computeVertexNormals();
      const leaf = crown.shape(both, i % 2 ? '#3f9f57' : '#57b064', p[0], p[1], p[2]); leaf.rotation.y = a;
      const under = crown.shape(g.clone().scale(1, 1, -1), '#2f8248', p[0], p[1] - 0.004, p[2]); (under.geometry as THREE.BufferGeometry).computeVertexNormals(); under.rotation.y = a;
    }
    crown.ball('#8a5a3a', 0.05, p[0] + 0.05, p[1] - 0.05, 0.03); crown.ball('#8a5a3a', 0.045, p[0] - 0.05, p[1] - 0.06, 0.02);
  } else {
    k.cyl('#7d5236', 0.045, 0.085, 0.46, 7, 0, 0, 0, { tex: 'wood' });
    k.rod('#7d5236', [0, 0.3, 0], [0.16, 0.52, 0.04], 0.025); k.rod('#7d5236', [0, 0.32, 0], [-0.15, 0.5, 0.05], 0.022);
    const base = Math.floor(r(2) * 2) + (climate === 'spring' && r(6) < 0.45 ? 2 : climate === 'fall' ? Math.floor(r(6) * 3) : 0);
    const c = (i: number) => tint[Math.min(3, base + (i % 2))];
    crown.blob(c(0), 0.31, 0, 0.72, 0, seed); crown.blob(c(1), 0.23, 0.2, 0.84, 0.08, seed + 2); crown.blob(c(0), 0.22, -0.2, 0.64, 0.1, seed + 4); crown.blob(c(1), 0.2, 0.02, 0.98, -0.04, seed + 6); crown.blob(c(1), 0.17, 0.06, 0.6, 0.22, seed + 8);
  }
  fxOn(crown.g, 'sway', { phase: r(3) * 6 });
  k.add(crown.g);
  k.g.scale.setScalar(0.92 + r(4) * 0.34);
  k.g.rotation.y = r(5) * Math.PI * 2;
  return k.done(what === 'palm' ? 1.6 : 1.1, climate);
}

function fountain(climate: Climate): THREE.Group {
  const k = new Kit();
  k.add(groundShade(1.8, 1.8));
  k.cyl('#d3c8e2', 0.98, 1.0, 0.05, 32, 0, 0, 0, { tex: 'paving', shadow: false });
  k.shape(new THREE.TorusGeometry(0.8, 0.075, 8, 36).rotateX(Math.PI / 2), '#e8e0f3', 0, 0.2, 0); k.cyl('#c8bcda', 0.8, 0.84, 0.16, 32, 0, 0.04, 0, { tex: 'paving' });
  const water = k.add(fxOn(new THREE.Mesh(new THREE.CircleGeometry(0.76, 32).rotateX(-Math.PI / 2), climate === 'winter' ? new THREE.MeshStandardMaterial({ color: '#cfeaff', roughness: 0.2 }) : new THREE.MeshStandardMaterial({ color: '#4cb9ec', roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.92 })), 'water'));
  water.position.y = 0.215; water.receiveShadow = true;
  k.cyl('#d9cfe8', 0.09, 0.17, 0.36, 14, 0, 0.2, 0); k.cyl('#e8e0f3', 0.4, 0.14, 0.1, 20, 0, 0.54, 0); k.cyl('#6cc9f3', 0.35, 0.35, 0.012, 20, 0, 0.64, 0, { shadow: false });
  k.cyl('#d9cfe8', 0.045, 0.07, 0.24, 10, 0, 0.64, 0);
  const st = k.shape(starGeo(0.17, 0.05), '#ffc94a', 0, 1.02, 0); st.rotation.y = Math.PI / 4;
  for (let i = 0; i < 16; i++) {
    const drop = k.add(fxOn(new THREE.Mesh(new THREE.IcosahedronGeometry(0.036, 1), GLOW('#d6f3ff')), 'jet', { phase: (i % 4) / 4 + i * 0.03, angle: Math.floor(i / 4) * (Math.PI / 2) + 0.4 }));
    if (climate === 'winter') drop.visible = false;
  }
  return k.done(1.2, climate);
}

function sign(name: string, climate: Climate): THREE.Group {
  const k = new Kit();
  k.add(groundShade(1.9, 0.5, 0.34));
  for (const x of [-0.66, 0.66]) { k.box('#cdbfdc', 0.2, 0.1, 0.2, x, 0, 0, { tex: 'brick' }); k.box(INK, 0.075, 0.5, 0.075, x, 0.06, 0); k.rod(INK, [x, 0.5, -0.03], [x, 0.05, -0.28], 0.018); }
  k.box('#4b3b78', 1.88, 0.62, 0.1, 0, 0.42, 0, { r: 0.05 });
  k.box('#ffc94a', 1.94, 0.05, 0.13, 0, 1.02, 0); k.box('#ffc94a', 1.94, 0.05, 0.13, 0, 0.4, 0);
  for (const s of [1, -1]) {
    const board = k.add(letters(name.toUpperCase().slice(0, 14), 1.68, 0.44, { back: '#fff1c4', color: '#3a2163', font: 74, lit: true, edge: '#ef5a6f' }));
    board.position.set(0, 0.73, s * 0.056); board.rotation.y = s === 1 ? 0 : Math.PI;
  }
  for (let i = 0; i < 11; i++) for (const y of [1.045, 0.425]) {
    const bulb = k.add(fxOn(new THREE.Mesh(new THREE.IcosahedronGeometry(0.033, 1), BULB_OFF()), 'bulb', { i: y > 1 ? i : 21 - i }));
    bulb.position.set(-0.85 + i * 0.17, y, 0.075);
  }
  const st = k.shape(starGeo(0.17, 0.05), '#ef5a6f', 0, 1.22, 0); st.castShadow = true;
  for (let i = 0; i < 5; i++) k.blob(i % 2 ? '#5bb56c' : '#4aa35c', 0.12, -0.6 + i * 0.3, 0.09, 0.2, i);
  return k.done(1.35, climate);
}

/** One building. Its height is in `userData.top`. `no` numbers the sound stages. */
export function buildingMesh(b: Pick<Building, 'kind' | 'level'> & { x?: number; y?: number }, stationName: string, climate: Climate = 'summer', no = 1): THREE.Group {
  const lv = b.level ?? 1;
  switch (b.kind) {
    case 'writers': return writers(lv, climate);
    case 'stage': return stage(lv, no, climate);
    case 'post': return post(lv, climate);
    case 'tower': return tower(climate);
    case 'office': return office(stationName, climate);
    case 'truck': return truck(climate);
    case 'licensing': return licensing(climate);
    case 'tree': return treeMesh((b.x ?? 0) * 31 + (b.y ?? 0) * 17 + 1, climate);
    case 'fountain': return fountain(climate);
    case 'sign': return sign(stationName, climate);
    default: { const k = new Kit(); k.box(buildingDef(b.kind).color, 0.8, 0.8, 0.8); return k.done(1, climate); }
  }
}

/** A film reel: one production. */
export function reelMesh(color: string): THREE.Group {
  const g = new THREE.Group();
  const k = new Kit();
  const disc = new THREE.Shape(); disc.absarc(0, 0, 0.23, 0, Math.PI * 2, false);
  for (let i = 0; i < 5; i++) { const h = new THREE.Path(); h.absarc(Math.cos(i * 1.2566) * 0.135, Math.sin(i * 1.2566) * 0.135, 0.05, 0, Math.PI * 2, true); disc.holes.push(h); }
  for (const z of [-0.075, 0.045]) k.shape(new THREE.ExtrudeGeometry(disc, { depth: 0.03, bevelEnabled: false, curveSegments: 14 }), color, 0, 0, z);
  const film = k.cyl('#2f2745', 0.185, 0.185, 0.085, 22, 0, 0, 0); film.position.set(0, 0, 0); film.rotation.x = Math.PI / 2;
  const hub = k.cyl('#ffffff', 0.05, 0.05, 0.17, 12, 0, 0, 0); hub.position.set(0, 0, 0); hub.rotation.x = Math.PI / 2;
  const tail = k.box('#2f2745', 0.2, 0.012, 0.08, 0.17, 0, 0); tail.position.set(0.2, -0.2, 0); tail.rotation.z = -0.35;
  bake(k.g, 'summer', false);
  k.g.name = 'spin';
  g.add(k.g);
  return g;
}

const SKIN = ['#f3c9a8', '#e0a878', '#b9794f', '#8a5a3a', '#ffd9bf'];
const HAIR = ['#3b2a35', '#7a4d2f', '#e8bf52', '#c04a3c', '#2b2540', '#d8dbe6'];
export type WalkerRole = 'writer' | 'crew' | 'talent';
/** A little person in their card colour. Arms and legs swing; each trade carries its own things. */
export function walkerMesh(color: string, seed: number, role: WalkerRole = 'crew'): THREE.Group {
  const g = new THREE.Group();
  g.add(groundShade(0.13, 0.13, 0.5));
  const limb = (name: string, c: string, x: number, y: number, len: number, w: number, foot: string) => {
    const k = new Kit();
    k.box(c, w, len, w, 0, -len, 0, { r: 0.012 }); k.box(foot, w * 1.05, w * 0.8, w * (name.startsWith('leg') ? 1.6 : 1.05), 0, -len - w * 0.3, name.startsWith('leg') ? w * 0.25 : 0, { r: 0.01 });
    bake(k.g, 'summer', false);
    k.g.position.set(x, y, 0); k.g.name = name; g.add(k.g); return k.g;
  };
  const skin = SKIN[seed % SKIN.length], hair = HAIR[(seed * 7) % HAIR.length];
  const trousers = ['#3b3a63', '#5a4a3c', '#46536e', '#2f2c44'][seed % 4];
  limb('legL', trousers, -0.034, 0.125, 0.095, 0.045, '#2a2438'); limb('legR', trousers, 0.034, 0.125, 0.095, 0.045, '#2a2438');
  limb('armL', color, -0.083, 0.255, 0.1, 0.034, skin); const right = limb('armR', color, 0.083, 0.255, 0.1, 0.034, skin);
  const k = new Kit();
  k.box(color, 0.135, 0.16, 0.09, 0, 0.12, 0, { r: 0.035 });
  k.cyl(skin, 0.022, 0.022, 0.03, 8, 0, 0.275, 0, { shadow: false });
  k.ball(skin, 0.067, 0, 0.345, 0);
  const cap = k.shape(new THREE.SphereGeometry(0.075, 12, 6, 0, Math.PI * 2, 0, Math.PI / 1.95), role === 'crew' && seed % 2 ? '#ef5a6f' : hair, 0, 0.35, -0.007); cap.rotation.x = -0.28;
  if (role === 'crew' && seed % 2) k.box('#ef5a6f', 0.08, 0.012, 0.06, 0, 0.372, 0.075, { shadow: false }); // a cap
  if (role !== 'crew' && seed % 2) { k.ball(hair, 0.045, 0, 0.32, -0.065); k.box(hair, 0.11, 0.09, 0.03, 0, 0.25, -0.055, { r: 0.015 }); }
  for (const x of [-0.024, 0.024]) k.ball(role === 'talent' ? '#2a2438' : '#332a4d', role === 'talent' ? 0.02 : 0.0095, x, 0.35, 0.062, { shadow: false });
  if (role === 'talent') { k.box('#ffd23f', 0.05, 0.02, 0.02, 0, 0.262, 0.046, { shadow: false }); k.box('#2a2438', 0.05, 0.007, 0.01, 0, 0.355, 0.066, { shadow: false }); }
  bake(k.g, 'summer', false);
  g.add(k.g);
  // What they carry: a clipboard, a camera, or an autograph pen and a coffee.
  const p = new Kit();
  if (role === 'writer') { p.box('#ffffff', 0.075, 0.1, 0.012, 0.01, -0.15, 0.03, { shadow: false }); p.box('#a9764f', 0.08, 0.105, 0.008, 0.01, -0.152, 0.02, { shadow: false }); }
  else if (role === 'crew') { p.box('#2f2745', 0.05, 0.06, 0.12, 0, -0.15, 0.03); const l = p.cyl('#8f95ad', 0.022, 0.018, 0.04, 8, 0, 0, 0); l.rotation.x = Math.PI / 2; l.position.set(0, -0.12, 0.11); }
  else p.cyl('#ffffff', 0.02, 0.016, 0.05, 8, 0, -0.13, 0.025, { shadow: false });
  bake(p.g, 'summer', false);
  right.add(p.g);
  return g;
}

const CAR_COLORS = ['#ef5a6f', '#42cf8d', '#5fb4f5', '#ffc629', '#a884ea', '#f4f1fa'];
export type CarKind = 'car' | 'taxi' | 'bus' | 'van' | 'cart';
/** Something on wheels, pointing along +x. */
export function carMesh(seed: number, kind: CarKind = 'car'): THREE.Group {
  const k = new Kit();
  const paint = kind === 'taxi' ? '#ffc629' : kind === 'bus' ? '#ef5a6f' : kind === 'van' ? '#ffffff' : CAR_COLORS[seed % CAR_COLORS.length];
  const L = kind === 'bus' ? 1.5 : kind === 'van' ? 1.0 : kind === 'cart' ? 0.5 : 0.84, W = kind === 'cart' ? 0.3 : 0.42;
  const glass = (sx: number, sy: number, sz: number, x: number, y: number, z = 0) => { k.box('#4a6fb5', sx, sy, sz, x, y, z, { shadow: false, r: 0.02 }).userData.win = true; };
  k.add(groundShade(L, W, 0.5));
  if (kind === 'cart') {
    k.box('#ffffff', L, 0.09, W, 0, 0.08, 0, { r: 0.03 }); k.box('#ffffff', 0.12, 0.13, W * 0.9, 0.18, 0.12, 0, { r: 0.04 }); k.box('#6d4a94', 0.13, 0.07, W * 0.85, -0.06, 0.17, 0); k.box('#6d4a94', 0.04, 0.14, W * 0.85, -0.13, 0.2, 0);
    for (const x of [-0.2, 0.17]) for (const z of [-0.12, 0.12]) k.rod('#d5d9e6', [x, 0.15, z], [x * 0.9, 0.46, z], 0.009);
    awningTop(k, 0.46, 0.34);
  } else if (kind === 'bus') {
    k.box(paint, L, 0.52, W + 0.06, 0, 0.08, 0, { r: 0.06 }); k.box('#ffffff', L - 0.1, 0.03, W, 0, 0.6, 0, { r: 0.02 }); k.box('#fff1c4', L + 0.005, 0.05, W + 0.066, 0, 0.27, 0, { shadow: false });
    for (let i = 0; i < 5; i++) for (const z of [-1, 1]) glass(0.21, 0.17, 0.02, -0.56 + i * 0.27, 0.36, z * (W / 2 + 0.03));
    glass(0.02, 0.24, 0.38, L / 2, 0.3);
  } else if (kind === 'van') {
    k.box(paint, L, 0.42, W, 0, 0.08, 0, { r: 0.06 }); k.box('#a884ea', L + 0.004, 0.09, W + 0.005, 0, 0.17, 0, { shadow: false, r: 0.02 });
    glass(0.02, 0.16, 0.34, L / 2, 0.29); glass(0.2, 0.14, W + 0.012, 0.32, 0.3);
    k.cyl('#aab0c4', 0.02, 0.025, 0.12, 8, -0.2, 0.49, 0);
    const d = dish(0.16); delete d.userData.fx; k.add(d).position.set(-0.2, 0.62, 0);
  } else {
    k.box(paint, L, 0.16, W, 0, 0.08, 0, { r: 0.06 }); k.box(paint, L * 0.52, 0.17, W * 0.88, -0.05, 0.22, 0, { r: 0.07 });
    glass(L * 0.42, 0.1, W * 0.9, -0.05, 0.25); glass(L * 0.545, 0.1, W * 0.74, -0.05, 0.25);
    if (kind === 'taxi') { k.box('#fff1c4', 0.13, 0.055, 0.1, -0.05, 0.39, 0); for (let i = 0; i < 7; i++) k.box('#2a2438', 0.05, 0.03, W + 0.006, -0.33 + i * 0.11, 0.17, 0, { shadow: false }); }
  }
  if (kind !== 'cart') for (const z of [-0.13, 0.13]) { k.ball('#fff3c4', 0.034, L / 2 - 0.004, 0.17, z, { shadow: false }); k.box('#e23b55', 0.02, 0.05, 0.07, -L / 2, 0.15, z, { shadow: false }); }
  const wr = kind === 'cart' ? 0.055 : 0.085, wx = kind === 'bus' ? 0.5 : L / 2 - 0.17;
  for (const x of [-wx, wx]) for (const z of [-1, 1]) wheel(k, x, wr, z * (W / 2 - 0.01), wr, 0.06);
  return k.done(0.6);
}
function awningTop(k: Kit, y: number, w: number) { for (let i = 0; i < 6; i++) k.box(i % 2 ? '#ffffff' : '#ef5a6f', 0.085, 0.02, w, -0.212 + i * 0.085, y, 0); }

/** A street lamp; its glow and the pool of light under it brighten after dark. */
export function lampMesh(): THREE.Group {
  const k = new Kit();
  k.cyl(INK, 0.045, 0.06, 0.08, 10, 0, 0, 0); k.cyl(INK, 0.02, 0.028, 0.95, 8, 0, 0.06, 0);
  k.rod(INK, [0, 1.0, 0], [0, 1.08, -0.1], 0.016); k.rod(INK, [0, 1.08, -0.1], [0, 1.05, -0.24], 0.016);
  k.cyl(INK, 0.03, 0.085, 0.05, 12, 0, 1.0, -0.24);
  bake(k.g);
  const bulb = k.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.055, 1), GLOW('#fff0b8'))); bulb.position.set(0, 0.985, -0.24);
  const glow = k.add(glowSprite('#ffd98a', 0.75)); glow.position.copy(bulb.position); glow.name = 'lampGlow';
  const pool = k.add(new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffc870', map: (glow.material as THREE.SpriteMaterial).map, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })));
  pool.position.set(0, 0.03, -0.24); pool.name = 'lampPool';
  return k.g;
}

/** The studio gate: art-deco pillars, an arch with the station's name, a guard's booth and a barrier. */
export function gateMesh(name: string, climate: Climate): THREE.Group {
  const k = new Kit();
  for (const x of [-1.05, 1.05]) {
    k.box('#e8d9bb', 0.44, 0.16, 0.44, x, 0, 0, { tex: 'paving' }); k.box('#fdeecb', 0.34, 1.35, 0.34, x, 0.12, 0, { tex: 'plaster' });
    for (const d of [-0.09, 0, 0.09]) k.box('#ffc94a', 0.03, 1.1, 0.02, x + d, 0.24, 0.17, { shadow: false });
    k.box('#5d4aa8', 0.42, 0.08, 0.42, x, 1.45, 0); k.box('#5d4aa8', 0.28, 0.1, 0.28, x, 1.53, 0); k.ball('#ffc94a', 0.1, x, 1.72, 0);
  }
  const arch = new THREE.Shape();
  arch.moveTo(-1.2, 0); arch.lineTo(1.2, 0); arch.lineTo(1.2, 0.2); arch.quadraticCurveTo(0, 0.72, -1.2, 0.2); arch.closePath();
  k.shape(new THREE.ExtrudeGeometry(arch, { depth: 0.16, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.02, bevelSegments: 1, curveSegments: 18 }), '#5d4aa8', 0, 1.34, -0.08);
  const n = k.add(letters(name.toUpperCase().slice(0, 16), 1.7, 0.26, { color: '#ffe39a', font: 92 })); n.position.set(0, 1.55, 0.105);
  const st = k.shape(starGeo(0.2, 0.07), '#ffc94a', 0, 2.0, 0); st.castShadow = true;
  // The booth and its striped barrier, raised for friends.
  k.box('#fdeecb', 0.4, 0.62, 0.4, 1.62, 0, 0, { tex: 'siding' }); k.win('z', 1.62, 0.28, 0.2, 0.24, 0.2); k.win('x', 0, 0.28, 1.82, 0.24, 0.2);
  k.box('#5d4aa8', 0.54, 0.06, 0.54, 1.62, 0.62, 0); k.cyl('#5d4aa8', 0.02, 0.3, 0.16, 4, 1.62, 0.68, 0).rotation.y = Math.PI / 4;
  const bar = new Kit();
  for (let i = 0; i < 8; i++) bar.box(i % 2 ? '#ffffff' : '#e23b55', 0.2, 0.045, 0.03, -0.1 - i * 0.2, -0.02, 0);
  bake(bar.g, 'summer', false); fxOn(bar.g, 'barrier'); bar.g.position.set(0.84, 0.5, 0.24); k.add(bar.g);
  k.box(INK, 0.08, 0.52, 0.08, 0.84, 0, 0.24);
  return k.done(2.2, climate);
}

export interface LotCard {
  id: string;
  /** A written script, a filmed show waiting for post, or a finished show waiting to be released. */
  kind: 'script' | 'shot' | 'show';
  hostId: string | null;
  /** Buildings the card can be dropped on to take its next step. */
  targets: string[];
  title: string; icon: string; color: string; note: string;
}

function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

/** The face of a card: a script page (cream) or a finished programme (dark, with its grade). */
function cardFace(card: LotCard): THREE.CanvasTexture {
  const W = 256, H = 356;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const c = canvas.getContext('2d')!;
  const script = card.kind === 'script';
  const shot = card.kind === 'shot';
  c.fillStyle = script ? '#fff8e6' : shot ? '#dff4ff' : '#2b1750';
  roundRect(c, 0, 0, W, H, 26); c.fill();
  c.save(); roundRect(c, 0, 0, W, H, 26); c.clip();
  c.fillStyle = card.color; c.fillRect(0, 0, W, 150);
  c.fillStyle = 'rgba(255,255,255,0.18)'; c.fillRect(0, 0, W, 44);
  c.restore();
  c.lineWidth = 10; c.strokeStyle = script ? '#3b2a55' : shot ? '#1c6f9c' : '#ffd23f';
  roundRect(c, 5, 5, W - 10, H - 10, 22); c.stroke();
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillStyle = '#2b1750'; c.font = '900 22px Figtree, system-ui, sans-serif';
  c.fillText(script ? 'SCRIPT' : shot ? 'FILMED' : 'READY TO AIR', W / 2, 26);
  c.font = '84px system-ui, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  c.fillText(card.icon, W / 2, 100);
  // Title, on up to three lines.
  c.fillStyle = script || shot ? '#2b1750' : '#ffffff'; c.font = '900 30px Figtree, system-ui, sans-serif';
  const words = card.title.split(' ');
  const lines: string[] = [];
  for (const w of words) {
    const last = lines[lines.length - 1];
    if (last !== undefined && c.measureText(`${last} ${w}`).width < W - 40) lines[lines.length - 1] = `${last} ${w}`;
    else lines.push(w);
  }
  lines.slice(0, 3).forEach((l, i) => c.fillText(l, W / 2, 190 + i * 34, W - 30));
  if (script || shot) {
    c.fillStyle = '#e09a00'; c.font = '900 40px system-ui, sans-serif';
    c.fillText(card.note, W / 2, 314);
  } else {
    c.fillStyle = '#ffd23f'; c.beginPath(); c.arc(W / 2, 306, 34, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#2b1750'; c.font = '900 34px Figtree, system-ui, sans-serif';
    c.fillText(card.note, W / 2, 308);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** A standing card: a finished script waiting to be shot, or a programme waiting for a slot. */
export function cardMesh(card: LotCard): THREE.Group {
  const g = new THREE.Group();
  const face = new THREE.MeshBasicMaterial({ map: cardFace(card) });
  const edge = M(card.kind === 'script' ? '#3b2a55' : card.kind === 'shot' ? '#1c6f9c' : '#ffd23f');
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.86, 0.05), [edge, edge, edge, edge, face, face]);
  body.castShadow = true;
  body.name = 'cardBody';
  g.add(body);
  return g;
}
