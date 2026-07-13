import { memo, useEffect, useMemo, useState } from 'react'
import BugReportRoundedIcon from '@mui/icons-material/BugReportRounded'
import DataObjectRoundedIcon from '@mui/icons-material/DataObjectRounded'
import ApiRoundedIcon from '@mui/icons-material/ApiRounded'
import PrecisionManufacturingRoundedIcon from '@mui/icons-material/PrecisionManufacturingRounded'
import MemoryRoundedIcon from '@mui/icons-material/MemoryRounded'
import SecurityRoundedIcon from '@mui/icons-material/SecurityRounded'
import {
  Alert,
  Box,
  Chip,
  CircularProgress,
  Grid2 as Grid,
  Link,
  Paper,
  Stack,
  Typography
} from '@mui/material'
import SearchFilters from '../components/SearchFilters'
import TutorialCard from '../components/TutorialCard'
import { fetchMeta, fetchTutorials } from '../api'
import { useDebouncedValue } from '../hooks/useDebouncedValue'

const qaHighlights = [
  { title: 'Defect Hunting', icon: <BugReportRoundedIcon fontSize="small" /> },
  { title: 'API Validation', icon: <ApiRoundedIcon fontSize="small" /> },
  { title: 'Data Integrity', icon: <DataObjectRoundedIcon fontSize="small" /> },
  { title: 'Automation Design', icon: <PrecisionManufacturingRoundedIcon fontSize="small" /> },
  { title: 'Performance', icon: <MemoryRoundedIcon fontSize="small" /> },
  { title: 'Security Testing', icon: <SecurityRoundedIcon fontSize="small" /> }
]

const SectionHeading = memo(function SectionHeading({ title, subtitle }) {
  return (
    <Stack spacing={0.5} sx={{ mb: 2 }}>
      <Typography variant="h5">{title}</Typography>
      <Typography color="text.secondary">{subtitle}</Typography>
    </Stack>
  )
})

function HomePage() {
  const [tutorials, setTutorials] = useState([])
  const [meta, setMeta] = useState({
    featured: [],
    trending: [],
    recentlyAdded: [],
    channels: [],
    categories: []
  })
  const [filters, setFilters] = useState({ q: '', topic: '', difficulty: '' })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const debouncedSearch = useDebouncedValue(filters.q, 350)
  const queryFilters = useMemo(
    () => ({ q: debouncedSearch, topic: filters.topic, difficulty: filters.difficulty, limit: 24 }),
    [debouncedSearch, filters.topic, filters.difficulty]
  )

  useEffect(() => {
    const controller = new AbortController()

    const loadInitialMeta = async () => {
      try {
        const data = await fetchMeta(controller.signal)
        setMeta(data)
      } catch {
        setMeta((current) => ({ ...current, categories: [] }))
      }
    }

    loadInitialMeta()
    return () => controller.abort()
  }, [])

  useEffect(() => {
    const controller = new AbortController()

    const loadTutorials = async () => {
      setLoading(true)
      setError('')

      try {
        const data = await fetchTutorials(queryFilters, controller.signal)
        setTutorials(data)
      } catch {
        if (!controller.signal.aborted) {
          setError('Failed to load tutorials. Please ensure the backend is running.')
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      }
    }

    loadTutorials()

    return () => controller.abort()
  }, [queryFilters])

  const titleSuffix = useMemo(() => {
    if (!filters.topic) {
      return 'All Testing Tutorials'
    }

    return `${filters.topic} Tutorials`
  }, [filters.topic])

  const handleFilterChange = (event) => {
    const { name, value } = event.target
    setFilters((current) => ({ ...current, [name]: value }))
  }

  const selectCategory = (category) => {
    setFilters((current) => ({ ...current, topic: current.topic === category ? '' : category }))
  }

  return (
    <Stack spacing={4.5}>
      <Paper sx={{ p: { xs: 2.5, md: 4 }, overflow: 'hidden', position: 'relative' }}>
        <Box
          sx={{
            position: 'absolute',
            inset: 0,
            pointerEvents: 'none',
            background:
              'radial-gradient(circle at 0% 0%, rgba(56,189,248,0.26), transparent 35%), radial-gradient(circle at 100% 20%, rgba(34,197,94,0.2), transparent 35%)'
          }}
        />
        <Stack spacing={2} sx={{ position: 'relative' }}>
          <Typography variant="h3">Test Smarter. Learn Faster.</Typography>
          <Typography sx={{ maxWidth: 760 }} color="text.secondary">
            Curated QA tutorials for manual testing, automation, API, performance, security, and certification prep.
          </Typography>
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            {qaHighlights.map((item) => (
              <Chip key={item.title} icon={item.icon} label={item.title} variant="outlined" />
            ))}
          </Stack>
        </Stack>
      </Paper>

      <Paper sx={{ p: { xs: 2, md: 3 } }}>
        <SearchFilters
          search={filters.q}
          topic={filters.topic}
          difficulty={filters.difficulty}
          topics={meta.categories}
          onChange={handleFilterChange}
        />

        <SectionHeading
          title={`${titleSuffix} (${tutorials.length})`}
          subtitle="Use search and filters to quickly find relevant tutorials."
        />

        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}

        {loading ? (
          <Box sx={{ py: 6, display: 'flex', justifyContent: 'center' }}>
            <CircularProgress />
          </Box>
        ) : (
          <Grid container spacing={2}>
            {tutorials.map((tutorial) => (
              <Grid key={tutorial.id} size={{ xs: 12, sm: 6, lg: 4 }}>
                <TutorialCard tutorial={tutorial} />
              </Grid>
            ))}
          </Grid>
        )}
      </Paper>

      <Paper sx={{ p: { xs: 2, md: 3 } }}>
        <SectionHeading title="Categories" subtitle="Switch instantly between QA domains." />
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
          {meta.categories.map((category) => (
            <Chip
              key={category}
              label={category}
              color={filters.topic === category ? 'primary' : 'default'}
              onClick={() => selectCategory(category)}
              clickable
            />
          ))}
        </Stack>
      </Paper>

      <Grid container spacing={2.5}>
        <Grid size={{ xs: 12, lg: 6 }}>
          <Paper sx={{ p: { xs: 2, md: 3 }, height: '100%' }}>
            <SectionHeading title="Featured Tutorials" subtitle="Top-rated walkthroughs picked for consistency and depth." />
            <Grid container spacing={2}>
              {meta.featured.slice(0, 4).map((tutorial) => (
                <Grid key={tutorial.id} size={{ xs: 12, md: 6 }}>
                  <TutorialCard tutorial={tutorial} />
                </Grid>
              ))}
            </Grid>
          </Paper>
        </Grid>
        <Grid size={{ xs: 12, lg: 6 }}>
          <Paper sx={{ p: { xs: 2, md: 3 }, height: '100%' }}>
            <SectionHeading title="Trending Tutorials" subtitle="Currently popular topics in the QA community." />
            <Grid container spacing={2}>
              {meta.trending.slice(0, 4).map((tutorial) => (
                <Grid key={tutorial.id} size={{ xs: 12, md: 6 }}>
                  <TutorialCard tutorial={tutorial} />
                </Grid>
              ))}
            </Grid>
          </Paper>
        </Grid>
      </Grid>

      <Grid container spacing={2.5}>
        <Grid size={{ xs: 12, lg: 7 }}>
          <Paper sx={{ p: { xs: 2, md: 3 } }}>
            <SectionHeading title="Recently Added" subtitle="Fresh additions to keep your learning feed updated." />
            <Grid container spacing={2}>
              {meta.recentlyAdded.slice(0, 6).map((tutorial) => (
                <Grid key={tutorial.id} size={{ xs: 12, md: 6 }}>
                  <TutorialCard tutorial={tutorial} />
                </Grid>
              ))}
            </Grid>
          </Paper>
        </Grid>
        <Grid size={{ xs: 12, lg: 5 }}>
          <Paper sx={{ p: { xs: 2, md: 3 }, height: '100%' }}>
            <SectionHeading title="Popular Channels" subtitle="Creators with strong tutorial depth and quality." />
            <Stack spacing={1.2}>
              {meta.channels.map((channel) => (
                <Paper key={channel.channel} sx={{ p: 1.5 }}>
                  <Stack direction="row" justifyContent="space-between" alignItems="center">
                    <Typography sx={{ fontWeight: 600 }}>{channel.channel}</Typography>
                    <Chip
                      size="small"
                      label={`${channel.tutorialCount} tutorials • ${channel.avgRating} avg`}
                      color="primary"
                      variant="outlined"
                    />
                  </Stack>
                </Paper>
              ))}
            </Stack>
          </Paper>
        </Grid>
      </Grid>

      <Paper component="footer" sx={{ p: { xs: 2, md: 3 } }}>
        <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" spacing={2}>
          <Box>
            <Typography variant="h6">Teddy&apos;s</Typography>
            <Typography color="text.secondary">Learning platform for software testing excellence.</Typography>
          </Box>
          <Stack direction="row" spacing={2} flexWrap="wrap" useFlexGap>
            <Link href="https://www.ministryoftesting.com/" target="_blank" rel="noreferrer" underline="hover">
              Ministry of Testing
            </Link>
            <Link href="https://www.istqb.org/" target="_blank" rel="noreferrer" underline="hover">
              ISTQB
            </Link>
            <Link href="https://owasp.org/" target="_blank" rel="noreferrer" underline="hover">
              OWASP
            </Link>
            <Link href="https://playwright.dev/" target="_blank" rel="noreferrer" underline="hover">
              Playwright Docs
            </Link>
          </Stack>
        </Stack>
      </Paper>
    </Stack>
  )
}

export default HomePage
