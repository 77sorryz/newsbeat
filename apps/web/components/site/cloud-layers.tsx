"use client";

import { useEffect, useRef, useState } from "react";

export type SignalScene = "cover" | "app" | "bar" | "ribbon";

export function SignalLayers({ variant, paused, onVisibility }: {
  variant: SignalScene;
  paused: boolean;
  onVisibility?: (visible: boolean) => void;
}) {
  const field = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const node = field.current;
    if (!node) return;
    const motion = window.matchMedia("(prefers-reduced-motion: no-preference)");
    let inView = typeof IntersectionObserver === "undefined";
    const sync = () => {
      const shown = motion.matches && inView && !document.hidden;
      setVisible(shown);
      onVisibility?.(shown);
    };
    const observer = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      sync();
    });
    observer?.observe(node);
    motion.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    sync();
    return () => {
      observer?.disconnect();
      motion.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [onVisibility]);

  return <div className="signal-background" data-scene={variant} ref={field} aria-hidden="true" data-moving={visible && !paused}>
    <div className="signal-waves">
      <div className="signal-wave" />
      <div className="signal-wave" />
    </div>
  </div>;
}

// The attention feeds also use these layers with their shared feed controls.
export { SignalLayers as CloudLayers };
