import { createSlice } from '@reduxjs/toolkit';

const getInitialTheme = () => {
  const saved = localStorage.getItem('crewweave_theme');
  if (saved && ['light', 'dark', 'system'].includes(saved)) {
    return saved;
  }
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light';
};

const initialTheme = getInitialTheme();
const resolvedInitial = initialTheme === 'system'
  ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
  : initialTheme;

if (typeof document !== 'undefined') {
  document.documentElement.setAttribute('data-theme', resolvedInitial);
}

const themeSlice = createSlice({
  name: 'theme',
  initialState: {
    mode: initialTheme,
    resolvedTheme: resolvedInitial,
  },
  reducers: {
    setTheme: (state, action) => {
      const mode = action.payload;
      state.mode = mode;
      localStorage.setItem('crewweave_theme', mode);

      let resolved = mode;
      if (mode === 'system') {
        resolved = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
      }
      state.resolvedTheme = resolved;

      if (typeof document !== 'undefined') {
        document.documentElement.setAttribute('data-theme', resolved);
      }
    },
    toggleTheme: (state) => {
      const nextTheme = state.resolvedTheme === 'dark' ? 'light' : 'dark';
      state.mode = nextTheme;
      state.resolvedTheme = nextTheme;
      localStorage.setItem('crewweave_theme', nextTheme);
      if (typeof document !== 'undefined') {
        document.documentElement.setAttribute('data-theme', nextTheme);
      }
    },
  },
});

export const { setTheme, toggleTheme } = themeSlice.actions;
export default themeSlice.reducer;
