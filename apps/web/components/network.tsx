"use client";

import { useEffect, useRef, useState } from "react";
import { createGlobe } from "@/lib/globe";

export default function Network() {
  const globe = useRef<HTMLCanvasElement>(null);
  const toggle = useRef(() => {});
  const [paused, setPaused] = useState(false);
  const [supported, setSupported] = useState(true);

  useEffect(() => {
    const canvas = globe.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) {
      setSupported(false);
      return;
    }
    const draw = createGlobe(context);
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let visible = false,
      playing = !motion.matches,
      frame = 0,
      last = 0;
    let elapsed = motion.matches ? 1.1 : 0;
    function paint() {
      draw(elapsed, (1 - Math.min(1, elapsed / 1.1)) ** 3);
    }
    function tick(now: number) {
      frame = requestAnimationFrame(tick);
      if (now - last < 40) return;
      elapsed += Math.min(80, now - last) / 1000;
      last = now;
      paint();
    }
    function sync() {
      cancelAnimationFrame(frame);
      if (playing && visible && !document.hidden) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
      }
    }
    function preferenceChanged() {
      playing = !motion.matches;
      if (!playing) elapsed = Math.max(elapsed, 1.1);
      paint();
      sync();
      setPaused(!playing);
    }
    const visibility = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    visibility.observe(canvas);
    const size = new ResizeObserver(() => {
      const width = Math.min(1180, Math.round(canvas.clientWidth * window.devicePixelRatio));
      canvas.width = width;
      canvas.height = Math.round((width * 540) / 640);
      paint();
    });
    size.observe(canvas);
    motion.addEventListener("change", preferenceChanged);
    document.addEventListener("visibilitychange", sync);
    setPaused(!playing);
    toggle.current = () => {
      playing = !playing;
      if (!playing && elapsed < 1.1) {
        elapsed = 1.1;
        paint();
      }
      sync();
      setPaused(!playing);
    };
    return () => {
      cancelAnimationFrame(frame);
      visibility.disconnect();
      size.disconnect();
      document.removeEventListener("visibilitychange", sync);
      motion.removeEventListener("change", preferenceChanged);
    };
  }, []);
  return (
    <div className="network">
      <canvas aria-hidden="true" ref={globe} width="640" height="540" />
      {supported && (
        <button
          className="motion"
          onClick={() => toggle.current()}
          aria-label={paused ? "Play globe animation" : "Pause globe animation"}
        >
          <svg viewBox="0 0 16 16" height="14" width="14" fill="currentColor" aria-hidden="true">
            <path d={paused ? "M4 2L14 8 4 14Z" : "M4 2H7V14H4ZM9 2H12V14H9Z"} />
          </svg>
        </button>
      )}
    </div>
  );
}
