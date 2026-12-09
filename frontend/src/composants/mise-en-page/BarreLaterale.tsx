import {
  Bell,
  Boxes,
  Building2,
  Tags,
  CircleDollarSign,
  ClipboardList,
  CreditCard,
  FileBarChart,
  HandCoins,
  LayoutDashboard,
  Package,
  Settings,
  ShoppingBag,
  ShoppingCart,
  Store,
  Truck,
  TrendingUp,
  Users,
  Wallet,
  Warehouse,
  ChevronDown,
} from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { useApp } from '../../contextes/utiliserApplication'
import { DEPOT_CENTRAL, TOUS_MAGASINS } from '../../donnees/donneesDemo'
import { pagePermissions } from '../../utilitaires/autorisationsPages'
import './BarreLaterale.css'

const groups = [
  {
    label: 'Vue d’ensemble',
    links: [{ to: '/', label: 'Tableau de bord', icon: LayoutDashboard }],
  },
  {
    label: 'Activité',
    links: [
      { to: '/sales', label: 'Ventes', icon: ShoppingCart },
      { to: '/cash', label: 'Gestion de caisse', icon: Wallet },
      { to: '/purchases', label: 'Achats', icon: ShoppingBag },
      { to: '/stock', label: 'Stocks & inventaires', icon: Boxes },
      { to: '/central-warehouse', label: 'Dépôt central', icon: Warehouse },
      { to: '/products', label: 'Produits', icon: Package },
      { to: '/categories', label: 'Catégories', icon: Tags },
    ],
  },
  {
    label: 'Relations',
    links: [
      { to: '/customers', label: 'Clients', icon: Users },
      { to: '/suppliers', label: 'Fournisseurs', icon: Truck },
      { to: '/receivables', label: 'Dettes & créances', icon: HandCoins },
      { to: '/payments', label: 'Paiements', icon: CreditCard },
    ],
  },
  {
    label: 'Gestion',
    links: [
      { to: '/expenses', label: 'Dépenses', icon: CircleDollarSign },
      { to: '/reports', label: 'Rapports', icon: FileBarChart },
      { to: '/notifications', label: 'Notifications', icon: Bell },
      { to: '/stores', label: 'Entreprise & magasins', icon: Building2 },
      { to: '/users', label: 'Utilisateurs & droits', icon: Users },
      { to: '/activity', label: 'Journal d’activité', icon: ClipboardList },
      { to: '/settings', label: 'Paramètres', icon: Settings },
    ],
  },
]

type Proprietes = {
  collapsed: boolean
}

export default function BarreLaterale({ collapsed }: Proprietes) {
  const { sidebarOpen, setSidebarOpen, resources, isOwner, hasPermission, activeStore, currentAccount, setActiveStore } = useApp()
  const nonLueCompte = resources.notifications.filter((article) => article.status === 'Non lue').length
  const attribueMagasinIds = String(currentAccount.storeIds ?? '').split(',').filter(Boolean)
  const disponibleStores = resources.stores.filter((magasin) => (
    magasin.status === 'Actif' && (isOwner || attribueMagasinIds.includes(magasin.id))
  ))

  return (
    <>
      {sidebarOpen && <button className="sidebar-backdrop" aria-label="Fermer le menu" onClick={() => setSidebarOpen(false)} />}
      <aside className={`sidebar ${sidebarOpen ? 'sidebar--open' : ''} ${collapsed ? 'sidebar--collapsed' : ''}`}>
        <NavLink to="/" className="brand" onClick={() => setSidebarOpen(false)}>
          <span className="brand-mark"><TrendingUp aria-hidden="true" /></span>
          <span className="brand-name">stock<span>manager</span><small>GESTION COMMERCIALE</small></span>
        </NavLink>
        <div className="sidebar-workspace">
          <div className="workspace-icon"><Store aria-hidden="true" /></div>
          <div className="workspace-copy">
            <label className="workspace-store-label" htmlFor="sidebar-store-select">MAGASIN ACTIF</label>
            <select id="sidebar-store-select" value={activeStore} onChange={(evenement) => setActiveStore(evenement.target.value)} aria-label="Choisir le magasin actif">
              {!activeStore && <option value="" disabled>Choisir un magasin</option>}
              {disponibleStores.map((magasin) => <option key={magasin.id}>{String(magasin.name)}</option>)}
              {isOwner && <option>{TOUS_MAGASINS}</option>}
            </select>
            <span>{String(currentAccount.accountType)} · Contexte actif</span>
          </div>
          <ChevronDown className="workspace-chevron" aria-hidden="true" />
        </div>
        <nav className="sidebar-nav" aria-label="Navigation principale">
          {groups.map((groupe) => {
            const links = groupe.links.filter(({ to }) => {
              if (activeStore === DEPOT_CENTRAL && (to === '/sales' || to === '/cash')) return false
              const autorisation = pagePermissions[to]
              if (autorisation === undefined) return true
              if (autorisation === 'owner') return isOwner
              return hasPermission(autorisation)
            })
            if (links.length === 0) return null
            return (
            <section className="nav-group" key={groupe.label}>
              <span className="nav-group-label">{groupe.label}</span>
              {links.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={to === '/'}
                  className={({ isActive }) => `nav-link ${isActive ? 'nav-link--active' : ''}`}
                  title={collapsed ? label : undefined}
                  onClick={() => setSidebarOpen(false)}
                >
                  <Icon aria-hidden="true" />
                  <span>{label}</span>
                  {to === '/notifications' && <span className="nav-count">{nonLueCompte}</span>}
                </NavLink>
              ))}
            </section>
            )
          })}
        </nav>
        <div className="sidebar-footer">
          <div className="sidebar-version"><span className="sidebar-version-mark">SM</span><span className="sidebar-version-copy"><strong>StockManager v1.0</strong><small>Votre partenaire de gestion</small></span></div>
        </div>
      </aside>
    </>
  )
}
