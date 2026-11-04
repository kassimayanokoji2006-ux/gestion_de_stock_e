import { lazy, Suspense, type ReactNode } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import './components/common/common.css'
import './layouts/AppLayout.css'
import AppLayout from './layouts/AppLayout'
import { useApp } from './contexts/useApp'

const Login = lazy(() => import('./pages/Login/Login'))
const Dashboard = lazy(() => import('./pages/Dashboard/Dashboard'))
const Products = lazy(() => import('./pages/Products/Products'))
const Stock = lazy(() => import('./pages/Stock/Stock'))
const Sales = lazy(() => import('./pages/Sales/Sales'))
const Stores = lazy(() => import('./pages/Stores/Stores'))
const Suppliers = lazy(() => import('./pages/Suppliers/Suppliers'))
const Customers = lazy(() => import('./pages/Customers/Customers'))
const Purchases = lazy(() => import('./pages/Purchases/Purchases'))
const Cash = lazy(() => import('./pages/Cash/Cash'))
const Receivables = lazy(() => import('./pages/Receivables/Receivables'))
const Payments = lazy(() => import('./pages/Payments/Payments'))
const Expenses = lazy(() => import('./pages/Expenses/Expenses'))
const Reports = lazy(() => import('./pages/Reports/Reports'))
const Notifications = lazy(() => import('./pages/Notifications/Notifications'))
const Users = lazy(() => import('./pages/Users/Users'))
const Settings = lazy(() => import('./pages/Settings/Settings'))
const Activity = lazy(() => import('./pages/Activity/Activity'))

function ProtectedRoute({ children }: { children: ReactNode }) {
  const { signedIn } = useApp()
  return signedIn ? children : <Navigate to="/connexion" replace />
}

export default function App() {
  return (
    <Routes>
      <Route path="/connexion" element={<Suspense fallback={<div className="route-loading">Ouverture de StockManager…</div>}><Login /></Suspense>} />
      <Route path="/" element={<ProtectedRoute><AppLayout /></ProtectedRoute>}>
        <Route index element={<Dashboard />} />
        <Route path="sales" element={<Sales />} />
        <Route path="cash" element={<Cash />} />
        <Route path="products" element={<Products />} />
        <Route path="stock" element={<Stock />} />
        <Route path="purchases" element={<Purchases />} />
        <Route path="suppliers" element={<Suppliers />} />
        <Route path="customers" element={<Customers />} />
        <Route path="receivables" element={<Receivables />} />
        <Route path="payments" element={<Payments />} />
        <Route path="expenses" element={<Expenses />} />
        <Route path="reports" element={<Reports />} />
        <Route path="notifications" element={<Notifications />} />
        <Route path="stores" element={<Stores />} />
        <Route path="users" element={<Users />} />
        <Route path="activity" element={<Activity />} />
        <Route path="settings" element={<Settings />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
