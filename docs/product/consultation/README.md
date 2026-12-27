# Rapports de consultation

## Trois formats pour les mêmes 14 jours

Ces maquettes A4 utilisent le même scénario fictif du 1er au 14 juin 2026 à Paris. Elles restent indépendantes de l’application et ne permettent aucune conclusion diagnostique.

- [A · Synthèse](A-synthese.pdf) convient pour ouvrir la consultation. Le paragraphe sélectionnable en bas de page reprend les chiffres clés. Les horaires de chaque nuit restent dans l’agenda.
- [B · Agenda](B-agenda.pdf) permet de retrouver une nuit précise et la réponse du matin. La barre inclut les éveils, la durée de sommeil les exclut. Il faut parcourir les lignes pour comparer les semaines.
- [C · Comparaison](C-comparaison.pdf) rapproche les mêmes jours de la semaine. Le tableau montre ce qui change entre les deux semaines. Les réponses du journal sont regroupées par semaine.

Chaque date désigne le matin du réveil. Les 4 et 11 juin sans mesure sont exclus des moyennes. Sur les 12 nuits complètes, le sommeil moyen atteint 6 h 56. Les horaires sont calculés en minutes depuis 22 h la veille pour tenir compte du passage à minuit. Chaque moyenne est arrondie séparément à la minute la plus proche, avec 26,5 min d’éveil arrondies à 27 min. La fatigue est déclarée 6 fois sur 10 réponses. Les quatre absences de réponse restent distinctes des réponses négatives.

## Quatre durées sur un même calendrier

Le [recueil de synthèses](periodes/Rapports-4-periodes.pdf) propose une page par durée. Choisir une page selon la question posée. Les périodes se chevauchent et ne décrivent donc pas une évolution chronologique. Les 14 premiers jours de juin reprennent exactement le scénario de A, B et C.

| Page | Période                  | Nuits mesurées | Sommeil moyen par nuit mesurée | Fatigue déclarée sur les réponses |
| ---- | ------------------------ | -------------: | -----------------------------: | --------------------------------: |
| 1    | 1er au 14 juin 2026      |        12 / 14 |                         6 h 56 |                            6 / 10 |
| 2    | 1er au 30 juin 2026      |        27 / 30 |                         6 h 59 |                           10 / 20 |
| 3    | Janvier à juin 2026      |      115 / 181 |                         7 h 05 |                          44 / 111 |
| 4    | Juillet 2025 à juin 2026 |      285 / 365 |                         7 h 13 |                          86 / 203 |

- L’[agenda](periodes/Agenda-365.pdf) donne accès à chaque mois par un signet. Les tirets distinguent une donnée manquante d’une durée nulle ou d’une réponse négative.
- Les [extraits](periodes/Extraits.txt) reprennent les paragraphes à copier et rappellent la limite diagnostique. Le [CSV](periodes/Nuits-simulees.csv) contient 365 lignes de données en UTF-8, avec séparateur point-virgule, horodatage local et décalage UTC. Une cellule vide indique une donnée absente.
- Le [persona de médecin du sommeil simulé](periodes/Persona-sommeil.md) propose un exercice de relecture et des points de contrôle. Cette simulation ne constitue pas une validation clinique.

Chaque nuit mesurée a le même poids dans la moyenne de la période. On arrondit une seule fois après addition des minutes. En avril, seules deux nuits contribuent aux durées. En février, les 17 réponses au journal comptent malgré l’absence de mesures. En septembre, aucune réponse n’est disponible. L’éveil est le cumul par nuit entre endormissement et réveil final. Le nombre et la durée des épisodes restent inconnus.

Les durées tiennent compte des deux changements d’heure à Paris. Les horaires moyens utilisent les minutes locales depuis 22 h la veille. Cette convention est propre aux horaires nocturnes de ce [calendrier simulé](period_data.py). Les scripts ne sont pas prévus pour des horaires décalés ou des mesures réelles.

## Lecture et copie

Les cinq PDF utilisent le [balisage](tagged.py) en français de France. Chaque page contient un titre principal et se lit jusqu’au pied de page. Les tableaux associent les valeurs aux en-têtes de ligne et de colonne. Les graphiques proposent une alternative textuelle avec la durée ou l’absence de mesure pour chaque nuit. Dans B, les horaires inscrits sur les barres sont les valeurs du tableau.

Dans A et les quatre synthèses, sélectionner le paragraphe entier jusqu’à « Aucune conclusion diagnostique. ». Pour les quatre synthèses, le même texte est disponible dans les [extraits](periodes/Extraits.txt).

Les [tests de structure](test_accessibility.py) vérifient les 19 pages du dépôt et leurs versions régénérées. Ils contrôlent la langue, les signets, les liens entre le contenu et les balises ainsi que les espaces entre les fragments de texte d’une même balise. Ils comparent aussi les textes de remplacement (`ActualText`) et les descriptions des graphiques (`Alt`). Ils ne démontrent ni la conformité PDF/UA ni la qualité de restitution par un lecteur d’écran. Pour une vérification manuelle, parcourir les titres, naviguer entre les cellules, écouter les valeurs des graphiques et copier un extrait complet avec le logiciel cible.

## Reproduire et vérifier

Depuis ce dossier, utiliser un environnement Python 3.11 ou plus récent, isolé, avec la base de fuseaux horaires système contenant `Europe/Paris`. Les scripts de [mise en page des trois formats](render.py) et de [génération des quatre périodes](periods.py) utilisent un [scénario fixe](scenario.py). Si les valeurs changent, revoir aussi les textes et les résultats attendus.

```sh
python3 -I -m pip --isolated install --require-hashes --only-binary=:all: --no-deps -r requirements-ci.txt
python3 -I -m pip --isolated check
python3 -B -m unittest -v check test_periods test_accessibility
```

La CI exécute ces commandes sous Ubuntu 24.04 avec Python 3.12. [pypdf](requirements-ci.txt) suffit pour générer et relire ces rapports vectoriels. Le générateur ne charge aucune image et ne dépend plus de ReportLab ni de Pillow.

Les deux polices [Bitstream Vera Sans](fonts/bitstream-vera-license.txt) sont intégrées aux PDF pour conserver le rendu hors ligne. Les fichiers `Vera.ttf`, `VeraBd.ttf` et leur licence proviennent du dossier `reportlab/fonts/` de la roue [ReportLab 4.4.10](https://pypi.org/project/reportlab/4.4.10/#files) (SHA-256 `5abc815746ae2bc44e7ff25db96814f921349ca814c992c7eac3c26029bf7c24`). Les polices sont inchangées. Seuls des espaces en fin de ligne et une ligne vide finale ont été retirés de la licence.

Chaque fichier `.widths` contient les avances horizontales de la table TrueType `hmtx`, en unités de 1/2048 de cadratin, dans l’ordre des codes Windows-1252 de 32 à 255. Les positions non définies valent zéro. Le code 127 est réservé au signe moins mathématique (U+2212). [Le générateur](fonts.py) refuse les caractères non pris en charge et associe chaque glyphe à son caractère Unicode pour la copie du texte.

Les contrôles des [trois formats](check.py) et des [quatre durées](test_periods.py) vérifient les moyennes, les effectifs, les changements d’heure et le texte extrait. Les tests de structure régénèrent les documents dans un dossier temporaire. Ils comparent les instructions de dessin des 19 pages et le contenu du CSV et des extraits aux fichiers du dépôt, sans les écraser. Ils vérifient aussi le format A4, les marges et les chevauchements de texte approximatifs.

Pour contrôler la lecture sans `ActualText`, lancer `pdfinfo -struct-text A-synthese.pdf` puis `pdfinfo -struct-text B-agenda.pdf` avec Poppler. Vérifier les espaces dans « La moyenne passe » et entre les horaires « 23 h 12 06 h 34 ».

Pour remplacer les fichiers du dépôt après modification, lancer `python3 -B render.py` pour A, B et C, puis `python3 -B periods.py` pour les quatre périodes, l’agenda, le CSV et les extraits. Relancer les contrôles. Inspecter également chaque rendu à taille réelle, notamment les libellés dans les barres et les jours sans mesure. Avec Poppler, la commande suivante produit les aperçus dans un dossier temporaire.

```sh
preview=$(mktemp -d)
for file in *.pdf periodes/*.pdf; do
  pdftoppm -png "$file" "$preview/$(basename "$file" .pdf)"
done
echo "$preview"
```
