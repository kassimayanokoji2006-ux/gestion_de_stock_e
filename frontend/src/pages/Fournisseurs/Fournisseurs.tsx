import PageRessource from '../../composants/commun/ResourcePage'
import { ressourceConfigs } from '../../services/configurationsRessources'
import './Fournisseurs.css'

export default function Fournisseurs() {
  return <PageRessource config={ressourceConfigs.suppliers} pageClass="suppliers-page" />
}
