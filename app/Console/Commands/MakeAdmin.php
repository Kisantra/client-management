<?php

namespace App\Console\Commands;

use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

class MakeAdmin extends Command
{
    protected $signature = 'user:make-admin
        {email : Email akun yang sudah terdaftar}
        {--name= : Hanya lanjutkan jika nama akun sama persis}';

    protected $description = 'Berikan akses Admin kepada anggota aktif';

    public function handle(): int
    {
        $email = trim($this->argument('email'));
        $name = $this->option('name');

        return DB::transaction(function () use ($email, $name): int {
            $user = User::where('email', $email)->lockForUpdate()->first();

            if (! $user) {
                $this->error('Akun dengan email tersebut tidak ditemukan.');

                return self::FAILURE;
            }

            if ($name !== null && $user->name !== trim($name)) {
                $this->error('Nama akun tidak cocok. Periksa email dan database tujuan.');

                return self::FAILURE;
            }

            if (! $user->is_active) {
                $this->error('Akun tidak aktif. Role tidak diubah.');

                return self::FAILURE;
            }

            if ($user->access_role === 'admin') {
                $this->info("{$user->name} sudah menjadi Admin.");

                return self::SUCCESS;
            }

            $user->access_role = 'admin';
            $user->save();
            $this->info("{$user->name} berhasil menjadi Admin.");

            return self::SUCCESS;
        });
    }
}
