export type ResourceKey =
  | 'products'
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

export type DemoRecord = {
  id: string
  [key: string]: string | number | boolean
}

export type ResourceField = {
  name: string
  label: string
  type?: 'text' | 'number' | 'date' | 'email' | 'tel' | 'select' | 'textarea'
  required?: boolean
  options?: string[]
}

export type ResourceColumn = {
  key: string
  label: string
}

export type ResourceConfig = {
  key: ResourceKey
  title: string
  description: string
  eyebrow: string
  addLabel: string
  searchPlaceholder: string
  fields: ResourceField[]
  columns: ResourceColumn[]
  defaultStatus?: string
  editable?: boolean
  deactivatable?: boolean
}
