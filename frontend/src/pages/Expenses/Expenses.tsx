import ResourcePage from '../../components/common/ResourcePage'
import { resourceConfigs } from '../../services/resourceConfigs'
import './Expenses.css'

export default function Expenses() {
  return <ResourcePage config={resourceConfigs.expenses} pageClass="expenses-page" />
}
