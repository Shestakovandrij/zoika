<?php
/**
 * ТМ «Зойка»: приймає заявку з сайту й надсилає її в Telegram.
 *
 * Налаштування (токен бота, chat_id) лежать у zoika-config.php ПОЗА папкою сайту.
 * Шукаємо його в такому порядку:
 *   1) шлях зі змінної оточення ZOIKA_CONFIG;
 *   2) на два рівні вище за цей файл (поруч із public_html): ../../zoika-config.php;
 *   3) поруч із цим файлом: config.php (доступ із браузера закрито в .htaccess).
 * Приклад: config.example.php у корені проєкту.
 *
 * Потрібно: PHP 7.4+ з mbstring і curl (або allow_url_fopen).
 */
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');

function respond(int $code, array $body): void
{
    http_response_code($code);
    echo json_encode($body, JSON_UNESCAPED_UNICODE);
    exit;
}

function field(array $d, string $key, int $max, bool $required = false, int $min = 1): string
{
    $v = isset($d[$key]) && is_scalar($d[$key]) ? trim((string) $d[$key]) : '';
    $v = (string) preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $v);
    if (mb_strlen($v) > $max) {
        $v = mb_substr($v, 0, $max);
    }
    if ($required && mb_strlen($v) < $min) {
        throw new InvalidArgumentException($key);
    }
    return $v;
}

function oneOf(array $d, string $key, array $allowed, string $default): string
{
    $v = isset($d[$key]) && is_string($d[$key]) ? $d[$key] : $default;
    return array_key_exists($v, $allowed) ? $v : $default;
}

function h(string $s): string
{
    return htmlspecialchars($s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function money(int $n): string
{
    return number_format($n, 0, ',', ' ') . ' грн';
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    respond(405, ['ok' => false, 'error' => 'method']);
}

/* ---------- конфіг ---------- */
$config = null;
$candidates = [(string) getenv('ZOIKA_CONFIG'), dirname(__DIR__, 2) . '/zoika-config.php', __DIR__ . '/config.php'];
foreach ($candidates as $path) {
    if ($path !== '' && is_file($path)) {
        $config = require $path;
        break;
    }
}
if (!is_array($config) || empty($config['bot_token']) || empty($config['chat_id'])) {
    error_log('zoika order: config not found or incomplete');
    respond(500, ['ok' => false, 'error' => 'config']);
}

/* ---------- джерело запиту ---------- */
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
$allowedOrigins = $config['allowed_origins'] ?? [];
if ($allowedOrigins && $origin !== '' && !in_array($origin, $allowedOrigins, true)) {
    respond(403, ['ok' => false, 'error' => 'origin']);
}

/* ---------- тіло запиту ---------- */
$raw = file_get_contents('php://input', false, null, 0, 32000);
$data = json_decode($raw ?: '', true);
if (!is_array($data)) {
    respond(400, ['ok' => false, 'error' => 'json']);
}

// Пастка для ботів: приховане поле заповнене або форму надіслали надто швидко.
// Відповідаємо «успіхом», щоб бот не пробував знову, але нічого не надсилаємо.
if (!empty($data['website']) || (isset($data['elapsed']) && (int) $data['elapsed'] < 2000)) {
    respond(200, ['ok' => true]);
}

/* ---------- обмеження частоти ---------- */
$limit = (int) ($config['rate_limit'] ?? 5);      // заявок
$window = (int) ($config['rate_window'] ?? 600);  // за стільки секунд
$rateDir = rtrim((string) ($config['rate_dir'] ?? sys_get_temp_dir()), '/');
$ip = $_SERVER['REMOTE_ADDR'] ?? '0.0.0.0';
$rateFile = $rateDir . '/zoika_rl_' . hash('sha256', $ip . '|' . $config['chat_id']);
$fh = @fopen($rateFile, 'c+');
if ($fh) {
    flock($fh, LOCK_EX);
    $hits = json_decode((string) stream_get_contents($fh), true);
    $now = time();
    $hits = array_values(array_filter(is_array($hits) ? $hits : [], static fn($t) => is_int($t) && $t > $now - $window));
    if (count($hits) >= $limit) {
        flock($fh, LOCK_UN);
        fclose($fh);
        respond(429, ['ok' => false, 'error' => 'rate']);
    }
    $hits[] = $now;
    ftruncate($fh, 0);
    rewind($fh);
    fwrite($fh, json_encode($hits));
    flock($fh, LOCK_UN);
    fclose($fh);
}

/* ---------- перевірка даних ---------- */
$MESSENGERS = ['telegram' => 'Telegram', 'viber' => 'Viber', 'whatsapp' => 'WhatsApp', 'call' => 'Телефонний дзвінок'];
$DELIVERIES = ['nova' => 'Нова пошта', 'ukr' => 'Укрпошта', 'meest' => 'Meest', 'other' => 'Інша'];
$KINDS = ['wholesale' => 'Гуртове замовлення', 'horeca' => 'Ресторан / кафе (HoReCa)', 'shop' => 'Магазин', 'gift' => 'Подарункові набори', 'other' => 'Інше'];

try {
    $type = ($data['type'] ?? '') === 'custom' ? 'custom' : 'order';
    $lang = ($data['lang'] ?? '') === 'en' ? 'EN' : 'UA';
    $name = field($data, 'name', 80, true, 2);
    $phone = field($data, 'phone', 25, true);
    $digits = preg_replace('/\D/', '', $phone);
    if (strlen($digits) < 9 || strlen($digits) > 15) {
        throw new InvalidArgumentException('phone');
    }
    $messenger = $MESSENGERS[oneOf($data, 'messenger', $MESSENGERS, 'telegram')];
    $comment = field($data, 'comment', 1500, $type === 'custom', 5);

    $lines = [];
    if ($type === 'order') {
        $pricesFile = __DIR__ . '/prices.json';
        $prices = is_file($pricesFile) ? json_decode((string) file_get_contents($pricesFile), true) : null;
        if (!is_array($prices)) {
            error_log('zoika order: prices.json missing');
            respond(500, ['ok' => false, 'error' => 'prices']);
        }
        $items = $data['items'] ?? null;
        if (!is_array($items) || count($items) === 0 || count($items) > 50) {
            throw new InvalidArgumentException('items');
        }
        $city = field($data, 'city', 80, true, 2);
        $delivery = $DELIVERIES[oneOf($data, 'delivery', $DELIVERIES, 'nova')];
        $branch = field($data, 'branch', 160);

        $total = 0;
        foreach ($items as $it) {
            $slug = is_array($it) && isset($it['slug']) && is_string($it['slug']) ? $it['slug'] : '';
            $qty = is_array($it) && isset($it['qty']) ? (int) $it['qty'] : 0;
            if (!isset($prices[$slug]) || $qty < 1 || $qty > 99) {
                throw new InvalidArgumentException('items');
            }
            $p = $prices[$slug];
            $sum = (int) $p['price_uah'] * $qty;
            $total += $sum;
            $w = (int) $p['weight_g'] >= 1000 ? rtrim(rtrim(number_format($p['weight_g'] / 1000, 2, ',', ''), '0'), ',') . ' кг' : $p['weight_g'] . ' г';
            $lines[] = '• ' . h($p['title']) . ' — ' . $w . ' × ' . $qty . ' = <b>' . money($sum) . '</b>';
        }
    } else {
        $kind = $KINDS[oneOf($data, 'kind', $KINDS, 'other')];
        $volume = field($data, 'volume', 120);
    }
} catch (InvalidArgumentException $e) {
    respond(422, ['ok' => false, 'error' => 'invalid', 'field' => $e->getMessage()]);
}

/* ---------- повідомлення ---------- */
$tz = new DateTimeZone($config['timezone'] ?? 'Europe/Kyiv');
$when = (new DateTime('now', $tz))->format('d.m.Y H:i');
$free = (int) ($config['free_shipping_from'] ?? 1500);

if ($type === 'order') {
    $msg = "🧀 <b>Нова заявка з сайту</b>\n\n" . implode("\n", $lines) . "\n\n";
    $msg .= '<b>Разом: ' . money($total) . '</b>';
    $msg .= $total >= $free ? ' (доставка безкоштовна)' : ' (до безкоштовної доставки бракує ' . money($free - $total) . ')';
    $msg .= "\n\n";
    $msg .= '<b>Ім’я:</b> ' . h($name) . "\n";
    $msg .= '<b>Телефон:</b> ' . h($phone) . "\n";
    $msg .= '<b>Зв’язок:</b> ' . h($messenger) . "\n";
    $msg .= '<b>Місто:</b> ' . h($city) . "\n";
    $msg .= '<b>Доставка:</b> ' . h($delivery) . ($branch !== '' ? ', ' . h($branch) : '') . "\n";
} else {
    $msg = "📦 <b>Індивідуальне замовлення</b>\n\n";
    $msg .= '<b>Тип запиту:</b> ' . h($kind) . "\n";
    if ($volume !== '') {
        $msg .= '<b>Обсяг:</b> ' . h($volume) . "\n";
    }
    $msg .= '<b>Ім’я:</b> ' . h($name) . "\n";
    $msg .= '<b>Телефон:</b> ' . h($phone) . "\n";
    $msg .= '<b>Зв’язок:</b> ' . h($messenger) . "\n";
}
if ($comment !== '') {
    $msg .= '<b>' . ($type === 'custom' ? 'Запит' : 'Коментар') . ":</b>\n" . h($comment) . "\n";
}
$msg .= "\n<i>Мова сайту: " . $lang . ' · ' . $when . '</i>';

/* ---------- надсилання в Telegram ---------- */
$apiBase = rtrim((string) ($config['api_base'] ?? 'https://api.telegram.org'), '/');
$url = $apiBase . '/bot' . $config['bot_token'] . '/sendMessage';
$payload = json_encode([
    'chat_id' => $config['chat_id'],
    'text' => $msg,
    'parse_mode' => 'HTML',
    'disable_web_page_preview' => true,
], JSON_UNESCAPED_UNICODE);

$status = 0;
$resp = false;
if (function_exists('curl_init')) {
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => $payload,
        CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 10,
    ]);
    $resp = curl_exec($ch);
    $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
} else {
    $ctx = stream_context_create(['http' => [
        'method' => 'POST',
        'header' => "Content-Type: application/json\r\n",
        'content' => $payload,
        'timeout' => 10,
        'ignore_errors' => true,
    ]]);
    $resp = @file_get_contents($url, false, $ctx);
    $headers = function_exists('http_get_last_response_headers') ? http_get_last_response_headers() : ($http_response_header ?? null);
    if (isset($headers[0]) && preg_match('/\s(\d{3})\s/', $headers[0], $m)) {
        $status = (int) $m[1];
    }
}

// Telegram відповідає JSON з полем ok; без нього вважаємо, що надіслати не вдалося.
$tg = is_string($resp) ? json_decode($resp, true) : null;
if (!is_array($tg) || empty($tg['ok'])) {
    error_log('zoika order: telegram error ' . $status . ' ' . (is_string($resp) ? substr($resp, 0, 300) : ''));
    respond(502, ['ok' => false, 'error' => 'telegram']);
}

respond(200, ['ok' => true]);
