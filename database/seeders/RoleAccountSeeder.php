<?php

namespace Database\Seeders;

use App\Models\User;
use App\Support\Team;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;

class RoleAccountSeeder extends Seeder
{
    public function run(): void
    {
        if (! app()->environment('local', 'testing')) {
            return;
        }

        $accounts = [
            ['Admin', 'admin@gmail.com', 'admin'],
            ['Direktur Demo', 'direktur@example.test', 'direktur'],
            ['Manager Demo', 'manager@example.test', 'manager'],
            ['Anggota Demo', 'anggota@example.test', null],
        ];

        $names = Team::roster();
        foreach ($accounts as [$name, $email, $role]) {
            // A matching name can already be responsible for real work.
            if (in_array($name, $names, true) || User::where('email', $email)->exists()) {
                continue;
            }

            $password = $role === 'admin' ? 'password' : Str::password(20, symbols: false);
            (new User)->forceFill([
                'name' => $name,
                'email' => $email,
                'access_role' => $role,
                'password' => $password,
                'email_verified_at' => now(),
            ])->save();

            if (app()->isLocal()) {
                $this->command->info("Akun lokal {$email} · Sandi awal {$password}");
            }
        }
    }
}
