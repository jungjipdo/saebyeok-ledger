// Milestones column ("sceneOldAwards"): four crisp milestone plates rise past the camera; as
// each one passes, its themed mini sculpture (shark, limit gate, Solana logo, bridge) pops in
// beside it and the plate goes fully opaque. A sparse ring/bar scatter stays clear of the text. Transforms are
// copied from the original awards column.
import * as THREE from "three";
import { gsap, ScrollTrigger } from "./gsap";
import { at, deg } from "./lib";
import type { Engine } from "./core";
import { makeMilestoneTexture } from "./textures";
import { bukangi, dawnRing, glassBar, gwanganBridge, limitGate, solanaLogo } from "./models";

type Six = [number, number, number, number, number, number];

/** Sparse scatter: 4 dawn rings + 4 glass bars (was 21 glass meshes). Kept off the text band. */
const SCATTER_RINGS: Six[] = [
  [3.3, -1.0, -1.6, 0.74, 3.18, 6.06],
  [3.4, -5.8, -3.8, 5.87, 3.27, 0.98],
  [3.0, -3.6, -2.7, 1.14, 2.84, 2.23],
  [3.2, -8.6, -3.0, 0.2, 0.1, 2.28],
];
const SCATTER_BARS: Six[] = [
  [3.6, -2.3, -1.6, 1.07, 1.5, 3.47],
  [2.8, -4.6, -2.5, 0.32, 3.24, 1.71],
  [3.9, -6.9, -2.2, 2.44, 5.86, 5.67],
  [2.6, -9.2, -2.0, 1.1, 1.12, 0.1],
];

const TILT = { x: deg(-2), y: deg(40), z: deg(-5) };
/** Plates are ~41% of the frame width at the column's 14.2-unit distance. */
const PLATE_PX_PER_UNIT = 350;
const PLATE_X = -0.6;
const PLATE_GAP = 2.5;
const TROPHY_X = 2.4;
const CAMERA_Y = 11.443;
const RISE = { start: 1680, end: 2060, fromY: 6.5 };
const RISE_TO_Y = CAMERA_Y + PLATE_GAP * 3; // plate 4 is centred in frame at the end of the rise
/** Scroll unit at which plate i is centred in the frame. */
const centred = (i: number) =>
  Math.round(RISE.start + ((CAMERA_Y + PLATE_GAP * i - RISE.fromY) / (RISE_TO_Y - RISE.fromY)) * (RISE.end - RISE.start));
const FLAT = { x: 0, y: 0, z: 0 };
const AWAY = { x: deg(2), y: deg(-40), z: deg(5) };

export function initAwardsScene(E: Engine) {
  const scene = E.S.scene;
  if (!scene) return;
  const column = new THREE.Group();
  let planes: THREE.Mesh[] = [];

  const show = (trophy: THREE.Object3D, scale: number, plane: THREE.Mesh) =>
    E.gs(() => {
      gsap.to(trophy.scale, { x: scale, y: scale, z: scale, duration: 0.4, ease: "power2.inOut" });
      gsap.to(plane.material, { opacity: 1, duration: 0.4, ease: "power2.inOut" });
    });
  const hide = (trophy: THREE.Object3D, plane: THREE.Mesh) =>
    E.gs(() => {
      gsap.to(trophy.scale, { x: 0, y: 0, z: 0, duration: 0.4, ease: "power2.inOut" });
      gsap.to(plane.material, { opacity: 0.6, duration: 0.4, ease: "power2.inOut" });
    });

  // plates
  const items = E.opts.content.milestonesSection.items;
  planes = items.slice(0, 4).map((item, i) => {
    const tex = E.canvasTex(makeMilestoneTexture(item, i));
    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(tex.canvas.width / PLATE_PX_PER_UNIT, tex.canvas.height / PLATE_PX_PER_UNIT, 1),
      new THREE.MeshBasicMaterial({ map: tex.texture, transparent: true, opacity: 0.6, toneMapped: false, side: THREE.DoubleSide }),
    );
    plane.position.set(PLATE_X, -PLATE_GAP * i, 0);
    plane.rotation.set(TILT.x, TILT.y, TILT.z);
    column.add(plane);
    return plane;
  });
  column.position.set(24, 7.5, -10);
  column.rotation.set(-0.07768455321232161, 0.010347156116085733, 0.0008054205432543151);
  column.visible = false;
  scene.add(column);

  // sparse scatter (shared geometries via the model kit)
  for (const [x, y, z, rx, ry, rz] of SCATTER_RINGS) {
    const o = dawnRing(E, 0.18);
    o.position.set(x, y + 1, z);
    o.rotation.set(rx, ry, rz);
    column.add(o);
  }
  for (const [x, y, z, rx, ry, rz] of SCATTER_BARS) {
    const o = glassBar(E);
    o.position.set(x, y + 1, z);
    o.rotation.set(rx, ry, rz);
    column.add(o);
  }

  // themed minis beside each plate: 부캉이, 3-ring gate, Solana logo, bridge arch
  const holder = (child: THREE.Object3D, i: number, rot: [number, number, number]) => {
    const h = new THREE.Group();
    h.add(child);
    h.scale.set(0, 0, 0);
    h.position.set(TROPHY_X, -PLATE_GAP * i, 1);
    h.rotation.set(...rot);
    column.add(h);
    return h;
  };
  const shark = bukangi(E);
  const crown = holder(shark.group, 0, [deg(-4), deg(-25), deg(-6)]);
  const shield = holder(limitGate(E).group, 1, [deg(-4), 0, deg(-10)]);
  const twins = holder(solanaLogo(E), 2, [deg(-10), deg(-15), deg(-6)]);
  const bridge = gwanganBridge(E, true);
  bridge.position.y = -0.8;
  const spire = holder(bridge, 3, [deg(-6), deg(-30), deg(-4)]);

  const [p1, p2, p3, p4] = planes;
  if (!p1 || !p2 || !p3 || !p4) return;

  E.gs(() => {
    const rise = gsap.timeline();
    const tilt = gsap.timeline();
    const spin = gsap.timeline();
    const bob = gsap.timeline();
    spin.pause();
    bob.pause();

    const pop = (a: number, b: number, trophy: THREE.Object3D, scale: number, plane: THREE.Mesh) =>
      ScrollTrigger.create({
        trigger: document.body,
        start: at(a),
        end: at(b),
        onEnter: () => show(trophy, scale, plane),
        onEnterBack: () => show(trophy, scale, plane),
        onLeaveBack: () => hide(trophy, plane),
      });
    // trophies (~1.0-1.3 units tall) pop just before their plate reaches the centre
    const c = [0, 1, 2, 3].map(centred);
    pop(c[0] - 60, c[0] + 30, crown, 0.4, p1);
    pop(c[1] - 60, c[1] + 30, shield, 0.45, p2);
    pop(c[2] - 60, c[2] + 30, twins, 0.5, p3);
    pop(c[3] - 60, c[3] + 50, spire, 0.4, p4);

    spin.to([crown.rotation, shield.rotation], { y: `+=${2 * Math.PI}`, ease: "none", repeat: -1, duration: 10 });
    bob.to([twins.position, spire.position], { y: (_i: number, t: THREE.Vector3) => t.y + 0.2, ease: "sine.inOut", repeat: -1, yoyo: true, duration: 5 }, 0);
    bob.to([twins.rotation, spire.rotation], { y: (_i: number, t: THREE.Euler) => t.y + 0.08, ease: "sine.inOut", repeat: -1, yoyo: true, duration: 5 }, 0);
    bob.fromTo(shark.tail.rotation, { y: -0.35 }, { y: 0.35, ease: "sine.inOut", repeat: -1, yoyo: true, duration: 0.6 }, 0);

    E.onRange(RISE.start, RISE.end + 150, (active) => { column.visible = active; });
    E.onRange(RISE.start, RISE.end, (active) => {
      spin.paused(!active);
      bob.paused(!active);
    });

    // each plate turns to face the camera as it reaches the centre, then turns away
    const turn = (plane: THREE.Mesh, inA: number, inB: number, outA: number, outB: number) => {
      tilt.fromTo(plane.rotation, { ...TILT }, {
        ...FLAT,
        ease: "none",
        scrollTrigger: { trigger: document.body, start: at(inA), end: at(inB), scrub: true },
      }).fromTo(plane.rotation, { ...FLAT }, {
        ...AWAY,
        ease: "none",
        scrollTrigger: { trigger: document.body, start: at(outA), end: at(outB), scrub: true },
      });
    };
    [p1, p2, p3, p4].forEach((p, i) => turn(p, c[i] - 80, c[i], c[i] + 15, c[i] + 110));

    rise
      .fromTo(column.position, { x: 23.15, y: RISE.fromY, z: -10 }, {
        x: 23.15, y: RISE_TO_Y, z: -10, ease: "none",
        scrollTrigger: {
          trigger: document.body, start: at(RISE.start), end: at(RISE.end), scrub: true,
        },
      })
      .fromTo(column.position, { x: 23.15, y: RISE_TO_Y, z: -10 }, {
        x: 23.15, y: RISE_TO_Y + 3, z: -10, ease: "none",
        scrollTrigger: { trigger: document.body, start: at(RISE.end), end: at(RISE.end + 100), scrub: true },
      })
      .fromTo(column.position, { x: 23.15, y: RISE_TO_Y + 3, z: -10 }, {
        x: 23.15, y: RISE_TO_Y + 6, z: -10, ease: "none",
        scrollTrigger: { trigger: document.body, start: at(RISE.end + 100), end: at(RISE.end + 150), scrub: true },
      })
      .fromTo(column.position, { x: 23.15, y: 6.5, z: -10 }, { x: 23.15, y: 6.5, z: -10 });
  });
  E.refresh();
}
