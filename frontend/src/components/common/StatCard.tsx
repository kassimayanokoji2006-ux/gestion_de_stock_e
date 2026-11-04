import type { LucideIcon } from 'lucide-react'

type Props = {
  label: string
  value: string
  detail: string
  trend?: string
  tone?: 'blue' | 'sky' | 'green' | 'amber'
  icon: LucideIcon
}

export default function StatCard({ label, value, detail, trend, tone = 'blue', icon: Icon }: Props) {
  return (
    <article className="stat-card">
      <div className={`stat-icon stat-icon--${tone}`}><Icon aria-hidden="true" /></div>
      <span className="stat-label">{label}</span>
      <strong className="stat-value">{value}</strong>
      <div className="stat-foot">
        {trend && <span className={`stat-trend ${trend.startsWith('-') ? 'stat-trend--down' : ''}`}>{trend}</span>}
        <span>{detail}</span>
      </div>
    </article>
  )
}
