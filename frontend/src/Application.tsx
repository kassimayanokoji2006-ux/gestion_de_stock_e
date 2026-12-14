import { lazy, Suspense, type ReactNode } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import './composants/commun/commun.css'
import './dispositions/DispositionApplication.css'
import DispositionApplication from './dispositions/DispositionApplication'
import { useApp } from './contextes/utiliserApplication'
import { DEPOT_CENTRAL } from './donnees/donneesDemo'
import type { AutorisationPage } from './utilitaires/autorisationsPages'
import { pagePermissions } from './utilitaires/autorisationsPages'

const Connexion = lazy(() => import('./pages/Connexion/Connexion'))
const TableauDeBord = lazy(() => import('./pages/TableauDeBord/TableauDeBord'))
const Produits = lazy(() => import('./pages/Produits/Produits'))
const Categories = lazy(() => import('./pages/Produits/Categories'))
const Stock = lazy(() => import('./pages/Stock/Stock'))
const CentralWarehouse = lazy(() => import('./pages/CentralWarehouse/CentralWarehouse'))
const CentralTransfers = lazy(() => import('./pages/CentralWarehouse/CentralTransfers'))
const Ventes = lazy(() => import('./pages/Ventes/Ventes'))
const Magasins = lazy(() => import('./pages/Magasins/Magasins'))
const Fournisseurs = lazy(() => import('./pages/Fournisseurs/Fournisseurs'))
const Clients = lazy(() => import('./pages/Clients/Clients'))
const Achats = lazy(() => import('./pages/Achats/Achats'))
const Caisse = lazy(() => import('./pages/Caisse/Caisse'))
const Creances = lazy(() => import('./pages/Creances/Creances'))
const Paiements = lazy(() => import('./pages/Paiements/Paiements'))
const Depenses = lazy(() => import('./pages/Depenses/Depenses'))
const Rapports = lazy(() => import('./pages/Rapports/Rapports'))
const Notifications = lazy(() => import('./pages/Notifications/Notifications'))
const Utilisateurs = lazy(() => import('./pages/Utilisateurs/Utilisateurs'))
const Parametres = lazy(() => import('./pages/Parametres/Parametres'))
const Activite = lazy(() => import('./pages/Activite/Activite'))
const DetailPage = lazy(() => import('./pages/Detail/DetailPage'))

function ProtectedRoute({ children }: { children: ReactNode }) {
  const { signedIn } = useApp()
  return signedIn ? children : <Navigate to="/connexion" replace />
}

function ControleAutorisation({ children, requirement }: { children: ReactNode; requirement?: AutorisationPage }) {
  const { isOwner, hasPermission, activeStore } = useApp()
  const fonctionnaliteVente = requirement === 'Vendre' || requirement === 'Ouvrir et clôturer sa caisse'
  const autorise = !(activeStore === DEPOT_CENTRAL && fonctionnaliteVente) &&
    (requirement === undefined || (requirement === 'owner'
    ? isOwner
    : hasPermission(requirement)))

  if (autorise) return children
  return (
    <section className="access-denied" role="alert">
      <h1>{activeStore === DEPOT_CENTRAL && fonctionnaliteVente ? 'Fonction indisponible au dépôt central' : 'Accès non autorisé'}</h1>
      <p>{activeStore === DEPOT_CENTRAL && fonctionnaliteVente
        ? 'Le dépôt central sert uniquement au stockage et à la distribution des marchandises. Sélectionnez un magasin pour accéder aux ventes ou à la caisse.'
        : 'Votre compte ne dispose pas des permissions nécessaires pour consulter cette page.'}</p>
    </section>
  )
}

function autorise(chemin: string, element: ReactNode) {
  return <ControleAutorisation requirement={pagePermissions[chemin]}>{element}</ControleAutorisation>
}

export default function Application() {
  return (
    <Routes>
      <Route path="/connexion" element={<Suspense fallback={<div className="route-loading">Ouverture de StockManager…</div>}><Connexion /></Suspense>} />
      <Route path="/" element={<ProtectedRoute><DispositionApplication /></ProtectedRoute>}>
        <Route index element={autorise('/dashboard', <TableauDeBord />)} />
        <Route path="sales" element={autorise('/sales', <Ventes />)} />
        <Route path="cash" element={autorise('/cash', <Caisse />)} />
        <Route path="products" element={autorise('/products', <Produits />)} />
        <Route path="categories" element={autorise('/categories', <Categories />)} />
        <Route path="stock" element={autorise('/stock', <Stock />)} />
        <Route path="product-availability" element={<Navigate to="/stock" replace />} />
        <Route path="stock-transfers" element={<Navigate to="/stock" replace />} />
        <Route path="stock-movements" element={<Navigate to="/stock" replace />} />
        <Route path="central-warehouse" element={autorise('/central-warehouse', <CentralWarehouse />)} />
        <Route path="central-transfers/new" element={autorise('/central-transfers/new', <CentralTransfers />)} />
        <Route path="central-transfers/:transferId" element={autorise('/central-transfers/detail', <CentralTransfers />)} />
        <Route path="central-transfers" element={autorise('/central-transfers', <CentralTransfers />)} />
        <Route path="purchases" element={autorise('/purchases', <Achats />)} />
        <Route path="suppliers" element={autorise('/suppliers', <Fournisseurs />)} />
        <Route path="customers" element={autorise('/customers', <Clients />)} />
        <Route path="receivables" element={autorise('/receivables', <Creances />)} />
        <Route path="payments" element={autorise('/payments', <Paiements />)} />
        <Route path="expenses" element={autorise('/expenses', <Depenses />)} />
        <Route path="reports" element={autorise('/reports', <Rapports />)} />
        <Route path="notifications" element={autorise('/notifications', <Notifications />)} />
        <Route path="stores" element={autorise('/stores', <Magasins />)} />
        <Route path="users" element={autorise('/users', <Utilisateurs />)} />
        <Route path="activity" element={autorise('/activity', <Activite />)} />
        <Route path="settings" element={autorise('/settings', <Parametres />)} />
        <Route path="details/:module/:id" element={<DetailPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
