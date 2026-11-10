import { useEffect } from 'react'
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react'
import { useApp } from '../../contextes/utiliserApplication'
import type { Notification } from '../../contextes/magasinContexte'

const icons = {
  success: CheckCircle2,
  error: AlertCircle,
  info: Info,
}

function Alerte({ notice, dismiss }: { notice: Notification; dismiss: (identifiant: number) => void }) {
  const Icone = icons[notice.tone]

  useEffect(() => {
    const delai = window.setTimeout(() => dismiss(notice.id), 5000)
    return () => window.clearTimeout(delai)
  }, [notice.id, dismiss])

  return (
    <div className={`toast toast--${notice.tone}`} role="status">
      <Icone />
      <div><strong>{notice.title}</strong><span>{notice.message}</span></div>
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
