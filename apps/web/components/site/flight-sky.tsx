"use client";

import { Pause, Play } from "lucide-react";
import { useState } from "react";
import { SignalLayers, type SignalScene } from "./cloud-layers";

export default function SignalBackground({ variant = "cover" }: { variant?: Exclude<SignalScene, "ribbon"> }) {
  const [visible, setVisible] = useState(false);
  const [paused, setPaused] = useState(false);
  const label = paused ? "Play wave motion" : "Pause wave motion";
  return <>
    <SignalLayers variant={variant} paused={paused} onVisibility={setVisible} />
    <button className="signal-motion-toggle" data-scene={variant} disabled={!visible} type="button" aria-label={label} title={label}
      onClick={() => setPaused(value => !value)}>
      {paused ? <Play size={14} fill="currentColor" aria-hidden="true" /> : <Pause size={14} fill="currentColor" aria-hidden="true" />}
    </button>
  </>;
}
