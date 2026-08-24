import React, { createContext, useContext, useEffect, useState } from "react";
import { DISPLAY_PREFERENCE_DEFAULTS, type Density, type FontFamily, type FontSize, type ThemePreset } from "../../../shared/displayPreferences";

export type Theme = "light" | "dark";
export type { Density, FontFamily, FontSize, ThemePreset } from "../../../shared/displayPreferences";

export type DisplayPreferences = {
  preset: ThemePreset;
  fontFamily: FontFamily;
  fontSize: FontSize;
  density: Density;
};

interface ThemeContextType extends DisplayPreferences {
  theme: Theme;
  toggleTheme?: () => void;
  switchable: boolean;
  setPreferences: (next: Partial<DisplayPreferences>) => void;
}

const defaultPreferences: DisplayPreferences = DISPLAY_PREFERENCE_DEFAULTS;

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

interface ThemeProviderProps {
  children: React.ReactNode;
  defaultTheme?: Theme;
  switchable?: boolean;
}

function readPreferences(): DisplayPreferences {
  try {
    const stored = localStorage.getItem("oshi-diet-display");
    return stored ? { ...defaultPreferences, ...JSON.parse(stored) } : defaultPreferences;
  } catch {
    return defaultPreferences;
  }
}

export function ThemeProvider({ children, defaultTheme = "light", switchable = false }: ThemeProviderProps) {
  const [theme, setTheme] = useState<Theme>(() => {
    if (switchable) {
      const stored = localStorage.getItem("theme");
      return (stored as Theme) || defaultTheme;
    }
    return defaultTheme;
  });
  const [preferences, setPreferencesState] = useState<DisplayPreferences>(readPreferences);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", theme === "dark");
    root.dataset.themePreset = preferences.preset;
    root.dataset.fontFamily = preferences.fontFamily;
    root.dataset.fontSize = preferences.fontSize;
    root.dataset.density = preferences.density;
    root.style.setProperty("--app-font-scale", preferences.fontSize === "small" ? "0.94" : preferences.fontSize === "large" ? "1.08" : "1");
    localStorage.setItem("oshi-diet-display", JSON.stringify(preferences));
    if (switchable) localStorage.setItem("theme", theme);
  }, [theme, preferences, switchable]);

  const setPreferences = (next: Partial<DisplayPreferences>) => {
    setPreferencesState(prev => ({ ...prev, ...next }));
  };
  const toggleTheme = switchable ? () => setTheme(prev => (prev === "light" ? "dark" : "light")) : undefined;

  return <ThemeContext.Provider value={{ ...preferences, theme, toggleTheme, switchable, setPreferences }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error("useTheme must be used within ThemeProvider");
  return context;
}
