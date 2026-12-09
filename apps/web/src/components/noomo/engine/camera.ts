// Scroll-driven camera rig: camera position and OrbitControls target each follow
// eight scrubbed segments (values copied from the original sceneCamera / sceneControl).
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { gsap, ScrollTrigger } from "./gsap";
import { sp } from "./lib";
import type { Engine } from "./core";

type V3 = { x: number; y: number; z: number };
interface Segment {
  name: string;
  from: V3;
  to: V3;
  range: [number, number | ((w: number) => number)];
}

const videoEnd = (w: number) => (w > 1600 ? 1200 : 1250);

// Desktop values (the 3D branch only runs on desktop).
export const CAMERA_PATH: Segment[] = [
  { name: "joystick", from: { x: 2.093, y: -4.505, z: 44.601 }, to: { x: -2.484, y: 3.733, z: 30.641 }, range: [0, 200] },
  { name: "middle", from: { x: -2.484, y: 3.733, z: 30.641 }, to: { x: -1.475, y: 9.953, z: 18.201 }, range: [205, 400] },
  { name: "space", from: { x: -1.475, y: 9.953, z: 18.201 }, to: { x: 0.783, y: 14.749, z: 13.3 }, range: [405, 600] },
  { name: "bunny", from: { x: 0.783, y: 14.749, z: 13.3 }, to: { x: 4.024, y: 22.301, z: 7.031 }, range: [605, 800] },
  { name: "seo", from: { x: 4.024, y: 22.301, z: 7.031 }, to: { x: 23.346, y: 20.432, z: 2.102 }, range: [805, 1000] },
  { name: "video", from: { x: 23.346, y: 20.432, z: 2.102 }, to: { x: 23.321, y: 15.607, z: 3.911 }, range: [1005, videoEnd] },
  { name: "reviews", from: { x: 23.321, y: 15.607, z: 3.911 }, to: { x: 23.312, y: 14.16, z: 4.024 }, range: [1300, 1500] },
  { name: "awards", from: { x: 23.312, y: 14.16, z: 4.024 }, to: { x: 23.292, y: 11.443, z: 4.236 }, range: [1600, 1800] },
];

export const TARGET_PATH: Segment[] = [
  { name: "joystick", from: { x: 4.093, y: -7.005, z: 0.601 }, to: { x: 7.958, y: -0.55, z: 1.019 }, range: [0, 200] },
  { name: "middle", from: { x: 7.958, y: -0.55, z: 1.019 }, to: { x: 14.485, y: 5.069, z: -2.278 }, range: [205, 400] },
  { name: "space", from: { x: 14.485, y: 5.069, z: -2.278 }, to: { x: 15.777, y: 12.603, z: -0.428 }, range: [405, 600] },
  { name: "bunny", from: { x: 15.777, y: 12.603, z: -0.428 }, to: { x: 17.443, y: 20.712, z: 0.431 }, range: [605, 800] },
  { name: "seo", from: { x: 17.443, y: 20.712, z: 0.431 }, to: { x: 23.342, y: 20.293, z: 1.263 }, range: [805, 1000] },
  { name: "video", from: { x: 23.342, y: 20.293, z: 1.263 }, to: { x: 23.301, y: 15.457, z: 1.984 }, range: [1005, videoEnd] },
  { name: "reviews", from: { x: 23.301, y: 15.457, z: 1.984 }, to: { x: 23.292, y: 14.01, z: 2.097 }, range: [1300, 1500] },
  { name: "awards", from: { x: 23.292, y: 14.01, z: 2.097 }, to: { x: 23.272, y: 11.293, z: 2.309 }, range: [1600, 1800] },
];

/** One scrubbed fromTo per segment inside a single timeline; each "from" is the previous "to". */
function buildPath(E: Engine, target: THREE.Vector3, path: Segment[]) {
  let timeline: gsap.core.Timeline | null = null;
  E.gs(() => {
    timeline = gsap.timeline({ paused: false });
    let prev: V3 | null = null;
    for (const seg of path) {
      const from = prev ?? seg.from;
      const end = seg.range[1];
      timeline.fromTo(target, { ...from }, {
        ...seg.to,
        ease: "power2.inOut",
        immediateRender: false,
        scrollTrigger: {
          trigger: document.body,
          start: () => `${sp(seg.range[0])} top`,
          end: () => `${sp(typeof end === "function" ? end(window.innerWidth) : end)} top`,
          scrub: true,
          invalidateOnRefresh: true,
        },
      });
      prev = seg.to;
    }
  });
  E.refresh();
  return timeline as gsap.core.Timeline | null;
}

const disableAll = (tl: gsap.core.Timeline | null) =>
  tl?.getChildren().forEach((c) => c.scrollTrigger?.disable(false));

export function initCameraRig(E: Engine) {
  let cameraTl: gsap.core.Timeline | null = null;
  let targetTl: gsap.core.Timeline | null = null;

  let resizeRaf = 0;
  const resize = () => {
    resizeRaf = 0;
    const { camera, renderer } = E.S;
    if (!camera || !renderer) return;
    camera.aspect = window.innerWidth / window.innerHeight;
    renderer.setSize(window.innerWidth, window.innerHeight);
    camera.updateProjectionMatrix();
  };

  const resetAtTop = () => {
    if (window.scrollY >= 2) return;
    const eye = CAMERA_PATH[0].from;
    const target = TARGET_PATH[0].from;
    E.S.camera?.position.set(eye.x, eye.y, eye.z);
    E.S.controls?.target.set(target.x, target.y, target.z);
  };
  ScrollTrigger.addEventListener("refresh", resetAtTop);
  E.cleanups.push(() => ScrollTrigger.removeEventListener("refresh", resetAtTop));

  const createCamera = () => {
    const rig = new THREE.Group();
    const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.01, 1000);
    camera.position.set(2.093, -4.505, 44.601);
    camera.setFocalLength(60);
    rig.add(camera);
    E.S.camera = camera;
    E.listen(window, "resize", () => {
      if (!resizeRaf) resizeRaf = requestAnimationFrame(resize);
    });
    E.cleanups.push(() => cancelAnimationFrame(resizeRaf));
    E.store.act("cameraCreate");
  };

  const createControls = () => {
    const { camera, renderer } = E.S;
    if (!camera || !renderer) return;
    const controls = new OrbitControls(camera, renderer.domElement);
    const t = TARGET_PATH[0].from;
    controls.target.set(t.x, t.y, t.z);
    controls.enabled = false;
    E.S.controls = controls;
    E.store.act("controlCreate");
  };

  const startCamera = () => {
    const camera = E.S.camera;
    if (!camera || cameraTl) return;
    const p = CAMERA_PATH[0].from;
    camera.position.set(p.x, p.y, p.z);
    cameraTl = buildPath(E, camera.position, CAMERA_PATH);
  };

  const startTarget = () => {
    const controls = E.S.controls;
    if (!controls || targetTl) return;
    const t = TARGET_PATH[0].from;
    controls.target.set(t.x, t.y, t.z);
    targetTl = buildPath(E, controls.target, TARGET_PATH);
  };

  E.store.on(({ name }) => {
    if (name === "triggerGoToWork") {
      disableAll(cameraTl);
      disableAll(targetTl);
    }
    if (name === "sceneCreate") {
      if (!E.S.camera) createCamera();
      if (E.store.preloaderDone) startCamera();
    }
    if (name === "cameraCreate") {
      createControls();
      if (E.store.preloaderDone) startTarget();
    }
    if (name === "preloaderSet") {
      startCamera();
      startTarget();
    }
  });
}
