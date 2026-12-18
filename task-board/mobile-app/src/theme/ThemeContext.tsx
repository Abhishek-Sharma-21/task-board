import React, { createContext, useContext, useMemo } from 'react';
import { useColorScheme } from 'react-native';
import { COLORS, DARK_COLORS, type ThemeColors } from './tokens';
import { useWorkspaceStore } from '../store/workspace.store';

export type AppearancePreference = 'System' | 'Light' | 'Dark';
export type ColorScheme = 'light' | 'dark';

interface ThemeContextValue {
  colors: ThemeColors;
  scheme: ColorScheme;
  preference: AppearancePreference;
}

const ThemeContext = createContext<ThemeContextValue>({
  colors: COLORS,
  scheme: 'light',
  preference: 'System',
});

/**
 * Resolves the persisted appearance preference (workspace store) against the
 * OS color scheme. Screens/components consume `useTheme()` and build their
 * StyleSheets from `colors` via a `createStyles(colors)` factory, so a
 * theme switch re-renders the whole tree with the other palette.
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const preference = useWorkspaceStore((s) => s.appearanceTheme);
  const systemScheme = useColorScheme();

  const value = useMemo<ThemeContextValue>(() => {
    const scheme: ColorScheme =
      preference === 'Dark'
        ? 'dark'
        : preference === 'Light'
          ? 'light'
          : systemScheme === 'dark'
            ? 'dark'
            : 'light';
    return {
      colors: scheme === 'dark' ? DARK_COLORS : COLORS,
      scheme,
      preference,
    };
  }, [preference, systemScheme]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
