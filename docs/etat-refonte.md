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

Les rapports locaux restent sous `.local/`, hors dépôt. Les objectifs Lighthouse et l’accessibilité complète sur la cible finale restent à mesurer conformément au cahier des charges. Aucun email réel n’a encore été envoyé par le nouveau formulaire PHP et aucune réception de la refonte en production n’est vérifiée. Le test séparé du site actuel est décrit ci-dessous.

## Préparation IONOS effectuée

L’espace Web séparé du compte annonce 50 Mo, dont environ 3 Mo utilisés, et un accès SFTP existant. Le nouveau sous-domaine de préproduction est configuré en PHP 8.5 dans IONOS ; son exécution réelle reste à vérifier après activation HTTPS et de l’accès protégé. Les versions des domaines existants n’ont pas été modifiées. Le site public reste sur MyWebsite Plus, qui constitue un environnement distinct.

Un dossier isolé `jlm-refonte-preproduction` a été créé via WebTransfert. Il contient une règle `Require all denied` et l’absence de listage. Un contrôle HTTP sur l’adresse technique a confirmé un refus 403. Les dossiers et fichiers préexistants n’ont pas été remplacés.

Le paquet reproductible décrit dans [préparation IONOS](preparation-ionos.md) sépare les fichiers publics et privés, fournit un manifeste SHA-256 et refuse tout accès par défaut. Il n’embarque ni mot de passe ni configuration de messagerie active. Le transfert a été vérifié dans WebTransfert : 21 fichiers à la racine `public/`, 10 ressources dans `public/assets/`, 2 fichiers de traitement dans `public/api/`, et 2 fichiers d’exemple/protection dans `private/`. Le manifeste, les instructions, l’archive et son empreinte sont déposés dans le dossier parent protégé. Les pages ont ensuite été actualisées avec le bandeau neutre « Version de travail · Site de test non publié », vérifié sur les 17 pages ; les 14 tests Node restent réussis. La version installée correspond au paquet `ionos-preproduction-f82eaec190458c47.tar` (437 Kio ; 408 123 octets de fichiers publics), SHA-256 `f82eaec190458c47c1e04b63ca5c11077c9f65443c7fd8a63d152c613bd2dca7`.

Une configuration réelle `private/contact.php` a été créée séparément et transférée, sans entrer dans GitHub ni dans le paquet. Elle définit `info@jlm-chauffage.fr` comme destination et expéditeur, le domaine `.fr` appartenant au contrat Web ; elle n’autorise que l’origine HTTPS de préproduction. Son secret anti-abus n’a pas été affiché. Les permissions vérifiées sont `0600` pour ce fichier et `0700` pour son dossier. Son accès par l’adresse technique reste refusé en HTTP 403. Aucun mot de passe de préproduction n’a encore été créé.

Le nouveau sous-domaine `preprod.jlm-chauffage.fr` a été créé et connecté uniquement à `jlm-refonte-preproduction/public`. IONOS confirme le raccordement. Les 17 enregistrements existants du domaine principal, dont les MX, SPF et DKIM, ont été comparés avant/après et sont inchangés. La configuration privée reste hors de la racine du sous-domaine. Les accès HTTP à la préproduction et à la configuration privée restent refusés (403) ; aucune page n’est ouverte aux visiteurs.

La destination `info@jlm-chauffage.fr` est une redirection email existante, vérifiée dans IONOS. Aucun réglage de messagerie n’a été modifié. Le commanditaire s’est connecté au webmail destinataire, puis a autorisé le contrôle reCAPTCHA et l’envoi du test le 5 décembre 2026.

### Test du formulaire actuel

Le message `JLM-TEST-20261205-RECEPTION-01` a été soumis une seule fois depuis la page `/contact` du site MyWebsite actuellement public. Le site a affiché sa confirmation d’envoi. Le courriel correspondant a été ouvert dans la boîte de réception à **13 h 58 le 5 décembre 2026** : identité de test, adresse, consentement et texte attendu sont présents. L’expéditeur est `no-reply@website-editor.net`, le destinataire affiché est `contact@jlm-chauffage.fr` et l’adresse de réponse est `info@jlm-chauffage.fr` (adresse saisie pour cet essai).

Ce résultat valide le circuit du **formulaire actuel vers contact**, et ne démontre ni une livraison à `info@jlm-chauffage.fr`, ni l’exécution du nouveau formulaire PHP.

### Test séparé de l’adresse info

Un second message technique, référencé `JLM-TEST-20261205-INFO-02`, a été adressé à `info@jlm-chauffage.fr` depuis le webmail. Il a été retrouvé puis ouvert dans la **boîte de réception de contact à 14 h 01 le 5 décembre 2026**, avec `info@jlm-chauffage.fr` comme destinataire affiché et le contenu de test attendu. Cette réception vérifie l’acheminement de l’adresse info vers cette boîte dans le cadre d’un envoi depuis IONOS ; la livraison vers les autres destinataires de la redirection n’a pas été contrôlée.

Ces deux essais sont distincts. Ils ne constituent pas une recette du nouveau formulaire PHP. La recette de la refonte reste ouverte jusqu’à son test réel sur l’hébergement sécurisé puis immédiatement après publication.

### HTTPS et rattachement : points non résolus

Le domaine email préexistant n’a pas été réutilisé. Le nouveau sous-domaine de test ne fournit pas encore de session TLS valide (échec de connexion HTTPS au contrôle, sans contournement). L’adresse technique permet seulement de vérifier le refus d’accès ; elle ne constitue pas une préproduction HTTPS validée.

Le compte possède un certificat **SSL Starter Wildcard pour `*.jlm-chauffage.com`**, actuellement sécurisé et lié au domaine du site existant. Pour les sous-domaines `.com`, l’interface confirme l’absence d’espace Web dans leur contrat et propose un transfert de domaine ; cette opération n’a pas été effectuée. Le certificat existant n’a été ni réaffecté, ni révoqué, ni réémis.

Après filtrage sur le contrat cible Pack Email, l’interface SSL n’affiche aucun certificat disponible et propose un achat. L’offre SSL Starter Wildcard consultée le 5 décembre 2026 est de **85 € HT/an, soit 102 € TTC/an, avec engagement minimal de douze mois**, sans options supplémentaires. **Le commanditaire a refusé cette dépense et demandé une alternative gratuite.** Aucune commande ni acceptation des conditions de vente n’a été effectuée.

### Recherche d’une solution gratuite

- **Let’s Encrypt sur l’espace actuel : non validé.** Obtenir un certificat gratuit ne permet pas de l’installer si l’hébergement ne donne pas accès à la configuration TLS. IONOS indique que les certificats autogérés ne sont pas utilisables avec ses contrats Hébergement ; aucune fonction d’import n’a été trouvée sur le Pack Email. La documentation ACME IONOS vise les produits Serveur. [Limite des certificats autogérés](https://www.ionos.fr/assistance/certificats-ssl/avant-linstallation/que-sont-les-certificats-ssl-geres-par-vous-meme/)
- **Adresse technique : échec réel HTTPS**, avant toute réponse HTTP, avec validation normale du certificat et sans contournement. Elle ne constitue pas une solution HTTPS utilisable. La mention historique d’un proxy SSL dans les journaux IONOS ne démontre ni sa disponibilité actuelle ni sa gratuité sur ce contrat.
- **Droit SSL inclus : non confirmé par IONOS.** Sur autorisation du commanditaire, la demande a été envoyée à l’assistant IONOS le 5 décembre 2026 : activation HTTPS gratuite sur l’espace existant, sans achat, transfert de domaine, changement de contrat, réaffectation du certificat `.com`, modification de MyWebsite ou de la messagerie. L’assistant a reconnu ne pas pouvoir vérifier précisément le contrat. La relance pour obtenir un conseiller humain ou un dossier n’a fourni qu’un contact téléphonique. Aucune référence de dossier, activation ou gratuité n’est confirmée. L’offre payante suggérée dans la réponse n’a pas été suivie.
- **Netlify Free : alternative techniquement crédible, non choisie ni déployée.** Usage professionnel permis, HTTPS sur une adresse `netlify.app` et certificat automatique sur domaine personnalisé, avec domaine et emails pouvant rester chez IONOS. Il faudrait adapter le formulaire PHP à Netlify Forms et modifier les règles de routage pour cet hébergeur. La préproduction privée par connexion du propriétaire est proposée sur Free ; les nouveaux sites publics Free affichent un badge Netlify. [Usage professionnel](https://www.netlify.com/solutions/web-applications/), [HTTPS](https://docs.netlify.com/manage/domains/secure-domains-with-https/https-ssl/), [visibilité privée](https://docs.netlify.com/manage/security/secure-access-to-sites/project-visibility/), [badge](https://docs.netlify.com/manage/projects/powered-by-netlify-badge/)

Le plan Netlify Free actuel prévoit 300 crédits mensuels avec plafond strict et suspension en cas d’épuisement, sans recharge automatique ; les formulaires sont annoncés gratuits et illimités sur les plans à crédits. La notification vers l’adresse JLM requiert un destinataire membre de l’équipe ou une confirmation email, dont la disponibilité doit être contrôlée dans le compte. Les demandes seraient également stockées chez Netlify : l’information de confidentialité et la suppression au bout d’un an devraient être adaptées. Les garanties anti-doublons du PHP actuel ne seraient pas transférées automatiquement. [Tarification](https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/credit-based-pricing-plans/), [limites](https://docs.netlify.com/manage/accounts-and-billing/billing/resume-paused-projects/), [notifications](https://docs.netlify.com/manage/forms/notifications/)

Le commanditaire a choisi de solliciter **IONOS pour une activation gratuite**. La réponse de son assistant exige désormais une vérification par un conseiller humain ; le seul canal présenté dans l’espace connecté est le téléphone. Netlify n’a pas été choisi. Aucun nouveau fournisseur, certificat, compte ou abonnement n’a été activé. Les protections de la préproduction IONOS restent en place.

## Avant une publication

1. Établir la cible de préproduction HTTPS, PHP compatible et accès protégé ; vérifier les règles sur IONOS.
2. Vérifier l’exécution du formulaire configuré, puis contrôler une réception réelle dans la boîte prévue ; préparer l’accès de contrôle pour la bascule.
3. Compléter le médiateur et les modalités de conservation/traitement qui restent non précisées dans l’inventaire des mentions ; valider les droits des médias et l’offre.
4. Préserver la vérification Search Console, préparer la sauvegarde et le retour arrière, terminer les mesures de performance et les contrôles d’accessibilité.
5. Après la publication effective, enchaîner immédiatement l’affichage réel, l’envoi de données de test et la vérification de leur réception. La recette restera ouverte tant que ces résultats ne correspondent pas aux attendus.
