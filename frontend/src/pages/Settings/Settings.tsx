import { useState, type FormEvent } from 'react'
import { Building2, FileText, LockKeyhole, Save, ShieldCheck } from 'lucide-react'
import Button from '../../components/common/Button'
import PageHeading from '../../components/common/PageHeading'
import { useApp } from '../../contexts/useApp'
import './Settings.css'

type SettingsTab = 'Entreprise' | 'Documents' | 'Sécurité'

export default function Settings() {
  const { notify } = useApp()
  const [activeTab, setActiveTab] = useState<SettingsTab>('Entreprise')
  const [company, setCompany] = useState({
    name: 'Entreprise Ravaka',
    nif: '2001847521',
    stat: '47100 11 2021 0 01234',
    phone: '034 12 345 67',
    address: 'Analakely, Antananarivo',
    email: 'contact@entrepriseravaka.mg',
  })
  const [vatEnabled, setVatEnabled] = useState(false)
  const [vatRate, setVatRate] = useState('20')
  const [invoicePrefix, setInvoicePrefix] = useState('ANA')
  const [expiryDays, setExpiryDays] = useState('30')
  const [discountCap, setDiscountCap] = useState('5')
  const [idleMinutes, setIdleMinutes] = useState('30')

  function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    notify('Paramètres enregistrés en démo', 'Ces préférences sont locales à la session et ne modifient pas la configuration serveur.', 'success')
  }

  return (
    <div className="settings-page">
      <PageHeading eyebrow="Configuration" title="Paramètres" description="Adaptez l’espace de travail à votre entreprise. Seul le propriétaire peut modifier les paramètres sensibles." />
      <div className="settings-demo-banner"><span className="demo-dot" /> Configuration locale de démonstration — aucune valeur n’est transmise au serveur.</div>
      <div className="settings-layout">
        <nav className="settings-tabs" aria-label="Catégories de paramètres">
          {([
            { name: 'Entreprise', icon: Building2 },
            { name: 'Documents', icon: FileText },
            { name: 'Sécurité', icon: LockKeyhole },
          ] as const).map(({ name, icon: Icon }) => <button type="button" key={name} className={activeTab === name ? 'settings-tab--active' : ''} onClick={() => setActiveTab(name)}><Icon /><span>{name}</span></button>)}
        </nav>
        <form className="settings-form" onSubmit={saveSettings}>
          {activeTab === 'Entreprise' && <>
            <div className="settings-section-heading"><div><h2>Informations de l’entreprise</h2><p>Coordonnées affichées sur les documents commerciaux.</p></div></div>
            <div className="form-grid">
              <label className="form-field form-field--full"><span>Raison sociale *</span><input required value={company.name} onChange={(event) => setCompany({ ...company, name: event.target.value })} /></label>
              <label className="form-field"><span>NIF</span><input value={company.nif} onChange={(event) => setCompany({ ...company, nif: event.target.value })} /></label>
              <label className="form-field"><span>STAT</span><input value={company.stat} onChange={(event) => setCompany({ ...company, stat: event.target.value })} /></label>
              <label className="form-field"><span>Téléphone</span><input type="tel" value={company.phone} onChange={(event) => setCompany({ ...company, phone: event.target.value })} /></label>
              <label className="form-field"><span>Adresse e-mail</span><input type="email" value={company.email} onChange={(event) => setCompany({ ...company, email: event.target.value })} /></label>
              <label className="form-field form-field--full"><span>Adresse</span><input value={company.address} onChange={(event) => setCompany({ ...company, address: event.target.value })} /></label>
            </div>
            <div className="settings-subsection">
              <div><strong>Taxe sur la valeur ajoutée (TVA)</strong><span>Appliquer la TVA aux nouveaux documents uniquement.</span></div>
              <label className="toggle-switch"><input type="checkbox" checked={vatEnabled} onChange={(event) => setVatEnabled(event.target.checked)} /><span aria-hidden="true" /></label>
            </div>
            {vatEnabled && <label className="form-field settings-narrow"><span>Taux de TVA (%)</span><input type="number" min="0" max="100" value={vatRate} onChange={(event) => setVatRate(event.target.value)} /></label>}
            <p className="settings-caution">Les obligations fiscales et les mentions de facture doivent être confirmées avec un expert-comptable avant la mise en production.</p>
          </>}
          {activeTab === 'Documents' && <>
            <div className="settings-section-heading"><div><h2>Facturation & tickets</h2><p>Formats et numérotation des documents par magasin.</p></div></div>
            <div className="form-grid">
              <label className="form-field"><span>Préfixe de facture (magasin actuel)</span><input maxLength={8} value={invoicePrefix} onChange={(event) => setInvoicePrefix(event.target.value.toUpperCase())} /></label>
              <label className="form-field"><span>Format de facture</span><select defaultValue="A4"><option>A4</option><option>Ticket 80 mm</option></select></label>
              <label className="form-field"><span>Alerte de péremption (jours)</span><input type="number" min="1" value={expiryDays} onChange={(event) => setExpiryDays(event.target.value)} /></label>
              <label className="form-field"><span>Devise</span><input value="Ariary (MGA)" readOnly /></label>
            </div>
            <div className="settings-subsection"><div><strong>Sauvegardes</strong><span>État serveur indisponible : aucune information réelle à afficher.</span></div><span className="settings-status">Non connecté</span></div>
            <p className="settings-caution">Le préfixe et le séquencement continus des factures doivent être validés côté API, sans trous en cas d’annulation.</p>
          </>}
          {activeTab === 'Sécurité' && <>
            <div className="settings-section-heading"><div><h2>Accès & sécurité</h2><p>Seuils indicatifs appliqués uniquement dans cette démonstration.</p></div><ShieldCheck /></div>
            <div className="form-grid">
              <label className="form-field"><span>Remise sans validation (%)</span><input type="number" min="0" max="100" value={discountCap} onChange={(event) => setDiscountCap(event.target.value)} /></label>
              <label className="form-field"><span>Déconnexion après inactivité (minutes)</span><input type="number" min="5" value={idleMinutes} onChange={(event) => setIdleMinutes(event.target.value)} /></label>
              <label className="form-field"><span>Longueur minimale du mot de passe</span><input type="number" min="8" defaultValue="8" /></label>
              <label className="form-field"><span>Blocage après échecs de connexion</span><input value="5 tentatives" readOnly /></label>
            </div>
            <div className="settings-security-note"><LockKeyhole /><span>Le verrouillage, les permissions et la politique de mot de passe doivent être imposés et contrôlés par le serveur. Ces contrôles ne sont pas actifs en mode démonstration.</span></div>
          </>}
          <div className="settings-save"><span>Enregistrement local de démonstration</span><Button icon={<Save />} type="submit">Enregistrer les modifications</Button></div>
        </form>
      </div>
    </div>
  )
}
