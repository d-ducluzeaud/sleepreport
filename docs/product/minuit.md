# Minuit V2 · Le résumé et le détail d’une nuit

Minuit V2 reprend le paysage nocturne de [Minuit](mvp.md) et la chronologie de Prisme. La mention **Données simulées** reste visible dans les deux vues. Le paysage et les pictogrammes sont des images locales issues de la maquette. Les dates, horaires, durées et phases sont du texte.

## Parcours de référence

Pendant la nuit fictive du 12 au 13 décembre 2026 à Paris, on observe **7 h 52** entre 23 h 12 et 7 h 04. Les **7 h 28** de sommeil enregistré et les **24 min** d’éveil expliquent cette durée. L’endormissement et le réveil coïncident ici avec les bornes d’observation. Si une période d’éveil précède ou suit le sommeil, la chronologie conserve les bornes de toute la période observée.

Toucher le graphique ou « Explorer ma nuit » ouvre le détail. Dans cet exemple, la deuxième période dure 41 min, de 23 h 36 à 0 h 17. Elle fait partie des 1 h 46 de sommeil profond. On peut parcourir les 23 périodes avec les flèches, toucher un segment ou choisir une ligne dans la liste. Chaque ligne indique les horaires, la phase et la durée.

## États et intégration

Pendant le chargement ou après une erreur, les valeurs précédentes disparaissent. « Réessayer » relance la demande. Une absence de données se distingue d’une observation sans sommeil. Une nuit incomplète peut indiquer la durée sans données. Un conflit entre phases empêche l’affichage des totaux.

La [route d’accueil](../../src/app/index.tsx) fournit la [nuit simulée](../../src/composition/minuit.ts) au [rapport](../../src/features/report/report.tsx). Le modèle découpe les observations aux bornes demandées et regroupe les périodes contiguës de même phase. Les durées reposent sur le temps écoulé. Les heures locales utilisent le fuseau de Paris. La fenêtre observée reste indépendante des données disponibles. Aucun accès à Santé ni stockage des nuits.

## Vérification sur iPhone

Le [parcours automatisé](../development.md#local-minuit-journey) vérifie le résumé et les interactions sur simulateur iOS. Les captures suivantes proviennent de la version Release sur iOS 18.6 avec des données fictives.

- Sur iPhone 16 Pro, consulter le [résumé](minuit-ios/overview.png) et le [détail](minuit-ios/detail.png).
- Sur iPhone SE de troisième génération, comparer le [résumé](minuit-ios/compact.png) à sa [version en gros caractères](minuit-ios/large-summary.png) et vérifier la [sélection dans le détail](minuit-ios/large-detail.png).
