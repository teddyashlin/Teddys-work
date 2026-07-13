import { useEffect, useState } from 'react'
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid2 as Grid,
  MenuItem,
  TextField
} from '@mui/material'

const emptyForm = {
  title: '',
  youtubeUrl: '',
  channel: '',
  topic: '',
  difficulty: 'Beginner',
  duration: '',
  rating: 4.5,
  description: '',
  thumbnailUrl: ''
}

function TutorialFormDialog({ open, topics, initialValue, onClose, onSubmit }) {
  const [formData, setFormData] = useState(emptyForm)

  useEffect(() => {
    if (!open) {
      return
    }

    setFormData(initialValue || { ...emptyForm, topic: topics[0] || '' })
  }, [initialValue, open, topics])

  const handleChange = (event) => {
    const { name, value } = event.target
    setFormData((current) => ({ ...current, [name]: value }))
  }

  const handleSubmit = (event) => {
    event.preventDefault()

    onSubmit({
      title: formData.title.toString().trim(),
      youtubeUrl: formData.youtubeUrl.toString().trim(),
      channel: formData.channel.toString().trim(),
      topic: formData.topic.toString().trim(),
      difficulty: formData.difficulty.toString().trim(),
      duration: formData.duration.toString().trim(),
      rating: Number(formData.rating),
      description: formData.description.toString().trim(),
      thumbnailUrl: formData.thumbnailUrl.toString().trim()
    })
  }

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="md">
      <DialogTitle>{initialValue?.id ? 'Edit Tutorial' : 'Add Tutorial'}</DialogTitle>
      <DialogContent>
        <Grid container spacing={2} sx={{ mt: 0.5 }} component="form" id="tutorial-form" onSubmit={handleSubmit}>
          <Grid size={{ xs: 12, md: 6 }}>
            <TextField fullWidth required name="title" label="Title" value={formData.title} onChange={handleChange} />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <TextField fullWidth required name="channel" label="Channel" value={formData.channel} onChange={handleChange} />
          </Grid>
          <Grid size={{ xs: 12, md: 8 }}>
            <TextField
              fullWidth
              required
              name="youtubeUrl"
              label="YouTube URL"
              value={formData.youtubeUrl}
              onChange={handleChange}
            />
          </Grid>
          <Grid size={{ xs: 12, md: 4 }}>
            <TextField fullWidth required name="duration" label="Duration" value={formData.duration} onChange={handleChange} />
          </Grid>
          <Grid size={{ xs: 12, md: 4 }}>
            <TextField select fullWidth required name="topic" label="Topic" value={formData.topic} onChange={handleChange}>
              {topics.map((item) => (
                <MenuItem key={item} value={item}>
                  {item}
                </MenuItem>
              ))}
            </TextField>
          </Grid>
          <Grid size={{ xs: 12, md: 4 }}>
            <TextField
              select
              fullWidth
              required
              name="difficulty"
              label="Difficulty"
              value={formData.difficulty}
              onChange={handleChange}
            >
              <MenuItem value="Beginner">Beginner</MenuItem>
              <MenuItem value="Intermediate">Intermediate</MenuItem>
              <MenuItem value="Advanced">Advanced</MenuItem>
            </TextField>
          </Grid>
          <Grid size={{ xs: 12, md: 4 }}>
            <TextField
              fullWidth
              required
              type="number"
              inputProps={{ min: 0, max: 5, step: 0.1 }}
              name="rating"
              label="Rating"
              value={formData.rating}
              onChange={handleChange}
            />
          </Grid>
          <Grid size={{ xs: 12 }}>
            <TextField
              fullWidth
              required
              name="thumbnailUrl"
              label="Thumbnail URL"
              value={formData.thumbnailUrl}
              onChange={handleChange}
            />
          </Grid>
          <Grid size={{ xs: 12 }}>
            <TextField
              fullWidth
              required
              multiline
              minRows={3}
              name="description"
              label="Description"
              value={formData.description}
              onChange={handleChange}
            />
          </Grid>
        </Grid>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button type="submit" form="tutorial-form" variant="contained">
          Save
        </Button>
      </DialogActions>
    </Dialog>
  )
}

export default TutorialFormDialog
