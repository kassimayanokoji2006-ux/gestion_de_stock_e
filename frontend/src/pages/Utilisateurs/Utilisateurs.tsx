import { useMemo, useState, type FormEvent } from 'react'
import { Plus, Search, ShieldCheck, UsersRound } from 'lucide-react'
import Bouton from '../../composants/commun/Bouton'
import TableauDonnees from '../../composants/commun/TableauDonnees'
import FenetreModale from '../../composants/commun/FenetreModale'
import TitrePage from '../../composants/commun/TitrePage'
import { useApp } from '../../contextes/utiliserApplication'
import type { EnregistrementDemo } from '../../types'
import './Utilisateurs.css'

const permissions = [
  'Consulter les ventes',
  'Vendre',
  'Historique des ventes',
  'Détails d’une vente',
  'Annuler une vente',
  'Statistiques des ventes',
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
  'Accéder au tableau de bord',
]

const templates: Record<string, string[]> = {
  Caissier: ['Consulter les ventes', 'Vendre', 'Historique des ventes', 'Détails d’une vente', 'Ouvrir et clôturer sa caisse', 'Consulter clients et crédit', 'Accéder au tableau de bord'],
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

function separerValues(valeur: unknown) {
  return String(valeur ?? '').split(',').map((article) => article.trim()).filter(Boolean)
}

export default function Utilisateurs() {
  const { resources, addRecord, updateRecord, notify, isOwner, activeStore } = useApp()
  const [query, setQuery] = useState('')
  const [isOpen, setIsOpen] = useState(false)
  const [editingUser, setEditingUser] = useState<EnregistrementDemo | null>(null)
  const [profile, setProfile] = useState('Caissier')
  const [selectedPermissions, setSelectedPermissions] = useState<string[]>(templates.Caissier)
  const [selectedStoreIds, setSelectedStoreIds] = useState<string[]>([])
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [discountLimit, setDiscountLimit] = useState('5')

  const filteredUsers = useMemo(() => resources.users.filter((utilisateur) => (
    Object.values(utilisateur).some((valeur) => String(valeur).toLocaleLowerCase('fr').includes(query.toLocaleLowerCase('fr')))
  )), [resources.users, query])
  const ownerCompte = resources.users.filter((utilisateur) => utilisateur.accountType === 'Propriétaire').length
  const actifStores = resources.stores.filter((magasin) => magasin.status === 'Actif')

  function fermerEditor() {
    setIsOpen(false)
    setEditingUser(null)
    setName('')
    setEmail('')
    setPassword('')
  }

  function ouvrirEditor(utilisateur?: EnregistrementDemo) {
    setEditingUser(utilisateur ?? null)
    setName(String(utilisateur?.name ?? ''))
    setEmail(String(utilisateur?.email ?? ''))
    setPassword('')
    setProfile(String(utilisateur?.profile ?? 'Caissier'))
    setSelectedPermissions(separerValues(utilisateur?.permissions ?? templates.Caissier.join(',')))
    setSelectedStoreIds(separerValues(utilisateur?.storeIds))
    if (!utilisateur) {
      const selectionneMagasin = resources.stores.find((magasin) => magasin.name === activeStore && magasin.status === 'Actif')
      setSelectedStoreIds([String(selectionneMagasin?.id ?? actifStores[0]?.id ?? '')].filter(Boolean))
      setDiscountLimit('5')
    } else {
      setDiscountLimit(String(utilisateur.discountLimit ?? 5))
    }
    setIsOpen(true)
  }

  function choisirProfil(suivantProfil: string) {
    setProfile(suivantProfil)
    setSelectedPermissions(templates[suivantProfil] ?? [])
  }

  function toggleAutorisation(autorisation: string) {
    setSelectedPermissions((actuel) => actuel.includes(autorisation)
      ? actuel.filter((article) => article !== autorisation)
      : [...actuel, autorisation])
  }

  function toggleMagasin(magasinIdentifiant: string) {
    setSelectedStoreIds((actuel) => actuel.includes(magasinIdentifiant)
      ? actuel.filter((identifiant) => identifiant !== magasinIdentifiant)
      : [...actuel, magasinIdentifiant])
  }

  function enregistrerUtilisateur(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault()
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
    if (!editingUser && password.length < 8) {
      notify('Mot de passe invalide', 'Le mot de passe doit contenir au moins 8 caractères.', 'error')
      return
    }
    const normalizedCourriel = email.trim().toLocaleLowerCase('fr')
    const doublonCourriel = resources.users.some((utilisateur) => (
      utilisateur.id !== editingUser?.id && String(utilisateur.email).trim().toLocaleLowerCase('fr') === normalizedCourriel
    ))
    if (doublonCourriel) {
      notify('Adresse e-mail déjà utilisée', 'Chaque compte utilisateur doit avoir une adresse e-mail unique.', 'error')
      return
    }

    const selectionneStores = resources.stores.filter((magasin) => selectedStoreIds.includes(magasin.id))
    const utilisateurEnregistrement: EnregistrementDemo = {
      ...(editingUser ?? {}),
      id: String(editingUser?.id ?? `USR-${Date.now().toString().slice(-6)}`),
      name: name.trim(),
      email: email.trim(),
      accountType: 'Utilisateur',
      profile,
      storeIds: selectionneStores.map((magasin) => magasin.id).join(','),
      stores: selectionneStores.map((magasin) => String(magasin.name)).join(', '),
      lastSeen: String(editingUser?.lastSeen ?? 'Jamais connecté'),
      status: String(editingUser?.status ?? 'Actif'),
      permissions: selectedPermissions.join(','),
      discountLimit: Number(discountLimit),
      ...(password ? { password } : {}),
    }
    if (editingUser) {
      updateRecord('users', utilisateurEnregistrement)
      notify('Modification transmise', 'Le rôle, le plafond de remise et les magasins ont été envoyés au serveur. Les permissions fines restent gérées par les groupes Django.', 'info')
    } else {
      addRecord('users', utilisateurEnregistrement)
      notify('Création transmise', 'Le compte et son mot de passe initial ont été envoyés au serveur. Configurez ses permissions fines dans les groupes Django.', 'info')
    }
    fermerEditor()
  }

  function toggleUtilisateurStatut(utilisateur: EnregistrementDemo) {
    if (!isOwner || utilisateur.accountType === 'Propriétaire') return
    const disabling = utilisateur.status === 'Actif'
    if (!window.confirm(disabling
      ? `Désactiver le compte de ${String(utilisateur.name)} ? Son historique sera conservé.`
      : `Réactiver le compte de ${String(utilisateur.name)} ?`)) return
    const statut = disabling ? 'Inactif' : 'Actif'
    updateRecord('users', { ...utilisateur, status: statut })
    notify(disabling ? 'Désactivation demandée' : 'Réactivation demandée', 'La modification a été transmise au serveur.', 'info')
  }

  return (
    <div className="users-page">
      <TitrePage
        eyebrow="Administration des accès"
        title="Comptes & permissions"
        description="Le Propriétaire administre les comptes ; chaque Utilisateur reçoit ses permissions et ses magasins."
        actions={isOwner ? <Bouton icon={<Plus />} onClick={() => ouvrirEditor()}>Nouvel utilisateur</Bouton> : undefined}
      />
      <section className="users-overview">
        <article><span><UsersRound /></span><div><strong>{resources.users.filter((utilisateur) => utilisateur.accountType === 'Utilisateur').length}</strong><small>Utilisateurs</small></div></article>
        <article><span><ShieldCheck /></span><div><strong>{ownerCompte}/1</strong><small>Propriétaire unique</small></div></article>
        <article className="owner-reminder"><strong>Rôle propriétaire réservé</strong><p>Le propriétaire ne peut être ni désactivé ni privé de ses droits. Les autres comptes sont des Utilisateurs.</p></article>
      </section>
      <div className="users-toolbar">
        <label className="search-field"><Search /><span className="sr-only">Rechercher un compte</span><input value={query} onChange={(evenement) => setQuery(evenement.target.value)} placeholder="Rechercher un nom, e-mail ou magasin…" /></label>
        <span>{filteredUsers.length} compte(s)</span>
      </div>
      <TableauDonnees
        columns={columns}
        rows={filteredUsers}
        onEdit={isOwner ? ouvrirEditor : undefined}
        onArchive={isOwner ? toggleUtilisateurStatut : undefined}
        canEditRow={(utilisateur) => isOwner && utilisateur.accountType !== 'Propriétaire'}
        canArchiveRow={(utilisateur) => isOwner && utilisateur.accountType !== 'Propriétaire'}
      />
      {isOpen && (
        <FenetreModale
          title={editingUser ? `Modifier ${String(editingUser.name)}` : 'Créer un utilisateur'}
          description="Choisissez un modèle, puis personnalisez ses droits et ses magasins attribués."
          onClose={fermerEditor}
          wide
        >
          <form className="user-form" onSubmit={enregistrerUtilisateur}>
            <div className="form-grid">
              <label className="form-field"><span>Nom complet *</span><input required value={name} onChange={(evenement) => setName(evenement.target.value)} /></label>
              <label className="form-field"><span>E-mail nominatif *</span><input required type="email" value={email} onChange={(evenement) => setEmail(evenement.target.value)} /></label>
              {!editingUser && <label className="form-field"><span>Mot de passe initial *</span><input required minLength={8} type="password" autoComplete="new-password" value={password} onChange={(evenement) => setPassword(evenement.target.value)} /></label>}
              <label className="form-field"><span>Modèle de permissions *</span><select value={profile} onChange={(evenement) => choisirProfil(evenement.target.value)}>{Object.keys(templates).map((article) => <option key={article}>{article}</option>)}</select></label>
              <label className="form-field"><span>Plafond de remise (%)</span><input type="number" min="0" max="100" required value={discountLimit} onChange={(evenement) => setDiscountLimit(evenement.target.value)} /></label>
            </div>
            <fieldset className="permission-fieldset">
              <legend>Magasins attribués * (sélection multiple)</legend>
              {actifStores.length === 0
                ? <p className="user-security-note">Créez ou réactivez un magasin avant d’ajouter un utilisateur.</p>
                : <div className="permission-grid">
                  {actifStores.map((magasin) => (
                    <label key={magasin.id}>
                      <input type="checkbox" checked={selectedStoreIds.includes(magasin.id)} onChange={() => toggleMagasin(magasin.id)} />
                      <span>{String(magasin.name)}</span>
                    </label>
                  ))}
                </div>}
            </fieldset>
            <fieldset className="permission-fieldset">
              <legend>Permissions (modèle modifiable par le Propriétaire)</legend>
              <div className="permission-grid">
                {permissions.map((autorisation) => (
                  <label key={autorisation}>
                    <input type="checkbox" checked={selectedPermissions.includes(autorisation)} onChange={() => toggleAutorisation(autorisation)} />
                    <span>{autorisation}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            {profile === 'Magasinier' && <p className="user-security-note">Le prix d’achat reste limité aux opérations de réception dans le modèle Magasinier.</p>}
            <p className="user-security-note">Compte nominatif : le mot de passe est stocké sous forme hachée par Django. Désactivez un compte pour conserver son historique.</p>
            <div className="form-actions"><Bouton variant="secondary" type="button" onClick={fermerEditor}>Annuler</Bouton><Bouton type="submit">{editingUser ? 'Enregistrer les modifications' : 'Créer un utilisateur'}</Bouton></div>
          </form>
        </FenetreModale>
      )}
    </div>
  )
}
