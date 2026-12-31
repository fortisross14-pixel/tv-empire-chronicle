import * as THREE from 'three';
import type { Building, BuildingKind } from '../../engine';
import { buildingDef, footprint } from '../../engine';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { BULB_OFF, BULB_ON, GLOW, M, WIN_OFF, WIN_ON, buildingMesh, carMesh, cardMesh, forgetShared, gateMesh, isShared, lampMesh, reelMesh, walkerMesh, type CarKind, type Climate, type LotCard, type WalkerRole } from './lotModels';
import { glowTexture, isSharedMap, leafTexture, setEnvironment } from './lotKit';
import { BACK, BORDER, FRONT, GRASS, birdMesh, cloudMesh, dressingMesh, islandMesh, lawnTexture, planDressing, type Island, type OnAir } from './lotScenery';

export type { LotCard };

/** What the scene draws: the lot, its buildings, productions in flight, a placement ghost. */
export interface LotModel {
  w: number;
  h: number;
  stationName: string;
  buildings: Building[];
  /** Productions: which building they're in (null = waiting outside its next one). */
  projects: { id: string; buildingId: string | null; waitingAt: string | null; color: string }[];
  /** Finished things standing on the lot as cards: scripts to shoot, programmes to schedule. */
  cards: LotCard[];
  /** Free people strolling on the lot. */
  walkers: { id: string; color: string; role: WalkerRole }[];
  /** The time of year: leaves, grass, snow. */
  climate: Climate;
  /** What is on the air, for the big screen on the hill. */
  onAir: OnAir[];
  ghost: { kind: BuildingKind; x: number; y: number; rot: number; ok: boolean } | null;
  selectedId: string | null;
}

export interface LotLabel { id: string; x: number; y: number; visible: boolean; card?: LotCard['kind'] }

/** How long the lights stay up when a week goes on air. */
const NIGHT_MS = 2600;
const REDUCED = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const CAM_OFFSET = new THREE.Vector3(14, 16, 14);
const DAY = { sky: new THREE.Color('#fff4e6'), earth: new THREE.Color('#9d7fd8'), sun: new THREE.Color('#ffd9a0'), hemi: 1.7, power: 2.6, fill: 0.65 };
const DARK = { sky: new THREE.Color('#6d6be0'), earth: new THREE.Color('#3b2478'), sun: new THREE.Color('#8fa4ff'), hemi: 1.35, power: 0.9, fill: 0.35 };
const easeOutBack = (t: number) => { const c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

interface Entry { group: THREE.Group; key: string; fx: THREE.Object3D[]; wins: THREE.Mesh[]; anim: { kind: 'pop' | 'bounce'; t: number } | null; level: number }
interface Reel { mesh: THREE.Group; from: THREE.Vector3; to: THREE.Vector3; t: number; key: string }
interface Walker { mesh: THREE.Group; path: THREE.Vector3[]; speed: number; wait: number; phase: number; legs: THREE.Object3D[]; arms: THREE.Object3D[]; wave: number }
interface Vehicle { mesh: THREE.Group; wheels: THREE.Object3D[]; wait: number; dir: number; speed: number }
const limbsOf = (g: THREE.Group) => ({ legs: ['legL', 'legR'].map((n) => g.getObjectByName(n)!), arms: ['armL', 'armR'].map((n) => g.getObjectByName(n)!), wave: 0 });
interface Particle { mesh: THREE.Mesh; v: THREE.Vector3; gravity: number; life: number; t: number; grow: number; spin: number; opacity: number }

/**
 * The studio lot in 3D: a little island seen from a fixed corner, which you pan and zoom.
 * Buildings, production reels that fly between them, staff strolling about, traffic on the
 * road, weather for the time of year. When a week airs, night falls for a moment and the
 * whole lot lights up. Draws only while something moves, and pauses when the page is hidden.
 */
export class LotScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.OrthographicCamera;
  private sun: THREE.DirectionalLight;
  /** Where the camera wants to look and how close; the drawn camera eases toward these. */
  private target = new THREE.Vector3();
  private zoom = 1;
  private camTarget = new THREE.Vector3();
  private camZoom = 0.82;
  private minZoom = 0.6;
  private aspect = 1;
  private hemi: THREE.HemisphereLight;
  private fill: THREE.DirectionalLight;
  private envMap: THREE.Texture;
  private ground = new THREE.Group();
  private island: Island | null = null;
  private lawn: THREE.Mesh | null = null;
  private dressing: THREE.Group | null = null;
  /** Tiles with a film set or parked cars on them: walkers go around. */
  private propTiles = new Set<number>();
  private layoutKey = '';
  /** 0 by day, 1 in the dark; `nightUntil` is when the lights go down again. */
  private night = 0;
  private nightUntil = 0;
  private lit = false;
  private slow = 0;
  private light = false;
  private sunColor = DAY.sun.clone();
  private hillMat: THREE.MeshLambertMaterial | null = null;
  private weather: { points: THREE.Points; v: Float32Array } | null = null;
  private clouds: { mesh: THREE.Group; speed: number; at: number; depth: number }[] = [];
  private birds: { group: THREE.Group; wait: number; t: number } | null = null;
  private cart: Walker | null = null;
  private gridLines: THREE.Mesh | null = null;
  private buildingsGroup = new THREE.Group();
  private meshes = new Map<string, Entry>();
  private reels = new Map<string, Reel>();
  private walkers = new Map<string, Walker>();
  private cardsGroup = new THREE.Group();
  private cards = new Map<string, { mesh: THREE.Group; key: string; t: number; spot: THREE.Vector3 }>();
  /** A card being dragged by a finger or the mouse. */
  private cardDrag: { id: string; kind: LotCard['kind']; pointer: number; x: number; y: number; moved: boolean; at: THREE.Vector3; over: string | null } | null = null;
  private dropRings = new Map<string, THREE.Mesh>();
  private ghost: THREE.Group | null = null;
  private ghostKey = '';
  private selection: THREE.Mesh;
  private model: LotModel | null = null;
  private busy = new Set<string>();
  private started = false;
  private raf = 0;
  private last = 0;
  private hotUntil = 0;
  private labelKey = '';
  private pointers = new Map<number, { x: number; y: number }>();
  private dragStart: { x: number; y: number; target: THREE.Vector3; moved: boolean } | null = null;
  private pinch: { dist: number; zoom: number } | null = null;
  private waves: { mesh: THREE.Mesh; t: number }[] = [];
  private particles: Particle[] = [];
  private nextPuff = 0;
  private traffic: Vehicle[] = [];
  private puffGeo = new THREE.IcosahedronGeometry(1, 1);
  private bitGeo = new THREE.BoxGeometry(1, 1, 0.3);
  private onVisibility = () => { if (document.visibilityState === 'visible') this.kick(); };

  constructor(private canvas: HTMLCanvasElement, private handlers: {
    onTile: (x: number, y: number) => void;
    onBuilding: (id: string) => void;
    onCard: (kind: LotCard['kind'], id: string) => void;
    /** A card was dragged onto a building that takes it to its next step. */
    onCardDrop: (kind: LotCard['kind'], id: string, buildingId: string) => void;
    onLabels: (labels: LotLabel[]) => void;
  }) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    const pm = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.envMap = pm.fromScene(room, 0.035).texture;
    room.dispose(); pm.dispose();
    setEnvironment(this.envMap);
    // Late afternoon: a low gold sun, violet light in the shadows, a cool rim from behind.
    this.hemi = new THREE.HemisphereLight(DAY.sky, DAY.earth, DAY.hemi);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(DAY.sun, DAY.power);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.025;
    this.sun.shadow.radius = 2.5;
    this.scene.add(this.sun, this.sun.target);
    this.fill = new THREE.DirectionalLight(0xc4b0ff, 0.65);
    this.fill.position.set(10, 6, 2);
    this.scene.add(this.fill);
    this.scene.add(this.ground, this.buildingsGroup, this.cardsGroup);
    this.selection = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.7, 4, 1).rotateZ(Math.PI / 4), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthWrite: false }));
    this.selection.rotation.x = -Math.PI / 2;
    this.selection.visible = false;
    this.scene.add(this.selection);
    canvas.addEventListener('pointerdown', this.down);
    canvas.addEventListener('pointermove', this.moveP);
    canvas.addEventListener('pointerup', this.up);
    canvas.addEventListener('pointercancel', this.up);
    canvas.addEventListener('touchend', this.touchEnd, { passive: false });
    canvas.addEventListener('wheel', this.wheel, { passive: false });
    document.addEventListener('visibilitychange', this.onVisibility);
    this.resize();
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.canvas.removeEventListener('pointerdown', this.down);
    this.canvas.removeEventListener('pointermove', this.moveP);
    this.canvas.removeEventListener('pointerup', this.up);
    this.canvas.removeEventListener('pointercancel', this.up);
    this.canvas.removeEventListener('touchend', this.touchEnd);
    this.canvas.removeEventListener('wheel', this.wheel);
    this.free(this.scene);
    forgetShared();
    this.envMap.dispose();
    this.puffGeo.dispose(); this.bitGeo.dispose();
    this.renderer.dispose();
  }

  /** Release an object's geometry, and the materials that belong to it alone. */
  private free(root: THREE.Object3D) {
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose();
      if ((o as THREE.Sprite).isSprite) { (o as THREE.Sprite).material.dispose(); return; } // sprites share one shape
      if (m.geometry && m.geometry !== this.puffGeo && m.geometry !== this.bitGeo) m.geometry.dispose();
      const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
      for (const x of mats) if (!isShared(x)) { const map = (x as THREE.MeshBasicMaterial).map; if (map && !isSharedMap(map)) map.dispose(); x.dispose(); }
    });
  }

  // ---------- coordinates ----------
  private tileToWorld(x: number, y: number): THREE.Vector3 {
    const m = this.model!;
    return new THREE.Vector3(x - m.w / 2, 0, y - m.h / 2);
  }
  private centerOf(b: Pick<Building, 'kind' | 'x' | 'y' | 'rot'>): THREE.Vector3 {
    const f = footprint(b);
    return this.tileToWorld(f.x + f.w / 2, f.y + f.h / 2);
  }
  private worldToTile(p: THREE.Vector3): { x: number; y: number } {
    const m = this.model!;
    return { x: Math.floor(p.x + m.w / 2), y: Math.floor(p.z + m.h / 2) };
  }
  private topOf(id: string): number { return (this.meshes.get(id)?.group.userData.top as number | undefined) ?? 1.2; }

  resize() {
    const r = this.canvas.getBoundingClientRect();
    const w = Math.max(1, r.width);
    const h = Math.max(1, r.height);
    this.renderer.setSize(w, h, false);
    this.aspect = w / h;
    this.fitZoom();
    this.updateCamera();
    this.kick(400);
  }

  private span() { const m = this.model; return m ? Math.max(m.w, m.h) * 0.6 : 8; }

  /** The furthest zoom-out shows the whole island. */
  private fitZoom() {
    const m = this.model;
    if (!m) return;
    const across = (m.w + m.h + 2 * BORDER + FRONT + BACK) / Math.SQRT2;
    const needW = across / 2 + 0.6;
    const needH = across * 0.63 / 2 + 2.4;
    this.minZoom = Math.min(1, this.span() / Math.max(needH, needW / this.aspect));
    this.zoom = Math.max(this.zoom, this.minZoom);
  }

  private updateCamera() {
    const half = this.span() / this.camZoom;
    const c = this.camera;
    c.left = -half * this.aspect; c.right = half * this.aspect; c.top = half; c.bottom = -half;
    c.position.copy(this.camTarget).add(CAM_OFFSET);
    c.lookAt(this.camTarget);
    c.updateProjectionMatrix();
  }

  // ---------- input ----------
  private down = (e: PointerEvent) => {
    this.canvas.setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    // A finger on a card picks the card up instead of moving the map.
    if (this.pointers.size === 1 && this.model && !this.model.ghost) {
      const hit = this.cardAt(e.clientX, e.clientY);
      if (hit) { this.cardDrag = { ...hit, pointer: e.pointerId, x: e.clientX, y: e.clientY, moved: false, at: this.cards.get(hit.id)!.spot.clone(), over: null }; return; }
    }
    if (this.pointers.size === 1) this.dragStart = { x: e.clientX, y: e.clientY, target: this.target.clone(), moved: false };
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      this.pinch = { dist: Math.hypot(a.x - b.x, a.y - b.y), zoom: this.zoom };
    }
  };
  private moveP = (e: PointerEvent) => {
    if (!this.pointers.has(e.pointerId)) return;
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const cd = this.cardDrag;
    if (cd && cd.pointer === e.pointerId) {
      if (!cd.moved && Math.hypot(e.clientX - cd.x, e.clientY - cd.y) < 8) return;
      if (!cd.moved) { cd.moved = true; this.showDropRings(cd.id); }
      // The card follows the finger, floating a little above the ground.
      const ray = this.rayAt(e.clientX, e.clientY);
      const p = new THREE.Vector3();
      if (ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.5), p)) cd.at.copy(p);
      cd.over = this.dropTargetAt(cd.id, e.clientX, e.clientY);
      this.kick(300);
      return;
    }
    if (this.pinch && this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      this.setZoom(this.pinch.zoom * (Math.hypot(a.x - b.x, a.y - b.y) / this.pinch.dist), true);
      if (this.dragStart) this.dragStart.moved = true;
      return;
    }
    const d = this.dragStart;
    if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 8) return;
    d.moved = true;
    // Screen drag → ground movement along the camera's right and forward directions.
    const r = this.canvas.getBoundingClientRect();
    const worldPerPx = (this.camera.right - this.camera.left) / r.width;
    const right = new THREE.Vector3(1, 0, -1).normalize();
    const fwd = new THREE.Vector3(-1, 0, -1).normalize();
    const next = d.target.clone().addScaledVector(right, -dx * worldPerPx).addScaledVector(fwd, dy * worldPerPx * 1.59);
    const m = this.model;
    if (m) { next.x = THREE.MathUtils.clamp(next.x, -m.w / 2, m.w / 2); next.z = THREE.MathUtils.clamp(next.z, -m.h / 2, m.h / 2 + FRONT); }
    this.target.copy(next);
    this.camTarget.copy(next); // a finger drag follows the finger exactly
    this.updateCamera();
    this.kick();
  };
  private up = (e: PointerEvent) => {
    const cd = this.cardDrag;
    if (cd && cd.pointer === e.pointerId) {
      this.cardDrag = null;
      this.pointers.delete(e.pointerId);
      this.hideDropRings();
      if (e.type === 'pointercancel') { this.kick(500); return; }
      if (!cd.moved) this.handlers.onCard(cd.kind, cd.id);
      else if (cd.over) {
        const b = this.meshes.get(cd.over);
        if (b && !b.anim) b.anim = { kind: 'bounce', t: 0 };
        this.burst(cd.at, 10, ['#ffd23f', '#ffffff', '#5be3a1'], { speed: 1.5, up: 1.6, gravity: 4, life: 0.7, size: 0.07, bits: true });
        this.handlers.onCardDrop(cd.kind, cd.id, cd.over);
      }
      this.kick(700);
      return;
    }
    const d = this.dragStart;
    const tap = d && !d.moved && this.pointers.size === 1;
    this.pointers.delete(e.pointerId);
    if (this.pointers.size < 2) this.pinch = null;
    if (this.pointers.size === 0) this.dragStart = null;
    if (tap) this.pick(e.clientX, e.clientY);
  };
  /** Browsers follow a tap with a click; it would land on the sheet the tap just opened and close it. */
  private touchEnd = (e: TouchEvent) => { if (e.cancelable) e.preventDefault(); };
  private wheel = (e: WheelEvent) => { e.preventDefault(); this.setZoom(this.zoom * (e.deltaY < 0 ? 1.12 : 1 / 1.12)); };
  private setZoom(z: number, snap = false) {
    this.zoom = THREE.MathUtils.clamp(z, this.minZoom, 3);
    if (snap) { this.camZoom = this.zoom; this.updateCamera(); }
    this.kick(500);
  }
  zoomBy(f: number) { this.setZoom(this.zoom * f); }

  /** Pick a card up from outside the canvas (its label was pressed): the canvas takes over the finger. */
  grabCard(id: string, kind: LotCard['kind'], e: { pointerId: number; clientX: number; clientY: number }) {
    const have = this.cards.get(id);
    if (!have || this.cardDrag) return;
    try { this.canvas.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ }
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.cardDrag = { id, kind, pointer: e.pointerId, x: e.clientX, y: e.clientY, moved: false, at: have.spot.clone(), over: null };
  }

  private rayAt(cx: number, cy: number): THREE.Raycaster {
    const r = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    return ray;
  }
  private cardAt(cx: number, cy: number): { id: string; kind: LotCard['kind'] } | null {
    for (const h of this.rayAt(cx, cy).intersectObjects(this.cardsGroup.children, true)) {
      let o: THREE.Object3D | null = h.object;
      while (o && !o.userData.cardId) o = o.parent;
      if (o?.userData.cardId) return { id: o.userData.cardId, kind: o.userData.cardKind };
    }
    return null;
  }
  /**
   * The building a dragged card is over, judged on screen (what the player sees): the finger
   * is close to the building's body anywhere between its base and its roof.
   */
  private dropTargetAt(cardId: string, cx: number, cy: number): string | null {
    const m = this.model!;
    const r = this.canvas.getBoundingClientRect();
    const px = (v: THREE.Vector3) => { const p = v.clone().project(this.camera); return { x: r.left + (p.x + 1) / 2 * r.width, y: r.top + (1 - p.y) / 2 * r.height }; };
    const perUnit = r.width / (this.camera.right - this.camera.left);
    let best: { id: string; d: number } | null = null;
    for (const id of m.cards.find((c) => c.id === cardId)?.targets ?? []) {
      const b = m.buildings.find((x) => x.id === id);
      if (!b) continue;
      const f = footprint(b);
      const base = px(this.centerOf(b)), top = px(this.centerOf(b).setY(this.topOf(id)));
      // Distance from the finger to the line from the building's base to its top.
      const vx = top.x - base.x, vy = top.y - base.y;
      const k = THREE.MathUtils.clamp(((cx - base.x) * vx + (cy - base.y) * vy) / (vx * vx + vy * vy || 1), 0, 1);
      const d = Math.hypot(cx - (base.x + vx * k), cy - (base.y + vy * k));
      const reach = Math.max(54, (Math.max(f.w, f.h) / 2 + 0.7) * perUnit);
      if (d < reach && (!best || d < best.d)) best = { id, d };
    }
    return best?.id ?? null;
  }
  /** Glowing frames on the buildings a dragged card can go to. */
  private showDropRings(cardId: string) {
    const m = this.model!;
    for (const id of m.cards.find((c) => c.id === cardId)?.targets ?? []) {
      const b = m.buildings.find((x) => x.id === id);
      if (!b || this.dropRings.has(id)) continue;
      const f = footprint(b);
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.72, 4, 1).rotateZ(Math.PI / 4), new THREE.MeshBasicMaterial({ color: 0x5be3a1, transparent: true, opacity: 0.9, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.copy(this.centerOf(b)).setY(0.1);
      ring.userData.size = [f.w * 1.25, f.h * 1.25];
      this.scene.add(ring);
      this.dropRings.set(id, ring);
    }
  }
  private hideDropRings() {
    for (const ring of this.dropRings.values()) { this.scene.remove(ring); ring.geometry.dispose(); (ring.material as THREE.Material).dispose(); }
    this.dropRings.clear();
    for (const e of this.meshes.values()) if (!e.anim) e.group.scale.setScalar((e.group.userData.baseScale as number) ?? 1);
  }

  private pick(cx: number, cy: number) {
    if (!this.model) return;
    const ray = this.rayAt(cx, cy);
    if (!this.model.ghost) {
      const hits = ray.intersectObjects(this.buildingsGroup.children, true);
      for (const h of hits) {
        if (h.object.name === 'beamCone' || h.object.name === 'shade') continue;
        let o: THREE.Object3D | null = h.object;
        while (o && !o.userData.buildingId) o = o.parent;
        if (o?.userData.buildingId) return this.handlers.onBuilding(o.userData.buildingId);
      }
    }
    const p = new THREE.Vector3();
    if (ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), p)) {
      const t = this.worldToTile(p);
      if (t.x >= 0 && t.y >= 0 && t.x < this.model.w && t.y < this.model.h) this.handlers.onTile(t.x, t.y);
    }
  }

  // ---------- model ----------
  setModel(m: LotModel) {
    const sizeChanged = !this.model || this.model.w !== m.w || this.model.h !== m.h;
    const wasSelected = this.model?.selectedId;
    const newLook = !!this.model && (this.model.climate !== m.climate || this.model.stationName !== m.stationName);
    this.model = m;
    this.busy = new Set(m.projects.map((p) => p.buildingId).filter((x): x is string => !!x));
    if (sizeChanged || newLook) this.buildGround();
    if (sizeChanged) {
      this.fitZoom();
      if (!this.started) { this.target.set(-1.1, 0, -0.5); this.camTarget.copy(this.target); this.camZoom = this.zoom * 0.82; }
      this.updateCamera();
    }
    this.island?.screen.show(m.onAir);
    this.syncBuildings(newLook);
    this.syncLayout();
    this.syncGhost();
    this.syncReels();
    this.syncCards();
    this.syncWalkers();
    if (this.gridLines) this.gridLines.visible = !!m.ghost;
    if (this.dressing) this.dressing.visible = !m.ghost; // room to build
    const sel = m.selectedId ? m.buildings.find((b) => b.id === m.selectedId) : undefined;
    this.selection.visible = !!sel;
    if (sel) {
      const f = footprint(sel);
      this.selection.position.copy(this.centerOf(sel)).setY(0.09);
      this.selection.userData.size = [f.w * 1.14, f.h * 1.14];
      const e = this.meshes.get(sel.id);
      if (e && wasSelected !== sel.id && !e.anim) e.anim = { kind: 'bounce', t: 0 };
    }
    this.started = true;
    this.kick(700);
  }

  /** The island, the road and the sky around it: rebuilt when the lot grows or the season turns. */
  private buildGround() {
    const m = this.model!;
    this.free(this.ground);
    this.ground.clear();
    this.lawn = null; this.dressing = null; this.layoutKey = '';
    this.island = islandMesh(m.w, m.h, m.stationName, m.climate, gateMesh(m.stationName, m.climate), Array.from({ length: Math.max(4, Math.round(m.w / 4)) }, () => lampMesh()));
    this.ground.add(this.island.group);
    const hill = this.island.group.getObjectByName('hillLetters') as THREE.Mesh | undefined;
    this.hillMat = (hill?.material as THREE.MeshLambertMaterial | undefined) ?? null;
    // The tile grid shows only while placing a building.
    const px = 48, canvas = document.createElement('canvas');
    canvas.width = m.w * px; canvas.height = m.h * px;
    const c = canvas.getContext('2d')!;
    c.strokeStyle = 'rgba(255,255,255,0.6)'; c.lineWidth = 2;
    for (let x = 0; x <= m.w; x++) { c.beginPath(); c.moveTo(x * px, 0); c.lineTo(x * px, m.h * px); c.stroke(); }
    for (let y = 0; y <= m.h; y++) { c.beginPath(); c.moveTo(0, y * px); c.lineTo(m.w * px, y * px); c.stroke(); }
    this.gridLines = new THREE.Mesh(new THREE.PlaneGeometry(m.w, m.h).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, opacity: 0.6, depthWrite: false }));
    this.gridLines.position.y = 0.02; this.gridLines.visible = false;
    this.ground.add(this.gridLines);
    // Traffic: one lane each way, plus the news van parked by the kerb.
    const roadZ = this.island.roadZ;
    const van = carMesh(0, 'van');
    van.position.set(m.w / 2 - 1.4, -0.03, m.h / 2 + BORDER + 0.86);
    this.ground.add(van);
    this.traffic = [1, -1].map((dir) => ({ mesh: this.vehicle(dir), wheels: [], wait: 1 + Math.random() * 4, dir, speed: 2.4 }));
    for (const t of this.traffic) { t.mesh.visible = false; t.mesh.position.set(0, -0.03, roadZ + 0.34 * t.dir); this.ground.add(t.mesh); t.mesh.traverse((o) => { if (o.userData.fx === 'wheel') t.wheels.push(o); }); }
    // Sky: clouds below and around the island, a few birds, and the season's weather.
    this.clouds = [];
    const n = Math.round((m.w + m.h) / 5);
    for (let i = 0; i < n; i++) {
      const mesh = cloudMesh(i + 1), far = i % 3 === 0;
      mesh.scale.setScalar(far ? 0.9 : 1.15 + (i % 2) * 0.4);
      this.ground.add(mesh);
      this.clouds.push({ mesh, speed: 0.1 + (i % 4) * 0.05, at: (i / n) * 2 - 1, depth: far ? -1 : 1 });
    }
    const flock = new THREE.Group();
    for (let i = 0; i < 5; i++) { const b = birdMesh(); b.position.set(-Math.abs(i - 2) * 0.4, (i % 2) * 0.1, (i - 2) * 0.42); b.userData.phase = i * 1.3; flock.add(b); }
    flock.visible = false;
    this.ground.add(flock);
    this.birds = { group: flock, wait: 4, t: 0 };
    this.buildWeather();
    this.ambient(0, 0); // everything in its place, also when nothing is allowed to move
    // The sun: its shadow box covers the whole island.
    this.sunColor.set(m.climate === 'winter' ? '#ffeeda' : '#ffd9a0'); // winter light is paler
    this.setNight(this.night);
    const reach = Math.max(m.w, m.h) / 2 + 5;
    this.sun.position.set(-11, 12.5, 8.5);
    this.sun.target.position.set(0, 0, 0);
    Object.assign(this.sun.shadow.camera, { left: -reach, right: reach, top: reach * 0.8, bottom: -reach * 0.8, near: 0.1, far: 60 });
    this.sun.shadow.camera.updateProjectionMatrix();
  }

  private vehicle(dir: number): THREE.Group {
    const r = Math.random();
    const kind: CarKind = r < 0.5 ? 'car' : r < 0.72 ? 'taxi' : r < 0.88 ? 'bus' : 'van';
    const mesh = carMesh(Math.floor(Math.random() * 6), kind);
    mesh.rotation.y = dir === 1 ? 0 : Math.PI;
    return mesh;
  }

  /** Snow in winter, petals in spring, leaves in the fall; clear skies in summer. */
  private buildWeather() {
    const m = this.model!;
    this.weather = null;
    if (m.climate === 'summer' || REDUCED()) return;
    const snow = m.climate === 'winter';
    const n = Math.round(m.w * m.h * (snow ? 0.8 : 0.16));
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), v = new Float32Array(n);
    const tints = (snow ? ['#ffffff'] : m.climate === 'spring' ? ['#ffb9d9', '#ffffff', '#ff9fc9'] : GRASS.fall.flowers).map((x) => new THREE.Color(x));
    for (let i = 0; i < n; i++) {
      pos.set([(Math.random() - 0.5) * (m.w + 3), Math.random() * 6, (Math.random() - 0.5) * (m.h + 3)], i * 3);
      const t = tints[i % tints.length]; col.set([t.r, t.g, t.b], i * 3);
      v[i] = (snow ? 0.5 : 0.35) + Math.random() * 0.35;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const points = new THREE.Points(g, new THREE.PointsMaterial({ size: snow ? 5 : 7, sizeAttenuation: false, map: snow ? glowTexture() : leafTexture(), vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false }));
    points.frustumCulled = false;
    points.raycast = () => {};
    this.weather = { points, v };
    this.ground.add(points);
  }

  /** Lawn, paths and film sets follow where the buildings stand. */
  private syncLayout() {
    const m = this.model!;
    const key = m.buildings.map((b) => `${b.kind}${b.x},${b.y},${b.rot}`).join('|');
    if (key === this.layoutKey) return;
    this.layoutKey = key;
    for (const o of [this.lawn, this.dressing]) if (o) { this.free(o); this.ground.remove(o); }
    const { lines, tiles } = this.paths();
    const taken = this.blockedTiles(false);
    const plan = planDressing(m.w, m.h, new Set([...taken, ...tiles]));
    this.propTiles = new Set();
    for (const r of [plan.parking, plan.western, plan.space]) if (r) for (let x = r.x; x < r.x + r.w; x++) for (let y = r.y; y < r.y + r.h; y++) this.propTiles.add(y * m.w + x);
    this.lawn = new THREE.Mesh(new THREE.PlaneGeometry(m.w, m.h).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: lawnTexture(m.w, m.h, m.climate, lines, plan.parking) }));
    this.lawn.receiveShadow = true;
    this.lawn.position.y = 0.002;
    const busy = (x: number, y: number) => { const t = Math.floor(y) * m.w + Math.floor(x); return taken.has(t) || tiles.has(t) || this.propTiles.has(t); };
    this.dressing = dressingMesh(m.w, m.h, plan, m.climate, busy);
    this.dressing.visible = !m.ghost;
    this.ground.add(this.lawn, this.dressing);
  }

  /** The shortest way from the gate to every door, shared where it can be. */
  private paths(): { lines: [number, number][][]; tiles: Set<number> } {
    const m = this.model!;
    const blocked = this.blockedTiles(false);
    const tiles = new Set<number>(), lines: [number, number][][] = [];
    const gx = THREE.MathUtils.clamp(Math.floor(m.w / 4), 0, m.w - 1);
    const sy = m.h - 1;
    if (blocked.has(sy * m.w + gx)) return { lines, tiles };
    // Walk in from the gate and spread out over the free tiles.
    const start = sy * m.w + gx, prev = new Map<number, number>([[start, -1]]), queue = [start];
    while (queue.length) {
      const cur = queue.shift()!, cx = cur % m.w, cy = Math.floor(cur / m.w);
      for (const [dx, dy] of [[0, -1], [1, 0], [-1, 0], [0, 1]]) {
        const nx = cx + dx, ny = cy + dy, n = ny * m.w + nx;
        if (nx < 0 || ny < 0 || nx >= m.w || ny >= m.h || prev.has(n) || blocked.has(n)) continue;
        prev.set(n, cur); queue.push(n);
      }
    }
    lines.push([[m.w / 4, m.h + 0.2], [gx + 0.5, m.h - 0.5]]);
    for (const b of m.buildings) {
      if (['tree', 'sign'].includes(b.kind)) continue;
      const f = footprint(b), r = ((b.rot % 4) + 4) % 4;
      // The door side first, then any side that can be reached.
      const sides: [number, number][][] = [[], [], [], []];
      for (let i = 0; i < f.w; i++) { sides[0].push([f.x + i, f.y + f.h]); sides[2].push([f.x + i, f.y - 1]); }
      for (let i = 0; i < f.h; i++) { sides[1].push([f.x - 1, f.y + i]); sides[3].push([f.x + f.w, f.y + i]); }
      const door = [r, (r + 3) % 4, (r + 1) % 4, (r + 2) % 4].flatMap((i) => sides[i]).find(([x, y]) => x >= 0 && y >= 0 && x < m.w && y < m.h && prev.has(y * m.w + x));
      if (!door) continue;
      const line: [number, number][] = [[THREE.MathUtils.clamp(door[0] + 0.5, f.x + 0.3, f.x + f.w - 0.3), THREE.MathUtils.clamp(door[1] + 0.5, f.y + 0.3, f.y + f.h - 0.3)]];
      for (let n = door[1] * m.w + door[0]; n !== -1; n = prev.get(n)!) { line.push([(n % m.w) + 0.5, Math.floor(n / m.w) + 0.5]); tiles.add(n); }
      lines.push(line);
    }
    return { lines, tiles };
  }

  private syncBuildings(redress = false) {
    const m = this.model!;
    const stages = m.buildings.filter((b) => b.kind === 'stage').map((b) => b.id);
    const seen = new Set<string>();
    for (const b of m.buildings) {
      seen.add(b.id);
      const key = `${b.kind}:${b.level}:${b.x}:${b.y}:${b.rot}:${m.climate}:${['sign', 'office'].includes(b.kind) ? m.stationName : b.kind === 'stage' ? stages.indexOf(b.id) : ''}`;
      const have = this.meshes.get(b.id);
      if (have && have.key === key) continue;
      if (have) { this.buildingsGroup.remove(have.group); this.free(have.group); }
      const g = buildingMesh(b, m.stationName, m.climate, stages.indexOf(b.id) + 1);
      const inner = g.rotation.y; // trees turn a little on their own
      g.position.copy(this.centerOf(b));
      g.rotation.y = inner - (b.rot % 4) * (Math.PI / 2);
      const fx: THREE.Object3D[] = [];
      const wins: THREE.Mesh[] = [];
      g.traverse((o) => {
        o.userData.buildingId = b.id;
        if (o.userData.fx) fx.push(o);
        if (o.userData.win) wins.push(o as THREE.Mesh);
      });
      g.userData.baseScale = g.scale.x;
      this.buildingsGroup.add(g);
      const entry: Entry = { group: g, key, fx, wins, anim: null, level: b.level };
      // New and moved buildings pop up in a puff of dust; an expanded one bounces under confetti.
      if (this.started && !redress) {
        const grew = have && b.level > have.level;
        entry.anim = { kind: grew ? 'bounce' : 'pop', t: 0 };
        if (!grew) g.scale.setScalar(0.01);
        const f = footprint(b);
        if (grew) this.burst(g.position.clone().setY(this.topOf(b.id) + 0.2), 22, ['#ffd23f', '#ff6b81', '#5be3a1', '#7cc4ff', '#ffffff'], { speed: 2.6, up: 3.4, gravity: 7, life: 1.1, size: 0.09, bits: true });
        else if (buildingDef(b.kind).stage) this.burst(g.position.clone().setY(0.15), 12, ['#f2e6d0', '#ffffff'], { speed: Math.max(f.w, f.h) * 0.9, up: 0.5, gravity: -0.3, life: 0.7, size: 0.16, grow: 1.6 });
      }
      this.meshes.set(b.id, entry);
    }
    for (const [id, v] of this.meshes) if (!seen.has(id)) { this.buildingsGroup.remove(v.group); this.free(v.group); this.meshes.delete(id); }
    // Windows glow in the buildings where a production is under way.
    this.lightWindows();
  }
  /** At night every window is lit; by day only where people are at work. */
  private lightWindows() {
    for (const [id, e] of this.meshes) {
      const on = this.lit || this.busy.has(id);
      for (const w of e.wins) w.material = on ? WIN_ON() : WIN_OFF();
    }
  }

  private syncGhost() {
    const gh = this.model!.ghost;
    const key = gh ? `${gh.kind}:${gh.rot}:${gh.ok}` : '';
    if (key !== this.ghostKey) {
      if (this.ghost) { this.scene.remove(this.ghost); this.free(this.ghost); }
      this.ghost = null;
      if (gh) {
        const g = buildingMesh({ kind: gh.kind, level: 1 }, this.model!.stationName, this.model!.climate);
        const tint = new THREE.MeshBasicMaterial({ color: gh.ok ? 0x7bed9f : 0xff4d6d, transparent: true, opacity: 0.6 });
        g.traverse((o) => {
          const mm = o as THREE.Mesh;
          if (o.name === 'beamCone' || o.name === 'shade' || (o as THREE.Sprite).isSprite) { o.visible = false; return; }
          if (mm.material) { if (!isShared(mm.material as THREE.Material)) (mm.material as THREE.Material).dispose(); mm.material = tint; }
          mm.castShadow = false;
        });
        const f = footprint(gh);
        const pad = new THREE.Mesh(new THREE.PlaneGeometry(f.w, f.h), new THREE.MeshBasicMaterial({ color: gh.ok ? 0x7bed9f : 0xff4d6d, transparent: true, opacity: 0.4, depthWrite: false }));
        pad.rotation.x = -Math.PI / 2; pad.position.y = 0.02; pad.name = 'pad';
        g.add(pad);
        this.ghost = g;
        this.scene.add(g);
      }
      this.ghostKey = key;
    }
    if (gh && this.ghost) {
      this.ghost.position.copy(this.centerOf(gh));
      this.ghost.rotation.y = -(gh.rot % 4) * (Math.PI / 2);
      const pad = this.ghost.getObjectByName('pad');
      if (pad) pad.rotation.z = (gh.rot % 4) * (Math.PI / 2);
    }
  }

  /** Where a production sits: above its building, or queued at the door of the next one. */
  private reelSpot(p: LotModel['projects'][number], index: number): THREE.Vector3 {
    const m = this.model!;
    const host = m.buildings.find((b) => b.id === (p.buildingId ?? p.waitingAt));
    if (!host) return new THREE.Vector3(0, 0.6, 0);
    const c = this.centerOf(host);
    // In work: the reel hovers by the front corner, clear of the badge above the roof.
    if (p.buildingId) { const f = footprint(host); return c.add(new THREE.Vector3(f.w / 2 - 0.1, this.topOf(host.id) * 0.55 + 0.25, f.h / 2 - 0.2 - index * 0.5)); }
    const f = footprint(host);
    return c.add(new THREE.Vector3(f.w / 2 + 0.35, 0.4, -f.h / 2 + 0.4 + index * 0.5)); // the queue outside
  }

  private syncReels() {
    const m = this.model!;
    const seen = new Set<string>();
    const perHost = new Map<string, number>();
    const tower = m.buildings.find((b) => b.kind === 'tower');
    for (const p of m.projects) {
      seen.add(p.id);
      const hostKey = (p.buildingId ?? 'q') + (p.waitingAt ?? '');
      const i = perHost.get(hostKey) ?? 0;
      perHost.set(hostKey, i + 1);
      const to = this.reelSpot(p, i);
      const key = `${p.buildingId}:${p.waitingAt}:${i}:${to.x.toFixed(1)}:${to.y.toFixed(1)}:${to.z.toFixed(1)}`;
      const have = this.reels.get(p.id);
      if (!have) {
        const mesh = reelMesh(p.color);
        mesh.scale.setScalar(this.started ? 0.01 : 1.5);
        mesh.position.copy(to);
        this.scene.add(mesh);
        this.reels.set(p.id, { mesh, from: to.clone(), to, t: 1, key });
      } else if (have.key !== key) {
        Object.assign(have, { from: have.mesh.position.clone(), to, t: 0, key });
      }
    }
    // Finished productions fly to the tower, then disappear.
    for (const [id, r] of this.reels) {
      if (seen.has(id)) continue;
      if (r.key !== 'done' && tower) {
        Object.assign(r, { from: r.mesh.position.clone(), to: this.centerOf(tower).add(new THREE.Vector3(0, this.topOf(tower.id) - 0.1, 0)), t: 0, key: 'done' });
      } else if (r.key !== 'done') {
        this.scene.remove(r.mesh); this.free(r.mesh); this.reels.delete(id);
      }
    }
  }

  /** Cards stand in a row in front of their building (scripts by the Writers' Room, programmes by the tower). */
  private syncCards() {
    const m = this.model!;
    const seen = new Set<string>();
    const perHost = new Map<string, number>();
    for (const c of m.cards) {
      seen.add(c.id);
      const host = m.buildings.find((b) => b.id === c.hostId);
      const i = perHost.get(c.hostId ?? '') ?? 0;
      perHost.set(c.hostId ?? '', i + 1);
      const spot = new THREE.Vector3(i * 1.25 - 1, 1.0, 0);
      if (host) {
        const f = footprint(host);
        // In a row along the front of the building it came out of.
        // Finished shows line up along the building's right side, clear of the tower's badge.
        spot.copy(this.centerOf(host)).add(c.kind === 'show'
          ? new THREE.Vector3(f.w / 2 + 0.65, 1.0, f.h / 2 - 0.4 - i * 1.25)
          : new THREE.Vector3(-f.w / 2 + 0.5 + i * 1.25, 1.0, f.h / 2 + 0.6));
      }
      const key = `${c.kind}:${c.title}:${c.note}:${c.icon}`;
      let have = this.cards.get(c.id);
      if (have && have.key !== key) { this.cardsGroup.remove(have.mesh); this.free(have.mesh); this.cards.delete(c.id); have = undefined; }
      if (!have) {
        const mesh = cardMesh(c);
        mesh.traverse((o) => { o.userData.cardId = c.id; o.userData.cardKind = c.kind; });
        mesh.rotation.set(0, Math.PI / 4, 0);
        mesh.position.copy(spot);
        if (this.started) {
          mesh.scale.setScalar(0.01);
          this.burst(spot, 12, ['#ffd23f', '#ffffff', '#ff9ae2'], { speed: 1.4, up: 1.8, gravity: 4, life: 0.8, size: 0.07, bits: true });
        }
        this.cardsGroup.add(mesh);
        if (!this.started) mesh.scale.setScalar(1.8);
        this.cards.set(c.id, { mesh, key, t: this.started ? 0 : 1, spot });
      } else have.spot = spot;
    }
    for (const [id, c] of this.cards) if (!seen.has(id)) { this.cardsGroup.remove(c.mesh); this.free(c.mesh); this.cards.delete(id); }
  }

  // ---------- strolling staff ----------
  private blockedTiles(props = true): Set<number> {
    const m = this.model!;
    const out = new Set<number>(props ? this.propTiles : []);
    for (const b of m.buildings) {
      const f = footprint(b);
      for (let x = f.x; x < f.x + f.w; x++) for (let y = f.y; y < f.y + f.h; y++) out.add(y * m.w + x);
    }
    return out;
  }
  private freeSpot(blocked: Set<number>): { x: number; y: number } {
    const m = this.model!;
    for (let i = 0; i < 30; i++) {
      const x = Math.floor(Math.random() * m.w), y = Math.floor(Math.random() * m.h);
      if (!blocked.has(y * m.w + x)) return { x, y };
    }
    return { x: 0, y: m.h - 1 };
  }
  /** A walk around the buildings, tile by tile (breadth-first). */
  private route(from: THREE.Vector3): THREE.Vector3[] {
    const m = this.model!;
    const blocked = this.blockedTiles();
    const goal = this.freeSpot(blocked);
    const s = this.worldToTile(from);
    s.x = THREE.MathUtils.clamp(s.x, 0, m.w - 1); s.y = THREE.MathUtils.clamp(s.y, 0, m.h - 1);
    const start = s.y * m.w + s.x, end = goal.y * m.w + goal.x;
    const prev = new Map<number, number>([[start, -1]]);
    const queue = [start];
    while (queue.length && !prev.has(end)) {
      const cur = queue.shift()!;
      const cx = cur % m.w, cy = Math.floor(cur / m.w);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx, ny = cy + dy, n = ny * m.w + nx;
        if (nx < 0 || ny < 0 || nx >= m.w || ny >= m.h || prev.has(n) || blocked.has(n)) continue;
        prev.set(n, cur);
        queue.push(n);
      }
    }
    const jitter = () => 0.3 + Math.random() * 0.4;
    if (!prev.has(end)) return [this.tileToWorld(goal.x + jitter(), goal.y + jitter())];
    const path: THREE.Vector3[] = [];
    for (let n = end; n !== start && n !== -1; n = prev.get(n)!) path.unshift(this.tileToWorld((n % m.w) + jitter(), Math.floor(n / m.w) + jitter()));
    return path;
  }

  private syncWalkers() {
    const m = this.model!;
    const list = m.walkers.slice(0, 10);
    const seen = new Set(list.map((w) => w.id));
    list.forEach((w, i) => {
      if (this.walkers.has(w.id)) return;
      const mesh = walkerMesh(w.color, i * 3 + (w.id.charCodeAt(w.id.length - 1) || 0), w.role);
      mesh.scale.setScalar(1.45);
      const at = this.freeSpot(this.blockedTiles());
      mesh.position.copy(this.tileToWorld(at.x + 0.5, at.y + 0.5));
      this.scene.add(mesh);
      this.walkers.set(w.id, { mesh, path: [], speed: 0.55 + Math.random() * 0.35, wait: Math.random() * 2, phase: Math.random() * 6, ...limbsOf(mesh) });
    });
    for (const [id, w] of this.walkers) if (!seen.has(id)) { this.scene.remove(w.mesh); this.free(w.mesh); this.walkers.delete(id); }
    // The studio's golf cart does its rounds.
    if (!this.cart) {
      const mesh = carMesh(0, 'cart');
      const at = this.freeSpot(this.blockedTiles());
      mesh.position.copy(this.tileToWorld(at.x + 0.5, at.y + 0.5));
      this.scene.add(mesh);
      this.cart = { mesh, path: [], speed: 1.35, wait: 1.5, phase: 0, legs: [], arms: [], wave: 0 };
    }
  }

  // ---------- effects ----------
  /** A burst of little shapes: dust, confetti, smoke, sparkles. */
  private burst(at: THREE.Vector3, n: number, colors: string[], o: { speed: number; up: number; gravity: number; life: number; size: number; grow?: number; bits?: boolean }) {
    if (REDUCED()) return;
    for (let i = 0; i < n && this.particles.length < 90; i++) {
      const a = Math.random() * Math.PI * 2;
      const material = new THREE.MeshLambertMaterial({ color: colors[i % colors.length], flatShading: true, transparent: true, opacity: 0.95 });
      const mesh = new THREE.Mesh(o.bits ? this.bitGeo : this.puffGeo, material);
      mesh.position.copy(at);
      mesh.scale.setScalar(o.size * (0.7 + Math.random() * 0.6));
      mesh.userData.size = mesh.scale.x;
      this.scene.add(mesh);
      const sp = o.speed * (0.4 + Math.random() * 0.6);
      this.particles.push({ mesh, v: new THREE.Vector3(Math.cos(a) * sp, o.up * (0.6 + Math.random() * 0.5), Math.sin(a) * sp), gravity: o.gravity, life: o.life * (0.7 + Math.random() * 0.5), t: 0, grow: o.grow ?? 0, spin: o.bits ? 6 + Math.random() * 8 : 0, opacity: 0.95 });
    }
    this.kick(1500);
  }

  /** Blend the light between late afternoon and night. */
  private setNight(k: number) {
    const mix = THREE.MathUtils.lerp;
    this.night = k;
    this.hemi.color.lerpColors(DAY.sky, DARK.sky, k); this.hemi.groundColor.lerpColors(DAY.earth, DARK.earth, k);
    this.hemi.intensity = mix(DAY.hemi, DARK.hemi, k);
    this.sun.color.lerpColors(this.sunColor, DARK.sun, k); this.sun.intensity = mix(DAY.power, DARK.power, k);
    this.fill.intensity = mix(DAY.fill, DARK.fill, k);
    if (this.hillMat) this.hillMat.emissiveIntensity = mix(0.42, 1, k);
    for (const g of this.island?.night.glows ?? []) g.opacity = mix(0.35, 0.95, k);
    for (const p of this.island?.night.pools ?? []) p.opacity = k * 0.5;
    this.canvas.parentElement?.style.setProperty('--night', k.toFixed(3));
    const lit = k > 0.45;
    if (lit !== this.lit) { this.lit = lit; this.lightWindows(); }
  }

  /** A week went on air: night falls, the lot lights up and signal rings spread from the tower. */
  broadcast() {
    const tower = this.model?.buildings.find((b) => b.kind === 'tower');
    if (!tower) return;
    for (let i = 0; i < 4; i++) {
      const mesh = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.035, 4, 40), new THREE.MeshBasicMaterial({ color: i % 2 ? '#ffffff' : '#ffd23f', transparent: true, opacity: 0.8, depthWrite: false }));
      mesh.rotation.x = Math.PI / 2;
      mesh.position.copy(this.centerOf(tower)).add(new THREE.Vector3(0, this.topOf(tower.id) - 0.2, 0));
      mesh.visible = false;
      this.scene.add(mesh);
      this.waves.push({ mesh, t: -i * 0.22 });
    }
    const e = this.meshes.get(tower.id);
    if (e && !e.anim) e.anim = { kind: 'bounce', t: 0 };
    if (!REDUCED()) this.nightUntil = performance.now() + NIGHT_MS;
    const top = this.centerOf(tower).setY(this.topOf(tower.id));
    this.burst(top, 26, ['#ffd23f', '#ff7ad9', '#7cd4ff', '#ffffff'], { speed: 2.4, up: 2.6, gravity: 3.4, life: 1.5, size: 0.08, bits: true });
    this.kick(NIGHT_MS + 1500);
  }

  // ---------- loop ----------
  /** Wake the loop (it sleeps when nothing moves). `hot` keeps it smooth for that many ms. */
  kick(hot = 0) {
    if (hot) this.hotUntil = Math.max(this.hotUntil, performance.now() + hot);
    if (!this.raf && document.visibilityState === 'visible') this.raf = requestAnimationFrame(this.frame);
  }

  private frame = (now: number) => {
    this.raf = 0;
    if (document.visibilityState !== 'visible' || !this.model) return;
    // Smooth while something is happening; ~30 fps is plenty for the idle lot.
    if (now - this.last < (now < this.hotUntil ? 12 : 30)) { this.raf = requestAnimationFrame(this.frame); return; }
    this.pace(now - (this.last || now));
    const dt = Math.min(0.1, (now - (this.last || now)) / 1000);
    this.last = now;
    const calm = REDUCED();
    let moving = !calm;
    let hot = false;

    // The camera eases to where it's asked to look.
    const dz = this.zoom - this.camZoom;
    const dp = this.camTarget.distanceTo(this.target);
    if (Math.abs(dz) > 0.001 || dp > 0.001) {
      const k = 1 - Math.exp(-dt * 9);
      this.camZoom += dz * k;
      this.camTarget.lerp(this.target, k);
      this.updateCamera();
      moving = hot = true;
    }

    // Night falls when a week airs, and morning follows.
    const dark = now < this.nightUntil ? 1 : 0;
    if (this.night !== dark) {
      const k = this.night + (dark - this.night) * (1 - Math.exp(-dt * (dark ? 7 : 3)));
      this.setNight(Math.abs(k - dark) < 0.01 ? dark : k);
      moving = hot = true;
    }
    if (this.island?.screen.tick(now)) hot = true;
    if (!calm) this.ambient(now, dt);

    // Buildings: pop up, bounce, and their moving parts.
    for (const [id, e] of this.meshes) {
      const base = (e.group.userData.baseScale as number) ?? 1;
      if (e.anim) {
        e.anim.t = Math.min(1, e.anim.t + dt / (e.anim.kind === 'pop' ? 0.45 : 0.55));
        const t = e.anim.t;
        if (e.anim.kind === 'pop') e.group.scale.setScalar(base * Math.max(0.01, easeOutBack(t)));
        else { const k = Math.sin(t * Math.PI * 3) * (1 - t) * 0.16; e.group.scale.set(base * (1 - k * 0.5), base * (1 + k), base * (1 - k * 0.5)); }
        if (t >= 1) { e.group.scale.setScalar(base); e.anim = null; }
        moving = hot = true;
      }
      const lit = this.busy.has(id) || this.lit;
      for (const o of e.fx) {
        switch (o.userData.fx) {
          case 'beacon': o.scale.setScalar(1 + 0.25 * Math.sin(now / 320)); break;
          case 'glow': ((o as THREE.Sprite).material as THREE.SpriteMaterial).opacity = 0.3 + 0.4 * (0.5 + 0.5 * Math.sin(now / 320)); break;
          case 'dish': if (!calm) o.rotation.y += dt * (lit ? 1.4 : 0.25); break;
          case 'beam': o.visible = true; o.getObjectByName('beamCone')!.visible = lit; o.rotation.set(0.35 * Math.sin(now / 1300 + (o.userData.phase as number)), 0, -0.35 + 0.3 * Math.cos(now / 1700 + (o.userData.phase as number))); break;
          case 'flag': if (!calm) waveFlag(o as THREE.Mesh, now); break;
          case 'onair': (o as THREE.Mesh).material = lit ? GLOW(now % 1600 < 1250 ? '#ff4d5f' : '#ff8a94') : M('#7c2f3d'); break;
          case 'roofreel': if (!calm) o.rotation.z -= dt * (lit ? 2.6 : 0.35); break;
          case 'sway': if (!calm) o.rotation.z = Math.sin(now / 1100 + (o.userData.phase as number)) * 0.045; break;
          case 'jet': {
            const p = ((now / 1400 + (o.userData.phase as number)) % 1);
            const a = o.userData.angle as number;
            o.position.set(Math.cos(a) * (0.08 + p * 0.56), 0.88 + Math.sin(p * Math.PI) * 0.5 - p * 0.62, Math.sin(a) * (0.08 + p * 0.56));
            break;
          }
          case 'bulb': (o as THREE.Mesh).material = (Math.floor(now / 260) + (o.userData.i as number)) % 3 === 0 ? BULB_ON() : BULB_OFF(); break;
        }
      }
    }

    // Reels: fly along an arc with a trail of sparkles, then bob and spin over the roof.
    for (const [id, r] of this.reels) {
      const spin = r.mesh.getObjectByName('spin');
      if (r.mesh.scale.x < 1.5 && r.key !== 'done') { r.mesh.scale.setScalar(Math.min(1.5, r.mesh.scale.x + dt * 5)); hot = true; }
      if (r.t < 1) {
        r.t = Math.min(1, r.t + dt * 0.85);
        const k = easeInOut(r.t);
        r.mesh.position.lerpVectors(r.from, r.to, k);
        r.mesh.position.y += Math.sin(Math.PI * r.t) * 1.6;
        if (spin) spin.rotation.z -= dt * 9;
        if (Math.random() < 0.5) this.burst(r.mesh.position, 1, ['#fff3b0', '#ffffff'], { speed: 0.3, up: 0.1, gravity: 0.6, life: 0.5, size: 0.06 });
        if (r.key === 'done' && r.t > 0.75) r.mesh.scale.setScalar(Math.max(0.01, 1.5 * (1 - (r.t - 0.75) * 4)));
        hot = true;
        if (r.t >= 1) {
          if (r.key === 'done') {
            this.burst(r.to, 14, ['#ffd23f', '#ffffff', '#ff6b81'], { speed: 1.8, up: 1.6, gravity: 4, life: 0.8, size: 0.08, bits: true });
            this.scene.remove(r.mesh); this.free(r.mesh); this.reels.delete(id);
            continue;
          }
          const host = this.model.projects.find((p) => p.id === id)?.buildingId;
          const e = host ? this.meshes.get(host) : undefined;
          if (e && !e.anim) e.anim = { kind: 'bounce', t: 0 }; // the building takes it in
        }
      } else {
        r.mesh.position.y = r.to.y + Math.sin(now / 520 + r.to.x) * 0.07;
        if (spin && !calm) spin.rotation.z -= dt * 1.2;
      }
      r.mesh.rotation.y = Math.PI / 4;
      moving = true;
    }

    // Cards pop up, then hover and rock gently so they catch the eye.
    let n = 0;
    for (const c of this.cards.values()) {
      if (c.t < 1) { c.t = Math.min(1, c.t + dt / 0.5); c.mesh.scale.setScalar(1.8 * Math.max(0.01, easeOutBack(c.t))); hot = true; }
      const ph = now / 600 + n++ * 1.3;
      const held = this.cardDrag?.moved && this.cards.get(this.cardDrag.id) === c ? this.cardDrag : null;
      if (held) {
        // In the hand: it trails the finger a touch, leans the way it moves and grows.
        const before = c.mesh.position.clone();
        c.mesh.position.lerp(held.at, 1 - Math.exp(-dt * 28));
        const lean = THREE.MathUtils.clamp((c.mesh.position.x - before.x - (c.mesh.position.z - before.z)) * 6, -0.5, 0.5);
        c.mesh.rotation.set(-0.25, Math.PI / 4, THREE.MathUtils.lerp(c.mesh.rotation.z, -lean, 0.3));
        c.mesh.scale.setScalar(THREE.MathUtils.lerp(c.mesh.scale.x, held.over ? 1.5 : 2.2, 0.25));
        hot = true;
      } else {
        const to = new THREE.Vector3(c.spot.x, c.spot.y + (calm ? 0 : Math.sin(ph) * 0.06), c.spot.z);
        // Let go: it springs back to its place.
        if (c.mesh.position.distanceTo(to) > 0.12) { c.mesh.position.lerp(to, 1 - Math.exp(-dt * 14)); hot = true; } else c.mesh.position.copy(to);
        c.mesh.rotation.set(-0.12, Math.PI / 4 + (calm ? 0 : Math.sin(ph * 0.7) * 0.18), 0);
        if (c.t >= 1) c.mesh.scale.setScalar(THREE.MathUtils.lerp(c.mesh.scale.x, 1.8, 0.3));
      }
      moving = true;
    }

    // Staff stroll around the buildings and stop for a moment now and then.
    if (!calm) {
      for (const w of this.walkers.values()) this.stroll(w, now, dt);
      if (this.cart) this.stroll(this.cart, now, dt);
    }

    // Traffic goes by, one lane each way.
    if (!calm) for (const t of this.traffic) {
      const m = this.model, left = -m.w / 2 - BORDER - BACK + 0.5, right = m.w / 2 + BORDER - 0.5;
      if (t.wait > 0) {
        t.wait -= dt;
        if (t.wait > 0) continue;
        const next = this.vehicle(t.dir);
        next.position.copy(t.mesh.position); next.position.x = t.dir === 1 ? left : right;
        this.ground.remove(t.mesh); this.free(t.mesh); this.ground.add(next);
        Object.assign(t, { mesh: next, wheels: [], speed: 2 + Math.random() * 1.1 });
        next.traverse((o) => { if (o.userData.fx === 'wheel') t.wheels.push(o); });
        next.scale.setScalar(0.01);
      }
      const x = (t.mesh.position.x += t.dir * dt * t.speed);
      // Cars grow in and shrink away at the island's edges instead of popping.
      t.mesh.scale.setScalar(THREE.MathUtils.clamp(Math.min(x - left, right - x) / 0.7, 0.01, 1));
      t.mesh.position.y = -0.03 + Math.abs(Math.sin(now / 90)) * 0.006;
      for (const q of t.wheels) q.rotation.z -= (dt * t.speed) / 0.085;
      if (t.dir === 1 ? x > right : x < left) { t.mesh.visible = false; t.wait = 2 + Math.random() * 7; }
    }

    // Busy buildings puff a little as people work inside.
    if (now > this.nextPuff && !calm) {
      this.nextPuff = now + 520;
      const ids = [...this.busy];
      const e = ids.length ? this.meshes.get(ids[Math.floor(Math.random() * ids.length)]) : undefined;
      if (e) {
        const src = e.fx.find((o) => o.userData.fx === 'smoke');
        const at = src ? src.getWorldPosition(new THREE.Vector3()) : e.group.position.clone().setY(this.topOf(ids[0]));
        this.burst(at, 1, ['#ffffff'], { speed: 0.12, up: 0.75, gravity: -0.15, life: 1.5, size: 0.1, grow: 1.4 });
      }
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.t += dt / p.life;
      p.v.y -= p.gravity * dt;
      p.mesh.position.addScaledVector(p.v, dt);
      if (p.spin) { p.mesh.rotation.x += dt * p.spin; p.mesh.rotation.z += dt * p.spin * 0.7; }
      if (p.grow) p.mesh.scale.setScalar((p.mesh.userData.size as number) * (1 + p.t * p.grow));
      (p.mesh.material as THREE.MeshLambertMaterial).opacity = p.opacity * (1 - p.t * p.t);
      if (p.t >= 1 || p.mesh.position.y < -0.05) { this.scene.remove(p.mesh); (p.mesh.material as THREE.Material).dispose(); this.particles.splice(i, 1); }
      moving = true;
    }

    // On-air signal rings spread from the tower.
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i];
      w.t += dt * 0.6;
      moving = hot = true;
      if (w.t < 0) continue;
      w.mesh.visible = true;
      w.mesh.scale.setScalar(0.5 + easeInOut(Math.min(1, w.t)) * 9);
      (w.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.8 * (1 - w.t));
      if (w.t >= 1) { this.scene.remove(w.mesh); w.mesh.geometry.dispose(); (w.mesh.material as THREE.Material).dispose(); this.waves.splice(i, 1); }
    }

    // Where a dragged card can go: frames pulse, the one under the finger lights up.
    for (const [id, ring] of this.dropRings) {
      const [sx, sy] = ring.userData.size as [number, number];
      const on = this.cardDrag?.over === id;
      const k = on ? 1.12 : 1 + 0.05 * Math.sin(now / 180);
      ring.scale.set(sx * k, sy * k, 1);
      (ring.material as THREE.MeshBasicMaterial).color.set(on ? 0xffffff : 0x5be3a1);
      const e = this.meshes.get(id);
      if (e && !e.anim) { const base = (e.group.userData.baseScale as number) ?? 1; e.group.scale.setScalar(base * (on ? 1.07 : 1)); }
      moving = hot = true;
    }

    // The selection frame breathes; the placement ghost hovers.
    if (this.selection.visible) {
      const [sx, sy] = this.selection.userData.size as [number, number];
      const k = 1 + 0.03 * Math.sin(now / 260);
      this.selection.scale.set(sx * k, sy * k, 1);
      moving = true;
    }
    if (this.ghost) { this.ghost.position.y = 0.06 + 0.04 * Math.sin(now / 240); moving = true; }

    if (hot) this.hotUntil = Math.max(this.hotUntil, now + 200);
    this.renderer.render(this.scene, this.camera);
    this.emitLabels();
    if (moving || now < this.hotUntil) this.raf = requestAnimationFrame(this.frame);
  };

  /** A phone that can't keep up gets a lighter picture: fewer pixels and coarser shadows. */
  private pace(ms: number) {
    if (this.light || ms > 1000) return;
    this.slow = ms > 48 ? this.slow + 1 : Math.max(0, this.slow - 2);
    if (this.slow < 70) return;
    this.light = true;
    this.renderer.setPixelRatio(Math.min(1.25, window.devicePixelRatio || 1));
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.map?.dispose(); this.sun.shadow.map = null;
    this.resize();
  }

  /** Someone (or the golf cart) on a walk around the buildings. */
  private stroll(w: Walker, now: number, dt: number) {
    const cart = w === this.cart;
    if (w.wait > 0) {
      w.wait -= dt;
      for (const o of [...w.legs, ...w.arms]) o.rotation.x *= 0.8;
      // Now and then they wave while they stand about.
      if (w.arms[1]) w.arms[1].rotation.z = w.wave > 0 ? 2.5 + Math.sin(now / 110) * 0.35 : w.arms[1].rotation.z * 0.8;
      w.wave -= dt;
      w.mesh.position.y = 0;
      if (w.wait <= 0) w.path = this.route(w.mesh.position);
      return;
    }
    const next = w.path[0];
    if (!next) { w.wait = 0.8 + Math.random() * 2.5; if (Math.random() < 0.35) w.wave = 1.1; return; }
    const d = next.clone().sub(w.mesh.position);
    d.y = 0;
    const dist = d.length();
    if (dist < 0.06) { w.path.shift(); return; }
    w.mesh.position.addScaledVector(d.normalize(), Math.min(dist, w.speed * dt));
    const want = cart ? Math.atan2(-d.z, d.x) : Math.atan2(d.x, d.z);
    let turn = want - w.mesh.rotation.y;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    w.mesh.rotation.y += turn * Math.min(1, dt * (cart ? 7 : 10));
    if (cart) return;
    const step = now / 95 + w.phase;
    w.legs[0].rotation.x = Math.sin(step) * 0.75; w.legs[1].rotation.x = -Math.sin(step) * 0.75;
    w.arms[0].rotation.x = -Math.sin(step) * 0.6; w.arms[1].rotation.x = Math.sin(step) * 0.3; w.arms[1].rotation.z = 0;
    w.mesh.position.y = Math.abs(Math.sin(step)) * 0.022;
  }

  /** The world going about its business: clouds, birds, weather, the gate's barrier. */
  private ambient(now: number, dt: number) {
    const m = this.model!;
    const across = (m.w + m.h) * 0.62;
    for (const c of this.clouds) {
      c.at += (dt * c.speed) / across;
      if (c.at > 1) c.at = -1;
      // Along the screen's horizontal, below the island in front and behind it at the back.
      const s = c.at * across;
      const off = c.depth > 0 ? (m.w + m.h) * 0.27 : -(m.w + m.h) * 0.36;
      c.mesh.position.set(s + off, c.depth > 0 ? -4.4 : -2.6, -s + off);
    }
    const b = this.birds;
    if (b) {
      if (b.wait > 0) { b.wait -= dt; if (b.wait <= 0) { b.t = 0; b.group.visible = true; } }
      else {
        b.t += dt / 9;
        const k = b.t * 2 - 1;
        b.group.position.set(k * across * 0.8 - 3, 6 + Math.sin(b.t * 6) * 0.3, -k * across * 0.55 - 3);
        b.group.rotation.y = 0.6;
        for (const bird of b.group.children) { const f = Math.sin(now / 95 + (bird.userData.phase as number)) * 0.65; bird.children[0].rotation.z = -f; bird.children[1].rotation.z = f; }
        if (b.t >= 1) { b.group.visible = false; b.wait = 9 + Math.random() * 14; }
      }
    }
    const w = this.weather;
    if (w) {
      const p = w.points.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        let y = p.getY(i) - w.v[i] * dt;
        if (y < 0.03) y = 6;
        p.setXYZ(i, p.getX(i) + Math.sin(now / 900 + i) * dt * 0.22, y, p.getZ(i) + Math.cos(now / 1100 + i * 2) * dt * 0.18);
      }
      p.needsUpdate = true;
    }
    if (this.island?.barrier) this.island.barrier.rotation.z = -1.15 - 0.03 * Math.sin(now / 700);
  }

  /** Screen positions for the HTML labels over each building (sent only when they change). */
  private emitLabels() {
    const m = this.model;
    if (!m) return;
    const r = this.canvas.getBoundingClientRect();
    const out: LotLabel[] = [];
    for (const b of m.buildings) {
      if (!buildingDef(b.kind).stage && !['tower', 'office', 'truck', 'licensing'].includes(b.kind)) continue;
      const p = this.centerOf(b).add(new THREE.Vector3(0, this.topOf(b.id) + (buildingDef(b.kind).stage ? 0.55 : 0.2), 0)).project(this.camera);
      out.push({ id: b.id, x: Math.round((p.x + 1) / 2 * r.width), y: Math.round((1 - p.y) / 2 * r.height), visible: p.z < 1 });
    }
    for (const c of m.cards) {
      const have = this.cards.get(c.id);
      if (!have || (this.cardDrag?.moved && this.cardDrag.id === c.id)) continue;
      const p = have.spot.clone().add(new THREE.Vector3(0, 0.95, 0)).project(this.camera);
      out.push({ id: c.id, x: Math.round((p.x + 1) / 2 * r.width), y: Math.round((1 - p.y) / 2 * r.height), visible: p.z < 1, card: c.kind });
    }
    const key = out.map((l) => `${l.id}:${l.x}:${l.y}`).join('|');
    if (key === this.labelKey) return;
    this.labelKey = key;
    this.handlers.onLabels(out);
  }

  /** Screen point of a building (for floating feedback). */
  screenOf(id: string): { x: number; y: number } | null {
    const b = this.model?.buildings.find((x) => x.id === id);
    if (!b) return null;
    const r = this.canvas.getBoundingClientRect();
    const p = this.centerOf(b).add(new THREE.Vector3(0, this.topOf(id) + 0.5, 0)).project(this.camera);
    return { x: (p.x + 1) / 2 * r.width, y: (1 - p.y) / 2 * r.height };
  }
}

/** Run a wave through a flag, still at the pole and widest at the free end. */
function waveFlag(flag: THREE.Mesh, now: number) {
  const p = flag.geometry.getAttribute('position');
  for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setZ(i, Math.sin(now / 170 - x * 13) * 0.09 * x * 2.5); }
  p.needsUpdate = true;
  flag.geometry.computeVertexNormals();
}

export const supportsWebGL = () => {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
};
