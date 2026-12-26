type Props = { size?: number; className?: string; spin?: boolean };

export function Chakra({ size = 96, className = "", spin = false }: Props) {
  const spokes = Array.from({ length: 24 });
  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      className={`${spin ? "ashoka-spin" : ""} ${className}`}
      aria-hidden="true"
    >
      <circle
        cx="50"
        cy="50"
        r="46"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      />
      <circle cx="50" cy="50" r="6" fill="currentColor" />
      {spokes.map((_, i) => (
        <line
          key={i}
          x1="50"
          y1="50"
          x2="50"
          y2="6"
          stroke="currentColor"
          strokeWidth="1.2"
          transform={`rotate(${(i * 360) / 24} 50 50)`}
        />
      ))}
    </svg>
  );
}

export function CivicSeal({ spin = false }: { spin?: boolean }) {
  return (
    <div className="civic-seal" aria-hidden="true">
      <svg viewBox="0 0 400 400" fill="none" className="seal-rings">
        {[174, 183, 197].map(r => (
          <circle key={r} cx="200" cy="200" r={r} stroke="currentColor" opacity=".23" />
        ))}
        <circle cx="200" cy="200" r="190" stroke="currentColor" strokeWidth="5" strokeDasharray="1 5.22" opacity=".45" />
        {Array.from({ length: 48 }, (_, i) => (
          <ellipse key={i} cx="200" cy="200" rx="87" ry="172" stroke="currentColor"
            strokeWidth=".65" opacity=".26" transform={`rotate(${i * 3.75} 200 200)`} />
        ))}
        <path d="M 24 148 A 183 183 0 0 1 327 68" stroke="var(--saffron)" strokeWidth="4" />
        <path d="M 376 252 A 183 183 0 0 1 73 332" stroke="#15915d" strokeWidth="4" />
      </svg>
      <Chakra className="seal-wheel" spin={spin} />
    </div>
  );
}
