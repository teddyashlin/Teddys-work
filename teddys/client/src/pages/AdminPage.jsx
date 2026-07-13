import { useCallback, useEffect, useMemo, useState } from 'react'
import DeleteIcon from '@mui/icons-material/Delete'
import EditIcon from '@mui/icons-material/Edit'
import AddIcon from '@mui/icons-material/Add'
import {
  Alert,
  Button,
  IconButton,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography
} from '@mui/material'
import { createTutorial, deleteTutorial, fetchTopics, fetchTutorials, updateTutorial } from '../api'
import TutorialFormDialog from '../components/TutorialFormDialog'
import { useDebouncedValue } from '../hooks/useDebouncedValue'

function AdminPage() {
  const [tutorials, setTutorials] = useState([])
  const [topics, setTopics] = useState([])
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(null)

  const debouncedSearch = useDebouncedValue(search, 300)

  const loadData = useCallback(async () => {
    try {
      setError('')
      const [tutorialData, topicData] = await Promise.all([fetchTutorials({ limit: 200 }), fetchTopics()])
      setTutorials(tutorialData)
      setTopics(topicData)
    } catch {
      setError('Failed to load admin data.')
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  const filteredTutorials = useMemo(() => {
    const normalizedQuery = debouncedSearch.trim().toLowerCase()
    const sorted = [...tutorials].sort((a, b) => a.title.localeCompare(b.title))

    if (!normalizedQuery) {
      return sorted
    }

    return sorted.filter((tutorial) => {
      return (
        tutorial.title.toLowerCase().includes(normalizedQuery) ||
        tutorial.channel.toLowerCase().includes(normalizedQuery) ||
        tutorial.topic.toLowerCase().includes(normalizedQuery)
      )
    })
  }, [tutorials, debouncedSearch])

  const closeDialog = () => {
    setOpen(false)
    setEditing(null)
  }

  const handleSave = async (payload) => {
    try {
      setError('')
      setMessage('')

      if (editing?.id) {
        await updateTutorial(editing.id, payload)
        setMessage('Tutorial updated successfully.')
      } else {
        await createTutorial(payload)
        setMessage('Tutorial added successfully.')
      }

      closeDialog()
      await loadData()
    } catch (saveError) {
      setError(saveError?.response?.data?.message || 'Failed to save tutorial.')
    }
  }

  const handleDelete = async (id) => {
    const confirmed = window.confirm('Delete this tutorial?')
    if (!confirmed) {
      return
    }

    try {
      setError('')
      setMessage('')
      await deleteTutorial(id)
      setMessage('Tutorial deleted successfully.')
      await loadData()
    } catch {
      setError('Failed to delete tutorial.')
    }
  }

  return (
    <Stack spacing={2.2}>
      <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" spacing={2}>
        <BoxHeader />
        <Button
          variant="contained"
          startIcon={<AddIcon />}
          onClick={() => {
            setEditing(null)
            setOpen(true)
          }}
        >
          Add Tutorial
        </Button>
      </Stack>

      <TextField
        label="Search in admin"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder="Search by title, channel, topic"
      />

      {message && (
        <Alert severity="success" onClose={() => setMessage('')}>
          {message}
        </Alert>
      )}
      {error && (
        <Alert severity="error" onClose={() => setError('')}>
          {error}
        </Alert>
      )}

      <TableContainer component={Paper}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Title</TableCell>
              <TableCell>Channel</TableCell>
              <TableCell>Topic</TableCell>
              <TableCell>Difficulty</TableCell>
              <TableCell>Rating</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {filteredTutorials.map((tutorial) => (
              <TableRow key={tutorial.id} hover>
                <TableCell>{tutorial.title}</TableCell>
                <TableCell>{tutorial.channel}</TableCell>
                <TableCell>{tutorial.topic}</TableCell>
                <TableCell>{tutorial.difficulty}</TableCell>
                <TableCell>{tutorial.rating}</TableCell>
                <TableCell align="right">
                  <IconButton
                    onClick={() => {
                      setEditing(tutorial)
                      setOpen(true)
                    }}
                    color="primary"
                    aria-label="edit tutorial"
                  >
                    <EditIcon fontSize="small" />
                  </IconButton>
                  <IconButton onClick={() => handleDelete(tutorial.id)} color="error" aria-label="delete tutorial">
                    <DeleteIcon fontSize="small" />
                  </IconButton>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      <TutorialFormDialog
        open={open}
        topics={topics}
        initialValue={editing}
        onClose={closeDialog}
        onSubmit={handleSave}
      />
    </Stack>
  )
}

function BoxHeader() {
  return (
    <Stack spacing={0.5}>
      <Typography variant="h5">Admin Dashboard</Typography>
      <Typography color="text.secondary">Add, edit, and remove tutorials from the catalog.</Typography>
    </Stack>
  )
}

export default AdminPage
