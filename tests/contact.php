<?php
declare(strict_types=1);

require_once __DIR__ . '/../server/contact-lib.php';

use function Jlm\Contact\handle;

// Every transport is injected. This test file must never call native mail().
$temporary = sys_get_temp_dir() . '/jlm-contact-test-' . bin2hex(random_bytes(6));
mkdir($temporary, 0700);
mkdir($temporary . '/public', 0700);
mkdir($temporary . '/private', 0700);
$count = 0;

function expect(bool $condition, string $message): void
{
    global $count;
    if (!$condition) {
        throw new RuntimeException($message);
    }
    $count++;
}

function fixture(string $name): array
{
    global $temporary;
    return [
        'enabled' => true,
        'recipient' => 'info@jlm-chauffage.fr',
        'from_email' => 'formulaire@example.com',
        'sender_domains' => ['example.com'],
        'hash_secret' => str_repeat('test-secret-', 6),
        'allowed_origins' => ['https://www.jlm-chauffage.com'],
        'storage_dir' => $temporary . '/private/' . $name,
        'document_root' => $temporary . '/public',
    ];
}

function request(array $overrides = []): array
{
    return array_replace([
        'nom' => 'Client de test',
        'email' => 'client@example.net',
        'telephone' => '',
        'commune' => 'Ludres 54710',
        'besoin' => 'chauffage',
        'message' => 'TEST AUTOMATIQUE : demande de devis sans envoi réel.',
        'website' => '',
        'requestId' => '8cd580a4-e7e0-4adc-989b-9eb449ca9501',
    ], $overrides);
}

function server(array $overrides = []): array
{
    return array_replace([
        'REQUEST_METHOD' => 'POST',
        'CONTENT_TYPE' => 'application/json; charset=utf-8',
        'HTTP_ORIGIN' => 'https://www.jlm-chauffage.com',
        'REMOTE_ADDR' => '192.0.2.5',
    ], $overrides);
}

function jsonBody(array $overrides = []): string
{
    return json_encode(request($overrides), JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
}

function removeTree(string $directory): void
{
    foreach (new FilesystemIterator($directory) as $entry) {
        if ($entry->isDir() && !$entry->isLink()) {
            removeTree($entry->getPathname());
        } else {
            unlink($entry->getPathname());
        }
    }
    rmdir($directory);
}

try {
    $now = 1807000000;
    $clock = static function () use (&$now): int { return $now; };
    $calls = [];
    $transport = static function ($to, $subject, $body, $headers) use (&$calls): bool {
        $calls[] = compact('to', 'subject', 'body', 'headers');
        return true;
    };
    $never = static function (): bool { throw new RuntimeException('Unexpected transport invocation'); };
    $config = fixture('accepted');
    $accepted = handle(server(), jsonBody(), $config, $transport, $clock);
    expect($accepted['status'] === 200 && $accepted['body']['ok'] === true, 'An accepted message must succeed.');
    expect(count($calls) === 1 && $calls[0]['to'] === 'info@jlm-chauffage.fr', 'Only the fixed recipient is used.');
    expect($calls[0]['headers']['From'] === 'JLM Chauffage <formulaire@example.com>', 'From is the configured contract-domain address.');
    expect($calls[0]['headers']['Reply-To'] === 'client@example.net', 'Visitor email appears only in Reply-To.');
    expect(str_contains(base64_decode($calls[0]['body']), 'TEST AUTOMATIQUE'), 'The message is sent as readable UTF-8 MIME text.');
    expect(isset($accepted['body']['reference']), 'A successful request has a tracking reference.');

    // Double click / a network response lost after mail() acceptance: same ID, no second send.
    $replayed = handle(server(), jsonBody(), $config, $transport, $clock);
    expect($replayed['status'] === 200 && count($calls) === 1, 'An identical retry must never send twice.');
    expect($replayed['body']['reference'] === $accepted['body']['reference'], 'A retry preserves the reference.');
    $conflict = handle(server(), jsonBody(['message' => 'Une autre demande avec la même référence.']), $config, $never, $clock);
    expect($conflict['status'] === 409 && !$conflict['body']['ok'], 'A reused ID with changed content must be refused.');
    $disabledReplay = handle(server(), jsonBody(), array_replace($config, ['enabled' => false]), $never, $clock);
    expect($disabledReplay['status'] === 503, 'Disabled means unavailable even for a replay.');

    $state = file_get_contents($config['storage_dir'] . '/state.json');
    foreach (['Client de test', 'client@example.net', '192.0.2.5', 'TEST AUTOMATIQUE', request()['requestId']] as $privateValue) {
        expect(!str_contains($state, $privateValue), 'State must not contain submitted contents or raw identifiers.');
    }

    $phone = handle(server(), jsonBody(['email' => '', 'telephone' => '+33 6 12 34 56 78']), fixture('phone'), $transport, $clock);
    expect($phone['status'] === 200, 'A telephone-only contact is valid.');
    expect(!isset($calls[array_key_last($calls)]['headers']['Reply-To']), 'A telephone-only contact has no invented Reply-To.');

    $invalidCases = [
        ['email' => '', 'telephone' => ''],
        ['email' => "client@example.net\r\nBcc: other@example.net"],
        ['nom' => "Nom\nInjected"],
        ['telephone' => "03 83 00 00 00\nInjected"],
        ['email' => 'not-an-email'],
        ['telephone' => 'abc'],
        ['commune' => ''],
        ['nom' => ['unexpected array']],
        ['message' => 'court'],
        ['message' => str_repeat('a', 19)],
        ['message' => str_repeat('é', 5001)],
        ['besoin' => 'unknown'],
        ['requestId' => '../../state'],
        ['website' => 'https://spam.example'],
    ];
    foreach ($invalidCases as $index => $invalid) {
        $answer = handle(server(), jsonBody($invalid), fixture('validation-' . $index), $never, $clock);
        expect($answer['status'] === 422 && !$answer['body']['ok'] && isset($answer['body']['errors']), 'Invalid fields must fail validation without sending.');
    }
    expect(handle(server(), jsonBody(['message' => str_repeat('a', 20)]), fixture('message-minimum'), $transport, $clock)['status'] === 200, 'A message of exactly 20 characters is valid, matching the browser constraint.');
    foreach (['{', '[]', 'null', 'true'] as $invalidJson) {
        expect(handle(server(), $invalidJson, fixture('json'), $never, $clock)['status'] === 400, 'Invalid JSON shape must be refused.');
    }
    expect(handle(server(['REQUEST_METHOD' => 'GET']), '', $config, $never)['status'] === 405, 'GET must be refused.');
    expect(handle(server(['CONTENT_TYPE' => 'text/plain']), jsonBody(), $config, $never)['status'] === 415, 'Only JSON is supported.');
    expect(handle(server(), str_repeat('x', 16385), $config, $never)['status'] === 413, 'Body size limit must apply.');
    expect(handle(server(['CONTENT_LENGTH' => '17000']), jsonBody(), $config, $never)['status'] === 413, 'Declared oversized requests must be refused.');
    expect(handle(server(['HTTP_ORIGIN' => 'https://evil.example']), jsonBody(), $config, $never)['status'] === 403, 'Unlisted origins must be refused.');
    expect(handle(server(['HTTP_ORIGIN' => '']), jsonBody(), $config, $never)['status'] === 403, 'Missing origins must be refused.');
    expect(handle(server(), jsonBody(), array_replace($config, ['from_email' => 'visitor@elsewhere.example']), $never)['status'] === 503, 'An unlisted sender domain must disable sending.');
    $unsafeSenderCalls = 0;
    $unsafeSenderTransport = static function () use (&$unsafeSenderCalls): bool { $unsafeSenderCalls++; return true; };
    foreach (["o'connor@example.com", 'sender$tag@example.com', '`sender`@example.com', 'sender@example.com -X/tmp/mail.log'] as $unsafeSender) {
        $unsafeSenderResult = handle(server(), jsonBody(), array_replace($config, ['from_email' => $unsafeSender]), $unsafeSenderTransport, $clock);
        expect($unsafeSenderResult['status'] === 503 && !$unsafeSenderResult['body']['ok'], 'A configured sender containing shell syntax must disable sending.');
    }
    expect($unsafeSenderCalls === 0, 'Unsafe configured senders must never invoke the transport.');
    $safeSenderConfig = array_replace(fixture('safe-sender'), ['from_email' => 'formulaire+site@example.com']);
    $safeSenderResult = handle(server(), jsonBody(['email' => "o'connor@example.net"]), $safeSenderConfig, $transport, $clock);
    $safeSenderMail = $calls[array_key_last($calls)];
    expect($safeSenderResult['status'] === 200, 'A safe configured sender and an ordinary apostrophe in the visitor address remain valid.');
    expect($safeSenderMail['headers']['From'] === 'JLM Chauffage <formulaire+site@example.com>', 'The display name remains JLM Chauffage.');
    expect($safeSenderMail['headers']['Reply-To'] === "o'connor@example.net", 'The shell restriction must not change visitor Reply-To validation.');
    expect(handle(server(), jsonBody(), array_replace($config, ['storage_dir' => $temporary . '/public/state']), $never)['status'] === 503, 'Storage under the web root must be refused.');

    $rejectedConfig = fixture('rejected');
    $rejectCount = 0;
    $reject = static function () use (&$rejectCount): bool { $rejectCount++; return false; };
    expect(handle(server(), jsonBody(), $rejectedConfig, $reject, $clock)['status'] === 503, 'Transport refusal must never show success.');
    $now += 31;
    expect(handle(server(), jsonBody(), $rejectedConfig, $reject, $clock)['status'] === 503 && $rejectCount === 2, 'An explicit mail refusal can be retried after the cooldown.');

    $uncertainConfig = fixture('uncertain');
    $uncertainCount = 0;
    $uncertain = static function () use (&$uncertainCount): bool {
        $uncertainCount++;
        throw new RuntimeException('Simulated shutdown after an uncertain transport result');
    };
    $uncertainFirst = handle(server(), jsonBody(), $uncertainConfig, $uncertain, $clock);
    expect($uncertainFirst['status'] === 503 && isset($uncertainFirst['body']['reference']), 'An ambiguous transport result fails closed and immediately exposes its reference.');
    $uncertainRetry = handle(server(), jsonBody(), $uncertainConfig, $uncertain, $clock);
    expect($uncertainRetry['status'] === 503 && $uncertainCount === 1 && isset($uncertainRetry['body']['reference']), 'A pending request must not be sent twice after a network/process problem.');
    expect($uncertainRetry['body']['reference'] === $uncertainFirst['body']['reference'], 'The first ambiguous response and its retry must expose the same reference.');

    $rateConfig = fixture('rate');
    $newId = static fn (int $number): string => sprintf('8cd580a4-e7e0-4adc-989b-%012d', $number);
    expect(handle(server(), jsonBody(['requestId' => $newId(1)]), $rateConfig, $transport, $clock)['status'] === 200, 'First request within the rate window is allowed.');
    expect(handle(server(), jsonBody(['requestId' => $newId(2)]), $rateConfig, $never, $clock)['status'] === 429, 'A second distinct request during cooldown is refused.');
    for ($i = 2; $i <= 5; $i++) {
        $now += 31;
        expect(handle(server(), jsonBody(['requestId' => $newId($i)]), $rateConfig, $transport, $clock)['status'] === 200, 'Five spaced attempts fit the hourly quota.');
    }
    $now += 31;
    $quota = handle(server(['HTTP_X_FORWARDED_FOR' => '198.51.100.10']), jsonBody(['requestId' => $newId(6)]), $rateConfig, $never, $clock);
    expect($quota['status'] === 429 && isset($quota['headers']['Retry-After']), 'Hourly limit ignores untrusted forwarding headers.');
    $now += 3601;
    expect(handle(server(), jsonBody(['requestId' => $newId(6)]), $rateConfig, $transport, $clock)['status'] === 200, 'The quota expires after its window.');

    $lockConfig = fixture('locked');
    mkdir($lockConfig['storage_dir'], 0700);
    $heldLock = fopen($lockConfig['storage_dir'] . '/state.lock', 'c+b');
    flock($heldLock, LOCK_EX);
    expect(handle(server(), jsonBody(), $lockConfig, $never, $clock)['status'] === 503, 'Concurrent requests must not pass a held lock.');
    flock($heldLock, LOCK_UN);
    fclose($heldLock);
    file_put_contents($lockConfig['storage_dir'] . '/state.json', 'corrupted');
    expect(handle(server(), jsonBody(), $lockConfig, $never, $clock)['status'] === 503, 'Corrupted state must fail closed instead of risking duplicate mail.');

    $now += 86401;
    expect(handle(server(), jsonBody(['requestId' => $newId(999)]), $config, $transport, $clock)['status'] === 200, 'A fresh request triggers expiry cleanup.');
    $stateAfterTtl = json_decode(file_get_contents($config['storage_dir'] . '/state.json'), true);
    expect(count($stateAfterTtl['requests']) === 1, 'Expired idempotency records must be removed.');
    echo "OK — $count assertions; no real mail sent.\n";
} finally {
    removeTree($temporary);
}
