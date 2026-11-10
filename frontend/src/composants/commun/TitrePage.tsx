import type { ReactNode } from 'react'

type Proprietes = {
  eyebrow?: string
  title: string
  description?: string
  actions?: ReactNode
}

export default function TitrePage({ eyebrow, title, description, actions }: Proprietes) {
  return (
    <div className="page-heading">
      <div>
        {eyebrow && <span className="page-eyebrow">{eyebrow}</span>}
        <h1 className="page-title">{title}</h1>
        {description && <p className="page-description">{description}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  )
}
