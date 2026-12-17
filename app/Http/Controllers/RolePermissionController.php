<?php

namespace App\Http\Controllers;

use App\Models\Activity;
use App\Support\RolePermissions;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class RolePermissionController extends Controller
{
    public function update(Request $request, string $role): RedirectResponse
    {
        $current = RolePermissions::matrix()[$role];
        $defaults = $current['defaults'];
        $rules = [
            'permissions' => ['required', 'array:'.implode(',', array_keys($defaults))],
            'revision' => ['required', 'integer', 'min:0'],
        ];
        foreach ($defaults as $module => $max) {
            $rules['permissions.'.$module] = ['required', 'string', Rule::in(['off', 'view', $max])];
        }
        $data = $request->validate($rules, ['permissions.*.in' => 'Tingkat akses tidak tersedia untuk role ini.']);
        $allowed = array_replace($defaults, $data['permissions']);
        $label = RolePermissions::LABELS[$role];
        $changes = [];
        foreach (RolePermissions::MODULES as $key => $module) {
            foreach ($module['requires'] ?? [] as $dependency) {
                if ($allowed[$key] !== 'off' && $allowed[$dependency] === 'off') {
                    throw ValidationException::withMessages(['permissions.'.$key => 'Aktifkan akses ke '.RolePermissions::MODULES[$dependency]['title'].' terlebih dahulu.']);
                }
            }
            $was = $current['allowed'][$key];
            $now = $allowed[$key];
            if ($was !== $now) {
                $changes[] = ['field' => $key, 'label' => $module['title'], 'from' => RolePermissions::LEVELS[$was], 'to' => RolePermissions::LEVELS[$now]];
            }
        }

        DB::transaction(function () use ($role, $current, $data, $allowed, $defaults, $label, $changes) {
            $updated = DB::table('role_permissions')->where('role', $role)
                ->where('revision', $current['revision'])->where('revision', $data['revision'])
                ->update([
                    'permissions' => $allowed === $defaults ? null : json_encode($allowed, JSON_THROW_ON_ERROR),
                    'revision' => DB::raw('revision + 1'),
                ]);
            if (! $updated) {
                throw ValidationException::withMessages([
                    'revision' => 'Izin sudah diubah oleh admin lain. Muat ulang untuk melihat pengaturan terbaru.',
                ]);
            }
            Activity::record(Activity::UPDATED, 'anggota', null, 'Hak akses '.$label, $changes, route('team', absolute: false));
        });

        $this->toast('Hak akses '.$label.' diperbarui', 'Berlaku untuk semua akun dengan role ini.');

        return to_route('team');
    }
}
