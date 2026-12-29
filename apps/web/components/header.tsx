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
          Newsbeat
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
        <span className="edition">U.S. Edition</span>
        <a className="saved-link" href="/#saved">
          <Icon name="bookmark" size={17} />
          Saved
        </a>
      </div>
    </header>
  );
}
