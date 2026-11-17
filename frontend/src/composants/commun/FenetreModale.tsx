import { X } from 'lucide-react'
import { createPortal } from 'react-dom'
import { useEffect, useId, useRef, type ReactNode } from 'react'

type Proprietes = {
  title: string
  description?: string
  onClose: () => void
  children: ReactNode
  wide?: boolean
  className?: string
}

export default function FenetreModale({ title, description, onClose, children, wide = false, className = '' }: Proprietes) {
  const modalRef = useRef<HTMLElement>(null)
  const closeRef = useRef(onClose)
  const titleId = useId()
  const descriptionId = useId()

  useEffect(() => {
    closeRef.current = onClose
  }, [onClose])

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const focusables = () => Array.from(
      modalRef.current?.querySelectorAll<HTMLElement>(
        'input:not([type="hidden"]):not(:disabled), select:not(:disabled), textarea:not(:disabled), button:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])',
      ) ?? [],
    ).filter((element) => element.getAttribute('aria-hidden') !== 'true')

    const firstField = modalRef.current?.querySelector<HTMLElement>(
      'input:not([type="hidden"]):not(:disabled), select:not(:disabled), textarea:not(:disabled)',
    )
    ;(firstField ?? focusables()[0] ?? modalRef.current)?.focus()

    const gererCleDown = (evenement: KeyboardEvent) => {
      if (evenement.key === 'Escape') {
        closeRef.current()
        return
      }
      if (evenement.key !== 'Tab') return

      const elements = focusables()
      if (!elements.length) {
        evenement.preventDefault()
        modalRef.current?.focus()
        return
      }
      const premier = elements[0]
      const dernier = elements[elements.length - 1]
      if (evenement.shiftKey && document.activeElement === premier) {
        evenement.preventDefault()
        dernier.focus()
      } else if (!evenement.shiftKey && document.activeElement === dernier) {
        evenement.preventDefault()
        premier.focus()
      }
    }
    window.addEventListener('keydown', gererCleDown)
    return () => {
      window.removeEventListener('keydown', gererCleDown)
      document.body.style.overflow = previousOverflow
      previousFocus?.focus()
    }
  }, [])

  return createPortal(
    <div className="modal-backdrop" onMouseDown={(evenement) => {
      if (evenement.target === evenement.currentTarget) onClose()
    }}>
      <section
        ref={modalRef}
        className={`modal ${wide ? 'modal--wide' : ''} ${className}`.trim()}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
      >
        <div className="modal-header">
          <div>
            <h2 id={titleId}>{title}</h2>
            {description && <p id={descriptionId}>{description}</p>}
          </div>
          <button type="button" className="icon-button" aria-label="Fermer" onClick={onClose}><X /></button>
        </div>
        <div className="modal-content">{children}</div>
      </section>
    </div>,
    document.body,
  )
}
