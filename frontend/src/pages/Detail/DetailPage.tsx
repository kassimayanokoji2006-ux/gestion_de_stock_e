import { Printer } from 'lucide-react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import PanneauDetail from '../../composants/commun/PanneauDetail'
import Bouton from '../../composants/commun/Bouton'
import { useApp } from '../../contextes/utiliserApplication'
import type { CleRessource } from '../../types'

export type DetailState = {
  record: object
  title: string
  description?: string
  fields: Array<{ key: string; label: string }>
  backTo: string
}

const resourceModules: Partial<Record<string, CleRessource>> = {
  products: 'products',
  categories: 'categories',
  stores: 'stores',
  suppliers: 'suppliers',
  customers: 'customers',
  purchases: 'purchases',
  stock: 'stock',
  receivables: 'receivables',
  payments: 'payments',
  expenses: 'expenses',
  users: 'users',
  activity: 'activity',
  notifications: 'notifications',
  sales: 'sales',
}

export default function DetailPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const { module = '', id = '' } = useParams()
  const { resources } = useApp()
  const state = location.state as DetailState | null
  const resourceKey = resourceModules[module]
  const fallbackRecord = resourceKey
    ? resources[resourceKey].find((record) => String(record.id) === id)
    : undefined
  const record = state?.record ?? fallbackRecord
  const backTo = state?.backTo ?? (resourceKey ? `/${resourceKey}` : '/')
  const title = state?.title ?? (record ? String(Reflect.get(record, 'name') ?? Reflect.get(record, 'id') ?? id) : 'Détail introuvable')
  const fields = state?.fields ?? (record
    ? Object.keys(record).filter((key) => key !== 'id').map((key) => ({ key, label: key }))
    : [])

  if (!record) {
    return (
      <PanneauDetail
        title="Détail introuvable"
        description="Cet enregistrement n’est plus disponible ou l’adresse a été ouverte directement."
        record={{}}
        fields={[]}
        onClose={() => navigate(backTo)}
      />
    )
  }

  return (
    <PanneauDetail
      title={title}
      description={state?.description}
      record={record}
      fields={fields}
      onClose={() => navigate(backTo)}
      actions={module === 'sales' ? <Bouton variant="secondary" size="small" icon={<Printer aria-hidden="true" />} onClick={() => window.print()}>Imprimer</Bouton> : undefined}
    />
  )
}
