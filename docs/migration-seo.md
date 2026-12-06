# Migration SEO — JLM CHAUFFAGE

## Publication et acquis SEO vérifiés

La refonte est publiée depuis le **6 décembre 2026 à 22 h 45**. Les 17 URL historiques répondent **200 en HTTPS**, avec un contenu identique au build ; les canoniques et la balise Search Console existante sont conservées. `robots.txt` autorise l’exploration, le sitemap contient les 17 canoniques, aucune directive `noindex` de préproduction n’est présente. Les redirections 301 testées et la vraie404 sont conformes. Les enregistrements DNS de la messagerie `.fr` sont inchangés. Voir la [recette actuelle](etat-refonte.md) et les champs de validation de production de la [matrice](matrice-migration.json).

Les relevés et prérequis ci-dessous constituent l’historique de préparation et le protocole à conserver pour les futures évolutions.

Relevé du 5 décembre 2026. Références : [cahier des charges](cahier-des-charges-refonte.md) et [matrice exploitable par les contrôles](matrice-migration.json).

## État après reprise des 17 pages

Les 17 routes historiques ont désormais un contenu HTML dans le développement en branche. Les pages métiers, dossiers, partenaires et mentions sont intégrés sans renommage, et les 17 pages sont atteignables depuis l’accueil. Les [inventaires métiers](inventaire-pages-metiers-restantes.md) et [conseils/mentions](inventaire-conseils-mentions.md) expliquent les contenus conservés et les corrections factuelles.

Il ne s’agit pas encore d’une publication. Le statut `implemented` de la matrice ne signifie pas que les mentions, droits des médias, paramètres d’envoi et contrôles sur IONOS sont validés. La préproduction reste non indexable et protégée. La production génère un sitemap des 17 canoniques ; cette sortie reste bloquée tant que les prérequis réels ne sont pas satisfaits.

## Observations HTTP et métadonnées

Les lectures ci-dessous ont été effectuées sur les ressources publiques, sans modification du site. Les titres, descriptions et canoniques de chaque page sont consignés dans `matrice-migration.json`. Il s’agit d’un relevé ponctuel du HTML reçu, pas d’une validation éditoriale complète.

| Ressource | Résultat observé le 5 décembre 2026 | Conséquence |
|---|---|---|
| [Sitemap](https://www.jlm-chauffage.com/sitemap.xml) | HTTP 200 ; 17 URL. | Conserver ces 17 destinations. L’accueil est déclaré sans slash final dans le sitemap et avec slash dans sa canonique. |
| [Robots](https://www.jlm-chauffage.com/robots.txt) | HTTP 200 ; déclaration du sitemap ; `User-agent: *` ; aucun `Disallow`. | Vérifier les règles finales et les balises robots au lancement. L’absence de `Disallow` ne prouve pas seule l’indexabilité de chaque page. |
| 17 pages du sitemap | HTTP 200 ; une canonique propre à chaque page. | Les contrôles de la refonte doivent préserver ces destinations et tester le contenu réel. |
| [`/home`](https://www.jlm-chauffage.com/home) | HTTP 301, `Location: http://www.jlm-chauffage.com/`. En suivant cette redirection : HTTP 200 sur l’adresse HTTP ; canonique HTML `https://www.jlm-chauffage.com/`. | La règle du lot vise directement `https://www.jlm-chauffage.com/` en 301. Cette cible HTTPS est la règle prévue, **pas la valeur actuelle de l’en-tête Location**. Tester le résultat sur l’hébergement cible. |

Le fichier robots actuel contient également `Content-Signal: search=yes, ai-input=yes, ai-train=yes`. Cette directive est reproduite dans la matrice comme observation, sans en déduire une garantie de classement ou d’indexation. La politique de la nouvelle version doit être décidée explicitement.

### Contenu identifié des adresses `newpage*`

| Adresse à conserver | Sujet identifié par le titre et la description actuels |
|---|---|
| `/newpage` | Chauffage industriel et tertiaire : aérothermes, générateurs, rideaux d’air chaud. |
| `/newpage25da59e1` | Conseils sur le désembouage du chauffage. |
| `/newpageff6c84e2` | Bruit et acoustique des installations de chauffage et climatisation. |

Le corps des onze pages a ensuite été relu dans les inventaires complémentaires. `/notion-bruit-acoustique` reste un index des deux dossiers et `/newpageff6c84e2` le dossier acoustique ; ces destinations ne sont ni fusionnées ni renommées. Les documents et liens entrants utiles demeurent à contrôler avant la bascule.

## Règles de migration

1. Conserver les 17 chemins et fournir pour chacun une page HTML complète, avec un titre principal, un titre de document et une description propres, des liens fonctionnels et une canonique HTTPS cohérente.
2. Conserver les contenus et médias utiles ; corriger les informations obsolètes après vérification. Ni le faible nombre de clics ni une adresse peu élégante ne justifient seuls une suppression.
3. Pour `/home`, déployer la redirection permanente documentée vers la racine HTTPS. Pour toute autre redirection, exiger une source, une cible vérifiée, une décision explicite et un test. **Ne générer aucune redirection à partir d’une destination supposée.**
4. Les adresses inconnues doivent répondre avec un véritable HTTP 404. Une page de remplacement générique répondant 200 n’est pas une implémentation d’une page historique.
5. Préserver la vérification Search Console, les liens internes et les documents accessibles. Inventorier également les variantes de domaine et les ressources utiles avant la bascule.
6. Le sitemap de production doit couvrir les 17 pages conservées et les éventuelles nouvelles pages approuvées, toutes canoniques et indexables. Exclure `/home`, les erreurs, les formulaires techniques et les adresses de préproduction.

## Garde de publication

La construction locale des 17 pages de préproduction est disponible. **La commande destinée à produire ou publier la version de production doit échouer tant qu’un prérequis obligatoire manque.** Un simple booléen modifié à la main ne constitue pas une preuve suffisante.

Contrôles préalables attendus :

- La matrice comporte exactement les 17 routes historiques attendues, sans doublon ; aucune n’est encore `planned`.
- Chaque route a un fichier ou rendu réel, un contenu utile et finalisé, une réponse attendue 200 et des métadonnées cohérentes. Les contrôles doivent détecter une page manquante, un contenu provisoire et une redirection vers l’accueil utilisée pour masquer un manque.
- Les canoniques, titres, descriptions, liens et sitemap sont vérifiés sur l’artefact final. La production ne contient pas de blocage `noindex` involontaire ; la préproduction reste protégée.
- Le formulaire dispose de sa configuration serveur et de sa destination confirmée ; les validations, erreurs, protection antispam et transmission ont été testées. Aucune clé ni donnée privée n’est publiée.
- Les coordonnées, prestations, certifications, tarifs et contenus légaux sont confirmés ; les droits des médias sont établis.
- L’hébergement, le HTTPS, le domaine, la sauvegarde, le retour arrière et l’inventaire des paramètres de messagerie sont prêts.
- L’accès au système destinataire est disponible pour contrôler la réception effective immédiatement après la publication. Le protocole et les coordonnées de test sont préparés.

La preuve de réception du formulaire **en production** ne peut pas exister avant la publication : le garde vérifie que tous les moyens de l’obtenir sont prêts. Cette preuve est ensuite obligatoire pour clore la livraison, sans introduire une nouvelle demande d’autorisation ou un jalon entre publication et vérification.

## Recette immédiatement après publication

Enchaîner, dans la même intervention : affichage ordinateur/mobile sur le domaine réel ; contrôle des 17 routes, de `/home`, des canoniques, du sitemap, des liens et du HTTPS ; envoi depuis le formulaire public d’une demande `TEST REFONTE JLM — [date et référence]` ; contrôle de sa réception effective, de son contenu et de son horodatage dans la boîte ou le système prévu. Une confirmation à l’écran ou un simple accusé d’acceptation du service d’envoi ne suffit pas.

Vérifier ensuite le cas invalide, les erreurs, l’absence de faux succès et les autres critères de recette du cahier des charges. Conserver les preuves privées dans un emplacement approprié ; ne publier dans GitHub qu’un résumé sans coordonnées de test, secrets ni données de prospects. Si une vérification obligatoire échoue ou reste impossible, la livraison reste ouverte ; corriger puis retester, ou appliquer le retour arrière prévu si le service est indisponible ou les demandes perdues.

## Données restant à compléter

- Validation des informations commerciales et légales restantes, des droits des médias et des documents utiles avant bascule.
- Résultats des contrôles sur le nouvel hébergement et les variantes HTTP/HTTPS, avec et sans `www`.
- Configuration effective du formulaire, validation éditoriale et preuves de recette.
- Mesure des contacts et suivi Search Console après bascule, dans des périodes comparables et en tenant compte de la saisonnalité.

Le relevé public actuel ne remplace ni ces contrôles ni l’analyse des données privées Search Console. Les positions et volumes observés ne constituent pas une promesse de résultat après refonte.
