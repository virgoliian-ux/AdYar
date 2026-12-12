<?php
require_once __DIR__ . '/db.php';
require_once __DIR__ . '/ai.php';
header('Content-Type: application/json; charset=utf-8');

function out($data, int $code = 200) {
    http_response_code($code);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

/** شناسایی کاربر. TODO: اعتبارسنجی initData ایتا طبق مستندات SDK */
function current_user_id(): int {
    $eitaaId = $_SERVER['HTTP_X_EITAA_USER'] ?? '';
    if (!DEV_MODE) out(['error' => 'auth not implemented'], 401);
    if ($eitaaId === '') out(['error' => 'unauthorized'], 401);
    $pdo = db();
    $pdo->prepare("INSERT OR IGNORE INTO users (eitaa_user_id, created_at) VALUES (?, ?)")
        ->execute([$eitaaId, time()]);
    $st = $pdo->prepare("SELECT id FROM users WHERE eitaa_user_id = ?");
    $st->execute([$eitaaId]);
    return (int)$st->fetchColumn();
}

$uid    = current_user_id();
$route  = $_GET['route'] ?? '';
$method = $_SERVER['REQUEST_METHOD'];
$in     = json_decode(file_get_contents('php://input'), true) ?? [];
$pdo    = db();

switch ("$method $route") {
    case 'GET channels':
        $st = $pdo->prepare("SELECT id, title, chat_id FROM channels WHERE user_id = ?");
        $st->execute([$uid]);
        out($st->fetchAll());

    case 'POST channels':
        foreach (['title', 'chat_id', 'bot_token'] as $f)
            if (empty($in[$f])) out(['error' => "$f required"], 422);
        $pdo->prepare("INSERT INTO channels (user_id, title, chat_id, bot_token) VALUES (?,?,?,?)")
            ->execute([$uid, trim($in['title']), trim($in['chat_id']), trim($in['bot_token'])]);
        out(['id' => (int)$pdo->lastInsertId()], 201);

    case 'GET posts':
        $st = $pdo->prepare("SELECT p.*, c.title AS channel_title FROM posts p
            JOIN channels c ON c.id = p.channel_id
            WHERE p.user_id = ? ORDER BY p.scheduled_at DESC LIMIT 100");
        $st->execute([$uid]);
        out($st->fetchAll());

    case 'POST posts':
        $text = trim($in['text'] ?? '');
        $when = (int)($in['scheduled_at'] ?? 0);
        $repeat = $in['repeat'] ?? 'none';
        if ($text === '' || $when <= time()) out(['error' => 'متن یا زمان نامعتبر است'], 422);
        if (!in_array($repeat, ['none', 'daily', 'weekly'], true)) out(['error' => 'repeat invalid'], 422);
        $st = $pdo->prepare("SELECT id FROM channels WHERE id = ? AND user_id = ?");
        $st->execute([(int)($in['channel_id'] ?? 0), $uid]);
        if (!$st->fetchColumn()) out(['error' => 'کانال پیدا نشد'], 404);
        $pdo->prepare("INSERT INTO posts (user_id, channel_id, text, scheduled_at, repeat) VALUES (?,?,?,?,?)")
            ->execute([$uid, (int)$in['channel_id'], $text, $when, $repeat]);
        out(['id' => (int)$pdo->lastInsertId()], 201);

    case 'DELETE posts':
        $pdo->prepare("DELETE FROM posts WHERE id = ? AND user_id = ?")
            ->execute([(int)($_GET['id'] ?? 0), $uid]);
        out(['ok' => true]);

    case 'POST ai':
        $text = trim($in['text'] ?? '');
        $mode = $in['mode'] ?? '';
        if (!isset(AI_PROMPTS[$mode])) out(['error' => 'حالت نامعتبر'], 422);
        if ($text === '' || mb_strlen($text) > 4000) out(['error' => 'متن خالی یا بیش از حد طولانی است'], 422);
        $day = date('Y-m-d');
        $st = $pdo->prepare("SELECT count FROM ai_usage WHERE user_id = ? AND day = ?");
        $st->execute([$uid, $day]);
        $used = (int)$st->fetchColumn();
        if ($used >= AI_DAILY_LIMIT) out(['error' => 'سهمیه‌ی امروز هوش مصنوعی تمام شد. فردا دوباره امتحان کن'], 429);
        $res = ai_complete($text, $mode);
        if (!$res['ok']) out(['error' => $res['error']], 502);
        $pdo->prepare("INSERT INTO ai_usage (user_id, day, count) VALUES (?,?,1)
            ON CONFLICT(user_id, day) DO UPDATE SET count = count + 1")->execute([$uid, $day]);
        out(['text' => $res['text'], 'remaining' => AI_DAILY_LIMIT - $used - 1]);

    default:
        out(['error' => 'not found'], 404);
}
