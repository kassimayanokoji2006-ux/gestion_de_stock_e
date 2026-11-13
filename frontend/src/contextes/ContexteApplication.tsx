import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { TOUS_MAGASINS, creerMagasinResources, demoMagasinNames, initialResources, initialResourcesByMagasin } from '../donnees/donneesDemo'
import type { ValeurContexteApplication, MouvementCaisse, Notification } from './magasinContexte'
import { ContexteApplication } from './magasinContexte'
import type { EnregistrementDemo, CleRessource } from '../types'

const ressourceKeys: CleRessource[] = [
  'products',
  'stores',
  'suppliers',
  'customers',
  'sales',
  'purchases',
  'stock',
  'receivables',
  'payments',
  'expenses',
  'notifications',
  'users',
  'activity',
]

type SessionCaisse = {
  open: boolean
  openingAmount: number
}

export function FournisseurApplication({ children }: { children: ReactNode }) {
  const [resourcesByStore, setResourcesByStore] = useState(initialResourcesByMagasin)
  const [storeRecords, setStoreRecords] = useState(initialResources.stores)
  const [users, setUsers] = useState(initialResources.users)
  const [activeStore, setActiveStore] = useState('Magasin Analakely')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [signedIn, setSignedIn] = useState(false)
  const [currentAccountId, setCurrentAccountId] = useState('USR-001')
  const [cashSessions, setCashSessions] = useState<Record<string, SessionCaisse>>(() => Object.fromEntries(
    demoMagasinNames.map((magasin) => [magasin, { open: false, openingAmount: 0 }]),
  ))
  const [cashMovementsByStore, setCashMovementsByStore] = useState<Record<string, MouvementCaisse[]>>({})
  const [notices, setNotices] = useState<Notification[]>([])

  const resources = useMemo(() => {
    const scopedStores = activeStore === TOUS_MAGASINS
      ? Object.keys(resourcesByStore)
      : [activeStore]
    const scopedResources = {} as Record<CleRessource, EnregistrementDemo[]>

    for (const cle of ressourceKeys) {
      if (cle === 'stores') {
        scopedResources[cle] = storeRecords
      } else if (cle === 'users') {
        scopedResources[cle] = users
      } else {
        scopedResources[cle] = scopedStores.flatMap((magasin) => resourcesByStore[magasin]?.[cle] ?? [])
      }
    }

    return scopedResources
  }, [activeStore, resourcesByStore, storeRecords, users])

  const companyResources = useMemo(() => {
    const tousResources = {} as Record<CleRessource, EnregistrementDemo[]>
    for (const cle of ressourceKeys) {
      if (cle === 'stores') {
        tousResources[cle] = storeRecords
      } else if (cle === 'users') {
        tousResources[cle] = users
      } else {
        tousResources[cle] = Object.values(resourcesByStore).flatMap((magasinResources) => magasinResources[cle])
      }
    }
    return tousResources
  }, [resourcesByStore, storeRecords, users])
  const ouvrirCaisseStores = Object.entries(cashSessions)
    .filter(([store, session]) => session.open && storeRecords.some((enregistrement) => enregistrement.name === store && enregistrement.status === 'Actif'))
    .map(([store]) => store)
  const ouvrirCaisseSessionCompte = ouvrirCaisseStores.length

  const actuelCompte = users.find((utilisateur) => utilisateur.id === currentAccountId && utilisateur.status === 'Actif') ?? users[0]
  const estOwner = actuelCompte.accountType === 'Propriétaire'
  const compteMagasinIds = useMemo(() => new Set(String(actuelCompte.storeIds ?? '').split(',').filter(Boolean)), [actuelCompte.storeIds])

  const selectionnerActifMagasin = useCallback((magasinNom: string) => {
    if (magasinNom === TOUS_MAGASINS && estOwner) {
      setActiveStore(magasinNom)
      return
    }
    const magasin = storeRecords.find((article) => article.name === magasinNom && article.status === 'Actif')
    if (!magasin || (!estOwner && !compteMagasinIds.has(magasin.id))) return
    setActiveStore(magasinNom)
  }, [compteMagasinIds, estOwner, storeRecords])

  const aAutorisation = useCallback<ValeurContexteApplication['hasPermission']>((autorisation) => {
    if (estOwner) return true
    const granted = new Set(String(actuelCompte.permissions ?? '').split(',').map((article) => article.trim()).filter(Boolean))
    return (Array.isArray(autorisation) ? autorisation : [autorisation]).some((article) => granted.has(article))
  }, [actuelCompte, estOwner])

  const caisseSession = useMemo(() => activeStore === TOUS_MAGASINS
    ? { open: false, openingAmount: 0 }
    : cashSessions[activeStore] ?? { open: false, openingAmount: 0 }, [activeStore, cashSessions])
  const caisseMovements = useMemo(() => activeStore === TOUS_MAGASINS
    ? Object.values(cashMovementsByStore).flat()
    : cashMovementsByStore[activeStore] ?? [], [activeStore, cashMovementsByStore])

  const notifier = useCallback<ValeurContexteApplication['notify']>((titre, message, ton = 'info') => {
    setNotices((actuel) => [...actuel, { id: Date.now() + Math.random(), title: titre, message, tone: ton }])
  }, [])

  const fermerNotification = useCallback((identifiant: number) => {
    setNotices((actuel) => actuel.filter((notification) => notification.id !== identifiant))
  }, [])

  const ajouterEnregistrement = useCallback((cle: CleRessource, enregistrement: EnregistrementDemo) => {
    if (cle === 'stores') {
      const magasinNom = String(enregistrement.name ?? '').trim()
      setStoreRecords((actuel) => [...actuel, enregistrement])
      if (magasinNom) {
        setResourcesByStore((actuel) => actuel[magasinNom]
          ? actuel
          : { ...actuel, [magasinNom]: creerMagasinResources(magasinNom, Object.keys(actuel).length) })
        setCashSessions((actuel) => ({ ...actuel, [magasinNom]: { open: false, openingAmount: 0 } }))
      }
      return
    }
    if (cle === 'users') {
      setUsers((actuel) => [enregistrement, ...actuel])
      return
    }
    if (cle === 'products') {
      if (!activeStore || activeStore === TOUS_MAGASINS || !resourcesByStore[activeStore]) {
        notifier('Magasin requis', 'Sélectionnez un magasin pour définir le stock initial du nouveau produit.', 'error')
        return
      }
      const { shareWithStores, ...produitEnregistrement } = enregistrement
      const partagerEntreMagasins = shareWithStores === true
      const magasinsVisibles = new Set(
        storeRecords
          .filter((magasin) => magasin.status === 'Actif')
          .map((magasin) => String(magasin.name)),
      )
      const magasinsCibles = partagerEntreMagasins
        ? [...magasinsVisibles]
        : [activeStore]
      setResourcesByStore((actuel) => Object.fromEntries(Object.entries(actuel).map(([store, storeResources]) => {
        if (!magasinsCibles.includes(store)) return [store, storeResources]
        const stock = store === activeStore ? Number(enregistrement.stock ?? 0) : 0
        const magasinIdentifiant = store.replace(/[^A-Z0-9]/gi, '').toUpperCase()
        const produit = {
          ...produitEnregistrement,
          id: `${enregistrement.id}-${magasinIdentifiant}`,
          store,
          stock,
          status: stock === 0 ? 'Rupture' : stock <= 12 ? 'Stock bas' : 'Actif',
        }
        return [store, { ...storeResources, products: [produit, ...storeResources.products] }]
      })))
      return
    }

    const enregistrementMagasin = typeof enregistrement.store === 'string' && enregistrement.store !== TOUS_MAGASINS && resourcesByStore[enregistrement.store]
      ? enregistrement.store
      : activeStore
    const selectionneStores = enregistrementMagasin === TOUS_MAGASINS ? Object.keys(resourcesByStore) : [enregistrementMagasin]
    setResourcesByStore((actuel) => {
      const suivant = { ...actuel }
      for (const magasin of selectionneStores) {
        const magasinResources = suivant[magasin] ?? creerMagasinResources(magasin, Object.keys(suivant).length)
        const scopedEnregistrement = {
          ...enregistrement,
          id: enregistrementMagasin === TOUS_MAGASINS ? `${enregistrement.id}-${magasin.replace(/[^A-Z0-9]/gi, '').slice(0, 3).toUpperCase()}` : enregistrement.id,
          magasin,
        }
        suivant[magasin] = { ...magasinResources, [cle]: [scopedEnregistrement, ...magasinResources[cle]] }
      }
      return suivant
    })
  }, [activeStore, resourcesByStore, storeRecords, notifier])

  const mettreAJourEnregistrement = useCallback((cle: CleRessource, enregistrement: EnregistrementDemo) => {
    if (cle === 'users') {
      setUsers((actuel) => actuel.map((utilisateur) => utilisateur.id === enregistrement.id ? enregistrement : utilisateur))
      return
    }
    if (cle === 'stores') {
      const precedent = storeRecords.find((article) => article.id === enregistrement.id)
      const ancienNom = String(precedent?.name ?? '')
      const nouveauNom = String(enregistrement.name ?? ancienNom)
      setStoreRecords((actuel) => actuel.map((article) => article.id === enregistrement.id ? enregistrement : article))
      if (enregistrement.status === 'Inactif' && activeStore === ancienNom) {
        const suivantMagasin = storeRecords.find((article) => article.id !== enregistrement.id && article.status === 'Actif')
        setActiveStore(String(suivantMagasin?.name ?? TOUS_MAGASINS))
      }
      if (ancienNom && nouveauNom && ancienNom !== nouveauNom) {
        setUsers((actuel) => actuel.map((utilisateur) => {
          const attribueStores = String(utilisateur.storeIds ?? '').split(',').filter(Boolean)
          const names = attribueStores.map((magasinIdentifiant) => (
            magasinIdentifiant === enregistrement.id
              ? nouveauNom
              : String(storeRecords.find((magasin) => magasin.id === magasinIdentifiant)?.name ?? '')
          )).filter(Boolean)
          return { ...utilisateur, stores: names.join(', ') }
        }))
        setResourcesByStore((actuel) => {
          const precedentResources = actuel[ancienNom]
          if (!precedentResources) return actuel
          const renamedResources = {} as Record<CleRessource, EnregistrementDemo[]>
          for (const ressourceCle of ressourceKeys) {
            renamedResources[ressourceCle] = ressourceCle === 'stores'
              ? storeRecords.map((article) => article.id === enregistrement.id ? enregistrement : article)
              : precedentResources[ressourceCle].map((article) => ({
                ...article,
                ...(article.store === ancienNom ? { store: nouveauNom } : {}),
              }))
          }
          const suivant = { ...actuel, [nouveauNom]: renamedResources }
          delete suivant[ancienNom]
          return suivant
        })
        setCashSessions((actuel) => {
          const suivant = { ...actuel, [nouveauNom]: actuel[ancienNom] ?? { open: false, openingAmount: 0 } }
          delete suivant[ancienNom]
          return suivant
        })
        setCashMovementsByStore((actuel) => {
          const suivant = { ...actuel, [nouveauNom]: actuel[ancienNom] ?? [] }
          delete suivant[ancienNom]
          return suivant
        })
        setActiveStore((actuel) => actuel === ancienNom ? nouveauNom : actuel)
      }
      return
    }

    if (cle === 'products') {
      const actuelProduit = Object.values(resourcesByStore)
        .flatMap((magasinResources) => magasinResources.products)
        .find((produit) => produit.id === enregistrement.id)
      const produitCode = String(actuelProduit?.code ?? enregistrement.code)
      setResourcesByStore((actuel) => Object.fromEntries(Object.entries(actuel).map(([store, storeResources]) => {
        const existant = storeResources.products.find((produit) => produit.code === produitCode)
        if (!existant) return [store, storeResources]
        const stock = existant.id === enregistrement.id ? Number(enregistrement.stock) : Number(existant.stock)
        return [store, {
          ...storeResources,
          products: storeResources.products.map((produit) => produit.code !== produitCode ? produit : {
            ...enregistrement,
            id: produit.id,
            store,
            stock,
            status: stock === 0 ? 'Rupture' : stock <= 12 ? 'Stock bas' : 'Actif',
          }),
        }]
      })))
      return
    }

    setResourcesByStore((actuel) => {
      const suivant = { ...actuel }
      for (const magasin of Object.keys(actuel)) {
        const magasinResources = actuel[magasin]
        if (magasinResources[cle].some((article) => article.id === enregistrement.id)) {
          suivant[magasin] = {
            ...magasinResources,
            [cle]: magasinResources[cle].map((article) => article.id === enregistrement.id ? enregistrement : article),
          }
        }
      }
      return suivant
    })
  }, [activeStore, resourcesByStore, storeRecords])

  const ajusterMagasinProduitStock = useCallback((magasin: string, code: string, delta: number) => {
    const produit = resourcesByStore[magasin]?.products.find((article) => article.code === code)
    if (!produit) return false

    setResourcesByStore((actuel) => {
      const magasinResources = actuel[magasin]
      if (!magasinResources) return actuel
      const suivantStock = Math.max(0, Number(produit.stock) + delta)
      return {
        ...actuel,
        [magasin]: {
          ...magasinResources,
          products: magasinResources.products.map((article) => article.id === produit.id ? {
            ...article,
            stock: suivantStock,
            status: suivantStock === 0 ? 'Rupture' : suivantStock <= 12 ? 'Stock bas' : 'Actif',
          } : article),
        },
      }
    })
    return true
  }, [resourcesByStore])

  const debutCaisseSession = useCallback((openingMontant: number) => {
    if (!activeStore || activeStore === TOUS_MAGASINS) return
    setCashSessions((actuel) => ({
      ...actuel,
      [activeStore]: { open: true, openingAmount: openingMontant },
    }))
  }, [activeStore])

  const fermerCaisseSession = useCallback(() => {
    if (!activeStore || activeStore === TOUS_MAGASINS) return
    setCashSessions((actuel) => ({
      ...actuel,
      [activeStore]: { ...actuel[activeStore], open: false },
    }))
  }, [activeStore])

  const ajouterCaisseMouvement = useCallback((mouvement: MouvementCaisse) => {
    if (!activeStore || activeStore === TOUS_MAGASINS) return
    setCashMovementsByStore((actuel) => ({
      ...actuel,
      [activeStore]: [mouvement, ...(actuel[activeStore] ?? [])],
    }))
  }, [activeStore])

  const changerDemoCompte = useCallback((compteIdentifiant: string) => {
    const compte = users.find((utilisateur) => utilisateur.id === compteIdentifiant && utilisateur.status === 'Actif')
    if (!compte) return
    setCurrentAccountId(compte.id)
    if (compte.accountType !== 'Propriétaire') {
      const attribueMagasinIds = String(compte.storeIds ?? '').split(',').filter(Boolean)
      const actifAttribueStores = storeRecords.filter((magasin) => attribueMagasinIds.includes(magasin.id) && magasin.status === 'Actif')
      setActiveStore(actifAttribueStores.length === 1 ? String(actifAttribueStores[0].name) : '')
    }
  }, [storeRecords, users])

  const signerOut = useCallback(() => {
    setSignedIn(false)
    setCurrentAccountId('USR-001')
    setActiveStore('Magasin Analakely')
  }, [])

  const valeur = useMemo<ValeurContexteApplication>(() => ({
    resources,
    companyResources,
    openCashSessionCount: ouvrirCaisseSessionCompte,
    openCashStores: ouvrirCaisseStores,
    activeStore,
    setActiveStore: selectionnerActifMagasin,
    currentAccount: actuelCompte,
    isOwner: estOwner,
    hasPermission: aAutorisation,
    switchDemoAccount: changerDemoCompte,
    sidebarOpen,
    setSidebarOpen,
    signedIn,
    signInDemo: () => setSignedIn(true),
    signOut: signerOut,
    notices,
    notify: notifier,
    dismissNotice: fermerNotification,
    addRecord: ajouterEnregistrement,
    updateRecord: mettreAJourEnregistrement,
    adjustStoreProductStock: ajusterMagasinProduitStock,
    cashSessionOpen: caisseSession.open,
    cashOpeningAmount: caisseSession.openingAmount,
    cashMovements: caisseMovements,
    startCashSession: debutCaisseSession,
    closeCashSession: fermerCaisseSession,
    addCashMovement: ajouterCaisseMouvement,
  }), [
    resources,
    companyResources,
    ouvrirCaisseSessionCompte,
    ouvrirCaisseStores,
    activeStore,
    selectionnerActifMagasin,
    actuelCompte,
    estOwner,
    aAutorisation,
    changerDemoCompte,
    signerOut,
    sidebarOpen,
    signedIn,
    notices,
    notifier,
    fermerNotification,
    ajouterEnregistrement,
    mettreAJourEnregistrement,
    ajusterMagasinProduitStock,
    caisseSession,
    caisseMovements,
    debutCaisseSession,
    fermerCaisseSession,
    ajouterCaisseMouvement,
  ])

  return <ContexteApplication.Provider value={valeur}>{children}</ContexteApplication.Provider>
}
