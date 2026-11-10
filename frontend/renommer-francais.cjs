const fs = require('node:fs')
const path = require('node:path')
const ts = require('./node_modules/typescript')

const racine = path.resolve('src')
const traductions = {
  a: 'a', about: 'sur', accepted: 'accepte', account: 'compte', active: 'actif',
  activity: 'activite', actor: 'acteur', add: 'ajouter', adjust: 'ajuster',
  all: 'tous', allowed: 'autorise', amount: 'montant', and: 'et', api: 'api',
  apply: 'appliquer', archive: 'archiver', assigned: 'attribue', available: 'disponible',
  balance: 'solde', bank: 'banque', base: 'base', bit: 'bit', blob: 'bloc',
  blocked: 'bloque', blue: 'bleu', build: 'construire', button: 'bouton',
  byte: 'octet', cache: 'cache', calculate: 'calculer', call: 'appel',
  can: 'peut', canvas: 'toile', cash: 'caisse', category: 'categorie',
  cell: 'cellule', central: 'central', change: 'changement', char: 'caractere',
  chart: 'graphique', check: 'verifier', checkout: 'encaisser', choose: 'choisir',
  chunk: 'bloc', class: 'classe', close: 'fermer', code: 'code', color: 'couleur',
  column: 'colonne', commit: 'valider', compare: 'comparer', compressed: 'compresse',
  config: 'configuration', confirm: 'confirmer', content: 'contenu',
  context: 'contexte', count: 'compte', create: 'creer', credit: 'credit',
  crc: 'crc', csv: 'csv', current: 'actuel', customer: 'client', cycle: 'cycle',
  dashboard: 'tableauDeBord', data: 'donnees', date: 'date', day: 'jour',
  debt: 'dette', decode: 'decoder', deep: 'profond', default: 'defaut',
  delete: 'supprimer', demo: 'demo', destination: 'destination', detail: 'detail',
  difference: 'difference', digit: 'chiffre', direction: 'direction',
  directory: 'repertoire', disable: 'desactiver', dismiss: 'fermer',
  distribute: 'repartir', distribution: 'repartition', document: 'document',
  download: 'telecharger', due: 'du', duplicate: 'doublon', each: 'chaque',
  edit: 'modifier', element: 'element', email: 'courriel', end: 'fin',
  entry: 'entree', error: 'erreur', event: 'evenement', existing: 'existant',
  expand: 'developper', export: 'exporter', expenses: 'depenses', extra: 'supplementaire',
  field: 'champ', file: 'fichier', filter: 'filtrer', find: 'trouver',
  first: 'premier', flag: 'indicateur', float: 'flottant', format: 'formater',
  form: 'formulaire', full: 'complet', function: 'fonction', get: 'obtenir',
  ghost: 'fantome', grant: 'accorder', green: 'vert', group: 'groupe',
  handle: 'gerer', has: 'a', header: 'entete', help: 'aide', hide: 'masquer',
  id: 'identifiant', icon: 'icone', import: 'importer', index: 'indice',
  initial: 'initial', input: 'entree', interactive: 'interactif', inventory: 'inventaire',
  invoice: 'facture', is: 'est', issue: 'probleme', item: 'article',
  join: 'joindre', key: 'cle', label: 'libelle', late: 'retard', left: 'gauche',
  letter: 'lettre', line: 'ligne', link: 'lien', list: 'liste', local: 'local',
  location: 'emplacement', lock: 'verrou', low: 'bas', make: 'creer',
  manage: 'gerer', mark: 'marquer', match: 'correspondance', maximum: 'maximum',
  medium: 'moyen', message: 'message', method: 'methode', minimum: 'minimum',
  mode: 'mode', money: 'argent', movement: 'mouvement', name: 'nom',
  navy: 'marine', need: 'necessiter', neutral: 'neutre', new: 'nouveau',
  next: 'suivant', night: 'nuit', normalize: 'normaliser', notice: 'notification',
  notify: 'notifier', now: 'maintenant', number: 'nombre', offset: 'decalage',
  old: 'ancien', on: 'lorsDe', open: 'ouvrir', option: 'option',
  orange: 'orange', outflow: 'sortie', page: 'page', paid: 'paye',
  parameter: 'parametre', parse: 'analyser', part: 'partie', path: 'chemin',
  payment: 'paiement', pending: 'enAttente', period: 'periode',
  permission: 'autorisation', permitted: 'autorise', phone: 'telephone',
  pie: 'circulaire', point: 'point', position: 'position', previous: 'precedent',
  price: 'prix', primary: 'principal', print: 'imprimer', product: 'produit',
  profile: 'profil', property: 'propriete', props: 'proprietes', purchase: 'achat',
  purchases: 'achats', quantity: 'quantite', quote: 'devis', radius: 'rayon',
  raw: 'brut', read: 'lire', receive: 'recevoir', receivable: 'creance',
  record: 'enregistrement', reference: 'reference', relative: 'relatif',
  remaining: 'restant', remove: 'retirer', report: 'rapport', resource: 'ressource',
  result: 'resultat', right: 'droite', row: 'ligne', sale: 'vente',
  sales: 'ventes', save: 'enregistrer', search: 'rechercher', second: 'second',
  select: 'selectionner', selected: 'selectionne', selection: 'selection',
  send: 'envoyer', session: 'session', set: 'definir', settings: 'parametres',
  sheet: 'feuille', ship: 'expedier', show: 'afficher', sign: 'signer',
  size: 'taille', small: 'petit', sort: 'trier', source: 'source',
  split: 'separer', start: 'debut', stat: 'statistique', status: 'statut',
  stock: 'stock', store: 'magasin', string: 'chaine', success: 'succes',
  supplier: 'fournisseur', surface: 'surface', switch: 'changer', table: 'tableau',
  template: 'modele', text: 'texte', time: 'temps', timeout: 'delai',
  title: 'titre', today: 'aujourdhui', tone: 'ton', total: 'total',
  transition: 'transition', transfer: 'transfert', type: 'type',
  unread: 'nonLue', update: 'mettreAJour', url: 'url', user: 'utilisateur',
  utc: 'utc', value: 'valeur', verify: 'verifier', view: 'vue',
  visible: 'visible', warn: 'avertir', warning: 'avertissement', wide: 'large',
  window: 'fenetre', writeoff: 'radiation', worksheet: 'feuilleCalcul',
  xml: 'xml', zip: 'zip',
}

const nomsExacts = {
  ALL_STORES: 'TOUS_MAGASINS',
  ALL_STORES: 'TOUS_MAGASINS',
  App: 'Application',
  AppContext: 'ContexteApplication',
  AppContextValue: 'ValeurContexteApplication',
  AppLayout: 'DispositionApplication',
  AppProvider: 'FournisseurApplication',
  Activity: 'Activite',
  Button: 'Bouton',
  CartItem: 'ArticlePanier',
  Cash: 'Caisse',
  CashMovement: 'MouvementCaisse',
  CashSession: 'SessionCaisse',
  Customers: 'Clients',
  Dashboard: 'TableauDeBord',
  DashboardDetail: 'DetailTableauDeBord',
  DashboardDetailList: 'ListeDetailTableauDeBord',
  DashboardDetailRow: 'LigneDetailTableauDeBord',
  DashboardPeriod: 'PeriodeTableauDeBord',
  DataTable: 'TableauDonnees',
  DemoRecord: 'EnregistrementDemo',
  DialogMode: 'ModeDialogue',
  DistributionView: 'VueRepartition',
  Expenses: 'Depenses',
  Header: 'Entete',
  Icon: 'Icone',
  Login: 'Connexion',
  Modal: 'FenetreModale',
  Notice: 'Notification',
  PageHeading: 'TitrePage',
  PagePermission: 'AutorisationPage',
  Payments: 'Paiements',
  PermissionGate: 'ControleAutorisation',
  Products: 'Produits',
  Purchases: 'Achats',
  Receivable: 'Creance',
  Receivables: 'Creances',
  Reports: 'Rapports',
  ResourceColumn: 'ColonneRessource',
  ResourceConfig: 'ConfigurationRessource',
  ResourceField: 'ChampRessource',
  ResourceKey: 'CleRessource',
  ResourcePage: 'PageRessource',
  Sales: 'Ventes',
  Settings: 'Parametres',
  SettingsTab: 'OngletParametres',
  Sidebar: 'BarreLaterale',
  StatCard: 'CarteStatistique',
  StatusBadge: 'BadgeStatut',
  ResourcePage: 'PageRessource',
  ToastViewport: 'ZoneNotifications',
  Stock: 'Stock',
  Stores: 'Magasins',
  Suppliers: 'Fournisseurs',
  Toast: 'Alerte',
  ToastViewport: 'ZoneNotifications',
  Users: 'Utilisateurs',
  ZipEntry: 'EntreeZip',
}

const segments = {
  App: 'Application',
  Activity: 'Activite',
  AppContext: 'ContexteApplication',
  AppLayout: 'DispositionApplication',
  Button: 'Bouton',
  Cash: 'Caisse',
  Customers: 'Clients',
  Dashboard: 'TableauDeBord',
  DataTable: 'TableauDonnees',
  Expenses: 'Depenses',
  Header: 'Entete',
  Login: 'Connexion',
  Modal: 'FenetreModale',
  Notifications: 'Notifications',
  PageHeading: 'TitrePage',
  Payments: 'Paiements',
  Products: 'Produits',
  Purchases: 'Achats',
  Receivables: 'Creances',
  Reports: 'Rapports',
  Sales: 'Ventes',
  Settings: 'Parametres',
  Sidebar: 'BarreLaterale',
  StatCard: 'CarteStatistique',
  StatusBadge: 'BadgeStatut',
  Stock: 'Stock',
  Stores: 'Magasins',
  Suppliers: 'Fournisseurs',
  Users: 'Utilisateurs',
  common: 'commun',
  components: 'composants',
  contexts: 'contextes',
  data: 'donnees',
  layouts: 'dispositions',
  layout: 'mise-en-page',
  utils: 'utilitaires',
  contextStore: 'magasinContexte',
  demoData: 'donneesDemo',
  format: 'formatage',
  pagePermissions: 'autorisationsPages',
  reset: 'reinitialisation',
  resourceConfigs: 'configurationsRessources',
  responsive: 'adaptatif',
  spreadsheet: 'tableur',
  typography: 'typographie',
  useApp: 'utiliserApplication',
  utilities: 'utilitaires',
}

const variablesCss = {
  '--active': '--actif',
  '--activity': '--activite',
  '--amber': '--ambre',
  '--bank': '--banque',
  '--blocked': '--bloque',
  '--blue': '--bleu',
  '--cash': '--caisse',
  '--changed': '--modifie',
  '--color-accent': '--couleur-accent',
  '--color-accent-deep': '--couleur-accent-fonce',
  '--color-accent-soft': '--couleur-accent-douce',
  '--color-blue': '--couleur-bleu',
  '--color-blue-soft': '--couleur-bleu-doux',
  '--color-border': '--couleur-bordure',
  '--color-canvas': '--couleur-fond',
  '--color-danger': '--couleur-alerte',
  '--color-danger-bg': '--couleur-fond-alerte',
  '--color-ink': '--couleur-encre',
  '--color-muted': '--couleur-estompee',
  '--color-navy': '--couleur-bleu-marine',
  '--color-night': '--couleur-nuit',
  '--color-sky': '--couleur-ciel',
  '--color-success': '--couleur-succes',
  '--color-success-bg': '--couleur-fond-succes',
  '--color-surface': '--couleur-surface',
  '--color-surface-soft': '--couleur-surface-douce',
  '--color-warning': '--couleur-avertissement',
  '--color-warning-bg': '--couleur-fond-avertissement',
  '--danger': '--alerte',
  '--dashboard': '--tableau-de-bord',
  '--dashboard-blue': '--tableau-de-bord-bleu',
  '--dashboard-border': '--tableau-de-bord-bordure',
  '--dashboard-canvas': '--tableau-de-bord-fond',
  '--dashboard-green': '--tableau-de-bord-vert',
  '--dashboard-muted': '--tableau-de-bord-estompe',
  '--dashboard-navy': '--tableau-de-bord-bleu-marine',
  '--dashboard-orange': '--tableau-de-bord-orange',
  '--dashboard-red': '--tableau-de-bord-rouge',
  '--dashboard-shadow': '--tableau-de-bord-ombre',
  '--dashboard-sky': '--tableau-de-bord-ciel',
  '--dashboard-soft-blue': '--tableau-de-bord-bleu-doux',
  '--dashboard-text': '--tableau-de-bord-texte',
  '--down': '--bas',
  '--error': '--erreur',
  '--full': '--complet',
  '--ghost': '--fantome',
  '--green': '--vert',
  '--header-height': '--hauteur-entete',
  '--info': '--info',
  '--interactive': '--interactif',
  '--late': '--en-retard',
  '--medium': '--moyen',
  '--mobile': '--mobile',
  '--neutral': '--neutre',
  '--open': '--ouvert',
  '--period': '--periode',
  '--pie': '--circulaire',
  '--primary': '--principal',
  '--purchase': '--achat',
  '--purchases': '--achats',
  '--radius-lg': '--rayon-grand',
  '--radius-md': '--rayon-moyen',
  '--radius-sm': '--rayon-petit',
  '--sales': '--ventes',
  '--secondary': '--secondaire',
  '--selected': '--selectionne',
  '--shadow-card': '--ombre-carte',
  '--shadow-card-hover': '--ombre-carte-survol',
  '--shadow-float': '--ombre-flottante',
  '--sidebar-width': '--largeur-barre-laterale',
  '--sky': '--ciel',
  '--small': '--petit',
  '--stock': '--stock',
  '--success': '--succes',
  '--transition-ui': '--transition-interface',
  '--unread': '--non-lu',
  '--warn': '--avertir',
  '--warning': '--avertissement',
  '--wide': '--large',
}

const fichiers = new Map()
const extensions = new Set(['.ts', '.tsx', '.css'])

function listeFichiers(dossier) {
  return fs.readdirSync(dossier, { withFileTypes: true }).flatMap((entree) => {
    const chemin = path.join(dossier, entree.name)
    if (entree.isDirectory()) return listeFichiers(chemin)
    return extensions.has(path.extname(entree.name)) ? [chemin] : []
  })
}

function nouveauChemin(chemin) {
  const relatif = path.relative(racine, chemin)
  return path.join(racine, ...relatif.split(path.sep).map((partie) => {
    const extension = path.extname(partie)
    const base = extension ? partie.slice(0, -extension.length) : partie
    const remplace = segments[base] ?? base
    return extension ? `${remplace}.${extension.slice(1)}` : remplace
  }))
}

for (const ancien of listeFichiers(racine)) fichiers.set(ancien, nouveauChemin(ancien))
for (const [ancien, nouveau] of fichiers) {
  if (ancien === nouveau) continue
  fs.mkdirSync(path.dirname(nouveau), { recursive: true })
  fs.renameSync(ancien, nouveau)
}

function mettreAJourCheminsImportes(contenu) {
  return contenu.replace(/(\bfrom\s*|\bimport\s*(?:\(\s*)?|@import\s*)(['"])(\.[^'"]+)\2/g, (correspondance, prefixe, guillemet, chemin) => {
    const nouveau = chemin.split('/').map((partie) => {
      const extension = path.extname(partie)
      const base = extension ? partie.slice(0, -extension.length) : partie
      return extension ? `${segments[base] ?? base}.${extension.slice(1)}` : segments[base] ?? base
    }).join('/')
    return `${prefixe}${guillemet}${nouveau}${guillemet}`
  })
}

for (const chemin of new Set(fichiers.values())) {
  if (path.extname(chemin) === '.css' || ['.ts', '.tsx'].includes(path.extname(chemin))) {
    let contenu = fs.readFileSync(chemin, 'utf8')
    contenu = mettreAJourCheminsImportes(contenu)
    if (path.extname(chemin) === '.css') {
      for (const [ancien, nouveau] of Object.entries(variablesCss)) {
        contenu = contenu.replaceAll(ancien, nouveau)
      }
    }
    fs.writeFileSync(chemin, contenu)
  }
}

const config = ts.readConfigFile('tsconfig.app.json', ts.sys.readFile)
const options = ts.parseJsonConfigFileContent(config.config, ts.sys, process.cwd(), undefined, 'tsconfig.app.json')
const nomsFichiers = options.fileNames.filter((nom) => path.resolve(nom).startsWith(racine))
const hote = {
  getScriptFileNames: () => nomsFichiers,
  getScriptVersion: () => '0',
  getScriptSnapshot: (nom) => fs.existsSync(nom) ? ts.ScriptSnapshot.fromString(fs.readFileSync(nom, 'utf8')) : undefined,
  getCurrentDirectory: () => process.cwd(),
  getCompilationSettings: () => options.options,
  getDefaultLibFileName: ts.getDefaultLibFilePath,
  fileExists: ts.sys.fileExists,
  readFile: ts.sys.readFile,
  readDirectory: ts.sys.readDirectory,
  directoryExists: ts.sys.directoryExists,
  getDirectories: ts.sys.getDirectories,
}
const service = ts.createLanguageService(hote)
const modifications = new Map()
const nomsNonTraduits = new Set()
const nomsDejaTraites = new Set()

function traduire(nom) {
  if (nomsExacts[nom]) return nomsExacts[nom]
  const morceaux = nom.match(/[A-Z]+(?=[A-Z][a-z]|$)|[A-Z]?[a-z]+|[0-9]+/g) ?? [nom]
  const traduits = morceaux.map((morceau) => {
    const cle = morceau.toLowerCase()
    if (!traductions[cle]) {
      nomsNonTraduits.add(morceau)
      return morceau
    }
    return traductions[cle]
  })
  const cible = traduits.map((morceau, indice) => {
    if (indice === 0) return morceau
    return morceau[0].toUpperCase() + morceau.slice(1)
  }).join('')
  if (nom === nom.toUpperCase()) return cible.replace(/([a-z])([A-Z])/g, '$1_$2').toUpperCase()
  return /^[A-Z]/.test(nom) ? cible[0].toUpperCase() + cible.slice(1) : cible
}

for (const fichier of nomsFichiers) {
  const programme = service.getProgram()
  const source = programme?.getSourceFile(fichier)
  if (!source) continue
  function visiter(noeud) {
    const declarable = ts.isVariableDeclaration(noeud)
      || ts.isFunctionDeclaration(noeud)
      || ts.isParameter(noeud)
      || ts.isClassDeclaration(noeud)
      || ts.isTypeAliasDeclaration(noeud)
      || ts.isInterfaceDeclaration(noeud)
      || ts.isEnumDeclaration(noeud)
    if (declarable && noeud.name && ts.isIdentifier(noeud.name)) {
      const nom = noeud.name.text
      if (!nomsDejaTraites.has(`${fichier}:${noeud.name.getStart(source)}`)) {
        nomsDejaTraites.add(`${fichier}:${noeud.name.getStart(source)}`)
        const nouveauNom = traduire(nom)
        if (nouveauNom !== nom) {
          const emplacements = service.findRenameLocations(fichier, noeud.name.getStart(source), false, false) ?? []
          for (const emplacement of emplacements) {
            const cle = path.resolve(emplacement.fileName)
            const liste = modifications.get(cle) ?? []
            liste.push({
              debut: emplacement.textSpan.start,
              fin: emplacement.textSpan.start + emplacement.textSpan.length,
              texte: `${emplacement.prefixText ?? ''}${nouveauNom}${emplacement.suffixText ?? ''}`,
            })
            modifications.set(cle, liste)
          }
        }
      }
    }
    ts.forEachChild(noeud, visiter)
  }
  visiter(source)
}

for (const [fichier, changements] of modifications) {
  const uniques = new Map()
  for (const changement of changements) uniques.set(`${changement.debut}:${changement.fin}`, changement)
  const contenu = fs.readFileSync(fichier, 'utf8')
  const ordonnes = [...uniques.values()].sort((a, b) => b.debut - a.debut)
  let resultat = contenu
  for (const changement of ordonnes) {
    resultat = `${resultat.slice(0, changement.debut)}${changement.texte}${resultat.slice(changement.fin)}`
  }
  fs.writeFileSync(fichier, resultat)
}

for (const [ancien, nouveau] of fichiers) {
  if (ancien !== nouveau) {
    let dossier = path.dirname(ancien)
    while (dossier.startsWith(racine) && dossier !== racine) {
      try { fs.rmdirSync(dossier) } catch { break }
      dossier = path.dirname(dossier)
    }
  }
}

console.log(`Fichiers source renommes : ${[...fichiers].filter(([a, b]) => a !== b).length}`)
console.log(`Occurrences de symboles renommees : ${[...modifications.values()].reduce((somme, items) => somme + items.length, 0)}`)
console.log(`Termes sans traduction : ${[...nomsNonTraduits].sort().join(', ') || 'aucun'}`)
