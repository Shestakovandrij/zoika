<?php
// Скопіюйте цей файл як zoika-config.php і покладіть ПОЗА папкою сайту
// (на хостингу: на рівень вище за public_html, поруч із ним).
// Не комітьте справжній файл у git.
return [
    // Токен від @BotFather, вигляд: 1234567890:AAE...
    'bot_token' => 'PASTE_BOT_TOKEN_HERE',
    // ID чату або групи, куди падають заявки. Для групи починається з -100...
    'chat_id' => 'PASTE_CHAT_ID_HERE',
    // Звідки дозволено надсилати форму. Порожній масив = без перевірки.
    'allowed_origins' => ['https://zoika.example.com'],
    // Не більше 5 заявок з однієї IP-адреси за 10 хвилин.
    'rate_limit' => 5,
    'rate_window' => 600,
    // Папка для лічильників частоти (за замовчуванням системна тимчасова).
    // 'rate_dir' => __DIR__ . '/zoika-tmp',
    'free_shipping_from' => 1500,
    'timezone' => 'Europe/Kyiv',
];
