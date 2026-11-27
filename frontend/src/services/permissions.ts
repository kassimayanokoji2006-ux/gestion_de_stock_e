export const permissionCodes: Record<string, string[]> = {
  'Consulter les ventes': ['sales_view'], Vendre: ['sales_create'],
  'Historique des ventes': ['sales_history'], 'Détails d’une vente': ['sales_detail'],
  'Annuler une vente': ['sales_cancel'], 'Statistiques des ventes': ['sales_stats'],
  'Voir prix d’achat et marges': ['view_purchase_costs'],
  'Gérer les produits et les prix': ['products_manage'],
  'Réceptions et mouvements de stock': ['stock_view', 'stock_manage'],
  'Ajuster le stock et valider les inventaires': ['stock_manage'],
  'Achats et fournisseurs': ['purchases_manage'], 'Ouvrir et clôturer sa caisse': ['cash_manage'],
  'Consulter clients et crédit': ['customers_view'], 'Gérer clients et crédit': ['customers_manage'],
  'Clients et crédit': ['customers_view', 'customers_manage'], Dépenses: ['expenses_manage'],
  'Rapports et exports': ['reports_view'], 'Valider les remises au-delà du plafond': ['discount_approve'],
  'Consulter le dépôt central': ['central_warehouse_view'],
  'Consulter le stock central': ['central_stock_view'],
  'Gérer le stock du dépôt': ['central_stock_manage'],
  'Consulter les mouvements du dépôt': ['central_movements_view'],
  'Créer un transfert du dépôt': ['central_transfer_create'],
  'Historique des transferts du dépôt': ['central_transfer_history'],
  'Valider les transferts du dépôt': ['central_transfer_validate'],
  'Réceptionner un transfert du dépôt': ['central_transfer_receive'],
  'Réceptionner des achats au dépôt': ['central_purchase_receive'],
  'Valider les ventes sous le prix d’achat': ['below_cost_approve'], 'Débloquer un crédit': ['credit_approve'],
  'Clôture forcée de caisse': ['cash_force_close'], 'Accéder au tableau de bord': ['dashboard_view'],
}

export const permissionLabels = Object.fromEntries(
  Object.entries(permissionCodes).flatMap(([label, codes]) => codes.map((code) => [code, label])),
)
