---
name: sleepreport-design
description: Concevoir, implémenter ou relire les écrans iPhone de SleepReport, la hiérarchie visuelle de Minuit V2, les graphiques de sommeil, les interactions et l’accessibilité en français.
---

# SleepReport · Minuit V2

Lire le [parcours du matin](../../../docs/product/mvp.md). Utiliser la [maquette Minuit V1](../../../docs/product/minuit.png) uniquement pour la direction artistique. Garder le paysage nocturne, la lune et le contraste entre le total et les détails. Cette fiche appartient au projet et s’appuie sur les [Human Interface Guidelines d’Apple](https://developer.apple.com/design/human-interface-guidelines/).

## Comprendre la nuit au premier regard

- Écrire en français. Montrer « Données simulées », les deux dates et, pour une nuit complète, le total « Sommeil enregistré » en premier plan. Rapprocher « Endormissement » et « Réveil » de ce total. Garder les chiffres lisibles si la lune ou l’horizon changent de place.
- Utiliser les heures que le modèle permet d’établir dans le fuseau de la nuit. Réserver « Période observée » aux bornes de mesure. Une observation peut commencer avant l’endormissement et finir après le réveil. Si la nuit est entièrement éveillée, afficher une durée de sommeil nulle et omettre les heures d’endormissement et de réveil. Si une lacune empêche de situer une borne, signaler que son heure est inconnue.
- Expliquer l’écart entre sommeil et observation avec les durées disponibles. Dans l’exemple complet, 7 h 28 de sommeil et 24 min d’éveil couvrent 7 h 52 observées. Aligner les durées des phases avec leurs noms. Dès l’accueil, tracer la chronologie des épisodes à l’échelle du temps écoulé, avec repères horaires, passage de minuit et liste textuelle des intervalles.
- Laisser les lacunes visibles sur la chronologie. Indiquer « Nuit incomplète » et la durée manquante séparément de l’éveil. Masquer le total global. En cas de conflit, masquer les totaux incohérents. Distinguer chargement, absence de données et erreur avec « Réessayer ». Effacer les chiffres périmés.
- Utiliser uniquement des exemples synthétiques. Garder les données en mémoire, hors des journaux, URL, outils de télémétrie, stockage et exports. Aucun accès HealthKit, score, diagnostic ou conseil médical.

## Vérifier sur iPhone

- Respecter les zones sûres et la navigation native. Choisir des contrôles familiers, accessibles d’une main, avec des cibles d’au moins 44 × 44 pt et une alternative aux gestes précis. Garder chaque action visible fonctionnelle.
- Appliquer les [recommandations d’accessibilité](https://developer.apple.com/design/human-interface-guidelines/accessibility/). Utiliser la typographie système et Dynamic Type. À très grande taille, empiler les valeurs et permettre le défilement sans tronquer les unités. Mesurer le contraste sur la zone la plus claire du paysage, y compris avec « Augmenter le contraste ». Viser au moins 4,5:1 pour le texte courant et 3:1 pour le grand texte.
- Avec VoiceOver, écouter dans l’ordre la provenance, la nuit, les heures et durées, les lacunes et le détail des épisodes. Masquer le décor aux lecteurs d’écran. Associer texte et repères graphiques à chaque couleur. Avec « Réduire les animations » (Reduce Motion), supprimer les mouvements décoratifs et conserver toute l’information.
- Pour chaque modification visible, fournir des captures iPhone de la révision testée avec données simulées, dont un petit écran et du texte agrandi. Inclure les états affectés et consigner les essais d’accessibilité réellement effectués. Demander une revue visuelle indépendante dans une session neuve. Le lecteur doit pouvoir retrouver les heures, expliquer l’écart et repérer une lacune sans aide. Corriger les défauts et renouveler les captures après chaque retouche.
