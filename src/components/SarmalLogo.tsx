import React from 'react';

interface SarmalLogoProps {
  accent: string;
  accentInk: string;
  size?: number;
}

/**
 * Bespoke Minimalist Spiral ("Sarmal") Vector Mark:
 * Continuous organic acoustic/spiral waveform inside a sculpted squircle.
 */
export const SarmalLogo: React.FC<SarmalLogoProps> = ({ accent, accentInk, size = 30 }) => {
  return (
    <span
      className="inline-flex items-center justify-center shrink-0 relative overflow-hidden"
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.3),
        background: `linear-gradient(145deg, ${accent} 0%, ${accent}dd 100%)`,
        boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.28), 0 3px 10px -2px rgba(0,0,0,0.18)',
      }}
      aria-hidden="true"
    >
      <svg
        width={Math.round(size * 0.62)}
        height={Math.round(size * 0.62)}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M12 12c0-1.65 1.35-3 3-3 2.2 0 4 1.8 4 4 0 3.3-2.7 6-6 6-4.4 0-8-3.6-8-8 0-5.2 4.1-9 9.2-9 2.4 0 4.5.85 6.1 2.25"
          stroke={accentInk}
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <circle cx="12" cy="12" r="1.4" fill={accentInk} />
      </svg>
    </span>
  );
};
