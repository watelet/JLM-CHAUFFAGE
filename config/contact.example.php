<?php
declare(strict_types=1);

// EXAMPLE ONLY. Copy outside the public directory, e.g. private/contact.php.
// Never publish the real configuration, SMTP password or hash_secret to GitHub.
return [
    'enabled' => false,
    'recipient' => 'info@jlm-chauffage.fr',
    // Confirm an address whose domain belongs to this IONOS hosting contract.
    // Do not put the visitor's address here: it is used only as Reply-To.
    'from_email' => '',
    'sender_domains' => [],
    // Native mail remains the default. Set 'smtp' only after provisioning the mailbox.
    // SMTP errors do not fall back to native mail, avoiding duplicate/rewritten messages.
    'transport' => 'mail',
    'smtp' => [
        'host' => 'smtp.ionos.fr',
        'port' => 465,
        'encryption' => 'ssl',
        // Must be exactly the same address as from_email (mailbox in the .com contract).
        'username' => '',
        'password' => '',
    ],
    'allowed_origins' => [
        'https://www.jlm-chauffage.com',
        'https://jlm-chauffage.com',
    ],
    // Generate locally with: php -r 'echo bin2hex(random_bytes(32)), PHP_EOL;'
    'hash_secret' => '',
    // Optional absolute directory OUTSIDE the web document root, with private parent.
    // Omit to use a contact-state directory beside the real configuration file.
    // 'storage_dir' => '/absolute/private/contact-state',
];
