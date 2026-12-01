import axios from 'axios'

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim() || '/api'
const tokenStorageKey = 'stockmanager-auth-token'

export const apiClient = axios.create({
  baseURL: apiBaseUrl,
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
})

apiClient.interceptors.request.use((config) => {
  const token = sessionStorage.getItem(tokenStorageKey)
  if (token) config.headers.Authorization = `Token ${token}`
  if (config.data instanceof FormData) config.headers.delete('Content-Type')
  return config
})

export type ApiUser = {
  id: number
  email: string
  full_name: string
  company_name?: string
  phone: string | null
  role: 'owner' | 'manager' | 'cashier' | 'storekeeper' | 'accountant' | 'custom'
  status: 'active' | 'inactive'
  discount_limit_percent: string
  store_ids: number[]
  permissions: string[]
}

export async function connecter(email: string, password: string) {
  const response = await apiClient.post<{ token: string; user: ApiUser }>('/auth/login/', { email, password })
  sessionStorage.setItem(tokenStorageKey, response.data.token)
  return response.data.user
}

export async function deconnecter() {
  try {
    await apiClient.post('/auth/logout/')
  } finally {
    sessionStorage.removeItem(tokenStorageKey)
  }
}

export function hasToken() {
  return Boolean(sessionStorage.getItem(tokenStorageKey))
}

export const ressourceService = {
  async list<T>(chemin: string, params?: Record<string, string>) {
    const response = await apiClient.get<T[]>(chemin, { params })
    return response.data
  },
  async create<T>(chemin: string, payload: Partial<T>) {
    const response = await apiClient.post<T>(chemin, payload)
    return response.data
  },
  async update<T>(chemin: string, identifiant: string, payload: Partial<T>) {
    const response = await apiClient.patch<T>(`${chemin}${identifiant}/`, payload)
    return response.data
  },
  async remove(chemin: string, identifiant: string) {
    await apiClient.delete(`${chemin}${identifiant}/`)
  },
}
