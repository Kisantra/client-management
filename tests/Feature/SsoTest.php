<?php

use App\Models\Content;
use App\Models\User;
use Illuminate\Support\Carbon;
use Inertia\Testing\AssertableInertia as Assert;
use Kisantra\Sso\Sso;

/**
 * Kisantra Platform handles sign-in (kisantra/sso-laravel). The session looks
 * like one the package's /sso/callback opened.
 */
function signInThroughPlatform(User $user): void
{
    platformHandlesLogin();

    test()->actingAs($user)->withSession([
        'sso.sub' => '01a1b17f-0000-7000-8000-000000000001',
        'sso.logged_in_at' => time(),
        'sso.apps' => [
            ['slug' => 'client-management', 'name' => 'Client Management', 'tile' => '#2f7a6b', 'arm' => '#1d4f45', 'url' => 'http://client.kisantra.test'],
        ],
    ]);
}

function platformHandlesLogin(): void
{
    config([
        'sso.enabled' => true,
        'sso.url' => 'http://platform.kisantra.test',
        'sso.client_id' => 'client-management-client',
        'sso.client_secret' => 'client-secret',
        'sso.signing_secret' => 'signing-secret',
    ]);
}

beforeEach(function () {
    $this->admin = User::factory()->create(['name' => 'Admin']);
});

it('sends guests to Kisantra Platform and closes sign-up and the password form', function () {
    platformHandlesLogin();

    $this->get(route('dashboard'))->assertRedirect(route('login'));
    $this->get(route('login'))->assertRedirect(route('sso.login'));
    $this->post(route('login.store'), ['email' => $this->admin->email, 'password' => 'password'])->assertForbidden();

    $this->get(route('register'))->assertNotFound();
    $this->post(route('register.store'), [
        'name' => 'Orang Luar',
        'email' => 'luar@example.com',
        'password' => 'password',
        'password_confirmation' => 'password',
    ])->assertNotFound();
    $this->get(route('password.request'))->assertNotFound();
    $this->get(route('passkey.login-options'))->assertNotFound();
    $this->get(route('well-known.passkeys'))->assertNotFound();

    expect(User::where('email', 'luar@example.com')->exists())->toBeFalse();
});

it('ends a session that did not come through the platform', function () {
    signInThroughPlatform($this->admin);

    $this->withSession(['sso.sub' => null])->get(route('dashboard'))->assertRedirect(route('sso.login'));
    $this->assertGuest();
});

it('moves password, 2FA, passkey, and profile screens to the Kisantra account', function () {
    signInThroughPlatform($this->admin);

    $this->get(route('security.edit'))->assertNotFound();
    $this->put(route('user-password.update'), [])->assertNotFound();
    $this->post(route('two-factor.enable'))->assertNotFound();
    $this->get(route('passkey.registration-options'))->assertNotFound();
    $this->patch(route('profile.update'), ['name' => 'X', 'email' => 'x@example.com'])->assertNotFound();
    $this->delete(route('profile.destroy'), ['password' => 'password'])->assertNotFound();

    $this->get(route('profile.edit'))->assertInertia(fn (Assert $page) => $page
        ->component('settings/profile')
        ->where('platformAccount', 'http://platform.kisantra.test/settings/profile')
        ->where('sso.launcher', 'http://platform.kisantra.test')
        ->where('sso.logout', route('sso.logout'))
        ->has('sso.apps', 1));
});

it('keeps the local name, which is the PJ, and takes only the email from the platform', function () {
    $sari = User::factory()->create(['name' => 'Sari', 'email' => 'sari@gmail.com']);

    Sso::syncUser($sari, ['sub' => 'x', 'name' => 'Sari Wulandari', 'email' => 'Sari.W@Kisantra.com']);

    expect($sari->fresh())
        ->name->toBe('Sari')
        ->email->toBe('sari.w@kisantra.com');
});

it('adds a member without a password', function () {
    signInThroughPlatform($this->admin);

    $this->post(route('team.store'), ['name' => 'Rina', 'email' => 'rina@example.com', 'password' => 'rahasia123'])
        ->assertSessionHasErrors(['password' => 'Sandi diatur di Akun Kisantra.']);

    $this->post(route('team.store'), ['name' => 'Rina', 'email' => 'rina@example.com', 'role' => 'Desainer'])
        ->assertRedirect(route('team'));

    expect(User::where('email', 'rina@example.com')->sole())
        ->name->toBe('Rina')
        ->role->toBe('Desainer');

    $this->patch(route('team.update', User::where('email', 'rina@example.com')->sole()), ['password' => 'rahasia123'])
        ->assertSessionHasErrors('password');
});

it('gives a PJ-only name an account from the email alone', function () {
    signInThroughPlatform($this->admin);

    Content::create([
        'title' => 'Batas Lapor SPT Badan',
        'channels' => ['instagram'],
        'type' => 'carousel',
        'status' => 'draft',
        'owner' => 'Dimas',
        'scheduled_for' => '2026-08-25',
        'status_changed_at' => Carbon::today(),
    ]);

    $this->patch(route('team.pj.update'), ['name' => 'Dimas', 'to' => 'Dimas', 'email' => 'dimas@example.com'])
        ->assertSessionHasNoErrors();

    expect(User::where('email', 'dimas@example.com')->sole()->name)->toBe('Dimas');
});

it('brings sign-up and the password screens back with the break-glass', function () {
    platformHandlesLogin();
    config(['sso.local_login' => true]);

    $this->get(route('login'))->assertOk();
    $this->get(route('register'))->assertOk();
    $this->get(route('password.request'))->assertOk();

    $this->actingAs($this->admin)->get(route('security.edit'))->assertRedirect(route('password.confirm'));
    $this->get(route('profile.edit'))->assertInertia(fn (Assert $page) => $page->where('platformAccount', null));
});
