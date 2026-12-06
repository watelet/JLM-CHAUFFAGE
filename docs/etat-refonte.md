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
| PHP | 61 assertions métier et 22 assertions HTTP réussies sur GitHub : point d’entrée réel, message MIME capturé localement, répétition sans doublon, erreurs et configuration privée. Aucun courriel réel envoyé. |
| Lighthouse mobile | Neuf passages terminés : médianes de 100/100 en performance, accessibilité et SEO sur accueil, climatisation et contact ; CLS nul, LCP médian entre 902 et 1 127 ms. Simulation locale GitHub, pas mesure de l’hébergement final. |

Le protocole Lighthouse mesure trois fois l’accueil, une page métier et le contact. Il retient les médianes de performance, accessibilité, SEO, LCP, CLS et TBT, avec les seuils du cahier des charges. Les [contrôles du code et du formulaire](https://github.com/watelet/JLM-CHAUFFAGE/actions/runs/47527692246) et les [mesures Lighthouse](https://github.com/watelet/JLM-CHAUFFAGE/actions/runs/47527692233) ont réussi sur le code `be44b9bdb2bc25311c2c53ba57ee9d03da8ea789`. Les rapports et leurs limites sont décrits dans [la vérification locale](verification-locale.md).

Ces résultats ne remplacent pas les contrôles du véritable hébergement, de Firefox/Safari, d’un téléphone physique, d’un lecteur d’écran ou du clavier virtuel, qui restent non validés. Ils ne constituent pas une recette de production.

## Hébergement et réception des demandes

Une préproduction isolée a été préparée et protégée. Sa configuration privée reste hors du dépôt et des paquets. Le HTTPS utilisable et l’accès authentifié restent à établir avant ouverture. Le site existant et sa messagerie restent en service. Les corrections de finalisation ne sont pas déclarées installées sur l’hébergement tant qu’un nouveau transfert et son contrôle n’ont pas été constatés.

Les essais réels précédents ont vérifié le circuit du formulaire du site actuel et, séparément, l’acheminement de l’adresse de réception prévue. Ils **ne valident pas le nouveau formulaire PHP**. Les références et preuves détaillées restent dans le dossier privé.

Le 6 décembre 2026, le commanditaire a transmis la réponse d’un conseiller IONOS : le certificat actuel dépend de MyWebsite Plus, et son maintien après résiliation ne peut pas être obtenu par un simple transfert du domaine vers Pack Email. Cette piste est donc écartée. Un hébergement Web avec SSL inclus est proposé ; il paraît compatible avec l’architecture du nouveau site, sous réserve de qualification et de tests sur la cible. Le nom exact de l’offre, son coût complet et les modalités de migration restent à clarifier avant engagement, notamment au regard des [conditions publiques IONOS](https://www.ionos.fr/hebergement/hebergement-web). Le courrier commercial et les détails de compte restent hors du dépôt public. Aucun transfert, achat ou résiliation n’a été réalisé.

## Conditions restant à satisfaire avant publication

1. Confirmer l’hébergement et le HTTPS, puis vérifier la préproduction protégée et l’exécution réelle de PHP.
2. Tester le nouveau formulaire et sa réception réelle dans la boîte prévue ; préparer cet accès pour le contrôle immédiat après bascule.
3. Compléter les modalités de conservation, les autres validations des mentions légales et des contenus, ainsi que les droits des médias.
4. Préserver la vérification Search Console et les paramètres de messagerie ; préparer la sauvegarde et le retour arrière.
5. Terminer les contrôles d’accessibilité, d’affichage et de performance sur la cible finale.
6. Après publication, enchaîner immédiatement affichage réel, envoi d’une demande de test et vérification de sa réception. **La livraison reste ouverte tant que ces résultats ne correspondent pas aux attendus.**

La garde de publication n’est pas levée par les tests locaux. Voir le [cahier des charges](cahier-des-charges-refonte.md), la [migration SEO](migration-seo.md), le [formulaire](formulaire-ionos.md) et la [préparation IONOS](preparation-ionos.md).
