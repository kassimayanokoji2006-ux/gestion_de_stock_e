import { Suspense } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import Header from '../components/layout/Header'
import Sidebar from '../components/layout/Sidebar'
import ToastViewport from '../components/common/ToastViewport'

export default function AppLayout() {
  const location = useLocation()

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="app-main">
        <Header />
        <main className="app-content" key={location.pathname}>
          <div className="content-container"><Suspense fallback={<div className="route-loading">Chargement du module…</div>}><Outlet /></Suspense></div>
        </main>
      </div>
      <ToastViewport />
    </div>
  )
}
