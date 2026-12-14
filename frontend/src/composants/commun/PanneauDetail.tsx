import { ArrowLeft } from 'lucide-react'
import type { ReactNode } from 'react'
import { formaterArgent, formaterDateEtHeure, formaterQuantite } from '../../utilitaires/formatage'
import Bouton from './Bouton'

type ChampDetail = {
  key: string
  label: string
}

type Proprietes = {
  title: string
  description?: string
  record: object
  fields: ChampDetail[]
  onClose: () => void
  actions?: ReactNode
}

function formaterValeur(cle: string, valeur: unknown): React.ReactNode {
  if (valeur === undefined || valeur === null || valeur === '') return '—'
  if (['amount', 'balance', 'paid', 'price', 'purchaseCost', 'stockValue', 'creditLimit', 'total', 'subtotal', 'taxAmount', 'totalAmount', 'revenue', 'profit', 'expenses', 'purchases', 'openingAmount', 'expectedAmount', 'countedAmount', 'varianceAmount'].includes(cle)) {
    return formaterArgent(Number(valeur))
  }
  if (['quantity', 'stock', 'quantity_delta', 'counted_quantity', 'difference_quantity', 'expected_quantity'].includes(cle)) {
    return formaterQuantite(Number(valeur))
  }
  if (cle === 'locations' && Array.isArray(valeur)) {
    return <ul className="detail-panel-list">{valeur.map((location, index) => {
      if (!location || typeof location !== 'object') return null
      const row = location as { name?: string; stock?: string; assigned?: boolean }
      return <li key={`${row.name ?? 'location'}-${index}`}>{row.name ?? 'Emplacement'} : {row.stock ?? '0'} {row.assigned ? '· affecté' : '· non affecté'}</li>
    })}</ul>
  }
  if (cle === 'lines' && Array.isArray(valeur)) {
    return <ul className="detail-panel-list">{valeur.map((line, index) => {
      if (!line || typeof line !== 'object') return null
      const row = line as { product_name?: string; product_code?: string; expected_quantity?: unknown; counted_quantity?: unknown; difference_quantity?: unknown; reason?: string | null }
      return <li key={`${row.product_code ?? 'line'}-${index}`}><strong>{row.product_code ?? ''} {row.product_name ?? 'Produit'}</strong><span>Attendu {formaterQuantite(Number(row.expected_quantity))} · compté {formaterQuantite(Number(row.counted_quantity))} · écart {formaterQuantite(Number(row.difference_quantity))}</span>{row.reason && <small>{row.reason}</small>}</li>
    })}</ul>
  }
  if (cle === 'items') {
    let items: unknown = valeur
    try {
      if (typeof valeur === 'string') items = JSON.parse(valeur)
    } catch {
      return '—'
    }
    if (!Array.isArray(items)) return '—'
    return <ul className="detail-panel-list">{items.map((item, index) => {
      if (!item || typeof item !== 'object') return null
      const row = item as { name?: string; product_name_snapshot?: string; quantity?: unknown; unit?: string; unit_snapshot?: string; price?: unknown; unit_price?: unknown; line_total?: unknown }
      return <li key={index}><strong>{row.name ?? row.product_name_snapshot ?? 'Produit'}</strong><span>{formaterQuantite(Number(row.quantity))} {row.unit ?? row.unit_snapshot ?? ''} · P.U. {formaterArgent(Number(row.price ?? row.unit_price))} · Total {formaterArgent(Number(row.line_total ?? Number(row.price ?? row.unit_price) * Number(row.quantity)))}</span></li>
    })}</ul>
  }
  if (cle === 'date' || cle.endsWith('_at') || cle.endsWith('Date')) {
    const date = formaterDateEtHeure(String(valeur))
    return date ? `${date.date} · ${date.heure}` : String(valeur)
  }
  return String(valeur)
}

export default function PanneauDetail({ title, description, record, fields, onClose, actions }: Proprietes) {
  return (
    <section className="detail-panel" aria-label={title}>
      <div className="detail-panel-heading">
        <div><span className="detail-panel-eyebrow">Détail de l’enregistrement</span><h2>{title}</h2>{description && <p>{description}</p>}</div>
        <div className="detail-panel-actions">
          {actions}
          <Bouton variant="secondary" size="small" icon={<ArrowLeft aria-hidden="true" />} onClick={onClose}>Retour à la liste</Bouton>
        </div>
      </div>
      <dl className="detail-panel-grid">
        {fields.map((field) => (
          <div className={['lines', 'items', 'locations'].includes(field.key) ? 'detail-panel-grid-wide' : ''} key={field.key}><dt>{field.label}</dt><dd>{formaterValeur(field.key, Reflect.get(record, field.key))}</dd></div>
        ))}
      </dl>
    </section>
  )
}
