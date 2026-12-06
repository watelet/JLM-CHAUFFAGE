<?php
declare(strict_types=1);

namespace Jlm\Contact;

require_once __DIR__ . '/contact-lib.php';

/** Prepare a message without connecting; this also supports offline MIME checks. */
function createSmtpMessage(array $config, string $to, string $subject, string $encodedBody, array $headers): \PHPMailer\PHPMailer\PHPMailer
{
    if (!configurationValid($config) || ($config['transport'] ?? 'mail') !== 'smtp'
        || $to !== $config['recipient']
        || ($headers['From'] ?? null) !== 'JLM Chauffage <' . $config['from_email'] . '>'
        || preg_match('/[\x00-\x1F\x7F]/', $subject)) {
        throw new \RuntimeException('SMTP configuration or message is invalid');
    }
    $body = base64_decode($encodedBody, true);
    if ($body === false || (isset($headers['Reply-To'])
        && (!is_string($headers['Reply-To']) || !validEmail($headers['Reply-To'])))) {
        throw new \RuntimeException('SMTP message is invalid');
    }
    foreach (['Exception', 'PHPMailer', 'SMTP'] as $class) {
        $source = __DIR__ . '/vendor/phpmailer/src/' . $class . '.php';
        if (!is_file($source) || !is_readable($source)) {
            throw new \RuntimeException('SMTP library is unavailable');
        }
        require_once $source;
    }
    if (\PHPMailer\PHPMailer\PHPMailer::VERSION !== '7.4.1') {
        throw new \RuntimeException('Unexpected SMTP library version');
    }
    $mailer = new \PHPMailer\PHPMailer\PHPMailer(true);
    $mailer->isSMTP();
    $mailer->Host = $config['smtp']['host'];
    $mailer->Port = $config['smtp']['port'];
    $mailer->SMTPAuth = true;
    $mailer->Username = $config['smtp']['username'];
    $mailer->Password = $config['smtp']['password'];
    $mailer->SMTPSecure = \PHPMailer\PHPMailer\PHPMailer::ENCRYPTION_SMTPS;
    $mailer->SMTPAutoTLS = false;
    $mailer->SMTPKeepAlive = false;
    $mailer->SMTPDebug = 0;
    $mailer->Debugoutput = static function (): void {};
    $mailer->Timeout = 15;
    $mailer->getSMTPInstance()->Timelimit = 15;
    $mailer->SMTPOptions = ['ssl' => [
        'verify_peer' => true,
        'verify_peer_name' => true,
        'allow_self_signed' => false,
        'peer_name' => $config['smtp']['host'],
    ]];
    $mailer->CharSet = \PHPMailer\PHPMailer\PHPMailer::CHARSET_UTF8;
    $mailer->Encoding = \PHPMailer\PHPMailer\PHPMailer::ENCODING_BASE64;
    $mailer->XMailer = '';
    $mailer->setFrom($config['from_email'], 'JLM Chauffage');
    $mailer->addAddress($config['recipient']);
    if (isset($headers['Reply-To'])) {
        $mailer->addReplyTo($headers['Reply-To']);
    }
    $mailer->isHTML(false);
    $mailer->Subject = $subject;
    $mailer->Body = $body;
    return $mailer;
}

/** One configured transport, one attempt, no fallback after an uncertain result. */
function sendMessage(array $config, string $to, string $subject, string $message, array $headers): bool
{
    if (!configurationValid($config)) {
        return false;
    }
    if (($config['transport'] ?? 'mail') === 'smtp') {
        $mailer = createSmtpMessage($config, $to, $subject, $message, $headers);
        try {
            return $mailer->send();
        } finally {
            $mailer->smtpClose();
        }
    }
    // IONOS's native relay rejects an explicit -f; use its established four-argument path.
    return @mail($to, $subject, $message, $headers);
}
