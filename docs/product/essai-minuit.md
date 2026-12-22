# Premier essai de Minuit sur iPhone

## Fiche à remettre à la personne qui fait l’essai

Imaginez que vous consultez SleepReport au réveil. Utilisez uniquement l’application déjà ouverte. Répondez à voix haute, dans l’ordre, avec vos propres mots. Vous pouvez faire défiler l’écran et revenir en arrière. Si vous ne trouvez pas une réponse, dites-le. Gardez vos informations personnelles pour vous.

1. D’où viennent les données affichées ? De quelle nuit s’agit-il ?
2. Combien de temps de sommeil a été enregistré ?
3. Combien de temps la nuit a-t-elle été observée ? Quel est l’écart avec le sommeil enregistré et comment l’expliquez-vous ?
4. Retrouvez la deuxième période de la nuit. Quelle est sa phase ? Quand commence-t-elle et quand finit-elle ? Combien de temps dure-t-elle ? Revenez au résumé et expliquez le lien entre cette durée et le total de la même phase.

---

## Guide de la personne qui observe

Ouvrir SleepReport en français sur l’iPhone de test. À chaque essai, relancer l’application et attendre le résumé de l’unique nuit de démonstration. Ne montrer que la fiche ci-dessus. Laisser la personne chercher seule, sans indiquer de geste ni confirmer ses réponses.

En cas de blocage déclaré, proposer une seule relance pour la question en cours, « Que pourriez-vous encore consulter dans l’application ? » Puis passer à la suite. Accepter toute formulation équivalente et tout chemin qui aboutit au résultat.

### Corrigé réservé à l’observation

1. **Provenance et date.** « Données simulées », nuit du 12 au 13 décembre. L’année 2026 apparaît dans le détail. Ne pas l’exiger pour la réponse donnée depuis le résumé.
2. **Sommeil enregistré.** 7 h 28. Pour vérification, les 4 h 07 de sommeil léger, 1 h 46 de sommeil profond et 1 h 35 de sommeil paradoxal donnent bien 448 minutes.
3. **Écart.** La période observée dure 7 h 52, de 23 h 12 à 7 h 04 à Paris. Les 24 min d’éveil expliquent la différence entre les 472 minutes observées et les 448 minutes de sommeil.
4. **Détail et retour.** « Explorer ma nuit » ouvre le détail sur « Période 2 sur 23 ». Cette période de sommeil profond va de 23 h 36 à 0 h 17, soit 41 min à cheval sur minuit. Après « Retour au résumé », les 41 min sont déjà comprises dans les 1 h 46 de sommeil profond de la nuit. Un appui sur le graphique ouvre directement la période touchée.

### Grille anonyme à dupliquer pour chaque essai

Modèle d’iPhone ______ · Version d’iOS ______ · Révision testée ______

Cocher une case par ligne. Une réponse complète avant la relance compte comme « Sans aide », après la relance comme « Avec aide ». Cocher « Non trouvé » si la réponse reste incomplète, incorrecte ou absente. Ne rien recueillir d’autre, y compris les propos, les captures et les données de santé réelles.

| Question | Sans aide | Avec aide | Non trouvé |
| -------- | --------- | --------- | ---------- |
| 1        |           |           |            |
| 2        |           |           |            |
| 3        |           |           |            |
| 4        |           |           |            |

### Contrôles distincts de l’essai

Pour répéter le parcours avant l’essai, suivre le [guide Minuit V2](minuit.md#parcours-de-référence) et comparer les durées au [jeu de référence synthétique](../../fixtures/medical/synthetic-minuit.json). Effectuer séparément les [vérifications avec VoiceOver](minuit.md#écoute-avec-voiceover). Les [cas limites automatisés](mvp.md#vérifications-complémentaires) ne nécessitent aucune manipulation de la part de la personne qui fait l’essai.

---

## Répétition avec quatre profils fictifs, réservée à l’observation

Faire varier séparément l’aisance avec les gestes sur mobile et l’habitude de lire des graphiques ou des tableaux de bord. Utiliser uniquement la nuit simulée. Laisser la grille vierge. Ne donner aucun score aux profils et ne recueillir aucune donnée personnelle.

Pour chaque profil, relancer l’application et reprendre les quatre questions de la fiche. Relancer ensuite l’application pour la cinquième tâche.

> « Retrouvez le premier éveil de la nuit. Montrez-le dans le détail, indiquez ses horaires et sa durée, puis revenez au résumé. »

| Profil  | Gestes mobiles | Graphiques | Objectif et premier réflexe                                                                   | Signe de réussite                                                            | Difficulté à guetter                                    |
| ------- | -------------- | ---------- | --------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------- |
| Camille | Débutant       | Débutant   | Cherche des libellés explicites pour savoir combien de temps la personne a dormi.             | Distingue le sommeil de la période observée.                                 | Retient la durée la plus longue comme temps de sommeil. |
| Malik   | Débutant       | Avancé     | Vérifie l’écart entre les totaux en privilégiant les boutons nommés et la liste des horaires. | Retrouve le premier éveil dans la liste et le distingue du cumul des éveils. | Confond le retour au résumé avec la période précédente. |
| Léa     | Avancé         | Débutant   | Touche d’abord le graphique du résumé à l’endroit de l’éveil recherché.                       | Vérifie la phase affichée et ajuste la sélection si nécessaire.              | Suppose que le détail correspond au point touché.       |
| Noor    | Avancé         | Avancé     | Vise le segment du premier éveil dans le détail pour en vérifier les bornes exactes.          | Confirme les deux horaires et la durée de l’épisode court.                   | Sélectionne à plusieurs reprises un segment voisin.     |

**Contrôle de la cinquième tâche.** Le bouton « Explorer ma nuit » présélectionne la période 2. La quatrième question seule ne vérifie donc pas le changement de sélection. Attendre « Période 5 sur 23 », de 1 h 01 à 1 h 06, soit 5 min sur les 24 min d’éveil. Accepter tout chemin qui y mène. Vérifier ensuite que la personne revient au résumé sans changer de période.

En complément, refaire cette tâche sur petit écran avec le texte agrandi. Vérifier que les horaires et les unités restent lisibles et que la sélection reste identifiable après défilement.
