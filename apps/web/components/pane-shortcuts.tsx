import { Icon } from "./icons";

// Use local jumps so the wire's #saved state and company filters stay intact.
export default function PaneShortcuts({ research = false }: { research?: boolean }) {
  function jump(id: string) {
    const target = document.getElementById(id);
    target?.focus({ preventScroll: true });
    if (id === "main") window.scrollTo({ top: 0 });
    else target?.scrollIntoView({ block: "start" });
  }

  return (
    <div className="pane-shortcuts" role="group" aria-label="Jump to panel">
      <button type="button" onClick={() => jump("main")}>
        <Icon name="news" size={16} /> {research ? "Reports" : "News"}
      </button>
      <button type="button" onClick={() => jump("monitor-title")}>
        <Icon name="bars" size={16} /> Companies
      </button>
      <button type="button" onClick={() => jump("activity-title")}>
        <Icon name="activity" size={16} /> Activity
      </button>
      {research && (
        <button type="button" onClick={() => jump("publishers-title")}>
          <Icon name="filter" size={16} /> Sources
        </button>
      )}
    </div>
  );
}
