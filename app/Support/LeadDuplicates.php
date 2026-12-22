<?php

namespace App\Support;

use App\Models\Lead;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Str;

final class LeadDuplicates
{
    /**
     * @param  array<string, mixed>  $fields
     * @return array{matches: list<array<string, mixed>>, total: int, confirmation: ?string}
     */
    public static function check(array $fields, ?Lead $editing = null): array
    {
        $original = $editing?->getAttributes() ?? [];
        $keys = LeadIdentity::keys(array_replace($original, $fields));
        $search = array_filter($keys);
        if (! $search || ($editing && $keys === LeadIdentity::keys($original))) {
            return ['matches' => [], 'total' => 0, 'confirmation' => null];
        }

        $query = Lead::query()
            ->select(['id', 'company', 'entity', 'stage', 'status', 'owner', ...LeadIdentity::COLUMNS])
            ->when($editing, fn (Builder $query) => $query->whereKeyNot($editing->id))
            ->where(function (Builder $query) use ($search) {
                foreach ($search as $column => $value) {
                    $query->orWhere($column, $value);
                }
            });

        // A tax ID outranks any combination of contact fields. A name alone ranks last.
        $page = $query->orderByRaw(
            'case when npwp_key = ? then 8 else 0 end
            + case when phone_key = ? then 2 else 0 end
            + case when email_key = ? then 2 else 0 end
            + case when company_key = ? then 1 else 0 end desc',
            [$keys['npwp_key'], $keys['phone_key'], $keys['email_key'], $keys['company_key']],
        )
            ->orderByRaw('case when status = ? then 2 when stage = ? then 0 else 1 end', [Lead::CLOSED, Lead::GRADUATED])
            ->orderByDesc('id')
            ->paginate(5, page: 1);

        $matches = [];
        foreach ($page->items() as $lead) {
            $matched = array_intersect_assoc($search, $lead->getAttributes());
            $matches[] = [
                'id' => $lead->id,
                'company' => $lead->displayName(),
                'stage' => Pipeline::label($lead->stage),
                'archived' => $lead->isClosed(),
                'owner' => $lead->owner,
                'fields' => array_map(fn (string $key) => Str::beforeLast($key, '_key'), array_keys($matched)),
            ];
        }

        // A confirmation applies only to the identity and results the operator reviewed.
        $confirmation = $matches ? hash_hmac('sha256', json_encode(
            [$editing?->id, $search, $matches, $page->total()], JSON_THROW_ON_ERROR
        ), config('app.key')) : null;

        return ['matches' => $matches, 'total' => $page->total(), 'confirmation' => $confirmation];
    }
}
