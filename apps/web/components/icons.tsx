const paths = {
  search: "M20.5 20.5 16 16M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0",
  bookmark: "M6 3.5h12a1 1 0 0 1 1 1V21l-7-4.5L5 21V4.5a1 1 0 0 1 1-1z",
  refresh: "M20 5v5h-5M4 19v-5h5M4.6 9a8 8 0 0 1 14.6-1l.8 2M4 14l.8 2a8 8 0 0 0 14.6-1",
  down: "m6 9 6 6 6-6",
  left: "m15 6-6 6 6 6",
  right: "m9 6 6 6-6 6",
  back: "M20 12H4m7-7-7 7 7 7",
  activity: "M2 12h4l4-9 4.5 18 3.5-9h4",
  bars: "M4 20v-6m5 6V7m6 13V4m5 16V10",
  filter:
    "M3 7h3m4 0h11m-18 10h11m4 0h3M10 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm8 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z",
  news: "M20 5v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7h4M7 17V3h13v3M11 8h5m-5 4h5m-5 4h3",
  arrow: "M4 12h16m-7-7 7 7-7 7",
  external: "M5 19 19 5M6 5h13v13",
  code: "M7 6l-6 6 6 6m10-12 6 6-6 6M14 3l-4 18",
  copy: "M9 9h12v12H9zM15 5V3H3v12h2",
  check: "m4 12 5 5L20 6",
  terminal: "m3 5 7 7-7 7m10 0h8",
  pause: "M8 5v14M16 5v14",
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
