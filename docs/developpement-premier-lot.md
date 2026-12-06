# Premier lot de développement

> Compte rendu historique. Pour l’état actuel des 17 pages et d’IONOS, consulter [le suivi de refonte](etat-refonte.md).

5 décembre 2026 — Maquette validée par le commanditaire. L’adresse de réception retenue est `info@jlm-chauffage.fr` ; IONOS est confirmé comme fournisseur.

## Réalisé dans le code

- Accueil issu de la maquette approuvée, logo et médias authentiques conservés.
- Pages `/prestations`, `/climatisation`, `/les-pompes-a-chaleur-pac` et `/les-chaudieres-gaz`, sur leurs adresses historiques et à partir des sources relevées.
- Page `/contact` accessible avec champs étiquetés, email ou téléphone, erreurs détaillées, maintien de la saisie et protection contre le double clic.
- Traitement PHP : validation serveur, origine autorisée, limitation des abus, idempotence, configuration privée et aucune réussite inventée lorsque l’envoi échoue.
- Pages HTML initiales complètes, titres et descriptions propres, canoniques du domaine existant, données structurées limitées aux coordonnées observées, page 404 et redirections prévues.
- Préproduction non indexable par défaut. Les liens vers les onze pages non encore développées pointent explicitement vers le site actuel ; ils ne masquent pas des contenus manquants derrière des pages vides.
- Compilation de production bloquée tant que la couverture des 17 URL et les prérequis ne sont pas satisfaits. Aucun sitemap partiel de production n’est publié.

## Vérifications du premier lot

Les tests Node contrôlent les six routes, le HTML rendu, les liens/médias locaux, les canoniques, les redirections, les 404, l’absence d’exposition du PHP par le serveur d’aperçu et le refus de compiler un site incomplet en production.

Les tests PHP injectent un transport fictif ; aucun email réel n’est envoyé par cette suite. Ils couvrent les coordonnées obligatoires, les données invalides, les injections d’en-tête, la limitation du corps, les origines, les quotas, le stockage privé, le verrouillage, l’échec du transport, les réponses incertaines et les reprises sans doublon. Le résultat d’exécution fait foi dans GitHub Actions ; la présence des tests ne suffit pas à les déclarer réussis.

Contrôle manuel effectué dans Chrome : accueil et page climatisation à 1440 et 390 px ; contact aux largeurs 360, 390, 768 et 1440 px, sans débordement constaté. Le passage d’une prestation au devis, la validation email ou téléphone et le refus explicite d’envoi sur le serveur local ont été vérifiés avec des données fictives. La saisie et la possibilité de réessayer restent disponibles après erreur.

Résultat archivé : [GitHub Actions — exécution 47500068643](https://github.com/watelet/JLM-CHAUFFAGE/actions/runs/47500068643), commit `582c387460e09e53fb6ed3f16772fe232bd51ee5` : cinq scénarios Node réussis, syntaxe PHP valide et **58 assertions PHP réussies**, avec transport fictif et sans email réel.

Les tests et le navigateur de développement ne valident pas encore le serveur Apache/IONOS, la délivrabilité ni la réception dans la boîte réelle. Les cibles Lighthouse et l’audit d’accessibilité complet restent à mesurer sur les pages finales.

## Hébergement observé et décisions restantes

L’interface IONOS consultée avec l’accord du commanditaire montre le site public sous **MyWebsite Plus**. Un espace Web séparé existe dans une autre offre du compte : 50 Mo, accès SFTP et PHP 8.3 pour un domaine connecté. Cela constitue une piste à qualifier, pas une validation de capacité ni une autorisation de réaffecter un domaine ou des fichiers existants. Aucun identifiant d’accès ou numéro de contrat ne figure dans ce document public.

Avant la mise en ligne : vérifier l’usage de cet espace et la compatibilité des règles Apache, finaliser les onze contenus restants et les mentions de confidentialité, confirmer les droits des médias, conserver la vérification Search Console, préparer une préproduction protégée, configurer un expéditeur appartenant au contrat IONOS et vérifier une réception réelle. Sauvegarder le site et préparer le retour arrière avant la bascule. Les DNS et les enregistrements de messagerie ne sont pas modifiés dans ce lot.

L’envoi réel depuis le domaine public et la réception effective doivent suivre immédiatement la publication, conformément au [cahier des charges](cahier-des-charges-refonte.md). La recette de production demeure ouverte jusqu’à ces contrôles ; ce lot représente le démarrage du développement, pas une refonte terminée.
