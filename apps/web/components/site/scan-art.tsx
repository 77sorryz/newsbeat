/** A scan target, with no synthetic prices or charts. */
export default function ScanArt() {
  return <svg className="scan-art" viewBox="0 0 120 120" fill="none" aria-hidden="true">
    <g stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <path d="M32 13H18a5 5 0 0 0-5 5v14m75-19h14a5 5 0 0 1 5 5v14m0 56v14a5 5 0 0 1-5 5H88m-56 0H18a5 5 0 0 1-5-5V88"/>
      <path d="M27 27h66v66H27z" fill="currentColor" opacity=".14" stroke="none"/>
      <path d="M35 39h49M35 49h32M35 72h49M35 82h40" opacity=".72"/>
      <g className="scan-line">
        <path d="M6 60h108" strokeWidth="12" opacity=".14"/>
        <path d="M6 60h108"/>
      </g>
    </g>
  </svg>;
}
