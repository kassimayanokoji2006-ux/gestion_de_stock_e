import { X } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'

type Proprietes = {
  title: string
  description?: string
  onClose: () => void
  children: ReactNode
  wide?: boolean
  className?: string
}

export default function FenetreModale({ title, description, onClose, children, wide = false, className = '' }: Proprietes) {
  useEffect(() => {
    const gererCleDown = (evenement: KeyboardEvent) => {
      if (evenement.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', gererCleDown)
    return () => window.removeEventListener('keydown', gererCleDown)
  }, [onClose])

  return (
    <div className="modal-backdrop" onMouseDown={(evenement) => {
      if (evenement.target === evenement.currentTarget) onClose()
    }}>
      <section className={`modal ${wide ? 'modal--wide' : ''} ${className}`.trim()} role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <div className="modal-header">
          <div>
            <h2 id="modal-title">{title}</h2>
            {description && <p>{description}</p>}
          </div>
          <button type="button" className="icon-button" aria-label="Fermer" onClick={onClose}><X /></button>
        </div>
        {children}
      </section>
    </div>
  )
}
