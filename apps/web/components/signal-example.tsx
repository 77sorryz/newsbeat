"use client";

import { useState, type ReactNode } from "react";

export default function SignalExample({ children, json }: { children: ReactNode; json: string }) {
  const [showCode, setShowCode] = useState(false);
  return (
    <div className="walkthrough" id="example">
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
