<?php

namespace App\Support;

use App\Models\Content;
use App\Models\Lead;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Who may be put down as PJ.
 *
 * Not simply the account list. The work predates most of the accounts — five
 * names carry leads and content today and only one of them can sign in — so a
 * picker offering accounts alone would leave every existing PJ unselectable
 * and blank the field the moment somebody opened the form to change something
 * else. The list is therefore accounts plus every name the work already
 * carries, the same rule the Team page reads by.
 *
 * A name without an account is still shown, and shown as such: that gap is a
 * fact about the team worth seeing, not one to paper over.
 */
class Team
{
    /** The tables that sign a record with the name of whoever wrote it. */
    private const SIGNED = ['lead_notes', 'content_status_events', 'content_ideas', 'content_comments'];

    /**
     * @return array<int, array{name: string, hasAccount: bool, assignable: bool, canOwnLead: bool, active: int}>
     */
    public static function members(): array
    {
        $accounts = User::query()->orderBy('name')->get(['name', 'access_role', 'is_active'])->keyBy('name');
        $eligible = fn (string $name, string $module) => ! $accounts->has($name)
            || (RolePermissions::forUser($accounts->get($name))[$module] ?? 'off') !== 'off';

        /* How much unfinished content each name is holding — the one load
           figure the app can state truthfully today. There is no capacity to
           measure it against yet, so none is invented. */
        $load = ! RolePermissions::visible('content') ? collect() : Content::query()
            ->where('status', '!=', Content::PUBLISHED)
            ->whereNotNull('owner')
            ->where('owner', '!=', '')
            ->toBase()
            ->selectRaw('owner, count(*) as total')
            ->groupBy('owner')
            ->pluck('total', 'owner');

        return self::names($accounts->keys(), RolePermissions::visible('content'), RolePermissions::visible('leads'))
            ->map(fn (string $name) => [
                'name' => $name,
                'hasAccount' => $accounts->has($name),
                'assignable' => $eligible($name, 'content'),
                'canOwnLead' => $eligible($name, 'leads'),
                'active' => (int) ($load[$name] ?? 0),
            ])
            ->sortBy([['hasAccount', 'desc'], ['name', 'asc']])
            ->values()
            ->all();
    }

    /** Run inside the same transaction as a removal or role change. */
    public static function ensureManagerRemains(User $target, string $field): void
    {
        $managers = User::query()->where('is_active', true)
            ->where('access_role', 'admin')
            ->orderBy('id')->lockForUpdate()->pluck('id');

        if ($managers->count() === 1 && $managers->contains($target->id)) {
            throw ValidationException::withMessages([
                $field => 'Tetapkan Admin aktif lain terlebih dahulu agar hak akses tetap bisa dikelola.',
            ]);
        }
    }

    /** Preserve historical names, but do not route new work to accounts without access. */
    public static function availableOwner(string $module, ?string $current = null): \Closure
    {
        return static function (string $attribute, mixed $value, \Closure $fail) use ($module, $current): void {
            if (! is_string($value) || $value === $current) {
                return;
            }

            $account = User::where('name', $value)->first();
            if ($account && (RolePermissions::forUser($account)[$module] ?? 'off') === 'off') {
                $fail('Akun ini tidak memiliki akses ke modul terkait. Pilih penanggung jawab lain.');
            }
        };
    }

    /** @return array<int, string> */
    public static function roster(): array
    {
        return self::names(User::query()->pluck('name'))->all();
    }

    /**
     * How much of the work is written down under a name.
     *
     * @return array{content: int, leads: int}
     */
    public static function holdings(string $name): array
    {
        return [
            'content' => Content::query()->where('owner', $name)->count(),
            'leads' => Lead::withTrashed()->where('owner', $name)->count(),
        ];
    }

    public static function ownerId(?string $name): ?int
    {
        if (blank($name)) {
            return null;
        }

        $ids = User::where('name', $name)->limit(2)->pluck('id');

        return $ids->count() === 1 ? $ids->first() : null;
    }

    /** Link work explicitly claimed through the PJ account creation form. */
    public static function linkOwner(User $account): void
    {
        foreach (['contents', 'leads'] as $table) {
            DB::table($table)->whereNull('owner_id')->where('owner', $account->name)
                ->update(['owner_id' => $account->id]);
        }
    }

    /** @return array{content: int, leads: int} */
    public static function rename(string $from, string $to, ?User $account = null): array
    {
        if ($from === $to) {
            return ['content' => 0, 'leads' => 0];
        }

        return DB::transaction(function () use ($from, $to, $account) {
            foreach (self::SIGNED as $table) {
                DB::table($table)->where('author', $from)->update(['author' => $to]);
            }

            return self::updateOwnership($from, $account, ['owner' => $to]);
        });
    }

    /**
     * Everything a name is PJ for, given to somebody else or to nobody.
     *
     * Authorship is left alone on purpose. Who is responsible for a piece
     * can change hands; who wrote a note on it cannot.
     *
     * @return array{content: int, leads: int}
     */
    public static function handOver(string $from, ?string $to, ?User $account = null): array
    {
        return DB::transaction(fn () => self::updateOwnership($from, $account, [
            'owner' => $to, 'owner_id' => self::ownerId($to),
        ]));
    }

    /** Self-service profile edits may only change labels on linked records. */
    public static function syncOwnerLabel(User $account): void
    {
        self::updateOwnership($account->name, $account, ['owner' => $account->name]);
    }

    /**
     * @param  array{owner: ?string, owner_id?: ?int}  $changes
     * @return array{content: int, leads: int}
     */
    private static function updateOwnership(string $from, ?User $account, array $changes): array
    {
        $update = fn (string $table) => DB::table($table)
            ->where('owner_id', $account?->id)
            ->when(! $account, fn ($query) => $query->where('owner', $from))
            ->update($changes);

        return ['content' => $update('contents'), 'leads' => $update('leads')];
    }

    /**
     * @param  Collection<int, string>  $accounts
     * @return Collection<int, string>
     */
    private static function names(Collection $accounts, bool $includeContent = true, bool $includeLeads = true): Collection
    {
        return $accounts
            ->merge($includeContent ? self::owners(Content::query()) : [])
            ->merge($includeLeads ? self::owners(Lead::query()) : [])
            ->filter(fn (?string $name) => filled($name))
            ->unique()
            ->values();
    }

    /**
     * @param  Builder<covariant \Illuminate\Database\Eloquent\Model>  $query
     * @return Collection<int, string>
     */
    private static function owners($query): Collection
    {
        return $query
            ->whereNotNull('owner')
            ->where('owner', '!=', '')
            ->distinct()
            ->pluck('owner');
    }
}
