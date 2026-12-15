# Minuit V2 · Le résumé et le détail d’une nuit

Minuit V2 reprend le paysage nocturne de [Minuit](mvp.md) et la chronologie de Prisme. La mention **Données simulées** reste visible dans les deux vues. Le paysage et les pictogrammes sont des images locales issues de la maquette. Les dates, horaires, durées et phases sont du texte.

## Parcours de référence

Pendant la nuit fictive du 12 au 13 décembre 2026 à Paris, on observe **7 h 52** entre 23 h 12 et 7 h 04. Les **7 h 28** de sommeil enregistré et les **24 min** d’éveil expliquent cette durée. L’endormissement et le réveil coïncident ici avec les bornes d’observation. Si une période d’éveil précède ou suit le sommeil, la chronologie conserve les bornes de toute la période observée.

Toucher le graphique ou « Explorer ma nuit » ouvre le détail. Dans cet exemple, la deuxième période dure 41 min, de 23 h 36 à 0 h 17. Elle fait partie des 1 h 46 de sommeil profond. On peut parcourir les 23 périodes avec les flèches, toucher un segment ou choisir une ligne dans la liste. Chaque ligne indique les horaires, la phase et la durée.

## États et intégration

Pendant le chargement ou après une erreur, les valeurs précédentes disparaissent. « Réessayer » relance la demande. Une absence de données se distingue d’une observation sans sommeil. Une nuit incomplète peut indiquer la durée sans données. Un conflit entre phases empêche l’affichage des totaux.

Les [composants](../../src/features/report/ui/report-screen.tsx) reçoivent des valeurs préparées. Le [scénario illustré](../../src/features/report/ui/report-screen.test.tsx) sert aux tests. L’intégration du modèle, de la route d’accueil et du contrôle sur simulateur iOS reste une étape distincte.
