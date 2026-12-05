# Maquette d’accueil JLM CHAUFFAGE

Proposition du **5 décembre 2026**, issue du [cahier des charges](../../docs/cahier-des-charges-refonte.md). Travail de conception local ; le site en ligne n’a pas été modifié.

## Consulter

- [Maquette autonome](maquette-autonome.html) : ouvrir ce fichier dans un navigateur. Les images, styles et interactions sont intégrés ; aucun serveur n’est nécessaire.
- [Comparatif avant/après](comparatif.html) : références de l’existant et proposition aux deux formats.
- [Relevé de l’identité visuelle](identite-visuelle.md) : couleurs mesurées, typographies, médias, choix proposés et points à confirmer.
- [Ordinateur — page complète](captures/maquette-ordinateur-complete.jpg) et [mobile — page complète](captures/maquette-mobile-complete.jpg).
- Sources modifiables : `index.html`, `styles.css`, `navigation.js`, `assets/`.

La maquette comporte une indication de conception et une directive `noindex, nofollow`. Les liens métiers et les boutons de devis ouvrent les pages actuelles de JLM. Les liens téléphone et courriel emploient les coordonnées présentes sur le site. Aucun formulaire de substitution ni envoi automatique n’a été ajouté.

## Vérification réalisée

Contrôle dans le navigateur intégré, sur la page réellement servie localement :

| Contrôle | Résultat |
|---|---|
| Mise en page à 1440 × 1000 et 390 × 844 | Captures inspectées ; pas de débordement horizontal. |
| Largeur complémentaire de 320 px | Largeur du document égale à la largeur de l’écran. |
| Menu mobile | Ouverture par clic et Entrée, fermeture par Échap, retour du focus au bouton, fermeture après sélection d’une rubrique. |
| Navigation interne | Sections prestations et contact atteintes ; ancres présentes. |
| Images | Les sept occurrences du logo et des photos sont chargées, alternatives textuelles présentes. |
| Structure | Un titre principal, sections nommées, lien d’évitement et focus visibles. |
| Liens sortants | Cibles rapprochées des URL observées sur le site actuel ; aucun envoi de formulaire effectué. |
| Console de la maquette | Aucune erreur affichée lors du contrôle. |
| Contrastes principaux calculés | Blanc/bleu action : 5,65:1 ; bleu sombre/blanc : 11,81:1 ; texte/fond clair : 7,04:1. |

Les vues complètes sont des captures panoramiques. La barre de contact mobile reste fixe dans l’usage interactif ; sa position sur une capture longue ne représente qu’un instant de navigation. La capture complète de l’existant mobile mesure 768 px de large à cause du débordement constaté dans une fenêtre de 390 px ; le comparatif la montre dans une fenêtre de 390 px.

Ces contrôles ne constituent ni un audit d’accessibilité exhaustif, ni une mesure Lighthouse, ni une recette de production. Le formulaire réel, sa réception effective, les performances de production, la migration des 17 URL et les tests sur téléphone physique restent à réaliser lors du développement et de la publication. Le comparatif d’une page prestation prévu par le cahier des charges appartient à cette prochaine phase ; la présente demande porte sur l’accueil.

## Réemploi des médias

Logo repris sans modification graphique. Photos récupérées depuis les ressources de la page actuelle et réencodées en JPEG pour compatibilité, sans modification de leur contenu. Les cadrages sont réalisés par la mise en page. Leur provenance technique est consignée dans `sources-medias.json` ; cela ne prouve ni leur licence ni leur qualité de réalisation JLM. Les droits et les cas clients doivent être confirmés avant publication.

## Retrouver l’aperçu local

La version autonome s’ouvre directement. Pour modifier et tester les fichiers sources, depuis ce dossier :

```sh
python3 -m http.server 8765 --bind 127.0.0.1
```

Ouvrir ensuite `http://127.0.0.1:8765/`. La prévisualisation lancée pendant la conception est arrêtée à la livraison.
