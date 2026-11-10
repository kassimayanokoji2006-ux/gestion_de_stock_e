import { useMemo, useState } from 'react'
import PageRessource from '../../composants/commun/ResourcePage'
import { useApp } from '../../contextes/utiliserApplication'
import type { ConfigurationRessource } from '../../types'
import './Activite.css'

const configuration: ConfigurationRessource = {
  key: 'activity',
  title: 'Journal d’activité',
  eyebrow: 'Traçabilité',
  description: 'Consultez les actions importantes réalisées dans votre espace.',
  addLabel: 'Entrée journal',
  searchPlaceholder: 'Rechercher un utilisateur ou une action…',
  columns: [
    { key: 'date', label: 'Date' },
    { key: 'actor', label: 'Utilisateur' },
    { key: 'action', label: 'Action' },
    { key: 'detail', label: 'Détail' },
    { key: 'status', label: 'Journal' },
  ],
  editable: false,
  fields: [
    { name: 'actor', label: 'Utilisateur', required: true },
    { name: 'action', label: 'Action', required: true },
    { name: 'detail', label: 'Détail', required: true },
    { name: 'date', label: 'Date', required: true },
  ],
}

export default function Activite() {
  const { resources } = useApp()
  const [actor, setActor] = useState('Tous')
  const actors = useMemo(() => ['Tous', ...new Set(resources.activity.map((article) => String(article.actor)))], [resources.activity])
  const scopedConfiguration = { ...configuration, description: actor === 'Tous' ? configuration.description : `Historique filtré pour ${actor}.` }

  return (
    <div className="activity-page">
      <label className="activity-filter">
        <span>Utilisateur</span>
        <select value={actor} onChange={(evenement) => setActor(evenement.target.value)}>{actors.map((nom) => <option key={nom}>{nom}</option>)}</select>
      </label>
      <PageRessource
        config={scopedConfiguration}
        pageClass="activity-resource"
        canAdd={false}
        filterRows={(ligne) => actor === 'Tous' || ligne.actor === actor}
      />
    </div>
  )
}
