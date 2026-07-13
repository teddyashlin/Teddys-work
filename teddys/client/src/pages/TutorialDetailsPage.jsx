import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import OpenInNewIcon from '@mui/icons-material/OpenInNew'
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Paper,
  Rating,
  Stack,
  Typography
} from '@mui/material'
import { fetchTutorialById } from '../api'

function TutorialDetailsPage() {
  const { id } = useParams()
  const [tutorial, setTutorial] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()

    const load = async () => {
      setError('')
      setTutorial(null)

      try {
        const data = await fetchTutorialById(id, controller.signal)
        setTutorial(data)
      } catch {
        if (!controller.signal.aborted) {
          setError('Tutorial not found.')
        }
      }
    }

    load()

    return () => controller.abort()
  }, [id])

  if (error) {
    return (
      <Stack spacing={2}>
        <Alert severity="error">{error}</Alert>
        <Button component={Link} to="/" variant="outlined">
          Back Home
        </Button>
      </Stack>
    )
  }

  if (!tutorial) {
    return <Typography>Loading tutorial...</Typography>
  }

  return (
    <Card sx={{ overflow: 'hidden' }}>
      <Box component="img" src={tutorial.thumbnailUrl} alt={tutorial.title} sx={{ height: { xs: 220, md: 380 }, width: '100%', objectFit: 'cover' }} />
      <CardContent>
        <Stack spacing={2}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ xs: 'flex-start', sm: 'center' }}>
            <Chip label={tutorial.topic} color="primary" />
            <Chip label={tutorial.difficulty} variant="outlined" />
            <Typography variant="body2" color="text.secondary">
              {tutorial.duration}
            </Typography>
          </Stack>
          <Typography variant="h4">{tutorial.title}</Typography>
          <Paper sx={{ p: 1.5 }}>
            <Typography color="text.secondary">Channel: {tutorial.channel}</Typography>
            <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 1 }}>
              <Rating value={Number(tutorial.rating)} precision={0.1} readOnly />
              <Typography>{tutorial.rating}</Typography>
            </Stack>
          </Paper>
          <Typography>{tutorial.description}</Typography>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.2}>
            <Button
              variant="contained"
              endIcon={<OpenInNewIcon />}
              href={tutorial.youtubeUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              Watch on YouTube
            </Button>
            <Button component={Link} to="/" variant="outlined">
              Back Home
            </Button>
          </Stack>
        </Stack>
      </CardContent>
    </Card>
  )
}

export default TutorialDetailsPage
