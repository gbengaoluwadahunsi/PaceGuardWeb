import { useEffect, useState } from 'react';

export type ThemeMode = 'light' | 'dark';

const STORAGE_KEY = 'paceguard:theme';
const META_COLOR: Record<ThemeMode, string> = {
  light: '#f4f7f2',
  dark: '#0a1d14',
};

let listeners: Array<(mode: ThemeMode) => void> = [];

export function getTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'light';
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    return saved === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function applyTheme(mode: ThemeMode): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.theme = mode;
  document.documentElement.style.colorScheme = mode;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', META_COLOR[mode]);
  }
}

export function setTheme(mode: ThemeMode): void {
  applyTheme(mode);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, mode);
    } catch {
      // ignore storage quota / private mode errors
    }
  }
  for (const listener of listeners) {
    listener(mode);
  }
}

export function initTheme(): ThemeMode {
  const mode = getTheme();
  applyTheme(mode);
  return mode;
}

export function useTheme(): [ThemeMode, (next: ThemeMode) => void, () => void] {
  const [mode, setMode] = useState<ThemeMode>(() => getTheme());

  useEffect(() => {
    listeners.push(setMode);
    return () => {
      listeners = listeners.filter((l) => l !== setMode);
    };
  }, []);

  const toggle = () => setTheme(mode === 'dark' ? 'light' : 'dark');
  return [mode, setTheme, toggle];
}
