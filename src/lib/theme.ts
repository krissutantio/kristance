/**
 * Curated Kristance theme engine (Midnight Navy, Forest Pine, Linen & Rose, Blush & Velvet).
 * Persists locally per device so both partners can pick their own favorite palette.
 */

export type AppThemeId = 'navy' | 'forest' | 'linen' | 'blush';
export type TimeOfDayAtmosphere = 'morning' | 'day' | 'golden' | 'night';

export function getTimeOfDayAtmosphere(hour: number): TimeOfDayAtmosphere {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  if (h >= 5 && h <= 10) return 'morning';
  if (h >= 11 && h <= 16) return 'day';
  if (h >= 17 && h <= 20) return 'golden';
  return 'night';
}

export interface GlobeRgbPalette {
  dark: 0 | 1;
  baseColor: [number, number, number];
  glowColor: [number, number, number];
  mapBrightness: number;
  diffuse: number;
  homeMarker: [number, number, number];
  visitedMarker: [number, number, number];
  dreamMarker: [number, number, number];
  opacity: number;
}

export interface AppThemeMeta {
  id: AppThemeId;
  name: string;
  tagline: string;
  swatches: [string, string, string];
  lightThemeColor: string;
  darkThemeColor: string;
  globe: {
    light: GlobeRgbPalette;
    dark: GlobeRgbPalette;
  };
}

export const DEFAULT_THEME_ID: AppThemeId = 'navy';
const THEME_STORAGE_KEY = 'kristance_theme';
export const THEME_CHANGE_EVENT = 'kristance-theme-change';

export const APP_THEMES: AppThemeMeta[] = [
  {
    id: 'navy',
    name: 'Midnight Navy',
    tagline: 'Starlight navy, forest sage & champagne',
    swatches: ['#1b365d', '#2e5c45', '#dfc088'],
    lightThemeColor: '#f3f6fb',
    darkThemeColor: '#0b1324',
    globe: {
      light: {
        dark: 0,
        baseColor: [0.89, 0.93, 0.98],
        glowColor: [0.76, 0.85, 0.96],
        mapBrightness: 6.2,
        diffuse: 1.25,
        homeMarker: [0.11, 0.25, 0.48],
        visitedMarker: [0.84, 0.43, 0.39],
        dreamMarker: [0.78, 0.58, 0.25],
        opacity: 0.96,
      },
      dark: {
        dark: 1,
        baseColor: [0.16, 0.24, 0.42],
        glowColor: [0.22, 0.34, 0.56],
        mapBrightness: 6.4,
        diffuse: 1.25,
        homeMarker: [0.46, 0.72, 0.98],
        visitedMarker: [0.91, 0.55, 0.52],
        dreamMarker: [0.89, 0.76, 0.48],
        opacity: 0.98,
      },
    },
  },
  {
    id: 'forest',
    name: 'Forest Pine',
    tagline: 'Botanical evergreen, navy & honey gold',
    swatches: ['#1f4e37', '#1f3b63', '#c58f38'],
    lightThemeColor: '#f2f7f4',
    darkThemeColor: '#0d1813',
    globe: {
      light: {
        dark: 0,
        baseColor: [0.88, 0.94, 0.9],
        glowColor: [0.75, 0.88, 0.8],
        mapBrightness: 6.0,
        diffuse: 1.22,
        homeMarker: [0.18, 0.36, 0.58],
        visitedMarker: [0.82, 0.42, 0.38],
        dreamMarker: [0.78, 0.58, 0.22],
        opacity: 0.96,
      },
      dark: {
        dark: 1,
        baseColor: [0.15, 0.28, 0.21],
        glowColor: [0.22, 0.42, 0.31],
        mapBrightness: 6.2,
        diffuse: 1.25,
        homeMarker: [0.46, 0.74, 0.96],
        visitedMarker: [0.92, 0.56, 0.5],
        dreamMarker: [0.91, 0.75, 0.43],
        opacity: 0.98,
      },
    },
  },
  {
    id: 'linen',
    name: 'Linen & Rose',
    tagline: 'Warm scrapbook cream, rose & espresso',
    swatches: ['#d66e63', '#5f8d6e', '#c98e32'],
    lightThemeColor: '#fbf6f0',
    darkThemeColor: '#14100e',
    globe: {
      light: {
        dark: 0,
        baseColor: [0.96, 0.92, 0.88],
        glowColor: [0.96, 0.88, 0.82],
        mapBrightness: 5.8,
        diffuse: 1.2,
        homeMarker: [0.29, 0.54, 0.72],
        visitedMarker: [0.84, 0.43, 0.39],
        dreamMarker: [0.82, 0.58, 0.19],
        opacity: 0.96,
      },
      dark: {
        dark: 1,
        baseColor: [0.28, 0.23, 0.2],
        glowColor: [0.44, 0.32, 0.28],
        mapBrightness: 6.0,
        diffuse: 1.2,
        homeMarker: [0.46, 0.71, 0.88],
        visitedMarker: [0.92, 0.52, 0.48],
        dreamMarker: [0.92, 0.7, 0.33],
        opacity: 0.98,
      },
    },
  },
  {
    id: 'blush',
    name: 'Blush & Velvet',
    tagline: 'Dusty rose silk & deep plum velvet',
    swatches: ['#b8566b', '#5d7c70', '#d4a062'],
    lightThemeColor: '#fcf5f6',
    darkThemeColor: '#1a1015',
    globe: {
      light: {
        dark: 0,
        baseColor: [0.97, 0.91, 0.93],
        glowColor: [0.95, 0.84, 0.88],
        mapBrightness: 5.8,
        diffuse: 1.22,
        homeMarker: [0.29, 0.54, 0.72],
        visitedMarker: [0.76, 0.35, 0.46],
        dreamMarker: [0.82, 0.6, 0.28],
        opacity: 0.96,
      },
      dark: {
        dark: 1,
        baseColor: [0.3, 0.18, 0.25],
        glowColor: [0.48, 0.28, 0.38],
        mapBrightness: 6.2,
        diffuse: 1.25,
        homeMarker: [0.5, 0.74, 0.95],
        visitedMarker: [0.92, 0.58, 0.66],
        dreamMarker: [0.9, 0.74, 0.45],
        opacity: 0.98,
      },
    },
  },
];

export function isValidThemeId(value: unknown): value is AppThemeId {
  return value === 'navy' || value === 'forest' || value === 'linen' || value === 'blush';
}

export function getThemeMeta(id: AppThemeId): AppThemeMeta {
  return APP_THEMES.find((t) => t.id === id) ?? APP_THEMES[0];
}

export function getSavedTheme(): AppThemeId {
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (isValidThemeId(raw)) return raw;
  } catch {
    // Ignore storage errors
  }
  return DEFAULT_THEME_ID;
}

export function syncStatusBarColor(id: AppThemeId): void {
  if (typeof document === 'undefined') return;
  const safeId: AppThemeId = isValidThemeId(id) ? id : DEFAULT_THEME_ID;
  const meta = getThemeMeta(safeId);
  const isDark =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;
  const activeColor = isDark ? meta.darkThemeColor : meta.lightThemeColor;

  // Omit static theme-color meta tags so iOS 26 standalone PWAs use live DOM background sampling
  document.querySelectorAll('meta[name="theme-color"]').forEach((el) => el.remove());

  document.documentElement.style.backgroundColor = activeColor;
  if (document.body) {
    document.body.style.backgroundColor = activeColor;
  }
  const probe = document.getElementById('ios-statusbar-probe');
  if (probe) {
    probe.style.backgroundColor = activeColor;
    // Brief opacity nudge encourages iOS WebKit to re-sample the top edge immediately
    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      probe.style.opacity = '0.999';
      window.requestAnimationFrame(() => {
        probe.style.backgroundColor = activeColor;
        probe.style.opacity = '1';
      });
    }
  }
}

export function applyAppTheme(id: AppThemeId): void {
  const safeId: AppThemeId = isValidThemeId(id) ? id : DEFAULT_THEME_ID;

  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = safeId;
    syncStatusBarColor(safeId);
  }

  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, safeId);
  } catch {
    // Ignore storage errors
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<AppThemeId>(THEME_CHANGE_EVENT, { detail: safeId }));
  }
}

let themeSyncBound = false;

export function initThemeColorSync(): void {
  if (themeSyncBound || typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return;
  }
  themeSyncBound = true;
  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  const onChange = () => syncStatusBarColor(getSavedTheme());
  mq.addEventListener?.('change', onChange);
}
