import React from 'react';

interface ToastProps {
  message: string | null;
}

/**
 * Floating iOS-style pill toast anchored cleanly above the bottom dock
 * so it NEVER overlaps headers, story titles, or Dynamic Island.
 */
export const Toast: React.FC<ToastProps> = ({ message }) => {
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed left-1/2 z-[60] pointer-events-none transition-all duration-200 max-w-[calc(100%-32px)]"
      style={{
        bottom: 'calc(max(12px, var(--safe-bottom, 0px)) + 72px)',
        transform: message ? 'translate(-50%, 0)' : 'translate(-50%, 16px)',
        opacity: message ? 1 : 0,
      }}
    >
      <div className="bg-slate-900/95 backdrop-blur-md text-white text-[13px] font-semibold px-4 py-2.5 rounded-full shadow-2xl border border-white/15 truncate">
        {message ?? ''}
      </div>
    </div>
  );
};
