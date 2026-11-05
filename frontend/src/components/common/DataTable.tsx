import { Archive, ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Pencil } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { DemoRecord, ResourceColumn } from '../../types'
import StatusBadge from './StatusBadge'

type Props = {
  columns: ResourceColumn[]
  rows: DemoRecord[]
  emptyTitle?: string
  emptyDescription?: string
  onEdit?: (row: DemoRecord) => void
  onArchive?: (row: DemoRecord) => void
  canEditRow?: (row: DemoRecord) => boolean
  canArchiveRow?: (row: DemoRecord) => boolean
}

function formatCell(key: string, value: string | number | boolean | undefined) {
  if (value === undefined || value === '') return '—'
  if (['amount', 'total', 'balance', 'paid', 'price', 'purchaseCost', 'creditLimit'].includes(key)) {
    const amount = typeof value === 'number' ? value : Number(value)
    if (Number.isFinite(amount)) return `${new Intl.NumberFormat('fr-FR').format(amount)} Ar`
  }
  if (key === 'status' && typeof value === 'string') return <StatusBadge status={value} />
  return String(value)
}

export default function DataTable({ columns, rows, emptyTitle = 'Aucun résultat', emptyDescription = 'Modifiez les filtres ou créez une nouvelle entrée.', onEdit, onArchive, canEditRow, canArchiveRow }: Props) {
  const [sortKey, setSortKey] = useState('')
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<string[]>([])
  const pageSize = 7

  const sortedRows = useMemo(() => {
    if (!sortKey) return rows
    return [...rows].sort((a, b) => {
      const left = a[sortKey]
      const right = b[sortKey]
      const compare = typeof left === 'number' && typeof right === 'number'
        ? left - right
        : String(left ?? '').localeCompare(String(right ?? ''), 'fr', { numeric: true, sensitivity: 'base' })
      return sortDirection === 'asc' ? compare : -compare
    })
  }, [rows, sortKey, sortDirection])

  const pageCount = Math.max(1, Math.ceil(sortedRows.length / pageSize))
  const currentPage = Math.min(page, pageCount)
  const visibleRows = sortedRows.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  function toggleSort(key: string) {
    if (sortKey === key) setSortDirection((direction) => direction === 'asc' ? 'desc' : 'asc')
    else {
      setSortKey(key)
      setSortDirection('asc')
    }
    setPage(1)
  }

  function toggleRow(id: string) {
    setSelected((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id])
  }

  function togglePage() {
    const pageIds = visibleRows.map((row) => row.id)
    const allSelected = pageIds.every((id) => selected.includes(id))
    setSelected((current) => allSelected
      ? current.filter((id) => !pageIds.includes(id))
      : [...new Set([...current, ...pageIds])])
  }

  return (
    <div className="data-table-shell">
      <div className="data-table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th className="selection-cell"><input type="checkbox" aria-label="Sélectionner cette page" checked={visibleRows.length > 0 && visibleRows.every((row) => selected.includes(row.id))} onChange={togglePage} /></th>
              {columns.map((column) => (
                <th key={column.key}>
                  <button type="button" className="sort-button" onClick={() => toggleSort(column.key)}>
                    {column.label}
                    {sortKey === column.key
                      ? sortDirection === 'asc' ? <ArrowUp /> : <ArrowDown />
                      : <ArrowUpDown />}
                  </button>
                </th>
              ))}
              {(onEdit || onArchive) && <th className="table-actions-heading">Actions</th>}
            </tr>
          </thead>
          <tbody>
            {visibleRows.map((row) => (
              <tr key={row.id} className={selected.includes(row.id) ? 'table-row--selected' : ''}>
                <td className="selection-cell"><input type="checkbox" aria-label={`Sélectionner ${String(row.name ?? row.id)}`} checked={selected.includes(row.id)} onChange={() => toggleRow(row.id)} /></td>
                {columns.map((column, index) => (
                  <td key={column.key} className={index === 0 ? 'primary-cell' : ''}>
                    {formatCell(column.key, row[column.key])}
                  </td>
                ))}
                {(onEdit || onArchive) && <td className="table-actions-cell">
                  {onEdit && (canEditRow?.(row) ?? true) && <button type="button" className="table-row-action" aria-label={`Modifier ${String(row.name ?? row.id)}`} onClick={() => onEdit(row)}><Pencil /></button>}
                  {onArchive && (canArchiveRow?.(row) ?? true) && <button type="button" className="table-row-action" aria-label={`${row.status === 'Inactif' ? 'Réactiver' : 'Désactiver'} ${String(row.name ?? row.id)}`} onClick={() => onArchive(row)}><Archive /></button>}
                </td>}
              </tr>
            ))}
            {visibleRows.length === 0 && (
              <tr><td className="table-empty-cell" colSpan={columns.length + 1 + (onEdit || onArchive ? 1 : 0)}>
                <strong>{emptyTitle}</strong>
                <span>{emptyDescription}</span>
              </td></tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="table-footer">
        <span>{selected.length > 0 ? `${selected.length} ligne(s) sélectionnée(s)` : `${rows.length} résultat(s)`}</span>
        <div className="pagination">
          <span>Page {currentPage} sur {pageCount}</span>
          <button type="button" aria-label="Page précédente" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}><ChevronLeft /></button>
          <button type="button" aria-label="Page suivante" disabled={currentPage >= pageCount} onClick={() => setPage(currentPage + 1)}><ChevronRight /></button>
        </div>
      </div>
    </div>
  )
}
