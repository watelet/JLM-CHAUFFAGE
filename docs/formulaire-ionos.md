# Formulaire de contact sur IONOS

## Activation et réception en production

Le SMTP est désormais actif sur le **site public**. Le **6 décembre 2026 à 22 h 46**, une demande envoyée depuis le formulaire public dans Chrome au format mobile a été reçue en boîte de réception : **JLM Chauffage <formulaire@jlm-chauffage.com>**, destination **info@jlm-chauffage.fr**, adresse de réponse attendue et corps complet avec accents. Le refus d’une saisie sans moyen de réponse a aussi été vérifié avant l’envoi. La configuration et le mot de passe restent hors racine Web et hors dépôt, avec des permissions 600. Les preuves et références détaillées sont privées.

La validation de préproduction relatée ci-dessous est une étape antérieure, complétée par cette recette réelle après publication.

## État et destination

Le serveur PHP conserve `mail()` natif par défaut et propose un transport SMTP authentifié explicite, avec PHPMailer 7.4.1. **La préproduction IONOS utilise désormais SMTP**, avec la destination confirmée **info@jlm-chauffage.fr**. Les tests automatisés n’effectuent aucun envoi réel ; la réception a été vérifiée séparément depuis le navigateur.

Le **6 décembre 2026 à 22 h 36, heure de Paris**, une demande envoyée dans Chrome sur l’aperçu HTTPS a été acceptée puis reçue en boîte de réception. L’expéditeur visible **JLM Chauffage <formulaire@jlm-chauffage.com>**, le destinataire, le `Reply-To` du visiteur, la référence et le corps complet avec accents ont été contrôlés. La boîte dédiée a été créée par l’utilisateur et la configuration SMTP active est conservée hors de la racine publique avec des permissions `600`. Les preuves détaillées restent privées. La recette sur le domaine public reste à effectuer après publication.

Le formulaire reste désactivé tant que la configuration privée n’a pas été complétée et que `enabled` n’est pas strictement `true`. Il retourne alors HTTP 503 avec `ok: false` ; il ne simule pas une réception réussie.

IONOS impose un `From` appartenant à un domaine du **contrat d’hébergement qui exécute le script**. Le domaine de réception ne permet pas de déduire ce domaine d’expédition : le vérifier dans le contrat. L’adresse du visiteur est placée dans `Reply-To`, jamais dans `From`. [Règle officielle IONOS](https://www.ionos.fr/assistance/hebergement/aucun-envoi-de-mails-avec-une-adresse-dexpediteur-differente/)

## Installation PHP 8.2 ou ultérieur

1. Utiliser la version construite, qui inclut `api/contact.php`, `api/contact-lib.php`, `api/contact-mail.php` et les dépendances PHPMailer dans `api/vendor/`. Installer les protections `.htaccess` et les dépendances avant le point d’entrée. Ne pas transférer uniquement `contact.php`.
2. Créer un dossier privé **en dehors de la racine publique réelle configurée chez IONOS**. Copier `config/contact.example.php` vers `private/contact.php` dans ce dossier. Le serveur lit `JLM_CONTACT_CONFIG` s’il est défini ; sinon il cherche `dirname(__DIR__, 2) . '/private/contact.php'` depuis `api/contact.php`. Avec une racine publique `dist/`, il s’agit donc du dossier `private/` voisin de `dist/`. Si la racine publique ou l’arborescence IONOS diffère, configurer le chemin absolu explicitement.
3. Renseigner `from_email`, puis le domaine exact de cette adresse dans `sender_domains` après vérification du contrat. Conserver la destination confirmée dans `recipient`.
4. Générer localement `hash_secret` avec `php -r 'echo bin2hex(random_bytes(32)), PHP_EOL;'`, puis coller le résultat uniquement dans la configuration privée. Ce secret protège les empreintes des données techniques, pas l’envoi SMTP.
5. Vérifier `allowed_origins` : origines HTTPS exactes du site, sans barre finale. Ne pas ajouter de joker. Le serveur refuse les origines manquantes ou différentes. Il ne fournit pas d’autorisation CORS intersite.
6. Le dossier `contact-state`, créé à côté de la configuration réelle par défaut, doit être accessible en écriture au processus PHP et situé hors de la racine publique. Il est créé avec le mode `0700` et les fichiers avec `0600`. Une autre destination absolue peut être fixée par `storage_dir`. Le parent doit déjà exister. `DOCUMENT_ROOT` doit représenter la racine publique effective ; le script refuse une configuration ou un stockage qui se trouve dedans.
7. Ajouter `/private/` et `/config/contact.php` aux exclusions Git ; ne jamais déployer la configuration réelle comme ressource publique. L’exemple seul est versionné. Ne pas désactiver les vérifications de chemin pour contourner une arborescence incorrecte.
8. Passer `enabled` à `true` uniquement après préparation de la vérification de réception. Ne jamais placer le secret ou l’adresse d’expéditeur dans le JavaScript.

## Expéditeur JLM par SMTP authentifié

Le relais natif IONOS a livré les premiers tests en remplaçant l’expéditeur par une adresse technique. L’essai imposant l’enveloppe avec `-f` a ensuite été refusé par le relais (`111 / 4.3.0`) et abandonné. Le transport natif à quatre arguments avait été restauré avant l’activation SMTP. Les diagnostics temporaires ne font pas partie du code livré.

La boîte dédiée `formulaire@jlm-chauffage.com` est créée dans Web Plus et l’identité « JLM Chauffage » est vérifiée en préproduction. Pour configurer une autre cible avec cette boîte, compléter uniquement sa configuration privée :

- `transport` : `smtp` ; `from_email` et `smtp.username` : la même adresse dédiée ;
- `smtp.host` : `smtp.ionos.fr`, `smtp.port` : l’entier `465`, `smtp.encryption` : `ssl` ;
- `smtp.password` : le mot de passe de cette boîte, conservé exclusivement hors du dépôt et de la racine publique ;
- `recipient` reste `info@jlm-chauffage.fr` ; préserver le secret existant, les origines exactes et le stockage technique.

Le serveur vérifie le certificat et le nom du serveur SMTP. Il fixe le nom visible à **JLM Chauffage** ; seule l’adresse de réponse provient du visiteur. Aucun repli automatique vers `mail()` n’est effectué après un échec SMTP. Une tentative dont le résultat est incertain conserve sa référence pour empêcher un doublon.

Les tests hors réseau vérifient le message MIME produit par la bibliothèque réelle, les paramètres TLS et le comportement après un échec lors de la transmission. Ils ne prouvent pas la réception sur IONOS. Le code `d32ddee` a passé la [CI du site et du formulaire](https://github.com/watelet/JLM-CHAUFFAGE/actions/runs/47704343391) et les [contrôles Lighthouse](https://github.com/watelet/JLM-CHAUFFAGE/actions/runs/47704343347). Le test réel de préproduction est confirmé à 22 h 36. Après activation sur le domaine public, envoyer une nouvelle demande identifiée comme test depuis le navigateur et vérifier sa réception, le nom visible, l’adresse, la référence et le corps reçu.

Cette configuration ne nécessite pas de modification des boîtes, redirections ou DNS de la messagerie `.fr`. La [documentation IONOS](https://www.ionos.fr/assistance/hebergement/aucun-envoi-de-mails-avec-une-adresse-dexpediteur-differente/) décrit l’envoi authentifié avec PHPMailer. La bibliothèque et sa licence sont conservées dans `server/vendor/phpmailer/`, avec sa version épinglée.

## Contrat HTTP

`POST /api/contact.php`, même origine, `Content-Type: application/json`, corps maximal **16 384 octets**. Le navigateur doit transmettre le JSON via `fetch`, et non un formulaire `mailto:`. Les requêtes `GET` et `OPTIONS` sont refusées ; aucun compte n’est demandé au visiteur.

```json
{
  "nom": "Client de test",
  "email": "client@example.net",
  "telephone": "",
  "commune": "Ludres 54710",
  "besoin": "chauffage",
  "message": "TEST REFONTE JLM — demande de contrôle.",
  "website": "",
  "requestId": "8cd580a4-e7e0-4adc-989b-9eb449ca9501"
}
```

| Champ | Validation serveur |
|---|---|
| `nom` | Texte de 2 à 100 caractères. |
| `email` | Adresse valide, au plus 254 octets, ou vide si un téléphone valide est donné. |
| `telephone` | Numéro de 7 à 15 chiffres, au plus 30 caractères avec espaces, `+`, points, tirets et parenthèses. Facultatif si l’e-mail est valide. |
| `commune` | Texte de 2 à 100 caractères : commune ou code postal. |
| `besoin` | `chauffage`, `pac`, `climatisation`, `plomberie`, `ventilation` ou `autre`. |
| `message` | Texte de 20 à 5 000 caractères ; retours à la ligne autorisés. |
| `website` | Champ antispam qui doit rester vide. Une valeur non vide est refusée, jamais traitée comme un succès. |
| `requestId` | UUID de la tentative, par exemple produit par `crypto.randomUUID()`. Conserver cette même valeur et le même contenu pendant les reprises réseau de cette tentative. |

Tous les champs sont des chaînes. Les contrôles ASCII, dont CR/LF dans les champs à une seule ligne, sont refusés. Les adresses utilisées dans les en-têtes sont validées indépendamment. Le contenu est envoyé en texte brut UTF-8 encodé en base64, sans HTML et sans concaténation de données utilisateur aux en-têtes.

Réponse de succès :

```json
{"ok":true,"message":"Votre demande a été transmise au service d’envoi.","reference":"JLM-20261205-EXEMPLE"}
```

Réponse de validation :

```json
{"ok":false,"message":"Merci de vérifier les champs du formulaire.","errors":{"email":"Indiquez un e-mail ou un téléphone pour recevoir une réponse."}}
```

| HTTP | Sens pour l’interface |
|---|---|
| 200 | Le transport configuré a accepté la demande, ou cette même demande a déjà obtenu cette acceptation. Afficher la référence. |
| 400 / 413 / 415 | JSON invalide, corps trop volumineux ou mauvais type de contenu. Conserver la saisie et expliquer l’erreur. |
| 403 | Origine non autorisée ; aucune transmission. |
| 405 | Méthode autre que POST ; en-tête `Allow: POST`. |
| 409 | Même identifiant réutilisé avec un contenu différent. Ne pas réessayer automatiquement avec un nouvel identifiant. |
| 422 | Champs invalides ou antispam ; erreurs par champ. |
| 429 | Limite de fréquence atteinte ; respecter `Retry-After`. |
| 503 | Configuration désactivée/incomplète, stockage indisponible, verrou occupé, refus du transport ou résultat d’envoi incertain. Aucun faux message de succès. |

Un succès de `mail()` ou du transport SMTP signifie **acceptation par le transport**, pas livraison à la boîte finale. Les vérifications de production doivent confirmer la réception effective. [Sémantique de PHP mail](https://www.php.net/manual/en/function.mail.php)

## Fréquence, idempotence et données conservées

- Maximum **5 tentatives de transmission par heure et par IP**, espacées d’au moins **30 secondes**. Seule `REMOTE_ADDR` est utilisée ; les en-têtes proxy du visiteur ne sont pas fiables. Si un proxy est ajouté, l’adaptation des IP doit être faite côté serveur par une configuration de proxy de confiance.
- Stockage privé sous verrou `flock`, avec écritures atomiques. Le refus d’un verrou concurrent produit 503 et `Retry-After: 3` ; le client réutilise le même UUID et conserve sa saisie.
- Une même demande et le même UUID ne déclenchent qu’une transmission pendant **24 heures**. Le rejeu d’une réussite renvoie la même référence. Un UUID réutilisé avec un contenu différent renvoie 409.
- Avant l’appel au transport, le serveur conserve un état `pending`. Si le processus s’arrête après l’envoi mais avant sa confirmation sur disque, le rejeu reste en 503, avec référence, **sans renvoyer le message**. Il faut alors vérifier la boîte de réception. Il n’existe pas de transaction atomique entre le transport mail et le fichier local ; l’implémentation privilégie l’absence de doublon à une réémission aveugle.
- Un `false` explicite de `mail()` retire la réservation pour permettre une nouvelle tentative avec le même UUID, après le délai antispam. Une exception du transport conserve la réservation incertaine.
- Aucun contenu de message, nom, adresse e-mail, téléphone ou IP en clair n’est enregistré dans ces fichiers. Ils contiennent les empreintes HMAC de l’IP, de l’UUID et du contenu, les horodatages, la référence et l’état. Le message lui-même est présent dans le courriel destiné à JLM.
- Les entrées expirent logiquement à 1 heure pour la fréquence et à 24 heures pour l’idempotence. Elles sont supprimées lors d’une écriture ultérieure du fichier d’état. En l’absence totale de trafic, le fichier peut donc conserver des empreintes expirées : prévoir un nettoyage de maintenance si une suppression physique à heure fixe est requise. Ne jamais effacer les entrées actives ou changer le secret pendant les 24 heures de protection, ce qui ferait perdre la détection des doublons.
- Aucune exception ni donnée personnelle n’est journalisée par le code applicatif. Les journaux du serveur Web et du transport de l’hébergeur relèvent de leur configuration et de la politique de conservation retenue.

L’interface empêche les doubles clics et conserve le contenu ainsi que l’UUID après un échec réseau, un délai expiré, une réponse illisible ou une erreur avec référence d’envoi incertaine. Les champs restent consultables mais ne sont plus modifiables ; « Réessayer la même demande » rejoue exactement cette tentative. Une réponse incertaine avec référence invite à appeler JLM pour vérifier la réception. Un refus initial sans envoi possible laisse la saisie modifiable. Après acceptation du service d’envoi, le bouton « Faire une nouvelle demande » réinitialise explicitement le formulaire et son identifiant ; aucun nouvel envoi ne part automatiquement.

## Vérification sans envoi réel

`php tests/contact-http.php` complète les tests de bibliothèque par le véritable point d’entrée HTTP : configuration privée, validation, origine, contenu MIME, référence et rejeu sans double transmission. Le transport natif est obligatoirement remplacé par un collecteur local ; aucun message ne quitte l’environnement de test. Ce test ne valide ni les règles Apache ni une réception dans la boîte IONOS.

```sh
php -l server/contact.php
php -l server/contact-lib.php
php -l config/contact.example.php
php -l tests/contact.php
php tests/contact.php
```

La bibliothèque accepte une fonction d’envoi injectée et une horloge contrôlée. Les tests simulent validation, refus, indisponibilité, conflit de contenu, reprise après réponse perdue, verrou concurrent, exception avec résultat incertain, quotas et expiration. Ils vérifient aussi l’absence de contenu personnel dans le stockage technique. **Aucun test n’utilise le transport réel.** PHP n’était pas disponible sur le poste de préparation ; ces commandes sont exécutées par la CI PHP 8.3 avant publication. Les scénarios JavaScript de `tests/contact-browser.test.mjs` exercent le véritable script avec un DOM et un transport simulés, sans navigateur réel ni email ; ils complètent les contrôles manuels dans Chrome.

## Recette sur le domaine publié

Après la publication autorisée, vérifier immédiatement l’affichage et envoyer une demande clairement marquée `TEST REFONTE JLM`, puis contrôler sa réception effective à **info@jlm-chauffage.fr**, son contenu, sa référence et la réponse possible via `Reply-To`. Contrôler également un champ invalide, une reprise avec le même UUID et l’absence de second courriel. Si la réception reste invérifiable, la recette reste ouverte ; ne pas annoncer la livraison achevée. Les preuves contenant des coordonnées restent hors du dépôt public.
