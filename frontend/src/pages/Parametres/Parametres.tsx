import { useEffect, useState, type FormEvent } from 'react'
import { Building2, FileText, LockKeyhole, Save, ShieldCheck, Trash2 } from 'lucide-react'
import Bouton from '../../composants/commun/Bouton'
import TitrePage from '../../composants/commun/TitrePage'
import { useApp } from '../../contextes/utiliserApplication'
import { apiClient } from '../../services/api'
import { messageErreurApi } from '../../utilitaires/messageErreurApi'
import { formaterTelephone } from '../../utilitaires/telephone'
import './Parametres.css'

type OngletParametres = 'Entreprise' | 'Documents' | 'Sécurité'

export default function Parametres() {
  const { notify, activeStore, resources, setCompanyName, isOwner, refreshData } = useApp()
  const [activeTab, setActiveTab] = useState<OngletParametres>('Entreprise')
  const [company, setCompany] = useState({
    name: '',
    nif: '',
    stat: '',
    phone: '',
    address: '',
    email: '',
  })
  const [vatEnabled, setVatEnabled] = useState(false)
  const [vatRate, setVatRate] = useState('0')
  const [expiryDays, setExpiryDays] = useState('30')
  const [discountCap, setDiscountCap] = useState('5')
  const [idleMinutes, setIdleMinutes] = useState('30')
  const [resetting, setResetting] = useState(false)

  useEffect(() => {
    apiClient.get<Record<string, unknown>>('/business-settings/1/').then(({ data }) => {
      setCompany({
        name: String(data.name ?? ''),
        nif: String(data.nif ?? ''),
        stat: String(data.stat ?? ''),
        phone: String(data.phone ?? ''),
        address: String(data.address ?? ''),
        email: String(data.email ?? ''),
      })
      setVatEnabled(Boolean(data.vat_enabled))
      setVatRate(String(data.vat_rate ?? 0))
      setExpiryDays(String(data.expiry_alert_days ?? 30))
      setDiscountCap(String(data.discount_approval_limit ?? 5))
      setIdleMinutes(String(data.session_timeout_minutes ?? 30))
    }).catch(() => {
      notify('Paramètres indisponibles', 'Impossible de charger la configuration de l’entreprise.', 'error')
    })
  }, [notify])

  async function enregistrerParametres(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault()
    try {
      const formData = new FormData(evenement.currentTarget)
      const requests = [apiClient.patch('/business-settings/1/', {
        ...company,
        vat_enabled: vatEnabled,
        vat_rate: Number(vatRate),
        expiry_alert_days: Number(expiryDays),
        discount_approval_limit: Number(discountCap),
        session_timeout_minutes: Number(idleMinutes),
      })]
      if (activeTab === 'Documents') {
        const store = resources.stores.find((item) => item.name === activeStore)
        if (!store) {
          notify('Magasin requis', 'Sélectionnez un magasin avant de modifier sa facturation.', 'error')
          return
        }
        requests.push(apiClient.patch(`/stores/${store.id}/`, {
          invoice_prefix: String(formData.get('invoice_prefix') ?? '').trim().toUpperCase(),
          invoice_format: formData.get('invoice_format'),
        }))
      }
      await Promise.all(requests)
      setCompanyName(company.name)
      notify('Paramètres enregistrés', 'La configuration a été enregistrée.', 'success')
    } catch {
      notify('Enregistrement impossible', 'Le serveur a refusé la configuration. Vérifiez les valeurs saisies.', 'error')
    }
  }

  async function reinitialiserApplication() {
    if (!window.confirm('Réinitialiser toute l’application ? Toutes les données seront supprimées définitivement, sauf le compte administrateur.')) return
    if (window.prompt('Tapez RESET pour confirmer la réinitialisation définitive.') !== 'RESET') return

    setResetting(true)
    try {
      await apiClient.post('/auth/reset-data/')
      await refreshData()
      setCompanyName('StockManager')
      notify('Réinitialisation terminée', 'Toutes les données ont été supprimées. Le compte administrateur a été conservé.', 'success')
    } catch (error) {
      notify('Réinitialisation impossible', messageErreurApi(error, 'La réinitialisation a été refusée par le serveur.'), 'error')
    } finally {
      setResetting(false)
    }
  }

  return (
    <div className="settings-page">
      <TitrePage eyebrow="Configuration" title="Paramètres" description="Adaptez l’espace de travail à votre entreprise. Seul le propriétaire peut modifier les paramètres sensibles." />
      <div className="settings-layout">
        <nav className="settings-tabs" aria-label="Catégories de paramètres">
          {([
            { name: 'Entreprise', icon: Building2 },
            { name: 'Documents', icon: FileText },
            { name: 'Sécurité', icon: LockKeyhole },
          ] as const).map(({ name, icon: Icon }) => <button type="button" key={name} className={activeTab === name ? 'settings-tab--active' : ''} onClick={() => setActiveTab(name)}><Icon /><span>{name}</span></button>)}
        </nav>
        <form className="settings-form" onSubmit={enregistrerParametres}>
          {activeTab === 'Entreprise' && <>
            <div className="settings-section-heading"><div><h2>Informations de l’entreprise</h2><p>Coordonnées affichées sur les documents commerciaux.</p></div></div>
            <div className="form-grid">
              <label className="form-field form-field--full"><span>Nom de l’entreprise *</span><input required value={company.name} onChange={(evenement) => setCompany({ ...company, name: evenement.target.value })} /></label>
              <label className="form-field"><span>NIF</span><input value={company.nif} onChange={(evenement) => setCompany({ ...company, nif: evenement.target.value })} /></label>
              <label className="form-field"><span>STAT</span><input value={company.stat} onChange={(evenement) => setCompany({ ...company, stat: evenement.target.value })} /></label>
              <label className="form-field"><span>Téléphone</span><input type="tel" inputMode="numeric" autoComplete="tel" placeholder="Saisissez le numéro" maxLength={13} pattern="[0-9]{3} [0-9]{2} [0-9]{3} [0-9]{2}" title="Saisissez 10 chiffres au format 3-2-3-2." value={formaterTelephone(company.phone)} onChange={(evenement) => setCompany({ ...company, phone: formaterTelephone(evenement.target.value) })} /></label>
              <label className="form-field"><span>Adresse e-mail</span><input type="email" value={company.email} onChange={(evenement) => setCompany({ ...company, email: evenement.target.value })} /></label>
              <label className="form-field form-field--full"><span>Adresse</span><input value={company.address} onChange={(evenement) => setCompany({ ...company, address: evenement.target.value })} /></label>
            </div>
            <div className="settings-subsection">
              <div><strong>Taxe sur la valeur ajoutée (TVA)</strong><span>Appliquer la TVA aux nouveaux documents uniquement.</span></div>
              <label className="toggle-switch"><input type="checkbox" checked={vatEnabled} onChange={(evenement) => setVatEnabled(evenement.target.checked)} /><span aria-hidden="true" /></label>
            </div>
            {vatEnabled && <label className="form-field settings-narrow"><span>Taux de TVA (%)</span><input type="number" min="0" max="100" value={vatRate} onChange={(evenement) => setVatRate(evenement.target.value)} /></label>}
            <p className="settings-caution">Les obligations fiscales et les mentions de facture doivent être confirmées avec un expert-comptable avant la mise en production.</p>
          </>}
          {activeTab === 'Documents' && <>
            <div className="settings-section-heading"><div><h2>Facturation & tickets</h2><p>Formats et numérotation des documents par magasin.</p></div></div>
            <div className="form-grid">
              <label className="form-field"><span>Préfixe de facture (magasin actuel)</span><input name="invoice_prefix" maxLength={8} minLength={1} required defaultValue={String(resources.stores.find((item) => item.name === activeStore)?.invoice_prefix ?? '')} key={`invoice-prefix-${String(resources.stores.find((item) => item.name === activeStore)?.id ?? '')}`} /></label>
              <label className="form-field"><span>Format de facture</span><select name="invoice_format" defaultValue={String(resources.stores.find((item) => item.name === activeStore)?.invoice_format ?? 'A4')} key={`invoice-format-${String(resources.stores.find((item) => item.name === activeStore)?.id ?? '')}`}><option value="A4">A4</option><option value="ticket_80mm">Ticket 80 mm</option></select></label>
              <label className="form-field"><span>Alerte de péremption (jours)</span><input type="number" min="1" value={expiryDays} onChange={(evenement) => setExpiryDays(evenement.target.value)} /></label>
              <label className="form-field"><span>Devise</span><input value="Ariary (MGA)" readOnly /></label>
            </div>
            <div className="settings-subsection"><div><strong>Sauvegardes</strong><span>Aucun service de sauvegarde n’est configuré dans l’application.</span></div><span className="settings-status">Non configuré</span></div>
            <p className="settings-caution">Le préfixe et le séquencement continus des factures doivent être validés côté API, sans trous en cas d’annulation.</p>
          </>}
          {activeTab === 'Sécurité' && <>
            <div className="settings-section-heading"><div><h2>Accès & sécurité</h2><p>Règles de sécurité à configurer pour votre entreprise.</p></div><ShieldCheck /></div>
            <div className="form-grid">
              <label className="form-field"><span>Remise sans validation (%)</span><input type="number" min="0" max="100" value={discountCap} onChange={(evenement) => setDiscountCap(evenement.target.value)} /></label>
              <label className="form-field"><span>Déconnexion après inactivité (minutes)</span><input type="number" min="5" value={idleMinutes} onChange={(evenement) => setIdleMinutes(evenement.target.value)} /></label>
              <label className="form-field"><span>Longueur minimale du mot de passe</span><input type="number" min="8" defaultValue="8" /></label>
              <label className="form-field"><span>Blocage après échecs de connexion</span><input value="5 tentatives" readOnly /></label>
            </div>
            <div className="settings-security-note"><LockKeyhole /><span>Le verrouillage, les permissions et la politique de mot de passe doivent être imposés et contrôlés par le serveur. Les paramètres saisis ici ne sont pas encore appliqués côté serveur.</span></div>
            {isOwner && (
              <div className="settings-reset">
                <div><strong>Réinitialiser l’application</strong><span>Supprime définitivement tous les magasins, produits, ventes, autres utilisateurs, stocks et historiques. Le compte administrateur est conservé.</span></div>
                <Bouton variant="danger" icon={<Trash2 />} type="button" disabled={resetting} onClick={() => void reinitialiserApplication()}>
                  {resetting ? 'Réinitialisation…' : 'Réinitialiser toutes les données'}
                </Bouton>
              </div>
            )}
          </>}
          <div className="settings-save"><span>Enregistrement dans cette session</span><Bouton icon={<Save />} type="submit">Enregistrer les modifications</Bouton></div>
        </form>
      </div>
    </div>
  )
}
