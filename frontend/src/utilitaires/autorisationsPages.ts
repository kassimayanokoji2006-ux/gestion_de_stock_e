export type AutorisationPage = string | string[] | 'owner'

export const pagePermissions: Record<string, AutorisationPage> = {
  '/sales': 'Vendre',
  '/cash': 'Ouvrir et clôturer sa caisse',
  '/products': 'Gérer les produits et les prix',
  '/stock': ['Réceptions et mouvements de stock', 'Ajuster le stock et valider les inventaires'],
  '/purchases': 'Achats et fournisseurs',
  '/suppliers': 'Achats et fournisseurs',
  '/customers': ['Consulter clients et crédit', 'Gérer clients et crédit'],
  '/receivables': ['Consulter clients et crédit', 'Gérer clients et crédit'],
  '/payments': ['Clients et crédit', 'Dépenses'],
  '/expenses': 'Dépenses',
  '/reports': 'Rapports et exports',
  '/stores': 'owner',
  '/users': 'owner',
  '/activity': 'owner',
  '/settings': 'owner',
}
