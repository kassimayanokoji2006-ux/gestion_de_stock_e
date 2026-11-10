import {
  Archive,
  Bell,
  Boxes,
  Building2,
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
  Users,
  Wallet,
} from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { useApp } from '../../contextes/utiliserApplication'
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
      { to: '/cash', label: 'Caisse', icon: Wallet },
      { to: '/purchases', label: 'Achats', icon: ShoppingBag },
      { to: '/stock', label: 'Stocks & inventaires', icon: Boxes },
      { to: '/products', label: 'Produits', icon: Package },
    ],
  },
  {
    label: 'Relations',
    links: [
      { to: '/customers', label: 'Clients', icon: Users },
      { to: '/suppliers', label: 'Fournisseurs', icon: Truck },
      { to: '/receivables', label: 'Dettes & créances', icon: HandCoins },
      { to: '/payments', label: 'Paiements', icon: CreditCard },
      { to: '/expenses', label: 'Dépenses', icon: CircleDollarSign },
    ],
  },
  {
    label: 'Pilotage',
    links: [
      { to: '/reports', label: 'Rapports', icon: FileBarChart },
      { to: '/notifications', label: 'Notifications', icon: Bell },
    ],
  },
  {
    label: 'Administration',
    links: [
      { to: '/stores', label: 'Entreprise & magasins', icon: Building2 },
      { to: '/users', label: 'Utilisateurs & droits', icon: Users },
      { to: '/activity', label: 'Journal d’activité', icon: ClipboardList },
      { to: '/settings', label: 'Paramètres', icon: Settings },
    ],
  },
]

export default function BarreLaterale() {
  const { sidebarOpen, setSidebarOpen, resources, isOwner, hasPermission, activeStore, currentAccount } = useApp()
  const nonLueCompte = resources.notifications.filter((article) => article.status === 'Non lue').length

  return (
    <>
      {sidebarOpen && <button className="sidebar-backdrop" aria-label="Fermer le menu" onClick={() => setSidebarOpen(false)} />}
      <aside className={`sidebar ${sidebarOpen ? 'sidebar--open' : ''}`}>
        <NavLink to="/" className="brand" onClick={() => setSidebarOpen(false)}>
          <span className="brand-mark"><Archive aria-hidden="true" /></span>
          <span className="brand-name">stock<span>manager</span><small>GESTION COMMERCIALE</small></span>
        </NavLink>
        <div className="sidebar-workspace">
          <div className="workspace-icon"><Store aria-hidden="true" /></div>
          <div className="workspace-copy">
            <strong>{activeStore || 'Aucun magasin sélectionné'}</strong>
            <span>{String(currentAccount.accountType)} · Contexte actif</span>
          </div>
        </div>
        <nav className="sidebar-nav" aria-label="Navigation principale">
          {groups.map((groupe) => {
            const links = groupe.links.filter(({ to }) => {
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
          <div className="sidebar-version">StockManager <span>V1.0</span></div>
        </div>
      </aside>
    </>
  )
}
