<?php
declare(strict_types=1);

namespace Jlm\Contact;

const MAX_BODY_BYTES = 16384;
const IDEMPOTENCY_TTL = 86400;
const RATE_WINDOW = 3600;
const RATE_LIMIT = 5;
const MIN_INTERVAL = 30;
const MAX_STATE_BYTES = 1048576;

/** @return array{status:int,body:array,headers:array} */
function response(int $status, string $message, array $extra = [], array $headers = []): array
{
    return ['status' => $status, 'body' => ['ok' => $status === 200, 'message' => $message] + $extra, 'headers' => $headers];
}

function unavailable(): array
{
    return response(503, 'Le formulaire est temporairement indisponible. Merci de réessayer plus tard ou de nous appeler.');
}

function validEmail(string $email): bool
{
    return strlen($email) <= 254 && !preg_match('/[\x00-\x20\x7f]/', $email)
        && filter_var($email, FILTER_VALIDATE_EMAIL) !== false;
}

/** ASCII controls are forbidden in single-line fields, including before trimming. */
function textLength(string $value): int
{
    return preg_match_all('/./us', $value, $unused) ?: 0;
}

/** @return array{data:array,errors:array} */
function validate(array $input): array
{
    $errors = [];
    $data = [];
    foreach (['nom', 'email', 'telephone', 'commune', 'besoin', 'message', 'website', 'requestId'] as $field) {
        $value = $input[$field] ?? '';
        if (!is_string($value) || preg_match('//u', $value) !== 1) {
            $errors[$field] = 'Ce champ doit contenir du texte valide.';
            $data[$field] = '';
            continue;
        }
        $pattern = $field === 'message' ? '/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/' : '/[\x00-\x1f\x7f]/';
        if (preg_match($pattern, $value)) {
            $errors[$field] = 'Ce champ contient des caractères non autorisés.';
        }
        $data[$field] = trim(str_replace(["\r\n", "\r"], "\n", $value));
    }
    foreach (['nom' => [2, 100], 'commune' => [2, 100], 'message' => [20, 5000]] as $field => [$min, $max]) {
        $length = textLength($data[$field]);
        if ($length < $min || $length > $max) {
            $errors[$field] = "Saisissez entre $min et $max caractères.";
        }
    }
    if ($data['email'] !== '' && !validEmail($data['email'])) {
        $errors['email'] = 'Saisissez une adresse e-mail valide.';
    }
    if ($data['telephone'] !== '' && (strlen($data['telephone']) > 30
        || !preg_match('/^\+?[0-9 ().-]+$/D', $data['telephone'])
        || !preg_match('/^[0-9]{7,15}$/D', preg_replace('/[^0-9]/', '', $data['telephone'])))) {
        $errors['telephone'] = 'Saisissez un numéro de téléphone valide.';
    }
    if ($data['email'] === '' && $data['telephone'] === '') {
        $errors['email'] = 'Indiquez un e-mail ou un téléphone pour recevoir une réponse.';
        $errors['telephone'] = 'Indiquez un e-mail ou un téléphone pour recevoir une réponse.';
    }
    if (!in_array($data['besoin'], ['chauffage', 'pac', 'climatisation', 'plomberie', 'ventilation', 'autre'], true)) {
        $errors['besoin'] = 'Choisissez le type de besoin.';
    }
    if (!preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iD', $data['requestId'])) {
        $errors['requestId'] = 'La référence de la demande est invalide. Rechargez la page.';
    }
    $data['requestId'] = strtolower($data['requestId']);
    if ($data['website'] !== '') {
        $errors['website'] = 'La demande n’a pas pu être validée.';
    }
    return ['data' => $data, 'errors' => $errors];
}

/** Only explicit HTTPS origins are allowed; no request-controlled host fallback. */
function validOrigin(string $origin): bool
{
    $parts = parse_url($origin);
    return is_array($parts) && ($parts['scheme'] ?? '') === 'https' && isset($parts['host'])
        && !isset($parts['user'], $parts['pass']) && !isset($parts['path'])
        && !isset($parts['query']) && !isset($parts['fragment'])
        && preg_match('~^https://[a-z0-9.-]+(?::[0-9]{1,5})?$~D', $origin) === 1;
}

function isWithin(string $path, string $root): bool
{
    $root = rtrim($root, DIRECTORY_SEPARATOR);
    return $path === $root || str_starts_with($path, $root . DIRECTORY_SEPARATOR);
}

/** Returns the canonical private directory, refusing any storage beneath document root. */
function storageDirectory(array $config): ?string
{
    $path = $config['storage_dir'] ?? '';
    $root = $config['document_root'] ?? '';
    if (!is_string($path) || !str_starts_with($path, '/') || !is_string($root) || $root === '') {
        return null;
    }
    $documentRoot = realpath($root);
    $parent = realpath(dirname($path));
    if ($documentRoot === false || $parent === false || isWithin($parent, $documentRoot) || is_link($path)) {
        return null;
    }
    if (!is_dir($path) && !@mkdir($path, 0700)) {
        return null;
    }
    $directory = realpath($path);
    if ($directory === false || isWithin($directory, $documentRoot) || !is_writable($directory)) {
        return null;
    }
    @chmod($directory, 0700);
    return $directory;
}

function configurationValid(array $config): bool
{
    // Keep the fixed business sender simple and separate from visitor Reply-To.
    if (($config['enabled'] ?? null) !== true || !is_string($config['from_email'] ?? null)
        || !is_string($config['recipient'] ?? null) || !validEmail($config['from_email'])
        || preg_match('/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+$/D', $config['from_email']) !== 1
        || !validEmail($config['recipient']) || !is_string($config['hash_secret'] ?? null)
        || strlen($config['hash_secret']) < 32 || !is_array($config['allowed_origins'] ?? null)
        || $config['allowed_origins'] === [] || !is_array($config['sender_domains'] ?? null)) {
        return false;
    }
    $domain = strtolower(substr(strrchr($config['from_email'], '@'), 1));
    if (!in_array($domain, $config['sender_domains'], true)) {
        return false;
    }
    foreach ($config['allowed_origins'] as $origin) {
        if (!is_string($origin) || !validOrigin($origin)) {
            return false;
        }
    }
    $transport = array_key_exists('transport', $config) ? $config['transport'] : 'mail';
    if ($transport === 'mail') {
        return true;
    }
    if ($transport !== 'smtp' || !is_array($config['smtp'] ?? null)) {
        return false;
    }
    $smtp = $config['smtp'];
    // One explicit provider, implicit TLS and the same authenticated From address.
    // There is no plaintext mode, alternate host list or automatic mail() fallback.
    return ($smtp['host'] ?? null) === 'smtp.ionos.fr'
        && ($smtp['port'] ?? null) === 465
        && ($smtp['encryption'] ?? null) === 'ssl'
        && ($smtp['username'] ?? null) === $config['from_email']
        && is_string($smtp['password'] ?? null)
        && strlen($smtp['password']) >= 1 && strlen($smtp['password']) <= 4096
        && !str_contains($smtp['password'], "\0");
}

/** Atomic persistence; the separate stable lock file remains locked across rename(). */
function writeState(string $directory, array $state): bool
{
    $json = json_encode($state, JSON_THROW_ON_ERROR);
    if (strlen($json) > MAX_STATE_BYTES) {
        return false;
    }
    $temporary = $directory . '/.state-' . bin2hex(random_bytes(8));
    $stream = @fopen($temporary, 'x+b');
    if ($stream === false) {
        return false;
    }
    @chmod($temporary, 0600);
    $written = fwrite($stream, $json);
    $ok = $written === strlen($json) && fflush($stream);
    if ($ok && function_exists('fsync')) {
        $ok = fsync($stream);
    }
    fclose($stream);
    if (!$ok || !@rename($temporary, $directory . '/state.json')) {
        @unlink($temporary);
        return false;
    }
    return true;
}

/** No form contents, email address, raw IP or raw requestId are persisted here. */
function readState(string $directory, int $now): array
{
    $file = $directory . '/state.json';
    $state = ['rates' => [], 'requests' => []];
    if (is_link($file)) {
        throw new \RuntimeException('Unsafe state file');
    }
    if (is_file($file)) {
        if (filesize($file) > MAX_STATE_BYTES) {
            throw new \RuntimeException('State limit reached');
        }
        $raw = file_get_contents($file);
        $state = json_decode($raw === false ? '' : $raw, true, 32, JSON_THROW_ON_ERROR);
        if (!is_array($state) || !is_array($state['rates'] ?? null) || !is_array($state['requests'] ?? null)) {
            throw new \RuntimeException('Invalid state');
        }
    }
    foreach ($state['rates'] as $key => $times) {
        if (!is_array($times)) {
            throw new \RuntimeException('Invalid rate state');
        }
        $state['rates'][$key] = array_values(array_filter($times, static fn ($at): bool => is_int($at) && $at > $now - RATE_WINDOW));
        if ($state['rates'][$key] === []) {
            unset($state['rates'][$key]);
        }
    }
    foreach ($state['requests'] as $key => $request) {
        if (!is_array($request) || !is_int($request['expires'] ?? null)
            || !is_string($request['fingerprint'] ?? null)
            || preg_match('/^[0-9a-f]{64}$/D', $request['fingerprint']) !== 1
            || !in_array($request['status'] ?? null, ['pending', 'sent'], true)
            || !is_string($request['reference'] ?? null)
            || preg_match('/^JLM-[0-9]{8}-[A-F0-9]{12}$/D', $request['reference']) !== 1) {
            throw new \RuntimeException('Invalid request state');
        }
        if ($request['expires'] <= $now) {
            unset($state['requests'][$key]);
        }
    }
    return $state;
}

/**
 * Transport callback signature: (string $to, string $subject, string $body, array $headers): bool.
 * The callback must not perform its own retry. Only a strict true means accepted.
 * @return array{status:int,body:array,headers:array}
 */
function handle(array $server, string $rawBody, array $config, callable $sendMail, ?callable $clock = null): array
{
    if (($server['REQUEST_METHOD'] ?? '') !== 'POST') {
        return response(405, 'Seules les demandes POST sont acceptées.', [], ['Allow' => 'POST']);
    }
    if (strlen($rawBody) > MAX_BODY_BYTES || (int) ($server['CONTENT_LENGTH'] ?? 0) > MAX_BODY_BYTES) {
        return response(413, 'La demande est trop volumineuse.');
    }
    if (!preg_match('~^application/json(?:\s*;\s*charset=utf-8)?$~iD', trim((string) ($server['CONTENT_TYPE'] ?? '')))) {
        return response(415, 'Le format JSON est requis.');
    }
    if (!configurationValid($config)) {
        return unavailable();
    }
    $origin = $server['HTTP_ORIGIN'] ?? '';
    if (!is_string($origin) || !in_array($origin, $config['allowed_origins'], true)) {
        return response(403, 'Cette origine n’est pas autorisée.');
    }
    try {
        $input = json_decode($rawBody, false, 16, JSON_THROW_ON_ERROR);
    } catch (\JsonException $exception) {
        return response(400, 'La demande JSON est invalide.');
    }
    if (!$input instanceof \stdClass) {
        return response(400, 'La demande JSON doit être un objet.');
    }
    $validated = validate((array) $input);
    if ($validated['errors'] !== []) {
        return response(422, 'Merci de vérifier les champs du formulaire.', ['errors' => $validated['errors']]);
    }
    $ip = $server['REMOTE_ADDR'] ?? '';
    if (!is_string($ip) || filter_var($ip, FILTER_VALIDATE_IP) === false) {
        return unavailable();
    }
    $directory = storageDirectory($config);
    if ($directory === null || is_link($directory . '/state.lock')) {
        return unavailable();
    }
    $lock = @fopen($directory . '/state.lock', 'c+b');
    if ($lock === false) {
        return unavailable();
    }
    @chmod($directory . '/state.lock', 0600);
    if (!flock($lock, LOCK_EX | LOCK_NB)) {
        fclose($lock);
        return response(503, 'Une demande est en cours de traitement. Réessayez avec la même référence.', [], ['Retry-After' => '3']);
    }
    $reservedReference = null;
    try {
        $now = $clock === null ? time() : $clock();
        if (!is_int($now) || $now < 0) {
            return unavailable();
        }
        $data = $validated['data'];
        $state = readState($directory, $now);
        $secret = $config['hash_secret'];
        $ipKey = hash_hmac('sha256', 'ip:' . $ip, $secret);
        $requestKey = hash_hmac('sha256', 'request:' . $data['requestId'], $secret);
        $fingerprint = hash_hmac('sha256', json_encode($data, JSON_THROW_ON_ERROR), $secret);
        $previous = $state['requests'][$requestKey] ?? null;
        if ($previous !== null) {
            if (!writeState($directory, $state)) {
                return unavailable();
            }
            if (!hash_equals($previous['fingerprint'], $fingerprint)) {
                return response(409, 'Cette référence correspond à une autre demande. Créez une nouvelle référence.');
            }
            if ($previous['status'] === 'sent') {
                return response(200, 'Votre demande a été transmise au service d’envoi.', ['reference' => $previous['reference']]);
            }
            return response(503, 'Le résultat de cet envoi doit être vérifié. Contactez-nous avec cette référence.', ['reference' => $previous['reference']]);
        }
        $attempts = $state['rates'][$ipKey] ?? [];
        $lastAttempt = $attempts === [] ? null : max($attempts);
        if (count($attempts) >= RATE_LIMIT || ($lastAttempt !== null && $now - $lastAttempt < MIN_INTERVAL)) {
            $retry = count($attempts) >= RATE_LIMIT ? max(1, min($attempts) + RATE_WINDOW - $now) : MIN_INTERVAL - ($now - $lastAttempt);
            // Persist expired-entry pruning even on a throttled request.
            if (!writeState($directory, $state)) {
                return unavailable();
            }
            return response(429, 'Trop de demandes rapprochées. Merci de patienter avant de réessayer.', [], ['Retry-After' => (string) $retry]);
        }
        $reference = 'JLM-' . gmdate('Ymd', $now) . '-' . strtoupper(bin2hex(random_bytes(6)));
        $state['rates'][$ipKey][] = $now;
        $state['requests'][$requestKey] = [
            'fingerprint' => $fingerprint,
            'status' => 'pending',
            'reference' => $reference,
            'expires' => $now + IDEMPOTENCY_TTL,
        ];
        // Write ahead: a crash after mail() must never silently trigger another send.
        if (!writeState($directory, $state)) {
            return unavailable();
        }
        $reservedReference = $reference;
        $body = "Nouvelle demande depuis le site JLM CHAUFFAGE\n"
            . "Référence : $reference\n"
            . "Nom : {$data['nom']}\n"
            . "E-mail : " . ($data['email'] ?: 'Non renseigné') . "\n"
            . "Téléphone : " . ($data['telephone'] ?: 'Non renseigné') . "\n"
            . "Commune / code postal : {$data['commune']}\n"
            . "Besoin : {$data['besoin']}\n\nMessage :\n{$data['message']}\n";
        $headers = [
            'From' => 'JLM Chauffage <' . $config['from_email'] . '>',
            'MIME-Version' => '1.0',
            'Content-Type' => 'text/plain; charset=UTF-8',
            'Content-Transfer-Encoding' => 'base64',
        ];
        if ($data['email'] !== '') {
            $headers['Reply-To'] = $data['email'];
        }
        $subject = '[JLM Chauffage] Demande ' . $reference;
        $accepted = $sendMail($config['recipient'], $subject, chunk_split(base64_encode($body), 76, "\r\n"), $headers) === true;
        if (!$accepted) {
            unset($state['requests'][$requestKey]);
            writeState($directory, $state);
            return unavailable();
        }
        $state['requests'][$requestKey]['status'] = 'sent';
        if (!writeState($directory, $state)) {
            // The on-disk pending marker prevents resending after an uncertain result.
            return response(503, 'Le résultat de cet envoi doit être vérifié. Contactez-nous avec cette référence.', ['reference' => $reference]);
        }
        return response(200, 'Votre demande a été transmise au service d’envoi.', ['reference' => $reference]);
    } catch (\Throwable $exception) {
        // No exception text or personal data is logged or returned.
        if ($reservedReference !== null) {
            return response(503, 'Le résultat de cet envoi doit être vérifié. Contactez-nous avec cette référence.', ['reference' => $reservedReference]);
        }
        return unavailable();
    } finally {
        flock($lock, LOCK_UN);
        fclose($lock);
    }
}
