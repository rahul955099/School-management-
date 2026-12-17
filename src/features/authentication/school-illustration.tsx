/** Original vector illustration: a school building with connected school-life icons above it. */
export function SchoolIllustration({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 420 260" className={className} role="img" aria-label="Illustration of a school campus with connected learning icons">
      <defs>
        <linearGradient id="si-roof" x1="0" x2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="1" stopColor="#e0e7ff" stopOpacity="0.9" />
        </linearGradient>
        <linearGradient id="si-wall" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.28" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0.12" />
        </linearGradient>
      </defs>
      {/* Connected icons */}
      <g stroke="#ffffff" strokeOpacity="0.45" strokeWidth="1.5">
        <line x1="90" y1="50" x2="160" y2="28" /><line x1="160" y1="28" x2="250" y2="40" /><line x1="250" y1="40" x2="330" y2="22" />
        <line x1="160" y1="28" x2="210" y2="78" /><line x1="250" y1="40" x2="210" y2="78" /><line x1="330" y1="22" x2="350" y2="72" />
      </g>
      {[[90, 50], [160, 28], [250, 40], [330, 22], [210, 78], [350, 72]].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={i === 4 ? 9 : 5.5} fill="#ffffff" fillOpacity={i === 4 ? 1 : 0.85} />
      ))}
      <path d="M205 73h10M210 68v10" stroke="#6366f1" strokeWidth="2.5" strokeLinecap="round" />
      {/* Ground */}
      <ellipse cx="210" cy="238" rx="190" ry="14" fill="#ffffff" fillOpacity="0.12" />
      {/* Building */}
      <rect x="70" y="150" width="280" height="86" rx="6" fill="url(#si-wall)" stroke="#ffffff" strokeOpacity="0.5" />
      <path d="M150 150 210 112l60 38Z" fill="url(#si-roof)" />
      <rect x="185" y="186" width="50" height="50" rx="4" fill="#ffffff" fillOpacity="0.9" />
      <line x1="210" y1="186" x2="210" y2="236" stroke="#6366f1" strokeOpacity="0.35" strokeWidth="2" />
      <circle cx="210" cy="140" r="10" fill="#ffffff" />
      <path d="M210 134v6l4 3" stroke="#6366f1" strokeWidth="2" strokeLinecap="round" fill="none" />
      {[90, 120, 270, 300].map((x) => (
        <g key={x}>
          <rect x={x} y="168" width="22" height="20" rx="3" fill="#ffffff" fillOpacity="0.75" />
          <rect x={x} y="202" width="22" height="20" rx="3" fill="#ffffff" fillOpacity="0.55" />
        </g>
      ))}
      {/* Flag */}
      <line x1="210" y1="112" x2="210" y2="92" stroke="#ffffff" strokeWidth="2" />
      <path d="M210 92h16l-4 5 4 5h-16Z" fill="#fbbf24" />
      {/* Trees */}
      {[40, 380].map((x) => (
        <g key={x}>
          <rect x={x - 2} y="208" width="4" height="28" fill="#ffffff" fillOpacity="0.6" />
          <circle cx={x} cy="200" r="16" fill="#a7f3d0" fillOpacity="0.8" />
        </g>
      ))}
      {/* Floating cards */}
      <g transform="translate(18 96)">
        <rect width="78" height="40" rx="8" fill="#ffffff" fillOpacity="0.95" />
        <rect x="8" y="9" width="30" height="5" rx="2.5" fill="#c7d2fe" />
        <rect x="8" y="20" width="22" height="10" rx="2" fill="#6366f1" />
        <rect x="34" y="16" width="10" height="14" rx="2" fill="#22d3ee" />
        <rect x="48" y="12" width="10" height="18" rx="2" fill="#a855f7" />
        <rect x="62" y="22" width="8" height="8" rx="2" fill="#c7d2fe" />
      </g>
      <g transform="translate(328 108)">
        <rect width="78" height="36" rx="8" fill="#ffffff" fillOpacity="0.95" />
        <circle cx="16" cy="18" r="9" fill="none" stroke="#e0e7ff" strokeWidth="4" />
        <path d="M16 9a9 9 0 0 1 8.5 12" fill="none" stroke="#10b981" strokeWidth="4" strokeLinecap="round" />
        <rect x="32" y="11" width="36" height="5" rx="2.5" fill="#c7d2fe" />
        <rect x="32" y="21" width="24" height="5" rx="2.5" fill="#e0e7ff" />
      </g>
    </svg>
  );
}
