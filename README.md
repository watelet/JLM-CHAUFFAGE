# JLM CHAUFFAGE

Projet de refonte du site Internet de JLM CHAUFFAGE avec Codex Web.

## Référence

https://www.jlm-chauffage.com/

## Cahier des charges

Le [cahier des charges de la refonte](docs/cahier-des-charges-refonte.md) rassemble l’audit SEO du 5 décembre 2026, les exigences de préservation de l’identité et des URL, les priorités de développement et les critères de recette, dont l’envoi réel du formulaire et la vérification de sa réception immédiatement après publication.

## Objectif

Site professionnel en français, adapté aux téléphones et ordinateurs : accueil, entreprise, prestations, réalisations, contact et demande de devis.

Prestations : chauffage, pompes à chaleur, climatisation, ventilation et plomberie.

Vérifier les coordonnées, qualifications, tarifs et contenus avant publication. Ne pas inventer de certifications, d’avis clients ou de réalisations.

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

## Développement — premier lot

Le site est en cours de développement. Ce premier lot comprend l’accueil validé, le catalogue des prestations, les pages climatisation/PAC/chaudières gaz et le contact. Les onze autres pages historiques restent à reprendre avant publication.

L’architecture produit du HTML statique avec Node.js 22 ou supérieur, sans dépendance à installer. L’envoi des devis est prévu avec PHP 8.2 ou supérieur sur un hébergement compatible. IONOS MyWebsite Plus, utilisé actuellement, et l’espace Web PHP du compte sont deux environnements distincts ; leur bascule n’est pas effectuée par ce dépôt.

```sh
node scripts/build.mjs
node scripts/preview.mjs
```

L’aperçu s’ouvre sur `http://127.0.0.1:8766`. Il affiche une version de travail non indexable, et refuse explicitement les envois de devis. Pour tester le véritable traitement, configurer PHP en préproduction selon le guide ci-dessous.

```sh
node --test tests/*.test.mjs
php tests/contact.php
```

- [État du développement et vérifications](docs/developpement-premier-lot.md)
- [Matrice des 17 URL et redirection historique](docs/matrice-migration.json)
- [Protection des acquis SEO](docs/migration-seo.md)
- [Formulaire et configuration privée](docs/formulaire-ionos.md)
- [Préparation du déploiement IONOS](docs/deploiement-ionos.md)

La commande `node scripts/build.mjs --production` refuse volontairement une livraison tant que les 17 URL n’ont pas leur contenu et que les prérequis de publication ne sont pas validés. Aucune automatisation ne déploie ce lot sur le site public. Les secrets, la configuration réelle et les messages des clients restent hors GitHub.

