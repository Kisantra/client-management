<?php

namespace App\Models\Concerns;

use App\Models\Lead;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Related records stay in storage but follow their lead's visibility, including in reports. */
trait BelongsToLead
{
    protected static function bootBelongsToLead(): void
    {
        static::addGlobalScope('visibleLead', fn (Builder $query) => $query->whereHas('lead'));
    }

    /** @return BelongsTo<Lead, $this> */
    public function lead(): BelongsTo
    {
        return $this->belongsTo(Lead::class);
    }
}
