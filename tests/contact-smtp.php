<?php
declare(strict_types=1);

require_once __DIR__ . '/../server/contact-mail.php';

// MIME preparation is offline. The only SMTP client used for send() below is
// replaced with a subclass whose connect() throws before any network operation.
$count = 0;
function expectSmtp(bool $condition, string $message): void
{
    global $count;
    if (!$condition) {
        throw new RuntimeException($message);
    }
    $count++;
}

$config = [
    'enabled' => true, 'recipient' => 'devis@example.invalid',
    'from_email' => 'formulaire@example.com', 'sender_domains' => ['example.com'],
    'allowed_origins' => ['https://preview.example.invalid'], 'hash_secret' => str_repeat('fixture-only-', 4),
    'transport' => 'smtp', 'smtp' => [
        'host' => 'smtp.ionos.fr', 'port' => 465, 'encryption' => 'ssl',
        'username' => 'formulaire@example.com', 'password' => 'fixture-only-not-a-real-password',
    ],
];
expectSmtp(\Jlm\Contact\configurationValid($config), 'Explicit authenticated IONOS SMTP configuration is valid.');
foreach ([
    ['host' => 'localhost'], ['host' => 'smtp.ionos.fr;other.example'],
    ['port' => 25], ['port' => '465'], ['encryption' => ''], ['encryption' => 'tls'],
    ['username' => 'visitor@example.net'], ['password' => ''], ['password' => [1]], ['password' => "secret\0invalid"],
] as $invalid) {
    $candidate = array_replace($config, ['smtp' => array_replace($config['smtp'], $invalid)]);
    expectSmtp(!\Jlm\Contact\configurationValid($candidate), 'Unsafe or incomplete SMTP settings must fail before sending.');
}
expectSmtp(!\Jlm\Contact\configurationValid(array_replace($config, ['transport' => 'automatic'])), 'Unknown transports must not silently use native mail.');
expectSmtp(!\Jlm\Contact\configurationValid(array_replace($config, ['transport' => null])), 'An explicitly malformed transport must not silently use native mail.');
expectSmtp(!\Jlm\Contact\configurationValid(array_replace($config, ['smtp' => null])), 'SMTP requires a complete private configuration.');
$legacy = $config;
unset($legacy['transport'], $legacy['smtp']);
expectSmtp(\Jlm\Contact\configurationValid($legacy), 'An existing native configuration remains valid without SMTP credentials.');

$plainBody = "Devis de contrôle : Élodie à Ludres.\nUne chaudière à remplacer.\n";
$headers = ['From' => 'JLM Chauffage <formulaire@example.com>', 'Reply-To' => 'visitor@example.net'];
$mailer = \Jlm\Contact\createSmtpMessage($config, $config['recipient'], '[JLM Chauffage] Test hors ligne', base64_encode($plainBody), $headers);
expectSmtp(\PHPMailer\PHPMailer\PHPMailer::VERSION === '7.4.1', 'The bundled upstream library must match the pinned version.');
expectSmtp($mailer->Mailer === 'smtp' && $mailer->Host === 'smtp.ionos.fr' && $mailer->Port === 465, 'Only the configured IONOS SMTP endpoint is used.');
expectSmtp($mailer->SMTPAuth && $mailer->Username === $mailer->From && $mailer->Sender === $mailer->From, 'Authenticated user, envelope and fixed From must match.');
expectSmtp($mailer->FromName === 'JLM Chauffage', 'The visible sender must be JLM Chauffage.');
expectSmtp($mailer->SMTPSecure === 'ssl' && !$mailer->SMTPAutoTLS, 'Implicit TLS is required without opportunistic downgrade.');
expectSmtp($mailer->SMTPOptions['ssl'] === ['verify_peer' => true, 'verify_peer_name' => true, 'allow_self_signed' => false, 'peer_name' => 'smtp.ionos.fr'], 'Certificate and hostname verification must remain enabled.');
expectSmtp($mailer->SMTPDebug === 0 && !$mailer->SMTPKeepAlive && $mailer->Timeout === 15, 'SMTP diagnostics are disabled and the connection is bounded.');
expectSmtp($mailer->preSend(), 'The real PHPMailer library must render the message offline.');
$mime = str_replace("\r\n", "\n", $mailer->getSentMIMEMessage());
[$mimeHeaders, $mimeBody] = explode("\n\n", $mime, 2);
expectSmtp(str_contains($mimeHeaders, 'From: JLM Chauffage <formulaire@example.com>'), 'Rendered MIME must preserve the business name and fixed address.');
expectSmtp(str_contains($mimeHeaders, 'Reply-To: visitor@example.net'), 'Rendered MIME preserves the visitor only as Reply-To.');
expectSmtp(str_contains($mimeHeaders, 'To: devis@example.invalid') && !str_contains($mimeHeaders, 'Bcc:'), 'Only the fixed recipient receives the message.');
expectSmtp(preg_match('/^Content-Type:\s*text\/plain;\s*charset="?utf-8"?\s*$/mi', $mimeHeaders) === 1
    && preg_match('/^Content-Transfer-Encoding:\s*base64\s*$/mi', $mimeHeaders) === 1, 'SMTP uses readable UTF-8 plain-text MIME.');
expectSmtp(str_replace("\r\n", "\n", (string) base64_decode($mimeBody, true)) === $plainBody, 'The body must survive exactly one base64 encoding, including accents and newlines.');
expectSmtp(!str_contains($mime, $config['smtp']['password']), 'SMTP credentials must never be embedded in the message.');
$phoneMailer = \Jlm\Contact\createSmtpMessage($config, $config['recipient'], 'Test téléphone', base64_encode($plainBody), ['From' => $headers['From']]);
expectSmtp($phoneMailer->getReplyToAddresses() === [], 'Telephone-only requests must not invent a visitor Reply-To.');

$smtp = new class extends \PHPMailer\PHPMailer\SMTP {
    public array $attempts = [];
    public function connect($host, $port = null, $timeout = 30, $options = [])
    {
        $this->attempts[] = compact('host', 'port', 'timeout', 'options');
        throw new RuntimeException('fixture-only-private-transport-error');
    }
};
$mailer->setSMTPInstance($smtp);
$failed = false;
try {
    $mailer->send();
} catch (RuntimeException $exception) {
    $failed = true;
}
expectSmtp($failed && count($smtp->attempts) === 1, 'An SMTP connection failure must propagate after one attempt, without network activity or retry.');
expectSmtp($smtp->attempts[0]['host'] === 'ssl://smtp.ionos.fr' && $smtp->attempts[0]['port'] === 465, 'The real library must hand implicit TLS and the fixed host to its connection layer.');
expectSmtp($smtp->attempts[0]['options']['ssl']['verify_peer'] === true && $smtp->attempts[0]['options']['ssl']['verify_peer_name'] === true, 'Certificate checks must reach the actual connection boundary.');

// PHPMailer itself raises the DATA error. handle() must preserve its pending
// marker so an uncertain result cannot be resent with the same request ID.
$dataFailure = new class extends \PHPMailer\PHPMailer\SMTP {
    public int $dataCalls = 0;
    public function connect($host, $port = null, $timeout = 30, $options = []) { throw new RuntimeException('Unexpected network attempt'); }
    public function connected() { return true; }
    public function mail($from) { return true; }
    public function recipient($address, $dsn = '') { return true; }
    public function data($msg_data) { $this->dataCalls++; return false; }
    public function quit($close_on_error = true) { return true; }
    public function close() {}
};
$temporary = sys_get_temp_dir() . '/jlm-smtp-test-' . bin2hex(random_bytes(6));
mkdir($temporary, 0700);
mkdir($temporary . '/public', 0700);
mkdir($temporary . '/private', 0700);
try {
    $failureConfig = array_replace($config, ['document_root' => $temporary . '/public', 'storage_dir' => $temporary . '/private/state']);
    $server = ['REQUEST_METHOD' => 'POST', 'CONTENT_TYPE' => 'application/json', 'HTTP_ORIGIN' => 'https://preview.example.invalid', 'REMOTE_ADDR' => '192.0.2.9'];
    $request = json_encode(['nom' => 'Client de test', 'email' => 'visitor@example.net', 'telephone' => '', 'commune' => 'Ludres', 'besoin' => 'chauffage',
        'message' => 'Demande de test SMTP sans envoi réel.', 'website' => '', 'requestId' => '8cd580a4-e7e0-4adc-989b-9eb449ca9501'], JSON_THROW_ON_ERROR);
    $transportCalls = 0;
    $failedTransport = static function ($to, $subject, $body, $headers) use ($failureConfig, $dataFailure, &$transportCalls): bool {
        $transportCalls++;
        $message = \Jlm\Contact\createSmtpMessage($failureConfig, $to, $subject, $body, $headers);
        $message->setSMTPInstance($dataFailure);
        return $message->send();
    };
    $firstFailure = \Jlm\Contact\handle($server, $request, $failureConfig, $failedTransport);
    expectSmtp($firstFailure['status'] === 503 && isset($firstFailure['body']['reference']) && $dataFailure->dataCalls === 1, 'A real PHPMailer DATA failure must return unavailable with a reference.');
    $retryFailure = \Jlm\Contact\handle($server, $request, $failureConfig, $failedTransport);
    expectSmtp($retryFailure['status'] === 503 && $transportCalls === 1 && $dataFailure->dataCalls === 1, 'Retrying an uncertain SMTP request must not execute a second transport or DATA call.');
    expectSmtp($retryFailure['body']['reference'] === $firstFailure['body']['reference'], 'The SMTP failure reference must stay stable on retry.');
    expectSmtp(!str_contains(json_encode($firstFailure), 'SMTP') && !str_contains(json_encode($firstFailure), $config['smtp']['password']), 'SMTP internals and secrets must not leak into the public error response.');
} finally {
    $files = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($temporary, FilesystemIterator::SKIP_DOTS), RecursiveIteratorIterator::CHILD_FIRST);
    foreach ($files as $file) {
        $file->isDir() ? rmdir($file->getPathname()) : unlink($file->getPathname());
    }
    rmdir($temporary);
}
echo "OK — $count SMTP assertions; MIME rendered offline; no network or mail sent.\n";
