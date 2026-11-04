import { CheckCheck } from 'lucide-react'
import { useMemo, useState } from 'react'
import ResourcePage from '../../components/common/ResourcePage'
import Button from '../../components/common/Button'
import { useApp } from '../../contexts/useApp'
import type { DemoRecord, ResourceConfig } from '../../types'
import './Notifications.css'

const config: ResourceConfig = {
  key: 'notifications',
  title: 'Notifications & alertes',
  eyebrow: 'À surveiller',
  description: 'Alertes de stock, échéances de crédit et anomalies à traiter.',
  addLabel: 'Nouvelle alerte',
  searchPlaceholder: 'Rechercher une alerte…',
  columns: [
    { key: 'title', label: 'Alerte' },
    { key: 'detail', label: 'Détail' },
    { key: 'date', label: 'Date' },
    { key: 'status', label: 'État' },
  ],
  fields: [
    { name: 'title', label: 'Titre', required: true },
    { name: 'detail', label: 'Détail', required: true },
    { name: 'date', label: 'Date', required: true },
  ],
}

export default function Notifications() {
  const { resources, updateRecord, notify } = useApp()
  const [filter, setFilter] = useState('Toutes')
  const [statusFilter, setStatusFilter] = useState('Tous les statuts')
  const unreadCount = useMemo(() => resources.notifications.filter((item) => item.status === 'Non lue').length, [resources.notifications])

  function markAllRead() {
    resources.notifications.filter((item) => item.status === 'Non lue').forEach((item) => {
      updateRecord('notifications', { ...item, status: 'Lue' } as DemoRecord)
    })
    notify('Alertes mises à jour', 'Le statut a été modifié dans la démonstration locale uniquement.', 'success')
  }

  return (
    <div className="notifications-page">
      <div className="notifications-toolbar">
        <div className="notification-filters" role="group" aria-label="Filtrer les notifications">
          {['Toutes', 'Non lues', 'Lues'].map((option) => (
            <button
              type="button"
              className={filter === option ? 'notification-filter--active' : ''}
              key={option}
              onClick={() => {
                setFilter(option)
                setStatusFilter(option === 'Toutes' ? 'Tous les statuts' : option === 'Non lues' ? 'Non lue' : 'Lue')
              }}
            >{option}</button>
          ))}
        </div>
        <Button variant="secondary" icon={<CheckCheck />} onClick={markAllRead} disabled={unreadCount === 0}>Tout marquer comme lu</Button>
      </div>
      <ResourcePage
        config={{ ...config, description: `${unreadCount} alerte(s) non lue(s) · ${config.description}` }}
        pageClass="notifications-resource"
        selectedStatus={statusFilter}
        onStatusChange={(value) => {
          setStatusFilter(value)
          setFilter(value === 'Tous les statuts' ? 'Toutes' : value === 'Non lue' ? 'Non lues' : 'Lues')
        }}
      />
      {filter !== 'Toutes' && <p className="notification-filter-note">Filtre sélectionné : {filter.toLocaleLowerCase('fr')}. Utilisez « Tous les statuts » dans la liste pour affiner les résultats.</p>}
    </div>
  )
}
