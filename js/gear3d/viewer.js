/**
 * The 3D view of equipamento.html: draws the rig (model.js) and lets the visitor turn it in any
 * direction (orbit controls), names the part under the pointer, highlights a part (the others fade
 * towards the background but stay solid, so nothing shows through; it gets an outline, never yellow:
 * the cutaway cable is yellow), frames it, and opens the flaps.
 *
 * It only draws when something changes (a drag, a turn, a flap or camera move, the slow turn on
 * load), and not at all while it's off-screen or the tab is hidden.
 */
import * as THREE from './three.js';
import { OrbitControls, EffectComposer, RenderPass, OutlinePass, OutputPass } from './three.js';
import { buildRig } from './model.js';
import { flapOf } from './parts.js';

const HIGHLIGHT = '#19c3dd';
const TARGET = [0, 1.12, -0.04];
/** Where the camera goes for each view (it always looks at TARGET). "start": behind, to the side, on the closed container. */
export const VIEWS = Object.freeze({
  start: [-1.3, 1.62, -2.2],
  back: [0, 1.32, -2.62],
  front: [0, 1.32, 2.55],
  side: [-2.6, 1.3, -0.04],
  top: [0, 3.5, -0.75],
});
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/** Whether an object and everything above it is shown. */
function shown(object) {
  for (let o = object; o; o = o.parent) if (!o.visible) return false;
  return true;
}

export class GearViewer {
  /**
   * @param {HTMLElement} host The box the canvas goes in (with an element [data-labels] for the names).
   * @param {object} options names (id → text), reducedMotion, and onHover / onSelect / onFlap callbacks.
   */
  constructor(host, { names, reducedMotion = false, onHover = () => {}, onSelect = () => {}, onFlap = () => {} }) {
    Object.assign(this, { host, names, reducedMotion, onHover, onSelect, onFlap });
    this.hovered = null;
    this.selected = null;
    this.showNames = false;
    this.tweens = [];
    this.flapState = {};
    this.visible = true;
    // How much of the view's bottom a card covers (see setInset), and whether a tap slides the part into view.
    this.inset = 0;
    this.insetTo = 0;
    this.centerOnTap = false;

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.canvas = this.renderer.domElement;
    this.canvas.className = 'g3-canvas';
    host.prepend(this.canvas);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(32, 1, 0.05, 40);
    this.scene.add(new THREE.HemisphereLight('#ffffff', '#59616c', 2.1));
    const key = new THREE.DirectionalLight('#ffffff', 2.2);
    key.position.set(2, 4, 3);
    const fill = new THREE.DirectionalLight('#dbe6ff', 1.3);
    fill.position.set(-3, 2.5, -3);
    this.scene.add(key, fill);
    this.scene.add(this.groundShadow());

    const { rig, jumper, parts } = buildRig();
    Object.assign(this, { rig, jumper, parts });
    this.scene.add(rig);
    // How big each part is, to frame it: small parts get the camera closer.
    rig.updateMatrixWorld(true);
    this.sizes = Object.fromEntries(Object.entries(parts).map(([id, group]) => [id, new THREE.Box3().setFromObject(group).getBoundingSphere(new THREE.Sphere()).radius]));
    // A flap that turns as a whole carries its label point with it.
    for (const group of Object.values(parts)) {
      if (group.userData.flap?.pivots[0].object === group) group.userData.localAnchor = group.worldToLocal(group.userData.anchor.clone());
    }
    this.background = new THREE.Color('#eef2f6');

    this.controls = new OrbitControls(this.camera, this.canvas);
    // Zooming in stops 25 cm from what you look at: close enough to read the altimeter's dial.
    Object.assign(this.controls, { enableDamping: true, dampingFactor: 0.09, minDistance: 0.25, maxDistance: 6, autoRotateSpeed: 0.7, zoomSpeed: 0.9 });
    this.controls.target.set(...TARGET);
    this.controls.addEventListener('change', () => this.requestRender());
    // Touching the rig stops the slow turn for good.
    this.controls.addEventListener('start', () => {
      this.controls.autoRotate = false;
    });

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.outline = new OutlinePass(new THREE.Vector2(1, 1), this.scene, this.camera);
    Object.assign(this.outline, { edgeStrength: 5, edgeThickness: 1.2, edgeGlow: 0 });
    this.outline.visibleEdgeColor.set(HIGHLIGHT);
    this.outline.hiddenEdgeColor.set(HIGHLIGHT).multiplyScalar(0.35);
    this.composer.addPass(this.outline);
    this.composer.addPass(new OutputPass());

    this.labels = host.querySelector('[data-labels]');
    this.labelNodes = new Map();
    this.raycaster = new THREE.Raycaster();
    this.pointer = null;
    this.listen();
    this.applyTheme();
    this.resize();
    this.setView('start', { instant: true });
    this.controls.autoRotate = !reducedMotion;
    this.requestRender();
  }

  /** A soft round shadow under the feet. */
  groundShadow() {
    const size = 128;
    const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size });
    const ctx = canvas.getContext('2d');
    const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    gradient.addColorStop(0, 'rgba(0,0,0,0.38)');
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.001;
    return shadow;
  }

  listen() {
    const canvas = this.canvas;
    canvas.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch' || e.buttons) return;
      this.setHovered(this.pick(e));
    });
    canvas.addEventListener('pointerleave', () => this.setHovered(null));
    canvas.addEventListener('pointerdown', (e) => {
      this.pointer = { x: e.clientX, y: e.clientY };
    });
    canvas.addEventListener('pointerup', (e) => {
      // A click or tap, not the end of a drag.
      if (!this.pointer || Math.hypot(e.clientX - this.pointer.x, e.clientY - this.pointer.y) > 6) return;
      this.pointer = null;
      const id = this.pick(e);
      if (id && this.parts[id].userData.flap && id === this.selected) this.toggleFlap(id);
      else this.select(id, { center: this.centerOnTap });
    });
    new ResizeObserver(() => this.resize()).observe(this.host);
    new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting;
      if (this.visible) this.requestRender();
    }).observe(this.host);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) this.requestRender();
    });
    // The background follows the page's theme.
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => this.applyTheme());
    new MutationObserver(() => this.applyTheme()).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  }

  applyTheme() {
    const color = getComputedStyle(this.host).getPropertyValue('--g3-bg').trim() || '#eef2f6';
    // As the scene's background (not the clear colour), so it comes out in the right colour space
    // through the outline pass's buffers.
    this.background.set(color);
    this.scene.background = this.background;
    if (this.parts) this.refresh();
    this.requestRender();
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.host;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.applyInset();
    this.requestRender();
  }

  /**
   * Keeps what the camera looks at in the middle of the part of the view that a card over its bottom
   * leaves free (the card `px` high; 0 for none): the picture slides up by half the card.
   */
  setInset(px) {
    if (px === this.insetTo) return;
    this.insetTo = px;
    const from = this.inset;
    this.tweens = this.tweens.filter((tw) => tw !== this.insetTween);
    this.insetTween = this.tween(this.reducedMotion ? 0 : 300, (k) => {
      this.inset = from + (px - from) * k;
      this.applyInset();
    });
  }

  applyInset() {
    const { clientWidth: w, clientHeight: h } = this.host;
    if (this.inset > 0.5 && w && h) this.camera.setViewOffset(w, h, 0, this.inset / 2, w, h);
    else this.camera.clearViewOffset();
  }

  /** The part under a pointer event (null for nothing, or for the jumper's body in front of it). */
  pick(event) {
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = this.raycaster.intersectObject(this.rig, true).find((h) => shown(h.object) && h.object.material?.visible !== false);
    return hit?.object.userData.part ?? null;
  }

  setHovered(id) {
    if (id === this.hovered) return;
    this.hovered = id;
    this.canvas.style.cursor = id ? 'pointer' : '';
    this.onHover(id);
    this.refresh();
  }

  /**
   * Highlights a part (null: none). With frame, the camera moves to it; with center, the view slides
   * to it; a part under a closed flap opens the flap.
   */
  select(id, { frame = false, center = false } = {}) {
    if (id && !this.parts[id]) return;
    this.selected = id;
    const flap = id ? flapOf(id) : null;
    if (flap && !this.flapState[flap]) this.setFlap(flap, true);
    if (id && frame) this.frame(id);
    else if (id && center) this.center(id);
    this.onSelect(id);
    this.refresh();
  }

  /** The outline on the hovered and selected parts; with a part selected, the rest fades towards the background. */
  refresh() {
    this.outline.selectedObjects = [...new Set([this.hovered, this.selected].filter(Boolean))].map((id) => this.parts[id]);
    for (const [id, group] of Object.entries(this.parts)) this.dim(group, this.selected && id !== this.selected ? 0.62 : 0);
    this.dim(this.jumper, this.selected ? 0.55 : 0);
    this.requestRender();
  }

  /** Brings a group's colours `amount` of the way to the background (0: its own colours). */
  dim(group, amount) {
    group.traverse((o) => {
      if (!o.material?.color) return;
      o.material.userData.base ??= o.material.color.clone();
      o.material.color.copy(o.material.userData.base).lerp(this.background, amount);
    });
  }

  /** Opens or closes a flap (a part with userData.flap), turning it on its hinge. */
  setFlap(id, open) {
    const flap = this.parts[id]?.userData.flap;
    if (!flap || Boolean(this.flapState[id]) === open) return;
    this.flapState[id] = open;
    const from = flap.t ?? 0;
    const to = open ? 1 : 0;
    this.tween(this.reducedMotion ? 0 : 450, (k) => {
      flap.t = from + (to - from) * k;
      // Each hinge turns from where it sits closed (base) by up to `angle`.
      for (const { object, axis, angle, base = 0 } of flap.pivots) object.rotation[axis] = base + angle * flap.t;
    });
    this.onFlap(id, open);
  }

  toggleFlap(id) {
    this.setFlap(id, !this.flapState[id]);
  }

  /** Moves the camera to one of VIEWS. */
  setView(name, { instant = false } = {}) {
    this.moveCamera(new THREE.Vector3(...VIEWS[name]), new THREE.Vector3(...TARGET), instant);
  }

  /** Where a part's label goes now (for a flap, wherever it has turned to). */
  anchorOf(id) {
    const group = this.parts[id];
    const { localAnchor, anchor } = group.userData;
    return localAnchor ? group.localToWorld(localAnchor.clone()) : anchor.clone();
  }

  /** Moves the camera to look at a part from the side it faces, closer for small parts, or as close as the part asks (the altimeter, to read its dial). */
  frame(id) {
    const { normal, distance: close } = this.parts[id].userData;
    const anchor = this.anchorOf(id);
    const distance = close ?? Math.min(Math.max(this.sizes[id] * 4.5, 0.55), 1.6);
    const position = anchor.clone().addScaledVector(normal, distance).add(new THREE.Vector3(0, distance * 0.15, 0));
    this.moveCamera(position, anchor.clone());
  }

  /** Slides the view to a part, without turning or zooming: its label point comes to the middle, and the camera then turns round it and zooms towards it. */
  center(id) {
    const shift = this.anchorOf(id).sub(this.controls.target);
    this.moveCamera(this.camera.position.clone().add(shift), this.controls.target.clone().add(shift));
  }

  moveCamera(position, target, instant = false) {
    this.controls.autoRotate = false;
    const [p0, t0] = [this.camera.position.clone(), this.controls.target.clone()];
    this.tween(instant || this.reducedMotion ? 0 : 700, (k) => {
      this.camera.position.lerpVectors(p0, position, k);
      this.controls.target.lerpVectors(t0, target, k);
    });
  }

  tween(duration, apply) {
    if (!duration) {
      apply(1);
      this.requestRender();
      return null;
    }
    const tween = { start: performance.now(), duration, apply };
    this.tweens.push(tween);
    this.requestRender();
    return tween;
  }

  setShowNames(on) {
    this.showNames = on;
    this.requestRender();
  }

  setJumper(on) {
    this.jumper.visible = on;
    this.requestRender();
  }

  requestRender() {
    if (!this.frameId) this.frameId = requestAnimationFrame((time) => this.tick(time));
  }

  tick(time) {
    this.frameId = 0;
    if (!this.visible || document.hidden) return;
    this.tweens = this.tweens.filter((tw) => {
      const k = Math.min((time - tw.start) / tw.duration, 1);
      tw.apply(ease(Math.max(k, 0)));
      return k < 1;
    });
    const moving = this.controls.update();
    this.composer.render();
    this.updateLabels();
    if (moving || this.tweens.length || this.controls.autoRotate) this.requestRender();
  }

  /**
   * The names on the drawing: the hovered and selected parts always; with "Names" on, every other
   * part that can be seen from the camera (not behind something, not under a closed flap), nearest
   * first, leaving out any name that would cover one already placed.
   */
  updateLabels() {
    if (!this.labels) return;
    const active = [this.selected, this.hovered].filter(Boolean);
    const others = this.showNames ? Object.keys(this.parts).filter((id) => !active.includes(id) && this.inSight(id)) : [];
    others.sort((a, b) => this.anchorOf(a).distanceTo(this.camera.position) - this.anchorOf(b).distanceTo(this.camera.position));
    const { clientWidth: w, clientHeight: h } = this.host;
    const placed = [];
    const wanted = new Set([...active, ...others]);
    for (const [id, node] of this.labelNodes) if (!wanted.has(id)) node.hidden = true;
    for (const id of wanted) {
      const p = this.anchorOf(id).project(this.camera);
      let node = this.labelNodes.get(id);
      if (!node) {
        node = Object.assign(document.createElement('span'), { className: 'g3-label', textContent: this.names[id] || id });
        this.labels.append(node);
        this.labelNodes.set(id, node);
      }
      const [x, y] = [((p.x + 1) / 2) * w, ((1 - p.y) / 2) * h];
      node.hidden = !shown(this.parts[id]) || p.z > 1 || x < 0 || x > w || y < 0 || y > h;
      if (node.hidden) continue;
      // Centred just above its point, with the little arrow pointing at it.
      const box = { left: x - node.offsetWidth / 2, right: x + node.offsetWidth / 2, top: y - node.offsetHeight - 8, bottom: y - 4 };
      if (!active.includes(id) && placed.some((b) => b.left < box.right && box.left < b.right && b.top < box.bottom && box.top < b.bottom)) {
        node.hidden = true;
        continue;
      }
      placed.push(box);
      node.classList.toggle('is-active', active.includes(id));
      node.style.transform = `translate(${x}px, ${y}px) translate(-50%, calc(-100% - 8px))`;
    }
  }

  /** Whether a part's label point can be seen: facing the camera, with nothing in front of it (a closed flap hides what's under it). */
  inSight(id) {
    const group = this.parts[id];
    const { normal } = group.userData;
    const anchor = this.anchorOf(id);
    if (!shown(group)) return false;
    const toCamera = this.camera.position.clone().sub(anchor);
    if (normal.dot(toCamera) <= 0) return false;
    const distance = toCamera.length();
    this.raycaster.set(this.camera.position, toCamera.negate().normalize());
    const hit = this.raycaster.intersectObject(this.rig, true).find((h) => shown(h.object));
    return !hit || hit.object.userData.part === id || hit.distance > distance - 0.003;
  }
}
