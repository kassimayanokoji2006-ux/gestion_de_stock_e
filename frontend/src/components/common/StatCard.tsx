import type { LucideIcon } from 'lucide-react'

type Props = {
  label: string
  value: string
  detail: string
  trend?: string
  tone?: 'blue' | 'sky' | 'green' | 'amber'
  icon: LucideIcon
  onClick?: () => void
}

export default function StatCard({ label, value, detail, trend, tone = 'blue', icon: Icon, onClick }: Props) {
  const content = <>
    <span className={`stat-icon stat-icon--${tone}`}><Icon aria-hidden="true" /></span>
    <span className="stat-label">{label}</span>
    <strong className="stat-value">{value}</strong>
    <span className="stat-foot">
      {trend && <span className={`stat-trend ${trend.startsWith('-') ? 'stat-trend--down' : ''}`}>{trend}</span>}
      <span>{detail}</span>
    </span>
    {onClick && <span className="stat-card-hint">Voir le détail <span aria-hidden="true">→</span></span>}
  </>

  if (onClick) {
    return <button type="button" className="stat-card stat-card--interactive" aria-label={`${label}: ${value}. Afficher les détails.`} onClick={onClick}>{content}</button>
  }

  return <article className="stat-card">{content}</article>
}
