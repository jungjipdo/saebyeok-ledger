// Engine context, renderer, scene, procedural environment maps and the two shared glass
// materials. Mirrors the original "sceneCreater" component, but every resource is tracked
// so the landing can be torn down completely on route change.
import * as THREE from "three";
import type { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { gsap, ScrollSmoother, ScrollTrigger } from "./gsap";
import type { DeviceInfo } from "./lib";
import { Store } from "./store";
import { makeStudioHdri, type CanvasTex } from "./textures";
import type { EngineOptions } from "../types";

export interface SceneState {
  renderer: THREE.WebGLRenderer | null;
  scene: THREE.Scene | null;
  camera: THREE.PerspectiveCamera | null;
  controls: OrbitControls | null;
  hdri: THREE.Texture | null;
  hdri2: THREE.Texture | null;
  glass: THREE.MeshPhysicalMaterial | null;
  glass2: THREE.MeshPhysicalMaterial | null;
  /** Curved backdrop material; its colour is driven by the dawn→morning theme. */
  backdrop: THREE.MeshBasicMaterial | null;
}

type FrameFn = () => void;

const SCENE_END = 2320;
function scrollUnit() {
  const offset = ScrollSmoother.get()?.scrollTop() ?? window.scrollY;
  return offset * 100 / Math.max(1, Math.min(window.innerHeight, window.innerWidth));
}

export interface Engine {
  root: HTMLElement;
  opts: EngineOptions;
  device: DeviceInfo;
  store: Store;
  ctx: gsap.Context;
  S: SceneState;
  destroyed: boolean;
  /** Runs `fn` inside the master gsap.context so ctx.revert() kills it. */
  gs: <T>(fn: () => T) => T;
  q: <T extends Element = HTMLElement>(sel: string) => T | null;
  qa: <T extends Element = HTMLElement>(sel: string) => T[];
  listen: (target: EventTarget, type: string, fn: EventListenerOrEventListenerObject, opts?: AddEventListenerOptions | boolean) => void;
  ticker: (fn: gsap.TickerCallback) => void;
  timeout: (fn: () => void, ms: number) => void;
  onFrame: (fn: FrameFn) => void;
  canvasTex: (t: CanvasTex) => CanvasTex;
  texture: <T extends THREE.Texture>(t: T) => T;
  cleanups: Array<() => void>;
  frameFns: FrameFn[];
  canvasTextures: CanvasTex[];
  textures: Set<THREE.Texture>;
  onRange: (start: number, end: number, toggle: (active: boolean) => void) => void;
  syncRanges: (unit: number) => void;
  refresh: () => void;
}

export function createEngine(root: HTMLElement, opts: EngineOptions, device: DeviceInfo): Engine {
  const ctx = gsap.context(() => {});
  let refreshRaf = 0;
  const ranges: Array<(unit: number) => void> = [];
  const E: Engine = {
    root,
    opts,
    device,
    store: new Store(),
    ctx,
    S: {
      renderer: null,
      scene: null,
      camera: null,
      controls: null,
      hdri: null,
      hdri2: null,
      glass: null,
      glass2: null,
      backdrop: null,
    },
    destroyed: false,
    gs: (fn) => ctx.add(fn),
    q: (sel) => root.querySelector(sel),
    qa: (sel) => Array.from(root.querySelectorAll(sel)),
    listen: (target, type, fn, o) => {
      target.addEventListener(type, fn, o);
      E.cleanups.push(() => target.removeEventListener(type, fn, o));
    },
    ticker: (fn) => {
      gsap.ticker.add(fn);
      E.cleanups.push(() => gsap.ticker.remove(fn));
    },
    timeout: (fn, ms) => {
      const id = window.setTimeout(() => {
        if (!E.destroyed) fn();
      }, ms);
      E.cleanups.push(() => window.clearTimeout(id));
    },
    onFrame: (fn) => {
      E.frameFns.push(fn);
    },
    canvasTex: (t) => {
      E.canvasTextures.push(t);
      E.textures.add(t.texture);
      return t;
    },
    texture: (t) => {
      E.textures.add(t);
      return t;
    },
    cleanups: [],
    frameFns: [],
    canvasTextures: [],
    textures: new Set(),
    onRange: (start, end, toggle) => {
      let active: boolean | undefined;
      const sync = (unit: number) => {
        const next = unit >= start && unit <= end;
        if (next === active) return;
        active = next;
        toggle(next);
      };
      ranges.push(sync);
      sync(document.hidden ? Infinity : scrollUnit());
      E.cleanups.push(() => sync(Infinity));
    },
    syncRanges: (unit) => { for (const sync of ranges) sync(unit); },
    refresh: () => {
      if (refreshRaf || E.destroyed) return;
      refreshRaf = requestAnimationFrame(() => {
        refreshRaf = 0;
        if (!E.destroyed) ScrollTrigger.refresh();
      });
    },
  };
  E.cleanups.push(() => cancelAnimationFrame(refreshRaf));
  return E;
}

export function glassMaterial(envMap: THREE.Texture | null) {
  return new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    transmission: 0,
    transparent: true,
    opacity: 0.64,
    depthWrite: false,
    roughness: 0.14,
    metalness: 0.12,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
    envMap,
    envMapIntensity: 1.45,
  });
}

/**
 * Builds the renderer + scene and the procedural HDRIs, then fires "sceneCreate" — the same
 * moment the original fired it after both HDRI downloads completed.
 */
export function createScene(E: Engine) {
  const container = E.q<HTMLDivElement>("#main-scene");
  if (!container) return;
  const renderer = new THREE.WebGLRenderer({
    powerPreference: "high-performance",
    premultipliedAlpha: false,
    stencil: false,
    antialias: true,
    alpha: false,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.appendChild(renderer.domElement);
  E.S.renderer = renderer;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b1328); // dawn start; theme.ts drives it with scroll
  E.S.scene = scene;

  const hdri = E.texture(makeStudioHdri("a"));
  const hdri2 = E.texture(makeStudioHdri("b"));
  E.S.hdri = hdri;
  E.S.hdri2 = hdri2;
  scene.environment = hdri;
  E.S.glass = glassMaterial(hdri);
  E.S.glass2 = glassMaterial(hdri2);

  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  E.store.act("sceneCreate");
  for (const t of E.canvasTextures) t.texture.anisotropy = Math.min(8, maxAniso);
}

export function startLoop(E: Engine) {
  let lastUnit = NaN;
  const tick = () => {
    const { renderer, scene, camera, controls } = E.S;
    if (E.destroyed || !renderer || !scene || !camera) return;
    const unit = document.hidden ? Infinity : scrollUnit();
    if (unit !== lastUnit) {
      E.syncRanges(unit);
      if (!Number.isFinite(lastUnit) || (unit > SCENE_END) !== (lastUnit > SCENE_END)) {
        renderer.domElement.style.visibility = unit > SCENE_END ? "hidden" : "";
      }
      lastUnit = unit;
    }
    if (unit > SCENE_END) return;
    controls?.update();
    camera.updateMatrixWorld();
    for (const fn of E.frameFns) fn();
    renderer.render(scene, camera);
  };
  E.ticker(tick);
  // Background tabs may stop ticking before the video receives another frame.
  E.listen(document, "visibilitychange", () => {
    if (document.hidden) {
      E.syncRanges(Infinity);
      lastUnit = NaN;
    }
  });
}

/** Anchors a plane's geometry at its top-left corner, like the original SVG titles. */
export function topLeftPlane(width: number, height: number) {
  const geo = new THREE.PlaneGeometry(width, height, 1, 1);
  geo.translate(width / 2, -height / 2, 0);
  return geo;
}

/** Opaque, alpha-to-coverage text material: crisp under MSAA. */
export function titleMaterial(map: THREE.Texture) {
  return new THREE.MeshBasicMaterial({
    map,
    transparent: false,
    alphaToCoverage: true,
    alphaTest: 0.02,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
}

/** Disposes every geometry, material and texture reachable from the scene plus tracked textures. */
export function disposeScene(E: Engine) {
  const { scene, renderer, controls } = E.S;
  const mats = new Set<THREE.Material>();
  const geos = new Set<THREE.BufferGeometry>();
  scene?.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.geometry) geos.add(mesh.geometry);
    const m = mesh.material;
    if (Array.isArray(m)) m.forEach((x) => mats.add(x));
    else if (m) mats.add(m);
  });
  if (E.S.glass) mats.add(E.S.glass);
  if (E.S.glass2) mats.add(E.S.glass2);
  for (const m of mats) {
    for (const v of Object.values(m)) {
      if (v instanceof THREE.Texture) E.textures.add(v);
    }
    const uniforms = (m as THREE.ShaderMaterial).uniforms;
    if (uniforms) {
      for (const u of Object.values(uniforms)) {
        if (u && u.value instanceof THREE.Texture) E.textures.add(u.value);
      }
    }
    m.dispose();
  }
  for (const g of geos) g.dispose();
  for (const t of E.textures) t.dispose();
  E.textures.clear();
  controls?.dispose();
  scene?.clear();
  if (renderer) {
    renderer.renderLists.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    renderer.domElement.remove();
  }
  E.S.renderer = null;
  E.S.scene = null;
  E.S.camera = null;
  E.S.controls = null;
}
