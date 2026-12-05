<?php
declare(strict_types=1);

// EXAMPLE ONLY. Copy outside the public directory, e.g. private/contact.php.
// Never publish the real configuration or hash_secret to GitHub.
return [
    'enabled' => false,
    'recipient' => 'info@jlm-chauffage.fr',
    // Confirm an address whose domain belongs to this IONOS hosting contract.
    // Do not put the visitor's address here: it is used only as Reply-To.
    'from_email' => '',
    'sender_domains' => [],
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
