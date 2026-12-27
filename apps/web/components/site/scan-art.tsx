/** Abstract screenshot stack. No example quotes or invented signals. */
export default function ScanArt() {
  return <svg className="scan-art" viewBox="0 0 224 142" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="scan-back" x2=".8" y2="1">
        <stop stopColor="#92bbff"/><stop offset="1" stopColor="#2b57ec"/>
      </linearGradient>
      <linearGradient id="scan-area" x2="0" y2="1">
        <stop stopColor="#70a3ff" stopOpacity=".75"/><stop offset="1" stopColor="#cfdeff" stopOpacity=".2"/>
      </linearGradient>
    </defs>
    <g transform="rotate(-13 101 68)">
      <rect x="42" y="24" width="118" height="90" rx="14" fill="url(#scan-back)" stroke="#d3e2ff" strokeWidth="2"/>
      <circle cx="55" cy="38" r="4" fill="white" opacity=".8"/>
    </g>
    <g transform="rotate(10 125 71)">
      <rect x="63" y="28" width="112" height="89" rx="14" fill="#fff" stroke="#dce8ff" strokeWidth="2"/>
      <circle cx="80" cy="45" r="7" fill="#4a71f3"/>
      <path d="M94 42h40m-40 7h20" stroke="#bfcef5" strokeWidth="4" strokeLinecap="round"/>
      <path d="M74 89l14-10 9 4 14-16 13 7 11-2 12-15 7 1 11-12v48H74Z" fill="url(#scan-area)"/>
      <path d="M74 89l14-10 9 4 14-16 13 7 11-2 12-15 7 1 11-12" stroke="#3365ed" strokeWidth="3" strokeLinejoin="round"/>
      <path d="M78 104h33" stroke="#93e5cf" strokeWidth="7" strokeLinecap="round"/>
      <path d="M125 104h33" stroke="#ffbecd" strokeWidth="7" strokeLinecap="round"/>
    </g>
    <path d="M58 14H40q-9 0-9 9v14m135-23h18q9 0 9 9v14M58 129H40q-9 0-9-9v-14m135 23h18q9 0 9-9v-14" stroke="#3661f1" strokeWidth="3" strokeLinecap="round"/>
    <path className="scan-line" d="M22 72h180" stroke="#5289ff" strokeWidth="3" strokeLinecap="round"/>
  </svg>;
}
