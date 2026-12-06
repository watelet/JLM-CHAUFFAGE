# État de la refonte JLM CHAUFFAGE

Mise à jour du 6 décembre 2026. **Les 17 pages historiques sont développées ; le nouveau site n’est pas publié.** Ce bilan public décrit le code et ses vérifications. Les renseignements de compte, preuves de messagerie et détails de l’hébergement sont conservés séparément dans le dossier privé du projet.

## Identité, contenus et acquis SEO

La refonte reprend la maquette approuvée, le logo, la palette bleu/orange, les photographies utiles et les coordonnées publiques de JLM. Les 17 chemins historiques sont conservés, y compris les trois `newpage*`. Les dossiers techniques restent distincts et reliés aux prestations correspondantes. Aucun chantier, avis, partenariat ou qualification fictif n’est ajouté.

Les titres, descriptions et canoniques sont propres à chaque page. Le sitemap prévu couvre les 17 canoniques. Les variantes slash et HTML sont redirigées vers les adresses historiques ; `/home` vise directement la racine HTTPS. Les adresses inconnues renvoient une vraie erreur 404.

Les mentions reprennent les tarifs du site existant confirmés par le commanditaire et une conservation des demandes de devis pendant un an. Cette durée déclarée n’active pas de suppression automatique dans la messagerie. Le commanditaire a désigné **CM2C comme médiateur de la consommation le 5 décembre 2026** : la désignation n’est plus en attente. Aucun contrat d’adhésion n’a été vérifié dans ce suivi ; cette confirmation ne valide pas l’ensemble des mentions légales. Les autres validations éditoriales et droits des médias restent ouverts.

## Corrections de finalisation

- Focus clavier bicolore lisible sur fonds clairs et foncés ; réserve de défilement pour la barre de contact mobile et la zone sûre.
- Navigation mobile disponible même si JavaScript ne charge pas ; le petit contrôleur externe initialise les interactions avant le contenu pour éviter le repli tardif et le décalage d’affichage. La politique CSP est conservée.
- Lien « Haut de page » du pied de page conservé sur la page courante ; logo d’en-tête relié à l’accueil.
- Après un résultat d’envoi incertain, contenu et identifiant de la demande sont figés. Le réessai transmet exactement la même tentative. Après succès, une nouvelle demande nécessite une action explicite.
- Message de 20 caractères minimum, avec validation identique côté navigateur et serveur ; erreurs associées aux champs et saisie conservée.
- Contrôle du véritable point d’entrée PHP avec transport capturé localement, et protocole Lighthouse de neuf mesures sur un runner GitHub, sans contacter le site public.

## Vérifications du développement

Le transport SMTP du commit `440def9` est validé hors réseau par **69 assertions métier, 37 assertions SMTP et 28 assertions HTTP**, avec Lighthouse réussi. Le correctif de permissions du paquet a également passé **28 tests Node locaux**. Ces contrôles ne prouvent pas une réception réelle. [Validation du formulaire](https://github.com/watelet/JLM-CHAUFFAGE/actions/runs/47703844199). Les autres résultats historiques ci-dessous conservent leur périmètre initial.

| Contrôle | Résultat observé |
|---|---|
| Tests Node | 25 scénarios réussis : pages, liens, métadonnées, garde de publication, paquet, états du formulaire et protocole de mesure. |
| Apache local | 62 contrôles réussis, dont les 17 routes, redirections, vraie 404 et refus d’accès aux fichiers privés. PHP non exécuté dans cette simulation Apache. |
| Affichage Chrome | 17 pages à 360, 390, 768 et 1 440 px : aucun débordement horizontal constaté. |
| Navigation clavier | Menu mobile ouvert au clavier ; Échap ferme le menu et restitue le focus au bouton. Le retour en haut depuis les mentions conserve leur adresse. |
| Formulaire dans Chrome | Erreur de contact manquant, puis refus HTTP 503 attendu dans la simulation locale du rendu final, saisie conservée et aucun faux succès. |
| PHP — résultat historique | 69 assertions métier et 25 assertions HTTP réussies pour `c1d1cd9` : point d’entrée réel, message MIME capturé localement, répétition sans doublon, erreurs et configuration privée. Ces contrôles n’ont envoyé aucun courriel réel et ne valident pas la version finale avec option SMTP. |
| Lighthouse mobile | Neuf passages terminés : médianes de 100/100 en performance, accessibilité et SEO sur accueil, climatisation et contact ; CLS nul, LCP médian entre 902 et 1 127 ms. Simulation locale GitHub, pas mesure de l’hébergement final. |

Le protocole Lighthouse mesure trois fois l’accueil, une page métier et le contact. Il retient les médianes de performance, accessibilité, SEO, LCP, CLS et TBT, avec les seuils du cahier des charges. Les [contrôles du code et du formulaire](https://github.com/watelet/JLM-CHAUFFAGE/actions/runs/47527692246) et les [mesures Lighthouse](https://github.com/watelet/JLM-CHAUFFAGE/actions/runs/47527692233) ont réussi sur le code `be44b9bdb2bc25311c2c53ba57ee9d03da8ea789`. Les rapports et leurs limites sont décrits dans [la vérification locale](verification-locale.md).

Le [rapport CI historique de `c1d1cd9`](https://github.com/watelet/JLM-CHAUFFAGE/actions/runs/47701400974) reste consultable pour la traçabilité ; il ne constitue pas la validation actuelle du formulaire ni de son expéditeur réel.

Ces résultats locaux ne remplacent ni les contrôles du véritable hébergement décrits ci-dessous, ni les vérifications de Firefox/Safari, d’un téléphone physique, d’un lecteur d’écran ou du clavier virtuel, qui restent à réaliser. Ils ne constituent pas une recette de production.

## Hébergement et réception des demandes

Le commanditaire a créé l’hébergement **Web Plus le 6 décembre 2026** ; son état actif a été confirmé. Un certificat **SSL Starter Wildcard inclus, propre à Web Plus**, a également été confirmé. Après les autorisations explicites du commanditaire, IONOS a accepté sa configuration pour `jlm-chauffage.com` et `*.jlm-chauffage.com`, puis sa réémission gratuite. Le certificat est indiqué comme **sécurisé et géré par IONOS**. Le HTTPS du sous-domaine de préproduction est maintenant vérifié, sans contournement de la validation du certificat.

Le paquet de préproduction intégrant CM2C a été chargé dans Web Plus aux formats TAR et ZIP. **L’extraction du ZIP est confirmée.** Les dossiers `public/` et `private/` sont séparés ; les fichiers HTML des 17 pages historiques, la page 404, les règles `.htaccess`, le fichier robots et les dossiers API et ressources sont visibles. La connexion du sous-domaine de préproduction au dossier `public/` est confirmée.

La protection HTTP Basic est installée et le commanditaire a chargé le fichier d’identifiants `.htpasswd`, hors de la racine publique. Les permissions `600` de ce fichier empêchaient sa lecture par Apache et provoquaient une erreur 500 ; le retour aux permissions `644` appliquées par défaut lors du chargement IONOS a rétabli l’authentification. La configuration privée `contact.php` reste hors de la racine publique, avec des permissions `600` ; l’envoi est désormais activé pour la préproduction. Les secrets et configurations actives restent hors du dépôt et des paquets.

**État actuel de l’expéditeur : le nom « JLM Chauffage » dans le courriel réellement reçu reste non résolu.** L’essai du transport natif avec un cinquième argument `-f` a été refusé par le relais (`111 / 4.3.0`) et abandonné. Le transport natif à quatre arguments a été restauré. Les réceptions de test relatées ci-dessous sont celles de la version précédemment testée ; elles ne valident pas une nouvelle identité d’expéditeur.

Une option SMTP avec **PHPMailer 7.4.1** est préparée, en conservant `info@jlm-chauffage.fr` comme destinataire et l’adresse du visiteur en `Reply-To`. **Son code est déployé sur la préproduction, mais le transport SMTP n’est pas encore activé.** La configuration privée conserve le transport natif. Après installation, les 17 pages répondent 200, identiques au build et non indexables ; l’accès sans identification retourne 401, les bibliothèques 403 et le point d’entrée GET 405. Les permissions publiques ont été corrigées à 644/755 après un refus Apache dû à un `.htaccess` initialement illisible. Le formulaire de création de la boîte dédiée `formulaire@jlm-chauffage.com` dans Web Plus est préparé ; la création attend le mot de passe choisi par l’utilisateur. Une réception réelle avec le nom attendu restera nécessaire après la configuration SMTP.

Les contrôles HTTP réels du 6 décembre ont donné les résultats suivants. Ils vérifient les réponses et le contenu reçu, **pas le rendu visuel dans le navigateur**.

| Contrôle sur l’hébergement | Résultat observé |
| --- | --- |
| HTTPS de préproduction | Certificat vérifié, sans contournement de sa validation. |
| Protection de préproduction | Réponse 401 Basic sans identifiants, avec directive `noindex`. |
| 17 routes historiques authentifiées | 17 réponses HTTP 200 ; corps identiques au build préparé ; `noindex` présent sur les 17 pages. |
| Point d’entrée PHP | GET refusé en 405 avec `Allow: POST`. Le panneau affiche PHP 8.5 ; le numéro de version exécuté n’a pas été mesuré indépendamment. |
| URL inconnues et privées testées | Réponse 404. |
| Ancien site public `www.jlm-chauffage.com` | Requête HEAD en HTTP 200 avec TLS vérifié après les opérations SSL. |

Le test du formulaire par client HTTPS a produit **422** pour une demande invalide, puis **200** pour une demande valide. La répétition du même identifiant de demande a répondu 200 avec la même référence ; la recherche dans la messagerie n’a trouvé aucun second message. Le courriel réel a été reçu dans le webmail à **21 h 36 le 6 décembre 2026** : destinataire `info@jlm-chauffage.fr`, acheminement par la redirection existante, adresse de réponse attendue, corps complet, accents et référence vérifiés. Le contrôle SPF est réussi. IONOS réécrit toutefois l’expéditeur vers une adresse technique du domaine `eu.hosting-webspace.io` : **l’identité de l’expéditeur reste à améliorer, sans blocage de réception constaté**. Les références et preuves détaillées restent dans le dossier privé.

Ces premiers essais par client HTTPS ont été complétés le même soir par des contrôles dans **Chrome, connecté à la préproduction HTTPS protégée** :

- Les 17 routes ont été ouvertes à **1 440 × 1 000 px**, puis à **360 × 800 px** : les 34 contrôles n’ont détecté aucun débordement horizontal ni aucune image chargée cassée. Chaque page contient un seul H1 et conserve `noindex`.
- Les captures ont été examinées pour l’accueil et le formulaire sur ordinateur et mobile, la page PAC et les conseils acoustiques sur ordinateur, ainsi que la climatisation, la médiation CM2C et le pied de page sur mobile.
- Le menu mobile s’ouvre et se ferme ; Échap le ferme et rend le focus au bouton. Il se ferme aussi après le lien « L’entreprise » et au passage à une largeur de 1 024 px. L’ancre CM2C et le retour `#haut` du logo de pied de page ont été vérifiés.
- Dans le formulaire, une saisie sans email ni téléphone affiche une erreur explicite et conserve les valeurs. Après ajout d’une adresse de réponse contrôlée, une **demande réelle a été envoyée depuis l’interface à 360 px de largeur**. Le résultat affiche une référence et reçoit le focus ; les champs sont en lecture seule, la liste et le bouton d’envoi sont désactivés, et « Faire une nouvelle demande » apparaît.

Le message issu de cette soumission dans Chrome a été **reçu dans le webmail à 21 h 46 le 6 décembre 2026**, à destination de `info@jlm-chauffage.fr`. L’adresse `Reply-To`, le corps et les accents correspondent à la saisie. L’expéditeur technique IONOS subsiste. Les références, coordonnées de test et preuves détaillées restent privées.

Le journal de l’onglet neuf utilisé pour la navigation ne signale aucune erreur. Après le succès du formulaire, son onglet contient toutefois **trois erreurs de canal de message fermé** (`listener… message channel closed`), dont l’origine n’est pas établie. La réception du test est confirmée, mais aucun bilan « zéro erreur » global n’est donc revendiqué.

Ces résultats valident les parcours testés sur la préproduction. Les dimensions mobiles sont **simulées dans Chrome** : elles ne remplacent pas un téléphone physique, son clavier virtuel, Firefox/Safari ou un lecteur d’écran. Aucun code, domaine ou réglage de messagerie n’a été modifié pendant cette série de contrôles. **La refonte n’est pas publiée sur le domaine public ; la recette immédiate après publication reste à effectuer.**

Le commanditaire a expressément autorisé les conditions du transfert interne du domaine `.com` vers Web Plus. La commande a été confirmée par IONOS, puis le rattachement à Web Plus a été constaté dans les informations actualisées du domaine. L’association à l’ancien site MyWebsite est conservée et l’accueil `https://www.jlm-chauffage.com/` a été rechargé avec succès après ce transfert. **Le transfert administratif est réalisé ; la refonte n’a pas remplacé le site public.** Aucune résiliation de MyWebsite n’a été effectuée.

Le domaine `.fr` reste dans Pack Email. La présence de ses adresses de messagerie et de ses enregistrements MX a été vérifiée, sans modification de ces services. La destination des demandes reste `info@jlm-chauffage.fr`. La continuité du site et de la messagerie devra être contrôlée lors de la future bascule publique.

Les essais antérieurs du formulaire du site actuel sont distincts du test du nouveau point d’entrée PHP décrit ci-dessus. Aucun de ces essais ne remplace la recette immédiate à effectuer après la future publication.

La réponse du conseiller IONOS transmise le 6 décembre 2026 confirme que l’ancien certificat dépend de MyWebsite Plus : son maintien après résiliation par un simple transfert vers Pack Email est écarté. Le certificat inclus dans Web Plus constitue une solution distincte, maintenant vérifiée en HTTPS sur la préproduction ; le contrôle sur la destination publique restera nécessaire lors de la bascule. Le courrier commercial et les détails de compte restent hors du dépôt public.

Le transfert administratif désormais effectué reste distinct du remplacement du site public. Terminer l’installation et les tests de préproduction avant ce remplacement. La bascule vers la refonte doit viser le dossier `public/` et être suivie immédiatement des contrôles d’affichage, d’envoi et de réception. La résiliation de MyWebsite constitue une opération distincte, avec sa propre date d’effet et les précautions de sauvegarde et de retour arrière.

## Préparation de la bascule

La propriété Search Console `https://www.jlm-chauffage.com/` affiche un propriétaire confirmé par **balise HTML**. La valeur déjà publique a été relevée dans l’en-tête du site actuel et reprise à l’identique dans `src/content/site-settings.json`. Le générateur l’échappe et l’insère dans l’en-tête commun ; un contrôle vérifie sa conservation sur les 17 routes, en préproduction et dans le rendu de production en mémoire. Aucun changement DNS ni ajout de propriétaire n’est nécessaire pour conserver cette méthode. La présence de la balise restera à vérifier sur le site effectivement publié.

Un ZIP limité aux **18 fichiers HTML — les 17 pages historiques et la page 404 —** a été chargé puis extrait avec succès dans le répertoire public de préproduction. Ce déploiement HTML n’a modifié ni `.htaccess`, ni configuration privée, ni ressources du site. Après ce déploiement, les **17 routes HTTPS répondent 200 avec un corps identique au build**. L’accueil ouvert dans le navigateur présente la valeur exacte de la balise Google, conserve `noindex` et sa canonique vers `https://www.jlm-chauffage.com/`. Ces contrôles ne remplacent pas ceux du domaine public après la future bascule.

Un relevé des enregistrements DNS consultés est conservé dans le dossier privé. L’association actuelle au projet MyWebsite et l’entrée permettant de le reconnecter sont identifiées. Une **sauvegarde interne MyWebsite avant refonte a été créée le 6 décembre 2026 à 22 h 14** ; elle est visible avec les commandes « Aperçu » et « Restaurer ». La sauvegarde automatique antérieure, le projet et le contrat sont conservés. **Aucune restauration ni republication n’a été effectuée ; le retour arrière reste non exercé.** Aucun export indépendant complet n’est disponible : la tentative de téléchargement HTTP a répondu 403.

Une configuration privée du formulaire de production a été préparée hors du dépôt, avec des permissions `600` et **l’envoi désactivé**. Elle n’autorise que les origines HTTPS `www.jlm-chauffage.com` et `jlm-chauffage.com` et garde `info@jlm-chauffage.fr` comme destinataire. La messagerie `.fr` n’a pas été modifiée. L’option SMTP reste à configurer et à activer après création de la boîte dédiée ; aucune correction effective du nom d’expéditeur ni réception depuis le futur site public n’est déclarée acquise.

## Conditions restant à satisfaire avant publication

1. Compléter les contrôles sur téléphone physique, clavier virtuel, Firefox/Safari et lecteur d’écran ; les 17 pages ont été contrôlées dans Chrome aux dimensions ordinateur et mobile décrites ci-dessus.
2. Terminer la création de la boîte dédiée, configurer et activer l’option SMTP, puis vérifier une réception réelle au nom de JLM Chauffage. Conserver l’accès à la messagerie pour le contrôle immédiat après bascule ; les tests antérieurs de préproduction ne valident pas ce nouveau transport.
3. Compléter les modalités de conservation, les autres validations des mentions légales et des contenus, ainsi que les droits des médias.
4. Finaliser les étapes concrètes du retour arrière à partir de la sauvegarde interne MyWebsite créée et de l’association de domaine identifiée. Le relevé DNS est conservé en privé et la balise Search Console existante est reprise dans le générateur ; préserver ces éléments et les paramètres de messagerie lors de la bascule.
5. Terminer les contrôles d’accessibilité, d’affichage et de performance sur la cible finale.
6. Après publication, enchaîner immédiatement affichage réel, envoi d’une demande de test et vérification de sa réception. **La livraison reste ouverte tant que ces résultats ne correspondent pas aux attendus.**

La garde de publication n’est pas levée par les tests locaux. Voir le [cahier des charges](cahier-des-charges-refonte.md), la [migration SEO](migration-seo.md), le [formulaire](formulaire-ionos.md) et la [préparation IONOS](preparation-ionos.md).
