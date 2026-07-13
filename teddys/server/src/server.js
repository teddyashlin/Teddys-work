import dotenv from 'dotenv'
import express from 'express'
import cors from 'cors'
import { allQuery, db, getQuery, initDb, runQuery } from './db.js'

dotenv.config()

const app = express()
const port = Number(process.env.PORT || 4000)

const validTopics = [
  'Manual Testing',
  'Automation',
  'Selenium',
  'Playwright',
  'Cypress',
  'API Testing',
  'Postman',
  'SQL',
  'Java',
  'Performance Testing',
  'JMeter',
  'Security Testing',
  'ISTQB'
]

const validDifficulties = ['Beginner', 'Intermediate', 'Advanced']

const tutorialSelectSql = `
  SELECT
    id,
    title,
    youtube_url AS youtubeUrl,
    channel,
    topic,
    difficulty,
    duration,
    rating,
    description,
    thumbnail_url AS thumbnailUrl,
    created_at AS createdAt,
    updated_at AS updatedAt
  FROM tutorials
`

const isValidHttpUrl = (value) => {
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:'
  } catch {
    return false
  }
}

const extractYouTubeVideoId = (value = '') => {
  const raw = String(value).trim()
  if (!raw) return null

  if (/^[A-Za-z0-9_-]{11}$/.test(raw)) {
    return raw
  }

  try {
    const url = new URL(raw)
    const host = url.hostname.toLowerCase()

    if (host.includes('youtu.be')) {
      const id = url.pathname.replace('/', '').trim()
      return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null
    }

    if (host.includes('youtube.com')) {
      const v = url.searchParams.get('v')
      if (v && /^[A-Za-z0-9_-]{11}$/.test(v)) {
        return v
      }

      const parts = url.pathname.split('/').filter(Boolean)
      const shortsIndex = parts.indexOf('shorts')
      const embedIndex = parts.indexOf('embed')

      if (shortsIndex >= 0 && parts[shortsIndex + 1] && /^[A-Za-z0-9_-]{11}$/.test(parts[shortsIndex + 1])) {
        return parts[shortsIndex + 1]
      }

      if (embedIndex >= 0 && parts[embedIndex + 1] && /^[A-Za-z0-9_-]{11}$/.test(parts[embedIndex + 1])) {
        return parts[embedIndex + 1]
      }
    }
  } catch {
    return null
  }

  return null
}

const canonicalYouTubeUrl = (value) => {
  const id = extractYouTubeVideoId(value)
  if (!id) return null
  return `https://www.youtube.com/watch?v=${id}`
}

const canonicalThumbnailUrl = (value) => {
  const id = extractYouTubeVideoId(value)
  if (!id) return null
  return `https://img.youtube.com/vi/${id}/hqdefault.jpg`
}

const normalizeLimit = (value, fallback = 50, max = 100) => {
  const parsed = Number(value)
  if (!Number.isInteger(parsed) || parsed <= 0) {
    return fallback
  }
  return Math.min(parsed, max)
}

const getSortClause = (sort = 'rating', direction = 'desc') => {
  const orderDirection = String(direction).toLowerCase() === 'asc' ? 'ASC' : 'DESC'
  const sortKey = String(sort).toLowerCase()

  if (sortKey === 'recent') {
    return `created_at ${orderDirection}, id ${orderDirection}`
  }

  if (sortKey === 'title') {
    return `title ${orderDirection}`
  }

  return `rating ${orderDirection}, title ASC`
}

app.use(cors())
app.use(express.json())

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' })
})

app.get('/api/topics', (_req, res) => {
  res.json(validTopics)
})

app.get('/api/meta', async (_req, res, next) => {
  try {
    const [featured, trending, recentlyAdded, channels] = await Promise.all([
      allQuery(`${tutorialSelectSql} ORDER BY rating DESC, id DESC LIMIT 6`),
      allQuery(`${tutorialSelectSql} ORDER BY rating DESC, title ASC LIMIT 8`),
      allQuery(`${tutorialSelectSql} ORDER BY created_at DESC, id DESC LIMIT 8`),
      allQuery(
        `
        SELECT channel, COUNT(*) AS tutorialCount, ROUND(AVG(rating), 2) AS avgRating
        FROM tutorials
        GROUP BY channel
        ORDER BY tutorialCount DESC, avgRating DESC, channel ASC
        LIMIT 8
        `
      )
    ])

    res.json({
      featured,
      trending,
      recentlyAdded,
      channels,
      categories: validTopics,
      difficulties: validDifficulties
    })
  } catch (error) {
    next(error)
  }
})

app.get('/api/tutorials', async (req, res, next) => {
  try {
    const {
      q = '',
      topic = '',
      difficulty = '',
      sort = 'rating',
      direction = 'desc',
      limit = '50'
    } = req.query

    const search = String(q).trim().toLowerCase()
    const selectedTopic = String(topic).trim()
    const selectedDifficulty = String(difficulty).trim()

    const whereClauses = []
    const params = []

    if (search) {
      whereClauses.push(
        '(LOWER(title) LIKE ? OR LOWER(channel) LIKE ? OR LOWER(description) LIKE ? OR LOWER(topic) LIKE ?)'
      )
      const searchParam = `%${search}%`
      params.push(searchParam, searchParam, searchParam, searchParam)
    }

    if (selectedTopic) {
      whereClauses.push('topic = ?')
      params.push(selectedTopic)
    }

    if (selectedDifficulty) {
      whereClauses.push('difficulty = ?')
      params.push(selectedDifficulty)
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : ''
    const sortClause = getSortClause(sort, direction)
    const rowLimit = normalizeLimit(limit)

    const rows = await allQuery(
      `${tutorialSelectSql}
      ${whereSql}
      ORDER BY ${sortClause}
      LIMIT ?`,
      [...params, rowLimit]
    )

    res.json(rows)
  } catch (error) {
    next(error)
  }
})

app.get('/api/tutorials/:id', async (req, res, next) => {
  try {
    const tutorialId = Number(req.params.id)
    if (!Number.isInteger(tutorialId) || tutorialId <= 0) {
      res.status(400).json({ message: 'Invalid tutorial id' })
      return
    }

    const tutorial = await getQuery(`${tutorialSelectSql} WHERE id = ?`, [tutorialId])

    if (!tutorial) {
      res.status(404).json({ message: 'Tutorial not found' })
      return
    }

    res.json(tutorial)
  } catch (error) {
    next(error)
  }
})

const validateTutorialPayload = (payload) => {
  const requiredFields = [
    'title',
    'youtubeUrl',
    'channel',
    'topic',
    'difficulty',
    'duration',
    'rating',
    'description',
    'thumbnailUrl'
  ]

  for (const field of requiredFields) {
    if (payload[field] === undefined || payload[field] === null || String(payload[field]).trim() === '') {
      return `Field ${field} is required`
    }
  }

  if (!validTopics.includes(payload.topic)) {
    return 'Invalid topic'
  }

  if (!validDifficulties.includes(payload.difficulty)) {
    return 'Invalid difficulty'
  }

  const youtubeUrl = canonicalYouTubeUrl(payload.youtubeUrl)
  if (!youtubeUrl) {
    return 'youtubeUrl must be a valid YouTube URL or 11-char video id'
  }

  const rating = Number(payload.rating)
  if (Number.isNaN(rating) || rating < 0 || rating > 5) {
    return 'Rating must be a number between 0 and 5'
  }

  return null
}

app.post('/api/tutorials', async (req, res, next) => {
  try {
    const validationError = validateTutorialPayload(req.body)
    if (validationError) {
      res.status(400).json({ message: validationError })
      return
    }

    const normalizedBody = {
      ...req.body,
      title: req.body.title.trim(),
      youtubeUrl: canonicalYouTubeUrl(req.body.youtubeUrl),
      channel: req.body.channel.trim(),
      topic: req.body.topic.trim(),
      difficulty: req.body.difficulty.trim(),
      duration: req.body.duration.trim(),
      description: req.body.description.trim(),
      thumbnailUrl: canonicalThumbnailUrl(req.body.youtubeUrl)
    }

    const result = await runQuery(
      `
      INSERT INTO tutorials
        (title, youtube_url, channel, topic, difficulty, duration, rating, description, thumbnail_url)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      [
        normalizedBody.title,
        normalizedBody.youtubeUrl,
        normalizedBody.channel,
        normalizedBody.topic,
        normalizedBody.difficulty,
        normalizedBody.duration,
        Number(normalizedBody.rating),
        normalizedBody.description,
        normalizedBody.thumbnailUrl
      ]
    )

    const created = await getQuery(`${tutorialSelectSql} WHERE id = ?`, [result.id])

    res.status(201).json(created)
  } catch (error) {
    next(error)
  }
})

app.put('/api/tutorials/:id', async (req, res, next) => {
  try {
    const tutorialId = Number(req.params.id)
    if (!Number.isInteger(tutorialId) || tutorialId <= 0) {
      res.status(400).json({ message: 'Invalid tutorial id' })
      return
    }

    const validationError = validateTutorialPayload(req.body)
    if (validationError) {
      res.status(400).json({ message: validationError })
      return
    }

    const normalizedBody = {
      ...req.body,
      title: req.body.title.trim(),
      youtubeUrl: canonicalYouTubeUrl(req.body.youtubeUrl),
      channel: req.body.channel.trim(),
      topic: req.body.topic.trim(),
      difficulty: req.body.difficulty.trim(),
      duration: req.body.duration.trim(),
      description: req.body.description.trim(),
      thumbnailUrl: canonicalThumbnailUrl(req.body.youtubeUrl)
    }

    const result = await runQuery(
      `
      UPDATE tutorials
      SET
        title = ?,
        youtube_url = ?,
        channel = ?,
        topic = ?,
        difficulty = ?,
        duration = ?,
        rating = ?,
        description = ?,
        thumbnail_url = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
      `,
      [
        normalizedBody.title,
        normalizedBody.youtubeUrl,
        normalizedBody.channel,
        normalizedBody.topic,
        normalizedBody.difficulty,
        normalizedBody.duration,
        Number(normalizedBody.rating),
        normalizedBody.description,
        normalizedBody.thumbnailUrl,
        tutorialId
      ]
    )

    if (result.changes === 0) {
      res.status(404).json({ message: 'Tutorial not found' })
      return
    }

    const updated = await getQuery(`${tutorialSelectSql} WHERE id = ?`, [tutorialId])

    res.json(updated)
  } catch (error) {
    next(error)
  }
})

app.delete('/api/tutorials/:id', async (req, res, next) => {
  try {
    const tutorialId = Number(req.params.id)
    if (!Number.isInteger(tutorialId) || tutorialId <= 0) {
      res.status(400).json({ message: 'Invalid tutorial id' })
      return
    }

    const result = await runQuery('DELETE FROM tutorials WHERE id = ?', [tutorialId])
    if (result.changes === 0) {
      res.status(404).json({ message: 'Tutorial not found' })
      return
    }
    res.status(204).send()
  } catch (error) {
    next(error)
  }
})

app.use((error, _req, res, _next) => {
  if (error && error.code === 'SQLITE_CONSTRAINT') {
    res.status(400).json({ message: 'Duplicate YouTube URL or invalid data.' })
    return
  }

  console.error(error)
  res.status(500).json({ message: 'Internal server error' })
})

const start = async () => {
  try {
    await initDb()
    app.listen(port, () => {
      console.log(`Teddy's API running on port ${port}`)
    })
  } catch (error) {
    console.error('Failed to start server:', error)
    db.close()
    process.exit(1)
  }
}

start()
