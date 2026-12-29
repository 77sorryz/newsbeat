"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Icon } from "./icons";

export default function Header() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const header = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    }
    function onOutside(event: Event) {
      if (!header.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onOutside);
    document.addEventListener("focusin", onOutside);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onOutside);
      document.removeEventListener("focusin", onOutside);
    };
  }, [open]);
  return (
    <header className="site-header" ref={header}>
      <div className="shell">
        <a className="wordmark" href="/" aria-label="Newsbeat home">
          <span className="brand-mark" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
            <i />
          </span>
          newsbeat
        </a>
        <button
          ref={button}
          className="menu-toggle"
          aria-label="Navigation menu"
          aria-controls="primary"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <Icon name={open ? "close" : "menu"} size={24} />
        </button>
        <nav
          id="primary"
          data-open={open}
          aria-label="Main navigation"
          onClick={() => setOpen(false)}
        >
          {[
            ["/", "News feed"],
            ["/app", "Research"],
            ["/developers", "Feed API"],
            ["/about", "How it works"],
          ].map(([href, name]) => (
            <a href={href} key={href} aria-current={path === href ? "page" : undefined}>
              {name}
            </a>
          ))}
        </nav>
        <a className="saved-link" href="/#saved">
          <Icon name="bookmark" size={17} />
          Saved
        </a>
        <a
          aria-label="GitHub repository"
          title="GitHub repository"
          className="github"
          href="https://github.com/thepeternemec/newsbeat"
          target="_blank"
          rel="noreferrer"
        >
          <svg width="18" height="18" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 .5a12 12 0 0 0-3.8 23.39c.6.1.82-.26.82-.58v-2.23c-3.34.72-4.04-1.42-4.04-1.42-.55-1.39-1.34-1.76-1.34-1.76-1.1-.74.08-.73.08-.73 1.2.09 1.84 1.24 1.84 1.24 1.07 1.84 2.8 1.31 3.49 1 .11-.78.42-1.31.76-1.61-2.66-.31-5.46-1.34-5.46-5.94 0-1.31.46-2.39 1.24-3.23-.13-.3-.54-1.53.11-3.18 0 0 1.01-.32 3.3 1.23a11.5 11.5 0 0 1 6 0c2.29-1.55 3.3-1.23 3.3-1.23.65 1.65.24 2.88.12 3.18.77.84 1.23 1.92 1.23 3.23 0 4.61-2.81 5.62-5.48 5.92.43.37.82 1.1.82 2.22v3.31c0 .32.22.69.83.57A12 12 0 0 0 12 .5Z" />
          </svg>
        </a>
      </div>
    </header>
  );
}
