# Conception de la base de donnees StockManager

## 1. Perimetre et hypotheses

Cette conception est deduite du frontend `frontend/src` : routes de `Application.tsx`, formulaires des pages, configuration des ressources, types, donnees de demonstration et etat de `ContexteApplication.tsx`. Elle ne modifie ni ne suppose l'existence d'API fonctionnelles.

Hypotheses de reference :

- SGBD : MySQL 8.0+, moteur InnoDB, encodage `utf8mb4`.
- Application multi-entreprise et multi-magasins : toute donnee metier appartient a une entreprise (`company_id`) et, lorsqu'elle est operationnelle pour un magasin, a un magasin.
- Montants : `DECIMAL(18,2)` en MGA, jamais `FLOAT` ou `DOUBLE`.
- Quantites : `DECIMAL(18,3)` pour permettre les unites fractionnaires (kg, metres, litres), meme si les formulaires actuels acceptent surtout des entiers.
- Dates stockees en UTC (`DATETIME(6)`); conversion en heure locale pour l'affichage.
- Statuts stockes en `VARCHAR` avec choix valides controles par Django et contraintes `CHECK` lorsque le contexte MySQL les applique.
- Chaque table metier mutable comprend `created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)` et `updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6)`. Les tables d'historique immuables n'ont que `created_at`. `created_by_id` et `updated_by_id` sont ajoutes aux tables modifiees par un utilisateur, avec FK nullable vers `users.id` pour permettre les migrations et imports.
- Les noms de colonnes ci-dessous sont en anglais pour correspondre aux donnees frontend; les noms de tables sont au pluriel et en snake_case.
- Toutes les FK doivent etre indexees. Employer des FK composites `(company_id, store_id)` quand necessaire pour interdire les references inter-entreprises.

### A retenir sur le frontend actuel

- `services/api.ts` construit un client Axios, mais les pages utilisent surtout `initialResources`, `resourcesByStore`, des mutations en memoire et `sessionStorage` pour le panier. Les operations ne survivent donc pas a la session.
- La connexion n'authentifie personne : les champs e-mail/mot de passe sont demonstratifs et ne doivent pas etre repris comme preuve d'un modele d'authentification existant.
- Les valeurs de chiffre d'affaires, achats, soldes et notifications proviennent de donnees de demonstration. Le rapport contient explicitement des chiffres fictifs (visiteurs, croissance, habitudes clients). Ces indicateurs doivent etre calcules depuis des transactions reelles ou relies a une source analytique, jamais enregistres comme faits.
- Les donnees de caisse, les autorisations et le panier sont aussi des etats locaux. Le backend devra en faire des operations transactionnelles et verifier les permissions cote serveur.

## 2. Ecrans, formulaires, filtres et actions observes

| Route / ecran | Donnees et listes | Formulaires, filtres et actions |
|---|---|---|
| `/` Tableau de bord | Ventes, achats, stock, clients, alertes, activite par magasin/periode | Selection magasin; graphiques et KPI derives |
| `/products` Produits | Code, designation, categorie, magasin, quantite, prix, statut | Creation/modification, import CSV/Excel, recherche, statut, activation/desactivation |
| `/stock` Stocks et inventaires | Stock par produit/magasin, alertes, mouvements et transferts | Entree, sortie, casse, peremption, ajustement, inventaire compte/valide, transfert expedie/receptionne; recherche/categorie/rupture |
| `/sales` Ventes | Catalogue, panier, ventes recentes, client | Scanner/recherche/code, categorie, detail/gros, quantite, client, mode de paiement, montant recu, finalisation, impression/recu; vente a credit et controle du plafond |
| `/cash` Caisse | Sessions, fond, mouvements manuels, encaissements par mode | Ouverture, fermeture avec especes comptees/ecart, entree/sortie motivee, periode, impression |
| `/purchases` Achats | Factures, fournisseur, magasin, montant, etat | Reception d'un achat : fournisseur, facture, produit, quantite, cout unitaire, transport, montant paye, mode/reference de paiement; recherche |
| `/suppliers` Fournisseurs | Coordonnees, achats, solde fournisseur | Creation/modification, recherche, statut; dettes a deriver des achats et reglements |
| `/customers` Clients | Coordonnees, detail/gros, solde, plafond et statut | Creation/modification, recherche; credit et historique de vente |
| `/receivables` Dettes & creances | Factures clients, echeances, montant regle/reste, soldes fournisseurs | Filtres d'anciennete/litige, paiement partiel, reference, relance WhatsApp, litige, abandon avec motif; permissions |
| `/payments` Paiements | Tiers, mode, reference, montant, date, verification | Filtre tous/a verifier/confirme; confirmation manuelle |
| `/expenses` Depenses | Categorie, libelle, montant, mode, date, statut | Creation d'une depense, recherche et filtre de statut |
| `/reports` Rapports | Ventes, commandes, produits, repartitions, graphiques | Periode, magasin, export CSV/Excel, impression; certains widgets actuels sont fictifs |
| `/notifications` Alertes | Stock bas, credit en retard, paiement a verifier, anomalies | Filtres lues/non lues, marquer tout comme lu, ajout demonstratif |
| `/stores` Magasins | Nom, responsable, telephone, adresse/localisation, statut | Creation/modification, recherche, activation/desactivation |
| `/users` Comptes & permissions | Nom, e-mail, role/profil, magasins, derniere activite, statut | Creation/modification, modeles de permissions, droits individuels, magasins attribues, plafond de remise, activation |
| `/settings` Parametres | Entreprise, documents, securite | Raison sociale, NIF, STAT, contacts, TVA, prefixe/format facture, alerte de peremption, remise, delai de session, politique de mot de passe |
| `/activity` Journal | Date, acteur, action, detail, magasin | Recherche, filtre utilisateur; journal a conserver en append-only |
| `/connexion` Connexion | Formulaire e-mail/mot de passe demonstratif | A remplacer par authentification serveur reelle, jamais par stockage local du mot de passe |

## 3. Roles et autorisations reperes

Le frontend distingue un **Proprietaire** (tous droits) et des **Utilisateurs**. Les profils/modeles presentes sont **Caissier**, **Magasinier**, **Comptable** et **Gerant**. Un utilisateur peut recevoir plusieurs permissions personnalisees et etre affecte a un ou plusieurs magasins. Les permissions explicites comprennent :

`Vendre`, `Annuler une vente`, `Voir prix d’achat et marges`, `Gerer les produits et les prix`, `Receptions et mouvements de stock`, `Ajuster le stock et valider les inventaires`, `Achats et fournisseurs`, `Ouvrir et cloturer sa caisse`, `Consulter clients et credit`, `Gerer clients et credit`, `Depenses`, `Rapports et exports`, `Valider les remises au-dela du plafond`, `Valider les ventes sous le prix d’achat`, `Debloquer un credit`, `Cloture forcee de caisse`.

Utiliser un RBAC normalise, pas une chaine CSV `permissions` dans `users`. Toutes les permissions doivent etre re-verifiees par le backend sur chaque action, y compris magasin, montant, stock et plafond de credit.

## 4. Modele relationnel propose

### Organisation et acces

- `companies` 1-N `stores`, `users`, `products`, `customers`, `suppliers`, `roles`, parametres.
- `users` N-N `stores` par `user_stores`.
- `users` N-N `roles` par `user_roles`; `roles` N-N `permissions` par `role_permissions`.
- `users` N-N `permissions` par `user_permission_overrides` pour les exceptions explicites d'autorisation/refus.
- `companies` 1-N `product_categories`, `price_lists`, `expense_categories`, `payment_methods`.

### Catalogue et stock

- `product_categories` 1-N `products`; `products` N-N `stores` par `store_products`.
- `price_lists` N-N `products` par `product_prices`; un client peut choisir une liste de prix.
- `stores` 1-N `stock_movements`, `inventory_counts`, `purchases`, `sales`, `cash_registers`, `expenses`.
- `stock_transfers` 1-N `stock_transfer_items`; les transferts produisent des mouvements source et destination.
- `inventory_counts` 1-N `inventory_count_lines`; la validation produit les mouvements d'ajustement.

### Operations commerciales et finances

- `customers` 1-N `sales` et `receivables`; `sales` 1-N `sale_items`.
- `suppliers` 1-N `purchases` et `payables`; `purchases` 1-N `purchase_items` et `purchase_receipts`; une reception a plusieurs lignes.
- `sales` 0..1-1 `receivables`; `purchases` 0..1-1 `payables`.
- `payments` N-N factures via `payment_allocations`; une allocation ne cible qu'un seul document.
- `cash_registers` 1-N `cash_sessions`; une session 1-N `cash_movements`; paiements especes relies a la session.
- `expenses` N-N paiements via `payment_allocations`; chaque paiement sortant peut etre rapproche d'une ou plusieurs depenses.
- `users` 1-N transactions, sessions, activite et validations.
- `users` 1-N `notifications`; notifications rattachees facultativement a un magasin.

## 5. Dictionnaire des tables

### Convention de lecture

Chaque definition indique toutes les colonnes hors colonnes communes. Sauf indication contraire, `NULL` est interdit. Les colonnes marquees `?` sont nullables. Pour les tables mutables, ajouter les colonnes d'audit communes `created_at`, `updated_at`, `created_by_id?`, `updated_by_id?` definies en section 1. Pour les lignes immuables, ajouter `created_at` uniquement. Une valeur par defaut `—` signifie aucune valeur par defaut SQL.

### 5.1 Entreprise, magasins et parametres

#### `companies`

- `id BIGINT UNSIGNED PK AUTO_INCREMENT`
- `name VARCHAR(200)`, `nif VARCHAR(32)?`, `stat VARCHAR(32)?`, `phone VARCHAR(32)?`, `email VARCHAR(254)?`, `address VARCHAR(500)?`
- `currency CHAR(3) NOT NULL DEFAULT 'MGA'`, `timezone VARCHAR(64) NOT NULL DEFAULT 'Indian/Antananarivo'`, `status VARCHAR(16) NOT NULL DEFAULT 'active'`
- Audit commun; `created_by_id` peut etre NULL pour le premier compte.
- Contraintes : CHECK `status IN ('active','inactive')`; index sur `status`.

#### `stores`

- `id BIGINT UNSIGNED PK AUTO_INCREMENT`, `company_id BIGINT UNSIGNED FK -> companies.id`
- `code VARCHAR(32)`, `name VARCHAR(160)`, `manager_name VARCHAR(160)?`, `phone VARCHAR(32)?`, `email VARCHAR(254)?`, `location VARCHAR(255)`, `address VARCHAR(500)?`
- `is_central_depot BOOLEAN NOT NULL DEFAULT FALSE`, `status VARCHAR(16) NOT NULL DEFAULT 'active'`
- Audit commun.
- Contraintes : UNIQUE `(company_id, code)`, UNIQUE `(company_id, name)`; CHECK statut; index `(company_id,status)`.

#### `company_settings`

- `company_id BIGINT UNSIGNED PK/FK -> companies.id`
- `vat_enabled BOOLEAN NOT NULL DEFAULT FALSE`, `vat_rate DECIMAL(5,2) NOT NULL DEFAULT 0.00`
- `discount_approval_limit DECIMAL(5,2) NOT N24^n   ULL DEFAULT 5.00`, `session_timeout_minutes SMALLINT UNSIGNED NOT NULL DEFAULT 30`
- `password_min_length TINYINT UNSIGNED NOT NULL DEFAULT 8`, `login_lock_threshold TINYINT UNSIGNED NOT NULL DEFAULT 5`
- `expiry_alert_days SMALLINT UNSIGNED NOT NULL DEFAULT 30`
- `created_at`, `updated_at`; `updated_by_id BIGINT UNSIGNED? FK -> users.id`
- CHECK taux/remise entre 0 et 100; CHECK longueur >= 8; CHECK les seuils/temps sont positifs.

#### `store_settings`

- `store_id BIGINT UNSIGNED PK/FK -> stores.id`
- `invoice_prefix VARCHAR(8) NOT NULL`, `invoice_format VARCHAR(16) NOT NULL DEFAULT 'A4'`
- `receipt_width_mm SMALLINT UNSIGNED?`, `default_price_list_id BIGINT UNSIGNED? FK -> price_lists.id`
- Audit commun.
- CHECK format dans `('A4','ticket_80mm')`; UNIQUE `(store_id, invoice_prefix)` n'est pas necessaire (PK store).

### 5.2 Comptes et autorisations

#### `users`

- `id BIGINT UNSIGNED PK AUTO_INCREMENT`, `company_id BIGINT UNSIGNED FK -> companies.id`
- `full_name VARCHAR(160)`, `email VARCHAR(254)`, `password_hash VARCHAR(128)` (hachage Django uniquement)
- `phone VARCHAR(32)?`, `account_type VARCHAR(16) NOT NULL DEFAULT 'user'`, `status VARCHAR(16) NOT NULL DEFAULT 'active'`
- `discount_limit_percent DECIMAL(5,2) NOT NULL DEFAULT 5.00`, `last_login_at DATETIME(6)?`
- Audit commun; `created_by_id` FK vers users est nullable.
- Contraintes : UNIQUE `(company_id,email)`; CHECK `account_type IN ('owner','user')`, statut `active/inactive`, plafond 0..100; index `(company_id,status)`.
- Regle applicative : un seul proprietaire actif par entreprise; le proprietaire ne peut pas etre desactive par l'interface. Utiliser Django `AUTH_USER_MODEL` plutot qu'un systeme de mot de passe fait maison.

#### `roles`

- `id BIGINT UNSIGNED PK AUTO_INCREMENT`, `company_id BIGINT UNSIGNED FK -> companies.id?`
- `code VARCHAR(40)`, `name VARCHAR(80)`, `description VARCHAR(255)?`, `is_system BOOLEAN NOT NULL DEFAULT FALSE`
- Audit commun.
- `company_id` NULL pour des roles globaux fournis par le logiciel; UNIQUE `(company_id,code)` (prendre en compte le traitement MySQL des NULL).

#### `permissions`

- `id BIGINT UNSIGNED PK AUTO_INCREMENT`, `code VARCHAR(80) UNIQUE`, `name VARCHAR(120)`, `description VARCHAR(255)?`
- `created_at`, `updated_at`; `code` stable, non localise dans le code.

#### `role_permissions`

- `role_id BIGINT UNSIGNED FK -> roles.id`, `permission_id BIGINT UNSIGNED FK -> permissions.id`
- `created_at`; PK composite `(role_id,permission_id)`.

#### `user_roles`

- `user_id BIGINT UNSIGNED FK -> users.id`, `role_id BIGINT UNSIGNED FK -> roles.id`
- `created_at`, `created_by_id BIGINT UNSIGNED? FK -> users.id`; PK composite `(user_id,role_id)`.

#### `user_stores`

- `user_id BIGINT UNSIGNED FK -> users.id`, `store_id BIGINT UNSIGNED FK -> stores.id`
- `is_default BOOLEAN NOT NULL DEFAULT FALSE`, `created_at`
- PK composite `(user_id,store_id)`; index `(store_id,user_id)`. Une seule affectation par paire.

#### `user_permission_overrides`

- `user_id BIGINT UNSIGNED FK -> users.id`, `permission_id BIGINT UNSIGNED FK -> permissions.id`
- `is_allowed BOOLEAN NOT NULL`, `created_at`, `updated_at`, `updated_by_id BIGINT UNSIGNED? FK -> users.id`
- PK composite `(user_id,permission_id)`; `is_allowed=FALSE` permet un refus explicite prioritaire.

### 5.3 Catalogue et prix

#### `product_categories`

- `id BIGINT UNSIGNED PK AUTO_INCREMENT`, `company_id BIGINT UNSIGNED FK -> companies.id`
- `parent_id BIGINT UNSIGNED? FK -> product_categories.id`, `name VARCHAR(100)`, `status VARCHAR(16) NOT NULL DEFAULT 'active'`
- Audit commun.
- UNIQUE `(company_id,parent_id,name)` (gerer les categories racines avec une regle applicative); index `(company_id,status)`.

#### `products`

- `id BIGINT UNSIGNED PK AUTO_INCREMENT`, `company_id BIGINT UNSIGNED FK -> companies.id`
- `category_id BIGINT UNSIGNED? FK -> product_categories.id`, `code VARCHAR(64)`, `barcode VARCHAR(64)?`, `name VARCHAR(200)`, `description TEXT?`
- `unit VARCHAR(32) NOT NULL DEFAULT 'unite'`, `status VARCHAR(16) NOT NULL DEFAULT 'active'`
- `track_lots BOOLEAN NOT NULL DEFAULT FALSE`
- Audit commun; ne pas stocker ici une quantite magasin unique.
- UNIQUE `(company_id,code)`, UNIQUE `(company_id,barcode)` (plusieurs NULL autorises); index `(company_id,name)`, `(company_id,category_id,status)`.

#### `store_products`

- `id BIGINT UNSIGNED PK AUTO_INCREMENT`, `store_id BIGINT UNSIGNED FK -> stores.id`, `product_id BIGINT UNSIGNED FK -> products.id`
- `on_hand_quantity DECIMAL(18,3) NOT NULL DEFAULT 0`, `reorder_level DECIMAL(18,3) NOT NULL DEFAULT 12`
- `average_cost DECIMAL(18,2) NOT NULL DEFAULT 0`, `is_active BOOLEAN NOT NULL DEFAULT TRUE`
- Audit commun.
- UNIQUE `(store_id,product_id)`; CHECK quantites et cout >= 0; index `(store_id,on_hand_quantity)`.
- `on_hand_quantity` est un cache transactionnel du ledger `stock_movements`; chaque entree/sortie doit mettre a jour les deux dans la meme transaction.

#### `price_lists`

- `id BIGINT UNSIGNED PK AUTO_INCREMENT`, `company_id BIGINT UNSIGNED FK -> companies.id`, `store_id BIGINT UNSIGNED? FK -> stores.id`
- `code VARCHAR(32)`, `name VARCHAR(100)`, `customer_type VARCHAR(16) NOT NULL DEFAULT 'retail'`, `is_default BOOLEAN NOT NULL DEFAULT FALSE`, `is_active BOOLEAN NOT NULL DEFAULT TRUE`
- Audit commun; UNIQUE `(company_id,code)`; CHECK `customer_type IN ('retail','wholesale','custom')`.

#### `product_prices`

- `id BIGINT UNSIGNED PK AUTO_INCREMENT`, `price_list_id BIGINT UNSIGNED FK -> price_lists.id`, `product_id BIGINT UNSIGNED FK -> products.id`
- `unit_price DECIMAL(18,2) NOT NULL`, `valid_from DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)`, `valid_until DATETIME(6)?`
- Audit commun.
- UNIQUE `(price_list_id,product_id,valid_from)`; CHECK `unit_price >= 0`, `valid_until IS NULL OR valid_until > valid_from`; index `(product_id,valid_from)`.
- Le frontend utilise actuellement le prix detail pour la vente en gros : creer et alimenter une vraie liste de gros avant d'activer son prix.

### 5.4 Clients et fournisseurs

#### `customers`

- `id BIGINT UNSIGNED PK AUTO_INCREMENT`, `company_id BIGINT UNSIGNED FK -> companies.id`
- `code VARCHAR(32)?`, `name VARCHAR(160)`, `customer_type VARCHAR(16) NOT NULL DEFAULT 'retail'`
- `phone VARCHAR(32)?`, `email VARCHAR(254)?`, `address VARCHAR(500)?`, `tax_number VARCHAR(32)?`
- `credit_limit DECIMAL(18,2) NOT NULL DEFAULT 0`, `price_list_id BIGINT UNSIGNED? FK -> price_lists.id`
- `status VARCHAR(16) NOT NULL DEFAULT 'active'`
- Audit commun; UNIQUE `(company_id,code)` et `(company_id,email)` selon politique de courriel; index `(company_id,name)`, `(company_id,phone)`.
- Ne pas stocker le solde client comme source de verite : le calculer depuis les creances et reglements.

#### `store_customers`

- `store_id BIGINT UNSIGNED FK -> stores.id`, `customer_id BIGINT UNSIGNED FK -> customers.id`
- `is_active BOOLEAN NOT NULL DEFAULT TRUE`, `created_at`; PK composite `(store_id,customer_id)`.
- A utiliser seulement si les clients doivent etre limites a des magasins; sinon omettre et garder les clients au niveau entreprise.

#### `suppliers`

- `id BIGINT UNSIGNED PK AUTO_INCREMENT`, `company_id BIGINT UNSIGNED FK -> companies.id`
- `code VARCHAR(32)?`, `name VARCHAR(160)`, `contact_name VARCHAR(160)?`, `phone VARCHAR(32)`, `email VARCHAR(254)?`, `address VARCHAR(500)?`, `tax_number VARCHAR(32)?`
- `status VARCHAR(16) NOT NULL DEFAULT 'active'`
- Audit commun; UNIQUE `(company_id,code)`; index `(company_id,name)`, `(company_id,phone)`.
- Le solde fournisseur est derive des factures d'achat, avoirs et paiements, pas maintenu manuellement.

#### `store_suppliers`

- `store_id BIGINT UNSIGNED FK -> stores.id`, `supplier_id BIGINT UNSIGNED FK -> suppliers.id`
- `is_active BOOLEAN NOT NULL DEFAULT TRUE`, `created_at`; PK composite `(store_id,supplier_id)`.
- Association optionnelle si un fournisseur est visible uniquement dans certains magasins.

### 5.5 Achats, receptions et dettes fournisseur

#### `purchases`

- `id BIGINT UNSIGNED PK AUTO_INCREMENT`, `company_id BIGINT UNSIGNED FK -> companies.id`, `store_id BIGINT UNSIGNED FK -> stores.id`
- `supplier_id BIGINT UNSIGNED FK -> suppliers.id`, `created_by_id BIGINT UNSIGNED FK -> users.id`
- `purchase_number VARCHAR(40)`, `supplier_invoice_number VARCHAR(80)?`, `ordered_at DATETIME(6) NOT NULL`
- `status VARCHAR(20) NOT NULL DEFAULT 'draft'`, `subtotal DECIMAL(18,2) NOT NULL DEFAULT 0`, `shipping_cost DECIMAL(18,2) NOT NULL DEFAULT 0`
- `tax_amount DECIMAL(18,2) NOT NULL DEFAULT 0`, `total_amount DECIMAL(18,2) NOT NULL DEFAULT 0`, `notes TEXT?`
- Audit commun, `updated_by_id` FK users.
- UNIQUE `(store_id,purchase_number)`; index `(company_id,supplier_id,ordered_at)`, `(store_id,status,ordered_at)`.
- CHECK montants >=0; `status`: `draft, ordered, partially_received, received, cancelled`.

#### `purchase_items`

- `id BIGINT UNSIGNED PK AUTO_INCREMENT`, `purchase_id BIGINT UNSIGNED FK -> purchases.id`, `product_id BIGINT UNSIGNED FK -> products.id`
- `product_code_snapshot VARCHAR(64)`, `product_name_snapshot VARCHAR(200)`, `unit_snapshot VARCHAR(32)`
- `quantity_ordered DECIMAL(18,3) NOT NULL`, `unit_cost DECIMAL(18,2) NOT NULL`, `discount_amount DECIMAL(18,2) NOT NULL DEFAULT 0`, `tax_rate DECIMAL(5,2) NOT NULL DEFAULT 0`, `line_total DECIMAL(18,2) NOT NULL`
- Audit commun; index `(purchase_id)`, `(product_id)`; CHECK quantite > 0 et cout/montants >=0.

#### `purchase_receipts`

- `id BIGINT UNSIGNED PK AUTO_INCREMENT`, `purchase_id BIGINT UNSIGNED FK -> purchases.id`, `store_id BIGINT UNSIGNED FK -> stores.id`
- `receipt_number VARCHAR(40)`, `received_at DATETIME(6) NOT NULL`, `received_by_id BIGINT UNSIGNED FK -> users.id`, `status VARCHAR(16) NOT NULL DEFAULT 'posted'`, `notes TEXT?`
- Audit commun; UNIQUE `(store_id,receipt_number)`; index `(purchase_id,received_at)`.
- Une reception validee, non modifiable, genere ses mouvements de stock.

#### `purchase_receipt_items`

- `id BIGINT UNSIGNED PK AUTO_INCREMENT`, `purchase_receipt_id BIGINT UNSIGNED FK -> purchase_receipts.id`, `purchase_item_id BIGINT UNSIGNED FK -> purchase_items.id`
- `product_id BIGINT UNSIGNED FK -> products.id`, `quantity_received DECIMAL(18,3) NOT NULL`, `unit_cost DECIMAL(18,2) NOT NULL`, `shipping_allocated DECIMAL(18,2) NOT NULL DEFAULT 0`
- `created_at`; CHECK `quantity_received > 0`; index `(purchase_item_id)`, `(product_id)`.

#### `payables`

- `id BIGINT UNSIGNED PK AUTO_INCREMENT`, `purchase_id BIGINT UNSIGNED UNIQUE FK -> purchases.id`, `supplier_id BIGINT UNSIGNED FK -> suppliers.id`, `store_id BIGINT UNSIGNED FK -> stores.id`
- `amount_due DECIMAL(18,2) NOT NULL`, `due_at DATETIME(6)?`, `status VARCHAR(20) NOT NULL DEFAULT 'open'`, `written_off_at DATETIME(6)?`, `writeoff_reason VARCHAR(500)?`
- Audit commun; index `(supplier_id,status,due_at)`, `(store_id,status,due_at)`.
- Le reste a payer se calcule en soustrayant les `payment_allocations` valides; CHECK montant >=0.

### 5.6 Ventes, lignes et creances client

#### `sales`

- `id BIGINT UNSIGNED PK AUTO_INCREMENT`, `company_id BIGINT UNSIGNED FK -> companies.id`, `store_id BIGINT UNSIGNED FK -> stores.id`
- `sale_number VARCHAR(40)`, `customer_id BIGINT UNSIGNED? FK -> customers.id`, `cashier_id BIGINT UNSIGNED FK -> users.id`, `cash_session_id BIGINT UNSIGNED? FK -> cash_sessions.id`
- `sale_type VARCHAR(16) NOT NULL DEFAULT 'retail'`, `status VARCHAR(20) NOT NULL DEFAULT 'draft'`, `sold_at DATETIME(6) NOT NULL`
- `subtotal DECIMAL(18,2) NOT NULL`, `discount_amount DECIMAL(18,2) NOT NULL DEFAULT 0`, `tax_amount DECIMAL(18,2) NOT NULL DEFAULT 0`, `total_amount DECIMAL(18,2) NOT NULL`
- `amount_received DECIMAL(18,2)?`, `change_amount DECIMAL(18,2) NOT NULL DEFAULT 0`, `notes TEXT?`
- Audit commun; UNIQUE `(store_id,sale_number)`; index `(store_id,sold_at)`, `(customer_id,sold_at)`, `(cashier_id,sold_at)`.
- CHECK montants >=0; `sale_type IN ('retail','wholesale')`; `status IN ('draft','paid','partially_paid','on_credit','cancelled','refunded')`.
- Ne pas figer le panier en JSON : utiliser `sale_items`.

#### `sale_items`

- `id BIGINT UNSIGNED PK AUTO_INCREMENT`, `sale_id BIGINT UNSIGNED FK -> sales.id`, `product_id BIGINT UNSIGNED FK -> products.id`
- `product_code_snapshot VARCHAR(64)`, `product_name_snapshot VARCHAR(200)`, `unit_snapshot VARCHAR(32)`
- `quantity DECIMAL(18,3) NOT NULL`, `unit_price DECIMAL(18,2) NOT NULL`, `unit_cost_snapshot DECIMAL(18,2) NOT NULL DEFAULT 0`
- `discount_amount DECIMAL(18,2) NOT NULL DEFAULT 0`, `tax_rate DECIMAL(5,2) NOT NULL DEFAULT 0`, `line_total DECIMAL(18,2) NOT NULL`
- Audit commun; index `(sale_id)`, `(product_id)`; CHECK quantite > 0 et montants >=0.
- Garder nom/code/prix/cout snapshot pour la facture meme apres changement du catalogue.

#### `receivables`

- `id BIGINT UNSIGNED PK AUTO_INCREMENT`, `sale_id BIGINT UNSIGNED UNIQUE FK -> sales.id`, `customer_id BIGINT UNSIGNED FK -> customers.id`, `store_id BIGINT UNSIGNED FK -> stores.id`
- `amount_due DECIMAL(18,2) NOT NULL`, `due_at DATETIME(6) NOT NULL`, `status VARCHAR(20) NOT NULL DEFAULT 'open'`
- `disputed_at DATETIME(6)?`, `written_off_at DATETIME(6)?`, `writeoff_reason VARCHAR(500)?`
- Audit commun; index `(customer_id,status,due_at)`, `(store_id,status,due_at)`.
- Montant regle et restant a payer sont derives des paiements alloues. CHECK montant >=0.

#### `receivable_events`

- `id BIGINT UNSIGNED PK AUTO_INCREMENT`, `receivable_id BIGINT UNSIGNED FK -> receivables.id`, `event_type VARCHAR(24)`, `reason VARCHAR(500)?`, `created_by_id BIGINT UNSIGNED FK -> users.id`, `created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)`
- Types : `dispute_opened`, `dispute_closed`, `writeoff`, `reminder_sent`, `status_changed`; index `(receivable_id,created_at)`.
- Historique append-only; un abandon conserve la creance et exige motif/permission proprietaire.

### 5.7 Paiements et modes de reglement

#### `payment_methods`

- `id BIGINT UNSIGNED PK AUTO_INCREMENT`, `company_id BIGINT UNSIGNED? FK -> companies.id`, `code VARCHAR(32)`, `name VARCHAR(80)`, `provider VARCHAR(40)?`
- `requires_reference BOOLEAN NOT NULL DEFAULT FALSE`, `is_cash BOOLEAN NOT NULL DEFAULT FALSE`, `is_active BOOLEAN NOT NULL DEFAULT TRUE`, `sort_order SMALLINT NOT NULL DEFAULT 0`
- `created_at`, `updated_at`; UNIQUE `(company_id,code)`; semer les modes Espèces, MVola, Orange Money, Airtel Money, Virement, Chèque, Carte bancaire.

#### `payments`

- `id BIGINT UNSIGNED PK AUTO_INCREMENT`, `company_id BIGINT UNSIGNED FK -> companies.id`, `store_id BIGINT UNSIGNED FK -> stores.id`
- `direction VARCHAR(8) NOT NULL`, `payment_method_id BIGINT UNSIGNED FK -> payment_methods.id`
- `customer_id BIGINT UNSIGNED? FK -> customers.id`, `supplier_id BIGINT UNSIGNED? FK -> suppliers.id`
- `cash_session_id BIGINT UNSIGNED? FK -> cash_sessions.id`, `amount DECIMAL(18,2) NOT NULL`
- `reference VARCHAR(100)?`, `status VARCHAR(16) NOT NULL DEFAULT 'confirmed'`, `paid_at DATETIME(6) NOT NULL`
- `recorded_by_id BIGINT UNSIGNED FK -> users.id`, `verified_by_id BIGINT UNSIGNED? FK -> users.id`, `verified_at DATETIME(6)?`, `verification_note VARCHAR(500)?`
- Audit commun.
- CHECK `direction IN ('in','out')`, amount > 0; index `(store_id,paid_at)`, `(status,paid_at)`, `(reference)`, `(customer_id,paid_at)`, `(supplier_id,paid_at)`.
- Un paiement confirme est immuable; correction via annulation/contre-ecriture auditee. Reference unique par entreprise lorsque non NULL selon regle metier.

#### `payment_allocations`

- `id BIGINT UNSIGNED PK AUTO_INCREMENT`, `payment_id BIGINT UNSIGNED FK -> payments.id`
- `sale_id BIGINT UNSIGNED? FK -> sales.id`, `receivable_id BIGINT UNSIGNED? FK -> receivables.id`
- `purchase_id BIGINT UNSIGNED? FK -> purchases.id`, `payable_id BIGINT UNSIGNED? FK -> payables.id`, `expense_id BIGINT UNSIGNED? FK -> expenses.id`
- `allocated_amount DECIMAL(18,2) NOT NULL`, `created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)`
- CHECK `allocated_amount > 0` et exactement une FK cible non NULL; index sur chaque FK cible et `(payment_id)`.
- Une allocation cible normalement `sale_id` pour reglement immediat, `receivable_id` pour recouvrement, `payable_id` pour reglement fournisseur, ou `expense_id` pour depense. Les allocations cumulees ne doivent pas depasser le montant du paiement ni le solde du document; les verifier dans une transaction serveur.

### 5.8 Stock, transferts et inventaires

#### `stock_transfers`

- `id BIGINT UNSIGNED PK AUTO_INCREMENT`, `company_id BIGINT UNSIGNED FK -> companies.id`
- `source_store_id BIGINT UNSIGNED FK -> stores.id`, `destination_store_id BIGINT UNSIGNED FK -> stores.id`
- `transfer_number VARCHAR(40)`, `status VARCHAR(20) NOT NULL DEFAULT 'draft'`, `reason VARCHAR(500)`, `shipped_at DATETIME(6)?`, `received_at DATETIME(6)?`
- `created_by_id BIGINT UNSIGNED FK -> users.id`, `received_by_id BIGINT UNSIGNED? FK -> users.id`
- Audit commun; UNIQUE `(source_store_id,transfer_number)`; CHECK source != destination; index `(destination_store_id,status)`.
- Statuts : `draft`, `in_transit`, `received`, `cancelled`.

#### `stock_transfer_items`

- `id BIGINT UNSIGNED PK AUTO_INCREMENT`, `transfer_id BIGINT UNSIGNED FK -> stock_transfers.id`, `product_id BIGINT UNSIGNED FK -> products.id`
- `quantity_sent DECIMAL(18,3) NOT NULL`, `quantity_received DECIMAL(18,3)?`, `unit_cost_snapshot DECIMAL(18,2) NOT NULL DEFAULT 0`
- `created_at`; UNIQUE `(transfer_id,product_id)`; CHECK quantite envoyee > 0; index `(product_id)`.

#### `inventory_counts`

- `id BIGINT UNSIGNED PK AUTO_INCREMENT`, `company_id BIGINT UNSIGNED FK -> companies.id`, `store_id BIGINT UNSIGNED FK -> stores.id`
- `count_number VARCHAR(40)`, `status VARCHAR(16) NOT NULL DEFAULT 'draft'`, `started_at DATETIME(6) NOT NULL`, `completed_at DATETIME(6)?`
- `created_by_id BIGINT UNSIGNED FK -> users.id`, `validated_by_id BIGINT UNSIGNED? FK -> users.id`, `validated_at DATETIME(6)?`, `notes TEXT?`
- Audit commun; UNIQUE `(store_id,count_number)`; index `(store_id,status,started_at)`.

#### `inventory_count_lines`

- `id BIGINT UNSIGNED PK AUTO_INCREMENT`, `inventory_count_id BIGINT UNSIGNED FK -> inventory_counts.id`, `product_id BIGINT UNSIGNED FK -> products.id`
- `expected_quantity DECIMAL(18,3) NOT NULL`, `counted_quantity DECIMAL(18,3)?`, `difference_quantity DECIMAL(18,3)?`, `reason VARCHAR(500)?`
- `created_at`, `updated_at`; UNIQUE `(inventory_count_id,product_id)`; CHECK expected/count >=0; index `(product_id)`.
- L'ecart valide genere un mouvement stock; conserver les quantites attendue et comptee pour l'audit.

#### `stock_movements`

- `id BIGINT UNSIGNED PK AUTO_INCREMENT`, `company_id BIGINT UNSIGNED FK -> companies.id`, `store_id BIGINT UNSIGNED FK -> stores.id`, `product_id BIGINT UNSIGNED FK -> products.id`
- `movement_type VARCHAR(24)`, `quantity_delta DECIMAL(18,3) NOT NULL`, `unit_cost DECIMAL(18,2) NOT NULL DEFAULT 0`, `reason VARCHAR(500)?`
- `status VARCHAR(16) NOT NULL DEFAULT 'posted'`, `occurred_at DATETIME(6) NOT NULL`, `created_by_id BIGINT UNSIGNED FK -> users.id`
- Liens de source nullable : `sale_item_id BIGINT UNSIGNED? FK -> sale_items.id`, `purchase_receipt_item_id BIGINT UNSIGNED? FK -> purchase_receipt_items.id`, `transfer_item_id BIGINT UNSIGNED? FK -> stock_transfer_items.id`, `inventory_count_line_id BIGINT UNSIGNED? FK -> inventory_count_lines.id`.
- `created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)` (pas de mise a jour ni suppression).
- CHECK `quantity_delta <> 0`, cout >=0; index `(store_id,product_id,occurred_at)`, `(company_id,occurred_at)`, sur chaque lien source.
- Types : `receipt`, `sale`, `return`, `transfer_out`, `transfer_in`, `adjustment`, `damage`, `expiry`, `inventory`. Quantite positive = entree, negative = sortie. La paire de mouvements de transfert est atomique et reference le meme `transfer_item_id`.

### 5.9 Caisse et depenses

#### `cash_registers`

- `id BIGINT UNSIGNED PK AUTO_INCREMENT`, `store_id BIGINT UNSIGNED FK -> stores.id`, `code VARCHAR(32)`, `name VARCHAR(100)`, `is_active BOOLEAN NOT NULL DEFAULT TRUE`
- Audit commun; UNIQUE `(store_id,code)`; index `(store_id,is_active)`.
- Le frontend represente actuellement une caisse par magasin; cette table laisse evoluer vers plusieurs postes physiques.

#### `cash_sessions`

- `id BIGINT UNSIGNED PK AUTO_INCREMENT`, `cash_register_id BIGINT UNSIGNED FK -> cash_registers.id`, `opened_by_id BIGINT UNSIGNED FK -> users.id`, `closed_by_id BIGINT UNSIGNED? FK -> users.id`
- `status VARCHAR(12) NOT NULL DEFAULT 'open'`, `opened_at DATETIME(6) NOT NULL`, `closed_at DATETIME(6)?`
- `opening_amount DECIMAL(18,2) NOT NULL`, `expected_amount DECIMAL(18,2)?`, `counted_amount DECIMAL(18,2)?`, `variance_amount DECIMAL(18,2)?`, `closing_note VARCHAR(500)?`
- Audit commun.
- CHECK montant >=0; index `(cash_register_id,status)`, `(opened_by_id,opened_at)`, `(closed_at)`.
- Garantir une seule session ouverte par caisse sous verrou transactionnel (MySQL ne fournit pas d'index unique partiel standard); calculer esperance et ecart cote serveur.

#### `cash_movements`

- `id BIGINT UNSIGNED PK AUTO_INCREMENT`, `cash_session_id BIGINT UNSIGNED FK -> cash_sessions.id`, `movement_type VARCHAR(8)`, `amount DECIMAL(18,2) NOT NULL`, `reason VARCHAR(500) NOT NULL`
- `payment_id BIGINT UNSIGNED? FK -> payments.id`, `created_by_id BIGINT UNSIGNED FK -> users.id`, `occurred_at DATETIME(6) NOT NULL`
- `created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)`; pas de suppression/mise a jour.
- CHECK type `in/out`, montant >0; index `(cash_session_id,occurred_at)`. Une vente espece est comptabilisee via le paiement et ne doit pas etre doublee comme mouvement manuel.

#### `expense_categories`

- `id BIGINT UNSIGNED PK AUTO_INCREMENT`, `company_id BIGINT UNSIGNED FK -> companies.id`, `name VARCHAR(80)`, `is_active BOOLEAN NOT NULL DEFAULT TRUE`
- Audit commun; UNIQUE `(company_id,name)`.
- Prevoir les categories actuellement affichees : loyer, salaires, transport, electricite, internet, frais bancaires, prelevement personnel, autre.

#### `expenses`

- `id BIGINT UNSIGNED PK AUTO_INCREMENT`, `company_id BIGINT UNSIGNED FK -> companies.id`, `store_id BIGINT UNSIGNED FK -> stores.id`
- `expense_number VARCHAR(40)`, `category_id BIGINT UNSIGNED FK -> expense_categories.id`, `description VARCHAR(500)`, `amount DECIMAL(18,2) NOT NULL`
- `status VARCHAR(16) NOT NULL DEFAULT 'pending'`, `occurred_at DATETIME(6) NOT NULL`, `created_by_id BIGINT UNSIGNED FK -> users.id`
- `approved_by_id BIGINT UNSIGNED? FK -> users.id`, `approved_at DATETIME(6)?`, `receipt_reference VARCHAR(100)?`, `notes TEXT?`
- Audit commun; UNIQUE `(store_id,expense_number)`; index `(store_id,occurred_at)`, `(category_id,occurred_at)`, `(status,occurred_at)`.
- La saisie du frontend inclut un mode de paiement; le mode et la reference sont stockes dans `payments` et relies par `payment_allocations`, pas dupliques ici.

### 5.10 Notifications, activite et numerotation

#### `notifications`

- `id BIGINT UNSIGNED PK AUTO_INCREMENT`, `company_id BIGINT UNSIGNED FK -> companies.id`, `store_id BIGINT UNSIGNED? FK -> stores.id`, `user_id BIGINT UNSIGNED? FK -> users.id`
- `notification_type VARCHAR(40)`, `title VARCHAR(200)`, `message TEXT`, `status VARCHAR(12) NOT NULL DEFAULT 'unread'`
- `entity_type VARCHAR(40)?`, `entity_id BIGINT UNSIGNED?`, `read_at DATETIME(6)?`, `created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)`
- Index `(user_id,status,created_at)`, `(store_id,created_at)`. `entity_type/entity_id` est un lien de navigation, pas une FK polymorphique; conserver aussi les FK dans les tables de regles metier si necessaire.
- Generer stock bas, credit en retard, paiement a verifier et anomalies depuis des evenements/regles.

#### `activity_logs`

- `id BIGINT UNSIGNED PK AUTO_INCREMENT`, `company_id BIGINT UNSIGNED FK -> companies.id`, `store_id BIGINT UNSIGNED? FK -> stores.id`, `actor_user_id BIGINT UNSIGNED? FK -> users.id`
- `action VARCHAR(80)`, `entity_type VARCHAR(40)`, `entity_id VARCHAR(64)?`, `summary VARCHAR(500)`, `details JSON?`, `ip_address VARBINARY(16)?`, `user_agent VARCHAR(500)?`
- `created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)`; index `(company_id,created_at)`, `(store_id,created_at)`, `(actor_user_id,created_at)`, `(entity_type,entity_id)`.
- Journal append-only et non modifiable depuis l'interface. Ne pas mettre de secrets ou de donnees de paiement sensibles dans `details`.

#### `document_sequences`

- `id BIGINT UNSIGNED PK AUTO_INCREMENT`, `store_id BIGINT UNSIGNED FK -> stores.id`, `document_type VARCHAR(24)`, `prefix VARCHAR(8)`, `period_year SMALLINT UNSIGNED`, `next_number BIGINT UNSIGNED NOT NULL DEFAULT 1`
- `updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6)`.
- UNIQUE `(store_id,document_type,period_year)`; generation sous verrou/transaction pour eviter les doublons en concurrence. Utiliser pour factures, achats, receptions, transferts, inventaires et depenses.

## 6. Cardinalites detaillees et tables d'association

| Relation | Cardinalite | Table associative / note |
|---|---|---|
| Entreprise - magasins | 1-N | `stores.company_id` |
| Entreprise - utilisateurs/produits/clients/fournisseurs | 1-N | FK `company_id` |
| Utilisateurs - magasins | N-N | `user_stores` |
| Utilisateurs - roles | N-N | `user_roles` |
| Roles - permissions | N-N | `role_permissions` |
| Utilisateurs - exceptions de permission | N-N | `user_permission_overrides` |
| Produits - magasins | N-N | `store_products`, porte le stock et cout moyen |
| Produits - listes de prix | N-N | `product_prices` |
| Clients/fournisseurs - magasins | N-N facultatif | `store_customers`, `store_suppliers` si perimetre magasin |
| Ventes - lignes de vente | 1-N | `sale_items` |
| Ventes - creance | 1-0..1 | `receivables.sale_id UNIQUE` |
| Achats - lignes d'achat | 1-N | `purchase_items` |
| Achats - receptions | 1-N | `purchase_receipts`; lignes via `purchase_receipt_items` |
| Achats - dette fournisseur | 1-0..1 | `payables.purchase_id UNIQUE` |
| Paiements - documents regles | N-N | `payment_allocations`, avec une seule cible par allocation |
| Transfert - produits | 1-N | `stock_transfer_items` |
| Inventaire - lignes de comptage | 1-N | `inventory_count_lines` |
| Magasin - caisse - sessions | 1-N puis 1-N | `cash_registers`, `cash_sessions` |
| Session - mouvements manuels | 1-N | `cash_movements` |
| Utilisateur - notifications | 1-N | `notifications.user_id` (NULL pour annonce magasin) |

## 7. Regles metier / integrite a imposer dans Django

1. **Isolation tenant** : chaque lecture et mutation filtre `company_id`; verifier que toutes les FK referenced appartiennent a la meme entreprise.
2. **Stock** : ne jamais editer silencieusement le stock. Ecrire un mouvement immuable et mettre a jour `store_products.on_hand_quantity` dans la meme transaction; interdire les stocks negatifs sauf permission et regle explicite.
3. **Vente** : reserver/verifier le stock avec verrouillage (`SELECT ... FOR UPDATE`), creer en-tete, lignes, paiements/allocation, mouvements de sortie et eventuelle creance dans une transaction unique.
4. **Caisse** : seule une session ouverte du magasin/caisse peut accepter une operation especes; clore sous verrou et figer expected, counted et variance. La vente hors session n'est possible que si la regle du produit l'autorise.
5. **Paiement** : modes numeriques exigent reference; verifier unicite, statut et approbateur. Les montants confirmes sont immuables; contre-passation explicite pour corrections.
6. **Credits et dettes** : calculer soldes depuis les factures moins les allocations confirmees; faire respecter plafond, retard, limites de radiation et validation proprietaire au serveur.
7. **Achats** : le stock n'augmente qu'a la validation des lignes de reception. Calculer le cout moyen pondere cote serveur et consigner le cout snapshot dans les mouvements.
8. **Transferts** : expedition debite la source et creation d'un mouvement destination en transit; reception credite destination et clot le meme transfert. Le processus doit etre atomique et idempotent.
9. **Arrondis et monnaie** : devise MGA; stocker la precision decimale, appliquer une politique d'arrondi unique par document. Les totaux d'en-tete doivent correspondre a la somme des lignes + taxes - remises.
10. **Desactivation** : clients, produits, magasins et utilisateurs referencies par des transactions ne sont pas supprimes; marquer inactifs. Les transactions, mouvements, allocations et journaux sont conserves.
11. **Audit** : toutes les actions sensibles (prix, permissions, caisse, ajustement, radiation, validation/refus de paiement) produisent un journal contenant acteur, magasin, horodatage et references.
12. **No de facture** : reserver le numero dans `document_sequences` a l'interieur de la transaction; ne pas generer via `resources.length + 1`.

## 8. Donnees a ne pas transformer en tables de faits

- Le panier temporaire du navigateur devient une session de vente brouillon uniquement si le besoin metier l'exige; `sessionStorage` actuel n'est pas une source fiable.
- Les listes de statuts, types de vente et permissions sont des choix de domaine seedes en base ou des constantes versionnees, pas des enregistrements de vente.
- Les KPI, graphes de stock, paiements et chiffres d'affaires sont des agregats SQL/API sur les tables transactionnelles.
- Les pourcentages, visiteurs, croissances et habitudes clients statiques dans `Rapports.tsx` sont des exemples visuels seulement. Ne pas les enregistrer comme historiques reels.
- Les notifications toast et choix de filtre UI ne necessitent pas de persistance. Seules les notifications utilisateur persistantes et les preferences explicites doivent etre stockees.

## 9. Indexation et strategie de suppression

- Ajouter un index a chaque FK (Django le fait en general pour `ForeignKey`; verifier les migrations).
- Index composites prioritairement sur les listes filtrees : `(company_id,store_id,created_at)`, `(store_id,status,date)`, `(customer_id,status,due_at)`, `(product_id,store_id)` selon les colonnes effectives.
- Eviter les index sur tous les champs texte; utiliser recherche prefixee ou index FULLTEXT uniquement si la recherche de catalogue l'exige.
- Ajouter des contraintes uniques pour codes produit, e-mail entreprise, numeros de documents par magasin et references de paiement selon la politique.
- `ON DELETE RESTRICT` sur les transactions et referentiels ayant de l'historique. `CASCADE` reserve aux tables d'association (roles-permissions, user-stores, product_prices) et aux lignes d'un brouillon si la suppression logique n'est pas retenue.
- Utiliser l'archivage logique (`status='inactive'`, `deleted_at` seulement pour les brouillons/objets non comptables) plutot que supprimer factures, paiements, mouvements, caisses et journaux.

## 10. Mise en oeuvre Django suggeree

- Commencer par `Company`, `Store`, `User` (un `AUTH_USER_MODEL` personnalise avant la premiere migration), RBAC et parametres.
- Puis catalogue/stock; ensuite achats et ventes; enfin paiements, credits, caisse, depenses, alertes et rapports.
- Utiliser `DecimalField(max_digits=18, decimal_places=2)` pour monnaie et `DecimalField(max_digits=18, decimal_places=3)` pour quantites.
- Declarer `UniqueConstraint`, `CheckConstraint`, index composites et `PROTECT`/`RESTRICT` dans les modeles Django; les validations seules dans les formulaires frontend ne suffisent pas.
- Creer des tests transactionnels de concurrence pour numero de facture, vente de la derniere unite en stock, ouverture de caisse et allocations de paiement.
- Les tables `store_customers` / `store_suppliers` sont facultatives selon la decision produit sur la visibilite inter-magasins. `cash_registers` est necessaire si plusieurs caisses physiques par magasin seront supportees.
