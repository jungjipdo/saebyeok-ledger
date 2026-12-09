// Engine context, renderer, scene, procedural environment maps and the two shared glass
// materials. Mirrors the original "sceneCreater" component, but every resource is tracked
// so the landing can be torn down completely on route change.
import * as THREE from "three";
import type { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { gsap } from "./gsap";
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
  clock: THREE.Clock;
}

type FrameFn = (delta: number, elapsed: number) => void;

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
  raf: number;
}

export function createEngine(root: HTMLElement, opts: EngineOptions, device: DeviceInfo): Engine {
  const ctx = gsap.context(() => {});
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
      clock: new THREE.Clock(),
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
    raf: 0,
  };
  return E;
}

export function glassMaterial(envMap: THREE.Texture) {
  return new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    transmission: 1,
    roughness: 0.25,
    thickness: 0.35,
    ior: 1.5,
    clearcoat: 1,
    clearcoatRoughness: 0.1,
    envMap,
    envMapIntensity: 1.4,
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
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.appendChild(renderer.domElement);
  E.S.renderer = renderer;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xcad6ec);
  E.S.scene = scene;

  const hdri = E.texture(makeStudioHdri("a"));
  const hdri2 = E.texture(makeStudioHdri("b"));
  E.S.hdri = hdri;
  E.S.hdri2 = hdri2;
  scene.environment = hdri;
  E.S.glass = glassMaterial(hdri);
  E.S.glass2 = glassMaterial(hdri2);

  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  E.store.on(({ name }) => {
    if (name === "controlCreate") startLoop(E);
  });
  E.store.act("sceneCreate");
  for (const t of E.canvasTextures) t.texture.anisotropy = Math.min(8, maxAniso);
}

function startLoop(E: Engine) {
  const tick = () => {
    if (E.destroyed) return;
    E.raf = requestAnimationFrame(tick);
    const { renderer, scene, camera, controls, clock } = E.S;
    if (!renderer || !scene || !camera) return;
    const delta = Math.min(clock.getDelta(), 0.1);
    const elapsed = clock.elapsedTime;
    controls?.update();
    for (const fn of E.frameFns) fn(delta, elapsed);
    renderer.render(scene, camera);
  };
  tick();
}

/** Anchors a plane's geometry at its top-left corner, like the original SVG titles. */
export function topLeftPlane(width: number, height: number) {
  const geo = new THREE.PlaneGeometry(width, height, 1, 1);
  geo.translate(width / 2, -height / 2, 0);
  return geo;
}

/** Opaque, alpha-to-coverage text material: crisp under MSAA and visible to the transmission pass. */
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
