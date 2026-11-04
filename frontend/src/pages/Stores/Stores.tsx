import ResourcePage from '../../components/common/ResourcePage'
import { resourceConfigs } from '../../services/resourceConfigs'
import './Stores.css'

export default function Stores() {
  return <ResourcePage config={resourceConfigs.stores} pageClass="stores-page" />
}
