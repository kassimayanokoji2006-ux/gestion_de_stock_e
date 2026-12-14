export type CleRessource =
  | 'products'
  | 'categories'
  | 'stores'
  | 'suppliers'
  | 'customers'
  | 'sales'
  | 'purchases'
  | 'stock'
  | 'receivables'
  | 'payments'
  | 'expenses'
  | 'notifications'
  | 'users'
  | 'activity'

export type EnregistrementDemo = {
  id: string
  [cle: string]: string | number | boolean | File
}

export type ChampRessource = {
  name: string
  label: string
  type?: 'text' | 'number' | 'date' | 'email' | 'tel' | 'select' | 'textarea' | 'file'
  required?: boolean
  options?: string[]
}

export type ColonneRessource = {
  key: string
  label: string
}

export type ConfigurationRessource = {
  key: CleRessource
  title: string
  description: string
  eyebrow: string
  addLabel: string
  searchPlaceholder: string
  fields: ChampRessource[]
  columns: ColonneRessource[]
  defaultStatus?: string
  editable?: boolean
  deactivatable?: boolean
  deletable?: boolean
}
