import type { LucideIcon } from 'lucide-react'
import { ArrowUpRight } from 'lucide-react'

type Proprietes = {
  label: string
  value: string
  detail: string
  trend?: string
  tone?: 'blue' | 'sky' | 'green' | 'amber'
  icon: LucideIcon
  onClick?: () => void
}

export default function CarteStatistique({ label, value, detail, trend, tone = 'blue', icon: Icon, onClick }: Proprietes) {
  const contenu = <>
    <span className="stat-card-heading">
      <span className="stat-label">{label}</span>
      <span className={`stat-icon stat-icon--${tone}`}><Icon aria-hidden="true" /></span>
    </span>
    <strong className="stat-value">{value}</strong>
    <span className="stat-card-footer">
      <span className="stat-foot">
        {trend && <span className={`stat-trend ${trend.startsWith('-') ? 'stat-trend--down' : ''}`}>{trend}</span>}
        <span>{detail}</span>
      </span>
      {onClick && <span className="stat-card-action" aria-hidden="true"><ArrowUpRight /></span>}
    </span>
  </>

  if (onClick) {
    return <button type="button" className="stat-card stat-card--interactive" aria-label={`${label}: ${value}. Afficher les détails.`} onClick={onClick}>{contenu}</button>
  }

  return <article className="stat-card">{contenu}</article>
}
