<?php
// اجرا: هر دقیقه با cron  →  * * * * * php /path/to/api/cron.php
require_once __DIR__ . '/db.php';
require_once __DIR__ . '/eitaayar.php';

$pdo = db();
$st = $pdo->prepare("SELECT p.*, c.chat_id, c.bot_token FROM posts p
    JOIN channels c ON c.id = p.channel_id
    WHERE p.status = 'pending' AND p.scheduled_at <= ? LIMIT 50");
$st->execute([time()]);

foreach ($st->fetchAll() as $p) {
    $res = eitaayar_send($p['bot_token'], $p['chat_id'], $p['text']);

    if (!$res['ok']) {
        $pdo->prepare("UPDATE posts SET status='failed', error=? WHERE id=?")
            ->execute([$res['error'], $p['id']]);
        echo "FAIL #{$p['id']}: {$res['error']}\n";
        continue;
    }

    if ($p['repeat'] === 'none') {
        $pdo->prepare("UPDATE posts SET status='sent', sent_at=? WHERE id=?")
            ->execute([time(), $p['id']]);
    } else {
        $step = $p['repeat'] === 'daily' ? 86400 : 604800;
        $next = $p['scheduled_at'];
        while ($next <= time()) $next += $step;
        $pdo->prepare("UPDATE posts SET scheduled_at=?, sent_at=? WHERE id=?")
            ->execute([$next, time(), $p['id']]);
    }
    echo "OK #{$p['id']}\n";
}
