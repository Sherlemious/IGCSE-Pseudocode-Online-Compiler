'use client';

import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from 'react';
import { useSession } from 'next-auth/react';
import { toast } from 'sonner';
import posthog from 'posthog-js';
import { cacheThemes, clearThemeCache, readThemeCache } from './themeCache';
import {
  themes,
  type PresetThemeId,
  type ActiveThemeId,
  type ThemeColors,
  type CustomColors,
  type SavedTheme,
  DEFAULT_CUSTOM_COLORS,
  deriveThemeColors,
} from './themes';

export const FONT_FAMILIES = {
  'fira-code':       { label: 'Fira Code',       css: '"Fira Code Variable", "Fira Code", monospace', ligatures: true },
  'jetbrains-mono':  { label: 'JetBrains Mono',  css: '"JetBrains Mono", monospace',                 ligatures: true },
  'source-code-pro': { label: 'Source Code Pro',  css: '"Source Code Pro", monospace',                ligatures: false },
  'inconsolata':     { label: 'Inconsolata',      css: '"Inconsolata", monospace',                    ligatures: false },
} as const;

export type FontFamilyId = keyof typeof FONT_FAMILIES;

interface ThemeContextValue {
  themeId: ActiveThemeId;
  setTheme: (id: ActiveThemeId) => void;
  fontSize: number;
  setFontSize: (size: number) => void;
  wordWrap: boolean;
  setWordWrap: (v: boolean) => void;
  fontFamilyId: FontFamilyId;
  setFontFamily: (id: FontFamilyId) => void;
  /** When on, the editor + terminal use OpenDyslexic with extra spacing (overrides the font picker). */
  dyslexicFont: boolean;
  setDyslexicFont: (v: boolean) => void;
  /** Keyword / snippet / builtin completions in the editor. */
  autocomplete: boolean;
  setAutocomplete: (v: boolean) => void;
  /** Indent after IF/FOR/…, snap ENDIF/NEXT/… back as they are typed. On by default. */
  autoIndent: boolean;
  setAutoIndent: (v: boolean) => void;
  /** Programming ligatures (`>=`, `<-`, `!=`, …). Off by default so exam operators stay as typed. */
  fontLigatures: boolean;
  setFontLigatures: (v: boolean) => void;
  /** The signed-in user's saved custom themes (empty when signed out). */
  customThemes: SavedTheme[];
  /** True while the initial DB fetch of custom themes is in flight. */
  themesLoading: boolean;
  requestThemes: () => void;
  /** Whether a user is signed in (custom themes are a signed-in-only feature). */
  isSignedIn: boolean;
  createTheme: (name: string, colors: CustomColors) => Promise<SavedTheme | null>;
  updateTheme: (id: string, data: { name?: string; colors?: CustomColors }) => Promise<boolean>;
  deleteTheme: (id: string) => Promise<boolean>;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

const STORAGE_KEY_THEME = 'pseudocode-theme';
const STORAGE_KEY_FONT_SIZE = 'pseudocode-font-size';
const STORAGE_KEY_WORD_WRAP = 'pseudocode-word-wrap';
const STORAGE_KEY_FONT_FAMILY = 'pseudocode-font-family';
const STORAGE_KEY_DYSLEXIC = 'pseudocode-dyslexic-font';
const STORAGE_KEY_LIGATURES = 'pseudocode-font-ligatures';
const STORAGE_KEY_AUTOCOMPLETE = 'pseudocode-autocomplete';
const STORAGE_KEY_AUTO_INDENT = 'pseudocode-auto-indent';
const STORAGE_KEY_ACTIVE_COLORS = 'pseudocode-active-colors'; // first-paint cache for active custom theme
const STORAGE_KEY_LEGACY_CUSTOM = 'pseudocode-custom-theme';  // pre-multi-theme single custom theme
const DEFAULT_THEME: PresetThemeId = 'one-dark-pro';
const DEFAULT_FONT_SIZE = 14;
const MIN_FONT_SIZE = 12;
const MAX_FONT_SIZE = 24;
const DEFAULT_FONT_FAMILY: FontFamilyId = 'fira-code';

function hexToRgb(hex: string): string {
  const shorthandRegex = /^#?([a-f\d])([a-f\d])([a-f\d])$/i;
  hex = hex.replace(shorthandRegex, (_, r, g, b) => r + r + g + g + b + b);
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result ? `${parseInt(result[1], 16)}, ${parseInt(result[2], 16)}, ${parseInt(result[3], 16)}` : '0, 0, 0';
}

function applyThemeColors(colors: ThemeColors) {
  const root = document.documentElement;
  for (const [key, value] of Object.entries(colors)) {
    root.style.setProperty(`--color-${key}`, value);
  }
  root.style.setProperty('--color-primary-rgb', hexToRgb(colors.primary));
  root.style.setProperty('--color-warning-rgb', hexToRgb(colors.warning));
  root.style.setProperty('--color-error-rgb', hexToRgb(colors.error));
}

function applyFontSize(size: number) {
  document.documentElement.style.setProperty('--editor-font-size', `${size}px`);
}

const DYSLEXIC_FONT_CSS = '"OpenDyslexic", monospace';
const DYSLEXIC_LETTER_SPACING = '0.04em';
const DYSLEXIC_LINE_HEIGHT = '1.7';
const DEFAULT_LETTER_SPACING = 'normal';
const DEFAULT_LINE_HEIGHT = '1.5';
const LIGATURES_ON = 'contextual';
const LIGATURES_OFF = 'none';
const LIGATURE_FEATURES_ON = '"liga" 1, "calt" 1';
const LIGATURE_FEATURES_OFF = '"liga" 0, "calt" 0';

/**
 * Apply editor typography. When `dyslexic` is on, OpenDyslexic plus wider
 * letter-spacing/line-height override the picker selection, and ligatures
 * stay off (OpenDyslexic has none, and extra spacing would fight them).
 */
function applyTypography(id: FontFamilyId, dyslexic: boolean, ligatures: boolean) {
  const root = document.documentElement;
  root.style.setProperty('--editor-font-family', dyslexic ? DYSLEXIC_FONT_CSS : FONT_FAMILIES[id].css);
  root.style.setProperty('--editor-letter-spacing', dyslexic ? DYSLEXIC_LETTER_SPACING : DEFAULT_LETTER_SPACING);
  root.style.setProperty('--editor-line-height', dyslexic ? DYSLEXIC_LINE_HEIGHT : DEFAULT_LINE_HEIGHT);
  const ligaturesOn = ligatures && !dyslexic;
  root.style.setProperty('--editor-font-ligatures', ligaturesOn ? LIGATURES_ON : LIGATURES_OFF);
  root.style.setProperty('--editor-font-features', ligaturesOn ? LIGATURE_FEATURES_ON : LIGATURE_FEATURES_OFF);
  root.dataset.editorLigatures = ligaturesOn ? 'on' : 'off';
}

function isPreset(id: string): id is PresetThemeId {
  return id in themes;
}

function loadTheme(): ActiveThemeId {
  return localStorage.getItem(STORAGE_KEY_THEME) ?? DEFAULT_THEME;
}

function loadFontSize(): number {
  const stored = localStorage.getItem(STORAGE_KEY_FONT_SIZE);
  if (stored) {
    const parsed = parseInt(stored, 10);
    if (!isNaN(parsed) && parsed >= MIN_FONT_SIZE && parsed <= MAX_FONT_SIZE) return parsed;
  }
  return DEFAULT_FONT_SIZE;
}

function loadWordWrap(): boolean {
  const stored = localStorage.getItem(STORAGE_KEY_WORD_WRAP);
  if (stored !== null) return stored === 'true';
  return true;
}

function loadFontFamily(): FontFamilyId {
  const stored = localStorage.getItem(STORAGE_KEY_FONT_FAMILY);
  if (stored && stored in FONT_FAMILIES) return stored as FontFamilyId;
  return DEFAULT_FONT_FAMILY;
}

function loadDyslexicFont(): boolean {
  return localStorage.getItem(STORAGE_KEY_DYSLEXIC) === 'true';
}

function loadFontLigatures(): boolean {
  return localStorage.getItem(STORAGE_KEY_LIGATURES) === 'true';
}

/** Explicit user choice from settings, or false (default off) if never toggled. */
function loadAutocomplete(): boolean {
  return localStorage.getItem(STORAGE_KEY_AUTOCOMPLETE) === 'true';
}

/** On unless the user turned it off in settings. */
function loadAutoIndent(): boolean {
  return localStorage.getItem(STORAGE_KEY_AUTO_INDENT) !== 'false';
}

function parseStoredColors(raw: string | null): CustomColors | null {
  if (!raw) return null;
  try {
    return { ...DEFAULT_CUSTOM_COLORS, ...(JSON.parse(raw) as Partial<CustomColors>) };
  } catch {
    return null;
  }
}

/** Cached colours of the active custom theme (falls back to the legacy single theme). */
function loadActiveColors(): CustomColors | null {
  return (
    parseStoredColors(localStorage.getItem(STORAGE_KEY_ACTIVE_COLORS)) ??
    parseStoredColors(localStorage.getItem(STORAGE_KEY_LEGACY_CUSTOM))
  );
}

// ── API helpers ──────────────────────────────────────────────

async function apiCreateTheme(name: string, colors: CustomColors): Promise<SavedTheme | null> {
  const res = await fetch('/api/themes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, colors }),
  });
  if (!res.ok) return null;
  const { theme } = (await res.json()) as { theme: SavedTheme };
  return theme;
}

async function apiUpdateTheme(
  id: string,
  data: { name?: string; colors?: CustomColors },
): Promise<SavedTheme | null> {
  const res = await fetch(`/api/themes/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) return null;
  const { theme } = (await res.json()) as { theme: SavedTheme };
  return theme;
}

async function apiDeleteTheme(id: string): Promise<boolean> {
  const res = await fetch(`/api/themes/${id}`, { method: 'DELETE' });
  return res.ok;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const { data: session, status } = useSession();
  const userId = session?.user?.id;
  const isSignedIn = status === 'authenticated';

  const [themeId, setThemeId] = useState<ActiveThemeId>(DEFAULT_THEME);
  const [fontSize, setFontSizeState] = useState<number>(DEFAULT_FONT_SIZE);
  const [wordWrap, setWordWrapState] = useState<boolean>(true);
  const [fontFamilyId, setFontFamilyId] = useState<FontFamilyId>(DEFAULT_FONT_FAMILY);
  const [dyslexicFont, setDyslexicFontState] = useState<boolean>(false);
  const [fontLigatures, setFontLigaturesState] = useState<boolean>(false);
  const [autocomplete, setAutocompleteState] = useState<boolean>(false);
  const [autoIndent, setAutoIndentState] = useState<boolean>(true);
  const [customThemes, setCustomThemes] = useState<SavedTheme[]>([]);
  const [themesLoading, setThemesLoading] = useState<boolean>(true);
  const [themesRequested, setThemesRequested] = useState(false);
  const requestThemes = useCallback(() => setThemesRequested(true), []);

  // Load locally-persisted preferences on mount. Autocomplete stays off until
  // the user turns it on in Settings (persisted in localStorage).
  useEffect(() => {
    const initial = loadTheme();
    setThemeId(initial);
    if (!isPreset(initial) || localStorage.getItem(STORAGE_KEY_LEGACY_CUSTOM)) requestThemes();
    setFontSizeState(loadFontSize());
    setWordWrapState(loadWordWrap());
    setFontFamilyId(loadFontFamily());
    setDyslexicFontState(loadDyslexicFont());
    setFontLigaturesState(loadFontLigatures());
    setAutocompleteState(loadAutocomplete());
    setAutoIndentState(loadAutoIndent());
  }, [requestThemes]);

  // Preset users only need the list when they open Settings or the theme manager.
  useEffect(() => {
    if (status === 'loading') return;

    if (status !== 'authenticated' || !userId) {
      clearThemeCache();
      setCustomThemes([]);
      setThemesLoading(false);
      // A custom theme can't be active while signed out — fall back to the default preset.
      setThemeId((prev) => (isPreset(prev) ? prev : DEFAULT_THEME));
      return;
    }

    if (!themesRequested) {
      setThemesLoading(false);
      return;
    }

    let cancelled = false;
    setCustomThemes([]);
    setThemesLoading(true);
    (async () => {
      try {
        const cached = readThemeCache(userId);
        let list = cached;
        if (!list) {
          const res = await fetch('/api/themes');
          if (!res.ok) throw new Error('fetch failed');
          list = ((await res.json()) as { themes: SavedTheme[] }).themes;
        }
        if (cancelled) return;

        // One-time migration of the pre-multi-theme single custom theme.
        if (list.length === 0) {
          const legacy = parseStoredColors(localStorage.getItem(STORAGE_KEY_LEGACY_CUSTOM));
          if (legacy) {
            const created = await apiCreateTheme('My Theme', legacy);
            if (created) {
              list = [created];
              localStorage.removeItem(STORAGE_KEY_LEGACY_CUSTOM);
            }
          }
        }

        if (cancelled) return;
        if (list !== cached) cacheThemes(userId, list);
        setCustomThemes(list);
        setThemeId((prev) => {
          if (isPreset(prev)) return prev;
          if (prev === 'custom') return list[0]?.id ?? DEFAULT_THEME; // legacy selection
          return list.some((t) => t.id === prev) ? prev : DEFAULT_THEME;
        });
      } catch {
        if (!cancelled) setThemesRequested(false);
      } finally {
        if (!cancelled) setThemesLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [status, userId, themesRequested]);

  // Apply the active theme's colours whenever the selection or the theme list changes.
  useEffect(() => {
    if (isPreset(themeId)) {
      applyThemeColors(themes[themeId].colors);
    } else {
      const active = customThemes.find((t) => t.id === themeId);
      if (active) {
        applyThemeColors(deriveThemeColors(active.colors));
        localStorage.setItem(STORAGE_KEY_ACTIVE_COLORS, JSON.stringify(active.colors));
      } else if (themesLoading) {
        // Still loading from the DB — paint the cached colours to avoid a flash.
        const cached = loadActiveColors();
        if (cached) applyThemeColors(deriveThemeColors(cached));
      } else {
        // Selected theme no longer exists — fall back to the default preset.
        applyThemeColors(themes[DEFAULT_THEME].colors);
      }
    }
    localStorage.setItem(STORAGE_KEY_THEME, themeId);
  }, [themeId, customThemes, themesLoading]);

  useEffect(() => {
    applyFontSize(fontSize);
    localStorage.setItem(STORAGE_KEY_FONT_SIZE, String(fontSize));
  }, [fontSize]);

  useEffect(() => {
    applyTypography(fontFamilyId, dyslexicFont, fontLigatures);
    localStorage.setItem(STORAGE_KEY_FONT_FAMILY, fontFamilyId);
  }, [fontFamilyId, dyslexicFont, fontLigatures]);

  const setTheme = useCallback(
    (id: ActiveThemeId) => {
      if (isPreset(id) || customThemes.some((t) => t.id === id)) {
        setThemeId(id);
        // Track which theme is chosen. For custom themes we send 'custom' rather
        // than the DB id (which theme, not which row).
        try {
          posthog.capture('theme_changed', { theme_id: isPreset(id) ? id : 'custom', is_custom: !isPreset(id) });
        } catch { /* analytics is non-critical */ }
      }
    },
    [customThemes],
  );

  const setFontSize = (size: number) => {
    const clamped = Math.min(MAX_FONT_SIZE, Math.max(MIN_FONT_SIZE, size));
    setFontSizeState(clamped);
  };

  const setWordWrap = (v: boolean) => {
    setWordWrapState(v);
    localStorage.setItem(STORAGE_KEY_WORD_WRAP, String(v));
    try { posthog.capture('word_wrap_toggled', { enabled: v }); } catch { /* non-critical */ }
  };

  const setFontFamily = (id: FontFamilyId) => {
    if (id in FONT_FAMILIES) {
      setFontFamilyId(id);
      try { posthog.capture('font_changed', { font: id }); } catch { /* non-critical */ }
    }
  };

  const setDyslexicFont = (v: boolean) => {
    setDyslexicFontState(v);
    localStorage.setItem(STORAGE_KEY_DYSLEXIC, String(v));
    try { posthog.capture('dyslexic_font_toggled', { enabled: v }); } catch { /* non-critical */ }
  };

  const setFontLigatures = (v: boolean) => {
    setFontLigaturesState(v);
    localStorage.setItem(STORAGE_KEY_LIGATURES, String(v));
    try { posthog.capture('font_ligatures_toggled', { enabled: v }); } catch { /* non-critical */ }
  };

  const setAutocomplete = (v: boolean) => {
    setAutocompleteState(v);
    localStorage.setItem(STORAGE_KEY_AUTOCOMPLETE, String(v));
    try { posthog.capture('autocomplete_toggled', { enabled: v }); } catch { /* non-critical */ }
  };

  const setAutoIndent = (v: boolean) => {
    setAutoIndentState(v);
    localStorage.setItem(STORAGE_KEY_AUTO_INDENT, String(v));
    try { posthog.capture('auto_indent_toggled', { enabled: v }); } catch { /* non-critical */ }
  };

  const createTheme = useCallback(async (name: string, colors: CustomColors) => {
    const created = await apiCreateTheme(name, colors);
    if (!created) {
      toast.error('Could not save theme');
      return null;
    }
    clearThemeCache();
    setCustomThemes((prev) => [...prev, created]);
    try { posthog.capture('theme_custom_created'); } catch { /* non-critical */ }
    return created;
  }, []);

  const updateTheme = useCallback(
    async (id: string, data: { name?: string; colors?: CustomColors }) => {
      const updated = await apiUpdateTheme(id, data);
      if (!updated) {
        toast.error('Could not update theme');
        return false;
      }
      clearThemeCache();
      setCustomThemes((prev) => prev.map((t) => (t.id === id ? updated : t)));
      return true;
    },
    [],
  );

  const deleteTheme = useCallback(async (id: string) => {
    const ok = await apiDeleteTheme(id);
    if (!ok) {
      toast.error('Could not delete theme');
      return false;
    }
    clearThemeCache();
    setCustomThemes((prev) => prev.filter((t) => t.id !== id));
    setThemeId((prev) => (prev === id ? DEFAULT_THEME : prev));
    return true;
  }, []);

  return (
    <ThemeContext.Provider
      value={{
        themeId, setTheme,
        fontSize, setFontSize,
        wordWrap, setWordWrap,
        fontFamilyId, setFontFamily,
        dyslexicFont, setDyslexicFont,
        fontLigatures, setFontLigatures,
        autocomplete, setAutocomplete,
        autoIndent, setAutoIndent,
        customThemes, themesLoading, isSignedIn, requestThemes,
        createTheme, updateTheme, deleteTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within a ThemeProvider');
  return ctx;
}
