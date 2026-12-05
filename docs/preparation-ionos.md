# Paquet de préproduction IONOS

5 décembre 2026. La préparation produit un livrable local vérifiable ; elle ne transfère aucun fichier, ne modifie aucun domaine et ne valide pas l’hébergement.

## Construire le livrable

```sh
node scripts/build.mjs
node scripts/package-ionos.mjs
```

La seconde commande produit, dans `.local/` (ignoré par Git), un dossier `ionos-preproduction-<empreinte>`, une archive `.tar` et son fichier `.sha256`. L’empreinte dépend du contenu ; deux assemblages identiques donnent la même archive. Aucun chemin arbitraire n’est effacé lors d’une nouvelle préparation. Le manifeste indique le nombre d’octets des fichiers publics et les empreintes SHA-256 individuelles. Mesurer ce paquet final, puis prévoir l’espace nécessaire à une version de secours, aux journaux et aux fichiers techniques du formulaire : le quota observé de 50 Mo ne constitue pas à lui seul une qualification.

Sans paramètres, **le paquet refuse tous les accès** avec `Require all denied`. Il peut être stocké dans un nouveau dossier isolé, mais il n’est pas encore une préproduction consultable. Ne pas supprimer cette protection pour obtenir un aperçu public.

Après avoir relevé le chemin absolu réel du dossier privé et créé une destination HTTPS distincte, préparer la variante authentifiée :

```sh
node scripts/package-ionos.mjs \
  --auth-user-file /CHEMIN-REEL/jlm-preproduction/private/.htpasswd \
  --staging-origin https://SOUS-DOMAINE-DE-PREPRODUCTION
```

Ces valeurs sont des exemples à remplacer par les valeurs observées, sans les commettre dans le dépôt. Le script exige les deux paramètres ensemble, un fichier `.htpasswd` dans un dossier `private`, une origine HTTPS sans chemin et distincte de `jlm-chauffage.com` et `www.jlm-chauffage.com`. Il impose HTTP Basic, refuse les requêtes HTTP non chiffrées et les autres noms d’hôtes. Il conserve les directives `noindex` et les règles de routage. La reconnaissance de HTTPS par Apache doit être contrôlée sur la cible ; ne pas la remplacer par un en-tête fourni par le visiteur.

## Organisation à transférer

```text
nouveau-dossier-isole/
├── public/                 seule racine Web du sous-domaine
│   ├── .htaccess
│   ├── index.html
│   ├── assets/
│   └── api/
└── private/                hors de toutes les racines Web
    ├── .htaccess           refus d’accès supplémentaire
    ├── contact.example.php exemple inactif, sans secret
    ├── contact.php         à créer séparément sur la cible
    └── .htpasswd           à créer séparément sur la cible
```

Le paquet n’inclut ni `contact.php` privé actif ni `.htpasswd`. Il ne copie que les pages déclarées dans la construction, les ressources du site, les deux fichiers PHP publics attendus et les fichiers techniques explicitement autorisés. Il refuse les fichiers inattendus, liens symboliques, pages indexables et sorties de construction de production. Il ajoute seulement l’exemple de configuration connu ; les fichiers privés du poste ne sont pas consultés.

L’archive et les fichiers `manifest.json` et `INSTALLATION.txt` restent **hors de `public/`**. Décompresser dans un nouveau dossier, jamais à la racine d’un site déjà utilisé. Les permissions de l’archive sont `0755` pour les dossiers publics, `0644` pour les fichiers publics, `0700` pour `private/` et `0600` pour ses fichiers. Après un transfert fichier par fichier, recontrôler ces permissions selon le propriétaire et les droits réellement exigés par IONOS. Ne pas utiliser `777`.

IONOS documente la protection HTTP Basic via `.htaccess` et un chemin absolu `AuthUserFile`. Créer le fichier de mots de passe de façon interactive sur une cible disposant de SSH, par exemple `htpasswd -Bc /CHEMIN-REEL/private/.htpasswd NOM-CHOISI`, sans mettre le mot de passe dans la commande ou les journaux. L’option `-c` crée le fichier : ne pas la réutiliser pour ajouter un utilisateur à un fichier existant. Si seul SFTP est disponible, qualifier une méthode de création locale et de transfert du fichier chiffré sans exposer les identifiants. [Documentation IONOS](https://www.ionos.fr/assistance/hebergement/htaccess/mettre-en-place-une-protection-de-repertoire-a-laide-de-htaccess-et-ftp/)

Ne pas utiliser un outil IONOS qui remplacerait le `.htaccess` du projet : il supprimerait aussi les règles de routage. Ne pas protéger la racine partagée de tout l’hébergement. Le site MyWebsite et les services de messagerie existants doivent rester accessibles. [Limites de l’outil de protection des dossiers IONOS](https://www.ionos.fr/assistance/hebergement/gerer-lespace-disque/configurer-une-protection-de-dossiers-chez-11-ionos/)

Le domaine de test doit servir **la racine `public/`**, pas un sous-chemin tel que `/preprod/` : les liens et ressources du site utilisent des chemins depuis la racine. Le formulaire retrouve ainsi par défaut le dossier `private/` voisin de `public/`. Compléter la configuration selon [le guide du formulaire](formulaire-ionos.md), avec le domaine d’expédition vérifié dans le contrat, l’origine HTTPS de test et un secret généré séparément. La configuration et le stockage du formulaire restent hors de toute racine Web. Aucun secret n’entre dans GitHub.

## Contrôles sur la cible, avant de la déclarer prête

- Sans authentification : aucune page ni ressource du site n’est accessible ; avec HTTP Basic configuré, la réponse attendue est `401` et un défi d’authentification.
- En HTTPS avec les bons identifiants : les 17 adresses historiques répondent, les ressources s’affichent, `noindex` est présent, aucun défilement horizontal accidentel n’est constaté et le certificat est valide.
- Une adresse inconnue répond réellement `404`. `/home` et les variantes avec barre finale arrivent à leur destination en une redirection, sans boucle.
- Les fichiers privés, la bibliothèque PHP et les fichiers cachés ne sont pas téléchargeables. Un appel POST valide ne doit jamais exposer le code PHP.
- Le formulaire configuré valide les champs et transmet une demande clairement identifiée comme test ; vérifier sa réception effective à `info@jlm-chauffage.fr`. La réponse d’acceptation du service d’envoi ne prouve pas cette réception.
- Comparer les empreintes avec le manifeste et conserver les résultats d’exploitation et preuves de réception dans un emplacement privé.

Les six tests de `tests/package-ionos.test.mjs` vérifient la reproductibilité, les empreintes et permissions de l’archive, l’absence de configuration active embarquée, les protections et les refus de constructions ou entrées non conformes. Ils n’exécutent pas Apache et ne remplacent pas ces contrôles sur IONOS.

Un contrôle séparé exécute réellement les règles sur Apache local :

```sh
node tests/apache-routing.mjs
```

Le 5 décembre 2026, ce contrôle a réussi avec **Apache 2.4.67 : 17 routes et 62 vérifications**. Il couvre les réponses `200`, les variantes `/slug/` et `/slug.html`, `/index.html`, `/home`, une vraie `404`, le refus des fichiers cachés et de la bibliothèque PHP, le refus du paquet verrouillé, ainsi que les redirections HTTP de production vers HTTPS. Le rapport est enregistré dans `.local/apache-test/report-latest.json` ; le serveur temporaire est arrêté à la fin, y compris en cas d’échec. La fixture est copiée dans le dossier temporaire du système pour éviter les restrictions macOS sur `Documents`, puis supprimée.

Ce contrôle ne lance aucun traitement PHP et n’envoie aucun courriel. Ses requêtes restent sur `127.0.0.1`, avec un nom d’hôte simulé ; les redirections vers le domaine public ne sont pas suivies. Il ne valide donc ni le certificat IONOS, ni le formulaire PHP sur la cible, ni la réception réelle. Le script utilise par défaut `/usr/sbin/httpd` et `/usr/libexec/apache2` ; les variables `JLM_TEST_APACHE_BIN` et `JLM_TEST_APACHE_MODULES` permettent de sélectionner une autre installation Apache 2.4.

## Routes sans barre finale et Apache

`DirectorySlash` ajoute normalement une barre finale aux URL visant un dossier physique. Une règle de suppression de barre peut alors entrer en conflit si la réécriture interne n’a pas résolu le dossier vers un fichier. Ne pas déclarer une boucle certaine sans test et ne pas désactiver globalement `DirectorySlash` pour la contourner. [Comportement documenté d’Apache](https://httpd.apache.org/docs/2.4/mod/mod_dir.html#directoryslash)

La solution recommandée pour ce site statique est de produire `slug.html`, puis de réécrire en interne l’adresse historique `/slug` vers ce fichier. La variante `/slug/` doit rediriger vers `/slug`, et une demande explicite de `/slug.html` aussi. Pour cette dernière, une condition sur `THE_REQUEST` distingue la demande initiale du navigateur d’une réécriture interne et évite les boucles. Conserver `Options -Indexes -MultiViews`, des chemins de ressources absolus depuis la racine et un vrai `ErrorDocument 404`. Le résultat doit être testé avec Apache et les règles réellement déployées. [Variables et réécritures Apache](https://httpd.apache.org/docs/2.4/mod/mod_rewrite.html)

## Publication ultérieure

Ce paquet est exclusivement une préproduction. Il ne faut pas le charger sur le domaine public ni simplement enlever sa protection. La version de production est construite après validation des prérequis, sauvegarde et préparation du retour arrière, selon [le guide de déploiement](deploiement-ionos.md).

Après la future publication, les vérifications d’affichage, l’envoi réel depuis le domaine public et le contrôle de réception doivent suivre immédiatement dans la même intervention, sans jalon intermédiaire. Tant que ces résultats ne correspondent pas aux attendus, la recette de production reste ouverte.
