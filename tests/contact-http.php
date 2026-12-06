<?php
declare(strict_types=1);

// Real PHP HTTP entry point, with mail() forced into a local file collector.
// This test never uses a system mailer, SMTP server, or external HTTP destination.
$temporary = sys_get_temp_dir() . '/jlm-contact-http-' . bin2hex(random_bytes(6));
$servers = [];
$count = 0;

function expectHttp(bool $condition, string $message): void
{
    global $count;
    if (!$condition) {
        throw new RuntimeException($message);
    }
    $count++;
}

function removeHttpTree(string $directory): void
{
    if (!is_dir($directory)) {
        return;
    }
    foreach (new FilesystemIterator($directory) as $entry) {
        if ($entry->isDir() && !$entry->isLink()) {
            removeHttpTree($entry->getPathname());
        } else {
            unlink($entry->getPathname());
        }
    }
    rmdir($directory);
}

function stopHttpServer($process): void
{
    if (!is_resource($process)) {
        return;
    }
    if (proc_get_status($process)['running']) {
        proc_terminate($process);
        $deadline = microtime(true) + 2;
        while (proc_get_status($process)['running'] && microtime(true) < $deadline) {
            usleep(20000);
        }
        if (proc_get_status($process)['running']) {
            proc_terminate($process, 9);
        }
    }
    proc_close($process);
}

function httpRequest(string $base, string $method = 'POST', ?array $payload = null, string $origin = 'https://preview.example.invalid'): array
{
    if (!preg_match('~^http://127\.0\.0\.1:[0-9]+$~D', $base)) {
        throw new RuntimeException('Only a loopback test server is allowed.');
    }
    $context = stream_context_create(['http' => [
        'method' => $method,
        'header' => "Content-Type: application/json\r\nOrigin: $origin\r\nConnection: close\r\n",
        'content' => $payload === null ? '' : json_encode($payload, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE),
        'ignore_errors' => true,
        'follow_location' => 0,
        'timeout' => 3,
    ]]);
    $http_response_header = [];
    $raw = @file_get_contents($base . '/api/contact.php', false, $context);
    if ($raw === false || !preg_match('~^HTTP/\S+ ([0-9]{3})~', $http_response_header[0] ?? '', $match)) {
        throw new RuntimeException('The local PHP server did not return an HTTP response.');
    }
    $headers = [];
    foreach (array_slice($http_response_header, 1) as $line) {
        if (str_contains($line, ':')) {
            [$name, $value] = explode(':', $line, 2);
            $headers[strtolower(trim($name))] = trim($value);
        }
    }
    try {
        $body = json_decode($raw, true, 16, JSON_THROW_ON_ERROR);
    } catch (JsonException $exception) {
        throw new RuntimeException('Local HTTP ' . $match[1] . ' returned invalid JSON: ' . substr($raw, 0, 300), 0, $exception);
    }
    return ['status' => (int) $match[1], 'headers' => $headers, 'body' => $body];
}

function httpStartupFailure(string $reason, string $lastProbe, string $logPath): RuntimeException
{
    // Both the response and log belong to this isolated fixture; no real configuration is loaded.
    $log = is_file($logPath) ? file_get_contents($logPath) : false;
    return new RuntimeException($reason . "\nLast loopback probe: " . $lastProbe
        . "\nLocal PHP server log:\n" . ($log === false ? '(unavailable)' : substr($log, -2500)));
}

function startHttpServer(string $configPath, string $documentRoot, string $collector, string $logPath): array
{
    global $servers;
    // Reserve an available loopback port, then hand it to PHP's development server.
    $socket = stream_socket_server('tcp://127.0.0.1:0', $errno, $error);
    if ($socket === false) {
        throw new RuntimeException('Could not reserve a local test port.');
    }
    $address = stream_socket_get_name($socket, false);
    fclose($socket);
    if ($address === false || !preg_match('~^127\.0\.0\.1:[0-9]+$~D', $address)) {
        throw new RuntimeException('Unexpected local server address.');
    }
    // -d values pass through PHP's INI parser: a leading shell quote is consumed there.
    // Restrict these generated absolute paths to shell-safe characters before joining them.
    foreach ([PHP_BINARY, $collector] as $path) {
        if (!preg_match('~^/[a-zA-Z0-9_./-]+$~D', $path)) {
            throw new RuntimeException('The local collector requires shell-safe absolute fixture paths.');
        }
    }
    $sendmailCommand = PHP_BINARY . ' -n ' . $collector;
    $guard = dirname($collector) . '/require-local-transport.php';
    file_put_contents($guard, '<?php if (ini_get("sendmail_path") !== ' . var_export($sendmailCommand, true)
        . ') { http_response_code(503); echo \'{"error":"local_transport_guard_mismatch"}\'; exit; }');
    chmod($guard, 0600);
    // Ignore host INI files for both processes. Even an explicitly empty
    // mail.force_extra_parameters would override mail()'s fifth argument.
    $command = [PHP_BINARY, '-n', '-d', 'display_errors=0', '-d', 'log_errors=1', '-d', 'opcache.enable_cli=0',
        '-d', 'auto_prepend_file=' . $guard, '-d', 'sendmail_path=' . $sendmailCommand,
        '-S', $address, '-t', $documentRoot];
    $environment = getenv();
    unset($environment['PHP_CLI_SERVER_WORKERS']);
    $environment['JLM_CONTACT_CONFIG'] = $configPath;
    $process = proc_open($command, [0 => ['pipe', 'r'], 1 => ['file', $logPath, 'a'], 2 => ['file', $logPath, 'a']], $pipes, null, $environment);
    if (!is_resource($process)) {
        throw new RuntimeException('Could not launch the local PHP server.');
    }
    fclose($pipes[0]);
    $servers[] = $process;
    $base = 'http://' . $address;
    $deadline = microtime(true) + 5;
    $lastProbe = '(not attempted)';
    do {
        if (!proc_get_status($process)['running']) {
            throw httpStartupFailure('The local PHP server exited before becoming ready.', $lastProbe, $logPath);
        }
        $response = null;
        try {
            $response = httpRequest($base, 'GET');
        } catch (Throwable $exception) {
            // Startup only: the server may not yet be listening.
            $lastProbe = $exception->getMessage();
        }
        if ($response !== null) {
            if ($response['status'] === 405) {
                return ['process' => $process, 'base' => $base];
            }
            $lastProbe = 'HTTP ' . $response['status'] . ' ' . substr(json_encode($response['body'], JSON_THROW_ON_ERROR), 0, 300);
            throw httpStartupFailure('The local PHP endpoint returned an unexpected readiness response.', $lastProbe, $logPath);
        }
        usleep(25000);
    } while (microtime(true) < $deadline);
    throw httpStartupFailure('The local PHP endpoint did not become ready.', $lastProbe, $logPath);
}

function capturedCalls(string $path): array
{
    if (!is_file($path)) {
        return [];
    }
    return array_map(static function (string $line): array {
        $entry = json_decode($line, true, 4, JSON_THROW_ON_ERROR);
        $message = base64_decode($entry['message'], true);
        if ($message === false || !is_array($entry['arguments'] ?? null)) {
            throw new RuntimeException('Invalid local collector output.');
        }
        return ['message' => $message, 'arguments' => $entry['arguments']];
    }, file($path, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES));
}

function capturedMessages(string $path): array
{
    return array_column(capturedCalls($path), 'message');
}

try {
    mkdir($temporary, 0700);
    mkdir($temporary . '/public', 0700);
    mkdir($temporary . '/public/api', 0700);
    mkdir($temporary . '/private', 0700);
    foreach (['contact.php', 'contact-lib.php', 'contact-mail.php'] as $name) {
        copy(__DIR__ . '/../server/' . $name, $temporary . '/public/api/' . $name);
    }
    $capture = $temporary . '/private/messages.jsonl';
    $failFlag = $temporary . '/private/reject-transport';
    $collector = $temporary . '/private/collect-mail.php';
    // Capture stdin and argv locally; no system mailer or external service is used.
    $collectorCode = '<?php' . "\n"
        . '$message = file_get_contents("php://stdin");' . "\n"
        . 'if ($message === false) { exit(74); }' . "\n"
        . '$record = json_encode(["message" => base64_encode($message), "arguments" => array_slice($argv, 1)], JSON_THROW_ON_ERROR) . "\n";' . "\n"
        . 'if (file_put_contents(' . var_export($capture, true) . ', $record, FILE_APPEND | LOCK_EX) === false) { exit(74); }' . "\n"
        . 'exit(is_file(' . var_export($failFlag, true) . ') ? 75 : 0);' . "\n";
    file_put_contents($collector, $collectorCode);
    chmod($collector, 0600);
    $config = [
        'enabled' => true,
        'recipient' => 'devis@example.invalid',
        'from_email' => 'formulaire@example.invalid',
        'sender_domains' => ['example.invalid'],
        'allowed_origins' => ['https://preview.example.invalid'],
        'hash_secret' => str_repeat('integration-only-', 4),
    ];
    $configPath = $temporary . '/private/contact.php';
    file_put_contents($configPath, "<?php\nreturn " . var_export($config, true) . ";\n");
    chmod($configPath, 0600);
    $request = [
        'nom' => 'Élodie de test',
        'email' => 'client@example.invalid',
        'telephone' => '',
        'commune' => 'Ludres 54710',
        'besoin' => 'chauffage',
        'message' => "TEST HTTP LOCAL — aucun courriel réel.\nContrôle des caractères accentués.",
        'website' => '',
        'requestId' => '8cd580a4-e7e0-4adc-989b-9eb449ca9501',
    ];
    $server = startHttpServer($configPath, $temporary . '/public', $collector, $temporary . '/private/server.log');
    $accepted = httpRequest($server['base'], 'POST', $request);
    expectHttp($accepted['status'] === 200 && $accepted['body']['ok'] === true, 'A valid HTTP request must be accepted by the local collector.');
    $reference = $accepted['body']['reference'] ?? '';
    expectHttp(preg_match('/^JLM-[0-9]{8}-[A-F0-9]{12}$/D', $reference) === 1, 'The HTTP response must expose a valid reference.');
    expectHttp(str_starts_with($accepted['headers']['content-type'] ?? '', 'application/json'), 'The endpoint must respond with JSON.');
    expectHttp(($accepted['headers']['cache-control'] ?? '') === 'no-store', 'Form responses must not be cached.');
    expectHttp(($accepted['headers']['x-content-type-options'] ?? '') === 'nosniff', 'The endpoint must disable content sniffing.');
    $messages = capturedMessages($capture);
    expectHttp(count($messages) === 1, 'One accepted request must invoke the collector exactly once.');
    $arguments = capturedCalls($capture)[0]['arguments'];
    expectHttp($arguments === [], 'Native mail() must use the four-argument path without additional sendmail options. Captured fixture arguments: ' . json_encode($arguments, JSON_THROW_ON_ERROR));
    $normalized = str_replace(["\r\n", "\r"], "\n", $messages[0]);
    [$rawHeaders, $encodedBody] = explode("\n\n", $normalized, 2);
    expectHttp(preg_match('/^To: devis@example\.invalid$/mi', $rawHeaders) === 1, 'Native mail() must use only the configured fixture recipient.');
    expectHttp(preg_match('/^From: JLM Chauffage <formulaire@example\.invalid>$/mi', $rawHeaders) === 1, 'The MIME sender must come from the private configuration.');
    expectHttp(preg_match('/^Reply-To: client@example\.invalid$/mi', $rawHeaders) === 1, 'The visitor email must be used for replies.');
    expectHttp(str_contains($rawHeaders, 'Subject: [JLM Chauffage] Demande ' . $reference), 'The mail subject must include the same reference as the HTTP response.');
    expectHttp(preg_match('/^Content-Type: text\/plain; charset=UTF-8$/mi', $rawHeaders) === 1, 'The captured message must be plain UTF-8 text.');
    expectHttp(preg_match('/^Content-Transfer-Encoding: base64$/mi', $rawHeaders) === 1, 'The captured body must declare base64 MIME encoding.');
    $body = base64_decode(preg_replace('/\s+/', '', $encodedBody), true);
    expectHttp($body !== false && str_contains($body, $request['message']) && str_contains($body, $request['nom']) && str_contains($body, $reference), 'The MIME body must preserve the test data, accents, newlines and reference.');
    $replayed = httpRequest($server['base'], 'POST', $request);
    expectHttp($replayed['status'] === 200 && $replayed['body']['reference'] === $reference, 'A repeated HTTP request must return the original reference.');
    expectHttp(count(capturedMessages($capture)) === 1, 'An identical replay must not invoke the local mail collector again.');
    $invalid = httpRequest($server['base'], 'POST', array_replace($request, ['message' => str_repeat('a', 19)]));
    expectHttp($invalid['status'] === 422 && $invalid['body']['ok'] === false && isset($invalid['body']['errors']['message']), 'HTTP validation must reject a 19-character message.');
    $forbidden = httpRequest($server['base'], 'POST', $request, 'https://other.example.invalid');
    expectHttp($forbidden['status'] === 403 && $forbidden['body']['ok'] === false, 'An unlisted HTTP Origin must be rejected.');
    expectHttp(count(capturedMessages($capture)) === 1, 'Validation and origin errors must not reach the collector.');
    stopHttpServer($server['process']);

    $unsafeSenderConfig = array_replace($config, ['from_email' => "sender'alias@example.invalid", 'storage_dir' => $temporary . '/private/unsafe-sender-state']);
    $unsafeSenderConfigPath = $temporary . '/private/unsafe-sender.php';
    file_put_contents($unsafeSenderConfigPath, "<?php\nreturn " . var_export($unsafeSenderConfig, true) . ";\n");
    chmod($unsafeSenderConfigPath, 0600);
    $server = startHttpServer($unsafeSenderConfigPath, $temporary . '/public', $collector, $temporary . '/private/server.log');
    $unsafeSender = httpRequest($server['base'], 'POST', $request);
    expectHttp($unsafeSender['status'] === 503 && $unsafeSender['body']['ok'] === false, 'A sender valid as an email but unsafe for a shell argument must disable the real endpoint.');
    expectHttp(count(capturedMessages($capture)) === 1, 'An unsafe configured sender must never invoke native mail().');
    stopHttpServer($server['process']);

    // This isolated fixture deliberately has no vendor directory. SMTP must fail
    // honestly without opening a connection or falling back to the native collector.
    $smtpConfig = array_replace($config, ['transport' => 'smtp', 'smtp' => [
        'host' => 'smtp.ionos.fr', 'port' => 465, 'encryption' => 'ssl',
        'username' => $config['from_email'], 'password' => 'fixture-only-not-a-real-password',
    ], 'storage_dir' => $temporary . '/private/smtp-missing-state']);
    $smtpConfigPath = $temporary . '/private/smtp-config.php';
    file_put_contents($smtpConfigPath, "<?php\nreturn " . var_export($smtpConfig, true) . ";\n");
    chmod($smtpConfigPath, 0600);
    $server = startHttpServer($smtpConfigPath, $temporary . '/public', $collector, $temporary . '/private/server.log');
    $smtpUnavailable = httpRequest($server['base'], 'POST', $request);
    expectHttp($smtpUnavailable['status'] === 503 && $smtpUnavailable['body']['ok'] === false, 'Missing SMTP dependencies must produce an honest unavailable response.');
    expectHttp(count(capturedMessages($capture)) === 1, 'A selected SMTP transport must never fall back to native mail().');
    expectHttp(!str_contains(json_encode($smtpUnavailable), $smtpConfig['smtp']['password']), 'SMTP failure must not expose credentials.');
    stopHttpServer($server['process']);

    $publicConfig = $temporary . '/public/unsafe-config.php';
    file_put_contents($publicConfig, "<?php\nreturn " . var_export($config, true) . ";\n");
    $server = startHttpServer($publicConfig, $temporary . '/public', $collector, $temporary . '/private/server.log');
    $unsafe = httpRequest($server['base'], 'POST', $request);
    expectHttp($unsafe['status'] === 503 && $unsafe['body']['ok'] === false, 'An active configuration inside the public document root must be refused.');
    expectHttp(count(capturedMessages($capture)) === 1, 'A public configuration must never reach the collector.');
    stopHttpServer($server['process']);

    $config['storage_dir'] = $temporary . '/private/rejected-state';
    $rejectedConfig = $temporary . '/private/rejected-config.php';
    file_put_contents($rejectedConfig, "<?php\nreturn " . var_export($config, true) . ";\n");
    chmod($rejectedConfig, 0600);
    file_put_contents($failFlag, 'reject');
    $server = startHttpServer($rejectedConfig, $temporary . '/public', $collector, $temporary . '/private/server.log');
    $rejected = httpRequest($server['base'], 'POST', $request);
    expectHttp($rejected['status'] === 503 && $rejected['body']['ok'] === false && !isset($rejected['body']['reference']), 'A nonzero local transport exit must produce an honest unavailable response.');
    expectHttp(count(capturedMessages($capture)) === 2, 'The rejected request must actually exercise native mail() through the local collector.');
    echo "OK — $count HTTP assertions; native mail() captured locally; no real mail sent.\n";
} finally {
    foreach ($servers as $process) {
        stopHttpServer($process);
    }
    removeHttpTree($temporary);
}
