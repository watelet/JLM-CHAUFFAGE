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

function enroll(string $dir, string $key, string $password, ?string &$confirmed = null): string
{
    $confirmed = null;
    if (!preg_match('/^[a-f0-9]{64}$/D', $key)) return 'expired';
    $hash = digest($key);
    if (!db($dir, static fn($d) => isset($d['links'][$hash]))) return 'expired';
    if (!preg_match('/^.{15,72}$/usD', $password) || strlen($password) > 72 || str_contains($password, "\0")) return 'weak';
    $encoded = defined('PASSWORD_ARGON2ID')
        ? password_hash($password, PASSWORD_ARGON2ID)
        : password_hash($password, PASSWORD_BCRYPT, ['cost'=>12]);
    return db($dir, static function (&$d) use ($hash,$encoded,&$confirmed) {
        $link = $d['links'][$hash] ?? null;
        if (!$link) return 'expired';
        $email = $link['email'];
        $id = digest($email);
        $old = $d['users'][$id] ?? null;
        if (($old['revision'] ?? '') !== $link['revision'] || ($old['state'] ?? '') === 'suspended') return 'expired';
        $state = enrollmentState($id,$old);
        $confirmed = $email;
        $d['users'][$id] = ['email'=>$email,'hash'=>$encoded,'state'=>$state,'revision'=>nowId(),'since'=>$old['since'] ?? time()];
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
        $state = ['pending'=>['approve'=>'active','reject'=>'suspended'],
            'active'=>['suspend'=>'suspended'], 'suspended'=>['resume'=>'active']][$u['state']][$action] ?? null;
        if (!$state) return false;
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
    $body = "Bonjour,\n\nPour confirmer votre adresse et choisir votre mot de passe HydroPlan, ouvrez ce lien personnel dans les 30 minutes.\n\n$url\n\nCe lien est à usage unique. Ne le transférez à personne. Si vous n’avez rien demandé, ignorez ce message.\n\nJLM Chauffage";
    return \Jlm\Contact\sendMessage($config,$email,'HydroPlan - votre lien personnel',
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

function renderApp(string $src, string $nonce): never
{
    $catalogue = __DIR__.'/assets/hydroplan-catalogue.json';
    if (is_file($catalogue) && is_readable($catalogue) && filesize($catalogue)<4000000) {
        $src = str_replace('__JLM_DB__',base64_encode(file_get_contents($catalogue)), $src);
    }
    // Private mode never reopens another person's draft on a shared workstation.
    $src = preg_replace('/^function persist\(\).*$/m', "function persist(){document.getElementById('auto').textContent='Pensez à enregistrer votre projet'}", $src);
    $src = preg_replace('/^try\{let last=localStorage.*$/m', '', $src);
    must(!str_contains($src, 'localStorage'));
    $bar = '<button type="button" class="plain" id="hp-leave" title="Retour à mon espace">Quitter</button>';
    $watch = <<<'JS'
<script>
(()=>{
 const home='/espace-prive.php', stamp='SESSION_STAMP';
 const close=()=>{document.body.replaceChildren();location.replace(home)};
 const leave=document.getElementById('hp-leave');
 leave.onclick=()=>{if(confirm('Avez-vous enregistré votre projet ? Quitter HydroPlan efface le travail non enregistré.'))location.assign(home+'?p=compte')};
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
    $src = str_replace(['</header>', '</body>'], [$bar.'</header>', str_replace('SESSION_STAMP',$_SESSION['csrf'],$watch).'</body>'], $src);
    echo str_replace('<script>', '<script nonce="'.$nonce.'">', $src);
    exit;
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
                $_SESSION['confirmed'] = $email;
                $_SESSION['confirmedUntil'] = time()+1800;
                jump('attente');
            }
            if ($u['state'] !== 'active') jump('', 'Cet accès a été désactivé. Contactez JLM Chauffage.');
            must(session_regenerate_id(true));
            $_SESSION = ['id'=>digest($email),'revision'=>$u['revision'],'csrf'=>nowId(),'birth'=>time(),'last'=>time()];
            jump(digest($email) === OWNER ? 'admin' : 'compte');
        }
        if ($act === 'activate') {
            if (!quota($dir,'activate',digest(field('key')),$ip,$config['hash_secret'])) stop(429);
            $result = field('password')===field('repeat') ? enroll($dir,field('key'),field('password'),$confirmed) : 'weak';
            if ($result === 'active' || $result === 'pending') {
                must(session_regenerate_id(true));
                $_SESSION = ['csrf'=>nowId(), 'confirmed'=>$confirmed,'confirmedUntil'=>time()+1800];
                if ($result === 'pending') jump('attente');
                if (digest($confirmed) === OWNER) jump('admin','Votre accès administrateur est activé. Saisissez votre mot de passe ci-dessous pour ouvrir HydroPlan et gérer les demandes.');
            }
            jump('', match ($result) {
                'active'=>'Mot de passe enregistré. Vous pouvez vous connecter.',
                'weak'=>'Mots de passe différents ou longueur incorrecte. Rouvrez le lien reçu et réessayez.',
                default=>'Lien expiré ou déjà utilisé. Demandez un nouveau lien.'
            });
        }
        if ($me !== OWNER) stop(403);
        if ($act === 'update' && $page === 'admin') {
            $upload = $_FILES['app'] ?? [];
            if (($upload['error'] ?? null) !== UPLOAD_ERR_OK || $upload['size'] !== 167478 ||
                !is_string($upload['tmp_name']) || !is_uploaded_file($upload['tmp_name'])) stop(400);
            $data = file_get_contents($upload['tmp_name']);
            if (!is_string($data) || digest($data) !== UPDATE) stop(400);
            atomic($dir.'/hydroplan-'.UPDATE.'.data', $data);
            must(software($dir) === $data);
            jump('admin','HydroPlan 4.1 installé. Enregistrez les études ouvertes avant de changer de version.');
        }
        $ok = moderate($dir,$_SESSION,field('target'),$act,field('revision'));
        jump('admin', $ok ? 'Décision enregistrée.' : 'Décision non appliquée. Vérifiez le statut actuel.');
    }
    if ($page==='session') stop(405);
    if ($me) $_SESSION['last']=time();
    if ($page==='logiciel') {
        if (!$me) stop(401);
        $src = software($dir);
        if (!$src) jump('compte','Le logiciel est en attente d’installation.');
        renderApp($src,$nonce);
    }
    if ($page==='admin' && $me && $me!==OWNER) stop(403);
    $confirmed = ($_SESSION['confirmedUntil'] ?? 0) > time() ? ($_SESSION['confirmed'] ?? '') : '';
    if ($confirmed === '') unset($_SESSION['confirmed'],$_SESSION['confirmedUntil']);
    $waiting = !$me && $page==='attente' && $confirmed!=='';
    if ($waiting) {
        $state = db($dir,static fn($d) => $d['users'][digest($confirmed)]['state'] ?? '');
        if ($state==='active') jump('', 'Accès validé. Saisissez votre mot de passe pour ouvrir HydroPlan.');
        if ($state!=='pending') {
            unset($_SESSION['confirmed']);
            jump('', 'Demande indisponible. Contactez JLM Chauffage.');
        }
    }
    $note = $_SESSION['note'] ?? '';
    unset($_SESSION['note']);
    $admin = $me===OWNER && $page==='admin';
    $ready = $me && software($dir) !== null;
    $url = ENTRY;
?>
<!doctype html><html lang="fr"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>HydroPlan · Espace privé — JLM Chauffage</title>
<style>
*{box-sizing:border-box}body{margin:0;color:#15394e;background:#f1f6f8;font:16px/1.5 system-ui,sans-serif}
header,nav,.row,.actions{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px}
header{background:white;border-bottom:1px solid #d5e0e5;padding:16px max(5%,(100vw - 1060px)/2)}
img{display:block;width:116px}a{color:#006898;text-underline-offset:4px}nav a{font-size:.92rem}
main{width:min(94%,990px);margin:clamp(28px,6vh,70px) auto}section{margin:0 auto 20px;max-width:510px;background:white;border-radius:20px;padding:clamp(20px,4vw,38px);box-shadow:0 6px 24px #12354a0a;border:1px solid #dce7eb}
.wide{max-width:none}.eyebrow{display:flex;align-items:center;gap:9px;color:#056997;text-transform:uppercase;letter-spacing:.13em;font-weight:700;font-size:.78rem}
.eyebrow:before{content:"";width:21px;height:4px;background:#f78f34;border-radius:3px}
h1{font-size:clamp(27px,4vw,36px);line-height:1.16;letter-spacing:-.04em;margin:14px 0}
h2{font-size:20px}p,small{color:#495f6b}label{display:block;font-weight:600;margin:16px 0}
input,button,.btn{font:inherit;border:1px solid #afc5ce;padding:12px;border-radius:9px}
input{display:block;width:100%;margin-top:5px;min-width:0}button,.btn{cursor:pointer;background:#006da3;color:white;font-weight:650;text-align:center;text-decoration:none;display:inline-block;border:0;padding:12px 18px}
button:hover,.btn:hover{background:#154963;color:white}.block{width:100%;margin:8px 0 18px}
.ghost{background:#ebf4f8;color:#005d88;font-size:.92rem}.danger{color:#9e3325;background:#fff0ee}
.row{border-top:1px solid #dae7ec;padding:16px 0;overflow-wrap:anywhere}.row small{display:block}
.notice{background:#e8f4fa;border-left:4px solid #006da3;padding:14px;color:#15394e}
aside{max-width:510px;margin:auto;font-size:.86rem;color:#48616e;padding:0 15px}
:focus-visible{outline:3px solid #ec881e;outline-offset:3px}
</style></head>
<body><header><a href="/"><img src="/assets/logo-jlm.png" alt="JLM Chauffage"></a><nav>
<?php if ($me): ?>
<?php if ($me === OWNER): ?><a href="?p=admin">Utilisateurs</a><a href="/admin/">Administration JLM</a><?php endif ?>
<a href="?p=compte">Mon espace</a>
<form method="post"><?=$input?><button class="ghost" name="action" value="logout">Déconnexion</button></form>
<?php else: ?><a href="/">Retour au site</a><?php endif ?>
</nav></header><main><section class="<?=$admin?'wide':''?>">
<div class="eyebrow">HydroPlan · Espace privé</div>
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
<p>L’administrateur HydroPlan doit autoriser cette adresse. Après son accord, utilisez le même mot de passe.</p>
<a class="btn block" href="?p=attente">Vérifier ma validation</a>
<div class="actions"><a href="<?=$url?>">Me connecter</a><a href="?p=admin">Connexion administrateur</a></div>
<?php elseif (!$me && $page==='demande'): ?>
<h1>Obtenir un lien personnel</h1>
<p>Pour une première demande ou un mot de passe oublié, indiquez votre adresse. Le lien reçu permet de choisir votre mot de passe. Il est valable 30 minutes.</p>
<form method="post"><?=$input?><label>Adresse e-mail<input type="email" name="email" autocomplete="email" required maxlength="254"></label>
<button class="block" name="action" value="mail">Recevoir mon lien</button></form><a href="<?=$url?>">Retour à la connexion</a>
<?php elseif (!$me): ?>
<h1><?=$page==='admin'?'Accès administrateur':'Connexion à HydroPlan'?></h1>
<p><?=$page==='admin'?'Utilisez l’adresse administrateur désignée. Pour sa première connexion, choisissez « Demander un accès » avec cette adresse.':'Créez vos schémas de chauffage et reprenez vos études enregistrées.'?></p>
<form method="post" id="hp-login"><?=$input?>
<label>Adresse e-mail<input type="email" name="email" required autocomplete="username" maxlength="254" value="<?=esc($page==='admin' && digest($confirmed)!==OWNER ? '' : $confirmed)?>"></label>
<label>Mot de passe<input type="password" name="password" required autocomplete="current-password"></label>
<button class="block" name="action" value="login"><?=$page==='admin'?'Accéder à la gestion des utilisateurs':'Se connecter'?></button></form>
<div class="actions"><a href="?p=demande">Demander un accès</a><a href="?p=demande">Mot de passe oublié ?</a></div>
<?php elseif ($admin):
    $users = db($dir, static fn($d) => current($d,$_SESSION)===OWNER ? $d['users'] : []);
    unset($users[OWNER]); ?>
<h1>Accès au logiciel</h1>
<p>Vous êtes connecté en tant qu’administrateur. Pour valider un compte, cliquez sur « Autoriser » sous « En attente ». Le demandeur peut ensuite vérifier sa validation ou se connecter.</p>
<?php if (!$ready): ?>
<p class="notice">HydroPlan est indisponible. Contactez le responsable du site.</p>
<?php else: ?><a class="btn" href="?p=logiciel">Ouvrir HydroPlan</a><?php endif ?>
<?php if (!is_file($dir.'/hydroplan-'.UPDATE.'.data')): ?>
<form method="post" enctype="multipart/form-data"><?=$input?>
<label>Mise à jour des calculs · HydroPlan.html<input type="file" name="app" accept=".html" required></label>
<button name="action" value="update">Installer HydroPlan 4.1</button></form>
<?php else: ?><p>HydroPlan 4.1 · Unités et contrôles de calcul</p><?php endif ?>
<?php foreach (['pending'=>'En attente','active'=>'Autorisés','suspended'=>'Suspendus ou refusés'] as $s=>$label):
    $group = array_filter($users,static fn($u)=>$u['state']===$s); ?>
<h2><?=esc($label)?> · <?=count($group)?></h2>
<?php if (!$group): ?><small>Aucun compte</small><?php endif ?>
<?php foreach ($group as $id=>$row): ?><div class="row"><div><strong><?=esc($row['email'])?></strong><small>Depuis le <?=date('d/m/Y',$row['since'])?></small></div>
<form method="post" class="actions"><?=$input?><input type="hidden" name="target" value="<?=esc($id)?>"><input type="hidden" name="revision" value="<?=esc($row['revision'])?>">
<?php if ($s==='pending'): ?><button name="action" value="approve">Autoriser</button><button class="danger" name="action" value="reject">Refuser</button>
<?php elseif ($s==='active'): ?><button class="danger" name="action" value="suspend">Suspendre</button>
<?php else: ?><button name="action" value="resume">Réactiver</button><?php endif ?>
</form></div><?php endforeach; endforeach ?>
<?php else: ?>
<h1>Mes schémas hydrauliques</h1>
<p>Enregistrez votre projet sur votre appareil avant de quitter. Utilisez ensuite « Ouvrir » pour reprendre votre fichier JSON.</p>
<p>La session expire après 30 minutes d’inactivité ou 8 heures de connexion. Enregistrez régulièrement.</p>
<?php if ($ready): ?><a class="btn block" href="?p=logiciel">Ouvrir HydroPlan</a><?php else: ?><p class="notice">Installation en attente. Contactez l’administrateur.</p><?php endif ?>
<?php endif ?>
</section>
<aside>JLM Chauffage utilise votre adresse pour gérer les accès. Les demandes en attente expirent après 30 jours. Les projets restent sur votre appareil. <a href="/mentions-legales">Informations et droits</a></aside></main>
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
    catch (\Throwable $e) { http_response_code(503); echo 'Service temporairement indisponible. Réessayez plus tard ou contactez JLM Chauffage.'; }
}
