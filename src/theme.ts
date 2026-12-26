export type Theme = 'light' | 'dark';
export type SiteThemeMeta = { light: string; dark: string; primary: string };
export type SiteThemePreset = {
  id: string;
  name: string;
  tagline: string;
  swatches: string[];
  meta: SiteThemeMeta;
};
export type SiteThemePayload = {
  theme: string;
  updatedAt: string | null;
  preset: SiteThemePreset;
  presets: SiteThemePreset[];
};

const storageKey = 'gg-board-theme';
const siteThemeKey = 'gg-board-site-theme';
const themeLinkId = 'gg-site-theme-css';
const defaultMeta: SiteThemeMeta = { light: '#f5f7fb', dark: '#0d111a', primary: '#3f51e5' };

const isBrowser = typeof window !== 'undefined' && typeof document !== 'undefined';
const system = isBrowser && typeof window.matchMedia === 'function'
  ? window.matchMedia('(prefers-color-scheme: dark)')
  : null;
const validTheme = (value: string | null): Theme | null => (value === 'light' || value === 'dark' ? value : null);
let preference: Theme | null = null;
if (isBrowser) {
  try {
    preference = validTheme(localStorage.getItem(storageKey));
  } catch {
    /* Keep themes usable when storage is blocked. */
  }
}
let theme: Theme = preference || (system?.matches ? 'dark' : 'light');

let siteThemeId = 'slate-indigo';
let siteThemeVersion = '';
let siteThemeMeta: SiteThemeMeta = defaultMeta;
if (isBrowser) {
  try {
    const cached = JSON.parse(localStorage.getItem(siteThemeKey) || 'null');
    if (cached && typeof cached.id === 'string') {
      siteThemeId = cached.id;
      if (typeof cached.updatedAt === 'string') siteThemeVersion = cached.updatedAt;
      if (cached.meta && typeof cached.meta.light === 'string' && typeof cached.meta.dark === 'string') {
        siteThemeMeta = cached.meta;
      }
    }
  } catch {
    /* Ignore malformed cache. */
  }
}

const listeners = new Set<() => void>();
const siteThemeListeners = new Set<() => void>();

function applyTheme() {
  if (!isBrowser) return;
  document.documentElement.dataset.theme = theme;
  document.documentElement.dataset.siteTheme = siteThemeId;
  document.documentElement.style.colorScheme = theme;
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) meta.content = theme === 'dark' ? siteThemeMeta.dark : siteThemeMeta.light;
}

function update() {
  theme = preference || (system?.matches ? 'dark' : 'light');
  applyTheme();
  listeners.forEach(listener => listener());
}

function systemChanged() {
  if (!preference) update();
}

function storageChanged(event: StorageEvent) {
  if (event.key === siteThemeKey) {
    try {
      const next = JSON.parse(event.newValue || 'null');
      if (next && typeof next.id === 'string') {
        applySiteTheme(next.id, next.updatedAt || '', next.meta, false);
      }
    } catch {
      /* Ignore storage parse errors. */
    }
    return;
  }
  if (event.key !== storageKey && event.key !== null) return;
  preference = validTheme(event.newValue);
  update();
}

if (isBrowser) applyTheme();

export function getTheme() {
  return theme;
}

export function getServerTheme(): Theme {
  return 'light';
}

export function getSiteTheme() {
  return { id: siteThemeId, version: siteThemeVersion, meta: siteThemeMeta };
}

let transitionTimer: number | null = null;
function triggerThemeTransition() {
  if (!isBrowser) return;
  const cl = document.documentElement.classList;
  if (!cl) return;
  cl.add('theme-transitioning');
  if (transitionTimer !== null) clearTimeout(transitionTimer);
  transitionTimer = window.setTimeout(() => {
    cl.remove('theme-transitioning');
    transitionTimer = null;
  }, 380);
}

export function setTheme(next: Theme) {
  preference = next;
  if (isBrowser) {
    try {
      localStorage.setItem(storageKey, next);
    } catch {
      /* The selection still applies for this visit. */
    }
  }
  triggerThemeTransition();
  update();
}

export function subscribeTheme(listener: () => void) {
  if (!isBrowser) return () => {};
  if (!listeners.size) {
    system?.addEventListener('change', systemChanged);
    window.addEventListener('storage', storageChanged);
    update();
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (!listeners.size && !siteThemeListeners.size) {
      system?.removeEventListener('change', systemChanged);
      window.removeEventListener('storage', storageChanged);
    }
  };
}

function refreshThemeStylesheet(versionToken: string) {
  if (!isBrowser) return;
  const href = `/api/public/theme.css?t=${encodeURIComponent(versionToken)}`;
  let link = document.getElementById(themeLinkId) as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.id = themeLinkId;
    link.rel = 'stylesheet';
    link.href = href;
    document.head.appendChild(link);
    return;
  }
  if (link.getAttribute('href') === href) return;
  const next = document.createElement('link');
  next.rel = 'stylesheet';
  next.href = href;
  next.onload = () => {
    const old = document.getElementById(themeLinkId);
    if (old && old !== next) old.remove();
    next.id = themeLinkId;
  };
  next.onerror = () => {
    next.remove();
  };
  document.head.appendChild(next);
}

export function applySiteTheme(
  input: string | SiteThemePayload | null | undefined,
  version?: string | null,
  meta?: SiteThemeMeta,
  persist = true,
) {
  if (!input) return;
  const id = typeof input === 'string' ? input : input.theme;
  if (!id) return;
  const nextVersion = typeof input === 'string' ? version || '' : input.updatedAt || '';
  const nextMeta = typeof input === 'string' ? meta || siteThemeMeta : input.preset?.meta || siteThemeMeta;
  const changed = id !== siteThemeId || (nextVersion && nextVersion !== siteThemeVersion);

  siteThemeId = id;
  if (nextVersion) siteThemeVersion = nextVersion;
  siteThemeMeta = nextMeta;

  if (persist) {
    try {
      localStorage.setItem(
        siteThemeKey,
        JSON.stringify({ id: siteThemeId, updatedAt: siteThemeVersion, meta: siteThemeMeta }),
      );
    } catch {
      /* Ignore storage quota errors. */
    }
  }

  if (changed) {
    triggerThemeTransition();
    refreshThemeStylesheet(`${siteThemeId}:${siteThemeVersion || Date.now()}`);
  }
  applyTheme();
  siteThemeListeners.forEach(listener => listener());
}

export function subscribeSiteTheme(listener: () => void) {
  if (!isBrowser) return () => {};
  if (!listeners.size && !siteThemeListeners.size) {
    window.addEventListener('storage', storageChanged);
  }
  siteThemeListeners.add(listener);
  return () => {
    siteThemeListeners.delete(listener);
    if (!listeners.size && !siteThemeListeners.size) {
      system?.removeEventListener('change', systemChanged);
      window.removeEventListener('storage', storageChanged);
    }
  };
}

let bootLoaded = false;
export async function loadSiteTheme(force = false): Promise<SiteThemePayload | null> {
  if (!isBrowser) return null;
  if (bootLoaded && !force) return null;
  bootLoaded = true;
  try {
    const res = await fetch('/api/public/theme', { cache: 'no-store' });
    if (!res.ok) return null;
    const data = (await res.json()) as SiteThemePayload;
    applySiteTheme(data);
    return data;
  } catch {
    return null;
  }
}

if (isBrowser) {
  void loadSiteTheme();
}
