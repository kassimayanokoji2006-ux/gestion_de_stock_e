import { useEffect, useState } from 'react'
import { AlertCircle, Check, CheckCircle2, Copy, Info, X } from 'lucide-react'
import { useApp } from '../../contextes/utiliserApplication'
import type { Notification } from '../../contextes/magasinContexte'

const icons = {
  success: CheckCircle2,
  error: AlertCircle,
  info: Info,
}

function Alerte({ notice, dismiss }: { notice: Notification; dismiss: (identifiant: number) => void }) {
  const Icone = icons[notice.tone]
  const [copie, setCopie] = useState(false)

  useEffect(() => {
    if (notice.tone === 'error') return
    const delai = window.setTimeout(() => dismiss(notice.id), 5000)
    return () => window.clearTimeout(delai)
  }, [notice.id, notice.tone, dismiss])

  async function copierMessage() {
    try {
      await navigator.clipboard.writeText(`${notice.title}\n${notice.message}`)
      setCopie(true)
      window.setTimeout(() => setCopie(false), 2500)
    } catch {
      // Keep the error visible so it can still be selected and copied manually.
    }
  }

  return (
    <div className={`toast toast--${notice.tone}`} role={notice.tone === 'error' ? 'alert' : 'status'}>
      <Icone />
      <div><strong>{notice.title}</strong><span>{notice.message}</span></div>
      {notice.tone === 'error' && <button type="button" aria-label={copie ? 'Message copié' : 'Copier le message d’erreur'} title={copie ? 'Copié' : 'Copier le message'} onClick={() => void copierMessage()}>{copie ? <Check /> : <Copy />}</button>}
      <button type="button" aria-label="Fermer la notification" onClick={() => dismiss(notice.id)}><X /></button>
    </div>
  )
}

export default function ZoneNotifications() {
  const { notices, dismissNotice } = useApp()
  return (
    <div className="toast-region" aria-live="polite">
      {notices.map((notification) => <Alerte key={notification.id} notice={notification} dismiss={dismissNotice} />)}
    </div>
  )
}
