import { useCallback, useEffect, useMemo, useState } from 'react'
import { Check, RefreshCw } from 'lucide-react'
import Bouton from '../../composants/commun/Bouton'
import { useNavigate } from 'react-router-dom'
import TitrePage from '../../composants/commun/TitrePage'
import { useApp } from '../../contextes/utiliserApplication'
import { apiClient } from '../../services/api'
import axios from 'axios'
import './AffectationsProduits.css'

type Emplacement = { id: number; type: 'store' | 'central'; name: string }
type StockEmplacement = Emplacement & { assigned: boolean; stock: string }
type Produit = {
  id: number
  code: string
  name: string
  category: string
  unit: string
  locations: StockEmplacement[]
}
type DonneesDisponibilite = { locations: Emplacement[]; products: Produit[] }
type ChangementAffectation = { product: Produit; location: StockEmplacement; assigned: boolean }

export default function AffectationsProduits() {
  const { notify } = useApp()
  const navigate = useNavigate()
  const [data, setData] = useState<DonneesDisponibilite>({ locations: [], products: [] })
  const [search, setSearch] = useState('')
  const [locationFilter, setLocationFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const emplacementsMagasins = useMemo(() => data.locations.filter((location) => location.type === 'store'), [data.locations])

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const response = await apiClient.get<DonneesDisponibilite>('/product-availability/')
      setData(response.data)
    } catch (caught) {
      if (axios.isAxiosError(caught) && (caught.response?.status === 404 || caught.response?.status === 500)) {
        try {
          const [productsResponse, storesResponse, stocksResponse] = await Promise.all([
            apiClient.get<Array<{ id: number; code: string; name: string; category_name?: string; unit?: string }>>('/products/'),
            apiClient.get<Array<{ id: number; name: string; status: string }>>('/stores/'),
            apiClient.get<Array<{ store: number; product: number; on_hand_quantity: string; is_active?: boolean }>>('/store-products/'),
          ])
          const locations: Emplacement[] = storesResponse.data
            .filter((store) => store.status === 'active')
            .map((store) => ({ id: store.id, type: 'store', name: store.name }))
          const products: Produit[] = productsResponse.data.map((product) => ({
            id: product.id,
            code: product.code,
            name: product.name,
            category: product.category_name || '',
            unit: product.unit || 'unité',
            locations: locations.map((location) => {
              const stock = stocksResponse.data.find((row) => row.store === location.id && row.product === product.id)
              return {
                ...location,
                assigned: stock ? stock.is_active !== false : false,
                stock: stock ? String(stock.on_hand_quantity) : '0',
              }
            }),
          }))
          setData({ locations, products })
          setError('')
        } catch {
          setError('Impossible de charger les affectations avec les API disponibles.')
        }
      } else if (axios.isAxiosError(caught)) {
        const status = caught.response?.status
        const detail = (caught.response?.data as { detail?: string } | undefined)?.detail
        setError(detail || (status === 403
          ? 'Permission refusée : votre compte ne peut pas consulter les affectations.'
          : status === 401
            ? 'Votre session a expiré. Reconnectez-vous.'
            : `Impossible de charger les affectations (HTTP ${status ?? 'réseau'}).`))
      } else {
        setError('Impossible de charger les affectations. Vérifiez vos droits et réessayez.')
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void Promise.resolve().then(load) }, [load])

  const products = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('fr')
    return data.products.filter((product) => {
      const matchesSearch = !query || [product.code, product.name, product.category]
        .some((value) => value.toLocaleLowerCase('fr').includes(query))
      const location = product.locations.find((row) => `${row.type}:${row.id}` === locationFilter)
      return matchesSearch && (!locationFilter || Boolean(location?.assigned))
    })
  }, [data.products, locationFilter, search])

  async function saveAssignments(targets: ChangementAffectation[]) {
    const changes = targets.filter(({ location, assigned }) => location.assigned !== assigned)
    if (!changes.length) return
    if (changes.some(({ location, assigned }) => !assigned && Number(location.stock) > 0)) {
      notify('Stock encore présent', 'Videz le stock avant de retirer l’affectation de cet emplacement.', 'error')
      return
    }
    setSaving(true)
    try {
      await Promise.all(changes.map(({ product, location, assigned }) => apiClient.put('/product-availability/', {
        product: product.id,
        location_type: location.type,
        location_id: location.id,
        assigned,
      })))
      await load()
      notify('Affectations mises à jour', 'Les emplacements sélectionnés ont été enregistrés.', 'success')
    } catch {
      await load()
      notify('Modification refusée', 'Une affectation n’a pas pu être enregistrée. Vérifiez le stock et vos autorisations.', 'error')
    } finally {
      setSaving(false)
    }
  }

  function changeAssignments(product: Produit, targets: Array<{ location: StockEmplacement; assigned: boolean }>) {
    void saveAssignments(targets.map((target) => ({ product, ...target })))
  }

  return (
    <div className="availability-page">
      <TitrePage
        eyebrow="Gestion des stocks"
        title="Affectation des produits"
        description="Choisissez où chaque produit reste visible, y compris lorsque son stock est nul."
        actions={<Bouton variant="secondary" icon={<RefreshCw />} disabled={loading} onClick={() => void load()}>{loading ? 'Actualisation…' : 'Actualiser'}</Bouton>}
      />
      {error && <p className="availability-error" role="alert">{error}</p>}
      <section className="availability-toolbar" aria-label="Filtres des produits">
        <label><span>Recherche</span><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Référence, produit ou catégorie" /></label>
        <label><span>Emplacement affecté</span><select value={locationFilter} onChange={(event) => setLocationFilter(event.target.value)}><option value="">Tous les emplacements</option>{emplacementsMagasins.map((location) => <option key={`${location.type}-${location.id}`} value={`${location.type}:${location.id}`}>{location.name}</option>)}</select></label>
        <span className="availability-count">{products.length} produit(s)</span>
      </section>
      <section className="availability-table-panel">
        {loading && data.products.length === 0 ? <p className="availability-empty">Chargement des produits et des stocks…</p> : products.length === 0 ? <p className="availability-empty">Aucun produit ne correspond à ces filtres.</p> : (
          <div className="availability-table-scroll"><table className="availability-table">
            <thead><tr>
              <th scope="col">Référence / produit</th>
              <th scope="col">Catégorie</th>
              <th scope="col">Stock total</th>
              {emplacementsMagasins.map((location) => {
                const hasPending = saving
                return <th scope="col" key={`${location.type}-${location.id}`}>
                  <span>{location.name}</span>
                  <button
                    type="button"
                    className="availability-assign-all"
                    disabled={hasPending || products.length === 0}
                    title={`Affecter tous les produits filtrés à ${location.name}`}
                    onClick={() => void saveAssignments(products.flatMap((product) => {
                      const stock = product.locations.find((row) => row.type === location.type && row.id === location.id)
                      return stock ? [{ product, location: stock, assigned: true }] : []
                    }))}
                  >Tout affecter</button>
                </th>
              })}
              <th scope="col">Action rapide</th>
            </tr></thead>
            <tbody>{products.map((product) => {
              const total = product.locations.reduce((sum, location) => sum + Number(location.stock || 0), 0)
              return <tr key={product.id}>
                <th scope="row"><strong>{product.name}</strong><small>{product.code}</small></th>
                <td>{product.category || 'Non classé'}</td>
                <td className="availability-total">{total.toLocaleString('fr-FR')} {product.unit}</td>
                {emplacementsMagasins.map((location) => {
                  const stock = product.locations.find((row) => row.type === location.type && row.id === location.id)
                  if (!stock) return <td key={`${location.type}-${location.id}`}><span className="availability-hidden">Non accessible</span></td>
                  return <td className="availability-location-cell" key={`${location.type}-${location.id}`}>
                    <label className="availability-check">
                      <input
                        type="checkbox"
                        checked={stock.assigned}
                        disabled={saving || (stock.assigned && Number(stock.stock) > 0)}
                        onChange={(event) => void changeAssignments(product, [{ location: stock, assigned: event.target.checked }])}
                        aria-label={`${stock.assigned ? 'Retirer' : 'Affecter'} ${product.name} à ${location.name}`}
                      />
                      <span>{Number(stock.stock).toLocaleString('fr-FR')} {product.unit}</span>
                    </label>
                  </td>
                })}
                <td><div className="availability-row-actions">
                  <button type="button" onClick={() => navigate(`/details/availability/${product.id}`, {
                    state: {
                      record: product,
                      title: product.name,
                      description: 'Détail du produit et de ses affectations.',
                      fields: [
                        { key: 'code', label: 'Référence' }, { key: 'category', label: 'Catégorie' }, { key: 'unit', label: 'Unité' },
                        { key: 'locations', label: 'Affectations et stocks' },
                      ],
                      backTo: '/stock?section=affectations',
                    },
                  })}>Voir</button>
                  <button type="button" disabled={saving} onClick={() => changeAssignments(product, product.locations.filter((location) => location.type === 'store').map((location) => ({ location, assigned: true })))}><Check aria-hidden="true" />Tous</button>
                  <button type="button" disabled={saving} onClick={() => changeAssignments(product, product.locations.filter((location) => location.type === 'store' && Number(location.stock) === 0).map((location) => ({ location, assigned: false })))}>Retirer à zéro</button>
                </div></td>
              </tr>
            })}</tbody>
          </table></div>
        )}
      </section>
    </div>
  )
}
