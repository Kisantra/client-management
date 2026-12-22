<?php

namespace App\Models;

// use Illuminate\Contracts\Auth\MustVerifyEmail;
use App\Models\Concerns\RecordsActivity;
use App\Support\RolePermissions;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Password;
use Laravel\Fortify\Contracts\PasskeyUser;
use Laravel\Fortify\PasskeyAuthenticatable;
use Laravel\Fortify\TwoFactorAuthenticatable;

/**
 * @property int $id
 * @property string $name
 * @property string $email
 * @property string|null $role
 * @property string|null $access_role
 * @property bool $is_active
 * @property Carbon|null $email_verified_at
 * @property string $password
 * @property string|null $two_factor_secret
 * @property string|null $two_factor_recovery_codes
 * @property Carbon|null $two_factor_confirmed_at
 * @property string|null $remember_token
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
#[Fillable(['name', 'email', 'password'])]
#[Hidden(['password', 'two_factor_secret', 'two_factor_recovery_codes', 'remember_token'])]
class User extends Authenticatable implements PasskeyUser
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, Notifiable, PasskeyAuthenticatable, TwoFactorAuthenticatable;

    use RecordsActivity;

    public const ACCESS_ROLES = ['admin' => 'Admin', 'direktur' => 'Direktur', 'manager' => 'Manager', 'staff' => 'Staf'];

    protected $attributes = ['is_active' => true];

    protected static function booted(): void
    {
        // Invalidate outstanding invitations and reset links, including for the previous address.
        static::updating(function (User $user) {
            if ($user->isDirty(['password', 'email', 'is_active'])) {
                Password::broker()->deleteToken(new self(['email' => $user->getOriginal('email')]));
            }
        });
        static::deleting(fn (User $user) => Password::broker()->deleteToken($user));
    }

    public function canManageTeam(): bool
    {
        return (RolePermissions::forUser($this)['team'] ?? 'off') === 'manage';
    }

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'is_active' => 'boolean',
            'password' => 'hashed',
            'two_factor_confirmed_at' => 'datetime',
        ];
    }

    public function activityType(): string
    {
        return 'anggota';
    }

    public function activityLabel(): string
    {
        return (string) $this->name;
    }

    public function activityUrl(): ?string
    {
        return route('team', absolute: false);
    }

    /** @return list<string> */
    public function activityIgnores(): array
    {
        return ['email_verified_at', 'last_seen_at'];
    }
}
