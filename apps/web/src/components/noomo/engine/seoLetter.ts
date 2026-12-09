// Glass torus-knot ribbon that flies in beside the info block (seoHomeBlock's 3D part,
// replacing the glass "M.glb").
import * as THREE from "three";
import { gsap, ScrollTrigger } from "./gsap";
import { sp } from "./lib";
import type { Engine } from "./core";

export function initSeoLetter(E: Engine) {
  let holder: THREE.Group | null = null;
  let letter: THREE.Mesh | null = null;

  const animate = () => {
    if (!holder || !letter) return;
    const h = holder;
    const l = letter;
    E.gs(() => {
      const tl = gsap.timeline();
      // The original M.glb sat ~18 units out at z=-16 (behind where our backdrop turns), so the
      // knot now flies into the right-centre of the frame beside .home-info-block instead.
      tl.fromTo(h.position, { x: 32, y: 18.5, z: -6 }, {
        duration: 1,
        x: 24.7,
        y: 19.8,
        z: -6.5,
        ease: "power2.inOut",
        scrollTrigger: { trigger: document.body, start: () => `${sp(900)} top`, end: () => `${sp(1000)} top`, scrub: true, invalidateOnRefresh: true },
      })
        .fromTo(h.position, { x: 24.7, y: 19.8, z: -6.5 }, {
          x: 24.7,
          y: 18.2,
          z: -6.5,
          ease: "none",
          scrollTrigger: { trigger: document.body, start: () => `${sp(1100)} top`, end: () => `${sp(1200)} top`, scrub: true, invalidateOnRefresh: true },
        })
        .fromTo(h.position, { x: 32, y: 18.5, z: -6 }, { x: 32, y: 18.5, z: -6 });
      gsap.to(l.position, { duration: 10, x: l.position.x + 0.02, y: l.position.y + 0.5, repeat: -1, yoyo: true, ease: "sine.inOut" });
      gsap.to(l.rotation, { y: `+=${Math.PI * 2}`, repeat: -1, ease: "none", duration: 10 });
      ScrollTrigger.create({
        trigger: document.body,
        start: () => `${sp(860)} top`,
        end: () => `${sp(1240)} top`,
        onEnter: () => { l.visible = true; },
        onLeave: () => { if (window.innerWidth > 1024) l.visible = false; },
        onEnterBack: () => { l.visible = true; },
        onLeaveBack: () => { l.visible = false; },
      });
    });
  };

  E.store.on(({ name }) => {
    if (name !== "controlCreate" || !E.S.scene) return;
    holder = new THREE.Group();
    letter = new THREE.Mesh(new THREE.TorusKnotGeometry(1.15, 0.34, 160, 28, 2, 3), E.S.glass ?? undefined);
    letter.position.set(0, 0, 0);
    letter.rotation.set(-0.2, 0, 0.1);
    // a (2,3) knot spans ~1.5 x radius; 0.45 keeps it ~60% of frame height at ~8.6 units
    letter.scale.setScalar(0.45);
    letter.visible = false;
    holder.add(letter);
    holder.position.set(32, 18.5, -6);
    E.S.scene.add(holder);
    animate();
  });
}
