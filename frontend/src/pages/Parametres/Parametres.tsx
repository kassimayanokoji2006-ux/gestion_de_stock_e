import { useState, type FormEvent } from 'react'
import { Building2, FileText, LockKeyhole, Save, ShieldCheck } from 'lucide-react'
import Bouton from '../../composants/commun/Bouton'
import TitrePage from '../../composants/commun/TitrePage'
import { useApp } from '../../contextes/utiliserApplication'
import './Parametres.css'

type OngletParametres = 'Entreprise' | 'Documents' | 'Sécurité'

export default function Parametres() {
  const { notify } = useApp()
  const [activeTab, setActiveTab] = useState<OngletParametres>('Entreprise')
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

  function enregistrerParametres(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault()
    notify('Paramètres enregistrés', 'Ces préférences restent dans cette session et ne modifient pas la configuration serveur.', 'success')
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
              <label className="form-field form-field--full"><span>Raison sociale *</span><input required value={company.name} onChange={(evenement) => setCompany({ ...company, name: evenement.target.value })} /></label>
              <label className="form-field"><span>NIF</span><input value={company.nif} onChange={(evenement) => setCompany({ ...company, nif: evenement.target.value })} /></label>
              <label className="form-field"><span>STAT</span><input value={company.stat} onChange={(evenement) => setCompany({ ...company, stat: evenement.target.value })} /></label>
              <label className="form-field"><span>Téléphone</span><input type="tel" value={company.phone} onChange={(evenement) => setCompany({ ...company, phone: evenement.target.value })} /></label>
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
              <label className="form-field"><span>Préfixe de facture (magasin actuel)</span><input maxLength={8} value={invoicePrefix} onChange={(evenement) => setInvoicePrefix(evenement.target.value.toUpperCase())} /></label>
              <label className="form-field"><span>Format de facture</span><select defaultValue="A4"><option>A4</option><option>Ticket 80 mm</option></select></label>
              <label className="form-field"><span>Alerte de péremption (jours)</span><input type="number" min="1" value={expiryDays} onChange={(evenement) => setExpiryDays(evenement.target.value)} /></label>
              <label className="form-field"><span>Devise</span><input value="Ariary (MGA)" readOnly /></label>
            </div>
            <div className="settings-subsection"><div><strong>Sauvegardes</strong><span>État serveur indisponible : aucune information réelle à afficher.</span></div><span className="settings-status">Non connecté</span></div>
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
          </>}
          <div className="settings-save"><span>Enregistrement dans cette session</span><Bouton icon={<Save />} type="submit">Enregistrer les modifications</Bouton></div>
        </form>
      </div>
    </div>
  )
}
