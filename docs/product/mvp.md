# SleepReport sur iPhone · Comprendre sa nuit au réveil

**Proposition de MVP à discuter.** Aujourd’hui, [l’accueil](../../src/features/home/ui/home-screen.tsx) affiche uniquement le titre « SleepReport ». Les maquettes explorent un premier parcours en français. Aucune fonctionnalité ni autorisation ne change.

## La question du matin

Une personne qui consulte son iPhone au réveil veut savoir combien de temps elle a dormi et ce qui explique l’écart entre le temps de sommeil et la durée de la nuit. Le premier essai doit lui permettre de répondre sans aide, dès l’accueil.

1. À l’ouverture, repérer la mention **Données simulées**, les dates de la nuit et la durée de sommeil enregistrée.
2. Comparer cette durée à la période observée. Retrouver les minutes d’éveil qui expliquent l’écart quand la nuit est entièrement renseignée.
3. Lire la durée de chaque phase. Si une partie de la nuit manque, identifier ce qu’on ignore avant d’interpréter les chiffres.

Le premier essai porte sur une seule nuit fictive, hors ligne et en lecture seule. L’historique, les siestes, les comptes, la synchronisation, le partage et HealthKit restent hors périmètre. Aucun score, diagnostic ou conseil médical.

## Trois lectures de la même nuit

| A · Minuit                                                  | B · Aurore                                                            | C · Prisme                                                                   |
| ----------------------------------------------------------- | --------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| [![Durées sous un paysage de nuit](minuit.png)](minuit.png) | [![Répartition circulaire des quatre phases](aurore.png)](aurore.png) | [![Chronologie avec sélection d’un épisode profond](prisme.png)](prisme.png) |

**Données simulées · Nuit du 12 au 13 décembre 2026 · Europe/Paris.** De 23 h 12 à 7 h 04, la période observée couvre **7 h 52**. Elle comprend **24 min d’éveil** et **7 h 28 de sommeil enregistré**, dont 4 h 07 de sommeil léger, 1 h 46 de sommeil profond et 1 h 35 de sommeil paradoxal. Dans Prisme, le segment sélectionné correspond à 41 min de sommeil profond, de 23 h 36 à 0 h 17, incluses dans les 1 h 46.

Ces écrans sont des maquettes statiques. Les boutons illustrent le détail envisagé. L’exemple a été créé pour les maquettes. Le [jeu de test du dépôt](../../fixtures/medical/synthetic-night.json) couvre deux heures en janvier 2025.

| Maquette                 | Ce qu’on lit facilement                                                                                                                    | Limite                                                        |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------- |
| [A · Minuit](minuit.png) | Sur un paysage bleu nuit éclairé par la lune, le total ressort. Une barre empilée et une liste permettent de comparer les durées.          | La barre regroupe les phases sans indiquer leur ordre.        |
| [B · Aurore](aurore.png) | Un cercle aux tons chauds sur fond crème montre la part de chaque phase.                                                                   | Deux durées proches sont difficiles à comparer sur le cercle. |
| [C · Prisme](prisme.png) | Sur fond clair aux accents menthe, quatre lignes suivent les phases dans le temps. On peut situer un épisode de part et d’autre de minuit. | Les épisodes courts occupent peu de place sur un petit écran. |

**Recommandation à tester.** Commencer par Minuit pour lire le total et l’écart avec la période observée. Si les essais révèlent un besoin de situer les épisodes, proposer la chronologie de Prisme en détail.

**Choix ouverts.** Quelle piste retenir après comparaison sur iPhone ? Faut-il la chronologie dès la première version ? Avant toute lecture réelle, comment choisir la nuit en cas de sommeil fractionné ou de changement de fuseau ?

## Fonctionnement proposé

Suivre l’[ADR 0002](../adr/0002-expo-architecture-and-quality.md) et les [limites entre modules](../architecture.md).

- **Navigation.** La route Expo Router `src/app/index.tsx` affiche l’écran exporté par `src/features/report/index.ts`. Cette fonctionnalité pilote la lecture, les états d’écran et le détail éventuel. Aucune donnée de sommeil dans les URL.
- **Lecture.** Dans `src/composition/`, relier le port de lecture typé de la fonctionnalité à une source synthétique. Pour une fenêtre et un fuseau donnés, la source renvoie des intervalles normalisés (début et fin en UTC, phase), une liste vide ou une erreur. La fenêtre vient du scénario, indépendamment du premier et du dernier échantillon. Une réponse vide ne permet pas de déduire un refus d’accès.
- **Calcul.** Le modèle pur de `src/features/report/model/` borne les intervalles à la fenêtre, début inclus et fin exclue. Il compte le temps écoulé en millisecondes et convertit les totaux en heures et minutes pour l’affichage. Le modèle renvoie au choix une nuit complète avec les totaux, une nuit incomplète avec ses lacunes ou des données incohérentes. Le fuseau de la nuit détermine les dates et heures affichées.
- **Confidentialité.** Garder les résultats en mémoire, sans journalisation, stockage persistant, envoi ni export. Une évolution vers HealthKit isolerait le SDK et les demandes d’accès dans `src/shared/platform/`. Elle nécessiterait un chantier distinct et une [validation humaine](../security/approval-policy.md), comme toute évolution des limites de stockage, de transmission ou d’export.

## Critères d’acceptation du futur parcours

| Cas synthétique                  | Résultat attendu                                                                                                                                                                                                                                                                                      |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nuit illustrée                   | Dès l’accueil, retrouver 7 h 28 de sommeil et 24 min d’éveil. La somme des trois phases vaut 448 min.                                                                                                                                                                                                 |
| Lecture lente, vide ou en erreur | Indiquer le chargement jusqu’à la réponse. Une liste vide donne « Aucune donnée pour cette nuit ». Une erreur propose « Réessayer ». Effacer les anciens chiffres à chaque tentative et ignorer toute réponse tardive d’une tentative précédente.                                                     |
| Lacune ou phase inconnue         | Signaler « Nuit incomplète ». Distinguer 10 min manquantes de 10 min d’éveil. N’afficher que les durées identifiables, sans total global.                                                                                                                                                             |
| Doublon ou conflit               | Compter une seule fois les recouvrements d’une même phase. Si deux phases se contredisent ou si la durée est nulle ou négative, signaler des données incohérentes et masquer les totaux.                                                                                                              |
| Changement d’heure à Paris       | De 1 h 30 à 3 h 30, compter 60 min au passage à l’heure d’été et 180 min au retour à l’heure d’hiver.                                                                                                                                                                                                 |
| Accessibilité                    | Avec VoiceOver, retrouver dans l’ordre la provenance, la nuit, les durées et les éventuelles lacunes. En très gros caractères, chaque valeur reste lisible sans dépendre de la couleur. Prévoir des cibles de 44 points au minimum et une liste textuelle des périodes si la chronologie est retenue. |

## Ordre de réalisation

1. Comparer les maquettes sur iPhone en demandant de retrouver le total et d’expliquer l’écart. Valider le choix visuel et le périmètre du détail.
2. Ajouter des exemples synthétiques validés sous `fixtures/medical/`. Tester les règles de calcul et leurs mutations, puis les états de l’écran avec des tests voisins du code.
3. Brancher la route, couvrir le parcours dans `test/app/`, exécuter `npm run verify` et vérifier le parcours et l’accessibilité sur simulateur iOS ou appareil. Adapter le contrôle du titre « SleepReport » avant de déplacer le titre actuel. Le [pilote iOS](../development.md#manual-ios-simulator-pilot) recherche aujourd’hui ce titre au centre de l’écran.
