import { Archive, ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Eye, Pencil, Trash2, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { EnregistrementDemo, ColonneRessource } from '../../types'
import { estColonneTelephone, formaterTelephone } from '../../utilitaires/telephone'
import { formaterArgent, formaterQuantite } from '../../utilitaires/formatage'
import BadgeStatut from './BadgeStatut'

type Proprietes = {
  columns: ColonneRessource[]
  rows: EnregistrementDemo[]
  emptyTitle?: string
  emptyDescription?: string
  onEdit?: (ligne: EnregistrementDemo) => void
  onView?: (ligne: EnregistrementDemo) => void
  onArchive?: (ligne: EnregistrementDemo) => void
  onDelete?: (ligne: EnregistrementDemo) => void
  canEditRow?: (ligne: EnregistrementDemo) => boolean
  canArchiveRow?: (ligne: EnregistrementDemo) => boolean
  canDeleteRow?: (ligne: EnregistrementDemo) => boolean
}

function formaterCellule(cle: string, valeur: string | number | boolean | File | undefined) {
  if (valeur === undefined || valeur === '') return '—'
  if (valeur instanceof File) return valeur.name
  if (estColonneTelephone(cle)) return formaterTelephone(valeur) || '—'
  if (cle === 'image' && typeof valeur === 'string') {
    return <img className="product-image-thumbnail" src={valeur} alt="" loading="lazy" />
  }
  if ([
    'amount', 'total', 'balance', 'paid', 'price', 'purchaseCost', 'stockValue', 'creditLimit',
    'discountAmount', 'subtotal', 'taxAmount', 'totalAmount', 'revenue', 'profit', 'expenses',
    'purchases', 'openingAmount', 'expectedAmount', 'countedAmount', 'varianceAmount',
    'retail_price', 'wholesale_price', 'unit_price', 'unit_cost', 'average_cost', 'line_total',
    'discount_amount', 'tax_amount', 'total_amount', 'amount_received', 'change_amount',
    'credit_limit', 'shipping_cost', 'opening_amount', 'expected_amount', 'counted_amount',
    'variance_amount',
  ].includes(cle)) return typeof valeur === 'boolean' ? '—' : formaterArgent(valeur)
  if ([
    'quantity', 'stock', 'on_hand_quantity', 'quantity_delta', 'reorder_level',
    'opening_quantity', 'counted_quantity', 'difference_quantity', 'quantity_sent',
    'quantity_received', 'expected_quantity', 'counted_quantity',
  ].includes(cle)) return typeof valeur === 'boolean' ? '—' : formaterQuantite(valeur)
  if (cle === 'status' && typeof valeur === 'string') return <BadgeStatut status={valeur} />
  return String(valeur)
}

export default function TableauDonnees({ columns, rows, emptyTitle = 'Aucun résultat', emptyDescription = 'Modifiez les filtres ou créez une nouvelle entrée.', onEdit, onView, onArchive, onDelete, canEditRow, canArchiveRow, canDeleteRow }: Proprietes) {
  const rowsCle = rows.map((ligne) => ligne.id).join('|')
  const [sortKey, setSortKey] = useState('')
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc')
  const [page, setPage] = useState(1)
  const [selection, setSelection] = useState<{ rowsKey: string; ids: string[] }>(() => ({ rowsKey: rowsCle, ids: [] }))
  const pageSelectionRef = useRef<HTMLInputElement>(null)
  const pageTaille = 7

  if (selection.rowsKey !== rowsCle) setSelection({ rowsKey: rowsCle, ids: [] })
  const selectionne = selection.rowsKey === rowsCle ? selection.ids : []

  const sortedRows = useMemo(() => {
    if (!sortKey) return rows
    return [...rows].sort((a, b) => {
      const gauche = a[sortKey]
      const droite = b[sortKey]
      const comparer = typeof gauche === 'number' && typeof droite === 'number'
        ? gauche - droite
        : String(gauche ?? '').localeCompare(String(droite ?? ''), 'fr', { numeric: true, sensitivity: 'base' })
      return sortDirection === 'asc' ? comparer : -comparer
    })
  }, [rows, sortKey, sortDirection])

  const pageCompte = Math.max(1, Math.ceil(sortedRows.length / pageTaille))
  const actuelPage = Math.min(page, pageCompte)
  const visibleRows = sortedRows.slice((actuelPage - 1) * pageTaille, actuelPage * pageTaille)
  const selectionneLorsDePage = visibleRows.filter((ligne) => selectionne.includes(ligne.id)).length
  const tousVisibleSelectionne = visibleRows.length > 0 && selectionneLorsDePage === visibleRows.length

  useEffect(() => {
    if (pageSelectionRef.current) {
      pageSelectionRef.current.indeterminate = selectionneLorsDePage > 0 && !tousVisibleSelectionne
    }
  }, [tousVisibleSelectionne, selectionneLorsDePage])

  function toggleTrier(cle: string) {
    if (sortKey === cle) setSortDirection((direction) => direction === 'asc' ? 'desc' : 'asc')
    else {
      setSortKey(cle)
      setSortDirection('asc')
    }
    setPage(1)
  }

  function toggleLigne(identifiant: string) {
    setSelection((actuel) => {
      const actuelSelection = actuel.rowsKey === rowsCle ? actuel.ids : []
      const ids = actuelSelection.includes(identifiant)
        ? actuelSelection.filter((valeur) => valeur !== identifiant)
        : [...actuelSelection, identifiant]
      return { rowsKey: rowsCle, ids }
    })
  }

  function togglePage() {
    const pageIds = visibleRows.map((ligne) => ligne.id)
    const tousSelectionne = pageIds.every((identifiant) => selectionne.includes(identifiant))
    setSelection((actuel) => {
      const actuelSelection = actuel.rowsKey === rowsCle ? actuel.ids : []
      const ids = tousSelectionne
        ? actuelSelection.filter((identifiant) => !pageIds.includes(identifiant))
        : [...new Set([...actuelSelection, ...pageIds])]
      return { rowsKey: rowsCle, ids }
    })
  }

  return (
    <div className="data-table-shell">
      <div className="data-table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th className="selection-cell" scope="col">
                <input
                  ref={pageSelectionRef}
                  type="checkbox"
                  aria-label="Sélectionner toutes les lignes de cette page"
                  checked={tousVisibleSelectionne}
                  onChange={togglePage}
                />
              </th>
              {columns.map((colonne) => (
                <th key={colonne.key} scope="col" aria-sort={sortKey === colonne.key ? sortDirection === 'asc' ? 'ascending' : 'descending' : 'none'}>
                  <button
                    type="button"
                    className="sort-button"
                    aria-label={sortKey === colonne.key
                      ? `${colonne.label}, tri ${sortDirection === 'asc' ? 'croissant' : 'décroissant'}`
                      : `Trier par ${colonne.label}`}
                    onClick={() => toggleTrier(colonne.key)}
                  >
                    {colonne.label}
                    {sortKey === colonne.key
                      ? sortDirection === 'asc' ? <ArrowUp /> : <ArrowDown />
                      : <ArrowUpDown />}
                  </button>
                </th>
              ))}
              {(onEdit || onView || onArchive || onDelete) && <th className="table-actions-heading" scope="col">Actions</th>}
            </tr>
          </thead>
          <tbody>
            {visibleRows.map((ligne) => (
              <tr key={ligne.id} className={selectionne.includes(ligne.id) ? 'table-row--selected' : ''}>
                <td className="selection-cell"><input type="checkbox" aria-label={`Sélectionner ${String(ligne.name ?? ligne.id)}`} checked={selectionne.includes(ligne.id)} onChange={() => toggleLigne(ligne.id)} /></td>
                {columns.map((colonne, indice) => (
                  <td key={colonne.key} className={indice === 0 ? 'primary-cell' : ''}>
                    {formaterCellule(colonne.key, ligne[colonne.key])}
                  </td>
                ))}
                {(onEdit || onView || onArchive || onDelete) && <td className="table-actions-cell">
                  {onEdit && (canEditRow?.(ligne) ?? true) && <button type="button" className="table-row-action" aria-label={`Modifier ${String(ligne.name ?? ligne.id)}`} onClick={() => onEdit(ligne)}><Pencil /></button>}
                  {onView && <button type="button" className="table-row-action" aria-label={`Voir le détail de ${String(ligne.name ?? ligne.id)}`} onClick={() => onView(ligne)}><Eye /></button>}
                  {onArchive && (canArchiveRow?.(ligne) ?? true) && <button type="button" className="table-row-action" aria-label={`${ligne.status === 'Inactif' ? 'Réactiver' : 'Désactiver'} ${String(ligne.name ?? ligne.id)}`} onClick={() => onArchive(ligne)}><Archive /></button>}
                  {onDelete && (canDeleteRow?.(ligne) ?? true) && <button type="button" className="table-row-action" aria-label={`Supprimer ${String(ligne.name ?? ligne.id)}`} onClick={() => onDelete(ligne)}><Trash2 /></button>}
                </td>}
              </tr>
            ))}
            {visibleRows.length === 0 && (
              <tr><td className="table-empty-cell" colSpan={columns.length + 1 + (onEdit || onView || onArchive || onDelete ? 1 : 0)}>
                <strong>{emptyTitle}</strong>
                <span>{emptyDescription}</span>
              </td></tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="table-footer">
        <div className="table-footer-selection">
          <span aria-live="polite">{selectionne.length > 0 ? `${selectionne.length} ligne(s) sélectionnée(s)` : `${rows.length} résultat(s)`}</span>
          {selectionne.length > 0 && (
            <button type="button" className="table-clear-selection" onClick={() => setSelection({ rowsKey: rowsCle, ids: [] })}>
              <X aria-hidden="true" />
              Désélectionner
            </button>
          )}
        </div>
        <div className="pagination">
          <span>Page {actuelPage} sur {pageCompte}</span>
          <button type="button" aria-label="Page précédente" disabled={actuelPage <= 1} onClick={() => setPage(actuelPage - 1)}><ChevronLeft /></button>
          <button type="button" aria-label="Page suivante" disabled={actuelPage >= pageCompte} onClick={() => setPage(actuelPage + 1)}><ChevronRight /></button>
        </div>
      </div>
    </div>
  )
}
