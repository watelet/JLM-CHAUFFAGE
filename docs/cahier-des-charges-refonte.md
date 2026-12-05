# Cahier des charges de la refonte de JLM CHAUFFAGE

Version 1.0 — 5 décembre 2026  
Site de référence : https://www.jlm-chauffage.com/  
Dépôt : https://github.com/watelet/JLM-CHAUFFAGE

## 1. Objectif et périmètre

Moderniser le site de JLM CHAUFFAGE en conservant son identité, ses contenus utiles et ses acquis de référencement. La refonte doit faciliter les appels et les demandes de devis, renforcer la visibilité sur les prestations réellement assurées à Ludres et dans le secteur de Nancy, et améliorer l’expérience mobile.

Le périmètre comprend l’inventaire de l’existant, la conception, les contenus, le développement, la migration SEO, le formulaire, la mesure des contacts et la recette. Le présent document fixe le travail à réaliser ; il ne signifie pas que le nouveau site est développé, validé ou publié.

Le site reste en français et conserve le domaine `www.jlm-chauffage.com`. Les particuliers et les clients professionnels doivent retrouver les prestations qui les concernent. Une boutique, un espace client et un système de réservation sont hors périmètre initial.

### Ordre des priorités

| Priorité | Résultat attendu |
|---|---|
| P0 — Préservation | Identité reconnaissable, continuité des URL et des contenus utiles, réception fiable des demandes, possibilité de retour arrière. |
| P1 — Visibilité et usage | Accueil plus pertinent pour Ludres et Nancy, pages métiers claires, chargement mobile plus rapide, accessibilité et navigation améliorées. |
| P2 — Développement | Réalisations documentées, enrichissement des contenus techniques et ajustements fondés sur les résultats après lancement. |

## 2. Situation de référence mesurée

Audit réalisé le **5 décembre 2026** dans Google Search Console sur la propriété **`https://www.jlm-chauffage.com/`**, recherche **Web**, tous pays et appareils. La période effectivement affichée est le **14 septembre au 3 décembre 2026**, avec le filtre « 3 mois ».

| Indicateur | Valeur de référence |
|---|---:|
| Clics issus de Google | 194 |
| Impressions dans Google | 13 653 |
| Taux de clics moyen | 1,4 % |
| Position moyenne | 21,9 |
| Clics vers l’accueil | 140, soit environ 72 % du total |

| Recherche | Position moyenne | Impressions | Clics |
|---|---:|---:|---:|
| jlm chauffage | 1,9 | 375 | 43 |
| jlm chauffage ludres | 1,6 | 46 | 6 |
| chauffagiste ludres | 3,4 | 111 | 6 |
| plombier ludres | 5,7 | 144 | 3 |
| chauffagiste nancy | 10,8 | 699 | 5 |
| installation climatisation nancy | 18,9 | 28 | 0 |
| pompe à chaleur nancy | 18,8 | 10 | 0 |

Pour « chauffagiste nancy », la page affichée dans le rapport est l’accueil. Les pages `/les-centrales-dair` et `/les-chaudieres-fioul` obtiennent respectivement **5 337 impressions / 3 clics / position 36,2** et **3 290 impressions / 14 clics / position 15,2**.

La comparaison des 28 derniers jours disponibles aux 28 précédents indique **55 clics contre 78**, soit environ **−29 %**, et une position moyenne de **22,8 contre 21,7**. Sur « jlm chauffage », les clics passent de 19 à 7 alors que la position passe de 1,8 à 1,7. Cette baisse ne démontre donc pas une dégradation générale du classement. Les dates exactes de cette comparaison n’ont pas été relevées : ne pas leur substituer des dates supposées.

### État technique constaté

- **17 pages indexées** ; une URL exclue pour redirection, `/home`. Le statut de redirection ne suffit pas à caractériser une erreur ; sa destination reste à vérifier.
- Sitemap `/sitemap.xml` lu avec succès le **1er décembre 2026**, avec 17 pages découvertes.
- **17 URL HTTPS**, aucune URL non HTTPS signalée ; aucune action manuelle ni alerte de sécurité affichée.
- Données Core Web Vitals insuffisantes sur mobile et ordinateur : aucune conclusion de conformité terrain ne peut être tirée.
- Test PageSpeed de l’accueil du **5 décembre 2026** : mobile simulé Moto G Power / 4G lente, Lighthouse 13.6.0 ; performance **66/100**, LCP **7,5 s**, TBT **90 ms**, CLS **0**, accessibilité **87/100**, bonnes pratiques **96/100**, SEO **92/100**.
- Pistes du test : ressources bloquant l’affichage, JavaScript et CSS inutilisés, priorité de chargement de l’image principale, alternatives textuelles et noms accessibles manquants.

### Interprétation à conserver pendant le projet

La position 21,9 est une moyenne, pas un rang permanent. Les recherches techniques larges contribuent à cette moyenne ; les résultats de marque et de proximité constituent déjà un acquis. Les impressions par page ne doivent pas être additionnées pour reconstituer le total de la propriété ; les requêtes visibles ne représentent pas nécessairement tous les clics, notamment en raison de l’anonymisation. Les faibles impressions d’une page ne mesurent pas la demande totale du marché. Le présent audit ne couvre pas les performances de la fiche Google Maps.

## 3. Identité à préserver et relevé préalable

**Avant de concevoir les écrans**, constituer un dossier de référence avec des captures de l’accueil et des pages principales sur mobile et ordinateur, ainsi qu’un inventaire des contenus et médias. Relever les éléments réellement présents : logo, couleurs, typographies, photographies, navigation, ton et mise en avant des prestations. Aucune valeur de couleur ni police exacte n’a été mesurée pendant l’audit Search Console.

| Élément | À conserver | À moderniser |
|---|---|---|
| Marque | Nom JLM CHAUFFAGE, logo authentique, ancrage local et caractère technique. | Lisibilité du logo, proportions et cohérence des en-têtes et pieds de page. |
| Couleurs et typographies | Couleurs de reconnaissance relevées sur l’existant. | Contraste, tailles et hiérarchie ; tout changement de police ou de palette doit rester identifiable dans le comparatif. |
| Visuels | Photos réelles d’installations et réalisations utilisables, avec leurs droits. | Cadrage, qualité, dimensions et compression adaptées aux écrans. |
| Contenus | Prestations et informations pertinentes pour les clients particuliers et professionnels. | Organisation, orthographe, actualité, concision et liens entre pages. |
| Relation client | Téléphone, coordonnées, proximité et expertise vérifiées. | Appels à l’action clairs : « Appeler » et « Demander un devis ». |

Produire un comparatif avant/après de l’accueil et d’une page prestation aux largeurs 390 px et 1440 px. La modernisation doit être identifiable dans la mise en page sans substituer une marque générique à JLM. Les visuels générés ou de banque d’images ne doivent pas être présentés comme des chantiers de l’entreprise.

## 4. Architecture et contenus attendus

### Navigation proposée

**Accueil · Prestations · Réalisations · L’entreprise · Contact / Devis**. Les intitulés de navigation peuvent être clarifiés sans modifier les URL existantes. Les nouvelles pages ne sont créées que si leur contenu apporte une réponse distincte et documentée.

| Page ou ensemble | Contenu et rôle attendus |
|---|---|
| Accueil `/` | Identifier immédiatement JLM, son activité et sa zone d’intervention ; présenter les principales prestations, les preuves vérifiées, des réalisations et les accès au téléphone et au devis. |
| Prestations `/prestations` | Orienter vers chauffage, entretien, PAC, climatisation, ventilation, plomberie et prestations professionnelles réellement proposées. |
| Chauffage et entretien | Distinguer installation, remplacement, entretien et dépannage selon l’offre confirmée. Expliquer le déroulement d’une intervention et les équipements pris en charge. |
| Climatisation `/climatisation` | Présenter les solutions, l’installation et les services réellement disponibles, avec des exemples locaux et un accès au devis. |
| PAC `/les-pompes-a-chaleur-pac` | Expliquer les besoins couverts, les contraintes d’installation et l’accompagnement proposé. Les aides, prix et promesses de rendement doivent être vérifiés avant publication. |
| Plomberie, ventilation et prestations professionnelles | Rendre l’offre compréhensible pour son public ; conserver notamment le traitement de l’air et les réseaux incendie si ces prestations sont maintenues. |
| Réalisations | Présenter uniquement des chantiers documentés : contexte, travaux, équipements et localisation publiable. Ne pas inventer de cas client pour remplir une page. |
| L’entreprise | Expliquer l’expérience, l’équipe, l’implantation et les qualifications actuelles avec des informations confirmées. |
| Contact `/contact` | Coordonnées, horaires et zone vérifiés, téléphone cliquable, formulaire accessible et consignes de réponse correspondant à l’organisation réelle. |
| Informations légales | Maintenir `/mentions-legales` et prévoir les informations de confidentialité correspondant aux traitements effectivement mis en place. |

Chaque page métier doit répondre aux questions d’un prospect : service proposé, public concerné, secteur couvert, déroulement, preuves de savoir-faire et moyen de contact. Relier les contenus fioul et traitement de l’air aux services pertinents. Leur faible taux de clics ne justifie pas une suppression automatique.

### Axe local prioritaire

Renforcer d’abord l’accueil pour les recherches de chauffagiste à Ludres et autour de Nancy, sans créer immédiatement une seconde page concurrente pour la même intention. Clarifier le titre, le titre principal et la présentation de l’offre ; ajouter des preuves d’interventions locales vérifiables. Ne pas créer de pages quasi identiques pour chaque commune ni prétendre disposer d’agences inexistantes. L’étendue réelle de la zone d’intervention doit être confirmée par l’entreprise.

Les coordonnées du site et de la fiche Google doivent être cohérentes. L’audit et les éventuelles modifications de cette fiche constituent un complément à organiser ; son classement n’a pas été mesuré ici.

## 5. Protection des acquis SEO et migration

### Inventaire initial des URL

Les 17 URL ci-dessous ont été relevées dans le rapport de performances. Le développeur doit les confronter au sitemap, à une exploration du site et à l’inventaire des pages indexées avant migration. Les clics servent à prioriser la préservation, pas à décider seuls d’une suppression.

| Chemin actuel | Clics sur la période | Décision par défaut |
|---|---:|---|
| `/` | 140 | Conserver et enrichir en priorité. |
| `/les-chaudieres-fioul` | 14 | Conserver ; actualiser et relier aux services. |
| `/prestations` | 12 | Conserver ; améliorer l’orientation. |
| `/contact` | 9 | Conserver ; garantir la réception des demandes. |
| `/climatisation` | 7 | Conserver et enrichir. |
| `/les-centrales-dair` | 3 | Conserver ; préciser l’offre professionnelle. |
| `/newpage25da59e1` | 3 | Identifier le contenu avant toute décision. |
| `/reseaux-incendie` | 3 | Conserver ; confirmer l’offre actuelle. |
| `/mentions-legales` | 3 | Conserver et actualiser les informations. |
| `/le-traitement-de-leau` | 2 | Conserver ; vérifier les affirmations techniques. |
| `/les-poeles-a-gaz` | 2 | Conserver ; confirmer l’offre actuelle. |
| `/les-chaudieres-gaz` | 1 | Conserver et relier aux services. |
| `/notion-bruit-acoustique` | 1 | Conserver ; relier à la climatisation/ventilation. |
| `/newpage` | 0 | Identifier le contenu avant toute décision. |
| `/newpageff6c84e2` | 0 | Identifier le contenu avant toute décision. |
| `/partenaires` | 0 | Conserver si partenariats vérifiés. |
| `/les-pompes-a-chaleur-pac` | 0 | Conserver et enrichir ; visibilité mesurée limitée. |

Ajouter `/home` à la matrice de migration en relevant sa destination actuelle. Inclure les images, documents et autres adresses utiles découverts lors de l’inventaire. Aucun renommage de `newpage*` pour des raisons esthétiques sans analyse de son contenu et de ses liens.

Pour chaque URL, consigner : contenu actuel, statut HTTP, titre, description, URL canonique, cible prévue, maintien ou redirection, justification et résultat du test. Conserver les adresses par défaut. Si un changement est nécessaire, utiliser une redirection permanente vers l’équivalent pertinent, sans boucle ni chaîne évitable ; ne pas tout renvoyer vers l’accueil. Mettre à jour les liens internes et le sitemap. Conserver les redirections au moins un an, idéalement durablement, et maintenir la vérification Search Console. [Guide Google sur les migrations](https://developers.google.com/search/docs/crawling-indexing/site-move-with-url-changes?hl=fr)

### Exigences des pages produites

- Contenu principal et liens disponibles dans le HTML initial, par génération statique ou rendu serveur ; éviter de dépendre d’un rendu JavaScript seul pour les contenus essentiels.
- Un titre de page descriptif et une description propres à chaque page ; un titre principal clair et des sous-titres cohérents. Employer les termes des clients naturellement, sans accumulation de mots-clés.
- URL canonique cohérente, domaine HTTPS préféré, liens internes fonctionnels et véritable page 404 pour une adresse inconnue.
- Sitemap limité aux pages canoniques indexables ; absence de `noindex` ou de blocage involontaire en production. Protéger la préproduction de l’indexation.
- Données structurées d’entreprise locale correspondant aux informations visibles et confirmées. Contrôler leur validité ; ne pas inventer de notes, d’avis ou d’établissements. Ce balisage ne garantit pas un affichage enrichi. [Documentation LocalBusiness](https://developers.google.com/search/docs/appearance/structured-data/local-business?hl=fr)
- Préserver les contenus et médias utiles ; apporter des corrections factuelles plutôt que recopier des tarifs, aides ou certifications devenus inexacts.

## 6. Parcours de contact et exigences fonctionnelles

### Appel et demande de devis

Le téléphone et le bouton de devis sont faciles à trouver sur mobile et ordinateur. Les boutons ne masquent ni le contenu ni les commandes du navigateur. Les liens téléphoniques ouvrent le numéro confirmé ; les liens de courriel utilisent l’adresse confirmée. Ne pas modifier le domaine de messagerie par déduction à partir du domaine du site.

Le formulaire demande le nom, un moyen de réponse au minimum, la commune ou le code postal, le type de besoin et le message. Les champs obligatoires sont limités et identifiés. Ne pas demander de données sensibles ou de pièces jointes dans la première version sans besoin établi.

- Valider les champs dans le navigateur et côté serveur ; afficher des erreurs précises sans perdre la saisie.
- Transmettre réellement la demande vers la destination choisie ; un lien `mailto:` ne remplace pas le traitement du formulaire.
- Afficher une confirmation uniquement après acceptation effective par le service d’envoi ; gérer le refus, l’indisponibilité et les doubles clics sans faux succès.
- Prévoir une protection antispam proportionnée et une limitation des abus, accessibles aux visiteurs.
- Conserver les secrets dans la configuration serveur. Ne jamais exposer de clé d’envoi dans le navigateur ou dans GitHub.
- Informer l’utilisateur de l’usage de ses données ; fixer la destination, les accès et la durée de conservation avant mise en production. Les services tiers et les traceurs éventuels doivent être documentés.
- N’afficher aucun engagement de délai, astreinte ou dépannage permanent non confirmé par JLM.

### Accessibilité et affichage

Toutes les fonctions doivent être utilisables au clavier, avec un focus visible, des noms accessibles pour les commandes, des champs correctement étiquetés et des messages d’erreur compréhensibles. Fournir des alternatives textuelles adaptées aux images utiles et des alternatives vides pour les images purement décoratives. Garantir un contraste lisible, le zoom à 200 % et l’absence de défilement horizontal accidentel aux largeurs testées.

## 7. Performance et architecture technique

Choisir une architecture simple à maintenir, compatible avec les pages HTML indexables et le traitement serveur du formulaire. Documenter le choix de l’hébergement, du service d’envoi, les coûts connus, les commandes d’installation, de construction et de déploiement. Aucun fournisseur ni framework n’est imposé par ce document.

### Objectifs de recette en laboratoire

Sur l’accueil, une page métier représentative et le contact, exécuter trois tests Lighthouse mobiles comparables sur la version de production : chargement initial, simulation 4G lente, même version d’outil et même configuration pour la série. Archiver les rapports et retenir la médiane par indicateur.

| Critère de projet | Cible |
|---|---:|
| Performance Lighthouse mobile | Au moins 90/100 |
| LCP, apparition du contenu principal | Au plus 2,5 s |
| CLS, stabilité de l’affichage | Au plus 0,1 |
| TBT, temps de blocage en laboratoire | Au plus 200 ms |
| Accessibilité et SEO Lighthouse | Au moins 95/100 chacun, avec vérification manuelle complémentaire |

Ces seuils de recette sont des objectifs du projet, pas une promesse de classement. En usage réel, viser LCP ≤ 2,5 s, INP ≤ 200 ms et CLS ≤ 0,1 au 75e percentile, séparément par type d’appareil lorsque les données sont suffisantes. Le TBT ne remplace pas l’INP ; un test Lighthouse réussi ne valide pas les Core Web Vitals réels. [Définitions et seuils Web Vitals](https://web.dev/articles/vitals?hl=fr)

Prioriser le média principal sans chargement différé, adapter les formats et tailles d’images, réserver leurs dimensions, limiter les polices et scripts, supprimer les ressources inutilisées et configurer le cache. Éviter les vidéos automatiques et les effets lourds qui ne servent pas le parcours client. Un éventuel écart aux objectifs doit être expliqué et traité avant de déclarer la recette conforme.

## 8. Livrables attendus et déroulement

| Étape | Livrable vérifiable |
|---|---|
| Inventaire | Captures de référence, charte relevée, contenus et médias, matrice des URL, données SEO de départ. |
| Conception | Accueil et page métier en mobile/ordinateur, navigation, comparatif avant/après et correspondance avec l’identité relevée. |
| Contenus | Textes finalisés, titres et descriptions par page, justificatifs des informations commerciales et droits des médias. |
| Développement | Code versionné, instructions reproductibles, configuration d’exemple sans secret, formulaire opérationnel et préproduction. |
| Préparation de migration | Matrice définitive des URL, redirections, sauvegarde, procédure de déploiement et retour arrière. |
| Publication et recette immédiate | Vérifications sur le domaine réel, véritable envoi du formulaire, réception contrôlée et compte rendu de recette. |
| Suivi | Comparaisons à J+7, J+28 et J+90, corrections priorisées sur les données observées. |

Les choix visuels sont comparés à l’existant avant développement complet. Préparer les accès et moyens de contrôle nécessaires avant publication afin d’enchaîner celle-ci et la recette de production sans attente intermédiaire.

## 9. Critères d’acceptation

| Référence | Contrôle obligatoire | Preuve attendue |
|---|---|---|
| R01 — Identité | Logo authentique, palette relevée, visuels et présentation reconnaissables. | Comparatifs avant/après mobile et ordinateur et liste des adaptations. |
| R02 — Contenus | Coordonnées, horaires, prestations, zone, tarifs et qualifications vérifiés ; aucun contenu provisoire. | Inventaire éditorial renseigné, sources ou confirmation de l’entreprise. |
| R03 — URL | Toutes les URL inventoriées ont une décision et un résultat attendu ; aucun contenu utile perdu par accident. | Matrice complétée et contrôle HTTP de chaque maintien/redirection. |
| R04 — Indexation | Pages cibles accessibles, canoniques cohérentes, sitemap et liens valides, aucune exclusion accidentelle. | Résultats d’exploration et contrôles sur le site publié. |
| R05 — Parcours | Menu, prestations, téléphone, devis, retour d’erreur et confirmation fonctionnent. | Scénarios exécutés sur mobile et ordinateur. |
| R06 — Accessibilité | Clavier, focus, étiquettes, alternatives, contraste et zoom contrôlés. | Rapport automatique et vérifications manuelles. |
| R07 — Performance | Objectifs du protocole de la section 7 atteints. | Rapports des trois pages et médianes de la série. |
| R08 — Données | Validation serveur, protection antispam, secrets protégés et traitement documenté. | Tests positifs/négatifs et vérification de configuration sans révéler de secret. |
| R09 — Production | Formulaire réellement transmis et reçu à la destination prévue après publication. | Référence de test, horodatage, statut d’envoi et confirmation de réception effective. |
| R10 — Continuité | HTTPS et domaine opérationnels, services de messagerie préservés, retour arrière disponible. | Contrôles de déploiement et référence de sauvegarde. |

Tester les écrans à 360, 390, 768 et 1440 px ; vérifier Chrome, Firefox et Safari dans des versions récentes, ainsi qu’au moins un téléphone réel. Une simulation de taille seule ne remplace pas ce dernier contrôle.

## 10. Publication et recette de production sans jalon intermédiaire

**Exigence du commanditaire : la publication doit être immédiatement suivie d’une vérification d’affichage en production avec envoi réel de données et contrôle du résultat attendu. Le travail n’est pas terminé avant cette validation. Aucun jalon intermédiaire ne doit séparer ces opérations.**

### Avant la bascule

Préparer la sauvegarde du site et des réglages nécessaires, la version de retour arrière, le destinataire du formulaire et l’accès permettant de vérifier sa réception. Tester le déploiement en préproduction. Relever les paramètres DNS utiles et préserver ceux de la messagerie lors du changement d’hébergement. Tous les prérequis nécessaires à la recette doivent être disponibles à ce stade.

### Séquence immédiatement après publication

1. Ouvrir le domaine public réel sur ordinateur et mobile ; vérifier accueil, navigation, images, prestations, contact et absence de contenu provisoire.
2. Vérifier HTTPS, réponse des pages importantes, redirections, URL canoniques, sitemap et absence de blocage d’indexation involontaire.
3. Envoyer depuis le véritable formulaire publié une demande clairement identifiée : `TEST REFONTE JLM — [date et référence]`, avec des coordonnées de test contrôlées. Vérifier les champs, la confirmation et la destination réelle.
4. **Contrôler la réception effective** dans la boîte ou le système prévu, avec le contenu et l’horodatage attendus. Le message « envoyé » à l’écran et l’acceptation par un prestataire d’envoi ne suffisent pas.
5. Vérifier un cas invalide et l’absence de faux succès ; contrôler les liens téléphoniques sans déclencher d’appel inutile. Exécuter le protocole de performance et les contrôles d’affichage prévus.
6. Consigner les résultats et les anomalies ; corriger puis retester les scénarios affectés. En cas d’indisponibilité ou de perte des demandes, appliquer le retour arrière préparé puis vérifier le service rétabli.

Si la réception ou un contrôle obligatoire reste invérifiable, indiquer explicitement le point bloquant et laisser la recette ouverte. Ne pas annoncer une livraison terminée. Les rapports publics doivent masquer les données personnelles et ne contenir aucun identifiant de connexion ; les preuves complètes restent dans un emplacement privé approprié.

## 11. Mesure des résultats après lancement

Suivre séparément les recherches de marque, les prestations locales et les sujets techniques. Conserver des comparaisons homogènes de période, pays, appareil et type de recherche ; tenir compte de la saisonnalité avant d’attribuer une variation à la refonte.

- **J+7 :** erreurs HTTP, redirections, formulaire, sitemap, alertes Search Console et premiers signes d’exclusion accidentelle.
- **J+28 :** clics, impressions et taux de clics par recherche/page, particulièrement « chauffagiste nancy », les recherches de Ludres, climatisation et PAC ; comparer à 28 jours équivalents.
- **J+90 :** bilan des demandes utiles, évolution des pages métiers, performances réelles si disponibles et priorités d’enrichissement.

Prévoir les événements `demande_devis_envoyee` et `clic_telephone`, sans transmettre le contenu du formulaire ni les coordonnées à l’outil de mesure. Le premier ne se déclenche qu’après acceptation effective de l’envoi ; le second compte une intention d’appel, pas un appel abouti. Compléter par les demandes réellement reçues et qualifiées par JLM, en excluant les tests.

Les objectifs commerciaux chiffrés seront fixés après établissement de cette mesure. Aucun rang Google, volume de devis ou maintien strict des positions ne peut être garanti par la refonte. Les vérifications immédiates de production ne remplacent pas ce suivi différé.

## 12. Informations à obtenir pendant la préparation

| Élément | Décision ou vérification nécessaire |
|---|---|
| Identité | Fichier du logo, droits des photos, couleurs et typographies réellement utilisées. |
| Offre actuelle | Prestations maintenues, secteurs desservis, horaires, délais annoncés et qualifications à jour. |
| Contenus historiques | Sens des trois URL `newpage*`, destination de `/home`, documents et médias à reprendre. |
| Contact | Coordonnées à afficher, destinataire des devis, service d’envoi et accès de vérification de réception. |
| Exploitation | Hébergement et domaine, sauvegarde, procédure de retour arrière, personne chargée des contenus. |
| Mesure et données | Outil de suivi retenu, configuration respectueuse des choix des visiteurs, conservation et accès aux demandes. |

Ces éléments n’empêchent pas la préparation des maquettes et de l’inventaire, mais les informations correspondantes doivent être confirmées avant leur publication. Ne pas mettre de mots de passe, clés API, données de prospects ou preuves privées dans ce dépôt public.

## 13. Sources et traçabilité

- [Site existant](https://www.jlm-chauffage.com/) : référence d’identité et de contenu à inventorier avant développement.
- [Google Search Console — performances](https://search.google.com/u/2/search-console/performance/search-analytics?resource_id=https%3A%2F%2Fwww.jlm-chauffage.com%2F) : chiffres relevés le 5 décembre 2026 ; accès réservé au compte autorisé, rapport évolutif.
- [Google Search Console — indexation](https://search.google.com/u/2/search-console/index?resource_id=https%3A%2F%2Fwww.jlm-chauffage.com%2F) : état des pages, mise à jour affichée au 30 novembre 2026 ; HTTPS et expérience consultés avec des mises à jour au 4 décembre.
- [PageSpeed Insights — accueil mobile](https://pagespeed.web.dev/analysis/https-www-jlm-chauffage-com/ileygqfydrwavx6p0c5ml9?form_factor=mobile&hl=fr) : test du 5 décembre 2026, résultat ponctuel.
- Les objectifs, priorités et critères d’acceptation ci-dessus sont les exigences proposées pour ce projet, distinctes des observations chiffrées de l’audit.
