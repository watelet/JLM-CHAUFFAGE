# Inventaire des contenus prioritaires

Relevé du 5 décembre 2026 pour la refonte de JLM CHAUFFAGE, selon le [cahier des charges](cahier-des-charges-refonte.md). Lecture du HTML public des six pages : réponse HTTP **200**, sans changement d’URL, et canonique identique à l’URL consultée dans chaque cas. Les titres ci-dessous viennent de cette lecture directe ; les résultats d’un moteur peuvent être plus anciens.

Le fichier [priority-pages.json](../src/content/priority-pages.json) prépare quatre pages métiers. Il conserve leurs chemins et reprend les informations utiles dans des textes réorganisés. Il ne constitue pas une confirmation commerciale indépendante, une validation juridique ou une recette de publication.

## Pages et décisions éditoriales

### Prestations

Source : [page actuelle](https://www.jlm-chauffage.com/prestations). Titre HTML : **Chauffage et climatisation à Nancy et Ludres – JLM**. Libellé visible : « Prestations & Produits ». Aucun H1 trouvé dans le HTML lu ; sections en H3.

Préserver l’offre habitat et professionnelle : chaudières et poêles à gaz, PAC, climatisation, eau chaude, chauffage industriel, ventilation, désenfumage, aspiration, incendie, air comprimé, plomberie, accessibilité et traitement de l’eau. La page modernisée donne un accès explicite aux pages métiers. Ne pas transformer la simple mention du solaire en offre détaillée sans confirmation ; ne pas promettre l’efficacité d’un traitement antitartre.

### Climatisation

Source : [page actuelle](https://www.jlm-chauffage.com/climatisation). Titre HTML : **Installation climatisation à Nancy et Ludres – JLM**. H1 : **Installation de climatisation à Nancy et Ludres**.

Préserver la distinction monosplit, multisplit, gainable ; l’étude du bâtiment, des emplacements, du bruit, des condensats et des accès ; le parcours demande, étude/devis, pose, mise en service. Les publics particuliers et professionnels sont explicites. Garder les liens PAC et contact. Les galeries illustrent des configurations : elles ne prouvent ni l’auteur, ni la localisation, ni les droits de chaque photo. Aucune économie garantie n’est reprise.

### Pompes à chaleur

Source : [page actuelle](https://www.jlm-chauffage.com/les-pompes-a-chaleur-pac). Titre HTML : **Installation pompe à chaleur à Nancy et Ludres – JLM**. H1 : **Installation de pompe à chaleur à Nancy et Ludres**.

Préserver l’étude préalable, l’air/eau, la géothermie conditionnée au terrain, l’eau chaude thermodynamique et le déroulement du projet. Maintenir le lien vers la climatisation air/air. La performance dépend du bâtiment et du fonctionnement : aucun rendement ou montant d’aide promis. Un témoignage daté du 23 novembre 2021 est présent ; sa reprise attend la source et les conditions d’utilisation. Ne pas le transformer en chantier documenté.

### Chaudières gaz

Source : [page actuelle](https://www.jlm-chauffage.com/les-chaudieres-gaz). Titre HTML actuel : **Remplacement chaudière gaz à Nancy et Ludres – JLM**. Libellé visible : « Les différents types de CHAUDIERES GAZ ». Aucun H1 trouvé ; le corps commence par un H2.

Préserver remplacement, installation, entretien et distinction réseau de gaz naturel / stockage propane. Écarter les anciennes références fiscales, interdictions non revérifiées, comparaisons de prix, économies de 25 à 40 %, allégations environnementales générales et agrément GrDF non justifié. La liste de marques annoncées doit être confirmée avant reprise : Viessmann, Frisquet, ELM Leblanc, Chappée, Saunier Duval, Vaillant, Chaffoteaux, De Dietrich, Remeha, Atlantic. Aucun partenariat fabricant n’est déduit.

### Contact

Source : [page actuelle](https://www.jlm-chauffage.com/contact). Titre HTML : **Devis chauffage et climatisation à Ludres – Contact JLM**. H1 : « Pour nous contacter : ».

Relevé : 772 route de Fléville, 54710 Ludres ; 03 83 25 72 00 ; info@jlm-chauffage.fr. Horaires affichés : lundi–jeudi 8 h 30–12 h 30 / 13 h 30–17 h 30 ; vendredi jusqu’à 16 h 30 ; week-end fermé, avec des libellés allemands à corriger. Une agence à Raucourt et des secteurs supplémentaires sont annoncés : confirmer leur actualité avant publication. Le lien « En voir plus » mène à `/instant-plaisir` : cible à examiner. Aucun formulaire n’a été envoyé pendant ce relevé.

### Mentions légales

Source : [page actuelle](https://www.jlm-chauffage.com/mentions-legales). Titre HTML : **Mentions légales – JLM Chauffage à Ludres**. H1 : « Mentions Légales ».

Informations affichées : SARL, capital 47 600 €, RCS Nancy / SIREN 400 640 934, TVA FR82 400 640 934, directeur de publication Philippe Watelet. À recouper avant publication. Les taux horaires, règles de facturation, taux de TVA et gratuité du devis restent à confirmer ; aucun n’est repris dans les pages métiers. La rubrique données personnelles utilise contact@jlm-chauffage.fr, distinct de l’adresse commerciale. Le futur texte doit décrire les traitements réels et l’hébergement retenu, pas recopier automatiquement l’ancien.

## Parcours et liens à préserver

- Les six chemins consultés restent inchangés. Chaque page métier reçoit un H1 clair et un accès à `/contact` ; les pages climatisation et PAC se relient entre elles.
- La navigation actuelle relie aussi `/newpage` (chauffage industriel et tertiaire), `/les-centrales-dair`, `/reseaux-incendie`, `/le-traitement-de-leau`, `/les-poeles-a-gaz`, `/les-chaudieres-fioul`, `/notion-bruit-acoustique`, `/newpage25da59e1`, `/newpageff6c84e2` et `/partenaires`. Ces destinations n’ont pas été inventoriées en détail ici : leur maintien doit être couvert par la matrice complète de migration.
- Téléphone à rendre cliquable : `tel:+33383257200`. Courriel commercial relevé : `mailto:info@jlm-chauffage.fr`. Ne pas remplacer le domaine `.fr` par celui du site `.com`.
- Ne pas reprendre le lien d’édition `/?ed=true` dans la nouvelle navigation. Conserver un lien permanent vers les informations légales.

## Points restant à confirmer

L’offre actuelle de chaque métier, la zone exacte, les horaires et agences, la prise en charge des marques, les qualifications, les droits des médias, les tarifs et les mentions légales exigent une confirmation adaptée. Leur présence sur le site prouve leur publication actuelle, pas leur exactitude indépendante. Aucun label, note d’avis, financement, délai d’intervention ou prix nouveau n’est ajouté au JSON.

La recette du nouveau site reste distincte de cet inventaire. Après publication, l’affichage réel, l’envoi du formulaire et la réception effective doivent être vérifiés immédiatement, comme prévu au cahier des charges.
