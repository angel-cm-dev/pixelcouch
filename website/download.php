<?php
/**
 * PixelCouch — direct download.
 *
 * Asks GitHub for the latest release, finds the Windows installer (.exe) and
 * redirects the visitor straight to it. The answer is cached for 1 hour so the
 * GitHub API rate limit is never a problem. If anything fails, it falls back to
 * the GitHub "latest release" page, so the link never breaks.
 *
 * Works on PHP 7.1+ with either cURL or allow_url_fopen.
 */

declare(strict_types=1);

const REPO      = 'angel-cm-dev/pixelcouch';
const CACHE_TTL = 3600; // seconds
const FALLBACK  = 'https://github.com/' . REPO . '/releases/latest';

/** Fetch a URL and return the body, or null on failure. */
function http_get(string $url): ?string
{
    $headers = [
        'Accept: application/vnd.github+json',
        'User-Agent: PixelCouch-Website',
    ];

    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_FOLLOWLOCATION => true,
            CURLOPT_CONNECTTIMEOUT => 5,
            CURLOPT_TIMEOUT        => 8,
            CURLOPT_HTTPHEADER     => $headers,
        ]);
        $body = curl_exec($ch);
        $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        return ($body !== false && $code === 200) ? $body : null;
    }

    if (ini_get('allow_url_fopen')) {
        $ctx  = stream_context_create(['http' => ['header' => implode("\r\n", $headers), 'timeout' => 8]]);
        $body = @file_get_contents($url, false, $ctx);
        return $body === false ? null : $body;
    }

    return null;
}

/** URL of the latest Windows installer, using a small file cache. */
function latest_installer_url(): ?string
{
    $cacheFile = __DIR__ . '/.cache-latest.json';

    if (is_file($cacheFile) && (time() - filemtime($cacheFile)) < CACHE_TTL) {
        $cached = json_decode((string) file_get_contents($cacheFile), true);
        if (!empty($cached['url'])) {
            return $cached['url'];
        }
    }

    $json = http_get('https://api.github.com/repos/' . REPO . '/releases/latest');
    if ($json === null) {
        return null;
    }

    $release = json_decode($json, true);
    foreach ($release['assets'] ?? [] as $asset) {
        $name = (string) ($asset['name'] ?? '');
        $url  = (string) ($asset['browser_download_url'] ?? '');
        // Only trust installers hosted on GitHub for this repository.
        if (preg_match('/\.exe$/i', $name) && strpos($url, 'https://github.com/' . REPO . '/releases/download/') === 0) {
            @file_put_contents($cacheFile, json_encode(['url' => $url, 'tag' => $release['tag_name'] ?? '']), LOCK_EX);
            return $url;
        }
    }

    return null;
}

$target = latest_installer_url() ?? FALLBACK;

header('Cache-Control: no-store');
header('X-Robots-Tag: noindex');
header('Location: ' . $target, true, 302);
exit;
