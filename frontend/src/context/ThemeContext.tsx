import { createContext, ReactNode, useContext, useEffect, useState } from 'react';
import { AccentPreset, ThemeMode } from '../types';

const THEME_STORAGE_KEY = 'glowup_theme_mode';
const ACCENT_STORAGE_KEY = 'glowup_accent_preset';
const SALON_OVERRIDE_KEY = 'glowup_salon_name_override';

export interface AccentOption {
  id: AccentPreset;
  label: string;
  swatch: string;
}

export const ACCENT_OPTIONS: AccentOption[] = [
  { id: 'ciruela', label: 'Ciruela', swatch: '#8B3B68' },
  { id: 'rosa', label: 'Rosa Seco', swatch: '#B8446C' },
  { id: 'lavanda', label: 'Lavanda', swatch: '#5D47C6' },
  { id: 'salvia', label: 'Verde Salvia', swatch: '#2A6F5B' },
  { id: 'terracota', label: 'Terracota', swatch: '#B35233' },
];

interface ThemeContextValue {
  themeMode: ThemeMode;
  resolvedTheme: 'light' | 'dark';
  accent: AccentPreset;
  salonNameOverride: string;
  setThemeMode: (mode: ThemeMode) => void;
  setAccent: (accent: AccentPreset) => void;
  setSalonNameOverride: (name: string) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function readStoredTheme(): ThemeMode {
  try {
    const val = localStorage.getItem(THEME_STORAGE_KEY);
    if (val === 'light' || val === 'dark' || val === 'system') return val;
  } catch {
    // Ignore storage access errors
  }
  return 'light';
}

function readStoredAccent(): AccentPreset {
  try {
    const val = localStorage.getItem(ACCENT_STORAGE_KEY);
    if (
      val === 'ciruela' ||
      val === 'rosa' ||
      val === 'lavanda' ||
      val === 'salvia' ||
      val === 'terracota'
    ) {
      return val;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'ciruela';
}

function readStoredSalonOverride(): string {
  try {
    return localStorage.getItem(SALON_OVERRIDE_KEY) ?? '';
  } catch {
    return '';
  }
}

function getSystemTheme(): 'light' | 'dark' {
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [themeMode, setThemeModeState] = useState<ThemeMode>(readStoredTheme);
  const [systemTheme, setSystemTheme] = useState<'light' | 'dark'>(getSystemTheme);
  const [accent, setAccentState] = useState<AccentPreset>(readStoredAccent);
  const [salonNameOverride, setSalonNameOverrideState] = useState<string>(readStoredSalonOverride);

  const resolvedTheme: 'light' | 'dark' = themeMode === 'system' ? systemTheme : themeMode;

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => setSystemTheme(e.matches ? 'dark' : 'light');
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = resolvedTheme;
    root.dataset.accent = accent;

    const themeColorMeta = document.querySelector('meta[name="theme-color"]');
    if (themeColorMeta) {
      themeColorMeta.setAttribute('content', resolvedTheme === 'dark' ? '#141114' : '#FAF7F5');
    }
  }, [resolvedTheme, accent]);

  const setThemeMode = (mode: ThemeMode) => {
    setThemeModeState(mode);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, mode);
    } catch {
      // Ignore
    }
  };

  const setAccent = (next: AccentPreset) => {
    setAccentState(next);
    try {
      localStorage.setItem(ACCENT_STORAGE_KEY, next);
    } catch {
      // Ignore
    }
  };

  const setSalonNameOverride = (name: string) => {
    setSalonNameOverrideState(name);
    try {
      if (name.trim()) {
        localStorage.setItem(SALON_OVERRIDE_KEY, name.trim());
      } else {
        localStorage.removeItem(SALON_OVERRIDE_KEY);
      }
    } catch {
      // Ignore
    }
  };

  return (
    <ThemeContext.Provider
      value={{
        themeMode,
        resolvedTheme,
        accent,
        salonNameOverride,
        setThemeMode,
        setAccent,
        setSalonNameOverride,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme debe usarse dentro de ThemeProvider');
  }
  return ctx;
}
