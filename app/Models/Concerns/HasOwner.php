<?php

namespace App\Models\Concerns;

use App\Models\User;
use App\Support\Team;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Keep the original PJ label when an account is missing or removed. */
trait HasOwner
{
    protected static function bootHasOwner(): void
    {
        static::saving(function (self $record) {
            if ($record->isDirty('owner')) {
                $record->owner_id = Team::ownerId($record->owner);
            }
        });
    }

    /** @return BelongsTo<User, $this> */
    public function ownerAccount(): BelongsTo
    {
        return $this->belongsTo(User::class, 'owner_id');
    }
}
