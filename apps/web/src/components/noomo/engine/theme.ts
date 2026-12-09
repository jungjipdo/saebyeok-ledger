// Dawn → sunrise → morning theme. One scroll-driven controller colours the Three.js
// scene.background, the curved backdrop and the DOM (.noomo-home CSS variables) so the
// landing starts at 04:00 Busan dawn and brightens into daylight.
//
//  desktop stops are in scroll units (sp(n), same as the camera rig); the flat branch derives
//  its stops from where the info block actually sits in the document.
import * as THREE from "three";
import { ScrollSmoother } from "./gsap";
import { sp } from "./lib";
import type { Engine } from "./core";

type Stop = [number, string];

/** Hero + island 1 → islands 2-4 → sunrise (info / showreel / proofs) → morning. */
const DESKTOP_STOPS: Stop[] = [
  [0, "#0B1328"],
  [240, "#162447"],
  [300, "#1D2C56"],
  [810, "#3E4F82"],
  [880, "#A3B1D8"],
  [1300, "#C6D2EA"],
  [1700, "#D8E3F4"],
  [2350, "#EEF3FB"],
];
/** Light ink takes over here: cases captions end at 840 and the info block enters at ~920. */
const DESKTOP_TONE_SWITCH = 860;

export const TONES = {
  dark: {
    "--nh-ink": "#F4F7FF",
    "--nh-body": "#D6E1F8",
    "--nh-muted": "#B8C7E8",
    "--nh-accent-live": "#7DD3FC",
    "--nh-on-ink": "#0B1328",
    "--nh-wipe": "#7DD3FC",
  },
  light: {
    "--nh-ink": "#181520",
    "--nh-body": "#231B35",
    "--nh-muted": "#494B5C",
    "--nh-accent-live": "#ED544D",
    "--nh-on-ink": "#FFFFFF",
    "--nh-wipe": "#DAE2F2",
  },
} as const;

export type Tone = keyof typeof TONES;

export function applyTone(root: HTMLElement, tone: Tone) {
  root.dataset.tone = tone;
  for (const [k, v] of Object.entries(TONES[tone])) root.style.setProperty(k, v);
}

export function initTheme(E: Engine) {
  const root = E.root;
  const desktop = E.opts.mode === "desktop";
  const parsed = DESKTOP_STOPS.map(([, hex]) => new THREE.Color(hex));
  let stops: { at: number; color: THREE.Color }[] = [];
  let toneSwitch = 0;

  const measure = () => {
    if (desktop) {
      stops = DESKTOP_STOPS.map(([u], i) => ({ at: sp(u), color: parsed[i] }));
      toneSwitch = sp(DESKTOP_TONE_SWITCH);
      return;
    }
    const vh = window.innerHeight;
    const info = E.q(".home-info-block");
    const infoTop = info ? info.getBoundingClientRect().top + window.scrollY : vh * 4;
    const end = Math.max(infoTop + vh, document.documentElement.scrollHeight - vh);
    const tail = end - infoTop;
    const ats = [
      0,
      infoTop * 0.3,
      infoTop * 0.5,
      infoTop - vh * 1.0,
      infoTop - vh * 0.3,
      infoTop + tail * 0.35,
      infoTop + tail * 0.6,
      end,
    ];
    let prev = -1;
    stops = ats.map((a, i) => {
      const at = Math.max(prev + 1, a);
      prev = at;
      return { at, color: parsed[i] };
    });
    toneSwitch = infoTop - vh * 0.6;
  };

  const cur = new THREE.Color();
  let lastY = Number.NaN;
  let lastHex = -1;
  let tone: Tone | null = null;

  const apply = (y: number) => {
    if (stops.length === 0) return;
    if (y <= stops[0].at) cur.copy(stops[0].color);
    else if (y >= stops[stops.length - 1].at) cur.copy(stops[stops.length - 1].color);
    else {
      for (let i = 0; i < stops.length - 1; i += 1) {
        const a = stops[i];
        const b = stops[i + 1];
        if (y >= a.at && y <= b.at) {
          const t = (y - a.at) / Math.max(1, b.at - a.at);
          cur.lerpColors(a.color, b.color, t * t * (3 - 2 * t));
          break;
        }
      }
    }
    const bg = E.S.scene?.background;
    if (bg instanceof THREE.Color) bg.copy(cur);
    E.S.backdrop?.color.copy(cur);
    const hex = cur.getHex();
    if (hex !== lastHex) {
      lastHex = hex;
      root.style.setProperty("--nh-bg", `#${hex.toString(16).padStart(6, "0")}`);
    }
    const next: Tone = y < toneSwitch ? "dark" : "light";
    if (next !== tone) {
      tone = next;
      applyTone(root, next);
    }
  };

  const read = () => ScrollSmoother.get()?.scrollTop() ?? window.scrollY;
  const tick = () => {
    const y = read();
    if (Math.abs(y - lastY) < 0.5) return;
    lastY = y;
    apply(y);
  };
  const remeasure = () => {
    measure();
    lastY = Number.NaN;
    tick();
  };

  measure();
  tick();
  if (desktop) E.ticker(tick);
  else E.listen(window, "scroll", tick, { passive: true });
  E.listen(window, "resize", remeasure, { passive: true });
  // flat branch: section heights settle after fonts / images
  E.timeout(remeasure, 600);
  E.timeout(remeasure, 2000);
  E.cleanups.push(() => {
    root.style.removeProperty("--nh-bg");
    delete root.dataset.tone;
  });
}
