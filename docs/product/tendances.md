# Minuit · Retrouver une nuit et suivre son sommeil

Pour un premier essai, privilégier **le calendrier**. Il permet de retrouver la nuit du 12 au 13 décembre et de repérer les deux nuits qui manquent à la moyenne du mois. La courbe répond mieux à la question « Est-ce que mes nuits se ressemblent ? ». La vue sur six mois permet de comparer des périodes plus longues.

Ouvrir « Tendances » depuis le [rapport Minuit](mvp.md). Le calendrier affiche décembre 2026. Toucher le mois pour changer de période, « 1 mois » pour la courbe ou « 6 mois » pour le semestre civil. Les trois maquettes initiales ci-dessous servent de référence visuelle.

| A · Un mois                                                                                                                                 | B · Calendrier                                                                                                                                           | C · Six mois                                                                                                                                                                            |
| ------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [![Décembre 2026, 7 h 30 en moyenne sur 29 nuits complètes. La courbe s’interrompt le 4 et le 18.](tendances/mois.png)](tendances/mois.png) | [![Le 13 décembre est sélectionné. La nuit du 12 au 13 compte 7 h 28 de sommeil et 24 min d’éveil.](tendances/calendrier.png)](tendances/calendrier.png) | [![De juillet à décembre 2026, 7 h 29 en moyenne sur 172 nuits complètes. Chaque mois affiche son minimum, sa moyenne et son maximum.](tendances/semestre.png)](tendances/semestre.png) |

## Trois façons de retrouver le 13 décembre

- **Un mois.** Chaque point situe une durée. La courbe s’arrête aux lacunes. Le trait vertical repère la nuit choisie. Les points sont proches sur iPhone. « Liste » permet de choisir le 13 sans viser le graphique.
- **Calendrier.** Toucher le dimanche 13 affiche le résumé sous la grille. Un point plein indique une nuit complète, un cercle vide une nuit incomplète (le 18), un tiret une absence de données (le 4). La grille facilite le choix d’une date, mais elle ne montre pas les variations de durée.
- **Six mois.** En août et en septembre, la moyenne arrondie est la même, **7 h 32**. Les nuits d’août vont de 6 h 26 à 8 h 43, celles de septembre de 6 h 44 à 8 h 11. Une seule nuit peut déplacer une extrémité de la barre. Toucher « Décembre » ouvre la vue du mois. « Liste » donne les valeurs exactes de chaque mois.

Dans chaque vue, toucher la période pour en changer. Passer de la courbe au calendrier conserve la sélection. « Explorer ma nuit » ouvre le [rapport du 12 au 13 décembre](minuit.md#parcours-de-référence). De 23 h 12 à 7 h 04, les **7 h 52** observées comprennent **7 h 28** de sommeil et **24 min** d’éveil. Au retour, retrouver le 13 et le même mode de lecture.

## Comment lire les chiffres

**Données simulées de 2026 · Europe/Paris.** La date correspond à la fin de la période observée. La durée repose sur le temps écoulé, y compris au changement d’heure. Du 1er au 31 décembre, les 29 nuits complètes totalisent 13 047 minutes de sommeil. De juillet à décembre, les 172 nuits complètes sur 184 totalisent 77 299 minutes. Diviser le total par le nombre de nuits complètes et arrondir une seule fois à la minute donne respectivement **7 h 30** et **7 h 29**. Chaque nuit a le même poids.

Une nuit entièrement observée et passée éveillée compte pour **0 min**. L’échelle doit alors inclure zéro. Une nuit incomplète ou sans données reste consultable avec son état, sans total ni contribution à la moyenne. Si aucune nuit n’est complète, afficher « Aucune nuit complète » et masquer moyenne et extrêmes. Signaler les données incohérentes et les exclure du calcul. Pendant un chargement ou après une erreur, retirer les anciennes valeurs et proposer « Réessayer » en cas d’erreur.

## À vérifier sur iPhone avant de choisir

1. Retrouver le 13, expliquer l’écart de 24 min, puis distinguer le 4 du 18 sans se fier à la couleur. Vérifier le retour au jour choisi.
2. Prévoir des cibles de 44 × 44 pt au minimum. Si les sept colonnes ne tiennent plus, passer à une liste de dates. Sur petit écran et avec Dynamic Type agrandi, empiler les valeurs et permettre le défilement sans tronquer les unités. Mesurer le contraste sur le ciel le plus clair.
3. Avec VoiceOver en français, écouter la provenance, la période, le nombre de nuits complètes puis la valeur ou l’état de chaque date. Annoncer la sélection et retrouver le focus au retour. Masquer le paysage et les tracés redondants.

En mode liste, le résumé suit la date sélectionnée. Revenir aux tendances après avoir ouvert une nuit doit ramener à cette sélection. Vérifier aussi les 29 mars et 25 octobre, où le changement d’heure modifie la lecture des horaires. Le parcours utilise uniquement des exemples fictifs en mémoire, hors ligne, sans accès à Santé, stockage, envoi ni export.

## Parcours sur simulateur iOS

Depuis [l’accueil](minuit-ios/trends/overview.png), ouvrir Tendances pour passer du [calendrier](minuit-ios/trends/calendar.png) à la [courbe du mois](minuit-ios/trends/month.png) et au [semestre](minuit-ios/trends/semester.png). Ouvrir la nuit du 12 au 13 décembre, retrouver le [premier éveil](minuit-ios/trends/first-wake.png) puis revenir à la [date sélectionnée](minuit-ios/trends/returned.png). En [grands caractères](minuit-ios/trends/large-returned.png), son résumé apparaît directement dans la liste.

Captures sur iPhone SE simulé avec données fictives, version JavaScript `c1f7c85` dans une application native de test existante. La lecture audio avec VoiceOver reste à vérifier.
