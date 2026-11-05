import { Download, Plus, Search, SlidersHorizontal } from 'lucide-react'
import { useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { useApp } from '../../contexts/useApp'
import { ALL_STORES } from '../../data/demoData'
import type { DemoRecord, ResourceConfig } from '../../types'
import { downloadCsv, downloadXlsx } from '../../utils/spreadsheet'
import Button from './Button'
import DataTable from './DataTable'
import Modal from './Modal'
import PageHeading from './PageHeading'

type Props = {
  config: ResourceConfig
  pageClass?: string
  canAdd?: boolean
  canEdit?: boolean
  filterRows?: (row: DemoRecord) => boolean
  selectedStatus?: string
  onStatusChange?: (status: string) => void
  extraActions?: ReactNode
}

export default function ResourcePage({ config, pageClass = '', canAdd = true, canEdit = true, filterRows, selectedStatus, onStatusChange, extraActions }: Props) {
  const { resources, addRecord, updateRecord, notify, activeStore } = useApp()
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('Tous les statuts')
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingRecord, setEditingRecord] = useState<DemoRecord | null>(null)
  const rows = resources[config.key]
  const canEditInScope = (Boolean(activeStore) && activeStore !== ALL_STORES) || config.key === 'stores'

  const statusOptions = useMemo(() => [
    'Tous les statuts',
    ...new Set(rows.map((row) => typeof row.status === 'string' ? row.status : '').filter(Boolean)),
  ], [rows])

  const activeStatus = selectedStatus ?? statusFilter
  const filteredRows = useMemo(() => rows.filter((row) => {
    const matchesSearch = Object.values(row).some((value) => String(value).toLocaleLowerCase('fr').includes(query.toLocaleLowerCase('fr')))
    const matchesStatus = activeStatus === 'Tous les statuts' || row.status === activeStatus
    const matchesStore = activeStore === 'Tous les magasins' || typeof row.store !== 'string' || row.store === activeStore
    return matchesSearch && matchesStatus && matchesStore && (filterRows?.(row) ?? true)
  }), [rows, query, activeStatus, activeStore, filterRows])

  const exportRows = filteredRows.map((row) => config.columns.map((column) => row[column.key] ?? ''))
  const exportCsv = () => {
    const header = config.columns.map((column) => column.label)
    downloadCsv(`${config.key}-demonstration.csv`, header, exportRows)
    notify('Export de démonstration', 'Le fichier CSV contient uniquement les données affichées localement.', 'info')
  }

  const exportExcel = () => {
    const header = config.columns.map((column) => column.label)
    downloadXlsx(`${config.key}-demonstration.xlsx`, header, exportRows.map((row) => row.map(String)))
    notify('Export Excel de démonstration', 'Le classeur XLSX contient uniquement les données locales affichées.', 'info')
  }

  function submitRecord(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const record = Object.fromEntries(config.fields.map((field) => {
      const value = String(formData.get(field.name) ?? '').trim()
      return [field.name, field.type === 'number' && value !== '' ? Number(value) : value]
    })) as Omit<DemoRecord, 'id'>
    if (config.key === 'products') {
      const code = String(record.code ?? '').toLocaleLowerCase('fr')
      if (resources.products.some((item) => String(item.code).toLocaleLowerCase('fr') === code && item.id !== editingRecord?.id)) {
        notify('Code produit déjà utilisé', 'Le code produit doit rester unique pour toute l’entreprise.', 'error')
        return
      }
    }
    if (config.key === 'stores') {
      const name = String(record.name ?? '').trim().toLocaleLowerCase('fr')
      if (resources.stores.some((store) => String(store.name).trim().toLocaleLowerCase('fr') === name && store.id !== editingRecord?.id)) {
        notify('Nom de magasin déjà utilisé', 'Choisissez un nom distinct pour chaque magasin ou dépôt.', 'error')
        return
      }
    }
    if (editingRecord) {
      updateRecord(config.key, { ...editingRecord, ...record, id: editingRecord.id, status: typeof record.status === 'string' ? record.status : editingRecord.status })
      notify('Modification de démonstration', 'Les changements restent dans cette session uniquement ; aucune API métier n’est connectée.', 'success')
    } else {
      const id = `${config.key.toUpperCase().slice(0, 3)}-${Date.now().toString().slice(-5)}`
      addRecord(config.key, { id, ...record, status: typeof record.status === 'string' && record.status ? record.status : config.defaultStatus ?? 'Actif' })
      notify('Ajout de démonstration', 'Cette entrée est visible dans cette session uniquement ; aucune API métier n’est connectée.', 'success')
    }
    setIsModalOpen(false)
    setEditingRecord(null)
  }

  function openEditor(record?: DemoRecord) {
    setEditingRecord(record ?? null)
    setIsModalOpen(true)
  }

  function toggleActive(record: DemoRecord) {
    if (config.key === 'stores' && record.status === 'Actif' && rows.filter((item) => item.status === 'Actif').length <= 1) {
      notify('Dernier magasin actif', 'L’entreprise doit conserver au moins un magasin actif.', 'error')
      return
    }
    const status = record.status === 'Inactif' ? 'Actif' : 'Inactif'
    updateRecord(config.key, { ...record, status })
    notify(status === 'Inactif' ? 'Entrée désactivée en démo' : 'Entrée réactivée en démo', 'Aucune donnée n’a été supprimée ; cet état est uniquement local.', 'success')
  }

  const setStatusFilterAndPage = (value: string) => {
    setStatusFilter(value)
    onStatusChange?.(value)
  }

  return (
    <section className={`resource-page ${pageClass}`}>
      <PageHeading
        eyebrow={config.eyebrow}
        title={config.title}
        description={config.description}
        actions={
          <>
            {canEditInScope && extraActions}
            <Button variant="secondary" icon={<Download />} onClick={exportCsv}>Exporter CSV</Button>
            <Button variant="secondary" icon={<Download />} onClick={exportExcel}>Exporter Excel</Button>
            {canAdd && canEditInScope && <Button icon={<Plus />} onClick={() => openEditor()}>{config.addLabel}</Button>}
          </>
        }
      />
      <div className="demo-banner">
        <span className="demo-dot" />
        {activeStore === ALL_STORES
          ? 'Vue consolidée des données de démonstration · sélectionnez un magasin pour modifier ses données.'
          : `Données de démonstration · ${activeStore} · opérations locales non envoyées au serveur`}
      </div>
      <div className="resource-toolbar">
        <label className="search-field">
          <Search aria-hidden="true" />
          <span className="sr-only">Rechercher</span>
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={config.searchPlaceholder} />
          {query && <button type="button" onClick={() => setQuery('')} aria-label="Effacer la recherche">×</button>}
        </label>
        <label className="filter-field">
          <SlidersHorizontal aria-hidden="true" />
          <span className="sr-only">Filtrer par statut</span>
          <select value={activeStatus} onChange={(event) => setStatusFilterAndPage(event.target.value)}>
            {statusOptions.map((option) => <option key={option}>{option}</option>)}
          </select>
        </label>
        <span className="results-count">{filteredRows.length} résultat{filteredRows.length > 1 ? 's' : ''}</span>
      </div>
      <DataTable
        columns={config.columns}
        rows={filteredRows}
        onEdit={config.editable === false || !canEditInScope || !canEdit ? undefined : openEditor}
        onArchive={config.deactivatable && canEditInScope && canEdit ? toggleActive : undefined}
      />
      {isModalOpen && (
        <Modal title={editingRecord ? `Modifier ${config.title.toLocaleLowerCase('fr')}` : config.addLabel} description="Formulaire de démonstration — les données restent dans cette session." onClose={() => {
          setIsModalOpen(false)
          setEditingRecord(null)
        }}>
          <form className="form-grid" onSubmit={submitRecord}>
            {config.fields.map((field) => (
              <label className={`form-field ${field.type === 'textarea' ? 'form-field--full' : ''}`} key={field.name}>
                <span>{field.label}{field.required && <em> *</em>}</span>
                {field.type === 'select' ? (
                  <select name={field.name} required={field.required} defaultValue={String(editingRecord?.[field.name] ?? '')}>
                    <option value="" disabled>Choisir une option</option>
                    {field.options?.map((option) => <option key={option}>{option}</option>)}
                  </select>
                ) : field.type === 'textarea' ? (
                  <textarea name={field.name} required={field.required} rows={3} defaultValue={String(editingRecord?.[field.name] ?? '')} />
                ) : (
                  <input name={field.name} type={field.type ?? 'text'} required={field.required} min={field.type === 'number' ? 0 : undefined} defaultValue={String(editingRecord?.[field.name] ?? '')} />
                )}
              </label>
            ))}
            <div className="form-actions">
              <Button variant="secondary" type="button" onClick={() => {
                setIsModalOpen(false)
                setEditingRecord(null)
              }}>Annuler</Button>
              <Button type="submit">{editingRecord ? 'Enregistrer en mode démo' : 'Ajouter en mode démo'}</Button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  )
}
