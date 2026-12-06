<?php
declare(strict_types=1);

// Copy this file and contact-lib.php to dist/api/ when assembling the release.
ini_set('display_errors', '0');
require_once __DIR__ . '/contact-lib.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

$result = \Jlm\Contact\unavailable();
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    http_response_code(405);
    header('Allow: POST');
    echo json_encode(['ok' => false, 'message' => 'Seules les demandes POST sont acceptées.']);
    exit;
}
try {
    $defaultRoot = dirname(__DIR__);
    $documentRoot = realpath((string) ($_SERVER['DOCUMENT_ROOT'] ?? $defaultRoot));
    $configPath = getenv('JLM_CONTACT_CONFIG') ?: dirname(__DIR__, 2) . '/private/contact.php';
    $realConfigPath = realpath($configPath);
    if ($documentRoot !== false && $realConfigPath !== false
        && !\Jlm\Contact\isWithin($realConfigPath, $documentRoot)
        && is_file($realConfigPath) && is_readable($realConfigPath)) {
        $config = require $realConfigPath;
        if (is_array($config)) {
            $config['document_root'] = $documentRoot;
            $config['storage_dir'] ??= dirname($realConfigPath) . '/contact-state';
            $body = file_get_contents('php://input', false, null, 0, \Jlm\Contact\MAX_BODY_BYTES + 1);
            if ($body !== false) {
                $result = \Jlm\Contact\handle(
                    $_SERVER,
                    $body,
                    $config,
                    // handle() validates this fixed sender before invoking the transport.
                    // Keep the envelope aligned with From, never with the visitor's Reply-To.
                    static fn (string $to, string $subject, string $message, array $headers): bool => @mail(
                        $to, $subject, $message, $headers, '-f' . $config['from_email']
                    )
                );
            }
        }
    }
} catch (\Throwable $exception) {
    // Do not expose configuration paths, exceptions or submitted personal data.
}

http_response_code($result['status']);
foreach ($result['headers'] as $name => $value) {
    header($name . ': ' . $value);
}
echo json_encode($result['body'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
