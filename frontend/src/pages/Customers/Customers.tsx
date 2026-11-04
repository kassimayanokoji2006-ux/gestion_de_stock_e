import ResourcePage from '../../components/common/ResourcePage'
import { resourceConfigs } from '../../services/resourceConfigs'
import './Customers.css'

export default function Customers() {
  return <ResourcePage config={resourceConfigs.customers} pageClass="customers-page" />
}
