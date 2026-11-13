import { Download, Plus, Search, SlidersHorizontal } from 'lucide-react'
import { useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { useApp } from '../../contextes/utiliserApplication'
import { TOUS_MAGASINS } from '../../donnees/donneesDemo'
import type { EnregistrementDemo, ConfigurationRessource } from '../../types'
import { telechargerCsv, telechargerXlsx } from '../../utilitaires/tableur'
import Bouton from './Bouton'
import TableauDonnees from './TableauDonnees'
import FenetreModale from './FenetreModale'
import TitrePage from './TitrePage'

type Proprietes = {
  config: ConfigurationRessource
  pageClass?: string
  canAdd?: boolean
  canEdit?: boolean
  filterRows?: (ligne: EnregistrementDemo) => boolean
  selectedStatus?: string
  onStatusChange?: (statut: string) => void
  extraActions?: ReactNode
}

export default function PageRessource({ config, pageClass = '', canAdd = true, canEdit = true, filterRows, selectedStatus, onStatusChange, extraActions }: Proprietes) {
  const { resources, companyResources, addRecord, updateRecord, notify, activeStore } = useApp()
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('Tous les statuts')
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingRecord, setEditingRecord] = useState<EnregistrementDemo | null>(null)
  const rows = resources[config.key]
  const peutModifierInScope = (Boolean(activeStore) && activeStore !== TOUS_MAGASINS) || config.key === 'stores'

  const statutOptions = useMemo(() => [
    'Tous les statuts',
    ...new Set(rows.map((ligne) => typeof ligne.status === 'string' ? ligne.status : '').filter(Boolean)),
  ], [rows])

  const actifStatut = selectedStatus ?? statusFilter
  const filteredRows = useMemo(() => rows.filter((ligne) => {
    const matchesRechercher = Object.values(ligne).some((valeur) => String(valeur).toLocaleLowerCase('fr').includes(query.toLocaleLowerCase('fr')))
    const matchesStatut = actifStatut === 'Tous les statuts' || ligne.status === actifStatut
    const matchesMagasin = activeStore === 'Tous les magasins' || typeof ligne.store !== 'string' || ligne.store === activeStore
    return matchesRechercher && matchesStatut && matchesMagasin && (filterRows?.(ligne) ?? true)
  }), [rows, query, actifStatut, activeStore, filterRows])

  const exporterRows = filteredRows.map((ligne) => config.columns.map((colonne) => ligne[colonne.key] ?? ''))
  const exporterCsv = () => {
    const entete = config.columns.map((colonne) => colonne.label)
    telechargerCsv(`${config.key}.csv`, entete, exporterRows)
    notify('Export CSV terminé', 'Le fichier contient les données affichées dans cette session.', 'info')
  }

  const exporterExcel = () => {
    const entete = config.columns.map((colonne) => colonne.label)
    telechargerXlsx(`${config.key}.xlsx`, entete, exporterRows.map((ligne) => ligne.map(String)))
    notify('Export Excel terminé', 'Le classeur contient les données affichées dans cette session.', 'info')
  }

  function submitEnregistrement(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault()
    const formulaireDonnees = new FormData(evenement.currentTarget)
    const champsEnregistrement = Object.fromEntries(config.fields.map((champ) => {
      const valeur = String(formulaireDonnees.get(champ.name) ?? '').trim()
      return [champ.name, champ.type === 'number' && valeur !== '' ? Number(valeur) : valeur]
    }))
    const enregistrement = {
      ...champsEnregistrement,
      ...(config.key === 'products' && !editingRecord
        ? { shareWithStores: formulaireDonnees.get('shareWithStores') === 'on' }
        : {}),
    } as Omit<EnregistrementDemo, 'id'>
    if (config.key === 'products') {
      const code = String(enregistrement.code ?? '').toLocaleLowerCase('fr')
      const codeActuel = String(editingRecord?.code ?? '').toLocaleLowerCase('fr')
      if (companyResources.products.some((article) => (
        String(article.code).toLocaleLowerCase('fr') === code && code !== codeActuel
      ))) {
        notify('Code produit déjà utilisé', 'Le code produit doit rester unique pour toute l’entreprise.', 'error')
        return
      }
    }
    if (config.key === 'stores') {
      const nom = String(enregistrement.name ?? '').trim().toLocaleLowerCase('fr')
      if (resources.stores.some((magasin) => String(magasin.name).trim().toLocaleLowerCase('fr') === nom && magasin.id !== editingRecord?.id)) {
        notify('Nom de magasin déjà utilisé', 'Choisissez un nom distinct pour chaque magasin.', 'error')
        return
      }
    }
    if (editingRecord) {
      updateRecord(config.key, { ...editingRecord, ...enregistrement, id: editingRecord.id, status: typeof enregistrement.status === 'string' ? enregistrement.status : editingRecord.status })
      notify('Modifications enregistrées', 'Les changements restent dans cette session ; le serveur métier n’est pas connecté.', 'success')
    } else {
      const identifiant = `${config.key.toUpperCase().slice(0, 3)}-${Date.now().toString().slice(-5)}`
      addRecord(config.key, { id: identifiant, ...enregistrement, status: typeof enregistrement.status === 'string' && enregistrement.status ? enregistrement.status : config.defaultStatus ?? 'Actif' })
      notify('Entrée ajoutée', 'Cette entrée reste dans cette session ; le serveur métier n’est pas connecté.', 'success')
    }
    setIsModalOpen(false)
    setEditingRecord(null)
  }

  function ouvrirEditor(enregistrement?: EnregistrementDemo) {
    setEditingRecord(enregistrement ?? null)
    setIsModalOpen(true)
  }

  function toggleActif(enregistrement: EnregistrementDemo) {
    if (config.key === 'stores' && enregistrement.status === 'Actif' && rows.filter((article) => article.status === 'Actif').length <= 1) {
      notify('Dernier magasin actif', 'L’entreprise doit conserver au moins un magasin actif.', 'error')
      return
    }
    const statut = enregistrement.status === 'Inactif' ? 'Actif' : 'Inactif'
    updateRecord(config.key, { ...enregistrement, statut })
    notify(statut === 'Inactif' ? 'Entrée désactivée' : 'Entrée réactivée', 'Aucune donnée n’a été supprimée ; cet état reste dans cette session.', 'success')
  }

  const definirStatutFiltrerEtPage = (valeur: string) => {
    setStatusFilter(valeur)
    onStatusChange?.(valeur)
  }

  return (
    <section className={`resource-page ${pageClass}`}>
      <TitrePage
        eyebrow={config.eyebrow}
        title={config.title}
        description={config.description}
        actions={
          <>
            {peutModifierInScope && extraActions}
            <Bouton variant="secondary" icon={<Download />} onClick={exporterCsv}>Exporter CSV</Bouton>
            <Bouton variant="secondary" icon={<Download />} onClick={exporterExcel}>Exporter Excel</Bouton>
            {canAdd && peutModifierInScope && <Bouton icon={<Plus />} onClick={() => ouvrirEditor()}>{config.addLabel}</Bouton>}
          </>
        }
      />
      <div className="resource-toolbar">
        <label className="search-field">
          <Search aria-hidden="true" />
          <span className="sr-only">Rechercher</span>
          <input value={query} onChange={(evenement) => setQuery(evenement.target.value)} placeholder={config.searchPlaceholder} />
          {query && <button type="button" onClick={() => setQuery('')} aria-label="Effacer la recherche">×</button>}
        </label>
        <label className="filter-field">
          <SlidersHorizontal aria-hidden="true" />
          <span className="sr-only">Filtrer par statut</span>
          <select value={actifStatut} onChange={(evenement) => definirStatutFiltrerEtPage(evenement.target.value)}>
            {statutOptions.map((option) => <option key={option}>{option}</option>)}
          </select>
        </label>
        <span className="results-count">{filteredRows.length} résultat{filteredRows.length > 1 ? 's' : ''}</span>
      </div>
      <TableauDonnees
        columns={config.columns}
        rows={filteredRows}
        onEdit={config.editable === false || !peutModifierInScope || !canEdit ? undefined : ouvrirEditor}
        onArchive={config.deactivatable && peutModifierInScope && canEdit ? toggleActif : undefined}
      />
      {isModalOpen && (
        <FenetreModale title={editingRecord ? `Modifier ${config.title.toLocaleLowerCase('fr')}` : config.addLabel} description="Les modifications sont conservées dans cette session." onClose={() => {
          setIsModalOpen(false)
          setEditingRecord(null)
        }}>
          <form className="form-grid" onSubmit={submitEnregistrement}>
            {config.fields.map((champ) => (
              <label className={`form-field ${champ.type === 'textarea' ? 'form-field--full' : ''}`} key={champ.name}>
                <span>{champ.label}{champ.required && <em> *</em>}</span>
                {champ.type === 'select' ? (
                  <select name={champ.name} required={champ.required} defaultValue={String(editingRecord?.[champ.name] ?? '')}>
                    <option value="" disabled>Choisir une option</option>
                    {champ.options?.map((option) => <option key={option}>{option}</option>)}
                  </select>
                ) : champ.type === 'textarea' ? (
                  <textarea name={champ.name} required={champ.required} rows={3} defaultValue={String(editingRecord?.[champ.name] ?? '')} />
                ) : (
                  <input name={champ.name} type={champ.type ?? 'text'} required={champ.required} min={champ.type === 'number' ? 0 : undefined} defaultValue={String(editingRecord?.[champ.name] ?? '')} />
                )}
              </label>
            ))}
            {config.key === 'products' && !editingRecord && (
              <label className="product-store-option">
                <input name="shareWithStores" type="checkbox" />
                <span>
                  <strong>Afficher aussi dans les autres boutiques</strong>
                  <small>Le produit sera visible dans toutes les boutiques actives ; leur stock initial sera à zéro.</small>
                </span>
              </label>
            )}
            <div className="form-actions">
              <Bouton variant="secondary" type="button" onClick={() => {
                setIsModalOpen(false)
                setEditingRecord(null)
              }}>Annuler</Bouton>
              <Bouton type="submit">{editingRecord ? 'Enregistrer' : 'Ajouter'}</Bouton>
            </div>
          </form>
        </FenetreModale>
      )}
    </section>
  )
}
