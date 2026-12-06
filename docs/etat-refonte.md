# État de la refonte JLM CHAUFFAGE

## Site publié le 6 décembre 2026

Le nouveau site est en ligne depuis **22 h 45, heure de Paris**, sur **https://www.jlm-chauffage.com/**. Le domaine sans `www` et les accès HTTP redirigent vers cette adresse HTTPS. La publication a été expressément autorisée par le commanditaire après validation de la maquette et du formulaire en préproduction.

Les 17 pages historiques, l’identité visuelle, les coordonnées et les contenus repris du site existant sont conservés. CM2C est intégré aux mentions après désignation par le commanditaire, avec une conservation d’un an pour les demandes de devis.

## Recette réelle immédiatement après publication

La bascule a été suivie dans la même intervention des contrôles d’affichage, d’un envoi réel depuis le formulaire public et de sa réception dans le webmail.

| Contrôle | Résultat observé |
|---|---|
| Pages publiques | **17/17 HTTPS 200**, identiques octet pour octet au build et au manifeste de livraison. |
| Affichage dans Chrome | **34 contrôles** : les 17 pages à 1 440 × 1 000 px et à 360 × 800 px, sans débordement horizontal ni image cassée constatés ; un H1 par page. |
| Inspection visuelle | Accueil ordinateur/mobile, page climatisation complète sur ordinateur et résultat du formulaire mobile examinés. Menu mobile, fermeture avec Échap et retour à l’état fermé vérifiés. |
| Formulaire invalide | Coordonnées de réponse manquantes refusées ; saisie conservée, aucun faux succès. |
| Formulaire réel | Demande envoyée depuis le site public dans Chrome à 360 px, puis **reçue en boîte de réception à 22 h 46**. |
| Identité du courriel | **JLM Chauffage <formulaire@jlm-chauffage.com>**, destinataire **info@jlm-chauffage.fr**, adresse de réponse attendue, référence et corps complet avec accents vérifiés. |
| HTTP et ressources | **46/46 contrôles réussis**, dont 10 ressources publiques conformes. |
| SEO | 17 canoniques historiques HTTPS/www, balise Google existante, titres et descriptions propres, indexation autorisée et sitemap des 17 URL conservés. |
| Redirections et erreurs | HTTP et domaine sans www en 301 vers HTTPS/www ; `/home`, `/index.html` et variantes de pages testées conformes ; vraie 404. |
| Protection des fichiers | GET du formulaire 405 ; bibliothèques PHP 403 ; fichiers privés inaccessibles. Configuration SMTP hors racine Web, permissions 600. |
| Messagerie `.fr` | Aucun changement de boîte, de redirection ou de réglage ; ensembles DNS **MX, TXT, NS, A et AAAA strictement inchangés**. |

Le code livré a passé la [CI du site et du formulaire](https://github.com/watelet/JLM-CHAUFFAGE/actions/runs/47704343391) et les [contrôles Lighthouse](https://github.com/watelet/JLM-CHAUFFAGE/actions/runs/47704343347) sur `d32ddee`. Les commits suivants jusqu’à la publication consignent uniquement les résultats. Ces tests automatisés sont distincts de la réception réelle décrite ci-dessus.

## Exploitation et retour arrière

La production est installée dans un dossier distinct de la préproduction. L’aperçu conserve sa protection et son exclusion de l’indexation. Seuls les fichiers publics sont servis ; les mots de passe, configurations actives, références de test et preuves détaillées restent hors GitHub.

L’ancien projet MyWebsite, son contrat et la sauvegarde interne **Avant_refonte_WebPlus_2026-12-06**, créée à 22 h 14, sont conservés. Aucune résiliation n’a été effectuée. La procédure de retour arrière consiste à réassocier le `.com` au projet conservé, puis à vérifier le HTTPS et le formulaire antérieur ; les réglages `.fr` doivent rester inchangés. Cette restauration n’a pas été exercée et aucun export indépendant complet de MyWebsite n’est disponible.

## Portée de la validation

La recette de publication demandée est réussie. Le contrôle mobile correspond à une simulation de dimensions dans Chrome, pas à un téléphone physique ; Firefox, Safari, clavier virtuel et lecteur d’écran ne sont pas déclarés testés. Les contrôles techniques SEO ne garantissent pas une position dans Google ; les performances de recherche devront être observées dans Search Console après réexploration.

Voir la [matrice des URL](matrice-migration.json), la [migration SEO](migration-seo.md), le [formulaire](formulaire-ionos.md) et le [déploiement IONOS](deploiement-ionos.md).
