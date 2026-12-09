import PageRessource from '../../composants/commun/ResourcePage'
import { ressourceConfigs } from '../../services/configurationsRessources'

export default function Categories() {
  return <PageRessource config={ressourceConfigs.categories} />
}
