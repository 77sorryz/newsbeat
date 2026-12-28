/** Shared masthead, compact app mark and accessible home link text. */
export default function BrandMark({ className, size = 36 }: { className?: string; size?: number }) {
  return <img className={["brand-mark",className].filter(Boolean).join(" ")} src="/brand/newsbeat.svg"
    alt="" width={size} height={size} aria-hidden="true" />;
}

export function BrandWordmark({ className, width = 112, color = "currentColor" }: {
  className?: string; width?: number; color?: string;
}) {
  return <span className={["nb-name",className].filter(Boolean).join(" ")}
    style={{ color, fontSize: width / 4.25 }}>Newsbeat</span>;
}

export function BrandLockup() {
  return <span className="brand-lockup"><BrandMark size={34} /><BrandWordmark /></span>;
}
