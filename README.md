# JLM CHAUFFAGE

Projet de refonte du site Internet de JLM CHAUFFAGE avec Codex Web.

## Site publié

Le nouveau site est en ligne sur [www.jlm-chauffage.com](https://www.jlm-chauffage.com/) depuis le **6 décembre 2026 à 22 h 45, heure de Paris**. Les 17 adresses historiques, les canoniques et la validation Google sont conservées ; la messagerie `.fr` et ses DNS sont inchangés.

La vérification immédiatement après publication a réussi : **46 contrôles HTTP**, **34 contrôles d’affichage dans Chrome** sur les 17 pages à 1 440 × 1 000 et 360 × 800 px, puis une demande réelle du formulaire public reçue à **22 h 46** au nom de **JLM Chauffage**, à destination de `info@jlm-chauffage.fr`. La largeur mobile est simulée : elle ne remplace pas un téléphone physique ni les autres navigateurs. Voir les [résultats et limites de la mise en ligne](docs/etat-refonte.md).

La version intégrant le portail d’administration et Matomo a été publiée le **7 décembre 2026 à 00 h 37 min 14 s, heure de Paris**, depuis le commit [`dbb8f9b`](https://github.com/watelet/JLM-CHAUFFAGE/commit/dbb8f9b46a6fac02c85ff92a26adb95a9badaf57). Le [workflow de publication](https://github.com/watelet/JLM-CHAUFFAGE/actions/runs/47715385035) a réussi avec **93 tests et 105 contrôles HTTP**. La publication à la demande depuis le CMS a ensuite réussi à **06 h 42 min 32 s**, commit [`e9f1210`](https://github.com/watelet/JLM-CHAUFFAGE/commit/e9f1210e9ffe90f42e3b6b7a325329ccba5fb3cd), avec **93 tests et 107 contrôles HTTP**. Les contrôles immédiats après cette publication ont confirmé l’image optimisée, l’affichage ordinateur et mobile simulé et la réception d’un nouveau devis test à **06 h 49**. La recette complète figure ci-dessous.

- [Administration des textes et images](https://www.jlm-chauffage.com/admin/) : connexion avec le compte GitHub autorisé.
- [Statistiques et temps réel](https://stats.jlm-chauffage.com/) : connexion avec le compte Matomo distinct, dont les identifiants sont dans le fichier privé local.
- Pour publier : **Enregistrer → statut Prêt → Publier → Publier maintenant**, puis vérifier la réussite de la mise en ligne. Un brouillon ne modifie pas le site public.

## Cahier des charges

Le [cahier des charges de la refonte](docs/cahier-des-charges-refonte.md) rassemble l’audit SEO du 5 décembre 2026, les exigences de préservation de l’identité et des URL, les priorités de développement et les critères de recette, dont l’envoi réel du formulaire et la vérification de sa réception immédiatement après publication.

## Objectif

Site professionnel en français, adapté aux téléphones et ordinateurs : accueil, entreprise, prestations, réalisations, contact et demande de devis.

Prestations : chauffage, pompes à chaleur, climatisation, ventilation et plomberie.

Pour les mises à jour, vérifier les coordonnées, qualifications, tarifs et contenus avant publication. Ne pas inventer de certifications, d’avis clients ou de réalisations.

## Livraison

Immédiatement après publication, vérifier le site en production sur ordinateur et mobile avec un envoi réel de données de test clairement identifié. Contrôler le résultat attendu et la réception de la demande. Ne pas considérer la livraison comme terminée avant ces vérifications.

## Maquette d’accueil validée

La proposition mobile et ordinateur a été validée le 5 décembre 2026.

- [Dossier de conception et contrôles](design/accueil/README.md)
- [Relevé de l’identité visuelle](design/accueil/identite-visuelle.md)
- [Capture ordinateur](design/accueil/captures/maquette-ordinateur-complete.jpg) et [capture mobile](design/accueil/captures/maquette-mobile-complete.jpg)
- [Maquette HTML autonome à télécharger puis ouvrir dans un navigateur](design/accueil/maquette-autonome.html)
- [Comparatif avant/après](design/accueil/comparatif.html)

Les fichiers HTML doivent être téléchargés pour être ouverts ; GitHub affiche leur code. La maquette ne constitue pas une publication du site.

## Développement — 17 pages historiques

Les 17 pages historiques sont développées et publiées : accueil validé, prestations, contact, pages métiers, dossiers techniques, partenaires et mentions légales. Leurs adresses sont conservées. Les résultats de recette et leurs limites sont consignés dans le dossier du projet.

L’architecture produit du HTML statique avec Node.js 22 ou supérieur ; Node.js 24 est utilisé en intégration continue. Les dépendances sont verrouillées dans `package-lock.json` : Decap CMS 3.19.0, Sharp pour les images et un client SFTP pour la publication des contenus. Le site est hébergé sur IONOS Web Plus et le formulaire PHP envoie les devis par SMTP authentifié. L’ancien contrat IONOS MyWebsite Plus n’a pas été résilié dans le cadre de cette activation. Le site et les statistiques utilisent Web Plus ; le maintien ou la résiliation de l’ancien contrat et sa facturation doivent être vérifiés séparément après la recette. Le certificat inclus de Web Plus est utilisé : le transfert vers un Pack Email seul ne garantit pas le maintien du HTTPS de MyWebsite.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run build
npm run preview
```

L’aperçu s’ouvre sur `http://127.0.0.1:8766`. Il affiche une version de travail non indexable, et refuse explicitement les envois de devis. Pour tester le véritable traitement, configurer PHP en préproduction selon le guide ci-dessous.

```sh
npm test
php tests/contact.php
php tests/contact-smtp.php # serveur SMTP de test local, sans livraison à une boîte réelle
php tests/contact-http.php # véritable point d’entrée PHP, transport capturé localement
node tests/apache-routing.mjs # Apache local, chemins configurables dans le guide
node scripts/package-ionos.mjs # après la construction de dist/
```

- [État des 17 pages et mise en ligne IONOS](docs/etat-refonte.md)
- [Historique du premier lot](docs/developpement-premier-lot.md)
- [Matrice des 17 URL et redirection historique](docs/matrice-migration.json)
- [Protection des acquis SEO](docs/migration-seo.md)
- [Formulaire et configuration privée](docs/formulaire-ionos.md)
- [Préparation du déploiement IONOS](docs/deploiement-ionos.md)
- [Paquet de préproduction et vérification Apache](docs/preparation-ionos.md)
- [Mesures Lighthouse mobiles et limites des contrôles locaux](docs/verification-locale.md)

La commande `npm run build:production` refuse une livraison initiale tant que les 17 URL et les prérequis de `config/release.json` ne sont pas validés et que la configuration privée du formulaire est absente. Le paquet IONOS reste verrouillé par défaut et ne contient aucun secret. Le workflow de publication des contenus décrit ci-dessous est configuré dans GitHub ; sa publication initiale a réussi. Le parcours complet depuis l’éditeur est vérifié : connexion, brouillon enregistré sans modification publique, publication à la demande, transfert IONOS, puis contrôles réels du site et du formulaire. Les messages clients et fichiers privés restent hors du dépôt. Les seuls identifiants de publication SFTP sont enregistrés dans les secrets chiffrés de l’environnement GitHub `production`.


## Administration : architecture et état d’activation

Les services nécessaires à l’administration sont configurés : Decap Turbo Free, application GitHub limitée à ce dépôt, environnement de publication GitHub et compte SFTP de publication restreint au dossier public. Matomo 6.0.0 est installé et actif sur IONOS, avec connexion administrateur et archivage horaire vérifiés. **La recette finale de la modification CMS est réussie** : connexion GitHub, brouillon enregistré, import JPEG converti en WebP, publication depuis le CMS, variantes d’image servies au public et contrôles immédiats après publication. Les contrôles du consentement, des statistiques, de l’affichage ordinateur et mobile simulé et de la réception réelle des devis sont consignés ci-dessous.

Les contrôles historiques de mise en ligne cités plus haut concernent le site précédent cette évolution ; ils ne valent pas recette de ces nouveaux modules. Les preuves techniques de cette activation sont conservées dans le dossier privé local, hors GitHub.

Le site public reste statique et le formulaire PHP/SMTP existant conserve son fonctionnement. `/admin/` héberge Decap CMS et son portail JLM, sans CDN nécessaire. La connexion à GitHub passe par Decap Turbo. L’éditeur utilise les mêmes fichiers de contenu que le générateur du site :

| Contenu éditable | Source |
| --- | --- |
| Accueil | `src/content/home.json` |
| Contact, libellés, confirmations et erreurs du formulaire | `src/content/contact-page.json` |
| Quinze pages intérieures | `src/content/pages/*.json` |
| Coordonnées, logos, menus, pied de page et textes communs | `src/content/site-content.json` |
| Textes du choix de statistiques | `src/content/analytics-copy.json` |
| Page introuvable | `src/content/system-pages.json` |

Ces 20 entrées couvrent les 17 pages publiques, les éléments communs et la page 404. Les adresses, les ancres historiques et les dimensions calculées des images sont masquées dans l’éditeur. `page-registry.json` et `site-settings.json`, dont la validation Google, restent techniques et ne sont pas proposés à l’édition. Les textes sont traités comme du texte, sans exécution de HTML fourni par l’éditeur. Les repères du formulaire tels que `{reference}` et `{telephone}` doivent être conservés.

Les aperçus Decap montrent les textes et images en cours de modification. Ils n’envoient aucun devis et n’activent aucune statistique. Ils ne remplacent pas le contrôle du véritable site après publication. `/admin/` porte des directives de non-indexation ; seule l’authentification donne le droit de modifier les contenus, le caractère non indexable ne constitue pas une protection d’accès.

### Brouillons, historique et publication à la demande

1. Ouvrir une page, modifier ses textes ou remplacer une photo depuis cette page.
2. Enregistrer un brouillon : Decap utilise une branche de travail et une demande de fusion GitHub. Les enregistrements sont conservés dans Git, sans modifier immédiatement le site public.
3. Vérifier l’aperçu, passer le statut du brouillon à **Prêt**, puis choisir **Publier → Publier maintenant** et confirmer. Le mode `editorial_workflow` fusionne le contenu dans `main` ; le workflow de publication configuré construit alors le contenu, le vérifie et le transfère. Ce circuit a été vérifié jusqu’au transfert IONOS et à l’affichage réel de la nouvelle image, avec conservation du même visuel et des métadonnées SEO.
4. Le bandeau de l’administration affiche **Publication en cours** dès la demande. Il passe à **Site mis à jour** lorsque les pages réellement servies par IONOS correspondent à la publication demandée. Il reste visible dans l’éditeur et reprend le suivi après un rechargement. Il n’est plus nécessaire d’ouvrir GitHub pour connaître ce résultat. Effectuer ensuite la recette réelle décrite à la fin de ce document.

En cas d’erreur ou d’impossibilité de vérifier la mise en ligne, le bandeau l’indique et propose de vérifier de nouveau. Il ne présente jamais une simple fusion GitHub comme une publication réussie. Le message de confirmation de l’éditeur précise désormais « Modifications enregistrées. Mise en ligne en cours. ».

Le suivi lit un reçu public sans identifiants, produit après les contrôles HTTP des pages, des ressources et du référencement. Pour une demande faite dans l’éditeur, il vérifie aussi le contenu demandé, son enregistrement Git et l’empreinte de la page publique. Les fichiers sont comparés sur IONOS par groupes de huit et les contrôles HTTP par groupes de six ; les sauvegardes, écritures et restaurations restent ordonnées. Tous les fichiers restent vérifiés intégralement, sans se fier uniquement à leur date ou à leur taille.

**Vérification réelle du 8 décembre 2026 :** après la [mise à jour de l’administration](https://github.com/watelet/JLM-CHAUFFAGE/commit/47ed4952bf197077e007f7b73cc55caf677485e5), une correction du double espace dans le titre de l’accueil a suivi le parcours brouillon → Prêt → Publier. Le site public est resté inchangé au stade du brouillon. Le bandeau a affiché « Publication en cours », puis automatiquement « Site mis à jour », sans rechargement et avec reprise du suivi dans un deuxième onglet. Le [test de publication nº 6](https://github.com/watelet/JLM-CHAUFFAGE/actions/runs/48127084422) a produit son reçu vérifié **1 min 59 s après la fusion**, contre environ 10 min 42 s pour la publication précédente d’un texte : 252 fichiers comparés, 1 modifié, 107 contrôles publics et 116 tests réussis. Ce délai est une mesure, pas une durée garantie. Le bandeau a été contrôlé sur ordinateur et à 360 px ; l’accueil et la page de contact ont été vérifiés en production, avec réception effective des deux devis techniques après les deux publications, au nom de JLM Chauffage, par le transfert existant de `info@jlm-chauffage.fr` vers `contact@jlm-chauffage.fr`. Les preuves détaillées restent hors dépôt.

Lorsqu’une photo est remplacée depuis une page, l’éditeur conserve une révision interne avec cette image, même si son chemin reste identique. Ce changement est enregistré dans le brouillon et rejoint `main` seulement après **Publier**. Il déclenche alors la reconstruction des variantes optimisées et leur contrôle sur le site public. Une ouverture du sélecteur, une annulation ou un simple affichage de l’aperçu ne modifie pas cette révision. Attendre **Site mis à jour**, puis actualiser la page publique déjà ouverte.

Le workflow se déclenche sur les changements de `src/content/**` dans `main`, ou par lancement manuel `workflow_dispatch` sur `main`. Les branches de brouillon ne déclenchent pas la publication. Un ajout isolé dans la médiathèque ne suffit pas non plus : le média sera publié lorsqu’un contenu publié l’utilisera. Une modification technique hors des contenus demande un lancement explicite du workflow ou la procédure de déploiement appropriée.

### Images et optimisation automatique

Les nouveaux fichiers sont enregistrés dans `src/assets/uploads/`. Les photos déjà présentes restent sélectionnables avec leur chemin `/assets/...`. Les imports acceptent JPEG, PNG et WebP ; le champ CMS limite la taille à 15 Mo. Les fichiers animés, SVG et autres formats ne sont pas acceptés comme nouvelles photos.

Decap convertit les imports en WebP, qualité 82, avec retrait des métadonnées. Il ne leur impose pas de dimensions : cela évite d’agrandir les petites images avant leur traitement définitif. À chaque construction, `scripts/prepare-media.mjs` utilise Sharp pour :

- vérifier le fichier, ses dimensions et sa signature ; refuser les fichiers invalides, animés, supérieurs à 20 Mo ou à 40 millions de pixels ;
- respecter l’orientation, conserver les proportions et limiter l’image à 1 600 pixels dans chaque dimension, sans agrandissement ni recadrage du fichier ;
- produire plusieurs tailles adaptées aux écrans dans `assets/generated/`, avec leurs dimensions réelles et un `srcset` ;
- utiliser des noms dépendant du contenu des fichiers pour éviter qu’un ancien visuel reste en cache après remplacement.

Les variantes publiées sont générées à partir des médias versionnés dans GitHub. Le transfert des contenus n’expose pas le dossier d’import brut. Le choix « Remplir le cadre » dans une page agit sur la présentation ; « Image entière » conserve tout le visuel dans le cadre.

## Configuration de Decap Turbo

Decap Turbo est configuré sur l’offre **Free**, pour un site et un siège. L’application GitHub a été autorisée uniquement sur **`watelet/JLM-CHAUFFAGE`**. Aucun abonnement Pro ou stockage externe n’a été activé dans cette opération. La connexion à l’éditeur utilise le compte GitHub du propriétaire ; la connexion à l’administration publiée a été vérifiée et donne accès aux 17 pages du site.

La configuration utilise `main` comme branche de publication, `src/admin/config.yml` comme configuration du dépôt et `https://www.jlm-chauffage.com` comme origine de l’administration. L’identifiant public du site Turbo est renseigné dans la configuration. `config/admin.json`, ignoré par Git, active le portail et pointe vers le tableau de bord Matomo HTTPS.

Pour maintenir cette configuration, utiliser les modèles de `config/` et la [documentation Decap Turbo](https://decapcms.org/docs/turbo-billing/). Les limites et conditions de l’offre doivent être vérifiées dans le compte avant une extension d’usage ou l’ajout d’un autre administrateur.

`generateAdminConfig()` est exporté par `scripts/generate-admin-config.mjs`. La commande `node scripts/generate-admin-config.mjs` génère par défaut les fichiers source de l’administration ; ne l’utiliser volontairement que lors d’un changement de configuration de l’éditeur. `npm run build` génère la configuration destinée à `dist/`.

Aucun mot de passe GitHub, jeton, secret OAuth ou identifiant SMTP ne doit figurer dans `config.yml`, `runtime-config.json` ou les fichiers publics. Tant que la configuration est désactivée ou incomplète, le portail indique que l’accès sécurisé reste à finaliser et ne charge pas l’éditeur.

## Statistiques Matomo sur IONOS

**Matomo On-Premise 6.0.0 est installé et actif** sur [stats.jlm-chauffage.com](https://stats.jlm-chauffage.com/), séparément du site public, avec une base MariaDB dédiée. L’hébergement Web Plus dispose de PHP 8.5.13 et MariaDB 11.8, compatibles avec les [prérequis officiels](https://matomo.org/faq/on-premise/matomo-requirements/). L’archive officielle a été contrôlée par sa signature avant installation. Aucun abonnement Matomo Cloud, module premium, enregistrement de session ou carte de chaleur n’a été activé.

Le tableau de bord requiert **un compte Matomo distinct de la connexion GitHub de l’éditeur**. La connexion administrateur et le refus HTTP des chemins privés ont été vérifiés. Les rapports n’accordent aucun accès anonyme ; aucun jeton de lecture publique n’est ajouté au site. Les mots de passe, les identifiants de base de données et les preuves contenant des informations d’exploitation restent dans les fichiers privés hors GitHub.

### Données mesurées et confidentialité

Matomo fournit les visites, pages, sources de trafic disponibles, types d’appareils, événements de contact et activité en temps réel. La collecte est soumise au choix du visiteur : le client ne charge Matomo qu’après acceptation. Accepter et refuser sont proposés, avec possibilité de modifier ensuite le choix dans le pied de page ; le choix est conservé pendant **180 jours**. Les aperçus et l’administration sont exclus. Les visiteurs qui refusent ne sont pas inclus dans ces statistiques.

Les paramètres actifs sont :

- masquage de **deux octets de l’adresse IP**, y compris avant la recherche de pays ;
- conservation des données détaillées pendant **180 jours**, puis suppression automatique ;
- conservation des rapports agrégés pendant **25 mois**, sans conservation supplémentaire de catégories de rapports ;
- absence de données saisies dans le formulaire, de coordonnées des demandeurs ou de références de devis dans les statistiques ;
- suppression des paramètres des URL, dont les campagnes UTM, et limitation du référent à son origine.

Ces choix permettent l’analyse des pages et des sources connues par domaine référent. Ils ne permettent pas d’attribuer précisément les campagnes UTM ; certains accès apparaîtront comme directs ou sans source connue. Le consentement, les bloqueurs et la suppression du référent peuvent également limiter les comptes. La conservation des demandes de devis pendant **un an** est une règle distincte de celle des statistiques.

### Pays approximatif et licence DB-IP

La localisation est limitée au **pays approximatif**, à partir de la base locale gratuite **DB-IP Country Lite**. Aucune base de ville, de code postal, de coordonnées précises ou de fournisseur d’accès n’est installée. Les adresses des visiteurs ne sont pas transmises à un service externe de géolocalisation ; le résultat peut être incomplet ou moins précis avec l’adresse IP masquée.

La base est mise à jour mensuellement par la tâche native Matomo. Le crédit **[IP Geolocation by DB-IP](https://db-ip.com/)** et le lien vers la licence **[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)** sont présents dans le pied de page du tableau de bord et ont été vérifiés dans le navigateur. Conserver cette attribution lors de la réutilisation ou de la diffusion de rapports utilisant ces résultats. Voir la [base DB-IP Country Lite et ses conditions](https://db-ip.com/db/download/ip-to-country-lite).

### Archivage automatique vérifié

La tâche horaire IONOS s’exécute à la **minute 17 de chaque heure**. Elle utilise PHP CLI avec 768 Mo de mémoire, une seule requête simultanée par site et un verrou empêchant deux archivages concurrents. Une première exécution planifiée réelle a terminé avec succès le **7 décembre 2026 à 00 h 17 min 48 s, heure de Paris**, après un archivage manuel également réussi. Le contrôle effectué à **06 h 30** a confirmé une nouvelle exécution réussie de **06 h 17 min 57 s à 06 h 18 min 02 s**, ainsi que les rapports journaliers contenant la visite et la conversion du test réel. L’archivage déclenché par les visites du navigateur est désactivé ; le diagnostic Matomo ne signalait plus de problème après ce réglage.

Le temps réel et les rapports agrégés ont des traitements différents : les visites reçues peuvent être visibles avant leur présence dans les rapports calculés. Les scripts, journaux et preuves d’archivage restent hors des dossiers publics. Maintenir cette tâche et vérifier ses résultats lors des opérations de maintenance ; la réussite observée n’est pas une garantie des exécutions futures. Voir l’[archivage automatique Matomo](https://matomo.org/faq/on-premise/how-to-set-up-auto-archiving-of-your-reports/).

### Objectif de contact : transmission au service d’envoi

Un seul objectif natif est configuré : **« Demande de devis transmise »**. Il correspond à l’action d’événement `demande-transmise-au-service-envoi`, émise par le client dans la catégorie `Contact` après confirmation de transmission du formulaire au service d’envoi. Matomo vérifie la correspondance exacte de l’action. L’objectif compte au maximum une conversion par visite, sans montant financier ; le nombre d’événements permet de distinguer plusieurs envois au cours d’une même visite.

**Cet objectif ne prouve ni la réception dans la boîte mail ni l’acceptation d’un devis.** La réception à `info@jlm-chauffage.fr` fait l’objet d’un contrôle séparé. Les autres événements génériques couvrent les clics téléphone et email. Aucun contenu de demande ni nouvel identifiant personnel n’est ajouté au suivi. Après l’envoi réel depuis le navigateur, une conversion a été enregistrée le **7 décembre 2026 à 00 h 38 min 58 s, heure de Paris**. Elle a été constatée dans le temps réel puis retrouvée, avec une visite et deux actions, dans les rapports journaliers archivés. La réception du courriel a été vérifiée séparément dans le webmail.

### Configuration publique et privée

`config/analytics.json` et la variable GitHub correspondante renseignent `https://stats.jlm-chauffage.com/`, le site Matomo `1` et l’activation de l’intégration. Ces paramètres sont publics. Dans `config/admin.json`, `matomoUrl` est uniquement l’adresse HTTPS de connexion au tableau de bord, sans identifiant, paramètre de session ni jeton. Les configurations locales actives sont ignorées par Git ; leurs modèles sont versionnés.

## Configuration du workflow de publication

Le workflow [`.github/workflows/publish.yml`](.github/workflows/publish.yml) est destiné aux mises à jour du site déjà installé. L’environnement GitHub **`production` est configuré et limité à `main`** ; les trois variables publiques et les quatre secrets SFTP ont été renseignés et leurs noms contrôlés. Le workflow sérialise les publications pour éviter deux transferts simultanés. **Les deux publications ont réussi.** Celle déclenchée depuis le CMS est le [workflow `47757233513`](https://github.com/watelet/JLM-CHAUFFAGE/actions/runs/47757233513), terminé le 7 décembre 2026 à 06 h 42 min 32 s, heure de Paris : 251 fichiers examinés, 4 modifiés, 93 tests et 107 contrôles HTTP réussis. L’image publique et le formulaire ont ensuite été vérifiés dans le navigateur.

| Variable GitHub de l’environnement `production` | Valeur attendue |
| --- | --- |
| `JLM_PUBLICATION_CONFIG` | Objet JSON selon `config/publication.example.json`, activé après confirmation de la cible. |
| `JLM_ADMIN_CONFIG` | Objet JSON selon `config/admin.example.json`, avec le véritable identifiant Turbo. |
| `JLM_ANALYTICS_CONFIG` | Objet JSON selon `config/analytics.example.json`, avec le véritable service Matomo. |

Les trois objets doivent être présents et valides ; la publication et l’administration doivent être explicitement activées. Les statistiques peuvent rester explicitement désactivées (`enabled: false`) sans empêcher une correction de contenu. Une configuration absente arrête la publication avant le transfert. Ces variables ne doivent contenir aucun secret. Les configurations locales actives `config/publication.json`, `config/admin.json`, `config/analytics.json` et `config/release.json` sont ignorées par Git.

| Secret GitHub de l’environnement `production` | Usage |
| --- | --- |
| `IONOS_SFTP_HOST` | Hôte SFTP exact communiqué pour cet hébergement. |
| `IONOS_SFTP_USER` | Utilisateur SFTP autorisé sur le site. |
| `IONOS_SFTP_PASSWORD` | Mot de passe du compte SFTP, conservé uniquement comme secret. |
| `IONOS_SFTP_HOST_KEY_SHA256` | Empreinte de clé du serveur, au format OpenSSH `SHA256:…`, vérifiée par une source de confiance. |

La connexion utilise SFTP sur le port 22 et compare strictement la clé du serveur à l’empreinte attendue. Ne pas désactiver ce contrôle ni accepter automatiquement une clé inconnue. Une simple collecte de la clé sur le réseau ne suffit pas à en établir l’authenticité. Le jeton GitHub fourni par le workflow sert à lire l’état de `main` ; aucun jeton personnel ne doit être écrit dans les fichiers publics.

La cible actuellement verrouillée dans le code est le répertoire **`/jlm-production-20261206/public`**, pour **`https://www.jlm-chauffage.com`**, dans le dépôt `watelet/JLM-CHAUFFAGE`, branche `main`. Cette correspondance a été vérifiée sur l’hébergement avant activation. Il ne s’agit pas du dossier racine de tout l’hébergement. Le transfert des contenus ne modifie ni les DNS et la messagerie `.fr`, ni le traitement PHP et sa configuration SMTP privée.

GitHub utilise un **compte SFTP seul**, distinct de l’accès SSH de maintenance et restreint à ce dossier public. La lecture des 17 pages et le refus d’accès aux dossiers privés extérieurs ont été vérifiés avec ce compte. IONOS présente le dossier public comme racine virtuelle `/` ; `"sftpRoot": "/"` est donc renseigné dans `JLM_PUBLICATION_CONFIG`. `publicDirectory` reste `/jlm-production-20261206/public` : il désigne toujours la cible physique autorisée. Aucun changement de racine automatique n’est tenté après une erreur.

L’adaptateur convertit seulement les chemins internes à cette cible vers les chemins virtuels du compte ; il n’expose aucune commande de shell. Avant toute écriture, le script relit les 17 pages existantes et vérifie leurs adresses canoniques et leur état de production. Il contrôle aussi le reçu `build-info.json` s’il existe, sans le modifier. Une page manquante, un lien symbolique ou une identité de site différente bloque la publication avant la création des sauvegardes. Ces vérifications ne lisent ni le PHP du formulaire, ni la configuration SMTP. Le rapport distingue `publicDirectory` et `sftpRoot`.

La restriction IONOS s’applique au protocole SFTP : elle ne crée pas une séparation entre les scripts PHP d’un même espace Web. Ce compte peut donc accéder aux fichiers publics du dossier, dont `api/`, même si notre script de publication les exclut. Ne pas présenter cette restriction comme une isolation complète des secrets du serveur face à un compte compromis ; une telle garantie demanderait une zone de dépôt non exécutable avec publication contrôlée côté serveur, ou un hébergement réellement séparé. Voir la [précision officielle IONOS sur les comptes restreints](https://www.ionos.fr/assistance/hosting/ftp-zugaenge-einrichten-und-verwalten/creer-un-compte-sftp/ssh/).

Le workflow installe les dépendances verrouillées, exécute les tests, construit avec `--content-release`, construit uniquement le commit demandé et vérifie qu’aucun contenu ou intrant publiable n’a changé depuis celui-ci, puis transfère les seuls fichiers publics autorisés. Une modification de documentation ou une photo importée mais non utilisée ne bloque pas cette demande. Le script prépare une zone de transfert et une sauvegarde protégées, vérifie les empreintes des fichiers et la disponibilité du remplacement atomique par fichier. Il contrôle ensuite les 17 pages publiques, leurs canoniques, les liens, images, fichiers SEO et la réponse 404. En cas d’échec après modification, il tente une restauration ; le rapport indique si cette restauration a réellement abouti. Ne pas supprimer la sauvegarde avant validation de la recette.

Le rapport `.local/publication/report.json` est prévu comme artefact GitHub conservé 30 jours. Il n’inclut pas les identifiants de connexion. Il distingue le résultat technique du transfert de la vérification manuelle de réception du formulaire (`formReceipt: manual_verification_required`). Un workflow vert ne remplace donc pas cette dernière étape.

## Recette réelle après activation et publication — réussie le 7 décembre 2026

**Le parcours complet est vérifié en production**, du brouillon CMS à sa publication effective, avec image optimisée et réception réelle du formulaire. Les contrôles du site, du formulaire et du consentement ont débuté directement après les publications, sans jalon d’approbation ; les résultats agrégés ont été vérifiés après le passage de la tâche horaire. Le test CMS réimporte la même photographie d’intervention, avec ajout d’un point au texte alternatif : aucun contenu fictif ne reste affiché sur le site.

| Contrôle en production | Résultat et preuve |
| --- | --- |
| Commit publié, workflow et heure de Paris | Réussi : `dbb8f9b`, workflow `47715385035`, 7 décembre 2026 à 00 h 37 min 14 s ; 93 tests et 105 contrôles HTTP |
| Affichage des 17 pages sur ordinateur et mobile | Réussi dans le navigateur à 1 440 × 1 000 et 360 × 800 px, sans débordement ; largeur mobile simulée |
| Connexion GitHub dans le CMS, brouillon enregistré sans changement public | Réussi : connexion GitHub, 17 pages accessibles, « Entrée enregistrée » puis statut « Brouillon ». Site public inchangé ; [PR nº 4](https://github.com/watelet/JLM-CHAUFFAGE/pull/4), branche `cms/pages/accueil`, commit `3115eb`, deux changements vérifiés |
| Image remplacée, variantes optimisées et affichage réel | Réussi : JPEG importé dans le navigateur, conversion WebP, puis variantes publiques 498 × 520 px (32 178 octets) et 360 × 376 px (21 648 octets), sans agrandissement ni EXIF. Réponses HTTP 200 et rendu ordinateur/mobile constatés |
| Publication à la demande depuis le CMS, commit GitHub et mise en ligne | Réussi : « Prêt », « Publier maintenant », confirmation et « Entrée publiée » ; PR nº 4 fusionnée dans [`e9f1210`](https://github.com/watelet/JLM-CHAUFFAGE/commit/e9f1210e9ffe90f42e3b6b7a325329ccba5fb3cd). [Workflow réussi](https://github.com/watelet/JLM-CHAUFFAGE/actions/runs/47757233513) à 06 h 42 min 32 s Paris. Accueil et contact contrôlés juste après sur ordinateur et mobile simulé, sans débordement ; image chargée et métadonnées SEO conservées |
| Absence de collecte avant accord et après refus | Aucun script Matomo chargé ; contrôle SELECT à 00 h 38 min 39 s Paris : zéro visite et zéro action |
| Collecte après accord et retrait de l’accord | Accord sur la page contact à largeur mobile : une visite et un événement ; après « Refuser » et rechargement, script absent. Contrôle final à 06 h 52 Paris, après le nouveau devis envoyé avec refus : compteurs inchangés (une visite, deux actions, une conversion), dernière activité à 00 h 38 min 58 s |
| Visite et événement réels dans Matomo, puis rapport agrégé | Temps réel : une visite, deux actions et un objectif. Rapports du 7 décembre : mêmes compteurs, archive réussie avec marqueur natif `DONE_OK` ; vérification SELECT à 06 h 30 Paris. Tableau de bord agrégé vérifié vers 06 h 36 Paris : un visiteur unique, une page vue, deux actions, six secondes et pays France |
| Envoi navigateur d’un devis test et conversion de l’objectif | Envoi réussi ; exactement un événement `Contact / demande-transmise-au-service-envoi` et une conversion à 00 h 38 min 58 s Paris |
| Réception du courriel au nom de JLM Chauffage | Premier test reçu à 00 h 38 Paris ; nouveau test envoyé à largeur mobile après la publication CMS et reçu à **06 h 49**, statistiques refusées. Messages ouverts et contenus vérifiés dans `contact@jlm-chauffage.fr`, par le transfert existant depuis `info@jlm-chauffage.fr`. Destinataire affiché : `info@jlm-chauffage.fr` ; expéditeur : `JLM Chauffage <formulaire@jlm-chauffage.com>`. Références et preuves conservées hors dépôt |
| Pays et absence de géolocalisation précise | Vérification SELECT à 06 h 35 Paris : une visite au pays `fr`, sans région, ville, latitude ni longitude enregistrées ; aucune IP ou identifiant visiteur lu par ce contrôle |
| Limitation des données collectées | Les deux actions concernent uniquement `/contact`, sans paramètres d’URL malgré l’UTM de test, sans fragment, coordonnées, identifiant utilisateur ou référent détaillé détectés. Masquage IP de deux octets vérifié sur l’adresse stockée ; aucune adresse affichée dans les preuves |

Le contrôle des indicateurs de données personnelles porte sur les champs et les motifs vérifiés, et non sur une preuve générale d’anonymat. Les résultats d’affichage concernent le navigateur utilisé et les deux largeurs testées ; ils ne remplacent pas un essai sur téléphone physique ni dans tous les navigateurs.

Effectuer ces contrôles **directement après la publication, le même jour, sans considérer une étape intermédiaire comme une livraison terminée** :

1. Ouvrir le site HTTPS en production sur ordinateur et à une largeur mobile. Vérifier les 17 pages, les nouvelles photos, les menus, les boutons, les liens, les ancres et les métadonnées SEO ; préciser si le mobile est seulement simulé.
2. Depuis `/admin/`, ouvrir une session autorisée, enregistrer une modification de test identifiable en brouillon et constater son enregistrement dans GitHub ainsi que l’absence de changement public. Vérifier l’aperçu, puis publier une modification appropriée et constater sa mise en ligne réelle. Restaurer les éventuels contenus de test par le même circuit.
3. Envoyer depuis le navigateur une demande de devis clairement marquée comme test. Vérifier la référence affichée et la réception réelle à `info@jlm-chauffage.fr`, au nom de **JLM Chauffage**, sans inscrire le contenu du message dans le dépôt.
4. Vérifier l’absence de requête Matomo avant accord et après refus ; après accord, constater la visite et un événement de test dans les rapports en temps réel. Contrôler ensuite le retrait de l’accord et l’absence de données personnelles dans les requêtes. Prévoir un contrôle des rapports agrégés après l’archivage.
5. Consigner le commit, la date et l’heure de Paris, les écrans et parcours contrôlés, la réception du devis, le résultat des statistiques et les limites observées. Si un résultat manque, la livraison reste incomplète.

Les tests automatisés locaux utilisent des frontières DOM, HTTP ou SMTP contrôlées. Ils ne démontrent ni une connexion Decap Turbo réelle, ni un transfert SFTP IONOS réel, ni la réception d’un devis, ni l’arrivée de données dans Matomo. Les vérifications réelles déjà réalisées et leurs limites sont décrites dans le tableau ci-dessus. La publication CMS, les variantes publiques de l’image et le devis final reçu après cette publication ont fait l’objet de vérifications distinctes ; leur réussite ne repose pas sur la seule fusion GitHub ou sur les tests locaux.
