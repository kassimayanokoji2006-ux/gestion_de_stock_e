import { Archive, Barcode, ChevronLeft, ChevronRight, Eye, FileUp, MapPin, Package, Pencil } from 'lucide-react'
import { useRef, useState, type ChangeEvent } from 'react'
import Bouton from '../../composants/commun/Bouton'
import BadgeStatut from '../../composants/commun/BadgeStatut'
import PageRessource from '../../composants/commun/ResourcePage'
import { useApp } from '../../contextes/utiliserApplication'
import { ressourceConfigs } from '../../services/configurationsRessources'
import { formaterArgent, formaterQuantite } from '../../utilitaires/formatage'
import { lireSpreadsheet } from '../../utilitaires/tableur'
import type { EnregistrementDemo } from '../../types'
import './Produits.css'

type ProprietesCartesProduits = {
  lignes: EnregistrementDemo[]
  onEdit?: (ligne: EnregistrementDemo) => void
  onView?: (ligne: EnregistrementDemo) => void
  onArchive?: (ligne: EnregistrementDemo) => void
}

function CartesProduits({ lignes, onEdit, onView, onArchive }: ProprietesCartesProduits) {
  const [page, setPage] = useState(1)
  const pageSize = 8
  const pageCount = Math.max(1, Math.ceil(lignes.length / pageSize))
  const pageActuelle = Math.min(page, pageCount)
  const produitsVisibles = lignes.slice((pageActuelle - 1) * pageSize, pageActuelle * pageSize)

  if (lignes.length === 0) {
    return (
      <div className="product-card-empty">
        <Package aria-hidden="true" />
        <strong>Aucun produit trouvé</strong>
        <span>Modifiez les filtres ou ajoutez un produit au catalogue.</span>
      </div>
    )
  }

  return (
    <div className="product-card-list">
      <div className="product-card-grid">
        {produitsVisibles.map((produit) => {
          const image = typeof produit.image === 'string' ? produit.image : ''
          const status = String(produit.status ?? 'Actif')
          const nom = String(produit.name ?? produit.id)
          const stock = Number(produit.stock ?? 0)
          const prix = Number(produit.price ?? 0)

          return (
            <article className="product-card" key={produit.id}>
              <div className="product-card-image">
                {image
                  ? <img src={image} alt={`Image de ${nom}`} loading="lazy" />
                  : <Package aria-hidden="true" />}
                <BadgeStatut status={status} />
              </div>
              <div className="product-card-content">
                <div className="product-card-heading">
                  <div>
                    <span className="product-card-category">{String(produit.category ?? 'Non classé')}</span>
                    <h2>{nom}</h2>
                  </div>
                  <strong className="product-card-price">
                    {formaterArgent(prix)}
                  </strong>
                </div>
                <div className="product-card-meta">
                  <span><Barcode aria-hidden="true" />{String(produit.code ?? '—')}</span>
                  <span><MapPin aria-hidden="true" />{String(produit.store ?? 'Tous les magasins')}</span>
                </div>
                <div className={`product-card-stock ${stock <= 0 ? 'product-card-stock--empty' : ''}`}>
                  <span>Stock disponible</span>
                  <strong>{formaterQuantite(stock)} {String(produit.unit ?? 'unité(s)')}</strong>
                </div>
                {(onEdit || onView || onArchive) && (
                  <div className="product-card-actions">
                    {onView && (
                      <Bouton variant="secondary" size="small" icon={<Eye aria-hidden="true" />} onClick={() => onView(produit)}>
                        Voir
                      </Bouton>
                    )}
                    {onEdit && (
                      <Bouton variant="secondary" size="small" icon={<Pencil aria-hidden="true" />} onClick={() => onEdit(produit)}>
                        Modifier
                      </Bouton>
                    )}
                    {onArchive && (
                      <button
                        type="button"
                        className={`product-card-archive ${status === 'Inactif' ? 'product-card-archive--restore' : ''}`}
                        aria-label={`${status === 'Inactif' ? 'Activer' : 'Désactiver'} ${nom}`}
                        onClick={() => onArchive(produit)}
                      >
                        <Archive aria-hidden="true" />
                        {status === 'Inactif' ? 'Activer' : 'Désactiver'}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </article>
          )
        })}
      </div>
      <div className="product-card-pagination">
        <span>{lignes.length} produit(s) · Page {pageActuelle} sur {pageCount}</span>
        <div>
          <button type="button" aria-label="Page précédente" disabled={pageActuelle === 1} onClick={() => setPage((valeur) => Math.max(1, valeur - 1))}>
            <ChevronLeft aria-hidden="true" />
          </button>
          <button type="button" aria-label="Page suivante" disabled={pageActuelle === pageCount} onClick={() => setPage((valeur) => Math.min(pageCount, valeur + 1))}>
            <ChevronRight aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  )
}

export default function Produits() {
  const entreeRef = useRef<HTMLInputElement>(null)
  const { resources, addRecord, notify } = useApp()
  const [vueProduits, setVueProduits] = useState<'Actif' | 'Inactif'>('Actif')

  async function importerFichier(evenement: ChangeEvent<HTMLInputElement>) {
    const fichier = evenement.currentTarget.files?.[0]
    evenement.currentTarget.value = ''
    if (!fichier) return

    try {
      const { headers, rows } = await lireSpreadsheet(fichier)
      const normaliser = (valeur: string) => valeur.toLocaleLowerCase('fr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '')
      const positions = headers.map(normaliser)
      const obtenirCellule = (ligne: string[], aliases: string[]) => {
        const indice = positions.findIndex((entete) => aliases.includes(entete))
        return indice < 0 ? '' : String(ligne[indice] ?? '').trim()
      }
      const existantCodes = new Set(resources.products.map((produit) => String(produit.code).toLocaleLowerCase('fr')))
      const importedCodes = new Set<string>()
      const accepte: EnregistrementDemo[] = []
      const issues: string[] = []

      rows.forEach((ligne, ligneIndice) => {
        const code = obtenirCellule(ligne, ['code', 'codeproduit', 'sku', 'reference'])
        const nom = obtenirCellule(ligne, ['name', 'nom', 'designation', 'produit'])
        const categorie = obtenirCellule(ligne, ['category', 'categorie']) || 'Non classé'
        const brutStock = obtenirCellule(ligne, ['stock', 'quantite', 'stockinitial'])
        const unit = obtenirCellule(ligne, ['unit', 'unite']) || 'unité'
        const brutPrix = obtenirCellule(ligne, ['price', 'prix', 'prixdetail', 'prixdevente'])
        const stock = Number(brutStock.replace(/\s/g, '').replace(',', '.'))
        const prix = Number(brutPrix.replace(/\s/g, '').replace(',', '.'))
        const numeroLigne = ligneIndice + 2
        if (!code || !nom || !brutPrix || !Number.isFinite(stock) || stock < 0 || !Number.isFinite(prix) || prix < 0 || !Number.isInteger(prix)) {
          issues.push(`Ligne ${numeroLigne} : code, désignation, quantité (positive) ou prix entier invalide.`)
          return
        }
        const normalizedCode = code.toLocaleLowerCase('fr')
        if (existantCodes.has(normalizedCode) || importedCodes.has(normalizedCode)) {
          issues.push(`Ligne ${numeroLigne} : le code « ${code} » existe déjà.`)
          return
        }
        importedCodes.add(normalizedCode)
        accepte.push({ id: `IMP-${code}`, code, nom, categorie, stock, unit, prix, status: stock === 0 ? 'Rupture' : 'Actif' })
      })

      if (accepte.length === 0) {
        notify('Import sans résultat', issues[0] ?? 'Aucune ligne de produit exploitable.', 'error')
        return
      }
      accepte.reverse().forEach((produit) => addRecord('products', produit))
      const problemeSummary = issues.length > 0 ? ` ${issues.length} ligne(s) ignorée(s) : ${issues.slice(0, 3).join(' ')}` : ''
      notify('Import terminé', `${accepte.length} produit(s) importé(s) dans cette session.${problemeSummary}`, issues.length > 0 ? 'info' : 'success')
    } catch (erreur) {
      const message = erreur instanceof Error ? erreur.message : 'Le fichier n’a pas pu être lu.'
      notify('Import impossible', message, 'error')
    }
  }

  return (
    <PageRessource
      config={ressourceConfigs.products}
      pageClass="products-page"
      hideStatusFilter
      filterRows={(produit) => vueProduits === 'Inactif' ? produit.status === 'Inactif' : produit.status !== 'Inactif'}
      renderCards={(lignes, actions) => (
        <CartesProduits lignes={lignes} onEdit={actions.onEdit} onView={actions.onView} onArchive={actions.onArchive} />
      )}
      extraActions={
        <>
          <div className="product-visibility-tabs" role="group" aria-label="Afficher les produits">
            <button type="button" aria-pressed={vueProduits === 'Actif'} onClick={() => setVueProduits('Actif')}>Produits actifs</button>
            <button type="button" aria-pressed={vueProduits === 'Inactif'} onClick={() => setVueProduits('Inactif')}>Produits désactivés</button>
          </div>
          <input ref={entreeRef} className="sr-only" type="file" accept=".csv,.xlsx" onChange={importerFichier} aria-label="Importer des produits depuis un fichier CSV ou Excel" />
          <Bouton variant="secondary" icon={<FileUp />} onClick={() => entreeRef.current?.click()}>Importer CSV / Excel</Bouton>
        </>
      }
    />
  )
}
