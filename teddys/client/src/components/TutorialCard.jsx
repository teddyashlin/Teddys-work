import { memo, useState } from 'react'
import { Link } from 'react-router-dom'
import OpenInNewIcon from '@mui/icons-material/OpenInNew'
import {
  Box,
  Button,
  Card,
  CardActions,
  CardContent,
  Chip,
  Rating,
  Stack,
  Tooltip,
  Typography
} from '@mui/material'

const fallbackThumbnail = 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 640 360%22%3E%3Cdefs%3E%3ClinearGradient id=%22g%22 x1=%220%22 x2=%221%22 y1=%220%22 y2=%221%22%3E%3Cstop stop-color=%221f2937%22/%3E%3Cstop offset=%221%22 stop-color=%220f172a%22/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect fill=%22url(%23g)%22 width=%22640%22 height=%22360%22/%3E%3Ccircle cx=%22320%22 cy=%22180%22 r=%2246%22 fill=%22%2306b6d4%22/%3E%3Cpolygon points=%22305,155 305,205 345,180%22 fill=%22white%22/%3E%3Ctext x=%2250%25%22 y=%22272%22 text-anchor=%22middle%22 fill=%22%23e2e8f0%22 font-size=%2224%22 font-family=%22Arial%22%3ETeddy QA Tutorial%3C/text%3E%3C/svg%3E'

const TutorialCard = memo(function TutorialCard({ tutorial }) {
  const [imageError, setImageError] = useState(false)

  return (
    <Card
      sx={{
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        ':hover': {
          transform: 'translateY(-3px)',
          boxShadow: '0 18px 30px rgba(2,8,23,0.18)'
        }
      }}
    >
      <Box
        component="img"
        src={imageError ? fallbackThumbnail : tutorial.thumbnailUrl}
        alt={tutorial.title}
        loading="lazy"
        onError={() => setImageError(true)}
        sx={{
          height: 180,
          width: '100%',
          objectFit: 'cover',
          backgroundColor: '#0f172a'
        }}
      />
      <CardContent sx={{ flexGrow: 1 }}>
        <Stack direction="row" spacing={1} sx={{ mb: 1, flexWrap: 'wrap' }}>
          <Chip size="small" label={tutorial.topic} color="primary" />
          <Chip size="small" label={tutorial.difficulty} variant="outlined" />
        </Stack>
        <Tooltip title={tutorial.title}>
          <Typography variant="h6" sx={{ fontSize: '1rem', mb: 1 }} noWrap>
            {tutorial.title}
          </Typography>
        </Tooltip>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
          {tutorial.channel}
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
          Duration: {tutorial.duration}
        </Typography>
        <Stack direction="row" alignItems="center" spacing={1}>
          <Rating value={Number(tutorial.rating)} precision={0.1} readOnly size="small" />
          <Typography variant="body2">{tutorial.rating}</Typography>
        </Stack>
      </CardContent>
      <CardActions>
        <Button 
          size="small" 
          component={Link} 
          to={`/tutorial/${tutorial.id}`}
          variant="contained"
          sx={{
            background: 'linear-gradient(135deg, #06b6d4 0%, #0891b2 100%)',
            color: '#ffffff',
            fontWeight: 600,
            '&:hover': {
              background: 'linear-gradient(135deg, #0891b2 0%, #0e7490 100%)',
              transform: 'translateY(-2px)',
              boxShadow: '0 8px 16px rgba(6, 182, 212, 0.3)'
            }
          }}
        >
          Details
        </Button>
        <Button
          size="small"
          endIcon={<OpenInNewIcon />}
          href={tutorial.youtubeUrl}
          target="_blank"
          rel="noopener noreferrer"
          variant="contained"
          sx={{
            background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
            color: '#ffffff',
            fontWeight: 600,
            '&:hover': {
              background: 'linear-gradient(135deg, #d97706 0%, #b45309 100%)',
              transform: 'translateY(-2px)',
              boxShadow: '0 8px 16px rgba(245, 158, 11, 0.3)'
            }
          }}
        >
          Watch
        </Button>
      </CardActions>
    </Card>
  )
})

export default TutorialCard
