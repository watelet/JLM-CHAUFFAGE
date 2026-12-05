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

L’espace Web séparé du compte annonce 50 Mo, dont 2 Mo utilisés, et un accès SFTP existant. PHP 8.3 est associé à un domaine ; l’adresse technique affiche encore PHP 7.4. Le site public reste sur MyWebsite Plus, qui constitue un environnement distinct.

Un dossier isolé `jlm-refonte-preproduction` a été créé via WebTransfert. Il contient une règle `Require all denied` et l’absence de listage. Un contrôle HTTP sur l’adresse technique a confirmé un refus 403. Les dossiers et fichiers préexistants n’ont pas été remplacés.

Le paquet reproductible décrit dans [préparation IONOS](preparation-ionos.md) sépare les fichiers publics et privés, fournit un manifeste SHA-256 et refuse tout accès par défaut. Il n’embarque ni mot de passe ni configuration de messagerie active. Le transfert a été vérifié dans WebTransfert : 21 fichiers à la racine `public/`, 10 ressources dans `public/assets/`, 2 fichiers de traitement dans `public/api/`, et 2 fichiers d’exemple/protection dans `private/`. Le manifeste, les instructions, l’archive et son empreinte sont déposés dans le dossier parent protégé. Les fichiers installés correspondent au paquet `ionos-preproduction-ac72e258a16a10c0.tar` (437,5 Kio ; 408 501 octets de fichiers publics), SHA-256 `ac72e258a16a10c0d48ee6f4201f4e0dee5dcca513cdbde25cd076d5fb4103aa`.

La configuration active `private/contact.php` n’existe pas et aucun mot de passe n’a été créé. Les fichiers installés ne sont pas un site ouvert au public : accès refusé par défaut, pas de sous-domaine raccordé ni de certificat validé sur cette cible. Le fichier privé reste en dehors du futur document root `public/`, mais son isolation devra également être contrôlée sur les autres domaines attachés à l’espace.

### HTTPS et rattachement : points non résolus

Le domaine lié à l’espace email répond avec un certificat ne correspondant pas à son nom ; la lecture HTTPS a donc été arrêtée, sans contournement. Sa réponse HTTP ne correspond pas au dossier de test. L’adresse technique permet seulement de vérifier le refus d’accès ; elle ne constitue pas une préproduction HTTPS validée.

Le compte possède un certificat **SSL Starter Wildcard pour `*.jlm-chauffage.com`**, actuellement sécurisé et lié au domaine du site existant. Sa couverture nominale des sous-domaines ne prouve pas son installation sur l’espace du contrat email. Aucune réaffectation, révocation, réémission, modification DNS ou achat n’a été réalisé. Il faut qualifier le rattachement d’un sous-domaine de test à l’espace cible et son certificat sans perturber le site actuel. Ne pas déduire qu’un nouvel achat est nécessaire à partir du seul quota SSL affiché.

## Avant une publication

1. Établir la cible de préproduction HTTPS, PHP compatible et accès protégé ; vérifier les règles sur IONOS.
2. Configurer séparément le formulaire, puis contrôler une réception réelle dans la boîte prévue ; préparer l’accès de contrôle pour la bascule.
3. Compléter le médiateur et les modalités de conservation/traitement qui restent non précisées dans l’inventaire des mentions ; valider les droits des médias et l’offre.
4. Préserver la vérification Search Console, préparer la sauvegarde et le retour arrière, terminer les mesures de performance et les contrôles d’accessibilité.
5. Après la publication effective, enchaîner immédiatement l’affichage réel, l’envoi de données de test et la vérification de leur réception. La recette restera ouverte tant que ces résultats ne correspondent pas aux attendus.
