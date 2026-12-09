// Proofs: four beveled glass slabs (each with a crisp Devnet proof face) arc in along a GSAP
// motion path, the giant "ON-CHAIN PROOFS" headline rises, and the DOM paragraph is pinned
// to the projected top edge of that headline every frame.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { gsap } from "./gsap";
import { deg, sp } from "./lib";
import { titleMaterial, topLeftPlane, type Engine } from "./core";
import { makeProofCardTexture, makeTitleTexture } from "./textures";

const CARDS = [
  { proxy: ".proxy-test", rotationY: 120, path: [1300, 1750], rotY: [1320, 1770], rotXZ: [1500, 1850] },
  { proxy: ".proxy-test-2", rotationY: 120, path: [1325, 1775], rotY: [1345, 1795], rotXZ: [1525, 1875] },
  { proxy: ".proxy-test-3", rotationY: 130, path: [1350, 1800], rotY: [1370, 1820], rotXZ: [1550, 1900] },
  { proxy: ".proxy-test-4", rotationY: 140, path: [1375, 1825], rotY: [1395, 1845], rotXZ: [1575, 1925] },
] as const;
const GROUP_RISE = { from: { x: 20.8, y: 11, z: -5 }, to: { x: 20.8, y: 14.3, z: -5 }, range: [1380, 1500] as const };
const MOTION_PATH = [{ x: 10, y: -4 }, { x: 3.2, y: -1 }, { x: -7, y: -4 }];
const FACING = { y: 0.010347156116083892, z: 0.0008054205432541717, x: -0.07768455321232161 };

const TITLE_W = 3.75;
const TITLE_H = 0.82;
const CARD_W = 1.25;
const CARD_H = 1.5625;
/** Headline sits 1.4 units behind the card lane so a card swung to 140deg never cuts it. */
const TITLE_Z = -1.2;
/** Arc nudged down so the entering card clears the right-hand DOM paragraph. */
const PATH_Y_OFFSET = -0.55;
/** Paragraph rides 24px above the projected headline top. */
const TEXT_OFFSET_PX = -24;

const scrub = (a: number, b: number) => ({
  trigger: document.body,
  start: () => `${sp(a)} top`,
  end: () => `${sp(b)} top`,
  scrub: true,
  invalidateOnRefresh: true,
});

export function initTestimonials(E: Engine) {
  const textEl = E.q(".testimonails-text");
  const corners = [
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(TITLE_W, 0, 0),
    new THREE.Vector3(0, -TITLE_H, 0),
    new THREE.Vector3(TITLE_W, -TITLE_H, 0),
  ];
  const tmp = new THREE.Vector3();
  let group: THREE.Group | null = null;
  let title: THREE.Mesh | null = null;
  let cards: THREE.Group[] = [];

  // keep the paragraph aligned with the top of the 3D title
  const follow = () => {
    if (!textEl || !title || !E.S.camera) return;
    if (!(group && group.visible)) {
      textEl.style.transform = "translateY(190vh)";
      return;
    }
    title.updateWorldMatrix(true, false);
    let top = Infinity;
    for (const c of corners) {
      tmp.copy(c).applyMatrix4(title.matrixWorld).project(E.S.camera);
      top = Math.min(top, ((1 - tmp.y) * window.innerHeight) / 2);
    }
    textEl.style.transform = `translateY(${top + TEXT_OFFSET_PX}px)`;
  };

  const buildTitle = () => {
    if (!group) return;
    const lines = E.opts.content.proofsSection.titleLines.filter(Boolean);
    const tex = E.canvasTex(makeTitleTexture(lines, { width: 2048, height: Math.round((2048 * TITLE_H) / TITLE_W), weight: 700, lineHeight: 0.98 }));
    title = new THREE.Mesh(topLeftPlane(TITLE_W, TITLE_H), titleMaterial(tex.texture));
    title.position.set(-0.1, 0, TITLE_Z);
    title.rotation.set(-0.07768455321232161, 0.010347156116083892, 0.0008054205432541717);
    group.add(title);
    E.ticker(follow);
  };

  const buildCards = () => {
    if (!group || !E.S.glass) return;
    const slabGeo = new RoundedBoxGeometry(CARD_W, CARD_H, 0.07, 4, 0.03);
    const faceGeo = new THREE.PlaneGeometry(CARD_W * 0.985, CARD_H * 0.985);
    cards = CARDS.map((cfg, i) => {
      const data = E.opts.proofCards[i];
      const card = new THREE.Group();
      const inner = new THREE.Group();
      const slab = new THREE.Mesh(slabGeo, E.S.glass!);
      inner.add(slab);
      if (data) {
        const tex = E.canvasTex(makeProofCardTexture(data));
        const face = new THREE.Mesh(faceGeo, new THREE.MeshBasicMaterial({ map: tex.texture, transparent: true, toneMapped: false }));
        face.position.z = 0.038;
        face.renderOrder = 2;
        inner.add(face);
      }
      card.add(inner);
      card.position.set(10, -4 + PATH_Y_OFFSET, 0.2);
      card.rotation.y = deg(cfg.rotationY);
      card.rotation.z = deg(3);
      card.rotation.x = deg(-8);
      group!.add(card);
      return card;
    });
    group.visible = false;
  };

  const choreograph = () => {
    const proxies = CARDS.map((c) => E.q(c.proxy)).filter(Boolean) as HTMLElement[];
    if (!group || proxies.length !== 4) return;
    const g = group;
    E.gs(() => {
      const float = gsap.timeline();
      const inners = cards.map((c) => c.children[0]?.position).filter(Boolean) as THREE.Vector3[];
      if (inners.length > 0) {
        float.to(inners, { ease: "sine.inOut", y: "random([0.3, 0.4, 0.5])", duration: "random([2.5, 2, 3])", repeat: -1, yoyo: true });
        float.pause();
      }
      g.position.set(GROUP_RISE.from.x, GROUP_RISE.from.y, GROUP_RISE.from.z);
      gsap.timeline().fromTo(g.position, { ...GROUP_RISE.from }, {
        ...GROUP_RISE.to,
        ease: "power2.out",
        immediateRender: false,
        scrollTrigger: {
          ...scrub(GROUP_RISE.range[0], GROUP_RISE.range[1]),
          onEnter: () => { g.visible = true; float.play(); },
          onLeaveBack: () => { g.visible = false; float.pause(); },
        },
      });
      CARDS.forEach((cfg, i) => {
        const card = cards[i];
        const proxy = proxies[i];
        gsap.to(proxy, {
          ease: "none",
          motionPath: { path: MOTION_PATH, useRadians: true },
          immediateRender: false,
          scrollTrigger: scrub(cfg.path[0], cfg.path[1]),
          onUpdate: () => {
            const r = proxy.getBoundingClientRect();
            card.position.x = r.x;
            card.position.y = r.y + PATH_Y_OFFSET;
          },
        });
        gsap.to(card.rotation, { y: FACING.y, ease: "power2.out", immediateRender: false, scrollTrigger: scrub(cfg.rotY[0], cfg.rotY[1]) });
        gsap.to(card.rotation, { z: FACING.z, x: FACING.x, ease: "power2.out", immediateRender: false, scrollTrigger: scrub(cfg.rotXZ[0], cfg.rotXZ[1]) });
      });
    });
  };

  E.store.on(({ name }) => {
    if (name !== "bunnyLoad" || !E.S.scene || group) return;
    group = new THREE.Group();
    group.position.set(20.8, 11, -5);
    E.S.scene.add(group);
    buildCards();
    buildTitle();
    choreograph();
  });
}
