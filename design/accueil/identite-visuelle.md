# Identité visuelle et proposition d’accueil JLM CHAUFFAGE

Relevé du **5 décembre 2026** sur [le site actuel](https://www.jlm-chauffage.com/), en application du [cahier des charges](../../docs/cahier-des-charges-refonte.md).

L’objectif est de conserver la reconnaissance de JLM CHAUFFAGE tout en améliorant la lisibilité, la navigation et la présentation des prestations sur mobile et ordinateur. Les valeurs ci-dessous distinguent l’existant observé des choix de conception.

## 1. Identité observée

| Élément | Relevé |
|---|---|
| Logo | Fichier authentique de **612 × 281 px**, associant le nom JLM et son identité graphique. |
| Couleurs du logo | Pixels dominants : **bleu `#0085C7`** et **orange `#F78F34`**. |
| Titres et appels à l’action | Bleu **`#087FA8`** relevé dans les styles du site. |
| Texte | Gris **`#585858`**. |
| Liens | Rouge **`#CE1417`**. |
| Navigation | Teinte **`#6E596F`**. |
| Typographies | **Yanone Kaffeesatz** pour les titres ; **Helvetica / Arial** pour le corps. |
| En-tête | Hauteur d’environ **273 px** sur la vue de l’accueil à 1440 px. |
| Visuels | Photographies d’équipements, d’installations et d’intervention reprises du site. Leur présence sur le site ne prouve pas les droits de réutilisation ni leur statut de chantier réalisé par JLM. |
| Positionnement | Chauffage, climatisation, ventilation et plomberie ; offre pour l’habitat et les bâtiments professionnels. |
| Repère historique | La mention **« à votre service depuis 1995 »** est présente sur le site. |

### Coordonnées affichées

- **772 route de Fléville, 54710 Ludres**.
- **03 83 25 72 00**.
- **info@jlm-chauffage.fr** : le domaine de messagerie `.fr` est conservé tel qu’affiché, distinct du domaine Web `.com`.

### Affichage mobile observé

Dans l’état testé de **la page d’accueil à 390 px**, la largeur de défilement du document (`scrollWidth`) atteint **768 px** : un débordement horizontal a été constaté. Cette observation concerne cette page et cet état précis, pas l’ensemble du site ni tous les appareils.

Captures de référence : [ordinateur à 1440 px](captures/existant-ordinateur.jpg) et [mobile à 390 px](captures/existant-mobile.jpg).

## 2. Éléments à préserver

- Le **logo original**, son dessin, ses proportions et ses couleurs, sans le redessiner.
- Le bleu et l’orange comme repères de marque, associés à une présentation technique et locale.
- Le nom JLM CHAUFFAGE, l’implantation à Ludres et la mention historique présente sur le site.
- Les familles de prestations, y compris les activités complémentaires et professionnelles.
- Les coordonnées et les liens vers les pages métiers existantes.
- Les photographies existantes utilisables, sans leur attribuer un client, un lieu ou une réalisation non documentés.

## 3. Adaptations proposées

| Choix | Application dans la maquette | But |
|---|---|---|
| Logo intact | En-tête plus compact et pied de page. | Conserver la reconnaissance et laisser davantage de place au contenu. |
| Bleu et orange préservés | Bleu de marque et accents orange ; usage limité de l’orange pour les textes. | Moderniser sans changer d’identité. |
| Bleu foncé `#173B50` | Titres et éléments structurants. | Renforcer la hiérarchie et la lisibilité. |
| Bleu d’action `#006DA3` | Boutons principaux. | Améliorer le contraste avec les libellés clairs. |
| Fond `#F3F7F9` | Sections secondaires, alternées avec du blanc. | Aérer la page et distinguer les groupes de contenu. |
| Typographie système | Corps et titres lisibles, sans chargement d’une police distante. | Simplifier le rendu et assurer une lecture confortable. |
| Mise en page responsive | Composition à 1440 px et empilement à 390 px, sans largeur fixe débordante. | Adapter réellement l’accueil au téléphone. |
| Navigation simplifiée | Accès aux prestations, à l’entreprise et au contact ; menu mobile ouvrable. | Faciliter l’orientation et la prise de contact. |

La nouvelle typographie et les couleurs complémentaires sont des **propositions de conception**, pas des valeurs prétendument issues du site actuel. Les contrastes, états de focus et dimensions tactiles doivent être contrôlés sur le prototype.

## 4. Structure de l’accueil proposé

1. **En-tête compact** : logo, navigation, téléphone et accès à la demande de devis.
2. **Introduction locale** : JLM CHAUFFAGE, chauffagiste à Ludres et projets autour de Nancy ; présentation des métiers, repère « depuis 1995 » et photographie existante.
3. **Trois prestations principales** : pompes à chaleur, climatisation et chauffage gaz, avec liens vers les pages actuelles correspondantes.
4. **Offre complémentaire et professionnelle** : plomberie, ventilation, traitement de l’eau et activités techniques ; préserver la diversité de l’offre.
5. **Présentation de l’accompagnement** : besoin, étude de la solution et intervention ; formulation à confirmer avec l’entreprise, sans engagement de délai inventé.
6. **Photographies des métiers** : visuels existants présentés sans faux récit de chantier, adresse de client ou résultat chiffré.
7. **Contact** : coordonnées, téléphone et accès au devis, puis pied de page avec les liens utiles.

Les textes évitent les qualifications non vérifiées, les notes clients inventées, les anciens prix, les aides financières non actualisées et les promesses de disponibilité permanente.

## 5. Périmètre de la maquette

La maquette [HTML locale](index.html) présente **une proposition d’accueil responsive**, à examiner en priorité à **1440 px et 390 px**. Elle n’est pas publiée et comporte une directive `noindex`. Les liens métiers pointent vers les URL actuelles ; le menu mobile doit être fonctionnel.

Cette étape ne comprend **aucun formulaire réel ni envoi de demande**. Un accès au contact ne doit pas simuler une réception réussie. Les tests de formulaire en production prévus au cahier des charges restent exigibles lors de la publication du futur site.

Aucun score Lighthouse ni gain de classement n’est affirmé pour cette maquette. La conception allégée constitue une intention technique qui devra être mesurée pendant le développement.

## 6. Points à confirmer avant publication

- Droits de réutilisation des photographies et identification des véritables réalisations JLM.
- Exactitude actuelle des coordonnées, prestations, horaires éventuels et zone d’intervention autour de Nancy.
- Maintien de la mention historique et justificatifs des qualifications ou certifications qui seraient ajoutées.
- Correspondance entre les étapes d’accompagnement proposées et le fonctionnement réel de l’entreprise.
- Comparatif visuel avant/après, contraste, absence de débordement, navigation au clavier et comportement sur un téléphone réel.

Le relevé sert de référence à la maquette et aux futurs choix de développement ; la recette complète du site reste définie dans le cahier des charges.
