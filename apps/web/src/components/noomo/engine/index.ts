// Entry point: wires the store-driven start-up sequence and boots the WebGL scene on desktop.
//
// Start-up sequence (same as the original page):
//  1. ScrollSmoother is created paused at scroll 0.
//  2. Procedural HDRIs -> glass materials -> "sceneCreate" -> camera ("cameraCreate")
//     -> controls ("controlCreate") -> render loop starts; every section builds its meshes.
//  3. First island ready + 100 ms -> "bunnyLoad": preloader wipes up, scene fades in,
//     700 ms later the smoother unpauses and "preloaderSet(true)" builds the camera
//     timelines and mounts the showreel plane + milestones column.
import { gsap, ScrollSmoother, ScrollTrigger, registerGsap } from "./gsap";
import { detectDevice } from "./lib";
import { createEngine, createScene, disposeScene, type Engine } from "./core";
import { initCameraRig } from "./camera";
import { initBackground, initLight } from "./background";
import { initCases } from "./cases";
import { initHero } from "./hero";
import { initSeoLetter } from "./seoLetter";
import { initTestimonials } from "./testimonials";
import { initVideoPlane } from "./videoPlane";
import { initAwardsScene } from "./awards";
import {
  fadeOutCasesTexts,
  hidePreloader,
  initCasesTexts,
  initHeader,
  initNews,
  initReviewsSlider,
  initServices,
  leaveTo,
} from "./dom";
import { ensureFonts } from "./textures";
import type { EngineHandle, EngineOptions } from "../types";

export interface MountOptions extends EngineOptions {
  /** Called if WebGL fails at runtime so the shell can fall back to the mobile flow. */
  onFallback?: () => void;
}

const LABELS: Record<string, string> = {
  "/guide": "workflow",
  "/console": "console",
  "/mobile": "mobile",
  "/": "overview",
};

export function mountNoomoScene(root: HTMLElement, options: MountOptions): EngineHandle {
  registerGsap();
  ScrollTrigger.config({ ignoreMobileResize: true });
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  window.scrollTo(0, 0);

  const device = detectDevice();
  const E: Engine = createEngine(root, options, device);
  const desktop = options.mode === "desktop";
  let smoother: ScrollSmoother | null = null;

  const wrapper = E.q("#smooth-wrapper");
  const content = E.q("#smooth-content");
  if (desktop && wrapper && content) {
    smoother = ScrollSmoother.create({
      wrapper,
      content,
      smooth: window.innerWidth > 1024 ? 1.5 : 0.2,
      smoothTouch: 0,
      normalizeScroll: true,
    });
    smoother.scrollTop(0);
    smoother.paused(true);
  }

  const mainScene = E.q("#main-scene");
  const finishPreloader = () => {
    hidePreloader(E);
    E.timeout(() => {
      smoother?.paused(false);
      E.store.act("preloaderSet", true);
    }, 700);
  };

  const mountAfterPreloader = () => {
    if (E.destroyed || !desktop || !E.S.scene) return;
    initVideoPlane(E);
    initAwardsScene(E);
  };

  E.store.on(({ name, args }) => {
    if (name === "bunnyLoad") {
      if (E.store.preloaderDone) {
        if (mainScene) {
          E.gs(() =>
            gsap.fromTo(mainScene, { opacity: 0 }, { opacity: 1, duration: 0.5, delay: 0.1, onComplete: () => { smoother?.paused(false); } }),
          );
        }
      } else {
        finishPreloader();
        if (mainScene) E.gs(() => gsap.set(mainScene, { opacity: 1, delay: 0.1 }));
      }
    }
    if (name === "preloaderSet" && args[0] === true && !E.store.preloaderDone) {
      queueMicrotask(mountAfterPreloader);
    }
  });

  initHeader(E);

  let failed = false;
  if (desktop) {
    // listener registration order follows the original component mount order
    initSeoLetter(E);
    initLight(E);
    initCases(E);
    initTestimonials(E);
    initBackground(E);
    initHero(E);
    initCameraRig(E);
    initCasesTexts(E);
    try {
      createScene(E);
    } catch (err) {
      failed = true;
      console.warn("[saebyeok] WebGL scene unavailable, using the flat flow.", err);
    }
  } else {
    // the mobile flow fires bunnyLoad on mount when there is no 3D scene
    E.store.act("bunnyLoad");
    void initReviewsSlider(E);
  }

  initServices(E);
  initNews(E);

  // never leave the preloader up: hard cap even if something upstream stalls
  E.timeout(() => {
    if (!E.store.preloaderDone) {
      hidePreloader(E);
      smoother?.paused(false);
      E.store.act("preloaderSet", true);
    }
  }, 2500);

  // repaint every Canvas2D texture once the Google fonts are ready
  void ensureFonts().then(() => {
    if (E.destroyed) return;
    for (const t of E.canvasTextures) t.redraw();
  });

  let refreshRaf = 0;
  const handle: EngineHandle = {
    destroy: () => destroy(E, smoother, () => cancelAnimationFrame(refreshRaf)),
    leaveTo: (href, label) => {
      if (E.destroyed) return;
      leaveTo(E, href, label || LABELS[href] || href.replace(/^\//, ""));
    },
    triggerCaseExit: (caseId, href) => {
      if (E.destroyed) return;
      const label = LABELS[href] || href.replace(/^\//, "");
      if (desktop && E.S.scene) {
        E.store.act("triggerGoToWork", caseId);
        smoother?.paused(true);
        fadeOutCasesTexts(E);
        E.timeout(() => leaveTo(E, href, label), 1620);
      } else {
        leaveTo(E, href, label);
      }
    },
    scrollToTop: () => {
      if (E.destroyed) return;
      if (smoother) smoother.scrollTo(0, true);
      else window.scrollTo({ top: 0, behavior: "smooth" });
    },
    refresh: () => {
      cancelAnimationFrame(refreshRaf);
      refreshRaf = requestAnimationFrame(() => {
        if (!E.destroyed) ScrollTrigger.refresh();
      });
    },
  };

  if (failed) {
    E.timeout(() => options.onFallback?.(), 0);
  }
  return handle;
}

function destroy(E: Engine, smoother: ScrollSmoother | null, extra: () => void) {
  if (E.destroyed) return;
  E.destroyed = true;
  extra();
  cancelAnimationFrame(E.raf);
  for (const fn of E.cleanups.splice(0).reverse()) {
    try {
      fn();
    } catch {
      /* keep tearing down */
    }
  }
  E.frameFns.length = 0;
  try {
    E.ctx.revert();
  } catch {
    E.ctx.kill();
  }
  smoother?.kill();
  ScrollSmoother.get()?.kill();
  ScrollTrigger.getAll().forEach((t) => t.kill());
  gsap.killTweensOf(window);
  E.store.clear();
  disposeScene(E);
  E.canvasTextures.length = 0;
  document.body.style.pointerEvents = "";
  document.body.classList.remove("cursor-active");
  if ("scrollRestoration" in history) history.scrollRestoration = "auto";
  window.scrollTo(0, 0);
}
