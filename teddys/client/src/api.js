import axios from 'axios'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:4000/api',
  timeout: 12000
})

export const fetchTutorials = async (params = {}, signal) => {
  const response = await api.get('/tutorials', { params, signal })
  return response.data
}

export const fetchTutorialById = async (id, signal) => {
  const response = await api.get(`/tutorials/${id}`, { signal })
  return response.data
}

export const fetchTopics = async (signal) => {
  const response = await api.get('/topics', { signal })
  return response.data
}

export const fetchMeta = async (signal) => {
  const response = await api.get('/meta', { signal })
  return response.data
}

export const createTutorial = async (payload) => {
  const response = await api.post('/tutorials', payload)
  return response.data
}

export const updateTutorial = async (id, payload) => {
  const response = await api.put(`/tutorials/${id}`, payload)
  return response.data
}

export const deleteTutorial = async (id) => {
  await api.delete(`/tutorials/${id}`)
}
