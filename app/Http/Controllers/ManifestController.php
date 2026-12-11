<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;

/**
 * The web app manifest: what makes the app installable on a phone.
 *
 * Served by the app rather than as a file so the installed name follows
 * APP_NAME, the same name the rail and the tab title already show. Public,
 * because browsers fetch it without the session.
 */
class ManifestController extends Controller
{
    public function __invoke(): JsonResponse
    {
        $icon = fn (string $file, int $size, string $purpose) => [
            'src' => '/icons/'.$file,
            'sizes' => "{$size}x{$size}",
            'type' => 'image/png',
            'purpose' => $purpose,
        ];

        return response()->json([
            'id' => '/',
            'name' => config('app.name'),
            'short_name' => config('app.short_name'),
            'description' => 'Pipeline lead, konten, dan pekerjaan tim digital marketing Kisantra dalam satu tempat.',
            'lang' => 'id',
            'dir' => 'ltr',
            'start_url' => route('dashboard', absolute: false),
            'scope' => '/',
            'display' => 'standalone',
            /* Cool Paper, the page ground, so the splash and the bar above the
               app are the colour the app opens into. */
            'background_color' => '#f7f9f8',
            'theme_color' => '#f7f9f8',
            'icons' => [
                $icon('icon-192.png', 192, 'any'),
                $icon('icon-512.png', 512, 'any'),
                $icon('maskable-192.png', 192, 'maskable'),
                $icon('maskable-512.png', 512, 'maskable'),
            ],
            /* A long press on the icon: the places a morning starts from. */
            'shortcuts' => [
                ['name' => 'Leads', 'url' => route('leads', absolute: false)],
                ['name' => 'Tambah Lead', 'url' => route('leads.create', absolute: false)],
                ['name' => 'Berita Terbaru', 'url' => route('content.news', absolute: false)],
            ],
        ], 200, [
            'Content-Type' => 'application/manifest+json',
            'Cache-Control' => 'public, max-age=86400',
        ], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    }
}
