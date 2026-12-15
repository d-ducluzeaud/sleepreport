# Minuit V2 · Le résumé et le détail d’une nuit

Minuit V2 reprend le paysage nocturne de [Minuit](mvp.md) et la chronologie de Prisme. La mention **Données simulées** reste visible dans les deux vues. Le paysage et les pictogrammes sont des images locales issues de la maquette. Les dates, horaires, durées et phases sont du texte.

## Parcours de référence

Pendant la nuit fictive du 12 au 13 décembre 2026 à Paris, on observe **7 h 52** entre 23 h 12 et 7 h 04. Les **7 h 28** de sommeil enregistré et les **24 min** d’éveil expliquent cette durée. L’endormissement et le réveil coïncident ici avec les bornes d’observation. Si une période d’éveil précède ou suit le sommeil, la chronologie conserve les bornes de toute la période observée.

Toucher le graphique ou « Explorer ma nuit » ouvre le détail. Dans cet exemple, la deuxième période dure 41 min, de 23 h 36 à 0 h 17. Elle fait partie des 1 h 46 de sommeil profond. On peut parcourir les 23 périodes avec les flèches, toucher un segment ou choisir une ligne dans la liste. Chaque ligne indique les horaires, la phase et la durée.

## États et intégration

Pendant le chargement ou après une erreur, les valeurs précédentes disparaissent. « Réessayer » relance la demande. Une absence de données se distingue d’une observation sans sommeil. Une nuit incomplète peut indiquer la durée sans données. Un conflit entre phases empêche l’affichage des totaux.

La [route d’accueil](../../src/app/index.tsx) fournit la [nuit simulée](../../src/composition/minuit.ts) au [rapport](../../src/features/report/report.tsx). Le modèle découpe les observations aux bornes demandées et regroupe les périodes contiguës de même phase. Les durées reposent sur le temps écoulé. Les heures locales utilisent le fuseau de Paris. La fenêtre observée reste indépendante des données disponibles. Aucun accès à Santé ni stockage des nuits.

## Écoute avec VoiceOver

Le résumé garde les durées abrégées à l’écran. Chaque libellé accessible associe la mesure à sa durée. Par exemple, « Sommeil léger, 4 heures 7 minutes » correspond à la ligne « Sommeil léger » et « 4 h 07 ». Une durée positive inférieure à une minute se distingue d’une durée nulle.

Pour vérifier le parcours sur un iPhone avec VoiceOver en français, utiliser la nuit simulée et relever le modèle, la version d’iOS et la révision testée.

1. Parcourir le résumé par balayages. Repérer la provenance, la date, le total de sommeil et les horaires. Vérifier que les 24 minutes d’éveil expliquent la différence entre le sommeil et la nuit observée.
2. Écouter chaque phase avec sa durée. Vérifier qu’aucune abréviation ni valeur isolée ne vient doubler la lecture.
3. Activer « Explorer ma nuit ». Écouter la période sélectionnée, avancer avec les flèches puis choisir une ligne. Vérifier la phase, les horaires, la durée et la position annoncée sans devoir pointer un segment du graphique.
4. Activer « Retour au résumé » et vérifier que la lecture reprend dans le résumé. Refaire le parcours avec le texte agrandi.

Les tests automatisés contrôlent les libellés et les interactions. Consigner séparément les résultats de l’écoute sur appareil, notamment la prononciation, les répétitions éventuelles et le déplacement du focus.

## Vérification sur iPhone

Le [parcours automatisé](../development.md#local-minuit-journey) vérifie le résumé et les interactions sur simulateur iOS. Les captures suivantes proviennent de la version Release sur iOS 18.6 avec des données fictives.

- Sur iPhone 16 Pro, consulter le [résumé](minuit-ios/overview.png) et le [détail](minuit-ios/detail.png).
- Sur iPhone SE de troisième génération, comparer le [résumé](minuit-ios/compact.png) à sa [version en gros caractères](minuit-ios/large-summary.png) et vérifier la [sélection dans le détail](minuit-ios/large-detail.png).
