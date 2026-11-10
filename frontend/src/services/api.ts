import axios from 'axios'

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim()

export const estDemoMode = !apiBaseUrl

export const apiClient = axios.create({
  baseURL: apiBaseUrl || undefined,
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
})

export const ressourceService = {
  list<T>(chemin: string) {
    return apiClient.get<T[]>(chemin)
  },
  create<T>(chemin: string, payload: Partial<T>) {
    return apiClient.post<T>(chemin, payload)
  },
  update<T>(chemin: string, identifiant: string, payload: Partial<T>) {
    return apiClient.patch<T>(`${chemin}${identifiant}/`, payload)
  },
}
