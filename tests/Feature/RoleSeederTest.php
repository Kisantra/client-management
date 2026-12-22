<?php

use App\Models\Lead;
use App\Models\User;
use App\Support\RolePermissions;
use Database\Seeders\RoleAccountSeeder;
use Database\Seeders\RoleSeeder;
use Database\Seeders\SmartFollowUpSeeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

it('seeds all five permission profiles without resetting saved changes', function () {
    DB::table('role_permissions')->delete();
    $this->seed(RoleSeeder::class);

    $permissions = [...RolePermissions::defaults('manager'), 'leads' => 'view'];
    DB::table('role_permissions')->where('role', 'manager')->update([
        'permissions' => json_encode($permissions, JSON_THROW_ON_ERROR), 'revision' => 3,
    ]);
    $this->seed(RoleSeeder::class);

    expect(DB::table('role_permissions')->orderBy('role')->pluck('role')->all())
        ->toBe(['admin', 'direktur', 'manager', 'none', 'staff']);
    $matrix = RolePermissions::matrix();
    expect($matrix['manager']['revision'])->toBe(3)
        ->and($matrix['manager']['allowed'])->toBe($permissions)
        ->and($matrix['admin']['allowed']['team'])->toBe('manage')
        ->and($matrix['direktur']['allowed']['team'])->toBe('manage')
        ->and($matrix['staff']['allowed']['team'])->toBe('view')
        ->and($matrix['none']['allowed']['team'])->toBe('off');
});

it('seeds one local account per profile and keeps the same credentials on reruns', function () {
    $this->seed();
    $accounts = User::orderBy('email')->get();
    expect($accounts->pluck('access_role', 'email')->all())->toBe([
        'admin@gmail.com' => 'admin',
        'anggota@example.test' => null,
        'direktur@example.test' => 'direktur',
        'manager@example.test' => 'manager',
    ]);
    foreach ($accounts as $account) {
        expect($account->is_active)->toBeTrue()
            ->and(Hash::isHashed($account->password))->toBeTrue()
            ->and(RolePermissions::forUser($account))->toBe(RolePermissions::defaults($account->access_role ?? 'none'));
    }

    $this->seed(RoleAccountSeeder::class);
    expect(User::orderBy('email')->pluck('password', 'id')->all())->toBe($accounts->pluck('password', 'id')->all());
});

it('never promotes, reactivates or replaces an existing account when seeding', function () {
    $existing = User::factory()->create(['email' => 'admin@gmail.com', 'is_active' => false, 'access_role' => null]);
    $named = User::factory()->create(['name' => 'Manager Demo', 'access_role' => null]);
    $this->seed(RoleAccountSeeder::class);

    expect($existing->fresh()->is_active)->toBeFalse()
        ->and($existing->fresh()->access_role)->toBeNull()
        ->and($existing->fresh()->password)->toBe($existing->password)
        ->and($named->fresh()->access_role)->toBeNull();
    $this->assertDatabaseMissing('users', ['email' => 'manager@example.test']);
});

it('does not create demo accounts in production', function () {
    $this->app->instance('env', 'production');
    app(RoleAccountSeeder::class)->run();
    $this->assertDatabaseCount('users', 0);
});

it('does not recreate a deleted client when reloading the follow-up demo', function () {
    $this->seed(RoleAccountSeeder::class);
    $this->seed(SmartFollowUpSeeder::class);
    $client = Lead::whereNotNull('owner')->firstOrFail();
    expect($client->owner_id)->not->toBeNull();
    $client->delete();

    $this->seed(SmartFollowUpSeeder::class);
    $this->assertSoftDeleted($client);
    expect(Lead::withTrashed()->where('email', $client->email)->sole()->id)->toBe($client->id);
});
