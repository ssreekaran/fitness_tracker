import { useState, useEffect } from 'react';

export const useTheme = () => {
  const [isDarkMode, setIsDarkMode] = useState(() => {
    // Check for saved theme preference or prefer color scheme
    if (typeof window !== 'undefined') {
      const savedTheme = localStorage.getItem('theme');
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      return savedTheme ? savedTheme === 'dark' : prefersDark;
    }
    return false;
  });

  useEffect(() => {
    // Apply theme class to document element. The page background and
    // colours come from the CSS variables in App.css (:root / :root.dark),
    // so do not set an inline body background here — an inline style
    // would override the variables and leave parts of the page light
    // in dark mode (or dark in light mode).
    const root = document.documentElement;
    if (isDarkMode) {
      root.classList.add('dark');
      root.setAttribute('data-theme', 'dark');
      // Bootstrap 5.3 only flips its own variables (--bs-body-bg etc.)
      // under [data-bs-theme="dark"]; without this the body stays white
      // while :root.dark flips text to white.
      root.setAttribute('data-bs-theme', 'dark');
    } else {
      root.classList.remove('dark');
      root.setAttribute('data-theme', 'light');
      root.setAttribute('data-bs-theme', 'light');
    }

    // Save preference to localStorage
    localStorage.setItem('theme', isDarkMode ? 'dark' : 'light');
  }, [isDarkMode]);

  const toggleTheme = () => {
    setIsDarkMode(!isDarkMode);
  };

  return { isDarkMode, toggleTheme };
};
