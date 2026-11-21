# Exigences — palette de couleurs de StockManager

## Objectif

Rendre l’interface de StockManager plus colorée et visuellement accueillante, tout en conservant une présentation professionnelle, une lecture facile et les comportements existants.

## Périmètre

- Tableau de bord : indicateurs, raccourcis et panneaux d’analyse.
- Pages de gestion : arrière-plans, tableaux, filtres et éléments de navigation propres aux pages.
- Formulaires : champs actifs, boutons, onglets de paramètres et fenêtres modales.

La barre de navigation principale n’est pas incluse dans cette évolution.

## Principes visuels

- Garder des surfaces principalement claires et du texte foncé pour préserver le contraste.
- Utiliser le bleu pour les actions principales, le turquoise pour les achats et les données, le vert pour les résultats positifs, le violet pour les analyses et l’orange pour les alertes.
- Appliquer les couleurs vives surtout aux accents, icônes, bordures et fonds pastel ; éviter les grandes surfaces saturées.
- Conserver des états de survol et de focus visibles au clavier comme à la souris.
- Respecter les préférences de réduction des animations et l’adaptation aux petits écrans.

## Exigences fonctionnelles

1. Les cartes de statistiques du tableau de bord utilisent des accents visuellement distincts.
2. Les raccourcis et panneaux d’analyse du tableau de bord reflètent des couleurs complémentaires cohérentes.
3. Les pages de gestion proposent des fonds, en-têtes de tableaux et états de survol nuancés sans nuire à la lecture des données.
4. Les champs actifs et les actions des formulaires ont un état de focus/coloration identifiable.
5. La validation, la navigation, la sélection, la soumission et le contenu des formulaires restent inchangés.

## Critères d’acceptation

- Les zones du périmètre comportent plusieurs couleurs complémentaires, plutôt qu’une seule dominante.
- Le texte et les valeurs restent lisibles sur chaque fond.
- Les données de tableau restent lisibles au repos, au survol et lorsqu’une ligne est sélectionnée.
- Les formulaires et fenêtres modales restent utilisables au clavier et sur écran étroit.
- La compilation de production du frontend réussit.
