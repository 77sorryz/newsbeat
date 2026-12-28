"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main id="main" className="shell prose">
      <h1>The page could not load.</h1>
      <p>Your research snapshot is separate from this page. Try opening the desk again.</p>
      <button className="primary-button" onClick={reset}>
        Try again
      </button>
    </main>
  );
}
