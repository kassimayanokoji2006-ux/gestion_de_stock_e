import {
  Archive,
  ArrowLeftRight,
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
import { useApp } from '../../contexts/useApp'
import { pagePermissions } from '../../utils/pagePermissions'
import './Sidebar.css'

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

export default function Sidebar() {
  const { sidebarOpen, setSidebarOpen, resources, isOwner, hasPermission, activeStore, currentAccount } = useApp()
  const unreadCount = resources.notifications.filter((item) => item.status === 'Non lue').length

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
          {groups.map((group) => {
            const links = group.links.filter(({ to }) => {
              const permission = pagePermissions[to]
              if (permission === undefined) return true
              if (permission === 'owner') return isOwner
              return hasPermission(permission)
            })
            if (links.length === 0) return null
            return (
            <section className="nav-group" key={group.label}>
              <span className="nav-group-label">{group.label}</span>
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
                  {to === '/notifications' && <span className="nav-count">{unreadCount}</span>}
                </NavLink>
              ))}
            </section>
            )
          })}
        </nav>
        <div className="sidebar-footer">
          <div className="sidebar-help"><span className="help-mark">?</span><span><strong>Besoin d’aide ?</strong><small>Parlez à notre équipe</small></span><ArrowLeftRight /></div>
          <div className="sidebar-version">StockManager <span>V1.0</span></div>
        </div>
      </aside>
    </>
  )
}
