import { CheckCheck } from 'lucide-react'
import { useMemo, useState } from 'react'
import PageRessource from '../../composants/commun/ResourcePage'
import Bouton from '../../composants/commun/Bouton'
import { useApp } from '../../contextes/utiliserApplication'
import type { EnregistrementDemo, ConfigurationRessource } from '../../types'
import './Notifications.css'

const configuration: ConfigurationRessource = {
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
  const nonLueCompte = useMemo(() => resources.notifications.filter((article) => article.status === 'Non lue').length, [resources.notifications])

  function marquerTousLire() {
    resources.notifications.filter((article) => article.status === 'Non lue').forEach((article) => {
      updateRecord('notifications', { ...article, status: 'Lue' } as EnregistrementDemo)
    })
    notify('Alertes mises à jour', 'Le statut a été modifié dans cette session uniquement.', 'success')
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
        <Bouton variant="secondary" icon={<CheckCheck />} onClick={marquerTousLire} disabled={nonLueCompte === 0}>Tout marquer comme lu</Bouton>
      </div>
      <PageRessource
        config={{ ...configuration, description: `${nonLueCompte} alerte(s) non lue(s) · ${configuration.description}` }}
        pageClass="notifications-resource"
        selectedStatus={statusFilter}
        onStatusChange={(valeur) => {
          setStatusFilter(valeur)
          setFilter(valeur === 'Tous les statuts' ? 'Toutes' : valeur === 'Non lue' ? 'Non lues' : 'Lues')
        }}
      />
      {filter !== 'Toutes' && <p className="notification-filter-note">Filtre sélectionné : {filter.toLocaleLowerCase('fr')}. Utilisez « Tous les statuts » dans la liste pour affiner les résultats.</p>}
    </div>
  )
}
