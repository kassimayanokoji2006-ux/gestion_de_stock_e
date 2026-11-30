import { RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import Bouton from '../../composants/commun/Bouton'
import { useApp } from '../../contextes/utiliserApplication'
import { apiClient } from '../../services/api'
import { formaterQuantite } from '../../utilitaires/formatage'

type TransfertDepot = {
  id: number
  transfer_number: string
  status: 'in_transit' | 'received'
  destination_store: number
  items: Array<{
    id: number
    product_name: string
    unit: string
    quantity_sent: string
  }>
}

export default function ReceptionsTransfertsDepot({ storeId }: { storeId: number }) {
  const { notify, refreshData } = useApp()
  const [transfers, setTransfers] = useState<TransfertDepot[]>([])
  const [loading, setLoading] = useState(true)
  const [savingId, setSavingId] = useState<number | null>(null)
  const [error, setError] = useState('')

  const charger = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const response = await apiClient.get<TransfertDepot[]>('/central-transfers/', {
        params: { store: storeId },
      })
      setTransfers(response.data.filter((transfer) => (
        transfer.status === 'in_transit' && Number(transfer.destination_store) === storeId
      )))
    } catch {
      setError('Impossible de charger les transferts du dépôt. Réessaie ou vérifie tes autorisations.')
    } finally {
      setLoading(false)
    }
  }, [storeId])

  useEffect(() => {
    let active = true
    Promise.resolve().then(() => active && charger())
    return () => { active = false }
  }, [charger])

  async function confirmer(transfert: TransfertDepot) {
    setSavingId(transfert.id)
    try {
      await apiClient.post(`/central-transfers/${transfert.id}/receive/`)
      setTransfers((current) => current.filter((row) => row.id !== transfert.id))
      const actualisationReussie = await refreshData()
      notify(
        actualisationReussie ? 'Réception confirmée' : 'Réception enregistrée',
        actualisationReussie
          ? `${transfert.transfer_number} a été ajouté au stock de cette boutique.`
          : `${transfert.transfer_number} est réceptionné, mais le stock affiché n’a pas pu être actualisé.`,
        actualisationReussie ? 'success' : 'error',
      )
    } catch {
      notify('Réception impossible', 'Vérifie que les marchandises sont encore en transit et que ton compte peut les réceptionner.', 'error')
    } finally {
      setSavingId(null)
    }
  }

  return (
    <section className="transfer-inbox" aria-label="Réceptions des transferts du dépôt central">
      <div>
        <strong>Réceptions du dépôt central</strong>
        <span>Confirme ici les marchandises arrivées dans cette boutique.</span>
      </div>
      {loading && <p className="central-empty" role="status">Chargement des transferts à réceptionner…</p>}
      {error && <p className="central-error" role="alert">{error}</p>}
      {!loading && !error && transfers.length === 0 && (
        <p className="central-empty">Aucun transfert du dépôt central en attente pour cette boutique.</p>
      )}
      {!loading && transfers.map((transfert) => (
        <div className="transfer-inbox-row" key={transfert.id}>
          <span>
            <b>{transfert.transfer_number}</b>
            <small>{transfert.items.map((item) => `${item.product_name} · ${formaterQuantite(item.quantity_sent)} ${item.unit}`).join(' — ')}</small>
          </span>
          <Bouton size="small" disabled={savingId !== null} onClick={() => void confirmer(transfert)}>
            {savingId === transfert.id ? 'Réception…' : 'Confirmer la réception'}
          </Bouton>
        </div>
      ))}
      {!loading && <Bouton variant="secondary" size="small" icon={<RefreshCw />} onClick={() => void charger()}>Actualiser</Bouton>}
    </section>
  )
}
