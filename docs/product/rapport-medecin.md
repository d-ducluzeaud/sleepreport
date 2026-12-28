# Relire le rapport médecin de Minuit

Cet essai porte sur la route `/consultation` de l’application et le scénario fictif Minuit 2026. Les [maquettes de consultation](consultation/README.md) utilisent un autre jeu de données. Leurs chiffres ne servent pas à valider l’application.

## Parcours à essayer

Chaque personne commence sur l’accueil. Donner uniquement la consigne de son rôle. Observer le résultat dans l’aperçu puis dans le document obtenu. Utiliser uniquement des données fictives. Sur iPhone, fermer la feuille de partage sans choisir de destinataire.

| Rôle simulé                        | Consigne                                                                                                                      | Résultat à vérifier                                                                                                                                                                                                |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Patient peu habitué au mobile      | Préparez votre dernière semaine de sommeil sans communiquer de constantes.                                                    | Aucune case cochée au départ. Les horaires d’endormissement et de réveil des sept nuits restent lisibles. Aucun champ de constante dans le texte ou sur papier.                                                    |
| Patiente à l’aise au clavier       | Préparez un mois avec la fréquence cardiaque et la saturation. Retirez la saturation avant de partager.                       | Les 30 dates traversent deux mois. Le document final contient seulement le sommeil et le cœur. Le 9 décembre est indiqué sans mesure cardiaque.                                                                    |
| Patient utilisant du texte agrandi | Retrouvez le semestre, puis regardez les cinq constantes. Revenez en arrière et annulez.                                      | La période et les unités restent lisibles. Le choix reste modifiable. À la réouverture, aucune constante n’est présélectionnée et la semaine est rétablie.                                                         |
| Généraliste en consultation courte | Reprenez dans un dossier fictif seulement le paragraphe annuel. Relisez-le sans le titre.                                     | Le texte conserve la provenance simulée, les dates de réveil, Paris, le nombre de nuits utilisées, les deux moyennes et la limite diagnostique.                                                                    |
| Médecin du sommeil expérimenté     | Contrôlez les deux changements d’heure et les exclusions. Une mesure cardiaque sur six mois est-elle disponible chaque nuit ? | Les durées reposent sur le temps écoulé. Les mois ne pèsent que par leurs nuits complètes. Les constantes restent limitées à sept dates. Le cumul d’éveil ne renseigne ni le nombre ni la durée de chaque épisode. |

## Chiffres de contrôle

Les dates incluses sont celles de fin d’enregistrement à Paris. Les deux premières périodes se terminent le 13 décembre. Le semestre et l’année couvrent des mois civils entiers selon la [convention de calcul](../adr/0006-multi-night-trends.md). Ces périodes se recouvrent.

| Réveils en 2026            | Nuits complètes | Sommeil total (min) | Éveil cumulé (min) | Sommeil moyen | Éveil moyen |
| -------------------------- | --------------: | ------------------: | -----------------: | ------------: | ----------: |
| 7 au 13 décembre           |             7/7 |               3 141 |                136 |        7 h 29 |      19 min |
| 14 novembre au 13 décembre |           28/30 |              12 637 |                564 |        7 h 31 |      20 min |
| 1er juillet au 31 décembre |         172/184 |              77 299 |              3 471 |        7 h 29 |      20 min |
| 1er janvier au 31 décembre |         341/365 |             153 143 |              6 866 |        7 h 29 |      20 min |

Le [scénario](../../src/composition/minuit-scenario.ts) laisse le 4 de chaque mois sans mesure et le 18 incomplet. Du 14 novembre au 13 décembre, les deux exclusions sont donc le 18 novembre et le 4 décembre. Pour reconstituer une moyenne, diviser le total par le nombre de nuits complètes et arrondir une seule fois à la minute. Pour le semestre, le dénominateur est 172, jamais six moyennes mensuelles.

Chaque constante proposée contient six valeurs parmi les sept réveils du 7 au 13 décembre. Vérifier notamment le zéro de l’écart de température le 8 et l’absence de valeur le 10. Les jours hors de cette semaine n’ont aucune mesure de constante à communiquer. Le journal du matin est exclu du rapport.

## Portée de la vérification

Vérifier sur le Web les 32 sélections possibles pour chaque période en comparant aperçu, TXT et impression A4. Avant l’aperçu et après annulation, vérifier que l’impression ne contient aucun relevé. Après retour depuis le cache du navigateur, recommencer avec la semaine et aucune constante sélectionnée.

Ces parcours simulent des usages. Ils ne constituent ni un essai avec des patients, ni une validation clinique, ni un test d’import dans un logiciel de cabinet.

## Captures sur iPhone SE simulé

- [Choisir la période et les constantes](minuit-ios/consultation/selection.png)
- [7 jours](minuit-ios/consultation/semaine.png) · [30 jours](minuit-ios/consultation/30-jours.png) · [6 mois](minuit-ios/consultation/semestre.png) · [12 mois](minuit-ios/consultation/annee.png)
- Texte agrandi · [Sélection](minuit-ios/consultation/choix-agrandi.png) · [Résumé annuel](minuit-ios/consultation/annee-agrandie.png)

L’essai iOS 27.3 utilise le paquet JavaScript exporté dans une application de test Expo SDK 58 existante. Il couvre l’ouverture et l’annulation du partage. La lecture audio avec VoiceOver et l’essai sur appareil physique restent à faire.

## Reprendre le relevé dans un tableur

Sur le Web, choisir la période puis les constantes à inclure. Ouvrir « Voir l’aperçu » et relire le contenu avant de choisir « Télécharger le CSV ». Le navigateur peut conserver une copie du fichier `Minuit.csv`. Sur iPhone, le texte reste disponible avec ou sans le module PDF.

Dans le tableur, choisir UTF-8, le séparateur point-virgule et la langue française pour les décimales. Importer les dates et les horaires comme du texte. Filtrer la colonne **Type** avant de faire des calculs pour éviter de compter à la fois la synthèse et ses détails.

| Rôle simulé         | Essai                                                                                                                                               | Résultat attendu                                                                                                                                                                         |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Patient débutant    | Obtenir la semaine sans cocher de constante.                                                                                                        | La moyenne et les sept nuits incluent les durées. Seules les nuits donnent les horaires. Aucune colonne de constante ou du journal.                                                      |
| Patiente au clavier | Sur 30 jours, cocher cœur et saturation, puis retirer la saturation dans « Modifier la sélection ». Revenir à l’aperçu et utiliser Tab puis Entrée. | Le [bouton CSV a le focus](minuit-web/csv-clavier.png). Seule la fréquence cardiaque accompagne le sommeil.                                                                              |
| Patient malvoyant   | Avec du texte agrandi sur 320 px, lire l’avertissement et retrouver le téléchargement.                                                              | Les [trois actions](minuit-web/csv-agrandi.png) restent lisibles. Vérifier aussi la [taille standard](minuit-web/csv-compact.png).                                                       |
| Généraliste         | Reprendre les 30 jours dans un tableur.                                                                                                             | La synthèse donne 451 minutes de sommeil et 20 minutes d’éveil par nuit complète sur 28 nuits. Les deux lignes mensuelles couvrent le 14 au 30 novembre et le 1er au 13 décembre.        |
| Médecin du sommeil  | Ouvrir les 12 mois avec les cinq constantes.                                                                                                        | La moyenne de 449 minutes porte sur 341 nuits sur 365. Chaque constante a six mesures sur sept réveils en décembre. L’écart de température vaut −0,2 °C le 7, zéro le 8 et manque le 10. |

Les dates sont celles du réveil à Paris, bornes incluses. Une case vide indique une valeur absente ou sans objet. « N/D » signale une mesure invalide. La mention « <1 » est réservée aux durées strictement positives de moins d’une minute sur les lignes « Nuit ».

Les moyennes mensuelles et la moyenne de la période sont arrondies à la minute la plus proche. Une moyenne de 20 secondes donne donc 0 min. Les moyennes mensuelles ne permettent pas de reconstituer les nuits individuelles ni de recalculer la moyenne exacte de la période.

Les captures proviennent de Chrome avec données simulées, sur 390 px au clavier et 320 px avec texte standard ou forcé à 24 px. L’import dans un tableur ne démontre pas la compatibilité avec un logiciel médical.

## Partager un PDF sur iPhone

Dans une version iOS compilée avec le module PDF, choisir la période puis les constantes. Toucher **Voir l’aperçu**. Relire le contenu et, si nécessaire, revenir à **Modifier la sélection** avant de toucher **Partager le PDF**. Vérifier la destination dans le menu iOS. Un service choisi peut conserver une copie même si le rapport change ensuite. Fermer le menu sans envoi pour cet essai.

| Rôle simulé                        | Consigne                                                                              | Résultat attendu                                                                                                                                                                     |
| ---------------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Patient débutant                   | Préparez sept jours sans cocher de case.                                              | Une seule page avec les sept horaires d’endormissement et de réveil. Aucune constante.                                                                                               |
| Patiente autonome                  | Sur 30 jours, retirez la saturation après avoir sélectionné le cœur et la saturation. | Deux lignes mensuelles partielles. Seul le cœur reste en page 2. Le tiret du 9 décembre ne signifie pas zéro.                                                                        |
| Patient utilisant du texte agrandi | Fermez le menu PDF puis ouvrez le partage texte.                                      | L’avertissement et les deux boutons sont lisibles. Après chaque fermeture, le choix reste modifiable.                                                                                |
| Généraliste                        | Retrouvez en première page le nombre de nuits retenues sur six mois.                  | 172 sur 184, avec 12 exclusions, sans déduire un diagnostic.                                                                                                                         |
| Médecin du sommeil                 | Comparez le sommeil annuel aux cinq constantes.                                       | 341 nuits complètes sur 365 en page 1. Seuls les réveils du 7 au 13 décembre 2026 figurent dans les tableaux de constantes. La température est un écart, la variabilité est le SDNN. |

[Actions sur petit écran](minuit-ios/consultation/pdf.png) · [Texte agrandi](minuit-ios/consultation/pdf-agrandi.png) · [Mise en page annuelle](minuit-ios/consultation/pdf-annee.png) · [Page des constantes](minuit-ios/consultation/pdf-constantes.png)

Les tests utilisent des données fictives. Vérifier séparément la lecture VoiceOver et le comportement des destinataires sur appareil avant tout usage réel. [Périmètre et tests PDFKit](../security/consultation-export.md).
