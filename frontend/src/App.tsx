import { lazy, Suspense, type ReactNode } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import './components/common/common.css'
import './layouts/AppLayout.css'
import AppLayout from './layouts/AppLayout'
import { useApp } from './contexts/useApp'
import type { PagePermission } from './utils/pagePermissions'
import { pagePermissions } from './utils/pagePermissions'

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

function PermissionGate({ children, requirement }: { children: ReactNode; requirement?: PagePermission }) {
  const { isOwner, hasPermission } = useApp()
  const allowed = requirement === undefined || (requirement === 'owner'
    ? isOwner
    : hasPermission(requirement))

  if (allowed) return children
  return (
    <section className="access-denied" role="alert">
      <h1>Accès non autorisé</h1>
      <p>Votre compte ne dispose pas des permissions nécessaires pour consulter cette page.</p>
    </section>
  )
}

function permitted(path: string, element: ReactNode) {
  return <PermissionGate requirement={pagePermissions[path]}>{element}</PermissionGate>
}

export default function App() {
  return (
    <Routes>
      <Route path="/connexion" element={<Suspense fallback={<div className="route-loading">Ouverture de StockManager…</div>}><Login /></Suspense>} />
      <Route path="/" element={<ProtectedRoute><AppLayout /></ProtectedRoute>}>
        <Route index element={<Dashboard />} />
        <Route path="sales" element={permitted('/sales', <Sales />)} />
        <Route path="cash" element={permitted('/cash', <Cash />)} />
        <Route path="products" element={permitted('/products', <Products />)} />
        <Route path="stock" element={permitted('/stock', <Stock />)} />
        <Route path="purchases" element={permitted('/purchases', <Purchases />)} />
        <Route path="suppliers" element={permitted('/suppliers', <Suppliers />)} />
        <Route path="customers" element={permitted('/customers', <Customers />)} />
        <Route path="receivables" element={permitted('/receivables', <Receivables />)} />
        <Route path="payments" element={permitted('/payments', <Payments />)} />
        <Route path="expenses" element={permitted('/expenses', <Expenses />)} />
        <Route path="reports" element={permitted('/reports', <Reports />)} />
        <Route path="notifications" element={permitted('/notifications', <Notifications />)} />
        <Route path="stores" element={permitted('/stores', <Stores />)} />
        <Route path="users" element={permitted('/users', <Users />)} />
        <Route path="activity" element={permitted('/activity', <Activity />)} />
        <Route path="settings" element={permitted('/settings', <Settings />)} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
