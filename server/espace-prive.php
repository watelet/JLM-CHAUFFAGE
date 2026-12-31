<?php
declare(strict_types=1);

namespace Jlm\HydroPlan;

// No administrator address, password, project or application code in the public tree.
const OWNER = 'dbfffcbdb49d321742b7c5a7989430474f6afd9103aa4469d5583fc7abe85a98';
const SOFTWARE = '90ea4439f2a4c15c6220bd5e9c8ace7111effab7a1b7dc387c113618e6a46813';
const UPDATE = '5811487a664dbcbcbc5d9f053e4e7b80979379f4fb635a7c6ca632c24435b387';
const ORIGIN = 'https://www.jlm-chauffage.com';
const ENTRY = '/espace-prive.php';

function esc(string $s): string { return htmlspecialchars($s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }
function digest(string $s): string { return hash('sha256', $s); }
function field(string $s): string { return is_string($_POST[$s] ?? null) ? $_POST[$s] : ''; }
function nowId(): string { return bin2hex(random_bytes(32)); }
function must(bool $ok): void { if (!$ok) throw new \RuntimeException('Service indisponible'); }

function atomic(string $path, string $data): void
{
    $tmp = $path . '.' . nowId();
    try {
        must(file_put_contents($tmp, $data, LOCK_EX) === strlen($data));
        must(rename($tmp, $path));
    } finally {
        if (is_file($tmp)) unlink($tmp);
    }
}

// One lock for the entire read/modify/rename cycle. Never hold it during mail or hashing.
function db(string $dir, callable $fn): mixed
{
    $lock = fopen($dir . '/lock', 'c+');
    must($lock !== false && flock($lock, LOCK_EX));
    try {
        $path = $dir . '/accounts.json';
        $raw = is_file($path) ? file_get_contents($path) : '{"users":[],"links":[],"limits":[]}';
        $data = json_decode($raw, true, 16, JSON_THROW_ON_ERROR);
        foreach (['users','limits','links'] as $name) must(is_array($data[$name] ?? null));
        foreach (['limits','links'] as $name) {
            foreach ($data[$name] as $k => $item) if ($item['until'] <= time()) unset($data[$name][$k]);
        }
        foreach ($data['users'] as $k => $item) {
            if ($item['state'] === 'pending' && $item['since'] < time()-30*86400) unset($data['users'][$k]);
        }
        $result = $fn($data);
        $next = json_encode($data, JSON_THROW_ON_ERROR);
        if ($next !== $raw) atomic($path, $next);
        return $result;
    } finally {
        flock($lock, LOCK_UN);
        fclose($lock);
    }
}

function quota(string $dir, string $type, string $id, string $ip, string $secret): bool
{
    return db($dir, static function (&$d) use ($type,$id,$ip,$secret) {
        $mail = $type === 'mail';
        $targets = ['net'.$ip => $mail ? 6 : 35, 'user'.$id => $mail ? 3 : 10];
        if ($mail) $targets['all'] = 60;
        foreach ($targets as $s => $limit) {
            $k = hash_hmac('sha256', 'hp-'.$type.'-'.$s, $secret);
            $d['limits'][$k] ??= ['n'=>0,'until'=>time()+900];
            if (++$d['limits'][$k]['n'] > $limit) return false;
        }
        return true;
    });
}

function issue(string $dir, string $email, callable $send): void
{
    $key = nowId();
    $hash = digest($key);
    $ok = db($dir, static function (&$d) use ($hash,$email) {
        $id = digest($email);
        $user = $d['users'][$id] ?? null;
        if (($user['state'] ?? '') === 'suspended') return false;
        $d['links'][$hash] = ['email'=>$email,'until'=>time()+1800,'revision'=>$user['revision'] ?? ''];
        return true;
    });
    if ($ok && !$send($email, ORIGIN.ENTRY.'?p=activation#'.$key)) {
        db($dir, static function (&$d) use ($hash) { unset($d['links'][$hash]); });
        throw new \RuntimeException('Envoi indisponible');
    }
}

function enrollmentState(string $id, ?array $old): string
{
    if (($old['state'] ?? '') === 'suspended') return 'suspended';
    if ($id === OWNER && (!$old || $old['state'] === 'pending')) return 'active';
    return $old['state'] ?? 'pending';
}

function enroll(string $dir, string $key, string $password, ?string &$confirmed = null, ?string &$confirmedRevision = null, bool $requireCompany = false): string
{
    $confirmed = $confirmedRevision = null;
    if (!preg_match('/^[a-f0-9]{64}$/D', $key)) return 'expired';
    $hash = digest($key);
    if (!db($dir, static fn($d) => isset($d['links'][$hash]))) return 'expired';
    if (!preg_match('/^.{15,72}$/usD', $password) || strlen($password) > 72 || str_contains($password, "\0")) return 'weak';
    $encoded = defined('PASSWORD_ARGON2ID')
        ? password_hash($password, PASSWORD_ARGON2ID)
        : password_hash($password, PASSWORD_BCRYPT, ['cost'=>12]);
    return db($dir, static function (&$d) use ($hash,$encoded,&$confirmed,&$confirmedRevision,$requireCompany) {
        $link = $d['links'][$hash] ?? null;
        if (!$link) return 'expired';
        $email = $link['email'];
        $id = digest($email);
        $old = $d['users'][$id] ?? null;
        if (($old['revision'] ?? '') !== $link['revision'] || ($old['state'] ?? '') === 'suspended') return 'expired';
        $state = enrollmentState($id,$old);
        $confirmed = $email;
        $confirmedRevision = nowId();
        // Une réinitialisation ne modifie ni le profil ni les autorisations.
        $profile = array_intersect_key($old ?? [],array_flip(['companyRequired','applicationCompany','libraryContributor','editionAccess']));
        if ($requireCompany && !$old && $state==='pending') $profile['companyRequired']=true;
        $d['users'][$id] = ['email'=>$email,'hash'=>$encoded,'state'=>$state,'revision'=>$confirmedRevision,'since'=>$old['since'] ?? time()] + $profile;
        foreach ($d['links'] as $k => $row) if ($row['email'] === $email) unset($d['links'][$k]);
        return $state;
    });
}

function authenticate(string $dir, string $email, string $password): ?array
{
    $id = digest($email);
    $u = db($dir, static fn($d) => $d['users'][$id] ?? null);
    if (!$u) {
        if (defined('PASSWORD_ARGON2ID')) password_hash('dummy', PASSWORD_ARGON2ID);
        else password_hash('dummy', PASSWORD_BCRYPT, ['cost'=>12]);
        return null;
    }
    if (strlen($password)>72 || str_contains($password,"\0") || !password_verify($password,$u['hash'])) return null;
    // Only reconcile a previously verified owner record after checking the password.
    if ($id === OWNER && $u['state'] === 'pending') {
        return db($dir, static function (&$d) use ($id,$u,$email) {
            $row = $d['users'][$id] ?? null;
            if (!$row || $row['email'] !== $email || $row['revision'] !== $u['revision'] || $row['state'] !== 'pending') return null;
            $row['state'] = enrollmentState($id,$row);
            $row['revision'] = nowId();
            $row['since'] = time();
            return $d['users'][$id] = $row;
        });
    }
    return $u;
}

function current(array $d, array $session): ?string
{
    $id = $session['id'] ?? '';
    $u = $d['users'][$id] ?? null;
    return $u && $u['state'] === 'active' && $u['revision'] === ($session['revision'] ?? '')
        && time()-($session['birth'] ?? 0)<28800 && time()-($session['last'] ?? 0)<1800 ? $id : null;
}

function moderate(string $dir, array $session, string $target, string $action, string $revision): bool
{
    return db($dir, static function (&$d) use ($session,$target,$action,$revision) {
        if (current($d,$session) !== OWNER || $target === OWNER || !isset($d['users'][$target])) return false;
        $u = $d['users'][$target];
        if ($u['revision'] !== $revision) return false;
        $grant=['grantLibrary'=>['libraryContributor',true],'revokeLibrary'=>['libraryContributor',false],'grantEdition'=>['editionAccess',true],'revokeEdition'=>['editionAccess',false]][$action] ?? null;
        if ($grant) {
            [$key,$allow]=$grant;
            if ($u['state']!=='active' || ($u[$key]??false)===$allow) return false;
            if ($key==='libraryContributor' && empty($u['editionAccess'])) return false;
            $d['users'][$target][$key]=$allow;
            if ($key==='editionAccess' && !$allow) unset($d['users'][$target]['libraryContributor']);
            $d['users'][$target]['revision']=nowId();
            return true;
        }
        $state = ['pending'=>['approve'=>'active','reject'=>'suspended'],
            'active'=>['suspend'=>'suspended'], 'suspended'=>['resume'=>'active']][$u['state']][$action] ?? null;
        if (!$state) return false;
        // La décision porte sur la version du profil affichée à l’administrateur.
        if ($state==='active' && !empty($u['companyRequired']) && empty($u['applicationCompany'])) {
            if ($action!=='resume') return false;
            $state='pending';
        }
        $d['users'][$target]['state'] = $state;
        $d['users'][$target]['revision'] = nowId();
        $d['users'][$target]['since'] = time();
        foreach ($d['links'] as $k=>$row) if ($row['email'] === $u['email']) unset($d['links'][$k]);
        return true;
    });
}

function jump(string $page = '', string $note = ''): never
{
    if ($note !== '') $_SESSION['note'] = $note;
    header('Location: '.ENTRY.($page ? '?p='.$page : ''), true, 303);
    exit;
}
function stop(int $status): never { http_response_code($status); exit; }

function deliver(array $config, string $email, string $url): bool
{
    $config['recipient'] = $email;
    $body = "Bonjour,\n\nPour confirmer votre adresse et choisir votre mot de passe KlimaProjet, ouvrez ce lien personnel dans les 30 minutes.\n\n$url\n\nCe lien est à usage unique. Ne le transférez à personne. Si vous n’avez rien demandé, ignorez ce message.\n\nJLM Chauffage";
    return \Jlm\Contact\sendMessage($config,$email,'KlimaProjet - votre lien personnel',
        chunk_split(base64_encode($body)), ['From'=>'JLM Chauffage <'.$config['from_email'].'>',
        'MIME-Version'=>'1.0','Content-Type'=>'text/plain; charset=UTF-8','Content-Transfer-Encoding'=>'base64']);
}

function software(string $dir): ?string
{
    $next = $dir.'/hydroplan-'.UPDATE.'.data';
    $updated = is_file($next);
    $file = $updated ? $next : $dir.'/hydroplan.data';
    if (!is_file($file)) return null;
    $src = file_get_contents($file);
    must(is_string($src) && digest($src) === ($updated ? UPDATE : SOFTWARE));
    return $src;
}

// La première édition approuvée ET installée gagne. La version précédente
// demeure utilisable pendant la préparation de la suivante.
const JLM_EDITIONS = [
    ['version'=>'5.46.11','bytes'=>2073677,'prices'=>19,'sha256'=>'df6d77f6f9fa23a013400587db2f15962533fae7d40e19104fb4f3e2d4af60b5'],
    ['version'=>'5.46.10','bytes'=>2060626,'prices'=>19,'sha256'=>'95e487a2d75c97e0d714193e6d7065dd6e56e6fe39f56255b0372927e23238ce'],
    ['version'=>'5.46.9','bytes'=>2056659,'prices'=>19,'sha256'=>'8f28fbf2f62fd9bd3a435752d248f0c64048b030f6e4c68385129d60aa38a505'],
    ['version'=>'5.46.8','bytes'=>1936694,'prices'=>19,'sha256'=>'03ea20164252cfc0c22d02012a5ab20735e21a145b21d718569870ccfefbf63f'],
    ['version'=>'5.46.7','bytes'=>1927481,'prices'=>19,'sha256'=>'510471f07ea61fbb8d1156bc47cce0857708c44d40759a95717de5b612417f16'],
    ['version'=>'5.46.6','bytes'=>1831047,'prices'=>19,'sha256'=>'c29a70e34a2856f6df19e18fa1ac60a764374c0dde5dee4f389327ab2eaa5165'],
    ['version'=>'5.46.5','bytes'=>1815745,'prices'=>19,'sha256'=>'837ec9e9982c0e6915031f91bf30a32b5b67e3fb32189dcae71845cfa9661ce4'],
    ['version'=>'5.46.4','bytes'=>2076188,'prices'=>19,'sha256'=>'5504545806f4e0e900cddeab62c4e8cd8017247ba9f40a8394456c0bc84ca0e3'],
    ['version'=>'5.46.3','bytes'=>2054199,'prices'=>19,'sha256'=>'cdecfa1e5cbd883a2c9044cf915a0f845444ec6361ebcb5056354e4eab23a323'],
    ['version'=>'5.46.2','bytes'=>2005273,'prices'=>19,'sha256'=>'30ed608953d8a4bd20a0b5ba68ee5050326183542ac15765acf6be37ff9e386a'],
    ['version'=>'5.46.1','bytes'=>1681654,'prices'=>19,'sha256'=>'c75a4fb5779a24e6ea2ab5792125fe9fbd0d5f55030f11c4fab2b933a21c790c'],
    ['version'=>'5.46.0','bytes'=>1665482,'prices'=>19,'sha256'=>'aa5bca2b37c1837ff3926da688415deb3498e75289f4771f0563e82e828eb28b'],
    ['version'=>'5.45.5','bytes'=>1631111,'prices'=>19,'sha256'=>'195c098e7b9323ced8563c062e2b9d701722b27bac25cb105a06d9f25070375a'],
    ['version'=>'5.45.4','bytes'=>1572476,'prices'=>19,'sha256'=>'30dc5c537d67cae2e609a397bdca5601edd29de59e4ba283205b0158fda6ae0d'],
    ['version'=>'5.45.2','bytes'=>1532976,'prices'=>19,'sha256'=>'d4d29ba7b5508c770d356b10e488cd20f25b94979d0e3e6a59c509175be0f956'],
    ['version'=>'5.45.1','bytes'=>1529106,'prices'=>19,'sha256'=>'e084c96e33ac2ed6a52ca887095cd2db5301903abc273f0306a489547c2e0a23'],
    ['version'=>'5.45.0','bytes'=>1521281,'prices'=>19,'sha256'=>'c0f493e00db2d31195304928ec24cc620d9784f1754cd1864a721444a26d826e'],
    ['version'=>'5.44.0','bytes'=>1296975,'prices'=>19,'sha256'=>'d5b65214c05116fd039c545e087e24987f5a9a45882417460b10254859511246'],
    ['version'=>'5.43.0','bytes'=>1245559,'prices'=>19,'sha256'=>'27f0db809aea87cefd07b1436698e4df0c2fee988c37c7272e91003e38b3415d'],
    ['version'=>'5.42.0','bytes'=>1136054,'prices'=>19,'sha256'=>'3246d046d0585c3919eef2e936e9aa59a8813babc7c8ab62febe1d817d38e44e'],
    ['version'=>'5.41.0','bytes'=>1116346,'prices'=>19,'sha256'=>'f2b39567f6367b2d4472845c11c803ef21432f5ceb218e53fb27226a166a247b'],
    ['version'=>'5.40.0','bytes'=>1103674,'prices'=>19,'sha256'=>'0c330d15287ba305666e8eba6965b7ba3632af3ccd7c6913c3e80fbf16dd3566'],
    ['version'=>'5.39.0','bytes'=>1096006,'prices'=>19,'sha256'=>'175e6ca86ce74715bc8a2c2a6b93858c37e28814e439571c5d52103aa3e729c8'],
    ['version'=>'5.38.0','bytes'=>1027595,'prices'=>19,'sha256'=>'79e948811ee9ac59e8b107e96729b77a1fffbc7420cbd2366d5f587c69f8d8f1'],
    ['version'=>'5.37.0','bytes'=>951865,'prices'=>19,'sha256'=>'5eb063782c700972199d9129c6b6796748d612835e0ba60916e20ec7d7915485'],
    ['version'=>'5.36.0','bytes'=>926653,'prices'=>19,'sha256'=>'30de39782805f38d2e66a81e5de7a1e1659a8fb313c2d36b3658787d8ab64ef6'],
    ['version'=>'5.35.1','bytes'=>914490,'prices'=>19,'sha256'=>'930c78ff1e418ec30242b83ed7a84bcab2ef404d11c1e0ba944e882a3b3f8504'],
    ['version'=>'5.35.0','bytes'=>910842,'prices'=>19,'sha256'=>'e443725ae35897d2e20da92b5527c6ba76f9cda3c693e4779b31db75c00c686c'],
    ['version'=>'5.34.0','bytes'=>902805,'prices'=>19,'sha256'=>'1b9eae75e94143257533baf9c3a2c8fef5b90cbafc950739d78303d286c7f8d5'],
    ['version'=>'5.33.0','bytes'=>860287,'prices'=>19,'sha256'=>'47540baf9b20f39c3a1524dbbd0ba79dfd86ae2be2978a3f73aa8a7791be6562'],
    ['version'=>'5.32.0','bytes'=>856089,'prices'=>19,'sha256'=>'0c45d953747b7c83673be92f00c06ad730e7aa8223d151a61ed2fbb7401d6129'],
    ['version'=>'5.31.0','bytes'=>848373,'prices'=>19,'sha256'=>'492023cd653f7e60b0b1c63e9c4f719771a5d3347fa7139a64e95243c15f02d7'],
    ['version'=>'5.30.0','bytes'=>831778,'prices'=>19,'sha256'=>'73d9ca68321a8ca0d5f5a9c5ca7acfdc14c3cd94e73ea414fdd7baf113d8a5c7'],
    ['version'=>'5.29.0','bytes'=>784981,'prices'=>19,'sha256'=>'3bac0f3f74fceaf9711d266cac3e727835b2b53988d12a985d548047fab72f2d'],
    ['version'=>'5.28.0','bytes'=>775446,'prices'=>19,'sha256'=>'c7958b2bbd660e6ba6c4da6149314554d7cdecf7b5086a1a3cbe8d710db6b04d'],
    ['version'=>'5.27.0','bytes'=>725457,'prices'=>19,'sha256'=>'67fa79cf713cfcba6879e4ba1b4fb81d314b9201b55bd3e3e6eae622e677c6fc'],
    ['version'=>'5.26.0','bytes'=>664500,'prices'=>19,'sha256'=>'a0feaa7ac2b2f96eb4f7882cc836a2139a64c65318ba7483a60a2af6a4e2d4cb'],
    ['version'=>'5.25.0','bytes'=>644066,'prices'=>19,'sha256'=>'66a84db9b67cb7e3ac62d2cf1f3eb44b9a06066d16a627f502a06babf4c6ee25'],
    ['version'=>'5.24.0','bytes'=>631945,'prices'=>19,'sha256'=>'b37b72af538d8345b1e87f5f4899e9aee0aedc6106740531b717b6c6fe89b728'],
    ['version'=>'5.23.0','bytes'=>599033,'prices'=>19,'sha256'=>'4e64615fda929906e93dc6adaae3c4fc2377391aba3dca9fe18cdecbecd70b6f'],
    ['version'=>'5.22.0','bytes'=>581095,'prices'=>19,'sha256'=>'1e52d4dcbecc90417e3378b81071ca7ea4c625c765b669ddcfbb92fd7c605456'],
    ['version'=>'5.21.0','bytes'=>540638,'prices'=>19,'sha256'=>'8299a1d1080e540db3636016ad1fffdec9bbb2a31f904198cd82708c21325f57'],
    ['version'=>'5.20.0','bytes'=>531160,'prices'=>19,'sha256'=>'a0f7432b83e62a1aad933e0f73f0a586b02bfdfcbe98403c7c51a63dfec02ee1'],
    ['version'=>'5.19.0','bytes'=>525032,'prices'=>19,'sha256'=>'56f48f744f49ea7dc038a4af1517f3ffa1825147be5eabc01889a57bf9bb77c0'],
    ['version'=>'5.18.1','bytes'=>490701,'prices'=>19,'sha256'=>'c8d94c0cb6979bee15122398dbf713f3e31142db3c68990ad4d82b2ddbde49bc'],
];

// https://geo.api.gouv.fr/decoupage-administratif/communes
// https://cartes.gouv.fr/aide/fr/guides-utilisateur/utiliser-les-services-de-la-geoplateforme/calcul-altimetrique/
const ALTITUDE_COMMUNES = 'https://geo.api.gouv.fr/communes?codePostal=';
const ALTITUDE_IGN = 'https://data.geopf.fr/altimetrie/1.0/calcul/alti/rest/elevation.json?';
const ALTITUDE_INSEE = '/\A(?:0[1-9]|[1-9][0-9]|2[AB])[0-9]{3}\z/';

// Une seule reprise sur incident réseau ou indisponibilité passagère.
// Les refus, limites de débit et réponses non conformes restent définitifs.
function altitudeRetry(callable $attempt, float $until): string
{
    for ($i = 0; $i < 2; ++$i) {
        $ms = min(3500, (int)floor(($until - hrtime(true)) / 1e6));
        if ($ms < 300) break;
        [$errno, $status, $type, $body] = $attempt($ms);
        if ($errno === 0 && $status === 200) {
            if (preg_match('~^application/(?:geo\+)?json(?:\s*;|$)~i', $type)) return $body;
            break;
        }
        if ($status !== 0 && !in_array($status, [200, 408, 502, 503, 504], true)) break;
        // Codes libcurl indépendants des alias de l’extension PHP : résolution,
        // connexion, délai, réponse vide, envoi et réception.
        // https://curl.se/libcurl/c/libcurl-errors.html
        if ($errno !== 0 && !in_array($errno, [6, 7, 28, 52, 55, 56], true)) break;
        if ($i === 0) usleep(120000);
    }
    throw new \RuntimeException();
}

function altitudeGet(string $url, int $ms): array
{
    if ((!str_starts_with($url, ALTITUDE_COMMUNES) && !str_starts_with($url, ALTITUDE_IGN))
        || !function_exists('curl_init')) throw new \RuntimeException();
    $http = curl_init($url);
    if (!$http) throw new \RuntimeException();
    $body = '';
    if (!curl_setopt_array($http, [
        CURLOPT_PROTOCOLS => CURLPROTO_HTTPS, CURLOPT_FOLLOWLOCATION => false, CURLOPT_MAXREDIRS => 0,
        CURLOPT_SSL_VERIFYPEER => true, CURLOPT_SSL_VERIFYHOST => 2,
        CURLOPT_CONNECTTIMEOUT_MS => min(2100, $ms), CURLOPT_TIMEOUT_MS => $ms,
        CURLOPT_HTTPHEADER => ['Accept: application/json'], CURLOPT_USERAGENT => 'KlimaProjet',
        CURLOPT_WRITEFUNCTION => static function ($handle, string $part) use (&$body): int {
            if (strlen($body) + strlen($part) > 262144) return 0;
            $body .= $part;
            return strlen($part);
        },
    ])) throw new \RuntimeException();
    $ok = curl_exec($http);
    $errno = curl_errno($http);
    if ($ok === false && !$errno) throw new \RuntimeException();
    return [$errno, curl_getinfo($http, CURLINFO_RESPONSE_CODE),
        (string)curl_getinfo($http, CURLINFO_CONTENT_TYPE), $body];
}

function altitudeNumber(mixed $n, float $min, float $max): bool
{
    return (is_float($n) || is_int($n)) && is_finite($n) && $n >= $min && $n <= $max;
}

function altitudeCommune(mixed $row, string $cp): array
{
    if (!is_string($row->code ?? null) || !preg_match(ALTITUDE_INSEE, $row->code)
        || !is_string($row->nom ?? null) || !preg_match('/\A[\p{L}\p{M}0-9 .\x{27}’()‐‑-]{1,120}\z/u', $row->nom)
        || !preg_match('/\p{L}/u', $row->nom)
        || !is_array($row->codesPostaux ?? null) || !in_array($cp, $row->codesPostaux, true)) {
        throw new \RuntimeException();
    }
    foreach (['mairie', 'centre'] as $point) {
        $geo = $row->$point ?? null;
        $coords = $geo->coordinates ?? null;
        if (($geo->type ?? null) !== 'Point' || !is_array($coords) || count($coords) !== 2) continue;
        [$lon, $lat] = $coords;
        if (!altitudeNumber($lon, -180, 180) || !altitudeNumber($lat, -90, 90)
            || ($lat == 0 && $lon == 0)) continue;
        return ['code'=>$row->code, 'nom'=>trim($row->nom), 'lat'=>$lat, 'lon'=>$lon, 'point'=>$point];
    }
    throw new \RuntimeException();
}

// La seconde requête repart du code postal. Le navigateur ne fournit jamais
// les coordonnées transmises à l’IGN, ni une adresse de chantier.
function altitudeLookup(array $query, callable $fetch, string $method = 'GET'): array
{
    $cp = $query['cp'] ?? null;
    $code = $query['code'] ?? null;
    if ($method !== 'GET') return [405, ['error'=>405]];
    if (($query['p'] ?? null) !== 'altitude' || array_diff_key($query, ['p'=>1, 'cp'=>1, 'code'=>1])
        || !is_string($cp) || !preg_match('/\A(?!00)[0-9]{5}\z/', $cp)
        || (array_key_exists('code', $query) && (!is_string($code) || !preg_match(ALTITUDE_INSEE, $code)))) {
        return [400, ['error'=>400]];
    }
    try {
        $rows = json_decode($fetch(ALTITUDE_COMMUNES.$cp.'&fields=code,nom,centre,codesPostaux,mairie'), false, 16, JSON_THROW_ON_ERROR);
        if (!is_array($rows) || count($rows) > 500) throw new \RuntimeException();
        $communes = [];
        foreach ($rows as $row) {
            $c = altitudeCommune($row, $cp);
            if (isset($communes[$c['code']])) throw new \RuntimeException();
            $communes[$c['code']] = $c;
        }
        if ($code === null) return [200, ['communes'=>array_values($communes)]];
        if (!isset($communes[$code])) return [404, ['error'=>404]];
        $c = $communes[$code];
        $url = ALTITUDE_IGN.'lon='.number_format($c['lon'], 7, '.', '')
            .'&lat='.number_format($c['lat'], 7, '.', '')
            .'&resource=ign_rge_alti_wld&measures=false&zonly=false';
        $data = json_decode($fetch($url), false, 16, JSON_THROW_ON_ERROR);
        $values = $data->elevations ?? null;
        if (!is_array($values) || count($values) !== 1) throw new \RuntimeException();
        $v = $values[0];
        // L’IGN renvoie -99999 hors zone. Ne jamais le transformer en altitude zéro.
        if (!altitudeNumber($v->z ?? null, 0, 5000) || !altitudeNumber($v->lat ?? null, -90, 90)
            || !altitudeNumber($v->lon ?? null, -180, 180)
            || abs($v->lat - $c['lat']) > 0.00001 || abs($v->lon - $c['lon']) > 0.00001) {
            throw new \RuntimeException();
        }
        return [200, ['altitude'=>(int)round($v->z), 'point'=>$c['point'], 'code'=>$code]];
    } catch (\Throwable) {
        return [503, ['error'=>503]];
    }
}

// Appel uniquement après contrôle de la session propriétaire dans le portail.
function altitudePage(): never
{
    if (session_status() === PHP_SESSION_ACTIVE) session_write_close();
    header('Cache-Control: private, no-store, max-age=0');
    header('Content-Type: application/json; charset=utf-8');
    // Deux étapes côté navigateur avec une échéance globale de 13 secondes.
    $until = hrtime(true) + (isset($_GET['code']) ? 6.7e9 : 4.7e9);
    $fetch = static fn(string $url): string => altitudeRetry(static fn(int $ms): array => altitudeGet($url, $ms), $until);
    [$status, $payload] = altitudeLookup($_GET, $fetch, $_SERVER['REQUEST_METHOD'] ?? '');
    http_response_code($status);
    echo json_encode($payload, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
    exit;
}

function editionPath(string $dir, array $release): string
{
    return $dir.'/edition-'.$release['sha256'].'.data';
}
function editionActive(string $dir): ?array
{
    foreach (JLM_EDITIONS as $r) {
        $path = editionPath($dir,$r);
        if (!is_file($path) || is_link($path) || filesize($path)!==$r['bytes']) continue;
        $html = file_get_contents($path);
        if (is_string($html) && hash_equals($r['sha256'],digest($html))) return $r+['html'=>$html];
    }
    return null;
}
function editionInstall(string $dir, string $source): bool
{
    $r=JLM_EDITIONS[0];
    if (strlen($source)!==$r['bytes'] || !hash_equals($r['sha256'],digest($source))) return false;
    $path=editionPath($dir,$r);
    if (is_link($path)) return false;
    atomic($path,$source);
    clearstatcache(true,$path);
    return (editionActive($dir)['sha256']??'')===$r['sha256'];
}
function editionUpload(string $dir): never
{
    $file=$_FILES['app']??[];
    if (($file['error']??null)!==UPLOAD_ERR_OK || ($file['size']??0)!==JLM_EDITIONS[0]['bytes'] ||
        !is_string($file['tmp_name']??null) || !is_uploaded_file($file['tmp_name'])) stop(400);
    $content=file_get_contents($file['tmp_name']);
    if (!is_string($content) || !editionInstall($dir,$content)) stop(400);
    jump('admin','KlimaProjet '.JLM_EDITIONS[0]['version'].' est disponible dans votre espace privé.');
}

// L'édition multicomptes est réservée aux sessions déjà autorisées par le portail.
function privateEdition(string $dir, ?string $me): ?array
{
    if ($me===null) return null;
    $edition=editionActive($dir);
    if ($me===OWNER) return $edition;
    if (!$edition || version_compare($edition['version'],'5.33.0','<')) return null;
    if (!db($dir,static fn($d)=>current($d,$_SESSION)===$me && ($d['users'][$me]['editionAccess']??false)===true)) return null;
    return $edition;
}

function editionIdentity(string $dir, string $me): array
{
    $u=db($dir,static fn($d)=>current($d,$_SESSION)===$me ? $d['users'][$me] : null);
    if (!$u) stop(401);
    $role=$me===OWNER ? 'owner' : (($u['libraryContributor']??false)===true ? 'contribute' : 'read');
    return [$u,$role];
}

// Les paramètres sont privés et indépendants des coordonnées comme des dossiers.
// Le compte est toujours celui de la session, y compris en consultation croisée.
function validSettings563(string $data): bool
{
    if (strlen($data)>24000) return false;
    $p=json_decode($data,false,6);
    if (!is_object($p) || count((array)$p)!==2 || !is_object($p->brands??null)
        || count((array)$p->brands)!==3 || !is_object($p->rates??null) || count((array)$p->rates)>180) return false;
    $air=['','Daikin','Mitsubishi Electric','Hitachi'];
    $water=array_merge($air,['Vaillant','Atlantic','Panasonic','Bosch','LG','Frisquet']);
    foreach (['air'=>$air,'water'=>$water,'hybrid'=>$water] as $k=>$allowed) {
        if (!in_array($p->brands->$k??null,$allowed,true)) return false;
    }
    foreach ($p->rates as $key=>$v) {
        if (!is_string($key) || !str_starts_with($key,'D55/') || strlen($key)>240
            || !(is_int($v)||is_float($v)) || !is_finite($v) || $v<0 || $v>95 || abs($v*100-round($v*100))>1e-7) return false;
        $pair=json_decode(substr($key,4),false,3);
        if (!is_array($pair) || count($pair)!==2 || $key!=='D55/'.json_encode($pair,JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES)) return false;
        foreach ($pair as $text) {
            if (!is_string($text) || trim($text)==='' || preg_match('/[<>\p{C}]/u',$text)!==0) return false;
        }
    }
    return true;
}

function settings563(string $dir,string $me,array $post): array
{
    $fail=static fn(int $code)=>[$code,['error'=>$code]];
    if (!preg_match('/^[a-f0-9]{64}$/D',$me)) return $fail(403);
    $write=($post['action']??null)==='prefsSave';
    $fields=['action','revision','csrf'];
    if ($write) $fields[]='data';
    if (array_diff_key($post,array_flip($fields)) || (!$write && ($post['action']??null)!=='prefsRead')) return $fail(400);
    if ($write && (!is_string($post['revision']??null) || !preg_match('/^(0|[1-9][0-9]{0,14})$/D',$post['revision'])
        || !is_string($post['data']??null) || !validSettings563($post['data']))) return $fail(400);
    $folder=$dir.'/etudes-'.$me;
    try {
        if (is_link($folder) || (!is_dir($folder) && !@mkdir($folder,0700) && !is_dir($folder)) || is_link($folder.'/lock')) return $fail(503);
        $lock=fopen($folder.'/lock','c+');
        if (!$lock) return $fail(503);
        try {
            if (!flock($lock,$write?LOCK_EX:LOCK_SH)) return $fail(503);
            $path=$folder.'/preferences.kp';
            clearstatcache(true,$path);
            if (is_link($path)) return $fail(503);
            $row=file_exists($path)?etudeLire($path,true):null;
            if ($row!==null && ($row['title']!=='Paramètres' || !validSettings563($row['data']))) return $fail(503);
            $rev=$row['rev']??0;
            if (!$write) return [200,['rev'=>$rev,'data'=>$row['data']??null]];
            if ($post['revision']!==(string)$rev) return $fail(409);
            etudeEcrire($path,['rev'=>$rev+1,'title'=>'Paramètres','updated'=>gmdate('c')],$post['data']);
            return [200,['rev'=>$rev+1]];
        } finally {fclose($lock);}
    } catch (\Throwable $e) {return $fail(503);}
}

function companyAccount(string $dir, string $me, array $u, int $prices): array
{
    [$status,$company]=etudes($dir,$me,['action'=>'companyRead'],$prices);
    if ($status===200 && $company['rev']===0 && isset($u['applicationCompany'])) {
        $profile=json_encode($u['applicationCompany'],JSON_THROW_ON_ERROR);
        if (companyValid($profile)) $company['data']=$profile;
    }
    return [$status,$company];
}

// Une référence qualifiée n'est produite et acceptée que pour l'administrateur.
// L'identité ne vient jamais du JSON d'étude. Chaque écriture conserve le
// verrou et la révision du compte d'origine, y compris après ouverture croisée.
function editionStudies(string $dir, string $me, array $u, array $post, int $prices): array
{
    $action=$post['action']??'';
    if ($action==='companyRead' && !array_diff_key($post,array_flip(['action','csrf','revision']))) {
        return companyAccount($dir,$me,$u,$prices);
    }
    if (!in_array($action,['list','read','save','clear'],true)) return etudes($dir,$me,$post,$prices);
    if (array_diff_key($post,array_flip(['action','study','revision','csrf','data']))) return [400,['error'=>400]];
    $key=$post['study']??'';
    $scoped=is_string($key) && str_contains($key,':');
    if ($me!==OWNER) {
        if ($scoped) return [403,['error'=>403]];
        return etudes($dir,$me,$post,$prices);
    }
    if ($action!=='list' && !$scoped) return etudes($dir,$me,$post,$prices);
    $accounts=db($dir,static function($d) {
        if (current($d,$_SESSION)!==OWNER) return [];
        $out=[];
        foreach ($d['users'] as $id=>$row) {
            if ($id!==OWNER && in_array($row['state'],['active','suspended'],true)
                && $id===digest($row['email'])) $out[$id]=$row['email'];
        }
        return $out;
    });
    if ($action==='list') {
        [$code,$list]=etudes($dir,$me,$post,$prices);
        if ($code!==200) return [$code,$list];
        foreach ($accounts as $id=>$label) {
            $folder=$dir.'/etudes-'.$id;
            if (!is_dir($folder)) continue;
            [$code,$part]=etudes($dir,$id,['action'=>'list'],$prices);
            if ($code!==200) return [$code,$part];
            foreach ($part['items'] as $item) {
                $item['id']=$id.':'.$item['id'];
                $item['account']=$label;
                $list['items'][]=$item;
            }
        }
        usort($list['items'],static fn($a,$b)=>strcmp($b['updated'],$a['updated']) ?: strcmp($b['id'],$a['id']));
        return [200,$list];
    }
    [$id,$uuid]=explode(':',$key,2);
    if (!isset($accounts[$id]) || !preg_match(ETUDE_UUID,$uuid)) return [404,['error'=>404]];
    // Un nouveau dossier ou une copie appartient toujours au compte connecté.
    if ($action==='save' && ($post['revision']??'')==='0') return [403,['error'=>403]];
    $post['study']=$uuid;
    [$code,$result]=etudes($dir,$id,$post,$prices);
    if ($code===200 && $action==='read') $result['account']=$accounts[$id];
    return [$code,$result];
}


function editionServe(string $dir, string $me, string $nonce, array $release): never
{
    [$u,$role]=editionIdentity($dir,$me);
    $email=$u['email'];
    $src=$release['html'];
    $pos=strpos($src,'<head>');
    must($pos!==false);
    $src=substr_replace($src,'<meta name="hp-account" content="'.esc($email).'"><meta name="hp-library" content="'.$role.'">',$pos+6,0);
    if (in_array($release['version'],['5.27.0','5.28.0','5.29.0','5.30.0','5.31.0','5.32.0','5.33.0','5.34.0','5.35.0','5.35.1','5.36.0','5.37.0','5.38.0','5.39.0','5.40.0','5.41.0','5.42.0','5.43.0','5.44.0','5.45.0','5.45.1','5.45.2','5.45.4','5.45.5','5.46.0','5.46.1','5.46.2','5.46.3','5.46.4','5.46.5','5.46.6','5.46.7','5.46.8','5.46.9','5.46.10','5.46.11'],true)) {
        [$status,$company]=companyAccount($dir,$me,$u,$release['prices']);
        $end=strpos($src,'</head>',$pos+6);
        if ($status===200 && $end!==false) {
            // Le logo peut être long. Conserver charset en début de document.
            $tag='<meta name="hp-company" content="'.esc(json_encode($company,JSON_THROW_ON_ERROR)).'">';
            $src=substr_replace($src,$tag,$end,0);
        }
    }
    if (version_compare($release['version'],'5.46.3','>=')) {
        [$code,$prefs]=settings563($dir,$me,['action'=>'prefsRead']);
        $end=strpos($src,'</head>',$pos+6);
        if ($code===200 && $end!==false) {
            $tag='<meta name="kp-settings" content="'.esc(json_encode($prefs,JSON_THROW_ON_ERROR)).'">';
            $src=substr_replace($src,$tag,$end,0);
        }
    }
    renderApp($src,$nonce,true);
}

function editionPost(string $dir, string $me, string $page, array $release): never
{
    // Le portail a déjà contrôlé l'origine, la session et le jeton CSRF.
    [$u,$role]=editionIdentity($dir,$me);
    if ($page==='etudes' && in_array(field('action'), ['docList','docRead','docEdit','docShare','docUpload','docRemove'], true)) {
        if (field('action')==='docShare' && version_compare($release['version'],'5.33.0','<')) stop(403);
        if (!in_array($release['version'],['5.28.0','5.29.0','5.30.0','5.31.0','5.32.0','5.33.0','5.34.0','5.35.0','5.35.1','5.36.0','5.37.0','5.38.0','5.39.0','5.40.0','5.41.0','5.42.0','5.43.0','5.44.0','5.45.0','5.45.1','5.45.2','5.45.4','5.45.5','5.46.0','5.46.1','5.46.2','5.46.3','5.46.4','5.46.5','5.46.6','5.46.7','5.46.8','5.46.9','5.46.10','5.46.11'],true)) stop(403);
        if (strtolower(trim(explode(';',$_SERVER['CONTENT_TYPE']??'')[0]))!=='multipart/form-data') stop(415);
        if ((int)($_SERVER['CONTENT_LENGTH']??0)>1700000) stop(413);
        $_SESSION['last']=time();
        session_write_close();
        documentsPost($dir,$me,$role);
    }
    if (strtolower(trim(explode(';',$_SERVER['CONTENT_TYPE']??'')[0]))!=='application/x-www-form-urlencoded') stop(415);
    if ((int)($_SERVER['CONTENT_LENGTH']??0)>($page==='pdf' ? 6291456 : 650000)) stop(413);
    $_SESSION['last']=time();
    session_write_close();
    if ($page==='pdf') {
        $out=pdfDocument($_POST,$release['version']);
        if (!$out) stop(400);
        header('Content-Type: application/pdf');
        header('Content-Disposition: '.$out[1]);
        header("Content-Security-Policy: default-src 'none'; frame-ancestors 'none'; base-uri 'none'");
        echo $out[0];
        exit;
    }
    if ($page!=='etudes') stop(404);
    if (in_array($_POST['action']??null,['prefsRead','prefsSave'],true)) {
        if (version_compare($release['version'],'5.46.3','<')) stop(403);
        [$status,$payload]=settings563($dir,$me,$_POST);
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode($payload,JSON_THROW_ON_ERROR);
        exit;
    }
    if (in_array($_POST['action'] ?? null,['companyRead','companySave'],true)
        && (!in_array($release['version'],['5.27.0','5.28.0','5.29.0','5.30.0','5.31.0','5.32.0','5.33.0','5.34.0','5.35.0','5.35.1','5.36.0','5.37.0','5.38.0','5.39.0','5.40.0','5.41.0','5.42.0','5.43.0','5.44.0','5.45.0','5.45.1','5.45.2','5.45.4','5.45.5','5.46.0','5.46.1','5.46.2','5.46.3','5.46.4','5.46.5','5.46.6','5.46.7','5.46.8','5.46.9','5.46.10','5.46.11'],true))) stop(403);
    [$status,$payload]=version_compare($release['version'],'5.33.0','>=')
        ? editionStudies($dir,$me,$u,$_POST,$release['prices'])
        : etudes($dir,$me,$_POST,$release['prices']);
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($payload,JSON_THROW_ON_ERROR);
    exit;
}


// Bibliothèque privée. Ni le nom d'origine ni les champs de l'utilisateur ne
// servent de chemin. Les études ne transportent aucune pièce documentaire.
function documentsMeta(string $json): ?array
{
    if (strlen($json)>12000) return null;
    $fields=['title'=>140,'brand'=>60,'series'=>90,'category'=>40,'notes'=>320,'tags'=>200];
    $meta=json_decode($json,true,3);
    if (!is_array($meta) || count($meta)!==count($fields)) return null;
    foreach ($fields as $key=>$limit) {
        $s=$meta[$key]??null;
        if (!is_string($s) || !preg_match('/^.{0,'.$limit.'}$/usD',$s)) return null;
        if ($key==='notes') $s=str_replace(["\r","\n"],'',$s);
        if (preg_match('/[\p{C}\p{Zl}\p{Zp}]/u',$s)!==0) return null;
    }
    return preg_match('/[^\p{Z}]/u',$meta['title']) ? $meta : null;
}

function documentsPost(string $dir, string $me, string $role): never
{
    if (!preg_match('/^[a-f0-9]{64}$/D',$me)
        || !in_array($role,['owner','contribute','read'],true)
        || (($role==='owner')!==($me===OWNER))) stop(403);
    $folder=$dir.'/documents-'.OWNER;
    must(is_dir($folder) || @mkdir($folder,0700) || is_dir($folder));
    must(realpath($folder)===$folder && !is_link($folder.'/lock'));
    $lock=fopen($folder.'/lock','c+');
    must($lock!==false && flock($lock,LOCK_EX));
    try { [$status,$payload]=documentsLocked($folder,field('action'),$me,$role); }
    finally { fclose($lock); }
    http_response_code($status);
    if (isset($payload['stream'])) {
        // Le fichier est déjà ouvert. Une autre opération peut changer l'index
        // sans bloquer le téléchargement ni substituer une autre version.
        header('Content-Type: application/pdf');
        header("Content-Disposition: attachment; filename=\"document.pdf\"; filename*=UTF-8''".rawurlencode($payload['filename']));
        header("Content-Security-Policy: sandbox; default-src 'none'; frame-ancestors 'none'; base-uri 'none'");
        fpassthru($payload['stream']);
        fclose($payload['stream']);
    } else {
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode($payload,JSON_THROW_ON_ERROR);
    }
    exit;
}

// Un verrou commun protège à la fois visibilité, révisions et contenu des PDF.
// Une contribution crée une nouvelle fiche sans donner la gestion du fonds.
function documentsLocked(string $folder, string $action, string $me, string $role): array
{
    $fail=static fn(int $s)=>[$s,['error'=>$s]];
    $admin=$me===OWNER && $role==='owner';
    $upload=$action==='docUpload';
    if (!$admin && !in_array($action,['docList','docRead'],true)
        && !($upload && $role==='contribute' && field('rev')==='0')) return $fail(403);
    if (!in_array($action,['docList','docRead','docEdit','docShare','docRemove','docUpload'],true)) return $fail(400);
    $allowed=['action','csrf'];
    if ($action!=='docList') array_push($allowed,'id','rev');
    if ($action==='docEdit' || $upload) $allowed[]='meta';
    if ($action==='docShare') $allowed[]='shared';
    if ($upload) array_push($allowed,'transfer','offset','size','filename','sha');
    if (array_diff_key($_POST,array_flip($allowed)) || array_keys($_FILES)!==($upload?['chunk']:[])) return $fail(400);
    foreach ($_POST as $v) if (!is_string($v)) return $fail(400);
    $index=$folder.'/index.json';
    must(!is_link($index));
    $rows=file_exists($index) ? json_decode(file_get_contents($index),true,5,JSON_THROW_ON_ERROR) : [];
    must(is_array($rows));
    $items=[]; $seen=[]; $bytes=0; $count=0;
    foreach ($rows as $item) {
        if (!empty($item['removed'])) continue;
        must(preg_match('/^[a-f0-9]{64}$/D',$item['sha'])===1 && is_int($item['size']));
        // Les anciens PDF n'ont aucun accord de partage implicite.
        $item['shared']=($item['shared']??false)===true;
        $visible=$admin || $item['shared'];
        unset($item['receipt']);
        if ($visible) $items[]=$item;
        $seen[$item['sha']]=$visible ? $item['id'] : false;
        $count++;
        $bytes+=$item['size'];
    }
    // Les transferts interrompus restent invisibles et expirent après une heure.
    $staged=0; $parts=0;
    foreach (new \DirectoryIterator($folder) as $entry) {
        if ($entry->isDot()) continue;
        must(!$entry->isLink() && $entry->isFile());
        $name=$entry->getFilename();
        if (preg_match('/^[a-f0-9]{64}\.part$/D',$name)) {
            if ($entry->getMTime()<time()-3600) must(unlink($entry->getPathname()));
            else { $staged+=$entry->getSize(); $parts++; }
        }
    }
    if ($action==='docList') {
        usort($items,static fn($a,$b)=>strcmp($b['updated'],$a['updated']) ?: strcmp($a['title'],$b['title']));
        return [200,['items'=>$items]];
    }
    $id=field('id'); $rev=field('rev');
    if (!preg_match(ETUDE_UUID,$id) || !preg_match('/^(0|[1-9][0-9]{0,14})$/D',$rev)) return $fail(400);
    $old=$rows[$id]??null;
    if ($old!==null) $old['shared']=($old['shared']??false)===true;
    if (!$admin && $old!==null && !$old['shared']) return $fail($upload ? 409 : 404);
    if (!$upload && (!$old || !empty($old['removed']))) return $fail(404);
    $conflict=(string)($old['rev']??0)!==$rev;
    if (!empty($old['removed']) || ($conflict && (!$upload || !isset($old['receipt']) || $old['rev']!==(int)$rev+1))) return $fail(409);
    $previous=$old ? $folder.'/'.$old['sha'].'.bin' : null;
    if ($previous) must(!is_link($previous) && is_file($previous) && filesize($previous)===$old['size']);
    if ($action==='docRead') {
        if (!hash_equals($old['sha'],hash_file('sha256',$previous))) return $fail(503);
        $fp=fopen($previous,'rb');
        must($fp!==false);
        return [200,['stream'=>$fp,'filename'=>$old['filename']]];
    }
    $next=(int)$rev+1;
    if ($action==='docShare') {
        if (!in_array(field('shared'),['0','1'],true)) return $fail(400);
        unset($old['receipt']);
        $old['shared']=field('shared')==='1';
        $old['rev']=$next;
        $old['updated']=gmdate('c');
        $rows[$id]=$old;
        atomic($index,json_encode($rows,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE));
        return [200,['item'=>$old]];
    }
    if ($action==='docRemove') {
        // La révision seule empêche la restauration par un ancien onglet.
        $rows[$id]=['removed'=>true,'rev'=>$next];
        atomic($index,json_encode($rows,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE));
        must(unlink($previous));
        return [200,['ok'=>true]];
    }
    $meta=documentsMeta(field('meta'));
    if ($meta===null) return $fail(400);
    if ($upload) {
        $transfer=field('transfer'); $filename=field('filename'); $expected=field('sha');
        if (!preg_match(ETUDE_UUID,$transfer) || !preg_match('/^[1-9][0-9]{0,9}$/D',field('size'))
            || !preg_match('/^(0|[1-9][0-9]{0,9})$/D',field('offset'))
            || !preg_match('/^.{1,251}\.pdf$/iuD',$filename) || strpbrk($filename,"/\\")!==false
            || preg_match('/[\p{C}\p{Zl}\p{Zp}]/u',$filename)!==0
            || ($expected!=='' && !preg_match('/^[a-f0-9]{64}$/D',$expected))) return $fail(400);
        $size=(int)field('size'); $offset=(int)field('offset');
        $chunk=$_FILES['chunk'];
        if (($chunk['error']??null)!==UPLOAD_ERR_OK || !is_string($chunk['tmp_name']??null)
            || !is_uploaded_file($chunk['tmp_name'])) return $fail(400);
        $n=filesize($chunk['tmp_name']);
        if (!$n || $offset+$n>$size) return $fail(400);
        if ($size>167772160 || $n>1572864) return $fail(413);
        $key=digest(json_encode([$id,$rev,$transfer,$size,$filename,$expected,$meta],JSON_THROW_ON_ERROR));
        // Conserver les transferts de l'administrateur en cours de publication.
        // Les ajouts délégués ont leur propre clé par compte et par transfert.
        if (!$admin) $key=digest($me.':'.$key);
        $data=file_get_contents($chunk['tmp_name']);
        must(is_string($data) && strlen($data)===$n);
        // Une réponse perdue ne justifie jamais d'écraser la révision actuelle.
        // On réémet seulement l'accusé exact de la dernière tranche validée.
        if ($offset+$n===$size) $receipt=digest($key.':'.$offset.':'.digest($data));
        if ($conflict) {
            if (!isset($receipt) || !hash_equals($old['receipt'],$receipt)) return $fail(409);
            unset($old['receipt']);
            return [200,['item'=>$old]];
        }
        if ($bytes-($old['size']??0)+$size>1073741824 || (!$old && $count>=2000)) return $fail(413);
        $part=$folder.'/'.$key.'.part';
        if (is_link($part)) return $fail(503);
        $written=is_file($part) ? filesize($part) : 0;
        if ($offset+$n===$written) {
            if (file_get_contents($part,false,null,$offset,$n)!==$data) return $fail(409);
        } else {
            if ($offset!==$written) return $fail(409);
            if ((!$written && $parts>=32) || $staged+$n>335544320) return $fail(413);
            if (!$offset && !str_starts_with($data,'%PDF-')) return $fail(422);
            if (file_put_contents($part,$data,FILE_APPEND)!==$n) {
                if (is_file($part)) unlink($part);
                return $fail(503);
            }
        }
        if ($offset+$n<$size) return [200,['offset'=>$offset+$n]];
        try {
            clearstatcache(true,$part);
            must(filesize($part)===$size);
            $tail=file_get_contents($part,false,null,max(0,$size-1024));
            if (!$tail || !str_ends_with(rtrim($tail),"%%EOF")) return $fail(422);
            $sha=hash_file('sha256',$part);
            must($sha!==false);
            if ($expected!=='' && !hash_equals($expected,$sha)) return $fail(422);
            // Aucun identifiant de document privé dans les réponses aux contributeurs.
            if (isset($seen[$sha])) return $seen[$sha]===false ? $fail(409) : [409,['duplicate'=>$seen[$sha]]];
            $destination=$folder.'/'.$sha.'.bin';
            // Si le processus a été interrompu entre le renommage du PDF et
            // celui de l'index, réutiliser seulement un fichier intact. Une
            // simple consultation ne supprime jamais un PDF hors index.
            must(!is_link($destination));
            if (file_exists($destination)) {
                must(is_file($destination) && filesize($destination)===$size && hash_equals($sha,hash_file('sha256',$destination)));
            } else must(rename($part,$destination));
        } finally {
            if (is_file($part)) unlink($part);
        }
    } else {
        $sha=$old['sha']; $size=$old['size']; $filename=$old['filename'];
    }
    $item=$meta+['shared'=>$admin ? ($old['shared']??false) : true,'id'=>$id,'rev'=>$next,'sha'=>$sha,'size'=>$size,'filename'=>$filename,'updated'=>gmdate('c')];
    $rows[$id]=$upload ? $item+['receipt'=>$receipt] : $item;
    atomic($index,json_encode($rows,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE));
    if ($upload && $previous) must(unlink($previous));
    return [200,['item'=>$item]];
}

// Appeler après contrôle de la session JLM et du jeton CSRF. L'identité provient
// exclusivement de la session active, jamais du formulaire ni du fichier importé.
const ETUDE_UUID = '/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/D';

function etudeTitre(string $data, int $nbPrix): ?string
{
    if (strlen($data) > 200000) return null;
    $d = json_decode($data, false, 32);
    $p = $d->project ?? null;
    if (($d->schema ?? null) !== 53 || !is_object($p)
        || !in_array($d->page ?? null, range(0,6), true)
        || !in_array($d->season ?? null, [0,1], true)
        || !in_array($d->review ?? null, range(0,7), true)
        || !in_array($p->type ?? null, range(0,4), true)
        || !is_string($p->title ?? null) || !preg_match('/^.{0,1800}$/usD', $p->title)
        || !is_array($p->rooms ?? null)
        || !is_array($d->prices ?? null) || count($d->prices) !== $nbPrix) return null;

    $personal = ($p->kind ?? null) === 'study';
    $n = count($p->rooms);
    if ($personal ? ($n > 30 || (!$n && $d->page > 1)) : (property_exists($p, 'kind') || $n !== 6)) return null;
    $number = static fn($v) => (is_int($v) || is_float($v)) && is_finite($v);
    foreach ($p->rooms as $r) {
        if (!is_array($r) || count($r) !== 4 || !is_string($r[0])
            || !$number($r[1]) || !$number($r[2]) || !$number($r[3])
            || $r[1] <= 0 || $r[2] <= 0) return null;
        if ($personal && (!preg_match('/^.{1,36}$/uD', $r[0]) || $r[1] > 500
            || $r[2] > 50000 || $r[3] < 5 || $r[3] > 35)) return null;
    }
    foreach ($d->prices as $a) {
        if (!is_array($a) || count($a) !== 2 || !$number($a[0]) || $a[0] < 0
            || !is_string($a[1]) || !preg_match('~^\d{2}/\d{2}/\d{4}$~D', $a[1])) return null;
    }
    $title = trim($p->title);
    return $title === '' ? 'Dossier sans titre' : $title;
}

// La première ligne contient seulement les informations nécessaires à la liste.
// Le JSON du dossier reste inchangé pour la reprise dans KlimaProjet.
function etudeLire(string $path, bool $full): array
{
    if (is_link($path) || !is_file($path)) throw new \RuntimeException();
    $file = fopen($path, 'rb');
    if (!$file) throw new \RuntimeException();
    try {
        $line = fgets($file, 32768);
        if ($line === false || !str_ends_with($line, "\n")) throw new \RuntimeException();
        $row = json_decode($line, true, 4, JSON_THROW_ON_ERROR);
        if (!is_array($row) || !is_int($row['rev'] ?? null) || $row['rev'] < 1
            || !array_key_exists('title', $row) || ($row['title'] !== null && !is_string($row['title']))
            || !is_string($row['updated'] ?? null)) throw new \RuntimeException();
        if ($full && $row['title'] !== null) {
            $data = stream_get_contents($file, 200001);
            if ($data === false || $data === '' || strlen($data) > 200000) throw new \RuntimeException();
            $row['data'] = $data;
        }
        return $row;
    } finally { fclose($file); }
}

function etudeEcrire(string $path, array $meta, string $data): void
{
    $bytes = json_encode($meta, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE)."\n".$data;
    $tmp = $path.'.'.bin2hex(random_bytes(16));
    try {
        if (file_put_contents($tmp, $bytes, LOCK_EX) !== strlen($bytes)
            || !chmod($tmp, 0600) || !rename($tmp, $path)) throw new \RuntimeException();
    } finally {
        if (is_file($tmp)) unlink($tmp);
    }
}

// Coordonnées privées de l'entreprise. Logo en pixels RVB normalisés, sans
// format de fichier à décoder, chemin, URL, métadonnées ni instructions.
function companyValid(string $data): bool
{
    if (strlen($data) > 200000) return false;
    $c = json_decode($data, false, 4);
    if (!is_object($c) || array_diff_key(get_object_vars($c), array_flip(['name','address','logo','phone','email','website','tariff']))
        || !is_string($c->name ?? null) || !is_string($c->address ?? null)
        || !is_string($c->logo ?? null)) return false;
    if (property_exists($c, 'tariff')) {
        if (!is_string($c->tariff) || strlen($c->tariff)>16000) return false;
        $list = json_decode($c->tariff, false, 5);
        $range = static fn($v,$max) => (is_int($v)||is_float($v)) && is_finite($v) && $v>=0 && $v<=$max;
        if (!is_array($list) || count($list)!==5 || !is_array($list[4]) || count($list[4])>120) return false;
        foreach ([1000,2000,100,99] as $i=>$max) if (!$range($list[$i],$max)) return false;
        $keys = [];
        foreach ($list[4] as $row) {
            if (!is_array($row) || count($row)!==4 || !is_string($row[0])
                || !preg_match('/^[^\p{C}]{1,500}$/uD',$row[0]) || isset($keys[$row[0]])
                || !$range($row[1],999999) || !$range($row[2],999999) || !$range($row[3],999999)) return false;
            $keys[$row[0]]=true;
        }
    }
    foreach ([$c->name, $c->address] as $text) {
        if (preg_match('/[\p{C}\p{Zl}\p{Zp}]/u', $text) !== 0 || !preg_match('/[^\p{Z}]/u', $text)) return false;
    }
    // Les coordonnées de contact sont facultatives, y compris sur les anciennes fiches.
    foreach (['phone'=>32, 'email'=>100, 'website'=>100] as $key=>$limit) {
        if (property_exists($c, $key) && (!is_string($c->$key) || strlen($c->$key) > $limit)) return false;
    }
    $phone = $c->phone ?? '';
    $email = $c->email ?? '';
    $website = $c->website ?? '';
    if ($phone !== '' && (!preg_match('/^\+?[0-9 ().-]{6,32}$/D', $phone)
        || !preg_match('/^[0-9]{6,18}$/D', preg_replace('/[^0-9]/', '', $phone)))) return false;
    $domain = '(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}';
    if ($email !== '' && (strpos($email, '@') > 64
        || !preg_match("~^[a-z0-9_%+'-]+(?:\\.[a-z0-9_%+'-]+)*@".$domain.'$~iD', $email))) return false;
    if ($website !== '' && !preg_match('~^(?:https?://)?'.$domain."(?:[/?#][a-z0-9._\\~!$&'()*+,;=:@%/?#-]*)?$~iD", $website)) return false;
    return preg_match('/^.{1,64}$/uD', $c->name) && preg_match('/^.{1,115}$/uD', $c->address)
        && ($c->logo === '' || (strlen($c->logo) === 165888 && preg_match('/^[0-9a-f]++$/D', $c->logo)));
}

function etudes(string $dir, string $owner, array $post, int $nbPrix): array
{
    $fail = static fn(int $code) => [$code,['error'=>$code]];
    if (!preg_match('/^[a-f0-9]{64}$/D', $owner)) return $fail(403);
    $action = $post['action'] ?? null;
    $id = $post['study'] ?? null;
    $company = $action === 'companyRead' || $action === 'companySave';
    if ($company) {
        $allowed = ['action','csrf','revision'];
        if ($action === 'companySave') $allowed[] = 'data';
        if (array_diff_key($post, array_flip($allowed))) return $fail(400);
    } else {
        if (!in_array($action, ['list','read','save','clear'], true)) return $fail(400);
        if ($action === 'list' ? array_key_exists('study', $post) : (!is_string($id) || !preg_match(ETUDE_UUID, $id))) return $fail(400);
    }
    $write = $action === 'save' || $action === 'clear' || $action === 'companySave';
    $rev = $post['revision'] ?? null;
    if ($write && (!is_string($rev) || !preg_match('/^(0|[1-9][0-9]{0,14})$/D', $rev))) return $fail(400);
    $data = ($action === 'save' || $action === 'companySave') ? ($post['data'] ?? null) : '';
    if ($action === 'companySave' && (!is_string($data) || !companyValid($data))) return $fail(400);
    $title = null;
    if ($action === 'save' && (!is_string($data) || ($title = etudeTitre($data, $nbPrix)) === null)) return $fail(400);

    // Un verrou par compte couvre lecture de la révision, décision et renommage.
    $folder = $dir.'/etudes-'.$owner;
    try {
        if (!is_dir($folder) && !@mkdir($folder, 0700) && !is_dir($folder)) return $fail(503);
        if (is_link($folder) || is_link($folder.'/lock')) return $fail(503);
        $lock = fopen($folder.'/lock', 'c+');
        if (!$lock) return $fail(503);
        try {
            if (!flock($lock, $write ? LOCK_EX : LOCK_SH)) return $fail(503);
            if ($company) {
                // Une seule fiche par compte, hors de la liste des études et de leurs exports.
                $path = $folder.'/entreprise.rgb';
                clearstatcache(true, $path);
                if (is_link($path)) return $fail(503);
                $row = file_exists($path) ? etudeLire($path, true) : null;
                if ($row !== null && ($row['title'] !== 'Entreprise' || !companyValid($row['data']))) return $fail(503);
                $version = $row['rev'] ?? 0;
                if ($action === 'companyRead') return [200, ['rev'=>$version,'data'=>$row['data'] ?? null]];
                if ((string)$version !== $rev) return $fail(409);
                // Un ancien formulaire ne connaît pas forcément ces trois champs.
                // Seule une valeur vide explicite efface une coordonnée enregistrée.
                if ($row !== null) {
                    $current = json_decode($data, true, 4, JSON_THROW_ON_ERROR);
                    $previous = json_decode($row['data'], true, 4, JSON_THROW_ON_ERROR);
                    if (array_diff_key($previous, $current)) {
                        $data = json_encode($current + $previous, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
                        if (!companyValid($data)) return $fail(400);
                    }
                }
                $next = $version + 1;
                etudeEcrire($path, ['rev'=>$next,'title'=>'Entreprise','updated'=>gmdate('c')], $data);
                return [200, ['rev'=>$next]];
            }
            if ($action === 'list') {
                $items = [];
                foreach (new \DirectoryIterator($folder) as $file) {
                    if ($file->getExtension() !== 'hp') continue;
                    $key = $file->getBasename('.hp');
                    if (!preg_match(ETUDE_UUID, $key)) continue;
                    $meta = etudeLire($file->getPathname(), false);
                    if ($meta['title'] !== null) $items[] = ['id'=>$key,'title'=>$meta['title'],'updated'=>$meta['updated'],'rev'=>$meta['rev']];
                }
                usort($items, static fn($a, $b) => strcmp($b['updated'], $a['updated']) ?: strcmp($b['id'], $a['id']));
                return [200, ['items'=>$items,'legacy'=>false]];
            }
            $path = $folder.'/'.$id.'.hp';
            clearstatcache(true, $path);
            if (is_link($path)) return $fail(503);
            $row = file_exists($path) ? etudeLire($path, $action === 'read') : null;
            if ($action === 'read') {
                if (($row['title'] ?? null) === null) return $fail(404);
                return [200, ['rev'=>$row['rev'],'data'=>$row['data']]];
            }
            // Une suppression ne conserve ni le titre ni les données. La révision
            // subsiste pour interdire la recréation depuis un ancien onglet.
            if ($row === null ? ($action !== 'save' || $rev !== '0')
                : ($row['title'] === null || (string)$row['rev'] !== $rev)) return $fail(409);
            $next = (int)$rev + 1;
            $updated = (new \DateTimeImmutable('now', new \DateTimeZone('UTC')))->format('Y-m-d\TH:i:s.v\Z');
            etudeEcrire($path, ['rev'=>$next,'title'=>$title,'updated'=>$updated], $data);
            return [200, ['rev'=>$next]];
        } finally { fclose($lock); }
    } catch (\Throwable $e) { return $fail(503); }
}

// Format fermé du générateur dossierPdf. Chaque commande est reconnue à sa
// position exacte. Images autorisées : masques de texte et, en version
// 5.27.0 ou ultérieure, au plus un logo RVB de dimensions fixes en première page.
function pdfBrand(string $version): string
{
    return version_compare($version, '5.40.0', '>=') ? 'KlimaProjet' : 'HydroPlan';
}

function pdfDrawing(string $stream, int $page, int $count, string $version): bool
{
    $profile = in_array($version,['5.27.0','5.28.0','5.29.0','5.30.0','5.31.0','5.32.0','5.33.0','5.34.0','5.35.0','5.35.1','5.36.0','5.37.0','5.38.0','5.39.0','5.40.0','5.41.0','5.42.0','5.43.0','5.44.0','5.45.0','5.45.1','5.45.2','5.45.4','5.45.5','5.46.0','5.46.1','5.46.2','5.46.3','5.46.4','5.46.5','5.46.6','5.46.7','5.46.8','5.46.9','5.46.10','5.46.11'],true);
    // Le nom varie selon la fiche. Reconnaître le filet orange et les
    // positions A4 autorisées du pied personnalisé de la version 5.29.
    $custom = in_array($version,['5.29.0','5.30.0','5.31.0','5.32.0','5.33.0','5.34.0','5.35.0','5.35.1','5.36.0','5.37.0','5.38.0','5.39.0','5.40.0','5.41.0','5.42.0','5.43.0','5.44.0','5.45.0','5.45.1','5.45.2','5.45.4','5.45.5','5.46.0','5.46.1','5.46.2','5.46.3','5.46.4','5.46.5','5.46.6','5.46.7','5.46.8','5.46.9','5.46.10','5.46.11'],true)
        ? preg_match('/\n1 0\.6 0\.118 rg 36 (?:46\.89|52\.89|56\.39) 31 2 re f\n/', $stream) === 1
        : ($profile && str_contains($stream, '(Entreprise) Tj ET'));
    if (!str_ends_with($stream, "\n")
        || !(str_contains($stream, '(JLM CHAUFFAGE) Tj ET') || $custom)
        || !str_contains($stream, '('.pdfBrand($version).' '.$version.'    /    ')
        || !str_contains($stream, '(Page '.$page.' / '.$count.') Tj ET')) return false;

    $token = <<<'RX'
~\G(?:-?\d{1,9}(?:\.\d{1,6})?|/F[12]|BT|Tf|rg|RG|Tm|re|cm|[qQmlchfSBnwjJd]|\[\d++(?:\.\d++)?(?: \d++(?:\.\d++)?){0,15}\])(?=[ \n])~
RX;
    $glyph = <<<'RX'
~\G/Span << /ActualText <feff([0-9a-f]{4,16384})> >> BDC\nq(?: -?\d{1,9}(?:\.\d{1,6})?){3} rg(?: -?\d{1,9}(?:\.\d{1,6})?){6} cm\nBI /W ([1-9]\d{0,3}) /H ([1-9]\d{0,2}) /IM true /BPC 1 /F /AHx ID\n([0-9a-f]++)>\nEI\nQ\nEMC\n~i
RX;
    $logo = <<<'RX'
~\Gq (\d{1,3}(?:\.\d{1,6})?) 0 0 (\d{1,3}(?:\.\d{1,6})?) (\d{1,3}(?:\.\d{1,6})?) (\d{1,3}(?:\.\d{1,6})?) cm\nBI /W 288 /H 96 /CS /RGB /BPC 8 /F /AHx ID\n([0-9a-f]++)>\nEI\nQ\n~
RX;
    $allowLogo = $profile && $page === 1;
    $allowCover = $page === 1 && ($version === '5.46.9' || $version === '5.46.10' || $version === '5.46.11');
    $coverPrefix = "q 595.28 0 0 297.64 0 480.25 cm\nBI ";
    $i = 0;
    $n = strlen($stream);
    while ($i < $n) {
        if ($stream[$i] === ' ' || $stream[$i] === "\n") { ++$i; continue; }
        if ($stream[$i] === '(') {
            // Les seuls échappements produits par le navigateur sont \(, \) et \\.
            ++$i;
            $length = 0;
            while ($i < $n && $stream[$i] !== ')') {
                if (++$length > 4096 || ord($stream[$i]) < 32 || $stream[$i] === '(') return false;
                if ($stream[$i] === '\\') {
                    if (++$i >= $n || !str_contains('\\()', $stream[$i])) return false;
                }
                ++$i;
            }
            if (substr($stream, $i, 7) !== ') Tj ET') return false;
            $i += 7;
            if ($i >= $n || !str_contains(" \n", $stream[$i])) return false;
            continue;
        }
        if ($allowCover && $stream[$i] === 'q' && substr($stream, $i, strlen($coverPrefix)) === $coverPrefix) {
            // SHA-256 de la commande intégrale, matrice et saut de ligne final inclus.
            $bytes = 183523;
            if ($n - $i < $bytes || !hash_equals('81e3e6c311b4b8fdaadaecc4563c3736b113f00ac136fbcad80143320a690689',
                hash('sha256', substr($stream, $i, $bytes)))) return false;
            $allowCover = false;
            $i += $bytes;
            continue;
        }
        if ($allowLogo && $stream[$i] === 'q' && preg_match($logo, $stream, $matches, 0, $i) === 1) {
            if (strlen($matches[5]) !== 165888 || (float)$matches[1] <= 0 || (float)$matches[2] <= 0
                || (float)$matches[1] + (float)$matches[3] > 595.28
                || (float)$matches[2] + (float)$matches[4] > 841.89) return false;
            $allowLogo = false;
        } elseif ($stream[$i] === '/' && substr($stream, $i, 6) === '/Span ') {
            if (preg_match($glyph, $stream, $matches, 0, $i) !== 1) return false;
            $width = (int)$matches[2];
            $height = (int)$matches[3];
            if (strlen($matches[1]) % 4 !== 0 || $width > 8192 || $height > 512
                || strlen($matches[4]) !== 2 * intdiv($width + 7, 8) * $height) return false;
        } elseif (preg_match($token, $stream, $matches, 0, $i) !== 1) return false;
        $i += strlen($matches[0]);
    }
    return true;
}

function pdfDossierValid(string $pdf, string $version): bool
{
    $pos = 0;
    $offsets = [];
    $take = static function (string $expected) use (&$pos, $pdf): bool {
        $length = strlen($expected);
        if (substr($pdf, $pos, $length) !== $expected) return false;
        $pos += $length;
        return true;
    };
    $object = static function () use (&$offsets, &$pos, $take): bool {
        $offsets[] = $pos;
        return $take(count($offsets)." 0 obj\n");
    };
    if (!$take("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
        || !$object() || !$take("<< /Type /Catalog /Pages 2 0 R >>\nendobj\n")
        || !$object() || !$take('<< /Type /Pages /Count ')
        || !preg_match('~\G([1-9]\d{0,2}) ~', $pdf, $m, 0, $pos)) return false;
    $count = (int)$m[1];
    if ($count > 256) return false;
    $kids = [];
    for ($i = 0; $i < $count; ++$i) $kids[] = (6 + $i * 2).' 0 R';
    if (!$take($count.' /Kids ['.implode(' ', $kids)."] >>\nendobj\n")) return false;
    foreach (['Helvetica', 'Helvetica-Bold'] as $font) {
        if (!$object() || !$take('<< /Type /Font /Subtype /Type1 /BaseFont /'.$font." /Encoding /WinAnsiEncoding >>\nendobj\n")) return false;
    }
    for ($page = 1; $page <= $count; ++$page) {
        if (!$object() || !$take('<< /Length ') || !preg_match('~\G([1-9]\d{0,6}) ~', $pdf, $m, 0, $pos)) return false;
        $length = (int)$m[1];
        if (!$take($length." >>\nstream\n") || $length > strlen($pdf) - $pos
            || !pdfDrawing(substr($pdf, $pos, $length), $page, $count, $version)) return false;
        $pos += $length;
        if (!$take("endstream\nendobj\n") || !$object()
            || !$take('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents '.(count($offsets)-1)." 0 R >>\nendobj\n")) return false;
    }
    $xref = $pos;
    $size = count($offsets) + 1;
    if (!$take("xref\n0 ".$size."\n0000000000 65535 f \n")) return false;
    foreach ($offsets as $offset) {
        if (!$take(str_pad((string)$offset, 10, '0', STR_PAD_LEFT)." 00000 n \n")) return false;
    }
    return $take("trailer\n<< /Size ".$size." /Root 1 0 R >>\nstartxref\n".$xref."\n%%EOF\n") && $pos === strlen($pdf);
}

// L'appelant a déjà vérifié la session JLM, l'origine et le champ csrf.
// Aucun accès à un fichier ou à la base de dossiers n'est nécessaire.
function pdfDocument(array $post, string $version): ?array
{
    $disposition = $post['disposition'] ?? null;
    $filename = $post['filename'] ?? null;
    $encoded = $post['pdf'] ?? null;
    if (array_diff_key($post, array_flip(['pdf','filename','disposition','csrf']))
        || !in_array($disposition, ['inline','attachment'], true)
        || !is_string($filename) || !is_string($encoded) || strlen($encoded) > 5333336
        || !preg_match('~\A'.pdfBrand($version).'-(\d{1,3}\.\d{1,3}(?:\.\d{1,3})?)-[\p{L}\p{N}_ -]{1,60}\.pdf\z~u', $filename, $matches)
        || $matches[1] !== $version) return null;
    $pdf = base64_decode($encoded, true);
    if ($pdf === false || strlen($pdf) > 4000000 || base64_encode($pdf) !== $encoded
        || !pdfDossierValid($pdf, $version)) return null;

    // Nom de secours pour les anciens lecteurs. Le nom UTF-8 d'origine est conservé.
    $ascii = strtr($filename, [
        'à'=>'a','â'=>'a','ä'=>'a','À'=>'A','Â'=>'A','Ä'=>'A','ç'=>'c','Ç'=>'C',
        'é'=>'e','è'=>'e','ê'=>'e','ë'=>'e','É'=>'E','È'=>'E','Ê'=>'E','Ë'=>'E',
        'î'=>'i','ï'=>'i','Î'=>'I','Ï'=>'I','ô'=>'o','ö'=>'o','Ô'=>'O','Ö'=>'O',
        'û'=>'u','ü'=>'u','ù'=>'u','Û'=>'U','Ü'=>'U','Ù'=>'U','ÿ'=>'y','Ÿ'=>'Y'
    ]);
    $ascii = preg_replace('~[^a-zA-Z0-9._-]~u', '-', $ascii);
    return [$pdf, $disposition.'; filename="'.$ascii."\"; filename*=UTF-8''".rawurlencode($filename)];
}

// The browser supplies an index only. URLs come exclusively from the verified application.
function studioOffer(string $src, string $index): ?string
{
    if (!preg_match('/^[0-9]{1,3}$/D',$index) || !preg_match('/^const offers=(\[.*\])$/m',$src,$m)) return null;
    $row = json_decode($m[1],true,8,JSON_THROW_ON_ERROR)[(int)$index] ?? null;
    if (empty($row['marker']) || !is_string($row['url']??null) || !str_starts_with($row['url'],'https://')) return null;
    return $row['url'];
}

function pricePage(string $source, string $index): never
{
    $url = studioOffer($source,$index);
    if (!$url) stop(404);
    session_write_close();
    if (!function_exists('curl_init')) stop(503);
    $c = curl_init($url);
    $text = '';
    curl_setopt_array($c, [CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS,CURLOPT_FOLLOWLOCATION=>false,
        CURLOPT_CONNECTTIMEOUT=>2,CURLOPT_TIMEOUT=>4,CURLOPT_USERAGENT=>'KlimaProjet',CURLOPT_ENCODING=>'',
        CURLOPT_WRITEFUNCTION=>static function ($handle,$part) use (&$text) {
            if (strlen($text)+strlen($part)>3500000) return 0;
            $text.=$part;
            return strlen($part);
        }]);
    if (!curl_exec($c) || curl_getinfo($c,CURLINFO_RESPONSE_CODE)!==200 || !str_starts_with(strtolower((string)curl_getinfo($c,CURLINFO_CONTENT_TYPE)),'text/html')) stop(502);
    header('Content-Type: text/plain; charset=utf-8');
    echo $text;
    exit;
}

function renderApp(string $src, string $nonce, bool $isStudio=false): never
{
    if (!$isStudio) {
    $catalogue = __DIR__.'/assets/hydroplan-catalogue.json';
    if (is_file($catalogue) && is_readable($catalogue) && filesize($catalogue)<4000000) {
        $src = str_replace('__JLM_DB__',base64_encode(file_get_contents($catalogue)), $src);
    }
    // Private mode never reopens another person's draft on a shared workstation.
    $src = preg_replace('/^function persist\(\).*$/m', "function persist(){document.getElementById('auto').textContent='Pensez à enregistrer votre projet'}", $src);
    $src = preg_replace('/^try\{let last=localStorage.*$/m', '', $src);
    must(!str_contains($src, 'localStorage'));
    }
    $bar = '<button type="button" class="plain" id="hp-leave" title="Retour à mon espace">Quitter</button>';
    $watch = <<<'JS'
<script>
(()=>{
 const home='/espace-prive.php', stamp='SESSION_STAMP';
 const close=()=>{document.body.replaceChildren();location.replace(home)};
 const leave=document.getElementById('hp-leave');
 if(leave) leave.onclick=()=>{if(confirm('Avez-vous enregistré votre projet ? Quitter KlimaProjet efface le travail non enregistré.'))location.assign(home+'?p=compte')};
 let active=true, busy=false;
 for(const ev of ['pointerdown','keydown','wheel'])addEventListener(ev,()=>active=true,{passive:true});
 async function check(){
    if (busy) return;
    busy=true;
    try{
       const r=await fetch(home+'?p=session',{method:'POST',headers:{'X-HP':stamp,'X-Activity':active?'1':'0'},cache:'no-store',signal:AbortSignal.timeout(12000)});
       if(r.status!==204){close();return}
       active=false;
       document.documentElement.style.visibility='';
    }catch{document.documentElement.style.visibility='hidden'}
    finally{busy=false}
 }
 addEventListener('pagehide',()=>{document.documentElement.style.visibility='hidden'});
 addEventListener('pageshow',e=>{if(e.persisted)check()});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){document.documentElement.style.visibility='hidden';check()}});
 setInterval(check,30000);
})();
</script>
JS;
    if ($isStudio) {
        $src = substr_replace($src,'<meta name="hp-session" content="'.$_SESSION['csrf'].'">',strpos($src,'<head>')+6,0);
        $src = substr_replace($src,str_replace('SESSION_STAMP',$_SESSION['csrf'],$watch),strrpos($src,'</body>'),0);
    } else $src = str_replace(['</header>', '</body>'], [$bar.'</header>', str_replace('SESSION_STAMP',$_SESSION['csrf'],$watch).'</body>'], $src);
    echo str_replace('<script>', '<script nonce="'.$nonce.'">', $src);
    exit;
}

// Seule la session issue de la vérification du mail ou du mot de passe
// permet de compléter une demande. Aucun identifiant n’est accepté du formulaire.
function registerCompany(string $dir, array $session, string $revision, array $company): ?string
{
    $email=$session['confirmed'] ?? '';
    if (!$email || ($session['confirmedUntil'] ?? 0)<=time() || ($session['confirmedRevision'] ?? '')!==$revision
        || empty($company['email']) || empty($company['phone']) || ($company['logo'] ?? null)!==''
        || !companyValid((string)json_encode($company))) return null;
    $id=digest($email);
    return db($dir,static function (&$d) use ($id,$email,$revision,$company) {
        $u=$d['users'][$id] ?? null;
        if (!$u || $id===OWNER || $u['state']!=='pending' || $u['email']!==$email || $u['revision']!==$revision) return null;
        $d['users'][$id]['applicationCompany']=$company;
        return $d['users'][$id]['revision']=nowId();
    });
}

function accountCompanyCard(string $dir, string $id, array $row): string
{
    $company=$row['applicationCompany'] ?? null;
    // Un profil approuvé peut avoir mis à jour sa fiche depuis KlimaProjet.
    if (($row['state'] ?? '')!=='pending' && preg_match('/^[a-f0-9]{64}$/D',$id)
        && is_file($dir.'/etudes-'.$id.'/entreprise.rgb')) {
        [$status,$record]=etudes($dir,$id,['action'=>'companyRead'],19);
        if ($status!==200) return '<small>Fiche entreprise indisponible</small>';
        if (!empty($record['data'])) $company=json_decode($record['data'],true,4,JSON_THROW_ON_ERROR);
    }
    if (!$company) return '<small class="firm-empty">Entreprise non renseignée</small>';
    $card='<div class="firm"><strong>'.esc($company['name']).'</strong><span>'.esc($company['address']).'</span>';
    foreach (['phone'=>'Tél.','email'=>'E-mail','website'=>'Site'] as $key=>$label) {
        if (($company[$key] ?? '')!=='') $card.='<span><b>'.$label.'</b> '.esc($company[$key]).'</span>';
    }
    return $card.'</div>';
}

function portal(string $dir, array $config, string $nonce): void
{
    $page = is_string($_GET['p'] ?? null) ? $_GET['p'] : '';
    $method = $_SERVER['REQUEST_METHOD'];
    if (!in_array($method, ['POST','GET','HEAD'],true)) stop(405);
    session_cache_limiter('');
    session_name('__Host-JLMHP');
    session_save_path($dir);
    session_set_cookie_params(['lifetime'=>0,'path'=>'/','secure'=>true,'httponly'=>true,'samesite'=>'Lax']);
    ini_set('session.use_strict_mode','1');
    ini_set('session.use_only_cookies','1');
    ini_set('session.gc_maxlifetime','3600');
    must(session_start());
    $_SESSION['csrf'] ??= nowId();
    $csrf = $_SESSION['csrf'];
    $input = '<input type="hidden" name="csrf" value="'.$csrf.'">';
    $me = db($dir, static fn($d) => current($d,$_SESSION));
    if ($method === 'POST') {
        if (($_SERVER['HTTP_ORIGIN'] ?? ORIGIN) !== ORIGIN || !hash_equals($csrf, $page === 'session' ? ($_SERVER['HTTP_X_HP'] ?? '') : field('csrf'))) stop(403);
        if ($page === 'session') {
            if (!$me) stop(401);
            if (($_SERVER['HTTP_X_ACTIVITY'] ?? '') === '1') $_SESSION['last'] = time();
            stop(204);
        }
        $act = field('action');
        if ($act === 'logout') {
            $_SESSION = [];
            session_destroy();
            setcookie('__Host-JLMHP','',['expires'=>1,'secure'=>true,'httponly'=>true,'path'=>'/','samesite'=>'Lax']);
            jump();
        }
        $ip = $_SERVER['REMOTE_ADDR'] ?? '';
        if ($act === 'login' || $act === 'mail') {
            $email = strtolower(trim(field('email')));
            if (!\Jlm\Contact\validEmail($email)) jump('', 'Vérifiez votre adresse e-mail.');
            $allowed = quota($dir,$act,digest($email),$ip,$config['hash_secret']);
            if ($act === 'mail') {
                if ($allowed) issue($dir,$email,static fn($e,$link)=>deliver($config,$e,$link));
                jump('', 'Si votre adresse est admissible, vous recevrez un lien valable 30 minutes. Vérifiez aussi vos courriers indésirables.');
            }
            $u = $allowed ? authenticate($dir,$email,field('password')) : null;
            if (!$u) jump('', 'Connexion impossible. Vérifiez vos identifiants ou réessayez dans 15 minutes.');
            if ($u['state'] === 'pending') {
                must(session_regenerate_id(true));
                $_SESSION = ['csrf'=>nowId(),'confirmed'=>$email,'confirmedRevision'=>$u['revision'],'confirmedUntil'=>time()+1800];
                jump('attente');
            }
            if ($u['state'] !== 'active') jump('', 'Cet accès a été désactivé. Contactez l’administrateur.');
            must(session_regenerate_id(true));
            $_SESSION = ['id'=>digest($email),'revision'=>$u['revision'],'csrf'=>nowId(),'birth'=>time(),'last'=>time()];
            if ($page==='logiciel') jump('logiciel');
            jump(digest($email) === OWNER ? 'admin' : 'compte');
        }
        if ($act==='registerCompany' && $page==='attente') {
            if ($me || empty($_SESSION['confirmed']) || ($_SESSION['confirmedUntil'] ?? 0)<=time()) stop(403);
            $company=['logo'=>''];
            foreach (['name','address','phone','email','website'] as $key) $company[$key]=trim(field('firm_'.$key));
            if (!$company['phone'] || !$company['email'] || !companyValid((string)json_encode($company))) {
                if (strlen(implode('',$company))<2048) $_SESSION['firmDraft']=$company;
                jump('attente','Vérifiez le nom, l’adresse, le téléphone et l’e-mail de l’entreprise. Le site internet est facultatif.');
            }
            $revision=registerCompany($dir,$_SESSION,field('revision'),$company);
            if (!$revision) jump('attente','La demande a changé. Vérifiez les informations avant de recommencer.');
            $_SESSION['confirmedRevision']=$revision;
            jump('attente','Votre fiche entreprise est enregistrée. L’administrateur peut examiner votre demande.');
        }
        if ($act === 'activate') {
            if (!quota($dir,'activate',digest(field('key')),$ip,$config['hash_secret'])) stop(429);
            $result = field('password')===field('repeat') ? enroll($dir,field('key'),field('password'),$confirmed,$confirmedRevision,true) : 'weak';
            if ($result === 'active' || $result === 'pending') {
                must(session_regenerate_id(true));
                $_SESSION = ['csrf'=>nowId(), 'confirmed'=>$confirmed,'confirmedUntil'=>time()+1800];
                if ($result === 'pending') {
                    $_SESSION['confirmedRevision']=$confirmedRevision;
                    jump('attente');
                }
                if (digest($confirmed) === OWNER) jump('admin','Votre accès administrateur est activé. Saisissez votre mot de passe ci-dessous pour ouvrir KlimaProjet et gérer les demandes.');
            }
            jump('', match ($result) {
                'active'=>'Mot de passe enregistré. Vous pouvez vous connecter.',
                'weak'=>'Mots de passe différents ou longueur incorrecte. Rouvrez le lien reçu et réessayez.',
                default=>'Lien expiré ou déjà utilisé. Demandez un nouveau lien.'
            });
        }
        if (in_array($page,['etudes','pdf'],true)) {
            if (!$me) stop(403);
            $edition=privateEdition($dir,$me);
            if (!$edition) stop($me===OWNER ? 503 : 403);
            editionPost($dir,$me,$page,$edition);
        }
        if ($me !== OWNER) stop(403);
        if ($act==='publier' && $page==='admin') editionUpload($dir);
        if ($act === 'update' && $page === 'admin') {
            $upload = $_FILES['app'] ?? [];
            if (($upload['error'] ?? null) !== UPLOAD_ERR_OK || $upload['size'] !== 167478 ||
                !is_string($upload['tmp_name']) || !is_uploaded_file($upload['tmp_name'])) stop(400);
            $data = file_get_contents($upload['tmp_name']);
            if (!is_string($data) || digest($data) !== UPDATE) stop(400);
            atomic($dir.'/hydroplan-'.UPDATE.'.data', $data);
            must(software($dir) === $data);
            jump('admin','Logiciel 4.1 installé. Enregistrez les études ouvertes avant de changer de version.');
        }
        $ok = moderate($dir,$_SESSION,field('target'),$act,field('revision'));
        jump('admin', $ok ? 'Décision enregistrée.' : 'Décision non appliquée. Vérifiez le statut actuel.');
    }
    if ($page==='session') stop(405);
    if ($me) $_SESSION['last']=time();
    if (in_array($page,['etudes','pdf'],true)) stop(405);
    $edition=privateEdition($dir,$me);
    if ($page==='altitude') {
        if (!$me) stop(401);
        if (!$edition || !hash_equals($csrf, $_SERVER['HTTP_X_HP'] ?? '')) stop(403);
        if (!$edition) stop(503);
        altitudePage();
    }
    if ($page==='tarif') {
        if (!$me) stop(401);
        if (!$edition) stop(403);
        pricePage($edition['html'],is_string($_GET['i']??null)?$_GET['i']:'');
    }
    if ($page==='atelier' && $edition) jump('logiciel');
    if ($page==='logiciel' && $edition) editionServe($dir,$me,$nonce,$edition);
    if ($page==='logiciel' && $me) {
        $src = software($dir);
        if (!$src) jump('compte','Le logiciel est en attente d’installation.');
        renderApp($src,$nonce);
    }
    if ($page==='admin' && $me && $me!==OWNER) stop(403);
    $confirmed = ($_SESSION['confirmedUntil'] ?? 0) > time() ? ($_SESSION['confirmed'] ?? '') : '';
    if ($confirmed === '') unset($_SESSION['confirmed'],$_SESSION['confirmedUntil']);
    $waiting = !$me && $page==='attente' && $confirmed!=='';
    if ($waiting) {
        $pending = db($dir,static fn($d) => $d['users'][digest($confirmed)] ?? null);
        $state = $pending['state'] ?? '';
        if ($state==='pending' && ($pending['revision'] ?? '')!==($_SESSION['confirmedRevision'] ?? null)) {
            unset($_SESSION['confirmed'],$_SESSION['confirmedRevision'],$_SESSION['firmDraft']);
            jump('', 'Reconnectez-vous pour compléter les informations de votre entreprise.');
        }
        $firm=$_SESSION['firmDraft'] ?? $pending['applicationCompany'] ?? ['email'=>strlen($confirmed)<=100 ? $confirmed : ''];
        unset($_SESSION['firmDraft']);
        if ($state==='active') jump('', 'Accès validé. Saisissez votre mot de passe pour ouvrir KlimaProjet.');
        if ($state!=='pending') {
            unset($_SESSION['confirmed']);
            jump('', 'Demande indisponible. Contactez l’administrateur.');
        }
    }
    $note = $_SESSION['note'] ?? '';
    unset($_SESSION['note']);
    $admin = $me===OWNER && $page==='admin';
    $ready = $me && ($edition || software($dir) !== null);
    $url = ENTRY;
?>
<!doctype html><html lang="fr"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>KlimaProjet · Espace privé</title>
<style>
:root{--ink:#001932;--blue:#0052e4;--hot:#fd521a;--cyan:#10c4e9;--sky:#b8e3fb;--line:#d6e5f1}
*{box-sizing:border-box}
body{margin:0;color:var(--ink);background:radial-gradient(ellipse at 85% 140px,#e0f6ff,transparent 55%),#f3f8fc;font:16px/1.5 system-ui,sans-serif}
header,nav,.row,.actions{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px}
header{background:white;border-bottom:1px solid var(--line);padding:16px max(5%,(100vw - 1060px)/2)}
img{display:block;width:116px}a{color:#0048be;text-underline-offset:4px}nav a{font-size:.92rem}
main{width:min(94%,990px);margin:clamp(24px,6vh,70px) auto}
section{margin:0 auto 20px;max-width:510px;background:white;border-radius:20px;padding:clamp(20px,4vw,38px);box-shadow:0 12px 38px #032f5910;border:1px solid var(--line);overflow-wrap:anywhere}
.wide{max-width:none}
.kp-brand{display:flex;align-items:center;gap:10px;padding-block:0 22px;position:relative;margin-bottom:22px}
.kp-brand svg{width:clamp(40px,11vw,50px);height:auto;flex-shrink:0;display:block}
.kp-brand b{display:block;font:800 clamp(25px,6vw,32px)/1.16 system-ui,sans-serif;letter-spacing:-.05em}
.kp-brand small{display:block;color:var(--ink);font-size:clamp(11px,2.7vw,13px);line-height:1.55;letter-spacing:.02em}
.kp-brand:after{content:"";position:absolute;inset:auto 0 0;height:3px;background:linear-gradient(90deg,var(--blue) 0 8%,var(--hot) 8% 12%,var(--cyan) 12% 24%,var(--sky) 24% 100%);border-radius:3px}
h1{font-size:clamp(26px,4vw,33px);line-height:1.16;letter-spacing:-.04em;margin:14px 0}
h2{font-size:20px}p,small{color:#3f546c}label{display:block;font-weight:600;margin:16px 0}
input,button,.btn{font:inherit;border:1px solid #aebfd1;padding:12px;border-radius:9px;color:inherit;max-width:100%}
input{display:block;width:100%;margin-top:5px;min-width:0}button,.btn{cursor:pointer;background:var(--blue);color:white;font-weight:650;text-align:center;text-decoration:none;display:inline-block;border:0;padding:12px 18px}
button:hover,.btn:hover{background:#003eac;color:white}.block{width:100%;margin:8px 0 18px}
.ghost{background:#e8f4ff;color:#0045ac;font-size:.92rem}.danger{color:#9e3325;background:#fff0ee}.danger:hover{background:#a22c14}
.row{border-top:1px solid var(--line);padding:16px 0;overflow-wrap:anywhere}.row small{display:block}
.row>div{flex:1 1 340px;min-width:0}.row form{max-width:100%;justify-content:flex-start;flex-wrap:wrap;gap:8px}.row button{max-width:100%;font-size:.92rem}
.firm{border-left:3px solid var(--cyan);padding:6px 12px;margin:9px 0;background:#f2f9ff;color:var(--ink);font-size:.92rem;overflow-wrap:anywhere}
.firm span,.firm strong{display:block}.firm b{color:#415971;font-weight:600}.firm-empty{color:#81531c;margin-top:8px}
.firm-form{border-top:1px solid var(--line);margin:18px 0;padding-top:10px}summary{font-weight:700;cursor:pointer}
.notice{background:#ecf7ff;border-left:4px solid var(--blue);padding:14px;color:var(--ink)}
aside{max-width:510px;margin:auto;font-size:.86rem;color:#425b74;padding:0 15px}
:focus-visible{outline:3px solid #0052e4;outline-offset:3px}
</style></head>
<body><header><a href="/" class="ghost btn">Retour au site</a><nav>
<?php if ($me): ?>
<?php if ($me === OWNER): ?><a href="?p=admin">Utilisateurs</a><a href="/admin/">Administration du site</a><?php endif ?>
<a href="?p=compte">Mon espace</a>
<form method="post"><?=$input?><button class="ghost" name="action" value="logout">Déconnexion</button></form>
<?php endif ?>
</nav></header><main><section class="<?=$admin?'wide':''?>">
<div class="kp-brand"><svg aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 219 205"><path fill="#0052E4" d="M0 0 H68 V65 L136 0 H205 L142 62 C114 89 92 90 67 99 C36 110 16 136 0 182 Z"/><path fill="#FD521A" d="M1 205 C21 159 45 131 82 116 C99 109 112 103 124 92 L219 205 H131 L70 133 V205 Z"/></svg><div><b>KlimaProjet</b><small>Chauffage et climatisation</small></div></div>
<?php if ($note): ?><p class="notice" role="status"><?=esc($note)?></p><?php endif ?>
<?php if ($page === 'activation'): ?>
<h1>Choisir mon mot de passe</h1>
<p>Votre adresse sera confirmée à l’enregistrement. Tout nouvel accès utilisateur est soumis à validation.</p>
<form method="post" id="activate"><?=$input?><input type="hidden" name="key" id="key">
<small>15 caractères minimum, 72 octets maximum. Une phrase composée de plusieurs mots est plus facile à retenir.</small>
<label>Mot de passe<input type="password" name="password" required minlength="15" maxlength="72" autocomplete="new-password"></label>
<label>Confirmer le mot de passe<input type="password" name="repeat" required minlength="15" maxlength="72" autocomplete="new-password"></label>
<button name="action" value="activate" class="block">Enregistrer mon mot de passe</button></form>
<a href="?p=demande">Demander un autre lien</a>
<script nonce="<?=$nonce?>">
const f=document.querySelector('#activate'),k=location.hash.slice(1);
history.replaceState(null,'',location.pathname+location.search);
if(!/^[a-f0-9]{64}$/.test(k)) f.textContent='Lien incomplet. Rouvrez le message reçu.';
else{f.elements.key.value=k;f.addEventListener('input',()=>{
const a=f.elements.password,b=f.elements.repeat;
a.setCustomValidity(new TextEncoder().encode(a.value).length>72||[...a.value].length<15?'Utilisez au moins 15 caractères et au maximum 72 octets.':'');
b.setCustomValidity(b.value!==a.value?'Saisissez deux fois le même mot de passe.':'')})}
</script>
<?php elseif ($waiting): ?>
<h1>Validation en attente</h1>
<p>Votre adresse <strong><?=esc($confirmed)?></strong> est confirmée et votre mot de passe est enregistré.</p>
<p>L’administrateur KlimaProjet doit autoriser cette adresse. Après son accord, utilisez le même mot de passe.</p>
<details class="firm-form" <?=empty($pending['applicationCompany']) || isset($firm['logo']) && $firm!==$pending['applicationCompany'] ? 'open' : ''?>>
<summary><?=empty($pending['applicationCompany'])?'Identifier mon entreprise':'Modifier mon entreprise'?></summary>
<p>Ces coordonnées permettent à l’administrateur d’identifier votre entreprise avant validation. Elles prérempliront votre fiche KlimaProjet.</p>
<form method="post" action="?p=attente"><?=$input?><input type="hidden" name="revision" value="<?=esc($pending['revision'])?>">
<label>Nom de l’entreprise<input name="firm_name" autocomplete="organization" required maxlength="64" value="<?=esc($firm['name']??'')?>"></label>
<label>Adresse complète, code postal et ville<input name="firm_address" autocomplete="street-address" required maxlength="115" value="<?=esc($firm['address']??'')?>"></label>
<label>Téléphone professionnel<input name="firm_phone" type="tel" autocomplete="tel" required maxlength="32" value="<?=esc($firm['phone']??'')?>"></label>
<label>E-mail professionnel<input name="firm_email" type="email" autocomplete="email" required maxlength="100" value="<?=esc($firm['email']??'')?>"></label>
<label>Site internet (facultatif)<input name="firm_website" autocomplete="url" maxlength="100" placeholder="www.exemple.fr" value="<?=esc($firm['website']??'')?>"></label>
<button name="action" value="registerCompany" class="block">Enregistrer mon entreprise</button></form></details>
<a class="btn block" href="?p=attente">Vérifier ma validation</a>
<div class="actions"><a href="<?=$url?>">Me connecter</a><a href="?p=admin">Connexion administrateur</a></div>
<?php elseif (!$me && $page==='demande'): ?>
<h1>Obtenir un lien personnel</h1>
<p>Pour une première demande ou un mot de passe oublié, indiquez votre adresse. Le lien reçu permet de choisir votre mot de passe. Il est valable 30 minutes.</p>
<form method="post"><?=$input?><label>Adresse e-mail<input type="email" name="email" autocomplete="email" required maxlength="254"></label>
<button class="block" name="action" value="mail">Recevoir mon lien</button></form><a href="<?=$url?>">Retour à la connexion</a>
<?php elseif (!$me): ?>
<h1><?=$page==='admin'?'Accès administrateur':'Connexion à KlimaProjet'?></h1>
<p><?=$page==='admin'?'Utilisez l’adresse administrateur désignée. Pour sa première connexion, choisissez « Demander un accès » avec cette adresse.':'Retrouvez vos études de chauffage et de climatisation, vos schémas et vos devis.'?></p>
<form method="post" id="hp-login"><?=$input?>
<label>Adresse e-mail<input type="email" name="email" required autocomplete="username" maxlength="254" value="<?=esc($page==='admin' && digest($confirmed)!==OWNER ? '' : $confirmed)?>"></label>
<label>Mot de passe<input type="password" name="password" required autocomplete="current-password"></label>
<button class="block" name="action" value="login"><?=$page==='admin'?'Accéder à la gestion des utilisateurs':'Se connecter'?></button></form>
<div class="actions"><a href="?p=demande">Demander un accès</a><a href="?p=demande">Mot de passe oublié ?</a></div>
<?php elseif ($admin):
    $users = db($dir, static fn($d) => current($d,$_SESSION)===OWNER ? $d['users'] : []);
    unset($users[OWNER]); ?>
<h1>Accès au logiciel</h1>
<p>Vous êtes connecté en tant qu’administrateur. Vérifiez la fiche entreprise avant d’autoriser une demande. L’ajout de PDF communs est un droit distinct. Vous seul pouvez modifier, remplacer ou supprimer ces PDF. Un changement de droit impose une nouvelle connexion.</p>
<?php if ($ready): ?>
<a class="btn" href="?p=logiciel">Ouvrir KlimaProjet</a>
<p>Version <?=esc($edition['version']??'4.1')?> · Accès par votre compte</p>
<?php else: ?><p class="notice">Installation en attente.</p><?php endif ?>
<?php if (($edition['sha256']??null)!==JLM_EDITIONS[0]['sha256']): ?>
<details><summary>Publier KlimaProjet <?=esc(JLM_EDITIONS[0]['version'])?></summary>
<form method="post" enctype="multipart/form-data"><?=$input?>
<label>Fichier validé · KlimaProjet <?=esc(JLM_EDITIONS[0]['version'])?> (HTML)<input type="file" name="app" accept=".html" required></label>
<button name="action" value="publier">Installer la version validée</button></form></details>
<?php endif ?>
<?php foreach (['pending'=>'En attente','active'=>'Autorisés','suspended'=>'Suspendus ou refusés'] as $s=>$label):
    $group = array_filter($users,static fn($u)=>$u['state']===$s); ?>
<h2><?=esc($label)?> · <?=count($group)?></h2>
<?php if (!$group): ?><small>Aucun compte</small><?php endif ?>
<?php foreach ($group as $id=>$row): ?><div class="row"><div><strong><?=esc($row['email'])?></strong><small>Depuis le <?=date('d/m/Y',$row['since'])?></small><?=accountCompanyCard($dir,$id,$row)?></div>
<form method="post" class="actions"><?=$input?><input type="hidden" name="target" value="<?=esc($id)?>"><input type="hidden" name="revision" value="<?=esc($row['revision'])?>">
<?php if ($s==='pending'): ?><?php if (!empty($row['companyRequired']) && empty($row['applicationCompany'])): ?><small>Fiche entreprise à compléter</small><?php else: ?><button name="action" value="approve">Autoriser</button><?php endif ?><button class="danger" name="action" value="reject">Refuser</button>
<?php elseif ($s==='active'): ?>
<button class="ghost" name="action" value="<?=!empty($row['editionAccess'])?'revokeEdition':'grantEdition'?>"><?=!empty($row['editionAccess'])?'Retirer l’accès cloud':'Autoriser la version cloud'?></button>
<?php if (!empty($row['editionAccess'])): ?>
<?php if (!empty($row['libraryContributor'])): ?>
<button class="ghost" name="action" value="revokeLibrary">Retirer le droit d’ajout de PDF</button>
<?php else: ?>
<button class="ghost" name="action" value="grantLibrary">Autoriser l’ajout de PDF communs</button>
<?php endif ?>
<?php endif ?>
<button class="danger" name="action" value="suspend">Suspendre</button>
<?php else: ?><button name="action" value="resume">Réactiver</button><?php endif ?>
</form></div><?php endforeach; endforeach ?>
<?php else: ?>
<h1>Mon espace KlimaProjet</h1>
<?php $myRow=db($dir,static fn($d) => current($d,$_SESSION)===$me ? $d['users'][$me] : null); ?>
<?php if ($myRow): ?><h2>Mon entreprise</h2><?=accountCompanyCard($dir,$me,$myRow)?><?php endif ?>
<?php if ($edition): ?><p>KlimaProjet <?=esc($edition['version'])?> · Vérifiez la sauvegarde dans « Mes dossiers » avant de quitter. Une copie locale est disponible dans « Fichier ».</p>
<?php else: ?><p>Enregistrez votre projet sur votre appareil avant de quitter. Utilisez ensuite « Ouvrir » pour reprendre votre fichier JSON.</p><?php endif ?>
<p>La session expire après 30 minutes d’inactivité ou 8 heures de connexion.</p>
<?php if ($ready): ?><a class="btn block" href="?p=logiciel">Ouvrir KlimaProjet</a><?php else: ?><p class="notice">Installation en attente. Contactez l’administrateur.</p><?php endif ?>
<?php endif ?>
</section>
<aside><details><summary>Confidentialité et gestion des accès</summary><p>JLM Chauffage utilise votre adresse e-mail et les coordonnées de votre entreprise pour examiner les demandes et gérer les accès. Les demandes en attente expirent après 30 jours. <?php if ($edition): ?>Vos dossiers sont accessibles à vous et à l’administrateur. Les autres utilisateurs ne peuvent pas les consulter.<?php else: ?>Les projets restent sur votre appareil.<?php endif ?> <a href="/mentions-legales">Informations et droits</a></p></details></aside></main>
<script nonce="<?=$nonce?>">addEventListener('pageshow',e=>{if(e.persisted)location.reload()})</script>
</body></html>
<?php
}

function start(): void
{
    ini_set('display_errors','0');
    umask(0077);
    date_default_timezone_set('Europe/Paris');
    header('Cache-Control: private, no-store, max-age=0');
    header('X-Robots-Tag: noindex, nofollow, noarchive');
    header('Referrer-Policy: same-origin');
    header('X-Content-Type-Options: nosniff');
    header('Content-Type: text/html; charset=utf-8');
    $nonce = base64_encode(random_bytes(24));
    header("Content-Security-Policy: default-src 'none'; script-src 'nonce-$nonce'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self' data: blob:; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
    if (strtolower($_SERVER['HTTP_HOST'] ?? '')!=='www.jlm-chauffage.com' || !in_array($_SERVER['HTTPS'] ?? '', ['on','1'],true)) stop(403);
    $root = realpath($_SERVER['DOCUMENT_ROOT'] ?? '');
    must($root !== false && $root === __DIR__);
    $private = realpath(dirname($root).'/private');
    must($private!==false && !str_starts_with($private.'/', $root.'/'));
    $conf = realpath($private.'/contact.php');
    must($conf===$private.'/contact.php' && is_readable($conf));
    require_once $root.'/api/contact-mail.php';
    $config = require $conf;
    must(is_array($config) && \Jlm\Contact\configurationValid($config));
    $dir = $private.'/hydroplan';
    if (!is_dir($dir)) must(mkdir($dir,0700) || is_dir($dir));
    must(realpath($dir)===$dir && is_writable($dir));
    portal($dir,$config,$nonce);
}

if (PHP_SAPI !== 'cli') {
    try { start(); }
    catch (\Throwable $e) { http_response_code(503); echo 'Service temporairement indisponible. Réessayez plus tard ou contactez l’administrateur.'; }
}
