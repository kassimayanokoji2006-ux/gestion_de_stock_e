import { useMemo, useState, type FormEvent } from 'react'
import { Plus, Search, ShieldCheck, UsersRound } from 'lucide-react'
import Button from '../../components/common/Button'
import DataTable from '../../components/common/DataTable'
import Modal from '../../components/common/Modal'
import PageHeading from '../../components/common/PageHeading'
import { useApp } from '../../contexts/useApp'
import type { DemoRecord } from '../../types'
import './Users.css'

const permissions = [
  'Vendre',
  'Annuler une vente',
  'Voir prix d’achat et marges',
  'Gérer produits et prix',
  'Réceptions et mouvements de stock',
  'Ajuster le stock et valider les inventaires',
  'Achats et fournisseurs',
  'Ouvrir et clôturer la caisse',
  'Clients et crédit',
  'Dépenses',
  'Rapports et exports',
]

const templates: Record<string, string[]> = {
  Caissier: ['Vendre', 'Ouvrir et clôturer la caisse', 'Clients et crédit'],
  Magasinier: ['Voir prix d’achat et marges', 'Gérer produits et prix', 'Réceptions et mouvements de stock', 'Achats et fournisseurs'],
  Comptable: ['Voir prix d’achat et marges', 'Achats et fournisseurs', 'Clients et crédit', 'Dépenses', 'Rapports et exports'],
  Gérant: [...permissions],
}

const columns = [
  { key: 'name', label: 'Utilisateur' },
  { key: 'email', label: 'E-mail' },
  { key: 'profile', label: 'Modèle appliqué' },
  { key: 'stores', label: 'Magasins' },
  { key: 'lastSeen', label: 'Dernière activité' },
  { key: 'status', label: 'Statut' },
]

export default function Users() {
  const { resources, addRecord, notify } = useApp()
  const [query, setQuery] = useState('')
  const [isOpen, setIsOpen] = useState(false)
  const [profile, setProfile] = useState('Caissier')
  const [selectedPermissions, setSelectedPermissions] = useState<string[]>(templates.Caissier)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [store, setStore] = useState('Magasin Analakely')
  const [discountLimit, setDiscountLimit] = useState('5')

  const filteredUsers = useMemo(() => resources.users.filter((user) => (
    Object.values(user).some((value) => String(value).toLocaleLowerCase('fr').includes(query.toLocaleLowerCase('fr')))
  )), [resources.users, query])

  function chooseProfile(nextProfile: string) {
    setProfile(nextProfile)
    setSelectedPermissions(templates[nextProfile] ?? [])
  }

  function togglePermission(permission: string) {
    setSelectedPermissions((current) => current.includes(permission)
      ? current.filter((item) => item !== permission)
      : [...current, permission])
  }

  function addUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (selectedPermissions.length === 0) {
      notify('Permissions requises', 'Cochez au moins une permission pour ce compte.', 'error')
      return
    }
    const record: DemoRecord = {
      id: `USR-${Date.now().toString().slice(-5)}`,
      name: name.trim(),
      email: email.trim(),
      profile,
      stores: store,
      lastSeen: 'Jamais connecté',
      status: 'Actif',
      permissions: selectedPermissions.join(', '),
      discountLimit: Number(discountLimit),
    }
    addRecord('users', record)
    setIsOpen(false)
    setName('')
    setEmail('')
    notify('Utilisateur ajouté en démo', 'Aucun compte réel n’a été créé ; les droits ne sont pas transmis à un serveur.', 'success')
  }

  return (
    <div className="users-page">
      <PageHeading eyebrow="Accès & permissions" title="Utilisateurs" description="Préparez les accès par personne et par magasin. Le propriétaire conserve tous les droits." actions={<Button icon={<Plus />} onClick={() => setIsOpen(true)}>Nouvel utilisateur</Button>} />
      <div className="users-demo-banner"><span className="demo-dot" /> Comptes et permissions de démonstration — sans authentification ni contrôle serveur.</div>
      <section className="users-overview">
        <article><span><UsersRound /></span><div><strong>{resources.users.length}</strong><small>Comptes exemples</small></div></article>
        <article><span><ShieldCheck /></span><div><strong>4</strong><small>Modèles de permissions</small></div></article>
        <article className="owner-reminder"><strong>Compte propriétaire</strong><p>Le propriétaire ne peut pas être désactivé ni privé de ses droits.</p></article>
      </section>
      <div className="users-toolbar">
        <label className="search-field"><Search /><span className="sr-only">Rechercher un utilisateur</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Rechercher un utilisateur…" /></label>
        <span>{filteredUsers.length} compte(s)</span>
      </div>
      <DataTable columns={columns} rows={filteredUsers} />
      {isOpen && <Modal title="Créer un utilisateur" description="Le compte et les permissions sont enregistrés dans la démonstration locale uniquement." onClose={() => setIsOpen(false)} wide>
        <form className="user-form" onSubmit={addUser}>
          <div className="form-grid">
            <label className="form-field"><span>Nom complet *</span><input required value={name} onChange={(event) => setName(event.target.value)} /></label>
            <label className="form-field"><span>E-mail *</span><input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} /></label>
            <label className="form-field"><span>Modèle prédéfini *</span><select value={profile} onChange={(event) => chooseProfile(event.target.value)}>{Object.keys(templates).map((item) => <option key={item}>{item}</option>)}</select></label>
            <label className="form-field"><span>Magasin attribué *</span><select value={store} onChange={(event) => setStore(event.target.value)}><option>Magasin Analakely</option><option>Dépôt Ivato</option><option>Magasin Toamasina</option><option>Tous les magasins</option></select></label>
            <label className="form-field"><span>Plafond de remise (%)</span><input type="number" min="0" max="100" value={discountLimit} onChange={(event) => setDiscountLimit(event.target.value)} /></label>
          </div>
          <fieldset className="permission-fieldset">
            <legend>Permissions (modifiable après application du modèle)</legend>
            <div className="permission-grid">
              {permissions.map((permission) => <label key={permission}><input type="checkbox" checked={selectedPermissions.includes(permission)} onChange={() => togglePermission(permission)} /><span>{permission}</span></label>)}
            </div>
          </fieldset>
          <p className="user-security-note">La vérification effective de ces droits doit être implémentée dans l’API avant usage en production.</p>
          <div className="form-actions"><Button variant="secondary" type="button" onClick={() => setIsOpen(false)}>Annuler</Button><Button type="submit">Créer en mode démo</Button></div>
        </form>
      </Modal>}
    </div>
  )
}
