# Cahier des charges — Application StockManager

## 1. Présentation générale

### 1.1 Objet du document

Le présent cahier des charges décrit de manière exhaustive les besoins fonctionnels, les règles métier, les exigences d’interface, les contraintes de sécurité, les performances attendues et les critères d’acceptation de l’application StockManager.

StockManager est une application professionnelle de gestion commerciale destinée aux entreprises disposant d’un ou plusieurs magasins. Elle centralise les opérations de vente, les achats, les stocks, la caisse, les relations clients et fournisseurs, les créances, les dépenses, les rapports et les droits d’accès.

Ce document est indépendant des choix techniques. Il ne prescrit aucune technologie, aucun cadre de développement ni aucun environnement d’exécution.

### 1.2 Objectifs

- Disposer d’une vision fiable et actualisée de l’activité commerciale.
- Centraliser les données sur tous les magasins accessibles.
- Suivre chaque produit, son stock, ses prix et ses mouvements.
- Sécuriser les ventes, les achats, les stocks et les opérations de caisse.
- Faciliter les approvisionnements entre dépôt central et magasins.
- Fournir des informations comptables, commerciales et opérationnelles.
- Limiter chaque utilisateur aux actions autorisées par son rôle.
- Permettre une consultation et une utilisation depuis ordinateur, tablette et téléphone.
- Conserver l’historique des opérations et rendre les actions traçables.

### 1.3 Périmètre

Le système couvre :

- l’entreprise et ses magasins ;
- les utilisateurs, rôles et permissions ;
- le catalogue produits et les catégories ;
- les stocks locaux, le dépôt central et les transferts ;
- les ventes au détail et en gros ;
- les achats fournisseurs et les réceptions ;
- les caisses, sessions et mouvements d’espèces ;
- les clients, fournisseurs, créances et paiements ;
- les dépenses ;
- les inventaires ;
- les notifications ;
- le tableau de bord ;
- les rapports, exports et impressions ;
- les paramètres généraux et les documents commerciaux ;
- le journal d’activité.

### 1.4 Hors périmètre initial

Sauf décision ultérieure, ne sont pas obligatoires dans la première version :

- e-commerce ;
- livraison ou suivi GPS ;
- commande mobile publique ;
- intégration bancaire automatique ;
- facturation électronique officielle ;
- comptabilité générale complète ;
- gestion de paie ;
- gestion des ressources humaines ;
- achats directement depuis plusieurs fournisseurs simultanément ;
- gestion des tâches ou du planning ;
- gestion des abonnements clients ;
- marketing automatisé ;
- application native installable sur les stores ;
- télémétrie publicitaire ;
- traduction dans plusieurs langues.

Ces fonctions peuvent être proposées ultérieurement sans modification du cœur existant.

---

## 2. Acteurs et rôles

### 2.1 Propriétaire

Le propriétaire dispose d’un accès complet à l’entreprise. Il peut :

- choisir tous les magasins ou un magasin précis ;
- gérer l’entreprise et les paramètres sensibles ;
- gérer les magasins ;
- gérer les utilisateurs, rôles et permissions ;
- consulter tous les rapports ;
- consulter les coûts d’achat et les marges ;
- approuver les exceptions ;
- forcer la clôture d’une session de caisse ;
- gérer les opérations du dépôt central ;
- consulter l’historique complet.

### 2.2 Responsable de magasin

Le responsable peut piloter son magasin dans les limites définies par les permissions. Il peut notamment gérer les ventes, les stocks, les achats, les clients, les fournisseurs, les dépenses et les sessions de caisse selon son domaine.

### 2.3 Caissier

Le caissier travaille principalement sur :

- la vente ;
- le panier ;
- les encaissements ;
- l’ouverture et la clôture de sa caisse ;
- la consultation de ses ventes ;
- les mouvements autorisés pendant sa session.

Il ne doit pas pouvoir consulter les données confidentielles ou les magasins auxquels il n’est pas affecté, sauf permission explicite.

### 2.4 Magasinier

Le magasinier travaille principalement sur :

- les produits ;
- les stocks ;
- les entrées et sorties ;
- les inventaires ;
- les transferts ;
- les réceptions ;
- les alertes de stock.

### 2.5 Comptable

Le comptable peut consulter et gérer selon ses droits :

- les achats ;
- les paiements ;
- les créances ;
- les dépenses ;
- les rapports ;
- les exports ;
- les documents commerciaux.

Il ne doit pas pouvoir effectuer une opération de vente ou de caisse si aucune permission ne lui a été accordée.

### 2.6 Rôle personnalisé

Chaque permission peut être attribuée individuellement à un rôle personnalisé. Les accès doivent être explicites, fins et cumulables.

### 2.7 Affectation aux magasins

Un utilisateur peut être affecté à un ou plusieurs magasins. Il ne doit voir que les magasins auxquels il est affecté, sauf le propriétaire ou une permission particulière autorisant la consultation inter-magasins.

À chaque connexion :

- un magasin actif est proposé ;
- l’utilisateur doit choisir explicitement un magasin ;
- la vue “Tous les magasins” peut être réservée au propriétaire ;
- les écrans incompatibles avec le contexte actif doivent être masqués ou bloqués ;
- les opérations de caisse ou de vente doivent être interdites au dépôt central.

---

## 3. Organisation générale de l’application

### 3.1 Structure

L’application doit comprendre :

1. une page de connexion ;
2. une barre latérale de navigation ;
3. une barre supérieure ;
4. un contenu principal ;
5. des tableaux de données ;
6. des formulaires ;
7. des fenêtres de saisie ;
8. des notifications ;
9. des badges d’état ;
10. des indicateurs et graphiques ;
11. des messages de confirmation et d’erreur ;
12. des écrans sans donnée et des écrans d’accès refusé.

### 3.2 Navigation

La navigation doit être organisée en quatre familles :

- Vue d’ensemble : tableau de bord ;
- Activité : ventes, caisse, achats, stocks, dépôt central, produits ;
- Relations : clients, fournisseurs, dettes et créances, paiements ;
- Gestion : dépenses, rapports, notifications, entreprise et magasins, utilisateurs, journal d’activité, paramètres.

Les éléments non autorisés ne doivent pas être affichés.

### 3.3 Sélection du magasin

Le magasin actif doit rester visible en permanence dans l’entête de travail.

Les données affichées doivent correspondre à ce magasin, sauf dans une vue globale autorisée.

Le changement de magasin doit :

- mettre immédiatement à jour les écrans ;
- vider ou remplacer les données sensibles du contexte précédent ;
- empêcher une vente ou une opération dans un magasin non autorisé ;
- être confirmé si une opération non enregistrée serait abandonnée.

### 3.4 Messages et feedback

Toute action importante doit produire un retour visible :

- confirmation après création, modification, validation ou suppression ;
- erreur avec motif compréhensible ;
- chargement pendant les opérations longues ;
- désactivation des actions pendant l’envoi ;
- possibilité de fermer les messages ;
- absence de blocage silencieux.

---

## 4. Connexion et sécurité

### 4.1 Connexion

La page de connexion doit permettre :

- la saisie de l’identifiant ou de l’adresse e-mail ;
- la saisie du mot de passe ;
- l’affichage masqué du mot de passe ;
- une option sûre d’affichage temporaire ;
- la validation côté interface et côté serveur ;
- un message clair en cas d’échec ;
- la redirection vers le tableau de bord après réussite ;
- la redirection vers la page demandée si elle était autorisée.

### 4.2 Session

- Toute session doit expirer après une période d’inactivité configurable.
- Toute tentative d’accès expiré doit conduire à une reconnexion.
- Une déconnexion doit supprimer les droits locaux et fermer la session distante.
- Plusieurs appareils doivent pouvoir accéder aux données partagées.
- Le panier peut être conservé localement uniquement lorsqu’un mécanisme explicite est prévu, mais toutes les opérations validées doivent être enregistrées au serveur.
- Une même vente ne doit jamais être créée deux fois à cause d’un double clic ou d’une reconnexion.

### 4.3 Mots de passe

- La longueur minimale doit être configurable, avec un minimum absolu de huit caractères.
- Aucun mot de passe ne doit être affiché ou exporté.
- Un utilisateur doit pouvoir être créé avec un mot de passe temporaire.
- Un utilisateur doit pouvoir changer son mot de passe.
- Le propriétaire ou un administrateur autorisé doit pouvoir réinitialiser un mot de passe.
- Les échecs répétés doivent être bloqués selon une règle configurable.

### 4.4 Autorisations

Les autorisations doivent être vérifiées :

- avant l’affichage d’une page ;
- avant l’affichage d’un bouton ;
- avant toute opération ;
- côté serveur, jamais uniquement côté interface.

Les règles principales sont :

- consultation du stock ;
- gestion du stock ;
- entrée de stock ;
- sortie de stock ;
- ajustement ;
- inventaire ;
- validation d’inventaire ;
- consultation des ventes ;
- création de vente ;
- consultation des ventes des autres caissiers ;
- export des ventes ;
- création et validation des achats ;
- consultation des coûts d’achat ;
- gestion des clients ;
- gestion des fournisseurs ;
- gestion des créances ;
- gestion des paiements ;
- gestion des dépenses ;
- consultation des rapports ;
- export des rapports ;
- gestion des utilisateurs ;
- gestion des magasins ;
- gestion des paramètres ;
- gestion du dépôt central ;
- gestion des transferts ;
- clôture des caisses.

---

## 5. Tableau de bord

### 5.1 Indicateurs clés

Le tableau de bord doit afficher selon les permissions :

- chiffre d’affaires ;
- nombre de ventes ;
- bénéfice brut ;
- valeur du stock ;
- nombre de produits à surveiller ;
- quantité en rupture ;
- quantité en stock bas ;
- achats sur la période ;
- quantité du dépôt central ;
- valeur du dépôt central ;
- quantité en transit ;
- créances non réglées ;
- mouvements récents.

### 5.2 Filtres

Les indicateurs doivent pouvoir être filtrés par :

- période ;
- magasin ;
- tous les magasins pour les profils autorisés ;
- dépôt central dans ses vues dédiées.

Les périodes proposées sont au minimum :

- journée ;
- semaine ;
- mois ;
- trimestre ;
- année ;
- période personnalisée.

### 5.3 Analyses

Le tableau de bord doit fournir :

- évolution du chiffre d’affaires ;
- comparaison des ventes et achats ;
- produits les plus vendus ;
- valeur du stock par catégorie ;
- ventes par magasin ;
- activité récente ;
- points d’attention ;
- listes détaillées au clic sur les indicateurs.

### 5.4 Autres indicateurs

La vue peut aussi présenter :

- dépenses ;
- créances ;
- dettes fournisseurs ;
- nombre de ventes en retard ;
- ventes annulées ;
- ventes remboursées ;
- tickets moyens ;
- statut des caisses.

---

## 6. Entreprise et magasins

### 6.1 Informations de l’entreprise

L’application doit permettre de définir :

- nom de l’entreprise ;
- NIF ;
- STAT ;
- téléphone ;
- adresse ;
- adresse e-mail ;
- devise ;
- zone horaire ;
- activation de la TVA ;
- taux de TVA ;
- seuil de remise nécessitant une approbation ;
- durée d’inactivité ;
- durée d’alerte avant péremption ;
- longueur minimale des mots de passe.

La devise par défaut doit être l’Ariary malgache.

### 6.2 Gestion des magasins

Pour chaque magasin, l’application doit gérer :

- code unique ;
- nom unique ;
- responsable ;
- téléphone ;
- ville ou localisation ;
- adresse ;
- statut actif ou inactif ;
- préfixe de facturation unique ;
- format de document ;
- prochain numéro de document ;
- stocks propres ;
- affectation des utilisateurs ;
- caisse propre.

### 6.3 Règles

- Deux magasins ne peuvent pas avoir le même code, nom ou préfixe.
- Un magasin inactif ne peut pas recevoir une nouvelle opération.
- Un utilisateur ne peut pas utiliser un magasin auquel il n’est pas affecté.
- La désactivation d’un magasin ne doit pas effacer son historique.
- Toute création ou modification doit être confirmée.
- Les informations essentielles doivent être affichées dans les documents.

---

## 7. Produits et catégories

### 7.1 Catalogue produit

Chaque produit doit permettre de renseigner :

- code unique ;
- code-barres ;
- désignation ;
- catégorie ;
- image facultative ;
- unité de vente ;
- prix de détail ;
- prix de gros ;
- coût d’achat ;
- seuil de réapprovisionnement ;
- emplacement ;
- emplacement central ;
- statut actif ou inactif ;
- date de création ;
- date de modification.

L’image ne doit pas dépasser une taille fixée et doit être dans les formats autorisés.

### 7.2 Règles produit

- Le code produit doit être unique.
- Le code-barres doit être accepté sans ambiguïté.
- Le prix de détail ne peut pas être négatif.
- Le prix de gros ne peut pas être négatif.
- Le coût d’achat ne peut pas être négatif.
- Le stock initial ne peut pas être enregistré comme mouvement sans traçabilité.
- Un produit inactif ne doit pas être disponible dans les nouvelles ventes.
- Un produit inactif doit rester visible dans l’historique.
- Une suppression définitive ne doit pas être possible si des opérations sont déjà liées.

### 7.3 Affectation aux magasins

Un produit peut être affecté à plusieurs magasins avec :

- quantité disponible ;
- quantité réservée ;
- seuil de réapprovisionnement ;
- coût moyen ;
- emplacement local ;
- statut.

L’affectation doit permettre :

- la consultation du stock par magasin ;
- l’augmentation ou la diminution lors des opérations autorisées ;
- l’identification des ruptures ;
- l’exclusion du stock négatif dans les ventes.

### 7.4 Catégories

Les catégories doivent permettre :

- la création ;
- la modification ;
- l’activation ;
- la désactivation ;
- l’affichage dans les filtres ;
- le regroupement pour les rapports.

---

## 8. Ventes

### 8.1 Nouvelle vente

L’écran de vente doit afficher :

- la recherche de produits ;
- le lecteur de code-barres ;
- les catégories ;
- les prix ;
- le panier ;
- le client ;
- le type de prix ;
- le mode de paiement ;
- les remises ;
- le montant reçu ;
- la monnaie à rendre ;
- la vente au comptoir ;
- les ventes récentes ;
- la possibilité d’imprimer ou télécharger le reçu.

### 8.2 Recherche produit

La recherche doit être possible par :

- désignation ;
- code ;
- code-barres ;
- catégorie ;
- emplacement ;
- disponibilité.

Un produit insuffisant ou indisponible ne doit pas pouvoir être ajouté dans une quantité supérieure au stock disponible.

### 8.3 Panier

Le panier doit permettre :

- ajouter un produit ;
- augmenter la quantité ;
- diminuer la quantité ;
- supprimer une ligne ;
- vider le panier ;
- conserver le panier sur l’appareil dans les limites prévues ;
- préserver les données lors d’un simple changement d’affichage ;
- empêcher une vente si le magasin ou la caisse est invalide.

### 8.4 Client

Chaque vente peut être associée à :

- un client comptoir ;
- un client enregistré ;
- un client avec prix de gros ;
- un client avec plafond de crédit.

Le client doit être recherché rapidement par nom ou téléphone.

### 8.5 Remises

- Les remises doivent être limitées selon les droits de l’utilisateur.
- Un seuil de remise peut être configuré.
- Une remise dépassant ce seuil doit nécessiter une approbation.
- Une vente sous le coût d’achat peut nécessiter une approbation.
- Toute remise exceptionnelle doit être enregistrée dans le journal.

### 8.6 Paiement

Les modes de paiement proposés doivent pouvoir inclure :

- espèces ;
- mobile money ;
- carte bancaire ;
- virement ;
- chèque ;
- paiement mixte, si activé ;
- crédit.

Les ventes au crédit doivent respecter :

- le plafond du client ;
- les échéances ;
- l’autorisation éventuelle ;
- la mise à jour des créances ;
- l’enregistrement du paiement initial si une partie est encaissée.

### 8.7 Vente en espèces

Une vente en espèces doit :

- exiger une session de caisse ouverte ;
- utiliser la caisse du magasin actif ;
- être enregistrée sous le caissier responsable ;
- mettre à jour le stock ;
- mettre à jour la vente ;
- ajouter le montant encaissé à la caisse ;
- produire un reçu.

### 8.8 Validation

Avant validation, l’application doit vérifier :

- la présence d’au moins un article ;
- la disponibilité du stock ;
- la validité des quantités ;
- la validité des prix ;
- la validité du mode de paiement ;
- la validité de la caisse ;
- les limites de crédit ;
- les autorisations de remise ;
- l’unicité de l’opération.

### 8.9 Documents de vente

La vente validée doit générer :

- un numéro unique ;
- une date et une heure ;
- le magasin ;
- le caissier ;
- le client ;
- les produits ;
- les quantités ;
- les prix ;
- les remises ;
- les taxes ;
- le total ;
- le paiement ;
- les mentions fiscales ;
- un reçu A4 ou 80 millimètres selon la configuration.

### 8.10 Annulation et remboursement

- Une vente peut être annulée uniquement selon les droits.
- Une annulation peut nécessiter un motif obligatoire.
- Une vente annulée ne doit pas être comptée dans le chiffre d’affaires.
- Le remboursement peut être total ou partiel selon les droits.
- Le stock doit être remis à disposition lors d’un remboursement accepté.
- Le solde de caisse doit être corrigé lorsque le remboursement est en espèces.
- Toute annulation ou remboursement doit être conservé dans l’historique.

---

## 9. Achats et approvisionnements

### 9.1 Création d’un achat

Un achat doit permettre de renseigner :

- fournisseur ;
- magasin ou dépôt central ;
- numéro de facture fournisseur ;
- date de commande ;
- date de réception ;
- articles ;
- quantités ;
- coût unitaire ;
- frais de transport ;
- remises ;
- taxe ;
- montant payé ;
- solde dû ;
- mode de paiement ;
- référence de transaction.

### 9.2 Réception

Lors de la réception :

- le stock est augmenté ;
- le coût moyen pondéré est recalculé ;
- l’achat est historisé ;
- le fournisseur est mis à jour ;
- les paiements sont enregistrés ;
- les mouvements de stock sont créés ;
- les opérations sont réalisées de manière atomique : tout est validé ensemble ou rien n’est enregistré.

### 9.3 Statuts

Les statuts proposés sont au minimum :

- en attente ;
- partiel ;
- reçu ;
- annulé ;
- validé.

### 9.4 Règles

- Une réception ne peut pas dépasser les quantités prévues sauf autorisation explicite.
- Une facture fournisseur peut être partiellement payée.
- Une facture peut être reçue au dépôt central ou dans un magasin.
- Toute modification après validation doit être limitée ou nécessiter une validation.
- Une annulation ne doit pas permettre de retirer plusieurs fois le stock.
- Les coûts d’achat doivent être masqués aux utilisateurs sans permission.

---

## 10. Stocks et inventaires

### 10.1 Vue stock

La vue des stocks doit présenter :

- produit ;
- catégorie ;
- magasin ;
- emplacement ;
- quantité disponible ;
- quantité réservée ;
- seuil de réapprovisionnement ;
- coût moyen ;
- valeur estimée ;
- statut ;
- alertes.

Les produits peuvent être filtrés par :

- catégorie ;
- magasin ;
- statut ;
- rupture ;
- stock bas ;
- emplacement ;
- disponibilité ;
- recherche textuelle.

### 10.2 Statuts du stock

- En rupture : quantité disponible égale ou inférieure à zéro.
- Stock bas : quantité disponible sous le seuil configuré.
- Disponible : quantité suffisante.
- Inactif : produit désactivé.

### 10.3 Entrées de stock

Les entrées peuvent provenir de :

- achat ;
- retour client ;
- ajustement positif ;
- transfert reçu ;
- réception centrale ;
- correction d’inventaire.

Chaque entrée doit enregistrer :

- produit ;
- magasin ;
- quantité ;
- motif ;
- utilisateur ;
- date ;
- document associé ;
- stock avant ;
- stock après.

### 10.4 Sorties de stock

Les sorties peuvent provenir de :

- vente ;
- perte ;
- casse ;
- vol ;
- vol présumé ;
- retrait interne ;
- transfert expédié ;
- ajustement négatif ;
- retour fournisseur ;
- correction d’inventaire.

Chaque sortie doit être bloquée si elle crée un stock négatif, sauf processus exceptionnel expressément autorisé.

### 10.5 Ajustements

Un ajustement doit exiger :

- le produit ;
- le magasin ;
- la quantité réelle ;
- le motif ;
- une confirmation ;
- les droits nécessaires.

Le système doit enregistrer la différence entre l’ancien stock et le nouveau stock.

### 10.6 Inventaires

Un inventaire doit permettre :

- la sélection du magasin ;
- la sélection des catégories ;
- la génération d’une feuille de comptage ;
- la saisie des quantités comptées ;
- l’enregistrement des écarts ;
- la validation par une personne autorisée ;
- la mise à jour du stock après validation ;
- l’enregistrement dans le journal.

Un comptage sans validation ne doit pas modifier le stock disponible.

### 10.7 Historique des mouvements

Chaque mouvement doit être consultable avec :

- référence ;
- date ;
- produit ;
- type ;
- origine ;
- destination ;
- quantité ;
- motif ;
- utilisateur ;
- magasin ;
- document associé.

---

## 11. Transferts et dépôt central

### 11.1 Dépôt central

Le dépôt central est unique. Il sert au stockage et à la distribution, et non aux ventes directes ni à la gestion d’une caisse de vente.

Le dépôt central doit permettre :

- la consultation des stocks ;
- la réception des achats ;
- la gestion des emplacements ;
- l’expédition de marchandises ;
- le suivi des quantités en transit ;
- la consultation des mouvements.

### 11.2 Transfert entre le dépôt central et un magasin

Un transfert doit contenir :

- magasin de destination ;
- liste des produits ;
- quantités ;
- date d’expédition ;
- utilisateur expéditeur ;
- statut ;
- date de réception ;
- utilisateur réceptionnaire ;
- éventuel écart ;
- motif d’écart ;
- document.

### 11.3 Statuts du transfert

- Brouillon ;
- Expédié ;
- En transit ;
- Partiellement reçu ;
- Reçu ;
- Annulé ;
- Validé.

### 11.4 Règles

- L’expédition retire les produits du dépôt central.
- Les quantités expédiées sont comptées comme en transit.
- La réception augmente le stock du magasin.
- Aucun produit ne doit être ajouté deux fois.
- Une réception partielle doit conserver le reliquat suivi.
- Une réception supérieure à l’expédition doit être bloquée ou exceptionnellement validée avec motif.
- Les ventes sont interdites dans le contexte du dépôt central.
- Les transferts doivent être visibles dans l’historique du dépôt central et du magasin.

### 11.5 Transfert entre magasins

Un transfert local doit contenir :

- magasin source ;
- magasin destination ;
- produits ;
- quantités ;
- motif ;
- expéditeur ;
- réceptionnaire ;
- statut ;
- écarts.

Le magasin source doit réserver ou retirer les quantités au moment de l’expédition.
Le magasin destinataire doit confirmer la réception avant mise à disposition définitive.

---

## 12. Caisse

### 12.1 Session de caisse

Une session de caisse correspond à une ouverture par magasin, avec :

- utilisateur responsable ;
- montant d’ouverture ;
- commentaire ;
- date d’ouverture ;
- date de clôture ;
- montant théorique ;
- montant réellement compté ;
- écart ;
- motif d’écart ;
- statut.

### 12.2 Ouverture

- Une seule session active doit exister par contexte autorisé.
- Une vente en espèces ou une dépense en espèces exige une session ouverte.
- L’ouverture doit être faite avec un montant initial positif ou nul.
- Toute ouverture doit être confirmée.

### 12.3 Encaissements

La caisse doit suivre :

- ventes encaissées ;
- paiements clients ;
- encaissements externes ;
- entrées de caisse ;
- remboursements ;
- dépenses ;
- retraits ;
- paiements en espèces.

### 12.4 Mouvements

Les mouvements autorisés doivent permettre :

- entrée d’espèces ;
- sortie d’espèces ;
- retrait ;
- dépôt ;
- correction validée ;
- dépense liée.

Chaque mouvement doit exiger :

- type ;
- montant ;
- motif ;
- utilisateur ;
- date ;
- référence ;
- session.

### 12.5 Clôture

La clôture doit permettre :

- l’affichage du total théorique ;
- la saisie du montant compté ;
- le calcul automatique de l’écart ;
- la justification obligatoire d’un écart ;
- la génération d’un rapport journalier ;
- le verrouillage des nouvelles opérations de caisse sur la session.

### 12.6 Règles

- Un caissier ne peut clôturer que sa propre session selon les droits.
- Un responsable peut consulter plusieurs sessions selon les droits.
- Une clôture forcée peut être réservée au propriétaire.
- Une caisse clôturée ne doit pas être modifiée.
- Les ventes en espèces doivent être liées à la session active correspondante.
- Les erreurs de caisse doivent être conservées dans le journal.

---

## 13. Clients

### 13.1 Fiche client

Une fiche client doit contenir :

- nom ;
- code ;
- type de prix détail ou gros ;
- téléphone ;
- adresse ;
- plafond de crédit ;
- solde dû ;
- solde payé ;
- statut ;
- historique des ventes ;
- historique des paiements ;
- historique des retours ;
- date de création.

### 13.2 Gestion

L’application doit permettre :

- créer ;
- modifier ;
- désactiver ;
- rechercher ;
- consulter l’historique ;
- vérifier le plafond ;
- enregistrer un règlement ;
- gérer les échéances.

### 13.3 Règles

- Le solde initial peut être saisi uniquement lors de la création.
- Une vente à crédit ne peut pas dépasser le plafond.
- Une exception peut être approuvée selon les droits.
- Un client inactif ne doit pas être proposé pour une nouvelle vente.
- Un client comptoir peut exister sans fiche.

---

## 14. Fournisseurs

### 14.1 Fiche fournisseur

Une fiche fournisseur doit contenir :

- nom ;
- code ;
- téléphone ;
- adresse ;
- adresse e-mail ;
- solde dû ;
- statut ;
- historique des achats ;
- historique des paiements ;
- historique des documents ;
- date de création.

### 14.2 Gestion

L’application doit permettre :

- créer ;
- modifier ;
- désactiver ;
- rechercher ;
- consulter l’historique ;
- vérifier les factures impayées ;
- enregistrer les règlements.

### 14.3 Règles

- Un fournisseur inactif ne peut pas être sélectionné pour un nouvel achat.
- Un fournisseur peut avoir plusieurs factures ouvertes.
- Toute suppression définitive doit être bloquée en présence d’opérations liées.

---

## 15. Créances, dettes et paiements

### 15.1 Créances clients

Chaque créance doit afficher :

- facture ;
- client ;
- magasin ;
- date de vente ;
- date d’échéance ;
- montant initial ;
- montant payé ;
- solde restant ;
- statut ;
- retard ;
- paiements associés.

Les statuts doivent inclure :

- non échue ;
- échue ;
- partiellement payée ;
- entièrement payée ;
- annulée.

### 15.2 Dettes fournisseurs

Chaque dette doit afficher :

- achat ;
- fournisseur ;
- magasin ;
- date ;
- échéance ;
- montant ;
- payé ;
- reste dû ;
- statut.

### 15.3 Paiements

Un paiement doit permettre :

- la sélection du tiers ;
- le document concerné ;
- le montant ;
- la date ;
- le mode ;
- la référence ;
- le magasin ;
- la caisse ;
- le commentaire ;
- le statut ;
- la vérification.

Les modes doivent inclure au minimum :

- espèces ;
- mobile money ;
- virement ;
- chèque ;
- carte bancaire.

### 15.4 Règles

- Un paiement ne peut pas dépasser le solde restant.
- Un paiement en espèces nécessite une session ouverte.
- Un paiement partiel doit mettre à jour la dette.
- Un paiement peut être vérifié ou annulé selon les droits.
- Toute modification doit conserver une trace.

---

## 16. Dépenses

### 16.1 Fiche dépense

Une dépense doit contenir :

- numéro ;
- catégorie ;
- libellé ;
- description ;
- montant ;
- mode de paiement ;
- date ;
- magasin ;
- utilisateur ;
- caisse liée ;
- justificatif ;
- statut ;
- date de validation.

### 16.2 Catégories proposées

- loyer ;
- salaires ;
- transport ;
- électricité ;
- internet ;
- frais bancaires ;
- prélèvement personnel ;
- maintenance ;
- fournitures ;
- communication ;
- taxes ;
- autre.

### 16.3 Workflow

Une dépense peut suivre :

- brouillon ;
- en attente ;
- validée ;
- refusée ;
- annulée.

La validation doit être autorisée selon les droits.

Une dépense en espèces doit être liée à une session de caisse ouverte.

---

## 17. Rapports

### 17.1 Rapport des ventes

Le rapport des ventes doit présenter :

- chiffre d’affaires ;
- nombre de transactions ;
- panier moyen ;
- remises ;
- taxes ;
- coût des articles ;
- bénéfice brut ;
- ventes annulées ;
- ventes remboursées ;
- ventes par magasin ;
- ventes par utilisateur ;
- ventes par client ;
- ventes par produit ;
- ventes par catégorie ;
- ventes par mode de paiement ;
- ventes par période.

### 17.2 Rapport des stocks

Le rapport des stocks doit présenter :

- stock disponible ;
- stock réservé ;
- valeur au coût ;
- valeur au prix de vente ;
- ruptures ;
- stocks bas ;
- surstocks ;
- mouvements ;
- entrées ;
- sorties ;
- ajustements ;
- inventaires ;
- transferts ;
- écarts.

### 17.3 Rapport financier

Le rapport financier doit présenter :

- chiffre d’affaires ;
- coût des ventes ;
- marge brute ;
- dépenses ;
- bénéfice opérationnel ;
- créances ;
- dettes ;
- paiements ;
- encaissements ;
- retraits ;
- écarts de caisse.

### 17.4 Rapport des achats

- achats par fournisseur ;
- achats par magasin ;
- achats par période ;
- achats validés ;
- factures impayées ;
- réceptions partielles ;
- coûts moyens ;
- frais annexes.

### 17.5 Exports

Tous les rapports autorisés doivent pouvoir être :

- affichés à l’écran ;
- imprimés ;
- exportés ;
- filtrés ;
- regroupés ;
- triés ;
- exportés dans un format standard exploitable.

L’export doit respecter les droits, les filtres actifs et le contexte magasin.

---

## 18. Notifications

### 18.1 Types d’alertes

La notification peut concerner :

- rupture de stock ;
- stock bas ;
- produit proche de péremption ;
- produit périmé ;
- créance arrivée à échéance ;
- créance en retard ;
- caisse non clôturée ;
- écart de caisse ;
- transfert en attente ;
- inventaire en attente ;
- paiement à vérifier ;
- dépense à valider ;
- achat à valider ;
- mouvement inhabituel.

### 18.2 Comportement

Chaque notification doit contenir :

- titre ;
- détail ;
- magasin ;
- type ;
- date ;
- statut ;
- lien vers l’élément concerné.

Les états doivent être :

- non lue ;
- lue ;
- résolue ;
- désactivée.

Le nombre de notifications non lues doit être visible dans la navigation.

---

## 19. Utilisateurs et droits

### 19.1 Fiche utilisateur

Une fiche utilisateur doit contenir :

- nom complet ;
- adresse e-mail ;
- téléphone ;
- rôle ;
- type de compte ;
- magasins affectés ;
- magasin par défaut ;
- permissions ;
- plafond de remise ;
- statut ;
- date de création ;
- dernière connexion.

### 19.2 Actions utilisateur

L’application doit permettre :

- créer ;
- modifier ;
- désactiver ;
- réactiver ;
- réinitialiser le mot de passe ;
- affecter des magasins ;
- affecter un rôle ;
- modifier les permissions ;
- limiter les remises ;
- consulter l’activité.

### 19.3 Règles

- Un utilisateur désactivé ne peut pas se connecter.
- Un utilisateur ne peut pas supprimer son propre compte.
- Le dernier propriétaire actif ne doit pas pouvoir être désactivé.
- Une permission sensible ne peut pas être attribuée sans validation du propriétaire.
- Toute modification de rôle ou de permission doit être journalisée.

---

## 20. Paramètres

### 20.1 Entreprise

Les informations de l’entreprise peuvent être modifiées uniquement selon les droits.

### 20.2 Documents

Les paramètres des documents doivent permettre :

- préfixe de facture ;
- format A4 ;
- format ticket 80 millimètres ;
- numéro suivant ;
- mentions légales ;
- affichage du NIF ;
- affichage du STAT ;
- affichage du téléphone ;
- affichage de l’adresse ;
- TVA.

### 20.3 Sécurité

Les paramètres doivent permettre :

- durée d’inactivité ;
- durée minimale du mot de passe ;
- seuil de remise ;
- nombre de tentatives de connexion ;
- approche de verrouillage ;
- durée du blocage ;
- approbations exceptionnelles.

Les paramètres saisis dans l’interface doivent toujours être appliqués côté serveur.

---

## 21. Journal d’activité

### 21.1 Éléments journalisés

Le journal doit conserver :

- connexion ;
- déconnexion ;
- échec de connexion ;
- création ;
- modification ;
- désactivation ;
- vente ;
- annulation ;
- remboursement ;
- achat ;
- réception ;
- transfert ;
- inventaire ;
- ajustement ;
- paiement ;
- dépense ;
- clôture de caisse ;
- modification de permission ;
- modification de paramètre ;
- export ;
- impression.

### 21.2 Détails

Chaque journal doit contenir :

- date ;
- heure ;
- utilisateur ;
- action ;
- module ;
- objet ;
- ancien état ;
- nouvel état ;
- magasin ;
- adresse de connexion ;
- résultat ;
- motif.

### 21.3 Règles

- Le journal ne doit pas être modifiable par les utilisateurs ordinaires.
- Le propriétaire peut consulter les journaux selon ses droits.
- Les écritures importantes ne doivent pas être supprimées.
- Les journaux doivent pouvoir être filtrés par utilisateur, date, magasin et action.

---

## 22. Interface utilisateur

### 22.1 Charte générale

L’interface doit être professionnelle, claire, moderne et accueillante.

Les principales règles sont :

- surfaces majoritairement claires ;
- texte foncé ;
- bonne lisibilité ;
- contraste suffisant ;
- utilisation modérée des couleurs fortes ;
- hiérarchie visuelle évidente ;
- espaces réguliers ;
- bords arrondis ;
- ombres légères ;
- animations discrètes ;
- aucun effet distrayant.

### 22.2 Couleurs

Les couleurs doivent être cohérentes :

- bleu pour les actions principales ;
- turquoise pour les achats et les données opérationnelles ;
- vert pour les résultats positifs ;
- violet pour les analyses ;
- orange pour les alertes ;
- rouge pour les erreurs, ruptures ou actions dangereuses ;
- gris pour les données secondaires ;
- blanc ou bleu très clair pour les surfaces.

Les grandes zones saturées doivent être évitées.

### 22.3 États visuels

Les éléments doivent prévoir :

- état normal ;
- état actif ;
- état sélectionné ;
- état survol ;
- état focus ;
- état désactivé ;
- état chargement ;
- état vide ;
- état erreur ;
- état succès ;
- état avertissement.

Le focus clavier doit être clairement visible sur tous les éléments interactifs.

### 22.4 Barre latérale

La barre latérale doit :

- afficher le nom de l’application ;
- afficher le magasin actif ;
- permettre son repliement ;
- afficher les groupes et sous-groupes ;
- mettre en évidence la page active ;
- afficher le nombre de notifications ;
- masquer les éléments non autorisés ;
- devenir un menu responsive sur petit écran.

### 22.5 Barre supérieure

La barre supérieure doit :

- afficher le contexte actif ;
- permettre la sélection du magasin ;
- afficher les notifications ;
- afficher les informations de l’utilisateur ;
- permettre l’accès aux paramètres ;
- permettre la déconnexion.

### 22.6 Tableaux

Les tableaux doivent offrir :

- en-tête clair ;
- lignes lisibles ;
- couleur différente au survol ;
- ligne sélectionnée visible ;
- tri ;
- pagination ;
- recherche ;
- filtres ;
- actions visibles ;
- affichage adapté sur petit écran ;
- alignement cohérent des montants ;
- aucune coupure gênante.

### 22.7 Formulaires

Les formulaires doivent :

- grouper les champs logiquement ;
- indiquer les champs obligatoires ;
- afficher les erreurs près du champ ;
- conserver les données saisies après erreur ;
- empêcher les valeurs invalides ;
- afficher les unités ;
- proposer des valeurs cohérentes ;
- avoir une largeur adaptée ;
- permettre la navigation au clavier ;
- confirmer avant la perte des modifications.

### 22.8 Fenêtres modales

Les modales doivent :

- avoir un titre ;
- avoir une description ;
- avoir une action principale ;
- avoir une action secondaire ;
- fermer avec un bouton clairement identifiable ;
- fermer avec l’action prévue ;
- bloquer les interactions sous-jacentes ;
- être adaptées aux petits écrans ;
- garder le focus à l’intérieur ;
- restaurer le focus après fermeture.

### 22.9 Notifications d’interface

Les messages doivent être :

- courts ;
- compréhensibles ;
- associés à une couleur ;
- temporaires pour le succès ;
- persistants jusqu’à fermeture pour les erreurs importantes ;
- lisibles sur toutes les tailles d’écran.

### 22.10 Animations

Les animations doivent être :

- brèves ;
- fluides ;
- discrètes ;
- désactivables pour les personnes sensibles ;
- supprimées lorsque l’utilisateur demande une réduction des animations.

---

## 23. Responsive et accessibilité

### 23.1 Adaptation responsive

L’application doit être parfaitement utilisable sur :

- ordinateur ;
- tablette portrait ;
- tablette paysage ;
- téléphone ;
- petits écrans ;
- écrans tactiles.

Les éléments doivent être réorganisés au lieu d’être simplement réduits.

### 23.2 Comportement mobile

Sur téléphone :

- la barre latérale devient un menu coulissant ;
- les tableaux deviennent défilables ou reformulés ;
- le panier peut s’afficher séparément ;
- les boutons restent suffisamment grands ;
- les champs restent utilisables au toucher ;
- les actions principales restent accessibles ;
- les modales occupent l’écran sans masquer inutilement les actions.

### 23.3 Accessibilité

La solution doit respecter les bonnes pratiques d'accessibilité :

- structure HTML sémantique ;
- libellés explicites ;
- associations entre les libellés et les champs ;
- textes alternatifs pour les images ;
- liens et boutons compréhensibles ;
- contraste suffisant ;
- navigation au clavier ;
- indicateur de focus ;
- gestion des modales ;
- lecture cohérente des erreurs ;
- absence de contenu accessible uniquement par couleur ;
- préférence de mouvement réduit.

---

## 24. Sécurité applicative

### 24.1 Protection des données

- Toutes les opérations sensibles doivent être authentifiées.
- Les données doivent être limitées au contexte autorisé.
- Les prix d’achat et les marges doivent être masqués si nécessaire.
- Les mots de passe ne doivent pas être stockés en clair.
- Les informations sensibles ne doivent pas apparaître dans les journaux.
- Les exports doivent respecter les permissions.
- Les erreurs ne doivent pas révéler les détails internes du système.

### 24.2 Integrité

- Les opérations financières doivent être enregistrées dans des transactions.
- Les mouvements de stock doivent être cohérents avec les ventes et achats.
- Les paiements doivent être liés à leur document.
- Les doublons doivent être détectés.
- Les suppressions sensibles doivent être bloquées ou désactivées.

### 24.3 Traçabilité

Chaque opération doit identifier :

- l’utilisateur ;
- le magasin ;
- la date ;
- l’action ;
- l’état avant ;
- l’état après ;
- le document concerné.

### 24.4 Sauvegardes

- Une sauvegarde régulière doit être prévue.
- Une restauration doit être testée.
- Les sauvegardes doivent être protégées.
- Les données des appareils et du serveur ne doivent pas diverger.
- Les erreurs de synchronisation doivent être visibles.

---

## 25. Qualité, fiabilité et performances

### 25.1 Disponibilité

- Le service doit rester disponible lorsqu’il est hébergé sur un serveur permanent.
- Un appareil, tel qu’un ordinateur de magasin, ne doit pas être la seule source disponible.
- Le frontend et le serveur doivent pouvoir être utilisés simultanément sur plusieurs appareils.
- Les données doivent être centralisées pour tous les appareils autorisés.

### 25.2 Performance

Les objectifs cible sont :

- affichage initial du tableau de bord inférieur à trois secondes ;
- recherche produit quasi instantanée ;
- chargement d’une liste paginée inférieur à deux secondes ;
- validation d’une vente ou d’un achat inférieur à trois secondes ;
- génération d’un rapport standard inférieur à cinq secondes ;
- gestion fluide de plusieurs dizaines de milliers d’enregistrements ;
- pagination obligatoire pour les listes volumineuses ;
- aucune attente bloquante sans indicateur.

### 25.3 Fiabilité

- Une opération validée ne doit pas être perdue.
- Un double clic ne doit pas créer un second document.
- Un retrait réseau ne doit pas provoquer une vente non enregistrée.
- Une mise à jour simultanée doit éviter les conflits critiques.
- Les erreurs doivent être récupérables.
- Les comptes, stocks et caisses doivent pouvoir être rapprochés.

### 25.4 Compatibilité

L’application doit fonctionner sur les navigateurs modernes à jour et sur les appareils courants.

Elle doit supporter :

- ordinateur ;
- tablette ;
- téléphone ;
- différentes tailles d’écran ;
- lecteurs de code-barres classiques ;
- périphériques clavier ;
- imprimantes A4 ;
- imprimantes tickets 80 millimètres.

---

## 26. Règles métier globales

### 26.1 Principe de traçabilité

Toutes les actions ayant un effet sur :

- le stock ;
- les ventes ;
- les achats ;
- la caisse ;
- les créances ;
- les paiements ;
- les dépenses ;
- les utilisateurs ;
- les paramètres

doivent être enregistrées.

### 26.2 Principe de cohérence

Une opération doit mettre à jour les différentes données concernées ensemble :

- vente : vente, article vendu, stock, caisse, paiement, créance, journal ;
- achat : achat, article acheté, stock, fournisseur, paiement, dette, journal ;
- transfert : stock source, stock destination ou transit, document, journal ;
- inventaire : comptage, écart, stock validé, journal ;
- paiement : paiement, solde, caisse si espèces, journal ;
- dépense : dépense, caisse si espèces, journal ;
- clôture : session, montant, écart, journal.

### 26.3 Principe d’autorisation

Une action doit être interdite si l’utilisateur ne possède pas tous les droits nécessaires :

- droit de page ;
- droit d’opération ;
- droit sur le magasin ;
- droit sur la caisse ;
- droit sur le montant ;
- droit sur le statut.

### 26.4 Principe d’impossibilité d’une donnée incohérente

Le système doit empêcher :

- stock négatif non autorisé ;
- vente sans caisse lorsque les espèces sont utilisées ;
- vente au dépôt central ;
- paiement supérieur au solde ;
- achat sans fournisseur ;
- produit sans désignation ;
- code produit dupliqué ;
- quantité nulle ;
- prix négatif ;
- magasin non affecté ;
- clôture sans session ;
- réception sans document ;
- transfert sans destination ;
- export non autorisé ;
- modification d’une vente déjà remboursée ou annulée sans règle dédiée.

---

## 27. Gestion des erreurs

### 27.1 Validation

Toute saisie doit être vérifiée :

- champs obligatoires ;
- formats ;
- plages numériques ;
- montants ;
- dates ;
- statuts ;
- identifiants ;
- permissions ;
- contextes.

### 27.2 Affichage des erreurs

Les erreurs doivent :

- être lisibles ;
- être situées près du problème ;
- proposer une action correctrice ;
- ne pas effacer inutilement les données ;
- éviter les messages techniques ;
- être enregistrées côté serveur si elles sont critiques.

### 27.3 États exceptionnels

L’application doit traiter :

- absence de connexion ;
- délai du serveur ;
- serveur indisponible ;
- magasin indisponible ;
- produit supprimé ou désactivé ;
- session de caisse expirée ;
- session déjà ouverte ;
- stock devenu insuffisant ;
- permission modifiée pendant une session ;
- conflit de données ;
- service de sauvegarde indisponible.

---

## 28. Exigences de recette

### 28.1 Authentification

- Un utilisateur valide peut se connecter.
- Un utilisateur invalide ne peut pas se connecter.
- Un utilisateur désactivé ne peut pas se connecter.
- La déconnexion invalide la session.
- L’inactivité ferme ou verrouille la session.
- Les mauvaises tentatives sont limitées.

### 28.2 Autorisations

- Chaque rôle doit n’accéder qu’aux fonctions autorisées.
- Une permission supprimée doit être effective immédiatement.
- Une page interdite ne doit jamais afficher de données.
- Une opération directe non autorisée doit être refusée.
- Un utilisateur affecté à un seul magasin ne peut pas consulter les autres.

### 28.3 Produits

- Un produit peut être créé et modifié.
- Un produit ne peut pas avoir un code dupliqué.
- Une image excessive doit être refusée.
- Un produit inactif n’est pas vendu.
- Le stock local est distinct par magasin.

### 28.4 Ventes

- Une vente valide met à jour le stock.
- Une vente valide met à jour la caisse si elle est en espèces.
- Une vente avec stock insuffisant est refusée.
- Une vente à crédit crée une créance.
- Une annulation annule les effets appropriés.
- Un double clic ne crée pas deux ventes.
- Le reçu contient les données exactes.

### 28.5 Achats

- Un achat valide augmente le stock.
- Le coût moyen est recalculé.
- Un paiement partiel met à jour la dette.
- Une annulation ne retire pas deux fois le stock.

### 28.6 Stock

- Une sortie n’autorise pas un stock négatif.
- Un transfert expédié passe en transit.
- Une réception augmente le stock destination.
- Un inventaire ne modifie pas le stock avant validation.
- Les mouvements ont un avant et un après.

### 28.7 Caisse

- Une vente en espèces exige une caisse ouverte.
- Les mouvements ne sont possibles que pendant une session ouverte.
- La clôture calcule correctement les écarts.
- Une caisse fermée ne reçoit plus d’opération.

### 28.8 Interface

- L’application est utilisable sur ordinateur, tablette et téléphone.
- Toutes les commandes sont accessibles au clavier.
- Les couleurs ne sont pas la seule information.
- Les modales sont accessibles.
- Les animations respectent les préférences de réduction.
- Les tableaux restent lisibles.
- Les boutons désactivés restent explicites.

### 28.9 Rapports

- Les filtres sont appliqués à tous les indicateurs.
- Un utilisateur ne consulte que les données autorisées.
- Les exports reprennent les filtres actifs.
- Les totaux correspondent aux données détaillées.
- Les zones sans données affichent un message approprié.

---

## 29. Critères d’acceptation généraux

Le projet sera considéré comme accepté lorsque :

1. toutes les fonctionnalités décrites sont disponibles ;
2. les règles métier sont respectées ;
3. les droits d’accès sont strictement appliqués ;
4. les opérations financières sont cohérentes ;
5. les opérations de stock sont cohérentes ;
6. les données restent synchronisées entre appareils ;
7. aucun utilisateur non autorisé ne peut contourner une protection ;
8. aucun stock négatif non autorisé n’est créé ;
9. chaque opération importante est traçable ;
10. les documents commerciaux sont cohérents ;
11. les rapports correspondent aux données ;
12. les écrans sont utilisables sur toutes les tailles demandées ;
13. les erreurs sont compréhensibles ;
14. les sauvegardes et restaurations sont testées ;
15. les cas d’annulation, remboursement et inventaire sont validés ;
16. la clôture de caisse produit un rapport exact ;
17. les notifications sont pertinentes ;
18. les performances cible sont atteintes ;
19. les données sensibles ne sont pas exposées ;
20. les recettes définies dans ce document sont exécutées avec succès.

---

## 30. Livrables attendus

Les livrables suivants sont attendus :

- application complète ;
- interface bureau ;
- interface tablette ;
- interface mobile ;
- guide d’utilisation ;
- guide administrateur ;
- guide propriétaire ;
- guide des rôles ;
- plan de sauvegarde ;
- procédure de restauration ;
- jeu de données de démonstration ;
- référentiel des permissions ;
- procédure de déploiement ;
- procédure de mise à jour ;
- protocole de test ;
- résultats de recette ;
- documentation des formats de documents ;
- documentation des opérations sensibles ;
- accompagnement de mise en production.

---

## 31. Plan de mise en production

La mise en production doit prévoir :

1. validation des données initiales ;
2. création du compte propriétaire ;
3. création des magasins ;
4. affectation des utilisateurs ;
5. import ou création du catalogue ;
6. saisie des stocks initiaux ;
7. validation des stocks initiaux ;
8. création des soldes clients et fournisseurs ;
9. configuration de l’entreprise ;
10. configuration des documents ;
11. configuration des caisses ;
12. test des ventes ;
13. test des achats ;
14. test des transferts ;
15. test des remboursements ;
16. test des permissions ;
17. sauvegarde initiale ;
18. formation des utilisateurs ;
19. suivi pendant la période de démarrage ;
20. validation finale du propriétaire.

---

## 32. Évolutions possibles

Les évolutions suivantes peuvent être planifiées après la validation de la version initiale :

- synchronisation hors ligne ;
- application installable ;
- code-barres dynamique ;
- intégration électronique ;
- gestion des péremptions par lot ;
- gestion des garanties ;
- gestion des devis ;
- gestion des commandes ;
- gestion des livraisons ;
- gestion multi-entreprise ;
- gestion multi-dépôt ;
- fidélité clients ;
- points de fidélité ;
- remises promotionnelles ;
- prix selon plage de quantité ;
- historique des tarifs ;
- tableaux de bord personnalisés ;
- signatures électroniques ;
- archivage documentaire ;
- API d’intégration ;
- alertes automatiques ;
- sauvegarde externalisée ;
- journal d’audit avancé ;
- tableaux analytiques avancés ;
- gestion budgétaire ;
- tableaux de performance ;
- alertes de fraude ;
- contrôle des écarts récurrents ;
- application dédiée au magasinier ;
- application dédiée au caissier ;
- connexion par authentification renforcée ;
- double validation des opérations sensibles.

---

## 33. Conclusion

Le système StockManager doit offrir une gestion complète, sûre, rapide et centralisée des opérations commerciales.

Chaque fonction doit être conçue pour éviter les erreurs métier, garantir la traçabilité, protéger les données et maintenir une expérience utilisateur simple.

La réussite du projet sera mesurée par :

- la fiabilité des stocks ;
- la fiabilité des ventes ;
- la fiabilité de la caisse ;
- la qualité des rapports ;
- la précision des droits ;
- la vitesse d’utilisation ;
- la simplicité des écrans ;
- la facilité d’administration ;
- la capacité à accompagner plusieurs magasins ;
- la satisfaction des utilisateurs finaux.
