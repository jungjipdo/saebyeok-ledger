// Opening shot: the 3D headline (crisp CanvasTexture plane), a glass torus "O" and a faceted
// dawn prism replacing the O.glb / N.glb letters, mouse tilt on the headline, and the DOM
// tagline + scroll hint choreography.
import * as THREE from "three";
import { gsap, ScrollTrigger } from "./gsap";
import { at, sp, vh, vw } from "./lib";
import { titleMaterial, topLeftPlane, type Engine } from "./core";
import { makeTitleTexture } from "./textures";

export const HERO_TITLE_W = 10;
export const HERO_TITLE_H = 4.4;

export function facetedPrism() {
  const pts = [
    new THREE.Vector2(0, -1.3),
    new THREE.Vector2(0.62, -0.72),
    new THREE.Vector2(0.74, 0.38),
    new THREE.Vector2(0.48, 0.92),
    new THREE.Vector2(0, 1.32),
  ];
  const lathe = new THREE.LatheGeometry(pts, 6);
  const faceted = lathe.toNonIndexed();
  lathe.dispose();
  faceted.computeVertexNormals();
  return faceted;
}

export function initHero(E: Engine) {
  let title: THREE.Mesh | null = null;
  let ring: THREE.Mesh | null = null;
  let prism: THREE.Mesh | null = null;
  let tiltX: ((v: number) => void) | null = null;
  let tiltY: ((v: number) => void) | null = null;

  const heroText = E.q(".hero-text");
  const scrollDown = E.q(".bottom-fix .scroll-down");
  const scrollText = E.q(".bottom-fix .scroll-down .scroll-text");

  const domScroll = () => {
    E.gs(() => {
      if (heroText) {
        gsap.to(heroText, {
          y: window.innerWidth > 1024 ? 250 : "110vh",
          ease: window.innerWidth > 1024 ? "power2.inOut" : "none",
          scrollTrigger: { trigger: document.body, start: "top top", end: at(100), scrub: true },
        });
      }
      // nothing from the hero overlay may survive past the opening shot
      const kicker = heroText?.querySelector(".kicker");
      const desc = heroText?.querySelector(".desc");
      if (kicker) {
        gsap.fromTo(kicker, { opacity: 1, y: 0 }, {
          opacity: 0, y: -60, ease: "none", immediateRender: false,
          scrollTrigger: { trigger: document.body, start: at(10), end: at(55), scrub: true },
        });
      }
      if (desc) {
        gsap.fromTo(desc, { opacity: 1 }, {
          opacity: 0, ease: "none", immediateRender: false,
          scrollTrigger: { trigger: document.body, start: at(35), end: at(95), scrub: true },
        });
      }
      ScrollTrigger.create({
        trigger: document.body,
        start: "top top",
        end: at(20),
        once: true,
        onEnter: () => {
          if (scrollText) E.gs(() => gsap.to(scrollText, { opacity: 0, display: "none", ease: "power2.inOut", duration: 0.7 }));
        },
      });
      ScrollTrigger.create({
        trigger: document.body,
        start: at(180),
        once: true,
        onEnter: () => {
          if (scrollDown) E.gs(() => gsap.to(scrollDown, { opacity: 0, display: "none", ease: "power2.inOut", duration: 0.7 }));
        },
      });
    });
  };

  const lettersScroll = () => {
    if (!ring || !prism) return;
    const o = ring;
    const n = prism;
    E.gs(() => {
      gsap.to(o.rotation, { y: Math.PI * 2, repeat: -1, ease: "none", duration: 20 });
      gsap.to(n.rotation, { y: Math.PI * 2, repeat: -1, ease: "none", duration: 25 });
      gsap.to(o.position, {
        y: -1.5,
        ease: "power2.inOut",
        immediateRender: false,
        // the original mixes vw(100) with vh(200) here
        scrollTrigger: { trigger: document.body, start: "top top", end: () => `${Math.min(vw(100), vh(200))} top`, scrub: true },
      });
      gsap.to(n.position, {
        y: -1,
        ease: "power2.inOut",
        scrollTrigger: { trigger: document.body, start: () => "top top", end: () => `${sp(200)} top`, scrub: true },
      });
    });
  };

  const onMouse = (e: Event) => {
    const me = e as MouseEvent;
    if (!tiltX || !tiltY) return;
    const cx = window.innerWidth / 2;
    const cy = window.innerHeight / 2;
    tiltX((me.clientY - cy) / cy / 10);
    tiltY(-((me.clientX - cx) / cx) / 20);
  };

  const create = () => {
    const scene = E.S.scene;
    const glass = E.S.glass;
    if (!scene || !glass) return;

    const lines = E.opts.content.heroTitleLines.filter(Boolean);
    const tex = E.canvasTex(makeTitleTexture(lines, { width: 2048, height: Math.round((2048 * HERO_TITLE_H) / HERO_TITLE_W), weight: 700 }));
    title = new THREE.Mesh(topLeftPlane(HERO_TITLE_W, HERO_TITLE_H), titleMaterial(tex.texture));
    title.position.set(-3, -4.3, 20);
    title.rotation.set(-0.056757157822093375, -0.045350236677875716, -0.002575829155161118);
    title.visible = window.innerWidth > 1024;
    scene.add(title);
    const t = title;
    E.gs(() => {
      tiltX = gsap.quickTo(t.rotation, "x", { duration: 2, ease: "power2.out" });
      tiltY = gsap.quickTo(t.rotation, "y", { duration: 2, ease: "power2.out" });
    });

    ring = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.34, 48, 160), glass);
    ring.position.set(0, -4.5, 21.5);
    ring.rotation.set(0.2, 0, 0);
    prism = new THREE.Mesh(facetedPrism(), glass);
    prism.scale.setScalar(0.95);
    prism.position.set(5, -7.2, 21.5);
    prism.rotation.set(-0.2, 0, 0);
    scene.add(ring, prism);
    lettersScroll();
    E.listen(window, "mousemove", onMouse, { passive: true });
    domScroll();
  };

  E.store.on(({ name }) => {
    if (name === "sceneCreate") create();
    if (name === "bunnyLoad" && heroText) E.gs(() => gsap.to(heroText, { opacity: 1, duration: 0.4, delay: 0.5 }));
  });
}
