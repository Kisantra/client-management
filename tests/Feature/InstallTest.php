<?php

use App\Models\User;

/*
| Installing the app on a phone: the manifest that makes it installable, the
| tags iOS reads instead, and the page that explains both.
*/

it('serves a manifest a phone can install from, without a session', function () {
    config(['app.name' => 'Kisantra Marketing', 'app.short_name' => 'Kisantra']);

    $response = $this->get(route('manifest'))
        ->assertOk()
        ->assertHeader('Content-Type', 'application/manifest+json');

    $manifest = $response->json();

    expect($manifest['name'])->toBe('Kisantra Marketing')
        ->and($manifest['short_name'])->toBe('Kisantra')
        ->and($manifest['display'])->toBe('standalone')
        ->and($manifest['start_url'])->toBe('/dashboard')
        ->and(collect($manifest['icons'])->pluck('sizes')->unique()->values()->all())->toBe(['192x192', '512x512'])
        ->and(collect($manifest['icons'])->pluck('purpose')->unique()->values()->all())->toBe(['any', 'maskable']);

    /* Every icon it names is a file that is actually there. */
    foreach ($manifest['icons'] as $icon) {
        expect(public_path(ltrim($icon['src'], '/')))->toBeFile();
    }
});

it('points every page at the manifest and gives iOS its own tags', function () {
    $this->actingAs(User::factory()->create());

    $this->get(route('dashboard'))
        ->assertSee('<link rel="manifest" href="/manifest.webmanifest">', false)
        ->assertSee('name="apple-mobile-web-app-capable" content="yes"', false)
        ->assertSee('name="theme-color"', false);
});

it('gives every page the name the installed app goes by', function () {
    config(['app.short_name' => 'Kisantra']);
    $this->actingAs(User::factory()->create());

    $this->get(route('dashboard'))
        ->assertInertia(fn ($page) => $page->where('shortName', 'Kisantra'));
});

it('draws the app\'s address as a QR code for the guide on a laptop', function () {
    $this->actingAs(User::factory()->create());

    $response = $this->get(route('install.qr'))
        ->assertOk()
        ->assertHeader('Content-Type', 'image/svg+xml');

    expect($response->getContent())->toContain('<svg');
});

it('keeps the QR code behind the sign-in', function () {
    $this->get(route('install.qr'))->assertRedirect(route('login'));
});
