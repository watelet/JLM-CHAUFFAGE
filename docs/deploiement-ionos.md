# Déploiement IONOS — préparation, préproduction et bascule

## Publication et validation actuelles

Le site a été publié sur https://www.jlm-chauffage.com/ le **6 décembre 2026 à 22 h 45**, après autorisation explicite. La recette immédiate est réussie : 17 pages HTTPS200 identiques au build, 34 contrôles d’affichage dans Chrome (ordinateur/mobile), 46 contrôles HTTP conformes et un devis public reçu à **22 h 46** au nom de JLM Chauffage. Les DNS et services de messagerie `.fr` sont inchangés. L’ancien MyWebsite et sa sauvegarde sont conservés, sans résiliation. Voir le [bilan actuel](etat-refonte.md).

Les sections suivantes conservent le protocole de déploiement et les observations des étapes préparatoires. Leurs mentions de travaux avant publication décrivent l’état historique ; la validation actuelle est celle ci-dessus.

Version du 6 décembre 2026. Ce document prépare le déploiement ; **aucune publication du premier lot n’est autorisée par son seul succès de construction**. Voir le [cahier des charges](cahier-des-charges-refonte.md), la [matrice](matrice-migration.json) et les [règles de migration SEO](migration-seo.md).

## 1. Qualifier l’offre disponible

La cible technique du nouveau code est un **espace Web Linux exécutant PHP 8.2 au minimum**, avec transfert sécurisé et prise en charge des règles `.htaccess`. Retenir une version PHP encore maintenue, compatible avec le code et effectivement proposée par l’offre au moment du déploiement. La version minimale du projet n’est pas une recommandation de rester sur une version proche de sa fin de maintenance. IONOS documente la sélection de version par domaine pour ses offres Linux ; un changement doit être testé sur la cible avant la bascule. [Gestion de PHP chez IONOS](https://www.ionos.fr/assistance/hebergement/gerer-la-version-php-dans-le-espace-client/afficher-ou-changer-la-version-de-php/)

L’ancien site utilise MyWebsite Plus. IONOS précise que les sites MyWebsite n’offrent pas d’accès FTP : le déploiement de ce code PHP ne consiste donc pas à envoyer `dist/` dans l’éditeur MyWebsite. Le commanditaire a créé un hébergement **Web Plus le 6 décembre 2026** ; son état actif est confirmé. Ses fonctions nécessaires au projet restent à contrôler sur la cible. [Transferts et limites MyWebsite](https://www.ionos.fr/assistance/hebergement/configurer-et-gerer-lacces-ftp/transferer-des-fichiers-en-toute-securite-avec-ftpsftp/)

**Actualisation du 6 décembre 2026 :** la piste d’un maintien du certificat MyWebsite par transfert vers Pack Email après résiliation est écartée. Un **SSL Starter Wildcard inclus, propre à Web Plus**, est confirmé. Après les autorisations explicites du commanditaire, IONOS a accepté sa configuration pour `jlm-chauffage.com` et `*.jlm-chauffage.com`, puis sa réémission gratuite. Il est indiqué comme **sécurisé et géré par IONOS**. Le HTTPS du sous-domaine de préproduction fonctionne désormais et a été vérifié sans contournement de la validation du certificat. L’architecture statique avec traitement PHP reste indépendante de l’éditeur MyWebsite : les fichiers du nouveau site ont été extraits sur Web Plus, sans transfert automatique de l’ancien.

Le commanditaire a expressément autorisé les conditions du transfert interne du `.com` vers Web Plus. IONOS a confirmé la commande et le nouveau rattachement a été constaté dans les informations actualisées du domaine. L’association MyWebsite est conservée. Ce transfert administratif ne constitue pas la publication de la refonte. La destination de préproduction vers `public/`, son HTTPS et les parcours testés dans Chrome sont confirmés ; les limites de ces contrôles et les prérequis restant à satisfaire sont décrits ci-dessous. Un certificat pour le `.com` ne couvre pas le `.fr`. La résiliation de MyWebsite et sa date d’effet se traitent séparément.

Le panneau de gestion affiche PHP 8.5 pour le sous-domaine de préproduction. L’exécution réelle du point d’entrée PHP et la réception de messages de test, dont une soumission depuis l’interface dans Chrome, sont désormais constatées ; le numéro de version exécuté n’a pas été mesuré indépendamment du panneau.

Vérifier sur l’espace retenu, sans modifier les services existants :

- le volume disponible par rapport au poids réel de `dist/`, les quotas de fichiers et les limites d’exécution ;
- la version PHP sur la future cible, les extensions utilisées par le formulaire et les possibilités d’envoi ;
- la compatibilité des règles `.htaccess`, des URL sans extension et du vrai statut 404 ;
- la possibilité de placer la configuration et les données de fonctionnement hors de la racine publique ;
- la disponibilité d’un HTTPS valide et d’une destination de préproduction distincte ;
- la possibilité de servir le domaine final, les modalités de sauvegarde et le retour arrière.

Le site public utilise le `.com`, tandis que la réception des devis doit rester à `info@jlm-chauffage.fr`. Le `.fr` reste dans Pack Email ; ses adresses de messagerie et ses enregistrements MX sont présents et n’ont pas été modifiés. Préserver ses boîtes, ses redirections et ses DNS lors de la suite des opérations. Pour `mail()`, configurer un expéditeur appartenant au contrat Web qui exécute PHP ; ne pas recopier automatiquement l’ancien expéditeur si son domaine reste dans un autre contrat. Voir la [règle d’expédition IONOS](https://www.ionos.fr/assistance/hebergement/aucun-envoi-de-mails-avec-une-adresse-dexpediteur-differente/) et le [guide du formulaire](formulaire-ionos.md).

La [documentation du transfert interne](https://www.ionos.fr/assistance/domaines/transferer-un-domaine-au-sein-de-11-ionos/transferer-un-domaine-vers-un-autre-contrat-11-ionos-meme-numero-client/) décrit ses incidences sur l’utilisation du domaine et les adresses email liées. Le transfert du `.com` étant désormais réalisé, maintenir l’association MyWebsite pendant la préparation de la refonte et ne pas transférer le `.fr` par simple conséquence du changement du site. Terminer et tester la préproduction avant de remplacer le site public, puis basculer vers `public/` et enchaîner les contrôles immédiats ci-dessous. Préparer la sauvegarde et le retour arrière avant ces opérations. Le transfert ne résilie pas l’ancien contrat ; aucune résiliation de MyWebsite n’a été effectuée.

Ne pas publier dans GitHub les identifiants de contrat, serveurs ou comptes SFTP, captures privées du compte, mots de passe, clés, détails de facturation ou données de formulaires. Web Plus a été créé par le commanditaire et le transfert interne du domaine a été exécuté après son autorisation explicite. L’accueil existant de `www.jlm-chauffage.com` a été rechargé avec succès en HTTPS après ce transfert. La continuité du service et de la messagerie devra être contrôlée lors de la future bascule. Voir le [bilan d’activation](etat-refonte.md) pour les résultats et les points encore ouverts.

## 2. Construire et vérifier localement

Depuis la racine du dépôt :

```bash
node scripts/build.mjs
node scripts/preview.mjs
```

Le premier appel construit le lot dans `dist/`. Le second sert la prévisualisation locale selon l’adresse indiquée par le script. Arrêter la prévisualisation quand elle n’est plus nécessaire. Le succès de cette prévisualisation ne valide pas l’exécution PHP de l’hébergement.

Exécuter les contrôles du projet :

```bash
node --test
php tests/contact.php
```

Vérifier également le formulaire et les règles HTTP sur un environnement représentatif de la cible Linux/PHP. Ne pas traiter des tests unitaires ou un serveur de prévisualisation comme la preuve d’une réception réelle en production.

La construction destinée à la production est distincte :

```bash
node scripts/build.mjs --production
```

Elle doit rester bloquée tant que les **17 routes historiques** ne sont pas complètes et que les autres prérequis obligatoires ne sont pas satisfaits. Les 17 routes sont maintenant implémentées ; les validations éditoriales et d’exploitation restent nécessaires. `config/release.json` consigne les validations sans contenir de secrets ; cocher une case ne remplace ni les contrôles automatiques ni l’examen des preuves. Ne pas contourner le garde en chargeant la sortie d’une construction de préproduction sur le domaine public.

## 3. Séparer fichiers publics et configuration privée

**N’envoyer dans la racine publique que le contenu de `dist/`**, y compris les fichiers cachés produits et nécessaires, notamment `.htaccess`. Ne pas envoyer l’ensemble du dépôt, `.git`, `node_modules`, `config/`, `docs/`, les tests ou les archives de sauvegarde dans cette racine. IONOS propose SFTP pour ses espaces d’hébergement Linux. [Transfert sécurisé](https://www.ionos.fr/assistance/hebergement/configurer-et-gerer-lacces-ftp/transferer-des-fichiers-en-toute-securite-avec-ftpsftp/)

Organisation indicative à adapter au chemin réel autorisé par le contrat :

```text
répertoire-du-projet/
├── private/
│   └── contact.php          configuration serveur privée
└── public/                 racine Web du domaine cible
    └── contenu de dist/    pages, médias, endpoint PHP et .htaccess
```

Placer la configuration effective dans `private/contact.php`, hors de `dist/` et hors de toute racine Web accessible. Définir côté serveur `JLM_CONTACT_CONFIG` avec son chemin absolu ; vérifier que le processus PHP peut le lire et que la politique de l’offre autorise cet accès. Utiliser les paramètres attendus par l’exemple de configuration du projet et le code PHP effectivement déployé. Ne jamais mettre une valeur secrète dans une URL, le JavaScript navigateur, le dépôt ou le fichier public de validation de livraison.

Si l’offre ne permet ni ce chemin privé ni une configuration serveur équivalente correctement protégée, **la cible n’est pas encore validée**. Ne pas déplacer les secrets dans le répertoire public pour faire fonctionner le formulaire. Vérifier également l’emplacement privé des éventuels journaux ou fichiers de limitation d’abus, leurs permissions et leur durée de conservation.

## 4. Préproduction protégée

Déployer le lot dans un répertoire ou sous-domaine de préproduction distinct, sans remplacer le site actuel. Exiger une authentification HTTP avant accès au contenu et conserver des directives `noindex` dans cette version. `noindex` n’est pas une protection d’accès et un blocage `robots.txt` seul ne garantit pas la disparition d’une URL des résultats.

**État du 6 décembre 2026 :** le paquet intégrant CM2C a été chargé sur Web Plus aux formats TAR et ZIP, puis le ZIP a été extrait avec succès. Les dossiers `public/` et `private/` sont séparés. Les fichiers HTML des 17 pages historiques, la page 404, les règles `.htaccess`, le fichier robots et les dossiers API et ressources sont visibles. Le sous-domaine de préproduction est relié au dossier `public/` et son HTTPS a été vérifié avec validation du certificat.

Un paquet avec authentification HTTP Basic a été préparé et chargé, et ses règles `.htaccess` ont remplacé les précédentes. Le commanditaire a chargé `.htpasswd` hors de la racine publique. Ses permissions `600` empêchaient Apache de le lire et provoquaient une erreur 500 ; le rétablissement des permissions `644` appliquées par défaut au chargement IONOS a permis l’authentification. La configuration privée `contact.php` reste hors de la racine publique avec des permissions `600`, et l’envoi est activé pour la préproduction. Les secrets et les configurations actives ne sont pas inclus dans le dépôt ou les paquets.

**SMTP actif et expéditeur réel validé en préproduction :** la boîte `formulaire@jlm-chauffage.com` a été créée par l’utilisateur et la configuration privée, avec permissions `600`, active **PHPMailer 7.4.1**. Une demande envoyée dans Chrome depuis l’aperçu HTTPS a été acceptée puis **reçue en boîte de réception le 6 décembre 2026 à 22 h 36, heure de Paris**. L’expéditeur visible est **JLM Chauffage <formulaire@jlm-chauffage.com>**, le destinataire reste `info@jlm-chauffage.fr`, et le `Reply-To` du visiteur, la référence et le corps avec accents sont conformes. Les preuves complètes restent privées et la messagerie `.fr` est inchangée.

L’essai natif avec un cinquième argument `-f`, refusé par le relais (`111 / 4.3.0`), a été abandonné. Le transport natif à quatre arguments avait été restauré avant le passage à SMTP ; les essais de réception natifs ci-dessous sont conservés comme historique.

Les contrôles HTTP réels ont confirmé le refus **401 Basic** sans identifiants, la directive `noindex`, et les réponses **200 des 17 routes historiques** avec authentification. Le corps de chaque page est identique au build préparé et les 17 pages portent `noindex`. Le point d’entrée PHP répond **405 avec `Allow: POST`** en GET ; les URL inconnues ou privées testées répondent **404**. L’ancien site public `www.jlm-chauffage.com` répond également **200 à une requête HEAD avec TLS vérifié** après les opérations SSL. Ces vérifications portent sur HTTP et les contenus reçus, pas sur leur rendu dans le navigateur.

Une demande invalide a répondu **422**, une demande valide **200**, puis sa répétition avec le même identifiant a répondu 200 avec la même référence ; la recherche dans la messagerie n’a trouvé aucun second message.

Le premier message de test natif a été reçu dans le webmail à **21 h 36 le 6 décembre 2026**. Le destinataire `info@jlm-chauffage.fr`, l’acheminement par la redirection existante, l’adresse de réponse attendue, le corps complet avec accents et la référence ont été vérifiés. SPF a réussi. Le relais utilisait alors une adresse technique du domaine `eu.hosting-webspace.io`, avant le passage à SMTP. Les preuves et références précises restent privées.

**Contrôles complémentaires dans Chrome le 6 décembre 2026 :** sur la préproduction HTTPS authentifiée, les 17 routes ont été ouvertes à **1 440 × 1 000 px**, puis **360 × 800 px**. Les 34 contrôles n’ont détecté aucun débordement horizontal ni aucune image chargée cassée ; un seul H1 et `noindex` sont présents sur chaque page. Les captures examinées couvrent l’accueil et le formulaire sur ordinateur et mobile, la page PAC et les conseils acoustiques sur ordinateur, ainsi que la climatisation, la médiation CM2C et le pied de page sur mobile.

Le menu mobile a été ouvert et fermé ; Échap le ferme avec retour du focus au bouton. Sa fermeture après le lien « L’entreprise » et au passage à 1 024 px a été observée, ainsi que l’ancre CM2C et le retour `#haut` du logo de pied de page.

Une saisie sans email ni téléphone dans le formulaire a affiché une erreur explicite en conservant les valeurs. Après ajout d’une adresse de réponse contrôlée, **une demande réelle a été envoyée depuis l’interface à 360 px de largeur**. Le succès affiche une référence et place le focus sur le résultat ; les champs deviennent en lecture seule, la liste et l’envoi sont désactivés, et « Faire une nouvelle demande » apparaît. Le message correspondant a été **reçu dans le webmail à 21 h 46**, à destination de `info@jlm-chauffage.fr` ; `Reply-To`, corps et accents sont conformes. Cet essai utilisait encore le transport natif et son expéditeur technique, avant l’activation SMTP. Les références et preuves détaillées restent privées.

Le journal de l’onglet neuf de navigation ne signale aucune erreur. Celui du formulaire contient après le succès **trois erreurs de canal de message fermé** (`listener… message channel closed`), d’origine non établie ; ne pas en déduire un bilan global sans erreur. Les dimensions mobiles sont simulées dans Chrome et ne remplacent pas les vérifications sur téléphone physique, avec clavier virtuel, Firefox/Safari ou lecteur d’écran.

Aucun code, domaine ou réglage de messagerie n’avait été modifié pendant cette série initiale de contrôles et aucune résiliation n’a été effectuée. **La refonte n’est pas publiée sur le domaine public. Les résultats de préproduction, y compris la réception SMTP ultérieure, ne remplacent pas la recette réelle immédiatement après publication.** Les contrôles complémentaires restent à traiter avec les autres prérequis de bascule. Les messages de canal fermé sont consignés pour diagnostic ; aucun blocage du parcours testé n’a été constaté.

La méthode de protection IONOS dépend de l’offre. Pour les contrats récents, suivre la documentation `.htaccess`/SSH liée par IONOS ; l’ancien outil de protection de dossiers est réservé à certains contrats. Fusionner les règles avec celles du projet et les tester : ne pas écraser le `.htaccess` qui assure les URL, redirections ou erreurs. [Protection de dossiers IONOS](https://www.ionos.fr/assistance/hebergement/gerer-lespace-disque/configurer-une-protection-de-dossiers-chez-11-ionos/)

Tester dans cette préproduction : accès refusé sans authentification, navigation, responsive, clavier, formulaire valide/invalide, transmission et réception de test, gestion des erreurs, HTTP 404, médias, configuration privée inaccessible depuis le Web et absence de secrets dans les fichiers publics. Le test de réception en préproduction ne remplace pas le test obligatoire après publication.

Le code final `d32ddee` a passé la [CI du site et du formulaire](https://github.com/watelet/JLM-CHAUFFAGE/actions/runs/47704343391) et les [contrôles Lighthouse](https://github.com/watelet/JLM-CHAUFFAGE/actions/runs/47704343347). La réception SMTP au nom attendu a été vérifiée séparément sur IONOS à 22 h 36 ; ces deux catégories de preuves restent distinctes.

Les fichiers du formulaire et de PHPMailer sont installés en préproduction et la configuration SMTP active reste privée, avec des permissions `600`. Le ZIP utilise désormais 644 pour les fichiers publics, avec des dossiers 755 : l’extraction initiale d’un `.htaccess` à 600 avait provoqué un refus Apache, corrigé immédiatement. Les 17 pages répondent à nouveau 200 et correspondent au build ; les protections renvoient 401 sans identification, 403 pour les bibliothèques et 405 pour GET sur le formulaire. Le paquet produit maintenant les mêmes permissions correctes dans son dossier transférable et dans son archive TAR.

## 5. Conditions préalables à la bascule

**Préparation constatée le 6 décembre 2026 :**

- **Search Console :** la propriété `https://www.jlm-chauffage.com/` affiche un propriétaire confirmé avec la méthode « Balise HTML ». La valeur publique observée sur l’accueil actuel est reprise à l’identique dans `src/content/site-settings.json`, échappée et insérée dans l’en-tête commun. Sa conservation est contrôlée sur les 17 routes en préproduction et dans le rendu de production en mémoire, sans lever la garde de publication. Cette méthode ne nécessite pas de changement DNS ; vérifier la balise sur l’accueil public après la bascule.
- **HTML de préproduction :** un ZIP limité aux 17 pages historiques et à la page 404 a été extrait dans le répertoire public, sans modifier `.htaccess`, la configuration privée ni les ressources. Après ce déploiement, **17 routes sur 17 répondent 200 en HTTPS et leur corps est identique au build**. L’accueil contrôlé dans le navigateur présente la valeur exacte de la balise Google, avec `noindex` et la canonique `https://www.jlm-chauffage.com/` conservés. La destination publique restera à contrôler après bascule.
- **DNS et continuité :** le relevé DNS est conservé en privé et l’association au projet MyWebsite est identifiée. Une **sauvegarde interne avant refonte a été créée le 6 décembre 2026 à 22 h 14**, visible dans « Sauvegarde du site » avec les commandes « Aperçu » et « Restaurer ». La sauvegarde automatique antérieure, le projet et le contrat sont conservés. **Aucune restauration ni republication n’a été effectuée ; la procédure complète de retour arrière n’a pas été exercée.** Aucun export indépendant complet n’est disponible : la tentative de téléchargement HTTP a répondu 403.
- **Configuration finale du formulaire :** une configuration privée est préparée hors du dépôt avec des permissions `600`, l’envoi désactivé et seulement les deux origines HTTPS publiques du `.com` autorisées. Le destinataire reste `info@jlm-chauffage.fr` ; aucun service de messagerie `.fr` n’a été modifié. Le transport SMTP est actif et validé sur la préproduction. Préparer sa configuration finale, puis contrôler la réception depuis le domaine public immédiatement après bascule.

La bascule n’a lieu que lorsque tous les points suivants sont vérifiés :

1. **Migration complète :** les 17 URL du sitemap historique ont leur contenu final ; les titres, descriptions et canoniques sont validés ; la matrice et les tests correspondent à l’artefact produit. Les URL `newpage*` sont conservées dans ce premier périmètre de migration.
2. **Formulaire :** configuration serveur confirmée, destination réelle définie, tests réalisés et accès disponible à la boîte ou au système de réception. Aucun faux message de succès.
3. **Contenus :** accord sur les coordonnées, horaires, prestations, zone, qualifications, tarifs, photos, droits et informations légales ; aucun texte provisoire.
4. **Sauvegarde et retour arrière :** copie exploitable du site ou procédure de restauration adaptée à MyWebsite, réglages utiles et version connue fonctionnelle ; procédure de rétablissement préparée. Les sauvegardes d’espace Web documentées par IONOS concernent l’espace Web, pas un export complet garanti de MyWebsite. [Sauvegardes IONOS](https://www.ionos.fr/assistance/hebergement/sauvegarde-et-restauration-de-fichiers/creer-des-sauvegardes-regulieres/)
5. **Domaine et messagerie :** inventaire préalable des DNS, des enregistrements MX et des réglages de messagerie pertinents. Ne pas modifier les DNS ou MX avant cet inventaire et la définition d’une opération précise. La refonte du site n’autorise pas à remplacer les réglages de courriel.
6. **Exploitation :** offre cible qualifiée, espace et quotas suffisants, HTTPS opérationnel, fichiers privés protégés et moyens d’intervention disponibles pendant toute la recette immédiate.
7. **SEO final :** sitemap complet des 17 canoniques préservées, liens valides, contrôle de `/home` en 301 directement vers `https://www.jlm-chauffage.com/`, véritable 404 et vérification Search Console préservée. La version publique ne doit pas conserver involontairement la protection ou les directives `noindex` de préproduction.

La configuration de domaine et les changements éventuels se préparent avant la publication. Le compte rendu doit distinguer les opérations réellement effectuées des instructions restant à exécuter. Ne pas annoncer une migration terminée sur la seule base d’un transfert SFTP réussi.

## 6. Publication et recette réelle, dans la même intervention

Une fois les prérequis satisfaits et la bascule effectuée, enchaîner **immédiatement, sans pause ni jalon intermédiaire** :

1. Ouvrir le domaine public sur ordinateur et mobile ; contrôler accueil, six parcours principaux, puis les autres pages historiques, images et liens.
2. Vérifier les réponses HTTP des 17 pages, `/home`, une adresse inconnue, le HTTPS, les canoniques, le sitemap et l’absence de blocage d’indexation involontaire.
3. Envoyer depuis le véritable formulaire publié un message clairement identifié `TEST REFONTE JLM — [date et référence]`, avec des coordonnées de test contrôlées.
4. Vérifier **la réception effective** à la destination prévue, avec le contenu et l’horodatage attendus. Conserver la référence de test et la preuve de réception dans un emplacement privé. La confirmation visuelle et l’acceptation par un serveur d’envoi ne suffisent pas.
5. Tester une saisie invalide, les erreurs, l’absence de faux succès et les autres critères d’affichage, accessibilité et performance du cahier des charges.
6. Consigner les résultats ; corriger et retester les scénarios affectés. Si le site ou la réception des demandes ne fonctionne pas, appliquer le retour arrière préparé puis contrôler le rétablissement.

La preuve de réception en production s’obtient après la bascule ; ce n’est pas une condition impossible à satisfaire avant elle. En revanche, la capacité à obtenir cette preuve immédiatement est un prérequis. Si une vérification obligatoire échoue ou reste inaccessible, **la recette et la livraison restent ouvertes**.

## 7. Après la recette immédiate

Suivre les erreurs et l’indexation à J+7, puis les clics et contacts utiles à J+28 et J+90, en excluant les tests. Conserver les mêmes périodes, filtres et périmètres pour comparer les performances. Ce suivi différé ne remplace pas la vérification réelle obligatoire à l’issue de la publication.
