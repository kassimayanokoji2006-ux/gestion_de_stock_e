import { AlertTriangle, Bell, Check, CheckCheck, Clock3, Eye, Package, RefreshCw, WalletCards } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Bouton from '../../composants/commun/Bouton'
import TitrePage from '../../composants/commun/TitrePage'
import { useApp } from '../../contextes/utiliserApplication'
import { apiClient } from '../../services/api'
import type { EnregistrementDemo } from '../../types'
import './Notifications.css'

type FiltreNotifications = 'Toutes' | 'Non lues' | 'Lues' | 'Résolues'

const filtreOptions: FiltreNotifications[] = ['Toutes', 'Non lues', 'Lues', 'Résolues']

function iconeAlerte(type: string) {
  if (type === 'low_stock') return <Package aria-hidden="true" />
  if (type === 'overdue_credit') return <Clock3 aria-hidden="true" />
  if (type === 'open_cash_session') return <WalletCards aria-hidden="true" />
  return <AlertTriangle aria-hidden="true" />
}

function dateNotification(value: unknown) {
  if (typeof value !== 'string' || !value) return 'Date inconnue'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Date inconnue'
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(date)
}

export default function Notifications() {
  const { resources, notificationsError, notificationsLoading, updateRecord, refreshData, notify } = useApp()
  const navigate = useNavigate()
  const [filter, setFilter] = useState<FiltreNotifications>('Toutes')
  const [actualisation, setActualisation] = useState(false)
  const [erreurAction, setErreurAction] = useState('')
  const notifications = resources.notifications
  const nonLues = useMemo(
    () => notifications.filter((item) => item.status === 'Non lue').length,
    [notifications],
  )
  const rows = useMemo(() => notifications
    .filter((item) => filter === 'Toutes' || item.status === filter)
    .sort((a, b) => String(b.date ?? '').localeCompare(String(a.date ?? ''))), [filter, notifications])

  async function actualiser() {
    setActualisation(true)
    setErreurAction('')
    const success = await refreshData()
    if (!success) setErreurAction('Impossible d’actualiser les notifications. Vérifie la connexion au serveur et réessaie.')
    setActualisation(false)
  }

  async function toutMarquerCommeLu() {
    setActualisation(true)
    setErreurAction('')
    try {
      const response = await apiClient.post<{ updated: number }>('/notifications/mark-all-read/')
      await refreshData()
      notify('Notifications mises à jour', `${response.data.updated} alerte(s) marquée(s) comme lue(s).`, 'success')
    } catch {
      setErreurAction('Impossible de marquer les notifications comme lues. Réessaie.')
    } finally {
      setActualisation(false)
    }
  }

  function marquerCommeLu(notification: EnregistrementDemo) {
    setErreurAction('')
    updateRecord('notifications', { ...notification, isRead: true })
  }

  return (
    <div className="notifications-page">
      <TitrePage
        eyebrow="À surveiller"
        title="Notifications & alertes"
        description="Alertes de stock faible, créances en retard et sessions de caisse ouvertes depuis plus de 24 heures."
        actions={(
          <>
            <Bouton variant="secondary" icon={<RefreshCw className={actualisation ? 'notification-refresh--active' : ''} />} disabled={actualisation} onClick={() => void actualiser()}>
              {actualisation ? 'Actualisation…' : 'Actualiser'}
            </Bouton>
            <Bouton icon={<CheckCheck />} disabled={actualisation || nonLues === 0} onClick={() => void toutMarquerCommeLu()}>
              Tout marquer comme lu
            </Bouton>
          </>
        )}
      />

      <div className="notifications-summary" role="status">
        <Bell aria-hidden="true" />
        <span><strong>{nonLues}</strong> alerte(s) non lue(s) · {notifications.length} au total</span>
      </div>

      <div className="notification-filters" role="group" aria-label="Filtrer les notifications">
        {filtreOptions.map((option) => (
          <button
            type="button"
            className={filter === option ? 'notification-filter--active' : ''}
            aria-pressed={filter === option}
            key={option}
            onClick={() => setFilter(option)}
          >{option}</button>
        ))}
      </div>

      {(notificationsError || erreurAction) && (
        <p className="notification-error" role="alert">
          {erreurAction || 'Les notifications n’ont pas pu être chargées. Vérifie les autorisations et réessaie.'}
        </p>
      )}

      {notificationsLoading && rows.length === 0 ? (
        <div className="notification-empty" role="status"><RefreshCw aria-hidden="true" /><strong>Chargement des alertes…</strong></div>
      ) : rows.length === 0 ? (
        <div className="notification-empty">
          <Bell aria-hidden="true" />
          <strong>{notificationsError ? 'Notifications indisponibles' : 'Aucune notification pour le moment'}</strong>
          <span>{notificationsError ? 'Le serveur n’a pas renvoyé la liste des alertes.' : 'Les nouvelles alertes apparaîtront ici automatiquement.'}</span>
        </div>
      ) : (
        <section className="notification-list" aria-label="Liste des notifications">
          {rows.map((notification) => {
            const resolved = notification.status === 'Résolue'
            const read = notification.status === 'Lue'
            return (
              <article className={`notification-card${notification.status === 'Non lue' ? ' notification-card--unread' : ''}`} key={notification.id}>
                <div className={`notification-card-icon notification-card-icon--${String(notification.alertType ?? 'other')}`}>
                  {iconeAlerte(String(notification.alertType ?? ''))}
                </div>
                <div className="notification-card-content">
                  <div className="notification-card-heading">
                    <h2>{String(notification.title ?? 'Alerte')}</h2>
                    <span className={`notification-status${resolved ? ' notification-status--resolved' : read ? ' notification-status--read' : ''}`}>
                      {String(notification.status ?? 'Non lue')}
                    </span>
                  </div>
                  <p>{String(notification.detail ?? '')}</p>
                  <div className="notification-card-meta">
                    <span>{String(notification.store ?? 'Entreprise')}</span>
                    <time>{dateNotification(notification.date)}</time>
                  </div>
                </div>
                {!read && !resolved && (
                  <button
                    type="button"
                    className="notification-read-button"
                    aria-label={`Marquer comme lue : ${String(notification.title ?? 'alerte')}`}
                    onClick={() => marquerCommeLu(notification)}
                  ><Check aria-hidden="true" /><span>Marquer comme lue</span></button>
                )}
                <button
                  type="button"
                  className="notification-read-button"
                  onClick={() => navigate(`/details/notifications/${notification.id}`, {
                    state: {
                      record: notification,
                      title: String(notification.title ?? 'Alerte'),
                      description: 'Détail de la notification.',
                      fields: [
                        { key: 'title', label: 'Titre' }, { key: 'detail', label: 'Détail' }, { key: 'store', label: 'Magasin' },
                        { key: 'alertType', label: 'Type' }, { key: 'date', label: 'Date' }, { key: 'status', label: 'Statut' },
                      ],
                      backTo: '/notifications',
                    },
                  })}
                ><Eye aria-hidden="true" /><span>Détail</span></button>
              </article>
            )
          })}
        </section>
      )}
    </div>
  )
}
