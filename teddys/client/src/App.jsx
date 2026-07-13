import { Suspense, lazy } from 'react'
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import MenuBookIcon from '@mui/icons-material/MenuBook'
import SettingsIcon from '@mui/icons-material/Settings'
import LightModeIcon from '@mui/icons-material/LightMode'
import DarkModeIcon from '@mui/icons-material/DarkMode'
import {
  AppBar,
  Box,
  Button,
  CircularProgress,
  Container,
  IconButton,
  Paper,
  Stack,
  Toolbar,
  Typography
} from '@mui/material'
import { useTheme } from '@mui/material/styles'
import { useThemeMode } from './theme'

const HomePage = lazy(() => import('./pages/HomePage'))
const TutorialDetailsPage = lazy(() => import('./pages/TutorialDetailsPage'))
const AdminPage = lazy(() => import('./pages/AdminPage'))

function App() {
  const location = useLocation()
  const theme = useTheme()
  const { mode, toggleMode } = useThemeMode()

  return (
    <Box
      sx={{
        minHeight: '100vh',
        background:
          mode === 'light'
            ? 'radial-gradient(circle at 10% 10%, rgba(6, 182, 212, 0.16), transparent 40%), radial-gradient(circle at 85% 12%, rgba(14, 116, 144, 0.22), transparent 45%), linear-gradient(180deg, #f0f9ff 0%, #eef2ff 25%, #f8fafc 100%)'
            : 'radial-gradient(circle at 10% 10%, rgba(45, 212, 191, 0.18), transparent 42%), radial-gradient(circle at 85% 12%, rgba(14, 165, 233, 0.18), transparent 45%), linear-gradient(180deg, #020617 0%, #0b1120 42%, #0f172a 100%)'
      }}
    >
      <AppBar position="sticky" color="transparent" elevation={0} sx={{ backdropFilter: 'blur(16px)' }}>
        <Toolbar>
          <Container maxWidth="xl" sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Stack direction="row" spacing={1.25} alignItems="center">
              <Paper sx={{ p: 1.1, display: 'inline-flex', borderRadius: '50%' }}>
                <MenuBookIcon color="primary" />
              </Paper>
              <Box>
                <Typography variant="h6" sx={{ fontWeight: 700, lineHeight: 1.1 }}>
                  Teddy&apos;s
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Software QA Learning Hub
                </Typography>
              </Box>
            </Stack>
            <Stack direction="row" spacing={1} alignItems="center">
              <Button component={Link} to="/" variant={location.pathname === '/' ? 'contained' : 'text'}>
                Home
              </Button>
              <Button
                component={Link}
                to="/admin"
                startIcon={<SettingsIcon />}
                variant={location.pathname.startsWith('/admin') ? 'contained' : 'text'}
              >
                Admin
              </Button>
              <IconButton aria-label="toggle theme" onClick={toggleMode} color="primary">
                {theme.palette.mode === 'light' ? <DarkModeIcon /> : <LightModeIcon />}
              </IconButton>
            </Stack>
          </Container>
        </Toolbar>
      </AppBar>

      <Container maxWidth="xl" sx={{ py: 4 }}>
        <Suspense
          fallback={
            <Box sx={{ minHeight: '40vh', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
              <CircularProgress />
            </Box>
          }
        >
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/tutorial/:id" element={<TutorialDetailsPage />} />
            <Route path="/admin" element={<AdminPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </Container>
    </Box>
  )
}

export default App
