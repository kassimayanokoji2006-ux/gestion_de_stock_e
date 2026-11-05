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
  'Gérer les produits et les prix',
  'Réceptions et mouvements de stock',
  'Ajuster le stock et valider les inventaires',
  'Achats et fournisseurs',
  'Ouvrir et clôturer sa caisse',
  'Consulter clients et crédit',
  'Gérer clients et crédit',
  'Dépenses',
  'Rapports et exports',
  'Valider les remises au-delà du plafond',
  'Valider les ventes sous le prix d’achat',
  'Débloquer un crédit',
  'Clôture forcée de caisse',
]

const templates: Record<string, string[]> = {
  Caissier: ['Vendre', 'Ouvrir et clôturer sa caisse', 'Consulter clients et crédit'],
  Magasinier: [
    'Gérer les produits et les prix',
    'Réceptions et mouvements de stock',
    'Achats et fournisseurs',
  ],
  Comptable: [
    'Voir prix d’achat et marges',
    'Achats et fournisseurs',
    'Gérer clients et crédit',
    'Dépenses',
    'Rapports et exports',
  ],
  Gérant: [...permissions],
}

const columns = [
  { key: 'name', label: 'Utilisateur' },
  { key: 'email', label: 'E-mail' },
  { key: 'accountType', label: 'Type de compte' },
  { key: 'profile', label: 'Modèle initial' },
  { key: 'stores', label: 'Magasins attribués' },
  { key: 'lastSeen', label: 'Dernière activité' },
  { key: 'status', label: 'Statut' },
]

function splitValues(value: unknown) {
  return String(value ?? '').split(',').map((item) => item.trim()).filter(Boolean)
}

export default function Users() {
  const { resources, addRecord, updateRecord, notify, isOwner, activeStore } = useApp()
  const [query, setQuery] = useState('')
  const [isOpen, setIsOpen] = useState(false)
  const [editingUser, setEditingUser] = useState<DemoRecord | null>(null)
  const [profile, setProfile] = useState('Caissier')
  const [selectedPermissions, setSelectedPermissions] = useState<string[]>(templates.Caissier)
  const [selectedStoreIds, setSelectedStoreIds] = useState<string[]>([])
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [discountLimit, setDiscountLimit] = useState('5')

  const filteredUsers = useMemo(() => resources.users.filter((user) => (
    Object.values(user).some((value) => String(value).toLocaleLowerCase('fr').includes(query.toLocaleLowerCase('fr')))
  )), [resources.users, query])
  const ownerCount = resources.users.filter((user) => user.accountType === 'Propriétaire').length
  const activeStores = resources.stores.filter((store) => store.status === 'Actif')

  function closeEditor() {
    setIsOpen(false)
    setEditingUser(null)
    setName('')
    setEmail('')
  }

  function openEditor(user?: DemoRecord) {
    setEditingUser(user ?? null)
    setName(String(user?.name ?? ''))
    setEmail(String(user?.email ?? ''))
    setProfile(String(user?.profile ?? 'Caissier'))
    setSelectedPermissions(splitValues(user?.permissions ?? templates.Caissier.join(',')))
    setSelectedStoreIds(splitValues(user?.storeIds))
    if (!user) {
      const selectedStore = resources.stores.find((store) => store.name === activeStore && store.status === 'Actif')
      setSelectedStoreIds([String(selectedStore?.id ?? activeStores[0]?.id ?? '')].filter(Boolean))
      setDiscountLimit('5')
    } else {
      setDiscountLimit(String(user.discountLimit ?? 5))
    }
    setIsOpen(true)
  }

  function chooseProfile(nextProfile: string) {
    setProfile(nextProfile)
    setSelectedPermissions(templates[nextProfile] ?? [])
  }

  function togglePermission(permission: string) {
    setSelectedPermissions((current) => current.includes(permission)
      ? current.filter((item) => item !== permission)
      : [...current, permission])
  }

  function toggleStore(storeId: string) {
    setSelectedStoreIds((current) => current.includes(storeId)
      ? current.filter((id) => id !== storeId)
      : [...current, storeId])
  }

  function saveUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!isOwner) {
      notify('Action réservée au propriétaire', 'Seul le propriétaire peut gérer les comptes utilisateurs.', 'error')
      return
    }
    if (selectedStoreIds.length === 0) {
      notify('Magasin requis', 'Attribuez au moins un magasin à cet utilisateur.', 'error')
      return
    }
    if (selectedPermissions.length === 0) {
      notify('Permissions requises', 'Cochez au moins une permission pour ce compte.', 'error')
      return
    }
    const normalizedEmail = email.trim().toLocaleLowerCase('fr')
    const duplicateEmail = resources.users.some((user) => (
      user.id !== editingUser?.id && String(user.email).trim().toLocaleLowerCase('fr') === normalizedEmail
    ))
    if (duplicateEmail) {
      notify('Adresse e-mail déjà utilisée', 'Chaque compte utilisateur doit avoir une adresse e-mail unique.', 'error')
      return
    }

    const selectedStores = resources.stores.filter((store) => selectedStoreIds.includes(store.id))
    const userRecord: DemoRecord = {
      ...(editingUser ?? {}),
      id: String(editingUser?.id ?? `USR-${Date.now().toString().slice(-6)}`),
      name: name.trim(),
      email: email.trim(),
      accountType: 'Utilisateur',
      profile,
      storeIds: selectedStores.map((store) => store.id).join(','),
      stores: selectedStores.map((store) => String(store.name)).join(', '),
      lastSeen: String(editingUser?.lastSeen ?? 'Jamais connecté'),
      status: String(editingUser?.status ?? 'Actif'),
      permissions: selectedPermissions.join(','),
      discountLimit: Number(discountLimit),
    }
    if (editingUser) {
      updateRecord('users', userRecord)
      notify('Utilisateur modifié en démo', 'Les magasins et permissions ont été mis à jour localement. Les contrôles réels doivent être appliqués par le serveur.', 'success')
    } else {
      addRecord('users', userRecord)
      notify('Utilisateur créé en démo', 'Aucun mot de passe ni accès serveur n’a été créé ; la gestion reste locale à cette session.', 'success')
    }
    closeEditor()
  }

  function toggleUserStatus(user: DemoRecord) {
    if (!isOwner || user.accountType === 'Propriétaire') return
    const disabling = user.status === 'Actif'
    if (!window.confirm(disabling
      ? `Désactiver le compte de ${String(user.name)} ? Son historique sera conservé.`
      : `Réactiver le compte de ${String(user.name)} ?`)) return
    const status = disabling ? 'Inactif' : 'Actif'
    updateRecord('users', { ...user, status })
    notify(disabling ? 'Compte désactivé en démo' : 'Compte réactivé en démo', 'Le compte est conservé avec son historique.', 'success')
  }

  return (
    <div className="users-page">
      <PageHeading
        eyebrow="Administration des accès"
        title="Comptes & permissions"
        description="Le Propriétaire administre les comptes ; chaque Utilisateur reçoit ses permissions et ses magasins."
        actions={isOwner ? <Button icon={<Plus />} onClick={() => openEditor()}>Nouvel utilisateur</Button> : undefined}
      />
      <div className="users-demo-banner"><span className="demo-dot" /> Comptes de démonstration. La connexion, les mots de passe et les droits réels nécessitent l’API sécurisée.</div>
      <section className="users-overview">
        <article><span><UsersRound /></span><div><strong>{resources.users.filter((user) => user.accountType === 'Utilisateur').length}</strong><small>Utilisateurs</small></div></article>
        <article><span><ShieldCheck /></span><div><strong>{ownerCount}/1</strong><small>Propriétaire unique</small></div></article>
        <article className="owner-reminder"><strong>Rôle propriétaire réservé</strong><p>Le propriétaire ne peut être ni désactivé ni privé de ses droits. Les autres comptes sont des Utilisateurs.</p></article>
      </section>
      <div className="users-toolbar">
        <label className="search-field"><Search /><span className="sr-only">Rechercher un compte</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Rechercher un nom, e-mail ou magasin…" /></label>
        <span>{filteredUsers.length} compte(s)</span>
      </div>
      <DataTable
        columns={columns}
        rows={filteredUsers}
        onEdit={isOwner ? openEditor : undefined}
        onArchive={isOwner ? toggleUserStatus : undefined}
        canEditRow={(user) => isOwner && user.accountType !== 'Propriétaire'}
        canArchiveRow={(user) => isOwner && user.accountType !== 'Propriétaire'}
      />
      {isOpen && (
        <Modal
          title={editingUser ? `Modifier ${String(editingUser.name)}` : 'Créer un utilisateur'}
          description="Choisissez un modèle, puis personnalisez ses droits et ses magasins attribués."
          onClose={closeEditor}
          wide
        >
          <form className="user-form" onSubmit={saveUser}>
            <div className="form-grid">
              <label className="form-field"><span>Nom complet *</span><input required value={name} onChange={(event) => setName(event.target.value)} /></label>
              <label className="form-field"><span>E-mail nominatif *</span><input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} /></label>
              <label className="form-field"><span>Modèle de permissions *</span><select value={profile} onChange={(event) => chooseProfile(event.target.value)}>{Object.keys(templates).map((item) => <option key={item}>{item}</option>)}</select></label>
              <label className="form-field"><span>Plafond de remise (%)</span><input type="number" min="0" max="100" required value={discountLimit} onChange={(event) => setDiscountLimit(event.target.value)} /></label>
            </div>
            <fieldset className="permission-fieldset">
              <legend>Magasins attribués * (sélection multiple)</legend>
              {activeStores.length === 0
                ? <p className="user-security-note">Créez ou réactivez un magasin avant d’ajouter un utilisateur.</p>
                : <div className="permission-grid">
                  {activeStores.map((store) => (
                    <label key={store.id}>
                      <input type="checkbox" checked={selectedStoreIds.includes(store.id)} onChange={() => toggleStore(store.id)} />
                      <span>{String(store.name)} · {String(store.type)}</span>
                    </label>
                  ))}
                </div>}
            </fieldset>
            <fieldset className="permission-fieldset">
              <legend>Permissions (modèle modifiable par le Propriétaire)</legend>
              <div className="permission-grid">
                {permissions.map((permission) => (
                  <label key={permission}>
                    <input type="checkbox" checked={selectedPermissions.includes(permission)} onChange={() => togglePermission(permission)} />
                    <span>{permission}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            {profile === 'Magasinier' && <p className="user-security-note">Le prix d’achat reste limité aux opérations de réception dans le modèle Magasinier.</p>}
            <p className="user-security-note">Compte nominatif : ne partagez pas le mot de passe. Le compte ne sera jamais supprimé ; désactivez-le pour conserver son historique. L’API devra créer et sécuriser les identifiants.</p>
            <div className="form-actions"><Button variant="secondary" type="button" onClick={closeEditor}>Annuler</Button><Button type="submit">{editingUser ? 'Enregistrer les modifications' : 'Créer en mode démo'}</Button></div>
          </form>
        </Modal>
      )}
    </div>
  )
}
