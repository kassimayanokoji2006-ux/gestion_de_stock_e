import { Download, Plus, Search, SlidersHorizontal } from 'lucide-react'
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { useApp } from '../../contextes/utiliserApplication'
import { TOUS_MAGASINS } from '../../donnees/donneesDemo'
import type { EnregistrementDemo, ConfigurationRessource } from '../../types'
import { telechargerPdf } from '../../utilitaires/exportPdf'
import { telechargerXlsx } from '../../utilitaires/tableur'
import { formaterTelephone } from '../../utilitaires/telephone'
import { Link, useNavigate } from 'react-router-dom'
import Bouton from './Bouton'
import TableauDonnees from './TableauDonnees'
import FenetreModale from './FenetreModale'
import TitrePage from './TitrePage'

type Proprietes = {
  config: ConfigurationRessource
  pageClass?: string
  canAdd?: boolean
  canEdit?: boolean
  renderCards?: (
    rows: EnregistrementDemo[],
    actions: {
      onEdit?: (ligne: EnregistrementDemo) => void
      onView?: (ligne: EnregistrementDemo) => void
      onArchive?: (ligne: EnregistrementDemo) => void
    },
  ) => ReactNode
  filterRows?: (ligne: EnregistrementDemo) => boolean
  selectedStatus?: string
  onStatusChange?: (statut: string) => void
  hideStatusFilter?: boolean
  extraActions?: ReactNode
}

function prefixeCategorie(categorie: string) {
  return categorie.normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleUpperCase('fr')
    .replace(/[^A-Z0-9]/g, '') || 'CAT'
}

function prochainCodeProduit(categorie: string, produits: EnregistrementDemo[]) {
  const base = prefixeCategorie(categorie)
  let prefix = base.slice(0, 3)
  const prefixesCategories = new Set(produits.map((produit) => prefixeCategorie(String(produit.category ?? ''))))
  const collisions = [...prefixesCategories].filter((nom) => nom !== base && nom.slice(0, 3) === prefix)
  if (collisions.length > 0) prefix = base.slice(0, 4)
  const motif = new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}--(\\d+)$`)
  const maximum = produits.reduce((max, produit) => {
    const match = motif.exec(String(produit.code ?? ''))
    return match ? Math.max(max, Number(match[1])) : max
  }, 0)
  return `${prefix}--${String(maximum + 1).padStart(4, '0')}`
}

function champsDetail(enregistrement: EnregistrementDemo, config: ConfigurationRessource) {
  const libelles = new Map(config.columns.map((column) => [column.key, column.label]))
  return Object.keys(enregistrement)
    .filter((key) => key !== 'id' && key !== 'password')
    .map((key) => ({
      key,
      label: libelles.get(key) ?? key
        .replace(/([a-z])([A-Z])/g, '$1 $2')
        .replace(/_/g, ' ')
        .replace(/^./, (letter) => letter.toLocaleUpperCase('fr')),
    }))
}

export default function PageRessource({ config, pageClass = '', canAdd = true, canEdit = true, renderCards, filterRows, selectedStatus, onStatusChange, hideStatusFilter = false, extraActions }: Proprietes) {
  const { resources, companyResources, addRecord, updateRecord, deleteRecord, notify, activeStore, companyName, hasPermission } = useApp()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState(() => config.key === 'stores' ? 'Actif' : 'Tous les statuts')
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingRecord, setEditingRecord] = useState<EnregistrementDemo | null>(null)
  const [categoryDraft, setCategoryDraft] = useState('')
  const [telephoneDraft, setTelephoneDraft] = useState('')
  const [imageDraft, setImageDraft] = useState<File | null>(null)
  const imageDraftUrl = useMemo(() => imageDraft ? URL.createObjectURL(imageDraft) : '', [imageDraft])
  const rows = resources[config.key]
  useEffect(() => {
    return () => {
      if (imageDraftUrl) URL.revokeObjectURL(imageDraftUrl)
    }
  }, [imageDraftUrl])
  const champsFormulaire = config.fields.filter((champ) => !(config.key === 'products' && champ.name === 'code'))
  const peutModifierInScope = (
    (Boolean(activeStore) && activeStore !== TOUS_MAGASINS)
    || config.key === 'stores'
    || config.key === 'suppliers'
    || config.key === 'customers'
    || config.key === 'categories'
  )

  const statutOptions = useMemo(() => [
    'Tous les statuts',
    ...new Set([
      ...(config.key === 'stores' ? ['Actif', 'Inactif'] : []),
      ...rows.map((ligne) => typeof ligne.status === 'string' ? ligne.status : '').filter(Boolean),
    ]),
  ], [config.key, rows])

  const actifStatut = selectedStatus ?? statusFilter
  const filteredRows = useMemo(() => rows.filter((ligne) => {
    const matchesRechercher = Object.values(ligne).some((valeur) => String(valeur).toLocaleLowerCase('fr').includes(query.toLocaleLowerCase('fr')))
    const matchesStatut = actifStatut === 'Tous les statuts' || ligne.status === actifStatut
    const matchesMagasin = activeStore === TOUS_MAGASINS || !ligne.store || typeof ligne.store !== 'string' || ligne.store === activeStore
    return matchesRechercher && matchesStatut && matchesMagasin && (filterRows?.(ligne) ?? true)
  }), [rows, query, actifStatut, activeStore, filterRows])

  const exporterRows = filteredRows.map((ligne) => config.columns.map((colonne) => ligne[colonne.key] ?? ''))
  const exporterPdf = () => {
    const entete = config.columns.map((colonne) => colonne.label)
    telechargerPdf({
      filename: config.key,
      title: config.title,
      companyName,
      subtitle: config.description,
      headers: entete,
      rows: exporterRows,
      metadata: [
        ['Magasin', activeStore || 'Non sélectionné'],
        ['Enregistrements', String(exporterRows.length)],
      ],
    })
    notify('Export PDF terminé', `${exporterRows.length} enregistrement(s) filtré(s) ont été exportés.`, 'success')
  }

  const exporterExcel = () => {
    const entete = config.columns.map((colonne) => colonne.label)
    telechargerXlsx(`${config.key}.xlsx`, entete, exporterRows.map((ligne) => ligne.map(String)))
    notify('Export Excel terminé', 'Le classeur contient les données affichées.', 'info')
  }

  function submitEnregistrement(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault()
    const formulaireDonnees = new FormData(evenement.currentTarget)
    const image = formulaireDonnees.get('image')
    if (image instanceof File && image.size > 5 * 1024 * 1024) {
      notify('Image trop volumineuse', 'La taille maximale de l’image est de 5 Mo.', 'error')
      return
    }
    const champsEnregistrement = Object.fromEntries(champsFormulaire.map((champ) => {
      const valeur = formulaireDonnees.get(champ.name)
      if (champ.type === 'file') {
        // A file input is empty unless the user picks a new file. Keep the
        // current image when editing instead of overwriting it with an empty value.
        return [champ.name, valeur instanceof File && valeur.size > 0
          ? valeur
          : champ.name === 'image' && editingRecord
            ? editingRecord.image ?? ''
            : '']
      }
      const valeurTexte = String(valeur ?? '').trim()
      return [champ.name, champ.type === 'number' && valeurTexte !== '' ? Number(valeurTexte) : valeurTexte]
    }))
    const enregistrement = {
      ...champsEnregistrement,
      ...(config.key === 'products' && !editingRecord
        ? {
            code: prochainCodeProduit(categoryDraft, companyResources.products),
            auto_generate_code: true,
            shareWithStores: formulaireDonnees.get('shareWithStores') === 'on',
          }
        : {}),
    } as Omit<EnregistrementDemo, 'id'>
    if (config.key === 'products') {
      const nom = String(enregistrement.name ?? '').trim().toLocaleLowerCase('fr')
      const existeDeja = companyResources.products.some((produit) => (
        String(produit.name ?? '').trim().toLocaleLowerCase('fr') === nom
        && produit.id !== editingRecord?.id
      ))
      if (existeDeja) {
        notify('Nom de produit déjà utilisé', 'Un produit portant ce nom existe déjà dans le catalogue.', 'error')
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
      notify('Modifications enregistrées', 'Les changements ont été transmis au serveur.', 'success')
    } else {
      const identifiant = `${config.key.toUpperCase().slice(0, 3)}-${String(resources[config.key].length + 1).padStart(5, '0')}`
      addRecord(config.key, { id: identifiant, ...enregistrement, status: typeof enregistrement.status === 'string' && enregistrement.status ? enregistrement.status : config.defaultStatus ?? 'Actif' })
      notify('Entrée ajoutée', 'Cette entrée a été transmise au serveur.', 'success')
    }
    setIsModalOpen(false)
    setEditingRecord(null)
  }

  function ouvrirEditor(enregistrement?: EnregistrementDemo) {
    setImageDraft(null)
    setEditingRecord(enregistrement ?? null)
    setCategoryDraft(String(enregistrement?.category ?? ''))
    const champTelephone = config.fields.find((champ) => champ.type === 'tel')
    setTelephoneDraft(formaterTelephone(champTelephone ? enregistrement?.[champTelephone.name] : ''))
    setIsModalOpen(true)
  }

  function toggleActif(enregistrement: EnregistrementDemo) {
    if (config.key === 'stores' && enregistrement.status === 'Actif' && rows.filter((article) => article.status === 'Actif').length <= 1) {
      notify('Dernier magasin actif', 'L’entreprise doit conserver au moins un magasin actif.', 'error')
      return
    }
    const status = enregistrement.status === 'Inactif' ? 'Actif' : 'Inactif'
    if (config.key === 'stores' && status === 'Inactif') {
      const nom = String(enregistrement.name ?? enregistrement.id)
      if (!window.confirm(`Désactiver le magasin « ${nom} » ? Les données historiques seront conservées.`)) return
    }
    updateRecord(config.key, { ...enregistrement, status })
    if (config.key === 'stores') {
      notify(
        status === 'Inactif' ? 'Magasin désactivé' : 'Magasin réactivé',
        status === 'Inactif'
          ? 'Le magasin n’apparaît plus dans les nouveaux choix. Les données historiques sont conservées.'
          : 'Le magasin est de nouveau disponible.',
        'success',
      )
    } else {
      notify(
        status === 'Inactif' ? 'Entrée désactivée' : 'Entrée réactivée',
        'Les données historiques sont conservées.',
        'success',
      )
    }
  }

  function supprimer(enregistrement: EnregistrementDemo) {
    const nom = String(enregistrement.name ?? enregistrement.id)
    const confirmation = config.key === 'stores'
      ? `Archiver le magasin « ${nom} » ? Tous ses produits doivent être inactifs et avoir un stock nul. L’historique sera conservé.`
      : `Supprimer définitivement « ${nom} » ?`
    if (!window.confirm(confirmation)) return
    void deleteRecord(config.key, enregistrement)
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
            <Bouton variant="secondary" icon={<Download />} onClick={exporterPdf}>Exporter PDF</Bouton>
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
        {!hideStatusFilter && <label className="filter-field">
          <SlidersHorizontal aria-hidden="true" />
          <span className="sr-only">Filtrer par statut</span>
          <select value={actifStatut} onChange={(evenement) => definirStatutFiltrerEtPage(evenement.target.value)}>
            {statutOptions.map((option) => <option key={option}>{option}</option>)}
          </select>
        </label>}
        <span className="results-count">{filteredRows.length} résultat{filteredRows.length > 1 ? 's' : ''}</span>
      </div>
      {renderCards ? renderCards(filteredRows, {
        onEdit: config.editable === false || !peutModifierInScope || !canEdit ? undefined : ouvrirEditor,
        onView: (record) => navigate(`/details/${config.key}/${record.id}`, {
          state: {
            record,
            title: String(record.name ?? record.id),
            description: config.description,
            fields: champsDetail(record, config),
            backTo: `/${config.key}`,
          },
        }),
        onArchive: config.deactivatable && peutModifierInScope && canEdit ? toggleActif : undefined,
      }) : (
        <TableauDonnees
          columns={config.columns}
          rows={filteredRows}
          onView={(record) => navigate(`/details/${config.key}/${record.id}`, {
            state: {
              record,
              title: String(record.name ?? record.id),
              description: config.description,
              fields: champsDetail(record, config),
              backTo: `/${config.key}`,
            },
          })}
          onEdit={config.editable === false || !peutModifierInScope || !canEdit ? undefined : ouvrirEditor}
          onArchive={config.deactivatable && peutModifierInScope && canEdit ? toggleActif : undefined}
          onDelete={config.deletable && peutModifierInScope && canEdit ? supprimer : undefined}
          canDeleteRow={(ligne) => config.key === 'stores' || Number(ligne.productCount ?? 0) === 0}
        />
      )}
      {isModalOpen && (
        <FenetreModale title={editingRecord ? `Modifier ${config.title.toLocaleLowerCase('fr')}` : config.addLabel} description="Les modifications sont conservées dans cette session." onClose={() => {
          setIsModalOpen(false)
          setEditingRecord(null)
        }} className="resource-modal">
          <form className="resource-modal-form" encType="multipart/form-data" onSubmit={submitEnregistrement}>
            <div className="resource-modal-fields">
              <div className="form-grid">
                {champsFormulaire.map((champ) => (
                  <label className={`form-field ${champ.type === 'textarea' ? 'form-field--full' : ''}`} key={champ.name}>
                    <span>{champ.label}{champ.required && <em> *</em>}</span>
                    {champ.type === 'file' ? (
                      <>
                        <input name={champ.name} type="file" accept="image/jpeg,image/png,image/webp" aria-label={editingRecord ? 'Choisir une nouvelle image du produit' : champ.label} onChange={(event) => setImageDraft(event.currentTarget.files?.[0] ?? null)} />
                        {imageDraftUrl ? (
                          <img className="product-image-preview" src={imageDraftUrl} alt={`Aperçu de la nouvelle image${editingRecord ? ` de ${String(editingRecord.name ?? 'ce produit')}` : ''}`} />
                        ) : typeof editingRecord?.image === 'string' && editingRecord.image ? (
                          <img className="product-image-preview" src={editingRecord.image} alt={`Image actuelle de ${String(editingRecord.name ?? 'ce produit')}`} />
                        ) : null}
                        <small>{editingRecord ? 'Choisissez un nouveau fichier pour remplacer l’image actuelle. ' : ''}JPG, PNG ou WebP · 5 Mo maximum. L’image est facultative.</small>
                      </>
                    ) : champ.type === 'select' ? (
                      <select name={champ.name} required={champ.required} defaultValue={String(editingRecord?.[champ.name] ?? '')}>
                        <option value="" disabled>Choisir une option</option>
                        {champ.options?.map((option) => <option key={option}>{option}</option>)}
                      </select>
                    ) : champ.type === 'textarea' ? (
                      <textarea name={champ.name} required={champ.required} rows={3} defaultValue={String(editingRecord?.[champ.name] ?? '')} />
                    ) : champ.type === 'tel' ? (
                      <input
                        name={champ.name}
                        type="tel"
                        inputMode="numeric"
                        autoComplete="tel"
                        placeholder="Saisissez le numéro"
                        maxLength={13}
                        pattern="[0-9]{3} [0-9]{2} [0-9]{3} [0-9]{2}"
                        title="Saisissez 10 chiffres au format 3-2-3-2."
                        required={champ.required}
                        value={telephoneDraft}
                        onChange={(event) => setTelephoneDraft(formaterTelephone(event.target.value))}
                      />
                    ) : config.key === 'products' && champ.name === 'category' ? (
                      <>
                        <select name={champ.name} required={champ.required} value={categoryDraft} onChange={(event) => setCategoryDraft(event.target.value)}>
                          <option value="" disabled>Choisir une catégorie</option>
                          {resources.categories
                            .filter((category) => category.status === 'Actif' || category.name === categoryDraft)
                            .map((category) => <option key={category.id} value={String(category.name)}>{String(category.name)}</option>)}
                        </select>
                        {resources.categories.filter((category) => category.status === 'Actif').length === 0 && (
                          <small>Aucune catégorie active. {hasPermission('Gérer les catégories')
                            ? <><Link to="/categories">Créer une catégorie</Link> avant d’ajouter un produit.</>
                            : 'Demandez à un responsable de créer une catégorie avant d’ajouter un produit.'}</small>
                        )}
                      </>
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
              </div>
            </div>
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
