/**
 * Line drawing of a classical facade with a market line running through it.
 * Pure SVG so the hero needs no external imagery.
 */
export function HeroArt({ className = "" }: { className?: string }) {
  const columns = Array.from({ length: 10 }, (_, i) => 240 + i * 80);
  return (
    <svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden>
      <defs>
        <radialGradient id="glow" cx="50%" cy="38%" r="55%">
          <stop offset="0%" stopColor="#C9927A" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#C9927A" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="fade" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="#FAF7F2" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#FAF7F2" stopOpacity="0.04" />
        </linearGradient>
      </defs>
      <rect width="1440" height="900" fill="url(#glow)" />

      <g fill="none" stroke="url(#fade)" strokeWidth="1.2">
        {/* Pediment */}
        <path d="M180 300 L720 150 L1260 300 Z" />
        <path d="M230 292 L720 172 L1210 292" />
        {/* Entablature */}
        <rect x="180" y="300" width="1080" height="34" />
        <rect x="200" y="334" width="1040" height="14" />
        {/* Columns with simple capitals and bases */}
        {columns.map((x) => (
          <g key={x}>
            <rect x={x - 26} y="348" width="52" height="10" />
            <line x1={x - 20} y1="358" x2={x - 20} y2="690" />
            <line x1={x + 20} y1="358" x2={x + 20} y2="690" />
            <line x1={x - 7} y1="362" x2={x - 7} y2="686" strokeOpacity="0.5" />
            <line x1={x + 7} y1="362" x2={x + 7} y2="686" strokeOpacity="0.5" />
            <rect x={x - 26} y="690" width="52" height="10" />
          </g>
        ))}
        {/* Steps */}
        <rect x="170" y="700" width="1100" height="16" />
        <rect x="140" y="716" width="1160" height="16" />
        <rect x="110" y="732" width="1220" height="16" />
      </g>

      {/* Market line — sits below the headline block so it never crosses the CTA */}
      <g transform="translate(0 170) scale(1 0.7)">
      <path
        d="M0 620 C 120 600, 180 640, 260 610 S 400 560, 470 580 S 600 640, 680 590 S 780 470, 860 500 S 980 560, 1050 470 S 1180 380, 1260 410 S 1380 330, 1440 300"
        fill="none"
        stroke="#C9927A"
        strokeOpacity="0.55"
        strokeWidth="1.5"
      />
      <circle cx="1050" cy="470" r="4" fill="#C9927A" fillOpacity="0.8" />
      <line x1="1050" y1="150" x2="1050" y2="760" stroke="#C9927A" strokeOpacity="0.25" strokeDasharray="2 6" />
      </g>
    </svg>
  );
}
