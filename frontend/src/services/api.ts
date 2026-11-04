import axios from 'axios'

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim()

export const isDemoMode = !apiBaseUrl

export const apiClient = axios.create({
  baseURL: apiBaseUrl || undefined,
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
})

export const resourceService = {
  list<T>(path: string) {
    return apiClient.get<T[]>(path)
  },
  create<T>(path: string, payload: Partial<T>) {
    return apiClient.post<T>(path, payload)
  },
  update<T>(path: string, id: string, payload: Partial<T>) {
    return apiClient.patch<T>(`${path}${id}/`, payload)
  },
}
