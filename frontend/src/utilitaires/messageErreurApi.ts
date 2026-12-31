import axios from 'axios'

export function messageErreurApi(erreur: unknown, messageParDefaut: string) {
  if (axios.isAxiosError<Record<string, unknown>>(erreur)) {
    const data = erreur.response?.data
    const detail = data?.detail
    if (typeof detail === 'string' && detail.trim()) return detail
    const messages: string[] = []
    const collectMessages = (value: unknown) => {
      if (typeof value === 'string' && value.trim()) {
        messages.push(value.trim())
      } else if (Array.isArray(value)) {
        value.forEach(collectMessages)
      } else if (typeof value === 'object' && value !== null) {
        Object.values(value).forEach(collectMessages)
      }
    }
    if (typeof data === 'string' && data.trim()) {
      // Servers sometimes return a plain text response instead of JSON.
      const plainText = data.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
      if (plainText && !plainText.toLowerCase().startsWith('<!doctype')) return plainText.slice(0, 240)
    }
    collectMessages(data)
    if (messages.length > 0) return messages.join(' ')
    if (erreur.response) return `Le serveur a renvoyé une erreur HTTP ${erreur.response.status}.`
    if (erreur.code === 'ECONNABORTED') return 'Le délai d’envoi a expiré. Vérifiez votre connexion puis réessayez.'
    if (erreur.request) return 'Le serveur ne répond pas. Vérifiez votre connexion puis réessayez.'
  }
  return erreur instanceof Error ? erreur.message : messageParDefaut
}
