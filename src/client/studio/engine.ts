import {
  AmbientLight,
  BoxGeometry,
  CylinderGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PerspectiveCamera,
  Raycaster,
  Scene as ThreeScene,
  SphereGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
  MathUtils,
  GridHelper,
} from "three";
import type { CameraPose, Part, Scene, SceneObject, Vec3 } from "@/shared/scene";
import { tokenColor } from "./colors";

export const ASPECT = 16 / 9;
export const HIP_HEIGHT = 0.95;
const DEG = MathUtils.DEG2RAD;

export type Pick = { kind: "part" | "object"; id: string } | null;

interface StageOptions {
  interactive?: boolean;
  onCamera?: (pose: CameraPose) => void;
  onPick?: (pick: Pick) => void;
}

/** One three.js view of a scene, through the shot camera. */
export class Stage {
  readonly renderer: WebGLRenderer;
  readonly camera = new PerspectiveCamera(40, ASPECT, 0.05, 500);
  private scene = new ThreeScene();
  private root = new Group();
  private objectNodes = new Map<string, Object3D>();
  private target = new Vector3(0, 1, 0);
  private keys = new Set<string>();
  private frame = 0;
  private lastTime = 0;
  private disposed = false;
  private options: StageOptions;
  private highlight = new Set<string>();
  private selected = new Set<string>();
  cameraLocked = false;

  constructor(private container: HTMLElement, options: StageOptions = {}) {
    this.options = options;
    this.renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.camera.filmGauge = 36;
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.display = "block";
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    this.scene.add(this.root);
    this.scene.add(new HemisphereLight(0xffffff, 0x444444, 1.2));
    this.scene.add(new AmbientLight(0xffffff, 0.4));
    const sun = new DirectionalLight(0xffffff, 1.4);
    sun.position.set(5, 10, 7);
    this.scene.add(sun);
    this.applyTheme();
    this.resize();
    if (options.interactive) this.bindControls();
    const loop = (time: number) => {
      if (this.disposed) return;
      this.tickKeys(time);
      this.renderer.render(this.scene, this.camera);
      this.frame = requestAnimationFrame(loop);
    };
    this.frame = requestAnimationFrame(loop);
  }

  applyTheme() {
    this.scene.background = tokenColor("card");
    const grid = this.scene.getObjectByName("grid");
    if (grid) this.scene.remove(grid);
    const g = new GridHelper(40, 40, tokenColor("border"), tokenColor("border"));
    g.name = "grid";
    g.position.y = -0.11;
    this.scene.add(g);
  }

  resize() {
    const width = this.container.clientWidth || 640;
    const height = width / ASPECT;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = ASPECT;
    this.camera.updateProjectionMatrix();
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    this.unbind?.();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  // ----- Scene -----

  setScene(scene: Scene, opts: { selected?: Iterable<string>; highlight?: Iterable<string> } = {}) {
    this.selected = new Set(opts.selected ?? []);
    this.highlight = new Set(opts.highlight ?? []);
    this.root.clear();
    this.objectNodes.clear();
    for (const part of scene.parts) this.root.add(this.buildPart(part));
    for (const obj of scene.objects) {
      const node = buildObject(obj, this.selected.has(obj.id));
      this.objectNodes.set(obj.id, node);
      this.root.add(node);
    }
  }

  private buildPart(part: Part) {
    const color = tokenColor(part.color);
    const isSel = this.selected.has(part.id);
    const isHi = this.highlight.has(part.id);
    const mat = new MeshStandardMaterial({
      color,
      roughness: 0.85,
      emissive: isHi ? tokenColor("primary") : isSel ? tokenColor("primary") : 0x000000,
      emissiveIntensity: isHi ? 0.6 : isSel ? 0.3 : 0,
      transparent: part.kind === "wall" && false,
    });
    const mesh = new Mesh(new BoxGeometry(...part.size), mat);
    mesh.position.set(...part.position);
    mesh.rotation.set(part.rotation[0] * DEG, part.rotation[1] * DEG, part.rotation[2] * DEG);
    mesh.userData = { pick: { kind: "part", id: part.id } };
    return mesh;
  }

  /** Moves one object without rebuilding the scene (playback). */
  moveObject(id: string, position: Vec3) {
    this.objectNodes.get(id)?.position.set(...position);
  }

  // ----- Camera -----

  setCamera(pose: CameraPose) {
    this.camera.position.set(...pose.position);
    this.target.set(...pose.target);
    this.camera.setFocalLength(pose.lens);
    this.camera.lookAt(this.target);
    this.camera.updateProjectionMatrix();
  }

  getCamera(): CameraPose {
    const r = (n: number) => Math.round(n * 1000) / 1000;
    return {
      position: [r(this.camera.position.x), r(this.camera.position.y), r(this.camera.position.z)],
      target: [r(this.target.x), r(this.target.y), r(this.target.z)],
      lens: Math.round(this.camera.getFocalLength() * 10) / 10,
    };
  }

  private emitCamera() {
    this.options.onCamera?.(this.getCamera());
  }

  /** Points the camera at the given points from its current direction. */
  frame3(points: Vec3[]) {
    if (points.length === 0) return;
    const c = new Vector3();
    for (const p of points) c.add(new Vector3(...p));
    c.divideScalar(points.length);
    let radius = 1;
    for (const p of points) radius = Math.max(radius, c.distanceTo(new Vector3(...p)));
    const dir = this.camera.position.clone().sub(this.target).normalize();
    const fov = this.camera.fov * DEG;
    const dist = radius / Math.sin(fov / 2) + 1;
    this.target.copy(c);
    this.camera.position.copy(c.clone().add(dir.multiplyScalar(dist)));
    this.camera.lookAt(this.target);
    this.emitCamera();
  }

  /** Normalised device coordinates of a world point; null when behind the camera. */
  project(p: Vec3): [number, number] | null {
    const v = new Vector3(...p);
    const toPoint = v.clone().sub(this.camera.position);
    const forward = new Vector3();
    this.camera.getWorldDirection(forward);
    if (toPoint.dot(forward) <= 0) return null;
    v.project(this.camera);
    return [v.x, v.y];
  }

  /** The current frame as a data URL, at the given width. */
  capture(width: number, type = "image/jpeg", quality = 0.7): string {
    const canvas = this.snapshotCanvas(width);
    return canvas.toDataURL(type, quality);
  }

  snapshotCanvas(width: number): HTMLCanvasElement {
    this.renderer.render(this.scene, this.camera);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = Math.round(width / ASPECT);
    canvas.getContext("2d")!.drawImage(this.renderer.domElement, 0, 0, canvas.width, canvas.height);
    return canvas;
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  // ----- Controls: orbit, pan, dolly, keys -----

  private unbind?: () => void;

  private bindControls() {
    const el = this.renderer.domElement;
    el.tabIndex = 0;
    let drag: { x: number; y: number; mode: "orbit" | "pan"; moved: boolean } | null = null;
    const down = (e: PointerEvent) => {
      el.focus();
      drag = { x: e.clientX, y: e.clientY, mode: e.button === 2 || e.shiftKey ? "pan" : "orbit", moved: false };
      el.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (!drag || this.cameraLocked) return;
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 2) drag.moved = true;
      drag.x = e.clientX;
      drag.y = e.clientY;
      if (drag.mode === "orbit") this.orbit(-dx * 0.005, -dy * 0.005);
      else this.pan(-dx * 0.01, dy * 0.01);
    };
    const up = (e: PointerEvent) => {
      if (drag && !drag.moved) this.pick(e);
      drag = null;
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      if (this.cameraLocked) return;
      // The wheel moves the camera; the lens stays.
      this.dolly(-e.deltaY * 0.002);
    };
    const keydown = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      const k = e.key.toLowerCase();
      if ("wasdqe".includes(k) && k.length === 1 && !e.metaKey && !e.ctrlKey) this.keys.add(k);
    };
    const keyup = (e: KeyboardEvent) => this.keys.delete(e.key.toLowerCase());
    const context = (e: Event) => e.preventDefault();
    const onResize = () => this.resize();
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("contextmenu", context);
    window.addEventListener("keydown", keydown);
    window.addEventListener("keyup", keyup);
    window.addEventListener("resize", onResize);
    this.unbind = () => {
      window.removeEventListener("keydown", keydown);
      window.removeEventListener("keyup", keyup);
      window.removeEventListener("resize", onResize);
    };
  }

  private pick(e: PointerEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    const ray = new Raycaster();
    ray.setFromCamera(ndc, this.camera);
    const hits = ray.intersectObjects(this.root.children, true);
    for (const hit of hits) {
      let o: Object3D | null = hit.object;
      // The nearest tagged ancestor: a figure inside a group is the figure.
      while (o && !o.userData.pick) o = o.parent;
      if (o) {
        this.options.onPick?.(o.userData.pick as Pick);
        return;
      }
    }
    this.options.onPick?.(null);
  }

  orbit(yaw: number, pitch: number) {
    const offset = this.camera.position.clone().sub(this.target);
    const r = offset.length();
    let theta = Math.atan2(offset.x, offset.z) + yaw;
    let phi = Math.acos(MathUtils.clamp(offset.y / r, -1, 1)) + pitch;
    phi = MathUtils.clamp(phi, 0.05, Math.PI - 0.05);
    theta = theta % (Math.PI * 2);
    offset.set(r * Math.sin(phi) * Math.sin(theta), r * Math.cos(phi), r * Math.sin(phi) * Math.cos(theta));
    this.camera.position.copy(this.target.clone().add(offset));
    this.camera.lookAt(this.target);
    this.emitCamera();
  }

  pan(dx: number, dy: number) {
    const right = new Vector3().setFromMatrixColumn(this.camera.matrix, 0);
    const up = new Vector3().setFromMatrixColumn(this.camera.matrix, 1);
    const move = right.multiplyScalar(dx).add(up.multiplyScalar(dy));
    this.camera.position.add(move);
    this.target.add(move);
    this.emitCamera();
  }

  dolly(amount: number) {
    const dir = this.target.clone().sub(this.camera.position);
    const dist = dir.length();
    dir.normalize();
    const step = amount * Math.max(1, dist);
    this.camera.position.add(dir.clone().multiplyScalar(step));
    if (dist - step < 0.3) this.target.add(dir.multiplyScalar(step));
    this.camera.lookAt(this.target);
    this.emitCamera();
  }

  setHeight(y: number) {
    const dy = y - this.camera.position.y;
    this.camera.position.y = y;
    this.target.y += dy;
    this.camera.lookAt(this.target);
    this.emitCamera();
  }

  private tickKeys(time: number) {
    const dt = Math.min(0.05, (time - this.lastTime) / 1000);
    this.lastTime = time;
    if (this.keys.size === 0 || this.cameraLocked) return;
    const forward = this.target.clone().sub(this.camera.position);
    forward.y = 0;
    forward.normalize();
    const right = new Vector3().crossVectors(forward, new Vector3(0, 1, 0)).normalize();
    const move = new Vector3();
    const speed = 2.5 * dt;
    if (this.keys.has("w")) move.add(forward);
    if (this.keys.has("s")) move.sub(forward);
    if (this.keys.has("d")) move.add(right);
    if (this.keys.has("a")) move.sub(right);
    if (this.keys.has("e")) move.y += 1;
    if (this.keys.has("q")) move.y -= 1;
    if (move.lengthSq() === 0) return;
    move.normalize().multiplyScalar(speed);
    this.camera.position.add(move);
    this.target.add(move);
    this.camera.lookAt(this.target);
    this.emitCamera();
  }
}

// ----- Figures and props -----

function mat(token: Parameters<typeof tokenColor>[0], selected: boolean) {
  return new MeshStandardMaterial({
    color: tokenColor(token),
    roughness: 0.7,
    emissive: selected ? tokenColor("primary") : 0x000000,
    emissiveIntensity: selected ? 0.45 : 0,
  });
}

function box(w: number, h: number, d: number, m: MeshStandardMaterial, y = 0, x = 0, z = 0) {
  const mesh = new Mesh(new BoxGeometry(w, h, d), m);
  mesh.position.set(x, y, z);
  return mesh;
}

function joint(name: string, x: number, y: number, z = 0) {
  const g = new Group();
  g.name = name;
  g.position.set(x, y, z);
  return g;
}

function limb(parent: Group, length: number, width: number, m: MeshStandardMaterial) {
  parent.add(box(width, length, width, m, -length / 2));
}

/** A jointed mannequin, feet at y = 0. */
function buildFigure(obj: SceneObject, selected: boolean) {
  const skin = mat("muted-foreground", selected);
  const body = new Group();
  const hips = joint("hips", 0, HIP_HEIGHT);
  body.add(hips);
  hips.add(box(0.32, 0.16, 0.2, skin));
  const torso = joint("torso", 0, 0.08);
  hips.add(torso);
  torso.add(box(0.36, 0.5, 0.22, skin, 0.27));
  const head = joint("head", 0, 0.58);
  torso.add(head);
  const skull = new Mesh(new SphereGeometry(0.12, 20, 14), skin);
  skull.position.y = 0.14;
  head.add(skull);
  head.add(box(0.06, 0.04, 0.05, skin, 0.13, 0, 0.12)); // nose: shows facing
  const arm = (side: 1 | -1, key: "left" | "right") => {
    const shoulder = joint(`${key}Arm`, 0.23 * side, 0.48);
    torso.add(shoulder);
    limb(shoulder, 0.3, 0.09, skin);
    const elbow = joint(`${key}Elbow`, 0, -0.3);
    shoulder.add(elbow);
    limb(elbow, 0.28, 0.08, skin);
  };
  arm(1, "left");
  arm(-1, "right");
  const leg = (side: 1 | -1, key: "left" | "right") => {
    const hip = joint(`${key}Leg`, 0.1 * side, -0.06);
    hips.add(hip);
    limb(hip, 0.44, 0.12, skin);
    const knee = joint(`${key}Knee`, 0, -0.44);
    hip.add(knee);
    limb(knee, 0.44, 0.1, skin);
  };
  leg(1, "left");
  leg(-1, "right");
  for (const [name, rot] of Object.entries(obj.pose)) {
    const j = body.getObjectByName(name);
    if (j && rot) j.rotation.set(rot[0] * DEG, rot[1] * DEG, rot[2] * DEG);
  }
  return body;
}

function buildProp(obj: SceneObject, selected: boolean) {
  const g = new Group();
  const a = mat("chart-2", selected);
  const b = mat("chart-4", selected);
  switch (obj.asset) {
    case "chair":
      g.add(box(0.45, 0.05, 0.45, a, 0.45));
      g.add(box(0.45, 0.45, 0.05, a, 0.7, 0, -0.2));
      for (const [x, z] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]] as const) g.add(box(0.04, 0.45, 0.04, b, 0.225, x, z));
      break;
    case "table":
      g.add(box(1.4, 0.05, 0.8, a, 0.73));
      for (const [x, z] of [[-0.65, -0.35], [0.65, -0.35], [-0.65, 0.35], [0.65, 0.35]] as const) g.add(box(0.06, 0.72, 0.06, b, 0.36, x, z));
      break;
    case "crate":
      g.add(box(0.6, 0.6, 0.6, a, 0.3));
      break;
    case "car":
      g.add(box(1.8, 0.7, 4.4, a, 0.55));
      g.add(box(1.6, 0.55, 2.2, b, 1.15, 0, -0.2));
      for (const [x, z] of [[-0.85, -1.4], [0.85, -1.4], [-0.85, 1.4], [0.85, 1.4]] as const) {
        const w = new Mesh(new CylinderGeometry(0.33, 0.33, 0.2, 16), b);
        w.rotation.z = Math.PI / 2;
        w.position.set(x, 0.33, z);
        g.add(w);
      }
      break;
    case "door":
      g.add(box(0.9, 2.1, 0.06, a, 1.05));
      g.add(box(0.06, 0.06, 0.1, b, 1.0, 0.35));
      break;
    case "lamp": {
      const pole = new Mesh(new CylinderGeometry(0.06, 0.08, 3.4, 12), b);
      pole.position.y = 1.7;
      g.add(pole);
      g.add(box(0.5, 0.15, 0.3, a, 3.45, 0.2));
      break;
    }
    default:
      g.add(box(0.5, 0.5, 0.5, a, 0.25));
  }
  return g;
}

function buildObject(obj: SceneObject, selected: boolean) {
  const node = new Group();
  node.userData = { pick: { kind: "object", id: obj.id } };
  const inner = obj.asset === "figure" ? buildFigure(obj, selected) : buildProp(obj, selected);
  // The object's origin is its pivot: the feet, or the hips.
  if (obj.pivot === "hips") inner.position.y = -HIP_HEIGHT;
  node.add(inner);
  node.position.set(...obj.position);
  node.rotation.set(obj.rotation[0] * DEG, obj.rotation[1] * DEG, obj.rotation[2] * DEG);
  return node;
}
