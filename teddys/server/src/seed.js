import dotenv from 'dotenv'
import { db, initDb, runQuery } from './db.js'
import { sampleTutorials } from './sampleTutorials.js'

dotenv.config()

const seed = async () => {
  await initDb()

  await runQuery('DELETE FROM tutorials')

  for (const tutorial of sampleTutorials) {
    await runQuery(
      `
        INSERT INTO tutorials
          (title, youtube_url, channel, topic, difficulty, duration, rating, description, thumbnail_url)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      [
        tutorial.title,
        tutorial.youtubeUrl,
        tutorial.channel,
        tutorial.topic,
        tutorial.difficulty,
        tutorial.duration,
        tutorial.rating,
        tutorial.description,
        tutorial.thumbnailUrl
      ]
    )
  }

  console.log(`Seed complete. Inserted or verified ${sampleTutorials.length} tutorials.`)
  db.close()
}

seed().catch((error) => {
  console.error('Seed failed:', error)
  db.close()
  process.exit(1)
})
