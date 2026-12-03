import React, { useRef, useState } from 'react';
import { Bookmark, Compass, Headphones, Home, Mic } from 'lucide-react';
import type { ThemeTokens } from '../../shared/types.js';

export type CleanTabId = 0 | 1 | 2 | 3 | 4; // 0:Ana Sayfa, 1:Keşfet, 2:Dinle, 3:Konuş, 4:Kelimelerim

interface LiquidGlassNavbarProps {
  activeTab: CleanTabId;
  theme: ThemeTokens;
  forceDark?: boolean;
  onSelectTab: (tab: CleanTabId) => void;
}

const TABS: Array<{
  id: CleanTabId;
  label: string;
  Icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
}> = [
  { id: 0, label: 'Ana Sayfa', Icon: Home },
  { id: 1, label: 'Keşfet', Icon: Compass },
  { id: 2, label: 'Dinle', Icon: Headphones },
  { id: 3, label: 'Konuş', Icon: Mic },
  { id: 4, label: 'Kelimelerim', Icon: Bookmark },
];

export const LiquidGlassNavbar: React.FC<LiquidGlassNavbarProps> = ({
  activeTab,
  theme,
  forceDark = false,
  onSelectTab,
}) => {
  const dockRef = useRef<HTMLDivElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const isDark = theme.dark || forceDark;

  const selectFromPointer = (clientX: number) => {
    const dock = dockRef.current;
    if (!dock) return;
    const rect = dock.getBoundingClientRect();
    const rel = Math.max(0, Math.min(rect.width - 1, clientX - rect.left));
    const idx = Math.min(TABS.length - 1, Math.floor((rel / rect.width) * TABS.length)) as CleanTabId;
    if (idx !== activeTab) {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate(8);
        } catch {
          // ignore
        }
      }
      onSelectTab(idx);
    }
  };

  return (
    <div className="glass-dock-wrap-fixed">
      <div
        ref={dockRef}
        role="tablist"
        aria-label="Ana menü"
        className={`glass-dock ${isDark ? 'glass-dock-dark' : 'glass-dock-light'}`}
        onPointerDown={(e) => {
          setDragging(true);
          e.currentTarget.setPointerCapture(e.pointerId);
          selectFromPointer(e.clientX);
        }}
        onPointerMove={(e) => {
          if (dragging) selectFromPointer(e.clientX);
        }}
        onPointerUp={(e) => {
          setDragging(false);
          try {
            e.currentTarget.releasePointerCapture(e.pointerId);
          } catch {
            // ignore
          }
        }}
        onPointerCancel={() => setDragging(false)}
      >
        <div
          className="glass-slider"
          style={{
            transform: `translateX(${activeTab * 100}%)`,
            background: isDark ? 'rgba(52, 211, 153, 0.22)' : theme.slider,
          }}
        />
        {TABS.map(({ id, label, Icon }) => {
          const isActive = activeTab === id;
          const color = isActive
            ? isDark
              ? '#6EE7B7'
              : theme.accent
            : isDark
            ? '#E2E8F0'
            : theme.mute;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={isActive}
              data-tab={id}
              className="glass-tab"
              style={{ color }}
              onClick={() => onSelectTab(id)}
            >
              <Icon size={17} strokeWidth={isActive ? 2.4 : 2} />
              <span className="truncate max-w-full">{label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
