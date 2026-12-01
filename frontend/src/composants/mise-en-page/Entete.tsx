import { Bell, ChevronDown, Menu, Moon, Search, Sun } from 'lucide-react'
import { useLayoutEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useApp } from '../../contextes/utiliserApplication'
import { TOUS_MAGASINS } from '../../donnees/donneesDemo'
import Bouton from '../commun/Bouton'
import './Entete.css'

const pageTitles: Record<string, string> = {
  '/': 'Tableau de bord',
  '/sales': 'Ventes',
  '/cash': 'Caisse',
  '/purchases': 'Achats',
  '/stock': 'Stocks & inventaires',
  '/central-warehouse': 'Dépôt central',
  '/central-transfers': 'Transferts du dépôt',
  '/products': 'Produits',
  '/customers': 'Clients',
  '/suppliers': 'Fournisseurs',
  '/receivables': 'Dettes & créances',
  '/payments': 'Paiements',
  '/expenses': 'Dépenses',
  '/reports': 'Rapports',
  '/notifications': 'Notifications',
  '/stores': 'Entreprise & magasins',
  '/users': 'Utilisateurs & droits',
  '/activity': 'Journal d’activité',
  '/settings': 'Paramètres',
}

type Proprietes = {
  onToggleSidebar: () => void
}

export default function Entete({ onToggleSidebar }: Proprietes) {
  const { activeStore, setActiveStore, setSidebarOpen, resources, updateRecord, notify, signOut, currentAccount, isOwner } = useApp()
  const emplacement = useLocation()
  const [themeSombre, setThemeSombre] = useState(() => localStorage.getItem('stockmanager-theme') === 'dark')
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const nonLue = resources.notifications.filter((article) => article.status === 'Non lue')
  const attribueMagasinIds = String(currentAccount.storeIds ?? '').split(',').filter(Boolean)
  const disponibleStores = resources.stores.filter((magasin) => (
    magasin.status === 'Actif' && (isOwner || attribueMagasinIds.includes(magasin.id))
  ))
  const initials = String(currentAccount.name ?? 'U').split(/\s+/).slice(0, 2).map((partie) => partie[0]).join('').toUpperCase()

  useLayoutEffect(() => {
    const theme = themeSombre ? 'dark' : 'light'
    document.documentElement.dataset.theme = theme
    localStorage.setItem('stockmanager-theme', theme)
  }, [themeSombre])

  function marquerTousLire() {
    resources.notifications.filter((article) => article.status === 'Non lue').forEach((article) => {
      updateRecord('notifications', { ...article, status: 'Lue' })
    })
    notify('Notifications traitées', 'Les alertes affichées ont été marquées comme lues.', 'success')
    setNotificationsOpen(false)
  }

  return (
    <header className="topbar">
      <div className="topbar-left">
        <button type="button" className="mobile-menu-button" aria-label="Réduire ou ouvrir le menu" onClick={() => {
          if (window.matchMedia('(max-width: 980px)').matches) {
            setSidebarOpen(true)
            return
          }
          onToggleSidebar()
        }}><Menu /></button>
        <div className="breadcrumb">
          <span>{activeStore || 'Aucun magasin sélectionné'}</span>
          <b>/</b>
          <strong>{pageTitles[emplacement.pathname] ?? 'Gestion commerciale'}</strong>
        </div>
      </div>
      <div className="topbar-tools">
        <label className="topbar-store">
          <span className="sr-only">Magasin actif</span>
          <select value={activeStore} onChange={(evenement) => {
            setActiveStore(evenement.target.value)
            notify('Magasin sélectionné', evenement.target.value, 'info')
          }}>
            {!activeStore && <option value="" disabled>Choisir un magasin</option>}
            {disponibleStores.map((magasin) => <option key={magasin.id}>{String(magasin.name)}</option>)}
            {isOwner && <option>{TOUS_MAGASINS}</option>}
          </select>
          <ChevronDown aria-hidden="true" />
        </label>
        <button type="button" className="topbar-search" aria-label="Rechercher dans les données" onClick={() => {
          const rechercherChamp = document.querySelector<HTMLInputElement>('.search-field input')
          if (rechercherChamp) {
            rechercherChamp.focus()
            return
          }
          notify('Recherche des données', 'La recherche est disponible dans les pages de données. Choisissez un module dans le menu.', 'info')
        }}><Search /></button>
        <button
          type="button"
          className="theme-toggle-button"
          aria-label={themeSombre ? 'Activer le mode clair' : 'Activer le mode sombre'}
          aria-pressed={themeSombre}
          title={themeSombre ? 'Activer le mode clair' : 'Activer le mode sombre'}
          onClick={() => setThemeSombre((sombre) => !sombre)}
        >
          {themeSombre ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
        </button>
        <div className="header-popover-anchor">
          <button type="button" className="topbar-icon-button" aria-label={`Notifications (${nonLue.length} non lues)`} aria-expanded={notificationsOpen} onClick={() => {
            setNotificationsOpen((ouvrir) => !ouvrir)
            setProfileOpen(false)
          }}>
            <Bell />
            {nonLue.length > 0 && <span className="notification-indicator">{nonLue.length}</span>}
          </button>
          {notificationsOpen && (
            <div className="header-popover notifications-popover">
              <div className="popover-heading"><div><strong>Notifications</strong><span>{nonLue.length} non lue(s)</span></div><Link to="/notifications" onClick={() => setNotificationsOpen(false)}>Tout voir</Link></div>
              {resources.notifications.slice(0, 3).map((article) => (
                <Link to="/notifications" className="popover-notice" key={article.id} onClick={() => setNotificationsOpen(false)}>
                  <span className={`notice-dot ${article.status === 'Non lue' ? 'notice-dot--unread' : ''}`} />
                  <span><strong>{String(article.title)}</strong><small>{String(article.date)}</small></span>
                </Link>
              ))}
              <button type="button" className="popover-footer" onClick={marquerTousLire}>Marquer comme traitées</button>
            </div>
          )}
        </div>
        <div className="header-popover-anchor">
          <button type="button" className="profile-button" aria-expanded={profileOpen} onClick={() => {
            setProfileOpen((ouvrir) => !ouvrir)
            setNotificationsOpen(false)
          }}>
            <span className="avatar">{initials}</span>
            <span className="profile-copy"><strong>{String(currentAccount.name)}</strong><small>{String(currentAccount.accountType)}</small></span>
            <ChevronDown />
          </button>
          {profileOpen && (
            <div className="header-popover profile-popover">
              <strong>{String(currentAccount.email ?? '')}</strong>
              {isOwner && <Link to="/settings" onClick={() => setProfileOpen(false)}>Paramètres de l’entreprise</Link>}
              <Bouton variant="ghost" size="small" onClick={() => {
                signOut()
                setProfileOpen(false)
              }}>Se déconnecter</Bouton>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
