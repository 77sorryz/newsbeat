const paths = {
  arrow: "M4 12h16m-7-7 7 7-7 7",
  external: "M5 19 19 5M6 5h13v13",
  code: "M7 6l-6 6 6 6m10-12 6 6-6 6M14 3l-4 18",
  copy: "M9 9h12v12H9zM15 5V3H3v12h2",
  check: "m4 12 5 5L20 6",
  terminal: "m3 5 7 7-7 7m10 0h8",
  play: "M6 3.5v17l14-8.5z",
  close: "M5 5l14 14m0-14L5 19",
  menu: "M3 8h18M3 16h18",
};
export function Icon({ name, size = 18 }: { name: keyof typeof paths; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  );
}
