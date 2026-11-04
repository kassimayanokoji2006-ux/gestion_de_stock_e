import { Bell, ChevronDown, Menu, Search } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useApp } from '../../contexts/useApp'
import Button from '../common/Button'
import './Header.css'

export default function Header() {
  const { activeStore, setActiveStore, setSidebarOpen, resources, updateRecord, notify, signOut } = useApp()
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const unread = resources.notifications.filter((item) => item.status === 'Non lue')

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
        <div className="breadcrumb"><span>Entreprise Ravaka</span><b>/</b><strong>Gestion commerciale</strong></div>
      </div>
      <div className="topbar-tools">
        <label className="topbar-store">
          <span className="sr-only">Magasin actif</span>
          <select value={activeStore} onChange={(event) => {
            setActiveStore(event.target.value)
            notify('Magasin sélectionné', `Contexte de démonstration : ${event.target.value}.`, 'info')
          }}>
            <option>Magasin Analakely</option>
            <option>Dépôt Ivato</option>
            <option>Magasin Toamasina</option>
            <option>Tous les magasins</option>
          </select>
          <ChevronDown aria-hidden="true" />
        </label>
        <button type="button" className="topbar-search" aria-label="Rechercher dans les modules" onClick={() => {
          document.querySelector<HTMLInputElement>('.search-field input')?.focus()
          notify('Recherche', 'Utilisez la recherche disponible sur la page en cours.', 'info')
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
            <span className="avatar">RR</span>
            <span className="profile-copy"><strong>Rado R.</strong><small>Propriétaire</small></span>
            <ChevronDown />
          </button>
          {profileOpen && (
            <div className="header-popover profile-popover">
              <strong>Compte de démonstration</strong>
              <span>Aucune authentification serveur connectée</span>
              <Link to="/settings" onClick={() => setProfileOpen(false)}>Paramètres du compte</Link>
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
