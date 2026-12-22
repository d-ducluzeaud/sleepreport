# Minuit V2 · Le résumé et le détail d’une nuit

Minuit V2 reprend le paysage nocturne de [Minuit](mvp.md) et la chronologie de Prisme. La mention **Données simulées** figure en haut du résumé et du détail. En mode compact, elle défile avec le contenu du détail pour laisser la place à la fiche et au retour. Le paysage et les pictogrammes sont des images locales issues de la maquette. Les dates, horaires, durées et phases sont du texte.

## Parcours de référence

Pendant la nuit fictive du 12 au 13 décembre 2026 à Paris, on observe **7 h 52** entre 23 h 12 et 7 h 04. Les **7 h 28** de sommeil enregistré et les **24 min** d’éveil expliquent cette durée. L’endormissement et le réveil coïncident ici avec les bornes d’observation. Si une période d’éveil précède ou suit le sommeil, la chronologie conserve les bornes de toute la période observée.

À côté du titre « Phases de la nuit », « Explorer » ouvre le détail sur la deuxième période. Elle dure 41 min, de 23 h 36 à 0 h 17, et fait partie des 1 h 46 de sommeil profond.

Toucher une barre du graphique ouvre directement la période correspondante. Sur les deux graphiques, viser le premier éveil orange doit afficher **1 h 01 à 1 h 06**, soit 5 min sur les 24 min d’éveil. La zone tactile s’étend légèrement autour des barres courtes sans changer l’échelle du temps. Les lacunes et les phases inconnues restent sélectionnables. En [gros caractères](minuit-ios/interaction/large-explore.png), « Explorer » peut passer sous le titre. Toucher une barre du résumé amène directement à sa fiche. « Explorer » conserve le début du détail, avec la date et les horaires.

Les flèches parcourent les 23 périodes. Chaque ligne de la liste indique les horaires, la phase et la durée. Toucher une ligne ramène à sa fiche. En haut de l’écran, « Résumé » reste accessible pendant le défilement.

## États et intégration

Pendant le chargement ou après une erreur, les valeurs précédentes disparaissent. « Réessayer » relance la demande. Une absence de données se distingue d’une observation sans sommeil. Une nuit incomplète peut indiquer la durée sans données. Un conflit entre phases empêche l’affichage des totaux.

La [route d’accueil](../../src/app/index.tsx) fournit la [nuit simulée](../../src/composition/minuit.ts) au [rapport](../../src/features/report/report.tsx). Le modèle découpe les observations aux bornes demandées et regroupe les périodes contiguës de même phase. Les durées reposent sur le temps écoulé. Les heures locales utilisent le fuseau de Paris. La fenêtre observée reste indépendante des données disponibles. Aucun accès à Santé ni stockage des nuits.

## Écoute avec VoiceOver

Le résumé garde les durées abrégées à l’écran. Chaque libellé accessible associe la mesure à sa durée. Par exemple, « Sommeil léger, 4 heures 7 minutes » correspond à la ligne « Sommeil léger » et « 4 h 07 ». Une durée positive inférieure à une minute se distingue d’une durée nulle.

Avant même de choisir une ligne, on entend sa position, ses horaires, sa phase et sa durée. Dans le [test du passage à l’heure d’hiver](../../src/features/report/ui/report-screen.test.tsx) à Paris le 25 octobre 2026, deux périodes de sommeil léger vont de 2 h à 2 h 30. « Période 1 sur 3 » et « Période 3 sur 3 » permettent de les distinguer malgré les horaires et les durées identiques.

Pour vérifier le parcours sur un iPhone avec VoiceOver en français, utiliser la nuit simulée et relever le modèle, la version d’iOS et la révision testée.

1. Parcourir le résumé par balayages. Repérer la provenance, la date, le total de sommeil et les horaires. Vérifier que les 24 minutes d’éveil expliquent la différence entre le sommeil et la nuit observée.
2. Écouter chaque phase avec sa durée. Vérifier qu’aucune abréviation ni valeur isolée ne vient doubler la lecture.
3. Activer « Explorer », annoncé « Explorer ma nuit ». Écouter « Période 2 sur 23 », puis la phase, les horaires et la durée dans la fiche. Vérifier que le compteur entre les flèches ne crée pas d’arrêt supplémentaire.
4. Avancer avec les flèches puis parcourir la liste. Repérer la période 5 sur 23 avant de l’activer. À chaque choix, vérifier que le détail est annoncé une seule fois et qu’une seule ligne est sélectionnée.
5. Activer « Retour au résumé » et vérifier que la lecture reprend dans le résumé. Refaire le parcours avec le texte agrandi.

Les tests automatisés contrôlent les libellés et les interactions. Consigner séparément les résultats de l’écoute sur appareil, notamment la prononciation, les répétitions éventuelles et le déplacement du focus.

## Vérification sur iPhone

Le [parcours automatisé](../development.md#local-minuit-journey) vérifie le résumé et les interactions sur simulateur iOS.

Sur iOS 27.3, le test utilise le code Expo de cette branche dans une copie de la version native Release de simulation. Les captures montrent la nuit fictive sur iPhone SE de troisième génération.

- Vérifier que [le résumé](minuit-ios/interaction/overview.png) explique l’écart et affiche « Explorer » et les horaires du graphique sans défilement en taille standard.
- Toucher le premier éveil et comparer [la barre sélectionnée](minuit-ios/interaction/wake.png) à la fiche.
- Choisir cette même période dans la liste. Vérifier la fiche et le retour au résumé [en taille standard](minuit-ios/interaction/selection.png) et [en gros caractères](minuit-ios/interaction/large-wake.png).

Les captures historiques ci-dessous proviennent de la version Release sur iOS 18.6 avec des données fictives.

- Sur iPhone 16 Pro, consulter le [résumé](minuit-ios/overview.png) et le [détail](minuit-ios/detail.png).
- Sur iPhone SE de troisième génération, comparer le [résumé](minuit-ios/compact.png) à sa [version en gros caractères](minuit-ios/large-summary.png) et vérifier la [sélection dans le détail](minuit-ios/large-detail.png).
