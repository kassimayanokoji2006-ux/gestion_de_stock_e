import { FileUp } from 'lucide-react'
import { useRef, type ChangeEvent } from 'react'
import Button from '../../components/common/Button'
import ResourcePage from '../../components/common/ResourcePage'
import { useApp } from '../../contexts/useApp'
import { resourceConfigs } from '../../services/resourceConfigs'
import { readSpreadsheet } from '../../utils/spreadsheet'
import type { DemoRecord } from '../../types'
import './Products.css'

export default function Products() {
  const inputRef = useRef<HTMLInputElement>(null)
  const { resources, addRecord, notify } = useApp()

  async function importFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!file) return

    try {
      const { headers, rows } = await readSpreadsheet(file)
      const normalize = (value: string) => value.toLocaleLowerCase('fr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '')
      const positions = headers.map(normalize)
      const getCell = (row: string[], aliases: string[]) => {
        const index = positions.findIndex((header) => aliases.includes(header))
        return index < 0 ? '' : String(row[index] ?? '').trim()
      }
      const existingCodes = new Set(resources.products.map((product) => String(product.code).toLocaleLowerCase('fr')))
      const importedCodes = new Set<string>()
      const accepted: DemoRecord[] = []
      const issues: string[] = []

      rows.forEach((row, rowIndex) => {
        const code = getCell(row, ['code', 'codeproduit', 'sku', 'reference'])
        const name = getCell(row, ['name', 'nom', 'designation', 'produit'])
        const category = getCell(row, ['category', 'categorie']) || 'Non classé'
        const rawStock = getCell(row, ['stock', 'quantite', 'stockinitial'])
        const unit = getCell(row, ['unit', 'unite']) || 'unité'
        const rawPrice = getCell(row, ['price', 'prix', 'prixdetail', 'prixdevente'])
        const stock = Number(rawStock.replace(/\s/g, '').replace(',', '.'))
        const price = Number(rawPrice.replace(/\s/g, '').replace(',', '.'))
        const line = rowIndex + 2
        if (!code || !name || !rawPrice || !Number.isFinite(stock) || stock < 0 || !Number.isFinite(price) || price < 0 || !Number.isInteger(price)) {
          issues.push(`Ligne ${line} : code, désignation, quantité (positive) ou prix entier invalide.`)
          return
        }
        const normalizedCode = code.toLocaleLowerCase('fr')
        if (existingCodes.has(normalizedCode) || importedCodes.has(normalizedCode)) {
          issues.push(`Ligne ${line} : le code « ${code} » existe déjà.`)
          return
        }
        importedCodes.add(normalizedCode)
        accepted.push({ id: `IMP-${code}`, code, name, category, stock, unit, price, status: stock === 0 ? 'Rupture' : 'Actif' })
      })

      if (accepted.length === 0) {
        notify('Import sans résultat', issues[0] ?? 'Aucune ligne de produit exploitable.', 'error')
        return
      }
      accepted.reverse().forEach((product) => addRecord('products', product))
      const issueSummary = issues.length > 0 ? ` ${issues.length} ligne(s) ignorée(s) : ${issues.slice(0, 3).join(' ')}` : ''
      notify('Import de démonstration terminé', `${accepted.length} produit(s) importé(s) localement.${issueSummary}`, issues.length > 0 ? 'info' : 'success')
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Le fichier n’a pas pu être lu.'
      notify('Import impossible', message, 'error')
    }
  }

  return (
    <ResourcePage
      config={resourceConfigs.products}
      pageClass="products-page"
      extraActions={
        <>
          <input ref={inputRef} className="sr-only" type="file" accept=".csv,.xlsx" onChange={importFile} aria-label="Importer des produits depuis un fichier CSV ou Excel" />
          <Button variant="secondary" icon={<FileUp />} onClick={() => inputRef.current?.click()}>Importer CSV / Excel</Button>
        </>
      }
    />
  )
}
