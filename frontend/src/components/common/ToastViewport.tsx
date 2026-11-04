import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react'
import { useApp } from '../../contexts/useApp'

const icons = {
  success: CheckCircle2,
  error: AlertCircle,
  info: Info,
}

export default function ToastViewport() {
  const { notices, dismissNotice } = useApp()
  return (
    <div className="toast-region" aria-live="polite">
      {notices.map((notice) => {
        const Icon = icons[notice.tone]
        return (
          <div key={notice.id} className={`toast toast--${notice.tone}`} role="status">
            <Icon />
            <div><strong>{notice.title}</strong><span>{notice.message}</span></div>
            <button type="button" aria-label="Fermer la notification" onClick={() => dismissNotice(notice.id)}><X /></button>
          </div>
        )
      })}
    </div>
  )
}
