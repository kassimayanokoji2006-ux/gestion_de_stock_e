import PageRessource from '../../composants/commun/ResourcePage'
import { ressourceConfigs } from '../../services/configurationsRessources'
import './Depenses.css'

export default function Depenses() {
  return <PageRessource config={ressourceConfigs.expenses} pageClass="expenses-page" />
}
