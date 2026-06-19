import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState('dark');
  useEffect(() => { window.api.settings.get('theme').then(s => { if (s) setThemeState(s); }); }, []);
  useEffect(() => { document.documentElement.setAttribute('data-theme', theme); }, [theme]);
  const toggleTheme = useCallback(() => {
    setThemeState(p => { const n = p === 'dark' ? 'light' : 'dark'; window.api.settings.set('theme', n); return n; });
  }, []);
  return (
    <ThemeContext.Provider value={{ theme, toggleTheme, isDark: theme === 'dark' }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() { return useContext(ThemeContext); }
