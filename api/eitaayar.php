<?php
require_once __DIR__ . '/config.php';

/** ارسال پیام متنی به کانال/گروه از طریق ایتایار */
function eitaayar_send(string $token, string $chatId, string $text): array {
    $url = EITAAYAR_BASE . '/' . rawurlencode($token) . '/sendMessage';
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => ['chat_id' => $chatId, 'text' => $text],
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 20,
    ]);
    $body = curl_exec($ch);
    $err  = curl_error($ch);
    $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    if ($body === false) return ['ok' => false, 'error' => "curl: $err"];
    $json = json_decode($body, true);
    $ok = $code >= 200 && $code < 300 && (!is_array($json) || ($json['ok'] ?? true));
    return ['ok' => $ok, 'error' => $ok ? null : "HTTP $code: " . substr($body, 0, 300)];
}
