"use client";

import React, { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

/**
 * Persistent full-viewport lightweight 60fps canvas rendering the Noomo
 * `#C9D2E7` lavender-mist atmosphere with whisper-soft warm peach bloom
 * (`rgba(244, 223, 220, 0.55)`) and gentle pointer parallax.
 */
export function NoomoAmbientCanvas() {
  // "/" renders its own WebGL scene; mount the ambient canvas fresh on every other route.
  const pathname = usePathname();
  if (pathname === "/") return null;
  return <AmbientCanvas />;
}

function AmbientCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let targetX = width * 0.62;
    let targetY = height * 0.32;
    let currX = targetX;
    let currY = targetY;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const onPointerMove = (e: PointerEvent) => {
      targetX = e.clientX;
      targetY = e.clientY;
    };

    resize();
    window.addEventListener("resize", resize, { passive: true });
    window.addEventListener("pointermove", onPointerMove, { passive: true });

    let t = 0;
    const draw = () => {
      t += 0.004;
      currX += (targetX - currX) * 0.04;
      currY += (targetY - currY) * 0.04;

      ctx.fillStyle = "#C9D2E7";
      ctx.fillRect(0, 0, width, height);

      // Slowly drifting warm peach-blush ambient orb
      const orb1X = width * 0.56 + Math.sin(t) * (width * 0.1) + (currX - width * 0.5) * 0.08;
      const orb1Y = height * 0.28 + Math.cos(t * 0.8) * (height * 0.08) + (currY - height * 0.5) * 0.08;
      const r1 = Math.max(width, height) * 0.52;
      const grad1 = ctx.createRadialGradient(orb1X, orb1Y, 0, orb1X, orb1Y, r1);
      grad1.addColorStop(0, "rgba(244, 223, 220, 0.55)");
      grad1.addColorStop(0.55, "rgba(244, 223, 220, 0.22)");
      grad1.addColorStop(1, "rgba(201, 210, 231, 0)");
      ctx.fillStyle = grad1;
      ctx.fillRect(0, 0, width, height);

      // Soft ice-white sky highlight
      const orb2X = width * 0.22 + Math.cos(t * 0.6) * (width * 0.08);
      const orb2Y = height * 0.72 + Math.sin(t * 0.7) * (height * 0.06);
      const r2 = Math.max(width, height) * 0.48;
      const grad2 = ctx.createRadialGradient(orb2X, orb2Y, 0, orb2X, orb2Y, r2);
      grad2.addColorStop(0, "rgba(238, 243, 252, 0.50)");
      grad2.addColorStop(0.6, "rgba(222, 231, 241, 0.20)");
      grad2.addColorStop(1, "rgba(201, 210, 231, 0)");
      ctx.fillStyle = grad2;
      ctx.fillRect(0, 0, width, height);

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointerMove);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 h-full w-full"
    />
  );
}
