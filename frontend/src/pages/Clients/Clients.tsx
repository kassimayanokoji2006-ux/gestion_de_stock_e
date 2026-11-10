import PageRessource from '../../composants/commun/ResourcePage'
import { useApp } from '../../contextes/utiliserApplication'
import { ressourceConfigs } from '../../services/configurationsRessources'
import './Clients.css'

export default function Clients() {
  const { isOwner, hasPermission } = useApp()
  const peutGerer = isOwner || hasPermission('Gérer clients et crédit')
  return <PageRessource config={ressourceConfigs.customers} pageClass="customers-page" canAdd={peutGerer} canEdit={peutGerer} />
}
