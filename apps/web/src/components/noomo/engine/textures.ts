// Procedural textures: studio HDRIs, the curved backdrop gradient, crisp Canvas2D typography,
// proof cards, milestone plates and the live BCFM chart. No remote images or fonts —
// typography uses the Next.js Google fonts exposed as CSS variables on <html>.
import * as THREE from "three";
import type { MonthlyVolume, ProofCardView } from "../types";

export const INK = "#181520";
export const BODY = "#231b35";
export const ACCENT = "#ed544d";
export const ACCENT_DEEP = "#9b1c1c";
export const ATMOSPHERE = "#cad6ec";

/* ------------------------------------------------------------------ fonts */

function cssFamily(varName: string): string {
  if (typeof document === "undefined") return "";
  return getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
}

function joinFamilies(...parts: string[]) {
  return parts.filter(Boolean).join(", ");
}

export const fontDisplay = () =>
  joinFamilies(cssFamily("--font-space-grotesk"), cssFamily("--font-noto-sans-kr"), "system-ui, sans-serif");
export const fontKorean = () =>
  joinFamilies(cssFamily("--font-noto-sans-kr"), cssFamily("--font-space-grotesk"), "system-ui, sans-serif");
export const fontMono = () =>
  joinFamilies(cssFamily("--font-jetbrains-mono"), cssFamily("--font-noto-sans-kr"), "ui-monospace, monospace");

/** Resolves once the display/Korean/mono faces are ready (capped so the preloader never waits). */
export function ensureFonts(timeoutMs = 2500): Promise<void> {
  if (typeof document === "undefined" || !("fonts" in document)) return Promise.resolve();
  const sample = "SAEBYEOK 새벽 04:30 BUSAN 외상은 한도까지만 0123456789";
  const loads = [
    `700 64px ${fontDisplay()}`,
    `600 64px ${fontDisplay()}`,
    `500 64px ${fontKorean()}`,
    `700 64px ${fontKorean()}`,
    `500 32px ${fontMono()}`,
  ].map((f) => document.fonts.load(f, sample).catch(() => []));
  return Promise.race([
    Promise.all(loads).then(() => document.fonts.ready).then(() => undefined),
    new Promise<void>((resolve) => setTimeout(resolve, timeoutMs)),
  ]);
}

/* -------------------------------------------------------- canvas textures */

export interface CanvasTex {
  texture: THREE.CanvasTexture;
  canvas: HTMLCanvasElement;
  /** Re-paints the canvas (after fonts load or for live data) and flags an upload. */
  redraw: () => void;
  /** Plane aspect (width / height). */
  aspect: number;
}

type Painter = (g: CanvasRenderingContext2D, w: number, h: number) => void;

export function canvasTexture(w: number, h: number, paint: Painter): CanvasTex {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext("2d");
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  const redraw = () => {
    if (!g) return;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, w, h);
    paint(g, w, h);
    texture.needsUpdate = true;
  };
  redraw();
  return { texture, canvas, redraw, aspect: w / h };
}

function setSpacing(g: CanvasRenderingContext2D, px: number) {
  const anyG = g as CanvasRenderingContext2D & { letterSpacing?: string };
  if ("letterSpacing" in anyG) anyG.letterSpacing = `${px}px`;
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + rr, y);
  g.arcTo(x + w, y, x + w, y + h, rr);
  g.arcTo(x + w, y + h, x, y + h, rr);
  g.arcTo(x, y + h, x, y, rr);
  g.arcTo(x, y, x + w, y, rr);
  g.closePath();
}

/** Wraps text to a width: by words first, then by characters for long Korean runs. */
export function wrapText(g: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  const pushLong = (word: string) => {
    let chunk = "";
    for (const ch of word) {
      if (g.measureText(chunk + ch).width > maxWidth && chunk) {
        lines.push(chunk);
        chunk = ch;
      } else chunk += ch;
    }
    return chunk;
  };
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (g.measureText(test).width <= maxWidth) {
      line = test;
    } else if (!line) {
      line = pushLong(word);
    } else {
      lines.push(line);
      line = g.measureText(word).width > maxWidth ? pushLong(word) : word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/* --------------------------------------------------------------- HDRIs */

function softbox(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, alpha: number, glow: number) {
  g.save();
  g.shadowColor = `rgba(255,255,255,${Math.min(1, alpha + 0.1)})`;
  g.shadowBlur = glow;
  g.fillStyle = `rgba(255,255,255,${alpha})`;
  roundRect(g, x, y, w, h, Math.min(w, h) * 0.12);
  g.fill();
  g.restore();
}

function radialGlow(g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, stops: [number, string][]) {
  g.save();
  g.translate(x, y);
  g.scale(1, ry / rx);
  const grad = g.createRadialGradient(0, 0, 0, 0, 0, rx);
  for (const [o, c] of stops) grad.addColorStop(o, c);
  g.fillStyle = grad;
  g.beginPath();
  g.arc(0, 0, rx, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

/**
 * Equirectangular studio environment painted on a canvas: periwinkle sky dome, ivory horizon,
 * a darker studio floor for edge contrast, soft lightboxes, a warm dawn rim light and crisp
 * specular strips. Variant "b" is the cooler second HDRI used by the platform glass.
 */
export function makeStudioHdri(variant: "a" | "b"): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const { texture } = canvasTexture(w, h, (g) => {
    const sky = g.createLinearGradient(0, 0, 0, h);
    if (variant === "a") {
      sky.addColorStop(0, "#aebce6");
      sky.addColorStop(0.28, "#cfd9f3");
      sky.addColorStop(0.46, "#f4f1ec");
      sky.addColorStop(0.5, "#e9e4ea");
      sky.addColorStop(0.56, "#9aa0b8");
      sky.addColorStop(1, "#4d5068");
    } else {
      sky.addColorStop(0, "#9fb0e2");
      sky.addColorStop(0.3, "#d8dff5");
      sky.addColorStop(0.47, "#fbf8f2");
      sky.addColorStop(0.52, "#c9cde0");
      sky.addColorStop(0.6, "#7c829e");
      sky.addColorStop(1, "#3c3f56");
    }
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);

    // warm dawn rim light low on the horizon
    const dawnX = variant === "a" ? w * 0.34 : w * 0.72;
    radialGlow(g, dawnX, h * 0.47, w * 0.2, h * 0.12, [
      [0, "rgba(255,196,160,0.95)"],
      [0.45, "rgba(247,160,150,0.5)"],
      [1, "rgba(237,84,77,0)"],
    ]);
    // a cooler fill glow opposite
    radialGlow(g, (dawnX + w * 0.5) % w, h * 0.32, w * 0.22, h * 0.16, [
      [0, "rgba(214,207,245,0.7)"],
      [1, "rgba(214,207,245,0)"],
    ]);

    // soft studio lightboxes
    const boxes =
      variant === "a"
        ? [
            [0.08, 0.16, 0.12, 0.17, 0.95, 60],
            [0.47, 0.1, 0.16, 0.2, 1, 80],
            [0.78, 0.2, 0.1, 0.14, 0.85, 50],
            [0.62, 0.36, 0.05, 0.06, 0.7, 24],
          ]
        : [
            [0.18, 0.12, 0.15, 0.2, 1, 80],
            [0.55, 0.18, 0.09, 0.14, 0.9, 50],
            [0.88, 0.1, 0.1, 0.2, 0.95, 60],
            [0.36, 0.34, 0.06, 0.05, 0.7, 24],
          ];
    for (const [x, y, bw, bh, a, glow] of boxes) softbox(g, x * w, y * h, bw * w, bh * h, a, glow / 4);

    // crisp specular strips
    const strips = variant === "a" ? [0.29, 0.305, 0.69, 0.93] : [0.04, 0.43, 0.445, 0.66];
    for (const sx of strips) {
      g.save();
      g.shadowColor = "rgba(255,255,255,0.9)";
      g.shadowBlur = 2.5;
      g.fillStyle = "rgba(255,255,255,0.97)";
      g.fillRect(sx * w, h * 0.08, w * 0.006, h * 0.34);
      g.restore();
    }
    // overhead key light at the zenith band
    const top = g.createLinearGradient(0, 0, 0, h * 0.1);
    top.addColorStop(0, "rgba(255,255,255,0.85)");
    top.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = top;
    g.fillRect(0, 0, w, h * 0.1);
  });
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 1;
  return texture;
}

/* ----------------------------------------------------------- backdrop */

/**
 * Neutral multiplier for the curved backdrop: soft lavender / peach / ice modulations around
 * white, fading to pure white at the edges. The material colour (driven by the dawn→morning
 * theme) multiplies it, so the card edges always equal scene.background — no seams at any hour.
 */
export function makeBackdropTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const { texture } = canvasTexture(w, h, (g) => {
    g.fillStyle = "#ffffff";
    g.fillRect(0, 0, w, h);
    const diag = g.createLinearGradient(0, 0, w, h);
    diag.addColorStop(0, "#e3e8ff");
    diag.addColorStop(0.45, "#efeaff");
    diag.addColorStop(0.8, "#fff3ec");
    diag.addColorStop(1, "#ffffff");
    g.fillStyle = diag;
    g.fillRect(0, 0, w, h);
    radialGlow(g, w * 0.58, h * 0.64, w * 0.3, h * 0.3, [
      [0, "rgba(255,226,206,0.95)"],
      [1, "rgba(255,226,206,0)"],
    ]);
    radialGlow(g, w * 0.3, h * 0.35, w * 0.28, h * 0.32, [
      [0, "rgba(214,206,255,0.7)"],
      [1, "rgba(214,206,255,0)"],
    ]);
    g.save();
    g.translate(w / 2, h / 2);
    g.scale(1, h / w);
    const vig = g.createRadialGradient(0, 0, w * 0.28, 0, 0, w * 0.52);
    vig.addColorStop(0, "rgba(255,255,255,0)");
    vig.addColorStop(1, "rgba(255,255,255,1)");
    g.fillStyle = vig;
    g.fillRect(-w, -w, w * 2, w * 2);
    g.restore();
    const img = g.getImageData(0, 0, w, h);
    const d = img.data;
    let seed = 1337;
    for (let i = 0; i < d.length; i += 4) {
      seed = (seed * 16807) % 2147483647;
      const n = ((seed / 2147483647) - 0.5) * 3;
      d[i] += n;
      d[i + 1] += n;
      d[i + 2] += n;
    }
    g.putImageData(img, 0, 0);
  });
  return texture;
}

/* --------------------------------------------------------- typography */

interface TitleOptions {
  width: number;
  height: number;
  color?: string;
  weight?: number;
  lineHeight?: number;
  padding?: number;
  tracking?: number;
  family?: () => string;
}

/** Multi-line editorial headline, auto-fitted to the canvas, left aligned, top anchored. */
export function makeTitleTexture(lines: string[], o: TitleOptions): CanvasTex {
  const { width, height } = o;
  return canvasTexture(width, height, (g, w, h) => {
    const pad = o.padding ?? Math.round(w * 0.012);
    const lh = o.lineHeight ?? 0.96;
    const family = (o.family ?? fontDisplay)();
    const weight = o.weight ?? 700;
    let size = Math.floor((h - pad * 2) / (lines.length * lh));
    const tracking = o.tracking ?? -0.035;
    for (let i = 0; i < 40; i += 1) {
      g.font = `${weight} ${size}px ${family}`;
      setSpacing(g, size * tracking);
      const widest = Math.max(...lines.map((l) => g.measureText(l).width));
      if (widest <= w - pad * 2) break;
      size = Math.floor(size * 0.95);
    }
    g.fillStyle = o.color ?? INK;
    g.textBaseline = "alphabetic";
    g.textAlign = "left";
    lines.forEach((line, i) => {
      g.fillText(line, pad, pad + size * 0.86 + i * size * lh);
    });
  });
}

/** Single word headline at a fixed cap size; canvas width follows the measured word. */
export function makeWordTexture(word: string, color = INK): CanvasTex {
  const h = 512;
  const size = 380;
  const probe = document.createElement("canvas").getContext("2d");
  let w = 2048;
  if (probe) {
    probe.font = `700 ${size}px ${fontDisplay()}`;
    setSpacing(probe, size * -0.04);
    w = Math.min(4096, Math.ceil(probe.measureText(word).width + size * 0.3));
  }
  return canvasTexture(w, h, (g, cw) => {
    g.font = `700 ${size}px ${fontDisplay()}`;
    setSpacing(g, size * -0.04);
    // fonts may have swapped since the probe: shrink to fit the allocated width
    let s = size;
    while (g.measureText(word).width > cw - size * 0.2 && s > 60) {
      s -= 8;
      g.font = `700 ${s}px ${fontDisplay()}`;
      setSpacing(g, s * -0.04);
    }
    g.fillStyle = color;
    g.textBaseline = "alphabetic";
    g.fillText(word, size * 0.1, h * 0.5 + s * 0.36);
  });
}

/* ------------------------------------------------------------ cards */

export function makeProofCardTexture(card: ProofCardView): CanvasTex {
  return canvasTexture(1024, 1280, (g, w, h) => {
    const block = card.tone === "block";
    const accent = block ? ACCENT : INK;
    const pad = 84;

    // frosted face: light enough to keep the text crisp, thin enough to see the glass
    g.fillStyle = "rgba(246,248,255,0.34)";
    roundRect(g, 0, 0, w, h, 44);
    g.fill();
    g.strokeStyle = "rgba(255,255,255,0.75)";
    g.lineWidth = 3;
    roundRect(g, 1.5, 1.5, w - 3, h - 3, 44);
    g.stroke();

    // tag (clean rectangle with border-bottom)
    g.font = `600 34px ${fontKorean()}`;
    setSpacing(g, 0);
    g.fillStyle = INK;
    g.textBaseline = "alphabetic";
    g.fillText(card.tag, pad, pad + 34);
    const tagW = g.measureText(card.tag).width;
    g.fillRect(pad, pad + 52, tagW, 3);

    g.font = `500 34px ${fontMono()}`;
    g.textAlign = "right";
    g.fillStyle = block ? ACCENT_DEEP : BODY;
    g.fillText(block ? `BLOCKED · ${card.id}` : `PASSED · ${card.id}`, w - pad, pad + 34);
    g.textAlign = "left";

    // title
    g.font = `700 82px ${fontKorean()}`;
    setSpacing(g, -2);
    g.fillStyle = INK;
    const titleLines = wrapText(g, card.title, w - pad * 2).slice(0, 3);
    let y = 300;
    for (const l of titleLines) {
      g.fillText(l, pad, y);
      y += 96;
    }

    // quote
    g.font = `500 40px ${fontKorean()}`;
    setSpacing(g, 0);
    g.fillStyle = BODY;
    y += 26;
    for (const l of wrapText(g, card.quote, w - pad * 2).slice(0, 4)) {
      g.fillText(l, pad, y);
      y += 58;
    }

    // metric
    g.font = `700 104px ${fontDisplay()}`;
    setSpacing(g, -3);
    g.fillStyle = accent;
    let metricSize = 104;
    while (g.measureText(card.metric).width > w - pad * 2 && metricSize > 56) {
      metricSize -= 6;
      g.font = `700 ${metricSize}px ${fontDisplay()}`;
    }
    g.fillText(card.metric, pad, h - 250);

    // rule + meta
    g.fillStyle = block ? ACCENT_DEEP : INK;
    g.fillRect(pad, h - 200, w - pad * 2, 2);
    g.font = `500 32px ${fontMono()}`;
    setSpacing(g, 0);
    g.fillStyle = INK;
    g.fillText(card.meta, pad, h - 140);
    g.fillStyle = "rgba(24,21,32,0.62)";
    const sig = card.signature ? `SIG ${card.signature.slice(0, 6)}…${card.signature.slice(-6)}` : "SOLANA DEVNET";
    const slot = card.slot ? `SLOT ${card.slot.toLocaleString("en-US")}` : "";
    g.fillText(slot ? `${sig} · ${slot}` : sig, pad, h - 90);
  });
}

export interface MilestoneLike {
  headline: string;
  subline: string;
  detail: string;
}

export function makeMilestoneTexture(item: MilestoneLike, index: number): CanvasTex {
  return canvasTexture(1200, 560, (g, w) => {
    // generous, centred layout: every line is fitted to the inner width, nothing can overflow
    const pad = 84;
    const inner = w - pad * 2;
    const cx = w / 2;
    const fit = (text: string, weight: number, start: number, min: number, family: () => string, tracking: number) => {
      let size = start;
      g.font = `${weight} ${size}px ${family()}`;
      setSpacing(g, size * tracking);
      while (g.measureText(text).width > inner && size > min) {
        size -= 4;
        g.font = `${weight} ${size}px ${family()}`;
        setSpacing(g, size * tracking);
      }
      return size;
    };
    g.textBaseline = "alphabetic";
    g.textAlign = "center";

    fit(`0${index + 1} / 04`, 500, 30, 18, fontMono, 0);
    g.fillStyle = BODY;
    g.fillText(`0${index + 1} / 04`, cx, 70);
    g.fillRect(pad, 94, inner, 2);

    const size = fit(item.headline, 700, 140, 48, fontDisplay, -0.035);
    g.fillStyle = INK;
    const headBase = 128 + size * 0.86;
    g.fillText(item.headline, cx, headBase);

    fit(item.subline, 600, 40, 22, fontKorean, 0);
    g.fillText(item.subline, cx, headBase + 76);

    g.font = `500 28px ${fontKorean()}`;
    setSpacing(g, 0);
    g.fillStyle = BODY;
    wrapText(g, item.detail, inner)
      .slice(0, 2)
      .forEach((l, i) => g.fillText(l, cx, headBase + 130 + i * 40));
    g.textAlign = "left";
  });
}

/* ------------------------------------------------------------ phone */

const monthLabel = (m: string) => {
  const [y, mm] = m.split("-");
  return `${y.slice(2)}.${mm}`;
};

/**
 * Field phone screen (drawn once at mount): Busan 04:30 header, three limit gauges
 * (illustrative demo state) and the real 21-month BCFM volume bars.
 */
export function makePhoneTexture(monthly: MonthlyVolume[]): CanvasTex {
  return canvasTexture(600, 1200, (g, w, h) => {
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, "#0b1328");
    bg.addColorStop(1, "#1d2c56");
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    const pad = 44;
    g.textBaseline = "alphabetic";

    g.font = `500 22px ${fontMono()}`;
    g.fillStyle = "#7dd3fc";
    g.fillText("SAEBYEOK · LIVE LIMIT", pad, 70);
    g.font = `700 92px ${fontDisplay()}`;
    setSpacing(g, -3);
    g.fillStyle = "#f4f7ff";
    g.fillText("04:30", pad, 176);
    g.font = `600 34px ${fontKorean()}`;
    setSpacing(g, 0);
    g.fillStyle = "#b8c7e8";
    g.fillText("부산 새벽 경매", pad, 226);

    const gauges: [string, string, number, string][] = [
      ["상인 한 명", "4억", 0.62, "#14f195"],
      ["같은 자금주", "10억", 0.97, "#ff5b4a"],
      ["시장 전체", "88억", 0.41, "#38bdf8"],
    ];
    gauges.forEach(([label, cap, used, color], i) => {
      const y = 300 + i * 118;
      g.font = `500 28px ${fontKorean()}`;
      g.fillStyle = "#d6e1f8";
      g.fillText(label, pad, y);
      g.textAlign = "right";
      g.font = `600 28px ${fontMono()}`;
      g.fillText(cap, w - pad, y);
      g.textAlign = "left";
      g.fillStyle = "rgba(244,247,255,0.14)";
      roundRect(g, pad, y + 20, w - pad * 2, 22, 11);
      g.fill();
      g.fillStyle = color;
      roundRect(g, pad, y + 20, (w - pad * 2) * used, 22, 11);
      g.fill();
    });

    // STOP badge on the over-limit gauge
    g.fillStyle = "#ff5b4a";
    roundRect(g, pad, 640, 230, 64, 32);
    g.fill();
    g.font = `700 32px ${fontDisplay()}`;
    g.fillStyle = "#0b1328";
    g.fillText("STOP · 0원", pad + 26, 684);
    g.font = `500 20px ${fontKorean()}`;
    g.fillStyle = "#b8c7e8";
    g.fillText("데모 화면", w - pad - 86, 684);

    // real monthly volume bars
    const top = 760;
    const bottom = h - 120;
    g.fillStyle = "rgba(244,247,255,0.35)";
    g.fillRect(pad, bottom, w - pad * 2, 2);
    if (monthly.length > 0) {
      const values = monthly.map((m) => m.weightKg || m.totalKrw);
      const sorted = [...values].sort((a, b) => b - a);
      const max = Math.max(1, sorted.length > 1 && sorted[0] > sorted[1] * 2 ? sorted[1] * 1.08 : sorted[0]);
      const n = monthly.length;
      const gap = 6;
      const bw = (w - pad * 2 - gap * (n - 1)) / n;
      monthly.forEach((m, i) => {
        const v = Math.min(values[i] / max, 1);
        const bh = (bottom - top - 10) * v;
        g.fillStyle = m.month === "2024-06" ? "#ff5b4a" : "rgba(125,211,252,0.85)";
        g.fillRect(pad + i * (bw + gap), bottom - bh, bw, bh);
      });
      g.font = `500 20px ${fontMono()}`;
      g.fillStyle = "#b8c7e8";
      g.fillText(monthLabel(monthly[0].month), pad, bottom + 40);
      g.textAlign = "right";
      g.fillText(monthLabel(monthly[n - 1].month), w - pad, bottom + 40);
      g.textAlign = "left";
    }
    g.font = `500 20px ${fontKorean()}`;
    g.fillStyle = "#b8c7e8";
    g.fillText(`월별 경매 물량 · ${monthly.length}개월`, pad, h - 40);
  });
}
