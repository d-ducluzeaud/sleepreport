# Trois supports de consultation

Ces maquettes A4 utilisent le même scénario fictif du 1er au 14 juin 2026 à Paris. Elles restent indépendantes de l’application et ne permettent aucune conclusion diagnostique.

- [A · Synthèse](A-synthese.pdf) convient pour ouvrir la consultation. Le paragraphe sélectionnable en bas de page reprend les chiffres clés. Les horaires de chaque nuit restent dans l’agenda.
- [B · Agenda](B-agenda.pdf) permet de retrouver une nuit précise et la réponse du matin. La barre inclut les éveils, la durée de sommeil les exclut. Il faut parcourir les lignes pour comparer les semaines.
- [C · Comparaison](C-comparaison.pdf) rapproche les mêmes jours de la semaine. Le tableau montre ce qui change entre les deux semaines. Les réponses du journal sont regroupées par semaine.

Chaque date désigne le matin du réveil. Les 4 et 11 juin sans mesure sont exclus des moyennes. Sur les 12 nuits complètes, le sommeil moyen atteint 6 h 56. Les horaires sont calculés en minutes depuis 22 h la veille pour tenir compte du passage à minuit. Chaque moyenne est arrondie séparément à la minute la plus proche, avec 26,5 min d’éveil arrondies à 27 min. La fatigue est déclarée 6 fois sur 10 réponses. Les quatre absences de réponse restent distinctes des réponses négatives.

## Reproduire et vérifier

Depuis ce dossier, dans un environnement Python isolé, installer uniquement les outils de maquettage. [Le scénario](scenario.py) et [la mise en page](render.py) forment un exemple fixe. Si les valeurs changent, revoir aussi les textes et les résultats attendus.

```sh
python3 -m pip install reportlab==4.4.10 pypdf==6.21.4
python3 -B check.py -v
```

[Le contrôle](check.py) recalcule les moyennes et les effectifs, vérifie le texte extrait et compare les instructions de dessin avec une nouvelle génération temporaire. Il contrôle aussi le format A4, les marges et les chevauchements de texte approximatifs.

Pour remplacer les trois PDF après modification, lancer `python3 -B render.py` puis relancer le contrôle. Inspecter également chaque rendu à taille réelle, notamment les libellés dans les barres et les jours sans mesure. Avec Poppler, la commande suivante produit les aperçus dans un dossier temporaire.

```sh
preview=$(mktemp -d)
for file in *.pdf; do
  pdftoppm -singlefile -png "$file" "$preview/${file%.pdf}"
done
echo "$preview"
```
