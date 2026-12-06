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

| Contrôle | Résultat observé |
|---|---|
| Tests Node | 25 scénarios réussis : pages, liens, métadonnées, garde de publication, paquet, états du formulaire et protocole de mesure. |
| Apache local | 62 contrôles réussis, dont les 17 routes, redirections, vraie 404 et refus d’accès aux fichiers privés. PHP non exécuté dans cette simulation Apache. |
| Affichage Chrome | 17 pages à 360, 390, 768 et 1 440 px : aucun débordement horizontal constaté. |
| Navigation clavier | Menu mobile ouvert au clavier ; Échap ferme le menu et restitue le focus au bouton. Le retour en haut depuis les mentions conserve leur adresse. |
| Formulaire dans Chrome | Erreur de contact manquant, puis refus HTTP 503 attendu dans la simulation locale du rendu final, saisie conservée et aucun faux succès. |
| PHP | 61 assertions métier et 22 assertions HTTP réussies sur GitHub : point d’entrée réel, message MIME capturé localement, répétition sans doublon, erreurs et configuration privée. Ces contrôles automatisés n’ont envoyé aucun courriel réel ; le test distinct sur IONOS est décrit ci-dessous. |
| Lighthouse mobile | Neuf passages terminés : médianes de 100/100 en performance, accessibilité et SEO sur accueil, climatisation et contact ; CLS nul, LCP médian entre 902 et 1 127 ms. Simulation locale GitHub, pas mesure de l’hébergement final. |

Le protocole Lighthouse mesure trois fois l’accueil, une page métier et le contact. Il retient les médianes de performance, accessibilité, SEO, LCP, CLS et TBT, avec les seuils du cahier des charges. Les [contrôles du code et du formulaire](https://github.com/watelet/JLM-CHAUFFAGE/actions/runs/47527692246) et les [mesures Lighthouse](https://github.com/watelet/JLM-CHAUFFAGE/actions/runs/47527692233) ont réussi sur le code `be44b9bdb2bc25311c2c53ba57ee9d03da8ea789`. Les rapports et leurs limites sont décrits dans [la vérification locale](verification-locale.md).

Ces résultats locaux ne remplacent ni les contrôles du véritable hébergement décrits ci-dessous, ni les vérifications de Firefox/Safari, d’un téléphone physique, d’un lecteur d’écran ou du clavier virtuel, qui restent à réaliser. Ils ne constituent pas une recette de production.

## Hébergement et réception des demandes

Le commanditaire a créé l’hébergement **Web Plus le 6 décembre 2026** ; son état actif a été confirmé. Un certificat **SSL Starter Wildcard inclus, propre à Web Plus**, a également été confirmé. Après les autorisations explicites du commanditaire, IONOS a accepté sa configuration pour `jlm-chauffage.com` et `*.jlm-chauffage.com`, puis sa réémission gratuite. Le certificat est indiqué comme **sécurisé et géré par IONOS**. Le HTTPS du sous-domaine de préproduction est maintenant vérifié, sans contournement de la validation du certificat.

Le paquet de préproduction intégrant CM2C a été chargé dans Web Plus aux formats TAR et ZIP. **L’extraction du ZIP est confirmée.** Les dossiers `public/` et `private/` sont séparés ; les fichiers HTML des 17 pages historiques, la page 404, les règles `.htaccess`, le fichier robots et les dossiers API et ressources sont visibles. La connexion du sous-domaine de préproduction au dossier `public/` est confirmée.

La protection HTTP Basic est installée et le commanditaire a chargé le fichier d’identifiants `.htpasswd`, hors de la racine publique. Les permissions `600` de ce fichier empêchaient sa lecture par Apache et provoquaient une erreur 500 ; le retour aux permissions `644` appliquées par défaut lors du chargement IONOS a rétabli l’authentification. La configuration privée `contact.php` reste hors de la racine publique, avec des permissions `600` ; l’envoi est désormais activé pour la préproduction. Les secrets et configurations actives restent hors du dépôt et des paquets.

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

## Conditions restant à satisfaire avant publication

1. Compléter les contrôles sur téléphone physique, clavier virtuel, Firefox/Safari et lecteur d’écran ; les 17 pages ont été contrôlées dans Chrome aux dimensions ordinateur et mobile décrites ci-dessus.
2. Améliorer l’identité de l’expéditeur IONOS et conserver l’accès à la messagerie pour le contrôle immédiat après bascule. Le parcours du formulaire dans Chrome et sa réception réelle sont vérifiés en préproduction.
3. Compléter les modalités de conservation, les autres validations des mentions légales et des contenus, ainsi que les droits des médias.
4. Préserver la vérification Search Console et les paramètres de messagerie ; préparer la sauvegarde et le retour arrière.
5. Terminer les contrôles d’accessibilité, d’affichage et de performance sur la cible finale.
6. Après publication, enchaîner immédiatement affichage réel, envoi d’une demande de test et vérification de sa réception. **La livraison reste ouverte tant que ces résultats ne correspondent pas aux attendus.**

La garde de publication n’est pas levée par les tests locaux. Voir le [cahier des charges](cahier-des-charges-refonte.md), la [migration SEO](migration-seo.md), le [formulaire](formulaire-ionos.md) et la [préparation IONOS](preparation-ionos.md).
