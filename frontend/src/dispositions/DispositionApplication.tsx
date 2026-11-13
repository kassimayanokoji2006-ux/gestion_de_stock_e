import { Suspense, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import Entete from '../composants/mise-en-page/Entete'
import BarreLaterale from '../composants/mise-en-page/BarreLaterale'
import ZoneNotifications from '../composants/commun/ToastViewport'
import { useApp } from '../contextes/utiliserApplication'

export default function DispositionApplication() {
  const emplacement = useLocation()
  const { activeStore } = useApp()
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)

  return (
    <div className={`app-shell ${sidebarCollapsed ? 'app-shell--sidebar-collapsed' : ''}`}>
      <BarreLaterale collapsed={sidebarCollapsed} />
      <div className="app-main">
        <Entete onToggleSidebar={() => setSidebarCollapsed((collapsed) => !collapsed)} />
        <main className="app-content" key={`${emplacement.pathname}:${activeStore}`}>
          <div className="content-container">
            {!activeStore && <div className="store-selection-note" role="status">Choisissez explicitement un magasin de travail dans la barre supérieure. Vos accès restent limités aux magasins attribués à votre compte.</div>}
            <Suspense fallback={<div className="route-loading">Chargement du module…</div>}><Outlet /></Suspense>
          </div>
        </main>
      </div>
      <ZoneNotifications />
    </div>
  )
}
