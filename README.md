# JLM CHAUFFAGE

Projet de refonte du site Internet de JLM CHAUFFAGE avec Codex Web.

## Site publié

Le nouveau site est en ligne sur [www.jlm-chauffage.com](https://www.jlm-chauffage.com/) depuis le **6 décembre 2026 à 22 h 45, heure de Paris**. Les 17 adresses historiques, les canoniques et la validation Google sont conservées ; la messagerie `.fr` et ses DNS sont inchangés.

La vérification immédiatement après publication a réussi : **46 contrôles HTTP**, **34 contrôles d’affichage dans Chrome** sur les 17 pages à 1 440 × 1 000 et 360 × 800 px, puis une demande réelle du formulaire public reçue à **22 h 46** au nom de **JLM Chauffage**, à destination de `info@jlm-chauffage.fr`. La largeur mobile est simulée : elle ne remplace pas un téléphone physique ni les autres navigateurs. Voir les [résultats et limites de la mise en ligne](docs/etat-refonte.md).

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

L’architecture produit du HTML statique avec Node.js 22 ou supérieur ; Node.js 24 est utilisé en intégration continue. Les dépendances sont verrouillées dans `package-lock.json` : Decap CMS 3.19.0, Sharp pour les images et un client SFTP pour la publication des contenus. Le site est hébergé sur IONOS Web Plus et le formulaire PHP envoie les devis par SMTP authentifié. IONOS MyWebsite Plus, qui hébergeait l’ancien site, est conservé pour le retour arrière ; ce dépôt ne le résilie pas.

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

La commande `npm run build:production` refuse une livraison initiale tant que les 17 URL et les prérequis de `config/release.json` ne sont pas validés et que la configuration privée du formulaire est absente. Le paquet IONOS reste verrouillé par défaut et ne contient aucun secret. Le workflow de publication des contenus décrit ci-dessous est préparé, mais sa configuration et son activation restent à réaliser. Les secrets et les messages des clients restent hors GitHub.


## Administration : architecture et état d’activation

L’administration est préparée dans ce dépôt. **Cette documentation ne constitue pas une confirmation de son activation sur IONOS, de l’installation de l’application GitHub, ni du fonctionnement de Matomo.** Les contrôles historiques de mise en ligne cités plus haut concernent le site précédent cette évolution ; ils ne valent pas recette de ces nouveaux modules.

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
3. Vérifier l’aperçu, passer le statut du brouillon à **Prêt**, puis choisir **Publier → Publier maintenant** et confirmer. Le mode `editorial_workflow` fusionne le contenu dans `main` ; le workflow de publication pourra alors le construire, le vérifier et le transférer une fois activé.
4. Vérifier la réussite de la publication et effectuer la recette réelle décrite à la fin de ce document. Un enregistrement GitHub ou une fusion ne prouve pas à lui seul que le site est en ligne.

Le workflow se déclenche sur les changements de `src/content/**` dans `main`, ou par lancement manuel `workflow_dispatch` sur `main`. Les branches de brouillon ne déclenchent pas la publication. Un ajout isolé dans la médiathèque ne suffit pas non plus : le média sera publié lorsqu’un contenu publié l’utilisera. Une modification technique hors des contenus demande un lancement explicite du workflow ou la procédure de déploiement appropriée.

### Images et optimisation automatique

Les nouveaux fichiers sont enregistrés dans `src/assets/uploads/`. Les photos déjà présentes restent sélectionnables avec leur chemin `/assets/...`. Les imports acceptent JPEG, PNG et WebP ; le champ CMS limite la taille à 15 Mo. Les fichiers animés, SVG et autres formats ne sont pas acceptés comme nouvelles photos.

Decap convertit les imports en WebP, qualité 82, avec retrait des métadonnées. Il ne leur impose pas de dimensions : cela évite d’agrandir les petites images avant leur traitement définitif. À chaque construction, `scripts/prepare-media.mjs` utilise Sharp pour :

- vérifier le fichier, ses dimensions et sa signature ; refuser les fichiers invalides, animés, supérieurs à 20 Mo ou à 40 millions de pixels ;
- respecter l’orientation, conserver les proportions et limiter l’image à 1 600 pixels dans chaque dimension, sans agrandissement ni recadrage du fichier ;
- produire plusieurs tailles adaptées aux écrans dans `assets/generated/`, avec leurs dimensions réelles et un `srcset` ;
- utiliser des noms dépendant du contenu des fichiers pour éviter qu’un ancien visuel reste en cache après remplacement.

Les variantes publiées sont générées à partir des médias versionnés dans GitHub. Le transfert des contenus n’expose pas le dossier d’import brut. Le choix « Remplir le cadre » dans une page agit sur la présentation ; « Image entière » conserve tout le visuel dans le cadre.

## Activation de Decap Turbo

Utiliser l’offre **Free**, limitée à **un site et un siège**, sans activer d’essai Pro, d’option payante ou de stockage externe. L’offre impose actuellement un plafond de 2 500 requêtes CMS par jour et par organisation ; ce compteur concerne les opérations de l’administration, pas les visiteurs du site. Vérifier les conditions affichées lors de l’inscription dans la [documentation Decap Turbo](https://decapcms.org/docs/turbo-billing/).

L’activation reste à faire :

1. Connecter le compte GitHub du propriétaire à Decap Turbo et créer le site dans l’offre Free.
2. Installer l’application GitHub uniquement sur **`watelet/JLM-CHAUFFAGE`**, en vérifiant les autorisations réellement affichées. Ne pas lui donner accès à tous les dépôts par défaut.
3. Définir `main` comme branche de publication et `src/admin/config.yml` comme configuration du dépôt. Autoriser l’origine exacte de l’administration de production, `https://www.jlm-chauffage.com` ; ajouter une autre origine seulement si un aperçu authentifié l’exige.
4. Copier `config/admin.example.json` vers `config/admin.json`, puis renseigner l’identifiant public réel du site Turbo et passer `enabled` à `true`. Ce fichier est ignoré par Git. `matomoUrl` reste vide tant que le tableau de bord n’est pas opérationnel.
5. Mettre à jour la configuration source `src/admin/config.yml` avec le même identifiant public, contrôler le résultat généré et l’enregistrer dans GitHub. La construction écrit ensuite sa configuration dans `dist/admin/`, sans modifier le fichier source suivi.

`generateAdminConfig()` est exporté par `scripts/generate-admin-config.mjs`. La commande `node scripts/generate-admin-config.mjs` génère par défaut les fichiers source de l’administration ; ne l’utiliser volontairement que lors d’un changement de configuration de l’éditeur. `npm run build` génère la configuration destinée à `dist/`.

Aucun mot de passe GitHub, jeton, secret OAuth ou identifiant SMTP ne doit figurer dans `config.yml`, `runtime-config.json` ou les fichiers publics. Tant que la configuration est désactivée ou incomplète, le portail indique que l’accès sécurisé reste à finaliser et ne charge pas l’éditeur.

## Statistiques Matomo sur IONOS

L’intégration prévoit **Matomo On-Premise**, installé séparément sur l’hébergement IONOS, avec une base de données dédiée. Le cœur libre fournit notamment visites, pages, sources de trafic, appareils, événements et temps réel. Aucun module premium, abonnement Matomo Cloud, enregistrement de session ou carte de chaleur payante n’est nécessaire à cette configuration. Le logiciel est libre ; la capacité et les ressources disponibles dans le contrat IONOS doivent être confirmées avant installation.

Avant activation, préparer une adresse dédiée avec HTTPS, par exemple `https://stats.jlm-chauffage.com/`, vérifier les [prérequis officiels](https://matomo.org/faq/on-premise/matomo-requirements/) de la version installée, créer la base et un utilisateur limité à cette base, puis terminer l’installation. Pour Matomo 6, les prérequis annoncés incluent PHP 8.1 ou supérieur et MySQL 8 ou MariaDB 10.6 ou supérieur. Les identifiants de base de données et de compte administrateur restent dans la configuration privée du service ; aucun jeton de lecture publique ne doit être ajouté au site.

Créer le site Matomo pour l’adresse publique réelle et relever son identifiant. Régler avant activation l’anonymisation IP, la durée de conservation, l’exclusion des visites internes et des environnements de travail, ainsi que l’accès authentifié aux rapports. Configurer l’[archivage automatique des rapports](https://matomo.org/faq/on-premise/how-to-set-up-auto-archiving-of-your-reports/), de préférence par une tâche CLI périodique adaptée aux possibilités du contrat IONOS. Le temps réel et les rapports agrégés ont des traitements différents : un événement reçu ne prouve pas que l’archivage des rapports fonctionne.

Copier `config/analytics.example.json` vers `config/analytics.json`, puis renseigner `baseUrl`, le véritable `siteId` et `enabled: true` seulement après ces vérifications. Le client accepte les hôtes dédiés prévus `stats.jlm-chauffage.com` ou `statistiques.jlm-chauffage.com`, en HTTPS. Ces paramètres sont publics. Dans `config/admin.json`, `matomoUrl` est uniquement l’adresse HTTPS de connexion au tableau de bord, sans identifiant, paramètre de session ni jeton.

Le code préparé demande l’accord du visiteur avant de charger Matomo. Accepter et refuser sont proposés, avec possibilité de modifier ensuite le choix dans le pied de page ; le choix est conservé pendant 180 jours. Les aperçus et l’administration sont exclus. Les textes saisis dans le formulaire, les coordonnées des demandeurs, les références de devis et les paramètres des URL ne sont pas transmis aux statistiques. Seuls des événements de contact génériques sont prévus, dont `jlm:quote-sent` après confirmation de transmission par le formulaire. Cet événement ne prouve pas la réception du courriel dans la boîte de destination.

## Configuration du workflow de publication

Le workflow [`.github/workflows/publish.yml`](.github/workflows/publish.yml) est destiné aux mises à jour du site déjà installé. **Les variables, secrets, droits et vérifications IONOS restent à configurer ; leur présence dans ce dépôt ne les active pas dans GitHub.** Il utilise l’environnement GitHub `production` et sérialise les publications pour éviter deux transferts simultanés.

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

La cible actuellement verrouillée dans le code est le répertoire **`/jlm-production-20261206/public`**, pour **`https://www.jlm-chauffage.com`**, dans le dépôt `watelet/JLM-CHAUFFAGE`, branche `main`. Confirmer cette correspondance dans IONOS avant activation. Il ne s’agit pas du dossier racine de tout l’hébergement. Le transfert des contenus ne modifie ni les DNS et la messagerie `.fr`, ni le traitement PHP et sa configuration SMTP privée.

Pour GitHub, prévoir un **compte SFTP seul**, distinct de l’accès SSH principal, affecté uniquement à ce dossier public. Si IONOS présente ce dossier comme la racine virtuelle `/` du compte, ajouter explicitement `"sftpRoot": "/"` dans `JLM_PUBLICATION_CONFIG`. Conserver `publicDirectory` à `/jlm-production-20261206/public` : il désigne toujours la cible physique autorisée. Sans `sftpRoot`, les chemins SFTP actuels restent inchangés. Aucun changement de racine automatique n’est tenté après une erreur.

L’adaptateur convertit seulement les chemins internes à cette cible vers les chemins virtuels du compte ; il n’expose aucune commande de shell. Avant toute écriture, le script relit les 17 pages existantes et vérifie leurs adresses canoniques et leur état de production. Il contrôle aussi le reçu `build-info.json` s’il existe, sans le modifier. Une page manquante, un lien symbolique ou une identité de site différente bloque la publication avant la création des sauvegardes. Ces vérifications ne lisent ni le PHP du formulaire, ni la configuration SMTP. Le rapport distingue `publicDirectory` et `sftpRoot`.

La restriction IONOS s’applique au protocole SFTP : elle ne crée pas une séparation entre les scripts PHP d’un même espace Web. Ce compte peut donc accéder aux fichiers publics du dossier, dont `api/`, même si notre script de publication les exclut. Ne pas présenter cette restriction comme une isolation complète des secrets du serveur face à un compte compromis ; une telle garantie demanderait une zone de dépôt non exécutable avec publication contrôlée côté serveur, ou un hébergement réellement séparé. Voir la [précision officielle IONOS sur les comptes restreints](https://www.ionos.fr/assistance/hosting/ftp-zugaenge-einrichten-und-verwalten/creer-un-compte-sftp/ssh/).

Le workflow installe les dépendances verrouillées, exécute les tests, construit avec `--content-release`, construit uniquement le commit demandé et vérifie qu’aucun contenu ou intrant publiable n’a changé depuis celui-ci, puis transfère les seuls fichiers publics autorisés. Une modification de documentation ou une photo importée mais non utilisée ne bloque pas cette demande. Le script prépare une zone de transfert et une sauvegarde protégées, vérifie les empreintes des fichiers et la disponibilité du remplacement atomique par fichier. Il contrôle ensuite les 17 pages publiques, leurs canoniques, les liens, images, fichiers SEO et la réponse 404. En cas d’échec après modification, il tente une restauration ; le rapport indique si cette restauration a réellement abouti. Ne pas supprimer la sauvegarde avant validation de la recette.

Le rapport `.local/publication/report.json` est prévu comme artefact GitHub conservé 30 jours. Il n’inclut pas les identifiants de connexion. Il distingue le résultat technique du transfert de la vérification manuelle de réception du formulaire (`formReceipt: manual_verification_required`). Un workflow vert ne remplace donc pas cette dernière étape.

## Recette réelle après activation et publication

Effectuer ces contrôles **directement après la publication, le même jour, sans considérer une étape intermédiaire comme une livraison terminée** :

1. Ouvrir le site HTTPS en production sur ordinateur et à une largeur mobile. Vérifier les 17 pages, les nouvelles photos, les menus, les boutons, les liens, les ancres et les métadonnées SEO ; préciser si le mobile est seulement simulé.
2. Depuis `/admin/`, ouvrir une session autorisée, enregistrer une modification de test identifiable en brouillon et constater son enregistrement dans GitHub ainsi que l’absence de changement public. Vérifier l’aperçu, puis publier une modification appropriée et constater sa mise en ligne réelle. Restaurer les éventuels contenus de test par le même circuit.
3. Envoyer depuis le navigateur une demande de devis clairement marquée comme test. Vérifier la référence affichée et la réception réelle à `info@jlm-chauffage.fr`, au nom de **JLM Chauffage**, sans inscrire le contenu du message dans le dépôt.
4. Vérifier l’absence de requête Matomo avant accord et après refus ; après accord, constater la visite et un événement de test dans les rapports en temps réel. Contrôler ensuite le retrait de l’accord et l’absence de données personnelles dans les requêtes. Prévoir un contrôle des rapports agrégés après l’archivage.
5. Consigner le commit, la date et l’heure de Paris, les écrans et parcours contrôlés, la réception du devis, le résultat des statistiques et les limites observées. Si un résultat manque, la livraison reste incomplète.

Les tests automatisés locaux utilisent des frontières DOM, HTTP ou SMTP contrôlées. Ils ne démontrent ni une connexion Decap Turbo réelle, ni un transfert SFTP IONOS réel, ni la réception d’un devis, ni l’arrivée de données dans Matomo. À ce stade, aucune réussite de ces nouveaux parcours en production n’est revendiquée.
