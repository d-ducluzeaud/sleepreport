# SleepReport sur iPhone · Comprendre sa nuit au réveil

[Minuit V2](minuit.md) est le parcours retenu. Le [premier essai sur iPhone](essai-minuit.md) vérifie si une personne peut comprendre sa nuit sans aide, du résumé au détail.

## La question du matin

Combien de temps ai-je dormi et qu’est-ce qui explique l’écart avec la durée de la nuit ?

1. Dès [l’accueil](../../src/app/index.tsx), repérer la provenance des données, la nuit et la durée de sommeil enregistrée.
2. Comparer le sommeil à la période observée. Sur cette nuit entièrement renseignée, l’éveil explique tout l’écart.
3. Retrouver la deuxième période en touchant sa barre ou « Explorer ». La situer dans le total de sa phase. Revenir au résumé.

Depuis le résumé, « Tendances » ouvre le [calendrier de démonstration](tendances.md). Les nuits de 2026 sont fictives, hors ligne et en lecture seule. Les siestes, les comptes, la synchronisation, le partage et HealthKit restent hors périmètre. Aucun score, diagnostic ou conseil médical.

## Maquettes historiques

Minuit V2 associe le paysage de Minuit à la chronologie de Prisme. Ces trois maquettes statiques retracent la conception du parcours.

| A · Minuit                                                  | B · Aurore                                                            | C · Prisme                                                                   |
| ----------------------------------------------------------- | --------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| [![Durées sous un paysage de nuit](minuit.png)](minuit.png) | [![Répartition circulaire des quatre phases](aurore.png)](aurore.png) | [![Chronologie avec sélection d’un épisode profond](prisme.png)](prisme.png) |

**Données simulées · Nuit du 12 au 13 décembre 2026 · Europe/Paris.** De 23 h 12 à 7 h 04, la période observée couvre **7 h 52**. Elle comprend **24 min d’éveil** et **7 h 28 de sommeil enregistré**, dont 4 h 07 de sommeil léger, 1 h 46 de sommeil profond et 1 h 35 de sommeil paradoxal. Dans Prisme, le segment sélectionné correspond à 41 min de sommeil profond, de 23 h 36 à 0 h 17, incluses dans les 1 h 46.

| Maquette                 | Ce qu’on lit facilement                                                                                                                    | Limite                                                        |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------- |
| [A · Minuit](minuit.png) | Sur un paysage bleu nuit éclairé par la lune, le total ressort. Une barre empilée et une liste permettent de comparer les durées.          | La barre regroupe les phases sans indiquer leur ordre.        |
| [B · Aurore](aurore.png) | Un cercle aux tons chauds sur fond crème montre la part de chaque phase.                                                                   | Deux durées proches sont difficiles à comparer sur le cercle. |
| [C · Prisme](prisme.png) | Sur fond clair aux accents menthe, quatre lignes suivent les phases dans le temps. On peut situer un épisode de part et d’autre de minuit. | Les épisodes courts occupent peu de place sur un petit écran. |

## Fonctionnement

Conformément à l’[ADR 0002](../adr/0002-expo-architecture-and-quality.md) et aux [limites entre modules](../architecture.md), la route d’accueil fournit la [source synthétique](../../src/composition/minuit.ts) au [rapport](../../src/features/report/report.tsx). Le rapport gère la lecture, les états d’écran et le détail. Aucune donnée de sommeil ni sélection de période ne passe dans l’URL.

Le scénario fixe la fenêtre d’observation indépendamment des échantillons. Le [modèle](../../src/features/report/model/night.ts) limite chaque intervalle à cette fenêtre, début inclus et fin exclue. Il calcule le temps écoulé en millisecondes. L’écran affiche les horaires dans le fuseau de Paris. Une réponse vide ne permet pas de déduire un refus d’accès.

Le rapport reste en mémoire, sans journalisation, stockage persistant, envoi ni export.

## Vérifications complémentaires

Les [tests du modèle](../../src/features/report/model/night.test.ts) et les [tests de l’écran](../../src/features/report/ui/report-screen.test.tsx) couvrent aussi des cas qui ne sont pas sélectionnables dans la démonstration.

| Cas synthétique                  | Résultat attendu                                                                                                                                                                                                                                  |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nuit illustrée                   | Dès l’accueil, retrouver 7 h 28 de sommeil et 24 min d’éveil. La somme des trois phases vaut 448 min.                                                                                                                                             |
| Lecture lente, vide ou en erreur | Indiquer le chargement jusqu’à la réponse. Une liste vide donne « Aucune donnée pour cette nuit ». Une erreur propose « Réessayer ». Effacer les anciens chiffres à chaque tentative et ignorer toute réponse tardive d’une tentative précédente. |
| Lacune ou phase inconnue         | Signaler « Nuit incomplète ». Distinguer 10 min manquantes de 10 min d’éveil. N’afficher que les durées identifiables, sans total global.                                                                                                         |
| Doublon ou conflit               | Compter une seule fois les recouvrements d’une même phase. Si deux phases se contredisent ou si la durée est nulle ou négative, signaler des données incohérentes et masquer les totaux.                                                          |
| Changement d’heure à Paris       | De 1 h 30 à 3 h 30, compter 60 min au passage à l’heure d’été et 180 min au retour à l’heure d’hiver.                                                                                                                                             |

Le [parcours automatisé sur simulateur](../development.md#local-minuit-journey) vérifie les interactions. Sur iPhone, suivre les [contrôles VoiceOver et gros caractères](minuit.md#écoute-avec-voiceover). Vérifier aussi que les valeurs restent lisibles sans dépendre de la couleur et que les cibles tactiles mesurent au moins 44 points de côté.

## Questions pour la suite

Comment choisir la nuit en cas de sommeil fractionné ? Quel fuseau retenir après un voyage ? Ces questions restent ouvertes avant toute lecture de données réelles.

Une intégration de HealthKit nécessiterait un chantier distinct. Le SDK et les demandes d’accès seraient isolés dans `src/shared/platform/`. Toute modification des autorisations, du stockage, de la transmission ou de l’export nécessiterait une [validation humaine](../security/approval-policy.md).
