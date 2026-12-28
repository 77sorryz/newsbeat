"use client";

import { useEffect, useRef, useState } from "react";
import type { Feed } from "@rarebird/contracts";
import { SITE_ORIGIN } from "@/lib/site";
import { Icon } from "./icons";

function commands(endpoint: string) {
  return {
    cURL: `curl -fsS "${endpoint}"`,
    JavaScript: `const response = await fetch("${endpoint}");\nif (!response.ok) throw new Error(response.statusText);\nconsole.log(await response.json());`,
    Python: `import json\nfrom urllib.request import urlopen\n\nwith urlopen("${endpoint}", timeout=10) as response:\n    print(json.load(response))`,
  };
}
const languages = ["cURL", "JavaScript", "Python"] as const;
type Language = (typeof languages)[number];
type Result = "loading" | "failure" | "blocked" | Feed | null;

function ResponsePreview({ feed }: { feed: Feed }) {
  const signal = feed.signals[0];
  return (
    <div className="response-preview">
      <div className="response-meta">
        <span>200 OK</span>
        {feed.status === "unavailable" ? (
          "No snapshot published"
        ) : (
          <>
            {" "}
            {feed.status === "stale" ? "Stale snapshot" : "Snapshot"} ·{" "}
            {feed.generated_at?.replace("T", " ").slice(0, 16)} UTC
          </>
        )}
        <a href="/api/feed" target="_blank" rel="noreferrer">
          View JSON <Icon name="external" size={13} />
        </a>
      </div>
      {feed.status === "unavailable" ? (
        <p>
          {!feed.coverage.collection_enabled ? "Collection is paused. " : ""}The desk will show
          results once a snapshot is saved. <a href="#example">Explore the offline example →</a>
        </p>
      ) : (
        <>
          <p>
            {feed.reports.length} reports · {feed.signals.length} signals
          </p>
          {signal ? (
            <a href={"/app?stock=" + encodeURIComponent(signal.ticker)}>
              {signal.ticker} · {signal.headline} →
            </a>
          ) : feed.reports[0] ? (
            <p>Unverified headline · {feed.reports[0].title}</p>
          ) : (
            <p>No recent company reports.</p>
          )}
        </>
      )}
    </div>
  );
}

export default function FeedConsole() {
  const [origin, setOrigin] = useState(SITE_ORIGIN);
  const snippets = commands(origin + "/api/feed");
  useEffect(() => {
    // The local checkout and hosted app each expose their own saved feed.
    setOrigin(window.location.origin);
  }, []);
  const [language, setLanguage] = useState<Language>("cURL");
  const [copy, setCopy] = useState<"Copy" | "Copied" | "Select code to copy">("Copy");
  const [result, setResult] = useState<Result>(null);
  const controller = useRef<AbortController | null>(null);
  const copyTimer = useRef<number>(undefined);
  useEffect(
    () => () => {
      controller.current?.abort();
      window.clearTimeout(copyTimer.current);
    },
    [],
  );

  async function copySnippet() {
    window.clearTimeout(copyTimer.current);
    try {
      await navigator.clipboard.writeText(snippets[language]);
      setCopy("Copied");
    } catch {
      setCopy("Select code to copy");
    }
    copyTimer.current = window.setTimeout(() => setCopy("Copy"), 2200);
  }

  async function readFeed() {
    if (controller.current) return;
    const request = new AbortController();
    controller.current = request;
    const timeout = window.setTimeout(() => request.abort(), 10000);
    setResult("loading");
    try {
      // Only the local, read-only route is called. No snippet is evaluated.
      const [response, { FeedSchema }] = await Promise.all([
        fetch("/api/feed", { signal: request.signal }),
        import("@rarebird/contracts"),
      ]);
      if (response.status === 429 || response.status === 403) {
        setResult("blocked");
        return;
      }
      if (!response.ok) throw new Error("Cannot read snapshot");
      setResult(FeedSchema.parse(await response.json()));
    } catch {
      setResult("failure");
    } finally {
      window.clearTimeout(timeout);
      controller.current = null;
    }
  }

  return (
    <section className="terminal shell" id="feed" aria-label="Feed API">
      <div className="terminal-top">
        <h2>
          <Icon name="terminal" size={20} />
          Feed API
        </h2>
        <div role="group" aria-label="Code language" className="languages">
          {languages.map((lang) => (
            <button
              key={lang}
              aria-pressed={lang === language}
              onClick={() => {
                setLanguage(lang);
                setCopy("Copy");
              }}
            >
              {lang}
            </button>
          ))}
        </div>
        <button
          className="run"
          onClick={readFeed}
          disabled={result === "loading"}
          aria-label="Run request"
        >
          <Icon name="play" size={15} />
          {result === "loading" ? "Reading…" : "Run request"}
        </button>
      </div>
      <div className="command">
        {language === "cURL" && (
          <span className="prompt" aria-hidden="true">
            $
          </span>
        )}
        <pre>
          <code key={language}>
            {snippets[language]
              .split(/("[^"]*"|\b(?:curl|await|const|if|throw|new|import|from|with|as)\b)/g)
              .map((token, i) =>
                i % 2 === 0 ? (
                  token
                ) : (
                  <span className={token[0] === '"' ? "literal" : "keyword"} key={i}>
                    {token}
                  </span>
                ),
              )}
          </code>
        </pre>
        <button
          className="copy"
          data-message={copy !== "Copy"}
          aria-label="Copy code"
          title="Copy code"
          onClick={copySnippet}
        >
          <Icon name={copy === "Copied" ? "check" : "copy"} size={17} />
          <span role="status">{copy}</span>
        </button>
      </div>
      <div role="status">
        {result === "blocked" && (
          <p className="result-notice">
            The host limited this request. Try again later or{" "}
            <a href="https://github.com/thepeternemec/newsbeat#run-it-in-a-few-commands">
              run Newsbeat locally
            </a>
            .
          </p>
        )}
        {result === "failure" && (
          <p className="result-notice">
            Could not read the feed. Try again or <a href="#example">see the offline example</a>.
          </p>
        )}
        {result && typeof result === "object" && <ResponsePreview feed={result} />}
        {result === "loading" && <p className="result-notice">Reading saved snapshot…</p>}
      </div>
    </section>
  );
}
