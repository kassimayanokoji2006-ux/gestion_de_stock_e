import { Bell, ChevronDown, Menu, Search } from 'lucide-react'
import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useApp } from '../../contexts/useApp'
import { ALL_STORES } from '../../data/demoData'
import Button from '../common/Button'
import './Header.css'

const pageTitles: Record<string, string> = {
  '/': 'Tableau de bord',
  '/sales': 'Ventes',
  '/cash': 'Caisse',
  '/purchases': 'Achats',
  '/stock': 'Stocks & inventaires',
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

export default function Header() {
  const { activeStore, setActiveStore, setSidebarOpen, resources, updateRecord, notify, signOut, currentAccount, isOwner, switchDemoAccount } = useApp()
  const location = useLocation()
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const unread = resources.notifications.filter((item) => item.status === 'Non lue')
  const assignedStoreIds = String(currentAccount.storeIds ?? '').split(',').filter(Boolean)
  const availableStores = resources.stores.filter((store) => (
    store.status === 'Actif' && (isOwner || assignedStoreIds.includes(store.id))
  ))
  const initials = String(currentAccount.name ?? 'U').split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()

  function markAllRead() {
    resources.notifications.filter((item) => item.status === 'Non lue').forEach((item) => {
      updateRecord('notifications', { ...item, status: 'Lue' })
    })
    notify('Alertes marquées comme lues', 'Ce changement est conservé dans la session de démonstration uniquement.', 'success')
    setNotificationsOpen(false)
  }

  return (
    <header className="topbar">
      <div className="topbar-left">
        <button type="button" className="mobile-menu-button" aria-label="Ouvrir le menu" onClick={() => setSidebarOpen(true)}><Menu /></button>
        <div className="breadcrumb">
          <span>{activeStore || 'Aucun magasin sélectionné'}</span>
          <b>/</b>
          <strong>{pageTitles[location.pathname] ?? 'Gestion commerciale'}</strong>
        </div>
      </div>
      <div className="topbar-tools">
        <label className="topbar-store">
          <span className="sr-only">Magasin actif</span>
          <select value={activeStore} onChange={(event) => {
            setActiveStore(event.target.value)
            notify('Magasin sélectionné', `Contexte de démonstration : ${event.target.value}.`, 'info')
          }}>
            {!activeStore && <option value="" disabled>Choisir un magasin</option>}
            {availableStores.map((store) => <option key={store.id}>{String(store.name)}</option>)}
            {isOwner && <option>{ALL_STORES}</option>}
          </select>
          <ChevronDown aria-hidden="true" />
        </label>
        <button type="button" className="topbar-search" aria-label="Rechercher dans les données" onClick={() => {
          const searchField = document.querySelector<HTMLInputElement>('.search-field input')
          if (searchField) {
            searchField.focus()
            return
          }
          notify('Recherche des données', 'La recherche est disponible dans les pages de données. Choisissez un module dans le menu.', 'info')
        }}><Search /></button>
        <div className="header-popover-anchor">
          <button type="button" className="topbar-icon-button" aria-label={`Notifications (${unread.length} non lues)`} aria-expanded={notificationsOpen} onClick={() => {
            setNotificationsOpen((open) => !open)
            setProfileOpen(false)
          }}>
            <Bell />
            {unread.length > 0 && <span className="notification-indicator">{unread.length}</span>}
          </button>
          {notificationsOpen && (
            <div className="header-popover notifications-popover">
              <div className="popover-heading"><div><strong>Notifications</strong><span>{unread.length} non lue(s)</span></div><Link to="/notifications" onClick={() => setNotificationsOpen(false)}>Tout voir</Link></div>
              {resources.notifications.slice(0, 3).map((item) => (
                <Link to="/notifications" className="popover-notice" key={item.id} onClick={() => setNotificationsOpen(false)}>
                  <span className={`notice-dot ${item.status === 'Non lue' ? 'notice-dot--unread' : ''}`} />
                  <span><strong>{String(item.title)}</strong><small>{String(item.date)}</small></span>
                </Link>
              ))}
              <button type="button" className="popover-footer" onClick={markAllRead}>Marquer comme traitées en mode démo</button>
            </div>
          )}
        </div>
        <div className="header-popover-anchor">
          <button type="button" className="profile-button" aria-expanded={profileOpen} onClick={() => {
            setProfileOpen((open) => !open)
            setNotificationsOpen(false)
          }}>
            <span className="avatar">{initials}</span>
            <span className="profile-copy"><strong>{String(currentAccount.name)}</strong><small>{String(currentAccount.accountType)}</small></span>
            <ChevronDown />
          </button>
          {profileOpen && (
            <div className="header-popover profile-popover">
              <strong>Aperçu des comptes de démonstration</strong>
              <label className="account-demo-switch">
                <span>Compte actif</span>
                <select value={String(currentAccount.id)} onChange={(event) => {
                  switchDemoAccount(event.target.value)
                  const account = resources.users.find((item) => item.id === event.target.value)
                  notify('Compte de démonstration', `Aperçu de ${String(account?.name ?? 'cet utilisateur')}. Aucun contrôle d’accès serveur n’est appliqué.`, 'info')
                  setProfileOpen(false)
                }}>
                  {resources.users.filter((item) => item.status === 'Actif').map((item) => (
                    <option key={item.id} value={item.id}>{String(item.name)} · {String(item.accountType)}</option>
                  ))}
                </select>
              </label>
              {isOwner && <Link to="/settings" onClick={() => setProfileOpen(false)}>Paramètres de l’entreprise</Link>}
              <Button variant="ghost" size="small" onClick={() => {
                signOut()
                setProfileOpen(false)
              }}>Quitter la démonstration</Button>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
