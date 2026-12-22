<?php

namespace App\Support;

use App\Models\User;
use Illuminate\Support\Facades\DB;

final class RolePermissions
{
    public const LABELS = [...User::ACCESS_ROLES, 'none' => 'Tanpa role'];

    public const LEVELS = ['off' => 'Tanpa akses', 'view' => 'Lihat', 'manage' => 'Kelola'];

    // A report combines lead and content data. Every letter belongs to a lead.
    public const MODULES = [
        'leads' => ['title' => 'Leads dan Client', 'hint' => 'Pipeline, catatan, lampiran, dan follow-up'],
        'content' => ['title' => 'Konten', 'hint' => 'Berita, brief, ide, dan kalender konten'],
        'letters' => ['title' => 'Surat', 'hint' => 'Draf, penerbitan, template, dan pengaturan', 'requires' => ['leads']],
        'tasks' => ['title' => 'Tugas', 'hint' => 'My Day, papan tugas, dan tugas manual'],
        'performance' => ['title' => 'Performa', 'hint' => 'Statistik dan pembaruan data media sosial'],
        'reports' => ['title' => 'Laporan', 'hint' => 'Ringkasan berkala dan ekspor data', 'requires' => ['leads', 'content']],
        'activity' => ['title' => 'Aktivitas', 'hint' => 'Riwayat modul yang bisa diakses'],
        'team' => ['title' => 'Anggota', 'hint' => 'Akun, role anggota, dan status keaktifan'],
    ];

    /** @return array<string, string> */
    public static function defaults(string $role): array
    {
        if (! isset(User::ACCESS_ROLES[$role])) {
            return array_fill_keys(array_keys(self::MODULES), 'off');
        }

        $permissions = array_fill_keys(array_keys(self::MODULES), 'manage');
        $permissions['activity'] = 'view';
        if ($role === 'staff') {
            $permissions['team'] = 'view';
        }

        return $permissions;
    }

    /** @return array<string, array{allowed: array<string, string>, defaults: array<string, string>, revision: int}> */
    public static function matrix(): array
    {
        // A single snapshot per request, refreshed even on partial Inertia visits.
        if ($matrix = request()->attributes->get(self::class)) {
            return $matrix;
        }

        $rows = DB::table('role_permissions')->get()->keyBy('role');
        $matrix = [];
        foreach (self::LABELS as $role => $label) {
            $defaults = self::defaults($role);
            $row = $rows->get($role);
            $allowed = $defaults;
            if (! in_array($role, ['admin', 'none'], true) && $row?->permissions !== null) {
                $stored = json_decode($row->permissions, true, flags: JSON_THROW_ON_ERROR);
                foreach ($defaults as $module => $max) {
                    $level = $stored[$module] ?? 'off';
                    $allowed[$module] = in_array($level, ['off', 'view', $max], true) ? $level : 'off';
                    foreach (self::MODULES[$module]['requires'] ?? [] as $dependency) {
                        if ($allowed[$dependency] === 'off') {
                            $allowed[$module] = 'off';
                        }
                    }
                }
            }
            $matrix[$role] = ['allowed' => $allowed, 'defaults' => $defaults, 'revision' => $row->revision ?? 0];
        }
        request()->attributes->set(self::class, $matrix);

        return $matrix;
    }

    /** @return array<string, string> */
    public static function forUser(?User $user): array
    {
        if (! $user?->is_active) {
            return [];
        }

        return self::matrix()[$user->access_role ?? 'none']['allowed'] ?? [];
    }

    /** @return list<string> Roles that can open an assignment in this module. */
    public static function rolesWithAccess(string $module): array
    {
        return array_keys(array_filter(self::matrix(),
            fn (array $role) => ($role['allowed'][$module] ?? 'off') !== 'off'));
    }

    public static function visible(string $module): bool
    {
        return (self::forUser(request()->user())[$module] ?? 'off') !== 'off';
    }

    public static function manages(string $module): bool
    {
        return (self::forUser(request()->user())[$module] ?? 'off') === 'manage';
    }

    /** An editor may not take over a stronger account or assign a more powerful role. */
    public static function canDelegate(User $actor, ?string $role): bool
    {
        if (! $actor->canManageTeam() || ($role === 'admin' && $actor->access_role !== 'admin')) {
            return false;
        }

        $own = self::forUser($actor);
        $levels = array_flip(array_keys(self::LEVELS));
        $target = self::matrix()[$role ?? 'none']['allowed'] ?? [];
        foreach ($target as $module => $level) {
            if ($levels[$level] > $levels[$own[$module]]) {
                return false;
            }
        }

        return $target !== [];
    }
}
