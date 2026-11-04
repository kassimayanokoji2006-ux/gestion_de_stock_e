import { useMemo, useState } from 'react'
import ResourcePage from '../../components/common/ResourcePage'
import { useApp } from '../../contexts/useApp'
import type { ResourceConfig } from '../../types'
import './Activity.css'

const config: ResourceConfig = {
  key: 'activity',
  title: 'Journal d’activité',
  eyebrow: 'Traçabilité',
  description: 'Consultez les actions importantes réalisées dans l’espace de démonstration.',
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

export default function Activity() {
  const { resources } = useApp()
  const [actor, setActor] = useState('Tous')
  const actors = useMemo(() => ['Tous', ...new Set(resources.activity.map((item) => String(item.actor)))], [resources.activity])
  const scopedConfig = { ...config, description: actor === 'Tous' ? config.description : `Historique filtré pour ${actor}.` }

  return (
    <div className="activity-page">
      <label className="activity-filter">
        <span>Utilisateur</span>
        <select value={actor} onChange={(event) => setActor(event.target.value)}>{actors.map((name) => <option key={name}>{name}</option>)}</select>
      </label>
      <ResourcePage
        config={scopedConfig}
        pageClass="activity-resource"
        canAdd={false}
        filterRows={(row) => actor === 'Tous' || row.actor === actor}
      />
    </div>
  )
}
