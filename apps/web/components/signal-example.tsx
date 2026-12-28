"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

export default function SignalExample({ children, json }: { children: ReactNode; json: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [showCode, setShowCode] = useState(false);
  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        element.dataset.entered = "true";
        observer.disconnect();
      },
      { threshold: 0.18 },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return (
    <div className="walkthrough" id="example" ref={box}>
      <div className="walkthrough-heading">
        <div role="group" aria-label="Example view">
          <button aria-pressed={!showCode} onClick={() => setShowCode(false)}>
            Signal trace
          </button>
          <button aria-pressed={showCode} onClick={() => setShowCode(true)}>
            JSON
          </button>
        </div>
        <span>Synthetic example</span>
      </div>
      {showCode ? (
        <pre tabIndex={0} aria-label="Offline example JSON">
          <code>{json}</code>
        </pre>
      ) : (
        children
      )}
    </div>
  );
}
