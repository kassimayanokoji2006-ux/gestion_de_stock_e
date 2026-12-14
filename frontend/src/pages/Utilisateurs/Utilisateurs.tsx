import { useMemo, useState, type FormEvent } from 'react'
import { Plus, Search, ShieldCheck, UsersRound } from 'lucide-react'
import axios from 'axios'
import Bouton from '../../composants/commun/Bouton'
import TableauDonnees from '../../composants/commun/TableauDonnees'
import FenetreModale from '../../composants/commun/FenetreModale'
import TitrePage from '../../composants/commun/TitrePage'
import { useApp } from '../../contextes/utiliserApplication'
import { apiClient } from '../../services/api'
import type { EnregistrementDemo } from '../../types'
import { useNavigate } from 'react-router-dom'
import { defaultRolePermissions, permissionGroups } from '../../services/permissions'
import './Utilisateurs.css'

const profiles: Record<string, { role: string; permissionKey: string }> = {
  Responsable: { role: 'manager', permissionKey: 'manager' },
  Caissier: { role: 'cashier', permissionKey: 'cashier' },
  Magasinier: { role: 'storekeeper', permissionKey: 'storekeeper' },
  Comptable: { role: 'accountant', permissionKey: 'accountant' },
  Personnalisé: { role: 'custom', permissionKey: 'custom' },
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

function messageErreurApi(error: unknown) {
  if (axios.isAxiosError<Record<string, unknown>>(error)) {
    const data = error.response?.data
    if (data && typeof data === 'object') {
      const messages = Object.entries(data).flatMap(([field, value]) => {
        const values = Array.isArray(value) ? value : [value]
        return values
          .filter((item): item is string => typeof item === 'string')
          .map((item) => `${field}: ${item}`)
      })
      if (messages.length) return messages.join(' ')
    }
  }
  return error instanceof Error ? error.message : 'Le serveur a refusé la création du compte.'
}

export default function Utilisateurs() {
  const { resources, updateRecord, notify, isOwner, activeStore, refreshData } = useApp()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [isOpen, setIsOpen] = useState(false)
  const [editingUser, setEditingUser] = useState<EnregistrementDemo | null>(null)
  const [profile, setProfile] = useState('Caissier')
  const [selectedPermissions, setSelectedPermissions] = useState<string[]>(defaultRolePermissions.cashier)
  const [selectedStoreIds, setSelectedStoreIds] = useState<string[]>([])
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [discountLimit, setDiscountLimit] = useState('5')
  const [saving, setSaving] = useState(false)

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
    const profileInitial = String(utilisateur?.profile ?? 'Caissier')
    setSelectedPermissions(separerValues(utilisateur?.permissions ?? defaultRolePermissions[profiles[profileInitial]?.permissionKey ?? 'cashier'].join(',')))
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
    const permissionKey = profiles[suivantProfil]?.permissionKey ?? 'custom'
    setSelectedPermissions([...defaultRolePermissions[permissionKey]])
  }

  function toggleAutorisation(code: string) {
    setSelectedPermissions((actuel) => actuel.includes(code)
      ? actuel.filter((permission) => permission !== code)
      : [...actuel, code])
  }

  function toggleModule(codes: string[], selected: boolean) {
    setSelectedPermissions((current) => selected
      ? [...new Set([...current, ...codes])]
      : current.filter((code) => !codes.includes(code)))
  }

  function toggleMagasin(magasinIdentifiant: string) {
    setSelectedStoreIds((actuel) => actuel.includes(magasinIdentifiant)
      ? actuel.filter((identifiant) => identifiant !== magasinIdentifiant)
      : [...actuel, magasinIdentifiant])
  }

  async function enregistrerUtilisateur(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault()
    if (!isOwner) {
      notify('Action réservée au propriétaire', 'Seul le propriétaire peut gérer les comptes utilisateurs.', 'error')
      return
    }
    if (selectedStoreIds.length === 0) {
      notify('Magasin requis', 'Attribuez au moins un magasin à cet utilisateur.', 'error')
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

    if (editingUser) {
      const selectionneStores = resources.stores.filter((magasin) => selectedStoreIds.includes(magasin.id))
      updateRecord('users', {
        ...editingUser,
        name: name.trim(),
        email: email.trim(),
        profile,
        role: profiles[profile]?.role ?? 'custom',
        storeIds: selectionneStores.map((magasin) => magasin.id).join(','),
        stores: selectionneStores.map((magasin) => String(magasin.name)).join(', '),
        permissions: selectedPermissions.join(','),
        discountLimit: Number(discountLimit),
        ...(password ? { password } : {}),
      })
      notify('Modification transmise', 'Le rôle, les permissions et les magasins ont été envoyés au serveur.', 'info')
      fermerEditor()
      return
    }

    setSaving(true)
    try {
      await apiClient.post('/users/', {
        email: normalizedCourriel,
        full_name: name.trim(),
        role: profiles[profile]?.role ?? 'custom',
        status: 'active',
        discount_limit_percent: Number(discountLimit),
        password,
        store_ids: selectedStoreIds.map(Number),
        permissions: selectedPermissions,
      })
      const refreshed = await refreshData()
      fermerEditor()
      notify(
        refreshed ? 'Compte créé' : 'Compte créé, liste non actualisée',
        refreshed ? 'Le nouveau compte apparaît dans la liste.' : 'Actualisez la page pour afficher le compte créé.',
        refreshed ? 'success' : 'error',
      )
    } catch (error) {
      notify('Création impossible', messageErreurApi(error), 'error')
    } finally {
      setSaving(false)
    }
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
          onView={(record) => navigate(`/details/users/${record.id}`, {
            state: {
              record,
              title: String(record.name ?? record.id),
              description: 'Profil, magasins attribués et permissions du compte.',
              fields: columns,
              backTo: '/users',
            },
          })}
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
              <label className="form-field"><span>Rôle *</span><select value={profile} onChange={(evenement) => choisirProfil(evenement.target.value)}>{Object.keys(profiles).map((article) => <option key={article}>{article}</option>)}</select></label>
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
            <details className="permission-customizer">
              <summary>
                <span>Personnaliser les permissions</span>
                <small>{selectedPermissions.length} sélectionnée(s)</small>
              </summary>
              <div className="permission-customizer-content">
                <div className="permission-customizer-actions">
                  <span>{selectedPermissions.length} permission(s) active(s)</span>
                  <Bouton variant="secondary" type="button" onClick={() => choisirProfil(profile)}>Restaurer les droits par défaut</Bouton>
                </div>
                {permissionGroups.map((group) => {
                  const codes = group.permissions.map(({ code }) => code)
                  const selectedCount = codes.filter((code) => selectedPermissions.includes(code)).length
                  return (
                    <details className="permission-module" key={group.module}>
                      <summary>
                        <span>{group.module}</span>
                        <small>{selectedCount}/{codes.length}</small>
                      </summary>
                      <div className="permission-module-content">
                        <div className="permission-module-actions">
                          <button type="button" disabled={selectedCount === codes.length} onClick={() => toggleModule(codes, true)}>Tout sélectionner</button>
                          <button type="button" disabled={selectedCount === 0} onClick={() => toggleModule(codes, false)}>Tout désélectionner</button>
                        </div>
                        <div className="permission-grid">
                          {group.permissions.map(({ code, label }) => (
                            <label key={code}>
                              <input type="checkbox" checked={selectedPermissions.includes(code)} onChange={() => toggleAutorisation(code)} />
                              <span>{label}</span>
                            </label>
                          ))}
                        </div>
                      </div>
                    </details>
                  )
                })}
              </div>
            </details>
            <p className="user-security-note">Compte nominatif : le mot de passe est stocké sous forme hachée par Django. Désactivez un compte pour conserver son historique.</p>
            <div className="form-actions"><Bouton variant="secondary" type="button" disabled={saving} onClick={fermerEditor}>Annuler</Bouton><Bouton type="submit" disabled={saving}>{saving ? 'Création…' : editingUser ? 'Enregistrer les modifications' : 'Créer un utilisateur'}</Bouton></div>
          </form>
        </FenetreModale>
      )}
    </div>
  )
}
