<?php
/**
 * Lists the books in ../ebooks as JSON.
 * Each book = a PDF + a cover image with the same base name (jpg/jpeg/png/webp).
 * Used automatically when the app is hosted on a PHP server; on a static
 * server the app falls back to books.json or the server's directory listing.
 */
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

$dir = realpath(__DIR__ . '/../ebooks');
if ($dir === false || !is_dir($dir)) {
    echo json_encode(['books' => []]);
    exit;
}

$coverExts = ['jpg', 'jpeg', 'png', 'webp'];
$books = [];

foreach (scandir($dir) as $file) {
    if (strtolower(pathinfo($file, PATHINFO_EXTENSION)) !== 'pdf') continue;
    $base = pathinfo($file, PATHINFO_FILENAME);

    $cover = '';
    foreach ($coverExts as $ext) {
        foreach ([$ext, strtoupper($ext)] as $e) {
            if (is_file($dir . DIRECTORY_SEPARATOR . $base . '.' . $e)) { $cover = $base . '.' . $e; break 2; }
        }
    }

    $books[] = [
        'id'     => $base,
        'title'  => $base,
        'author' => '',
        'pdf'    => 'ebooks/' . $file,
        'cover'  => $cover ? 'ebooks/' . $cover : '',
        'size'   => filesize($dir . DIRECTORY_SEPARATOR . $file),
    ];
}

usort($books, fn($a, $b) => strcmp($a['title'], $b['title']));
echo json_encode(['books' => $books], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
