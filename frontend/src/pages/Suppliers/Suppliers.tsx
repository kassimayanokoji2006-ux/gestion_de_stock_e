import ResourcePage from '../../components/common/ResourcePage'
import { resourceConfigs } from '../../services/resourceConfigs'
import './Suppliers.css'

export default function Suppliers() {
  return <ResourcePage config={resourceConfigs.suppliers} pageClass="suppliers-page" />
}
