# État de la refonte et préparation IONOS

5 décembre 2026. La maquette approuvée sert de base aux **17 pages historiques désormais développées**. Ce bilan décrit un développement et une préparation d’hébergement ; il ne valide pas la publication du site.

## Pages et identité

Les onze pages ajoutées concernent le fioul, le traitement d’air, les réseaux incendie, le traitement de l’eau, les poêles à gaz, le chauffage industriel, le désembouage, l’index technique, l’acoustique, les partenaires et les mentions légales. Toutes conservent leur chemin, y compris les trois `newpage*`. Les dossiers techniques restent distincts et les liens les relient aux prestations utiles.

Le logo, la palette bleu/orange, les coordonnées et le vocabulaire de JLM sont conservés. Les nouvelles pages utilisent un sommaire accessible, des sections lisibles et un accès au devis. Les photos du premier lot restent utilisées sur les pages correspondantes ; aucun chantier ou partenariat fictif n’est ajouté. Les anciennes affirmations non étayées sur le rendement, les effets sanitaires et les qualifications sont remplacées par des critères d’étude sourcés.

Le commanditaire a confirmé la conservation des devis pendant **un an** et l’actualité des tarifs présents sur le site existant. Les mentions reprennent les montants HT/TTC et conditions publiés, sans calcul de TVA supplémentaire. Aucun médiateur n’est encore désigné : ses coordonnées restent à compléter avant publication. La durée déclarée n’a pas activé de suppression automatique dans la messagerie.

## Vérifications réalisées

- 14 scénarios Node réussis : 17 routes, titres/descriptions distincts, canoniques, liens, ancres, accès depuis l’accueil, médias, redirections, vraie 404, garde de publication et paquet IONOS.
- 62 contrôles sur Apache 2.4.67 local : les 17 pages répondent 200, les variantes slash/HTML convergent en 301, `/home` vise directement la racine HTTPS en production, les fichiers privés et le paquet verrouillé refusent l’accès. Aucun PHP exécuté par cette simulation Apache ; aucune redirection de test suivie vers le domaine réel.
- Chrome : contrôle des onze pages à 390 et 1440 px, sans débordement constaté. Contrôle du menu mobile, du sommaire des mentions et de l’accès au contact. Les logos du pied de page chargent à l’approche du bas de page.
- Le formulaire PHP reste celui vérifié au premier lot (58 assertions avec transport fictif). La suite GitHub Actions contrôle à nouveau sa syntaxe et ses tests à chaque mise à jour.
- Le rendu de production et son sitemap de 17 canoniques sont vérifiés en mémoire ; aucune validation d’exploitation n’est forcée pour fabriquer une version publiable.

Les rapports locaux restent sous `.local/`, hors dépôt. Les objectifs Lighthouse et l’accessibilité complète sur la cible finale restent à mesurer conformément au cahier des charges. Aucun email réel envoyé et aucune réception en production vérifiée dans ce lot.

## Préparation IONOS effectuée

L’espace Web séparé du compte annonce 50 Mo, dont environ 3 Mo utilisés, et un accès SFTP existant. Le nouveau sous-domaine de préproduction est configuré en PHP 8.5 dans IONOS ; son exécution réelle reste à vérifier après activation HTTPS et de l’accès protégé. Les versions des domaines existants n’ont pas été modifiées. Le site public reste sur MyWebsite Plus, qui constitue un environnement distinct.

Un dossier isolé `jlm-refonte-preproduction` a été créé via WebTransfert. Il contient une règle `Require all denied` et l’absence de listage. Un contrôle HTTP sur l’adresse technique a confirmé un refus 403. Les dossiers et fichiers préexistants n’ont pas été remplacés.

Le paquet reproductible décrit dans [préparation IONOS](preparation-ionos.md) sépare les fichiers publics et privés, fournit un manifeste SHA-256 et refuse tout accès par défaut. Il n’embarque ni mot de passe ni configuration de messagerie active. Le transfert a été vérifié dans WebTransfert : 21 fichiers à la racine `public/`, 10 ressources dans `public/assets/`, 2 fichiers de traitement dans `public/api/`, et 2 fichiers d’exemple/protection dans `private/`. Le manifeste, les instructions, l’archive et son empreinte sont déposés dans le dossier parent protégé. Les pages ont ensuite été actualisées avec le bandeau neutre « Version de travail · Site de test non publié », vérifié sur les 17 pages ; les 14 tests Node restent réussis. La version installée correspond au paquet `ionos-preproduction-f82eaec190458c47.tar` (437 Kio ; 408 123 octets de fichiers publics), SHA-256 `f82eaec190458c47c1e04b63ca5c11077c9f65443c7fd8a63d152c613bd2dca7`.

Une configuration réelle `private/contact.php` a été créée séparément et transférée, sans entrer dans GitHub ni dans le paquet. Elle définit `info@jlm-chauffage.fr` comme destination et expéditeur, le domaine `.fr` appartenant au contrat Web ; elle n’autorise que l’origine HTTPS de préproduction. Son secret anti-abus n’a pas été affiché. Les permissions vérifiées sont `0600` pour ce fichier et `0700` pour son dossier. Son accès par l’adresse technique reste refusé en HTTP 403. Aucun mot de passe de préproduction n’a encore été créé.

Le nouveau sous-domaine `preprod.jlm-chauffage.fr` a été créé et connecté uniquement à `jlm-refonte-preproduction/public`. IONOS confirme le raccordement. Les 17 enregistrements existants du domaine principal, dont les MX, SPF et DKIM, ont été comparés avant/après et sont inchangés. La configuration privée reste hors de la racine du sous-domaine. Les accès HTTP à la préproduction et à la configuration privée restent refusés (403) ; aucune page n’est ouverte aux visiteurs.

La destination `info@jlm-chauffage.fr` est une redirection email existante, vérifiée dans IONOS. Ses destinataires ont été relevés en privé pour la recette ; aucun réglage de messagerie n’a été modifié. La session d’administration IONOS ne donne pas accès au contenu des boîtes : une connexion au webmail destinataire est encore nécessaire. Aucun test réel n’a été envoyé et aucune réception n’est déclarée acquise.

### HTTPS et rattachement : points non résolus

Le domaine email préexistant n’a pas été réutilisé. Le nouveau sous-domaine de test ne fournit pas encore de session TLS valide (échec de connexion HTTPS au contrôle, sans contournement). L’adresse technique permet seulement de vérifier le refus d’accès ; elle ne constitue pas une préproduction HTTPS validée.

Le compte possède un certificat **SSL Starter Wildcard pour `*.jlm-chauffage.com`**, actuellement sécurisé et lié au domaine du site existant. Pour les sous-domaines `.com`, l’interface confirme l’absence d’espace Web dans leur contrat et propose un transfert de domaine ; cette opération n’a pas été effectuée. Le certificat existant n’a été ni réaffecté, ni révoqué, ni réémis.

Après filtrage sur le contrat cible Pack Email, l’interface SSL n’affiche aucun certificat disponible et propose un achat. L’offre SSL Starter Wildcard consultée le 5 décembre 2026 est de **85 € HT/an, soit 102 € TTC/an, avec engagement minimal de douze mois**, sans options supplémentaires. Une autorisation explicite de cette dépense a été demandée ; aucune commande ni acceptation des conditions de vente n’a été effectuée à ce stade. Une éventuelle autre offre accordée par IONOS reste à qualifier, sans supposer qu’elle existe.

## Avant une publication

1. Établir la cible de préproduction HTTPS, PHP compatible et accès protégé ; vérifier les règles sur IONOS.
2. Vérifier l’exécution du formulaire configuré, puis contrôler une réception réelle dans la boîte prévue ; préparer l’accès de contrôle pour la bascule.
3. Compléter le médiateur et les modalités de conservation/traitement qui restent non précisées dans l’inventaire des mentions ; valider les droits des médias et l’offre.
4. Préserver la vérification Search Console, préparer la sauvegarde et le retour arrière, terminer les mesures de performance et les contrôles d’accessibilité.
5. Après la publication effective, enchaîner immédiatement l’affichage réel, l’envoi de données de test et la vérification de leur réception. La recette restera ouverte tant que ces résultats ne correspondent pas aux attendus.
