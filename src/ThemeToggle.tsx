'use client';

import { useSyncExternalStore } from 'react';
import { Moon, Sun } from 'lucide-react';
import { getServerTheme, getTheme, setTheme, subscribeTheme } from './theme';

export function useTheme() {
  return useSyncExternalStore(subscribeTheme, getTheme, getServerTheme);
}

export default function ThemeToggle() {
  const theme = useTheme();
  const isDark = theme === 'dark';
  const next = isDark ? 'light' : 'dark';
  const label = isDark ? 'สลับเป็นธีมสว่าง (Light)' : 'สลับเป็นธีมมืด (Dark)';

  return (
    <button
      type="button"
      className={`theme-toggle-single ${isDark ? 'is-dark' : 'is-light'}`}
      role="switch"
      aria-checked={isDark}
      aria-label={label}
      title={label}
      onClick={() => setTheme(next)}
    >
      <span className="theme-track" aria-hidden="true">
        <span className="theme-stars">
          <i className="star s1" />
          <i className="star s2" />
          <i className="star s3" />
        </span>
        <span className="theme-clouds">
          <i className="cloud c1" />
          <i className="cloud c2" />
        </span>
        <span className="theme-thumb">
          <span className="theme-icon icon-sun">
            <Sun size={14} strokeWidth={2.4} />
          </span>
          <span className="theme-icon icon-moon">
            <Moon size={14} strokeWidth={2.3} />
          </span>
        </span>
      </span>
      <span className="theme-toggle-label">{isDark ? 'Dark' : 'Light'}</span>
    </button>
  );
}
