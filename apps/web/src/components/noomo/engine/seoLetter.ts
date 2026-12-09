// Solana / dawn emblem that flies into the upper-right beside the info block (seoHomeBlock's 3D
// part, replacing the glass "M.glb"). Kept in the upper band so it never crosses the copy.
import * as THREE from "three";
import { gsap } from "./gsap";
import { sp } from "./lib";
import type { Engine } from "./core";
import { dawnRing, solanaLogo } from "./models";

const FROM = { x: 32, y: 20.4, z: -6 };
const REST = { x: 25.0, y: 20.9, z: -6.5 };
const DROP_Y = 19.6;

export function initSeoLetter(E: Engine) {
  let holder: THREE.Group | null = null;
  let letter: THREE.Group | null = null;

  const animate = () => {
    if (!holder || !letter) return;
    const h = holder;
    const l = letter;
    E.gs(() => {
      const tl = gsap.timeline();
      // The original M.glb sat ~18 units out at z=-16 (behind where our backdrop turns), so the
      // knot now flies into the right-centre of the frame beside .home-info-block instead.
      tl.fromTo(h.position, { ...FROM }, {
        duration: 1,
        ...REST,
        ease: "power2.inOut",
        scrollTrigger: { trigger: document.body, start: () => `${sp(900)} top`, end: () => `${sp(1000)} top`, scrub: true, invalidateOnRefresh: true },
      })
        .fromTo(h.position, { ...REST }, {
          ...REST,
          y: DROP_Y,
          ease: "none",
          scrollTrigger: { trigger: document.body, start: () => `${sp(1100)} top`, end: () => `${sp(1200)} top`, scrub: true, invalidateOnRefresh: true },
        })
        .fromTo(h.position, { ...FROM }, { ...FROM });
      const idle = gsap.timeline({ paused: true });
      idle.to(l.position, { duration: 8, x: l.position.x + 0.02, y: l.position.y + 0.25, repeat: -1, yoyo: true, ease: "sine.inOut" }, 0);
      idle.to(l.rotation, { y: `+=${Math.PI * 2}`, repeat: -1, ease: "none", duration: 16 }, 0);
      E.onRange(860, 1240, (active) => {
        h.visible = active;
        idle.paused(!active);
      });
    });
  };

  E.store.on(({ name }) => {
    if (name !== "controlCreate" || !E.S.scene) return;
    holder = new THREE.Group();
    letter = new THREE.Group();
    const logo = solanaLogo(E);
    const ring = dawnRing(E, 1.45);
    ring.position.z = -0.35;
    letter.add(logo, ring);
    letter.rotation.set(-0.12, 0, 0.06);
    letter.scale.setScalar(0.6);
    holder.add(letter);
    holder.position.set(FROM.x, FROM.y, FROM.z);
    E.S.scene.add(holder);
    animate();
  });
}
