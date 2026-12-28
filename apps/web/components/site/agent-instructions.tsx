import CopyButton from "./copy-button";
import { TerminalPanel } from "./public-page";

const INSTRUCTION = "Use Newsbeat’s rarebird_ tools when recent company or crypto news would help answer my question. Check the exact asset, flag missing or stale coverage and summarize what changed. Include sources, dates and scores when I ask. Only set up recurring checks or notifications if I request them.";

export default function AgentInstructions() {
  return <TerminalPanel className="docs-instruction" title="Instruction for your assistant" action={<CopyButton text={INSTRUCTION} label="Copy instruction" />}>
    <p>{INSTRUCTION}</p>
  </TerminalPanel>;
}
