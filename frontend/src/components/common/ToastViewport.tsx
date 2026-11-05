import { useEffect } from 'react'
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react'
import { useApp } from '../../contexts/useApp'
import type { Notice } from '../../contexts/contextStore'

const icons = {
  success: CheckCircle2,
  error: AlertCircle,
  info: Info,
}

function Toast({ notice, dismiss }: { notice: Notice; dismiss: (id: number) => void }) {
  const Icon = icons[notice.tone]

  useEffect(() => {
    const timeout = window.setTimeout(() => dismiss(notice.id), 5000)
    return () => window.clearTimeout(timeout)
  }, [notice.id, dismiss])

  return (
    <div className={`toast toast--${notice.tone}`} role="status">
      <Icon />
      <div><strong>{notice.title}</strong><span>{notice.message}</span></div>
      <button type="button" aria-label="Fermer la notification" onClick={() => dismiss(notice.id)}><X /></button>
    </div>
  )
}

export default function ToastViewport() {
  const { notices, dismissNotice } = useApp()
  return (
    <div className="toast-region" aria-live="polite">
      {notices.map((notice) => <Toast key={notice.id} notice={notice} dismiss={dismissNotice} />)}
    </div>
  )
}
