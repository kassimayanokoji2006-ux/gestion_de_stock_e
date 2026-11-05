import { Suspense } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import Header from '../components/layout/Header'
import Sidebar from '../components/layout/Sidebar'
import ToastViewport from '../components/common/ToastViewport'
import { useApp } from '../contexts/useApp'

export default function AppLayout() {
  const location = useLocation()
  const { activeStore } = useApp()

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="app-main">
        <Header />
        <main className="app-content" key={`${location.pathname}:${activeStore}`}>
          <div className="content-container">
            {!activeStore && <div className="store-selection-note" role="status">Choisissez explicitement un magasin de travail dans la barre supérieure. Vos accès restent limités aux magasins attribués à votre compte.</div>}
            <Suspense fallback={<div className="route-loading">Chargement du module…</div>}><Outlet /></Suspense>
          </div>
        </main>
      </div>
      <ToastViewport />
    </div>
  )
}
