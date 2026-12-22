<?php

use App\Models\User;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Inertia\Inertia;

it('disables public sign-up and accepts new accounts only from an authorized teammate', function () {
    $details = ['name' => 'Nina', 'email' => 'nina@example.test', 'invite' => true, 'access_role' => 'staff'];
    $this->get('/register')->assertNotFound();
    $this->post('/register', $details + ['password' => 'password', 'password_confirmation' => 'password'])->assertNotFound();
    $this->post(route('team.store'), $details)->assertRedirectToRoute('login');
    $this->actingAs(User::factory()->create())->post(route('team.store'), $details)->assertForbidden();
    $this->assertDatabaseMissing('users', ['email' => $details['email']]);
});

it('flashes a single-use invitation just once to its creator and lets the member set the password', function () {
    $email = 'nina@example.test';
    $this->actingAs(User::factory()->create(['access_role' => 'admin']))
        ->post(route('team.store'), ['name' => 'Nina', 'email' => $email, 'invite' => true, 'password' => 'ignored-password'])
        ->assertRedirectToRoute('team');
    $member = User::whereEmail($email)->sole();
    expect($member->access_role)->toBeNull()->and(Hash::check('ignored-password', $member->password))->toBeFalse();

    $headers = ['X-Inertia' => 'true', 'X-Inertia-Version' => Inertia::getVersion()];
    $link = $this->get(route('team'), $headers)->assertJsonPath('flash.activation.minutes', 60)->json('flash.activation.url');
    $this->get(route('team'), $headers)->assertJsonMissingPath('flash.activation');
    Auth::logout();
    $this->get($link)->assertInertia(fn ($p) => $p->component('auth/reset-password')->where('email', $email));
    $credentials = [
        'email' => $email, 'token' => basename(parse_url($link, PHP_URL_PATH)),
        'password' => 'new-password', 'password_confirmation' => 'new-password',
    ];
    $this->post(route('password.update'), $credentials)->assertSessionHasNoErrors()->assertRedirectToRoute('login');
    expect(Hash::check('new-password', $member->refresh()->password))->toBeTrue();
    $this->post(route('password.update'), $credentials)->assertSessionHasErrors('email');
});

it('revokes setup links on expiry, suspension, email change, password change and removal', function () {
    $user = User::factory()->create();
    $broker = Password::broker();
    $token = $broker->createToken($user);
    $this->travel(61)->minutes();
    expect($broker->tokenExists($user, $token))->toBeFalse();

    foreach ([['is_active' => false], ['email' => 'changed@example.test'], ['password' => 'new-password']] as $change) {
        $previous = clone $user;
        $token = $broker->createToken($user);
        $user->forceFill($change)->save();
        expect($broker->tokenExists($previous, $token))->toBeFalse();
    }
    $token = $broker->createToken($user);
    $user->delete();
    expect($broker->tokenExists($user, $token))->toBeFalse();
});
