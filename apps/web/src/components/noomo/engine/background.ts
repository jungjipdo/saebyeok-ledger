// Backdrop: a gently bowed card (replacing BG2.glb) wearing a procedural periwinkle-lavender-
// ivory gradient with a dawn glow, drifting and turning over the first 200 scroll units;
// plus the single (very weak) directional light from the original.
import * as THREE from "three";
import { gsap } from "./gsap";
import { at } from "./lib";
import type { Engine } from "./core";
import { makeBackdropTexture } from "./textures";

function bowedPlane() {
  const w = 20;
  const h = 12;
  const geo = new THREE.PlaneGeometry(w, h, 96, 48);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i) / (w / 2);
    const y = pos.getY(i) / (h / 2);
    // cyclorama bow: edges curl toward the camera, a touch of vertical sag
    pos.setZ(i, 2.4 * x * x + 0.6 * y * y);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

export function initBackground(E: Engine) {
  let model: THREE.Mesh | null = null;
  const timelines: gsap.core.Timeline[] = [];

  const animate = () => {
    if (!model) return;
    const m = model;
    E.gs(() => {
      const st = () => ({ trigger: document.body, start: at(0), end: at(200), scrub: true });
      const a = gsap.timeline();
      a.fromTo(m.position, { x: 4, y: -25, z: -20 }, { x: 16, y: -16, z: -20, ease: "power2.inOut", scrollTrigger: st() })
        .fromTo(m.position, { x: 4, y: -25, z: -20 }, { x: 4, y: -25, z: -20 });
      const b = gsap.timeline();
      b.fromTo(m.rotation, { y: 0 }, { y: -0.87266, ease: "power2.inOut", scrollTrigger: st() })
        .fromTo(m.rotation, { y: 0 }, { y: 0 });
      timelines.push(a, b);
    });
  };

  const create = () => {
    const scene = E.S.scene;
    if (!scene) return;
    const texture = E.texture(makeBackdropTexture());
    // pure backdrop: drawn first (renderOrder -10) without depth, so its bowed surface can
    // never clip sculptures that sit "behind" it once it has turned (x > ~24 at z ~ -10)
    const material = new THREE.MeshBasicMaterial({ map: texture, color: 0xffffff, toneMapped: false, depthWrite: false, depthTest: false });
    model = new THREE.Mesh(bowedPlane(), material);
    model.position.set(4, -25, -20);
    model.scale.set(7, 7, 7);
    model.renderOrder = -10;
    scene.add(model);
    animate();
  };

  E.store.on(({ name }) => {
    if (name === "triggerGoToWork" && model) {
      // the depth-less backdrop must stay opaque (a transparent pass would paint over the scene);
      // the route curtain covers it, so just drop it once the islands have flown off
      const m = model;
      E.gs(() => gsap.delayedCall(1, () => { m.visible = false; }));
      timelines.forEach((tl) => tl.getChildren().forEach((c) => c.scrollTrigger?.disable(false)));
    }
    if (name === "sceneCreate") create();
  });
}

export function initLight(E: Engine) {
  E.store.on(({ name }) => {
    if (name !== "sceneCreate" || !E.S.scene) return;
    const light = new THREE.DirectionalLight(0xffffff, 0.01);
    light.color.setHSL(0.1, 1, 0.95);
    light.position.set(1, 1.75, 0);
    light.position.multiplyScalar(30);
    E.S.scene.add(light);
  });
}
