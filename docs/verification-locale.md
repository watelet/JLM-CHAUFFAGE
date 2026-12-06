# Mesures Lighthouse sur le runner GitHub

Ce contrôle mesure le rendu des pages avant choix et validation de l’hébergement. Il ne valide ni la mise en ligne, ni le certificat HTTPS public, ni Apache/PHP, ni l’arrivée d’une demande de devis. La recette réelle après publication reste obligatoire.

## Mesure et seuils

Le workflow `performance.yml` exécute **trois passages mobiles indépendants** sur l’accueil, `/climatisation` et `/contact`, soit neuf mesures. Chaque page est validée sur la médiane de chaque indicateur ; une mesure absente, invalide ou en erreur empêche la validation. Les seuils utilisent les valeurs non arrondies.

| Indicateur | Seuil de la médiane |
|---|---:|
| Performance | ≥ 90 / 100 |
| Accessibilité automatisée | ≥ 95 / 100 |
| SEO automatisé | ≥ 95 / 100 |
| LCP | ≤ 2 500 ms |
| CLS | ≤ 0,1 |
| TBT | ≤ 200 ms |

Lighthouse simule un mobile de 412 × 823 pixels, facteur d’échelle 1,75, réseau à 150 ms / 1 638,4 kbit/s et ralentissement CPU ×4. Chaque passage remet le stockage du navigateur à zéro. Le TBT est une mesure de laboratoire ; ce n’est pas l’INP des vrais visiteurs. Un bon score d’accessibilité automatisée ne remplace pas les contrôles clavier, lecteurs d’écran et contenus.

## Isolation du site public et des données

- Le serveur Node écoute **uniquement `127.0.0.1`**, sur un port éphémère, et refuse un autre en-tête `Host`.
- Le workflow démarre un nouveau Chrome temporaire du runner et cible uniquement les trois adresses locales fixées dans le script. Les ressources et le JavaScript du site sont locaux. Une politique CSP limite les chargements et envois à cette origine ; Lighthouse bloque les requêtes HTTPS et les adresses HTTP publiques JLM. La résolution DNS externe et les échanges Chrome en arrière-plan sont également désactivés pendant les mesures. Ce dispositif ne constitue pas un pare-feu réseau du runner ; toute future ressource externe devra être revue avant son ajout à l’audit.
- Le script Lighthouse refuse de démarrer hors d’un runner Linux hébergé par GitHub. Il ne lance jamais le Chrome personnel de l’utilisateur.
- Les pages sont rendues en mémoire via `renderPages(false)` : HTML de production, sans bandeau de travail ni `noindex`. Elles ne sont pas écrites dans `dist/` et aucun paquet de publication n’est créé.
- Aucun appel à `build({production:true})`, aucune modification d’`assertProductionReady`, aucun `config/release.json` factice et aucune lecture de configuration privée. Les conditions de publication restent inchangées.
- `/api/contact.php` renvoie toujours **503 avec `ok:false`**. Aucun PHP n’est exécuté, aucun transport email n’est appelé et aucune donnée de devis n’est saisie par Lighthouse.
- Le serveur expose seulement les pages en mémoire et les ressources publiques prévues. Les canoniques restent celles du futur domaine, mais les requêtes externes sont bloquées. Le `robots.txt` local autorise l’exploration pour mesurer le SEO de la fixture ; il n’est jamais écrit dans une version déployable.

Le serveur Node utilise gzip et des durées de cache représentatives des règles prévues. Il ne reproduit pas les délais réseau, le matériel, HTTP/2, le cache, TLS ou la charge du futur hébergement.

## Reproductibilité et lancement

Lighthouse **13.7.0** est verrouillé avec ses dépendances et empreintes d’intégrité dans `scripts/performance-deps/package-lock.json`. Le workflow utilise `npm ci --ignore-scripts`, Node 24 et l’image Ubuntu 24.04 de GitHub. Les versions effectives de Chrome, Node et de l’image du runner sont enregistrées dans `summary.json` : elles doivent être comparées avant d’attribuer un changement de score au site. Le matériel partagé et Chrome fourni par l’image peuvent évoluer ; les scores ne sont pas garantis identiques bit pour bit.

Le workflow se lance sur les changements pertinents du code et peut être relancé depuis **Actions → Lighthouse local — trois passages mobiles → Run workflow**. Il n’utilise ni PageSpeed Insights, ni un serveur Lighthouse distant, ni un hébergement public. Aucun secret GitHub n’est requis.

Les contrôles sans navigateur peuvent être exécutés localement :

```sh
node --test tests/performance.test.mjs
```

Ils vérifient l’interdiction du navigateur local, les médianes et limites, le rejet des rapports invalides, les réponses HTTP locales et le refus d’envoi. Le test HTTP requiert seulement l’autorisation d’ouvrir un port de boucle locale. Il n’est pas permis de définir artificiellement les variables du runner pour contourner l’interdiction de lancer Chrome sur le poste utilisateur.

## Rapports et confidentialité

Chaque passage produit son rapport JSON et HTML. `summary.json` contient les neuf séries de mesures et leurs médianes ; `summary.md` présente le bilan repris dans le résumé GitHub Actions. Un seuil dépassé ou une mesure incomplète fait échouer le contrôle, tout en conservant les rapports disponibles.

Les rapports sont joints au run comme artefact GitHub pendant **14 jours**. Leur accès dépend des droits du dépôt : **un artefact d’un dépôt public ne doit pas être considéré comme confidentiel**. Ils ne doivent contenir que les pages publiques de JLM et les données de mesure locales, jamais des devis, identifiants, cookies authentifiés ou configurations serveur. Aucune publication Pages ni transmission à un service de rapport externe n’est prévue.

## Résultats constatés le 5 décembre 2026

[Run GitHub terminé avec succès](https://github.com/watelet/JLM-CHAUFFAGE/actions/runs/47527692233), code `be44b9bdb2bc25311c2c53ba57ee9d03da8ea789`, Lighthouse 13.7.0, Chrome 158.0.8127.88 et Node 24.22.3. Les neuf rapports sont complets. Les valeurs ci-dessous sont les médianes de trois passages par page.

| Page | Performance | Accessibilité automatisée | SEO automatisé | LCP | CLS | TBT |
|---|---:|---:|---:|---:|---:|---:|
| Accueil | 100 | 100 | 100 | 904 ms | 0 | 0 ms |
| Climatisation | 100 | 100 | 100 | 1 127 ms | 0 | 0 ms |
| Contact | 100 | 100 | 100 | 902 ms | 0 | 0 ms |

Sur les neuf passages, la performance varie de 99 à 100, le LCP de 902 à 1 128 ms et le TBT de 0 à 132,5 ms ; aucun décalage d’affichage n’a été mesuré. Les scores automatisés d’accessibilité et de SEO valent 100 à chaque passage. Tous les seuils sont respectés sans arrondir les mesures avant comparaison.

Le premier contrôle avait révélé un repli tardif du menu mobile qui déplaçait le contenu. Le petit contrôleur externe est maintenant initialisé avant les styles et le contenu. La navigation sans JavaScript et la CSP sont préservées. Son chargement devient critique pour le rendu : vérifier aussi ce comportement sur le véritable hébergement.

Ces scores de laboratoire ne prédisent pas le classement Google, ne constituent pas une certification d’accessibilité et ne valident pas le futur hébergement ni la réception des devis. La recette réelle après publication reste ouverte.

## Références officielles vérifiées le 5 décembre 2026

- [Lighthouse 13.7.0, publication et historique](https://github.com/GoogleChrome/lighthouse/releases/tag/v13.7.0)
- [Paquet officiel npm](https://www.npmjs.com/package/lighthouse)
- [Version et minimum Node dans le paquet 13.7.0](https://github.com/GoogleChrome/lighthouse/blob/v13.7.0/package.json)
- [Options CLI et rapports Lighthouse](https://github.com/GoogleChrome/lighthouse/blob/v13.7.0/readme.md)
- [Chrome sans interface pour les contrôles CI](https://github.com/GoogleChrome/lighthouse/blob/v13.7.0/docs/headless-chrome.md)
- [Variabilité des mesures](https://github.com/GoogleChrome/lighthouse/blob/v13.7.0/docs/variability.md)
- [Navigateurs de l’image Ubuntu 24.04 GitHub](https://github.com/actions/runner-images/blob/main/images/ubuntu/Ubuntu2404-Readme.md)
