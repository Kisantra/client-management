<?php

namespace Database\Seeders;

use App\Support\RolePermissions;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class RoleSeeder extends Seeder
{
    public function run(): void
    {
        // Null inherits the module defaults. Never replace an admin's saved configuration.
        DB::table('role_permissions')->insertOrIgnore(array_map(
            fn (string $role) => ['role' => $role],
            array_keys(RolePermissions::LABELS),
        ));
    }
}
