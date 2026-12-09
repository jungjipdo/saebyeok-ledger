// DOM choreography ported from js/dom/*: header hide-on-scroll, preloader wipe, the route
// curtain, case captions, services hover card + line draw-in, data-section lines and the
// mobile proofs slider. Everything is registered on the engine so destroy() can undo it.
import { gsap, ScrollTrigger, curtainEase } from "./gsap";
import { at, prefersReducedMotion } from "./lib";
import type { Engine } from "./core";

export function initHeader(E: Engine) {
  const header = E.q("header.noomo-header");
  if (!header) return;
  let lastY = window.scrollY;
  let prev: number | null = null;
  let speed = 0;
  let timer = 0;
  const probe = () => {
    const y = window.scrollY;
    speed = prev != null ? y - prev : 0;
    prev = y;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => { prev = null; }, 50);
  };
  const onScroll = () => {
    probe();
    const y = window.scrollY;
    header.classList.toggle("is-scrolled", y > 40);
    if (y < lastY || y <= 4) header.classList.remove("unactive");
    else if (speed > 10 || E.opts.mode === "desktop") header.classList.add("unactive");
    lastY = y;
  };
  E.listen(window, "scroll", onScroll, { passive: true });
  onScroll();
  E.cleanups.push(() => {
    window.clearTimeout(timer);
    header.classList.remove("is-scrolled", "unactive");
  });
}

export function hidePreloader(E: Engine) {
  const el = E.q(".preloader");
  if (!el) return;
  E.gs(() =>
    gsap.to(el, {
      clipPath: "polygon(0% 0%, 100% 0%, 100% 0%, 0% 0%)",
      duration: 1.2,
      ease: curtainEase(),
      onComplete: () => { el.style.pointerEvents = "none"; },
    }),
  );
}

/** Plays the #transition curtain (CustomEase wipe up), then hands off to the router. */
export function leaveTo(E: Engine, href: string, label: string) {
  const curtain = E.q("#transition");
  const textEl = E.q("#transition .transition-text");
  if (!curtain || prefersReducedMotion()) {
    E.opts.navigate(href);
    return;
  }
  if (textEl) textEl.textContent = "";
  document.body.style.pointerEvents = "none";
  curtain.style.pointerEvents = "auto";
  E.gs(() =>
    gsap.fromTo(
      curtain,
      { clipPath: "polygon(0% 100%, 100% 100%, 100% 100%, 0% 100%)" },
      {
        duration: 1.2,
        ease: curtainEase(),
        clipPath: "polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)",
        onComplete: () => {
          E.opts.navigate(href);
          // if the route never changes (same path / offline), give the page back
          E.timeout(() => {
            document.body.style.pointerEvents = "";
            curtain.style.pointerEvents = "none";
            gsap.set(curtain, { clipPath: "polygon(0% 100%, 100% 100%, 100% 100%, 0% 100%)" });
          }, 5000);
        },
      },
    ),
  );
  let delay = 220;
  for (const ch of label.split("")) {
    E.timeout(() => {
      const span = document.createElement("span");
      span.textContent = ch;
      textEl?.appendChild(span);
    }, delay);
    delay += 110;
  }
}

const CASE_WINDOWS: [number, number][] = [[140, 240], [340, 440], [540, 640], [740, 840]];

export function initCasesTexts(E: Engine) {
  const wrap = E.q(".cases-texts");
  const items = E.qa(".cases-texts .item");
  if (!wrap || items.length === 0) return;
  E.gs(() => {
    items.forEach((item, i) => {
      const range = CASE_WINDOWS[i];
      if (!range) return;
      const last = i === items.length - 1;
      const toggle = { trigger: document.body, start: at(range[0]), end: at(range[1]), toggleActions: "play reverse play reverse" };
      gsap.to(item, {
        pointerEvents: "auto",
        scrollTrigger: last
          ? {
              ...toggle,
              onEnterBack: () => gsap.set(wrap, { pointerEvents: "auto" }),
              onLeave: () => gsap.set(wrap, { pointerEvents: "none" }),
            }
          : toggle,
      });
      gsap.to(item.querySelectorAll(".stag-tag"), {
        opacity: 1,
        duration: 0.4,
        stagger: { amount: 0, from: "random" },
        ...(i === 0 ? { ease: "power1.inOut" } : {}),
        scrollTrigger: toggle,
      });
    });
  });
}

export function fadeOutCasesTexts(E: Engine) {
  const wrap = E.q(".cases-texts");
  if (wrap) E.gs(() => gsap.to(wrap, { opacity: 0, pointerEvents: "none", duration: 0.5 }));
}

export function initServices(E: Engine) {
  const section = E.q(".home-services");
  const list = E.q(".home-services .service-list");
  const slides = E.q(".home-services .slide-wrapper");
  if (!section || !list) return;
  const reduced = prefersReducedMotion();
  const finePointer = () => window.matchMedia("(min-width: 1025px) and (hover: hover) and (pointer: fine)").matches;

  let moveX: ((v: number) => void) | null = null;
  let moveY: ((v: number) => void) | null = null;
  let reveal: gsap.core.Timeline | null = null;
  let cycle: gsap.core.Timeline | null = null;
  if (slides) {
    const imgs = slides.querySelectorAll("img");
    E.gs(() => {
      const d = reduced ? 0.001 : 0.3;
      moveX = gsap.quickTo(slides, "x", { duration: d, ease: "power1.out" });
      moveY = gsap.quickTo(slides, "y", { duration: d, ease: "power1.out" });
      reveal = gsap.timeline({ paused: true }).to(slides, { autoAlpha: 1, scale: 1, duration: d, ease: "power1.out" });
      if (!reduced && imgs.length > 1) {
        cycle = gsap
          .timeline({ paused: true, repeat: -1 })
          .fromTo(imgs, { opacity: 0 }, { opacity: 1, duration: 0.01, stagger: 0.7, ease: "none" })
          .to({}, { duration: 0.7 });
      }
    });
  }
  const follow = (e: Event) => {
    const me = e as MouseEvent;
    if (!finePointer() || !moveX || !moveY) return;
    const r = list.getBoundingClientRect();
    moveX(me.clientX - r.left - 80);
    moveY(me.clientY - r.top - 85);
  };
  E.listen(list, "mouseenter", (e) => {
    if (!finePointer() || !reveal) return;
    follow(e);
    reveal.play();
    cycle?.play();
  });
  E.listen(list, "mouseleave", () => {
    reveal?.reverse();
    cycle?.pause();
  });
  E.listen(list, "mousemove", follow);

  if (!reduced) {
    E.gs(() => {
      section.querySelectorAll(".service-line").forEach((line) => {
        gsap.fromTo(line, { scaleX: 0 }, {
          scaleX: 1,
          duration: 0.6,
          ease: "power1.out",
          scrollTrigger: { trigger: line, start: "top 90%", once: true },
        });
      });
    });
  }
}

/** Data / rejections section: hairlines draw in once in view (armed after 1 s, like the original). */
export function initNews(E: Engine) {
  E.timeout(() => {
    E.gs(() => {
      E.qa(".home-news .anim-line, .home-contact-form .anim-line").forEach((line) => {
        ScrollTrigger.create({ trigger: line, start: "top 90%", once: true, onEnter: () => line.classList.add("view-line") });
      });
    });
  }, 1000);
}

export async function initReviewsSlider(E: Engine) {
  const el = E.q<HTMLElement>(".mobile-rev .swiper");
  if (!el) return;
  const [{ default: Swiper }, { FreeMode }] = await Promise.all([import("swiper"), import("swiper/modules")]);
  if (E.destroyed) return;
  const swiper = new Swiper(el, {
    modules: [FreeMode],
    freeMode: true,
    spaceBetween: 15,
    slidesPerView: "auto",
    autoHeight: false,
  });
  E.cleanups.push(() => swiper.destroy(true, true));
}
