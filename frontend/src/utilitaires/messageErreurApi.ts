import axios from 'axios'

export function messageErreurApi(erreur: unknown, messageParDefaut: string) {
  if (axios.isAxiosError<Record<string, unknown>>(erreur)) {
    const detail = erreur.response?.data?.detail
    if (typeof detail === 'string' && detail.trim()) return detail
  }
  return erreur instanceof Error ? erreur.message : messageParDefaut
}
