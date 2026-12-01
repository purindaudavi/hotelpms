// Brand loader: one tile that steps through the six band shapes (D, bed, quarter, rooms, circle, arch),
// a quarter of a second each, with a short cross-fade. Colours come from the --sk-* tokens on .brand-tiles
// in globals.css, so it follows the light / dark theme. Under reduced motion it rests on the D tile.

type BrandLoaderProps = {
  /** Width and height in px. 60 is the size used on full-page loading screens. */
  size?: number;
  className?: string;
};

export function BrandLoader({ size = 60, className = "" }: BrandLoaderProps) {
  return (
    <span
      aria-hidden="true"
      className={`brand-tiles brand-loader ${className}`}
      style={{ width: size, height: size }}
    >
      <svg focusable="false" height={size} viewBox="0 0 80 80" width={size}>
        <g className="brand-loader-step" style={{ "--i": 0 } as React.CSSProperties}>
          <rect fill="var(--sk-a-bg)" height="80" width="80" />
          <path d="M23 16H33A24 24 0 0 1 33 64H23Z" fill="var(--sk-a-fg)" />
        </g>
        <g className="brand-loader-step" style={{ "--i": 1 } as React.CSSProperties}>
          <rect fill="var(--sk-b-bg)" height="80" width="80" />
          <rect fill="var(--sk-b-fg)" height="10" rx="3" width="12" x="18" y="28" />
          <path d="M18 42H57A5 5 0 0 1 57 52H18Z" fill="var(--sk-b-fg)" />
        </g>
        <g className="brand-loader-step" style={{ "--i": 2 } as React.CSSProperties}>
          <rect fill="var(--sk-c-bg)" height="80" width="80" />
          <path d="M0 16A64 64 0 0 1 64 80H0Z" fill="var(--sk-c-fg)" />
        </g>
        <g className="brand-loader-step" style={{ "--i": 3 } as React.CSSProperties}>
          <rect fill="var(--sk-d-bg)" height="80" width="80" />
          <g fill="var(--sk-d-fg)">
            <rect height="12" rx="2" width="12" x="16" y="16" />
            <rect height="12" rx="2" width="12" x="34" y="16" />
            <rect height="12" rx="2" width="12" x="52" y="16" />
            <rect height="12" rx="2" width="12" x="16" y="34" />
            <rect height="12" rx="2" width="12" x="34" y="34" />
            <rect height="12" rx="2" width="12" x="16" y="52" />
          </g>
          <g fill="var(--sk-d-off)">
            <rect height="12" rx="2" width="12" x="52" y="34" />
            <rect height="12" rx="2" width="12" x="34" y="52" />
            <rect height="12" rx="2" width="12" x="52" y="52" />
          </g>
        </g>
        <g className="brand-loader-step" style={{ "--i": 4 } as React.CSSProperties}>
          <rect fill="var(--sk-e-bg)" height="80" width="80" />
          <circle cx="40" cy="40" fill="var(--sk-e-fg)" r="18" />
        </g>
        <g className="brand-loader-step" style={{ "--i": 5 } as React.CSSProperties}>
          <rect fill="var(--sk-f-bg)" height="80" width="80" />
          <path d="M16 80V64A24 24 0 0 1 64 64V80Z" fill="var(--sk-f-fg)" />
        </g>
      </svg>
    </span>
  );
}
