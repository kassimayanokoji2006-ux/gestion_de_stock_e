import ResourcePage from '../../components/common/ResourcePage'
import { useApp } from '../../contexts/useApp'
import { resourceConfigs } from '../../services/resourceConfigs'
import './Customers.css'

export default function Customers() {
  const { isOwner, hasPermission } = useApp()
  const canManage = isOwner || hasPermission('Gérer clients et crédit')
  return <ResourcePage config={resourceConfigs.customers} pageClass="customers-page" canAdd={canManage} canEdit={canManage} />
}
