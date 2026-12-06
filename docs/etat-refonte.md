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

Le commanditaire a créé l’hébergement **Web Plus le 6 décembre 2026** ; son état actif a été confirmé. Un certificat **SSL Starter Wildcard inclus, propre à Web Plus**, a également été confirmé. Après autorisation explicite du commanditaire concernant les conditions SSL, IONOS a accepté sa configuration pour `jlm-chauffage.com` et `*.jlm-chauffage.com`. Le certificat est désormais indiqué comme **sécurisé et géré par IONOS, avec une validité jusqu’au 5 juin 2027**. Cet état dans l’interface ne suffit pas à valider le fonctionnement HTTPS de la préproduction.

Le paquet de préproduction intégrant CM2C a été chargé dans Web Plus aux formats TAR et ZIP. **L’extraction du ZIP est confirmée.** Les dossiers `public/` et `private/` sont séparés ; les fichiers HTML des 17 pages historiques, la page 404, les règles `.htaccess`, le fichier robots et les dossiers API et ressources sont visibles. La destination de l’adresse de contrôle vers `public/` a été confirmée dans l’interface. Son accès HTTPS échoue encore : **l’accès authentifié, l’exécution PHP et le nouveau formulaire ne sont pas validés**. La configuration privée reste hors du dépôt et des paquets.

L’accueil du site existant `www.jlm-chauffage.com` a été rechargé avec succès en HTTPS et son contenu actuel est visible. Le `.com` demeure dans l’ancien contrat ; le transfert interne n’est pas validé. La continuité du service et de la messagerie devra être contrôlée lors de la future bascule. Le domaine `.fr`, ses boîtes et ses redirections doivent être préservés ; la réception des demandes reste prévue à `info@jlm-chauffage.fr`. Aucun achat, transfert de domaine ou résiliation n’a été effectué par l’agent.

Les essais réels précédents ont vérifié le circuit du formulaire du site actuel et, séparément, l’acheminement de l’adresse de réception prévue. Ils **ne valident pas le nouveau formulaire PHP**. Les références et preuves détaillées restent dans le dossier privé.

La réponse du conseiller IONOS transmise le 6 décembre 2026 confirme que l’ancien certificat dépend de MyWebsite Plus : son maintien après résiliation par un simple transfert vers Pack Email est écarté. Le certificat inclus dans Web Plus constitue une solution distincte, dont le fonctionnement sur la future destination reste à vérifier. Le courrier commercial et les détails de compte restent hors du dépôt public.

Le transfert administratif du domaine et le remplacement du site public sont deux opérations distinctes. Si le transfert est nécessaire pour obtenir une préproduction HTTPS sur Web Plus, examiner ses conditions nouvelles et préparer le maintien ou le rétablissement de l’association MyWebsite avant de l’exécuter. Tester la préproduction avant de remplacer le site public. La bascule vers la refonte doit viser le dossier `public/` et être suivie immédiatement des contrôles d’affichage, d’envoi et de réception. La résiliation de MyWebsite constitue une opération distincte, avec sa propre date d’effet et les précautions de sauvegarde et de retour arrière.

## Conditions restant à satisfaire avant publication

1. Obtenir un accès HTTPS utilisable sur la destination de préproduction, puis vérifier les protections, le contenu servi et l’exécution réelle de PHP sur Web Plus.
2. Tester le nouveau formulaire et sa réception réelle dans la boîte prévue ; préparer cet accès pour le contrôle immédiat après bascule.
3. Compléter les modalités de conservation, les autres validations des mentions légales et des contenus, ainsi que les droits des médias.
4. Préserver la vérification Search Console et les paramètres de messagerie ; préparer la sauvegarde et le retour arrière.
5. Terminer les contrôles d’accessibilité, d’affichage et de performance sur la cible finale.
6. Après publication, enchaîner immédiatement affichage réel, envoi d’une demande de test et vérification de sa réception. **La livraison reste ouverte tant que ces résultats ne correspondent pas aux attendus.**

La garde de publication n’est pas levée par les tests locaux. Voir le [cahier des charges](cahier-des-charges-refonte.md), la [migration SEO](migration-seo.md), le [formulaire](formulaire-ionos.md) et la [préparation IONOS](preparation-ionos.md).
