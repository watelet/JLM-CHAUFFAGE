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

L’architecture produit du HTML statique avec Node.js 22 ou supérieur, sans dépendance à installer. Le site est hébergé sur IONOS Web Plus et le formulaire PHP envoie les devis par SMTP authentifié. IONOS MyWebsite Plus, qui hébergeait l’ancien site, est conservé pour le retour arrière ; ce dépôt ne le résilie pas.

```sh
node scripts/build.mjs
node scripts/preview.mjs
```

L’aperçu s’ouvre sur `http://127.0.0.1:8766`. Il affiche une version de travail non indexable, et refuse explicitement les envois de devis. Pour tester le véritable traitement, configurer PHP en préproduction selon le guide ci-dessous.

```sh
node --test tests/*.test.mjs
php tests/contact.php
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

La commande `node scripts/build.mjs --production` refuse volontairement une livraison tant que les 17 URL n’ont pas leur contenu et que les prérequis de publication ne sont pas validés. Aucune automatisation ne déploie le site public. Le paquet IONOS est verrouillé par défaut et ne contient aucun secret. Les secrets, la configuration réelle et les messages des clients restent hors GitHub.

