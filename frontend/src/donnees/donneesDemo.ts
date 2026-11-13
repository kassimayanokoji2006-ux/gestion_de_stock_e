import type { EnregistrementDemo, CleRessource } from '../types'

export const initialResources: Record<CleRessource, EnregistrementDemo[]> = {
  products: [
    { id: 'P-1042', code: 'P-1042', name: 'Ciment Portland 50 kg', category: 'Matériaux', stock: 84, unit: 'sac', price: 38500, purchaseCost: 30100, status: 'Actif' },
    { id: 'P-1038', code: 'P-1038', name: 'Peinture blanche 20 L', category: 'Peinture', stock: 12, unit: 'bidon', price: 142000, purchaseCost: 112000, status: 'Stock bas' },
    { id: 'P-1017', code: 'P-1017', name: 'Tôle galvanisée 2 m', category: 'Couverture', stock: 156, unit: 'pièce', price: 47000, purchaseCost: 35200, status: 'Actif' },
    { id: 'P-1009', code: 'P-1009', name: 'Clous 70 mm', category: 'Quincaillerie', stock: 4, unit: 'kg', price: 9500, purchaseCost: 6800, status: 'Stock bas' },
    { id: 'P-1004', code: 'P-1004', name: 'Tuyau PVC 100 mm', category: 'Plomberie', stock: 0, unit: 'barre', price: 26500, purchaseCost: 18800, status: 'Rupture' },
    { id: 'P-0996', code: 'P-0996', name: 'Câble électrique 2,5 mm²', category: 'Électricité', stock: 63, unit: 'mètre', price: 3200, purchaseCost: 2100, status: 'Actif' },
  ],
  stores: [
    { id: 'MAG-01', name: 'Magasin Analakely', manager: 'Rado R.', location: 'Antananarivo', status: 'Actif' },
    { id: 'MAG-02', name: 'Magasin Ivato', manager: 'Mialy N.', location: 'Antananarivo', status: 'Actif' },
    { id: 'MAG-03', name: 'Magasin Toamasina', manager: 'Hery T.', location: 'Toamasina', status: 'Actif' },
    { id: 'MAG-04', name: 'Dépôt central', manager: 'Responsable du dépôt', location: 'Antananarivo', status: 'Actif' },
  ],
  suppliers: [
    { id: 'FOU-018', name: 'Bati Distribution', contact: '034 12 345 67', purchases: 18, balance: 2450000, status: 'À jour' },
    { id: 'FOU-012', name: 'Quincaillerie Centrale', contact: '032 44 567 89', purchases: 12, balance: 780000, status: 'À payer' },
    { id: 'FOU-009', name: 'Matériaux du Port', contact: '033 77 012 34', purchases: 9, balance: 0, status: 'À jour' },
  ],
  customers: [
    { id: 'CLI-204', name: 'Entreprise Ravaka', type: 'Gros', phone: '034 55 123 45', balance: 1875000, creditLimit: 5000000, status: 'À jour' },
    { id: 'CLI-203', name: 'Haja R.', type: 'Détail', phone: '032 11 222 33', balance: 0, creditLimit: 0, status: 'Actif' },
    { id: 'CLI-198', name: 'Construction Mamy', type: 'Gros', phone: '033 45 678 90', balance: 940000, creditLimit: 1500000, status: 'En retard' },
  ],
  sales: [
    { id: 'FAC-2026-126', customer: 'Haja R.', seller: 'Hery T.', store: 'Magasin Analakely', total: 147000, date: '04/11/2026, 10:16', method: 'Espèces', status: 'Payée' },
    { id: 'FAC-2026-125', customer: 'Entreprise Ravaka', seller: 'Rado R.', store: 'Magasin Analakely', total: 525000, date: '04/11/2026, 09:48', method: 'MVola', status: 'Payée' },
    { id: 'FAC-2026-124', customer: 'Construction Mamy', seller: 'Rado R.', store: 'Magasin Analakely', total: 1260000, date: '03/11/2026, 16:22', method: 'Crédit', status: 'En cours' },
  ],
  purchases: [
    { id: 'ACH-2026-041', supplier: 'Bati Distribution', date: '04/11/2026', store: 'Magasin Ivato', amount: 5840000, status: 'Reçu' },
    { id: 'ACH-2026-040', supplier: 'Quincaillerie Centrale', date: '03/11/2026', store: 'Magasin Analakely', amount: 1275000, status: 'En attente' },
    { id: 'ACH-2026-039', supplier: 'Matériaux du Port', date: '02/11/2026', store: 'Magasin Ivato', amount: 3620000, status: 'Partiel' },
  ],
  stock: [
    { id: 'MVT-5812', product: 'Ciment Portland 50 kg', type: 'Réception', quantity: 60, store: 'Magasin Ivato', date: '04/11/2026', status: 'Validé' },
    { id: 'MVT-5811', product: 'Tôle galvanisée 2 m', type: 'Transfert', quantity: -24, store: 'Magasin Analakely', date: '04/11/2026', status: 'En transit' },
    { id: 'MVT-5808', product: 'Clous 70 mm', type: 'Ajustement', quantity: -2, store: 'Magasin Analakely', date: '03/11/2026', status: 'À valider' },
  ],
  receivables: [
    { id: 'FAC-2026-122', customer: 'Entreprise Ravaka', dueDate: '20/11/2026', amount: 1875000, paid: 500000, status: 'En cours' },
    { id: 'FAC-2026-117', customer: 'Construction Mamy', dueDate: '28/10/2026', amount: 940000, paid: 0, status: 'En retard' },
    { id: 'FAC-2026-114', customer: 'Mamy Bâtiment', dueDate: '18/11/2026', amount: 620000, paid: 200000, status: 'En cours' },
  ],
  payments: [
    { id: 'PAY-0912', party: 'Entreprise Ravaka', method: 'MVola', reference: 'MV-882914', amount: 500000, date: '04/11/2026', status: 'À vérifier' },
    { id: 'PAY-0911', party: 'Haja R.', method: 'Espèces', reference: '—', amount: 147000, date: '04/11/2026', status: 'Confirmé' },
    { id: 'PAY-0908', party: 'Matériaux du Port', method: 'Virement', reference: 'VIR-2501', amount: 1200000, date: '03/11/2026', status: 'Confirmé' },
  ],
  expenses: [
    { id: 'DEP-2026-087', category: 'Transport', description: 'Livraison de marchandises — Analakely', amount: 180000, method: 'Espèces', date: '04/11/2026', status: 'Validée' },
    { id: 'DEP-2026-086', category: 'Électricité', description: 'Facture JIRAMA — octobre', amount: 285000, method: 'MVola', date: '03/11/2026', status: 'En attente' },
    { id: 'DEP-2026-084', category: 'Loyer', description: 'Magasin Analakely — novembre', amount: 1200000, method: 'Virement', date: '01/11/2026', status: 'Validée' },
  ],
  notifications: [
    { id: 'ALT-014', title: 'Stock bas : peinture blanche 20 L', detail: '12 bidons restants · Seuil : 20', date: 'Aujourd’hui, 09:14', status: 'Non lue' },
    { id: 'ALT-013', title: 'Facture en retard : Construction Mamy', detail: '940 000 Ar · Échéance dépassée de 7 jours', date: 'Aujourd’hui, 08:42', status: 'Non lue' },
    { id: 'ALT-012', title: 'Paiement MVola à vérifier', detail: 'Référence MV-882914 · Entreprise Ravaka', date: 'Hier, 16:30', status: 'Lue' },
    { id: 'ALT-011', title: 'Écart de stock à valider', detail: 'Clous 70 mm · Magasin Analakely', date: 'Hier, 14:05', status: 'Non lue' },
  ],
  users: [
    { id: 'USR-001', name: 'Rado R.', email: 'rado@stockmanager.mg', accountType: 'Propriétaire', profile: '—', storeIds: '', stores: 'Tous les magasins', permissions: '*', lastSeen: 'En ligne', status: 'Actif' },
    { id: 'USR-002', name: 'Mialy N.', email: 'mialy@stockmanager.mg', accountType: 'Utilisateur', profile: 'Magasinier', storeIds: 'MAG-02', stores: 'Magasin Ivato', permissions: 'Réceptions et mouvements de stock,Achats et fournisseurs', lastSeen: 'Aujourd’hui', status: 'Actif' },
    { id: 'USR-003', name: 'Hery T.', email: 'hery@stockmanager.mg', accountType: 'Utilisateur', profile: 'Caissier', storeIds: 'MAG-03', stores: 'Magasin Toamasina', permissions: 'Vendre,Ouvrir et clôturer sa caisse,Consulter clients et crédit', discountLimit: 5, lastSeen: 'Hier', status: 'Actif' },
    { id: 'USR-004', name: 'Responsable dépôt central', email: 'depot@stockmanager.mg', accountType: 'Utilisateur', profile: 'Magasinier', storeIds: 'MAG-04', stores: 'Dépôt central', permissions: 'Réceptions et mouvements de stock', lastSeen: 'En ligne', status: 'Actif' },
  ],
  activity: [
    { id: 'ACT-881', actor: 'Rado R.', action: 'Mise à jour du prix', detail: 'Ciment Portland 50 kg · 37 000 → 38 500 Ar', date: 'Aujourd’hui, 09:32', status: 'Traçable' },
    { id: 'ACT-880', actor: 'Mialy N.', action: 'Réception de stock', detail: 'ACH-2026-041 · 60 articles', date: 'Aujourd’hui, 09:10', status: 'Traçable' },
    { id: 'ACT-879', actor: 'Hery T.', action: 'Vente comptant', detail: 'FAC-2026-122 · 147 000 Ar', date: 'Aujourd’hui, 08:46', status: 'Traçable' },
  ],
}

export const tableauDeBordVentes = [
  { day: 'Lun', sales: 2450000, purchases: 1620000 },
  { day: 'Mar', sales: 3180000, purchases: 1980000 },
  { day: 'Mer', sales: 2760000, purchases: 2350000 },
  { day: 'Jeu', sales: 3920000, purchases: 2180000 },
  { day: 'Ven', sales: 3410000, purchases: 1760000 },
  { day: 'Sam', sales: 4680000, purchases: 2920000 },
  { day: 'Dim', sales: 2150000, purchases: 1210000 },
]

export const TOUS_MAGASINS = 'Tous les magasins'
export const DEPOT_CENTRAL = 'Dépôt central'
export const demoMagasinNames = initialResources.stores.map((magasin) => String(magasin.name))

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

const magasinProfiles = [
  { suffix: 'ANA', valueFactor: 1, stockOffsets: [0, 0, 0, 0, 0, 0] },
  { suffix: 'IVA', valueFactor: 0.72, stockOffsets: [26, -4, 40, 5, 8, 10] },
  { suffix: 'TOA', valueFactor: 0.88, stockOffsets: [-18, 3, -50, 0, 4, -21] },
]

export function creerMagasinResources(magasinNom: string, magasinIndice: number): Record<CleRessource, EnregistrementDemo[]> {
  const profilIndice = magasinIndice % magasinProfiles.length
  const modele = magasinProfiles[profilIndice]
  const cycle = Math.floor(magasinIndice / magasinProfiles.length)
  const profil = {
    ...modele,
    valueFactor: Math.max(0.55, modele.valueFactor * (1 - cycle * 0.06)),
    stockOffsets: modele.stockOffsets.map((decalage, indice) => (
      decalage + (cycle > 0 ? ((magasinIndice + 1) * (indice + 3)) % 17 - 8 : 0)
    )),
  }
  const suffix = magasinIndice < magasinProfiles.length ? profil.suffix : `MAG${magasinIndice + 1}`
  const scopedResources = {} as Record<CleRessource, EnregistrementDemo[]>

  for (const cle of ressourceKeys) {
    if (cle === 'stores') {
      scopedResources[cle] = initialResources[cle]
      continue
    }
    if (cle === 'users') {
      scopedResources[cle] = []
      continue
    }
    if (cle === 'sales' && magasinNom === DEPOT_CENTRAL) {
      scopedResources[cle] = []
      continue
    }

    scopedResources[cle] = initialResources[cle].map((enregistrement, indice) => {
      const scopedEnregistrement: EnregistrementDemo = {
        ...enregistrement,
        id: `${enregistrement.id}-${suffix}`,
        store: magasinNom,
      }

      if (cle === 'products') {
        const stock = Math.max(0, Number(enregistrement.stock) + (profil.stockOffsets[indice] ?? 0))
        scopedEnregistrement.stock = stock
        scopedEnregistrement.status = stock === 0 ? 'Rupture' : stock <= 12 ? 'Stock bas' : 'Actif'
      } else {
        for (const champ of ['amount', 'total', 'balance', 'paid', 'price', 'purchaseCost', 'creditLimit', 'quantity']) {
          if (typeof scopedEnregistrement[champ] === 'number') {
            scopedEnregistrement[champ] = Math.round(Number(scopedEnregistrement[champ]) * profil.valueFactor)
          }
        }
      }

      return scopedEnregistrement
    })
  }

  return scopedResources
}

export const initialResourcesByMagasin = demoMagasinNames.reduce<Record<string, Record<CleRessource, EnregistrementDemo[]>>>(
  (resources, magasinNom, indice) => {
    resources[magasinNom] = creerMagasinResources(magasinNom, indice)
    return resources
  },
  {},
)
