import PageRessource from '../../composants/commun/ResourcePage'
import { ressourceConfigs } from '../../services/configurationsRessources'
import './Magasins.css'

export default function Magasins() {
  return <PageRessource config={ressourceConfigs.stores} pageClass="stores-page" />
}
