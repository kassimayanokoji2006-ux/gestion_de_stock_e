import { FileUp } from 'lucide-react'
import { useRef, type ChangeEvent } from 'react'
import Bouton from '../../composants/commun/Bouton'
import PageRessource from '../../composants/commun/ResourcePage'
import { useApp } from '../../contextes/utiliserApplication'
import { ressourceConfigs } from '../../services/configurationsRessources'
import { lireSpreadsheet } from '../../utilitaires/tableur'
import type { EnregistrementDemo } from '../../types'
import './Produits.css'

export default function Produits() {
  const entreeRef = useRef<HTMLInputElement>(null)
  const { resources, addRecord, notify } = useApp()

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
      extraActions={
        <>
          <input ref={entreeRef} className="sr-only" type="file" accept=".csv,.xlsx" onChange={importerFichier} aria-label="Importer des produits depuis un fichier CSV ou Excel" />
          <Bouton variant="secondary" icon={<FileUp />} onClick={() => entreeRef.current?.click()}>Importer CSV / Excel</Bouton>
        </>
      }
    />
  )
}
