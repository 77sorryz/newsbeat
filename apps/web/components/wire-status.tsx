import { FRESH_MS, NEWS_FRESH_MS, type Feed } from "@rarebird/contracts";
import { Icon } from "./icons";

interface WireStatusProps {
  feed: Feed | null;
  now: number;
  loading: boolean;
  refreshing: boolean;
  offline: boolean;
  failed: boolean;
  limited: boolean;
  paused: boolean;
  togglePause: () => void;
  refresh: () => void;
  note: string;
}

export function wireState({
  offline,
  loading,
  failed,
  limited,
  feed,
  now,
  paused,
}: Omit<WireStatusProps, "note">) {
  if (offline) return "Offline";
  if (loading) return "Loading";
  if (failed) return limited ? "Limited" : "Delayed";
  if (!feed?.generated_at) return "No feed";
  if (feed.expires_at && Date.parse(feed.expires_at) <= now) return "Expired";
  const age = now - Date.parse(feed.generated_at);
  if (
    feed.status !== "current" ||
    age < 0 ||
    age >= (feed.coverage.collection_enabled ? NEWS_FRESH_MS : FRESH_MS) ||
    !feed.coverage.sources_ok
  )
    return "Delayed";
  if (!feed.coverage.collection_enabled) return "Manual";
  return paused ? "Paused" : "Live";
}

export default function WireStatus(props: WireStatusProps) {
  const { feed, loading, refreshing, offline, failed, paused, togglePause, refresh, note } = props;
  const at = feed?.generated_at;
  const scheduled = feed?.coverage.collection_enabled;
  const status = wireState(props);
  const action = paused ? "Resume automatic news updates" : "Pause automatic news updates";
  const description = [status, at && "News edition " + at, "News checks every minute"]
    .filter(Boolean)
    .join(" · ");
  const label = (
    <>
      <b>{status}</b>
      {at && (
        <time dateTime={at} title={at}>
          {at.slice(11, 16)} UTC
        </time>
      )}
    </>
  );
  return (
    <div className="edition-info" data-loading={loading || refreshing}>
      <div className="snapshot" data-live={status === "Live"} role="status">
        {note && !loading && !failed && <span className="edition-note">{note}</span>}
        {scheduled ? (
          <button
            className="live-toggle"
            type="button"
            onClick={togglePause}
            aria-label={action}
            aria-description={description}
            title={action + " · " + description}
          >
            {label}
            <Icon name={paused ? "play" : "pause"} size={14} />
          </button>
        ) : (
          <span className="live-toggle">{label}</span>
        )}
      </div>
      <button
        type="button"
        className="wire-refresh"
        title="Refresh news feed (R)"
        aria-label="Refresh news feed"
        aria-keyshortcuts="R"
        onClick={refresh}
        disabled={loading || refreshing || offline}
      >
        <Icon name="refresh" size={16} />
      </button>
    </div>
  );
}
