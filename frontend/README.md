# StockManager — frontend

Interface React, TypeScript et Vite pour la V1 de StockManager. Les styles sont écrits en CSS classique, sans framework CSS.

## Démarrage

```bash
npm install
npm run dev
```

Le compte de démonstration s’ouvre depuis `/connexion`. Les données sont des exemples stockés en mémoire pendant la session ; le panier de vente est conservé dans le stockage de session du navigateur. Les actions locales sont identifiées comme démonstration et ne créent aucune écriture métier sur le serveur.

Chaque magasin possède son propre stock dans les données de démonstration. Les achats et réceptions alimentent le magasin sélectionné ; un transfert sort du magasin d’origine puis n’entre dans le magasin destinataire qu’après confirmation de réception. Il n’existe pas de dépôt distinct.

## Vérifications

```bash
npm run lint
npm run build
```

## Connexion API

Copier `.env.example` vers `.env.local` puis renseigner l’URL de l’API dans `VITE_API_BASE_URL`. Les appels Axios partagés et les services génériques de lecture, création et mise à jour sont dans `src/services/`.

Le backend présent dans le dépôt ne déclare actuellement que la route Django `/admin/`. Il ne fournit pas de routes REST métier ni d’authentification consommable par ce frontend. L’interface reste donc en mode démonstration, même si `VITE_API_BASE_URL` est défini ; les modules API doivent être raccordés après livraison des endpoints.

### Endpoints métier à fournir

- Authentification, session, permissions, utilisateurs et journal d’activité.
- Entreprise, magasins, paramètres et sauvegardes.
- Produits, catégories, unités et import de catalogue.
- Stock par magasin, lots, inventaires et transferts en deux étapes.
- Fournisseurs, commandes, réceptions et retours.
- Ventes, devis, factures, avoirs, retours et impressions A4 / ticket.
- Sessions de caisse, mouvements, comptages et clôtures.
- Clients, plafonds, créances, dettes, paiements et rapprochements.
- Dépenses, tableaux de bord, rapports et exports autorisés.
- Notifications, alertes et canaux de livraison.

L’autorisation doit rester contrôlée côté serveur pour chaque opération ; masquer un bouton ne constitue pas un contrôle d’accès.

La gestion de caisse du frontend conserve les sessions, mouvements et références de ventes associées dans le `localStorage` du navigateur. Les ventes restent lues depuis la ressource existante ; les données de caisse locales ne sont pas synchronisées entre appareils ou navigateurs et seront à migrer vers l’API lorsque ses endpoints seront disponibles.
