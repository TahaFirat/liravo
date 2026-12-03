import React from 'react';

interface ToastProps {
  message: string | null;
}

export const Toast: React.FC<ToastProps> = ({ message }) => {
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed left-1/2 z-50 pointer-events-none transition-all duration-200"
      style={{
        top: 'calc(var(--safe-top, 0px) + 12px)',
        transform: message ? 'translate(-50%, 0)' : 'translate(-50%, -64px)',
        opacity: message ? 1 : 0,
      }}
    >
      <div className="bg-slate-900 text-white text-xs font-semibold px-4 py-2.5 rounded-full shadow-2xl border border-white/10 whitespace-nowrap">
        {message ?? ''}
      </div>
    </div>
  );
};
