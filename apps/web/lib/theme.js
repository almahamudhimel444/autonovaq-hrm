'use client';

import { createContext, useContext, useEffect, useState } from 'react';

const ThemeCtx = createContext(null);

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState('light');

  useEffect(() => {
    const saved = localStorage.getItem('hrm_theme') === 'dark' ? 'dark' : 'light';
    setThemeState(saved);
    document.documentElement.dataset.theme = saved;
    document.documentElement.style.colorScheme = saved;
  }, []);

  const setTheme = (value) => {
    setThemeState(value);
    localStorage.setItem('hrm_theme', value);
    document.documentElement.dataset.theme = value;
    document.documentElement.style.colorScheme = value;
  };
  const toggleTheme = () => setTheme(theme === 'dark' ? 'light' : 'dark');

  return <ThemeCtx.Provider value={{ theme, setTheme, toggleTheme }}>{children}</ThemeCtx.Provider>;
}

export function useTheme() {
  return useContext(ThemeCtx) || { theme: 'light', setTheme: () => {}, toggleTheme: () => {} };
}
