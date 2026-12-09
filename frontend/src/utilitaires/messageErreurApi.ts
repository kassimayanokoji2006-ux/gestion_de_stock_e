import axios from 'axios'

export function messageErreurApi(erreur: unknown, messageParDefaut: string) {
  if (axios.isAxiosError<Record<string, unknown>>(erreur)) {
    const data = erreur.response?.data
    const detail = data?.detail
    if (typeof detail === 'string' && detail.trim()) return detail
    const messages = Object.values(data ?? {}).flatMap((value) => (
      typeof value === 'string'
        ? [value]
        : Array.isArray(value)
          ? value.filter((message): message is string => typeof message === 'string')
          : []
    )).filter((message) => message.trim())
    if (messages.length > 0) return messages.join(' ')
  }
  return erreur instanceof Error ? erreur.message : messageParDefaut
}
