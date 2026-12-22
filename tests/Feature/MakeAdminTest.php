<?php

use App\Models\User;

it('grants admin access to the matching active account without changing its job title', function () {
    $user = User::factory()->create(['name' => 'Alexander', 'role' => 'Marketing']);
    $other = User::factory()->create(['access_role' => 'manager']);
    $args = ['email' => $user->email, '--name' => 'Alexander'];

    $this->artisan('user:make-admin', $args)->assertSuccessful();

    $user->refresh();
    expect($user->access_role)->toBe('admin')
        ->and($user->canManageTeam())->toBeTrue()
        ->and($user->role)->toBe('Marketing')
        ->and($other->fresh()->access_role)->toBe('manager');

    $this->artisan('user:make-admin', $args)
        ->expectsOutput('Alexander sudah menjadi Admin.')
        ->assertSuccessful();
});

it('leaves mismatched and inactive accounts unchanged', function (string $name, bool $active) {
    $user = User::factory()->create(['name' => $name, 'is_active' => $active, 'access_role' => null]);

    $this->artisan('user:make-admin', ['email' => $user->email, '--name' => 'Alexander'])
        ->assertFailed();

    expect($user->fresh()->access_role)->toBeNull()
        ->and($user->fresh()->is_active)->toBe($active);
})->with([['Admin', true], ['Alexander', false]]);

it('does not create a missing account', function () {
    $this->artisan('user:make-admin', ['email' => 'missing@example.test'])->assertFailed();
    expect(User::count())->toBe(0);
});
