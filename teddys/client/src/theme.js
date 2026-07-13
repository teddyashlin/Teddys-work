import { createContext, createElement, useContext, useMemo, useState } from 'react'
import { createTheme } from '@mui/material/styles'

const ThemeModeContext = createContext({
  mode: 'light',
  toggleMode: () => {}
})

const getDesignTokens = (mode) => ({
  palette: {
    mode,
    primary: {
      main: '#06b6d4'
    },
    secondary: {
      main: '#f59e0b'
    },
    background:
      mode === 'light'
        ? {
            default: '#eef6ff',
            paper: 'rgba(255, 255, 255, 0.72)'
          }
        : {
            default: '#070d1d',
            paper: 'rgba(15, 23, 42, 0.7)'
          },
    divider: mode === 'light' ? 'rgba(15, 23, 42, 0.12)' : 'rgba(148, 163, 184, 0.2)'
  },
  shape: {
    borderRadius: 16
  },
  typography: {
    fontFamily: 'Space Grotesk, Segoe UI, Helvetica, Arial, sans-serif',
    h3: { fontWeight: 700, letterSpacing: '-0.02em' },
    h4: { fontWeight: 700, letterSpacing: '-0.02em' },
    h5: { fontWeight: 700 }
  },
  components: {
    MuiPaper: {
      styleOverrides: {
        root: {
          backdropFilter: 'blur(10px)',
          border: '1px solid rgba(148, 163, 184, 0.16)'
        }
      }
    },
    MuiCard: {
      styleOverrides: {
        root: {
          backgroundImage: 'linear-gradient(160deg, rgba(255,255,255,0.86), rgba(255,255,255,0.58))',
          transition: 'transform 220ms ease, box-shadow 220ms ease',
          boxShadow: '0 10px 28px rgba(2, 8, 23, 0.12)'
        }
      }
    },
    MuiButton: {
      defaultProps: {
        disableElevation: true
      }
    }
  }
})

export function ThemeModeProvider({ children }) {
  const [mode, setMode] = useState(() => window.localStorage.getItem('teddys-theme-mode') || 'light')

  const toggleMode = () => {
    setMode((currentMode) => {
      const nextMode = currentMode === 'light' ? 'dark' : 'light'
      window.localStorage.setItem('teddys-theme-mode', nextMode)
      return nextMode
    })
  }

  const value = useMemo(() => ({ mode, toggleMode }), [mode])
  const theme = useMemo(() => createTheme(getDesignTokens(mode)), [mode])

  return createElement(ThemeModeContext.Provider, { value }, children(theme))
}

export const useThemeMode = () => useContext(ThemeModeContext)
