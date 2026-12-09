// Opening shot: the 3D headline (crisp ivory CanvasTexture plane, upper-left), a glossy Solana
// 3-bar emblem inside a glowing dawn horizon ring on the far right (never over a letter),
// mouse tilt on the headline, and the DOM tagline + scroll hint choreography.
import * as THREE from "three";
import { gsap, ScrollTrigger } from "./gsap";
import { at, sp, vh, vw } from "./lib";
import { titleMaterial, topLeftPlane, type Engine } from "./core";
import { makeTitleTexture } from "./textures";
import { dawnRing, solanaLogo } from "./models";

/** Narrower than the original 10 units so the right third of the frame stays free for the emblem. */
export const HERO_TITLE_W = 8.8;
export const HERO_TITLE_H = 4.2;
export const IVORY = "#F4F7FF";
/** Emblem sits right of the title's right edge (-3 + 8.8 = 5.8) with >1.5 units of air. */
const EMBLEM = { x: 8.3, y: -4.1, z: 21.5 };

export function initHero(E: Engine) {
  let title: THREE.Mesh | null = null;
  let emblem: THREE.Group | null = null;
  let halo: THREE.Group | null = null;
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

  const lettersScroll = (group: THREE.Group) => {
    if (!emblem || !halo) return;
    const o = emblem;
    const n = halo;
    E.gs(() => {
      const idle = gsap.timeline({ paused: true });
      idle.to(o.rotation, { y: `+=${Math.PI * 2}`, repeat: -1, ease: "none", duration: 20 }, 0);
      idle.to(n.rotation, { z: `+=${Math.PI * 2}`, repeat: -1, ease: "none", duration: 25 }, 0);
      idle.to(n.scale, { x: 1.06, y: 1.06, z: 1.06, repeat: -1, yoyo: true, duration: 2.6, ease: "sine.inOut" }, 0);
      E.onRange(0, 160, (active) => {
        group.visible = active;
        idle.paused(!active);
        if (active) window.addEventListener("mousemove", onMouse, { passive: true });
        else window.removeEventListener("mousemove", onMouse);
      });
      gsap.to(o.position, {
        y: EMBLEM.y + 3,
        ease: "power2.inOut",
        immediateRender: false,
        // the original mixes vw(100) with vh(200) here
        scrollTrigger: { trigger: document.body, start: "top top", end: () => `${Math.min(vw(100), vh(200))} top`, scrub: true },
      });
      gsap.to(n.position, {
        y: EMBLEM.y + 3,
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
    if (!scene) return;

    const lines = E.opts.content.heroTitleLines.filter(Boolean);
    const tex = E.canvasTex(makeTitleTexture(lines, { width: 2048, height: Math.round((2048 * HERO_TITLE_H) / HERO_TITLE_W), weight: 700, color: IVORY }));
    title = new THREE.Mesh(topLeftPlane(HERO_TITLE_W, HERO_TITLE_H), titleMaterial(tex.texture));
    title.position.set(-3, -4.3, 20);
    title.rotation.set(-0.056757157822093375, -0.045350236677875716, -0.002575829155161118);
    title.visible = window.innerWidth > 1024;
    const group = new THREE.Group();
    group.add(title);
    scene.add(group);
    const t = title;
    E.gs(() => {
      tiltX = gsap.quickTo(t.rotation, "x", { duration: 2, ease: "power2.out" });
      tiltY = gsap.quickTo(t.rotation, "y", { duration: 2, ease: "power2.out" });
    });

    emblem = solanaLogo(E);
    emblem.scale.setScalar(0.85);
    emblem.position.set(EMBLEM.x, EMBLEM.y, EMBLEM.z);
    emblem.rotation.set(0.12, -0.35, 0);
    halo = dawnRing(E, 1.3);
    halo.position.set(EMBLEM.x, EMBLEM.y, EMBLEM.z - 0.4);
    halo.rotation.set(0.15, -0.25, 0);
    group.add(emblem, halo);
    lettersScroll(group);
    domScroll();
  };

  E.store.on(({ name }) => {
    if (name === "sceneCreate") create();
    if (name === "bunnyLoad" && heroText) E.gs(() => gsap.to(heroText, { opacity: 1, duration: 0.35 }));
  });
}
