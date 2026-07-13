import { memo } from 'react'
import SearchRoundedIcon from '@mui/icons-material/SearchRounded'
import { Grid2 as Grid, InputAdornment, MenuItem, TextField } from '@mui/material'

const SearchFilters = memo(function SearchFilters({ search, topic, difficulty, topics, onChange }) {
  return (
    <Grid container spacing={2} sx={{ mb: 3 }}>
      <Grid size={{ xs: 12, md: 6 }}>
        <TextField
          fullWidth
          label="Search tutorials"
          name="q"
          value={search}
          onChange={onChange}
          placeholder="Title, channel, topic..."
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchRoundedIcon fontSize="small" color="primary" />
              </InputAdornment>
            )
          }}
        />
      </Grid>
      <Grid size={{ xs: 12, sm: 6, md: 3 }}>
        <TextField select fullWidth label="Topic" name="topic" value={topic} onChange={onChange}>
          <MenuItem value="">All Topics</MenuItem>
          {topics.map((item) => (
            <MenuItem key={item} value={item}>
              {item}
            </MenuItem>
          ))}
        </TextField>
      </Grid>
      <Grid size={{ xs: 12, sm: 6, md: 3 }}>
        <TextField
          select
          fullWidth
          label="Difficulty"
          name="difficulty"
          value={difficulty}
          onChange={onChange}
        >
          <MenuItem value="">All Levels</MenuItem>
          <MenuItem value="Beginner">Beginner</MenuItem>
          <MenuItem value="Intermediate">Intermediate</MenuItem>
          <MenuItem value="Advanced">Advanced</MenuItem>
        </TextField>
      </Grid>
    </Grid>
  )
})

export default SearchFilters
